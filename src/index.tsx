import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'

const app = new Hono()

app.use('/static/*', serveStatic({ root: './public' }))
app.use('/api/*', cors())

// ===== In-Memory Store (localStorage is client-side; server holds session data) =====
interface LinkItem {
  id: string
  title: string
  url: string
  description: string
  order: number
}

interface LinkCollection {
  id: string
  slug: string       // URL slug e.g. "charon"
  title: string      // e.g. "Charon"
  description: string
  coverEmoji: string // e.g. "🎵"
  accentColor: string // e.g. "#8b6e4e"
  links: LinkItem[]
  createdAt: string
  updatedAt: string
}

// In-memory store (persists during worker lifetime; client syncs to localStorage)
const collections: Map<string, LinkCollection> = new Map()

// Seed demo data
function seedDemo() {
  const demo: LinkCollection = {
    id: 'col_demo',
    slug: 'charon',
    title: 'Charon',
    description: 'ロクデナシ — Charon のストリーミングリンク集',
    coverEmoji: '🎵',
    accentColor: '#8b6e4e',
    links: [
      { id: 'lk1', title: 'Spotify', url: 'https://open.spotify.com', description: '今すぐ聴く', order: 1 },
      { id: 'lk2', title: 'Apple Music', url: 'https://music.apple.com', description: '', order: 2 },
      { id: 'lk3', title: 'YouTube Music', url: 'https://music.youtube.com', description: '', order: 3 },
      { id: 'lk4', title: 'Amazon Music', url: 'https://music.amazon.co.jp', description: '', order: 4 },
      { id: 'lk5', title: 'LINE MUSIC', url: 'https://music.line.me', description: '', order: 5 },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  collections.set(demo.id, demo)
}
seedDemo()

// Admin password (simple)
const ADMIN_PW = 'rokutunesPin0358tps'
const adminTokens = new Set<string>()

function isAdmin(c: any): boolean {
  const auth = c.req.header('Authorization')
  if (!auth?.startsWith('Bearer ')) return false
  return adminTokens.has(auth.slice(7))
}

// ===== Admin Auth =====
app.post('/api/admin/login', async (c) => {
  const { password } = await c.req.json<{ password: string }>()
  if (password === ADMIN_PW) {
    const token = crypto.randomUUID()
    adminTokens.add(token)
    setTimeout(() => adminTokens.delete(token), 86400000)
    return c.json({ ok: true, token })
  }
  return c.json({ ok: false, error: 'Incorrect password' }, 401)
})

app.post('/api/admin/logout', (c) => {
  const auth = c.req.header('Authorization')
  if (auth?.startsWith('Bearer ')) adminTokens.delete(auth.slice(7))
  return c.json({ ok: true })
})

// ===== Collections API =====

// GET /api/collections — list all
app.get('/api/collections', (c) => {
  const list = [...collections.values()].map(col => ({
    id: col.id, slug: col.slug, title: col.title,
    description: col.description, coverEmoji: col.coverEmoji,
    accentColor: col.accentColor, linkCount: col.links.length,
    createdAt: col.createdAt, updatedAt: col.updatedAt,
  }))
  return c.json({ collections: list })
})

// GET /api/collections/:slug — public view
app.get('/api/collections/:slug', (c) => {
  const slug = c.req.param('slug')
  const col = [...collections.values()].find(x => x.slug === slug)
  if (!col) return c.json({ error: 'Not found' }, 404)
  return c.json(col)
})

// POST /api/collections — create (admin)
app.post('/api/collections', async (c) => {
  if (!isAdmin(c)) return c.json({ error: 'Unauthorized' }, 401)
  const body = await c.req.json<Partial<LinkCollection>>()
  const id = 'col_' + crypto.randomUUID().slice(0, 8)
  const now = new Date().toISOString()
  const col: LinkCollection = {
    id,
    slug: body.slug?.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || id,
    title: body.title?.trim() || 'Untitled',
    description: body.description?.trim() || '',
    coverEmoji: body.coverEmoji || '🎵',
    accentColor: body.accentColor || '#8b6e4e',
    links: [],
    createdAt: now,
    updatedAt: now,
  }
  collections.set(col.id, col)
  return c.json({ ok: true, collection: col })
})

// PUT /api/collections/:id — update (admin)
app.put('/api/collections/:id', async (c) => {
  if (!isAdmin(c)) return c.json({ error: 'Unauthorized' }, 401)
  const id = c.req.param('id')
  const col = collections.get(id)
  if (!col) return c.json({ error: 'Not found' }, 404)
  const body = await c.req.json<Partial<LinkCollection>>()
  if (body.slug !== undefined) col.slug = body.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-')
  if (body.title !== undefined) col.title = body.title.trim()
  if (body.description !== undefined) col.description = body.description.trim()
  if (body.coverEmoji !== undefined) col.coverEmoji = body.coverEmoji
  if (body.accentColor !== undefined) col.accentColor = body.accentColor
  if (body.links !== undefined) col.links = body.links
  col.updatedAt = new Date().toISOString()
  collections.set(col.id, col)
  return c.json({ ok: true, collection: col })
})

// DELETE /api/collections/:id — delete (admin)
app.delete('/api/collections/:id', (c) => {
  if (!isAdmin(c)) return c.json({ error: 'Unauthorized' }, 401)
  const id = c.req.param('id')
  if (!collections.has(id)) return c.json({ error: 'Not found' }, 404)
  collections.delete(id)
  return c.json({ ok: true })
})

// ===== Links within a collection =====

// POST /api/collections/:id/links
app.post('/api/collections/:id/links', async (c) => {
  if (!isAdmin(c)) return c.json({ error: 'Unauthorized' }, 401)
  const col = collections.get(c.req.param('id'))
  if (!col) return c.json({ error: 'Not found' }, 404)
  const body = await c.req.json<Partial<LinkItem>>()
  const link: LinkItem = {
    id: 'lk_' + crypto.randomUUID().slice(0, 8),
    title: body.title?.trim() || 'New Link',
    url: body.url?.trim() || '',
    description: body.description?.trim() || '',
    order: col.links.length + 1,
  }
  col.links.push(link)
  col.updatedAt = new Date().toISOString()
  return c.json({ ok: true, link })
})

// PUT /api/collections/:id/links/:linkId
app.put('/api/collections/:id/links/:linkId', async (c) => {
  if (!isAdmin(c)) return c.json({ error: 'Unauthorized' }, 401)
  const col = collections.get(c.req.param('id'))
  if (!col) return c.json({ error: 'Not found' }, 404)
  const linkId = c.req.param('linkId')
  const link = col.links.find(l => l.id === linkId)
  if (!link) return c.json({ error: 'Link not found' }, 404)
  const body = await c.req.json<Partial<LinkItem>>()
  if (body.title !== undefined) link.title = body.title.trim()
  if (body.url !== undefined) link.url = body.url.trim()
  if (body.description !== undefined) link.description = body.description.trim()
  if (body.order !== undefined) link.order = body.order
  col.updatedAt = new Date().toISOString()
  return c.json({ ok: true, link })
})

// DELETE /api/collections/:id/links/:linkId
app.delete('/api/collections/:id/links/:linkId', (c) => {
  if (!isAdmin(c)) return c.json({ error: 'Unauthorized' }, 401)
  const col = collections.get(c.req.param('id'))
  if (!col) return c.json({ error: 'Not found' }, 404)
  const linkId = c.req.param('linkId')
  col.links = col.links.filter(l => l.id !== linkId)
  col.updatedAt = new Date().toISOString()
  return c.json({ ok: true })
})

// ===== HTML Pages =====

// Admin page
app.get('/admin', (c) => c.html(adminHtml()))

// Public collection page
app.get('/c/:slug', (c) => {
  const slug = c.req.param('slug')
  return c.html(publicHtml(slug))
})

// Home → redirect to admin
app.get('/', (c) => c.redirect('/admin'))

// ===== HTML Templates =====
function adminHtml(): string {
  return `<!DOCTYPE html>
<html lang="ja" class="">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>LinkDrop — 管理</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"/>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.5.0/css/all.min.css"/>
  <link rel="stylesheet" href="/static/styles.css"/>
</head>
<body class="dark">
  <div class="bg-canvas">
    <div class="bg-orb bg-orb-1"></div>
    <div class="bg-orb bg-orb-2"></div>
    <div class="bg-orb bg-orb-3"></div>
  </div>
  <div class="toast-container" id="toast-container"></div>

  <!-- Login overlay -->
  <div class="login-overlay" id="login-overlay">
    <div class="login-card">
      <div class="login-logo"><i class="fa-solid fa-link"></i></div>
      <h1 class="login-title">LinkDrop</h1>
      <p class="login-sub">管理パネルにアクセス</p>
      <div class="form-group">
        <label class="form-label">パスワード</label>
        <input class="form-input" id="login-pw" type="password" placeholder="パスワードを入力" autocomplete="current-password"/>
      </div>
      <button class="btn-primary" id="login-btn" style="width:100%;margin-top:8px;">
        <i class="fa-solid fa-arrow-right-to-bracket"></i> ログイン
      </button>
      <div class="login-error" id="login-error"></div>
    </div>
  </div>

  <!-- Main Admin Layout -->
  <div class="admin-layout" id="admin-layout" style="display:none;">

    <!-- Sidebar -->
    <aside class="admin-sidebar" id="admin-sidebar">
      <div class="sidebar-logo">
        <div class="header-logo"><i class="fa-solid fa-link"></i></div>
        <span class="header-title">LinkDrop</span>
      </div>
      <nav class="sidebar-nav">
        <button class="sidebar-nav-btn active" data-view="collections">
          <i class="fa-solid fa-layer-group"></i> リンク集一覧
        </button>
        <button class="sidebar-nav-btn" data-view="new">
          <i class="fa-solid fa-plus"></i> 新規作成
        </button>
      </nav>
      <div class="sidebar-bottom">
        <button class="sidebar-nav-btn" id="logout-btn">
          <i class="fa-solid fa-arrow-right-from-bracket"></i> ログアウト
        </button>
      </div>
    </aside>

    <!-- Mobile header -->
    <header class="admin-mobile-header">
      <button class="icon-btn" id="mobile-sidebar-btn"><i class="fa-solid fa-bars"></i></button>
      <span class="header-title">LinkDrop 管理</span>
      <button class="icon-btn" id="logout-btn-mobile"><i class="fa-solid fa-arrow-right-from-bracket"></i></button>
    </header>

    <!-- Sidebar overlay (mobile) -->
    <div class="sidebar-overlay" id="sidebar-overlay"></div>

    <!-- Main content -->
    <main class="admin-main">

      <!-- Collections list view -->
      <section class="admin-view" id="view-collections">
        <div class="view-header">
          <h2 class="view-title">リンク集一覧</h2>
          <button class="btn-primary btn-sm" id="btn-new-from-list">
            <i class="fa-solid fa-plus"></i> 新規作成
          </button>
        </div>
        <div class="collections-grid" id="collections-grid">
          <!-- dynamically filled -->
        </div>
        <div class="empty-state" id="empty-state" style="display:none;">
          <i class="fa-solid fa-layer-group"></i>
          <p>リンク集がまだありません</p>
          <button class="btn-primary" id="empty-new-btn">最初のリンク集を作成</button>
        </div>
      </section>

      <!-- New / Edit collection view -->
      <section class="admin-view" id="view-editor" style="display:none;">
        <div class="view-header">
          <button class="btn-ghost back-btn" id="back-btn"><i class="fa-solid fa-chevron-left"></i> 一覧に戻る</button>
          <h2 class="view-title" id="editor-title">新規リンク集</h2>
          <div class="editor-header-actions">
            <a class="btn-ghost btn-sm" id="preview-link" href="#" target="_blank">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> プレビュー
            </a>
            <button class="btn-primary btn-sm" id="save-col-btn">
              <i class="fa-solid fa-floppy-disk"></i> 保存
            </button>
          </div>
        </div>

        <!-- Collection meta form -->
        <div class="editor-card">
          <h3 class="card-section-title">基本情報</h3>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">タイトル <span class="required">*</span></label>
              <input class="form-input" id="col-title" type="text" placeholder="例: Charon"/>
            </div>
            <div class="form-group">
              <label class="form-label">スラグ (URL用) <span class="required">*</span></label>
              <div class="input-with-prefix">
                <span class="input-prefix">/c/</span>
                <input class="form-input" id="col-slug" type="text" placeholder="charon"/>
              </div>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">説明文</label>
            <textarea class="form-input form-textarea" id="col-description" placeholder="この楽曲/リンク集についての説明..."></textarea>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">カバー絵文字</label>
              <input class="form-input emoji-input" id="col-emoji" type="text" placeholder="🎵" maxlength="2"/>
            </div>
            <div class="form-group">
              <label class="form-label">アクセントカラー</label>
              <div class="color-input-row">
                <input type="color" class="color-swatch" id="col-color-picker" value="#8b6e4e"/>
                <input class="form-input" id="col-color" type="text" placeholder="#8b6e4e" maxlength="7"/>
              </div>
            </div>
          </div>
        </div>

        <!-- Links editor -->
        <div class="editor-card">
          <div class="card-section-header">
            <h3 class="card-section-title">リンク一覧</h3>
            <button class="btn-primary btn-sm" id="add-link-btn">
              <i class="fa-solid fa-plus"></i> リンク追加
            </button>
          </div>
          <div class="links-list" id="links-list">
            <!-- dynamically filled -->
          </div>
          <div class="links-empty" id="links-empty">
            <i class="fa-solid fa-link"></i>
            <span>リンクをまだ追加していません</span>
          </div>
        </div>
      </section>

    </main>
  </div>

  <script src="/static/admin.js"></script>
</body>
</html>`
}

function publicHtml(slug: string): string {
  return `<!DOCTYPE html>
<html lang="ja" class="">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>LinkDrop</title>
  <meta property="og:title" content="LinkDrop"/>
  <meta property="og:type" content="website"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"/>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.5.0/css/all.min.css"/>
  <link rel="stylesheet" href="/static/styles.css"/>
</head>
<body class="dark">
  <div class="bg-canvas">
    <div class="bg-orb bg-orb-1"></div>
    <div class="bg-orb bg-orb-2"></div>
    <div class="bg-orb bg-orb-3"></div>
  </div>

  <div class="public-page" id="public-page">
    <!-- Loading -->
    <div class="public-loading" id="public-loading">
      <div class="loading-spinner"></div>
    </div>

    <!-- Not found -->
    <div class="public-notfound" id="public-notfound" style="display:none;">
      <div class="notfound-emoji">🔍</div>
      <h2>リンク集が見つかりません</h2>
      <p>このURLのリンク集は存在しないか、削除された可能性があります。</p>
    </div>

    <!-- Collection content -->
    <div class="public-content" id="public-content" style="display:none;">
      <div class="public-hero">
        <div class="public-cover" id="pub-cover">🎵</div>
        <h1 class="public-title" id="pub-title">—</h1>
        <p class="public-description" id="pub-desc"></p>
      </div>

      <div class="public-links" id="pub-links">
        <!-- dynamically filled -->
      </div>

      <footer class="public-footer">
        <span>powered by</span>
        <span class="footer-brand">LinkDrop</span>
      </footer>
    </div>
  </div>

  <script>
    window.__SLUG__ = ${JSON.stringify(slug)};
  </script>
  <script src="/static/public.js"></script>
</body>
</html>`
}

export default app

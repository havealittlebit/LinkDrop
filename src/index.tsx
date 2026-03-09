import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'

const app = new Hono()

app.use('/static/*', serveStatic({ root: './public' }))
app.use('/api/*', cors())

// ===== Types =====
interface LinkItem {
  id: string
  title: string
  url: string
  description: string
  order: number
}

interface LinkCollection {
  id: string
  slug: string
  title: string
  description: string
  coverEmoji: string
  accentColor: string
  links: LinkItem[]
  createdAt: string
  updatedAt: string
}

// ===== In-Memory Store =====
const collections: Map<string, LinkCollection> = new Map()

function seedDemo() {
  const demo: LinkCollection = {
    id: 'col_demo',
    slug: 'charon',
    title: 'Charon',
    description: 'ロクデナシ — Charon のストリーミングリンク集',
    coverEmoji: '🎵',
    accentColor: '#6366f1',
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

// ===== Admin Auth =====
const ADMIN_PW = 'rokutunesPin0358tps'
const adminTokens = new Set<string>()

function isAdmin(c: any): boolean {
  const auth = c.req.header('Authorization')
  if (!auth?.startsWith('Bearer ')) return false
  return adminTokens.has(auth.slice(7))
}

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
app.get('/api/collections', (c) => {
  const list = [...collections.values()].map(col => ({
    id: col.id, slug: col.slug, title: col.title,
    description: col.description, coverEmoji: col.coverEmoji,
    accentColor: col.accentColor, linkCount: col.links.length,
    createdAt: col.createdAt, updatedAt: col.updatedAt,
  }))
  return c.json({ collections: list })
})

app.get('/api/collections/:slug', (c) => {
  const slug = c.req.param('slug')
  const col = [...collections.values()].find(x => x.slug === slug)
  if (!col) return c.json({ error: 'Not found' }, 404)
  return c.json(col)
})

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
    accentColor: body.accentColor || '#6366f1',
    links: [],
    createdAt: now,
    updatedAt: now,
  }
  collections.set(col.id, col)
  return c.json({ ok: true, collection: col })
})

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

app.delete('/api/collections/:id', (c) => {
  if (!isAdmin(c)) return c.json({ error: 'Unauthorized' }, 401)
  const id = c.req.param('id')
  if (!collections.has(id)) return c.json({ error: 'Not found' }, 404)
  collections.delete(id)
  return c.json({ ok: true })
})

// ===== Links =====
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
app.get('/admin', (c) => c.html(adminHtml()))
app.get('/c/:slug', (c) => c.html(publicHtml(c.req.param('slug'))))
app.get('/', (c) => c.redirect('/admin'))

// ===== HTML Templates =====
function head(title: string, extra = ''): string {
  return `<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Noto+Sans+JP:wght@400;500;700;900&display=swap" rel="stylesheet"/>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.5.0/css/all.min.css"/>
  <link rel="stylesheet" href="/static/styles.css"/>
  ${extra}
</head>`
}

function adminHtml(): string {
  return `<!DOCTYPE html>
<html lang="ja">
${head('LinkDrop — 管理')}
<body>
  <div class="toast-wrap" id="toast-wrap"></div>

  <!-- Login -->
  <div class="login-page" id="login-page" style="display:none;">
    <div class="login-box">
      <div class="login-icon-wrap">
        <div class="login-icon"><i class="fa-solid fa-link"></i></div>
      </div>
      <div class="login-head">
        <h1>LinkDrop</h1>
        <p>管理パネルにログイン</p>
      </div>
      <div class="fg">
        <label class="fl">パスワード</label>
        <input class="fi" id="login-pw" type="password" placeholder="パスワードを入力" autocomplete="current-password"/>
      </div>
      <button class="btn btn-primary" id="login-btn" style="width:100%;">
        <i class="fa-solid fa-arrow-right-to-bracket"></i> ログイン
      </button>
      <div class="login-err" id="login-err"></div>
    </div>
  </div>

  <!-- Admin Shell -->
  <div class="app-shell" id="app-shell" style="display:none;">

    <!-- Sidebar -->
    <aside class="sidebar" id="sidebar">
      <div class="sb-inner">
        <div class="sb-brand">
          <div class="sb-brand-icon"><i class="fa-solid fa-link"></i></div>
          <span class="sb-brand-name">LinkDrop</span>
        </div>
        <nav class="sb-nav">
          <div class="sb-label">メニュー</div>
          <button class="sb-btn active" data-view="list" id="nav-list">
            <span class="sb-icon"><i class="fa-solid fa-layer-group"></i></span> リンク集一覧
          </button>
          <button class="sb-btn" data-view="new" id="nav-new">
            <span class="sb-icon"><i class="fa-solid fa-plus"></i></span> 新規作成
          </button>
        </nav>
        <div class="sb-foot">
          <button class="sb-btn" id="logout-btn">
            <span class="sb-icon"><i class="fa-solid fa-arrow-right-from-bracket"></i></span> ログアウト
          </button>
        </div>
      </div>
    </aside>

    <!-- Sidebar overlay -->
    <div class="sb-overlay" id="sb-overlay"></div>

    <!-- Main -->
    <div class="main-area">

      <!-- Topbar (mobile) -->
      <header class="topbar">
        <button class="btn-icon" id="menu-btn"><i class="fa-solid fa-bars"></i></button>
        <span class="topbar-name">LinkDrop 管理</span>
        <button class="btn-icon" id="logout-btn-m"><i class="fa-solid fa-arrow-right-from-bracket"></i></button>
      </header>

      <div class="main-content">

        <!-- View: List -->
        <div id="view-list">
          <div class="page-hd">
            <h2 class="page-hd-title">リンク集一覧</h2>
            <div class="page-hd-acts">
              <button class="btn btn-primary btn-sm" id="btn-new">
                <i class="fa-solid fa-plus"></i> 新規作成
              </button>
            </div>
          </div>
          <div class="col-grid" id="col-grid"></div>
          <div class="empty-st" id="empty-st" style="display:none;">
            <div class="empty-icon"><i class="fa-solid fa-layer-group"></i></div>
            <h3>リンク集がありません</h3>
            <p>最初のリンク集を作成しましょう</p>
            <button class="btn btn-primary" id="empty-btn">
              <i class="fa-solid fa-plus"></i> リンク集を作成
            </button>
          </div>
        </div>

        <!-- View: Editor -->
        <div id="view-editor" style="display:none;">
          <div class="page-hd">
            <button class="btn btn-ghost btn-sm" id="back-btn">
              <i class="fa-solid fa-chevron-left"></i> 一覧
            </button>
            <h2 class="page-hd-title" id="editor-ttl">新規リンク集</h2>
            <div class="page-hd-acts">
              <a class="btn btn-ghost btn-sm" id="preview-link" href="#" target="_blank" style="display:none;">
                <i class="fa-solid fa-arrow-up-right-from-square"></i> プレビュー
              </a>
              <button class="btn btn-primary btn-sm" id="save-btn">
                <i class="fa-solid fa-floppy-disk"></i> 保存
              </button>
            </div>
          </div>

          <div class="editor-sect">
            <!-- Meta card -->
            <div class="editor-card">
              <div class="ec-hd">
                <span class="ec-title">基本情報</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:14px;">
                <div class="fgrid">
                  <div class="fg">
                    <label class="fl">タイトル <span class="req">*</span></label>
                    <input class="fi" id="col-title" type="text" placeholder="例: Charon"/>
                  </div>
                  <div class="fg">
                    <label class="fl">スラグ (URL) <span class="req">*</span></label>
                    <div class="fi-affix">
                      <span class="fi-prefix">/c/</span>
                      <input class="fi" id="col-slug" type="text" placeholder="charon"/>
                    </div>
                  </div>
                </div>
                <div class="fg">
                  <label class="fl">説明文</label>
                  <textarea class="fi" id="col-desc" placeholder="この楽曲/リンク集についての説明"></textarea>
                </div>
                <div class="fgrid">
                  <div class="fg">
                    <label class="fl">カバー絵文字</label>
                    <input class="fi emoji-fi" id="col-emoji" type="text" placeholder="🎵" maxlength="2"/>
                  </div>
                  <div class="fg">
                    <label class="fl">アクセントカラー</label>
                    <div class="color-row">
                      <input type="color" class="color-sw" id="col-color-sw" value="#6366f1"/>
                      <input class="fi" id="col-color" type="text" placeholder="#6366f1" maxlength="7" style="flex:1;"/>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Links card -->
            <div class="editor-card">
              <div class="ec-hd">
                <span class="ec-title">リンク一覧</span>
                <button class="btn btn-primary btn-sm" id="add-link-btn">
                  <i class="fa-solid fa-plus"></i> 追加
                </button>
              </div>
              <div id="links-list"></div>
              <div class="links-empty" id="links-empty">
                <i class="fa-solid fa-link"></i>
                <span>リンクがまだありません</span>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  </div>

  <script src="/static/admin.js"></script>
</body>
</html>`
}

function publicHtml(slug: string): string {
  return `<!DOCTYPE html>
<html lang="ja">
${head('LinkDrop', `<meta property="og:type" content="website"/>`)}
<body>
  <!-- Loading -->
  <div class="pub-loading" id="pub-loading">
    <div class="spinner"></div>
  </div>

  <!-- Not found -->
  <div class="pub-page" id="pub-notfound" style="display:none;">
    <div class="pub-notfound">
      <div class="pub-notfound-icon">🔍</div>
      <h2>リンク集が見つかりません</h2>
      <p>このURLのリンク集は存在しないか削除された可能性があります。</p>
    </div>
  </div>

  <!-- Content -->
  <div class="pub-page" id="pub-content" style="display:none;">
    <div class="pub-content">
      <div class="pub-hero">
        <div class="pub-cover" id="pub-cover">🎵</div>
        <h1 class="pub-title" id="pub-title">—</h1>
        <p class="pub-desc" id="pub-desc"></p>
      </div>
      <div class="pub-links" id="pub-links"></div>
      <footer class="pub-footer">
        <span>powered by</span>
        <span class="pub-footer-brand">LinkDrop</span>
      </footer>
    </div>
  </div>

  <script>window.__SLUG__ = ${JSON.stringify(slug)};</script>
  <script src="/static/public.js"></script>
</body>
</html>`
}

export default app

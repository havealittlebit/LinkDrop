import { Hono } from 'hono'
import { serveStatic } from 'hono/cloudflare-workers'
import { cors } from 'hono/cors'

const app = new Hono()

app.use('/static/*', serveStatic({ root: './public' }))
app.use('/api/*', cors())

// ----- In-memory store (KV 未設定時のフォールバック) -----
interface LinkItem {
  id: string
  title: string
  url: string
  icon: string
  order: number
}

interface ProfileData {
  name: string
  bio: string
  avatarText: string
  links: LinkItem[]
}

const defaultProfile: ProfileData = {
  name: 'Your Name',
  bio: 'A short description about you',
  avatarText: 'YN',
  links: [
    { id: '1', title: 'Twitter / X', url: 'https://twitter.com', icon: 'twitter', order: 1 },
    { id: '2', title: 'Instagram', url: 'https://instagram.com', icon: 'instagram', order: 2 },
    { id: '3', title: 'YouTube', url: 'https://youtube.com', icon: 'youtube', order: 3 },
    { id: '4', title: 'SoundCloud', url: 'https://soundcloud.com', icon: 'soundcloud', order: 4 },
    { id: '5', title: 'Spotify', url: 'https://spotify.com', icon: 'spotify', order: 5 },
  ]
}

// ---- API Routes ----

app.get('/api/profile', (c) => {
  return c.json(defaultProfile)
})

// ---- Main page (SPA shell) ----
app.get('/', (c) => {
  return c.html(
    `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>LinkDrop</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@300;400;500;600&family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" />
  <link rel="stylesheet" href="/static/style.css" />
</head>
<body>
  <!-- 背景エフェクト -->
  <div class="bg-overlay"></div>
  <div class="noise-overlay"></div>
  <canvas id="particle-canvas"></canvas>

  <div class="container">
    <!-- プロフィールセクション -->
    <header class="profile-section" id="profile-section">
      <div class="avatar" id="avatar-display">YN</div>
      <h1 class="profile-name" id="profile-name">Your Name</h1>
      <p class="profile-bio" id="profile-bio">A short description about you</p>
    </header>

    <!-- リンクリスト -->
    <main class="links-section" id="links-section">
      <!-- JS で動的生成 -->
    </main>

    <!-- 編集モードトグル -->
    <button class="edit-toggle" id="edit-toggle" title="編集モード">
      <i class="fas fa-pen"></i>
    </button>

    <!-- 編集モーダル -->
    <div class="modal-backdrop" id="modal-backdrop"></div>
    <div class="modal" id="edit-modal">
      <div class="modal-header">
        <h2 class="modal-title">プロフィール編集</h2>
        <button class="modal-close" id="modal-close"><i class="fas fa-times"></i></button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">名前</label>
          <input class="form-input" id="edit-name" type="text" placeholder="Your Name" />
        </div>
        <div class="form-group">
          <label class="form-label">自己紹介</label>
          <textarea class="form-input form-textarea" id="edit-bio" placeholder="A short description..."></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">アバターイニシャル</label>
          <input class="form-input" id="edit-avatar" type="text" placeholder="YN" maxlength="2" />
        </div>

        <div class="links-editor-header">
          <span class="form-label">リンク一覧</span>
          <button class="btn-add-link" id="btn-add-link"><i class="fas fa-plus"></i> 追加</button>
        </div>
        <div id="links-editor-list">
          <!-- 動的生成 -->
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn-save" id="btn-save">保存する</button>
      </div>
    </div>

    <footer class="site-footer">
      <span>powered by</span>
      <span class="footer-brand">LinkDrop</span>
    </footer>
  </div>

  <script src="/static/app.js"></script>
</body>
</html>`
  )
})

export default app

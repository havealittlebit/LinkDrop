/* ============================================
   LinkDrop — app.js (Frontend Logic)
   ============================================ */

// ---- Icon Map ----
const ICON_MAP = {
  twitter:    { fa: 'fab fa-x-twitter',   label: 'Twitter / X' },
  instagram:  { fa: 'fab fa-instagram',   label: 'Instagram' },
  youtube:    { fa: 'fab fa-youtube',     label: 'YouTube' },
  tiktok:     { fa: 'fab fa-tiktok',      label: 'TikTok' },
  soundcloud: { fa: 'fab fa-soundcloud',  label: 'SoundCloud' },
  spotify:    { fa: 'fab fa-spotify',     label: 'Spotify' },
  applemusic: { fa: 'fab fa-apple',       label: 'Apple Music' },
  github:     { fa: 'fab fa-github',      label: 'GitHub' },
  facebook:   { fa: 'fab fa-facebook-f',  label: 'Facebook' },
  linkedin:   { fa: 'fab fa-linkedin-in', label: 'LinkedIn' },
  twitch:     { fa: 'fab fa-twitch',      label: 'Twitch' },
  discord:    { fa: 'fab fa-discord',     label: 'Discord' },
  website:    { fa: 'fas fa-globe',       label: 'Website' },
  email:      { fa: 'fas fa-envelope',    label: 'Email' },
  link:       { fa: 'fas fa-link',        label: 'その他' },
}

// ---- State ----
let profile = null

// ---- Storage Helpers ----
function loadProfile() {
  const saved = localStorage.getItem('linkdrop_profile')
  if (saved) {
    try { return JSON.parse(saved) } catch (_) {}
  }
  return null
}

function saveProfileLocal(data) {
  localStorage.setItem('linkdrop_profile', JSON.stringify(data))
}

// ---- Render Profile ----
function renderProfile(data) {
  document.getElementById('avatar-display').textContent = data.avatarText || 'YN'
  document.getElementById('profile-name').textContent   = data.name || 'Your Name'
  document.getElementById('profile-bio').textContent    = data.bio  || ''
}

// ---- Render Links ----
function renderLinks(links) {
  const section = document.getElementById('links-section')
  section.innerHTML = ''

  const sorted = [...links].sort((a, b) => (a.order || 0) - (b.order || 0))

  // Add divider
  const divider = document.createElement('div')
  divider.className = 'divider'
  section.appendChild(divider)

  sorted.forEach(link => {
    const iconInfo = ICON_MAP[link.icon] || ICON_MAP.link
    const card = document.createElement('a')
    card.className = 'link-card'
    card.href = link.url || '#'
    card.target = '_blank'
    card.rel = 'noopener noreferrer'
    card.innerHTML = `
      <div class="link-icon"><i class="${iconInfo.fa}"></i></div>
      <div class="link-text">
        <div class="link-title">${escapeHtml(link.title)}</div>
        <div class="link-url">${escapeHtml(link.url)}</div>
      </div>
      <i class="fas fa-arrow-right link-arrow"></i>
    `
    section.appendChild(card)
  })
}

// ---- Edit Modal ----
function openModal() {
  document.getElementById('edit-name').value    = profile.name       || ''
  document.getElementById('edit-bio').value     = profile.bio        || ''
  document.getElementById('edit-avatar').value  = profile.avatarText || ''
  renderLinksEditor(profile.links || [])

  document.getElementById('modal-backdrop').classList.add('open')
  document.getElementById('edit-modal').classList.add('open')
  document.getElementById('edit-toggle').classList.add('active')
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.remove('open')
  document.getElementById('edit-modal').classList.remove('open')
  document.getElementById('edit-toggle').classList.remove('active')
}

// ---- Links Editor ----
function renderLinksEditor(links) {
  const list = document.getElementById('links-editor-list')
  list.innerHTML = ''
  const sorted = [...links].sort((a, b) => (a.order || 0) - (b.order || 0))
  sorted.forEach((link, idx) => {
    list.appendChild(createLinkEditorItem(link, idx))
  })
}

function createLinkEditorItem(link, idx) {
  const item = document.createElement('div')
  item.className = 'link-editor-item'
  item.dataset.id = link.id

  const iconOptions = Object.entries(ICON_MAP).map(([k, v]) =>
    `<option value="${k}" ${link.icon === k ? 'selected' : ''}>${v.label}</option>`
  ).join('')

  item.innerHTML = `
    <div class="link-editor-row">
      <div class="form-group">
        <label class="form-label">タイトル</label>
        <input class="form-input link-title-input" type="text" value="${escapeHtml(link.title)}" placeholder="タイトル" />
      </div>
      <div class="form-group">
        <label class="form-label">アイコン</label>
        <select class="icon-select link-icon-input">${iconOptions}</select>
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">URL</label>
      <input class="form-input link-url-input" type="url" value="${escapeHtml(link.url)}" placeholder="https://..." />
    </div>
    <div class="link-editor-actions">
      <button class="btn-icon" title="上に移動" data-action="up">
        <i class="fas fa-chevron-up"></i>
      </button>
      <button class="btn-icon" title="下に移動" data-action="down">
        <i class="fas fa-chevron-down"></i>
      </button>
      <button class="btn-icon danger" title="削除" data-action="delete">
        <i class="fas fa-trash"></i>
      </button>
    </div>
  `

  // Up / Down / Delete actions
  item.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action
      const list   = document.getElementById('links-editor-list')
      const items  = [...list.children]
      const i      = items.indexOf(item)

      if (action === 'delete') {
        item.style.opacity = '0'
        item.style.transform = 'translateX(20px)'
        item.style.transition = '0.3s ease'
        setTimeout(() => item.remove(), 300)
      } else if (action === 'up' && i > 0) {
        list.insertBefore(item, items[i - 1])
      } else if (action === 'down' && i < items.length - 1) {
        list.insertBefore(items[i + 1], item)
      }
    })
  })

  return item
}

// ---- Add Link ----
function addNewLink() {
  const newLink = {
    id:    `link_${Date.now()}`,
    title: '',
    url:   '',
    icon:  'link',
    order: 999
  }
  const list = document.getElementById('links-editor-list')
  const item = createLinkEditorItem(newLink, list.children.length)
  list.appendChild(item)
  // Scroll to new item
  item.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  item.querySelector('.link-title-input').focus()
}

// ---- Collect Editor Data ----
function collectEditorLinks() {
  const items = document.querySelectorAll('#links-editor-list .link-editor-item')
  return [...items].map((item, idx) => ({
    id:    item.dataset.id,
    title: item.querySelector('.link-title-input').value.trim(),
    url:   item.querySelector('.link-url-input').value.trim(),
    icon:  item.querySelector('.link-icon-input').value,
    order: idx + 1
  })).filter(l => l.title || l.url)
}

// ---- Save ----
function saveProfile() {
  const updated = {
    name:       document.getElementById('edit-name').value.trim()   || profile.name,
    bio:        document.getElementById('edit-bio').value.trim()    || profile.bio,
    avatarText: (document.getElementById('edit-avatar').value.trim().slice(0, 2) || profile.avatarText).toUpperCase(),
    links:      collectEditorLinks()
  }

  profile = updated
  saveProfileLocal(profile)
  renderProfile(profile)
  renderLinks(profile.links)
  closeModal()
  showToast('保存しました')
}

// ---- Toast ----
function showToast(msg) {
  let toast = document.querySelector('.toast')
  if (!toast) {
    toast = document.createElement('div')
    toast.className = 'toast'
    document.body.appendChild(toast)
  }
  toast.textContent = msg
  toast.classList.add('show')
  setTimeout(() => toast.classList.remove('show'), 2400)
}

// ---- Particle Canvas ----
function initParticles() {
  const canvas = document.getElementById('particle-canvas')
  const ctx = canvas.getContext('2d')

  let W = 0, H = 0
  const particles = []

  function resize() {
    W = canvas.width  = window.innerWidth
    H = canvas.height = window.innerHeight
  }
  resize()
  window.addEventListener('resize', resize)

  function spawnParticle() {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.2 + 0.3,
      dx: (Math.random() - 0.5) * 0.2,
      dy: -Math.random() * 0.3 - 0.05,
      alpha: Math.random() * 0.4 + 0.1,
      dAlpha: (Math.random() - 0.5) * 0.003
    }
  }

  for (let i = 0; i < 60; i++) particles.push(spawnParticle())

  function draw() {
    ctx.clearRect(0, 0, W, H)
    particles.forEach(p => {
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(201, 169, 110, ${p.alpha})`
      ctx.fill()

      p.x     += p.dx
      p.y     += p.dy
      p.alpha += p.dAlpha

      if (p.alpha < 0.02 || p.alpha > 0.55) p.dAlpha *= -1
      if (p.y < -10) { p.y = H + 10 }
      if (p.x < -10) { p.x = W + 10 }
      if (p.x > W + 10) { p.x = -10 }
    })
    requestAnimationFrame(draw)
  }
  draw()
}

// ---- Escape HTML ----
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// ---- Init ----
async function init() {
  // Load from localStorage first, then API
  const saved = loadProfile()
  if (saved) {
    profile = saved
  } else {
    try {
      const res  = await fetch('/api/profile')
      profile    = await res.json()
    } catch (_) {
      profile = {
        name: 'Your Name',
        bio: 'A short description about you',
        avatarText: 'YN',
        links: []
      }
    }
  }

  renderProfile(profile)
  renderLinks(profile.links)

  // Edit toggle
  document.getElementById('edit-toggle').addEventListener('click', openModal)
  document.getElementById('modal-close').addEventListener('click', closeModal)
  document.getElementById('modal-backdrop').addEventListener('click', closeModal)
  document.getElementById('btn-add-link').addEventListener('click', addNewLink)
  document.getElementById('btn-save').addEventListener('click', saveProfile)

  // Keyboard shortcut: Escape to close
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal()
  })

  // Particles
  initParticles()
}

document.addEventListener('DOMContentLoaded', init)

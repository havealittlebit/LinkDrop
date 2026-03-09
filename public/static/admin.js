// ===== LinkDrop Admin JS =====

let adminToken = localStorage.getItem('ld_token') || null;
let currentCol = null;   // collection being edited
let editLinks  = [];     // working copy of links

// ===== Utils =====
const $ = id => document.getElementById(id);
const esc = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function toast(msg, isErr = false) {
    const wrap = $('toast-wrap');
    const el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' err' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
        el.classList.add('fade');
        setTimeout(() => el.remove(), 280);
    }, 2600);
}

function hdrs() {
    return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` };
}

// ===== Auth =====
async function doLogin() {
    const pw  = $('login-pw').value;
    const btn = $('login-btn');
    btn.disabled = true; btn.textContent = '確認中...';
    try {
        const r = await fetch('/api/admin/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: pw })
        });
        const d = await r.json();
        if (d.ok) {
            adminToken = d.token;
            localStorage.setItem('ld_token', adminToken);
            showShell();
        } else {
            $('login-err').textContent = 'パスワードが正しくありません';
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i> ログイン';
        }
    } catch {
        $('login-err').textContent = 'エラーが発生しました';
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i> ログイン';
    }
}

async function checkToken() {
    if (!adminToken) return false;
    try {
        const r = await fetch('/api/collections', { headers: hdrs() });
        return r.ok;
    } catch { return false; }
}

async function doLogout() {
    try { await fetch('/api/admin/logout', { method: 'POST', headers: hdrs() }); } catch {}
    adminToken = null;
    localStorage.removeItem('ld_token');
    location.reload();
}

// ===== Views =====
function showShell() {
    $('login-page').style.display = 'none';
    $('app-shell').style.display = 'flex';
    showList();
}

function showView(name) {
    $('view-list').style.display   = name === 'list'   ? 'block' : 'none';
    $('view-editor').style.display = name === 'editor' ? 'block' : 'none';
    $('nav-list').classList.toggle('active', name === 'list');
    $('nav-new').classList.toggle('active',  name === 'editor');
    closeSidebar();
}

// ===== Collections List =====
async function showList() {
    showView('list');
    try {
        const r = await fetch('/api/collections', { headers: hdrs() });
        const d = await r.json();
        renderGrid(d.collections || []);
    } catch { toast('取得に失敗しました', true); }
}

function renderGrid(list) {
    const grid  = $('col-grid');
    const empty = $('empty-st');
    grid.innerHTML = '';

    if (!list.length) {
        grid.style.display  = 'none';
        empty.style.display = 'flex';
        return;
    }
    grid.style.display  = 'grid';
    empty.style.display = 'none';

    list.forEach(col => {
        const card = document.createElement('div');
        card.className = 'col-card';
        card.style.setProperty('--cc-accent', col.accentColor || '#6366f1');
        card.innerHTML = `
          <div class="col-card-acts">
            <button class="cc-act-btn" title="プレビュー" data-act="preview" data-slug="${esc(col.slug)}">
              <i class="fa-solid fa-arrow-up-right-from-square"></i>
            </button>
            <button class="cc-act-btn del" title="削除" data-act="del" data-id="${esc(col.id)}" data-title="${esc(col.title)}">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
          <div class="col-card-emoji">${esc(col.coverEmoji || '🎵')}</div>
          <div class="col-card-title">${esc(col.title)}</div>
          <div class="col-card-desc">${esc(col.description || '説明なし')}</div>
          <div class="col-card-foot">
            <span class="col-card-badge"><i class="fa-solid fa-link"></i> ${col.linkCount} 件</span>
            <span class="col-card-slug">/c/${esc(col.slug)}</span>
          </div>
        `;

        card.addEventListener('click', e => {
            if (e.target.closest('[data-act]')) return;
            openEditor(col.id);
        });
        card.querySelectorAll('[data-act]').forEach(btn => {
            btn.addEventListener('click', async e => {
                e.stopPropagation();
                if (btn.dataset.act === 'preview') {
                    window.open(`/c/${btn.dataset.slug}`, '_blank');
                } else if (btn.dataset.act === 'del') {
                    confirmDel(btn.dataset.id, btn.dataset.title);
                }
            });
        });
        grid.appendChild(card);
    });
}

function confirmDel(id, title) {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-modal-overlay';
    overlay.innerHTML = `
      <div class="confirm-modal">
        <div class="confirm-modal-title">リンク集を削除しますか？</div>
        <div class="confirm-modal-body">「${esc(title)}」を削除します。この操作は取り消せません。</div>
        <div class="confirm-modal-actions">
          <button class="btn btn-ghost btn-sm" id="cm-cancel">キャンセル</button>
          <button class="btn btn-danger btn-sm" id="cm-ok"><i class="fa-solid fa-trash"></i> 削除する</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#cm-cancel').onclick = () => overlay.remove();
    overlay.querySelector('#cm-ok').onclick = async () => { overlay.remove(); await deleteCol(id); };
}

async function deleteCol(id) {
    try {
        const r = await fetch(`/api/collections/${id}`, { method: 'DELETE', headers: hdrs() });
        if (r.ok) { toast('削除しました'); showList(); }
        else toast('削除に失敗しました', true);
    } catch { toast('削除に失敗しました', true); }
}

// ===== Editor =====
async function openEditor(id = null) {
    currentCol = null; editLinks = [];

    if (id) {
        try {
            const r = await fetch(`/api/collections/${id}`, { headers: hdrs() });
            const d = await r.json();
            if (d.error) { toast('取得に失敗', true); return; }
            currentCol = d;
            editLinks = JSON.parse(JSON.stringify(d.links || []));
        } catch { toast('取得に失敗', true); return; }
    }

    $('editor-ttl').textContent = id ? 'リンク集を編集' : '新規リンク集';
    $('col-title').value    = currentCol?.title       || '';
    $('col-slug').value     = currentCol?.slug        || '';
    $('col-desc').value     = currentCol?.description || '';
    $('col-emoji').value    = currentCol?.coverEmoji  || '🎵';
    const color = currentCol?.accentColor || '#6366f1';
    $('col-color').value    = color;
    $('col-color-sw').value = color;

    const pl = $('preview-link');
    if (currentCol?.slug) {
        pl.href = `/c/${currentCol.slug}`;
        pl.style.display = 'inline-flex';
    } else {
        pl.style.display = 'none';
    }

    // Auto slug
    $('col-title').oninput = () => {
        if (!currentCol) {
            $('col-slug').value = $('col-title').value
                .toLowerCase().trim()
                .replace(/[^\w\s-]/g,'')
                .replace(/\s+/g,'-')
                .replace(/-+/g,'-');
        }
    };
    // Color sync
    $('col-color-sw').oninput = () => { $('col-color').value = $('col-color-sw').value; };
    $('col-color').oninput = () => {
        const v = $('col-color').value;
        if (/^#[0-9a-f]{6}$/i.test(v)) $('col-color-sw').value = v;
    };

    renderLinks();
    showView('editor');
}

function renderLinks() {
    const list  = $('links-list');
    const empty = $('links-empty');
    list.innerHTML = '';
    const sorted = [...editLinks].sort((a,b) => (a.order||0) - (b.order||0));
    if (!sorted.length) { empty.style.display = 'flex'; return; }
    empty.style.display = 'none';

    sorted.forEach((link, idx) => {
        const item = document.createElement('div');
        item.className = 'lk-item';
        item.dataset.id = link.id;
        item.innerHTML = `
          <div class="lk-row">
            <div class="fg">
              <label class="fl">タイトル</label>
              <input class="fi lk-title" type="text" value="${esc(link.title)}" placeholder="例: Spotify"/>
            </div>
            <div class="fg">
              <label class="fl">URL</label>
              <input class="fi lk-url" type="url" value="${esc(link.url)}" placeholder="https://..."/>
            </div>
          </div>
          <div class="fg">
            <label class="fl">サブテキスト（任意）</label>
            <input class="fi lk-desc" type="text" value="${esc(link.description)}" placeholder="今すぐ聴く など"/>
          </div>
          <div class="lk-acts">
            <button class="btn btn-ghost btn-sm lk-up" title="上へ"><i class="fa-solid fa-chevron-up"></i></button>
            <button class="btn btn-ghost btn-sm lk-dn" title="下へ"><i class="fa-solid fa-chevron-down"></i></button>
            <button class="btn btn-danger btn-sm lk-del"><i class="fa-solid fa-trash"></i> 削除</button>
          </div>
        `;
        item.querySelector('.lk-title').oninput = e => { link.title = e.target.value; };
        item.querySelector('.lk-url').oninput   = e => { link.url   = e.target.value; };
        item.querySelector('.lk-desc').oninput  = e => { link.description = e.target.value; };
        item.querySelector('.lk-up').onclick = () => {
            const i = editLinks.findIndex(l => l.id === link.id);
            if (i > 0) {
                [editLinks[i-1], editLinks[i]] = [editLinks[i], editLinks[i-1]];
                editLinks.forEach((l,j) => l.order = j+1);
                renderLinks();
            }
        };
        item.querySelector('.lk-dn').onclick = () => {
            const i = editLinks.findIndex(l => l.id === link.id);
            if (i < editLinks.length-1) {
                [editLinks[i], editLinks[i+1]] = [editLinks[i+1], editLinks[i]];
                editLinks.forEach((l,j) => l.order = j+1);
                renderLinks();
            }
        };
        item.querySelector('.lk-del').onclick = () => {
            editLinks = editLinks.filter(l => l.id !== link.id);
            editLinks.forEach((l,j) => l.order = j+1);
            renderLinks();
        };
        list.appendChild(item);
    });
}

function addLink() {
    editLinks.push({
        id: 'lk_' + Date.now(),
        title: '', url: '', description: '',
        order: editLinks.length + 1,
    });
    renderLinks();
    setTimeout(() => {
        const items = $('links-list').querySelectorAll('.lk-item');
        const last  = items[items.length-1];
        if (last) {
            last.querySelector('.lk-title')?.focus();
            last.scrollIntoView({ behavior:'smooth', block:'nearest' });
        }
    }, 50);
}

async function saveCollection() {
    const title = $('col-title').value.trim();
    const slug  = $('col-slug').value.trim().toLowerCase().replace(/[^a-z0-9-]/g,'-');
    if (!title) { toast('タイトルを入力してください', true); $('col-title').focus(); return; }
    if (!slug)  { toast('スラグを入力してください', true); $('col-slug').focus(); return; }

    // Sync DOM values
    $('links-list').querySelectorAll('.lk-item').forEach(item => {
        const link = editLinks.find(l => l.id === item.dataset.id);
        if (link) {
            link.title       = item.querySelector('.lk-title')?.value.trim() || link.title;
            link.url         = item.querySelector('.lk-url')?.value.trim()   || link.url;
            link.description = item.querySelector('.lk-desc')?.value.trim()  || link.description;
        }
    });

    const payload = {
        title, slug,
        description: $('col-desc').value.trim(),
        coverEmoji:  $('col-emoji').value || '🎵',
        accentColor: $('col-color').value || '#6366f1',
        links: editLinks.map((l,i) => ({ ...l, order: i+1 })),
    };

    const btn = $('save-btn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 保存中...';

    try {
        const url = currentCol ? `/api/collections/${currentCol.id}` : '/api/collections';
        const method = currentCol ? 'PUT' : 'POST';
        const r = await fetch(url, { method, headers: hdrs(), body: JSON.stringify(payload) });
        const d = await r.json();
        if (d.ok) {
            toast(currentCol ? '保存しました ✓' : '作成しました ✓');
            currentCol = d.collection;
            editLinks  = d.collection.links || [];
            $('editor-ttl').textContent = 'リンク集を編集';
            const pl = $('preview-link');
            pl.href = `/c/${d.collection.slug}`;
            pl.style.display = 'inline-flex';
        } else {
            toast(d.error || '保存に失敗しました', true);
        }
    } catch { toast('保存に失敗しました', true); }

    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> 保存';
}

// ===== Sidebar (mobile) =====
function openSidebar() {
    $('sidebar').classList.add('open');
    $('sb-overlay').classList.add('open');
    document.body.style.overflow = 'hidden';
}
function closeSidebar() {
    $('sidebar').classList.remove('open');
    $('sb-overlay').classList.remove('open');
    document.body.style.overflow = '';
}

// ===== Init =====
async function init() {
    // Login
    $('login-btn').addEventListener('click', doLogin);
    $('login-pw').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

    // Logout
    $('logout-btn').addEventListener('click', doLogout);
    $('logout-btn-m')?.addEventListener('click', doLogout);

    // Nav
    $('nav-list').addEventListener('click', () => showList());
    $('nav-new').addEventListener('click',  () => openEditor(null));

    // Editor buttons
    $('btn-new').addEventListener('click',   () => openEditor(null));
    $('empty-btn').addEventListener('click', () => openEditor(null));
    $('back-btn').addEventListener('click',  () => showList());
    $('save-btn').addEventListener('click',  () => saveCollection());
    $('add-link-btn').addEventListener('click', () => addLink());
    $('preview-link').addEventListener('click', e => {
        const href = e.currentTarget.getAttribute('href');
        if (!href || href === '#') { e.preventDefault(); toast('先に保存してください', true); }
    });

    // Mobile sidebar
    $('menu-btn')?.addEventListener('click', openSidebar);
    $('sb-overlay').addEventListener('click', closeSidebar);

    // Check token
    if (adminToken) {
        const ok = await checkToken();
        if (ok) { showShell(); return; }
        adminToken = null; localStorage.removeItem('ld_token');
    }
    $('login-page').style.display = 'flex';
}

document.addEventListener('DOMContentLoaded', init);

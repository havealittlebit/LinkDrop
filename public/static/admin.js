// ===== LinkDrop Admin JS =====

const API = '';
let adminToken = localStorage.getItem('ld_admin_token') || null;
let currentCollection = null; // collection being edited
let editingLinks = [];        // local copy of links while editing

// ===== Utilities =====
const $ = id => document.getElementById(id);
const esc = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function toast(msg, isError = false) {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' error' : '');
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
        el.classList.add('fade-out');
        setTimeout(() => el.remove(), 300);
    }, 2600);
}

function authHeaders() {
    return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` };
}

// ===== Login =====
async function doLogin() {
    const pw = $('login-pw').value;
    const btn = $('login-btn');
    btn.disabled = true; btn.textContent = '確認中...';
    try {
        const res = await fetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: pw })
        });
        const data = await res.json();
        if (data.ok) {
            adminToken = data.token;
            localStorage.setItem('ld_admin_token', adminToken);
            showAdminLayout();
        } else {
            $('login-error').textContent = 'パスワードが正しくありません';
            btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i> ログイン';
        }
    } catch (e) {
        $('login-error').textContent = 'エラーが発生しました';
        btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i> ログイン';
    }
}

async function verifyToken() {
    if (!adminToken) return false;
    try {
        const res = await fetch('/api/collections', { headers: authHeaders() });
        return res.ok;
    } catch { return false; }
}

async function doLogout() {
    try { await fetch('/api/admin/logout', { method: 'POST', headers: authHeaders() }); } catch {}
    adminToken = null;
    localStorage.removeItem('ld_admin_token');
    location.reload();
}

// ===== Layout Switch =====
function showAdminLayout() {
    $('login-overlay').style.display = 'none';
    $('admin-layout').style.display = 'flex';
    loadCollections();
}

function showView(name) {
    document.querySelectorAll('.admin-view').forEach(v => v.style.display = 'none');
    const v = $(`view-${name}`);
    if (v) v.style.display = 'block';
    document.querySelectorAll('.sidebar-nav-btn[data-view]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === name);
    });
}

// ===== Collections =====
async function loadCollections() {
    showView('collections');
    try {
        const res = await fetch('/api/collections', { headers: authHeaders() });
        const data = await res.json();
        renderCollectionGrid(data.collections || []);
    } catch (e) { toast('リンク集の取得に失敗しました', true); }
}

function renderCollectionGrid(list) {
    const grid = $('collections-grid');
    const empty = $('empty-state');
    grid.innerHTML = '';

    if (!list.length) {
        grid.style.display = 'none';
        empty.style.display = 'flex';
        return;
    }

    grid.style.display = 'grid';
    empty.style.display = 'none';

    list.forEach(col => {
        const card = document.createElement('div');
        card.className = 'collection-card';
        card.style.setProperty('--col-accent', col.accentColor || '#8b6e4e');
        card.innerHTML = `
            <div class="collection-card-actions">
                <button class="card-action-btn" title="プレビュー" data-action="preview" data-slug="${esc(col.slug)}">
                    <i class="fa-solid fa-arrow-up-right-from-square"></i>
                </button>
                <button class="card-action-btn delete" title="削除" data-action="delete" data-id="${esc(col.id)}" data-title="${esc(col.title)}">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
            <div class="collection-card-emoji">${esc(col.coverEmoji || '🎵')}</div>
            <div class="collection-card-title">${esc(col.title)}</div>
            <div class="collection-card-desc">${esc(col.description || '説明なし')}</div>
            <div class="collection-card-meta">
                <span class="collection-card-badge"><i class="fa-solid fa-link"></i> ${col.linkCount} 件</span>
                <span class="collection-card-slug">/c/${esc(col.slug)}</span>
            </div>
        `;

        // Click card body → edit
        card.addEventListener('click', (e) => {
            if (e.target.closest('[data-action]')) return;
            openEditor(col.id);
        });

        // Action buttons
        card.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (btn.dataset.action === 'preview') {
                    window.open(`/c/${btn.dataset.slug}`, '_blank');
                } else if (btn.dataset.action === 'delete') {
                    confirmDelete(btn.dataset.id, btn.dataset.title);
                }
            });
        });

        grid.appendChild(card);
    });
}

function confirmDelete(id, title) {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-modal-overlay';
    overlay.innerHTML = `
        <div class="confirm-modal">
            <div class="confirm-modal-title">リンク集を削除しますか？</div>
            <div class="confirm-modal-body">「${esc(title)}」を削除します。この操作は取り消せません。</div>
            <div class="confirm-modal-actions">
                <button class="btn-ghost btn-sm" id="cm-cancel">キャンセル</button>
                <button class="btn-danger" id="cm-confirm"><i class="fa-solid fa-trash"></i> 削除する</button>
            </div>
        </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#cm-cancel').onclick = () => overlay.remove();
    overlay.querySelector('#cm-confirm').onclick = async () => {
        overlay.remove();
        await deleteCollection(id);
    };
}

async function deleteCollection(id) {
    try {
        const res = await fetch(`/api/collections/${id}`, { method: 'DELETE', headers: authHeaders() });
        if (res.ok) { toast('削除しました'); loadCollections(); }
        else toast('削除に失敗しました', true);
    } catch { toast('削除に失敗しました', true); }
}

// ===== Editor =====
async function openEditor(id = null) {
    currentCollection = null;
    editingLinks = [];

    if (id) {
        try {
            const res = await fetch(`/api/collections/${id}`, { headers: authHeaders() });
            const data = await res.json();
            if (data.error) { toast('取得に失敗', true); return; }
            currentCollection = data;
            editingLinks = JSON.parse(JSON.stringify(data.links || []));
        } catch { toast('取得に失敗', true); return; }
    }

    // Populate form
    $('editor-title').textContent = id ? 'リンク集を編集' : '新規リンク集';
    $('col-title').value = currentCollection?.title || '';
    $('col-slug').value = currentCollection?.slug || '';
    $('col-description').value = currentCollection?.description || '';
    $('col-emoji').value = currentCollection?.coverEmoji || '🎵';
    const color = currentCollection?.accentColor || '#8b6e4e';
    $('col-color').value = color;
    $('col-color-picker').value = color;

    const previewLink = $('preview-link');
    if (currentCollection?.slug) {
        previewLink.href = `/c/${currentCollection.slug}`;
        previewLink.style.display = 'inline-flex';
    } else {
        previewLink.style.display = 'none';
    }

    // Auto-generate slug from title
    $('col-title').oninput = () => {
        if (!currentCollection) {
            $('col-slug').value = $('col-title').value
                .toLowerCase().trim()
                .replace(/[^\w\s-]/g, '')
                .replace(/\s+/g, '-')
                .replace(/-+/g, '-');
        }
    };

    // Color sync
    $('col-color-picker').oninput = () => { $('col-color').value = $('col-color-picker').value; };
    $('col-color').oninput = () => {
        const v = $('col-color').value;
        if (/^#[0-9a-f]{6}$/i.test(v)) $('col-color-picker').value = v;
    };

    renderLinksEditor();
    showView('editor');
}

function renderLinksEditor() {
    const list = $('links-list');
    const empty = $('links-empty');
    list.innerHTML = '';

    const sorted = [...editingLinks].sort((a, b) => (a.order || 0) - (b.order || 0));

    if (!sorted.length) {
        empty.style.display = 'flex';
        return;
    }
    empty.style.display = 'none';

    sorted.forEach((link, idx) => {
        const item = document.createElement('div');
        item.className = 'link-editor-item';
        item.dataset.id = link.id;
        item.innerHTML = `
            <span class="drag-handle"><i class="fa-solid fa-grip-vertical"></i></span>
            <div class="link-editor-row">
                <div class="form-group">
                    <label class="form-label">タイトル</label>
                    <input class="form-input lk-title" type="text" value="${esc(link.title)}" placeholder="例: Spotify"/>
                </div>
                <div class="form-group">
                    <label class="form-label">URL</label>
                    <input class="form-input lk-url" type="url" value="${esc(link.url)}" placeholder="https://..."/>
                </div>
            </div>
            <div class="form-group">
                <label class="form-label">サブテキスト（任意）</label>
                <input class="form-input lk-desc" type="text" value="${esc(link.description)}" placeholder="今すぐ聴く など"/>
            </div>
            <div class="link-editor-actions">
                <button class="btn-ghost btn-sm lk-up" title="上へ"><i class="fa-solid fa-chevron-up"></i></button>
                <button class="btn-ghost btn-sm lk-down" title="下へ"><i class="fa-solid fa-chevron-down"></i></button>
                <button class="btn-danger lk-delete"><i class="fa-solid fa-trash"></i> 削除</button>
            </div>
        `;

        // Input listeners (update editingLinks in-place)
        item.querySelector('.lk-title').oninput = e => { link.title = e.target.value; };
        item.querySelector('.lk-url').oninput = e => { link.url = e.target.value; };
        item.querySelector('.lk-desc').oninput = e => { link.description = e.target.value; };

        // Up/down
        item.querySelector('.lk-up').onclick = () => {
            const i = editingLinks.findIndex(l => l.id === link.id);
            if (i > 0) {
                [editingLinks[i-1], editingLinks[i]] = [editingLinks[i], editingLinks[i-1]];
                editingLinks.forEach((l, idx) => l.order = idx + 1);
                renderLinksEditor();
            }
        };
        item.querySelector('.lk-down').onclick = () => {
            const i = editingLinks.findIndex(l => l.id === link.id);
            if (i < editingLinks.length - 1) {
                [editingLinks[i], editingLinks[i+1]] = [editingLinks[i+1], editingLinks[i]];
                editingLinks.forEach((l, idx) => l.order = idx + 1);
                renderLinksEditor();
            }
        };

        // Delete
        item.querySelector('.lk-delete').onclick = () => {
            editingLinks = editingLinks.filter(l => l.id !== link.id);
            editingLinks.forEach((l, idx) => l.order = idx + 1);
            renderLinksEditor();
        };

        list.appendChild(item);
    });
}

function addNewLink() {
    const newLink = {
        id: 'lk_new_' + Date.now(),
        title: '',
        url: '',
        description: '',
        order: editingLinks.length + 1,
    };
    editingLinks.push(newLink);
    renderLinksEditor();
    // Focus the new item's title input
    setTimeout(() => {
        const items = $('links-list').querySelectorAll('.link-editor-item');
        const last = items[items.length - 1];
        if (last) {
            last.querySelector('.lk-title')?.focus();
            last.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, 50);
}

async function saveCollection() {
    const title = $('col-title').value.trim();
    const slug = $('col-slug').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');

    if (!title) { toast('タイトルを入力してください', true); $('col-title').focus(); return; }
    if (!slug)  { toast('スラグを入力してください', true); $('col-slug').focus(); return; }

    // Sync latest input values from DOM before saving
    $('links-list').querySelectorAll('.link-editor-item').forEach(item => {
        const link = editingLinks.find(l => l.id === item.dataset.id);
        if (link) {
            link.title = item.querySelector('.lk-title')?.value.trim() || link.title;
            link.url   = item.querySelector('.lk-url')?.value.trim()   || link.url;
            link.description = item.querySelector('.lk-desc')?.value.trim() || link.description;
        }
    });

    const payload = {
        title,
        slug,
        description: $('col-description').value.trim(),
        coverEmoji: $('col-emoji').value || '🎵',
        accentColor: $('col-color').value || '#8b6e4e',
        links: editingLinks.map((l, i) => ({ ...l, order: i + 1 })),
    };

    const btn = $('save-col-btn');
    btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 保存中...';

    try {
        let res, data;
        if (currentCollection) {
            res = await fetch(`/api/collections/${currentCollection.id}`, {
                method: 'PUT',
                headers: authHeaders(),
                body: JSON.stringify(payload),
            });
        } else {
            res = await fetch('/api/collections', {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify(payload),
            });
        }
        data = await res.json();
        if (data.ok) {
            toast(currentCollection ? '保存しました ✓' : '作成しました ✓');
            currentCollection = data.collection;
            editingLinks = data.collection.links || [];
            $('editor-title').textContent = 'リンク集を編集';
            $('preview-link').href = `/c/${data.collection.slug}`;
            $('preview-link').style.display = 'inline-flex';
        } else {
            toast(data.error || '保存に失敗しました', true);
        }
    } catch (e) {
        toast('保存に失敗しました', true);
    }

    btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> 保存';
}

// ===== Mobile Sidebar =====
function toggleSidebar() {
    const sidebar = document.querySelector('.admin-sidebar');
    const overlay = $('sidebar-overlay');
    const isOpen = sidebar.classList.toggle('open');
    overlay.classList.toggle('active', isOpen);
}

// ===== Init =====
async function init() {
    // Login form
    $('login-btn').addEventListener('click', doLogin);
    $('login-pw').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

    // Logout
    $('logout-btn').addEventListener('click', doLogout);
    $('logout-btn-mobile')?.addEventListener('click', doLogout);

    // Sidebar nav
    document.querySelectorAll('.sidebar-nav-btn[data-view]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.view === 'new') openEditor(null);
            else loadCollections();
        });
    });

    // Main actions
    $('btn-new-from-list')?.addEventListener('click', () => openEditor(null));
    $('empty-new-btn')?.addEventListener('click', () => openEditor(null));
    $('back-btn')?.addEventListener('click', loadCollections);
    $('save-col-btn')?.addEventListener('click', saveCollection);
    $('add-link-btn')?.addEventListener('click', addNewLink);
    $('preview-link')?.addEventListener('click', e => {
        const href = e.currentTarget.getAttribute('href');
        if (!href || href === '#') { e.preventDefault(); toast('先に保存してください', true); }
    });

    // Mobile sidebar
    $('mobile-sidebar-btn')?.addEventListener('click', toggleSidebar);
    $('sidebar-overlay')?.addEventListener('click', toggleSidebar);

    // Check existing token
    if (adminToken) {
        const valid = await verifyToken();
        if (valid) { showAdminLayout(); return; }
        else { adminToken = null; localStorage.removeItem('ld_admin_token'); }
    }
    // Show login
    $('login-overlay').style.display = 'flex';
}

document.addEventListener('DOMContentLoaded', init);

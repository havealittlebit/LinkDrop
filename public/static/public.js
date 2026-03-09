// ===== LinkDrop Public Page JS =====

async function init() {
    const slug = window.__SLUG__;
    if (!slug) { showNotFound(); return; }

    try {
        const r = await fetch(`/api/collections/${slug}`);
        if (!r.ok) { showNotFound(); return; }
        const d = await r.json();
        if (d.error) { showNotFound(); return; }
        render(d);
    } catch {
        showNotFound();
    }
}

function showNotFound() {
    document.getElementById('pub-loading').style.display = 'none';
    document.getElementById('pub-notfound').style.display = 'flex';
}

function render(col) {
    document.getElementById('pub-loading').style.display = 'none';

    // Page title & meta
    document.title = `${col.title} — LinkDrop`;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.content = col.title + ' — LinkDrop';

    // Accent color
    const accent = col.accentColor || '#6366f1';
    document.documentElement.style.setProperty('--pub-accent', accent);
    // Tint accent-bg using accent
    try {
        const r = parseInt(accent.slice(1,3),16);
        const g = parseInt(accent.slice(3,5),16);
        const b = parseInt(accent.slice(5,7),16);
        document.documentElement.style.setProperty('--accent-bg', `rgba(${r},${g},${b},.09)`);
        document.documentElement.style.setProperty('--accent-bg2', `rgba(${r},${g},${b},.15)`);
    } catch {}

    // Hero
    document.getElementById('pub-cover').textContent = col.coverEmoji || '🎵';
    document.getElementById('pub-title').textContent = col.title || '';
    const descEl = document.getElementById('pub-desc');
    if (col.description) {
        descEl.textContent = col.description;
    } else {
        descEl.style.display = 'none';
    }

    // Links
    const container = document.getElementById('pub-links');
    const sorted = [...(col.links || [])].sort((a,b) => (a.order||0) - (b.order||0));

    sorted.forEach((link, idx) => {
        if (!link.url) return;
        const card = document.createElement('a');
        card.className = 'pub-link-card';
        card.href      = link.url;
        card.target    = '_blank';
        card.rel       = 'noopener noreferrer';
        card.innerHTML = `
            <div class="pub-link-num">${idx + 1}</div>
            <div class="pub-link-info">
                <div class="pub-link-title">${esc(link.title || link.url)}</div>
                ${link.description ? `<div class="pub-link-desc">${esc(link.description)}</div>` : ''}
            </div>
            <i class="fa-solid fa-arrow-right pub-link-arrow"></i>
        `;
        card.addEventListener('click', () => {
            card.style.transform = 'scale(0.97)';
            setTimeout(() => { card.style.transform = ''; }, 180);
        });
        container.appendChild(card);
    });

    // Show content
    document.getElementById('pub-content').style.display = 'flex';
}

function esc(s) {
    return String(s||'')
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;');
}

document.addEventListener('DOMContentLoaded', init);

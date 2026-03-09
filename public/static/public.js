// ===== LinkDrop Public Page JS =====

async function init() {
    const slug = window.__SLUG__;
    if (!slug) { showNotFound(); return; }

    try {
        const res = await fetch(`/api/collections/${slug}`);
        if (!res.ok) { showNotFound(); return; }
        const data = await res.json();
        if (data.error) { showNotFound(); return; }
        renderCollection(data);
    } catch (e) {
        showNotFound();
    }
}

function showNotFound() {
    document.getElementById('public-loading').style.display = 'none';
    document.getElementById('public-notfound').style.display = 'flex';
}

function renderCollection(col) {
    document.getElementById('public-loading').style.display = 'none';

    // Update page title and meta
    document.title = `${col.title} — LinkDrop`;
    const metaTitle = document.querySelector('meta[property="og:title"]');
    if (metaTitle) metaTitle.content = col.title + ' — LinkDrop';

    // Apply accent color as CSS variable
    const accentColor = col.accentColor || '#8b6e4e';
    document.documentElement.style.setProperty('--accent', accentColor);
    document.documentElement.style.setProperty('--accent2', adjustColor(accentColor, 20));
    document.documentElement.style.setProperty('--accent3', adjustColor(accentColor, 50));
    document.documentElement.style.setProperty('--glow', accentColor + '1a');
    document.documentElement.style.setProperty('--shadow', accentColor + '2e');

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
    const linksContainer = document.getElementById('pub-links');
    const sorted = [...(col.links || [])].sort((a, b) => (a.order || 0) - (b.order || 0));

    sorted.forEach((link, idx) => {
        if (!link.url) return;

        const card = document.createElement('a');
        card.className = 'public-link-card';
        card.href = link.url;
        card.target = '_blank';
        card.rel = 'noopener noreferrer';
        card.innerHTML = `
            <div class="pub-link-num">${idx + 1}</div>
            <div class="pub-link-info">
                <div class="pub-link-title">${escHtml(link.title || link.url)}</div>
                ${link.description ? `<div class="pub-link-desc">${escHtml(link.description)}</div>` : ''}
            </div>
            <i class="fa-solid fa-arrow-right pub-link-arrow"></i>
        `;

        // Click effect
        card.addEventListener('click', e => {
            card.style.transform = 'scale(0.97)';
            setTimeout(() => { card.style.transform = ''; }, 200);
        });

        linksContainer.appendChild(card);
    });

    // Show content
    document.getElementById('public-content').style.display = 'flex';
}

// Lighten/darken color by amount
function adjustColor(hex, amount) {
    try {
        const r = parseInt(hex.slice(1,3),16);
        const g = parseInt(hex.slice(3,5),16);
        const b = parseInt(hex.slice(5,7),16);
        const nr = Math.min(255, r + amount);
        const ng = Math.min(255, g + amount);
        const nb = Math.min(255, b + amount);
        return '#' + [nr,ng,nb].map(v => v.toString(16).padStart(2,'0')).join('');
    } catch { return hex; }
}

function escHtml(str) {
    return String(str||'')
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;');
}

document.addEventListener('DOMContentLoaded', init);

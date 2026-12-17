/* =====================================================
   AURA — Application Shell (SPA router + rendering)
   ===================================================== */
'use strict';

const $  = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

/* Escape anything coming from fetched/GitHub data before it goes into
   innerHTML attributes or markup. */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const state = {
  apps: [], gitApps: [], current: null,
  slide: 0, slideTimer: null, dlTimer: null, dlDoneTimer: null, dlPct: 0,
};

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------- navigation + history (Android back button) ----------
   Hash routes work on file:// documents in every Android WebView and
   create real back/forward entries, so WebView.goBack() walks app views. */
let lastNavView = 'home';
function viewFromHash() {
  const m = /^#\/([a-z]+)/.exec(location.hash || '');
  return m && $('#view-' + m[1]) ? m[1] : 'home';
}
function setHistory(view, replace) {
  const target = '#/' + view;
  try {
    if (location.hash === target) return;
    if (view === 'home' && !location.hash) return;
    if (replace) location.replace(target);
    else location.hash = target;
  } catch (e) { /* navigation still works without URL history */ }
}
function stopDownloadUi() {
  clearInterval(state.dlTimer);
  clearTimeout(state.dlDoneTimer);
  state.dlTimer = null;
  state.dlDoneTimer = null;
  $('.dl-text').textContent = 'Downloading…';
}
function nav(view, opts) {
  if (!$('#view-' + view)) return;
  const fromHistory = !!(opts && opts.fromHistory);
  const replace = !!(opts && opts.replace);
  $$('.view').forEach(v => v.classList.remove('active'));
  $('#view-' + view).classList.add('active');
  $('#bottomNav').closest('.shell').classList.toggle('downloading', view === 'download');
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.nav === view));
  $('#viewport').scrollTop = 0;
  lastNavView = view;
  if (view === 'myapps') renderMyApps();
  if (view === 'profile') renderProfileMenu();
  if (!fromHistory) setHistory(view, replace);
}
window.addEventListener('hashchange', () => {
  const v = viewFromHash();
  // Ignore the echo of hash changes we just made ourselves.
  if (v === lastNavView && $('#view-' + v).classList.contains('active')) return;
  if (v !== 'download' && $('#view-download').classList.contains('active')) stopDownloadUi();
  nav(v, { fromHistory: true });
});
document.addEventListener('click', e => {
  const n = e.target.closest('[data-nav]');
  if (n) nav(n.dataset.nav);
});

/* ---------- stars helper ---------- */
const starLine = a => `★ ${esc(a.rating)} <em>· ${esc(a.reviews)} reviews</em>`;

/* ---------- featured carousel ---------- */
const FEATURED = [
  { tag:'Featured', title:'Cyber Chase', sub:'Fast-paced action game', btn:'Install', banner:'assets/img/banner_cyber.png', appId:'orbitvpn' },
  { tag:'New Drop', title:'Neon City Run', sub:'Endless cyberpunk runner', btn:'Install', banner:'assets/img/banner_city.png', appId:'echomusic' },
  { tag:'Editor Pick', title:'Deep Focus', sub:'Flow-state productivity suite', btn:'Install', banner:'assets/img/banner_focus.png', appId:'focusflow' },
  { tag:'Open Source', title:'Trending on GitHub', sub:'Auto-fetched hot repos', btn:'Explore', banner:'assets/img/banner_git.png', appId:null },
];

function slideIndex() {
  const c = $('#featuredCarousel');
  let best = 0, bestDist = Infinity;
  [...c.children].forEach((s, i) => {
    const d = Math.abs(s.offsetLeft - c.scrollLeft);
    if (d < bestDist) { bestDist = d; best = i; }
  });
  return best;
}
function goToSlide(i) {
  const c = $('#featuredCarousel');
  const s = c.children[i];
  if (s) c.scrollTo({ left: s.offsetLeft, behavior: 'smooth' });
}

function renderCarousel() {
  const c = $('#featuredCarousel');
  c.innerHTML = FEATURED.map((f, i) => `
    <div class="slide" data-slide="${i}">
      <img src="${f.banner}" alt="">
      <div class="slide-overlay">
        <span class="slide-tag">${f.tag}</span>
        <h1>${f.title}</h1><p>${f.sub}</p>
        <button class="btn-install" data-feat="${i}">${f.btn} ›</button>
      </div>
    </div>`).join('');
  $('#carouselDots').innerHTML = FEATURED.map((_, i) =>
    `<i class="${i === 0 ? 'on' : ''}" data-dot="${i}"></i>`).join('');

  c.addEventListener('scroll', () => {
    const idx = slideIndex();
    $$('#carouselDots i').forEach((d, i) => d.classList.toggle('on', i === idx));
    state.slide = idx;
  }, { passive: true });

  clearInterval(state.slideTimer);
  state.slideTimer = setInterval(() => {
    if (!$('#view-home').classList.contains('active')) return;
    state.slide = (state.slide + 1) % FEATURED.length;
    goToSlide(state.slide);
  }, 4500);
}

document.addEventListener('click', e => {
  const d = e.target.closest('[data-dot]');
  if (d) goToSlide(+d.dataset.dot);
  const f = e.target.closest('[data-feat]');
  if (f) {
    const feat = FEATURED[+f.dataset.feat];
    if (feat.appId) openApp(feat.appId);
    else { nav('home'); $('#gitApps').scrollIntoView({ behavior: 'smooth' }); }
  }
});

/* ---------- category row + grid ---------- */
function renderCategories() {
  $('#categoryRow').innerHTML = AuraDB.CATEGORIES.slice(0, 5).map(cat => `
    <div class="cat-item" data-cat="${esc(cat.name)}">
      <div class="cat-icon">${esc(cat.icon)}</div><small>${esc(cat.name)}</small>
    </div>`).join('');
  $('#catChips').innerHTML = ['All', ...AuraDB.CATEGORIES.map(c => c.name)]
    .map((n, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-chip="${esc(n)}">${esc(n)}</button>`).join('');
  renderCatGrid('All');
}
function renderCatGrid(filter) {
  const list = filter === 'All' ? AuraDB.CATEGORIES : AuraDB.CATEGORIES.filter(c => c.name === filter);
  $('#catGrid').innerHTML = list.map(cat => `
    <div class="cat-cell glass" data-cat="${esc(cat.name)}">
      <div class="ci">${esc(cat.icon)}</div><b>${esc(cat.name)}</b><small>${esc(cat.count)}</small>
    </div>`).join('');
}
document.addEventListener('click', e => {
  const chip = e.target.closest('[data-chip]');
  if (chip) {
    $$('#catChips .chip').forEach(c => c.classList.toggle('on', c === chip));
    renderCatGrid(chip.dataset.chip);
  }
  const cat = e.target.closest('[data-cat]');
  if (cat) {
    nav('search');
    commitSearch(cat.dataset.cat);
  }
});

/* ---------- app cards ---------- */
function appCard(a) {
  const inst = AuraDB.isInstalled(a.id);
  return `
  <div class="app-card glass" data-app="${esc(a.id)}">
    <img class="icon" src="${esc(a.icon)}" alt="" loading="lazy">
    <h4>${esc(a.name)}</h4>
    <small>${esc(a.dev)}</small>
    <div class="stars">${starLine(a)}</div>
    <button class="btn-dl ${inst ? 'installed' : ''}" data-dl="${esc(a.id)}">${inst ? '✓ Installed' : 'Download'}</button>
  </div>`;
}
document.addEventListener('click', e => {
  const dl = e.target.closest('[data-dl]');
  if (dl) { e.stopPropagation(); startDownload(dl.dataset.dl); return; }
  const card = e.target.closest('[data-app]');
  if (card) openApp(card.dataset.app);
});

/* ---------- app detail ---------- */
function syncDetailButton() {
  const btn = $('#detailDl');
  const a = state.current;
  if (!btn || !a) return;
  const inst = AuraDB.isInstalled(a.id);
  btn.textContent = inst ? '✓ Open' : 'Download';
  btn.onclick = () => inst ? toast('Opening ' + a.name + '…') : startDownload(a.id);
}
function openApp(id) {
  const a = state.apps.find(x => x.id === id) || state.gitApps.find(x => x.id === id)
    || AuraDB.APPS.find(x => x.id === id);
  if (!a) return;
  state.current = a;
  $('#appDetail').innerHTML = `
    <div class="detail-head">
      <img src="${esc(a.icon)}" alt="">
      <div>
        <h2>${esc(a.name)}</h2>
        <small>${esc(a.dev)}</small>
        <div class="stars">${starLine(a)}</div>
      </div>
    </div>
    <div class="tag-row">${(a.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
    <div class="btn-row">
      <button class="btn-primary" id="detailDl">Download</button>
      <button class="btn-ghost" style="padding:14px 18px">🔖</button>
    </div>
    <div class="screens">
      <img src="${esc(a.banner)}" alt=""><img src="${esc(a.banner)}" alt=""><img src="${esc(a.banner)}" alt="">
    </div>
    <div class="about">
      <div class="section-head" style="margin-top:0"><h2>About this app</h2></div>
      <p>${esc(a.desc)}</p>
      <p style="margin-top:8px;color:var(--neon);font-weight:700;cursor:pointer">Read more ▾</p>
      <div class="stats-row">
        <div class="stat glass"><b>${esc(a.downloads)}</b><small>Downloads</small></div>
        <div class="stat glass"><b>${esc(a.size)}</b><small>Size</small></div>
        <div class="stat glass"><b>12+</b><small>Age</small></div>
        <div class="stat glass"><b>${esc(a.rating)}</b><small>Rating</small></div>
      </div>
    </div>`;
  syncDetailButton();
  nav('app');
}

/* Re-render grids/cards so installed badges stay in sync after a download. */
function refreshAppLists() {
  if (state.apps.length) {
    $('#topApps').innerHTML = state.apps.slice(0, 6).map(appCard).join('');
    $('#editorsChoice').innerHTML = state.apps.slice(6).map(appCard).join('');
  }
  if (state.gitApps.length) {
    $('#gitApps').innerHTML = state.gitApps.slice(0, 4).map(appCard).join('');
  }
  const q = $('#searchInput').value.trim();
  if (q) renderSearchResults(findApps(q));
  syncDetailButton();
}

/* ---------- download simulation ---------- */
function startDownload(id) {
  const a = state.current?.id === id ? state.current
    : (state.apps.find(x => x.id === id) || state.gitApps.find(x => x.id === id) || AuraDB.APPS.find(x => x.id === id));
  if (!a) return;
  stopDownloadUi();
  state.dlPct = 0;
  $('#dlAppName').textContent = a.name + '  ·  ' + a.dev;
  updateRing();
  nav('download');

  state.dlTimer = setInterval(() => {
    state.dlPct = Math.min(100, state.dlPct + 1.5 + Math.random() * 4);
    updateRing();
    if (state.dlPct >= 100) {
      clearInterval(state.dlTimer);
      state.dlTimer = null;
      $('#dlPct').textContent = '✓';
      $('.dl-text').textContent = 'Installed';
      AuraDB.setInstalled(a.id, a);
      refreshAppLists();
      toast(a.name + ' installed successfully');
      state.dlDoneTimer = setTimeout(() => {
        if (location.hash === '#/download') history.back();
        else if ($('#view-download').classList.contains('active')) nav('home', { replace: true });
      }, 900);
    }
  }, 80);
}
function updateRing() {
  const C = 326.7;
  $('#ringFg').style.strokeDashoffset = C * (1 - state.dlPct / 100);
  $('#dlPct').textContent = Math.floor(state.dlPct) + '%';
}
$('#cancelDl').onclick = () => {
  const wasDownload = $('#view-download').classList.contains('active');
  stopDownloadUi();
  toast('Download cancelled');
  if (wasDownload && location.hash === '#/download') history.back();
  else if (wasDownload) nav('home', { replace: true });
};

/* ---------- search ---------- */
function renderRecent() {
  const items = AuraDB.getRecent();
  $('#recentChips').innerHTML = items.length
    ? items.map(r => `<button class="chip" data-q="${esc(r)}">${esc(r)}</button>`).join('')
    : '<small style="color:var(--muted)">No recent searches</small>';
}
function renderTrending() {
  $('#trendList').innerHTML = AuraDB.TRENDING.map(t => `
    <div class="trend-item glass" data-q="${esc(t.query || t.title)}">
      <div class="t-ic">${esc(t.icon)}</div>
      <div><b>${esc(t.title)}</b><small>${esc(t.sub)}</small></div>
      <span>›</span>
    </div>`).join('');
}
function renderSearchResults(list) {
  $('#searchResults').innerHTML = list.length
    ? list.map(appCard).join('')
    : `<p style="color:var(--muted);padding:20px;text-align:center">No apps found. Try another keyword.</p>`;
}
let searchDeb;
function findApps(query) {
  if (!String(query || '').trim()) return [];
  const local = AuraDB.search(query);
  const git = (state.gitApps || []).filter(a => AuraDB.match(a, query));
  return local.concat(git);
}
function syncSearchInputs(query) {
  if ($('#globalSearch').value !== query) $('#globalSearch').value = query;
  if ($('#searchInput').value !== query) $('#searchInput').value = query;
}
function runSearch(query) {
  syncSearchInputs(query);
  clearTimeout(searchDeb);
  searchDeb = setTimeout(() => {
    if (!String(query || '').trim()) { $('#searchResults').innerHTML = ''; return; }
    renderSearchResults(findApps(query));
  }, 120);
}
/* Explicit search: Enter key, a recent/trending chip or a category. */
function commitSearch(query) {
  const q = (query || '').trim();
  clearTimeout(searchDeb);
  if (!q) { syncSearchInputs(''); $('#searchResults').innerHTML = ''; return; }
  syncSearchInputs(q);
  AuraDB.recordSearch(q);
  renderRecent();
  renderSearchResults(findApps(q));
}
$('#globalSearch').addEventListener('focus', () => {
  nav('search');
  const q = $('#globalSearch').value;
  if ($('#searchInput').value !== q) syncSearchInputs(q);
});
$('#globalSearch').addEventListener('input', e => runSearch(e.target.value));
$('#searchInput').addEventListener('input', e => runSearch(e.target.value));
['#globalSearch', '#searchInput'].forEach(sel => {
  $(sel).addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commitSearch(e.target.value); }
  });
});
document.addEventListener('click', e => {
  const q = e.target.closest('[data-q]');
  if (q) commitSearch(q.dataset.q);
});
$('#clearRecent').onclick = () => { AuraDB.clearRecent(); renderRecent(); toast('Recent searches cleared'); };
$('#voiceBtn').onclick = () => toast('Voice search coming soon ✨');

/* ---------- my apps ---------- */
function renderMyApps(tab = 'installed') {
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  let list = AuraDB.getInstalled();
  if (tab === 'updates') list = list.filter((_, i) => i % 2 === 0);
  if (tab === 'wishlist') list = [];
  $('#myAppsList').innerHTML = list.length ? list.map((a, i) => `
    <div class="list-item glass" data-app="${esc(a.id)}">
      <img src="${esc(a.icon)}" alt="">
      <div class="li-body"><b>${esc(a.name)}</b><small>Version 2.${(i % 9) + 1}.0 · Updated ${(i % 5) + 1}d ago</small></div>
      <button class="open-btn">Open</button>
    </div>`).join('')
    : `<p style="color:var(--muted);text-align:center;padding:40px 0">Nothing here yet — install some apps! 🚀</p>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest('.tab');
  if (t) renderMyApps(t.dataset.tab);
});

/* ---------- profile ---------- */
function renderProfileMenu() {
  const items = [
    ['▦', 'My Apps', ''],
    ['⬇', 'Downloads', ''],
    ['♡', 'Wishlist', ''],
    ['🔔', 'Notifications', '<span class="notif">3</span>'],
    ['❓', 'Help & Support', ''],
    ['ⓘ', 'About Aura', ''],
    ['🔒', 'Privacy Policy', ''],
    ['📄', 'Terms of Service', ''],
  ];
  $('#profileMenu').innerHTML = items.map(([ic, label, extra]) => `
    <div class="menu-item">${ic} ${label} ${extra || '<span>›</span>'}</div>`).join('');
}
$('#avatarBtn').onclick = () => nav('profile');

/* ---------- publish ---------- */
const uz = $('#uploadZone');
const fileInput = $('#fileInput');
uz.onclick = e => { if (e.target !== fileInput) fileInput.click(); };
['dragover', 'dragleave', 'drop'].forEach(ev =>
  uz.addEventListener(ev, e => { e.preventDefault(); uz.style.borderColor = ev === 'dragover' ? 'var(--neon)' : ''; }));
uz.addEventListener('drop', e => {
  const f = e.dataTransfer.files[0];
  if (f) toast('Received: ' + f.name + ' — backend upload coming soon');
});
fileInput.onchange = e => {
  const f = e.target.files && e.target.files[0];
  if (f) toast('Selected: ' + f.name);
  e.target.value = '';
};
$('#pubCat').onclick = () => toast('Category picker — coming with backend');
$('#pubNext').onclick = () => {
  const n = $('#pubName').value.trim();
  toast(n ? `“${n}” queued for review 🚀` : 'Please enter an app name first');
};

/* =====================================================
   BOOT — fetch data automatically, then render
   ===================================================== */
(async function boot() {
  setHistory('home', true);
  renderCarousel();
  renderCategories();
  renderRecent();
  renderTrending();
  renderMyApps();

  state.apps = await AuraDB.fetchApps();
  $('#topApps').innerHTML = state.apps.slice(0, 6).map(appCard).join('');
  $('#editorsChoice').innerHTML = state.apps.slice(6).map(appCard).join('');

  $('#gitApps').innerHTML = `<div class="list-item glass" style="justify-content:center"><span class="live-badge"><i></i> Fetching from GitHub…</span></div>`;
  state.gitApps = await AuraDB.fetchGitHub();
  $('#gitApps').innerHTML = state.gitApps.slice(0, 4).map(appCard).join('');
})();

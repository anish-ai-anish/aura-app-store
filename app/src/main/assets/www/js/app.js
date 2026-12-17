/* =====================================================
   AURA — Application Shell (SPA router + rendering)
   ===================================================== */
'use strict';

const $  = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const state = {
  apps: [], gitApps: [], current: null,
  slide: 0, slideTimer: null, dlTimer: null, dlPct: 0,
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

/* ---------- navigation ---------- */
function nav(view) {
  $$('.view').forEach(v => v.classList.remove('active'));
  $('#view-' + view).classList.add('active');
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.nav === view));
  $('#viewport').scrollTop = 0;
  if (view === 'myapps') renderMyApps();
  if (view === 'profile') renderProfileMenu();
}
document.addEventListener('click', e => {
  const n = e.target.closest('[data-nav]');
  if (n) nav(n.dataset.nav);
});

/* ---------- stars helper ---------- */
const starLine = a => `★ ${a.rating} <em>· ${a.reviews} reviews</em>`;

/* ---------- featured carousel ---------- */
const FEATURED = [
  { tag:'Featured', title:'Cyber Chase', sub:'Fast-paced action game', btn:'Install', banner:'assets/img/banner_cyber.png', appId:'orbitvpn' },
  { tag:'New Drop', title:'Neon City Run', sub:'Endless cyberpunk runner', btn:'Install', banner:'assets/img/banner_city.png', appId:'echomusic' },
  { tag:'Editor Pick', title:'Deep Focus', sub:'Flow-state productivity suite', btn:'Install', banner:'assets/img/banner_focus.png', appId:'focusflow' },
  { tag:'Open Source', title:'Trending on GitHub', sub:'Auto-fetched hot repos', btn:'Explore', banner:'assets/img/banner_git.png', appId:null },
];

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
    const idx = Math.round(c.scrollLeft / c.clientWidth);
    $$('#carouselDots i').forEach((d, i) => d.classList.toggle('on', i === idx));
    state.slide = idx;
  }, { passive: true });

  clearInterval(state.slideTimer);
  state.slideTimer = setInterval(() => {
    if (!$('#view-home').classList.contains('active')) return;
    state.slide = (state.slide + 1) % FEATURED.length;
    c.scrollTo({ left: state.slide * c.clientWidth, behavior: 'smooth' });
  }, 4500);
}

document.addEventListener('click', e => {
  const d = e.target.closest('[data-dot]');
  if (d) { $('#featuredCarousel').scrollTo({ left: +d.dataset.dot * $('#featuredCarousel').clientWidth, behavior: 'smooth' }); }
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
    <div class="cat-item" data-cat="${cat.name}">
      <div class="cat-icon">${cat.icon}</div><small>${cat.name}</small>
    </div>`).join('');
  $('#catChips').innerHTML = ['All', ...AuraDB.CATEGORIES.map(c => c.name)]
    .map((n, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-chip="${n}">${n}</button>`).join('');
  renderCatGrid('All');
}
function renderCatGrid(filter) {
  const list = filter === 'All' ? AuraDB.CATEGORIES : AuraDB.CATEGORIES.filter(c => c.name === filter);
  $('#catGrid').innerHTML = list.map(cat => `
    <div class="cat-cell glass" data-cat="${cat.name}">
      <div class="ci">${cat.icon}</div><b>${cat.name}</b><small>${cat.count}</small>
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
    const results = AuraDB.search(cat.dataset.cat);
    nav('search');
    $('#searchInput').value = cat.dataset.cat;
    renderSearchResults(results);
  }
});

/* ---------- app cards ---------- */
function appCard(a) {
  const inst = AuraDB.isInstalled(a.id);
  return `
  <div class="app-card glass" data-app="${a.id}">
    <img class="icon" src="${a.icon}" alt="" loading="lazy">
    <h4>${a.name}</h4>
    <small>${a.dev}</small>
    <div class="stars">${starLine(a)}</div>
    <button class="btn-dl ${inst ? 'installed' : ''}" data-dl="${a.id}">${inst ? '✓ Installed' : 'Download'}</button>
  </div>`;
}
document.addEventListener('click', e => {
  const dl = e.target.closest('[data-dl]');
  if (dl) { e.stopPropagation(); startDownload(dl.dataset.dl); return; }
  const card = e.target.closest('[data-app]');
  if (card) openApp(card.dataset.app);
});

/* ---------- app detail ---------- */
function openApp(id) {
  const a = state.apps.find(x => x.id === id) || state.gitApps.find(x => x.id === id)
    || AuraDB.APPS.find(x => x.id === id);
  if (!a) return;
  state.current = a;
  const inst = AuraDB.isInstalled(a.id);
  $('#appDetail').innerHTML = `
    <div class="detail-head">
      <img src="${a.icon}" alt="">
      <div>
        <h2>${a.name}</h2>
        <small>${a.dev}</small>
        <div class="stars">${starLine(a)}</div>
      </div>
    </div>
    <div class="tag-row">${a.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>
    <div class="btn-row">
      <button class="btn-primary" id="detailDl">${inst ? '✓ Open' : 'Download'}</button>
      <button class="btn-ghost" style="padding:14px 18px">🔖</button>
    </div>
    <div class="screens">
      <img src="${a.banner}"><img src="${a.banner}"><img src="${a.banner}">
    </div>
    <div class="about">
      <div class="section-head" style="margin-top:0"><h2>About this app</h2></div>
      <p>${a.desc}</p>
      <p style="margin-top:8px;color:var(--neon);font-weight:700;cursor:pointer">Read more ▾</p>
      <div class="stats-row">
        <div class="stat glass"><b>${a.downloads}</b><small>Downloads</small></div>
        <div class="stat glass"><b>${a.size}</b><small>Size</small></div>
        <div class="stat glass"><b>12+</b><small>Age</small></div>
        <div class="stat glass"><b>${a.rating}</b><small>Rating</small></div>
      </div>
    </div>`;
  $('#detailDl').onclick = () => inst ? toast('Opening ' + a.name + '…') : startDownload(a.id);
  nav('app');
}

/* ---------- download simulation ---------- */
function startDownload(id) {
  const a = state.current?.id === id ? state.current
    : (state.apps.find(x => x.id === id) || state.gitApps.find(x => x.id === id) || AuraDB.APPS.find(x => x.id === id));
  if (!a) return;
  clearInterval(state.dlTimer);
  state.dlPct = 0;
  $('#dlAppName').textContent = a.name + '  ·  ' + a.dev;
  nav('download');
  updateRing();

  state.dlTimer = setInterval(() => {
    state.dlPct = Math.min(100, state.dlPct + 1.5 + Math.random() * 4);
    updateRing();
    if (state.dlPct >= 100) {
      clearInterval(state.dlTimer);
      $('#dlPct').textContent = '✓';
      $('.dl-text').textContent = 'Installed';
      AuraDB.setInstalled(a.id, a);
      toast(a.name + ' installed successfully');
      setTimeout(() => { $('.dl-text').textContent = 'Downloading…'; nav('home'); }, 900);
    }
  }, 80);
}
function updateRing() {
  const C = 326.7;
  $('#ringFg').style.strokeDashoffset = C * (1 - state.dlPct / 100);
  $('#dlPct').textContent = Math.floor(state.dlPct) + '%';
}
$('#cancelDl').onclick = () => {
  clearInterval(state.dlTimer);
  $('.dl-text').textContent = 'Downloading…';
  toast('Download cancelled');
  nav('home');
};

/* ---------- search ---------- */
function renderRecent() {
  $('#recentChips').innerHTML = AuraDB.getRecent().map(r => `<button class="chip" data-q="${r}">${r}</button>`).join('') || '<small style="color:var(--muted)">No recent searches</small>';
}
function renderTrending() {
  $('#trendList').innerHTML = AuraDB.TRENDING.map(t => `
    <div class="trend-item glass" data-q="${t.title}">
      <div class="t-ic">${t.icon}</div>
      <div><b>${t.title}</b><small>${t.sub}</small></div>
      <span>›</span>
    </div>`).join('');
}
function renderSearchResults(list) {
  $('#searchResults').innerHTML = list.length
    ? list.map(appCard).join('')
    : `<p style="color:var(--muted);padding:20px;text-align:center">No apps found. Try another keyword.</p>`;
}
let searchDeb;
$('#globalSearch').addEventListener('focus', () => nav('search'));
$('#searchInput').addEventListener('input', e => {
  clearTimeout(searchDeb);
  searchDeb = setTimeout(() => renderSearchResults(AuraDB.search(e.target.value)), 200);
});
document.addEventListener('click', e => {
  const q = e.target.closest('[data-q]');
  if (q) {
    $('#searchInput').value = q.dataset.q;
    renderSearchResults(AuraDB.search(q.dataset.q));
  }
});
$('#clearRecent').onclick = () => { AuraDB.clearRecent(); renderRecent(); toast('Recent searches cleared'); };
$('#voiceBtn').onclick = () => toast('Voice search coming soon ✨');

/* ---------- my apps ---------- */
function renderMyApps(tab = 'installed') {
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  let list = AuraDB.getInstalled();
  if (tab === 'updates') list = list.filter((_, i) => i % 2 === 0);
  if (tab === 'wishlist') list = [];
  $('#myAppsList').innerHTML = list.length ? list.map(a => `
    <div class="list-item glass" data-app="${a.id}">
      <img src="${a.icon}">
      <div class="li-body"><b>${a.name}</b><small>Version 2.${Math.floor(Math.random()*9)+1}.0 · Updated ${Math.floor(Math.random()*5)+1}d ago</small></div>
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
uz.onclick = () => $('#fileInput').click();
['dragover', 'dragleave', 'drop'].forEach(ev =>
  uz.addEventListener(ev, e => { e.preventDefault(); uz.style.borderColor = ev === 'dragover' ? 'var(--neon)' : ''; }));
uz.addEventListener('drop', e => {
  const f = e.dataTransfer.files[0];
  if (f) toast('Received: ' + f.name + ' — backend upload coming soon');
});
$('#fileInput').onchange = e => toast('Selected: ' + e.target.files[0]?.name);
$('#pubCat').onclick = () => toast('Category picker — coming with backend');
$('#pubNext').onclick = () => {
  const n = $('#pubName').value.trim();
  toast(n ? `“${n}” queued for review 🚀` : 'Please enter an app name first');
};

/* =====================================================
   BOOT — fetch data automatically, then render
   ===================================================== */
(async function boot() {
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

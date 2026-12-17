/* =====================================================
   AURA — Data Layer
   Automatically fetches apps + GitHub repositories.
   Real network fetch with graceful mock fallback.
   Backend endpoints can replace PROVIDER later.
   ===================================================== */
'use strict';

const AuraDB = (() => {

  /* ---------- static catalogue (icons generated in /assets/img) ---------- */
  const APPS = [
    { id:'focusflow',   name:'FocusFlow',        dev:'FormaMonster',  cat:'Productivity', rating:4.7, reviews:'245K', size:'4.7 MB', icon:'assets/img/app_focusflow.png',   banner:'assets/img/banner_focus.png',  desc:'FocusFlow helps you stay focused, boost productivity, and achieve more with smart sessions and ambient soundscapes.', tags:['Productivity','Tools'], downloads:'50M+' },
    { id:'pixelcraft',  name:'PixelCraft Editor',dev:'PixelCraft',    cat:'Creative',     rating:4.7, reviews:'120K', size:'12 MB',  icon:'assets/img/app_pixelcraft.png',  banner:'assets/img/banner_cyber.png',  desc:'A pixel-art powerhouse with layers, palettes and one-tap animation export for game developers and artists.', tags:['Creative','Design'], downloads:'10M+' },
    { id:'novaplayer',  name:'Nova Player',      dev:'Nova Player',   cat:'Entertainment',rating:4.7, reviews:'89K',  size:'18 MB',  icon:'assets/img/app_nova.png',        banner:'assets/img/banner_city.png',   desc:'Cinema-grade video player with AI upscaling, gesture controls and offline subtitle sync.', tags:['Entertainment','Video'], downloads:'100M+' },
    { id:'orbitvpn',    name:'Orbit VPN',        dev:'Orbit Labs',    cat:'Utility',      rating:4.6, reviews:'340K', size:'9 MB',   icon:'assets/img/app_orbit.png',       banner:'assets/img/banner_cyber.png',  desc:'One-tap encrypted tunneling with 90+ global nodes and a strict zero-log policy.', tags:['Utility','Security'], downloads:'200M+' },
    { id:'echomusic',   name:'Echo Music',       dev:'Echo Audio',    cat:'Entertainment',rating:4.8, reviews:'500K', size:'25 MB',  icon:'assets/img/app_echo.png',        banner:'assets/img/banner_city.png',   desc:'Lossless streaming, AI DJ mixes and spatial audio tuned for every headset.', tags:['Entertainment','Music'], downloads:'500M+' },
    { id:'trailfit',    name:'TrailFit',         dev:'TrailFit Inc',  cat:'Health',       rating:4.5, reviews:'77K',  size:'21 MB',  icon:'assets/img/app_trail.png',       banner:'assets/img/banner_focus.png',  desc:'GPS hiking, hydration coaching and offline trail maps for every adventurer.', tags:['Health','Fitness'], downloads:'5M+' },
    { id:'cloudvault',  name:'CloudVault',       dev:'Vault Systems', cat:'Utility',      rating:4.6, reviews:'210K', size:'14 MB',  icon:'assets/img/app_vault.png',       banner:'assets/img/banner_cyber.png',  desc:'End-to-end encrypted storage with automatic photo dedup and family sharing.', tags:['Utility','Storage'], downloads:'30M+' },
    { id:'studysage',   name:'StudySage',        dev:'Sage EdTech',   cat:'Education',    rating:4.9, reviews:'95K',  size:'33 MB',  icon:'assets/img/app_sage.png',        banner:'assets/img/banner_focus.png',  desc:'Adaptive flashcards, spaced repetition and AI summaries for any subject.', tags:['Education','AI'], downloads:'8M+' },
    { id:'neurochat',   name:'NeuroChat AI',     dev:'NeuralWorks',   cat:'Productivity', rating:4.8, reviews:'1.2M', size:'28 MB',  icon:'assets/img/app_neuro.png',       banner:'assets/img/banner_city.png',   desc:'Conversational AI with on-device reasoning, voice mode and plugin tools.', tags:['Productivity','AI'], downloads:'1B+' },
    { id:'lensly',      name:'Lensly',          dev:'Lensly Studio', cat:'Creative',     rating:4.4, reviews:'61K',  size:'41 MB',  icon:'assets/img/app_lensly.png',      banner:'assets/img/banner_cyber.png',  desc:'Pro camera controls, cinematic LUTs and one-tap portrait relight.', tags:['Creative','Photo'], downloads:'20M+' },
  ];

  const CATEGORIES = [
    { name:'Games',         icon:'🎮', count:'125K Apps' },
    { name:'Utility',       icon:'▦',  count:'18K Apps'  },
    { name:'Creative',      icon:'🪄', count:'10K Apps'  },
    { name:'Productivity',  icon:'✅', count:'15K Apps'  },
    { name:'Entertainment', icon:'▶️', count:'14K Apps'  },
    { name:'Education',     icon:'🎓', count:'8K Apps'   },
    { name:'Health',        icon:'❤️', count:'7K Apps'   },
    { name:'Shopping',      icon:'🛒', count:'9K Apps'   },
    { name:'Lifestyle',     icon:'☁️', count:'11K Apps'  },
  ];

  const TRENDING = [
    { icon:'🅰️', title:'AI Tools',        sub:'Productivity',  query:'AI'            },
    { icon:'🪄', title:'Photo Editor',    sub:'Creativity',    query:'Creative'      },
    { icon:'🎮', title:'Action Games',    sub:'Games',         query:'Entertainment' },
    { icon:'🎵', title:'Music Streamers', sub:'Entertainment', query:'Music'         },
  ];

  /* ---------- local state ---------- */
  let installed = new Map();
  try {
    const savedApps = JSON.parse(localStorage.getItem('aura_installed') || '[]');
    if (Array.isArray(savedApps)) installed = new Map(savedApps);
  } catch (e) { /* corrupt storage - start clean */ }
  const persist = () => {
    try { localStorage.setItem('aura_installed', JSON.stringify([...installed])); } catch (e) {}
  };

  /* =====================================================
     AUTOMATIC FETCHERS — swap PROVIDER for your backend later
     ===================================================== */
  const PROVIDER = {
    appsEndpoint   : null,   // e.g. '/api/apps'      (future backend)
    githubEndpoint : null,   // e.g. '/api/github'    (future backend)
    githubSearch   : 'topic:awesome language:JavaScript',
    githubFallback : true,   // fetch GitHub public API directly when no backend
  };

  async function fetchApps() {
    try {
      if (PROVIDER.appsEndpoint) {
        const r = await fetch(PROVIDER.appsEndpoint);
        if (r.ok) return await r.json();
      }
    } catch (e) { console.warn('[Aura] app endpoint unreachable, using local catalogue', e); }
    return APPS;
  }

  /* Convert a GitHub repo into an Aura app card automatically */
  function repoToApp(repo, i) {
    return {
      id: 'gh_' + repo.id,
      name: repo.name.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).slice(0, 22),
      dev: repo.owner?.login || 'GitHub',
      cat: repo.language || 'Open Source',
      rating: Math.min(5, (repo.stargazers_count / 2000) + 3.8).toFixed(1),
      reviews: repo.stargazers_count > 1000 ? (repo.stargazers_count/1000).toFixed(0)+'K' : String(repo.stargazers_count),
      size: (repo.size > 0 ? Math.max(1, Math.round(repo.size/100)) : 12) + ' MB',
      icon: 'assets/img/app_git' + ((i % 4) + 1) + '.png',
      banner: 'assets/img/banner_git.png',
      desc: repo.description || 'Open-source project fetched automatically from GitHub.',
      tags: [repo.language || 'Code', 'Open Source'],
      downloads: (repo.forks_count + repo.stargazers_count) > 1000
        ? ((repo.forks_count + repo.stargazers_count)/1000).toFixed(0)+'K'
        : String(repo.forks_count + repo.stargazers_count || '10K'),
      repoUrl: repo.html_url,
    };
  }

  async function fetchGitHub() {
    // 1) future backend endpoint
    try {
      if (PROVIDER.githubEndpoint) {
        const r = await fetch(PROVIDER.githubEndpoint);
        if (r.ok) return (await r.json()).map(repoToApp);
      }
    } catch (e) { console.warn('[Aura] github endpoint unreachable', e); }

    // 2) live GitHub public API (CORS-enabled)
    try {
      const q = encodeURIComponent(PROVIDER.githubSearch);
      const r = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=8`, {
        headers: { 'Accept': 'application/vnd.github+json' }
      });
      if (r.ok) {
        const d = await r.json();
        return d.items.map(repoToApp);
      }
    } catch (e) { console.warn('[Aura] GitHub API unreachable', e); }

    // 3) offline fallback — pre-baked snapshot of popular repos
    return [
      { id:'gh1', name:'Awesome Selfhosted', dev:'awesome re',   cat:'JavaScript', rating:4.9, reviews:'228K', size:'3 MB',  icon:'assets/img/app_git1.png', banner:'assets/img/banner_git.png', desc:'A list of Free Software network services and web applications which can be hosted on your own servers.', tags:['Lists','Self-hosted'], downloads:'230K' },
      { id:'gh2', name:'Free Programming Books', dev:'EbookFoundation', cat:'Books',  rating:4.9, reviews:'355K', size:'5 MB',  icon:'assets/img/app_git2.png', banner:'assets/img/banner_git.png', desc:'Freely available programming books, courses and resources in every language.', tags:['Education','Books'], downloads:'357K' },
      { id:'gh3', name:'Build Your Own X', dev:'codecrafters', cat:'Markdown',    rating:4.9, reviews:'372K', size:'2 MB',  icon:'assets/img/app_git3.png', banner:'assets/img/banner_git.png', desc:'Master programming by recreating your favorite technologies from scratch.', tags:['Education','Code'], downloads:'374K' },
      { id:'gh4', name:'Public APIs', dev:'public-apis',  cat:'Python',       rating:4.9, reviews:'336K', size:'4 MB',  icon:'assets/img/app_git4.png', banner:'assets/img/banner_git.png', desc:'A collective list of free APIs for use in software and web development.', tags:['API','Lists'], downloads:'338K' },
    ];
  }

  /* ---------- recent searches ---------- */
  function loadRecent() {
    try {
      const saved = JSON.parse(localStorage.getItem('aura_recent') || 'null');
      if (Array.isArray(saved)) return saved.filter(x => typeof x === 'string').slice(0, 8);
    } catch (e) { /* corrupt storage - use defaults */ }
    return ['VPN', 'Music', 'AI', 'Photo'];
  }
  const recent = new Set(loadRecent());
  const saveRecent = () => {
    try { localStorage.setItem('aura_recent', JSON.stringify([...recent].slice(0, 8))); } catch (e) {}
  };

  /* Only explicit searches (Enter, a chip, a category) are recorded.
     Live typing calls search() and must not fill recent history. */
  function recordSearch(query) {
    const q = (query || '').trim();
    if (!q) return;
    recent.delete(q);
    recent.add(q);
    while (recent.size > 8) recent.delete(recent.values().next().value);
    saveRecent();
  }

  /* Word-start matching (with camelCase splitting) so "AI" finds the
     AI-tagged app without matching "TrailFit"; longer tokens also match
     inside joined names like "FocusFlow". Works for local + GitHub apps. */
  function match(app, query) {
    const tokens = String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    const text = [app.name, app.dev, app.cat, ...(app.tags || [])]
      .filter(Boolean).join(' ')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase();
    const words = text.split(/[^a-z0-9]+/).filter(Boolean);
    const compact = words.join('');
    return tokens.some(t => {
      const ct = t.replace(/[^a-z0-9]+/g, '');
      if (!ct) return false;
      return words.some(w => w.startsWith(ct)) || (ct.length >= 4 && compact.includes(ct));
    });
  }

  function search(query) {
    if (!String(query || '').trim()) return [];
    return APPS.filter(a => match(a, query));
  }

  return {
    APPS, CATEGORIES, TRENDING,
    fetchApps, fetchGitHub, search, match, recordSearch,
    getRecent: () => [...recent].reverse(),
    clearRecent(){ recent.clear(); saveRecent(); },
    isInstalled: id => installed.has(id),
    setInstalled(id, meta){ installed.set(id, meta); persist(); },
    getInstalled: () => [...installed.entries()].map(([id, meta]) => ({ ...APPS.find(a => a.id === id), ...meta })).filter(a => a.name),
    PROVIDER,
  };
})();

const main = document.getElementById('main');
const tabsEl = document.getElementById('tabs');
const tabInk = document.getElementById('tabInk');
const favCount = document.getElementById('favCount');
const pageGames = document.getElementById('pageGames');
const pageStats = document.getElementById('pageStats');
const pageFriends = document.getElementById('pageFriends');
const pageSettings = document.getElementById('pageSettings');
const pageDownloads = document.getElementById('pageDownloads');

const grid = document.getElementById('grid');
const libraryBlock = document.getElementById('libraryBlock');
const emptyState = document.getElementById('empty');
const emptyFavs = document.getElementById('emptyFavs');
const featuredEl = document.getElementById('featured');
const greetingEl = document.getElementById('greeting');
const statsEl = document.getElementById('stats');
const sectionTitle = document.getElementById('sectionTitle');
const sectionCount = document.getElementById('sectionCount');
const noResults = document.getElementById('noResults');
const searchInput = document.getElementById('search');
const sortSelect = document.getElementById('sortSelect');
const accountBtn = document.getElementById('accountBtn');
const accountPop = document.getElementById('accountPop');
const toast = document.getElementById('toast');
const authView = document.getElementById('authView');
const accountView = document.getElementById('accountView');
const authForm = document.getElementById('authForm');
const authEmail = document.getElementById('authEmail');
const authPass = document.getElementById('authPass');
const authMsg = document.getElementById('authMsg');
const authSubmit = document.getElementById('authSubmit');
const authToggle = document.getElementById('authToggle');
const authTitle = document.getElementById('authTitle');
const authSub = document.getElementById('authSub');
const authNote = document.getElementById('authNote');
const accountAvatar = document.getElementById('accountAvatar');
const accountEmail = document.getElementById('accountEmail');
const accountSync = document.getElementById('accountSync');
const syncBtn = document.getElementById('syncBtn');
const signOutBtn = document.getElementById('signOutBtn');
const avatarBtn = document.getElementById('avatarBtn');
const removeAvatarBtn = document.getElementById('removeAvatarBtn');

const dialog = document.getElementById('gameDialog');
const dialogTitle = document.getElementById('dialogTitle');
const fPath = document.getElementById('fPath');
const fName = document.getElementById('fName');
const coverSection = document.getElementById('coverSection');
const optSection = document.getElementById('optSection');
const fArgs = document.getElementById('fArgs');
const fAddMin = document.getElementById('fAddMin');
const fNotes = document.getElementById('fNotes');
const coverPreview = document.getElementById('coverPreview');

let games = [];
let query = '';
let tab = 'library'; // 'library' | 'downloads' | 'favorites' | 'stats' | 'friends' | 'settings'
let downloadDir = '';
let settings = { cardSize: 'medium', startupAnimation: true, startWithWindows: false, sort: 'name' };
let appInfo = { version: '', dataDir: '', packaged: false };
let account = { email: null, syncing: false, lastSync: null, error: null };
let locked = false; // true while the welcome (create-account) screen is up. It's optional: "Not now" closes it.
let booted = false; // the startup sequence has finished deciding what to show
let authMode = 'signin'; // 'signin' | 'signup'
let profileAvatar = { user: null, file: null }; // profile picture of the signed-in user
let animateCards = true; // stagger the grid in once, during startup
let form = null; // { mode: 'add' | 'edit', id, path, name, coverSrc, existingCover, resetCover }

// ---------- Helpers ----------
function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Up late.';
  if (h < 12) return 'Good morning.';
  if (h < 18) return 'Good afternoon.';
  return 'Good evening.';
}

function hoursText(seconds) {
  if (seconds < 60) return '0 minutes';
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`;
  const hrs = seconds / 3600;
  const rounded = hrs < 10 ? hrs.toFixed(1) : Math.round(hrs).toString();
  return `${rounded} hours`;
}

function playedText(seconds) {
  if (!seconds) return 'Not played yet';
  return `${hoursText(seconds)} played`;
}

function agoText(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} minutes ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? '' : 's'} ago`;
}

// "42m" / "3.5h" for tight spaces (chart labels).
function shortTime(seconds) {
  if (seconds < 60) return seconds > 0 ? '<1m' : '0';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  const h = seconds / 3600;
  return `${h < 10 ? h.toFixed(1) : Math.round(h)}h`;
}

function dayKey(date) {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function showToast(message, kind = 'error') {
  toast.textContent = message;
  toast.className = 'toast' + (kind === 'info' ? ' info' : '');
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => (toast.hidden = true), 5000);
}

function coverUrl(fileName) {
  return `cover://covers/${encodeURIComponent(fileName)}`;
}

function localFileUrl(p) {
  return 'file:///' + p.replace(/\\/g, '/').replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
}

// Install (again) a game that was uninstalled, from the links saved when it was first downloaded.
async function installGame(g) {
  try {
    await window.launcher.installGame(g.id);
    showToast(`Downloading ${g.name}…`, 'info');
  } catch (err) {
    showToast(cleanIpcError(err));
  }
}
// The active re-install download for a library game, if any.
function installJobFor(g) {
  return downloadList.find((d) => d.reinstallOf === g.id && ['queued', 'waiting', 'downloading', 'paused', 'extracting', 'error'].includes(d.status));
}
function canInstall(g) { return !!(g.uninstalled && g.dl && g.dl.url); }

// The game's file is gone: look for the right program in its folder; if that fails, open the Locate window.
async function fixMissing(g, thenPlay) {
  let res = null;
  try { res = await window.launcher.autoFixGame(g.id); } catch { res = null; }
  if (res && res.ok) {
    showToast(res.same ? `${g.name} is there after all.` : `Found ${res.name || 'the game file'} for ${g.name}.`, 'info');
    if (thenPlay) { playSound('launch'); window.launcher.launch(g.id).then(handleLaunchResult); }
  } else {
    showToast((res && res.reason) || "Couldn't find the game file.", 'info');
    openDialog('edit', g);
  }
}

function toggleGame(g) {
  if (g.uninstalling) return;
  if (!g.path && canInstall(g)) { if (!installJobFor(g)) installGame(g); return; }
  if (!g.path) { openDialog('edit', g); return; } // not on this PC yet: locate it
  if (g.missing && !g.running) { fixMissing(g, true); return; }
  if (g.running) window.launcher.stop(g.id);
  else { playSound('launch'); window.launcher.launch(g.id).then(handleLaunchResult); }
}

const ICON_PLAY = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7.5 4.8v14.4a1 1 0 0 0 1.5.86l12-7.2a1 1 0 0 0 0-1.72l-12-7.2a1 1 0 0 0-1.5.86z"/></svg>';
const ICON_DL = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/></svg>';
const ICON_STOP = '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2.5"/></svg>';
const ICON_STAR = '<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg>';

// ---------- Default covers + glow colours ----------
// Every game gets a cover. Real art when we have it; otherwise a generated
// default: a tinted plate (hue comes from the name, so it's stable), a big
// initial, the game's own icon, and its title.
function hueFor(name) {
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
}

// "r, g, b" for the soft glow behind a game: the cover's own colour when known.
function glowFor(g) {
  if (Array.isArray(g.tint) && g.tint.length === 3) return g.tint.join(', ');
  return hslToRgb(hueFor(g.name), 38, 52).join(', ');
}

function paintPlaceholder(el, g, compact = false) {
  el.classList.add('placeholder');
  if (compact) el.classList.add('compact');
  el.style.setProperty('--h', String(hueFor(g.name)));

  const letter = document.createElement('span');
  letter.className = 'ph-letter';
  const initial = (String(g.name).trim().match(/[\p{L}\p{N}]/u) || ['?'])[0];
  letter.textContent = initial.toUpperCase();
  el.appendChild(letter);

  if (g.icon && !compact) {
    const img = document.createElement('img');
    img.className = 'ph-icon';
    img.src = g.icon;
    img.alt = '';
    el.appendChild(img);
  }
  if (!compact) {
    const title = document.createElement('span');
    title.className = 'ph-name';
    title.textContent = g.name;
    el.appendChild(title);
  }
}

// Returns true when real art was painted.
function paintCover(el, g, compact = false) {
  if (g.cover) {
    el.style.backgroundImage = `url("${coverUrl(g.cover)}")`;
    return true;
  }
  paintPlaceholder(el, g, compact);
  return false;
}

// ---------- Tabs ----------
function moveInk() {
  const active = tabsEl.querySelector('.tab.active');
  if (!active) return;
  tabInk.style.height = active.offsetHeight + 'px';
  tabInk.style.transform = `translateY(${active.offsetTop}px)`;
}

function setTab(name) {
  if (name === tab) return;
  if (name !== 'downloads') { try { closeDlDetail(); } catch {} }
  tab = name;
  tabsEl.querySelectorAll('.tab').forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  moveInk();

  const onGames = name === 'library' || name === 'favorites';
  pageGames.hidden = !onGames;
  pageStats.hidden = name !== 'stats';
  pageFriends.hidden = name !== 'friends';
  if (name === 'friends') openFriendsTab();
  pageSettings.hidden = name !== 'settings';
  pageDownloads.hidden = name !== 'downloads';
  main.scrollTop = 0;

  render({ intro: true });

  if (!onGames) {
    const page = name === 'stats' ? pageStats : name === 'friends' ? pageFriends : name === 'downloads' ? pageDownloads : pageSettings;
    page.classList.remove('enter');
    void page.offsetWidth; // restart the entrance animation
    page.classList.add('enter');
  }
}

tabsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.tab');
  if (!btn) return;
  setTab(btn.dataset.tab);
});

window.addEventListener('resize', moveInk);

// ---------- Sorting ----------
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
const sorters = {
  name: byName,
  recent: (a, b) => new Date(b.lastPlayed || 0) - new Date(a.lastPlayed || 0) || byName(a, b),
  played: (a, b) => (b.playTimeSeconds || 0) - (a.playTimeSeconds || 0) || byName(a, b),
  added: (a, b) => new Date(b.addedAt || 0) - new Date(a.addedAt || 0) || byName(a, b),
  size: (a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0) || byName(a, b),
};

// ---------- Rendering: library + favorites ----------
function jumpTile(g, capText) {
    const tile = make('div', 'jt' + (g.running ? ' is-running' : ''));
    tile.style.setProperty('--glow', glowFor(g));
    const art = make('div', 'cover jt-art');
    paintCover(art, g, true);
    if (isAdultGame(g) && blurOn()) { art.classList.add('adult-blur'); art.append(make('span', 'adult-tag', '18+')); }
    const cap = make('div', 'jt-cap');
    const txt = make('div', 'jt-txt');
    txt.append(make('b', '', g.name), make('span', '', capText));
    const go = make('button', 'jt-go');
    go.setAttribute('aria-label', (g.running ? 'Stop ' : !g.path && canInstall(g) ? 'Install ' : 'Play ') + g.name);
    go.innerHTML = g.running ? ICON_STOP : !g.path && canInstall(g) ? ICON_DL : ICON_PLAY;
    go.addEventListener('click', (e) => { e.stopPropagation(); toggleGame(g); });
    cap.append(txt, go);
    tile.append(art, cap);
    tile.addEventListener('dblclick', () => toggleGame(g));
    return tile;
}

// "Just downloaded": games you downloaded in the last 2 weeks and haven't played yet, so they're easy to find.
const freshEl = document.getElementById('fresh');
function renderFresh() {
  const cutoff = Date.now() - 14 * 864e5;
  const list = games
    .filter((g) => g.downloadedAt && !g.lastPlayed && !g.running && Date.parse(g.downloadedAt) > cutoff)
    .sort((x, y) => Date.parse(y.downloadedAt) - Date.parse(x.downloadedAt))
    .slice(0, 4);
  if (tab !== 'library' || !list.length || query) { freshEl.hidden = true; return; }
  freshEl.hidden = false;
  freshEl.replaceChildren();
  const head = make('div', 'jump-head');
  head.append(make('h2', '', 'Just downloaded'));
  freshEl.appendChild(head);
  const row = make('div', 'jump-row');
  for (const g of list) row.appendChild(jumpTile(g, `New · ${agoText(g.downloadedAt)}`));
  freshEl.appendChild(row);
}

function renderFeatured() {
  // "Jump back in": the games you played most recently, as tiles
  const played = games.filter((g) => g.lastPlayed || g.running);
  if (tab !== 'library' || !played.length || query) {
    featuredEl.hidden = true;
    return;
  }
  const list = [...played].sort((x, y) => (y.running ? 1 : 0) - (x.running ? 1 : 0) || new Date(y.lastPlayed || 0) - new Date(x.lastPlayed || 0)).slice(0, 4);
  featuredEl.hidden = false;
  featuredEl.replaceChildren();
  const head = make('div', 'jump-head');
  head.append(make('h2', '', list[0].running ? 'Playing now' : 'Jump back in'));
  featuredEl.appendChild(head);
  const row = make('div', 'jump-row');
  for (const g of list) row.appendChild(jumpTile(g, g.running ? 'Playing now' : `${playedText(g.playTimeSeconds)} · ${agoText(g.lastPlayed)}`));
  featuredEl.appendChild(row);
}

// ---------- Hero stage: floating covers, big greeting, numbers ----------
const FLOAT_SLOTS = [ // x%, y px, size px, depth (back is blurrier and moves less). Kept out of the middle so the buttons stay clear.
  [2, 30, 150, 'f'], [8, 262, 108, 'b'], [22, 10, 96, 'b'], [3, 320, 96, 'f'],
  [86, 40, 150, 'f'], [85, 262, 108, 'b'], [74, 10, 96, 'b'], [90, 320, 96, 'f'],
];
let floatSig = '';
function paintHeroFloat() {
  const box = document.getElementById('heroFloat');
  const picks = games.filter((g) => g.cover).concat(games.filter((g) => !g.cover)).slice(0, FLOAT_SLOTS.length);
  const sig = picks.map((g) => g.id + (g.cover || '')).join('|');
  if (sig === floatSig) return;
  floatSig = sig;
  box.replaceChildren();
  const back = make('div', 'fl-layer back'), front = make('div', 'fl-layer front');
  picks.forEach((g, i) => {
    // spread the games over the slots so covers and colours alternate left to right
    const [x, y, s, depth] = FLOAT_SLOTS[i];
    const t = make('div', 'ft ' + (i % 2 ? 'ft-a' : 'ft-b'));
    t.style.cssText = `left:${x}%;top:${y}px;width:${s}px;height:${Math.round(s * 1.18)}px;--d:${(i * 0.18).toFixed(2)}s;--glow:${glowFor(g)}`;
    const inn = make('div', 'ft-in cover' + (depth === 'b' ? ' soft' : ''));
    paintCover(inn, g, true);
    inn.appendChild(make('span', 'ft-name', g.name));
    t.appendChild(inn);
    (depth === 'b' ? back : front).appendChild(t);
  });
  box.append(back, front);
}
(() => {
  const stage = document.getElementById('heroStage');
  let raf = 0, mx = 0, my = 0;
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; stage.style.setProperty('--mx', mx.toFixed(3)); stage.style.setProperty('--my', my.toFixed(3)); });
  });
  stage.addEventListener('pointerleave', () => { mx = 0; my = 0; stage.style.setProperty('--mx', '0'); stage.style.setProperty('--my', '0'); });
  document.addEventListener('visibilitychange', () => document.body.classList.toggle('paused', document.hidden)); // no animation work while minimised
})();
// The big panel for the game you played last: tint, title, numbers, cover, watermark letter.
let heroSig = '';
function paintHeroGame(last, isFav) {
  const stage = document.getElementById('heroStage');
  const box = document.getElementById('heroGame');
  const art = document.getElementById('heroArt');
  const edit = document.getElementById('heroEdit');
  const show = !!last && !isFav;
  box.hidden = art.hidden = edit.hidden = !show;
  document.getElementById('heroRandom').hidden = !show || games.filter((g) => g.path && !g.running).length < 2;
  stage.classList.toggle('has-game', show);
  stage.classList.toggle('is-live', show && !!last.running);
  if (!show) { heroSig = ''; stage.classList.remove('has-art'); return; }
  stage.style.setProperty('--hero-rgb', glowFor(last));
  document.getElementById('heroGameEyebrow').textContent = last.running ? 'Playing now' : 'Continue playing';
  const bits = [];
  if (last.playTimeSeconds) bits.push(['Played', hoursText(last.playTimeSeconds)]);
  if (last.lastPlayed && !last.running) bits.push(['Last played', agoText(last.lastPlayed)]);
  if (games.length > 1) bits.push(['Library', `${games.length} games`]);
  document.getElementById('heroGameMeta').replaceChildren(...bits.map(([l, v]) => {
    const c = make('div', 'hg-stat');
    c.append(make('span', 'hg-l', l), make('b', 'hg-v', v));
    return c;
  }));
  edit.onclick = () => openDialog('edit', last);
  // everything below only changes when the game (or its cover) changes, so the entrance plays once per game
  const sig = last.id + '|' + (last.cover || '') + '|' + last.name;
  if (sig === heroSig) return;
  heroSig = sig;
  const ht = document.getElementById('heroGameTitle');
  ht.setAttribute('aria-label', last.name);
  ht.dataset.len = last.name.length > 24 ? 'xl' : last.name.length > 14 ? 'l' : '';
  let ci = 0;
  ht.replaceChildren(...last.name.split(/(\s+)/).map((part) => {
    if (/^\s+$/.test(part)) return document.createTextNode(' ');
    const w = make('span', 'hg-w');
    w.setAttribute('aria-hidden', 'true');
    for (const ch of part) { const s = make('span', 'hg-c', ch); s.style.setProperty('--ci', String(ci++)); w.appendChild(s); }
    return w;
  }));
  document.getElementById('heroLetter').textContent = (last.name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase();
  art.style.backgroundImage = '';
  art.className = 'hero-art cover';
  paintCover(art, last, false);
  // the panel's backdrop is the game's own art, blurred and dimmed
  const artBg = document.getElementById('heroArtBg');
  artBg.classList.remove('in');
  if (last.cover) {
    artBg.style.backgroundImage = `url("${coverUrl(last.cover)}")`;
    stage.classList.add('has-art');
    void artBg.offsetWidth;
    artBg.classList.add('in');
  } else {
    artBg.style.backgroundImage = '';
    stage.classList.remove('has-art');
  }
  // replay the cover's entrance
  stage.classList.remove('swap');
  void stage.offsetWidth;
  stage.classList.add('swap');
}

// The big numbers count up once, the first time they appear.
let countedUp = false;
function countUpOnce() {
  const row = document.getElementById('statRow');
  if (countedUp || row.hidden || !row.children.length) return;
  countedUp = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  row.querySelectorAll('.stat-b').forEach((el) => {
    const m = /^(\d+(?:\.\d+)?)(.*)$/.exec(el.textContent.trim());
    if (!m) return;
    const end = parseFloat(m[1]), dec = m[1].includes('.') ? 1 : 0, tail = m[2];
    const t0 = performance.now(), dur = 1100;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = (end * e).toFixed(dec) + tail;
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = (0).toFixed(dec) + tail;
    requestAnimationFrame(step);
  });
}
function paintHero(base, isFav) {
  const heroPlay = document.getElementById('heroPlay');
  const active = downloadList.filter((d) => ['queued', 'waiting', 'downloading', 'extracting'].includes(d.status)).length;
  const running = games.find((g) => g.running);
  document.getElementById('heroPillText').textContent = running ? `Playing ${running.name}` : active ? `${active} download${active === 1 ? '' : 's'} running` : isFav ? 'Your favorites' : 'Your library';
  const last = running || [...games].filter((g) => g.lastPlayed).sort((a, b) => new Date(b.lastPlayed) - new Date(a.lastPlayed))[0];
  heroPlay.hidden = !last || isFav;
  paintHeroGame(last, isFav);
  if (last) {
    heroPlay.innerHTML = last.running ? ICON_STOP : ICON_PLAY; // fixed icon markup only
    heroPlay.append(make('span', '', `${last.running ? 'Stop' : 'Play'} ${last.name}`)); // the game's name goes in as text
    heroPlay.onclick = () => toggleGame(last);
  }
  const row = document.getElementById('statRow');
  const installed = games.filter((g) => g.path).length;
  const total = games.reduce((s, g) => s + (g.playTimeSeconds || 0), 0);
  row.hidden = tab !== 'library' || !games.length;
  if (!row.hidden) {
    const cell = (label, big, small) => { const c = make('div', 'stat-cell'); c.append(make('div', 'stat-l', label), make('div', 'stat-b', big), make('div', 'stat-s', small)); return c; };
    const h = total / 3600;
    row.replaceChildren(
      cell('Library', String(games.length), games.length === 1 ? 'game added' : 'games added'),
      cell('Playtime', h >= 10 ? `${Math.round(h)} h` : `${h.toFixed(1)} h`, 'all time'),
      cell('Installed', String(installed), 'ready to play'),
      cell('Downloads', String(active), 'in progress')
    );
  }
  countUpOnce();
  paintHeroFloat();
}

let gridGames = [];
// Library filters: Installed, Never played, Not installed, Updates.
let libFilter = 'all';
const LIB_FILTERS = {
  all: { label: 'All', test: () => true },
  installed: { label: 'Installed', test: (g) => !!g.path && !g.uninstalled },
  unplayed: { label: 'Never played', test: (g) => !g.lastPlayed && !(g.playTimeSeconds > 0) },
  uninstalled: { label: 'Not installed', test: (g) => !g.path || !!g.uninstalled },
  updates: { label: 'Updates', test: (g) => !!updateItemForGame(g) },
  missing: { label: 'File missing', test: (g) => !!g.missing },
  finished: { label: 'Finished', test: (g) => !!g.finished },
  nocover: { label: 'No cover', test: (g) => !g.cover },
};
function renderLibFilters(base) {
  const box = document.getElementById('libFilters');
  const counts = {};
  for (const k of Object.keys(LIB_FILTERS)) counts[k] = base.filter((g) => LIB_FILTERS[k].test(g)).length;
  if (libFilter !== 'all' && !counts[libFilter]) libFilter = 'all';
  const show = Object.keys(LIB_FILTERS).filter((k) => k === 'all' || counts[k] > 0);
  box.hidden = base.length < 3 || show.length < 2;
  box.replaceChildren();
  if (box.hidden) return;
  for (const k of show) {
    const b = make('button', 'lf' + (libFilter === k ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(libFilter === k));
    b.append(document.createTextNode(LIB_FILTERS[k].label));
    if (k !== 'all') b.append(make('span', 'lf-count', String(counts[k])));
    b.addEventListener('click', () => { libFilter = k; renderGames(); });
    box.append(b);
  }
  if (counts.nocover > 0) {
    const f = make('button', 'lf lf-find', 'Find covers');
    f.type = 'button';
    f.title = 'Look for cover art for every game that has none';
    f.addEventListener('click', async () => {
      f.disabled = true;
      const n = await window.launcher.refreshCovers();
      showToast(n ? `Looking for ${n} cover${n === 1 ? '' : 's'}…` : 'Nothing to look for.');
      setTimeout(() => { f.disabled = false; }, 4000);
    });
    box.append(f);
  }
}

// First letter used by the A-Z jump bar. Digits and symbols go under #.
function letterOf(name) {
  const c = (String(name).trim().match(/[\p{L}\p{N}]/u) || ['#'])[0].toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
}
function renderLetterBar(visibleGames) {
  const bar = document.getElementById('letterBar');
  const byName = (settings.sort || 'recent') === 'name';
  bar.replaceChildren();
  const letters = [...new Set(visibleGames.map((g) => letterOf(g.name)))].sort((a, b) => (a === '#' ? -1 : b === '#' ? 1 : a.localeCompare(b)));
  bar.hidden = !(byName && visibleGames.length > 14 && letters.length > 1);
  if (bar.hidden) return;
  for (const l of letters) {
    const b = make('button', 'letter', l);
    b.type = 'button';
    b.setAttribute('aria-label', `Jump to ${l}`);
    b.addEventListener('click', () => {
      const first = grid.querySelector(`.game[data-letter="${l}"]`);
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    bar.appendChild(b);
  }
}
// The second search box (in the sticky bar) and the one by the hero share one search.
(() => {
  const a = document.getElementById('search'), b = document.getElementById('libSearch2');
  if (!a || !b) return;
  b.addEventListener('input', () => { a.value = b.value; a.dispatchEvent(new Event('input', { bubbles: true })); });
  a.addEventListener('input', () => { if (b.value !== a.value) b.value = a.value; });
})();

function renderGames(opts = {}) {
  const isFav = tab === 'favorites';
  const favs = games.filter((g) => g.favorite);
  const base0 = isFav ? favs : games;
  const coll = !isFav && collFilter !== 'all' ? collById(collFilter) : null;
  const base = coll ? base0.filter((g) => coll.games.includes(g.id)) : base0;
  const total = base.reduce((sum, g) => sum + (g.playTimeSeconds || 0), 0);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  greetingEl.textContent = isFav ? 'Favorites' : greeting();
  if (!games.length) statsEl.textContent = 'Your library is empty.';
  else if (isFav) statsEl.textContent = favs.length ? `${plural(favs.length, 'game')} · ${hoursText(total)} played` : 'Nothing starred yet.';
  else statsEl.textContent = `${plural(games.length, 'game')} · ${hoursText(total)} played`;

  const hasGames = games.length > 0;
  emptyState.hidden = hasGames;
  if (!hasGames) paintSetup();
  libraryBlock.hidden = !hasGames;
  emptyFavs.hidden = !(isFav && hasGames && favs.length === 0);
  renderFeatured();
  renderFresh();
  paintHero(base, isFav);
  if (typeof renderFriendsPlaying === 'function') renderFriendsPlaying();
  updateDownloads();

  const q = query.trim().toLowerCase();
  renderLibFilters(base);
  const visible = base.filter((g) => (!q || g.name.toLowerCase().includes(q)) && LIB_FILTERS[libFilter].test(g)).sort(sorters[settings.sort] || byName);

  sectionTitle.textContent = isFav ? 'Starred games' : coll ? coll.name : 'All games';
  renderCollRow();
  sectionCount.textContent = base.length ? (q ? `${visible.length} of ${base.length}` : String(base.length)) : '';
  noResults.hidden = !(base.length > 0 && visible.length === 0);
  document.getElementById('libTip').hidden = base.length === 0;

  const intro = animateCards || opts.intro;
  const firstDelay = animateCards ? 5 : 0.5;

  grid.replaceChildren();
  gridGames = visible;
  renderLetterBar(visible);
  visible.forEach((g, i) => {
    const el = document.createElement('article');
    el.className = 'game' + (g.running ? ' is-running' : '');
    el.dataset.letter = letterOf(g.name);
    el.style.setProperty('--glow', glowFor(g));
    if (intro) {
      el.classList.add('rise');
      el.style.setProperty('--i', String(firstDelay + Math.min(i, 14) * 0.55));
    }

    const cover = make('div', 'cover');
    const hasArt = paintCover(cover, g);
    if (hasArt) cover.classList.add('has-art');
    if (g.missing) {
      const mb = make('button', 'missing-tag', 'File missing · Find it');
      mb.type = 'button';
      mb.title = "The game's file isn't where Zruxr last saw it. Click to look for it in the game's folder.";
      mb.addEventListener('click', (e) => { e.stopPropagation(); fixMissing(g, false); });
      cover.append(mb);
    }
    if (isAdultGame(g) && blurOn()) { cover.classList.add('adult-blur'); cover.append(make('span', 'adult-tag', '18+')); }
    const upItem = updateItemForGame(g);
    if (upItem) {
      const ub = make('button', 'upd-badge', 'Update available');
      ub.type = 'button';
      ub.title = `${upItem.title} is in your sources`;
      ub.addEventListener('click', (e) => { e.stopPropagation(); setTab('downloads'); dlSect = 'all'; dlQuery = ''; dlSearch.value = ''; openDlDetail(upItem.id); });
      cover.append(ub);
    }
    cover.addEventListener('dblclick', () => {
      if (!g.running && g.path) toggleGame(g);
    });

    if (!hasArt && g.findingCover) cover.appendChild(make('div', 'cover-status pulse', 'Finding cover…'));

    const fav = make('button', 'fav-btn' + (g.favorite ? ' on' : ''));
    fav.innerHTML = ICON_STAR;
    fav.title = g.favorite ? 'Remove from favorites' : 'Add to favorites';
    fav.setAttribute('aria-pressed', String(!!g.favorite));
    fav.addEventListener('click', async (e) => {
      e.stopPropagation();
      games = await window.launcher.toggleFavorite(g.id);
      render();
    });
    cover.appendChild(fav);

    const btn = make('button', 'cover-btn' + (g.running ? ' stop' : ''));
    const job = !g.path ? installJobFor(g) : null;
    const offerInstall = !g.path && canInstall(g);
    btn.innerHTML = (g.running ? ICON_STOP : offerInstall ? ICON_DL : ICON_PLAY) + `<span>${g.running ? 'Stop' : g.path ? 'Play' : offerInstall ? 'Install' : 'Locate'}</span>`;
    btn.addEventListener('click', () => toggleGame(g));
    if (!job && !g.uninstalling) cover.appendChild(btn);

    if (g.running) {
      cover.appendChild(make('div', 'running-tag', 'Running'));
    } else if (g.uninstalling) {
      cover.appendChild(make('div', 'running-tag remote', 'Uninstalling…'));
    } else if (!g.path) {
      cover.appendChild(make('div', 'running-tag remote', g.uninstalled ? 'Not installed' : 'Not on this PC'));
    }
    if (!g.path) el.classList.add('not-installed');
    if (job || g.uninstalling) cover.appendChild(installOverlay(g, job));
    el.appendChild(cover);

    const name = make('div', 'game-name', g.name);
    name.title = g.name;
    const meta = make('div', 'game-meta', playedText(g.playTimeSeconds));

    const actions = make('div', 'game-actions');
    actions.append(
      ...(canInstall(g) && !installJobFor(g) ? [linkButton('Install', () => installGame(g))] : []),
      linkButton(g.path ? 'Edit' : 'Locate', () => openDialog('edit', g)),
      ...(g.path ? [linkButton('Folder', () => window.launcher.showInFolder(g.id))] : []),
      ...(g.canUninstall ? [linkButton('Uninstall', () => uninstallGame(g), 'danger')] : []),
      linkButton(g.canUninstall || g.uninstalled ? 'Remove from library' : 'Remove', () => removeGame(g), 'danger')
    );

    el.append(name, meta, actions);
    grid.appendChild(el);
  });
}

function linkButton(label, onClick, extraClass = '') {
  const b = document.createElement('button');
  b.className = `link ${extraClass}`.trim();
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

// ---------- Rendering: stats ----------
// Achievements come from numbers Zruxr already tracks (see achievements.js).
function achievementStats() {
  const played = games.filter((g) => (g.playTimeSeconds || 0) > 0);
  return {
    hours: games.reduce((s, g) => s + (g.playTimeSeconds || 0), 0) / 3600,
    played: played.length,
    owned: games.length,
    longest: played.reduce((m, g) => Math.max(m, g.playTimeSeconds || 0), 0) / 3600,
    finished: games.filter((g) => g.finished).length,
    favorites: games.filter((g) => g.favorite).length,
    friends: friendsData && Array.isArray(friendsData.friends) ? friendsData.friends.length : 0,
    sources: Array.isArray(sourceList) ? sourceList.length : 0,
  };
}
function allAchievements() { return window.ZR_ACH ? window.ZR_ACH.evaluate(achievementStats()) : []; }

// Tell the person once about each new one. The first run only records what they already have.
async function checkAchievementToasts() {
  if (!games.length) return;
  if (performance.now() < 8000) { setTimeout(checkAchievementToasts, 8200 - performance.now()); return; } // let friends and sources load first, so they are not announced as new
  const list = allAchievements();
  const done = list.filter((a) => a.done).map((a) => a.id);
  const seen = Array.isArray(settings.seenAch) ? settings.seenAch : null;
  if (seen && done.every((id) => seen.includes(id))) return;
  const fresh = seen ? list.filter((a) => a.done && !seen.includes(a.id)) : [];
  try { settings = await window.launcher.setSettings({ seenAch: done }); } catch {}
  for (const a of fresh.slice(0, 3)) showToast(`Achievement unlocked: ${a.name}`, 'info');
}

function renderMilestones() {
  const list = allAchievements();
  const box = document.getElementById('milesList');
  box.replaceChildren();
  const order = { gold: 0, silver: 1, bronze: 2 };
  // finished first (best tier first), then the nearest to being done
  const sorted = [...list].sort((x, y) => (y.done - x.done) || (x.done ? order[x.tier] - order[y.tier] : (y.have / y.need) - (x.have / x.need)));
  for (const a of sorted) {
    const b = make('div', `mile ${a.tier}` + (a.done ? ' on' : ''));
    const top = make('div', 'mile-top');
    top.append(make('span', 'mile-tier'), make('div', 'mile-name', a.name));
    b.appendChild(top);
    b.appendChild(make('div', 'mile-sub', a.done ? a.desc : `${a.desc} ${Math.floor(a.have)} of ${a.need}`));
    const bar = make('div', 'mile-bar');
    const fill = make('div', 'mile-fill');
    fill.style.setProperty('width', Math.min(100, Math.round((a.have / a.need) * 100)) + '%');
    bar.appendChild(fill);
    b.appendChild(bar);
    box.appendChild(b);
  }
  document.getElementById('milesSub').textContent = `${list.filter((a) => a.done).length} of ${list.length} unlocked`;
}

// First-launch checklist, shown while the library is empty. Ticks itself off from what already exists.
let setupToken = 0;
async function paintSetup() {
  const token = ++setupToken;
  const mark = (step, done) => { const li = document.querySelector(`.setup-step[data-step="${step}"]`); if (li) li.classList.toggle('done', !!done); };
  mark('games', games.length > 0);
  try {
    const [src, deb] = await Promise.all([window.launcher.sourcesList(), window.launcher.debridState()]);
    if (token !== setupToken) return;
    mark('source', Array.isArray(src) && src.length > 0);
    mark('debrid', !!(deb && deb.connected));
  } catch {}
}
function openSettingsAt(selector) {
  setTab('settings');
  setTimeout(() => { const el = document.querySelector(selector); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 250);
}
document.getElementById('emptyDebridBtn').addEventListener('click', () => openSettingsAt('#debridToken'));
document.getElementById('emptyThemeBtn').addEventListener('click', () => openSettingsAt('#themePicker, [data-theme-pick], .theme-grid'));

function renderStats() {
  const total = games.reduce((s, g) => s + (g.playTimeSeconds || 0), 0);
  const playedGames = games.filter((g) => g.playTimeSeconds > 0);
  document.getElementById('statsSub').textContent = games.length
    ? `${hoursText(total)} across ${games.length} game${games.length === 1 ? '' : 's'}`
    : 'Add some games to start tracking.';

  // Last 7 days (local calendar days, oldest first).
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    const seconds = games.reduce((s, g) => s + ((g.daily && g.daily[key]) || 0), 0);
    days.push({ seconds, today: i === 0, label: i === 0 ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short' }), date: d });
  }
  const weekSeconds = days.reduce((s, d) => s + d.seconds, 0);
  const top = [...playedGames].sort((a, b) => b.playTimeSeconds - a.playTimeSeconds);

  // Tiles
  const tiles = document.getElementById('statTiles');
  tiles.replaceChildren();
  const addTile = (label, value, unit, sub, text = false) => {
    const t = make('div', 'tile');
    t.appendChild(make('div', 'tile-label', label));
    const v = make('div', 'tile-value' + (text ? ' text' : ''));
    v.appendChild(document.createTextNode(value));
    if (unit) v.appendChild(make('span', 'unit', unit));
    t.appendChild(v);
    t.appendChild(make('div', 'tile-sub', sub));
    tiles.appendChild(t);
  };
  const split = (seconds) => {
    if (seconds < 3600) return [String(Math.floor(seconds / 60)), 'min'];
    const h = seconds / 3600;
    return [h < 100 ? h.toFixed(1) : String(Math.round(h)), 'hrs'];
  };
  const [tv, tu] = split(total);
  const [wv, wu] = split(weekSeconds);
  addTile('Total play time', tv, tu, playedGames.length ? `${playedGames.length} game${playedGames.length === 1 ? '' : 's'} played` : 'Nothing played yet');
  addTile('This week', wv, wu, weekSeconds ? 'Over the last 7 days' : 'Quiet so far');
  const [av, au] = split(weekSeconds / 7);
  addTile('Daily average', av, au, 'Over the last 7 days');
  const best = days.reduce((m, d) => (d.seconds > m.seconds ? d : m), days[0]);
  addTile('Busiest day', best.seconds ? best.label : '—', '', best.seconds ? hoursText(best.seconds) : 'No play yet this week', true);

  renderMilestones();

  // Weekly chart
  const chart = document.getElementById('weekChart');
  chart.replaceChildren();
  const max = Math.max(...days.map((d) => d.seconds), 1);
  days.forEach((d, i) => {
    const col = make('div', 'bar-col' + (d.today ? ' today' : ''));
    col.title = `${d.date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}: ${hoursText(d.seconds)}`;
    col.appendChild(make('div', 'bar-val', shortTime(d.seconds)));
    const track = make('div', 'bar-track');
    const bar = make('div', 'bar' + (d.seconds ? '' : ' zero'));
    bar.style.setProperty('--v', String(Math.max(4, Math.round((d.seconds / max) * 100))));
    bar.style.setProperty('--k', String(i));
    track.appendChild(bar);
    col.appendChild(track);
    col.appendChild(make('div', 'bar-day', d.label));
    chart.appendChild(col);
  });
  document.getElementById('weekTotal').textContent = weekSeconds ? hoursText(weekSeconds) : '';
  document.getElementById('weekNote').textContent = weekSeconds
    ? 'Daily history is kept on this PC.'
    : 'No play time recorded this week yet. Daily history is kept on this PC and starts from this version.';

  // Most played list
  const list = document.getElementById('topList');
  list.replaceChildren();
  const maxPlayed = top[0] ? top[0].playTimeSeconds : 1;
  top.slice(0, 8).forEach((g, i) => {
    const li = make('li', 'top-item');
    li.appendChild(make('span', 'rank', String(i + 1)));
    const thumb = make('div', 'thumb');
    paintCover(thumb, g, true);
    li.appendChild(thumb);
    const mid = make('div', 'top-main');
    mid.appendChild(make('div', 'top-name', g.name));
    const bar = make('div', 'top-bar');
    const fill = document.createElement('i');
    fill.style.setProperty('--v', String(Math.max(3, Math.round((g.playTimeSeconds / maxPlayed) * 100))));
    fill.style.setProperty('--k', String(i));
    bar.appendChild(fill);
    mid.appendChild(bar);
    li.appendChild(mid);
    li.appendChild(make('span', 'top-time', shortTime(g.playTimeSeconds)));
    list.appendChild(li);
  });
  document.getElementById('topNote').hidden = top.length > 0;
}

// ---------- Rendering: settings ----------
function renderSettings() {
  document.querySelectorAll('#sizeSeg button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.size === settings.cardSize));
  });
  document.querySelectorAll('#themePicker button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.theme === (settings.theme || 'dark'))));
  document.getElementById('customRow').hidden = settings.theme !== 'custom';
  const cc = customColours();
  document.getElementById('cuBg').value = cc.bg;
  document.getElementById('cuText').value = cc.text;
  document.getElementById('cuAccent').value = cc.accent;
  document.getElementById('optSplash').checked = !!settings.startupAnimation;
  document.getElementById('optSplashTrail').checked = settings.splashTrail !== false;
  document.getElementById('optSplashTrail').disabled = !settings.startupAnimation;
  document.getElementById('optSounds').checked = settings.sounds !== false;
  document.getElementById('optBlurAdult').checked = settings.blurAdult !== false;
  document.getElementById('optDlLimit').value = String(settings.dlLimit || 0);
  document.getElementById('optDlConn').value = String(settings.dlConnections || 4);
  document.getElementById('optDlParallel').value = String(settings.dlParallel || 3);
  paintAccentOption();
  loadDebrid();
  document.getElementById('optDownloads').checked = settings.showDownloads !== false;

  document.getElementById('optTray').checked = settings.closeToTray !== false;
  document.getElementById('optSimpleHost').checked = settings.simpleHost !== false;
  document.getElementById('optShowHost').checked = settings.showHostWindow === true;
  const startup = document.getElementById('optStartup');
  startup.checked = !!settings.startWithWindows;
  startup.disabled = !appInfo.packaged;
  document.getElementById('startDesc').textContent = appInfo.packaged
    ? 'Open Zruxr when you sign in to your PC.'
    : 'Available in the installed or portable app (not when running with npm start).';

  document.getElementById('acctDesc').textContent = account.email
    ? `Signed in as ${account.email}`
    : 'Not signed in. Sign in to sync your library between PCs.';
  document.getElementById('dataPath').textContent = appInfo.dataDir || '…';
  document.getElementById('dlPath').textContent = downloadDir || '…';
  renderUpdateSetting();
  document.getElementById('about').textContent = appInfo.version
    ? `Zruxr ${appInfo.version} · Type is Inter, used under the SIL Open Font License.`
    : '';
}

const THEMES = ['dark', 'midnight', 'violet', 'crimson', 'forest', 'light', 'ember', 'ocean', 'rose', 'volt', 'nord', 'sand', 'custom'];
const CUSTOM_DEFAULT = { bg: '#0e0e12', text: '#eeeef2', accent: '#7c9cff' };
const HEX6 = /^#[0-9a-f]{6}$/i;
function customColours() {
  const c = settings.customTheme || {};
  return { bg: HEX6.test(c.bg) ? c.bg : CUSTOM_DEFAULT.bg, text: HEX6.test(c.text) ? c.text : CUSTOM_DEFAULT.text, accent: HEX6.test(c.accent) ? c.accent : CUSTOM_DEFAULT.accent };
}
// The custom theme only sets three colours; styles.css works out panels, lines and muted text from them.
// Text that is too close to the background colour makes the whole app unreadable, so the applied text colour
// is nudged to white or black when the contrast is too low. The saved colours stay exactly as picked.
function readableText(bg, text) {
  const chan = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * chan((n >> 16) & 255) + 0.7152 * chan((n >> 8) & 255) + 0.0722 * chan(n & 255); };
  const ratio = (a, b) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
  if (ratio(bg, text) >= 4.5) return { text, nudged: false };
  return { text: L(bg) > 0.4 ? '#14141a' : '#f2f3f7', nudged: true };
}
let customWarned = false;
function applyCustomTheme(c = customColours(), warn = false) {
  const root = document.documentElement.style;
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
  const r = readableText(c.bg, c.text);
  if (warn && r.nudged && !customWarned) { customWarned = true; showToast("That text colour is too close to the background to read, so Zruxr is showing it in black or white instead.", 'info'); }
  if (!r.nudged) customWarned = false;
  root.setProperty('--cu-bg', c.bg);
  root.setProperty('--cu-text', r.text);
  root.setProperty('--cu-accent', c.accent);
  root.setProperty('--cu-ink', accentInk(c.accent));
  root.setProperty('--cu-scheme', lum(c.bg) > 0.5 ? 'light' : 'dark');
}
function applyView() {
  const v = ['grid', 'list', 'compact'].includes(settings.libView) ? settings.libView : 'grid';
  grid.dataset.view = v;
  document.querySelectorAll('#viewSwitch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
}
document.getElementById('viewSwitch').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-view]');
  if (!b) return;
  saveSettings({ libView: b.dataset.view });
  render({ intro: true });
});
function applySettings() {
  document.documentElement.dataset.size = settings.cardSize;
  document.documentElement.dataset.theme = THEMES.includes(settings.theme) ? settings.theme : 'dark';
  if (settings.theme === 'custom') applyCustomTheme();
  applyView();
  applyBigPicture();
  paintBackupCopy();
  sortSelect.value = settings.sort;
}

async function saveSettings(patch) {
  settings = await window.launcher.setSettings(patch);
  applySettings();
  renderSettings();
}

document.getElementById('themePicker').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-theme]');
  if (b) saveSettings({ theme: b.dataset.theme });
});

const cuNow = () => ({ bg: document.getElementById('cuBg').value, text: document.getElementById('cuText').value, accent: document.getElementById('cuAccent').value });
for (const id of ['cuBg', 'cuText', 'cuAccent']) {
  document.getElementById(id).addEventListener('input', () => applyCustomTheme(cuNow(), true)); // live preview
  document.getElementById(id).addEventListener('change', () => saveSettings({ customTheme: cuNow() }));
}
document.getElementById('cuReset').addEventListener('click', () => saveSettings({ customTheme: null }));

document.getElementById('sizeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-size]');
  if (b) saveSettings({ cardSize: b.dataset.size });
});
document.getElementById('optTray').addEventListener('change', (e) => saveSettings({ closeToTray: e.target.checked }));
document.getElementById('optSimpleHost').addEventListener('change', (e) => saveSettings({ simpleHost: e.target.checked }));
document.getElementById('optShowHost').addEventListener('change', (e) => saveSettings({ showHostWindow: e.target.checked }));
document.getElementById('optSplash').addEventListener('change', (e) => { saveSettings({ startupAnimation: e.target.checked }); document.getElementById('optSplashTrail').disabled = !e.target.checked; });
document.getElementById('optSplashTrail').addEventListener('change', (e) => saveSettings({ splashTrail: e.target.checked }));
document.getElementById('optDownloads').addEventListener('change', (e) => saveSettings({ showDownloads: e.target.checked }).then(updateDownloads));
document.getElementById('scanNow').addEventListener('click', () => openScan());
document.getElementById('optStartup').addEventListener('change', (e) => saveSettings({ startWithWindows: e.target.checked }));
document.getElementById('manageAccount').addEventListener('click', () => setAccountOpen(true));
document.getElementById('openData').addEventListener('click', () => window.launcher.openDataFolder());

// Recent page errors, kept for the debug info.
const pageErrors = [];
window.addEventListener('error', (e) => { pageErrors.push(String(e.message || e.error || 'error')); if (pageErrors.length > 20) pageErrors.shift(); });
window.addEventListener('unhandledrejection', (e) => { pageErrors.push(String((e.reason && e.reason.message) || e.reason || 'rejected')); if (pageErrors.length > 20) pageErrors.shift(); });
document.getElementById('copyDebug').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget;
  try {
    const text = await window.launcher.debugInfo(pageErrors);
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch { btn.textContent = 'Could not copy'; }
  setTimeout(() => { btn.textContent = 'Copy'; }, 1800);
});
document.getElementById('refreshCovers').addEventListener('click', async () => {
  const n = await window.launcher.refreshCovers();
  showToast(n ? `Looking for ${n} cover${n === 1 ? '' : 's'}…` : 'Every game already has a cover.', 'info');
});

sortSelect.addEventListener('change', () => {
  saveSettings({ sort: sortSelect.value });
  render({ intro: true });
});

// ---------- Render dispatcher ----------
function render(opts = {}) {
  // The favorites tab shows how many games are starred.
  const favs = games.filter((g) => g.favorite).length;
  favCount.textContent = String(favs);
  favCount.hidden = favs === 0;
  moveInk();

  checkAchievementToasts();
  if (tab === 'stats') renderStats();
  else if (tab === 'settings') renderSettings();
  else if (tab === 'friends') return; // placeholder page, nothing to draw yet
  else if (tab === 'downloads') updateDownloads();
  else renderGames(opts);
}

// A game closed within seconds, or crashed: the .exe chosen for it may be the wrong one.
const launchHelp = document.getElementById('launchHelp');
let launchHelpId = null;
function showLaunchTrouble(t) {
  const g = games.find((x) => x.id === t.id);
  if (!g) return;
  launchHelpId = t.id;
  document.getElementById('launchHelpTitle').textContent =
    t.kind === 'error' ? `"${t.name}" could not start.` :
    t.kind === 'crash' ? `"${t.name}" stopped after ${t.seconds} s (it may have crashed).` :
    `"${t.name}" closed after ${t.seconds} s.`;
  document.getElementById('launchHelpBody').textContent =
    ' If it did not open or keeps crashing, the wrong .exe may be selected. Press Change .exe and pick another one. (Some games open through a launcher that closes by itself: then this is fine.)';
  launchHelp.hidden = false;
}
document.getElementById('launchHelpChange').addEventListener('click', () => {
  const g = games.find((x) => x.id === launchHelpId);
  launchHelp.hidden = true;
  if (g) openDialog('edit', g);
});
document.getElementById('launchHelpFolder').addEventListener('click', () => { if (launchHelpId) window.launcher.showInFolder(launchHelpId); });
document.getElementById('launchHelpClose').addEventListener('click', () => { launchHelp.hidden = true; });

function handleLaunchResult(res) {
  if (res && res.ok) launchHelp.hidden = true;
  if (res && !res.ok) showToast(res.error || 'Could not launch the game.');
}

async function uninstallGame(g) {
  const res = await window.launcher.uninstallGame(g.id); // the confirm box is a native one, shown by the main process
  if (res.games) games = res.games;
  if (res.ok) showToast(`${g.name} was uninstalled. It stays in your library.`, 'info');
  else if (res.error) showToast(res.error);
  render();
}

async function removeGame(g) {
  const cloudNote = account.email ? '\nIt will also be removed from your account.' : '';
  if (!confirm(`Remove "${g.name}" from your library?\n\nThis does not delete the game files.${cloudNote}`)) return;
  games = await window.launcher.removeGame(g.id);
  render();
}

// ---------- Search + keyboard ----------
searchInput.addEventListener('input', () => {
  query = searchInput.value;
  render();
});
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    searchInput.value = '';
    query = '';
    searchInput.blur();
    render();
  }
});
document.addEventListener('keydown', (e) => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  if (typing || dialog.open || !accountPop.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') {
    e.preventDefault();
    if (tab !== 'library' && tab !== 'favorites') setTab('library');
    searchInput.focus();
  } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
    setTab(['library', 'favorites', 'stats', 'friends', 'settings'][Number(e.key) - 1]);
  }
});

// ---------- Account panel ----------
let accountCloseTimer = null;
function setAccountOpen(open) {
  clearTimeout(accountCloseTimer);
  accountBtn.setAttribute('aria-expanded', String(open));
  if (open) {
    renderAccount();
    accountPop.hidden = false;
    void accountPop.offsetWidth; // let the browser register the hidden state so the transition plays
    accountPop.classList.add('open');
    if (!account.email) setTimeout(() => authEmail.focus(), 220);
  } else {
    accountPop.classList.remove('open');
    accountCloseTimer = setTimeout(() => { accountPop.hidden = true; }, 320);
  }
}
accountBtn.addEventListener('click', () => setAccountOpen(true));
document.getElementById('accountClose').addEventListener('click', () => setAccountOpen(false));
accountPop.addEventListener('mousedown', (e) => {
  if (e.target === accountPop) setAccountOpen(false); // click on the dimmed backdrop
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setAccountOpen(false);
});

// ---------- Account ----------
function syncText() {
  if (account.syncing) return 'Syncing…';
  if (account.error) return account.error;
  if (account.lastSync) return `Synced ${agoText(account.lastSync)}`;
  return 'Waiting to sync';
}

function showAuthMsg(text, kind = 'error') {
  authMsg.textContent = text;
  authMsg.className = 'auth-msg' + (kind === 'info' ? ' info' : '');
  authMsg.hidden = false;
}
function hideAuthMsg() {
  authMsg.hidden = true;
}

function setAuthMode(mode) {
  authMode = mode;
  const up = mode === 'signup';
  if (locked) {
    authTitle.textContent = up ? 'Create your account' : 'Welcome back';
    authSub.textContent = up ? 'Optional, and free. Syncs your library between PCs.' : 'Sign in to sync your library';
  } else {
    authTitle.textContent = up ? 'Create account' : 'Sign in';
    authSub.textContent = up ? 'Free. Your library syncs between PCs.' : 'Sync your library across PCs';
  }
  authSubmit.textContent = up ? 'Create account' : 'Sign in';
  authToggle.textContent = up ? 'Have an account? Sign in' : 'New here? Create an account';
  authPass.autocomplete = up ? 'new-password' : 'current-password';
  authNote.textContent = up
    ? "Your password is stored as a one-way hash, so nobody can read it. There's no email, so there's no password reset either. If you forget it, the account can't be recovered. Keep it somewhere safe."
    : "Forgot your password? There's no email on the account, so it can't be reset.";
  authNote.classList.toggle('strong', up);
  hideAuthMsg();
}

// First launch after installing only: offer to create an account. It's optional, so "Not now"
// (or signing in) just closes it, and it never comes back by itself. Sign in later from Settings.
function showWelcome() {
  if (account.email || locked || settings.welcomeSeen !== false) return;
  settings.welcomeSeen = true;
  window.launcher.setSettings({ welcomeSeen: true }).catch(() => {});
  locked = true;
  accountPop.classList.add('locked');
  authPass.value = '';
  setAuthMode(account.error ? 'signin' : 'signup'); // an expired saved login goes to sign in
  setAccountOpen(true);
}

function closeWelcome() {
  if (!locked) return;
  locked = false;
  hideAuthMsg();
  authEmail.value = '';
  authPass.value = '';
  setAccountOpen(false); // fades the welcome screen out
  setTimeout(() => { if (!locked) accountPop.classList.remove('locked'); }, 360);
  setTimeout(maybeShowWhatsNew, 700); // a brand new install sees the big pop-up right after the welcome screen
}
document.getElementById('authSkip').addEventListener('click', closeWelcome);

let friendsEmail;
function renderAccount() {
  if (friendsEmail !== account.email) { friendsEmail = account.email; friendsData = null; if (typeof loadFriends === 'function' && tab === 'friends') loadFriends(); else if (!account.email) setFriendsBadge(0); else if (typeof refreshFriendsQuiet === 'function') refreshFriendsQuiet(); }
  if (booted && account.email && locked) closeWelcome(); // signed in from the welcome screen
  const signed = !!account.email;
  authView.hidden = signed;
  accountView.hidden = !signed;
  accountBtn.classList.toggle('signed-in', signed);
  accountBtn.classList.toggle('syncing', signed && account.syncing);
  accountBtn.dataset.initial = signed ? account.email[0].toUpperCase() : '';
  accountBtn.title = signed ? account.email : 'Account';

  if (signed) {
    accountAvatar.textContent = account.email[0].toUpperCase();
    accountEmail.textContent = account.email;
    accountEmail.title = account.email;
    accountSync.textContent = syncText();
    accountSync.classList.toggle('bad', !!account.error && !account.syncing);
    syncBtn.disabled = account.syncing;
  } else if (account.error) {
    showAuthMsg(account.error); // e.g. the saved session expired
  }
  syncAvatar();
  if (tab === 'settings') renderSettings();
}

authToggle.addEventListener('click', () => setAuthMode(authMode === 'signin' ? 'signup' : 'signin'));

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = authEmail.value.trim();
  const password = authPass.value;
  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(username)) return showAuthMsg('Usernames are 3 to 20 characters: letters, numbers, _ . and -');
  if (authMode === 'signup' && password.length < 8) return showAuthMsg('Use at least 8 characters for your password.');
  if (!password) return showAuthMsg('Enter your password.');

  hideAuthMsg();
  authSubmit.disabled = true;
  const label = authSubmit.textContent;
  authSubmit.textContent = 'Please wait…';
  const res = await (authMode === 'signup' ? window.launcher.signUp : window.launcher.signIn)({ username, password });
  authSubmit.disabled = false;
  authSubmit.textContent = label;

  if (!res.ok) return showAuthMsg(res.error || 'Something went wrong. Try again.');
  authPass.value = '';
  if (res.needsConfirm) {
    setAuthMode('signin');
    showAuthMsg('Account created, but Supabase still wants email confirmation. Turn "Confirm email" off in its Auth settings.', 'info');
    return;
  }
  authEmail.value = '';
  account = await window.launcher.getAccount();
  renderAccount();
});

// ---------- Profile picture ----------
function paintAvatar() {
  const has = !!profileAvatar.file;
  const url = has ? `url("${coverUrl(profileAvatar.file)}")` : '';
  accountBtn.classList.toggle('has-avatar', has);
  accountBtn.style.backgroundImage = url;
  accountAvatar.classList.toggle('has-avatar', has);
  accountAvatar.style.backgroundImage = url;
  removeAvatarBtn.hidden = !has;
}

// Loads the picture whenever a different user becomes signed in (or nobody is).
function syncAvatar() {
  const user = account.email ? account.email.toLowerCase() : null;
  if (profileAvatar.user === user) return;
  profileAvatar = { user, file: null };
  paintAvatar();
  if (!user) return;
  window.launcher.getProfile().then((p) => {
    if (profileAvatar.user !== user) return; // signed out / switched while loading
    profileAvatar.file = p && p.avatar ? p.avatar : null;
    paintAvatar();
  }).catch(() => {});
}

async function changeAvatar() {
  const res = await window.launcher.pickAvatar();
  if (res.ok) {
    profileAvatar.file = res.avatar;
    paintAvatar();
    paintMeAv();
    showToast('Profile picture updated.', 'info');
  } else if (res.error) {
    showToast(res.error);
  }
}

avatarBtn.addEventListener('click', changeAvatar);
accountAvatar.addEventListener('click', changeAvatar);
removeAvatarBtn.addEventListener('click', async () => {
  const res = await window.launcher.removeAvatar();
  if (res.ok) {
    profileAvatar.file = null;
    paintAvatar();
    showToast('Profile picture removed.', 'info');
  } else if (res.error) {
    showToast(res.error);
  }
});

syncBtn.addEventListener('click', async () => {
  syncBtn.disabled = true;
  account = await window.launcher.syncNow();
  renderAccount();
});

signOutBtn.addEventListener('click', async () => {
  await window.launcher.signOut();
  account = await window.launcher.getAccount();
  setAuthMode('signin');
  renderAccount();
});

// Keep "Synced 5 minutes ago" fresh while the panel is open.
setInterval(() => { if (!accountPop.hidden) renderAccount(); }, 20000);

// ---------- Add / edit dialog ----------
function updateCoverPreview() {
  coverPreview.classList.remove('placeholder', 'compact');
  coverPreview.replaceChildren();
  coverPreview.style.removeProperty('--h');
  if (form.coverSrc) {
    coverPreview.style.backgroundImage = `url("${localFileUrl(form.coverSrc)}")`;
  } else if (form.existingCover && !form.resetCover) {
    coverPreview.style.backgroundImage = `url("${coverUrl(form.existingCover)}")`;
  } else {
    coverPreview.style.backgroundImage = '';
    paintPlaceholder(coverPreview, { name: fName.value || form.name || '?' }, true);
  }
}

async function openDialog(mode, game) {
  form = {
    mode,
    id: game?.id,
    path: game?.path || '',
    name: game?.name || '',
    coverSrc: null,
    existingCover: game?.cover || null,
    resetCover: false,
  };
  dialogTitle.textContent = mode === 'add' ? 'Add game' : game.path ? 'Edit game' : 'Locate game';
  loadExeSuggestions(mode === 'edit' && game?.path ? game.id : null);
  coverSection.hidden = mode === 'add';
  optSection.hidden = mode === 'add' || !game?.path; // needs a game that is set up on this PC
  fArgs.value = game?.launchArgs || '';
  fAddMin.value = '';
  fNotes.value = game?.notes || '';
  document.getElementById('fFinished').checked = !!game?.finished;
  paintShots(game?.shotsDir ? game.id : null);
  document.getElementById('shotsText').value = game?.shotsDir || '';
  document.getElementById('shotsOpen').hidden = !game?.shotsDir;
  document.getElementById('filesNote').textContent = FILES_NOTE;
  paintSaves(!optSection.hidden && game?.id ? game.id : null);
  fPath.value = form.path;
  fName.value = form.name;
  updateCoverPreview();

  if (mode === 'add') {
    // Go straight to the file picker so adding a game is one click.
    const picked = await window.launcher.pickGameFile();
    if (!picked) return;
    form.path = picked.path;
    form.name = picked.name;
    fPath.value = picked.path;
    fName.value = picked.name;
  }
  dialog.showModal();
  fName.focus();
  fName.select();
}

document.getElementById('makeShortcut').addEventListener('click', async () => {
  if (!form || !form.id) return;
  const r = await window.launcher.makeShortcut(form.id);
  showToast(r && r.ok ? 'Shortcut added to your desktop.' : (r && r.error) || 'Could not make the shortcut.', r && r.ok ? 'info' : undefined);
});
// ---- Save backups (inside the edit dialog) ----
const saveDirText = document.getElementById('saveDirText');
const saveActions = document.getElementById('saveActions');
const saveList = document.getElementById('saveList');
function saveWhen(name) {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})(?:-([a-z]+))?\.zip$/.exec(name);
  if (!m) return name;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  const tag = m[7] === 'auto' ? ' · after playing' : m[7] === 'before' ? ' · before a restore' : '';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) + tag;
}
function paintSaves(id, st) {
  saveList.textContent = '';
  if (!id) { saveDirText.value = ''; saveActions.hidden = true; saveList.hidden = true; return; }
  const draw = (s) => {
    if (!form || form.id !== id) return; // the dialog moved on
    saveDirText.value = s.dir || '';
    saveActions.hidden = !s.dir;
    const items = s.backups || [];
    saveList.hidden = !items.length;
    saveList.textContent = '';
    for (const b of items) {
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `${saveWhen(b.name)}  ${bytesText(b.size)}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ghost';
      btn.textContent = 'Restore';
      btn.addEventListener('click', async () => {
        if (!window.confirm('Restore this backup? The files in the save folder are replaced. What is there now is backed up first.')) return;
        btn.disabled = true;
        const r = await window.launcher.saveRestore(id, b.name);
        btn.disabled = false;
        if (r && r.ok) { showToast('Save restored.', 'info'); draw(r); } else showToast((r && r.error) || 'Could not restore.');
      });
      li.append(label, btn);
      saveList.append(li);
    }
  };
  if (st) draw(st); else window.launcher.saveState(id).then((s) => { if (s && s.ok) draw(s); }).catch(() => {});
}
document.getElementById('savePick').addEventListener('click', async () => {
  if (!form || !form.id) return;
  const r = await window.launcher.savePick(form.id);
  if (r && r.ok === false) showToast(r.error || 'Could not use that folder.');
  else if (r && !r.canceled) { showToast('Save folder set. Zruxr backs it up after you play.', 'info'); paintSaves(form.id, r); }
});
document.getElementById('saveNow').addEventListener('click', async () => {
  if (!form || !form.id) return;
  const r = await window.launcher.saveBackup(form.id);
  if (r && r.ok) { showToast('Backed up.', 'info'); paintSaves(form.id, r); } else showToast((r && r.error) || 'Could not back up.');
});
document.getElementById('saveForget').addEventListener('click', async () => {
  if (!form || !form.id) return;
  const r = await window.launcher.saveClear(form.id);
  paintSaves(form.id, r);
});
fName.addEventListener('input', () => { if (form && !form.coverSrc && !(form.existingCover && !form.resetCover)) updateCoverPreview(); });

// "Change .exe": the other programs found in the game's folder, best first. Click one to use it.
const exeHelp = document.getElementById('exeHelp');
const exeSuggest = document.getElementById('exeSuggest');
const exeSuggestList = document.getElementById('exeSuggestList');
async function loadExeSuggestions(id) {
  exeHelp.hidden = !id;
  exeSuggest.hidden = true;
  exeSuggestList.textContent = '';
  if (!id) return;
  let list = [];
  try { list = await window.launcher.suggestExes(id); } catch {}
  if (!Array.isArray(list)) list = [];
  if (!form || form.id !== id || list.length < 2) return; // nothing else to choose from
  for (const f of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'exe-opt';
    b.dataset.path = f.path;
    const name = document.createElement('span');
    name.className = 'exe-opt-name';
    name.textContent = f.name;
    const meta = document.createElement('span');
    meta.className = 'exe-opt-meta';
    meta.textContent = `${f.rel.includes('\\') || f.rel.includes('/') ? f.rel : 'main folder'} · ${f.sizeMB} MB`;
    b.append(name, meta);
    b.addEventListener('click', () => {
      form.path = f.path;
      fPath.value = f.path;
      markExeChoice();
    });
    exeSuggestList.append(b);
  }
  exeSuggest.hidden = false;
  markExeChoice();
}
function markExeChoice() {
  for (const b of exeSuggestList.children) b.classList.toggle('selected', b.dataset.path === form.path);
}

document.getElementById('browsePath').addEventListener('click', async () => {
  const picked = await window.launcher.pickGameFile();
  if (!picked) return;
  form.path = picked.path;
  fPath.value = picked.path;
  markExeChoice();
  if (!fName.value.trim()) fName.value = picked.name;
});

document.getElementById('browseCover').addEventListener('click', async () => {
  const img = await window.launcher.pickCover();
  if (!img) return;
  form.coverSrc = img;
  form.resetCover = false;
  updateCoverPreview();
});

document.getElementById('resetCover').addEventListener('click', () => {
  form.coverSrc = null;
  form.resetCover = true;
  updateCoverPreview();
});

document.getElementById('cancelBtn').addEventListener('click', () => dialog.close());

document.getElementById('gameForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!form.path) {
    showToast('Please choose a game file first.');
    return;
  }
  const name = fName.value.trim();
  if (form.mode === 'add') {
    games = await window.launcher.addGame({ name, path: form.path });
  } else {
    games = await window.launcher.updateGame({
      id: form.id,
      name,
      path: form.path,
      coverSrc: form.coverSrc,
      resetCover: form.resetCover,
      launchArgs: optSection.hidden ? undefined : fArgs.value,
      addMinutes: optSection.hidden ? undefined : Number(fAddMin.value) || 0,
      notes: optSection.hidden ? undefined : fNotes.value,
      finished: optSection.hidden ? undefined : document.getElementById('fFinished').checked,
    });
  }
  dialog.close();
  render();
});

document.getElementById('addBtn').addEventListener('click', () => openDialog('add'));
document.getElementById('emptyAddBtn').addEventListener('click', () => openDialog('add'));
document.getElementById('scanBtn').addEventListener('click', () => openScan());
document.getElementById('emptyScanBtn').addEventListener('click', () => openScan());

// ---------- Scan this PC for games ----------
const scanDialog = document.getElementById('scanDialog');
const scanStatus = document.getElementById('scanStatus');
const scanList = document.getElementById('scanList');
const scanAddBtn = document.getElementById('scanAdd');
let scanItems = []; // { r: result, box: checkbox }
let scanning = false;

function scanView(name) {
  for (const id of ['scanChoose', 'scanBusy', 'scanResults']) document.getElementById(id).hidden = id !== name;
}

function openScan() {
  if (!scanning) scanView('scanChoose');
  if (!scanDialog.open) scanDialog.showModal();
}

function updateScanAddButton() {
  const n = scanItems.filter((x) => x.box.checked).length;
  scanAddBtn.disabled = n === 0;
  scanAddBtn.textContent = n === 0 ? 'Add games' : `Add ${n} game${n === 1 ? '' : 's'}`;
}

function showScanResults(res) {
  const results = res.results || [];
  const fresh = results.filter((r) => !r.already);
  const known = results.length - fresh.length;
  document.getElementById('scanSummary').textContent = results.length
    ? `${fresh.length} new game${fresh.length === 1 ? '' : 's'} found${known ? ` · ${known} already in your library` : ''}`
    : 'No games found';

  scanList.replaceChildren();
  scanItems = [];
  const ordered = [...fresh, ...results.filter((r) => r.already)];
  for (const r of ordered) {
    const row = make('label', 'scan-row' + (r.already ? ' is-added' : ''));
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !r.already;
    box.disabled = !!r.already;
    box.addEventListener('change', updateScanAddButton);
    const info = make('div', 'scan-info');
    const name = make('div', 'scan-name', r.name);
    const where = make('div', 'scan-path', r.path);
    where.title = r.path;
    info.append(name, where);
    row.append(box, info, make('span', 'scan-src', r.already ? 'Added' : r.source));
    scanList.appendChild(row);
    scanItems.push({ r, box });
  }

  const note = document.getElementById('scanNote');
  const notes = [];
  if (res.cancelled) notes.push('Scan stopped early, so this list may be incomplete.');
  else if (res.truncated) notes.push('This scan hit its time limit, so some folders weren\u2019t checked. Try a folder scan for the rest.');
  if (!results.length) notes.push('Nothing turned up. Try Whole PC, or pick the folder your games are in.');
  note.textContent = notes.join(' ');
  note.hidden = !notes.length;

  scanList.hidden = !results.length;
  document.querySelector('#scanResults .scan-pick').hidden = !fresh.length;
  scanAddBtn.hidden = !fresh.length;
  updateScanAddButton();
  scanView('scanResults');
}

async function startScan(mode) {
  scanning = true;
  scanStatus.textContent = mode === 'folder' ? 'Choosing a folder\u2026' : 'Starting\u2026';
  scanView('scanBusy');
  let res;
  try {
    res = await window.launcher.scanRun(mode);
  } catch {
    res = { ok: false, error: 'The scan failed. Try again.' };
  }
  scanning = false;
  if (!scanDialog.open) return; // closed while scanning
  if (!res.ok) {
    showToast(res.error || 'The scan failed.');
    scanView('scanChoose');
  } else if (res.canceled) {
    scanView('scanChoose'); // they closed the folder picker
  } else {
    showScanResults(res);
  }
}

window.launcher.onScanProgress((p) => {
  if (!scanning) return;
  scanStatus.textContent = `${p.folders.toLocaleString()} folders checked \u00b7 ${p.found} game${p.found === 1 ? '' : 's'} found`;
});

document.querySelectorAll('.scan-opt').forEach((b) => b.addEventListener('click', () => startScan(b.dataset.mode)));
document.getElementById('scanCancel').addEventListener('click', () => {
  scanStatus.textContent = 'Stopping\u2026';
  window.launcher.scanCancel();
});
document.getElementById('scanAgain').addEventListener('click', () => scanView('scanChoose'));
document.getElementById('scanAll').addEventListener('click', () => {
  scanItems.forEach((x) => { if (!x.box.disabled) x.box.checked = true; });
  updateScanAddButton();
});
document.getElementById('scanNone').addEventListener('click', () => {
  scanItems.forEach((x) => { x.box.checked = false; });
  updateScanAddButton();
});
document.getElementById('scanClose').addEventListener('click', () => scanDialog.close());
scanDialog.addEventListener('close', () => {
  if (scanning) window.launcher.scanCancel();
});
scanAddBtn.addEventListener('click', async () => {
  const paths = scanItems.filter((x) => x.box.checked).map((x) => x.r.path);
  if (!paths.length) return;
  scanAddBtn.disabled = true;
  scanAddBtn.textContent = 'Adding\u2026';
  try {
    games = await window.launcher.scanAdd(paths);
  } catch {
    showToast('Could not add the games. Try again.');
    updateScanAddButton();
    return;
  }
  scanDialog.close();
  render({ intro: true });
  showToast(`Added ${paths.length} game${paths.length === 1 ? '' : 's'}. Finding covers\u2026`, 'info');
});

// ---------- Startup ----------
const splash = document.getElementById('splash');
const splashFill = document.getElementById('splashFill');
const splashStatus = document.getElementById('splashStatus');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function setStep(text, percent) {
  const span = document.createElement('span');
  span.textContent = text;
  splashStatus.replaceChildren(span);
  splashFill.style.width = percent + '%';
  const pct = document.getElementById('splashPct');
  if (pct) pct.textContent = Math.round(percent) + '%';
}

// ---------- Quick tools: right-click menu, collections, game details, command bar ----------
let collFilter = 'all';
const collections = () => (Array.isArray(settings.collections) ? settings.collections : []);
const collById = (id) => collections().find((c) => c.id === id);
const saveCollections = async (list) => { await saveSettings({ collections: list }); render(); };
const slugId = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) + '-' + Math.random().toString(36).slice(2, 6);

function toggleInCollection(cid, gid) {
  return saveCollections(collections().map((c) => (c.id !== cid ? c : { ...c, games: c.games.includes(gid) ? c.games.filter((x) => x !== gid) : c.games.concat(gid) })));
}

function renderCollRow() {
  const row = document.getElementById('collRow');
  const list = collections();
  if (collFilter !== 'all' && !collById(collFilter)) collFilter = 'all';
  const show = tab === 'library' && games.length > 0 && (list.length > 0 || collFilter !== 'all');
  row.hidden = !show;
  if (!show) return;
  row.replaceChildren();
  const chip = (id, label, count, on) => {
    const b = make('button', 'coll' + (on ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(on));
    b.append(make('span', 'coll-name', label));
    if (count !== null) b.append(make('span', 'coll-count', String(count)));
    return b;
  };
  const all = chip('all', 'All', games.length, collFilter === 'all');
  all.addEventListener('click', () => { collFilter = 'all'; render(); });
  row.append(all);
  for (const c of list) {
    const n = c.games.filter((id) => games.some((g) => g.id === id)).length;
    const b = chip(c.id, c.name, n, collFilter === c.id);
    b.addEventListener('click', () => { collFilter = collFilter === c.id ? 'all' : c.id; render(); });
    b.addEventListener('dblclick', () => openCollDialog(c));
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); openCollDialog(c); });
    row.append(b);
  }
  const add = make('button', 'coll coll-add', '+ New');
  add.type = 'button';
  add.title = 'Make a new collection';
  add.addEventListener('click', () => openCollDialog(null));
  row.append(add);
  if (collFilter !== 'all') {
    const ed = make('button', 'link coll-edit', 'Rename or delete');
    ed.addEventListener('click', () => openCollDialog(collById(collFilter)));
    row.append(ed);
  }
}

const collDialog = document.getElementById('collDialog');
let collEditing = null, collAddGame = null;
function openCollDialog(c, addGameId = null) {
  collEditing = c; collAddGame = addGameId;
  document.getElementById('collTitle').textContent = c ? 'Rename collection' : 'New collection';
  document.getElementById('collSave').textContent = c ? 'Save' : 'Create';
  document.getElementById('collDelete').hidden = !c;
  const input = document.getElementById('collName');
  input.value = c ? c.name : '';
  if (!collDialog.open) collDialog.showModal();
  input.focus(); input.select();
}
document.getElementById('collCancel').addEventListener('click', () => collDialog.close());
document.getElementById('collForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('collName').value.replace(/[<>]/g, '').trim().slice(0, 30);
  if (!name) return;
  if (collEditing) {
    await saveCollections(collections().map((c) => (c.id === collEditing.id ? { ...c, name } : c)));
  } else {
    if (collections().length >= 30) { showToast('You can have up to 30 collections.', 'info'); return; }
    const c = { id: slugId(name), name, games: collAddGame ? [collAddGame] : [] };
    await saveCollections(collections().concat(c));
    if (collAddGame) showToast(`Added to ${name}.`, 'info');
  }
  collDialog.close();
});
document.getElementById('collDelete').addEventListener('click', async () => {
  if (!collEditing) return;
  if (collFilter === collEditing.id) collFilter = 'all';
  await saveCollections(collections().filter((c) => c.id !== collEditing.id));
  collDialog.close();
});

// ----- right-click menu -----
const ctx = document.getElementById('ctxMenu');
function closeCtx() { ctx.hidden = true; ctx.replaceChildren(); }
let ctxOpenedAt = 0;
function openCtx(x, y, build) {
  ctxOpenedAt = performance.now();
  ctx.replaceChildren();
  build(ctx);
  ctx.hidden = false;
  const r = ctx.getBoundingClientRect();
  ctx.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  ctx.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  const first = ctx.querySelector('button');
  if (first) first.focus({ preventScroll: true });
}
function ctxItem(label, onClick, cls = '', checked = null) {
  const b = make('button', 'ctx-item ' + cls);
  b.type = 'button';
  b.setAttribute('role', 'menuitem');
  if (checked !== null) b.append(make('span', 'ctx-check', checked ? '✓' : ''));
  b.append(make('span', 'ctx-label', label));
  b.addEventListener('click', () => onClick());
  return b;
}
const ctxSep = () => make('div', 'ctx-sep');

function gameMenu(g, x, y) {
  const main = (box) => {
    const job = !g.path ? installJobFor(g) : null;
    const primary = g.running ? 'Stop' : g.path ? 'Play' : canInstall(g) ? 'Install' : 'Locate';
    box.append(ctxItem(primary, () => { closeCtx(); toggleGame(g); }, 'ctx-main'));
    box.append(ctxItem(g.favorite ? 'Remove from favorites' : 'Add to favorites', async () => { closeCtx(); games = await window.launcher.toggleFavorite(g.id); render(); }));
    box.append(ctxItem('Collections', () => openCtx(x, y, sub), 'ctx-more'));
    box.append(ctxSep());
    box.append(ctxItem('Details', () => { closeCtx(); openDetails(g); }));
    if (g.path) box.append(ctxItem('Show in folder', () => { closeCtx(); window.launcher.showInFolder(g.id); }));
    box.append(ctxItem(g.path ? 'Edit' : 'Locate', () => { closeCtx(); openDialog('edit', g); }));
    box.append(ctxSep());
    box.append(ctxItem(g.canUninstall || g.uninstalled ? 'Remove from library' : 'Remove', () => { closeCtx(); removeGame(g); }, 'danger'));
    void job;
  };
  const sub = (box) => {
    box.append(ctxItem('Back', () => openCtx(x, y, main), 'ctx-back'));
    box.append(ctxSep());
    for (const c of collections()) box.append(ctxItem(c.name, () => { toggleInCollection(c.id, g.id); closeCtx(); }, '', c.games.includes(g.id)));
    if (collections().length) box.append(ctxSep());
    box.append(ctxItem('New collection…', () => { closeCtx(); openCollDialog(null, g.id); }));
  };
  openCtx(x, y, main);
}

grid.addEventListener('contextmenu', (e) => {
  const card = e.target.closest('.game');
  if (!card) return;
  const idx = [...grid.children].indexOf(card);
  const g = gridGames[idx];
  if (!g) return;
  e.preventDefault();
  gameMenu(g, e.clientX, e.clientY);
});
document.addEventListener('mousedown', (e) => { if (!ctx.hidden && !ctx.contains(e.target)) closeCtx(); });
document.addEventListener('keydown', (e) => {
  if (ctx.hidden) return;
  if (e.key === 'Escape') { e.stopPropagation(); closeCtx(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const items = [...ctx.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  }
}, true);
addEventListener('blur', closeCtx);
addEventListener('resize', closeCtx);
document.addEventListener('scroll', (e) => { if (!ctx.hidden && performance.now() - ctxOpenedAt > 250 && !ctx.contains(e.target)) closeCtx(); }, true);

// ----- game details -----
const detailsDialog = document.getElementById('detailsDialog');
const clockText = (iso) => new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
function sessionText(sec) {
  if (sec < 60) return '<1 min';
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`;
}
function openDetails(g) {
  g = games.find((x) => x.id === g.id) || g;
  const cover = document.getElementById('detCover');
  cover.className = 'det-cover cover';
  cover.style.backgroundImage = '';
  cover.replaceChildren();
  if (paintCover(cover, g)) cover.classList.add('has-art');
  document.getElementById('detName').textContent = g.name;
  document.getElementById('detSub').textContent = g.path ? g.path : (g.uninstalled ? 'Not installed' : 'Not on this PC');
  const acts = document.getElementById('detActions');
  acts.replaceChildren();
  const play = make('button', 'btn primary', g.running ? 'Stop' : g.path ? 'Play' : canInstall(g) ? 'Install' : 'Locate');
  play.addEventListener('click', () => { detailsDialog.close(); toggleGame(g); });
  const edit = make('button', 'btn', 'Edit');
  edit.addEventListener('click', () => { detailsDialog.close(); openDialog('edit', g); });
  acts.append(play, edit);
  if (g.path) { const f = make('button', 'btn', 'Folder'); f.addEventListener('click', () => window.launcher.showInFolder(g.id)); acts.append(f); }

  const sessions = Array.isArray(g.sessions) ? g.sessions : [];
  const longest = sessions.reduce((m, s) => Math.max(m, s.seconds), 0);
  const avg = sessions.length ? sessions.reduce((s, x) => s + x.seconds, 0) / sessions.length : 0;
  const stats = document.getElementById('detStats');
  stats.replaceChildren();
  const stat = (label, value) => { const d = make('div', 'det-stat'); d.append(make('span', 'det-v', value), make('span', 'det-l', label)); stats.append(d); };
  stat('Total played', g.playTimeSeconds ? hoursText(g.playTimeSeconds) : 'Not yet');
  stat('Last played', g.lastPlayed ? agoText(g.lastPlayed) : 'Never');
  stat('Added', g.addedAt ? new Date(g.addedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Unknown');
  stat('Longest session', longest ? sessionText(longest) : 'None yet');
  stat('Average session', avg ? sessionText(avg) : 'None yet');

  const bars = document.getElementById('detBars');
  bars.replaceChildren();
  const days = [];
  for (let i = 13; i >= 0; i--) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); days.push({ d, s: (g.daily && g.daily[dayKey(d)]) || 0 }); }
  const max = Math.max(1, ...days.map((x) => x.s));
  for (const x of days) {
    const col = make('div', 'det-col');
    const bar = make('i', 'det-bar' + (x.s ? '' : ' zero'));
    bar.style.height = x.s ? Math.max(6, Math.round((x.s / max) * 100)) + '%' : '3px';
    col.title = `${x.d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}: ${x.s ? sessionText(x.s) : 'no play'}`;
    col.append(bar);
    bars.append(col);
  }
  const list = document.getElementById('detSessions');
  list.replaceChildren();
  if (!sessions.length) list.append(make('p', 'det-none', 'Sessions of a minute or more will show here after you play.'));
  for (const s of sessions.slice(-8).reverse()) {
    const row = make('div', 'det-row');
    row.append(make('span', '', clockText(s.at)), make('b', '', sessionText(s.seconds)));
    list.append(row);
  }
  if (!detailsDialog.open) detailsDialog.showModal();
}
document.getElementById('detClose').addEventListener('click', () => detailsDialog.close());

// ----- command bar (Ctrl+K) -----
const cmdDialog = document.getElementById('cmdDialog');
const cmdInput = document.getElementById('cmdInput');
const cmdListEl = document.getElementById('cmdList');
let cmdItems = [], cmdSel = 0;

function cmdAll() {
  const out = [];
  const tabs = [['library', 'Library'], ['downloads', 'Downloads'], ['favorites', 'Favorites'], ['stats', 'Stats'], ['friends', 'Friends'], ['settings', 'Settings']];
  for (const [id, label] of tabs) {
    if (id === 'downloads' && document.getElementById('dlTab').hidden) continue;
    out.push({ kind: 'Go to', label, run: () => setTab(id) });
  }
  out.push({ kind: 'Action', label: 'Scan this PC for games', run: () => openScan() });
  out.push({ kind: 'Action', label: 'Add a game', run: () => openDialog('add') });
  out.push({ kind: 'Action', label: 'Add a download source', run: () => openSourceDialog() });
  out.push({ kind: 'Action', label: 'How downloading works', run: () => openHelp() });
  out.push({ kind: 'Action', label: 'Check for updates', run: () => { setTab('settings'); document.getElementById('checkUpdate').click(); } });
  out.push({ kind: 'Action', label: 'Back up my library', run: () => { setTab('settings'); document.getElementById('backupSave').click(); } });
  out.push({ kind: 'Action', label: 'Restore from a backup', run: () => { setTab('settings'); document.getElementById('backupLoad').click(); } });
  out.push({ kind: 'Action', label: 'New collection', run: () => openCollDialog(null) });
  for (const c of collections()) out.push({ kind: 'Collection', label: c.name, run: () => { setTab('library'); collFilter = c.id; render(); } });
  for (const g of games) out.push({ kind: g.running ? 'Stop' : g.path ? 'Play' : canInstall(g) ? 'Install' : 'Locate', label: g.name, game: g, run: () => toggleGame(g) });
  return out;
}
function cmdFilter() {
  const q = cmdInput.value.trim().toLowerCase();
  const all = cmdAll();
  if (!q) {
    const recent = games.filter((g) => g.lastPlayed).sort((a, b) => (a.lastPlayed < b.lastPlayed ? 1 : -1)).slice(0, 5).map((g) => all.find((i) => i.game === g));
    cmdItems = recent.filter(Boolean).concat(all.filter((i) => !i.game).slice(0, 10));
  } else {
    const words = q.split(/\s+/);
    const score = (i) => { const l = i.label.toLowerCase(); if (!words.every((w) => l.includes(w))) return -1; return (l.startsWith(q) ? 3 : 0) + (i.game ? 1 : 0) + (l.split(/\s+/).some((w) => w.startsWith(words[0])) ? 1 : 0); };
    cmdItems = all.map((i) => [score(i), i]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, i]) => i);
  }
  cmdSel = 0;
  paintCmd();
}
function paintCmd() {
  cmdListEl.replaceChildren();
  if (!cmdItems.length) { cmdListEl.append(make('p', 'cmd-none', 'Nothing matches.')); return; }
  cmdItems.forEach((it, i) => {
    const row = make('button', 'cmd-row' + (i === cmdSel ? ' on' : ''));
    row.type = 'button';
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(i === cmdSel));
    row.append(make('span', 'cmd-label', it.label), make('span', 'cmd-kind', it.kind));
    row.addEventListener('mousemove', () => { if (cmdSel !== i) { cmdSel = i; paintCmd(); } });
    row.addEventListener('click', () => runCmd(it));
    cmdListEl.append(row);
  });
  const on = cmdListEl.querySelector('.on');
  if (on) on.scrollIntoView({ block: 'nearest' });
}
function runCmd(it, shift = false) {
  cmdDialog.close();
  if (shift && it.game) openDetails(it.game); else it.run();
}
function openCmd() {
  if (document.querySelector('dialog[open]') && !cmdDialog.open) return;
  if (locked) return;
  cmdInput.value = '';
  cmdFilter();
  if (!cmdDialog.open) cmdDialog.showModal();
  cmdInput.focus();
}
cmdInput.addEventListener('input', cmdFilter);
cmdInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); cmdSel = Math.min(cmdItems.length - 1, cmdSel + 1); paintCmd(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); cmdSel = Math.max(0, cmdSel - 1); paintCmd(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (cmdItems[cmdSel]) runCmd(cmdItems[cmdSel], e.shiftKey); }
});
cmdDialog.addEventListener('mousedown', (e) => { if (e.target === cmdDialog) cmdDialog.close(); });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (cmdDialog.open) cmdDialog.close(); else openCmd();
  }
});




// ---------- Edit dialog: screenshots folder, check files, move game ----------
// Newest screenshots from the chosen folder, as small pictures. A click opens one.
let shotsToken = 0;
async function paintShots(id) {
  const box = document.getElementById('shotsGallery');
  const token = ++shotsToken;
  box.replaceChildren();
  box.hidden = true;
  if (!id) return;
  let r;
  try { r = await window.launcher.shotsList(id); } catch { return; }
  if (token !== shotsToken || !r || !r.items || !r.items.length) return;
  for (const it of r.items) {
    if (typeof it.thumb !== 'string' || !it.thumb.startsWith('data:image/jpeg;base64,')) continue;
    const b = make('button', 'shot');
    b.type = 'button';
    b.title = it.name;
    const img = document.createElement('img');
    img.src = it.thumb; img.alt = it.name; img.loading = 'lazy';
    b.appendChild(img);
    b.addEventListener('click', () => window.launcher.shotsShow(id, it.name));
    box.appendChild(b);
  }
  box.hidden = !box.children.length;
}
const FILES_NOTE = 'Check files remembers every file the first time and compares later, so a missing or changed file shows up. Move game works for games Zruxr installed.';
document.getElementById('shotsPick').addEventListener('click', async () => {
  if (!form || !form.id) return;
  const r = await window.launcher.shotsPick(form.id);
  if (!r.ok) return showToast(r.error || 'Could not set that folder.');
  document.getElementById('shotsText').value = r.dir || '';
  document.getElementById('shotsOpen').hidden = !r.dir;
  paintShots(r.dir ? form.id : null);
  if (r.dir && !r.canceled) { const g = games.find((x) => x.id === form.id); if (g) g.shotsDir = r.dir; }
});
document.getElementById('shotsOpen').addEventListener('click', async () => {
  if (!form || !form.id) return;
  const r = await window.launcher.shotsOpen(form.id);
  if (!r.ok) showToast(r.error || 'Could not open the folder.');
});
document.getElementById('filesCheck').addEventListener('click', async (e) => {
  if (!form || !form.id) return;
  const btn = e.currentTarget, note = document.getElementById('filesNote');
  btn.disabled = true; note.textContent = 'Checking…';
  const r = await window.launcher.checkFiles(form.id, false);
  btn.disabled = false;
  if (!r.ok) { note.textContent = r.error || 'Could not check the files.'; return; }
  if (r.first) { note.textContent = `Saved a list of ${r.total} files. Press Check files again later to compare against it.`; return; }
  const bad = (r.missingCount || 0) + (r.changedCount || 0);
  if (!bad) { note.textContent = `All ${r.total} files are there and unchanged${r.added ? ` (${r.added} new file${r.added === 1 ? '' : 's'} added since)` : ''}.`; return; }
  const parts = [];
  if (r.missingCount) parts.push(`${r.missingCount} missing (${r.missing.slice(0, 3).join(', ')}${r.missingCount > 3 ? ', …' : ''})`);
  if (r.changedCount) parts.push(`${r.changedCount} changed (${r.changed.slice(0, 3).join(', ')}${r.changedCount > 3 ? ', …' : ''})`);
  note.textContent = `Problem: ${parts.join(' and ')}. Reinstalling the game usually fixes it. If you changed them on purpose, press the button below to use today's files as the new list.`;
  let reset = document.getElementById('filesReset');
  if (!reset) {
    reset = make('button', 'btn ghost', 'Use today\'s files as the list');
    reset.type = 'button'; reset.id = 'filesReset';
    reset.addEventListener('click', async () => { const x = await window.launcher.checkFiles(form.id, true); note.textContent = x.ok ? `Saved a new list of ${x.total} files.` : x.error; reset.remove(); });
    note.after(reset);
  }
});
document.getElementById('filesMove').addEventListener('click', async (e) => {
  if (!form || !form.id) return;
  const btn = e.currentTarget, note = document.getElementById('filesNote');
  btn.disabled = true; note.textContent = 'Pick a folder…';
  const r = await window.launcher.moveGame(form.id);
  btn.disabled = false;
  if (r.canceled) { note.textContent = FILES_NOTE; return; }
  if (!r.ok) { note.textContent = r.error || 'Could not move the game.'; return; }
  games = r.games; render();
  fPath.value = (games.find((x) => x.id === form.id) || {}).path || fPath.value;
  note.textContent = `Moved to ${r.to}.`;
  showToast('Game moved.', 'info');
});

// ---------- Pick a random game ----------
document.getElementById('heroRandom').addEventListener('click', () => {
  const pool = games.filter((g) => g.path && !g.running);
  if (!pool.length) return;
  const g = pool[Math.floor(Math.random() * pool.length)];
  if (confirm(`Play "${g.name}"?`)) toggleGame(g);
});

// ---------- Settings: backup copy folder ----------
function paintBackupCopy() {
  const dir = settings.backupCopyDir || '';
  document.getElementById('backupCopyDesc').textContent = dir
    ? `Each new save backup is also copied to ${dir}\\Zruxr saves.`
    : 'Also put a copy of each save backup in a folder, such as OneDrive or Dropbox, so your saves are safe on another disk.';
  document.getElementById('backupCopyClear').hidden = !dir;
}
document.getElementById('backupCopyPick').addEventListener('click', async () => { settings = await window.launcher.pickBackupCopy(false); paintBackupCopy(); });
document.getElementById('backupCopyClear').addEventListener('click', async () => { settings = await window.launcher.pickBackupCopy(true); paintBackupCopy(); });

// ---------- Big Picture mode + controller ----------
let bigApplied = null;
function applyBigPicture() {
  const on = !!settings.bigPicture;
  document.documentElement.classList.toggle('big', on);
  document.getElementById('optBig').checked = on;
  document.getElementById('optPops').checked = settings.friendPopups !== false;
  if (bigApplied !== on) { if (bigApplied !== null || on) window.launcher.setFullscreen(on); bigApplied = on; }
}
document.getElementById('optPops').addEventListener('change', (e) => saveSettings({ friendPopups: e.target.checked }));
document.getElementById('optBig').addEventListener('change', (e) => saveSettings({ bigPicture: e.target.checked }));
document.addEventListener('keydown', (e) => { if (e.key === 'F11') { e.preventDefault(); saveSettings({ bigPicture: !settings.bigPicture }); } });

(function controller() {
  let prev = {};
  let nextRepeat = 0;
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const scope = () => [...document.querySelectorAll('dialog[open]')].pop() || document;
  const targets = () => [...scope().querySelectorAll('button:not([disabled]), a[href], input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea, [tabindex="0"]')].filter(visible);
  function move(dx, dy) {
    document.body.classList.add('pad');
    const list = targets();
    if (!list.length) return;
    const cur = document.activeElement && list.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { list[0].focus(); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const along = (bx - ax) * dx + (by - ay) * dy;
      if (along <= 4) continue;
      const across = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
      const score = along + across * 2.2;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
  }
  function press(i) {
    if (i === 0) { const el = document.activeElement; if (el && el !== document.body) el.click(); }
    else if (i === 1) { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) d.close(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
    else if (i === 3) document.getElementById('search').focus();
    else if (i === 4 || i === 5) {
      const names = [...document.querySelectorAll('.tab[data-tab]')].filter(visible).map((t) => t.dataset.tab);
      const at = Math.max(0, names.indexOf(tab));
      setTab(names[(at + (i === 5 ? 1 : names.length - 1)) % names.length]);
    }
  }
  function frame(now) {
    const pad = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(Boolean);
    if (pad) {
      const b = (n) => !!(pad.buttons[n] && pad.buttons[n].pressed);
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      const dir = b(14) || ax < -0.55 ? [-1, 0] : b(15) || ax > 0.55 ? [1, 0] : b(12) || ay < -0.55 ? [0, -1] : b(13) || ay > 0.55 ? [0, 1] : null;
      if (dir) { if (now >= nextRepeat) { move(dir[0], dir[1]); nextRepeat = now + (prev.held ? 170 : 380); prev.held = true; } } else { prev.held = false; nextRepeat = 0; }
      for (const i of [0, 1, 3, 4, 5]) { if (b(i) && !prev[i]) { document.body.classList.add('pad'); press(i); } prev[i] = b(i); }
    }
    requestAnimationFrame(frame);
  }
  window.addEventListener('gamepadconnected', () => { document.body.classList.add('pad'); showToast('Controller connected. D-pad moves, A selects, B goes back, LB and RB switch pages.', 'info'); });
  window.addEventListener('mousemove', () => document.body.classList.remove('pad'), { passive: true });
  requestAnimationFrame(frame);
})();

// ---------- Small hand-made touches ----------
(function touches() {
  const hints = { library: 'Library  ·  1', downloads: 'Downloads', favorites: 'Favorites  ·  2', stats: 'Stats  ·  3', friends: 'Friends  ·  4', settings: 'Settings  ·  5' };
  for (const b of document.querySelectorAll('.tab[data-tab]')) b.title = hints[b.dataset.tab] || '';
  const logo = document.querySelector('.rail .logo, .logo.rise, .logo');
  if (logo) {
    logo.title = 'Zruxr  ·  Ctrl+K to jump anywhere';
    logo.addEventListener('click', () => {
      setTab('library');
      const mark = logo.querySelector('.logo-mark');
      if (!mark) return;
      mark.classList.remove('spin'); void mark.getBoundingClientRect(); mark.classList.add('spin');
    });
  }
})();

// ---------- Sounds (tiny tones made on the spot, no files) ----------
let audioCtx = null;
function playSound(kind) {
  if (settings.sounds === false) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    const notes = kind === 'done' ? [[660, 0], [880, 0.11]] : [[392, 0], [587, 0.09]];
    for (const [f, at] of notes) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.045, t0 + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.28);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0 + at); o.stop(t0 + at + 0.3);
    }
  } catch { /* no audio available: stay quiet */ }
}

// ---------- Backup, download speed, sounds: Settings ----------
document.getElementById('optBlurAdult').addEventListener('change', (e) => { saveSettings({ blurAdult: e.target.checked }).then(() => { dlGridKey = ''; render(); }); });
document.getElementById('optSounds').addEventListener('change', (e) => { saveSettings({ sounds: e.target.checked }); if (e.target.checked) playSound('done'); });
document.getElementById('optDlConn').addEventListener('change', (e) => saveSettings({ dlConnections: Number(e.target.value) }));
// ---- Real-Debrid / AllDebrid (Settings) ----
const debridProvider = document.getElementById('debridProvider');
function paintDebrid(st) {
  if (!st) return;
  if (!debridProvider.options.length) for (const p of st.providers || []) debridProvider.add(new Option(p.label, p.id));
  document.getElementById('debridForm').hidden = !!st.connected;
  document.getElementById('debridDisconnect').hidden = !st.connected;
  document.getElementById('debridDesc').textContent = st.connected
    ? `Connected to ${st.label}. Hosts that need a browser now download inside Zruxr. If ${st.label} cannot get a link, Zruxr falls back to the browser.`
    : st.available === false
      ? 'Secure storage is not available on this PC, so a token cannot be kept safely.'
      : 'Have an account? Hosts that normally open in your browser then download inside Zruxr. The token is kept encrypted on this PC.';
}
function loadDebrid() { window.launcher.debridState().then(paintDebrid).catch(() => {}); }
document.getElementById('debridConnect').addEventListener('click', async (e) => {
  const input = document.getElementById('debridToken');
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = 'Checking…';
  const r = await window.launcher.debridSet(debridProvider.value, input.value);
  btn.disabled = false;
  btn.textContent = 'Connect';
  if (r && r.ok) { input.value = ''; paintDebrid(r); showToast(`Connected to ${r.label}.`, 'info'); }
  else showToast((r && r.error) || 'Could not connect.');
});
document.getElementById('debridDisconnect').addEventListener('click', async () => {
  paintDebrid(await window.launcher.debridClear());
  showToast('Disconnected.', 'info');
});
document.getElementById('optDlParallel').addEventListener('change', (e) => saveSettings({ dlParallel: Number(e.target.value) }));

// ----- accent colour -----
// The button and highlight colour. Text on top of it switches between dark and light so it stays readable.
function accentInk(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.6 ? '#0a0a0a' : '#ffffff';
}
function applyAccent(hex) {
  const root = document.documentElement.style;
  if (/^#[0-9a-f]{6}$/i.test(hex || '')) {
    root.setProperty('--accent', hex);
    root.setProperty('--accent-hover', hex);
    root.setProperty('--accent-ink', accentInk(hex));
  } else {
    ['--accent', '--accent-hover', '--accent-ink'].forEach((p) => root.removeProperty(p));
  }
}
function paintAccentOption() {
  applyAccent(settings.accent);
  document.getElementById('optAccent').value = /^#[0-9a-f]{6}$/i.test(settings.accent || '') ? settings.accent : (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#f0f0f0');
}
document.getElementById('optAccent').addEventListener('input', (e) => applyAccent(e.target.value)); // live preview
document.getElementById('optAccent').addEventListener('change', (e) => saveSettings({ accent: e.target.value }));
document.getElementById('optAccentReset').addEventListener('click', () => { saveSettings({ accent: '' }); applyAccent(''); paintAccentOption(); });
document.getElementById('optDlLimit').addEventListener('change', (e) => saveSettings({ dlLimit: Number(e.target.value) }));
document.getElementById('backupSave').addEventListener('click', async () => {
  const res = await window.launcher.exportBackup();
  if (res.canceled) return;
  showToast(res.ok ? `Saved a backup of ${res.games} game${res.games === 1 ? '' : 's'}.` : (res.error || 'Could not save the backup.'), res.ok ? 'info' : 'error');
});
document.getElementById('backupLoad').addEventListener('click', async () => {
  const res = await window.launcher.importBackup();
  if (res.canceled) return;
  if (!res.ok) { showToast(res.error || 'Could not restore that file.', 'error'); return; }
  settings = res.settings || settings;
  applySettings();
  renderSettings();
  games = await window.launcher.getLibrary();
  render();
  showToast(`Restored: ${res.added} new game${res.added === 1 ? '' : 's'}, ${res.updated} updated.`, 'info');
});

// ---------- What's new after an update ----------
const WHATS_NEW = {
  '4.0.0': [
    'The Friends page is rebuilt into sections: Friends, Messages, Activity, Requests and Privacy, with search, bigger pictures and a \u22ef menu on every friend.',
    'Messages shows your last chat with each friend, newest first, with unread counts.',
    'Activity shows who is playing right now and what your friends played lately.',
    'Safer: only the launcher window can talk to the app, and game names and labels are always shown as plain text.',
    'New server setup is one file: docs/friends-setup-all.sql. Run it once in Supabase.',
  ],
  '3.5.4': [
    'Game names are cleaned: no more "Free Download", version tags or "Repack" in your Library, Stats or friends\' profiles.',
  ],
  '3.5.3': [
    'Messages show Sent and Seen, a New messages line, and Today/Yesterday labels. Run docs/friends-setup-all.sql once to get Seen.',
    'Sending shows right away and tells you if it failed, with Try again.',
    'Clearer Windows window buttons, a better fit for short windows, and a handful of bug fixes.',
  ],
  '3.5.2': [
    'Friend popups: a card when a friend comes online or starts a game, and a catch-up of what they played while you were away. Switch them off in Settings.',
    'New messages pop up with what your friend wrote, with a Reply button. Run docs/friends-setup-all.sql once to show the text.',
    'Games downloaded from a source keep the same cover in your Library that Downloads showed.',
  ],
  '3.5.0': [
    'Profile cards: bio, banner, colour, showcase games and badges. Run docs/friends-setup-all.sql once to show them to friends.',
    '22 achievements with progress, and a pop-up when you unlock one.',
    'Library: a search box and an A-Z jump bar that stay at the top, and nicer posters for games without a cover.',
    'Add a source from a file or by pasting it, and big or slow lists now load. Discover was removed.',
  ],
  '3.4.0': [
    'Friends can see each other\u2019s profile pictures and send messages. Run docs/friends-setup-all.sql once to switch it on.',
    'Screenshot gallery in a game\u2019s Edit window, plus Milestones on the Stats page.',
    'Library: No cover filter, Find covers button, and a Finished filter.',
    'A setup checklist on first launch, and Copy debug info in Settings.',
    'TorBox works as a download account, next to Real-Debrid and AllDebrid.',
    'Big Picture mode (F11) with controller support: D-pad to move, A to select, B to go back.',
    'New library views: Grid, List and Compact. Pick one next to the sort box.',
    'New Custom theme: choose your own background, text and accent colours in Settings.',
    'In a game\'s Edit window: Check files, Move game, notes and a screenshots folder.',
    'Save backups can also be copied to a folder like OneDrive. New \u201cPick for me\u201d button.',
    'Fixed: settings changes (themes, toggles, sizes) were not saving.',
  ],
  '3.3.1': [
    'The big panel now uses the game\'s own art as its backdrop, and the window buttons no longer cover it.',
    'The logo lost its dot, and themes now tint the whole panel and page.',
  ],
  '3.3.0': [
    'A whole new look: a side menu, a big panel for the game you played last, rounder covers and smoother animations.',
    'New logo and app icon, and six new themes: Ember, Ocean, Rose, Volt, Nord and Sand.',
    'Press Ctrl+K to jump to any game, page or action.',
  ],
  '3.2.0': [
    'Game save backup: pick a save folder in a game\'s Edit window and Zruxr zips it after every play session.',
    'Real-Debrid and AllDebrid: connect an account in Settings and more hosts download inside Zruxr.',
    'Launch options, add play time and a desktop shortcut for each game.',
    'Pause all / Resume all, downloads at once, and an accent colour picker.',
  ],
  '3.1.2': [
    'This pop-up now plays after every update, with the changes from any versions you skipped.',
  ],
  '3.1.1': [
    'New code box on Library and Downloads. Got a code? Type it in and something cool starts downloading.',
  ],
  '3.1.0': [
    'A big animated pop-up now appears when a new version is found.',
    'The Tools and Secret tabs were removed.',
  ],
  '3.0.4': [
    'Downloads from hosts that open in your browser are spotted automatically. Press \u201cUse this file\u201d when it appears.',
  ],
  '3.0.3': [
    'The Downloads page is faster and smoother, especially while a download is running.',
  ],
  '3.0.2': [
    'Only Pixeldrain and FileKeeper download inside Zruxr. Other hosts open in your browser, with a pop-up that explains why.',
    'A removed file now shows \u201cFile not found\u201d in the launcher.',
    'FileKeeper\u2019s progress card no longer freezes on some PCs.',
  ],
  '3.0.1': [
    'FileKeeper downloads now start by themselves. A small card shows the steps and the window only pops up if you are needed.',
    'Covers: titles with \u201cFree Download\u201d in the name now find their art, and games with none get a clean made-up cover.',
    'Your sources refresh every time Zruxr opens.',
    'Fixed the download stats labels and the speed graph.',
  ],
  '3.0.0': [
    'Downloads has a new look: shelves, banner cards, and a page for every game with trailers.',
    'Surprise me, Picked for you and a Wishlist.',
    'Big downloads are faster, and you get a warning if a game won\u2019t fit on your drive.',
    'Library filters, a Just downloaded row and a fix for games whose file went missing.',
    'Ctrl+K search, right-click menu, Collections, and backup and restore.',
  ],
};
const versionParts = (s) => String(s || '').split('.').map((x) => parseInt(x, 10) || 0);
function compareVersions(a, b) {
  const x = versionParts(a), y = versionParts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
// Runs once after Zruxr was updated (the first start of a new version). Plays the big animated pop-up
// with what changed. Someone who skipped versions sees the changes of every version they missed.
function maybeShowWhatsNew() {
  const v = appInfo && appInfo.version;
  if (!v) return false;
  const seen = settings.lastSeenVersion || '';
  if (seen === v) return false;
  if (document.querySelector('dialog[open]') || locked !== false) return false; // try again next start
  saveSettings({ lastSeenVersion: v });
  const missed = seen ? Object.keys(WHATS_NEW).filter((k) => compareVersions(k, seen) > 0 && compareVersions(k, v) <= 0).sort((p, q) => compareVersions(q, p)) : [v];
  const items = missed.flatMap((k) => WHATS_NEW[k] || []).slice(0, 7);
  showUpdated(v, items);
  return true;
}

// ---------- Startup: game cards that follow the mouse ----------
// Covers of the player's games float in behind the logo. With fewer than 8 games, well known titles fill in.
// It is skipped when "Reduce motion" is on in Windows, or when the player turned it off in Settings.
const splashTrail = (() => {
  const layer = document.getElementById('splashTrail');
  const FILL = ['Cyberpunk 2077', 'Elden Ring', 'Hades', 'Baldur\u2019s Gate 3', 'Hollow Knight', 'Stardew Valley', 'Portal 2', 'Terraria',
    'Red Dead Redemption 2', 'The Witcher 3', 'Sekiro', 'Celeste'].map((name) => ({ name, cover: '' }));
  const NEEDED = 8;
  const shuffle = (a) => a.slice().sort(() => Math.random() - 0.5);
  let pool = shuffle(FILL), n = 0, on = false, last = null, acc = 0, ang = 0, real = false, idleAt = 0, gt = 0, raf = 0;

  const hueOf = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

  function setGames(list) {
    const own = list.filter((g) => g.cover).concat(list.filter((g) => !g.cover));
    pool = own.length >= NEEDED ? shuffle(own) : shuffle(own).concat(shuffle(FILL));
    n = 0;
  }

  function stamp(x, y, dir) {
    if (!pool.length) return;
    const g = pool[n++ % pool.length];
    const el = document.createElement('div');
    el.className = 'st-card';
    if (g.cover) {
      el.style.backgroundImage = `url("${coverUrl(g.cover)}")`;
    } else {
      const h = hueOf(g.name);
      el.style.background = `radial-gradient(120% 70% at 30% 0%, hsl(${(h + 50) % 360} 45% 45% / .6), transparent 60%), linear-gradient(170deg, hsl(${h} 32% 24%), hsl(${h} 38% 10%))`;
      const t = document.createElement('b');
      t.textContent = g.name;
      el.append(t);
    }
    const rot = dir * 0.15 + (Math.random() * 12 - 6);
    const at = `translate(${x}px,${y}px) `;
    layer.append(el);
    const a = el.animate([
      { transform: `${at}rotate(${rot - 14}deg) scale(.6)`, opacity: 0, offset: 0 },
      { transform: `${at}rotate(${rot}deg) scale(1)`, opacity: 0.8, offset: 0.2 },
      { transform: `${at}rotate(${rot}deg) scale(1)`, opacity: 0.7, offset: 0.65 },
      { transform: `${at}rotate(${rot + 5}deg) scale(.85)`, opacity: 0, offset: 1 },
    ], { duration: 3400, easing: 'cubic-bezier(.22,.7,.2,1)' });
    a.onfinish = () => el.remove();
  }

  function move(x, y) {
    if (last) {
      const dx = x - last.x, dy = y - last.y, d = Math.hypot(dx, dy);
      if (d > 0.5) ang = Math.atan2(dy, dx) * 180 / Math.PI;
      acc += d;
      if (acc > 120) { acc = 0; stamp(x, y, ang); }
    }
    last = { x, y };
  }

  function onMove(e) { real = true; idleAt = performance.now(); move(e.clientX, e.clientY); }
  function onLeave() { last = null; real = false; idleAt = performance.now(); }

  // with no mouse movement, an invisible cursor wanders slowly so the screen never looks empty
  function frame(now) {
    if (!on) return;
    if (!real && now - idleAt > 900 && !document.hidden) {
      gt += 0.007;
      const w = innerWidth, h = innerHeight;
      move(w / 2 + Math.sin(gt * 1.3) * w * 0.36, h / 2 + Math.sin(gt * 2.1 + 1) * h * 0.26);
    }
    raf = requestAnimationFrame(frame);
  }

  return {
    start() {
      if (on || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      on = true; real = false; idleAt = performance.now();
      splash.classList.add('trail');
      splash.addEventListener('pointermove', onMove);
      splash.addEventListener('pointerleave', onLeave);
      raf = requestAnimationFrame(frame);
    },
    setGames,
    stop() {
      if (!on) return;
      on = false; cancelAnimationFrame(raf);
      splash.removeEventListener('pointermove', onMove);
      splash.removeEventListener('pointerleave', onLeave);
      setTimeout(() => layer.replaceChildren(), 1000);
    },
  };
})();

// Checks for a new version while the loading screen is up (capped at 4 seconds so a slow network never holds it).
// A found update downloads quietly in the background and shows in the usual update banner.
async function checkForUpdates() {
  try { await Promise.race([window.launcher.checkUpdate(), wait(4000)]); } catch {}
  return { available: false };
}

async function boot() {
  document.querySelectorAll('[data-rise]').forEach((el) => el.style.setProperty('--i', el.dataset.rise));

  let lastFocusCheck = 0;
  window.addEventListener('focus', async () => {
    if (Date.now() - lastFocusCheck < 8000) return;
    lastFocusCheck = Date.now();
    try { games = await window.launcher.getLibrary(); render(); } catch {}
  });
  window.launcher.onLibraryChanged((updated) => {
    games = updated;
    render();
  });
  window.launcher.onLaunchError(showToast);
  window.launcher.onLaunchTrouble(showLaunchTrouble);
  window.launcher.getUpdate().then(showUpdate).catch(() => {});
  window.launcher.onUpdate(showUpdate);
  window.launcher.onAccountChanged((state) => {
    account = state;
    renderAccount();
  });

  try { settings = await window.launcher.getSettings(); } catch {}
  applyAccent(settings.accent);
  applySettings();
  window.launcher.getAppInfo().then((info) => { appInfo = info; if (tab === 'settings') renderSettings(); }).catch(() => {});
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveInk);

  const accountPromise = window.launcher.getAccount().catch(() => account);
  const libraryPromise = window.launcher.getLibrary().catch(() => []);

  // "Startup animation" off: skip the loading screen and go straight in.
  if (settings.startupAnimation === false) {
    account = await accountPromise;
    document.body.classList.add('instant');
    splash.classList.add('done');
    window.launcher.checkUpdate().catch(() => {});
    booted = true;
    games = await libraryPromise;
    animateCards = false;
    document.body.classList.add('ready');
    renderAccount();
    render();
    setTimeout(showWelcome, 700);
    setTimeout(maybeShowWhatsNew, 1100);
    return;
  }

  if (settings.splashTrail !== false) splashTrail.start();
  libraryPromise.then((list) => {
    list = list || [];
    splashTrail.setGames(list);
    const last = list.filter((g) => g.lastPlayed).sort((a, b) => (a.lastPlayed < b.lastPlayed ? 1 : -1))[0];
    const el = document.getElementById('splashWelcome');
    el.textContent = last ? `Welcome back. Last played: ${last.name}` : list.length ? 'Welcome back.' : 'Welcome to Zruxr.';
    el.classList.add('show');
  });

  setStep('Checking for updates', 30);
  await checkForUpdates();

  setStep('Checking account', 60);
  account = await accountPromise;
  setStep('Loading library', 85);
  games = await libraryPromise;
  render();
  renderAccount();
  await wait(400);

  setStep('Ready', 100);
  await wait(450);

  booted = true;
  splash.classList.add('done');
  splashTrail.stop();
  document.body.classList.add('ready');
  setTimeout(() => { animateCards = false; }, 1800);
  setTimeout(showWelcome, 900);
  setTimeout(maybeShowWhatsNew, 1300);
}

// ---------- Downloads: games from the user's sources, on the home page ----------
const dlTabsEl = document.getElementById('dlTabs');
const dlActiveEl = document.getElementById('dlActive');
const dlGridEl = document.getElementById('dlGrid');
const dlSearch = document.getElementById('dlSearch');
const dlTotalEl = document.getElementById('dlTotal');
const dlNone = document.getElementById('dlNone');
const dlMoreBtn = document.getElementById('dlMore');
const dlShowBtn = document.getElementById('dlShowBtn');
const dlCount = document.getElementById('dlCount');
const sourceDialog = document.getElementById('sourceDialog');
const srcForm = document.getElementById('srcForm');
const srcUrl = document.getElementById('srcUrl');
const srcAddBtn = document.getElementById('srcAddBtn');
const srcMsg = document.getElementById('srcMsg');
const srcList = document.getElementById('srcList');

let sourcesReady = false; // the saved sources have been read at least once
let sourceList = [];
let sourceItems = [];
let downloadList = [];
let dlQuery = '';
let dlSource = 'all'; // 'all' or a source id
let dlSect = 'all'; // 'all' or a section id (Big titles, Co-op...)
let dlLimit = 24;
let dlGridKey = '';
const coverMemo = new Map(); // item title -> { file, tint } | null

const ICON_DOWNLOAD = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>';

function bytesText(n) {
  if (!n) return '';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)} ${u[i]}`;
}

// Electron prefixes errors thrown in the main process; show just the message.
function cleanIpcError(err) {
  return String((err && err.message) || err || 'Something went wrong.').replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '');
}

function miniBtn(label, onClick, primary = false) {
  const b = make('button', 'btn sm' + (primary ? ' primary' : ''), label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

async function loadSourcesData() {
  try {
    [sourceList, sourceItems, downloadList] = await Promise.all([
      window.launcher.sourcesList(),
      window.launcher.sourcesItems(),
      window.launcher.downloadsList(),
    ]);
  } catch {}
  sourcesReady = true;
  if (dlSource !== 'all' && !sourceList.some((s) => s.id === dlSource)) dlSource = 'all';
  updateDownloads();
  if (sourceDialog.open) renderSourceList();
}

function downloadFor(item) {
  // the latest download of this file that is still relevant
  for (let i = downloadList.length - 1; i >= 0; i--) if (downloadList[i].url === item.url) return downloadList[i];
  return null;
}

// ----- the Downloads tab -----
// The tab sits between Library and Favorites. It exists once a source has files in it
// (and the user hasn't hidden it); the library page itself is never pushed down by it.
function updateDownloads() {
  const hasItems = sourceItems.length > 0;
  const wanted = settings.showDownloads !== false;
  // Library page: explain how to download games until the user has added a source (or said "Not now")
  document.getElementById('sourcePromo').hidden = !(tab === 'library' && sourcesReady && sourceList.length === 0 && !settings.promoDismissed);
  const available = (hasItems && wanted) || downloadList.length > 0; // a download you started always shows

  const dlTabBtn = document.getElementById('dlTab');
  const wasHidden = dlTabBtn.hidden;
  dlTabBtn.hidden = !available;
  const active = downloadList.filter((d) => d.status === 'downloading' || d.status === 'queued').length;
  dlCount.textContent = String(active);
  dlCount.hidden = active === 0;
  if (wasHidden !== dlTabBtn.hidden) moveInk();

  // "Downloads" button on the library page: only when the tab was hidden but there are sources to show
  dlShowBtn.hidden = !(tab === 'library' && hasItems && !wanted);

  if (tab === 'downloads' && !available) { setTab('library'); return; }
  if (tab !== 'downloads' || !available) return;

  document.getElementById('dlSub').textContent =
    `${sourceItems.length} game${sourceItems.length === 1 ? '' : 's'} from ${sourceList.length} source${sourceList.length === 1 ? '' : 's'}`;
  renderDlTabs();
  renderDlSections();
  renderDlActive();
  renderDlGrid();
}

// Clickable sections, like a store front: Big titles, Co-op, Horror... Only sections that have games show.
const WISH_PATH = 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z';
const SECTION_INFO = [
  ['wish', 'Wishlist', 'M7 4h10v16l-5-3.5L7 20z'],
  ['big', 'Big titles', 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z'],
  ['coop', 'Co-op & multiplayer', 'M8 11a3 3 0 100-6 3 3 0 000 6zm8 0a3 3 0 100-6 3 3 0 000 6zM3 19c0-3 2.5-5 5-5s5 2 5 5M11 19c0-3 2.5-5 5-5s5 2 5 5'],
  ['new', 'New', 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18'],
  ['openworld', 'Open world', 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z'],
  ['shooter', 'Shooters', 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 3v4M12 17v4M3 12h4M17 12h4'],
  ['rpg', 'RPG', 'M14.5 4.5l5 5L9 20l-5 1 1-5zM13 6l5 5'],
  ['horror', 'Horror', 'M6 20V10a6 6 0 1112 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5zM9.5 11h.01M14.5 11h.01'],
  ['racing', 'Racing & sports', 'M5 21V4h2M7 5h12l-2.5 4L19 13H7'],
  ['survival', 'Survival & building', 'M4 20l8-16 8 16zM9 20v-5h6v5'],
  ['indie', 'Small & indie', 'M12 21s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 11c0 5.6-7 10-7 10z'],
  ['adult', '18+', 'M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 9v6M8.5 12h2.5M13 9l3 6M16 9l-3 6'],
];
function renderDlSections() {
  const box = document.getElementById('dlSections');
  const base = sourceItems.filter((i) => looksLikeGame(i) && (dlSource === 'all' || i.sourceId === dlSource));
  const counts = {};
  for (const i of base) for (const s of i.sections || []) counts[s] = (counts[s] || 0) + 1;
  counts.wish = base.filter(isWished).length;
  const shown = SECTION_INFO.filter(([id]) => counts[id]);
  if (dlSect !== 'all' && !counts[dlSect]) dlSect = 'all';
  box.hidden = shown.length === 0;
  box.replaceChildren();
  if (!shown.length) return;
  const tile = (id, label, count, path) => {
    const b = make('button', 'sect' + (dlSect === id ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(dlSect === id));
    b.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    const t = make('span', 'sect-text');
    t.append(make('span', 'sect-name', label), make('span', 'sect-count', String(count)));
    b.title = `${count} game${count === 1 ? '' : 's'}`;
    b.append(t);
    b.addEventListener('click', () => { dlSect = dlSect === id && id !== 'all' ? 'all' : id; dlLimit = 24; dlGridKey = ''; updateDownloads(); });
    box.append(b);
  };
  tile('all', 'All games', base.length, 'M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z');
  for (const [id, label, path] of shown) tile(id, label, counts[id], path);
}

function renderDlTabs() {
  dlTabsEl.replaceChildren();
  if (sourceList.length < 2) return; // a single source doesn't need a filter
  const mk = (id, label) => {
    const b = make('button', 'dtab' + (dlSource === id ? ' on' : ''), label);
    b.type = 'button';
    b.addEventListener('click', () => { dlSource = id; dlLimit = 24; updateDownloads(); });
    dlTabsEl.appendChild(b);
  };
  mk('all', 'All');
  for (const s of sourceList) if (s.count) mk(s.id, s.name);
}

function dlStatusText(d) {
  if (d.status === 'extracting') return d.extractPct ? `Unpacking… ${d.extractPct}%` : 'Unpacking…';
  if (d.status === 'done') {
    if (d.missing) return d.note;
    const lib = d.addedToLibrary ? ' · Added to your library' : '';
    return d.note ? d.note : `Finished · ${bytesText(d.total || d.received)}${lib}`;
  }
  if (d.status === 'error') return d.error || 'Download failed.';
  if (d.status === 'queued') return 'Waiting…';
  if (d.status === 'waiting') return d.note || 'Press Download on the page that opened and wait. The download starts by itself.';
  const pct = d.total ? ` (${Math.floor((d.received / d.total) * 100)}%)` : '';
  const speed = d.status === 'downloading' && d.speed ? ` · ${bytesText(d.speed)}/s` : '';
  const of = d.total ? ` of ${bytesText(d.total)}` : '';
  return `${d.status === 'paused' ? 'Paused · ' : ''}${bytesText(d.received) || '0 B'}${of}${pct}${speed}`;
}

// ---------- Download stats ----------
function durText(sec) {
  if (sec === null || sec === undefined || !isFinite(sec)) return '';
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (sec < 3600) return `${m}m ${String(sec % 60).padStart(2, '0')}s`;
  const h = Math.floor(sec / 3600);
  if (h < 48) return `${h}h ${String(m % 60).padStart(2, '0')}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}
function etaOf(d) {
  if (!d.total || d.total <= d.received) return null;
  const sp = d.avgSpeed || d.speed;
  return sp > 0 ? Math.ceil((d.total - d.received) / sp) : null;
}
function etaText(d) {
  if (d.status === 'extracting') return 'Unpacking…';
  if (d.status === 'paused') return 'Paused';
  if (!d.total) return 'Size unknown';
  const e = etaOf(d);
  return e === null ? 'Calculating…' : `${durText(e)} left`;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
// A small speed-over-time graph (about the last minute). Area + line, scaled to the peak.
function speedGraph(d) {
  const W = 300, H = 64, PAD = 4;
  const data = (d.speedHistory || []).slice(-120);
  const wrap = make('div', 'dl-graph');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Download speed over the last minute. Now ${bytesText(d.speed) || '0 B'} per second.`);
  for (const y of [H * 0.25, H * 0.5, H * 0.75]) {
    const l = document.createElementNS(SVG_NS, 'line');
    l.setAttribute('x1', 0); l.setAttribute('x2', W); l.setAttribute('y1', y); l.setAttribute('y2', y);
    l.setAttribute('class', 'dl-gridline');
    svg.append(l);
  }
  if (data.length >= 2) {
    const max = Math.max(...data, 1) * 1.15;
    const slots = Math.max(data.length, 30); // starts small: a new download stretches across, then scrolls once it has a full window
    const step = W / (slots - 1);
    const x0 = 0; // grows from the left, then shows the last ~2 minutes
    const pts = data.map((v, i) => [x0 + i * step, H - PAD - (v / max) * (H - PAD * 2)]);
    const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const area = document.createElementNS(SVG_NS, 'path');
    area.setAttribute('d', `${line} L${pts[pts.length - 1][0].toFixed(1)} ${H} L${x0.toFixed(1)} ${H} Z`);
    area.setAttribute('class', 'dl-area');
    const stroke = document.createElementNS(SVG_NS, 'path');
    stroke.setAttribute('d', line);
    stroke.setAttribute('class', 'dl-line');
    stroke.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(area, stroke);
  }
  wrap.append(svg);
  wrap.append(make('span', 'dl-graph-peak', d.peakSpeed ? `peak ${bytesText(d.peakSpeed)}/s` : ''));
  return wrap;
}
function statChip(label, value) {
  const c = make('div', 'dl-stat');
  c.append(make('span', 'dl-stat-v', value), make('span', 'dl-stat-l', label));
  return c;
}
function dlStats(d) {
  const box = make('div', 'dl-stats');
  box.append(speedGraph(d));
  const row = make('div', 'dl-stat-row');
  const pct = d.total ? `${Math.floor((d.received / d.total) * 100)}%` : '—';
  const e = etaOf(d);
  const elapsed = d.startedAt ? (Date.now() - d.startedAt) / 1000 : 0;
  row.append(
    statChip('Speed', d.speed ? `${bytesText(d.speed)}/s` : '—'),
    statChip('Average', d.avgSpeed ? `${bytesText(d.avgSpeed)}/s` : '—'),
    statChip('Time left', d.total ? (e === null ? 'Calculating…' : durText(e)) : 'Unknown'),
    statChip('Done', `${pct}${d.total ? ` · ${bytesText(d.received)} / ${bytesText(d.total)}` : ''}`),
    statChip('Elapsed', elapsed ? durText(elapsed) : '—')
  );
  if (e !== null) {
    const at = new Date(Date.now() + e * 1000);
    row.append(statChip('Finishes at', at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })));
  }
  box.append(row);
  return box;
}

// Progress shown on a library card while a game is being installed again (or its files are being deleted).
function installOverlay(g, job) {
  const o = make('div', 'install-overlay');
  o.dataset.gid = g.id;
  if (g.uninstalling) {
    o.append(make('div', 'io-title', 'Uninstalling…'), make('div', 'io-sub', 'Deleting game files'));
    return o;
  }
  const bar = make('div', 'dl-bar');
  bar.append(make('span'));
  o.append(make('div', 'io-title'), make('div', 'io-sub'), bar);
  fillOverlay(o, job);
  return o;
}
function fillOverlay(o, job) {
  const title = o.querySelector('.io-title');
  const sub = o.querySelector('.io-sub');
  const fill = o.querySelector('.dl-bar > span');
  if (!title || !job) return;
  const pct = job.status === 'extracting' ? job.extractPct || 0 : job.total ? Math.min(100, (job.received / job.total) * 100) : 0;
  title.textContent = job.status === 'error' ? 'Failed' : job.status === 'extracting' ? `Unpacking ${Math.floor(pct)}%` : job.status === 'downloading' ? `${Math.floor(pct)}%` : job.status === 'paused' ? 'Paused' : 'Starting…';
  sub.textContent = job.status === 'error' ? job.error || 'Download failed.' : job.status === 'downloading' ? [etaText(job), job.speed ? `${bytesText(job.speed)}/s` : ''].filter(Boolean).join(' · ') : job.status === 'waiting' ? 'Finish the download in the window that opened' : '';
  fill.style.width = `${Math.max(job.status === 'downloading' && !job.total ? 8 : 0, pct)}%`;
}
// Called on every download update: patch the cards in place, and rebuild only when a job starts or ends.
let overlayKey = '';
function updateInstallOverlays() {
  const jobs = downloadList.filter((d) => d.reinstallOf);
  const key = jobs.map((d) => `${d.reinstallOf}:${d.status === 'done' ? 'x' : 'a'}`).join(',');
  if (key !== overlayKey) { overlayKey = key; if (tab === 'library') render(); return; }
  for (const o of document.querySelectorAll('.install-overlay[data-gid]')) {
    const job = jobs.find((d) => d.reinstallOf === o.dataset.gid && d.status !== 'done');
    fillOverlay(o, job);
  }
}

// A slim list of what's downloading (or just finished) so progress is visible without hunting for the card.
function renderDlActive() {
  const list = [...downloadList].reverse();
  dlActiveEl.hidden = list.length === 0;
  dlActiveEl.replaceChildren();
  if (!list.length) return;

  const head = make('div', 'dl-active-head');
  head.append(make('span', 'dl-active-title', 'Your downloads'));
  const live = downloadList.filter((d) => d.status === 'downloading');
  if (live.length) {
    const total = live.reduce((n, d) => n + (d.speed || 0), 0);
    head.append(make('span', 'dl-active-total', `${live.length} downloading · ${bytesText(total) || '0 B'}/s total`));
  }
  if (list.some((d) => (d.status === 'downloading' || d.status === 'queued') && d.via !== 'browser')) {
    const pa = make('button', 'link', 'Pause all');
    pa.type = 'button';
    pa.addEventListener('click', () => window.launcher.downloadPauseAll());
    head.append(pa);
  }
  if (list.some((d) => d.status === 'paused')) {
    const ra = make('button', 'link', 'Resume all');
    ra.type = 'button';
    ra.addEventListener('click', () => window.launcher.downloadResumeAll());
    head.append(ra);
  }
  if (list.some((d) => d.status === 'done' || d.status === 'error')) {
    const clear = make('button', 'link', 'Clear finished');
    clear.type = 'button';
    clear.addEventListener('click', async () => {
      for (const d of downloadList.filter((x) => x.status === 'done' || x.status === 'error')) await window.launcher.downloadRemove(d.id);
    });
    head.append(clear);
  }
  dlActiveEl.append(head);

  for (const d of list.slice(0, 6)) {
    const row = make('div', `dl-row ${d.status}`);
    const main = make('div', 'row-main');
    main.append(make('div', 'row-title', d.fileName || d.title));
    main.append(make('div', 'row-sub' + (d.status === 'error' || d.missing ? ' err' : ''), dlStatusText(d)));
    if (d.missing) {
      main.append(make('div', 'row-hint', 'Open Windows Security, then Protection history, to see what was removed and why. Only restore files you trust.'));
    }
    if (d.status !== 'done') {
      const bar = make('div', 'dl-bar');
      const fill = make('span');
      fill.style.width = d.status === 'error' ? '100%' : d.status === 'extracting' ? `${Math.max(4, d.extractPct || 0)}%` : d.total ? `${Math.min(100, (d.received / d.total) * 100)}%` : d.status === 'downloading' ? '8%' : '0';
      bar.append(fill);
      main.append(bar);
    }
    if (d.status === 'downloading') main.append(dlStats(d));
    const actions = make('div', 'row-actions');
    if (d.status === 'queued') actions.append(miniBtn('Download next', () => window.launcher.downloadNext(d.id), true));
    if (d.status === 'downloading' || d.status === 'queued') actions.append(miniBtn('Pause', () => window.launcher.downloadPause(d.id)));
    if (d.status === 'waiting') actions.append(miniBtn('Open page', () => window.launcher.downloadFocus(d.id), true));
    if (d.status === 'paused') actions.append(miniBtn('Resume', () => window.launcher.downloadResume(d.id), true));
    if (d.status === 'error') actions.append(miniBtn('Retry', () => window.launcher.downloadResume(d.id), true));
    if (d.status === 'done' && d.missing) {
      actions.append(miniBtn('Open Windows Security', () => window.launcher.openSecurity(), true));
    } else if (d.status === 'done') {
      if (d.torrent) {
        actions.append(miniBtn('Open in torrent app', async () => {
          const err = await window.launcher.openTorrent(d.id);
          if (err) showToast(`Could not open it. Install a torrent app like qBittorrent first. (${String(err).slice(0, 80)})`);
        }, true));
        actions.append(miniBtn('Get qBittorrent', () => window.launcher.getTorrentApp()));
      }
      actions.append(miniBtn('Show', () => window.launcher.downloadShow(d.id)));
      if (!d.addedToLibrary && /\.(exe|bat|cmd)$/i.test(d.fileName)) {
        actions.append(miniBtn('Add to library', async () => {
          const info = await window.launcher.downloadPrepareGame(d.id);
          if (!info) return showToast('That file is no longer there.');
          await window.launcher.addGame(info);
          showToast('Added to your library.', 'info');
        }, true));
      }
    }
    actions.append(miniBtn(d.status === 'done' ? 'Clear' : 'Cancel', () => window.launcher.downloadRemove(d.id)));
    row.append(main, actions);
    dlActiveEl.append(row);
  }
  if (list.length > 6) dlActiveEl.append(make('div', 'dl-active-more', `+ ${list.length - 6} more`));
}

// ----- the cards -----
// Only things that are clearly not a game. This list used to be much longer (patch, update, demo, dlc,
// hack...) and hid real games that just have those words in their name.
const JUNK_RE = /\b(keygen|wallpapers?|soundtrack|artbook|readme|nfo|vcredist|redist|directx)\b/i;
function sizeMB(t) {
  const m = /([\d.,]+)\s*(KB|MB|GB|TB)/i.exec(t || '');
  if (!m) return null;
  return parseFloat(m[1].replace(',', '.')) * { KB: 1 / 1024, MB: 1, GB: 1024, TB: 1048576 }[m[2].toUpperCase()];
}
function looksLikeGameRaw(i) {
  if (JUNK_RE.test(i.title)) return false;
  if (/\.(txt|nfo|jpg|png|pdf|mp3|flac|srt|json|xml)$/i.test(i.title)) return false;
  const mb = sizeMB(i.size);
  return mb === null || mb >= 20; // tiny files (under 20 MB) are not games; small indie games are kept
}
// Work out each game's lower-case title, size, date and "is it a game" once, not on every redraw.
const itemMeta = new WeakMap();
function metaOf(i) {
  let m = itemMeta.get(i);
  if (!m) {
    const t = Date.parse(i.date || '');
    m = { game: looksLikeGameRaw(i), lower: String(i.title || '').toLowerCase(), mb: sizeMB(i.size), ts: Number.isNaN(t) ? null : t };
    itemMeta.set(i, m);
  }
  return m;
}
function looksLikeGame(i) { return metaOf(i).game; }

// The filtered list is remembered while nothing it depends on changes. Download progress redraws the
// page several times a second, and filtering thousands of games each time made everything sluggish.
let fiItems = null, fiKey = '', fiVal = [];
function filteredItems() {
  const q = dlQuery.trim().toLowerCase();
  const key = [dlSource, dlSect, q, dlSort, dlSect === 'wish' ? (settings.wishlist || []).join('|') : ''].join('\n');
  if (fiItems === sourceItems && fiKey === key) return fiVal;
  const list = sourceItems.filter(
    (i) => metaOf(i).game && (dlSource === 'all' || i.sourceId === dlSource) && (dlSect === 'all' || (dlSect === 'wish' ? isWished(i) : (i.sections || []).includes(dlSect))) && (!q || metaOf(i).lower.includes(q))
  );
  fiItems = sourceItems; fiKey = key; fiVal = sortItems(list);
  return fiVal;
}

// Sorting for the Downloads page. "default" keeps the order the sources listed the games in.
// Games with no size or date known always go to the end, whichever way it is sorted.
let dlSort = 'default';
try { dlSort = localStorage.getItem('zruxr.dlSort2') || 'default'; } catch {}
const dlCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true }); // far faster than localeCompare
const dlByName = (a, b) => dlCollator.compare(a.title, b.title);
function sortItems(list) {
  if (dlSort === 'default' || dlSort === 'source') return list;
  const out = [...list];
  const withKey = (get, dir) => (a, b) => {
    const x = get(a), y = get(b);
    if (x === null && y === null) return dlByName(a, b);
    if (x === null) return 1;
    if (y === null) return -1;
    return x === y ? dlByName(a, b) : (x - y) * dir;
  };
  const size = (i) => metaOf(i).mb;
  const date = (i) => metaOf(i).ts;
  if (dlSort === 'az') out.sort(dlByName);
  else if (dlSort === 'za') out.sort((a, b) => dlByName(b, a));
  else if (dlSort === 'big') out.sort(withKey(size, -1));
  else if (dlSort === 'small') out.sort(withKey(size, 1));
  else if (dlSort === 'new') out.sort(withKey(date, -1));
  else if (dlSort === 'old') out.sort(withKey(date, 1));
  return out;
}

// Cover art is looked up lazily, only for cards that scroll into view.
const coverObserver = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      coverObserver.unobserve(e.target);
      loadCardCover(e.target);
    }
  },
  { rootMargin: '300px' }
);

function applyCover(coverEl, article, info) {
  if (!info || !info.file) return;
  coverEl.replaceChildren(...[...coverEl.children].filter((c) => !c.classList.contains('ph-letter') && !c.classList.contains('ph-name')));
  coverEl.classList.remove('placeholder');
  coverEl.style.backgroundImage = `url("${coverUrl(info.file)}")`;
  coverEl.classList.add('has-art');
  if (Array.isArray(info.tint) && info.tint.length === 3) article.style.setProperty('--glow', info.tint.join(', '));
}

async function loadCardCover(coverEl) {
  const article = coverEl.closest('.game');
  const title = coverEl.dataset.title;
  if (!article || !title) return;
  if (!coverMemo.has(title)) {
    coverMemo.set(title, window.launcher.sourceCover(title).catch(() => null).then((r) => { coverMemo.set(title, r); return r; }));
  }
  const info = await coverMemo.get(title);
  // No cover found: keep the card with its letter placeholder. (Cards without a Steam match used to be
  // removed, which is why some games showed up and others did not.)
  if (info && coverEl.isConnected) applyCover(coverEl, article, info);
}

// A short fingerprint of what a card's button shows, so unchanged buttons are left alone.
function sigFor(item) {
  const d = downloadFor(item);
  return d ? `${d.id}:${d.status}:${d.status === 'extracting' ? d.extractPct || 0 : d.total ? Math.floor((d.received / d.total) * 100) : d.received ? 1 : 0}:${d.addedToLibrary ? 1 : 0}` : 'none';
}

// ----- a host's page shown inside the launcher (Gofile, FileKeeper, ...) -----
// The page itself is drawn by the app over the body of this card; this is the frame around it.
const hostPanel = document.getElementById('hostPanel');
const hostSub = document.getElementById('hostSub');
let hostPanelId = null;
function renderHostLinks(links, id) {
  const wrap = document.getElementById('hostLinks');
  wrap.replaceChildren();
  if (!links || links.length < 2) return; // nothing to switch to
  links.forEach((l, i) => {
    const b = make('button', 'host-link' + (l.active ? ' active' : ''), l.label);
    if (l.issue) b.append(make('span', 'link-note', `(${l.issue})`));
    b.type = 'button';
    b.title = l.active ? 'Showing this host' : `Try ${l.label} instead`;
    if (!l.active) b.addEventListener('click', () => window.launcher.hostSwitch(id, i));
    wrap.append(b);
  });
}
function showHostSub(text, warn) {
  hostSub.textContent = text;
  hostSub.classList.toggle('warn', !!warn);
}
// The how-to strip under the title. A blocked popup turns it into a big orange warning until the
// person presses Download again (the next real download or navigation puts the normal text back).
const hostHintEl = document.getElementById('hostHint');
const hostHintText = document.getElementById('hostHintText');
let hostHintNormal = '';
function showHostHint(text) { hostHintNormal = text || ''; hostHintEl.classList.remove('alert'); hostHintText.textContent = hostHintNormal; }
function flashPopupBlocked(text) {
  hostHintText.textContent = '⚠ ' + text;
  hostHintEl.classList.remove('alert');
  void hostHintEl.offsetWidth; // restart the shake each time another popup is blocked
  hostHintEl.classList.add('alert');
}

// ----- the quiet progress card (FileKeeper working in the background) -----
const hostPill = document.getElementById('hostPill');
const hostPillTitle = document.getElementById('hostPillTitle');
const hostPillStep = document.getElementById('hostPillStep');
let hostPillId = null, hostPillTimer = null;
const PILL_STEPS = { open: 'Opening FileKeeper…', wait: 'Waiting for the annoying ass 5 second thing…', click: 'Starting your download…' };
function hidePill() {
  clearTimeout(hostPillTimer);
  hostPill.classList.remove('show');
  hostPillTimer = setTimeout(() => { hostPill.hidden = true; hostPill.classList.remove('done'); }, 380);
}
window.launcher.onHostWait((p) => {
  clearTimeout(hostPillTimer);
  hostPillId = p.id;
  hostPillTitle.textContent = String(p.title || '').replace(/[\[(].*?[\])]/g, ' ').replace(/\b(free\s*download|v\.?\d[\w.]*)\b/gi, ' ').replace(/\s+/g, ' ').trim() || 'Getting your download';
  hostPillStep.textContent = PILL_STEPS[p.step] || PILL_STEPS.open;
  hostPill.classList.remove('done');
  if (hostPill.hidden) { hostPill.hidden = false; void hostPill.offsetWidth; }
  hostPill.classList.add('show');
});
window.launcher.onHostWaitEnd((p) => {
  if (p.id !== hostPillId) return;
  if (p.reason === 'started') {
    hostPillStep.textContent = 'Download started';
    hostPill.classList.add('done');
    hostPillId = null;
    clearTimeout(hostPillTimer);
    hostPillTimer = setTimeout(hidePill, 1700);
  } else { hostPillId = null; hidePill(); }
});
document.getElementById('hostPillCancel').addEventListener('click', () => { if (hostPillId) window.launcher.hostClose(hostPillId); });

// ----- hosts with bot protection: send the person to their own browser -----
const extDialog = document.getElementById('extDialog');
let extId = null, extOpened = false, extFound = false;
function paintExt() {
  document.getElementById('extGo').textContent = extOpened ? 'Open again' : 'Open in browser';
  document.getElementById('extGo').classList.toggle('primary', !extOpened);
  document.getElementById('extGo').classList.toggle('ghost', extOpened);
  document.getElementById('extAdopt').classList.toggle('primary', extOpened);
  document.getElementById('extAdopt').classList.toggle('ghost', !extOpened);
  document.getElementById('extWaiting').hidden = !extOpened || extFound;
  document.getElementById('extFound').hidden = !extFound;
  if (extFound) { document.getElementById('extGo').classList.replace('primary', 'ghost'); document.getElementById('extAdopt').classList.replace('primary', 'ghost'); }
}
window.launcher.onHostFound((p) => {
  if (!extId || p.id !== extId) return;
  extFound = true;
  document.getElementById('extFoundName').textContent = p.name;
  document.getElementById('extFoundSize').textContent = bytesText(p.size);
  paintExt();
});
document.getElementById('extUse').addEventListener('click', async () => {
  if (!extId) return;
  try { if (await window.launcher.hostUseFound(extId)) { extId = null; extFound = false; extDialog.close(); } else { extFound = false; paintExt(); showToast('That file is gone. Pick it by hand with "I downloaded it".'); } } catch (err) { showToast(cleanIpcError(err)); }
});
window.launcher.onHostExternal((p) => {
  extId = p.id; extOpened = false; extFound = false;
  document.getElementById('extHost').textContent = p.host || 'This host';
  document.getElementById('extTitle').textContent = String(p.title || '').replace(/[\[(].*?[\])]/g, ' ').replace(/\s+/g, ' ').trim();
  paintExt();
  if (!extDialog.open) extDialog.showModal();
});
document.getElementById('extGo').addEventListener('click', async () => {
  if (!extId) return;
  try { await window.launcher.hostBrowser(extId); extOpened = true; paintExt(); } catch (err) { showToast(cleanIpcError(err)); }
});
document.getElementById('extAdopt').addEventListener('click', async () => {
  if (!extId) return;
  try { if (await window.launcher.hostAdopt(extId)) { extId = null; extDialog.close(); } } catch (err) { showToast(cleanIpcError(err)); }
});
document.getElementById('extCancel').addEventListener('click', () => { if (extId) window.launcher.hostClose(extId); extId = null; extDialog.close(); });
extDialog.addEventListener('cancel', () => { if (extId) window.launcher.hostClose(extId); extId = null; });
window.launcher.onHostOpen((p) => {
  hostPanelId = p.id;
  const L = p.layout || {};
  const card = hostPanel.querySelector('.host-card');
  card.style.setProperty('--hp-side', (L.side ?? 28) + 'px');
  card.style.setProperty('--hp-top', ((L.top ?? 68) - 48) + 'px'); // the panel starts below the 48px title bar
  card.style.setProperty('--hp-bottom', (L.bottom ?? 28) + 'px');
  card.style.setProperty('--hp-head', (L.header ?? 56) + 'px');
  document.getElementById('hostTitle').textContent = p.title || 'Download';
  showHostSub(p.host ? `${p.host} · the download starts by itself` : 'Opening the page…');
  showHostHint(p.hint);
  renderHostLinks(p.links, p.id);
  document.getElementById('hostWait').hidden = !/filekeeper/i.test(String(p.host || ''));
  hostPanel.hidden = false;
});
window.launcher.onHostStatus((p) => {
  if (p.id !== hostPanelId) return;
  if (p.popup) { flashPopupBlocked(p.message); return; }
  if (p.message) showHostSub(p.message, true);
  else if (p.host) showHostSub(`${p.host} · the download starts by itself`);
});
window.launcher.onHostClose((p) => {
  if (p.id !== hostPanelId) return;
  hostPanel.hidden = true;
  hostPanelId = null;
});
document.getElementById('hostClose').addEventListener('click', () => hostPanelId && window.launcher.hostClose(hostPanelId));
document.getElementById('hostDebug').addEventListener('click', async () => {
  if (!hostPanelId) return;
  const ok = await window.launcher.hostDebug(hostPanelId);
  showToast(ok ? 'Copied. Paste it into your message.' : "Couldn't read the page.", ok ? 'info' : 'error');
});
document.getElementById('hostBrowser').addEventListener('click', () => hostPanelId && window.launcher.hostBrowser(hostPanelId));
document.getElementById('hostAdopt').addEventListener('click', async () => {
  if (!hostPanelId) return;
  try { await window.launcher.hostAdopt(hostPanelId); } catch (err) { showToast(cleanIpcError(err)); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !hostPanel.hidden && hostPanelId) { e.preventDefault(); window.launcher.hostClose(hostPanelId); }
});

// "Save to" step shown when Download is clicked. The default is the launcher's own folder; the
// user can pick another for this one download, or make the new folder the default.
// Resolves to { dir, makeDefault } (dir is '' for the default) or null if cancelled.
const saveDialog = document.getElementById('saveDialog');
function askSaveLocation(item) {
  return new Promise((resolve) => {
    const defaultDir = downloadDir;
    let picked = ''; // '' = use the default folder
    const pathEl = document.getElementById('savePath');
    const defRow = document.getElementById('saveDefaultRow');
    const defBox = document.getElementById('saveDefault');
    const render = () => {
      pathEl.textContent = picked || defaultDir || '…';
      defRow.hidden = !picked || picked === defaultDir;
      if (defRow.hidden) defBox.checked = false;
    };
    document.getElementById('saveTitle').textContent = item.title || '';

    // which host to download from (best one is pre-selected; a host with a known problem is marked)
    const hosts = Array.isArray(item.hosts) ? item.hosts : [];
    // Prefer a host that downloads inside Zruxr (Pixeldrain, FileKeeper) over one that sends you to your browser.
    const goodFirst = hosts.findIndex((h) => !h.issue && !h.external);
    let hostIndex = hosts.length ? Math.max(0, goodFirst >= 0 ? goodFirst : hosts.findIndex((h) => !h.issue)) : undefined;
    const hostsWrap = document.getElementById('saveHosts');
    const browserNote = document.getElementById('saveBrowserNote');
    const renderHosts = () => {
      document.getElementById('saveHostsRow').hidden = !hosts.length;
      hostsWrap.replaceChildren();
      hosts.forEach((h, i) => {
        const b = make('button', 'host-opt', h.label);
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(i === hostIndex));
        if (h.issue) b.append(make('span', 'opt-note', `(${h.issue})`));
        b.title = h.via === 'direct' ? 'Downloads automatically' : h.external ? 'Opens in your web browser (this host has bot protection)' : 'Starts by itself';
        b.addEventListener('click', () => { hostIndex = i; renderHosts(); });
        hostsWrap.append(b);
      });
      const via = hosts.length ? hosts[hostIndex].via : item.via;
      browserNote.hidden = via !== 'browser';
      const hint = hosts.length && hosts[hostIndex].hint;
      const ext = hosts.length ? !!hosts[hostIndex].external : false;
      browserNote.textContent = ext
        ? 'This host has bot protection, so it opens in your web browser. Download the file there, then come back and press "I downloaded it".'
        : (hint ? hint + ' ' : 'Press Download on the page and wait. ');
    };
    renderHosts();
    render();

    // free space on the drive the game will go to
    const spaceEl = document.getElementById('saveSpace');
    const need = sizeMB(item.size) !== null ? sizeMB(item.size) * 1048576 : 0;
    const goBtn = document.getElementById('saveGo');
    const refreshSpace = async () => {
      spaceEl.hidden = true;
      goBtn.textContent = 'Download';
      let sp = null;
      try { sp = await window.launcher.downloadSpace(picked || ''); } catch { sp = null; }
      if (!sp || sp.free === null || sp.free === undefined) return;
      spaceEl.hidden = false;
      spaceEl.className = 'space-note';
      let text = `${bytesText(sp.free)} free on this drive.`;
      if (need && sp.free < need) { goBtn.textContent = 'Download anyway'; spaceEl.classList.add('bad'); text = `This needs about ${bytesText(need)} but only ${bytesText(sp.free)} is free on this drive. Free up space or pick another folder.`; goBtn.textContent = 'Download anyway'; }
      else if (need && sp.free < need * 1.6) { spaceEl.classList.add('warn'); text = `${bytesText(sp.free)} free. The download is about ${bytesText(need)}, and unpacking needs extra room, so this may be tight.`; }
      else if (need) text = `${bytesText(sp.free)} free. The download is about ${bytesText(need)}.`;
      spaceEl.textContent = text;
    };
    refreshSpace();

    const change = document.getElementById('saveChange');
    const go = document.getElementById('saveGo');
    const cancel = document.getElementById('saveCancel');
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      change.removeEventListener('click', onChange);
      go.removeEventListener('click', onGo);
      cancel.removeEventListener('click', onCancel);
      saveDialog.removeEventListener('close', onCancel);
      if (saveDialog.open) saveDialog.close();
      resolve(value);
    };
    const onChange = async () => {
      try {
        const dir = await window.launcher.downloadPickDirFor();
        if (dir) { picked = dir === defaultDir ? '' : dir; render(); refreshSpace(); }
      } catch (err) { showToast(cleanIpcError(err)); }
    };
    const onGo = () => finish({ dir: picked, makeDefault: !defRow.hidden && defBox.checked, hostIndex });
    const onCancel = () => finish(null);
    change.addEventListener('click', onChange);
    go.addEventListener('click', onGo);
    cancel.addEventListener('click', onCancel);
    saveDialog.addEventListener('close', onCancel); // Esc
    saveDialog.showModal();
    go.focus();
  });
}

function bigButton(item) {
  const d = downloadFor(item);
  const btn = make('button', 'dl-big');
  btn.dataset.sig = sigFor(item);
  btn.type = 'button';
  const pct = d && d.total ? Math.min(100, (d.received / d.total) * 100) : 0;
  let label = 'Download';
  let onClick = async () => {
    btn.disabled = true;
    try {
      const choice = await askSaveLocation(item);
      if (!choice) { btn.disabled = false; return; } // cancelled
      await window.launcher.downloadStart({ sourceId: item.sourceId, itemId: item.id, dir: choice.dir, makeDefault: choice.makeDefault, hostIndex: choice.hostIndex });
      if (choice.makeDefault) downloadDir = choice.dir;
    } catch (err) {
      showToast(cleanIpcError(err));
      btn.disabled = false;
    }
  };
  let icon = ICON_DOWNLOAD;

  if (d && d.status === 'downloading') {
    label = d.total ? `${Math.floor(pct)}%` : 'Downloading…';
    btn.classList.add('busy');
    btn.style.setProperty('--p', pct + '%');
    icon = '';
    onClick = () => window.launcher.downloadPause(d.id);
    btn.title = 'Click to pause';
  } else if (d && d.status === 'queued') {
    label = 'Waiting…'; btn.classList.add('busy'); btn.style.setProperty('--p', '0%'); icon = '';
    onClick = () => window.launcher.downloadPause(d.id);
  } else if (d && d.status === 'waiting') {
    label = 'Waiting for you…'; btn.classList.add('busy'); btn.style.setProperty('--p', '0%'); icon = '';
    btn.title = 'Click to bring the page back';
    onClick = () => window.launcher.downloadFocus(d.id);
  } else if (d && d.status === 'paused') {
    label = 'Resume'; btn.classList.add('paused'); btn.style.setProperty('--p', pct + '%');
    onClick = () => window.launcher.downloadResume(d.id);
  } else if (d && d.status === 'error') {
    label = 'Retry'; btn.classList.add('failed'); btn.title = d.error || '';
    onClick = () => window.launcher.downloadResume(d.id);
  } else if (d && d.status === 'extracting') {
    label = d.extractPct ? `Unpacking ${d.extractPct}%` : 'Unpacking…';
    btn.classList.add('busy'); btn.style.setProperty('--p', Math.max(4, d.extractPct || 0) + '%'); icon = '';
    btn.title = 'Unpacking the game files';
    onClick = () => {};
  } else if (d && d.status === 'done') {
    label = d.addedToLibrary ? 'In library' : 'Downloaded'; btn.classList.add('done'); icon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    btn.title = 'Show in folder';
    onClick = () => window.launcher.downloadShow(d.id);
  }
  btn.innerHTML = icon; // fixed icon markup only
  btn.append(make('span', '', String(label))); // the label goes in as text
  btn.addEventListener('click', onClick);
  return btn;
}


// Little tags read from the title: version, build, DLC and so on. Real text from the source, nothing made up.
function titleTags(title) {
  const t = String(title);
  const out = [];
  const v = /\bv\.?\s?(\d+(?:\.\d+){0,3})\b/i.exec(t);
  if (v) out.push(`Version ${v[1]}`);
  const bld = /\bbuild\.?\s?(\d{3,})\b/i.exec(t);
  if (bld) out.push(`Build ${bld[1]}`);
  if (/\b(dlcs?|expansions?)\b/i.test(t)) out.push('Includes DLC');
  if (/\bmulti-?\d*\b/i.test(t)) out.push('Multi-language');
  if (/\brepack\b/i.test(t)) out.push('Repack');
  if (/\b(update|patch|hotfix)\b/i.test(t)) out.push('Update');
  if (/\b(soundtrack|ost)\b/i.test(t)) out.push('Soundtrack');
  return out.slice(0, 4);
}

// ----- Facts shown in the game details view -----

function popFacts(it) {
  const rows = [];
  if (it.size) rows.push(['Size', it.size]);
  if (it.sourceName) rows.push(['Source', it.sourceName]);
  const hostNames = [...new Set((it.hosts || []).map((h) => h.label).filter(Boolean))];
  if (hostNames.length) rows.push(['Hosts', hostNames.slice(0, 3).join(', ') + (hostNames.length > 3 ? ` +${hostNames.length - 3}` : '')]);
  else if (it.via) rows.push(['Download', it.via === 'direct' ? 'Direct (automatic)' : 'Host page']);
  const alts = Array.isArray(it.alts) ? it.alts.length : 0;
  if (alts) rows.push(['Backups', `${alts} other link${alts === 1 ? '' : 's'}`]);
  const when = it.date ? Date.parse(it.date) : NaN;
  if (when) rows.push(['Added', ago(new Date(when).toISOString())]);
  if (games.some((g) => g.name.toLowerCase() === String(it.title).toLowerCase() && !g.uninstalled)) rows.push(['Status', 'In your library']);
  const dl = make('dl', 'dl-info-list');
  for (const [k, v] of rows) dl.append(make('dt', '', k), make('dd', '', v));
  return dl;
}





// Wide banner card, like a store page: picture behind, title and facts on top, click to open the game's page.
const infoMemo = new Map();
function getInfo(title) {
  if (!infoMemo.has(title)) infoMemo.set(title, window.launcher.gameInfo(title).catch(() => null));
  return infoMemo.get(title);
}
const shotSrc = (f) => (/^data:/.test(f) ? f : `cover://shots/${encodeURIComponent(f)}`);
const bannerObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    bannerObserver.unobserve(e.target);
    const card = e.target, title = card.dataset.title;
    getInfo(title).then((info) => {
      if (!card.isConnected) return;
      const bg = card.querySelector('.dw-bg');
      if (info && info.header) { bg.style.backgroundImage = `url("${shotSrc(info.header)}")`; card.classList.add('has-art'); }
      else coverFallback(card, bg, title);
      if (info && info.adult && !card.classList.contains('adult')) {
        card.classList.add('adult');
        card.querySelector('.dw-top').append(make('span', 'dl-badge adult', '18+'));
      }
      if (info && !info.miss) {
        const st = card.querySelector('.dw-stats');
        if (st && info.reviews) st.append(cardStat('people', `${new Intl.NumberFormat().format(info.reviews)} Steam reviews`));
        if (st && info.metacritic) st.append(cardStat('star', `${info.metacritic}`));
        const tags = card.querySelector('.dw-tags');
        if (tags && !tags.children.length) for (const t of (info.genres || []).slice(0, 2)) tags.append(make('span', 'dw-tag', t));
      }
    });
  }
}, { rootMargin: '300px' });

// A made-up cover for games with no picture anywhere: a calm colour picked from the name plus a big first letter.
function nameHue(title) { let h = 0; for (const ch of cleanName(title)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
function paintGenerated(card, bg, title) {
  if (card.classList.contains('has-art') || bg.querySelector('.dw-letter')) return;
  const hue = nameHue(title);
  bg.style.backgroundImage = 'none';
  bg.style.backgroundColor = `hsl(${hue}, 24%, 22%)`;
  const letter = make('span', 'dw-letter', (cleanName(title).trim()[0] || '?').toUpperCase());
  bg.append(letter);
  card.classList.add('gen-art');
}
function coverFallback(card, bg, title) {
  const known = coverMemo.get(title);
  const use = (c) => {
    if (c && c.file) { bg.style.backgroundImage = `url("${coverUrl(c.file)}")`; card.classList.add('has-art', 'portrait'); }
    else paintGenerated(card, bg, title); // nothing found anywhere: a clean made-up cover, never an empty box
  };
  if (known && known.file) return use(known);
  if (!coverMemo.has(title)) coverMemo.set(title, window.launcher.sourceCover(title).catch(() => null).then((x) => { coverMemo.set(title, x); return x; }));
  Promise.resolve(coverMemo.get(title)).then(use);
}

// ---------- Names, versions, wishlist, 18+ ----------
const cleanMemo = new Map();
function cleanName(t) {
  const key = String(t || '');
  if (cleanMemo.has(key)) return cleanMemo.get(key);
  const v = key.toLowerCase().replace(/[\[\(].*?[\]\)]/g, ' ').replace(/\+.*$/, ' ')
    .replace(/\b(v\.?\s?\d[\w.]*|build\.?\s?\d+|update\s?\d+|patch\s?\d+|multi-?\d*|repack|dlcs?|goty|(game of the year|deluxe|ultimate|complete|gold|definitive|digital|premium|collector'?s) edition|online|co-?op)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
  if (cleanMemo.size > 6000) cleanMemo.clear();
  cleanMemo.set(key, v);
  return v;
}
function verOf(t) {
  const m = /\bv\.?\s?(\d+(?:\.\d+){0,4})/i.exec(t || '') || /\bbuild\.?\s?(\d{3,})/i.exec(t || '');
  return m ? m[1].split('.').map(Number) : null;
}
function cmpVer(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; }
  return 0;
}
let idxFor = null, idxMap = new Map();
function itemIndex() {
  if (idxFor !== sourceItems) {
    idxFor = sourceItems; idxMap = new Map();
    for (const i of sourceItems) { const k = cleanName(i.title); if (k) { if (!idxMap.has(k)) idxMap.set(k, []); idxMap.get(k).push(i); } }
  }
  return idxMap;
}
let libFor = null, libSet = new Set();
function libraryHas(it) {
  if (libFor !== games) { libFor = games; libSet = new Set(games.filter((g) => !g.uninstalled).map((g) => cleanName(g.name))); }
  const k = cleanName(it.title);
  return !!k && libSet.has(k);
}
// A newer version of a game you downloaded, listed in one of your sources.
function updateItemForGame(g) {
  if (!g || !g.dl || !g.dl.title || g.uninstalled) return null;
  const have = verOf(g.dl.title);
  if (!have) return null;
  let best = null, bestV = have;
  for (const i of itemIndex().get(cleanName(g.dl.title)) || []) {
    const v = verOf(i.title);
    if (v && cmpVer(v, bestV) > 0) { best = i; bestV = v; }
  }
  return best;
}
function updateGameFor(it) {
  const v = verOf(it.title);
  if (!v) return null;
  return games.find((g) => g.dl && g.dl.title && !g.uninstalled && cleanName(g.dl.title) === cleanName(it.title) && verOf(g.dl.title) && cmpVer(v, verOf(g.dl.title)) > 0) || null;
}
// What you play most, worked out from your library and the categories of the same games in your sources.
function tasteWeights() {
  const w = new Map();
  const idx = itemIndex();
  for (const g of games) {
    const secs = g.playTimeSeconds > 0 ? ((idx.get(cleanName(g.dl && g.dl.title || g.name)) || idx.get(cleanName(g.name)) || [])[0] || {}).sections : null;
    if (!secs) continue;
    const hours = Math.sqrt(g.playTimeSeconds / 3600) + 0.3; // a favourite counts more, but not 100x more
    for (const s of secs) if (s !== 'new' && s !== 'adult') w.set(s, (w.get(s) || 0) + hours);
  }
  return w;
}
function tasteScore(it, w) { let s = 0; for (const x of it.sections || []) s += w.get(x) || 0; return s; }
const wishKey = (it) => cleanName(typeof it === 'string' ? it : it.title);
function isWished(it) { const k = wishKey(it); return !!k && (settings.wishlist || []).includes(k); }
async function toggleWish(it) {
  const k = wishKey(it);
  if (!k) return;
  const cur = settings.wishlist || [];
  settings = await window.launcher.setSettings({ wishlist: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
  dlGridKey = '';
  renderDlSections();
  renderDlGrid();
  if (dlDetailId !== null) { const it2 = sourceItems.find((i) => i.id === dlDetailId); if (it2) paintDlDetail(it2, dlDetailInfo); }
}
const ADULT_RE = /\b(hentai|nsfw|18\+|adults? only|uncensored|erotic|ecchi|lewd|porn|xxx|sex|nudity|nude|harem|waifu|futanari|sexy)\b/i;
const blurOn = () => settings.blurAdult !== false;
const isAdultItem = (it) => (it.sections || []).includes('adult');
const isAdultGame = (g) => ADULT_RE.test(g.name || '');

const STAT_ICONS = {
  dl: '<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.2 2.7-5 6-5s6 1.8 6 5"/><path d="M16 5.5a3 3 0 010 5.5M18 14.5c1.8.7 3 2.2 3 4.5"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
};
function cardStat(kind, text) {
  const s = make('span', 'dw-stat');
  s.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${STAT_ICONS[kind]}</svg>`;
  s.append(make('span', '', text));
  return s;
}

function dlCard(it) {
  const article = make('article', 'game dgame dl-wide');
  article.dataset.id = it.id;
  article.dataset.title = it.title;
  article.style.setProperty('--glow', glowFor({ name: it.title }));
  article.tabIndex = 0;
  const bg = make('div', 'dw-bg');
  const shade = make('div', 'dw-shade');
  const body = make('div', 'dw-body');
  const top = make('div', 'dw-top');
  const badges = (it.sections || []).filter((s) => s === 'coop' || s === 'new');
  for (const s of badges) top.append(make('span', 'dl-badge ' + s, s === 'coop' ? 'Co-op' : 'New'));
  if (updateGameFor(it)) top.append(make('span', 'dl-badge upd', 'Update'));
  if (libraryHas(it)) top.append(make('span', 'dl-badge lib', 'In library'));
  if (isAdultItem(it)) { top.append(make('span', 'dl-badge adult', '18+')); article.classList.add('adult'); }
  if (blurOn()) article.classList.add('blur-on');
  const wish = make('button', 'dw-wish' + (isWished(it) ? ' on' : ''));
  wish.type = 'button';
  wish.setAttribute('aria-label', isWished(it) ? 'Remove from wishlist' : 'Add to wishlist');
  wish.setAttribute('aria-pressed', String(isWished(it)));
  wish.title = isWished(it) ? 'Remove from wishlist' : 'Add to wishlist';
  wish.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="${isWished(it) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${WISH_PATH}"/></svg>`;
  wish.addEventListener('click', (e) => { e.stopPropagation(); toggleWish(it); });
  article.append(wish);
  const name = make('div', 'dw-name', it.title);
  name.title = it.title;
  const tags = make('div', 'dw-tags');
  const meta = make('div', 'dw-meta');
  for (const m of [it.size, it.sourceName]) if (m) meta.append(make('span', '', m));
  const stats = make('div', 'dw-stats');
  const nOpts = new Set((it.hosts || []).map((h) => h.label)).size || 1;
  stats.append(cardStat('dl', `${nOpts} download option${nOpts === 1 ? '' : 's'}`));
  const foot = make('div', 'dw-foot');
  foot.append(meta, bigButton(it));
  body.append(top, name, tags, stats, foot);
  article.append(bg, shade, body);
  const open = (e) => { if (e.target.closest('.dl-big, .dw-wish')) return; openDlDetail(it.id); };
  article.addEventListener('click', open);
  article.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === article) openDlDetail(it.id); });
  bannerObserver.observe(article);
  return article;
}

// The default Downloads view: "Recently added" on top, then a row for each category.
// Any search, section, source or sort choice switches back to the plain grid.
const dlShelvesEl = document.getElementById('dlShelves');
function addedAt(i) { const t = Date.parse(i.date || ''); return Number.isNaN(t) ? (i.seen || 0) : t; }
function buildShelves(list) {
  const shelves = [];
  const recent = list.filter((i) => addedAt(i) > 0).sort((a, b) => addedAt(b) - addedAt(a)).slice(0, 12);
  if (recent.length >= 2) shelves.push({ id: 'recent', title: 'Recently added', sub: 'Newest first', items: recent });
  else if (list.length >= 4) shelves.push({ id: 'recent', title: 'Recently added', sub: 'Top of your sources', items: list.slice(0, 12) }); // no dates from the source: show its first games
  const taste = tasteWeights();
  if (taste.size) {
    const picks = list.filter((i) => !libraryHas(i) && !isAdultItem(i) && looksLikeGame(i) && tasteScore(i, taste) > 0)
      .sort((a, b) => tasteScore(b, taste) - tasteScore(a, taste) || String(a.title).localeCompare(b.title)).slice(0, 12);
    if (picks.length >= 3) shelves.push({ id: 'picks', title: 'Picked for you', sub: 'Based on what you play', items: picks });
  }
  const wished = list.filter(isWished);
  if (wished.length) shelves.push({ id: 'wish', title: 'Wishlist', sub: `${wished.length} game${wished.length === 1 ? '' : 's'}`, items: wished.slice(0, 12), more: wished.length > 12 });
  for (const [id, label] of SECTION_INFO) {
    if (id === 'new' || id === 'wish') continue;
    const items = list.filter((i) => (i.sections || []).includes(id));
    if (items.length >= 2) shelves.push({ id, title: label, sub: `${items.length} games`, items: items.slice(0, 12), more: items.length > 12 });
  }
  return shelves;
}
function renderShelves(shelves) {
  const key = shelves.map((s) => s.id + ':' + s.items.map((i) => i.id).join(',')).join('|');
  if (key === dlShelvesEl.dataset.key) {
    const byId = new Map(sourceItems.map((i) => [i.id, i]));
    dlShelvesEl.querySelectorAll('.dgame').forEach((card) => {
      const it = byId.get(card.dataset.id);
      const old = card.querySelector('.dl-big');
      if (it && old && old.dataset.sig !== sigFor(it)) old.replaceWith(bigButton(it));
    });
    return;
  }
  dlShelvesEl.dataset.key = key;
  dlShelvesEl.replaceChildren();
  for (const sh of shelves) {
    const box = make('section', 'dl-shelf');
    const head = make('div', 'dl-shelf-head');
    const t = make('div', 'dl-shelf-title');
    t.append(make('h3', '', sh.title), make('span', '', sh.sub));
    head.append(t);
    const row = make('div', 'dl-row');
    const arrows = make('div', 'dl-arrows');
    const mkArrow = (dir) => {
      const b = make('button', 'dl-arrow');
      b.type = 'button';
      b.setAttribute('aria-label', dir < 0 ? 'Scroll left' : 'Scroll right');
      b.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
      b.addEventListener('click', () => row.scrollBy({ left: dir * row.clientWidth * 0.85, behavior: 'smooth' }));
      return b;
    };
    const prev = mkArrow(-1), next = mkArrow(1);
    const sync = () => { prev.disabled = row.scrollLeft < 4; next.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 4; };
    row.addEventListener('scroll', sync, { passive: true });
    new ResizeObserver(sync).observe(row);
    arrows.append(prev, next);
    const more = make('button', 'dl-shelf-all', 'See all');
    more.type = 'button';
    more.addEventListener('click', () => {
      if (sh.id === 'recent') { dlSort = 'new'; dlSortEl.value = 'new'; try { localStorage.setItem('zruxr.dlSort2', dlSort); } catch {} }
      else dlSect = sh.id;
      dlLimit = 24; dlGridKey = ''; updateDownloads();
    });
    head.append(...(sh.id === 'picks' ? [] : [more]), arrows);
    for (const it of sh.items) row.append(dlCard(it));
    box.append(head, row);
    dlShelvesEl.append(box);
  }
}


// ---------- A game's page on the Downloads tab ----------
let dlDetailId = null;
let dlDetailInfo = null;
let dlSurpriseOn = false;
let dlAdultShown = false;
const dlDetailEl = document.getElementById('dlDetail');
function openDlDetail(id, opts = {}) {
  const it = sourceItems.find((i) => i.id === id);
  if (!it) return;
  dlDetailId = id;
  dlDetailInfo = null;
  dlAdultShown = false;
  dlSurpriseOn = !!opts.surprise;
  document.querySelector('#pageDownloads .page-head').hidden = true;
  document.getElementById('dlSection').hidden = true;
  dlDetailEl.hidden = false;
  paintDlDetail(it, undefined);
  window.scrollTo({ top: 0 });
  getInfo(it.title).then((info) => { if (dlDetailId === id) { dlDetailInfo = info; paintDlDetail(it, info); } });
}
function closeDlDetail() {
  if (dlDetailId === null) return;
  dlDetailId = null;
  dlDetailEl.hidden = true;
  dlDetailEl.replaceChildren();
  document.querySelector('#pageDownloads .page-head').hidden = false;
  document.getElementById('dlSection').hidden = false;
}
function veilButton() {
  const b = make('button', 'veil-btn');
  b.type = 'button';
  b.innerHTML = '<b>18+</b><span>Adult content. Click to show</span>';
  b.addEventListener('click', () => { dlAdultShown = true; const it = sourceItems.find((i) => i.id === dlDetailId); if (it) paintDlDetail(it, dlDetailInfo); });
  return b;
}

function paintDlDetail(it, info) {
  const ok = info && !info.miss;
  const adult = isAdultItem(it) || !!(info && info.adult);
  const veiled = adult && blurOn() && !dlAdultShown;
  dlDetailEl.replaceChildren();
  const bar = make('div', 'dd-bar');
  const back = make('button', 'dd-back');
  back.type = 'button';
  back.setAttribute('aria-label', 'Back to downloads');
  back.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
  back.addEventListener('click', closeDlDetail);
  bar.append(back, make('h2', '', it.title));
  if (dlSurpriseOn) {
    const again = make('button', 'btn dd-again', 'Another one');
    again.type = 'button';
    again.addEventListener('click', () => surpriseMe());
    bar.append(again);
  }
  dlDetailEl.append(bar);

  const hero = make('div', 'dd-hero' + (veiled ? ' veiled' : ''));
  const heroPic = ok ? (info.shots && info.shots.length > 1 ? info.shots[info.shots.length - 1] : info.header) : null;
  if (heroPic && !veiled) hero.style.backgroundImage = `url("${shotSrc(heroPic)}")`;
  else { hero.classList.add('no-pic'); hero.style.backgroundColor = `hsl(${nameHue(it.title)}, 24%, 22%)`; }
  const actions = make('div', 'dd-actions');
  const when = it.date ? Date.parse(it.date) : NaN;
  const left = make('div', 'dd-act-left');
  left.append(make('b', '', when ? 'Updated ' + new Date(when).toLocaleDateString() : (it.sourceName || 'Source')));
  const nHosts = new Set((it.hosts || []).map((h) => h.label)).size;
  left.append(make('span', '', [it.size, nHosts ? `${nHosts} download option${nHosts === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || ' '));
  const right = make('div', 'dd-act-right');
  const wishBtn = make('button', 'btn dd-wish' + (isWished(it) ? ' on' : ''), isWished(it) ? 'On wishlist' : 'Add to wishlist');
  wishBtn.type = 'button';
  wishBtn.addEventListener('click', () => toggleWish(it));
  right.append(wishBtn, bigButton(it));
  actions.append(left, right);
  hero.append(actions);
  if (veiled) hero.append(veilButton());
  dlDetailEl.append(hero);

  const cols = make('div', 'dd-cols');
  const main = make('div', 'dd-main');
  const facts = make('div', 'dd-card');
  const upG = updateGameFor(it);
  if (upG) facts.append(make('p', 'dd-note upd', `A newer version of ${upG.name} than the one you downloaded.`));
  else if (libraryHas(it)) facts.append(make('p', 'dd-note', 'Already in your library.'));
  const bits = ok ? [info.release && `Released on ${info.release}`, info.developer && `Published by ${info.developer}`] : [];
  if (bits.filter(Boolean).length) for (const b of bits.filter(Boolean)) facts.append(make('p', 'dd-fact', b));
  else facts.append(make('p', 'dd-fact dim', info === undefined ? 'Loading details…' : info ? (info.miss === 'network' ? "Couldn't reach Steam for details." : 'No Steam details found for this one.') : 'No Steam details found for this one.'));
  if (ok && info.desc) facts.append(make('p', 'dd-desc', info.desc));
  const chips = ok ? [...(info.genres || []), ...(info.modes || [])] : titleTags(it.title);
  if (chips.length) { const row = make('div', 'dl-info-tags'); for (const c of chips) row.append(make('span', 'dl-tag', c)); facts.append(row); }
  main.append(facts);
  const media = ok ? [
    ...(info.movies || []).map((m) => ({ kind: 'video', src: m.src, thumb: m.thumb || (info.shots || [])[0] || info.header, name: m.name })),
    ...(info.shots || []).map((f) => ({ kind: 'image', thumb: f })),
  ] : [];
  if (media.length) {
    const gal = make('div', 'dd-gallery' + (veiled ? ' veiled' : ''));
    const big = make('div', 'dd-shot');
    const thumbs = make('div', 'dd-thumbs');
    const show = (m, btn) => {
      big.replaceChildren();
      if (m.kind === 'video') {
        const v = make('video');
        v.controls = true; v.autoplay = true; v.preload = 'metadata';
        v.poster = m.thumb ? shotSrc(m.thumb) : '';
        v.src = m.src;
        v.addEventListener('error', () => { big.replaceChildren(make('p', 'dd-vfail', "Couldn't load this trailer. Check your connection and try another.")); });
        big.style.backgroundImage = '';
        big.append(v);
      } else {
        big.style.backgroundImage = `url("${shotSrc(m.thumb)}")`;
      }
      thumbs.querySelectorAll('.dd-thumb').forEach((x) => x.classList.toggle('on', x === btn));
    };
    media.forEach((m, i) => {
      const t = make('button', 'dd-thumb' + (m.kind === 'video' ? ' video' : '') + (i === 0 ? ' on' : ''));
      t.type = 'button';
      if (m.thumb) t.style.backgroundImage = `url("${shotSrc(m.thumb)}")`;
      t.setAttribute('aria-label', m.kind === 'video' ? 'Trailer: ' + (m.name || i + 1) : 'Screenshot ' + (i + 1));
      t.addEventListener('click', () => show(m, t));
      thumbs.append(t);
    });
    // the first item is shown without autoplaying a trailer
    const first = media[0];
    big.style.backgroundImage = first.thumb ? `url("${shotSrc(first.thumb)}")` : '';
    if (first.kind === 'video') {
      big.classList.add('is-video');
      const play = make('button', 'dd-bigplay');
      play.type = 'button';
      play.setAttribute('aria-label', 'Play trailer');
      play.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
      play.addEventListener('click', () => show(first, thumbs.querySelector('.dd-thumb')));
      big.append(play);
    }
    gal.append(big, thumbs);
    if (veiled) gal.append(veilButton());
    main.append(gal);
  }
  const side = make('div', 'dd-side');
  const box = make('div', 'dd-card');
  box.append(make('h3', '', 'Details'), popFacts(it));
  const labels = (it.sections || []).map((id) => (SECTION_INFO.find((x) => x[0] === id) || [])[1]).filter(Boolean);
  if (labels.length) { const row = make('div', 'dl-info-tags'); for (const l of labels) row.append(make('span', 'dl-tag', l)); box.append(row); }
  if (ok && info.metacritic) box.append(make('p', 'dd-fact', `Metacritic ${info.metacritic}`));
  if (ok && info.reviews) box.append(make('p', 'dd-fact', `${new Intl.NumberFormat().format(info.reviews)} Steam reviews`));
  side.append(box);
  if (ok && info.req && (info.req.min.length || info.req.rec.length)) {
    const rq = make('div', 'dd-card');
    rq.append(make('h3', '', 'System requirements'));
    for (const [label, lines] of [['Minimum', info.req.min], ['Recommended', info.req.rec]]) {
      if (!lines.length) continue;
      rq.append(make('div', 'dd-req-h', label));
      const ul = make('ul', 'dd-req');
      for (const l of lines) ul.append(make('li', '', l));
      rq.append(ul);
    }
    side.append(rq);
  }
  cols.append(main, side);
  dlDetailEl.append(cols);
  // other games from your sources in the same categories
  const mine = new Set((it.sections || []).filter((s) => s !== 'new' && s !== 'big'));
  const similar = sourceItems.filter((o) => o.id !== it.id && (o.sections || []).some((s) => mine.has(s))).slice(0, 8);
  if (similar.length) {
    const sec = make('section', 'dd-similar');
    sec.append(make('h3', '', 'Similar games'));
    const row = make('div', 'dl-row');
    for (const o of similar) row.append(dlCard(o));
    sec.append(row);
    dlDetailEl.append(sec);
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && dlDetailId !== null && !document.querySelector('dialog[open]')) closeDlDetail();
});

function surpriseMe() {
  const pool = sourceItems.filter((i) => looksLikeGame(i) && !isAdultItem(i) && !libraryHas(i) && i.id !== dlDetailId);
  const from = pool.length ? pool : sourceItems.filter((i) => looksLikeGame(i) && !isAdultItem(i) && i.id !== dlDetailId);
  if (!from.length) { showToast('Add a source first, then Surprise me has games to pick from.', 'info'); return; }
  // lean towards the kinds of games you play most, but anything can come up
  const taste = tasteWeights();
  const weights = from.map((i) => 1 + tasteScore(i, taste));
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0), pick = from[from.length - 1];
  for (let k = 0; k < from.length; k++) { roll -= weights[k]; if (roll <= 0) { pick = from[k]; break; } }
  openDlDetail(pick.id, { surprise: true });
}
document.getElementById('dlSurprise').addEventListener('click', surpriseMe);

const dlBackEl = document.getElementById('dlBack');
function paintDlBack() {
  const inSect = dlSect !== 'all';
  const sorted = dlSort !== 'default';
  const searching = !!dlQuery.trim();
  dlBackEl.hidden = !(inSect || sorted || searching);
  if (dlBackEl.hidden) return;
  const name = inSect ? ((SECTION_INFO.find((x) => x[0] === dlSect) || [])[1] || '') : searching ? `Search: "${dlQuery.trim()}"` : 'Sorted list';
  document.getElementById('dlBackNow').textContent = name;
}
document.getElementById('dlBackBtn').addEventListener('click', () => {
  dlSect = 'all'; dlSort = 'default'; dlQuery = ''; dlSearch.value = ''; dlSortEl.value = 'default'; dlLimit = 24; dlGridKey = '';
  try { localStorage.setItem('zruxr.dlSort2', dlSort); } catch {}
  updateDownloads();
  window.scrollTo({ top: 0 });
});

let shelfFor = { list: null, games: null, wish: '', val: [] };
function renderDlGrid() {
  paintDlBack();
  if (dlDetailId !== null) {
    const it = sourceItems.find((i) => i.id === dlDetailId);
    const old = dlDetailEl.querySelector('.dl-big');
    if (it && old && old.dataset.sig !== sigFor(it)) old.replaceWith(bigButton(it));
  }
  const all = filteredItems();
  let shelves = [];
  if (dlSort === 'default' && dlSect === 'all' && dlSource === 'all' && !dlQuery.trim()) {
    const sk = (settings.wishlist || []).join('|');
    if (shelfFor.list !== all || shelfFor.games !== games || shelfFor.wish !== sk) shelfFor = { list: all, games, wish: sk, val: buildShelves(all) };
    shelves = shelfFor.val;
  }
  dlShelvesEl.hidden = !shelves.length;
  dlGridEl.hidden = shelves.length > 0;
  if (shelves.length) {
    dlTotalEl.textContent = sourceItems.length ? `${all.length}` : '';
    dlNone.hidden = true;
    dlMoreBtn.hidden = true;
    renderShelves(shelves);
    return;
  }
  dlShelvesEl.dataset.key = '';
  const shown = all.slice(0, dlLimit);
  dlTotalEl.textContent = sourceItems.length ? (all.length === sourceItems.length ? `${all.length}` : `${all.length} of ${sourceItems.length}`) : '';
  dlNone.hidden = all.length > 0;
  dlMoreBtn.hidden = all.length <= dlLimit;
  dlMoreBtn.textContent = `Show more (${all.length - dlLimit} left)`;

  // Progress ticks several times a second; if only the buttons changed, update them in place
  // instead of rebuilding every card (which would flicker covers and reset scrolling).
  const key = shown.map((i) => i.id).join(',');
  if (key === dlGridKey) {
    const cards = dlGridEl.children;
    shown.forEach((it, i) => {
      const old = cards[i] && cards[i].querySelector('.dl-big');
      if (old && old.dataset.sig !== sigFor(it)) old.replaceWith(bigButton(it));
    });
    return;
  }
  dlGridKey = key;

  dlGridEl.replaceChildren();
  shown.forEach((it) => dlGridEl.append(dlCard(it)));
}

window.launcher.onSourcesChanged(() => loadSourcesData()); // sources were re-read in the background
const dlSortEl = document.getElementById('dlSort');
if (![...dlSortEl.options].some((o) => o.value === dlSort)) dlSort = 'default';
dlSortEl.value = dlSort;
dlSortEl.addEventListener('change', () => {
  dlSort = dlSortEl.value;
  try { localStorage.setItem('zruxr.dlSort2', dlSort); } catch {}
  dlLimit = 24; dlGridKey = ''; renderDlGrid();
});
let dlSearchTimer = null;
dlSearch.addEventListener('input', () => {
  clearTimeout(dlSearchTimer);
  dlSearchTimer = setTimeout(() => { dlQuery = dlSearch.value; dlLimit = 24; dlGridKey = ''; renderDlGrid(); }, 120); // wait for a pause in typing
});
dlMoreBtn.addEventListener('click', () => { dlLimit += 24; dlGridKey = ''; renderDlGrid(); });
document.getElementById('dlHide').addEventListener('click', async () => {
  settings = await window.launcher.setSettings({ showDownloads: false });
  renderSettings();
  setTab('library');
  updateDownloads();
});
dlShowBtn.addEventListener('click', async () => {
  settings = await window.launcher.setSettings({ showDownloads: true });
  renderSettings();
  updateDownloads();
  setTab('downloads');
});

// ----- add / manage sources -----
function showSrcMsg(text, kind = 'error') {
  srcMsg.textContent = text || '';
  srcMsg.className = 'src-msg' + (kind === 'info' ? ' info' : '');
  srcMsg.hidden = !text;
}

function renderSourceList() {
  srcList.replaceChildren();
  for (const s of sourceList) {
    const row = make('div', 'src-row');
    const main = make('div', 'row-main');
    main.append(make('div', 'row-title', s.name || s.url));
    const sub = make('div', 'row-sub' + (s.error ? ' err' : ''));
    sub.textContent = s.error
      ? `${s.error}`
      : `${s.count} file${s.count === 1 ? '' : 's'}` + (s.skipped ? ` · ${s.skipped} unsupported link${s.skipped === 1 ? '' : 's'} skipped` : '');
    sub.title = s.url;
    main.append(sub);
    const actions = make('div', 'row-actions');
    actions.append(
      miniBtn('Refresh', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        b.textContent = 'Refreshing…';
        await window.launcher.sourcesRefresh(s.id).catch(() => {});
        dlGridKey = '';
        await loadSourcesData();
      }),
      miniBtn('Remove', async () => {
        await window.launcher.sourcesRemove(s.id);
        dlGridKey = '';
        await loadSourcesData();
      })
    );
    row.append(main, actions);
    srcList.append(row);
  }
}

// Shared by the file and paste buttons: show the result the same way the link box does.
async function finishAddSource(promise, btn, idleText) {
  btn.disabled = true;
  showSrcMsg('Reading the list…', 'info');
  try {
    const added = await promise;
    if (!added) { showSrcMsg(''); return; } // the file picker was cancelled
    showSrcMsg('');
    dlGridKey = '';
    dlSource = 'all';
    await loadSourcesData();
    sourceDialog.close();
    if (settings.showDownloads === false) { settings = await window.launcher.setSettings({ showDownloads: true }); renderSettings(); }
    updateDownloads();
    setTab('downloads');
    showToast(`Added ${added.name || 'list'}: ${added.count || 0} file${added.count === 1 ? '' : 's'} ready to download.`, 'info');
  } catch (err) {
    showSrcMsg(cleanIpcError(err));
  } finally {
    btn.disabled = false;
    btn.textContent = idleText;
  }
}
document.getElementById('srcFileBtn').addEventListener('click', (e) => finishAddSource(window.launcher.sourcesAddFile(), e.currentTarget, 'Choose a file'));
document.getElementById('srcPasteBtn').addEventListener('click', () => {
  const box = document.getElementById('srcPasteBox');
  box.hidden = !box.hidden;
  if (!box.hidden) document.getElementById('srcPasteText').focus();
});
document.getElementById('srcPasteAdd').addEventListener('click', (e) => {
  const text = document.getElementById('srcPasteText').value;
  const name = document.getElementById('srcPasteName').value;
  finishAddSource(window.launcher.sourcesAddText(text, name), e.currentTarget, 'Add pasted list').then(() => {
    if (!sourceDialog.open) { document.getElementById('srcPasteText').value = ''; document.getElementById('srcPasteName').value = ''; document.getElementById('srcPasteBox').hidden = true; }
  });
});

function openSourceDialog() {
  showSrcMsg('');
  srcUrl.value = '';
  renderSourceList();
  if (!sourceDialog.open) sourceDialog.showModal();
  srcUrl.focus();
}

srcForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = srcUrl.value.trim();
  if (!url) return;
  srcAddBtn.disabled = true;
  srcAddBtn.textContent = 'Reading…';
  showSrcMsg('Reading the source. Big folders can take a little while…', 'info');
  try {
    const added = await window.launcher.sourcesAdd(url);
    showSrcMsg('');
    dlGridKey = '';
    dlSource = 'all';
    await loadSourcesData();
    sourceDialog.close();
    if (settings.showDownloads === false) {
      settings = await window.launcher.setSettings({ showDownloads: true });
      renderSettings();
    }
    updateDownloads();
    setTab('downloads'); // take the user to the new Downloads tab
    showToast(`Added ${added.name || 'source'}: ${added.count} file${added.count === 1 ? '' : 's'} ready to download.`, 'info');
  } catch (err) {
    showSrcMsg(cleanIpcError(err));
  } finally {
    srcAddBtn.disabled = false;
    srcAddBtn.textContent = 'Add';
  }
});

document.getElementById('sourceBtn').addEventListener('click', openSourceDialog);
document.getElementById('emptySourceBtn').addEventListener('click', openSourceDialog);
document.getElementById('promoAdd').addEventListener('click', openSourceDialog);
const helpDialog = document.getElementById('helpDialog');
const openHelp = () => { if (!helpDialog.open) helpDialog.showModal(); };
document.getElementById('emptyHelpBtn').addEventListener('click', openHelp);
document.getElementById('promoHelp').addEventListener('click', openHelp);
document.getElementById('helpClose').addEventListener('click', () => helpDialog.close());
document.getElementById('helpDone').addEventListener('click', () => helpDialog.close());
document.getElementById('helpAdd').addEventListener('click', () => { helpDialog.close(); openSourceDialog(); });
document.getElementById('promoDismiss').addEventListener('click', async () => {
  settings = await window.launcher.setSettings({ promoDismissed: true });
  updateDownloads();
});
document.getElementById('dlManage').addEventListener('click', openSourceDialog);

// ---------- Download history ----------
const histDialog = document.getElementById('histDialog');
function renderHistory() {
  const list = document.getElementById('histList');
  const done = [...downloadList].reverse();
  document.getElementById('histSub').textContent = done.length ? `${done.length} download${done.length === 1 ? '' : 's'}, newest first.` : 'Nothing downloaded yet.';
  list.replaceChildren(...done.map((d) => {
    const row = make('div', 'src-row hist-row');
    const main = make('div', 'row-main');
    main.append(make('div', 'row-title', d.title || d.fileName || 'Download'));
    let host = '';
    try { host = new URL(d.url).hostname.replace(/^www\./, ''); } catch {}
    const state = d.status === 'done' ? 'Finished' : d.status === 'error' ? 'Failed' : d.status === 'paused' ? 'Paused' : d.status === 'extracting' ? 'Unpacking' : d.status === 'downloading' ? 'Downloading' : 'Waiting';
    const when = d.addedAt ? new Date(d.addedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
    const bits = [state, bytesText(d.total || d.received), host, when].filter(Boolean);
    const sub = make('div', 'row-sub' + (d.status === 'error' ? ' err' : ''), bits.join(' · '));
    if (d.status === 'error' && d.error) sub.title = d.error;
    main.append(sub);
    const actions = make('div', 'row-actions');
    if (d.status === 'error' || d.status === 'paused') actions.append(miniBtn(d.status === 'error' ? 'Retry' : 'Resume', () => window.launcher.downloadResume(d.id)));
    if (d.status === 'done' && d.filePath) actions.append(miniBtn('Show', () => window.launcher.downloadShow(d.id)));
    if (d.status !== 'downloading' && d.status !== 'extracting') actions.append(miniBtn('Remove', () => window.launcher.downloadRemove(d.id)));
    row.append(main, actions);
    return row;
  }));
}
document.getElementById('dlHistory').addEventListener('click', () => { renderHistory(); if (!histDialog.open) histDialog.showModal(); });
document.getElementById('histClose').addEventListener('click', () => histDialog.close());

document.getElementById('sourceClose').addEventListener('click', () => sourceDialog.close());

document.getElementById('pickDlDir').addEventListener('click', async () => {
  downloadDir = await window.launcher.downloadPickDir();
  renderSettings();
});

// A download that turns out to be a .torrent file: tell the person what to do with it, in a window.
const torrentDialog = document.getElementById('torrentDialog');
const torrentSeen = new Set();
let torrentId = null;
function maybeShowTorrent(prev, list) {
  for (const d of list) {
    if (!d.torrent || d.status !== 'done' || torrentSeen.has(d.id)) continue;
    torrentSeen.add(d.id);
    const before = prev.find((x) => x.id === d.id);
    if (!before || before.status === 'done') continue; // already finished before this session: don't pop up again
    torrentId = d.id;
    document.getElementById('torrentName').textContent = d.title || d.fileName;
    if (!torrentDialog.open) torrentDialog.showModal();
    return;
  }
}
document.getElementById('torrentClose').addEventListener('click', () => torrentDialog.close());
document.getElementById('torrentOpen').addEventListener('click', async () => {
  const err = await window.launcher.openTorrent(torrentId);
  if (err) showToast('Could not open it. Install a torrent app like qBittorrent first, then try again.'); else torrentDialog.close();
});
document.getElementById('torrentGet').addEventListener('click', () => window.launcher.getTorrentApp());

window.launcher.onDownloads((list) => {
  const prevList = downloadList;
  downloadList = list;
  if (typeof histDialog !== 'undefined' && histDialog.open) renderHistory();
  if (extId && !list.some((d) => d.id === extId && d.status === 'waiting')) { extId = null; if (extDialog.open) extDialog.close(); }
  maybeShowTorrent(prevList, list);
  if (list.some((d) => d.status === 'done' && prevList.some((x) => x.id === d.id && x.status !== 'done'))) playSound('done');
  if (typeof paintHero === 'function' && typeof games !== 'undefined') paintHero(games, tab === 'favorites');
  updateInstallOverlays();
  updateDownloads(); // refreshes the tab count, and the cards/strip when the Downloads tab is open
});
window.launcher.downloadDir().then((d) => { downloadDir = d; if (tab === 'settings') renderSettings(); }).catch(() => {});
loadSourcesData();

boot();


// ---------- Auto-update ----------
const updateBar = document.getElementById('updateBar');
const updateNowBtn = document.getElementById('updateNow');
let updateDismissed = false;
let updateState = null;
let updateAnnounced = ''; // version whose "new version" message was already dismissed
function showUpdate(u) {
  updateState = u;
  renderUpdateSetting();
  updPopup(u);
  // A new version was found: say so straight away (not only once it has finished downloading).
  if (!u || (u.status !== 'downloading' && u.status !== 'ready') || !u.version) {
    updateBar.hidden = true;
    return;
  }
  if (updateDismissed && updateAnnounced === u.version) { updateBar.hidden = true; return; }
  if (updateAnnounced !== u.version) { updateDismissed = false; updateAnnounced = u.version; }
  const ready = u.status === 'ready';
  document.getElementById('updateText').textContent = ready
    ? `Zruxr ${u.version} is ready to install.`
    : `New version available: Zruxr ${u.version}. Downloading… ${u.percent || 0}%`;
  updateNowBtn.hidden = !ready;
  updateBar.hidden = updateDismissed;
}
// ----- the big "new version" pop-up -----
// Shown once when a version is found and once more when it is ready to install. "Later" leaves the small bar.
const updDialog = document.getElementById('updDialog');
const updSeen = new Set(); // "version:stage" pop-ups that were already shown
let updRetry = null;
function buildUpdTape() {
  const tape = document.getElementById('updTape');
  if (tape.childElementCount) return;
  ['NEW VERSION / UPDATE / NEW VERSION / UPDATE / ', 'UPDATE / NEW VERSION / UPDATE / NEW VERSION / '].forEach((t, i) => {
    const row = make('div', 'upd-row' + (i ? ' rev' : ''));
    row.append(make('span', '', t.repeat(4)), make('span', '', t.repeat(4)));
    tape.append(row);
  });
}
function buildUpdDigits(version) {
  const box = document.getElementById('updDigits');
  if (box.dataset.ver === version) return;
  box.dataset.ver = version;
  box.replaceChildren();
  let n = 0;
  for (const ch of String(version).replace(/[^0-9.]/g, '')) {
    if (ch === '.') { box.append(make('span', 'ud-dot', '.')); continue; }
    const col = make('span', 'ud-col');
    for (let k = 0; k < 20; k++) col.append(make('span', '', String(k % 10)));
    col.style.setProperty('--n', String(Number(ch) + 10));
    const cell = make('span', 'ud-cell');
    cell.style.setProperty('--d', `${n++ * 0.18}s`);
    cell.append(col);
    box.append(cell);
  }
}
function paintUpd(u) {
  const ready = u.status === 'ready';
  const pct = ready ? 100 : Math.max(0, Math.min(100, Math.round(u.percent || 0)));
  document.getElementById('updKicker').textContent = ready ? 'Ready to go' : 'New version found';
  document.getElementById('updLine').textContent = ready ? 'Downloaded. One restart and you are on it.' : 'Zruxr just got an update. Grabbing it now.';
  document.getElementById('updFill').style.width = pct + '%';
  document.getElementById('updMeter').classList.toggle('done', ready);
  document.getElementById('updStatus').textContent = ready ? 'Zruxr closes and opens again by itself. Your games and settings stay put.' : `Downloading… ${pct}%`;
  document.getElementById('updGo').hidden = !ready;
  if (ready && updDialog.open) document.getElementById('updGo').focus();
}
function updPopup(u) {
  if (!u || !u.version || (u.status !== 'downloading' && u.status !== 'ready')) return;
  if (updDialog.classList.contains('mode-done')) return; // the "you were updated" pop-up is open
  const key = `${u.version}:${u.status}`;
  if (updDialog.open) { updSeen.add(key); paintUpd(u); return; }
  if (updSeen.has(key)) return;
  // wait for the start-up animation and any other pop-up (welcome, what's new) to finish
  if (!document.body.classList.contains('ready') || document.querySelector('dialog[open]')) {
    clearTimeout(updRetry);
    updRetry = setTimeout(() => updPopup(updateState), 2500);
    return;
  }
  updSeen.add(key);
  buildUpdTape();
  buildUpdDigits(u.version);
  paintUpd(u);
  const go = document.getElementById('updGo');
  go.disabled = false; go.textContent = 'Restart & update';
  updDialog.classList.remove('go');
  updDialog.showModal();
  void updDialog.offsetWidth;
  updDialog.classList.add('go'); // starts the animation
}
function showUpdated(version, items) {
  buildUpdTape();
  buildUpdDigits(version);
  updDialog.classList.add('mode-done');
  document.getElementById('updDone').hidden = false;
  document.getElementById('updKicker').textContent = 'Updated';
  document.getElementById('updLine').textContent = items.length ? `You are on Zruxr ${version}. Here is what is new.` : `You are on Zruxr ${version}, the latest version.`;
  const ul = document.getElementById('updList');
  ul.replaceChildren(...items.map((t) => make('li', '', t)));
  ul.hidden = !items.length;
  updDialog.classList.remove('go');
  updDialog.showModal();
  void updDialog.offsetWidth;
  updDialog.classList.add('go');
  document.getElementById('updDone').focus();
}
document.getElementById('updDone').addEventListener('click', () => updDialog.close());
updDialog.addEventListener('close', () => { updDialog.classList.remove('mode-done'); document.getElementById('updDone').hidden = true; });
document.getElementById('updLater').addEventListener('click', () => updDialog.close());
document.getElementById('updGo').addEventListener('click', (e) => {
  e.currentTarget.disabled = true;
  e.currentTarget.textContent = 'Restarting…';
  window.launcher.installUpdate();
});
function renderUpdateSetting() {
  const desc = document.getElementById('updateDesc');
  const btn = document.getElementById('checkUpdate');
  if (!desc || !btn) return;
  const u = updateState || { status: 'unsupported' };
  const now = appInfo.version ? `Zruxr ${appInfo.version}. ` : '';
  const text = {
    unsupported: `${now}Updates install automatically in the installed app (not the portable version or npm start).`,
    idle: `${now}Checks for updates on start and every few hours.`,
    checking: `${now}Checking for updates…`,
    current: `${now}You are on the latest version.`,
    downloading: `${now}New version ${u.version || ''} found. Downloading… ${u.percent || 0}%`,
    ready: `${now}Version ${u.version || ''} is ready. It installs when you close Zruxr.`,
    error: `${now}Could not check for updates${u.error ? `: ${u.error}` : '.'}`,
  }[u.status] || now;
  desc.textContent = text;
  desc.classList.toggle('warn', u.status === 'error');
  btn.disabled = !['idle', 'current', 'error'].includes(u.status);
  btn.hidden = u.status === 'unsupported';
}
document.getElementById('checkUpdate').addEventListener('click', async () => {
  try { showUpdate(await window.launcher.checkUpdate()); } catch {}
});
updateNowBtn.addEventListener('click', () => window.launcher.installUpdate());
document.getElementById('updateLater').addEventListener('click', () => {
  updateDismissed = true; // it still installs by itself the next time Zruxr closes
  updateBar.hidden = true;
});



// ---------- Friends ----------
// Friends on older versions may still send names like "Ironbound Free Download [v1.2 + DLC]". Show the clean title.
const JUNK_NAME = /free[\s._-]*(pc[\s._-]*)?(game[\s._-]*)?downloads?|downloads?[\s._-]*free|\brepack\b|[\[(][^\])]*(\bv\d|build|repack|multi\d*|dlc|update|crack|fitgirl|dodi|elamigos|goldberg|steam|gog|free)[^\])]*[\])]/i;
function niceName(name) {
  const s = String(name || '');
  if (!JUNK_NAME.test(s)) return s;
  const c = s.replace(/free[\s._-]*(pc[\s._-]*)?(game[\s._-]*)?downloads?|downloads?[\s._-]*free/gi, ' ')
    .replace(/[\[(\{].*?[\])\}]/g, ' ').replace(/\brepack\b/gi, ' ').replace(/[_]+/g, ' ')
    .replace(/(?<=[a-z0-9])\.(?=[a-z0-9])/gi, ' ').replace(/\s+(v|ver|version)\.?\s?\d.*$/i, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s\-:]+|[\s\-:]+$/g, '');
  return c.length >= 2 ? c : s;
}
function tidyFriendData(d) {
  if (d && Array.isArray(d.friends)) for (const f of d.friends) { if (f.playing) f.playing = niceName(f.playing); if (f.last_game) f.last_game = niceName(f.last_game); }
  return d;
}
let friendsData = null; // { me, friends, incoming, outgoing }
let friendsTimer = null;
const friendsEl = {
  signedOut: document.getElementById('friendsSignedOut'),
  setup: document.getElementById('friendsSetup'),
  main: document.getElementById('friendsMain'),
  sub: document.getElementById('friendsSub'),
  list: document.getElementById('friendList'),
  reqs: document.getElementById('friendReqs'),
  empty: document.getElementById('friendsEmpty'),
  head: document.getElementById('friendsHead'),
  msg: document.getElementById('friendMsg'),
  count: document.getElementById('friendsCount'),
};

function ago(iso) {
  const t = Date.parse(iso);
  if (!t) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString();
}
const friendHours = (sec) => (sec >= 3600 ? `${(sec / 3600).toFixed(sec >= 36000 ? 0 : 1)} h played` : sec >= 60 ? `${Math.round(sec / 60)} min played` : '');

function friendsMsg(text, ok = false) {
  friendsEl.msg.hidden = !text;
  friendsEl.msg.textContent = text || '';
  friendsEl.msg.classList.toggle('ok', ok);
}

// Pulls the latest lists. Shows sign-in or "not set up" instead when that's the situation.
async function loadFriends() {
  if (!account.email) {
    friendsData = null;
    friendsEl.signedOut.hidden = false; friendsEl.setup.hidden = true; friendsEl.main.hidden = true;
    friendsEl.sub.textContent = 'See what your friends are playing';
    setFriendsBadge(0);
    return;
  }
  const res = await window.launcher.friendsOverview();
  if (!res.ok) {
    friendsEl.signedOut.hidden = res.code !== 'signed_out';
    friendsEl.setup.hidden = res.code !== 'not_set_up';
    friendsEl.main.hidden = true;
    if (res.code !== 'not_set_up' && res.code !== 'signed_out') { friendsEl.main.hidden = !friendsData; friendsMsg(res.error); }
    return;
  }
  friendsData = tidyFriendData(res.data);
  friendPulse(res.data);
  friendsEl.signedOut.hidden = true; friendsEl.setup.hidden = true; friendsEl.main.hidden = false;
  renderFriends();
}

function setFriendsBadge(n) {
  friendsEl.count.textContent = String(n);
  friendsEl.count.hidden = n === 0;
}

const AVATAR_COLORS = ['#6d8cff', '#a78bfa', '#f472b6', '#f87171', '#fb923c', '#facc15', '#4ade80', '#2dd4bf'];
// A friend's picture arrives from the server, so only a small jpeg/png data URL is ever used.
function safeAvatarUrl(v) {
  return typeof v === 'string' && v.length <= 40000 && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null;
}
function paintFriendAv(el, name, color, avatar) {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) { el.style.background = `${color}33`; el.style.borderColor = color; }
  else { el.style.background = ''; el.style.borderColor = ''; }
  const img = safeAvatarUrl(avatar);
  el.classList.toggle('has-img', !!img);
  if (img) { el.textContent = ''; el.style.backgroundImage = `url("${img}")`; }
  else el.textContent = (name[0] || '?').toUpperCase();
}
const ownsGame = (name) => games.find((g) => g.name.toLowerCase() === String(name).toLowerCase());
const runningGame = () => games.find((g) => g.running);

// The small ⋯ menu on a friend row. Only one is open at a time; Escape or a click elsewhere closes it.
function closeFriendMenus(except) {
  for (const m of document.querySelectorAll('.fr-menu')) {
    if (m === except) continue;
    m.hidden = true;
    const t = m.parentElement && m.parentElement.querySelector('.fr-more');
    if (t) t.setAttribute('aria-expanded', 'false');
  }
}
document.addEventListener('click', (e) => { if (!e.target.closest('.fr-more-wrap')) closeFriendMenus(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = document.querySelector('.fr-menu:not([hidden])');
  if (!open) return;
  const t = open.parentElement.querySelector('.fr-more');
  closeFriendMenus();
  if (t) t.focus();
});

function friendPresence(f) {
  if (f.playing) return 'on';
  if (f.status === 'busy') return 'busy';
  if (f.status === 'offline') return 'off';
  return '';
}

function friendRow(f) {
  const row = make('div', 'friend fr-row' + (f.playing ? ' is-playing' : ''));
  const av = make('div', 'friend-av fr-av');
  paintFriendAv(av, f.username, f.avatar_color, f.avatar);
  const pres = friendPresence(f);
  if (pres) av.classList.add(pres);
  av.title = 'View profile';
  av.addEventListener('click', () => openProfile(f));
  const info = make('div', 'friend-info');
  const top = make('div', 'fr-nameline');
  const nameBtn = make('button', 'friend-name link-name', f.username);
  nameBtn.type = 'button';
  nameBtn.title = 'View profile';
  nameBtn.addEventListener('click', () => openProfile(f));
  top.append(nameBtn);
  if (f.status === 'busy') top.append(make('span', 'fr-tag busy', 'Busy'));
  else if (f.status === 'offline') top.append(make('span', 'fr-tag', 'Offline'));
  info.append(top);
  let status;
  if (f.playing) {
    status = make('div', 'friend-status playing', `Playing ${f.playing}`);
  } else if (f.last_game) status = make('div', 'friend-status', `Last played ${f.last_game}${f.last_played ? ' · ' + ago(f.last_played) : ''}`);
  else status = make('div', 'friend-status', 'Activity hidden or nothing played yet');
  info.append(status);
  if (f.total_seconds) info.append(make('div', 'friend-hours', friendHours(f.total_seconds)));

  const acts = make('div', 'row-actions');
  const unread = Number(f.unread) || 0;
  const msgBtn = miniBtn('Message', () => openChat(f), unread > 0);
  if (unread > 0) msgBtn.append(make('span', 'unread-dot', String(Math.min(99, unread))));
  const profBtn = miniBtn('Profile', () => openProfile(f));

  const wrap = make('div', 'fr-more-wrap');
  const more = make('button', 'btn sm fr-more', '⋯');
  more.type = 'button';
  more.title = `More for ${f.username}`;
  more.setAttribute('aria-label', `More for ${f.username}`);
  more.setAttribute('aria-haspopup', 'menu');
  more.setAttribute('aria-expanded', 'false');
  const menu = make('div', 'fr-menu');
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  const item = (label, danger, fn) => {
    const b = make('button', 'fr-item' + (danger ? ' danger' : ''), label);
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.addEventListener('click', () => { closeFriendMenus(); fn(); });
    return b;
  };
  menu.append(
    item('Invite to a game', false, () => {
      const g = runningGame();
      if (!g) return openProfile(f, true); // not playing anything: pick a game first
      inviteFriend(f, g.name);
    }),
    item('Block', true, async () => {
      if (!confirm(`Block ${f.username}?\n\nThey are removed from your friends and can't find or add you.`)) return;
      const r = await window.launcher.friendsBlock(f.id);
      if (!r.ok) return showToast(r.error);
      loadFriends();
    }),
    item('Remove friend', true, async () => {
      if (!confirm(`Remove ${f.username} from your friends?`)) return;
      const r = await window.launcher.friendsRemove(f.id);
      if (!r.ok) return showToast(r.error);
      loadFriends();
    })
  );
  more.addEventListener('click', () => {
    const opening = menu.hidden;
    closeFriendMenus(menu);
    menu.hidden = !opening;
    more.setAttribute('aria-expanded', String(opening));
    if (opening) menu.querySelector('.fr-item').focus();
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...menu.querySelectorAll('.fr-item')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  });
  wrap.append(more, menu);
  acts.append(msgBtn, profBtn, wrap);
  row.append(av, info, acts);
  return row;
}

async function inviteFriend(f, gameName) {
  const r = await window.launcher.friendsInvite(f.id, gameName);
  if (!r.ok) return showToast(r.error);
  const msg = { sent: `Invited ${f.username} to ${gameName}.`, rate_limited: 'Too many invites. Try again later.', not_friends: "Couldn't send that invite." }[r.data] || 'Done.';
  showToast(msg, r.data === 'sent' ? 'info' : 'error');
}

function reqRow(r, text, acts) {
  const row = make('div', 'friend');
  const av = make('div', 'friend-av fr-av plain');
  paintFriendAv(av, r.username || r.from || '?');
  const info = make('div', 'friend-info');
  info.append(make('div', 'friend-name', r.username || r.from), make('div', 'friend-status', text));
  const a = make('div', 'row-actions');
  a.append(...acts);
  row.append(av, info, a);
  return row;
}

function paintMeAv() {
  const d = friendsData;
  if (!d || !d.me) return;
  const el = document.getElementById('meAv');
  paintFriendAv(el, d.me.username, d.me.avatar_color, d.me.avatar);
  if (!safeAvatarUrl(d.me.avatar) && profileAvatar.file) { // not uploaded yet: show the local picture
    el.classList.add('has-img');
    el.textContent = '';
    el.style.backgroundImage = `url("${coverUrl(profileAvatar.file)}")`;
  }
  el.title = 'Change your picture';
}
document.getElementById('meAv').addEventListener('click', () => openCardEditor());
document.getElementById('editCard').addEventListener('click', () => openCardEditor());

// ---------- Profile cards ----------
const BANNERS = ['dusk', 'ember', 'ocean', 'forest', 'rose', 'mono', 'aurora', 'sunset', 'dev'];
let amDev = false; // set by the server; only the project owner can flag an account
const ACCENTS = ['#7aa2ff', '#ff7ad9', '#ffb347', '#5fd38d', '#ff6b6b', '#b48cff', '#4dd0e1', '#f1c453'];
const pickBanner = (b, dev = false) => (BANNERS.includes(b) && (b !== 'dev' || dev) ? b : 'dusk');
const pickAccent = (c) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : ACCENTS[0]);
const achById = (id) => allAchievements().find((a) => a.id === id);

// Builds the card shown in the editor and on a friend's profile. Everything is set as text.
function buildCard(box, who, card) {
  const c = card || {};
  const dev = who.dev === true;
  box.className = 'pcard banner-' + pickBanner(c.banner, dev) + (dev ? ' is-dev' : '');
  box.style.setProperty('--pc', pickAccent(c.accent));
  box.replaceChildren();
  const top = make('div', 'pc-top');
  const av = make('div', 'friend-av big pc-av');
  paintFriendAv(av, who.username, who.color, who.avatar);
  if (who.localAvatar) { av.classList.add('has-img'); av.textContent = ''; av.style.backgroundImage = `url("${coverUrl(who.localAvatar)}")`; }
  const id = make('div', 'pc-id');
  const nameRow = make('div', 'pc-name', who.username || 'You');
  if (dev) nameRow.appendChild(make('span', 'pc-dev', 'Developer'));
  id.append(nameRow);
  if (c.bio) id.append(make('div', 'pc-bio', String(c.bio).slice(0, 140)));
  top.append(av, id);
  box.appendChild(top);
  const show = (Array.isArray(c.showcase) ? c.showcase : []).filter((x) => typeof x === 'string' && x).slice(0, 3).map(niceName);
  if (show.length) {
    const row = make('div', 'pc-show');
    for (const n of show) row.appendChild(make('span', 'pc-game', n.slice(0, 60)));
    box.append(make('div', 'pc-h', 'Showcase'), row);
  }
  const badges = (Array.isArray(c.badges) ? c.badges : []).map(achById).filter(Boolean).slice(0, 3);
  if (badges.length || dev) {
    const row = make('div', 'pc-badges');
    if (dev) { const d = make('span', 'pc-badge dev', 'Made Zruxr'); d.title = 'This person built Zruxr'; row.appendChild(d); }
    for (const a of badges) { const b = make('span', `pc-badge ${a.tier}`, a.name); b.title = a.desc; row.appendChild(b); }
    box.append(make('div', 'pc-h', 'Badges'), row);
  }
}

const cardDialog = document.getElementById('cardDialog');
let cardDraft = null;
function cardWho() {
  const me = (friendsData && friendsData.me) || {};
  // The preview uses the picture on this PC, which is what will be sent when you save.
  return { username: me.username || 'You', color: me.avatar_color, avatar: null, localAvatar: profileAvatar.file || null, dev: amDev };
}
function paintCardEditor() {
  buildCard(document.getElementById('cardPreview'), cardWho(), cardDraft);
  document.getElementById('cardCount').textContent = `${(cardDraft.bio || '').length} / 140`;
  document.querySelectorAll('#cardBanners .swatch').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === cardDraft.banner)));
  document.querySelectorAll('#cardAccents .swatch').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === cardDraft.accent)));
  document.querySelectorAll('#cardBadges .badge-opt').forEach((b) => {
    const on = cardDraft.badges.includes(b.dataset.id);
    b.setAttribute('aria-pressed', String(on));
    b.disabled = !on && cardDraft.badges.length >= 3;
  });
}
async function openCardEditor() {
  if (!friendsData || !friendsData.me) return showToast('Sign in to Friends first.', 'info');
  try { amDev = (await window.launcher.profileIsDev()) === true; } catch { amDev = false; }
  const saved = settings.profile || {};
  cardDraft = { bio: saved.bio || '', banner: pickBanner(saved.banner, amDev), accent: pickAccent(saved.accent), showcase: [...(saved.showcase || []).map(niceName)].slice(0, 3), badges: [...(saved.badges || [])].filter((id) => achById(id) && achById(id).done).slice(0, 3) };
  document.getElementById('cardBio').value = cardDraft.bio;
  const bn = document.getElementById('cardBanners'); bn.replaceChildren();
  for (const b of BANNERS.filter((x) => x !== 'dev' || amDev)) { const s = make('button', 'swatch banner-' + b); s.type = 'button'; s.dataset.v = b; s.setAttribute('aria-label', b); s.addEventListener('click', () => { cardDraft.banner = b; paintCardEditor(); }); bn.appendChild(s); }
  const ac = document.getElementById('cardAccents'); ac.replaceChildren();
  for (const c of ACCENTS) { const s = make('button', 'swatch round'); s.type = 'button'; s.dataset.v = c; s.style.setProperty('background', c); s.setAttribute('aria-label', c); s.addEventListener('click', () => { cardDraft.accent = c; paintCardEditor(); }); ac.appendChild(s); }
  const sh = document.getElementById('cardShow'); sh.replaceChildren();
  const names = [...games].sort((a, b) => (b.playTimeSeconds || 0) - (a.playTimeSeconds || 0)).map((g) => g.name);
  for (let i = 0; i < 3; i++) {
    const sel = make('select'); sel.setAttribute('aria-label', `Showcase game ${i + 1}`);
    const none = make('option', '', 'None'); none.value = ''; sel.appendChild(none);
    for (const n of names) { const o = make('option', '', n); o.value = n; sel.appendChild(o); }
    sel.value = cardDraft.showcase[i] && names.includes(cardDraft.showcase[i]) ? cardDraft.showcase[i] : '';
    sel.addEventListener('change', () => { cardDraft.showcase = [...sh.querySelectorAll('select')].map((s) => s.value).filter(Boolean); paintCardEditor(); });
    sh.appendChild(sel);
  }
  cardDraft.showcase = [...sh.querySelectorAll('select')].map((s) => s.value).filter(Boolean);
  const bd = document.getElementById('cardBadges'); bd.replaceChildren();
  const earned = allAchievements().filter((a) => a.done);
  if (!earned.length) bd.appendChild(make('p', 'card-none', 'Nothing unlocked yet. Play some games and your achievements show up here.'));
  for (const a of earned) {
    const b = make('button', `badge-opt ${a.tier}`, a.name); b.type = 'button'; b.dataset.id = a.id; b.title = a.desc;
    b.addEventListener('click', () => { const i = cardDraft.badges.indexOf(a.id); if (i >= 0) cardDraft.badges.splice(i, 1); else if (cardDraft.badges.length < 3) cardDraft.badges.push(a.id); paintCardEditor(); });
    bd.appendChild(b);
  }
  document.getElementById('cardMsg').hidden = true;
  paintCardEditor();
  if (!cardDialog.open) cardDialog.showModal();
}
document.getElementById('cardBio').addEventListener('input', (e) => { cardDraft.bio = e.target.value.slice(0, 140); paintCardEditor(); });
document.getElementById('cardClose').addEventListener('click', () => cardDialog.close());
document.getElementById('cardPic').addEventListener('click', async () => { await changeAvatar(); paintCardEditor(); });
document.getElementById('cardPicRemove').addEventListener('click', async () => {
  const res = await window.launcher.removeAvatar();
  if (res && res.ok) { profileAvatar.file = null; paintAvatar(); paintMeAv(); }
  paintCardEditor();
});
document.getElementById('cardSave').addEventListener('click', async (e) => {
  const btn = e.currentTarget, msg = document.getElementById('cardMsg');
  btn.disabled = true;
  try {
    const r = await window.launcher.saveProfileCard(cardDraft);
    settings = await window.launcher.getSettings();
    if (r && r.ok) { showToast('Profile saved.', 'info'); cardDialog.close(); }
    else if (r && r.code === 'not_set_up') { msg.textContent = 'Saved on this PC. Friends will see it once docs/friends-setup-all.sql has been run on the server.'; msg.className = 'src-msg info'; msg.hidden = false; }
    else { msg.textContent = 'Saved on this PC, but it could not be sent to your friends right now. It will be sent later.'; msg.className = 'src-msg info'; msg.hidden = false; }
  } catch { msg.textContent = 'Could not save your profile.'; msg.className = 'src-msg'; msg.hidden = false; }
  finally { btn.disabled = false; }
});

const unreadTotal = (d) => ((d && d.friends) || []).reduce((n, f) => n + (Number(f.unread) || 0), 0);

// ----- Friends sections: Friends / Messages / Activity / Requests / Privacy -----
const FR_TABS = ['friends', 'messages', 'activity', 'requests', 'privacy'];
let frTab = 'friends';
try { const t = localStorage.getItem('zr-fr-tab'); if (FR_TABS.includes(t)) frTab = t; } catch { /* storage can be blocked: start on Friends */ }
let friendFilter = '';
let inbox = { state: 'idle', rows: [] }; // idle | ok | off | error

const frPanel = (n) => document.getElementById('frPanel' + n[0].toUpperCase() + n.slice(1));
function setFrTab(name, focus = false) {
  if (!FR_TABS.includes(name)) name = 'friends';
  frTab = name;
  try { localStorage.setItem('zr-fr-tab', name); } catch { /* not important */ }
  for (const b of document.querySelectorAll('#frTabs [role="tab"]')) {
    const on = b.dataset.fr === name;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  }
  for (const n of FR_TABS) frPanel(n).hidden = n !== name;
  closeFriendMenus();
  if (name === 'messages') { renderInbox(); loadInbox(); }
}
document.getElementById('frTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[role="tab"]');
  if (b) setFrTab(b.dataset.fr);
});
document.getElementById('frTabs').addEventListener('keydown', (e) => {
  const i = FR_TABS.indexOf(frTab);
  const to = { ArrowRight: (i + 1) % FR_TABS.length, ArrowLeft: (i + FR_TABS.length - 1) % FR_TABS.length, Home: 0, End: FR_TABS.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  setFrTab(FR_TABS[to], true);
});
document.getElementById('friendSearch').addEventListener('input', (e) => { friendFilter = e.target.value; renderFriendList(); });

function frBadge(id, n) {
  const el = document.getElementById(id);
  el.textContent = n > 99 ? '99+' : String(n);
  el.hidden = !(n > 0);
}

function frGroup(label) { return make('div', 'fr-group', label); }

function renderFriendList() {
  const d = friendsData;
  if (!d) return;
  const all = d.friends || [];
  const q = friendFilter.trim().toLowerCase();
  const shown = q ? all.filter((f) => f.username.toLowerCase().includes(q) || String(f.playing || f.last_game || '').toLowerCase().includes(q)) : all;
  friendsEl.empty.hidden = all.length > 0;
  document.getElementById('friendsNoMatch').hidden = !(all.length && !shown.length);
  friendsEl.head.textContent = all.length ? (q ? `${shown.length} of ${all.length} friends` : `Friends · ${all.length}`) : 'Friends';
  // Playing now first; everyone else by what they played last, then name.
  const playing = shown.filter((f) => f.playing);
  const rest = shown.filter((f) => !f.playing).sort((a, b) => (Date.parse(b.last_played) || 0) - (Date.parse(a.last_played) || 0) || a.username.localeCompare(b.username));
  const nodes = [];
  if (playing.length) { nodes.push(frGroup(`Playing now · ${playing.length}`)); nodes.push(...playing.map(friendRow)); }
  if (rest.length) { if (playing.length) nodes.push(frGroup(`Everyone else · ${rest.length}`)); nodes.push(...rest.map(friendRow)); }
  friendsEl.list.replaceChildren(...nodes);
}

// Messages: the last message with each friend. Needs friends-setup-all.sql (setup 8); without it we fall back to unread chats only.
async function loadInbox() {
  if (!friendsData) return;
  const r = await window.launcher.friendsInbox();
  if (r.ok && Array.isArray(r.data)) inbox = { state: 'ok', rows: r.data };
  else if (r.code === 'not_set_up') inbox = { state: 'off', rows: [] };
  else inbox = { state: 'error', rows: [], error: r.error };
  if (frTab === 'messages') renderInbox();
}
function inboxRow(f, r) {
  const row = make('button', 'friend fr-inbox-row' + (r.unread > 0 ? ' unread' : ''));
  row.type = 'button';
  const av = make('div', 'friend-av fr-av');
  paintFriendAv(av, f.username, f.avatar_color, f.avatar);
  const pres = friendPresence(f);
  if (pres) av.classList.add(pres);
  const info = make('div', 'friend-info');
  info.append(make('div', 'friend-name', f.username));
  const preview = r.body ? (r.mine ? 'You: ' : '') + String(r.body) : r.unread > 0 ? `${r.unread} new message${r.unread === 1 ? '' : 's'}` : 'No messages yet. Say hi.';
  info.append(make('div', 'friend-status fr-preview', preview));
  const meta = make('div', 'fr-meta');
  if (r.at) meta.append(make('time', 'fr-time', ago(r.at)));
  if (r.unread > 0) meta.append(make('span', 'fr-count', String(Math.min(99, r.unread))));
  row.append(av, info, meta);
  row.addEventListener('click', () => openChat(f));
  return row;
}
function renderInbox() {
  const d = friendsData;
  const list = document.getElementById('inboxList'), empty = document.getElementById('inboxEmpty');
  if (!d) return;
  let rows = [];
  if (inbox.state === 'ok') {
    rows = inbox.rows.map((r) => ({ f: friendById(r.id), r: { body: r.body, at: r.at, mine: r.mine === true, unread: Number(r.unread) || 0 } })).filter((x) => x.f);
  } else {
    rows = d.friends.filter((f) => (Number(f.unread) || 0) > 0).map((f) => ({ f, r: { body: '', at: null, mine: false, unread: Number(f.unread) } }));
  }
  list.replaceChildren(...rows.map((x) => inboxRow(x.f, x.r)));
  let text = '';
  if (!d.friends.length) text = 'Add a friend first, then you can message them here.';
  else if (inbox.state === 'off') text = rows.length ? 'Only chats with new messages show until the server is upgraded: run friends-setup-all.sql in Supabase.' : 'No new messages. To see all your chats here, run friends-setup-all.sql in Supabase.';
  else if (inbox.state === 'error') text = rows.length ? '' : (inbox.error || "Couldn't load your messages.");
  else if (inbox.state === 'idle') text = rows.length ? '' : 'Loading...';
  else if (!rows.length) text = 'No conversations yet. Open a friend and press Message.';
  empty.textContent = text;
  empty.hidden = !text;
}

// Activity: who is playing and what people played lately, taken from the list we already have.
function renderActivity() {
  const d = friendsData;
  const list = document.getElementById('activityList'), empty = document.getElementById('activityEmpty');
  if (!d) return;
  const now = d.friends.filter((f) => f.playing);
  const recent = d.friends
    .filter((f) => !f.playing && f.last_game && f.last_played && Date.now() - Date.parse(f.last_played) < 14 * 86400000)
    .sort((a, b) => Date.parse(b.last_played) - Date.parse(a.last_played));
  const mk = (f, verb, game, sub) => {
    const row = make('div', 'friend fr-act');
    const av = make('div', 'friend-av fr-av');
    paintFriendAv(av, f.username, f.avatar_color, f.avatar);
    const pres = friendPresence(f);
    if (pres) av.classList.add(pres);
    av.title = 'View profile';
    av.addEventListener('click', () => openProfile(f));
    const info = make('div', 'friend-info');
    const line = make('div', 'fr-act-line');
    const nameBtn = make('button', 'friend-name link-name', f.username);
    nameBtn.type = 'button';
    nameBtn.addEventListener('click', () => openProfile(f));
    line.append(nameBtn, make('span', 'fr-act-verb', ` ${verb} `), make('b', 'fr-act-game', game));
    const subEl = make('div', 'friend-status', sub);
    const own = ownsGame(game);
    if (own) subEl.append(make('span', 'fr-own', 'You have it'));
    info.append(line, subEl);
    const acts = make('div', 'row-actions');
    acts.append(miniBtn('Message', () => openChat(f)));
    row.append(av, info, acts);
    return row;
  };
  const nodes = [];
  if (now.length) { nodes.push(frGroup(`Playing now · ${now.length}`)); nodes.push(...now.map((f) => mk(f, 'is playing', f.playing, f.total_seconds ? friendHours(f.total_seconds) : 'Playing right now'))); }
  if (recent.length) {
    nodes.push(frGroup('Recently played'));
    nodes.push(...recent.map((f) => mk(f, 'played', f.last_game, `${ago(f.last_played)}${f.total_seconds ? ' · ' + friendHours(f.total_seconds) : ''}`)));
  }
  list.replaceChildren(...nodes);
  empty.hidden = nodes.length > 0;
}

function renderFriends() {
  const d = friendsData;
  const inc = d.incoming || [], outg = d.outgoing || [], inv = d.invites || [], blk = d.blocked || [];
  friendsEl.sub.textContent = `Signed in as ${d.me.username}`;
  const playing = d.friends.filter((f) => f.playing).length;

  // hero: picture, name, counts, status, colour
  const st = d.me.status || 'online';
  paintMeAv();
  document.getElementById('meName').textContent = d.me.username;
  const chips = [make('span', 'fr-chip', `${d.friends.length} friend${d.friends.length === 1 ? '' : 's'}`)];
  if (playing) chips.push(make('span', 'fr-chip live', `${playing} playing now`));
  const unread = unreadTotal(d);
  if (unread) chips.push(make('span', 'fr-chip hot', `${unread} new message${unread === 1 ? '' : 's'}`));
  document.getElementById('frChips').replaceChildren(...chips);
  document.querySelectorAll('#statusSeg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.status === st)));
  document.querySelectorAll('#colorRow .color-dot').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === d.me.avatar_color)));

  renderFriendList();
  renderActivity();

  // invites
  const invEl = document.getElementById('friendInvites');
  invEl.replaceChildren();
  invEl.hidden = !inv.length;
  if (inv.length) {
    invEl.append(make('h3', 'friend-h', `Game invites · ${inv.length}`));
    for (const i of inv) {
      const mine = ownsGame(i.game);
      const acts = [];
      if (mine && !mine.running) acts.push(miniBtn('Play', async () => { handleLaunchResult(await window.launcher.launch(mine.id)); }, true));
      acts.push(miniBtn('Dismiss', async () => { await window.launcher.friendsDismissInvite(i.id); loadFriends(); }));
      invEl.append(reqRow(i, `invited you to ${i.game}${mine ? ' · you have it' : ''} · ${ago(i.at)}`, acts));
    }
  }

  friendsEl.reqs.replaceChildren();
  friendsEl.reqs.hidden = !(inc.length || outg.length);
  if (!friendsEl.reqs.hidden) {
    friendsEl.reqs.append(make('h3', 'friend-h', `Requests · ${inc.length + outg.length}`));
    for (const r of inc) {
      friendsEl.reqs.append(reqRow(r, 'wants to be your friend', [
        miniBtn('Accept', async () => { const x = await window.launcher.friendsRespond(r.id, true); x.ok ? loadFriends() : showToast(x.error); }, true),
        miniBtn('Decline', async () => { const x = await window.launcher.friendsRespond(r.id, false); x.ok ? loadFriends() : showToast(x.error); }),
        miniBtn('Block', async () => { const x = await window.launcher.friendsBlock(r.id); x.ok ? loadFriends() : showToast(x.error); }),
      ]));
    }
    for (const r of outg) {
      friendsEl.reqs.append(reqRow(r, 'request sent, waiting for them', [
        miniBtn('Cancel', async () => { const x = await window.launcher.friendsRemove(r.id); x.ok ? loadFriends() : showToast(x.error); }),
      ]));
    }
  }

  const blkEl = document.getElementById('friendBlocked');
  blkEl.replaceChildren();
  blkEl.hidden = !blk.length;
  if (blk.length) {
    blkEl.append(make('h3', 'friend-h', `Blocked · ${blk.length}`));
    for (const b of blk) {
      blkEl.append(reqRow(b, "can't see or add you", [
        miniBtn('Unblock', async () => { const x = await window.launcher.friendsUnblock(b.user_id); x.ok ? loadFriends() : showToast(x.error); }),
      ]));
    }
  }
  document.getElementById('reqEmpty').hidden = !!(inc.length || outg.length || inv.length || blk.length);

  // tab badges + the badge on the side menu
  frBadge('frnFriends', d.friends.length);
  frBadge('frnMessages', unread);
  frBadge('frnActivity', playing);
  frBadge('frnRequests', inc.length + inv.length);
  setFriendsBadge(inc.length + inv.length + unread);
  document.getElementById('optShowActivity').checked = d.me.show_activity !== false;
  document.getElementById('optAllowReq').checked = d.me.allow_requests !== false;
  document.getElementById('optNotify').checked = settings.notifyFriends !== false;
  document.getElementById('optPreview').checked = settings.notifyPreview !== false;
  renderFriendsPlaying();
  setFrTab(frTab); // shows the right panel; on Messages this also refreshes the list
}

// ----- status + colour -----
const colorRow = document.getElementById('colorRow');
for (const c of AVATAR_COLORS) {
  const b = make('button', 'color-dot');
  b.type = 'button';
  b.dataset.color = c;
  b.style.background = c;
  b.setAttribute('aria-label', `Colour ${c}`);
  b.setAttribute('aria-pressed', 'false');
  colorRow.append(b);
}
async function saveMe(patch) {
  const r = await window.launcher.friendsStatus(patch);
  if (!r.ok) showToast(r.code === 'not_set_up' ? 'Run docs/friends-setup-all.sql on the server first.' : r.error);
  loadFriends();
}
document.getElementById('statusSeg').addEventListener('click', (e) => { const b = e.target.closest('button[data-status]'); if (b) saveMe({ status: b.dataset.status }); });
colorRow.addEventListener('click', (e) => { const b = e.target.closest('.color-dot'); if (b) saveMe({ color: b.dataset.color }); });
document.getElementById('optNotify').addEventListener('change', (e) => saveSettings({ notifyFriends: e.target.checked }));
document.getElementById('optPreview').addEventListener('change', (e) => saveSettings({ notifyPreview: e.target.checked }));

// ----- "Friends are playing" row on the Library page -----
function renderFriendsPlaying() {
  const box = document.getElementById('friendsPlaying');
  const list = ((friendsData && friendsData.friends) || []).filter((f) => f.playing);
  box.hidden = !(tab === 'library' && list.length);
  if (box.hidden) return;
  document.getElementById('fpRow').replaceChildren(...list.map((f) => {
    const chip = make('button', 'fp-chip');
    chip.type = 'button';
    const av = make('div', 'friend-av');
    paintFriendAv(av, f.username, f.avatar_color, f.avatar);
    const t = make('div');
    const own = ownsGame(f.playing);
    t.append(make('b', '', f.username));
    const sm = make('small', '', f.playing);
    if (own) { const o = make('span', 'own', ' · you have it'); sm.append(o); }
    t.append(sm);
    chip.append(av, t);
    chip.addEventListener('click', () => setTab('friends'));
    return chip;
  }));
}


// ----- chat -----
const chatDialog = document.getElementById('chatDialog');
const chatList = document.getElementById('chatList');
const chatInput = document.getElementById('chatInput');
const chatCount = document.getElementById('chatCount');
const chatJump = document.getElementById('chatJump');
let chatFriend = null, chatTimer = null, chatSig = '';
let chatPending = [];       // messages you sent that the server hasn't confirmed yet (or that failed)
let chatNewIds = null;      // ids that were unread when the chat was opened, for the "New messages" line
let chatMsgs = [];
const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayLabel = (iso) => {
  const d = new Date(iso), t = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  const y = new Date(t); y.setDate(t.getDate() - 1);
  if (same(d, t)) return 'Today';
  if (same(d, y)) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
};

function drawChat(msgs) {
  chatMsgs = msgs;
  if (chatNewIds === null) chatNewIds = new Set(msgs.filter((m) => m.new === true).map((m) => m.id));
  const sig = msgs.map((m) => m.id + (m.read ? 'r' : '')).join(',') + '|' + chatPending.map((p) => p.key + p.state).join(',');
  if (sig === chatSig) return;
  const first = chatSig === '';
  const nearBottom = chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 80;
  const hadCount = chatList.querySelectorAll('.chat-msg').length;
  chatSig = sig;
  const nodes = [];
  let day = '', dividerDone = false;
  let lastMine = -1;
  msgs.forEach((m, i) => { if (m.mine) lastMine = i; });
  msgs.forEach((m, i) => {
    const dl = dayLabel(m.at);
    const dk = new Date(m.at).toDateString();
    if (dk !== day) { day = dk; nodes.push(make('div', 'chat-day', dl)); }
    if (!dividerDone && chatNewIds.has(m.id)) { dividerDone = true; nodes.push(make('div', 'chat-new', 'New messages')); }
    const b = make('div', 'chat-msg ' + (m.mine ? 'mine' : 'theirs'));
    const t = make('time', 'chat-time', timeOf(m.at));
    t.title = new Date(m.at).toLocaleString();
    b.append(make('span', 'chat-body', String(m.body)), t);
    nodes.push(b);
    // "Seen" only under your latest message, like a normal chat. Older servers don't send `read`, so say nothing then.
    if (m.mine && i === lastMine && m.read !== undefined) {
      nodes.push(make('div', 'chat-state' + (m.read ? ' seen' : ''), m.read ? `Seen ${timeOf(m.read)}` : 'Sent'));
    }
  });
  for (const pm of chatPending) {
    const b = make('div', 'chat-msg mine pending' + (pm.state === 'failed' ? ' failed' : ''));
    b.append(make('span', 'chat-body', pm.body));
    nodes.push(b);
    if (pm.state === 'failed') {
      const row = make('div', 'chat-state fail', 'Not sent. ');
      const retry = make('button', 'chat-retry', 'Try again');
      retry.type = 'button';
      retry.addEventListener('click', () => sendChat(pm.body, pm));
      const drop = make('button', 'chat-retry', 'Delete');
      drop.type = 'button';
      drop.addEventListener('click', () => { chatPending = chatPending.filter((x) => x !== pm); chatSig = ''; drawChat(chatMsgs); });
      row.append(retry, document.createTextNode(' · '), drop);
      nodes.push(row);
    } else nodes.push(make('div', 'chat-state', 'Sending...'));
  }
  if (!nodes.length) nodes.push(make('p', 'chat-empty', `Say hi to ${chatFriend ? chatFriend.username : 'them'}.`));
  chatList.replaceChildren(...nodes);
  const grew = chatList.querySelectorAll('.chat-msg').length > hadCount;
  if (first || nearBottom || chatPending.length) { chatList.scrollTop = chatList.scrollHeight; chatJump.hidden = true; }
  else if (grew) chatJump.hidden = false; // you are reading older messages and a new one came in
}

async function loadChat() {
  const f = chatFriend;
  if (!f || !chatDialog.open) return;
  const r = await window.launcher.friendsMessages(f.id);
  if (chatFriend !== f || !chatDialog.open) return;
  const hint = document.getElementById('chatHint');
  if (!r.ok) {
    hint.hidden = false;
    hint.textContent = r.code === 'not_set_up' ? 'Messages need the server upgrade: run docs/friends-setup-all.sql in Supabase.' : (r.error || "Couldn't load messages.");
    return;
  }
  hint.hidden = true;
  drawChat(Array.isArray(r.data) ? r.data : []);
  if (f.unread) { f.unread = 0; if (friendsData) { renderFriends(); } }
}

function openChat(f) {
  chatFriend = f;
  chatSig = '';
  chatPending = [];
  chatNewIds = null;
  chatMsgs = [];
  chatJump.hidden = true;
  chatList.replaceChildren();
  paintFriendAv(document.getElementById('chatAv'), f.username, f.avatar_color, f.avatar);
  document.getElementById('chatName').textContent = f.username;
  document.getElementById('chatSub').textContent = f.playing ? `Playing ${f.playing}` : f.status === 'busy' ? 'Busy' : f.status === 'offline' ? 'Offline' : 'Online';
  document.getElementById('chatHint').hidden = true;
  chatInput.value = '';
  chatCount.hidden = true;
  if (!chatDialog.open) chatDialog.showModal();
  chatInput.focus();
  loadChat();
  clearInterval(chatTimer);
  chatTimer = setInterval(() => { if (!document.hidden) loadChat(); }, 4000);
}
chatDialog.addEventListener('close', () => {
  clearInterval(chatTimer); chatTimer = null; chatFriend = null;
  if (tab === 'friends' && frTab === 'messages') loadInbox(); // your own last message shows up in the list
});
document.getElementById('chatClose').addEventListener('click', () => chatDialog.close());
async function sendChat(text, again) {
  const f = chatFriend;
  if (!text || !f) return;
  let pm = again;
  if (pm) pm.state = 'sending';
  else { pm = { key: Math.random().toString(36).slice(2), body: text, state: 'sending' }; chatPending.push(pm); }
  chatSig = ''; drawChat(chatMsgs);
  let r;
  try { r = await window.launcher.friendsSend(f.id, text); } catch { r = { ok: false, error: "Couldn't reach the server." }; }
  if (chatFriend !== f) return;
  if (r.ok && r.data === 'sent') {
    chatPending = chatPending.filter((x) => x !== pm);
    chatSig = ''; await loadChat(); chatList.scrollTop = chatList.scrollHeight;
    return;
  }
  const why = !r.ok ? (r.code === 'not_set_up' ? 'Run docs/friends-setup-all.sql on the server to send messages.' : r.error)
    : { rate_limited: 'Slow down a little. Try again in a minute.', not_friends: "You're not friends with them any more.", empty: 'Write something first.' }[r.data] || "Couldn't send that.";
  if (r.ok && (r.data === 'not_friends' || r.data === 'empty')) chatPending = chatPending.filter((x) => x !== pm); // retrying can't fix these
  else pm.state = 'failed';
  chatSig = ''; drawChat(chatMsgs);
  showToast(why, 'error');
}
document.getElementById('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text || !chatFriend) return;
  chatInput.value = '';
  chatCount.hidden = true;
  chatInput.focus();
  sendChat(text);
});
chatInput.addEventListener('input', () => {
  const left = 500 - chatInput.value.length;
  chatCount.hidden = left > 80;
  chatCount.textContent = String(left);
  chatCount.classList.toggle('low', left <= 20);
});
chatJump.addEventListener('click', () => { chatList.scrollTop = chatList.scrollHeight; chatJump.hidden = true; });
chatList.addEventListener('scroll', () => { if (chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 40) chatJump.hidden = true; }, { passive: true });

// ----- profile card + compare games -----
const profileDialog = document.getElementById('profileDialog');
document.getElementById('profileClose').addEventListener('click', () => profileDialog.close());
let profileFriend = null;
const hrs = (s) => (s >= 3600 ? `${(s / 3600).toFixed(s >= 36000 ? 0 : 1)} h` : s >= 60 ? `${Math.round(s / 60)} min` : '0 h');

async function openProfile(f, focusInvite = false) {
  profileFriend = f;
  document.getElementById('profCard').hidden = true;
  document.querySelector('#profileDialog .prof-head').hidden = false;
  paintFriendAv(document.getElementById('profAv'), f.username, f.avatar_color, f.avatar);
  document.getElementById('profName').textContent = f.username;
  document.getElementById('profSub').textContent = '';
  document.getElementById('profBody').hidden = true;
  document.getElementById('profHidden').hidden = true;
  const sel = document.getElementById('profGame');
  sel.replaceChildren(...games.map((g) => { const o = make('option', '', g.name); o.value = g.name; return o; }));
  const run = runningGame();
  if (run) sel.value = run.name;
  document.getElementById('profInvite').disabled = !games.length;
  if (!profileDialog.open) profileDialog.showModal();
  if (focusInvite) sel.focus();

  const r = await window.launcher.friendsProfile(f.id);
  if (!profileDialog.open || profileFriend !== f) return;
  if (!r.ok || !r.data) {
    document.getElementById('profSub').textContent = r.code === 'not_set_up' ? 'Run docs/friends-setup-all.sql on the server to see profiles.' : (r.error || "Couldn't load this profile.");
    return;
  }
  const p = r.data;
  paintFriendAv(document.getElementById('profAv'), p.username, p.avatar_color, p.avatar || f.avatar);
  const cardBox = document.getElementById('profCard');
  const theirCard = p.card && typeof p.card === 'object' ? p.card : (p.dev === true ? {} : null);
  cardBox.hidden = !theirCard && p.dev !== true;
  if (theirCard) buildCard(cardBox, { username: p.username, color: p.avatar_color, avatar: p.avatar || f.avatar, dev: p.dev === true }, theirCard);
  document.querySelector('#profileDialog .prof-head').hidden = !!theirCard; // the card already shows the name and picture
  document.getElementById('profSub').textContent = `Friends since ${new Date(p.since).toLocaleDateString()}${p.total_seconds ? ' · ' + hrs(p.total_seconds) + ' played in total' : ''}`;
  if (!p.shared) { document.getElementById('profHidden').hidden = false; return; }
  document.getElementById('profBody').hidden = false;
  const theirs = (p.library || []).filter((x) => x && x.n).map((x) => ({ ...x, n: niceName(x.n) }));
  const top = [...theirs].sort((a, b) => b.s - a.s).filter((x) => x.s > 0).slice(0, 3);
  const topEl = document.getElementById('profTop');
  topEl.replaceChildren(...(top.length ? top.map((x) => { const li = make('li'); li.append(make('span', '', x.n), make('span', '', hrs(x.s))); return li; }) : [make('li', '', 'Nothing played yet')]));
  const mine = new Map(games.map((g) => [g.name.toLowerCase(), g]));
  const both = theirs.filter((x) => mine.has(x.n.toLowerCase())).map((x) => ({ name: x.n, you: mine.get(x.n.toLowerCase()).playTimeSeconds || 0, them: x.s })).sort((a, b) => (b.you + b.them) - (a.you + a.them));
  document.getElementById('profCompareSum').textContent = both.length
    ? `You both have ${both.length} game${both.length === 1 ? '' : 's'}.`
    : "You don't share any games yet.";
  const rows = [Object.assign(make('div', 'cmp-row head'), {})];
  rows[0].append(make('span', '', 'Game'), make('span', '', 'You'), make('span', '', p.username.slice(0, 8)));
  for (const g of both) {
    const row = make('div', 'cmp-row');
    const y = make('span', g.you > g.them ? 'more' : '', hrs(g.you));
    const t = make('span', g.them > g.you ? 'more' : '', hrs(g.them));
    row.append(make('span', '', g.name), y, t);
    rows.push(row);
  }
  document.getElementById('profCompare').replaceChildren(...(both.length ? rows : []));
}
document.getElementById('profInvite').addEventListener('click', async () => {
  const name = document.getElementById('profGame').value;
  if (profileFriend && name) { await inviteFriend(profileFriend, name); }
});

// ----- Game won't start: checks -----
const diagDialog = document.getElementById('diagDialog');
document.getElementById('diagClose').addEventListener('click', () => diagDialog.close());
function openDiag(id) {
  const withPath = games.filter((g) => g.path || true);
  if (!withPath.length) return showToast('Add a game first.', 'info');
  document.getElementById('diagGame').replaceChildren(...withPath.map((g) => { const o = make('option', '', g.name); o.value = g.id; return o; }));
  if (id) document.getElementById('diagGame').value = id;
  document.getElementById('diagList').replaceChildren();
  if (!diagDialog.open) diagDialog.showModal();
  if (id) runDiag();
}
async function runDiag() {
  const id = document.getElementById('diagGame').value;
  const btn = document.getElementById('diagRun');
  const list = document.getElementById('diagList');
  btn.disabled = true;
  btn.textContent = 'Checking…';
  list.replaceChildren(make('li', 'diag-item', 'Checking…'));
  const res = await window.launcher.diagnoseGame(id);
  btn.disabled = false;
  btn.textContent = 'Check again';
  if (!res.ok) return list.replaceChildren(make('li', 'diag-item bad', res.error || "Couldn't check that game."));
  list.replaceChildren(...res.checks.map((c) => {
    const li = make('li', `diag-item ${c.level}`);
    li.append(make('span', 'diag-dot'));
    const box = make('div');
    box.append(make('strong', '', c.title));
    if (c.fix) box.append(make('p', '', c.fix));
    if (c.action === 'security') box.append(miniBtn('Open Windows Security', () => window.launcher.openSecurity()));
    else if (c.action === 'vcredist') box.append(miniBtn('Get Visual C++', () => window.launcher.diagLink('vcredist'), true));
    else if (c.action === 'directx') box.append(miniBtn('Get DirectX', () => window.launcher.diagLink('directx'), true));
    li.append(box);
    return li;
  }));
  if (res.checks.every((c) => c.level === 'ok' || c.level === 'info')) {
    list.append(Object.assign(make('li', 'diag-item', 'Nothing obvious is wrong. If it still fails, try a different .exe (Edit) or reinstall the game.')));
  }
}
document.getElementById('diagRun').addEventListener('click', runDiag);
document.getElementById('diagGame').addEventListener('change', () => document.getElementById('diagList').replaceChildren());
document.getElementById('libCheck').addEventListener('click', () => openDiag(null));
document.getElementById('launchHelpCheck').addEventListener('click', () => { launchHelp.hidden = true; openDiag(launchHelpId); });


// ---------- Friend popups ----------
// Live cards when a friend comes online or starts a game, one catch-up card for what they played while you
// were away, and a "really into" card when a friend has put in a lot of time. The catch-up compares against
// a small snapshot kept in this window's storage (names and total seconds only).
const PULSE_KEY = 'zr-friend-snap';
const pulseEl = document.getElementById('pulse');
let pulsePrev = null; // username -> { s: status, p: playing }
let pulseDigestDone = false;
const popsOn = () => settings.friendPopups !== false && !(friendsData && friendsData.me && friendsData.me.status === 'busy');

function readSnap() { try { const v = JSON.parse(localStorage.getItem(PULSE_KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } }
function writeSnap(d) {
  try {
    const f = {};
    for (const x of (d.friends || []).slice(0, 200)) f[x.username] = { t: Number(x.total_seconds) || 0, g: String(x.last_game || '').slice(0, 80) };
    localStorage.setItem(PULSE_KEY, JSON.stringify({ at: Date.now(), f }));
  } catch {}
}
const pulseTime = (sec) => { const m = Math.round(sec / 60); return m < 60 ? `${Math.max(m, 1)}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`; };

function pulseCard(kind, who, build) {
  while (pulseEl.querySelectorAll('.pulse-card').length >= 3) dropPulse(pulseEl.querySelector('.pulse-card'));
  const card = make('div', `pulse-card ${kind}`);
  const av = make('div', 'friend-av');
  paintFriendAv(av, who.username, who.avatar_color, who.avatar);
  if (who.dot) av.classList.add(who.dot);
  const body = make('div', 'pulse-body');
  build(body, card);
  const x = make('button', 'pulse-x', '×');
  x.type = 'button'; x.setAttribute('aria-label', 'Dismiss');
  x.addEventListener('click', () => dropPulse(card));
  const bar = make('div', 'pulse-bar');
  card.append(av, body, x, bar);
  pulseEl.append(card);
  if (who.stay) return card;
  bar.style.setProperty('animation-duration', '7s');
  let timer = setTimeout(() => dropPulse(card), 7000);
  card.addEventListener('mouseenter', () => { clearTimeout(timer); bar.style.animationPlayState = 'paused'; });
  card.addEventListener('mouseleave', () => { bar.style.animationPlayState = 'running'; timer = setTimeout(() => dropPulse(card), 2500); });
  return card;
}
function dropPulse(card) {
  if (!card || card.classList.contains('out')) return;
  card.classList.add('out');
  setTimeout(() => card.remove(), 260);
}
const pulseLine = (body, name, text, extra) => {
  const t = make('div', 'pulse-title');
  const n = make('b', '', name);
  t.append(n, document.createTextNode(' ' + text));
  body.append(t);
  if (extra) body.append(extra);
};
function pulseOwnedChip(game) {
  const own = game && ownsGame(game);
  if (!own) return null;
  const chip = make('div', 'pulse-chip', 'You own this');
  return chip;
}

function friendPulse(d) {
  if (!d || !Array.isArray(d.friends)) return;
  const list = d.friends;
  const now = {};
  for (const f of list) now[f.username] = { s: f.status || 'offline', p: f.playing || '' };
  const first = pulsePrev === null;
  const on = settings.friendPopups !== false && !(d.me && d.me.status === 'busy');

  if (first && on && !pulseDigestDone) {
    pulseDigestDone = true;
    const snap = readSnap();
    if (snap && snap.f && Date.now() - (snap.at || 0) > 20 * 60 * 1000) {
      const rows = list.map((f) => {
        const old = snap.f[f.username];
        const delta = old ? (Number(f.total_seconds) || 0) - old.t : 0;
        return { f, delta };
      }).filter((x) => x.delta >= 600).sort((a, b) => b.delta - a.delta);
      if (rows.length) showDigest(rows);
    }
  }
  if (!first && on) {
    for (const f of list) {
      const was = pulsePrev[f.username];
      const status = f.status || 'offline';
      if (!was) continue;
      if (f.playing && was.p !== f.playing) {
        const g = f.playing;
        pulseCard('play', { ...f, dot: 'on' }, (body) => pulseLine(body, f.username, `started playing ${g}`, pulseOwnedChip(g)));
      } else if (was.s === 'offline' && status !== 'offline' && !f.playing) {
        pulseCard('online', { ...f, dot: 'on' }, (body) => pulseLine(body, f.username, 'is online'));
      }
    }
  }
  pulsePrev = now;
  writeSnap(d);
}

function showDigest(rows) {
  const top = rows[0];
  const hooked = rows.find((x) => x.delta >= 3 * 3600 && x.f.last_game);
  const who = { ...top.f, stay: true };
  pulseCard('digest', who, (body, card) => {
    const h = make('div', 'pulse-title');
    h.append(make('b', '', 'While you were away'));
    body.append(h);
    const ul = make('div', 'pulse-rows');
    for (const x of rows.slice(0, 4)) {
      const r = make('div', 'pulse-row');
      const mini = make('div', 'friend-av mini');
      paintFriendAv(mini, x.f.username, x.f.avatar_color, x.f.avatar);
      const txt = make('div', 'pulse-rowtxt');
      txt.append(make('b', '', x.f.username), document.createTextNode(` played ${pulseTime(x.delta)}`));
      r.append(mini, txt);
      if (x.f.last_game) r.append(make('span', 'pulse-game', x.f.last_game));
      ul.append(r);
    }
    if (rows.length > 4) ul.append(make('div', 'pulse-more', `+${rows.length - 4} more`));
    body.append(ul);
    const row = make('div', 'pulse-actions');
    const open = make('button', 'pulse-btn', 'Open Friends');
    open.type = 'button';
    open.addEventListener('click', () => { dropPulse(card); setTab('friends'); });
    row.append(open);
    body.append(row);
  });
  if (hooked) {
    setTimeout(() => {
      if (!popsOn()) return;
      const g = hooked.f.last_game;
      pulseCard('love', hooked.f, (body, card) => {
        pulseLine(body, hooked.f.username, `is really into ${g}`, make('div', 'pulse-sub', `${pulseTime(hooked.delta)} played since you were last here`));
        const own = ownsGame(g);
        if (own) {
          const row = make('div', 'pulse-actions');
          const b = make('button', 'pulse-btn', 'You have it, jump in');
          b.type = 'button';
          b.addEventListener('click', () => { dropPulse(card); setTab('library'); });
          row.append(b); body.append(row);
        } else body.append(make('div', 'pulse-chip dim', 'Not in your library yet'));
      });
    }, 900);
  }
}

// ----- live updates from the main process (polls every minute) -----
window.launcher.onFriendsUpdate((d) => {
  friendsData = tidyFriendData(d);
  friendPulse(d);
  checkAchievementToasts();
  setFriendsBadge(((d.incoming || []).length) + ((d.invites || []).length) + unreadTotal(d));
  if (tab === 'friends') renderFriends(); else renderFriendsPlaying();
});
window.launcher.onOpenTab((t) => { if (t === 'friends') setTab('friends'); });

// A new message: a card with what they wrote (when the server can say), and a Reply button that opens the chat.
const friendById = (id) => friendsData && (friendsData.friends || []).find((f) => f.id === id);
window.launcher.onFriendMessage((m) => {
  if (!m || !popsOn()) return;
  if (chatDialog.open && chatFriend && chatFriend.id === m.id) return; // already reading it
  const f = friendById(m.id) || { username: m.username };
  pulseCard('msg', { ...f, dot: 'on' }, (body, card) => {
    pulseLine(body, m.username, m.count > 1 ? `sent ${m.count} messages` : 'sent you a message');
    if (m.body && settings.notifyPreview !== false) body.append(make('div', 'pulse-quote', m.body));
    const row = make('div', 'pulse-actions');
    const b = make('button', 'pulse-btn', 'Reply');
    b.type = 'button';
    b.addEventListener('click', () => { dropPulse(card); if (friendById(m.id)) openChat(friendById(m.id)); else setTab('friends'); });
    row.append(b); body.append(row);
  });
});
window.launcher.onOpenChat((id) => {
  setTab('friends');
  const f = friendById(id);
  if (f) openChat(f);
});

async function refreshFriendsQuiet() {
  if (!account.email) return;
  const res = await window.launcher.friendsOverview();
  if (res.ok) {
    friendsData = tidyFriendData(res.data);
    friendPulse(res.data);
    setFriendsBadge(((res.data.incoming || []).length) + ((res.data.invites || []).length) + unreadTotal(res.data));
    renderFriendsPlaying();
  }
}

function openFriendsTab() {
  friendsMsg('');
  loadFriends();
  clearInterval(friendsTimer);
  friendsTimer = setInterval(() => { if (tab !== 'friends' || document.hidden) return; loadFriends(); }, 30000);
}

const FRIEND_ADD_TEXT = {
  sent: ['Request sent. It stays under Requests until they accept.', true],
  accepted: ['You are now friends!', true],
  already_friends: ['You are already friends.', false],
  already_sent: ['You already sent them a request.', false],
  self: ["That's you.", false],
  not_found: ["Couldn't find that username, or they aren't taking requests.", false],
  rate_limited: ['Too many requests. Try again later.', false],
  you_blocked: ['You blocked that person. Unblock them below first.', false],
};
document.getElementById('friendAddForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('friendUser');
  const name = input.value.trim();
  if (!name) return friendsMsg('Type their username first.');
  const btn = document.getElementById('friendAddBtn');
  btn.disabled = true;
  const res = await window.launcher.friendsAdd(name);
  btn.disabled = false;
  if (!res.ok) return friendsMsg(res.error);
  const [text, ok] = FRIEND_ADD_TEXT[res.data] || ['Done.', true];
  friendsMsg(text, ok);
  if (ok) input.value = '';
  loadFriends();
});

async function savePrivacy() {
  const res = await window.launcher.friendsPrivacy({
    showActivity: document.getElementById('optShowActivity').checked,
    allowRequests: document.getElementById('optAllowReq').checked,
  });
  if (!res.ok) { showToast(res.error); loadFriends(); }
}
document.getElementById('optShowActivity').addEventListener('change', savePrivacy);
document.getElementById('optAllowReq').addEventListener('change', savePrivacy);
document.getElementById('friendsSignIn').addEventListener('click', () => setAccountOpen(true));

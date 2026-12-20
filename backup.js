'use strict';
// Backup and restore of the library, play history, collections and the main settings.
// A backup is one plain JSON file. Nothing private goes in it (no account, tokens, friends or secret links),
// and covers are left out because they are found again automatically.

const SETTING_KEYS = ['cardSize', 'sort', 'theme', 'startupAnimation', 'splashTrail', 'showDiscover', 'showDownloads', 'closeToTray', 'notifyFriends', 'simpleHost', 'sounds'];
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0);
const isoOrNull = (v) => { const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : null; };

function cleanDaily(d) {
  const out = {};
  if (d && typeof d === 'object') for (const [k, v] of Object.entries(d).slice(0, 400)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && num(v)) out[k] = num(v);
  return out;
}
function cleanSessions(s) {
  if (!Array.isArray(s)) return [];
  return s.map((x) => ({ at: isoOrNull(x && x.at), seconds: num(x && x.seconds) })).filter((x) => x.at && x.seconds).slice(-30);
}
function cleanGame(g) {
  if (!g || typeof g !== 'object') return null;
  const name = clean(g.name, 200);
  const id = clean(g.id, 80);
  if (!name || !id) return null;
  return {
    id, name,
    path: typeof g.path === 'string' ? g.path.slice(0, 600) : '',
    favorite: !!g.favorite,
    playTimeSeconds: num(g.playTimeSeconds),
    lastPlayed: isoOrNull(g.lastPlayed),
    addedAt: isoOrNull(g.addedAt) || new Date().toISOString(),
    daily: cleanDaily(g.daily),
    sessions: cleanSessions(g.sessions),
    ...(clean(g.launchArgs, 400) ? { launchArgs: clean(g.launchArgs, 400) } : {}),
  };
}
function cleanCollections(list) {
  if (!Array.isArray(list)) return [];
  const used = new Set();
  const out = [];
  for (const c of list.slice(0, 30)) {
    if (!c || typeof c !== 'object') continue;
    const name = clean(c.name, 30);
    let id = clean(c.id, 40) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (!name || !id || used.has(id)) continue;
    used.add(id);
    out.push({ id, name, games: Array.isArray(c.games) ? [...new Set(c.games.map((x) => clean(x, 80)).filter(Boolean))].slice(0, 2000) : [] });
  }
  return out;
}

function build({ games, settings, version }) {
  const s = {};
  for (const k of SETTING_KEYS) if (settings && settings[k] !== undefined) s[k] = settings[k];
  return {
    app: 'zruxr-backup', format: 1, version: String(version || ''), exportedAt: new Date().toISOString(),
    games: (games || []).map(cleanGame).filter(Boolean),
    collections: cleanCollections(settings && settings.collections),
    settings: s,
  };
}

function parse(text) {
  let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (!d || d.app !== 'zruxr-backup' || !Array.isArray(d.games)) return null;
  const settings = {};
  const src = d.settings && typeof d.settings === 'object' ? d.settings : {};
  for (const k of SETTING_KEYS) if (src[k] !== undefined) settings[k] = src[k];
  return { games: d.games.slice(0, 5000).map(cleanGame).filter(Boolean), collections: cleanCollections(d.collections), settings };
}

// Adds what is missing and keeps the bigger of each number, so restoring never throws away newer play time.
function merge(existing, incoming, exists = () => true) {
  const out = existing.map((g) => ({ ...g }));
  const byId = new Map(out.map((g) => [g.id, g]));
  const byPath = new Map(out.filter((g) => g.path).map((g) => [g.path.toLowerCase(), g]));
  let added = 0, updated = 0;
  for (const g of incoming) {
    const cur = byId.get(g.id) || (g.path && byPath.get(g.path.toLowerCase()));
    if (!cur) {
      const path = g.path && exists(g.path) ? g.path : '';
      const n = { ...g, path, cover: null, coverSource: null };
      out.push(n); byId.set(n.id, n); added++;
      continue;
    }
    cur.favorite = !!(cur.favorite || g.favorite);
    cur.playTimeSeconds = Math.max(num(cur.playTimeSeconds), g.playTimeSeconds);
    if (g.lastPlayed && (!cur.lastPlayed || g.lastPlayed > cur.lastPlayed)) cur.lastPlayed = g.lastPlayed;
    const daily = { ...(cur.daily || {}) };
    for (const [k, v] of Object.entries(g.daily)) daily[k] = Math.max(daily[k] || 0, v);
    cur.daily = daily;
    const seen = new Set((cur.sessions || []).map((s) => s.at));
    cur.sessions = [...(cur.sessions || []), ...g.sessions.filter((s) => !seen.has(s.at))].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(-30);
    updated++;
  }
  return { games: out, added, updated };
}

// Collections: union by id, keeping a game in any list it was in.
function mergeCollections(existing, incoming) {
  const out = (existing || []).map((c) => ({ ...c, games: [...c.games] }));
  for (const c of incoming) {
    const cur = out.find((x) => x.id === c.id);
    if (cur) cur.games = [...new Set([...cur.games, ...c.games])];
    else if (out.length < 30) out.push({ ...c });
  }
  return out;
}

module.exports = { build, parse, merge, mergeCollections, cleanCollections, SETTING_KEYS };

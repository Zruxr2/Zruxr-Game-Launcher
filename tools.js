'use strict';
// The Tools section. The list is a JSON file you host yourself. The app only knows the address of that file
// (tools-config.json, kept out of git), so no tool names or links are in the app or on GitHub, and you can
// change the list any time without a new release. tools.json is an optional local fallback. See docs/TOOLS.md.

const fs = require('fs');

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'tool';

// Turns the contents of tools.json into a safe list. Bad entries are skipped, never thrown.
function parseTools(text) {
  let data;
  try { data = JSON.parse(text); } catch { return []; }
  const list = Array.isArray(data) ? data : Array.isArray(data && data.tools) ? data.tools : [];
  const out = [];
  const used = new Set();
  for (const t of list.slice(0, 200)) {
    if (!t || typeof t !== 'object') continue;
    const name = clean(t.name, 60);
    const url = clean(t.url, 2000);
    if (!name || !/^https:\/\/[^\s/]+\.[^\s/]+/i.test(url)) continue; // needs a name and a real https link
    let id = slug(t.id || name), n = 2;
    while (used.has(id)) id = slug(t.id || name) + '-' + n++;
    used.add(id);
    out.push({
      id, name, url,
      description: clean(t.description, 220),
      category: clean(t.category, 24),
      size: clean(t.size, 16),
      version: clean(t.version, 16),
    });
  }
  return out;
}

function loadTools(file) {
  try { return parseTools(fs.readFileSync(file, 'utf8')); } catch { return []; }
}

// What the window is allowed to see: everything except the link itself.
const publicTool = ({ url, ...rest }) => rest;

// Pastebin, GitHub and gist "view" pages are turned into their plain-text address, so people can paste
// the link they see in the browser.
function normalizeSourceUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return ''; }
  if (u.protocol !== 'https:') return '';
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  if (host === 'pastebin.com' && parts.length === 1) return `https://pastebin.com/raw/${parts[0]}`;
  if (host === 'gist.github.com' && parts.length >= 2 && !parts.includes('raw')) return `https://gist.github.com/${parts[0]}/${parts[1]}/raw`;
  if (host === 'github.com' && parts[2] === 'blob') return `https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/${parts.slice(3).join('/')}`;
  return u.toString();
}

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

// Gets the list: the hosted file (remembered for 5 minutes, else the copy saved on this PC from the last
// good fetch, else the local tools.json) plus any sources the person added themselves (sourcesFile).
function createStore({ fetchText, configFile, localFile, cacheFile, sourcesFile, now = Date.now, ttl = 5 * 60 * 1000 }) {
  let mem = null, at = 0;
  const readUrl = () => {
    try {
      const u = String(JSON.parse(fs.readFileSync(configFile, 'utf8')).url || '').trim();
      return /^https:\/\/[^\s/]+\.[^\s/]+/i.test(u) ? u : '';
    } catch { return ''; }
  };
  const loadSources = () => (sourcesFile ? readJson(sourcesFile, []) : []);
  const saveSources = (list) => { if (sourcesFile) try { fs.writeFileSync(sourcesFile, JSON.stringify(list)); } catch {} };
  const hostName = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'Source'; } };
  const fetchList = async (url) => {
    const text = await fetchText(url);
    const parsed = parseTools(text);
    if (!parsed.length) throw new Error(/^\s*[\[{]/.test(text) ? 'That file has no tools in it.' : 'That address is not a tools list (it should be plain JSON text).');
    return parsed;
  };
  const tag = (sid, sname, list) => list.map((t) => ({ ...t, id: `${sid}-${t.id}`, sourceName: sname }));
  return {
    async list(force = false) {
      if (mem && !force && now() - at < ttl) return mem;
      const url = readUrl();
      let out = null;
      if (url) {
        try {
          const text = await fetchText(url);
          const parsed = parseTools(text);
          if (parsed.length || /^\s*[\[{]/.test(text)) {
            out = parsed;
            try { fs.writeFileSync(cacheFile, JSON.stringify(parsed)); } catch {}
          }
        } catch {}
        if (!out) out = loadTools(cacheFile);
      }
      if (!out || !out.length) out = out && out.length ? out : loadTools(localFile);
      // the person's own sources: re-read each one, keep the last good copy if it can't be reached
      const srcs = loadSources();
      let changed = false;
      for (const s of srcs) {
        try { s.tools = await fetchList(s.url); s.error = null; changed = true; } catch (e) { s.error = String(e && e.message || e); changed = true; }
        out = out.concat(tag(s.id, s.name, s.tools || []));
      }
      if (changed) saveSources(srcs);
      mem = out; at = now();
      return out;
    },
    sources() { return loadSources().map(({ tools, ...s }) => ({ ...s, count: (tools || []).length })); },
    async addSource(raw) {
      const url = normalizeSourceUrl(raw);
      if (!url) throw new Error('Enter a full https:// address.');
      const srcs = loadSources();
      if (srcs.some((s) => s.url === url)) throw new Error('That source is already added.');
      const tools = await fetchList(url);
      const id = 'u' + Math.abs([...url].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)).toString(36);
      srcs.push({ id, url, name: hostName(url), tools, error: null });
      saveSources(srcs);
      mem = null;
      return { id, name: hostName(url), count: tools.length };
    },
    removeSource(id) { saveSources(loadSources().filter((s) => s.id !== id)); mem = null; return true; },
  };
}

module.exports = { parseTools, loadTools, publicTool, createStore, normalizeSourceUrl };

'use strict';
// The "Secret" section. The code is checked here in the main process (never in the page), and the download
// link is only read from  secret-link.json  and used after the right code was typed this session.
// This keeps the section hidden from casual users. It is not strong security: anyone with the app's files
// could read the link, so don't put anything in it you couldn't share.

const crypto = require('crypto');
const fs = require('fs');

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const CODE_HASH = sha('balfe'); // the code is "Balfe" (upper/lower case doesn't matter)
const MAX_TRIES = 5;
const LOCK_MS = 30 * 1000;

// "repos" in secret-link.json: [{ "repo": "owner/name", "name": "Shown name", "description": "...", "language": "..." }]
// Only owner/name is accepted (never a free-form link), and it always opens https://github.com/owner/name.
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
function parseRepos(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const r of list.slice(0, 30)) {
    if (!r || typeof r !== 'object') continue;
    // accept a pasted github.com link too: https://github.com/owner/name(.git)(/...)
    const repo = clean(r.repo, 200).replace(/^https:\/\/(www\.)?github\.com\//i, '').replace(/[?#].*$/, '').split('/').slice(0, 2).join('/').replace(/\.git$/i, '');
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/.test(repo)) continue;
    out.push({
      id: out.length,
      repo,
      name: clean(r.name, 60) || repo.split('/')[1],
      description: clean(r.description, 220),
      language: clean(r.language, 24),
      stars: clean(r.stars, 12),
    });
  }
  return out;
}

function create({ file, now = Date.now } = {}) {
  let unlocked = false;
  let fails = 0;
  let lockedUntil = 0;

  function readConfig() {
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      const url = typeof j.url === 'string' ? j.url.trim() : '';
      const repos = parseRepos(j.repos);
      return {
        title: String(j.title || '').trim().slice(0, 80),
        url: /^https:\/\//i.test(url) ? url : '',
        repos,
      };
    } catch { return { title: '', url: '', repos: [] }; }
  }

  return {
    state() {
      const c = readConfig();
      const st = { unlocked, ready: !!c.url, title: unlocked ? (c.title || 'Secret download') : '' };
      if (unlocked && c.repos.length) st.repos = c.repos;
      return st;
    },
    unlock(code) {
      if (now() < lockedUntil) return { ok: false, wait: Math.ceil((lockedUntil - now()) / 1000) };
      const given = sha(String(code || '').trim().toLowerCase());
      if (crypto.timingSafeEqual(given, CODE_HASH)) { unlocked = true; fails = 0; return { ok: true }; }
      if (++fails >= MAX_TRIES) { fails = 0; lockedUntil = now() + LOCK_MS; return { ok: false, wait: LOCK_MS / 1000 }; }
      return { ok: false };
    },
    // the GitHub address for one listed repo, or null unless unlocked
    repoUrl(id) {
      if (!unlocked) return null;
      const r = readConfig().repos.find((x) => x.id === id);
      return r ? `https://github.com/${r.repo}` : null;
    },
    // null unless unlocked and a link is set
    link() {
      if (!unlocked) return null;
      const c = readConfig();
      return c.url ? { url: c.url, title: c.title || 'Secret download' } : null;
    },
  };
}

module.exports = { create };

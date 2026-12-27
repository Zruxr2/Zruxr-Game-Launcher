// Builds the text behind Settings > "Copy debug info". Pure, so it can be tested.
// Never includes tokens, keys, e-mail addresses, web addresses or folder paths.
'use strict';

const SECRET = /token|key|pass|secret|email|mail|url|path|dir|folder|link|account|user|name|cookie|auth|code/i;

function safeSettings(s) {
  const out = {};
  for (const [k, v] of Object.entries(s || {})) {
    if (SECRET.test(k)) continue;
    if (typeof v === 'boolean' || typeof v === 'number') out[k] = v;
    else if (typeof v === 'string' && v.length <= 24 && !/[\\/:@]/.test(v)) out[k] = v;
  }
  return out;
}

// Error text can quote file paths and web addresses: keep the message, drop those.
function scrub(text) {
  return String(text == null ? '' : text)
    .replace(/https?:\/\/\S+/gi, '<link>')
    .replace(/[A-Za-z]:\\[^\s'"]+/g, '<path>')
    .replace(/\/(?:home|Users|root)\/[^\s'"]+/g, '<path>')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '<hidden>')
    .slice(0, 300);
}

function buildReport(o) {
  const lines = [];
  lines.push('Zruxr debug info');
  lines.push('Version: ' + (o.version || '?') + (o.packaged ? '' : ' (not installed)'));
  lines.push('System: ' + (o.platform || '?') + ' ' + (o.arch || '') + ', Electron ' + (o.electron || '?') + ', Chrome ' + (o.chrome || '?'));
  lines.push('Games: ' + (Number.isFinite(o.games) ? o.games : '?') + ', sources: ' + (Number.isFinite(o.sources) ? o.sources : '?'));
  lines.push('Friends signed in: ' + (o.signedIn ? 'yes' : 'no'));
  lines.push('');
  lines.push('Settings:');
  const s = safeSettings(o.settings);
  const keys = Object.keys(s).sort();
  lines.push(keys.length ? keys.map((k) => '  ' + k + ': ' + s[k]).join('\n') : '  (none)');
  lines.push('');
  const errs = (o.errors || []).slice(-20);
  lines.push('Recent errors (' + errs.length + '):');
  lines.push(errs.length ? errs.map((e) => '  ' + new Date(e.at || 0).toISOString().replace('T', ' ').slice(0, 19) + '  ' + scrub(e.text)).join('\n') : '  none');
  return lines.join('\n');
}

// Small ring of recent errors kept in memory.
function makeRing(max) {
  const items = [];
  return {
    add(text) { items.push({ at: Date.now(), text: String(text == null ? '' : text) }); while (items.length > max) items.shift(); },
    list() { return items.slice(); },
  };
}

module.exports = { buildReport, makeRing, safeSettings, scrub };

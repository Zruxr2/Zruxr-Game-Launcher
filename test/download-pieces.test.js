// End to end: sources.js downloading a big file in pieces (with electron and fetch faked).
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const handlers = new Map();
const realLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'electron') {
    return { app: { getPath: () => os.tmpdir(), on() {} }, ipcMain: { handle: (n, f) => handlers.set(n, f), on() {} }, dialog: {}, shell: {}, WebContentsView: class {}, session: { fromPartition: () => ({}) }, clipboard: {} };
  }
  return realLoad.call(this, request, ...rest);
};
const sources = require('../sources');
Module._load = realLoad;

function fakeServer(buf, { honourRange = true, onRequest = () => {} } = {}) {
  return async (url, opts = {}) => {
    onRequest(opts);
    const range = /bytes=(\d+)-(\d+)?/.exec((opts.headers || {}).Range || '');
    const h = { 'content-type': 'application/octet-stream', 'accept-ranges': 'bytes', 'content-disposition': 'attachment; filename="game.bin"' };
    if (range && honourRange) {
      const a = Number(range[1]); const b = range[2] ? Number(range[2]) : buf.length - 1;
      return new Response(buf.subarray(a, b + 1), { status: 206, headers: { ...h, 'content-length': String(b - a + 1), 'content-range': `bytes ${a}-${b}/${buf.length}` } });
    }
    return new Response(buf, { status: 200, headers: { ...h, 'content-length': String(buf.length) } });
  };
}

async function runOne(buf, opts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dlp-'));
  const realFetch = global.fetch;
  let seen = [];
  global.fetch = fakeServer(buf, { ...opts, onRequest: (o) => seen.push((o.headers || {}).Range || '') });
  const pushes = [];
  const api = sources.init({
    send: (ch, p) => { if (ch === 'downloads:changed') pushes.push(p); }, dataDir: () => dir, getDownloadDir: () => dir,
    getSimpleHost: () => true, setDownloadDir() {}, allowPath() {},
    addGame: async () => 'x', getGame: () => null, getWindow: () => null, findCover: async () => null, searchSteam: async () => null,
    coverUrlsFor: async () => [], downloadFirstImage: async () => null, coversDir: () => dir, computeTint: async () => null,
  });
  api.setConnections(4);
  await handlers.get('downloads:start')(null, { url: 'https://pixeldrain.com/u/abcd1234', title: 'Big Game' });
  for (let i = 0; i < 400; i++) {
    await new Promise((r) => setTimeout(r, 50));
    const last = pushes[pushes.length - 1] || [];
    if (last.length && ['done', 'error'].includes(last[0].status)) break;
  }
  global.fetch = realFetch;
  const final = (pushes[pushes.length - 1] || [])[0];
  return { final, seen, dir };
}

const BIG = crypto.randomBytes(70 * 1024 * 1024);

test('a big file comes down in pieces and is identical', async () => {
  const { final, seen, dir } = await runOne(BIG, {});
  assert.equal(final.status, 'done', final.error);
  assert.ok(seen.filter((r) => r).length >= 4, 'used several range requests');
  assert.ok(fs.readFileSync(final.filePath).equals(BIG));
  assert.equal(final.received, BIG.length);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a server that ignores Range falls back to one stream', async () => {
  const { final, dir } = await runOne(BIG, { honourRange: false });
  assert.equal(final.status, 'done', final.error);
  assert.ok(fs.readFileSync(final.filePath).equals(BIG));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('pausing and resuming carries on without redoing finished pieces', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dlp-'));
  const realFetch = global.fetch;
  const seen = [];
  const inner = fakeServer(BIG, { onRequest: (o) => seen.push((o.headers || {}).Range || '') });
  global.fetch = async (u, o) => { const r = await inner(u, o); if ((o.headers || {}).Range) await new Promise((x) => setTimeout(x, 600)); return r; };
  const pushes = [];
  const api = sources.init({
    send: (ch, p) => { if (ch === 'downloads:changed') pushes.push(p); }, dataDir: () => dir, getDownloadDir: () => dir,
    getSimpleHost: () => true, setDownloadDir() {}, allowPath() {},
    addGame: async () => 'x', getGame: () => null, getWindow: () => null, findCover: async () => null, searchSteam: async () => null,
    coverUrlsFor: async () => [], downloadFirstImage: async () => null, coversDir: () => dir, computeTint: async () => null,
  });
  api.setConnections(2);
  const start = await handlers.get('downloads:start')(null, { url: 'https://pixeldrain.com/u/abcd1234', title: 'Big Game' });
  const last = () => (pushes[pushes.length - 1] || [])[0] || {};
  for (let i = 0; i < 200 && !(last().received >= 16 * 1024 * 1024); i++) await new Promise((r) => setTimeout(r, 30));
  await handlers.get('downloads:pause')(null, start.id);
  await new Promise((r) => setTimeout(r, 300));
  const before = seen.length;
  assert.equal(last().status, 'paused');
  await handlers.get('downloads:resume')(null, start.id);
  for (let i = 0; i < 400 && !['done', 'error'].includes(last().status); i++) await new Promise((r) => setTimeout(r, 50));
  global.fetch = realFetch;
  assert.equal(last().status, 'done', last().error);
  assert.ok(fs.readFileSync(last().filePath).equals(BIG));
  assert.ok(seen.length - before <= 5 + 1, 'did not start over: ' + (seen.length - before));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('renderer.js has no two top-level functions with the same name (the later one silently wins)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'renderer', 'renderer.js'), 'utf8');
  const seen = new Map();
  for (const m of src.matchAll(/^(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/gm)) seen.set(m[1], (seen.get(m[1]) || 0) + 1);
  const dupes = [...seen].filter(([, n]) => n > 1).map(([k]) => k);
  assert.deepEqual(dupes, []);
});

// A settings write that calls itself would overflow the stack and break every settings change.
test('writeSettings does not call itself', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'main.js'), 'utf8');
  const body = src.slice(src.indexOf('function writeSettings(next) {'), src.indexOf('\n}\n', src.indexOf('function writeSettings(next) {')));
  assert.ok(!/\bwriteSettings\(/.test(body.replace('function writeSettings(', '')), 'writeSettings must write the file, not call itself');
  assert.match(body, /writeFileAtomic\(settingsFile\(\)/);
});

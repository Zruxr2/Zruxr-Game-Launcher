const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { downloadParallel, doneBytes } = require('../parallel');

function serve(buf, { ranges = true } = {}) {
  let hits = 0;
  const srv = http.createServer((req, res) => {
    hits++;
    const r = /bytes=(\d+)-(\d+)?/.exec(req.headers.range || '');
    if (!r || !ranges) { res.writeHead(200, { 'content-length': buf.length }); res.end(buf); return; }
    const a = Number(r[1]); const b = r[2] ? Number(r[2]) : buf.length - 1;
    res.writeHead(206, { 'content-length': b - a + 1, 'content-range': `bytes ${a}-${b}/${buf.length}` });
    res.end(buf.subarray(a, b + 1));
  });
  return new Promise((ok) => srv.listen(0, () => ok({ url: `http://127.0.0.1:${srv.address().port}/f`, close: () => srv.close(), hits: () => hits })));
}
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'par-')), 'f.part');

test('downloads a file in pieces and it matches', async () => {
  const buf = crypto.randomBytes(1_000_003);
  const s = await serve(buf);
  const p = tmp();
  let got = 0; const finished = [];
  await downloadParallel({ url: s.url, partPath: p, total: buf.length, chunk: 100_000, conns: 4, onBytes: (n) => { got += n; }, onChunk: (i) => finished.push(i) });
  s.close();
  assert.ok(fs.readFileSync(p).equals(buf));
  assert.equal(got, buf.length);
  assert.equal(finished.length, 11);
});

test('carries on from pieces already done', async () => {
  const buf = crypto.randomBytes(500_000);
  const s = await serve(buf);
  const p = tmp();
  fs.writeFileSync(p, buf.subarray(0, 200_000).length ? Buffer.concat([buf.subarray(0, 200_000), Buffer.alloc(300_000)]) : Buffer.alloc(0));
  const done = new Set([0, 1]);
  await downloadParallel({ url: s.url, partPath: p, total: buf.length, chunk: 100_000, done });
  s.close();
  assert.ok(fs.readFileSync(p).equals(buf));
  assert.equal(s.hits(), 3);
  assert.equal(doneBytes({ chunk: 100_000, total: 500_000, done: [0, 1, 4] }), 300_000);
});

test('a server without range support is reported so the caller can fall back', async () => {
  const buf = crypto.randomBytes(300_000);
  const s = await serve(buf, { ranges: false });
  await assert.rejects(() => downloadParallel({ url: s.url, partPath: tmp(), total: buf.length, chunk: 100_000 }), (e) => e.code === 'NO_RANGE');
  s.close();
});

test('aborting stops it', async () => {
  const buf = crypto.randomBytes(400_000);
  const s = await serve(buf);
  const ctrl = new AbortController();
  const p = downloadParallel({ url: s.url, partPath: tmp(), total: buf.length, chunk: 50_000, conns: 2, signal: ctrl.signal, onBytes: () => ctrl.abort() });
  await assert.rejects(() => p);
  s.close();
});

'use strict';
// Downloads one big file in pieces over several connections at once (like a download manager).
// Each piece is fetched with a Range request and written at its own place in the file, so the pieces
// that already finished are remembered (the `done` set) and a paused download carries on without them.
const fs = require('fs');

const CHUNK = 16 * 1024 * 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readWithIdle(reader, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('The connection stalled (no data for 30 seconds).')), ms);
    reader.read().then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

const noRange = (why) => Object.assign(new Error(why || 'This server does not support downloading in pieces.'), { code: 'NO_RANGE' });

async function downloadParallel({
  url, partPath, total, chunk = CHUNK, conns = 4, done = new Set(), headers = {}, signal,
  fetchFn = fetch, onBytes = () => {}, onChunk = () => {}, throttle = async () => {}, idleMs = 30000, retries = 3,
}) {
  const count = Math.ceil(total / chunk);
  const fh = await fs.promises.open(partPath, fs.existsSync(partPath) ? 'r+' : 'w+');
  const inner = new AbortController();
  const stop = () => inner.abort();
  if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); }
  try {
    if ((await fh.stat()).size !== total) await fh.truncate(total);
    const queue = [];
    for (let i = 0; i < count; i++) if (!done.has(i)) queue.push(i);
    let failed = null;

    const worker = async () => {
      while (!failed && !inner.signal.aborted) {
        const idx = queue.shift();
        if (idx === undefined) return;
        const a = idx * chunk;
        const b = Math.min(total, a + chunk) - 1;
        let pos = a;
        let attempt = 0;
        while (pos <= b) {
          try {
            const res = await fetchFn(url, { signal: inner.signal, redirect: 'follow', headers: { ...headers, Range: `bytes=${pos}-${b}` } });
            if (res.status !== 206) { try { await res.body?.cancel(); } catch {} throw noRange(); }
            const m = /bytes (\d+)-/.exec(res.headers.get('content-range') || '');
            if (!m || Number(m[1]) !== pos) { try { await res.body?.cancel(); } catch {} throw noRange('The server answered with the wrong part of the file.'); }
            const reader = res.body.getReader();
            for (;;) {
              const { done: end, value } = await readWithIdle(reader, idleMs);
              if (end) break;
              const len = Math.min(value.length, b + 1 - pos);
              await fh.write(value, 0, len, pos);
              pos += len;
              onBytes(len);
              await throttle(len, inner.signal);
              if (pos > b) { try { await reader.cancel(); } catch {} break; }
            }
            if (pos <= b) throw new Error('The connection closed before this piece finished.');
          } catch (e) {
            if (inner.signal.aborted || e.code === 'NO_RANGE' || ++attempt > retries) throw e;
            await sleep(400 * attempt);
          }
        }
        onChunk(idx);
      }
    };

    const n = Math.max(1, Math.min(conns, queue.length));
    await Promise.all(Array.from({ length: n }, () => worker().catch((e) => { if (!failed) { failed = e; stop(); } throw e; }))).catch(() => {});
    if (failed) throw failed;
    if (signal && signal.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
  } finally {
    if (signal) signal.removeEventListener('abort', stop);
    await fh.close();
  }
}

const chunkBytes = (par, i) => Math.min(par.chunk, par.total - i * par.chunk);
const doneBytes = (par) => (par && Array.isArray(par.done) ? par.done.reduce((s, i) => s + chunkBytes(par, i), 0) : 0);

module.exports = { downloadParallel, doneBytes, CHUNK };

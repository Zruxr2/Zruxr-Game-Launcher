'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const debrid = require('../debrid');

const fakeSafe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(`enc:${s}`), decryptString: (b) => b.toString().replace(/^enc:/, '') };
const file = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zr-db-')), 'debrid.json');
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('Real-Debrid: token is checked, stored encrypted, and links are unrestricted', async () => {
  const calls = [];
  const f = file();
  const d = debrid.create({ file: f, safeStorage: fakeSafe, fetchImpl: async (u, o) => {
    calls.push([u, o]);
    return u.endsWith('/user') ? reply(200, { username: 'x' }) : reply(200, { download: 'https://cdn.example/file.zip', filename: 'file.zip' });
  } });
  assert.strictEqual(d.connected(), false);
  await d.set('realdebrid', 'ABCDEFGH12345678');
  assert.ok(!fs.readFileSync(f, 'utf8').includes('ABCDEFGH12345678'), 'token not stored in plain text');
  assert.strictEqual(d.state().label, 'Real-Debrid');
  const r = await d.unrestrict('https://gofile.io/d/abc');
  assert.deepStrictEqual(r, { url: 'https://cdn.example/file.zip', name: 'file.zip' });
  const post = calls[calls.length - 1];
  assert.strictEqual(post[1].method, 'POST');
  assert.match(post[1].body, /^link=https%3A%2F%2Fgofile\.io/);
  assert.match(post[1].headers.Authorization, /^Bearer ABCDEFGH/);
  // survives a restart
  const d2 = debrid.create({ file: f, safeStorage: fakeSafe, fetchImpl: async () => reply(200, { download: 'https://x.example/a' }) });
  assert.strictEqual(d2.connected(), true);
});

test('AllDebrid success and error shapes', async () => {
  const f = file();
  let mode = 'ok';
  const d = debrid.create({ file: f, safeStorage: fakeSafe, fetchImpl: async (u) => {
    if (u.includes('/user')) return reply(200, { status: 'success', data: {} });
    return mode === 'ok' ? reply(200, { status: 'success', data: { link: 'https://dl.example/x.rar', filename: 'x.rar' } })
      : reply(200, { status: 'error', error: { code: 'LINK_HOST_NOT_SUPPORTED', message: 'Host not supported' } });
  } });
  await d.set('alldebrid', 'tok_12345678');
  assert.strictEqual((await d.unrestrict('https://h.example/f')).url, 'https://dl.example/x.rar');
  mode = 'bad';
  await assert.rejects(d.unrestrict('https://h.example/f'), /Host not supported/);
});

test('bad token, bad input, non-https results and clearing', async () => {
  const f = file();
  const d = debrid.create({ file: f, safeStorage: fakeSafe, fetchImpl: async (u) => (u.endsWith('/user') ? reply(401, { error: 'bad_token' }) : reply(200, { download: 'http://insecure.example/a' })) });
  await assert.rejects(d.set('realdebrid', 'WRONGTOKEN123'), /did not accept the token/);
  assert.strictEqual(d.connected(), false);
  await assert.rejects(d.set('nope', 'ABCDEFGH12345678'), /Pick Real-Debrid/);
  await assert.rejects(d.set('realdebrid', 'a b'), /does not look like a token/);
  const ok = debrid.create({ file: f, safeStorage: fakeSafe, fetchImpl: async (u) => (u.endsWith('/user') ? reply(200, {}) : reply(200, { download: 'http://insecure.example/a' })) });
  await ok.set('realdebrid', 'GOODTOKEN12345');
  await assert.rejects(ok.unrestrict('https://h.example/f'), /refused the link/);
  await assert.rejects(ok.unrestrict('http://h.example/f'), /Only https/);
  ok.clear();
  assert.strictEqual(ok.connected(), false);
  assert.ok(!fs.existsSync(f));
});

test('without secure storage the token is refused', async () => {
  const d = debrid.create({ file: file(), safeStorage: { ...fakeSafe, isEncryptionAvailable: () => false }, fetchImpl: async () => reply(200, {}) });
  await assert.rejects(d.set('realdebrid', 'GOODTOKEN12345'), /secure storage/);
});

test('TorBox: creates the download, waits until it is ready, then asks for the biggest file', async () => {
  const f = file();
  const calls = [];
  let polls = 0;
  const d = debrid.create({ file: f, safeStorage: fakeSafe, sleep: async () => {}, fetchImpl: async (u, o) => {
    calls.push(u);
    if (u.endsWith('/user/me')) return reply(200, { success: true, data: {} });
    if (u.endsWith('/webdl/createwebdownload')) return reply(200, { success: true, data: { webdownload_id: 77 } });
    if (u.includes('/webdl/mylist')) {
      polls += 1;
      return reply(200, { success: true, data: polls < 3 ? { download_state: 'downloading' } : { download_finished: true, files: [{ id: 1, size: 5, name: 'a/readme.txt' }, { id: 2, size: 900, name: 'a/Game.zip', short_name: 'Game.zip' }] } });
    }
    if (u.includes('/webdl/requestdl')) return reply(200, { success: true, data: 'https://cdn.torbox.example/Game.zip' });
    throw new Error('unexpected ' + u);
  } });
  await d.set('torbox', 'abcdefgh-1234-5678');
  assert.strictEqual(d.state().label, 'TorBox');
  const r = await d.unrestrict('https://gofile.io/d/abc');
  assert.deepStrictEqual(r, { url: 'https://cdn.torbox.example/Game.zip', name: 'Game.zip' });
  assert.strictEqual(polls, 3);
  assert.ok(calls.some((u) => /requestdl\?.*file_id=2/.test(u)), 'asked for the biggest file');
});

test('TorBox: a failed or slow download gives a readable error', async () => {
  const f = file();
  const make = (state, wait) => debrid.create({ file: f, safeStorage: fakeSafe, sleep: async () => {}, torboxWaitMs: wait, fetchImpl: async (u) => {
    if (u.endsWith('/user/me')) return reply(200, { success: true });
    if (u.endsWith('/webdl/createwebdownload')) return reply(200, { success: true, data: { webdownload_id: 1 } });
    return reply(200, { success: true, data: { download_state: state } });
  } });
  const bad = make('failed', 5000); await bad.set('torbox', 'abcdefgh-1234-5678');
  await assert.rejects(() => bad.unrestrict('https://x.example/a'), /could not fetch/);
  const slow = make('downloading', -1); await slow.set('torbox', 'abcdefgh-1234-5678');
  await assert.rejects(() => slow.unrestrict('https://x.example/a'), /still preparing/);
  const rejected = debrid.create({ file: file(), safeStorage: fakeSafe, fetchImpl: async () => reply(401, { detail: 'bad key' }) });
  await assert.rejects(() => rejected.set('torbox', 'abcdefgh-1234-5678'), /did not accept the token/);
});

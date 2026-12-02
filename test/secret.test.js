'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { create } = require('../secret');

function setup(cfg) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zr-secret-'));
  const file = path.join(dir, 'secret-link.json');
  if (cfg !== undefined) fs.writeFileSync(file, cfg);
  return { file, dir };
}

test('wrong code stays locked, right code (any case) unlocks', () => {
  const { file, dir } = setup(JSON.stringify({ title: 'T', url: 'https://filekeeper.net/x' }));
  const s = create({ file });
  assert.equal(s.unlock('nope').ok, false);
  assert.equal(s.link(), null);
  assert.equal(s.unlock('  BALFE ').ok, true);
  assert.deepEqual(s.link(), { url: 'https://filekeeper.net/x', title: 'T' });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('link is never given out while locked, state hides the title', () => {
  const { file, dir } = setup(JSON.stringify({ title: 'T', url: 'https://a.b/c' }));
  const s = create({ file });
  assert.deepEqual(s.state(), { unlocked: false, ready: true, title: '' });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('missing or bad link file means not ready, even when unlocked', () => {
  for (const cfg of [undefined, 'not json', JSON.stringify({ url: 'http://insecure' }), JSON.stringify({ url: '' })]) {
    const { file, dir } = setup(cfg);
    const s = create({ file });
    s.unlock('balfe');
    assert.equal(s.link(), null);
    assert.equal(s.state().ready, false);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('five wrong tries lock it for 30 seconds', () => {
  let t = 1000;
  const { file, dir } = setup();
  const s = create({ file, now: () => t });
  for (let i = 0; i < 5; i++) s.unlock('x' + i);
  const r = s.unlock('balfe');
  assert.equal(r.ok, false);
  assert.ok(r.wait > 0);
  t += 31000;
  assert.equal(s.unlock('balfe').ok, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('repos: only shown after unlock, only owner/name accepted, opens github.com', () => {
  const { file, dir } = setup(JSON.stringify({ repos: [
    { repo: 'a/b', name: 'B', description: 'd', language: 'JS' },
    { repo: 'https://evil.example/x' }, { repo: 'no-slash' }, { repo: '../x/y' },
  ] }));
  const s = create({ file });
  assert.equal(s.state().repos, undefined);
  assert.equal(s.repoUrl(0), null);
  s.unlock('balfe');
  assert.equal(s.state().repos.length, 1);
  assert.equal(s.repoUrl(0), 'https://github.com/a/b');
  assert.equal(s.repoUrl(5), null);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('repos: a pasted github.com link is turned into owner/name', () => {
  const { file, dir } = setup(JSON.stringify({ repos: [{ repo: 'https://github.com/electron/electron' }, { repo: 'https://github.com/a/b.git' }, { repo: 'https://evil.example/a/b' }] }));
  const s = create({ file });
  s.unlock('balfe');
  assert.deepEqual(s.state().repos.map((r) => r.repo), ['electron/electron', 'a/b']);
  assert.equal(s.repoUrl(0), 'https://github.com/electron/electron');
  fs.rmSync(dir, { recursive: true, force: true });
});

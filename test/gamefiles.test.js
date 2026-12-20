'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const gf = require('../gamefiles');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zr-gf-'));
function makeGame(root) {
  const dir = path.join(root, 'MyGame');
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'game.exe'), 'exe-bytes');
  fs.writeFileSync(path.join(dir, 'data', 'a.pak'), 'aaaa');
  fs.writeFileSync(path.join(dir, 'data', 'b.pak'), 'bb');
  return dir;
}

test('check files: unchanged, then missing / changed / added files are reported', () => {
  const dir = makeGame(tmp());
  const snap = gf.snapshot(dir);
  assert.strictEqual(snap.files.length, 3);
  let r = gf.compare(snap, dir);
  assert.deepStrictEqual([r.missing.length, r.changed.length, r.added], [0, 0, 0]);
  fs.rmSync(path.join(dir, 'data', 'a.pak'));
  fs.writeFileSync(path.join(dir, 'data', 'b.pak'), 'much longer now');
  fs.writeFileSync(path.join(dir, 'new.txt'), 'x');
  r = gf.compare(snap, dir);
  assert.deepStrictEqual(r.missing, ['data/a.pak']);
  assert.deepStrictEqual(r.changed, ['data/b.pak']);
  assert.strictEqual(r.added, 1);
});

test('move: renames into the new folder and keeps every file', async () => {
  const root = tmp();
  const dir = makeGame(root);
  const dest = path.join(root, 'D');
  fs.mkdirSync(dest);
  const out = await gf.moveDir(dir, dest);
  assert.strictEqual(out, path.join(dest, 'MyGame'));
  assert.ok(fs.existsSync(path.join(out, 'data', 'a.pak')));
  assert.ok(!fs.existsSync(dir));
  assert.strictEqual(gf.rebase(path.join(dir, 'game.exe'), dir, out), path.join(out, 'game.exe'));
  assert.strictEqual(gf.rebase('/elsewhere/x.exe', dir, out), '/elsewhere/x.exe');
});

test('move: refuses unsafe or impossible destinations and changes nothing', async () => {
  const root = tmp();
  const dir = makeGame(root);
  await assert.rejects(() => gf.moveDir(dir, dir), /outside the game folder/);
  await assert.rejects(() => gf.moveDir(dir, path.join(dir, 'data')), /outside the game folder/);
  await assert.rejects(() => gf.moveDir(dir, root), /already in that folder/);
  await assert.rejects(() => gf.moveDir(dir, path.join(root, 'nope')), /does not exist/);
  const dest = path.join(root, 'D');
  fs.mkdirSync(path.join(dest, 'MyGame'), { recursive: true });
  await assert.rejects(() => gf.moveDir(dir, dest), /already a "MyGame"/);
  await assert.rejects(() => gf.moveDir(path.parse(root).root, dest), /drive root/);
  assert.ok(fs.existsSync(path.join(dir, 'game.exe')));
});

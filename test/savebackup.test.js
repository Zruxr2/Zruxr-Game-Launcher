'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const sb = require('../savebackup');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'zr-sb-')); }

test('backup then restore brings the files back (also from sub folders and binary data)', async () => {
  const root = tmp();
  const save = path.join(root, 'save');
  const bk = path.join(root, 'bk');
  fs.mkdirSync(path.join(save, 'slots'), { recursive: true });
  fs.writeFileSync(path.join(save, 'a.txt'), 'hello '.repeat(500));
  fs.writeFileSync(path.join(save, 'slots', 'b.bin'), Buffer.from([0, 1, 2, 255, 254, 3]));
  fs.writeFileSync(path.join(save, 'ünï.dat'), 'x');
  const r = sb.backup(save, bk);
  assert.strictEqual(r.files, 3);
  fs.rmSync(save, { recursive: true });
  await sb.restore(bk, r.name, save);
  assert.strictEqual(fs.readFileSync(path.join(save, 'a.txt'), 'utf8'), 'hello '.repeat(500));
  assert.deepStrictEqual([...fs.readFileSync(path.join(save, 'slots', 'b.bin'))], [0, 1, 2, 255, 254, 3]);
  assert.strictEqual(fs.readFileSync(path.join(save, 'ünï.dat'), 'utf8'), 'x');
});

test('restore takes a safety copy of what is there first, and keeps only the last 5 normal backups', async () => {
  const root = tmp();
  const save = path.join(root, 'save');
  const bk = path.join(root, 'bk');
  fs.mkdirSync(save);
  fs.writeFileSync(path.join(save, 'a.txt'), 'one');
  const first = sb.backup(save, bk);
  fs.writeFileSync(path.join(save, 'a.txt'), 'two');
  await sb.restore(bk, first.name, save);
  assert.strictEqual(fs.readFileSync(path.join(save, 'a.txt'), 'utf8'), 'one');
  assert.ok(sb.list(bk).some((b) => /-before\.zip$/.test(b.name)), 'safety copy exists');
  for (let i = 0; i < 8; i++) sb.backup(save, bk);
  assert.strictEqual(sb.list(bk).filter((b) => !/-before/.test(b.name)).length, sb.KEEP);
});

test('empty folder and bad backup names are refused', async () => {
  const root = tmp();
  fs.mkdirSync(path.join(root, 'e'));
  assert.throws(() => sb.backup(path.join(root, 'e'), path.join(root, 'bk')), /empty/);
  await assert.rejects(sb.restore(path.join(root, 'bk'), '../../evil.zip', root), /Unknown backup/);
  await assert.rejects(sb.restore(path.join(root, 'bk'), '20200101-000000.zip', root), /gone/);
});

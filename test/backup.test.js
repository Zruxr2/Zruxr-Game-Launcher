'use strict';
const test = require('node:test');
const assert = require('node:assert');
const b = require('../backup');

test('a backup can be built and read back', () => {
  const data = b.build({ games: [{ id: 'a', name: 'Game A', path: 'C:/a.exe', favorite: true, playTimeSeconds: 120, cover: 'x.jpg', sessions: [{ at: '2026-01-02T10:00:00Z', seconds: 60 }] }], settings: { theme: 'dark', collections: [{ id: 'c1', name: 'Co-op', games: ['a'] }], token: 'secret' }, version: '3.0.0' });
  assert.equal(data.settings.token, undefined);
  assert.equal(data.games[0].cover, undefined);
  const back = b.parse(JSON.stringify(data));
  assert.equal(back.games[0].name, 'Game A');
  assert.deepEqual(back.collections[0].games, ['a']);
});

test('rejects files that are not a Zruxr backup', () => {
  assert.equal(b.parse('nope'), null);
  assert.equal(b.parse(JSON.stringify({ games: [] })), null);
});

test('merge adds missing games and keeps the bigger play time', () => {
  const existing = [{ id: 'a', name: 'A', path: 'C:/a.exe', playTimeSeconds: 500, daily: { '2026-01-01': 100 }, sessions: [] }];
  const incoming = b.parse(JSON.stringify({ app: 'zruxr-backup', games: [
    { id: 'a', name: 'A', playTimeSeconds: 300, daily: { '2026-01-01': 400 }, favorite: true },
    { id: 'z', name: 'Z', path: 'D:/gone.exe', playTimeSeconds: 10 } ] })).games;
  const r = b.merge(existing, incoming, () => false);
  assert.equal(r.added, 1); assert.equal(r.updated, 1);
  const a = r.games.find((g) => g.id === 'a'), z = r.games.find((g) => g.id === 'z');
  assert.equal(a.playTimeSeconds, 500); assert.equal(a.daily['2026-01-01'], 400); assert.equal(a.favorite, true);
  assert.equal(z.path, ''); // not on this PC
});

test('collections are cleaned and merged', () => {
  const m = b.mergeCollections([{ id: 'c', name: 'C', games: ['a'] }], b.cleanCollections([{ id: 'c', name: 'C', games: ['b'] }, { name: '<b>New</b>', games: [] }, 5]));
  assert.deepEqual(m[0].games, ['a', 'b']);
  assert.equal(m.length, 2);
});

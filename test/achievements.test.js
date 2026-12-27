'use strict';
const test = require('node:test');
const assert = require('node:assert');
const ach = require('../renderer/achievements');

test('ids are unique and safe to send to the server', () => {
  const ids = ach.ids();
  assert.strictEqual(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9_]{1,40}$/);
});

test('nothing is done with no stats', () => {
  assert.ok(ach.evaluate({}).every((a) => !a.done));
});

test('thresholds are inclusive and progress is kept', () => {
  const r = Object.fromEntries(ach.evaluate({ hours: 100, played: 4, finished: 1 }).map((a) => [a.id, a]));
  assert.ok(r.hours_100.done && r.hours_50.done && !r.hours_250.done);
  assert.ok(!r.played_5.done);
  assert.strictEqual(r.played_5.have, 4);
  assert.ok(r.finished_1.done);
});

test('bad numbers do not unlock anything', () => {
  assert.ok(ach.evaluate({ hours: 'lots', owned: -5, played: NaN }).every((a) => !a.done));
});

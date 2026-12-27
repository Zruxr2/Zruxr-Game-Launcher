'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseSource } = require('../sources-parse');

test('a pasted JSON list is read the same way as one from a link', () => {
  const text = JSON.stringify({ name: 'My list', downloads: [{ title: 'Game A', uris: ['https://pixeldrain.com/u/abc123'], fileSize: '1.2 GB' }] });
  const res = parseSource(text, '', 'https://local.invalid/');
  assert.ok(res, 'should parse');
  assert.strictEqual(res.items.length, 1);
  assert.strictEqual(res.items[0].title, 'Game A');
});

test('text with nothing downloadable gives no result', () => {
  assert.strictEqual(parseSource('just some words', '', 'https://local.invalid/'), null);
});

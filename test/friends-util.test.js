'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { safeAvatar, cleanMessage } = require('../friends-util');

test('safeAvatar accepts a small jpeg or png data URL and nothing else', () => {
  assert.ok(safeAvatar('data:image/jpeg;base64,/9j/4AAQSkZJRg=='));
  assert.ok(safeAvatar('data:image/png;base64,iVBORw0KGgo='));
  for (const bad of ['data:image/svg+xml;base64,PHN2Zz4=', 'https://evil.example/a.png', 'data:image/png;base64,AAA" onerror="x', 'javascript:alert(1)', 42, null, undefined, 'data:image/png;base64,' + 'A'.repeat(40001)]) {
    assert.strictEqual(safeAvatar(bad), null, String(bad).slice(0, 40));
  }
});

test('cleanMessage trims, strips control and direction-override characters, and caps the length', () => {
  assert.strictEqual(cleanMessage('  hello\u0000 world \u202e '), 'hello  world');
  assert.strictEqual(cleanMessage('line one\r\nline two'), 'line one\nline two');
  assert.strictEqual(cleanMessage('x'.repeat(900)).length, 500);
  assert.strictEqual(cleanMessage('   '), '');
  assert.strictEqual(cleanMessage({}), '');
});

test('profile card: everything is trimmed to what the server accepts', () => {
  const { cleanProfile } = require('../friends-util');
  const p = cleanProfile({ bio: 'x'.repeat(300) + '\u202e', banner: 'evil<script>', accent: 'red', showcase: ['A', 5, 'B'.repeat(90), 'C', 'D'], badges: ['hours_10', 'Bad Id', 'ok_2', 'x', 'y'] });
  assert.strictEqual(p.bio.length, 140);
  assert.strictEqual(p.banner, 'dusk');
  assert.strictEqual(p.accent, '#7aa2ff');
  assert.strictEqual(p.showcase.length, 3);
  assert.ok(p.showcase[1].length <= 60);
  assert.deepStrictEqual(p.badges, ['hours_10', 'ok_2', 'x']);
  assert.strictEqual(cleanProfile('nope'), null);
});

test('profile card: the dev banner is kept by the cleaner (the server decides who may use it)', () => {
  const { cleanProfile } = require('../friends-util');
  assert.strictEqual(cleanProfile({ banner: 'dev' }).banner, 'dev');
});

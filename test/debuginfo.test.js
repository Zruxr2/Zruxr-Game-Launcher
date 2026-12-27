'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { buildReport, makeRing, safeSettings, scrub } = require('../debuginfo');

test('settings: secrets, paths and addresses are left out', () => {
  const s = safeSettings({ theme: 'midnight', sounds: true, cardSize: 2, debridToken: 'abc', gamesDir: 'C:\\Games', sourceUrl: 'https://x.test', backupCopyDir: 'D:\\b', note: 'a/b', email: 'a@b.c' });
  assert.deepStrictEqual(s, { theme: 'midnight', sounds: true, cardSize: 2 });
});

test('scrub: links, paths, e-mails and long keys are hidden', () => {
  const t = scrub('failed https://a.test/x?t=1 at C:\\Users\\me\\g.exe and /home/me/x for me@a.com key ' + 'a'.repeat(40));
  assert.ok(!/https?:|C:\\|\/home|@a\.com|aaaaaaaa/.test(t), t);
});

test('ring keeps only the newest items', () => {
  const r = makeRing(3);
  for (let i = 0; i < 5; i++) r.add('e' + i);
  assert.deepStrictEqual(r.list().map((x) => x.text), ['e2', 'e3', 'e4']);
});

test('report has the version, counts and errors', () => {
  const t = buildReport({ version: '3.4.0', packaged: true, platform: 'win32', games: 12, sources: 2, settings: { theme: 'dark' }, errors: [{ at: 0, text: 'boom' }] });
  assert.match(t, /Version: 3\.4\.0/);
  assert.match(t, /Games: 12, sources: 2/);
  assert.match(t, /theme: dark/);
  assert.match(t, /boom/);
});

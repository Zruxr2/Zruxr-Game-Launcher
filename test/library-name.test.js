const test = require('node:test');
const assert = require('node:assert/strict');
const { libraryName } = require('../sources-parse');

test('download-site junk is stripped from library names', () => {
  assert.equal(libraryName('Ironbound Free Download'), 'Ironbound');
  assert.equal(libraryName('Ironbound Free Download [v1.2.3 + DLC]'), 'Ironbound');
  assert.equal(libraryName('IRONBOUND FREE PC GAME DOWNLOAD'), 'IRONBOUND');
  assert.equal(libraryName('Void Harvest Deluxe Edition Free-Download'), 'Void Harvest Deluxe Edition');
  assert.equal(libraryName('Cinder.Ridge.v1.4.Repack-GRP'), 'Cinder Ridge');
  assert.equal(libraryName('Lanternfall (v2.0 Build 123)'), 'Lanternfall');
});

test('a normal name you typed is left exactly as it is', () => {
  for (const n of ['Hades II', 'Resident Evil - Remastered', 'Stellaris: Federations', 'Half-Life 2 (2004)', 'The Witcher 3: Wild Hunt']) {
    assert.equal(libraryName(n), n);
  }
});

test('never returns an empty name', () => {
  assert.equal(libraryName('Free Download'), 'Free Download');
  assert.equal(libraryName(''), '');
});

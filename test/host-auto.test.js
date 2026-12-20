const test = require('node:test');
const assert = require('node:assert');
const { spotlightScript } = require('../host-auto');

test('the page script is valid JavaScript', () => {
  assert.doesNotThrow(() => new Function(spotlightScript('filekeeper', 'Press "the link" once')));
  assert.doesNotThrow(() => new Function(spotlightScript('filekeeper', '')));
});

test('the hint text cannot break out of the script', () => {
  const evil = '"; window.pwned = 1; //';
  const src = spotlightScript('filekeeper', evil);
  assert.ok(src.includes(JSON.stringify(evil)));
  assert.doesNotThrow(() => new Function(src));
});

test('the script only ever looks for the click-here line, never the main Download button', () => {
  const src = spotlightScript('filekeeper', '');
  assert.ok(!/download-button/.test(src.replace(/Free download[^\n]*/g, '')));
});

test('auto mode: valid script, shows "Downloading" and only ever points at the click-here link', () => {
  const src = spotlightScript('filekeeper', 'x', { auto: true });
  assert.doesNotThrow(() => new Function(src));
  assert.ok(/const AUTO = true/.test(src));
  assert.ok(/Downloading/.test(src));
  assert.ok(/__zrClickPoint/.test(src));
  assert.ok(/\^click here/.test(src.split('__zrClickPoint = ')[1]));
  assert.ok(/const AUTO = false/.test(spotlightScript('filekeeper', 'x')));
});

test('quiet mode: the script reports its progress and can be told to show itself', () => {
  const src = spotlightScript('filekeeper', 'x', { auto: true, hidden: true });
  assert.doesNotThrow(() => new Function(src));
  assert.ok(/const HIDDEN = true/.test(src));
  assert.ok(/__zrState/.test(src) && /__zrReveal/.test(src));
  assert.ok(/const HIDDEN = false/.test(spotlightScript('filekeeper', 'x', { auto: true })));
});

test('the page script reports the countdown and a missing file', () => {
  const src = spotlightScript('filekeeper', 'x', { auto: true, hidden: true });
  assert.ok(/count: m \? Number/.test(src) && /missing:/.test(src));
});

// Starts the real app, opens every tab and fails if the page throws an error.
// Used by the "Smoke test" job in .github/workflows/ci.yml. Run it yourself with:
//   npm i --no-save playwright-core && node scripts/smoke.js
const { _electron: electron } = require('playwright-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zruxr-smoke-'));
  const shots = path.join(process.cwd(), 'smoke-shots');
  fs.mkdirSync(shots, { recursive: true });
  const app = await electron.launch({ args: ['.', `--user-data-dir=${profile}`] });
  const errors = [];
  const win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(e.message));
  win.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await win.waitForLoadState('domcontentloaded');
  await win.waitForTimeout(4000); // splash, first draw
  await win.screenshot({ path: path.join(shots, 'start.png') });

  const tabs = await win.$$eval('.tab[data-tab]', (els) => els.map((e) => e.dataset.tab));
  console.log('tabs found:', tabs.join(', ') || '(none)');
  if (!tabs.length) errors.push('no tabs found');
  for (const t of tabs) {
    const btn = await win.$(`.tab[data-tab="${t}"]`);
    if (!btn || !(await btn.isVisible())) continue;
    await btn.click();
    await win.waitForTimeout(800);
    await win.screenshot({ path: path.join(shots, `tab-${t}.png`) });
  }
  await app.close();
  if (errors.length) {
    console.error('Smoke test FAILED:\n' + [...new Set(errors)].map((e) => ' - ' + e).join('\n'));
    process.exit(1);
  }
  console.log('Smoke test passed.');
})().catch((e) => { console.error(e); process.exit(1); });

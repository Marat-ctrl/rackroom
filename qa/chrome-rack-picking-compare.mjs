import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const fixtureModule = process.env.RACKROOM_FIXTURE_SIM
  ? pathToFileURL(resolve(process.env.RACKROOM_FIXTURE_SIM)).href : new URL('../sim.mjs', import.meta.url).href;
const {newGame, dispatch, encode} = await import(fixtureModule);

const [bundle = 'backups/Rackroom-1.4.html', out = '/tmp/rackroom15/baseline'] = process.argv.slice(2);
const url = /^(file|https?):/.test(bundle) ? bundle : pathToFileURL(resolve(bundle)).href;
await mkdir(out, { recursive: true });

const g = newGame();
g.cash = g.openingCash = 1800;
const act = (action, spec = {}) => assert.equal(dispatch(g, action, spec), null);
act('hall');
for (const [slot, kind] of ['rack', 'feed', 'cool', 'net'].entries()) act('build', { kind, slot });
const rack = g.systems[g.room].units[0].id;
act('buy', {kind: 'gpu-used', rack, u: 0});
act('buy', {kind: 'gpu-efficient', rack, u: 8});

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const results = [];
try {
  for (const width of (process.env.RACKROOM_QA_WIDTHS ?? '1440,1460').split(',').map(Number)) {
    const context = await browser.newContext({ viewport: {width, height: 940}, offline: url.startsWith('file:') });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    const click = selector => page.locator(selector).first().click({timeout: 5000});
    try {
      await page.addInitScript(saved => localStorage.setItem('rackroom.save.2', saved), encode(g));
      await page.goto(url);
      const canvas = page.locator('.stage canvas').first();
      await canvas.waitFor();
      
      await click('[data-speed="0"]');
      await click('[data-yard-slot="0"]');
      await click('[data-action=rackShop]');
      await click('[data-action=inspect]');
      await canvas.scrollIntoViewIfNeeded();
      const stage = await canvas.boundingBox();
      assert.ok(stage);
      await page.screenshot({path: resolve(out, `rack-close-${width}.png`)});
      const result = { width, stage, errors, hits: {}, probes: [] };
      results.push(result);

      for (const y of [.79, .57, .86, .72, .70, .83, .62, .89, .76, .92, .69, .66, .95, .63, .51]) {
        if (Object.keys(result.hits).length === 2) break;
        for (const x of [.49, .53, .45, .56, .57]) {
          if (!await page.locator('[data-action=inspectRig]').count()) {
            await click('[data-tab=build]');
            await click('[data-yard-slot="0"]');
            await click('[data-action=rackShop]');
            await canvas.scrollIntoViewIfNeeded();
          }
          const screen = {x: stage.x + stage.width * x, y: stage.y + stage.height * y};
          const target = await page.evaluate(({x, y}) => document.elementFromPoint(x, y)?.tagName, screen);
          if (target !== 'CANVAS') {
            result.probes.push({x, y, target});
            continue;
          }
          await page.mouse.click(screen.x, screen.y);
          const title = await page.locator('#panel .focus-block h2').allTextContents();
          result.probes.push({x, y, title});
          for (const name of title) if (['GPU Б/У', 'GPU 16 ГБ'].includes(name)) result.hits[name] ??= {x, y};
          if (Object.keys(result.hits).length === 2) break;
        }
      }
      console.log(width, JSON.stringify(result.hits), `${result.probes.length} probes`, errors);
    } finally { await context.close(); }
  }
} finally {
  await writeFile(resolve(out, 'rack-picking.json'), JSON.stringify(results, null, 2));
  await browser.close();
}
for (const {width, hits, errors} of results) {
  assert.deepEqual(errors, [], String(width));
  assert.deepEqual(Object.keys(hits).sort(), ['GPU 16 ГБ', 'GPU Б/У'], `Both devices must be clickable at ${width}×940`);
}

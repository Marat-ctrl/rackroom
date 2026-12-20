import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [bundle = 'backups/Rackroom-1.4.html', out = '/tmp/rackroom15/baseline'] = process.argv.slice(2);
const url = /^(file|https?):/.test(bundle) ? bundle : pathToFileURL(resolve(bundle)).href;
const fixtureModule = process.env.RACKROOM_FIXTURE_SIM
  ? pathToFileURL(resolve(process.env.RACKROOM_FIXTURE_SIM)).href : new URL('../sim.mjs', import.meta.url).href;
const {newGame, dispatch, encode} = await import(fixtureModule);
const g = newGame();
g.cash = g.openingCash = 6000;
const act = (action, spec = {}) => assert.equal(dispatch(g, action, spec), null);
act('hall');
for (const [slot, kind] of ['rack','rack','cool','feed','net','ups','rack','rack'].entries()) act('build', {kind, slot});
for (const rack of g.systems[g.room].units.filter(unit => unit.kind === 'rack')) {
  act('buy', {kind:'gpu-used',rack:rack.id,u:0});
  act('buy', {kind:'asic',rack:rack.id,u:4});
}
const browser = await chromium.launch({
  executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding'],
});
await mkdir(out, {recursive:true});
const viewport = {width:1460,height:940};
const context = await browser.newContext({viewport,deviceScaleFactor:2,offline:url.startsWith('file:')});
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
const result = {viewport,dpr:2,fixture:{racks:4,devices:8,equipment:8},modes:{},errors};
const canvas = page.locator('.stage canvas').first();

try {
  await page.addInitScript(saved => {
    localStorage.setItem('rackroom.save.2',saved);
    window.qaDraws = 0;
    for (const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) {
      const draw = WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name] = function (...args) {
        window.qaDraws++;
        return draw.apply(this,args);
      };
    }
  },encode(g));
  await page.goto(url);
  await canvas.waitFor();
  await page.locator('[data-speed="0"]').click();
  result.renderer = await canvas.evaluate(el => {
    const gl = el.getContext('webgl2');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  });
  for (const mode of ['standard','eco']) {
    if (mode === 'eco') await page.locator('[data-action=eco]').click();
    await page.locator('[data-action=camera]').click();
    await page.waitForTimeout(500);
    await page.screenshot({path:resolve(out,`hall-${mode}.png`)});
    const before = await canvas.evaluate(el => ({width:el.width,height:el.height,draws:window.qaDraws}));
    await page.waitForTimeout(850);
    const idleDraws = await page.evaluate(() => window.qaDraws) - before.draws;
    const samples = [];
    for (let n = 0; n < 3; n++) {
      await page.locator('[data-action=camera]').click();
      await page.waitForTimeout(550);
      const box = await canvas.boundingBox();
      const cx = box.x + box.width * .55, cy = box.y + box.height * .50;
      await page.mouse.move(cx,cy);
      await page.mouse.down();
      const measure = page.evaluate(() => new Promise(resolve => {
        const draws = window.qaDraws;
        const start = performance.now();
        const deltas = [];
        let last = start;
        function frame(time) {
          if (time > last) deltas.push(time-last);
          last = time;
          if (time-start < 1100) requestAnimationFrame(frame);
          else resolve({elapsed:time-start,ticks:deltas.length,draws:window.qaDraws-draws});
        }
        requestAnimationFrame(frame);
      }));
      for (let i=1;i<=12;i++) {
        await page.mouse.move(cx+i*11,cy+Math.sin(i*.22)*38);
        await page.waitForTimeout(48);
      }
      await page.mouse.up();
      samples.push(await measure);
    }
    result.modes[mode] = {width:before.width,height:before.height,pixels:before.width*before.height,idleDraws,samples};
  }
  assert.equal(errors.length,0);
  assert.ok(result.modes.standard.pixels > result.modes.eco.pixels);
  assert.ok(Object.values(result.modes).every(mode=>mode.samples.every(n=>n.draws>0)));
} finally {
  await writeFile(resolve(out,'hall-benchmark.json'),JSON.stringify(result,null,2));
  await browser.close();
}
console.log(JSON.stringify(result));

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const browser=await chromium.launch({
  executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true
});

try{
  const page=await browser.newPage({viewport:{width:520,height:280}});
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.setContent(`<button id="outside">Старт</button><dialog id="shop" style="width:160px;height:76px;overflow:hidden">
    <form id="order"><label>Счёт<select name="account"><option value="wallet">Кошелёк</option>
    <option value="closed" disabled>Закрытый счёт</option><option value="reserve" data-hint="Отдельный баланс">Резерв</option>
    <option value="main">Основной</option></select></label><button id="pay">Оплатить</button>
    <input type="file" id="import"></form></dialog>`);
  const source=await readFile(new URL('../game-controls.mjs',import.meta.url),'utf8');
  await page.addStyleTag({content:await readFile(new URL('../public/game-controls.css',import.meta.url),'utf8')});
  await page.addScriptTag({content:source.replaceAll('export function ','function ')+`
  installGameControls();
  window.confirmGame=confirmGame;
  window.eventTrail=[];
  for(const name of ["input","change"])document.addEventListener(name,event=>eventTrail.push([name,event.target.value]));
  document.querySelector("#order").addEventListener("submit",event=>event.preventDefault());
  document.querySelector("#shop").showModal();`});

  const select=page.locator('select');
  const list=page.getByRole('listbox');
  await select.click();
  assert.ok(await list.isVisible(),'custom list opens on a trusted click');
  assert.equal(await list.evaluate(node=>node.parentElement.id),'shop');
  assert.equal(await list.evaluate(node=>node.matches(':popover-open')),true);
  assert.ok(await list.getByText('Отдельный баланс').isVisible());
  assert.equal(await list.getByText('Закрытый счёт').locator('..').locator('..').getAttribute('aria-disabled'),'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await select.inputValue(),'reserve');
  assert.equal(await select.evaluate(node=>node===document.activeElement),true);
  assert.deepEqual(await page.evaluate(()=>[...new FormData(document.querySelector('#order'))].find(([name])=>name==='account')) ,['account','reserve']);
  assert.deepEqual(await page.evaluate(()=>eventTrail),[['input','reserve'],['change','reserve']]);

  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Escape');
  assert.equal(await list.count(),0);
  assert.equal(await select.inputValue(),'reserve');
  assert.equal(await page.locator('#shop').evaluate(node=>node.open),true);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  assert.equal(await list.count(),0);
  assert.equal(await page.locator('#pay').evaluate(node=>node===document.activeElement),true);

  await page.evaluate(()=>{
    window.promptAnswer=window.confirmGame('Потратить 100?',{approve:'Потратить'});
    window.secondAttempt=window.confirmGame('Другой запрос');
  });
  assert.equal(await page.evaluate(()=>secondAttempt),false);
  assert.equal(await page.getByRole('dialog',{name:'Подтверждение'}).count(),1);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>promptAnswer),false);
  await page.evaluate(()=>{window.promptAnswer=window.confirmGame('Потратить 100?',{approve:'Потратить'});});
  await page.getByRole('button',{name:'Потратить'}).click();
  assert.equal(await page.evaluate(()=>promptAnswer),true);
  assert.equal(await page.locator('#pay').evaluate(node=>node===document.activeElement),true);
  await select.click();
  await list.getByRole('option',{name:'Основной'}).click();
  assert.equal(await select.inputValue(),'main');
  assert.deepEqual(await page.evaluate(()=>eventTrail),[
    ['input','reserve'],['change','reserve'],['input','main'],['change','main']
  ]);
  await select.click();
  await page.locator('#pay').click();
  assert.equal(await list.count(),0);
  assert.equal(await select.inputValue(),'main');

  await select.click();
  await select.evaluate(node=>node.replaceWith(node.cloneNode(true)));
  await list.waitFor({state:'detached'});
  assert.equal(await page.locator('#import').getAttribute('type'),'file');
  assert.deepEqual(errors,[]);
  console.log('Chrome: custom select, modal owner, option descriptions, keyboard, form submission, focus, confirmations.');
}finally{
  await browser.close();
}

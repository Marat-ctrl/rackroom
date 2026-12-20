import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {decode,dispatch,encode,finance,newGame} from '../sim.mjs';

const [bundle,out='/tmp/rackroom18-bank-qa']=process.argv.slice(2);
if(!bundle)throw Error('Usage: node qa/chrome-18-bank.mjs /path/to/Играть.html [output-dir]');
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[];
try {
  const g=newGame();
  g.cash=g.openingCash=700;
  assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:0}),null);
  delete g.net;
  const c=await b.newContext({viewport:{width:1460,height:940},offline:true,colorScheme:'light'});
  const p=await c.newPage();
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>{
    if(!sessionStorage.getItem('qa18bank')){
      localStorage.setItem('rackroom.save.2',saved);sessionStorage.setItem('qa18bank','1');
    }
    let clock=performance.now(), pump=null;
    Object.defineProperty(performance,'now',{value:()=>clock});
    Object.defineProperty(document,'hidden',{value:false});
    const native=setInterval.bind(window);
    window.setInterval=(cb,ms,...a)=>{
      if(ms===125&&!pump){pump=()=>cb(...a);return 123456;}
      return native(cb,ms,...a);
    };
    globalThis.bankAdvance=count=>{for(let i=0;i<count;i++){clock+=312.5;pump();}};
  },encode(g));
  const read=()=>p.evaluate(()=>localStorage.getItem('rackroom.save.2')).then(decode);
  const pause=()=>p.locator('[data-speed="0"],[data-net-speed="0"]').filter({visible:true}).last().click();
  const advance=async hours=>{
    await p.locator('[data-speed="4"]').filter({visible:true}).last().click();
    await p.evaluate(n=>window.bankAdvance(n),Math.round(hours*8));
    await pause();
    await p.evaluate(()=>window.bankAdvance(12));
  };
  const pageOpen=()=>p.locator('[data-action=internet]').filter({visible:true}).first().click();
  const openBank=async()=>{
    await pageOpen();
    await p.locator('#internet .net-tabs [data-net-page="bank"]').click();
  };
  const form=key=>p.locator('form[data-net-action="'+key+'"]');
  const submit=selector=>selector.getByRole('button',{name:/Открыть|Перевести|Применить|Сохранить|Погасить/}).click();
  const select=(selector,name,value)=>selector.locator('[name="'+name+'"]').selectOption(value);
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  await p.goto(pathToFileURL(bundle).href);
  await p.waitForURL(/\/dist\/Rackroom\.html$/);
  if(await p.locator('#front-screen').count()){
    await p.locator('[data-front-action=continue]').click();
    await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  }
await pause();await openBank();

  const openAccount=id=>submit(form('bankOpen').filter({has:p.locator('input[name="account"][value="'+id+'"]')}));
  await openAccount('relay-current');
  await openAccount('north-reserve');
  const transfer=form('bankTransfer');
  await select(transfer,'from','wallet');await select(transfer,'to','relay-current');
  await transfer.locator('[name="amount"]').fill('100.00');
  const old=await transfer.locator('[name="opId"]').inputValue();
  await submit(transfer);
  let live=await read();
  assert.equal(live.cash,430);
  assert.equal(live.net.banks.accounts['relay-current'].cents,10000);
  assert.equal(live.net.banks.utility,'wallet');
  await transfer.evaluate((el,oldId)=>{
    el.elements.opId.value=oldId;el.elements.from.value='wallet';el.elements.to.value='relay-current';el.elements.amount.value='100';
    el.requestSubmit();
  },old);
  live=await read();assert.equal(live.cash,430);
  assert.equal(live.net.banks.accounts['relay-current'].cents,10000);
  const routes=form('bankUtilitySource');await select(routes,'account','relay-current');await submit(routes);
  assert.equal((await read()).net.banks.utility,'relay-current');

  const quote=p.locator('details').filter({has:p.locator('input[name="amount"][value="200"]')});
  await quote.locator('summary').click();await quote.getByRole('checkbox').check();
  await quote.getByRole('button',{name:'Открыть лимит'}).click();
  live=await read();
  assert.equal(live.net.banks.loan.amountCents,20000);
  assert.equal(live.net.banks.accounts['north-credit'].cents,20000);
  assert.equal(live.net.banks.autopay,false);
  await snap('bank-light');
  await p.keyboard.press('Escape');
  await advance(73);
  live=await read();
  assert.ok(live.hour>=72);
  assert.ok(live.net.banks.accounts['relay-current'].cents<10000);
  assert.ok(live.net.journal.some(r=>r.account==='relay-current'&&r.label==='Электричество'));
  assert.equal(live.net.banks.loan.lateCents,300);
  assert.equal(live.net.banks.loan.paidCents,0);
  assert.ok(Math.abs(finance(live).cashDrift)<1e-7);
  const persisted=live.net.banks;
  await p.reload();
  if(await p.locator('#front-screen').count()){await p.locator('[data-front-action=continue]').click();await p.locator('#front-screen[hidden]').waitFor({state:'attached'});}
  await pause();await openBank();
  assert.deepEqual((await read()).net.banks,persisted);
  await p.emulateMedia({colorScheme:'dark'});
  await snap('bank-dark-late');
  await p.locator('.net-card').filter({has:p.getByRole('heading',{name:'Выписка по счетам',exact:true})}).locator('table tbody tr').first().scrollIntoViewIfNeeded();
  await snap('bank-statement');
  const repay=form('bankRepay');
  await select(repay,'account','wallet');await repay.locator('[name="amount"]').fill('5.00');await submit(repay);
  live=await read();assert.equal(live.net.banks.loan.paidCents,500);
  assert.ok(Math.abs(finance(live).cashDrift)<1e-7);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/evidence.json',JSON.stringify({browser:b.version(),offline:true,oldSaveMigrated:true,
    duplicatePrevented:true,route:live.net.banks.utility,utilityBalanceCents:live.net.banks.accounts['relay-current'].cents,
    hour:live.hour,lateChargeCents:live.net.banks.loan.lateCents,manualRepaidCents:live.net.banks.loan.paidCents,
    cashDrift:finance(live).cashDrift,reloadRetained:true},null,2));
  console.log('Chrome: bank forms, duplicate-submit guard, selected utility account, loan, arrears, reload, exact accounting.');
  await c.close();
} finally { await b.close(); }

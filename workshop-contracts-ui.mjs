import {workshopContractRows,workshopOffer} from './workshop-contracts.mjs';

const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const n=x=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(x);
const states={healthy:'Все диски в работе',degraded:'Массив без полного резерва',offline:'Массив недоступен'};
const btn=(action,text,key='',disabled=false)=>'<button data-action="'+action+'"'+(key!==''?' data-key="'+esc(key)+'"':'')+(disabled?' disabled':'')+'>'+text+'</button>';

export function workshopContractPanel(g,{rigId,preview,storage,rigs=[],targetId=null}={}){
  const lease=typeof preview==='function'?preview({rigId}):preview;
  const s=typeof storage==='function'?storage(rigId):storage;
  const alternatives=rigs.filter(r=>r.id!==rigId);
  const targetOptions=alternatives.map(r=>'<option value="'+esc(r.id)+'"'+(targetId===r.id?' selected':'')+'>'+esc(r.name??'Сервер №'+r.id)+'</option>').join('');
  const offer=workshopOffer;
  const history=workshopContractRows(g).filter(r=>r.rigId===rigId).slice(-3).reverse();
  return '<section><h3>Хранилище и договоры</h3>'+
    (s?'<p>'+esc(states[s.state])+' · '+n(s.freeGb)+' ГБ свободно из '+n(s.capacityGb)+' ГБ · '+n(s.iops)+' IOPS · '+n(s.readMBps)+' МБ/с чтения</p>'+
      '<p>Занято: том '+n(s.volumeGb)+' ГБ, резервные копии '+n(s.backupGb)+' ГБ, клиент '+n(s.contractGb)+' ГБ. RAID-зеркало не заменяет копию на другом сервере.</p>'+
      '<div class="table">'+s.drives.map((d,i)=>'<div class="row"><div><b>'+esc(d.name)+'</b><small>'+n(d.wear*100)+'% износа · '+(d.online?'в работе':'неисправен')+'</small></div>'+
        (d.online?'':btn('workshopRebuild','Заменить · $35',i,!!(s.rebuilding||s.job)))+'</div>').join('')+'</div>'+
      (s.rebuilding?'<p class="notice">Восстановление диска: '+n(s.rebuilding.remaining)+' ГБ осталось.</p>':'')+
      (s.snapshot?'<p>Отдельная копия: сервер №'+esc(s.snapshot.targetId)+' · '+n(s.snapshot.gb)+' ГБ · '+(s.snapshot.intact?'доступна':'утрачена')+'.</p>':'')+
      (s.job?'<p class="notice">'+(s.job.kind==='restore'?'Восстановление':'Копирование')+': '+n(s.job.copied)+' / '+n(s.job.gb)+' ГБ. '+esc(s.job.reason)+'</p>':'')+
      (s.lost?'<p class="notice">Рабочие данные потеряны. Замени отказавшие диски и восстанови том из отдельной копии.</p>':'')+
      '<div class="actions">'+(!s.volumeGb?btn('workshopVolume','Создать том','',s.freeGb<16):'')+
      (s.volumeGb?'<label>Сервер для копии <select data-workshop-target><option value="">Выбери сервер</option>'+targetOptions+'</select></label>'+
        btn('workshopBackup','Создать копию','',!targetId||!!s.job||s.lost)+btn('workshopRestore','Восстановить','',!s.snapshot?.intact||!s.lost||!!s.job)+
        btn('workshopDropStorage','Удалить том и копию','',!!(s.job||s.rebuilding||s.contractGb)):'')+'</div>':'<p>Выбери установленный сервер из мастерской.</p>')+
    '<h3>'+offer.name+'</h3><p>'+offer.client+' · $'+n(offer.pay)+' за '+n(offer.hours)+' ч · SLA '+n(offer.sla*100)+'%.</p>'+
    '<p>'+offer.cores+' ядер CPU, '+offer.ramGb+' ГБ ECC, '+offer.capacityGb+' ГБ, '+offer.iops+' IOPS, чтение '+offer.readMBps+' МБ/с, сеть '+offer.networkGbps+' Гбит/с. Более дорогая GPU эти ресурсы не заменяет.</p>'+
    (lease?.error?'<p class="notice">'+esc(lease.error)+'</p>':'')+btn('workshopSign','Принять заказ',rigId??'',!lease||!!lease.error)+
    history.map(c=>'<div class="notice">'+n(c.elapsed)+' / '+n(offer.hours)+' ч · '+n(c.processedGb)+' ГБ · '+n(c.down)+' ч простоя'+(c.status==='active'?'':' · получено $'+n(c.payout)+' · штраф $'+n(c.penalty))+(c.reason?' · '+esc(c.reason):'')+'</div>').join('')+'</section>';
}

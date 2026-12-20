const phases={
  pilot:'Пилот',awaiting:'Ожидает второй зал',production:'Производство',
  complete:'Выполнен',failed:'Не выполнен',cancelled:'Досрочно закрыт',
};
const active=new Set(['pilot','awaiting','production']);
const number=(n,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(n);
const money=n=>number(n)+' $';
const hours=n=>number(Math.max(0,n),1)+' ч';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const button=(text,action,key='',disabled=false,primary=false)=>'<button data-action="'+action+'"'+
  (key?' data-key="'+esc(key)+'"':'')+(disabled?' disabled':'')+(primary?' class="primary"':'')+'>'+text+'</button>';
function specLine(spec){
  if(!spec)return '';
  const storage=spec.key==='gpu'?(spec.gpus??1)+' GPU · от '+spec.vram+' ГБ':(spec.quantity??1)+' × 8U';
  return storage+(spec.kw?' · '+number(spec.kw,1)+' кВт':'')+' · сеть '+number(spec.net||0)
    +(spec.ups?' · ИБП '+hours(spec.ups):'');
}

function fixtures(selectId,room,value,g,{rigs,siteName}){
  if(!value||value.key!=='gpu')return '';
  const available=g.rigs.filter(r=>r.room===room&&['mine','idle'].includes(r.mode)&&!r.tripped&&rigs[r.kind]?.vram>=value.vram);
  if(!available.length)return '<p>В '+esc(siteName(room))+' нет подходящих свободных GPU.</p>';
  return '<label class="select-label" for="'+selectId+'">Выделить GPU второго зала</label><select id="'+selectId+'" data-enterprise-rig>'+
    '<option value="">Не выбрана</option>'+available.map(r=>'<option value="'+r.id+'"'+(r.id===value.selected?' selected':'')+'>'+
      esc(rigs[r.kind].name)+' · '+rigs[r.kind].vram+' ГБ · U'+(r.u+1)+'</option>').join('')+'</select>';
}

export function enterprisePanel(g,options){
  const {offers,preview,rooms,siteName,offerId,selected,rigs,halls}=options;
  const offer=offers.find(entry=>entry.id===offerId)??offers[0];
  const rows=g.enterprise??[];
  const currently=rows.filter(record=>active.has(record.phase));
  const finished=rows.filter(record=>!active.has(record.phase));
  const pickRoom=(index,role)=>'<div><label class="select-label" for="enterprise-room-'+index+'">'+role+'</label>'+
    '<select id="enterprise-room-'+index+'" data-enterprise-room="'+index+'">'+halls.map(room=>'<option value="'+room+'"'+
      (rooms[index]===room?' selected':'')+'>'+esc(siteName(room))+'</option>').join('')+'</select></div>';
  const terms=offer?'<div class="table"><div class="row"><div><b>Пилот</b><small>'+specLine(offer.pilot.colo)+' · '+hours(offer.pilot.hours)+
    ' · SLA '+number(offer.pilot.sla*100)+'%</small></div><strong>'+money(offer.pilot.pay)+'</strong></div>'+
    '<div class="row"><div><b>Производство</b><small>Первый зал остаётся · второй: '+specLine(offer.production.secondary)+' · '+hours(offer.production.hours)+
    ' · SLA '+number(offer.production.sla*100)+'%</small></div><strong>'+money(offer.production.pay)+'</strong></div></div>'+
    (offer.production.handoverHours?'<p class="notice">Особое условие: проверь резервное переключение. Площадка A на час уйдёт в ожидание; B должна работать без остановок.</p>':'')+
    '<p>После пилота есть '+hours(offer.production.window)+' на запуск второго зала. Просрочка: '+money(Math.round(offer.production.pay*(offer.missedRate??.12)))+
    '. Досрочное закрытие: '+number((offer.cancelRate??.18)*100)+'% текущего этапа. При нарушении SLA из выплаты удерживается '+
    '20% плюс 77% доли простоя, максимум 92%.</p>':'';
  const proposal=offer&&halls.length>=2?preview({offerId:offer.id,rooms,ids:selected.offer?[selected.offer]:[]}):null;
  const offerSelection=halls.length>=2&&offer?'<div class="actions">'+offers.map(item=>button(esc(item.name),'enterpriseOffer',item.id,false,item.id===offer.id)).join('')+'</div>'+
    '<h3>'+esc(offer.client)+' · '+esc(offer.name)+'</h3>'+terms+'<div class="split">'+pickRoom(0,'Пилотный зал')+pickRoom(1,'Второй зал')+'</div>'+
    (proposal?.error?'<p class="notice">'+esc(proposal.error)+'</p>':proposal?.secondaryError?
      '<p class="notice">Пилот доступен. Для второго зала: '+esc(proposal.secondaryError)+'</p>':'')+
    button('Подписать пилот','enterpriseSign',offer.id,Boolean(proposal?.error),true):
    '<p class="notice">Открой два машинных зала. Пилот можно подписать, пока второй зал ещё достраивается.</p>';

  function contract(record){
    const waiting=record.phase==='awaiting', phasespec=record.phase==='pilot'?record.offer.pilot:record.offer.production;
    const gpu=selected[record.id];
    const plan=waiting?preview({enterpriseId:record.id,ids:gpu?[gpu]:[]}):null;
    return '<div class="focus-block"><div class="section-head"><div><h3>'+esc(record.offer.name)+'</h3><p>'+
      esc(siteName(record.rooms[0]))+' → '+esc(siteName(record.rooms[1]))+'</p></div><span class="tag">'+(phases[record.phase]??'')+'</span></div>'+
      (waiting?'<p>На запуск: '+hours(record.deadline-g.hour)+'. Первый зал остаётся в резерве.</p>'+
        fixtures('enterprise-gpu-'+esc(record.id),record.rooms[1],{...record.offer.production.secondary,selected:gpu},g,{rigs,siteName})+
        (plan?.error?'<p class="notice">'+esc(plan.error)+'</p>':'')+
        button('Запустить второй зал','enterpriseLaunch',record.id,Boolean(plan?.error),true):
        active.has(record.phase)?'<p>'+hours(record.elapsed)+' из '+hours(phasespec.hours)+' · простой '+hours(record.down)+'</p>':'')+
      (record.phase==='production'&&record.handover?'<div class="notice">'+
        (record.handover.phase==='passed'?'Резервное переключение подтверждено.':
         record.handover.phase==='testing'?'Площадка A в ожидании · проверка '+hours(record.handover.elapsed)+' из '+hours(record.handover.required):
         'Чтобы завершить проект, проверь переключение на площадку B.')+
         (['ready','failed'].includes(record.handover.phase)?'<div class="actions">'+
           button(record.handover.phase==='failed'?'Повторить переключение':'Начать проверку переключения','enterpriseHandover',record.id,
             record.offer.production.hours-record.elapsed<record.handover.required,true)+'</div>':'')+'</div>':'')+
      '<p>Выплачено '+money(record.earned??0)+' · штрафы '+money(record.penalties??0)+'</p>'+
      (record.reason?'<p>'+esc(record.reason)+'</p>':'')+
      (active.has(record.phase)?button('Прервать проект','enterpriseCancel',record.id):'')+'</div>';
  }
  return '<h2>Проекты на два зала</h2><p>Первый зал проходит пилот. После проверки подключишь второй и получишь выплату за работу обоих.</p>'+
    currently.map(contract).join('')+offerSelection+(finished.length?'<h3>История проектов</h3>'+finished.slice(-4).reverse().map(contract).join(''):'');
}

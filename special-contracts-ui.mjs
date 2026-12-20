import {specialOffers,specialRows} from './special-contracts.mjs';

const fmt=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n);
const escape=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const names={'gpu-used':'GPU Б/У','gpu-efficient':'GPU 16 ГБ','gpu-server':'Сервер GPU 48 ГБ'};
const terms={batch:'26 GPU·ч за 18 ч. При срыве дедлайна оплаты нет.',peak:'42 $ за каждый час сверх 140 мс, ещё 18 $ за час простоя. Удержание не выше суммы заказа.',migration:'На переключение 8 ч, нужны 3 ч непрерывного копирования сразу перед переключением. Обрыв обслуживания недопустим.'};
const reasons={delivered:'Условия выполнены',latency:'Оплата снижена за задержку API',deadline:'Не хватило вычислений к дедлайну',copy:'Не было непрерывного окна для репликации',continuity:'Клиент потерял доступ во время переезда'};

function progress(row){
  const {offer:p}=row;
  const time=fmt(row.elapsed)+' / '+fmt(p.hours)+' ч';
  if(row.key==='batch')return fmt(row.progress)+' / '+fmt(p.target)+' GPU·ч · '+time;
  if(row.key==='peak')return time+' · '+fmt(row.breach)+' ч выше '+p.maxLatency+' мс'+(row.peakMs?' · пик '+fmt(row.peakMs)+' мс':'');
  if(row.cutoverDone)return time+' · новый зал активен, исходный освобождён';
  return fmt(row.progress)+' / '+fmt(p.copyRequired)+' ч непрерывного копирования · переключение в '+p.cutover+' ч';
}
export function specialContractPanel(g,{preview,selection={}}={}){
  const history=specialRows(g);
  const offers=specialOffers(g);
  if(!offers.length&&!history.length)return '';
  const pick=offers.find(row=>row.key===selection.key);
  if(typeof preview==='function')preview=pick?preview({...selection,offerId:pick.id}):null;
  const hallOptions=g.systems.flatMap((sys,room)=>Array.isArray(sys.units)?[{sys,room}]:[]);
  const chooser=pick?pick.needs.map((requirement,i)=>{
    const role=pick.key==='migration'?(i?'Зал назначения':'Исходный зал'):'Машинный зал';
    const options=hallOptions.map(({sys,room})=>'<option value="'+room+'" '+(selection.rooms?.[i]===room?'selected':'')+'>'+escape(sys.name??'Зал '+(room+1))+'</option>').join('');
    const candidates=preview?.candidates?.[i]??[];
    const hardware=requirement.key==='gpu'?'<p>'+requirement.gpus+' GPU от '+requirement.vram+' ГБ</p><div class="checklist">'+candidates.map(id=>{
      const rig=g.rigs?.find(r=>r.id===id);
      return '<label><input type="checkbox" data-special-rig="'+i+'" value="'+escape(id)+'" '+((selection.ids?.[i]??[]).includes(id)?'checked':'')+'>'+escape(names[rig?.kind]??'GPU')+' №'+escape(id)+'</label>';
    }).join('')+'</div>':'<p class="hint">8U · '+fmt(requirement.kw)+' кВт · '+fmt(requirement.net)+' ед. сети</p>';
    return '<label>'+role+' <select data-special-room="'+i+'"><option value="">Выбери зал</option>'+options+'</select></label>'+hardware;
  }).join(''):'';
  return '<section><h3>Особые заказы</h3><div class="actions">'+offers.map(row=>'<button data-action="specialPick" data-key="'+row.key+'" aria-pressed="'+(pick?.key===row.key)+'">'+escape(row.name)+'</button>').join('')+'</div>'+
    (pick?'<p>'+escape(pick.description)+'</p><p>'+escape(terms[pick.key])+'</p><p>$'+fmt(pick.pay)+' оплата · $'+fmt(pick.deposit)+' возвратный взнос · '+fmt(pick.hours)+' ч</p>'+chooser+
      (preview?.error?'<p class="notice">'+escape(preview.error)+'</p>':'')+'<button class="primary" data-action="specialSign"'+(!preview||preview.error?' disabled':'')+'>Принять заказ</button>':'')+
    history.slice().reverse().map(row=>'<article class="notice"><strong>'+escape(row.offer.name)+'</strong><p>'+escape(progress(row))+'</p>'+
      (row.reason?'<p>'+escape(reasons[row.reason])+' · получено $'+fmt(row.payout)+(row.penalty?' · удержано $'+fmt(row.penalty):'')+'</p>':'')+'</article>').join('')+'</section>';
}

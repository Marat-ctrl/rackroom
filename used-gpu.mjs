export const usedGpuPrice=126, fanPrice=22, testHours=.75, deliveryHours=2;
const phases=['ordered','delivered','open','installed','testing','diagnosed','repaired','limited','returned','cancelled'];
const pending=['installed','testing','diagnosed'];
export const usedGpuLocks=(g,id)=>id!=null&&g.usedGpu?.rigId===Number(id)&&pending.includes(g.usedGpu.phase);
export const usedGpuTesting=(g,id)=>g.usedGpu?.phase==='testing'&&g.usedGpu.rigId===id;

export function usedGpuAction(g,action,{home,purchase,canTest,cash,note}){
  if(g.scenario||g.challenge||!home)return 'Этот заказ обслуживается за столом в домашней комнате.';
  const card=g.usedGpu;
  if(action==='usedGpuOrder'){
    if(card)return 'Эта карта уже заказана.';
    if(g.rigs.some(r=>r.room===g.room&&r.slot===0))return 'В домашнем ПК уже стоит видеокарта.';
    if(g.cash<usedGpuPrice)return 'На заказ не хватает денег.';
    cash(-usedGpuPrice,'Барахолка: видеокарта');
    g.usedGpu={phase:'ordered',due:g.hour+deliveryHours,rigId:null,progress:0};
    return null;
  }
  if(!card)return 'Сначала закажи карту.';
  const change=phase=>{card.phase=phase;return null;};
  if(action==='usedGpuCancel'&&['ordered','delivered','open'].includes(card.phase)){
    cash(usedGpuPrice,'Барахолка: отмена заказа');
    return change('cancelled');
  }
  if(action==='usedGpuOpen'&&card.phase==='delivered'){
    note('Коробка с видеокартой распакована');
    return change('open');
  }
  if(action==='usedGpuInstall'&&card.phase==='open'){
    const result=purchase();
    if(result.error)return result.error;
    card.rigId=result.id;
    return change('installed');
  }
  if(action==='usedGpuTest'&&card.phase==='installed'){
    const error=canTest(card.rigId);if(error)return error;
    return change('testing');
  }
  if(card.phase==='diagnosed'){
    const rig=g.rigs.find(r=>r.id===card.rigId&&r.room===g.room&&r.mode==='idle');
    if(!rig)return 'Останови домашний ПК перед работой.';
    if(action==='usedGpuRepair'){
      if(g.cash<fanPrice)return 'На новый вентилятор не хватает денег.';
      cash(-fanPrice,'Замена вентилятора видеокарты');
      return change('repaired');
    }
    if(action==='usedGpuLimit'){
      rig.usedGpuLimited=true;
      note('Видеокарта: включён лимит мощности');
      return change('limited');
    }
    if(action==='usedGpuReturn'){
      g.rigs=g.rigs.filter(r=>r!==rig);
      // The order owns the card. Clearing the link prevents refunding any other rig.
      card.rigId=null;
      cash(usedGpuPrice,'Барахолка: возврат видеокарты');
      return change('returned');
    }
  }
  return 'Это действие пока недоступно.';
}

export function tickUsedGpu(g,step,{powered,note}){
  const card=g.usedGpu;
  if(!card)return;
  if(card.phase==='ordered'&&g.hour>=card.due){
    card.phase='delivered';note('Курьер оставил коробку на домашнем столе');
  }
  if(card.phase==='testing'&&powered.has(card.rigId)){
    card.progress=Math.min(testHours,card.progress+step);
    if(card.progress>=testHours){
      card.phase='diagnosed';note('Тест видеокарты: шумит вентилятор под нагрузкой');
    }
  }
}
export function validUsedGpu(g){
  const card=g.usedGpu;
  if(g.rigs.some(r=>r.usedGpuLimited!==undefined&&(r.usedGpuLimited!==true||r.kind!=='gpu-used'||r.id!==card?.rigId||card?.phase!=='limited')))return false;
  if(card===undefined)return true;
  if(!card||typeof card!=='object'||Array.isArray(card)||!phases.includes(card.phase)||g.systems[0]?.site!=='bedroom'||
      !Number.isFinite(card.due)||card.due<deliveryHours||card.due>g.hour+deliveryHours+1e-8||!Number.isFinite(card.progress)||card.progress<0||card.progress>testHours)return false;
  const {phase,rigId,progress}=card;
  if(phase!=='cancelled'&&(phase==='ordered')!==(card.due>g.hour))return false;
  if(['ordered','delivered','open','returned','cancelled'].includes(phase)){
    if(rigId!==null)return false;
  }else if(!Number.isSafeInteger(rigId)||rigId<=0||rigId>=g.nextId)return false;
  const linked=g.rigs.find(r=>r.id===rigId);
  if(pending.includes(phase)&&(!linked||linked.kind!=='gpu-used'||linked.room!==0||linked.slot!==0||linked.placement||linked.mode!=='idle'))return false;
  if(phase==='limited'&&linked?.usedGpuLimited!==true&&linked)return false;
  if(phase==='testing')return progress<testHours;
  return progress===(['diagnosed','repaired','limited','returned'].includes(phase)?testHours:0);
}

const profiles=['gpu','cpu','disk','api'];
const done=(g,key)=>Object.hasOwn(g.campaign?.done??{},key);
const installed=g=>g.workshop?.builds?.some(b=>Number.isSafeInteger(b.rigId)&&g.rigs?.some(r=>r.id===b.rigId));
const badge=(id,group,title,detail,check,goal=1)=>Object.freeze({id,group,title,detail,check,goal});
export const achievements=Object.freeze([
  badge('first-rig','start','Первое устройство','Установи первую ферму, видеокарту или готовый сервер.',g=>g.marks?.bought||g.rigs?.length>0),
  badge('used-card','start','Проверено под нагрузкой','Заверши диагностику карты с барахолки. Возврат после теста тоже считается.',g=>['diagnosed','repaired','limited','returned'].includes(g.usedGpu?.phase)),
  badge('garage','start','Из комнаты в гараж','Открой гараж после первой продажи добычи.',g=>g.systems?.some(s=>s.site==='garage')||done(g,'garage')),
  badge('hall','site','Первый машинный зал','Открой собственный машинный зал.',g=>g.systems?.some(s=>Array.isArray(s.units))),
  badge('custom','site','Сборка своими руками','Собери устройство из компонентов и установи его на площадке.',installed),
  badge('provider','site','Своя линия','Дождись активации отдельного тарифа провайдера.',g=>g.systems?.some(s=>s.provider?.active&&!s.provider.suspended)),
  badge('first-payment','business','Первый клиент рассчитался','Доведи договор до положительной выплаты. Одного подписания недостаточно.',
    g=>done(g,'settlement')||g.operations?.rental?.income>0),
  badge('incident','business','Клиент не заметил сбоя','Продержи клиента онлайн во время инцидента и закрой договор без штрафа.',g=>done(g,'incident')),
  badge('model-ready','models','Модель готова','Заверши обучение хотя бы одной модели.',g=>g.models?.some(m=>['ready','live'].includes(m.phase))||g.marks?.served),
  badge('api-live','models','API в эфире','Разверни обученную модель на своих GPU.',g=>g.models?.some(m=>m.phase==='live')||g.marks?.served),
  badge('subscription','models','Оплаченная подписка','Получи первую положительную выплату по подписке на модель.',
    g=>g.models?.some(m=>m.billing?.subscriptionEarned>0)),
  badge('gpu-bench','bench','Графика проверена','Доведи GPU-тест на стенде до результата.',(_g,measured)=>measured.has('gpu')),
  badge('disk-bench','bench','Накопитель под лупой','Заверши тест накопителя на стенде.',(_g,measured)=>measured.has('disk')),
  badge('bench-set','bench','Полный прогон','Заверши по одному тесту каждого типа: GPU, CPU и память, диск, API.',
    (_g,measured)=>measured.size,profiles.length),
  badge('day-sla','business','Сутки по SLA','Заверши суточный контракт с выполненным SLA, любым из двух способов.',g=>g.dayContract?.phase==='won')
]);
const keys=new Set(achievements.map(a=>a.id));
const validRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const counted=(g,state=g.achievements)=>{
  const seen=new Set(state?.profiles??[]);
  for(const entry of g.bench?.history??[])if(entry.status==='finished'&&profiles.includes(entry.profile))seen.add(entry.profile);
  return seen;
};
function progress(entry,g,measured){
  if(g.scenario||g.challenge)return 0;
  const amount=entry.check(g,measured);
  return Math.max(0,Math.min(entry.goal,Number(amount)||0));
}
export function syncAchievements(g,{silent=false}={}){
  if(g.scenario||g.challenge)return [];
  const first=g.achievements===undefined;
  const state=g.achievements??={earned:{},profiles:[]};
  const measured=counted(g,state);
  if(measured.size!==state.profiles.length)state.profiles=profiles.filter(profile=>measured.has(profile));
  const newly=[];
  for(const entry of achievements){
    if(Object.hasOwn(state.earned,entry.id)||progress(entry,g,measured)<entry.goal)continue;
    state.earned[entry.id]=first?null:g.hour;
    if(!first&&!silent)newly.push(entry.title);
  }
  return newly;
}
export function achievementProgress(g){
  const legacy=g.achievements===undefined&&!g.challenge&&!g.scenario;
  const earned=g.achievements?.earned??{}, measured=counted(g);
  const rows=achievements.map(entry=>{
    const amount=progress(entry,g,measured);
    const unlocked=Object.hasOwn(earned,entry.id)||(legacy&&amount===entry.goal);
    const {check:_,...details}=entry;
    return {...details,earned:unlocked,hour:earned[entry.id]??null,progress:unlocked?entry.goal:amount};
  });
  return {rows,earned:rows.filter(entry=>entry.earned).length,total:rows.length};
}
export function validateAchievements(g){
  const state=g.achievements;
  if(state===undefined)return true;
  if(g.scenario||g.challenge||!validRecord(state)||!validRecord(state.earned)||!Array.isArray(state.profiles)||
      state.profiles.length>profiles.length||new Set(state.profiles).size!==state.profiles.length||
      !state.profiles.every(profile=>profiles.includes(profile)))return false;
  return Object.entries(state.earned).every(([id,hour])=>keys.has(id)&&
    (hour===null||(Number.isFinite(hour)&&hour>=0&&hour<=g.hour+1e-8)));
}

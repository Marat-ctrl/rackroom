// Fictional customer contracts. The displayed IDs only identify orders in this save.
export const clients=[
  {name:'Бюро «Линия»',quota:120,hours:24,rate:8,factor:.85},
  {name:'Курьер 24',quota:600,hours:48,rate:18,factor:.74},
  {name:'Медиа «Спектр»',quota:2400,hours:72,rate:48,factor:.62}
];
export const keyState=(order,hour)=>!order?'Заявка':order.revoked?'Отозван':order.used>=order.quota?'Выполнен':order.end<=hour?'Срок истёк':'Активен';
export const keyPrice=(m,base,i)=>Math.round(base*clients[i].factor*(.65+m.score/200)*100)/100;
export function keyAction(m,hour,index,action,price){
  if(!m||!Number.isInteger(index)||!clients[index])return 'Выбери проект и клиента.';
  const old=m.keys?.[index];
  if(action==='revokeKey'){
    if(keyState(old,hour)!=='Активен')return 'Ключ уже закрыт.';
    old.revoked=true;
    return null;
  }
  if(m.phase!=='live'||m.billing?.mode==='subscription')return 'Запусти модель и включи продажи API.';
  if(old&&old.end>hour)return 'Новая заявка появится после окончания договора.';
  m.keys??=Array(clients.length).fill(null);
  const {hours,quota}=clients[index];
  m.keys[index]={serial:(old?.serial??0)+1,start:hour,end:hour+hours,quota,used:0,price:keyPrice(m,price,index),revoked:false};
  return null;
}
export function serveKeys(m,hour,step,capacity){
  let served=0,payment=0;
  if(m.billing?.mode==='subscription')return {served,payment};
  for(const [i,k] of (m.keys??[]).entries()){
    if(!k||k.revoked)continue;
    const duration=Math.max(0,Math.min(hour,k.end)-Math.max(hour-step,k.start));
    const completed=Math.max(0,Math.min(clients[i].rate*duration,k.quota-k.used,capacity-served));
    k.used+=completed;
    served+=completed;
    payment+=completed*k.price;
  }
  if(payment>0){
    m.keyIncome=(m.keyIncome??0)+payment;
    m.keyRequests=(m.keyRequests??0)+served;
  }
  return {served,payment};
}
export function validKeys(m,hour,base){
  if(m.keys===undefined)return m.keyIncome===undefined&&m.keyRequests===undefined;
  if(!['ready','live'].includes(m.phase)||!Array.isArray(m.keys)||m.keys.length!==clients.length)return false;
  const income=m.keyIncome??0,requests=m.keyRequests??0;
  if(!Number.isFinite(income)||income<0||income>(m.billing?.apiEarned??m.earned)+1e-6||
    !Number.isFinite(requests)||requests<0||requests>m.requests+1e-6)return false;
  return m.keys.every((k,i)=>k===null||k&&Number.isSafeInteger(k.serial)&&k.serial>0&&
    Number.isFinite(k.start)&&k.start>=0&&k.start<=hour&&k.end===k.start+clients[i].hours&&
    k.quota===clients[i].quota&&Number.isFinite(k.used)&&k.used>=0&&k.used<=k.quota&&
    k.price===keyPrice(m,base,i)&&typeof k.revoked==='boolean');
}

import {dispatch} from './sim.mjs';
export const credits=[1000,10000,100000];
export function adminCommand(g,command){
  if(g.scenario||g.challenge)return 'Недоступно в испытаниях и сценариях.';
  if(command==='stop'){
    let count=0;
    for(const rig of g.rigs){
      if(rig.mode==='mine'&&!dispatch(g,'mode',{id:rig.id,mode:'idle'}))count++;
    }
    return 'Остановлено устройств: '+count;
  }
  const amount=Number(command);
  if(!credits.includes(amount))return 'Неизвестная команда';
  g.cash+=amount;
  g.ledger.unshift({hour:g.hour,label:'Админ · пополнение кассы',sum:amount});
  g.ledger.length=Math.min(g.ledger.length,110);
  return 'Добавлено '+amount.toLocaleString('ru-RU')+' $';
}

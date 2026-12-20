// Each outcome is equiprobable. Multipliers include the stake, in hundredths.
const sequence=n=>Array.from({length:n},(_,i)=>i);
const choices=labels=>Object.fromEntries(labels.map((label,i)=>[String(i),label]));
const dice='⚀⚁⚂⚃⚄⚅',suits='♠♥♣♦',fruit='◆★●☽';
const game=(name,icon,rule,options,results,rate)=>({name,icon,rule,options,results,rate});
const pick=rate=>(r,g)=>r===Number(g)?rate:0;
export const tables={
  color:game('Два цвета','◩','Одна из двух карт. Шанс 50% · ×1,98.',{red:'Красный',blue:'Синий'},['red','blue'],(r,g)=>r===g?198:0),
  reels:game('Три барабана','★','Четыре символа на каждом барабане. Пара ×1,40 · три одинаковых ×3,24.',{spin:'Пара или тройка'},sequence(64),r=>{
    const n=new Set([r%4,Math.floor(r/4)%4,Math.floor(r/16)]).size;
    return n===1?324:n===2?140:0;
  }),
  sum:game('Семёрка','⚄','Сумма двух костей. Ровно 7 даёт ×5,94, ниже или выше даёт ×2,37.',choices(['Меньше 7','Ровно 7','Больше 7']),sequence(36),(r,g)=>{
    const x=Math.sign(r%6+Math.floor(r/6)-5)+1;
    return x===Number(g)?(x===1?594:237):0;
  }),
  suit:game('Масти','♠','Угадай масть карты. Шанс 1 из 4 · ×3,96.',choices(['♠ Пики','♥ Червы','♣ Трефы','♦ Бубны']),sequence(52),(r,g)=>pick(396)(r%4,g)),
  wheel:game('Мини-рулетка','◉','Сектора от 0 до 12. Чёт или нечёт ×2,14. Ноль выигрывает отдельно ×12,87.',choices(['Чёт','Нечёт','Ноль']),sequence(13),(r,g)=>r?pick(214)(r%2,g):g==='2'?1287:0),
  dice:game('Кубик','⚅','Выбери грань. Шанс 1 из 6 · ×5,94.',choices([...dice]),sequence(6),pick(594)),
  lotto:game('Лото','◎','Из пяти шаров выходят два разных. Найди среди них свой · ×2,47.',choices(['1','2','3','4','5']),sequence(20),(r,g)=>balls(r).includes(+g)?247:0),
  race:game('Гонка GPU','⚑','Поставь на победителя. Шансы трёх дорожек равны · ×2,97.',choices(['Медь','Хром','Неон']),sequence(6),(r,g)=>pick(297)(r%3,g)),
  plinko:game('Плинко','⠿','Четыре развилки. Края ×7,92 · боковые ячейки ×1,98 · центр ×2,64.',choices(['Края','Боковые','Центр']),sequence(16),(r,g)=>pick([792,198,264][+g])(2-Math.abs(bin(r)-2),g))
};
const balls=r=>[r%5,(r%5+1+Math.floor(r/5))%5];
const bin=r=>r.toString(2).split('1').length-1;
export const payoutFor=(game,r,g,stake)=>Math.floor(game.rate(r,g)*stake/100);
export function validRound(row){
  const id=row.game===undefined?'color':row.game;
  if(typeof id!=='string'||!Object.hasOwn(tables,id))return false;
  const t=tables[id];
  return typeof row.guess==='string'&&Object.hasOwn(t.options,row.guess)&&t.results.includes(row.result)&&row.payout===payoutFor(t,row.result,row.guess,row.stake);
}
export function resultLabel(id,r){
  switch(id){
    case 'color':return 'Выпал '+tables.color.options[r].toLowerCase();
    case 'reels':return [r%4,Math.floor(r/4)%4,Math.floor(r/16)].map(i=>fruit[i]).join('  ');
    case 'sum':return dice[r%6]+' '+dice[Math.floor(r/6)]+' = '+(2+r%6+Math.floor(r/6));
    case 'suit':return '23456789ТJQKA'[Math.floor(r/4)].replace('Т','10')+suits[r%4];
    case 'dice':return dice[r];
    case 'lotto':return balls(r).map(x=>x+1).join(' · ');
    case 'race':return [r%3,(r%3+(r<3?1:2))%3,(r%3+(r<3?2:1))%3].map(x=>tables.race.options[x]).join(' › ');
    case 'plinko':return sequence(5).map(x=>x===bin(r)?'●':'○').join(' ');
    default:return String(r);
  }
}

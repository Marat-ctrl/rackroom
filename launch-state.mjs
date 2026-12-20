export function findCheckpoint(storage,keys,decode){
  let raw=null,key=null;
  try{
    for(const option of keys){
      raw=storage.getItem(option);
      if(raw===null)continue;
      key=option;
      return {game:decode(raw),raw,key,error:null};
    }
    return {game:null,raw:null,key,error:null};
  }catch{
    return {game:null,raw,key,error:raw===null?'Не удалось открыть хранилище браузера.':'Не удалось прочитать сохранение. Его файл не изменён.'};
  }
}
export function checkpointDetails(game,scenarioTitle){
  if(!game)return null;
  const system=game.systems[game.room];
  const hall=Array.isArray(system?.units);
  const number=hall?game.systems.slice(0,game.room+1).filter(s=>Array.isArray(s.units)).length:0;
  return {site:hall?'Машинный зал '+String(number).padStart(2,'0'):system?.site==='bedroom'?'Обычная комната':'Гараж',
    day:1+Math.floor(game.hour/24),kind:scenarioTitle??'Основная игра'};
}
export const frameDelta=(now,last,suspended)=>suspended?0:Math.min(.4,Math.max(0,(now-last)/1000));
export const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));

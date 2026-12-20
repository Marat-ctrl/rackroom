import {partImage} from './art-image.mjs';
import {garagePrice,garageUnlocked,isBedroom,market,rigs} from './sim.mjs';

const choices=Object.freeze([
  Object.freeze({id:'gpu-used',label:'Дешевле на старте',category:'gpu',family:'basic',lengthMm:186,watts:165,visual:{width:186,depth:106,height:41,style:1,cells:2}}),
  Object.freeze({id:'gpu-compact',label:'Меньше расход света',category:'gpu',family:'compact',lengthMm:217,watts:100,visual:{width:217,depth:79,height:21,style:0,cells:1}})
]);
const format=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const money=value=>format.format(value)+' $';
const startingRoom=g=>isBedroom(g)&&!garageUnlocked(g)&&!g.scenario&&!g.challenge;
const localRig=g=>g.rigs.find(r=>r.room===g.room);

export function starterPanel(g,{tips=true}={}){
  if(!tips||!startingRoom(g)||localRig(g))return '';
  return '<section class="starter-path"><h3>Выбери первую видеокарту</h3><div class="starter-grid">'+
    choices.map(card=>{
      const gear=rigs[card.id];
      return '<article class="starter-product">'+partImage(card)+'<small>'+card.label+'</small><strong>'+gear.name+'</strong>'+
        '<span>'+gear.vram+' ГБ памяти · '+Math.round(gear.kw*1000)+' Вт</span>'+
        '<button type="button" class="primary" data-action="buy" data-key="'+card.id+'"'+
        (g.cash<gear.price?' disabled title="Не хватает денег"':'')+'>Купить и установить · '+money(gear.price)+'</button></article>';
    }).join('')+'</div></section>';
}

export function firstRunHint(g){
  if(!startingRoom(g))return null;
  const rig=localRig(g);
  if(!rig)return {step:'1 / 4',title:'Поставь карту в домашний ПК',body:'Корпус уже на столе. Выбери карту в панели «Железо».',action:'Выбрать карту'};
  if(!g.marks.mined)return {step:'2 / 4',title:rig.mode==='mine'?'Дождись первой добычи':'Включи майнинг',
    body:rig.mode==='mine'?'Первые монеты и расход света появятся после игрового тика.':'Нажми «Майнить». На экране ПК появится работающая консоль.',action:'К домашнему ПК'};
  if(!g.marks.sold||g.cash<garagePrice){
    const value=market(g);
    const unsold=(g.alt*value.altToBtc+g.btc)*value.btc;
    const left=Math.max(0,garagePrice-g.cash);
    return {step:'3 / 4',title:'Продай добычу и накопи на гараж',
      body:(left>.01?'До переезда не хватает '+money(left)+'. ':'На переезд уже хватает. ')+
        (unsold>=.01?'В монетах сейчас примерно '+money(unsold)+'. ':'')+'Обменяй RCK на BTC, затем продай BTC.',action:'К обмену'};
  }
  return {step:'4 / 4',title:'Переезжай в гараж',body:'Там шесть мест для ферм. ПК можно оставить в комнате или бесплатно перенести оборудование.',action:'Открыть панель переезда'};
}

const routeIcon={
  pc:'<rect x="3" y="4" width="13" height="10" rx="1"/><path d="M7 18h5m-2.5-4v4"/><rect x="18" y="4" width="3" height="14" rx="1"/>',
  garage:'<path d="M2 10 12 3l10 7v11H2Zm4 11v-9h12v9M6 15h12M6 18h12"/>',
  rack:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 9h14M5 15h14M9 6h1m-1 6h1m-1 6h1m3-12h3m-3 6h3m-3 6h3"/>'
};
const welcomeRoute=()=>'<ol class="starter-route" aria-label="От домашнего ПК до дата-центра">'+
  [['pc','Домашний ПК'],['garage','Гараж'],['rack','Дата-центр']].map(([key,title])=>'<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+routeIcon[key]+'</svg><span>'+title+'</span></li>').join('')+'</ol>';

export function firstRunCard(g,{tips=true,welcome=false}={}){
  const hint=tips?firstRunHint(g):null;
  if(!hint)return '';
  const intro=welcome&&hint.step==='1 / 4';
  const actions='<div class="starter-tip-actions"><button type="button" class="primary" data-action="starterFocus">'+(intro?'Выбрать первую карту':hint.action)+
    '</button><button type="button" data-action="skipTips">Скрыть подсказки</button></div>';
  if(intro)return '<div class="starter-welcome"><span class="step">Первый запуск</span><strong>Твой первый дата-центр</strong>'+
    '<small>Здесь ты строишь вычислительный бизнес: добываешь монеты, сдаёшь мощности в аренду и обучаешь свой ИИ.</small>'+
    welcomeRoute()+'<p>Начни в «Железе»: выбери видеокарту для домашнего ПК, запусти майнинг и накопи на гараж.</p>'+actions+'</div>';
  return '<span class="step">Шаг '+hint.step+'</span><strong>'+hint.title+'</strong><small>'+hint.body+'</small>'+actions;
}

export function firstRunStats(g){
  if(!startingRoom(g)||!localRig(g))return '';
  const value=market(g);
  const unsold=(g.alt*value.altToBtc+g.btc)*value.btc;
  const light=(g.operations?.mining?.energy??0)+(g.operations?.facility?.energy??0);
  return '<section class="starter-receipt" aria-label="Результат домашнего ПК"><h3>Первые результаты</h3><dl>'+
    '<div><dt>В монетах по текущему курсу</dt><dd>≈ '+money(unsold)+'</dd></div>'+
    '<div><dt>Электричество оплачено</dt><dd>'+money(light)+'</dd></div>'+
    '<div><dt>Тариф сейчас</dt><dd>'+money(value.tariff)+'/кВт·ч</dd></div>'+
    '</dl></section>';
}

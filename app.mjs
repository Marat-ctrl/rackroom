import {homePowerPrice} from './sim.mjs';
import {adminCommand,credits} from './admin.mjs';
import {syncAchievements} from './achievements.mjs';
import {achievementsPanel} from './achievements-ui.mjs';
import {dayContractPanel} from './day-contract-ui.mjs';
import {dayContractBusy} from './day-contract.mjs';
import {paneGroup,rackroomNotices,modelServiceReason} from './hud.mjs';
import {usedGpuPanel} from './used-gpu-ui.mjs';
import {usedGpuLocks,usedGpuTesting} from './used-gpu.mjs';
import {installGameControls,confirmGame} from './game-controls.mjs';
import {furnitureTypes,furnitureKeys,placementFootprint,previewFreePlacement} from './free-placement.mjs';
import {partImage,siteImage} from './art-image.mjs';
import {workshopBuildSpec,workshopParts} from './workshop.mjs';
import {garageClientPanel} from './garage-client-ui.mjs';
import {careerPanel} from './career-ui.mjs';
import {localServicePanel,walkTargetDevices} from './walk-service-ui.mjs';
import {frontScreen} from './front-screen.mjs';
import {frontArt} from './public/front-art.mjs';
import {findCheckpoint,checkpointDetails,frameDelta,nextPaint} from './launch-state.mjs';
import {starterPanel,firstRunCard,firstRunStats} from './first-run.mjs';
import {createRackAudio} from './first-run-audio.mjs';
import {attachInternet} from './net-browser.mjs';
import {workshopContractPanel} from './workshop-contracts-ui.mjs';
import {workshopPanel,newWorkshopView,workshopViewAction,workshopViewChange,workshopCompatibility} from './workshop-ui.mjs';
import {newGame, dispatch, advance, rigs, roomLoad, liveRoomStatus, nextIncident, rackZone, market, contracts, models, datasets, isHall,
  infrastructure, slotCount, upgradePrice, hallPrice, roomPrice, loanTerms, isBedroom, garagePrice, garageUnlocked, rackAirflow, previewAirflow, hallLayouts, hallLayout, hallLayoutPrice, adjacentHallSlots, roomLimit, enterpriseOffers,previewEnterprise,dispatchStatus,campaignStatus,previewFloorPlan,encode, decode, previewInfrastructure, offers, negotiate, offerFor, contractId,rigSpec,gearTable,previewWorkshopLease,inspectWorkshopStorage,newOldHall,newChallenge,previewServiceContract,specialOffers,facilityVariants,previewMaintenance,maintenanceOffline,maintenanceLocked} from './sim.mjs';
import {createRoom} from './room.mjs';
import {yardPanel,rackPanel,incidentPanel} from './yard-ui.mjs';
import {rentalPanel,readNegotiation,readLeaseGPUs,readCounter,quotePanel,reportPanel,asicPanel} from './commerce-ui.mjs';
import {quoteOptions,asicStats} from './commerce.mjs';
import {portfolioPanel} from './models-ui.mjs';
import {enterprisePanel} from './enterprise-ui.mjs';
import {dispatchPanel} from './dispatch-ui.mjs';
import {campaignPanel} from './campaign-ui.mjs';
import {floorPlanPanel} from './floor-plan-ui.mjs';
import {maintenancePanel} from './maintenance-ui.mjs';
import {powerPanel,powerRackPath} from './power-ui.mjs';
import {oldHallPanel} from './old-hall-ui.mjs';
import {oldHallSaveKey} from './old-hall.mjs';
import {specialContractPanel} from './special-contracts-ui.mjs';
import {challengePanel} from './challenges-ui.mjs';
import {challengeCatalog,challengeSaveKey,challengeBestKey,isChallengeId,betterChallengeRecord} from './challenges.mjs';
import {paint} from './panel-render.mjs';
import {airScale,circuitTint} from './plan-layers.mjs';
const $=id=>document.getElementById(id);
const saveKey='rackroom.save.2', scenarioSession='rackroom.session.old-hall', legacyKey='rackroom.save.1', graphicsKey='rackroom.graphics.1';
const number=(n,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(n);
const money=n=>number(Math.round(n))+' $';
const fixed=(n,d=1)=>number(n,d);
const escaped=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const padded=n=>String(n).padStart(2,'0');
const hex=color=>'#'+color.toString(16).padStart(6,'0');
const legend={
  heat:airScale.map(([temperature,color],index)=>[hex(color),String(temperature)+(index===airScale.length-1?'+':'')+' °C']),
  load:[['#758890','Простой'],['#ffb762','Снижена'],['#86c7ac','Работает'],['#e67563','Отключено']],
  mode:[['#758890','Простой'],['#ffc767','Майнинг'],['#7ad4ea','Аренда'],['#c3b3fa','Обучение'],['#8cdfb7','API'],['#e67563','Отключено']],
  airflow:[['#7bc6dc','Подача'],['#e49c61','Возврат']],
  network:[['#b4d8ff','Сеть'],['#9bddbb','Связь есть'],['#ee9b78','Сбой']],
  infra:[['#eab45f','Ввод'],['#80bccc','Холод'],['#9daac7','Сеть'],['#9c9b73','ИБП'],
    ...[0,1,2].map(zone=>[hex(circuitTint(zone)),'Контур '+String.fromCharCode(65+zone)])],
};
const layerGuide={
  heat:'Воздух по сечениям. Голубая стрелка: забор, оранжевая: выхлоп. Индикаторы: нагрев устройств.',
  load:'Полосы на полу и стойках: доступная мощность устройств с учётом отключений и перегрева.',
  mode:'Цвет каждой полосы соответствует задаче на устройстве.',
  infra:'Линии показывают путь питания. Цвет стоек соответствует подключению.',
  airflow:'Подача, возврат и направление воздуха у стоек.',
  network:'Фактические связи стоек с сетевым шкафом их зоны.',
};
const interfaceKey='rackroom.interface.1';
const modeName={bench:'Тестируется',idle:'Простой',mine:'Майнинг',rent:'Аренда',train:'Обучение',serve:'Инференс'};
const infra={feed:['Электроввод','+3,2 кВт на вводе'],cool:['Охлаждение','+2,35 кВт отвода тепла'],ups:['ИБП','Резерв при перебоях сети'],net:['Сеть','+4 единицы пропускной способности']};
let g=newGame({start:'bedroom'}), saveError=false, corruptSave=false, speed=1, tab='shop', slot=0, selectedId=null, view='normal', eco=false;
let room3d=null, messageTimer, paintAt=0, frameCarry=0, elapsed=0, lastTime=performance.now();
let modelKey='text', datasetKey='standard', training=1, modelId=null, modelRevisionName='';
let yard={selected:null,kind:null,slot:0,hover:null,rotation:0,zone:0,moving:false}, selectedU=0;
let offerId=null, leaseTerms={}, feedback=null, chosenLayout='standard';
const leaseIds=new Set(), enterpriseSelection={};
let enterpriseOffer='',enterpriseRooms=[],planTarget=null,planDraft=null;
const siteName=(room=g.room)=>isHall(g,room)?'Зал '+padded(hallNumber(room)):isBedroom(g,room)?'Комната':'Гараж';
const hallNumber=(room=g.room)=>g.systems.slice(0,room+1).filter((_,i)=>isHall(g,i)).length;
const currentUnit=()=>g.systems[g.room].units?.find(u=>u.id===yard.selected);
const activeModel=()=>g.models.find(m=>m.id===modelId);
const approvedGPUs=new Set();
let importCandidate=null;
let workshopView=newWorkshopView(),workshopStorageRig=null,workshopTarget=null;
let specialSelection={key:'batch',rooms:[],ids:[[],[]]};
let dayPlan='flexible',dayRigs=new Set(),achievementFilter='all';
let instant=false,compact=false,sensitivity=1,pending=0,adminResult="";
let inspectorOpen=true,glass=true,theme='system',highlightedAlert=null,metricsFocus=null;
let hudIssues=[], hudRooms=new Map();
let volume=100,sound=false,tipsForNew=true,welcomeVisible=false;
let front='loading',frontBack='menu',frontStage='Чтение сохранения',frontStages=[],frontError='';
let activeRun=false,launching=false,frameReady=null,frameFailure=null,retryRun=null,graphicsTimer=null,modalTrigger=null,restoreScreen=null,modalVersion=0;
let saved={game:null,raw:null,error:null},mainSaved={game:null,raw:null,error:null};
const audio=createRackAudio();
const bootStage=['Чтение сохранения','Подготовка меню'], sceneStage=['Подготовка площадки','Первый кадр'];
function savedMode(mode){
  const found=findCheckpoint({getItem:key=>localStorage.getItem(key)},mode?[keyOfMode(mode)]:[saveKey,legacyKey],decode);
  if(found.game&&modeOf(found.game)!==mode)return {...found,game:null,error:'Этот файл относится к другому режиму игры.'};
  return found;
}
function checkSaves(){
  let mode=null;
  try{mode=sessionStorage.getItem(scenarioSession);}catch{}
  mainSaved=savedMode(null);
  saved=mode==='1'||isChallengeId(mode)?savedMode(mode):mainSaved;
  if(!saved.raw&&!saved.game)saved=mainSaved;
}
const focusedHandler=()=>document.querySelector('#front-screen [data-front-action=continue], #front-screen [data-front-action=resume]')??
  document.querySelector('#front-screen button:not(:disabled)');
const viewSummary=state=>checkpointDetails(state,state?.challenge?.id?challengeCatalog[state.challenge.id]?.title:state?.scenario?'Старый зал':undefined);
const tipsActive=()=>g.intro?.tips===true;
function applyAppearance(){
  document.body.classList.toggle('compact-ui',compact);
  document.body.classList.toggle('glass',glass);
  document.body.classList.toggle('eco',eco);
  document.documentElement.dataset.theme=theme;
}
function paintFront(){
  applyAppearance();
  const layer=$('front-screen');
  layer.hidden=!front;
  if(!front)return;
  layer.dataset.screen=front;
  const scenes=front==='scenarios'?[{id:'1',title:'Старый зал',description:'Спаси договор в зале со слабым вводом, не покупая GPU.'},
    ...Object.entries(challengeCatalog).map(([id,entry])=>({id,title:entry.title,description:entry.goal??entry.subtitle??entry.description??'Отдельный прогресс и условия.',saved:false}))].map(entry=>({
      ...entry,saved:Boolean(savedMode(entry.id).game)
    })):null;
  paint(layer,frontScreen({screen:front,volume,instant,compact,sensitivity,pending,result:adminResult,cash:g?.cash,adminAllowed:activeRun&&!g.scenario&&!g.challenge,save:viewSummary(front==='confirm'?mainSaved.game:front==='pause'&&activeRun?g:saved.game),
    explicitNew:!activeRun||Boolean(mainSaved.raw),stage:frontStage,stages:frontStages,error:frontError,theme,eco,glass,sound,
    tips:activeRun&&frontBack==='pause'?tipsActive():tipsForNew,art:frontArt,scenarioList:scenes}));
}
function showFront(screen,options={}){
  front=screen;
  if(options.back)frontBack=options.back;
  if(options.stage)frontStage=options.stage;
  if(options.stages)frontStages=options.stages;
  if(options.error)frontError=options.error;
  document.querySelector('header.mast').inert=Boolean(screen);
  document.querySelector('main').inert=Boolean(screen);
  lastTime=performance.now();frameCarry=0;
  audio.setPaused(Boolean(screen));
  if(!launching)room3d?.setSuspended(Boolean(screen));
  paintFront();
  const stamp=++modalVersion;
  if(screen&&screen!=='loading')queueMicrotask(()=>{if(stamp===modalVersion&&!$('dialog').open)focusedHandler()?.focus({preventScroll:true});});
}
function focusGame(){
  const target=room3d?.walkView()?$('stage').querySelector('canvas'):modalTrigger?.isConnected?modalTrigger:$('stage').querySelector('canvas');
  target?.focus({preventScroll:true});modalTrigger=null;
}
function downloadSave(data,name){
  if(data===null)return;
  const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function inputSave(){
  $('dialog-title').textContent='Управление сохранениями';
  $('dialog-body').innerHTML='<p>Выбери JSON Rackroom. Перед заменой игра покажет превью.</p><div class="actions">'+
    button('Выбрать JSON…','import')+((saved.raw||activeRun)?button('Скачать текущий JSON','export'):'')+'</div>';
  if(!$('dialog').open)$('dialog').showModal();
}
function createFreshGame(){
  const next=newGame({start:'bedroom'});
  next.cash=next.openingCash=250;
  next.intro={tips:tipsForNew};
  return next;
}
function prepareRun(){
  resetUI();
  if(g.challenge)tab='challenges';
  else if(g.scenario)tab='oldHall';
  else if(isHall(g))tab='build';
  else {const first=g.rigs.find(r=>r.room===g.room);if(first){slot=first.slot;selectedId=first.id;}}
}
const firstFrame=()=>new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{frameReady=null;frameFailure=null;reject(new Error('Браузер не показал первый кадр.'));},4500);
  frameReady=()=>{clearTimeout(timeout);frameReady=null;frameFailure=null;resolve();};
  frameFailure=error=>{clearTimeout(timeout);frameReady=null;frameFailure=null;reject(error);};
});
async function launchRun(next,{commit=false,startSpeed=0,rebuild=false}={}){
  if(launching||!next)return;
  launching=true;retryRun={next,commit,startSpeed};
  const prior={g,activeRun,speed,corruptSave,saveError,welcomeVisible};
  showFront('loading',{stage:sceneStage[0],stages:sceneStage});
  try{
    await nextPaint();
    if(rebuild&&room3d){room3d.dispose();room3d=null;}
    g=next;speed=startSpeed;welcomeVisible=commit&&isBedroom(g)&&!g.challenge&&!g.scenario;syncAchievements(g,{silent:true});
    if(!room3d)room3d=createRenderer();
    room3d.setSuspended(false);
    prepareRun();
    showFront('loading',{stage:sceneStage[1],stages:sceneStage});
    const ready=firstFrame();
    render(true);
    await ready;
    activeRun=true;corruptSave=false;saveError=false;
    try{syncMode();}catch{}
    if(commit){save();checkSaves();}
    launching=false;retryRun=null;
    showFront(null);focusGame();
  }catch(error){
    ({g,activeRun,speed,corruptSave,saveError,welcomeVisible}=prior);
    launching=false;room3d?.setSuspended(true);
    showFront('error',{error:'Трёхмерная сцена не запустилась. Сохранение не заменено. '+error.message});
  }
}
function continueRun(){
  if(activeRun&&room3d&&!retryRun){showFront(null);focusGame();return;}
  if(saved.game)void launchRun(saved.game,{startSpeed:0});
}
async function boot(){
  showFront('loading',{stage:bootStage[0],stages:bootStage});
  await nextPaint();
  checkSaves();
  showFront('loading',{stage:bootStage[1],stages:bootStage});
  if(saved.error)showFront('error',{error:saved.error});
  else showFront('menu');
}
function lostGraphics(){
  if(launching){frameFailure?.(new Error('Потерян контекст WebGL.'));return;}
  if(!activeRun)return;
  restoreScreen=front;
  showFront('loading',{stage:'Восстановление 3D-графики',stages:[]});
  clearTimeout(graphicsTimer);
  graphicsTimer=setTimeout(()=>{
    retryRun={next:g,commit:false,startSpeed:speed};
    showFront('error',{error:'Не удалось восстановить WebGL. Прогресс не изменён.'});
  },3500);
}
function restoredGraphics(){
  clearTimeout(graphicsTimer);
  if(front!=='loading'||launching||!activeRun)return;
  showFront(restoreScreen);
  if(!front)focusGame();
}
let serviceRig=null, serviceSpare=null, servicePart='fan', serviceDelay=0;
let nearby=null, openedWork=null, walkedDevice=null, walkedComponent='fan';
let freePlace=null,freeTarget=null,freePicked=null,freeLastKey='',freePreview=null;
let freeChecked=null;
let placeYaw=0,placeSnap=true,quickStamp='',quickResult=null,lastPowerKey='',lastPowerHint='';
const desktopArt={id:'placement-home-pc',category:'case',family:'desktop',formFactor:'atx',driveBays:3};
const rackArt={id:'placement-rack',category:'case',family:'rack',sizeU:24,u:24,driveBays:16};
const rigArt={id:'placement-gpu',category:'gpu',family:'duct',lengthMm:268,watts:240};
function freeTypeLabel(item){
  if(item.type==='furniture')return furnitureTypes[item.kind].name;
  if(item.type==='unit')return infrastructure[item.kind]?.name??item.kind;
  if(item.id!==undefined&&item.install)return g.workshop?.builds.find(b=>b.id===item.id)?.name??'Сборка';
  return rigs[item.kind]?.name??g.rigs.find(r=>r.id===item.id)?.kind??'Сборка';
}
function clearFree(){
  freePlace=null;freeTarget=null;freePicked=null;freeChecked=null;freeLastKey='';freePreview=null;placeYaw=0;quickStamp='';quickResult=null;
}
function beginFree(item){
  if(g.scenario||g.challenge){notify('Свободная стройка доступна в основной игре.',true);return;}
  if(room3d?.walkView())room3d.reset();
  clearFree();freePlace=item;placeYaw=item.yaw??0;
  revealInspector();tab='freeBuild';yard.kind=null;yard.moving=false;
  $('panel').scrollTop=0;render(true);
}
function powerHint(){
  const key=[g.room,g.hour,g.systems[g.room].homePower,g.rigs.length,g.systems[g.room].power,g.systems[g.room].units?.length].join('/');
  if(key!==lastPowerKey){
    lastPowerKey=key;
    const load=roomLoad(g);lastPowerHint=!load.up?'Питание выключено; установить можно.':
      load.feed<=0?'Нет электроввода; установить можно, запустить нельзя.':
      load.kw>=load.feed?'Ввод занят; освободить мощность нужно перед запуском.':
      'Свободно '+fixed(load.feed-load.kw,2)+' кВт'+(isHall(g)?' · напольные ПК: контур A':'.');
  }
  return lastPowerHint;
}
function placeArgs(point){
  if(!freePlace||!point)return null;
  return {type:freePlace.type,id:freePlace.install?undefined:freePlace.id,kind:freePlace.kind,room:g.room,
    x:point.x,z:point.z,support:point.support,yaw:placeYaw,snap:placeSnap};
}
function previewPoint(point){
  const args=placeArgs(point);
  if(!args)return null;
  if(!placeSnap)return previewFreePlacement(g,{...args,quick:true});
  const stamp=[args.room,args.type,args.kind,args.id,Math.round(args.x*4),Math.round(args.z*4),args.yaw,args.support].join('/');
  if(stamp!==quickStamp){quickStamp=stamp;quickResult=previewFreePlacement(g,{...args,quick:true});}
  return quickResult;
}
function updateFreeHint(){
  const el=$('free-placement-status');
  el.hidden=!freePlace;
  if(!freePlace)return;
  const point=freePicked??freeTarget;
  const target=freePicked?freeChecked:point?(point===freeTarget&&freePreview?freePreview:previewPoint(point)):null;
  el.dataset.valid=target?String(target.ok):'';
  const caption=freeTypeLabel(freePlace)+' · '+(target?(target.ok?
    (freePicked?'Точка выбрана. Подтверди установку.':'Можно поставить. Нажми на точку.'):(target.error??'Недопустимая позиция.')):
    'Наведи на пол или рабочую поверхность. R — поворот, Esc — отмена.');
  if(el.textContent!==caption)el.textContent=caption;
  const result=$('free-panel-result');
  if(result){const note=target?(target.ok?(freePlace.type==='furniture'?'Можно переместить · бесплатно':powerHint()):target.error):'Выбери положение на 3D-сцене.';if(result.textContent!==note)result.textContent=note;result.dataset.valid=target?String(target.ok):'';}
  const place=document.querySelector('[data-action=freeConfirm]');
  if(place)place.disabled=!(freePicked&&target?.ok);
}
function hoverFree(point){
  if(!freePlace)return false;
  const key=point?[placeSnap?Math.round(point.x*4):point.x,placeSnap?Math.round(point.z*4):point.z,point.support,placeYaw,placeSnap].join(':'):'';
  if(key!==freeLastKey){freeLastKey=key;freeTarget=point;freePreview=previewPoint(point);if(!freePicked)updateFreeHint();}
  const trial=freePreview;
  return trial?.ok?{ok:true,placement:trial.placement}:{ok:false};
}
function pickFree(point){
  if(!freePlace||!point)return;
  freePicked=point;freeTarget=point;freePreview=previewPoint(point);freeChecked=previewFreePlacement(g,placeArgs(point));updateFreeHint();
}
function confirmFree(){
  if(!freePlace||!freePicked||!freeChecked?.ok)return;
  const args=placeArgs(freePicked);
  if(freePlace.install)args.id=freePlace.id;
  if(freePlace.type==='unit')args.zone=freePlace.zone??0;
  const command=freePlace.type==='furniture'?'furnitureMove':freePlace.install?'freeWorkshop':freePlace.id===undefined?'freeBuy':'freeMove';
  if(!use(command,args,command==='furnitureMove'?'Перестановка сохранена.':command==='freeMove'?'Оборудование перенесено.':'Оборудование установлено.'))return;
  if(freePlace.type==='rig'){
    const placed=g.rigs.find(r=>r.id===(command==='freeMove'?freePlace.id:g.nextId-1));
    if(placed){selectedId=placed.id;slot=placed.slot;}
  }
  clearFree();render(true);
}
function placementList(){
  const devices=g.rigs.filter(r=>r.room===g.room&&!r.rack&&r.placement);
  if(!devices.length)return '';
  return '<div class="placed-list">'+devices.map(r=>button(escaped(rigSpec(g,r).name)+' №'+r.id+' · '+(r.tripped?'Перегрев':modeName[r.mode]),'managePlaced',{key:r.id,cls:selectedId===r.id?'primary':''})).join('')+'</div>';
}
function freeDesk(){
  const furniture='<section class="rearrange"><h3>Перестановка</h3><div class="actions">'+furnitureKeys(g.systems[g.room]).map(key=>
    button(furnitureTypes[key].name,'moveFurniture',{key})).join('')+'</div></section>';
  const products=Object.entries(rigs).map(([id,gear])=>
    '<article class="free-product">'+partImage(gear.rate>15?{...rigArt,id:'placement-'+id,watts:330}:desktopArt)+
    '<div><strong>'+escaped(gear.name)+'</strong><small>'+money(gear.price)+' · '+fixed(gear.kw,2)+' кВт</small>'+
    button('Поставить','freeChooseRig',{key:id})+'</div></article>').join('');
  const units=isHall(g)?'<h3>Модули на пол</h3><div class="free-products">'+Object.entries(infrastructure).map(([id,gear])=>
    '<article class="free-product">'+partImage(id==='rack'?rackArt:{...rackArt,id:'placement-'+id,sizeU:8,u:8})+
    '<div><strong>'+escaped(gear.name)+'</strong><small>'+money(gear.price)+'</small>'+button('Поставить','freeChooseUnit',{key:id})+'</div></article>').join('')+'</div>':'';
  const installed=g.rigs.filter(r=>r.room===g.room&&!r.rack).map(r=>row(escaped(rigSpec(g,r).name),
    r.placement?(r.placement.surface==='floor'?'На полу':'На рабочей поверхности'):'Исходное место',
    button('Передвинуть','freeMoveRig',{key:r.id}))).join('');
  const mounted=isHall(g)?(g.systems[g.room].units??[]).filter(u=>!u.legacy).map(u=>row(escaped(infrastructure[u.kind].name),'Контур '+String.fromCharCode(65+(u.zone??0)),
    button('Передвинуть','freeMoveUnit',{key:u.id}))).join(''):'';
  const workshop=(g.workshop?.builds??[]).filter(b=>b.rigId===null&&workshopBuildSpec(b)?.u===0).map(b=>
    row(escaped(b.name),'Собрано на складе',button('Установить','freeWorkshopStart',{key:b.id}))).join('');
  const zone=freePlace?.type==='unit'&&freePlace.id===undefined?'<label>Контур <select id="free-zone">'+[0,1,2].map(n=>
    '<option value="'+n+'"'+(n===(freePlace.zone??0)?' selected':'')+'>'+String.fromCharCode(65+n)+'</option>').join('')+'</select></label>':'';
  const load=roomLoad(g);
  const utilities='<div class="power-strip">'+stat('Питание',fixed(load.kw,2)+' / '+fixed(load.feed,2)+' кВт')+
    stat('Охлаждение',fixed(load.cool,2)+' кВт')+
    (isBedroom(g)&&(g.systems[g.room].homePower??0)<3?button('Усилить ввод и охлаждение · +1,5 кВт · '+money(homePowerPrice(g)),'homePower'):'')+'</div>';
  return '<div class="section-head"><div><h2>Свободная стройка</h2><p>Пол, стол или верстак, где есть место. Устройства в стойках остаются на своих U.</p></div></div>'+
    (!freePlace?furniture:'')+(freePlace?.type==='furniture'?'':utilities)+(freePlace?'<section class="focus-block"><h3>'+escaped(freeTypeLabel(freePlace))+'</h3><p id="free-panel-result">Выбери положение на 3D-сцене.</p>'+
      '<div class="actions">'+button('Поворот · R','freeRotate')+button(placeSnap?'Сетка: 25 см':'Без сетки','freeSnap')+
      button(freePlace.type==='furniture'?'Поставить здесь':'Установить в точке','freeConfirm',{cls:'primary',disabled:!freePicked||!freeChecked?.ok})+button('Отмена','freeCancel')+zone+'</div></section>':'')+
    (g.freeUndo?.room===g.room?'<div class="actions">'+button('Отменить последний перенос','freeUndo')+'</div>':'')+
    (!freePlace?placementList():'')+'<h3>Фермы и компьютеры</h3><div class="free-products">'+products+'</div>'+units+
    (workshop?'<h3>Сборки со склада</h3><div class="table">'+workshop+'</div>':'')+
    (installed||mounted?'<h3>Установлено</h3><div class="table">'+installed+mounted+'</div>':'')+
    (isHall(g)?'<div class="actions">'+button('К стойкам и площадкам','switch',{key:'build'})+'</div>':'');
}

function nearbyLabel(target){
  if(target.kind==='rack')return 'стойка '+padded(target.slot+1);
  if(target.kind==='pc')return 'домашний ПК';
  const rig=g.rigs.find(r=>r.id===Number(target.id));
  return rig?rigSpec(g,rig).name:'оборудование';
}
function syncNearFan(){
  const local=!front&&!$('internet').open&&!$('dialog').open&&sound&&g.systems[g.room]?.power;
  const diagnostic=local&&isBedroom(g)&&usedGpuTesting(g,g.usedGpu?.rigId)&&!g.rigs.find(r=>r.id===g.usedGpu?.rigId)?.tripped;
  const active=local&&nearby?.room===g.room&&(nearby.working??walkTargetDevices(g,nearby).some(r=>r.mode!=='idle'&&!r.tripped&&!maintenanceOffline(g,r.id)));
  audio.setFan(Boolean(diagnostic||active),diagnostic||nearby?.benchmarkRigId?'test':'normal');
}
function nearWork(target){
  const was=nearby;
  nearby=target;
  const hint=$('walk-nearby');
  hint.hidden=!target;
  if(target)hint.textContent=target.walkHint??('E · '+(target.access?'закрыть: ':'открыть: ')+nearbyLabel(target));
  syncNearFan();
  if(tab==='walkService'&&openedWork&&
      (Boolean(was)!==Boolean(target)||was?.id!==target?.id||was?.access!==target?.access))queueMicrotask(()=>{if(tab==='walkService')render(true);});
}
function interactWork(target){
  if(front||target?.room!==g.room)return;
  if(target.diagnostics&&target.issue){
    if(openIssue(target.issue.key))render(true);
    return;
  }
  if(target.benchmark&&target.benchmarkRigId){
    internet.open('bench',$('walk-nearby'),{rigId:Number(target.benchmarkRigId)});
    syncNearFan();return;
  }
  audio.play('latch');
  if(!target.access){
    openedWork=null;
    if(tab==='walkService')tab='shop';
  }else{
    openedWork=target;
    walkedDevice=walkTargetDevices(g,target)[0]?.id??null;
    walkedComponent='fan';revealInspector();tab='walkService';$('panel').scrollTop=0;
  }
  render(true);
}
function walkService(){
  return localServicePanel(g,{target:openedWork,near:nearby,selected:walkedDevice,
    part:walkedComponent,gear:gearTable(g),preview:args=>previewMaintenance(g,args)})+
    (isBedroom(g)&&g.usedGpu&&!g.challenge&&!g.scenario?usedGpuPanel(g):'');
}
function clientPanel(){return '<div class="actions">'+button('К аренде','switch',{key:'rent'})+'</div>'+garageClientPanel(g);}
function careers(){return '<div class="actions">'+button('К площадке','switch',{key:'system'})+'</div>'+careerPanel(g);}

function modeOf(state){return state.challenge?.id??(state.scenario?'1':null);}
function keyOfMode(mode){return isChallengeId(mode)?challengeSaveKey(mode):mode==='1'?oldHallSaveKey:saveKey;}
function syncMode(){
  const mode=modeOf(g);
  if(mode)sessionStorage.setItem(scenarioSession,mode);else sessionStorage.removeItem(scenarioSession);
}
function getBest(id){try{return JSON.parse(localStorage.getItem(challengeBestKey(id))??'null');}catch{return null;}}
function loadMode(mode,reset=false){
  if(mode&&mode!=='1'&&!isChallengeId(mode))throw new Error('Неизвестный режим.');
  const saved=reset?null:localStorage.getItem(keyOfMode(mode))??(!mode?localStorage.getItem(legacyKey):null);
  const loaded=saved?decode(saved):isChallengeId(mode)?newChallenge(mode):mode==='1'?newOldHall():newGame({start:'bedroom'});
  if(modeOf(loaded)!==mode)throw new Error('В этом хранилище сохранение другого режима.');
  return loaded;
}
function switchMode(mode,reset=false){
  try{
    const next=loadMode(mode,reset);
    save();g=next;syncAchievements(g,{silent:true});speed=0;saveError=corruptSave=false;syncMode();
    if($('dialog').open)$('dialog').close();
    resetUI();tab=isChallengeId(mode)?'challenges':mode?'oldHall':'system';save();return true;
  }catch(error){notify(error.message,true);return false;}
}
function challenges(){
  const bestById=Object.fromEntries(Object.keys(challengeCatalog).map(id=>[id,getBest(id)]));
  const checkpoints=new Set(Object.keys(challengeCatalog).filter(id=>{
    try{return Boolean(localStorage.getItem(challengeSaveKey(id)));}catch{return false;}
  }));
  return '<div class="actions">'+button('К залу','switch',{key:'system'})+'</div>'+challengePanel(g,bestById,checkpoints);
}
try{eco=localStorage.getItem(graphicsKey)==='eco';}catch{}
try{const settings=JSON.parse(localStorage.getItem(interfaceKey)??'{}');instant=!!settings.instant;compact=!!settings.compact;sensitivity=[.6,1,1.5].includes(settings.sensitivity)?settings.sensitivity:1;inspectorOpen=settings.inspectorOpen!==false;glass=settings.glass!==false;theme=['light','dark'].includes(settings.theme)?settings.theme:'system';volume=Number.isFinite(settings.volume)?Math.min(100,Math.max(0,settings.volume)):100;sound=settings.sound===true;tipsForNew=settings.tipsForNew!==false;}catch{}
function saveInterface(){try{localStorage.setItem(interfaceKey,JSON.stringify({volume,instant,compact,sensitivity,inspectorOpen,glass,theme,sound,tipsForNew}));}catch{}}
function revealInspector(){inspectorOpen=true;}
function showControls(){
  if(window.rackWeb&&!g.scenario&&!g.challenge&&!front&&!$('internet').open&&!$('dialog').open)
    useMonitor(document.querySelector('[data-action=toggleInspector]'),'control');
}
function notify(text, error=false){
  clearTimeout(messageTimer);
  const toast=$('os-toast');
  if(toast&&$('internet').open){toast.textContent=text;toast.hidden=false}
  const el=$('message');el.textContent=text;el.className=error?'show error':'show';
  messageTimer=setTimeout(()=>{if(toast)toast.hidden=true;el.className='';},4400);
}
function save(){
  if(corruptSave||!activeRun)return;
  try{
    const unlocked=syncAchievements(g,{silent:Boolean(front)});
    if(unlocked.length)notify('Достижение: '+unlocked.join(' · '));
    localStorage.setItem(keyOfMode(modeOf(g)),encode(g));
    if(g.challenge?.status==='won')localStorage.setItem(challengeBestKey(g.challenge.id),JSON.stringify(betterChallengeRecord(g,getBest(g.challenge.id))));
  }
  catch(error){if(!saveError){console.warn('Rackroom: локальное сохранение недоступно.',error);notify('Браузер заблокировал автосохранение. Экспортируй JSON.',true);}saveError=true;}
}
const internet=attachInternet($('internet'),{
  game:()=>g,manage:()=>{revealInspector();render(true);},
  act:(action,args)=>{const reason=dispatch(g,action,args);if(!reason)save();return reason;},
  compatibility:id=>workshopCompatibility(workshopView,id),
  sell:()=>{revealInspector();tab='workbench';workshopView.mode='stock';render(true);},
  openBenchCooling:id=>{const rig=g.rigs.find(r=>r.id===id);if(rig&&rig.room!==g.room){use('room',{room:rig.room});resetUI();}clearFree();view='heat';tab='system';revealInspector();render(true);},
  openUsedGpu:()=>{revealInspector();tab='shop';render(true);},
  openGuide:key=>{clearFree();revealInspector();tab=['workshop','workbench'].includes(key)?'workbench':key==='dispatchDesk'&&!isHall(g)?'system':key;if(['workshop','workbench'].includes(key))workshopView.mode='builder';$('panel').scrollTop=0;render(true);},
  openClient:()=>{revealInspector();tab='garageClient';render(true);},
  notify,update:()=>render(true)
});
function button(label,act,opts={}){
  return '<button data-action="'+act+'"'+(opts.key!==undefined?' data-key="'+opts.key+'"':'')+
    (opts.disabled?' disabled':'')+(opts.cls?' class="'+opts.cls+'"':'')+'>'+label+'</button>';
}
function row(title, details, right){
  return '<div class="row"><div><b>'+title+'</b>'+(details?'<small>'+details+'</small>':'')+'</div>'+right+'</div>';
}
function stat(label,val){
  return '<div class="statline"><span>'+label+'</span><strong>'+val+'</strong></div>';
}
function meter(label,now,max,unit=''){
  return '<div class="row"><div class="spread"><div><span>'+label+'</span><strong>'+
    fixed(now,2)+' / '+fixed(max,2)+unit+'</strong></div><progress class="bar" max="'+max+'" value="'+Math.min(max,now)+'"></progress></div></div>';
}
function chooseTile(i){
  if(tab==='floorPlan'){planTarget={type:'role',slot:i};planDraft=null;render(true);return;}
  if(yard.moving||yard.kind){yard={...yard,slot:i,hover:null};}
  else {yard={...yard,selected:g.systems[g.room].units?.find(u=>u.slot===i)?.id??null,slot:i,hover:null};selectedId=null;selectedU=0;}
  revealInspector();tab='build';render(true);
}
function pickUnit(id,cell){
  if(tab==='floorPlan'){if(cell>=0)chooseTile(cell);return;}
  if(yard.moving||yard.kind){chooseTile(cell);return;}
  yard={...yard,selected:id,slot:cell,hover:null};selectedId=null;selectedU=0;tab='build';render(true);
}
function ghostAt(){
  if(!isHall(g)||!yard.kind&&!yard.moving)return null;
  const tile=yard.hover??yard.slot;
  const spec={kind:yard.moving?currentUnit()?.kind:yard.kind,id:yard.selected,slot:tile,rotation:yard.rotation,zone:yard.zone,variant:yard.moving?currentUnit()?.variant:yard.variant};
  return {...spec,valid:!previewInfrastructure(g,yard.moving?'moveUnit':'build',spec).error};
}
function openDelivery({phase}={}){
  if(!isBedroom(g)||front||!g.usedGpu||!['delivered','open'].includes(g.usedGpu.phase))return;
  clearFree();tab='shop';revealInspector();
  if(phase===g.usedGpu.phase){
    if(phase==='delivered'){if(use('usedGpuOpen',{}))audio.play('latch');}
    else if(use('usedGpuInstall',{})){selectedId=g.usedGpu.rigId;audio.play('install');}
  }else room3d?.focusDelivery();
  render(true);
  showControls();
  $('panel').querySelector('.used-gpu')?.scrollIntoView({block:'nearest'});
}
function paintScene(){
  const onRig=['shop','freeBuild'].includes(tab)&&!yard.kind&&!yard.moving?(id,cell)=>{
    const rig=g.rigs.find(r=>r.id===id&&r.room===g.room);
    if(!rig)return;
    selectedId=rig.id;selectedU=rig.u;yard.selected=rig.rack;yard.slot=cell;tab='shop';revealInspector();
    render(true);showControls();
  }:null;
  const trial=tab==='floorPlan'&&planDraft?previewFloorPlan(g,editArgs()):null;
  const size=freePlace?placementFootprint(freePlace.type,freePlace.kind):null;
  room3d?.update(g,selectedId,view,eco,roomLoad(g).held,{
    showSelection:inspectorOpen&&!document.body.classList.contains('os-primary'),
    freePlace:freePlace?{active:true,kind:freePlace.type,type:freePlace.kind,id:freePlace.id,yaw:placeYaw,
      width:size?size.halfWidth*2:undefined,depth:size?size.halfDepth*2:undefined,height:size?.height,valid:(freePicked?freeChecked:freePreview)?.ok,grid:placeSnap,preview:previewPoint}:null,
    onDelivery:openDelivery,onFreeHover:hoverFree,onFreeClick:pickFree,floorEditing:tab==='floorPlan',floorPreview:trial&&!trial.error?trial.plan:null,selectedUnit:tab==='shop'&&selectedId?null:yard.selected,ghost:ghostAt(),onUnit:pickUnit,onRig,onTileHover:cell=>{
    if((yard.kind||yard.moving)&&yard.hover!==cell){yard.hover=cell;paintScene();}
  }});
}
function readSlot(i){
  if(isHall(g)){chooseTile(i);return;}
  const rig=g.rigs.find(r=>r.room===g.room&&r.slot===i);
  slot=i;selectedId=rig?.id??null;revealInspector();tab='shop';render(true);showControls();
}
function useMonitor(trigger,page='desktop'){
  const show=()=>{
    if(!front)internet.open(page,trigger);
    if(!$('internet').open)room3d?.returnFromDesk();
  };
  if(g.scenario||g.challenge||!room3d?.sitAtDesk(show))show();
}
$('internet').addEventListener('close',()=>room3d?.returnFromDesk());
function createRenderer(){
  return createRoom($('stage'),(id,cell)=>readSlot(cell),(walking,mode)=>{
    for(const [key,view] of [['walk','first'],['walkThird','third']]){
      const button=document.querySelector('[data-action='+key+']');
      const active=walking&&mode===view;
      button.setAttribute('aria-pressed',String(active));button.textContent=active?'Выйти из прогулки':view==='first'?'От 1-го лица':'От 3-го лица';
    }
    $('stage-footer').classList.toggle('walking',walking);
    document.querySelector('.camera-note').textContent=walking?'WASD или стрелки: ходьба · Shift: бег · тяни мышью: обзор'+
      (mode==='third'?' · колесо: расстояние':'')+' · Esc: выйти':
      'Тяни, чтобы повернуть · правая кнопка: сдвиг · прокрутка: зум';
  },{instant:()=>instant,sensitivity:()=>sensitivity,onNearby:nearWork,onMonitor:()=>useMonitor(document.querySelector(".status-rail [data-action=internet]")),onInteract:interactWork,onFrame:()=>frameReady?.(),onLost:lostGraphics,onRestored:restoredGraphics,onError:error=>{
    if(frameFailure)frameFailure(error);
    else if(activeRun){retryRun={next:g,commit:false,startSpeed:speed};showFront('error',{error:'Ошибка отрисовки. Прогресс не изменён.'});}
  }});
}
function prompt(){
  if(isBedroom(g)&&!garageUnlocked(g)){
    if(!g.marks.bought)return ['01 / 04','Поставь карту в домашний ПК','Выбери недорогую карту и установи её. Сам компьютер уже стоит на столе.'];
    if(!g.marks.mined)return ['02 / 04','Запусти домашний ПК','Открой карту и нажми «Майнить». Счёт за свет идёт в «Финансы».'];
    if(!g.marks.sold||g.cash<garagePrice)return ['03 / 04','Накопи на гараж','Обменяй RCK на BTC и продай его. Переезд стоит '+money(garagePrice)+'.'];
    return ['04 / 04','Открой гараж','Переезжай через «Инженерию» или прямо из панели справа. ПК и карта останутся твоими.'];
  }
  if(!g.marks.bought)return ['01 / 06','Купи первый GPU','Выбери место и купи б/у карту или GPU 16 ГБ в магазине справа.'];
  if(!g.marks.mined)return ['02 / 06','Запусти ферму','Выбери купленный GPU и нажми «Майнить». Загрузка видна на плане.'];
  if(!g.marks.sold)return ['03 / 06','Продай первую добычу','Обменяй RCK на BTC и продай BTC. Если копишь на зал, купи ещё одну карту.'];
  if(!g.stage)return ['04 / 06','Открой машинный зал','Открой зал за '+money(hallPrice)+'. Оставь ещё 360 $ на стойку, питание, охлаждение и сеть.'];
  if(isHall(g)&&!g.systems[g.room].units.some(u=>u.kind==='rack'))return ['04 / 06','Поставь первую стойку','Открой «Стройку»: стойка, ввод, охладитель и сеть должны быть на одном контуре.'];
  if(!g.marks.rented)return ['05 / 06','Найди первого клиента','На вкладке «Аренда» выдели GPU или сдай свободные места под колокацию.'];
  if(!g.marks.served)return ['06 / 06','Запусти свою модель','Выбери датасет и GPU во вкладке «Модели». После обучения разверни API.'];
  return ['Рабочая площадка','Выбирай, куда направить мощности','Аренда платит по договору, майнинг зависит от курса, API требует свободных GPU.'];
}
function slots(){
  const held=roomLoad(g).held;
  return '<div class="slot-grid" aria-label="Места для оборудования">'+Array.from({length:slotCount(g)},(_,i)=>{
    const has=g.rigs.some(r=>r.slot===i&&r.room===g.room), blocked=held.includes(i);
    return '<button class="'+(has?'filled':'')+'" data-slot="'+i+'" aria-label="Место '+padded(i+1)+(blocked?', в аренде':has?', занято':'')+
      '" aria-pressed="'+(i===slot)+'"'+(blocked?' disabled':'')+'>'+padded(i+1)+'</button>';
  }).join('')+'</div>';
}
function wallet(){
  const marketNow=market(g);
  return '<section><h3>Добыча и обмен</h3>'+stat('GPU-монета RCK',fixed(g.alt,2))+stat('Баланс BTC',fixed(g.btc,7))+
    stat('Игровой курс BTC',money(marketNow.btc))+stat('Электричество',fixed(marketNow.tariff,2)+' $/кВт·ч')+
    '<div class="actions">'+button('Обменять RCK на BTC','swap',{disabled:g.alt<.01})+
    button('Продать BTC','sellCoins',{disabled:g.btc<1e-8,cls:'primary'})+'</div></section>';
}
function transfers(rig){
  if(isHall(g)||!['idle','mine'].includes(rig.mode))return '';
  const choices=g.systems.map((_,room)=>room).filter(room=>room!==g.room&&!isHall(g,room)&&
    Array.from({length:slotCount(g,room)},(_,slot)=>slot).some(slot=>!g.rigs.some(r=>r.room===room&&r.slot===slot)));
  return choices.length?'<div class="actions">'+choices.map(room=>button('Перенести: '+siteName(room),'moveRig',{key:room})).join('')+'</div>':'';
}
function inspectRigParts(rig){
  const build=g.workshop?.builds.find(b=>b.rigId===rig.id);
  if(!build)return '';
  const ids=[...new Set(Object.entries(build.config).filter(([key])=>key!=='raid').flatMap(([,value])=>value??[]))];
  return '<details class="rack-details"><summary>Посмотреть компоненты · '+ids.length+'</summary><div class="part-inspect">'+ids.map(id=>{
    const part=workshopParts[id];if(!part)return '';
    return '<figure>'+partImage(part)+'<figcaption>'+escaped(part.name)+'<br>'+button('Паспорт','inspectComponent',{key:id})+'</figcaption></figure>';
  }).join('')+'</div></details>';
}
function rigCard(rig){
  const gear=rigSpec(g,rig), prices=market(g);
  const condition=liveRoomStatus(g).find(z=>z.zone===rackZone(g,rig));
  const system=g.systems[rig.room],policy=system?.dispatchControl?.mode;
  const job=(policy&&policy!=='off'||system?.electricalPower?.enabled)?dispatchStatus(g,rig.room).assignments.find(job=>job.rigIds?.includes(rig.id)):null;
  const disconnected=maintenanceOffline(g,rig.id)?'Обслуживание или отказ':job?(job.state==='paused'?'Пауза: диспетчерская':null):
    !condition?.online?'Нет питания':['mine','rent','serve'].includes(rig.mode)&&(!condition.network||isHall(g)&&condition.net===0)?'Нет сети':null;
  const factor=rig.mode!=='idle'&&!disconnected&&!rig.tripped?Math.min(1,Math.max(.4,1-(rig.temp-74)*.031)):0;
  let compare=offers(g).find(o=>o.id===offerId&&o.key==='gpu')??offers(g).find(o=>o.key==='gpu');
  if(compare&&leaseTerms.id===compare.id){
    const proposal=negotiate(g,compare.id,leaseTerms);
    if(proposal.status!=='rejected')compare=proposal.offer;
  }
  const modular=rig.kind.startsWith('workshop-'), diagnosticLock=usedGpuLocks(g,rig.id);
  const mode=diagnosticLock?'Диагностика':rig.tripped?'Остывает':disconnected??modeName[rig.mode];
  const primary=diagnosticLock?'':rig.tripped?button('К охлаждению','switch',{key:'system',cls:'primary'}):
    disconnected?button(disconnected==='Нет питания'?'Проверить питание':'К инженерии','switch',{key:'system',cls:'primary'}):
    ['idle','mine'].includes(rig.mode)&&gear.rate>0?button(rig.mode==='mine'?'Остановить майнинг':'Майнить','toggleMining',{cls:'primary'}):
    modular?button('Хранилище','openStorage',{key:rig.id,cls:'primary'}):'';
  return '<section class="rack-summary rig-overview" id="rig-inspector-'+rig.id+'"><div class="section-head"><div><h2>'+escaped(gear.name)+'</h2><p>'+(rig.placement?'Устройство №'+rig.id+' · '+(rig.placement.surface==='floor'?'Пол':'Стол'):'Место '+padded(rig.slot+1))+
    (rig.rack?' · U'+(rig.u+1)+'–'+(rig.u+gear.u):'')+'</p></div><span class="tag '+(rig.tripped||disconnected?'warn':rig.mode!=='idle'?'ok':'')+'">'+mode+'</span></div>'+
    '<div class="actions">'+primary+(rig.placement&&!rig.rack?button('Передвинуть','freeMoveRig',{key:rig.id}):'')+(gear.compute||gear.storageGb?button('Проверить сборку','openBench',{key:rig.id}):'')+'</div>'+
    (modular?inspectRigParts(rig):'')+'<details class="rack-details"><summary>Характеристики и обслуживание</summary>'+stat('Температура',fixed(rig.temp,1)+' °C')+
    stat('Мощность в работе',fixed(gear.kw*(rig.usedGpuLimited?.68:1),2)+' кВт')+stat('Рабочая загрузка',number(factor*100)+'%')+
    (gear.vram?stat('Видеопамять',gear.vram+' ГБ'):!modular?asicPanel(asicStats(g,gear,prices,factor)):'')+
    (modular?stat('CPU / память',gear.cores+' ядер · '+gear.ramGb+' ГБ'+(gear.ecc?' ECC':''))+
      stat('Полезная ёмкость',number(gear.usableStorageGb)+' ГБ'):'')+
    (rig.tripped?'<div class="notice">Устройство отключилось от перегрева. Улучши охлаждение или снизь нагрузку.</div>':'')+
    '<div class="actions">'+(modular?button('Хранилище','openStorage',{key:rig.id}):'')+
      (!modular&&['idle','mine'].includes(rig.mode)?button('Продать за '+money(Math.round(gear.price*.6)),'sellRig',
        {disabled:diagnosticLock||maintenanceLocked(g,rig.id)}):'')+
      (isHall(g)?button('Открыть обслуживание','showService',{key:rig.id}):'')+'</div>'+
    (diagnosticLock?'':transfers(rig))+(isHall(g)&&(!modular||gear.vram>0)?quotePanel(quoteOptions(g,gear,prices,compare,models[modelKey],datasets[datasetKey])):'')+'</details></section>';

}
const storageActions=new Set(['workshopSign','workshopVolume','workshopBackup','workshopRestore','workshopRebuild','workshopDropStorage']);
function storageDesk(){
  const local=g.rigs.filter(r=>r.room===g.room&&r.kind.startsWith('workshop-'));
  const all=g.rigs.filter(r=>r.kind.startsWith('workshop-'));
  const selected=local.find(r=>r.id===workshopStorageRig)??local[0];
  return '<div class="actions">'+button('К конструктору','switch',{key:'workbench'})+'</div>'+
    (local.length>1?'<div class="actions">'+local.map(r=>button(escaped(rigSpec(g,r).name),'selectStorage',{key:r.id})).join('')+'</div>':'')+
    (selected?workshopContractPanel(g,{rigId:selected.id,targetId:workshopTarget,preview:args=>previewWorkshopLease(g,args),
      storage:id=>inspectWorkshopStorage(g,id),rigs:all.map(r=>({id:r.id,name:rigSpec(g,r).name}))}):
      '<h2>Хранилище</h2><p>Установи модульную сборку с накопителями на этой площадке.</p>');
}
function workbenchSlot(){
  const rack=currentUnit()?.kind==='rack'?currentUnit():g.systems[g.room].units?.find(u=>u.kind==='rack');
  return {rack:rack?.id,slot:rack?.slot??slot,u:rack?selectedU:undefined};
}
function workbench(){
  return '<div class="actions">'+button('К готовым устройствам','switch',{key:'shop'})+button('Хранилище и договоры','switch',{key:'storageDesk'})+'</div>'+workshopPanel(g,workshopView,workbenchSlot());
}
function shop(){
  const placeButton=!g.challenge&&!g.scenario?'<div class="actions">'+button('Разместить оборудование','openFree')+'</div>':'';
  const rig=g.rigs.find(r=>r.id===selectedId&&r.room===g.room);
  if(isHall(g)){
    const rack=currentUnit()?.kind==='rack'?currentUnit():g.systems[g.room].units.find(u=>u.kind==='rack');
    const racks=g.systems[g.room].units.filter(u=>u.kind==='rack');
    return placeButton+placementList()+'<div class="actions">'+button('Каталог и сборка','switch',{key:'workbench'})+'</div>'+(racks.length>1?'<div class="actions">'+racks.map(u=>button('Стойка '+padded(u.slot+1),'selectRack',{key:u.id,cls:rack?.id===u.id?'primary':''})).join('')+'</div>':'')+
      (rig?rigCard(rig)+'<details class="rack-details"><summary>Слоты и покупка оборудования</summary>'+rackPanel(g,rack,selectedU,rig.id)+'</details>':rackPanel(g,rack,selectedU))+wallet();
  }
  const bedroom=isBedroom(g);
  return '<div class="actions">'+button('Каталог и сборка','switch',{key:'workbench'})+'</div><div class="section-head"><div><h2>'+(bedroom?'Домашний ПК':'Оборудование')+'</h2><p>'+
    (bedroom?'Стол для ПК. Дополнительные фермы можно ставить на пол.':'Кликни по месту на плане или выбери номер ниже.')+'</p></div><span class="site-mark">'+
    g.rigs.filter(r=>r.room===g.room).length+' устр.</span></div>'+slots()+placementList()+
    placeButton+
    (bedroom&&!g.scenario&&!g.challenge&&(g.usedGpu||!g.rigs.some(r=>r.room===g.room&&r.slot===0))?usedGpuPanel(g):'')+
    (g.usedGpu&&['ordered','delivered','open'].includes(g.usedGpu.phase)&&bedroom&&!rig?'':rig?rigCard(rig):(starterPanel(g,{tips:tipsActive()})||'<h3>Место '+padded(slot+1)+'</h3><div class="table">'+Object.entries(rigs).filter(([,gear])=>!gear.hall).map(([key,gear])=>
      row(gear.name,gear.vram+' ГБ · '+fixed(gear.kw,2)+' кВт',button('Купить '+money(gear.price),'buy',{key,disabled:g.cash<gear.price}))).join('')+'</div>'))+(bedroom&&tipsActive()?firstRunStats(g):'')+wallet()+
    (bedroom&&!garageUnlocked(g)?'<div class="focus-block"><h3>Следующая площадка</h3><p>В гараже шесть мест для ферм. Перенос карты бесплатный.</p>'+
      button('Открыть гараж · '+money(garagePrice),'garage',{cls:'primary',disabled:g.cash<garagePrice||!g.marks.sold})+'</div>':'');
}
function layoutOptions(){
  const price=id=>hallLayoutPrice(id,Boolean(g.stage));
  const options=Object.values(hallLayouts).map(spec=>{
    const selected=spec.id===chosenLayout;
    return '<button class="layout-card'+(selected?' selected':'')+'" data-action="pickLayout" data-key="'+spec.id+
      '" aria-pressed="'+selected+'"><span>'+spec.name+'</span><b>'+money(price(spec.id))+
      '</b><small>'+fixed(spec.width*spec.depth,1)+' м² · '+spec.slots.length+' площадок</small></button>';
  }).join('');
  const selected=hallLayouts[chosenLayout]??hallLayouts.standard;
  const markers=selected.slots.map(([x,z])=>'<i style="--x:'+((x/selected.width+.5)*100).toFixed(2)+'%;--y:'+((z/selected.depth+.5)*100).toFixed(2)+'%"></i>').join('');
  return '<div class="layout-cards">'+options+'</div><div class="layout-review"><div class="layout-mini" role="img" aria-label="Схема площадок">'+markers+
    '</div><div><b>'+selected.name+'</b><p>'+selected.description+'</p><small>'+(selected.constraints?'Общий ввод до '+selected.constraints.feedKw+' кВт · отдельный инженерный ряд · '+fixed(selected.constraints.siteCost,2)+' $/ч содержание.':'Без модулей ввод 0 кВт. Обычный электроввод даёт 8 кВт.')+'</small></div></div>'+
    button((g.stage?'Добавить зал':'Открыть машинный зал')+' · '+money(price(selected.id)),g.stage?'expand':'hall',
      {cls:'primary',disabled:g.cash<price(selected.id)||g.rooms>=roomLimit(g)});
}
function maintenanceDesk(){
  return '<div class="actions">'+button('К инженерии','switch',{key:'system'})+'</div>'+
    maintenancePanel(g,{gear:gearTable(g),selectedId:serviceRig,targetId:serviceSpare,kind:servicePart,delay:serviceDelay,
      preview:args=>previewMaintenance(g,args)});
}
function system(){
  const l=roomLoad(g), sys=g.systems[g.room], hall=isHall(g), bedroom=isBedroom(g), heat=l.kw>l.cool;
  return '<div class="actions">'+button('Провайдеры','internet',{key:'providers'})+button('Справочник','internet',{key:'wiki'})+button('Достижения','switch',{key:'achievements'})+'</div>'+ '<div class="actions">'+button('Диспетчерская','openDispatch')+button('Кампания','switch',{key:'campaign'})+button('Специализации','switch',{key:'career'})+button('Обслуживание','switch',{key:'maintenance'})+(hall?button('Питание A/B','openPower'):'')+button('Старый зал','switch',{key:'oldHall'})+button('Испытания','switch',{key:'challenges'})+'</div><h2>Инженерия площадки</h2><p>Расходы на питание и охлаждение идут в отчёт. Резерв по договорам уже включён в нагрузку.</p>'+
    '<div class="table">'+meter('Электроввод',l.kw,Math.max(l.feed,.01),' кВт')+meter('Охлаждение',l.kw,Math.max(l.cool,.01),' кВт')+meter('Сеть',l.reservedNet,Math.max(l.net,.01))+'</div>'+
    (heat?'<div class="notice">Тепловыделение выше лимита охлаждения. Следи за температурой и перегревом.</div>':'')+incidentPanel(g)+
    '<div class="actions">'+button(sys.power?'Отключить питание':'Включить питание','power')+
    (hall?button('Модули и подключения','switch',{key:'build'}):'')+'</div>'+
    (hall?'<h3>Контуры</h3><div class="table">'+l.zones.map(z=>row('Контур '+String.fromCharCode(65+z.zone),
      fixed(z.kw,2)+' / '+fixed(z.feed,1)+' кВт ввод · '+fixed(z.cool,1)+' кВт холод · сеть '+z.reservedNet+'/'+z.net,'<strong>'+z.ups+' ч ИБП</strong>')).join('')+'</div>':
      bedroom?'<h3>Комната</h3><p>Бытовая розетка и один ПК. Для нескольких ферм открой гараж.</p>':
      '<h3>Гараж</h3><div class="table">'+row('Охлаждение','Уровень '+sys.cool,button(sys.cool>=3?'Максимум':money(upgradePrice(g,'cool')),'upgrade',
      {key:'cool',disabled:sys.cool>=3||g.cash<upgradePrice(g,'cool')}))+'</div>')+
    '<h3>Расширение</h3>'+(garageUnlocked(g)?layoutOptions():
      '<p>Продай первую добычу, чтобы открыть гараж.</p>'+button('Открыть гараж · '+money(garagePrice),'garage',{cls:'primary',disabled:g.cash<garagePrice||!g.marks.sold}));
}
function editArgs(){
  if(!planTarget||!planDraft)return null;
  return {...planTarget,[planTarget.type==='role'?'role':'vent']:planDraft.value};
}
function floorEditor(){
  if(!isHall(g))return '<h2>План площадки</h2><p>Редактор доступен в машинном зале.</p>';
  const sys=g.systems[g.room];
  return floorPlanPanel({layout:hallLayout(g),live:sys.floorPlan??{},units:sys.units,target:planTarget,
    draft:planDraft,preview:planDraft?previewFloorPlan(g,editArgs()):null});
}
function campaign(){
  return '<div class="actions">'+button('К залу','switch',{key:'system'})+'</div>'+campaignPanel(campaignStatus(g));
}
function powerDesk(){
  const state=isHall(g)?dispatchStatus(g):null;
  return '<div class="actions">'+button('К диспетчерской','openDispatch')+'</div>'+
    powerPanel({system:g.systems[g.room],plan:state?.electrical,forecast:state?.electricalForecast,cash:g.cash})+
    (yard.selected?powerRackPath(state?.electrical,yard.selected):'');
}
function selectedWiring(){
  return view==='infra'&&isHall(g)&&g.systems[g.room].electricalPower?.enabled&&currentUnit()?.kind==='rack'
    ?powerRackPath(dispatchStatus(g).electrical,currentUnit().id):'';
}
function dispatchDesk(){
  const rooms=g.systems.flatMap((_,index)=>isHall(g,index)?[{index,name:siteName(index)}]:[]);
  return '<div class="actions">'+button('К инженерии','switch',{key:'system'})+button('Питание A/B','openPower')+'</div>'+
    dispatchPanel({state:isHall(g)?dispatchStatus(g):null,rooms,selected:g.room,hour:g.hour});
}
function freeGPUs(min=1){
  return g.rigs.filter(r=>r.room===g.room&&['mine','idle'].includes(r.mode)&&!dayContractBusy(g,r.id)&&!r.tripped&&!maintenanceLocked(g,r.id)&&!maintenanceOffline(g,r.id)&&rigSpec(g,r).vram>=min);
}
function rent(){
  const ordinary=!(g.challenge||g.scenario);
  const garage=ordinary?button('Заказ студии','switch',{key:'garageClient'}):'';
  const path=ordinary?button('Специализации','switch',{key:'career'}):'';
  const timed=ordinary&&isHall(g)?button('Сутки API','dayContractDesk',{cls:'primary'}):'';
  if(!isHall(g))return '<div class="actions">'+garage+path+'</div><h2>Аренда</h2><p>Договоры на стойки и GPU открываются в машинном зале. Первый заказ студии можно взять из гаража.</p>'+
    button('К инженерии','switch',{key:'system'});
  return '<div class="actions">'+timed+garage+path+button('Проекты на два зала','switch',{key:'enterprise'})+button('Спецзаказы','openSpecial')+'</div>'+
    rentalPanel(g,{freeGPUs,rigs:gearTable(g),contracts,offerId,terms:leaseTerms,feedback,ids:[...leaseIds],canEnd:true});
}
function dayDesk(){
  return dayContractPanel(g,{gear:r=>rigSpec(g,r),eligible:r=>r.mode==='idle'&&!r.tripped&&!maintenanceLocked(g,r.id)&&!maintenanceOffline(g,r.id),
    plan:dayPlan,selected:[...dayRigs]});
}
function syncSpecial(key){
  const options=specialOffers(g), offer=options.find(o=>o.key===key)??options[0];
  const choices=g.systems.flatMap((_,i)=>isHall(g,i)?[i]:[]);
  if(!offer)return;
  if(specialSelection.key===offer.key&&specialSelection.rooms.length===offer.needs.length&&specialSelection.rooms.every(r=>choices.includes(r)))return;
  specialSelection={key:offer.key,rooms:choices.slice(0,offer.needs.length),ids:offer.needs.map(()=>[])};
  if(offer.needs.length===1&&choices.includes(g.room))specialSelection.rooms[0]=g.room;
}
function special(){
  syncSpecial(specialSelection.key);
  return '<div class="actions">'+button('К обычной аренде','switch',{key:'rent'})+'</div>'+
    specialContractPanel(g,{selection:specialSelection,preview:previewServiceContract(g,specialSelection)});
}
function enterprise(){
  const halls=g.systems.map((_,room)=>room).filter(room=>isHall(g,room));
  if(!halls.includes(enterpriseRooms[0])||!halls.includes(enterpriseRooms[1]))enterpriseRooms=halls.slice(0,2);
  return '<div class="actions">'+button('Обычная аренда','switch',{key:'rent'})+'</div>'+
    enterprisePanel(g,{offers:enterpriseOffers(g),preview:args=>previewEnterprise(g,args),rooms:enterpriseRooms,
      siteName,offerId:enterpriseOffer,selected:enterpriseSelection,rigs:gearTable(g),halls});
}
function ai(){return portfolioPanel(g,{freeGPUs,rigs:gearTable(g),modelKey,datasetKey,training,selectedId:modelId,draftName:modelRevisionName,ids:[...approvedGPUs],isHall:isHall(g),market:market(g),liveReason:m=>modelServiceReason(g,m,diagnostics(m.room))});}
function finance(){
  const activity={mining:'Майнинг',rental:'Аренда',ai:'Свои модели',facility:'Простой и общие системы'};
  const byUse=Object.entries(g.operations).map(([k,op])=>row(activity[k],
    'Доход '+money(op.income)+' · свет '+money(op.energy)+' · содержание '+money(op.overhead)+
    (op.penalty?' · штрафы '+money(op.penalty):'')+(op.inputs?' · датасеты '+money(op.inputs):''),
    '<strong>'+money(op.income-op.energy-op.overhead-op.penalty-op.inputs)+'</strong>')).join('');
  return '<div class="actions">'+button('Банки и платежи','internet',{key:'bank'})+'</div><h2>Результат по занятиям</h2><p>Электричество считается по нагрузке, помещение и обслуживание распределены по её доле. Строительство и покупка железа в отчёте по кассе ниже.</p>'+
    '<div class="table">'+byUse+'</div><div class="focus-block">'+reportPanel(g)+'</div><h3>Резервный кредит</h3><p>Один за игру: '+money(loanTerms.principal)+' под '+Math.round(loanTerms.rate*100)+'% на '+loanTerms.duration+
    ' игровых часов. По сроку списывается из свободной кассы, оставляя 40 $ на расходы.</p>'+
    (g.loan?stat('Остаток к погашению',money(g.loan.balance))+stat('До срока',fixed(Math.max(0,g.loan.due-g.hour),1)+' ч')+
    button('Погасить из кассы','repay',{disabled:g.cash<=0}):button(g.loanUsed?'Кредит уже использован':'Взять резервный кредит','loan',{disabled:g.loanUsed||g.cash>280}));
}

const salesRoutes=[['rent','Аренда','Договоры и сроки'],['models','Модели','Обучение, API и подписки'],['finance','Финансы','Доходы, расходы и касса']];
function businessHome(){
  return '<h2>Бизнес</h2><div class="business-home">'+salesRoutes.map(([key,title,detail])=>
    '<button data-tab="'+key+'"><strong>'+title+'</strong><small>'+detail+'</small></button>').join('')+'</div>';
}
function diagnostics(room){
  if(hudRooms.has(room))return hudRooms.get(room);
  const sys=g.systems[room], managed=Boolean(sys.electricalPower?.enabled||sys.dispatchControl?.mode&&sys.dispatchControl.mode!=='off');
  const current=managed?dispatchStatus(g,room):null;
  const result={zones:current?.now??liveRoomStatus(g,room),incident:nextIncident(g,room),
    assignments:current?.assignments??[],offline:id=>maintenanceOffline(g,id)};
  hudRooms.set(room,result);return result;
}
function alertDesk(){
  const issue=hudIssues.find(n=>n.key===highlightedAlert)??hudIssues.find(n=>n.kind==='issue');
  if(!issue)return '<h2>Аварии</h2><p>Площадка снова в работе.</p>'+button('Диспетчерская','openDispatch');
  return '<section class="rack-summary"><h2>'+escaped(issue.label)+'</h2><p>Причина: '+escaped(issue.reason)+'.</p>'+
    (issue.rack?'<p>Контур '+String.fromCharCode(65+(currentUnit()?.zone??0))+' · площадка '+padded(issue.slot+1)+'</p>':'')+
    '<div class="actions">'+(!g.systems[g.room].power?button('Включить питание зала','power',{cls:'primary'}):
      button(issue.action,'alertFix',{key:issue.key,cls:'primary'}))+
    (issue.rack?button('Крупный план','inspect'):'')+button('Диспетчерская','openDispatch')+'</div></section>'+
    (issue.rack?selectedWiring():'');
}
function openIssue(key){
  const issue=hudIssues.find(n=>n.key===key)??hudIssues.find(n=>n.kind==='issue');
  if(!issue)return false;
  clearFree();highlightedAlert=issue.key;revealInspector();tab='alertDesk';$('panel').scrollTop=0;
  selectedId=null;yard={...yard,selected:issue.rack,slot:issue.slot??0,kind:null,moving:false};selectedU=0;
  view=issue.reason==='нет сети'?'network':issue.reason==='перегрев'?'heat':'infra';
  return true;
}
let lastHudHeight=0;
const mast=document.querySelector('.mast');
new ResizeObserver(()=>{
  const height=Math.ceil(mast.getBoundingClientRect().height);
  if(lastHudHeight!==height){lastHudHeight=height;document.documentElement.style.setProperty('--hud-bottom',height+'px');}
}).observe(mast);
function render(force=false){
  hudRooms=new Map();
  const load=roomLoad(g);
  const osPrimary=!!window.rackWeb&&!g.scenario&&!g.challenge;
  const scenePanel=!!(freePlace||yard.kind||yard.moving||['walkService','alertDesk','freeBuild','build','floorPlan'].includes(tab));
  document.body.classList.toggle('os-primary',osPrimary&&!scenePanel);
  $('inspector').hidden=!inspectorOpen;
  document.querySelector('main').classList.toggle('canvas-only',!inspectorOpen||(osPrimary&&!scenePanel));
  document.body.classList.toggle('compact-ui',compact);
  document.body.classList.toggle('glass',glass);
  document.body.classList.toggle('eco',eco);
  document.documentElement.dataset.theme=theme;
  $('theme-choice').value=theme;
  const unavailable=!!(g.scenario||g.challenge);
  $('free-shortcut').hidden=unavailable;
  for(const node of document.querySelectorAll('[data-action=internet]'))node.disabled=unavailable;
  const visibility=document.querySelector('[data-action=toggleInspector]');
  visibility.setAttribute('aria-expanded',String(inspectorOpen));visibility.textContent=inspectorOpen?'Скрыть панель':'Показать панель';
  if(osPrimary&&!scenePanel)visibility.textContent='Управление';
  const finish=document.querySelector('[data-action=glass]');
  finish.setAttribute('aria-pressed',String(glass));finish.textContent='Стекло: '+(glass?'вкл.':'выкл.');
  hudIssues=(isHall(g)||isBedroom(g))?rackroomNotices(g,isHall(g)?diagnostics(g.room):{}):[];
  const faults=hudIssues.filter(item=>item.kind==='issue'),signal=$('supply-shortcut');
  signal.hidden=!faults.length;signal.dataset.alert=String(faults.length>0);
  signal.textContent='Проблемы · '+faults.length;
  paint($('hud-notices'),hudIssues.slice(0,2).map(item=>
    '<button type="button" class="'+item.kind+'" data-action="'+(item.kind==='delivery'?'deliveryFocus':'openIssue')+'" data-key="'+escaped(item.key)+'"><b>'+
    escaped(item.label)+'</b><small>'+escaped(item.reason??'Перейти к коробке')+'</small></button>').join(''));
  const limit=g.systems[g.room].electricalPower?.enabled?g.systems[g.room].electricalPower.limits.shared:null;
  const price=market(g);
  const currentAlt=g.alt*price.altToBtc*price.btc+g.btc*price.btc;
  const mining=g.rigs.filter(r=>r.mode==='mine'&&!r.tripped&&g.systems[r.room].power).reduce((sum,r)=>sum+rigSpec(g,r).rate*
    (r.kind==='asic'?.0000176:price.altToBtc)*price.btc/price.difficulty*Math.min(1,Math.max(.4,1-(r.temp-74)*.031)),0);
  const api=g.models.some(m=>m.phase==='live')?g.last.income:0;
  const forecast=mining+api-g.last.upkeep;
  paint($('metrics'),[['cash','Касса',money(g.cash)],['coins','Монеты',money(currentAlt)],['rate','Оценка / час',money(Math.abs(forecast)<.5?0:forecast)],['load','Полная нагрузка',fixed(g.last.power,2)+' кВт']]
    .map(([key,title,value])=>'<button type="button" data-action="hudMetric" data-key="'+key+'" class="metric" aria-label="'+title+': '+value+'. Подробнее"><small>'+title+'</small><strong>'+value+'</strong></button>').join(''));
  $('game-clock').textContent='День '+(1+Math.floor(g.hour/24))+' · '+padded(Math.floor(g.hour)%24)+':'+padded(Math.floor((g.hour%1)*60));
  $('site-code').textContent=isHall(g)?'ПЛОЩАДКА 01 / ЗАЛ '+padded(hallNumber()):isBedroom(g)?'ПЛОЩАДКА 00 / КОМНАТА':'ПЛОЩАДКА 00 / ГАРАЖ';
  $('site-name').textContent=isHall(g)?'Машинный зал '+padded(hallNumber()):isBedroom(g)?'Обычная комната':'Гаражная ферма';
  const free=g.rigs.filter(r=>r.room===g.room&&r.placement&&!r.rack).length;
  const occupied=free?g.rigs.filter(r=>r.room===g.room).length+' устройств'+(isHall(g)?' · '+load.used+' мод.':''):
    (load.used+load.reservedSlots)+' / '+slotCount(g)+' мест';
  $('site-note').textContent=(g.challenge?challengeCatalog[g.challenge.id].title+' · ':g.scenario?'Сценарий «Старый зал» · ':'')+
    'Ввод '+fixed(limit===null?load.feed:Math.min(limit,load.feed),2)+' кВт · '+occupied+' · '+(load.up?'питание включено':'питание отключено');
  const rt=Array.from({length:g.rooms},(_,i)=>'<button data-room="'+i+'" aria-pressed="'+(i===g.room)+'">'+siteName(i)+'</button>').join('');
  paint($('room-tabs'),g.rooms>1?rt:'');
  const [step,headline,sub]=g.challenge?['Испытание',challengeCatalog[g.challenge.id].title,'Условия, прогресс и лучший результат: Зал → Испытания.']:g.scenario?['Старый зал','Договор под нагрузкой','Цель и ограничения: Инженерия → Старый зал.']:prompt();
  const showNormal=(g.scenario||g.challenge||g.intro?.tips===true)&&!g.marks.served;
  const intro=firstRunCard(g,{tips:tipsActive(),welcome:welcomeVisible});
  $('instructions').classList.toggle('is-welcome',welcomeVisible&&intro.includes('class="starter-welcome"'));
  $('instructions').hidden=!intro&&!showNormal;
  paint($('instructions'),intro||'<span class="step">'+step+'</span><strong>'+headline+'</strong><small>'+sub+'</small>');
  for(const node of document.querySelectorAll('[data-speed],[data-net-speed]'))node.setAttribute('aria-pressed',String(+(node.dataset.netSpeed??node.dataset.speed)===speed));
  for(const node of document.querySelectorAll('[data-view]'))node.setAttribute('aria-pressed',String(node.dataset.view===view));
  const group=paneGroup(tab), routes=$('business-routes');
  for(const b of document.querySelectorAll(".control-nav [data-tab]"))b.setAttribute("aria-current",String(b.dataset.tab===tab));
  routes.hidden=group!=='business'||tab==='business';
  paint(routes,salesRoutes.map(([key,title])=>'<button data-tab="'+key+'" aria-pressed="'+(key===tab)+'">'+title+'</button>').join(''));
  for(const node of document.querySelectorAll('.tabs [data-tab]'))node.setAttribute('aria-current',String(node.dataset.tab===group));
  const ecoButton=document.querySelector('[data-action=eco]');
  ecoButton.textContent='Эко: '+(eco?'вкл.':'выкл.');ecoButton.setAttribute('aria-pressed',String(eco));
  if(inspectorOpen&&(force||!($('panel').contains(document.activeElement)&&document.activeElement?.matches('select,input')))){
    const next=({shop,workbench,storageDesk,walkService,business:businessHome,alertDesk,dayContract:dayDesk,achievements:()=>achievementsPanel(g,achievementFilter),coinDesk:()=>'<h2>Монеты</h2>'+wallet(),garageClient:clientPanel,career:careers,system,rent,enterprise,special,dispatchDesk,powerDesk,campaign,challenges,oldHall:()=>oldHallPanel(g),maintenance:maintenanceDesk,floorPlan:floorEditor,freeBuild:freeDesk,models:ai,build:()=>'<div class="actions">'+button('Свободное размещение','switch',{key:'freeBuild',cls:'primary'})+'</div>'+yardPanel(g,yard)+selectedWiring(),finance})[tab]();
    const metricBrief=metricsFocus==='cash'&&tab==='finance'?'<div class="notice">Доступно в кассе: <b>'+money(g.cash)+'</b>. Счета и ожидаемые поступления показаны в банке.</div>':
      metricsFocus==='rate'&&tab==='finance'?'<div class="notice">Оценка за час: майнинг '+money(mining)+' + ИИ '+money(api)+' − расходы '+money(g.last.upkeep)+'. Разовые выплаты по договорам сюда не входят.</div>':'';
    paint($('panel'),metricBrief+next,{keepDraft:tab==='models'});
  }
  const activeLegend=view==='infra'&&g.systems[g.room].electricalPower?.enabled?
    [['#ffbf6c','Питание A'],['#7cbaff','Питание B'],['#805960','Контур недоступен'],['#80bccc','Холод'],['#9daac7','Сеть']]:legend[view];
  const keys=(activeLegend??[]).map(([color,label])=>'<span style="--key-color:'+color+'">'+label+'</span>').join('');
  paint($('view-legend'),(layerGuide[view]?'<p>'+layerGuide[view]+'</p>':'')+keys);
  paintScene();updateFreeHint();
  internet.render();syncNearFan();
}
function journal(){
  $('dialog-title').textContent='Журнал и сохранения';
  $('dialog-body').innerHTML='<p>Данные хранятся в этом браузере. Для переноса на другое устройство скачай JSON.</p>'+
    '<div class="actions">'+button('Экспорт JSON','export')+button('Импорт JSON…','import')+(g.challenge?button('К испытаниям','switchFromJournal'):g.scenario?button('Заново: Старый зал','oldHallRestart',{cls:'danger'}):button('Новая игра…','new',{cls:'danger'}))+button(g.scenario?'К основной игре':'Старый зал','switchFromJournal')+'</div>'+
    '<div class="table journal-rows">'+(g.ledger.length?g.ledger.slice(0,40).map(x=>row(escaped(x.label),'День '+(1+Math.floor(x.hour/24))+' · '+fixed(x.hour%24,1)+' ч',
    '<strong class="'+(x.sum>=0?'money-in':'money-out')+'">'+(x.sum>0?'+':'')+money(x.sum)+'</strong>')).join(''):
    row('Операций пока нет','Покупки, продажи и выплаты появятся здесь.',''))+'</div>';
  if(!$('dialog').open)$('dialog').showModal();
}
function use(type,args,ok){
  const reason=dispatch(g,type,args);
  if(reason){notify(reason,true);return false;}
  if(ok)notify(ok);
  if(type==='buy')audio.play('install');
  if(type==='mode'&&args.mode==='mine')audio.play('start');
  save();return true;
}
function resetUI({keepCamera=false}={}){
  internet.reset();clearFree();
  dayPlan='flexible';dayRigs.clear();highlightedAlert=null;metricsFocus=null;nearby=null;openedWork=null;walkedDevice=null;$('walk-nearby').hidden=true;syncNearFan();
  tab=isHall(g)?'build':'shop';slot=0;selectedId=null;selectedU=0;yard={selected:null,kind:null,slot:0,hover:null,rotation:0,zone:0,moving:false};planTarget=null;planDraft=null;serviceRig=null;serviceSpare=null;servicePart='fan';serviceDelay=0;approvedGPUs.clear();modelId=null;modelRevisionName='';leaseIds.clear();feedback=null;leaseTerms={};offerId=null;if(!keepCamera)room3d?.reset();
}
document.addEventListener('click',async e=>{
  const target=e.target.closest('button');
  if(!target||target.disabled)return;
  if(target.dataset.frontAction){void handleFront(target.dataset.frontAction,target.dataset.key,target);return;}
  if(front&&!target.closest('#dialog'))return;
  if(sound)void audio.unlock();
  if(target.closest('#internet')&&!target.closest('#inspector,.control-nav')&&target.dataset.netSpeed===undefined)return;
  const ds=target.dataset, act=ds.action, key=ds.key, selected=g.rigs.find(r=>r.id===selectedId);
  if(target.closest('#internet #inspector')&&['unitKind','beginMove','moveFurniture','freeChooseRig','freeChooseUnit','freeWorkshopStart','freeMoveRig','freeMoveUnit'].includes(act))$('internet').close();
  if(ds.speed!==undefined||ds.netSpeed!==undefined){speed=+(ds.netSpeed??ds.speed);lastTime=performance.now();frameCarry=0;}
  if(ds.view)view=ds.view;
  if(ds.tab){clearFree();revealInspector();metricsFocus=null;tab=ds.tab==='build'&&!isHall(g)?'freeBuild':ds.tab;$('panel').scrollTop=0;}
  if(ds.slot!==undefined){readSlot(+ds.slot);return;}
  if(ds.yardSlot!==undefined){chooseTile(+ds.yardSlot);return;}
  if(ds.u!==undefined){
    const rack=currentUnit()?.kind==='rack'?currentUnit():g.systems[g.room].units?.find(u=>u.kind==='rack');
    if(rack){yard.selected=rack.id;selectedU=+ds.u;selectedId=g.rigs.find(r=>r.rack===rack.id&&r.room===g.room&&r.u<=selectedU&&r.u+rigSpec(g,r).u>selectedU)?.id??null;}
  }
  if(ds.room!==undefined&&use('room',{room:+ds.room})){resetUI({keepCamera:true});}
  if(act?.startsWith('usedGpu')){
    if(act==='usedGpuReturn'&&!await confirmGame('Снять карту и получить назад 126 $?'))return;
    if(act==='usedGpuCancel'&&!await confirmGame('Отменить заказ и вернуть деньги?'))return;
    if(act==='usedGpuMine'){
      const rig=g.rigs.find(r=>r.id===g.usedGpu?.rigId&&r.room===g.room);
      if(rig)use('mode',{id:rig.id,mode:rig.mode==='mine'?'idle':'mine'});
    }else if(use(act,{})){
      if(act==='usedGpuOpen')audio.play('latch');
      if(act==='usedGpuInstall'){selectedId=g.usedGpu.rigId;audio.play('install');}
      if(act==='usedGpuTest')audio.play('start');
      if(act==='usedGpuReturn')selectedId=null;
    }
    render(true);return;
  }
  if(storageActions.has(act)){
    const rigId=act==='workshopSign'?+key:workshopStorageRig??g.rigs.find(r=>r.room===g.room&&r.kind.startsWith('workshop-'))?.id;
    const proceed=act!=='workshopDropStorage'||await confirmGame('Удалить данные этого тома и его резервную копию?');
    if(proceed)use(act,{rigId,targetId:workshopTarget,driveIndex:act==='workshopRebuild'?+key:undefined,proceed},'Команда принята.');
    render(true);return;
  }
  if(tab==='workbench'&&act?.startsWith('w')){
    const next=workshopViewAction(g,workshopView,act,key,workbenchSlot());
    if(next?.handled){
      if(next.confirm&&!await confirmGame(next.confirm))return;
      if(next.dispatch)use(next.dispatch,next.args,next.notice??'Изменение сохранено.');
      else if(next.notice)notify(next.notice);
      render(true);return;
    }
  }
  if(act?.startsWith('client')||act?.startsWith('career')){
    if(act==='clientShop'){
      const id=ds.id??'drive-shale-01';
      internet.open(key,target,{query:id});
    }else use(act,{key,id:ds.id},'Изменение принято.');
    render(true);return;
  }
  switch(act){
    case 'openFree':
      if($('internet').open)$('internet').close();
      clearFree();revealInspector();tab='freeBuild';$('panel').scrollTop=0;break;
    case 'homePower':use('homePower',{},'Питание и охлаждение усилены.');break;
    case 'managePlaced':{
      const r=g.rigs.find(r=>r.room===g.room&&r.id===Number(key));if(!r)return;
      clearFree();selectedId=r.id;slot=r.slot;tab='shop';$('panel').scrollTop=0;
      render(true);showControls();return;
    }
    case 'moveFurniture':beginFree({type:'furniture',kind:key,yaw:g.systems[g.room].furniture?.[key]?.yaw??0});return;
    case 'freeChooseRig':beginFree({type:'rig',kind:key});return;
    case 'freeChooseUnit':beginFree({type:'unit',kind:key,zone:0});return;
    case 'freeWorkshopStart':{const build=g.workshop?.builds.find(b=>b.id===Number(key));if(build)beginFree({type:'rig',kind:workshopBuildSpec(build)?.renderKind??'gpu-used',id:build.id,install:true});return;}
    case 'freeMoveRig':{const unit=g.rigs.find(r=>r.id===Number(key)&&r.room===g.room);if(unit)beginFree({type:'rig',kind:unit.kind,id:unit.id,yaw:unit.placement?.yaw??0});return;}
    case 'freeMoveUnit':{const unit=g.systems[g.room].units?.find(r=>r.id===key);if(unit)beginFree({type:'unit',kind:unit.kind,id:unit.id,zone:unit.zone,yaw:unit.placement?.yaw??unit.rotation*Math.PI/2});return;}
    case 'freeRotate':if(freePlace){placeYaw=(placeYaw+(placeSnap?Math.PI/2:Math.PI/12))%(Math.PI*2);freePreview=previewPoint(freePicked??freeTarget);if(freePicked)freeChecked=previewFreePlacement(g,placeArgs(freePicked));freeLastKey='';}break;
    case 'freeSnap':placeSnap=!placeSnap;freeLastKey='';freePreview=previewPoint(freePicked??freeTarget);if(freePicked)freeChecked=previewFreePlacement(g,placeArgs(freePicked));break;
    case 'freeCancel':clearFree();break;
    case 'freeConfirm':confirmFree();return;
    case 'freeUndo':use('freeUndo',{},'Положение восстановлено.');break;
    case 'walkUse':if(room3d?.interactNearby())$('stage').querySelector('canvas')?.focus({preventScroll:true});break;
    case 'walkServiceSelect':walkedDevice=+key;break;
    case 'walkPart':walkedComponent=key;break;
    case 'walkServiceDesk':serviceRig=+key;servicePart=walkedComponent;serviceSpare=null;serviceDelay=0;tab='maintenance';break;
    case 'walkReplace':{
      const id=+key, local=nearby&&openedWork&&nearby.room===g.room&&openedWork.access&&nearby.kind===openedWork.kind&&nearby.id===openedWork.id;
      const rig=local&&walkTargetDevices(g,openedWork).find(row=>row.id===id);
      if(!rig){notify('Открой панель оборудования и встань рядом.',true);break;}
      const kind=rig.kind==='asic'&&walkedComponent==='drive'?'fan':walkedComponent;
      if(use('scheduleMaintenance',{id,kind,start:g.hour},'Запчасть установлена в план. Устройство остановится для замены и проверки.'))audio.play('install');
      break;
    }
    case 'openPause':modalTrigger=target;save();showFront('pause');break;
    case 'skipTips':welcomeVisible=false;if(g.intro)g.intro.tips=false;save();break;
    case 'starterFocus':{
      welcomeVisible=false;
      tab='shop';revealInspector();
      const chosen=g.rigs.find(r=>r.room===g.room);
      if(chosen){selectedId=chosen.id;slot=chosen.slot;}
      render(true);
      if(window.rackWeb&&!g.scenario&&!g.challenge)useMonitor($('instructions'),'control');
      const target=!chosen?'buy':!g.marks.mined?'toggleMining':g.marks.sold&&g.cash>=garagePrice?'garage':g.btc>=1e-8?'sellCoins':'swap';
      queueMicrotask(()=>{
        const panel=$('panel'), control=panel.querySelector('[data-action='+target+']');
        if(control&&!control.disabled)control.focus();else panel.querySelector('.starter-receipt')?.scrollIntoView({block:'nearest'});
      });
      return;
    }
    case 'internet':if(key==='desktop')useMonitor(target);else internet.open(key,target);break;
    case 'inspectComponent':internet.open('wiki',target,{partId:key});break;
    case 'openBench':internet.open('bench',target,{rigId:Number(key)});break;
    case 'focus': room3d?.focus(selectedId??yard.selected);break;
    case 'inspect':room3d?.inspect(selectedId??yard.selected);break;
    case 'inspectRear':room3d?.inspect(selectedId??yard.selected,true);break;
    case 'inside':room3d?.inside();break;
    case 'walk':room3d?.walk('first');break;
    case 'walkThird':room3d?.walk('third');break;
    case 'camera': room3d?.reset();break;
    case 'eco':
      eco=!eco;
      try{localStorage.setItem(graphicsKey,eco?'eco':'standard');}catch(error){console.warn('Rackroom: настройка графики останется только до закрытия страницы.',error);}
      break;
    case 'openStorage':case 'selectStorage':workshopStorageRig=+key;workshopTarget=null;tab='storageDesk';break;
    case 'toggleInspector':if(document.body.classList.contains('os-primary')){useMonitor(target,'control');return}inspectorOpen=!inspectorOpen;saveInterface();break;
    case 'glass':glass=!glass;saveInterface();break;
    case 'switch': clearFree();revealInspector();tab=key;$('panel').scrollTop=0;break;
    case 'buy':{
      const rack=currentUnit()?.kind==='rack'?currentUnit():g.systems[g.room].units?.find(u=>u.kind==='rack');
      if(use('buy',{kind:key,slot,rack:rack?.id,u:rack?selectedU:undefined},'Устройство установлено.'))selectedId=g.nextId-1;
      break;
    }
    case 'mountExisting':{
      const rack=currentUnit()?.kind==='rack'?currentUnit():g.systems[g.room].units?.find(u=>u.kind==='rack');
      if(rack && use('mountExisting',{id:+key,rack:rack.id,u:selectedU},'Устройство перенесено. Запусти его в стойке.'))selectedId=+key;
      break;
    }
    case 'unitKind':
      yard={...yard,kind:facilityVariants[key]?.kind??key,variant:facilityVariants[key]?key:undefined,moving:false,rotation:0,hover:null};view='infra';break;
    case 'yardZone':yard.zone=+key;break;
    case 'beginMove':if(currentUnit()){yard={...yard,moving:true,kind:null,rotation:currentUnit().rotation,zone:currentUnit().zone};}break;
    case 'rotateGhost':yard.rotation=(yard.rotation+1)%4;break;
    case 'cancelPlace':yard={...yard,kind:null,moving:false,hover:null};break;
    case 'placeUnit':{
      const verb=yard.moving?'moveUnit':'build';
      const args={id:yard.selected,kind:yard.kind,slot:yard.slot,rotation:yard.rotation,zone:yard.zone,variant:yard.variant};
      const preview=previewInfrastructure(g,verb,args);
      if(preview.impact?.contracts.length||preview.impact?.rigs.length){
        const notice='Правка затронет '+preview.impact.contracts.length+' договоров и '+preview.impact.rigs.length+' устройств. Применить?';
        if(!await confirmGame(notice))break;
        args.proceed=true;
      }
      if(use(verb,args,'Модуль установлен.')){
        yard={...yard,kind:null,moving:false,hover:null,selected:preview.unit?.id??null};selectedId=null;selectedU=0;
      }
      break;
    }
    case 'enableAirflow':
      if(await confirmGame('Включить расчёт по размещению стоек в этом зале? Перегрев теперь может зависеть от направления выхлопа.'))use('airflowMode',{on:true},'Охлаждение по планировке включено.');
      break;
    case 'blankRack':
      use('blankRack',{id:key},'Заглушки установлены.');
      break;
    case 'airDivider':{
      const current=currentUnit();
      const air=rackAirflow(g).rows.find(row=>row.id===key);
      const source=current&&air?.contributors.find(source=>adjacentHallSlots(hallLayout(g),current.slot,source.slot));
      const result=source&&use('baffleAisle',{a:current.slot,b:source.slot},'Разделитель установлен.');
      if(result)view='heat';
      break;
    }
    case 'routeUnit':
    case 'rotateUnit':
    case 'sellUnit':{
      const args={id:yard.selected,...(act==='routeUnit'?{zone:+key}:{})};
      const p=previewInfrastructure(g,act,args);
      const thermalRisk=act==='rotateUnit'&&rackAirflow(g).enabled?previewAirflow(g,act,args).changes.filter(change=>change.delta>=2):[];
      if(thermalRisk.length&&!await confirmGame('Поворот повысит температуру воздуха: '+thermalRisk.map(change=>'место '+String(change.slot+1)+' · +'+fixed(change.delta,1)+' °C').join('; ')+'. Продолжить?'))break;
      if(p.error){notify(p.error,true);break;}
      if(p.impact.rigs.length||p.impact.contracts.length||p.impact.racks.length){
        const rigsById=p.impact.rigs.map(id=>{const r=g.rigs.find(x=>x.id===id);return r?rigSpec(g,r).name+' ('+padded(r.slot+1)+')':String(id);});
        const rackLabels=p.impact.racks.map(id=>{
          const u=g.systems[g.room].units.find(x=>x.id===id);
          return u?'стойка '+padded(u.slot+1):id;
        });
        const tenantLabels=p.impact.contracts.map(id=>{
          const c=g.contracts.find(c=>(c.id??c.key)===id&&c.room===g.room);
          if(!c)return id;
          const offered=offerFor(c);
          return offered.client??offered.name;
        });
        if(!await confirmGame('Затронутые стойки: '+(rackLabels.join(', ')||'нет')+'\nУстройства: '+(rigsById.join(', ')||'нет')+
          '\nДоговоры: '+(tenantLabels.join(', ')||'нет')+'\nПродолжить?'))break;
      }
      if(use(act,{...args,proceed:true},'Инфраструктура обновлена.')&&act==='sellUnit')yard.selected=null;
      break;
    }
    case 'rackShop':tab='shop';selectedU=0;selectedId=null;break;
    case 'selectRack':yard.selected=key;selectedU=0;selectedId=null;break;
    case 'inspectRig':selectedId=+key;selectedU=g.rigs.find(r=>r.id===selectedId)?.u??0;break;
    case 'toggleMining': if(selected)use('mode',{id:selectedId,mode:selected.mode==='mine'?'idle':'mine'});break;
    case 'sellRig': if(use('sellRig',{id:selectedId},'Оборудование продано.'))selectedId=null;break;
    case 'swap': use('swap',{},'Монеты обменяны на игровой BTC.');break;
    case 'sellCoins': use('sellCoins',{},'BTC проданы.');break;
    case 'upgrade': use(act,{key},'Улучшение установлено.');break;
    case 'moveRig':{
      const room=+key;
      const slotTarget=Array.from({length:slotCount(g,room)},(_,i)=>i).find(i=>!g.rigs.some(r=>r.room===room&&r.slot===i));
      if(g.rigs.some(r=>r.id===selectedId)&&use('moveRig',{id:selectedId,room,slot:slotTarget},'Карта перенесена.')){selectedId=null;slot=0;}
      break;
    }
    case 'garage':if(use('garage',{},'Гараж открыт. Заказ студии ждёт во вкладке «Аренда».')){resetUI();revealInspector();tab='garageClient';$('panel').scrollTop=0;}break;
    case 'pickLayout':if(Object.hasOwn(hallLayouts,key))chosenLayout=key;break;
    case 'hall':
    case 'expand': if(use(act,{layout:chosenLayout},act==='hall'?'Машинный зал открыт.':'Добавлен ещё один зал.'))resetUI();break;
    case 'power': use(act,{on:!g.systems[g.room].power});break;
    case 'openFloorPlan':
      if(isHall(g)){tab='floorPlan';view='infra';yard.kind=null;yard.moving=false;room3d?.reset();}
      break;
    case 'planSlot':
      if(tab==='floorPlan'){planTarget={type:'role',slot:+key};planDraft=null;}
      break;
    case 'planVent':
      if(tab==='floorPlan'){const [row,column]=key.split(':').map(Number);planTarget={type:'vent',row,column};planDraft=null;}
      break;
    case 'planChoice':
      if(tab==='floorPlan'&&planTarget)planDraft={value:key==='clear'?null:key};
      break;
    case 'planApply':{
      const args=editArgs();
      if(tab!=='floorPlan'||!args)break;
      const change=previewFloorPlan(g,args);
      if(change.error){notify(change.error,true);break;}
      if(change.warmedContracts?.length&&!await confirmGame('У действующего клиента станет теплее на входе стойки. Применить план?'))break;
      if(use('editFloorPlan',{...args,proceed:true},'План площадки сохранён.'))planDraft=null;
      break;
    }
    case 'maintenanceSelect':serviceRig=+key;serviceSpare=null;servicePart='fan';serviceDelay=0;break;
    case 'buyPart':use('buyPart',{kind:key},'Запчасть на складе.');break;
    case 'scheduleMaintenance':{
      const args={id:+key||serviceRig,targetId:serviceSpare??undefined,kind:servicePart,start:g.hour+serviceDelay};
      const review=previewMaintenance(g,args);
      if(review.error){notify(review.error,true);break;}
      use('scheduleMaintenance',args,'Работы запланированы.');break;
    }
    case 'cancelMaintenance':use('cancelMaintenance',{id:+key},'Работы отменены.');break;
    case 'oldHallSchedule':use(act,{enabled:key==='on'});break;
    case 'switchFromJournal':$('dialog').close();tab=g.challenge?'challenges':'oldHall';break;
    case 'oldHallEnter':switchMode('1');break;
    case 'oldHallExit':case 'challengeExit':switchMode(null);break;
    case 'oldHallRestart':
      if(await confirmGame('Заменить только сохранение сценария «Старый зал»?'))switchMode('1',true);
      break;
    case 'challengeEnter':
      if(isChallengeId(key))switchMode(key);
      break;
    case 'challengeRestart':{
      const id=g.challenge?.id??key;
      if(isChallengeId(id)&&await confirmGame('Начать испытание заново? Рекорд сохранится.'))switchMode(id,true);
      break;
    }
    case 'showService':serviceRig=Number(key);tab='maintenance';break;
    case 'openPower':tab='powerDesk';view='infra';$('panel').scrollTop=0;break;
    case 'setPowerMode':use(act,{enabled:ds.enabled==='true'},'Схема питания сохранена.');break;
    case 'setPowerLimit':{
      const value=document.querySelector('[data-power-limit="'+CSS.escape(key)+'"]')?.value;
      if(value!==undefined)use(act,{circuit:key,kw:value===''?null:+value},'Лимит сохранён.');
      break;
    }
    case 'assignPowerRack':{
      const value=document.querySelector('[data-power-rack="'+CSS.escape(key)+'"]')?.value;
      if(value)use(act,{id:key,circuits:[...value]},'Стойка подключена.');
      break;
    }
    case 'setPowerPriority':{
      const value=document.querySelector('[data-power-priority="'+CSS.escape(key)+'"]')?.value;
      if(value!==undefined)use(act,{id:key,priority:value===''?null:+value},'Приоритет задачи обновлён.');
      break;
    }
    case 'installGenerator':use(act,{},'Генератор установлен.');break;
    case 'armGenerator':use(act,{on:ds.on==='true'});break;
    case 'refuelGenerator':use(act,{liters:+document.querySelector('[data-power-fuel]')?.value},'Генератор заправлен.');break;
    case 'deliveryFocus':openDelivery();return;
    case 'openIssue':openIssue(key);break;
    case 'alertFix':{
      const issue=hudIssues.find(n=>n.key===key);
      if(issue?.reason==='идёт обслуживание'&&issue.rigId){serviceRig=issue.rigId;tab='maintenance';}
      else if(issue?.reason==='нет питания'&&g.systems[g.room].electricalPower?.enabled)tab='powerDesk';
      else if(issue?.rack){tab='build';}
      else tab='dispatchDesk';
      break;
    }
    case 'hudMetric':
      clearFree();revealInspector();metricsFocus=key;
      if(key==='coins')tab='coinDesk';
      else tab=key==='load'?(isHall(g)?'dispatchDesk':'system'):'finance';
      $('panel').scrollTop=0;break;
    case 'powerAlert':
      if(openIssue())break;
      // The engineering shortcut still opens the dispatcher without an active alert.
    case 'openDispatch':{
      revealInspector();
      const first=g.systems.findIndex((_,index)=>isHall(g,index));
      if(!isHall(g)&&first>=0&&use('room',{room:first}))resetUI();
      tab='dispatchDesk';break;
    }
    case 'dispatchMode':
      use('setDispatchMode',{mode:key},'Режим диспетчерской сохранён.');break;
    case 'dispatchUp':
    case 'dispatchDown':{
      const {order:old}=dispatchStatus(g);
      const order=[...old],index=order.indexOf(key),next=index+(act==='dispatchUp'?-1:1);
      if(index>=0&&next>=0&&next<order.length){
        [order[index],order[next]]=[order[next],order[index]];
        use('setDispatchOrder',{order},'Приоритет сохранён.');
      }
      break;
    }
    case 'campaignToggle':
      use('campaignToggle',{on:key==='on'});break;
    case 'enterpriseHandover':
      if(await confirmGame('Площадка A перейдёт в ожидание на час. Площадка B должна отработать без простоя. Начать проверку?')){
        use('enterpriseHandover',{enterpriseId:key,proceed:true},'Началась проверка переключения.');
      }
      break;
    case 'openSpecial':tab='special';syncSpecial(specialSelection.key);$('panel').scrollTop=0;break;
    case 'specialPick':
      if(specialSelection.key!==key){specialSelection={key,rooms:[],ids:[]};syncSpecial(key);}
      break;
    case 'specialSign':{
      const offer=specialOffers(g).find(o=>o.key===specialSelection.key);
      if(offer&&use('specialSign',{...specialSelection,offerId:offer.id},'Заказ принят, ресурсы зарезервированы.')){
        specialSelection={key:offer.key,rooms:[],ids:[]};syncSpecial(offer.key);
      }
      break;
    }
    case 'enterpriseOffer':enterpriseOffer=key;break;
    case 'enterpriseSign':
      use('enterpriseSign',{offerId:key,rooms:[...enterpriseRooms],ids:[]},'Подписан пилот.');break;
    case 'enterpriseLaunch':{
      const id=enterpriseSelection[key];
      use('enterpriseLaunch',{enterpriseId:key,ids:id?[id]:[]},'Второй зал запущен.');break;
    }
    case 'enterpriseCancel':
      {const quote=previewEnterprise(g,{enterpriseId:key});
      if(await confirmGame('Прервать проект? Штраф '+money(quote.cancellationPenalty??0)+'. Будущие выплаты отменятся, резерв освободится.')){
        use('enterpriseCancel',{enterpriseId:key,proceed:true},'Проект прерван.');
      }}
      break;
    case 'selectOffer':offerId=key;leaseTerms={};feedback=null;leaseIds.clear();break;
    case 'quoteOffer':{
      offerId=key;leaseTerms={id:key,...readNegotiation()};feedback={id:key,...negotiate(g,key,leaseTerms)};break;
    }
    case 'signOffer':
    case 'signCounter':{
      offerId=key;
      const terms=act==='signCounter'?readCounter(g,key,leaseTerms):readNegotiation();
      if(!terms){notify('Предложи условия заново.',true);break;}
      const proposed=negotiate(g,key,terms);
      if(proposed.status!=='accepted'){feedback={id:key,...proposed};leaseTerms={id:key,...terms};break;}
      if(use('contract',{offerId:key,terms,ids:readLeaseGPUs()},'Контракт подписан.')){feedback=null;leaseTerms={};leaseIds.clear();}
      break;
    }
    case 'renewLease':
    case 'cancelRenewal':
      use('renewContract',{offerId:key,on:act==='renewLease'},act==='renewLease'?'Продление запланировано.':'Договор завершится в срок.');break;
    case 'endLease':{
      const c=g.contracts.find(c=>contractId(c)===key&&c.room===g.room);
      if(c&&await confirmGame('Завершить договор сейчас? Будет удержано '+money(Math.round(offerFor(c).pay*.18))+'.')){
        use('endContract',{offerId:key,proceed:true},'Договор завершён.');
      }
      break;
    }
    case 'achievementFilter':if(['all','pending','earned'].includes(key))achievementFilter=key;break;
    case 'dayContractDesk':revealInspector();tab='dayContract';$('panel').scrollTop=0;break;
    case 'dayContractSign':use(act,{plan:dayPlan,ids:[...dayRigs]},'Договор подписан. Сбой внесён в расписание.');break;
    case 'dayContractCancel':if(await confirmGame('Расторгнуть контракт с максимальным штрафом?'))use(act,{proceed:true});break;
    case 'modelSelect':modelId=+key;approvedGPUs.clear();break;
    case 'modelForm':modelId=null;modelRevisionName='';approvedGPUs.clear();break;
    case 'modelRevision':{
      const model=activeModel();if(!model)break;
      modelKey=model.key;datasetKey=model.quality;training=model.training;
      modelRevisionName=model.name??'';modelId=null;approvedGPUs.clear();break;
    }
    case 'issueKey':case 'revokeKey':
      if(act==='issueKey'||await confirmGame('Отозвать ключ? Новая заявка появится после окончания договора.'))
        use(act,{modelId,client:Number(key)},act==='issueKey'?'Клиент подключён.':'Ключ отозван.');
      break;
    case 'modelPricing':{
      const mode=$('model-billing-mode');
      if(mode)use(act,{modelId,mode:mode.value,apiPrice:+$('model-api-price').value,
        subscriptionPrice:+$('model-subscription-price').value,quota:+$('model-subscription-quota').value},'Тарифы сохранены.');
      break;
    }
    case 'train':
    case 'deploy':{
      const spec=models[act==='deploy'?activeModel()?.key:modelKey];
      if(!spec)break;
      if(use(act,{modelId,key:modelKey,quality:datasetKey,training,name:act==='train'?$('model-name')?.value??'':undefined,ids:freeGPUs(spec.vram).filter(r=>approvedGPUs.has(r.id)).map(r=>r.id)},
        act==='train'?'Обучение началось.':'Игровой API запущен.')){
        if(act==='train')modelId=g.models.at(-1).id;
        approvedGPUs.clear();
      }break;
    }
    case 'stopModel':
      if(activeModel()?.phase==='live'||await confirmGame('Прервать обучение? Купленный датасет не возмещается.'))use(act,{modelId});break;
    case 'forgetModel':
      if(activeModel()&&await confirmGame('Удалить эту сохранённую модель?')){if(use(act,{modelId}))modelId=null;}break;
    case 'loan':
      if(await confirmGame('Взять '+money(loanTerms.principal)+'? Возврат '+money(loanTerms.principal*(1+loanTerms.rate))+' через '+loanTerms.duration+' игровых часов.'))use('loan',{},'Кредит зачислен.');break;
    case 'repay':use('repay',{},'Оплата проведена.');break;
    case 'journal': if($('internet').open)$('internet').close();journal();break;
    case 'export':
      downloadSave(activeRun?encode(g):saved.raw,g.challenge?'Rackroom-'+g.challenge.id+'.json':g.scenario?'Rackroom-old-hall.json':'Rackroom-save.json');break;
    case 'import': $('import-file').click();break;
    case 'applyImport':
      if(importCandidate){const candidate=importCandidate;importCandidate=null;save();$('dialog').close();void launchRun(candidate,{commit:true});}
      return;
    case 'new':
      save();$('dialog').close();checkSaves();showFront('confirm',{back:'pause'});return;
  }
  render(true);
  if(act==='hudMetric'||act==='garage'||act==='openDispatch')showControls();
});
$('import-file').addEventListener('change',async e=>{
  const file=e.target.files[0];e.target.value=''; if(!file)return;
  try{
    if(file.size>640000)throw Error('Файл слишком большой.');
    importCandidate=decode(await file.text());
    $('dialog-title').textContent='Загрузить сохранение?';
    $('dialog-body').innerHTML='<p>День '+(1+Math.floor(importCandidate.hour/24))+' · касса '+money(importCandidate.cash)+
      ' · устройств '+importCandidate.rigs.length+'. Импорт заменит '+(importCandidate.challenge?'прогресс испытания «'+escaped(challengeCatalog[importCandidate.challenge.id].title)+'»':importCandidate.scenario?'прогресс сценария «Старый зал»':'основной прогресс')+'.</p><div class="actions">'+
      button('Заменить прогресс','applyImport',{cls:'primary'})+button('Отмена','journal')+'</div>';
  }catch(error){importCandidate=null;$('dialog-body').insertAdjacentHTML('afterbegin','<p class="notice">Файл не загружен. Текущее сохранение не изменилось.</p>');}
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.dataset.frontSetting){setFrontOption(el);return;}
  if(el.closest('#internet')&&!el.closest('#inspector'))return;
  if(el.id==='free-zone'){if(freePlace)freePlace.zone=Number(el.value);return;}
  if(el.id==='theme-choice'){theme=el.value;saveInterface();render(true);return;}
  if(el.hasAttribute('data-workshop-target')){workshopTarget=+el.value||null;render(true);return;}
  if(workshopViewChange(workshopView,el)){render(true);return;}
  if(el.matches('[data-power-limit],[data-power-rack],[data-power-priority],[data-power-fuel]'))return;
  if(el.id==='maintenance-part')servicePart=el.value;
  if(el.id==='maintenance-spare')serviceSpare=+el.value||null;
  if(el.id==='maintenance-delay')serviceDelay=+el.value||0;
  if(el.id==='dispatch-room'&&use('room',{room:+el.value})){resetUI();tab='dispatchDesk';}
  if(el.dataset.dispatchCap!==undefined)use('setDispatchCap',{category:el.dataset.dispatchCap,percent:+el.value},'Лимит сохранён.');
  if(el.dataset.specialRoom!==undefined){
    const leg=+el.dataset.specialRoom;
    specialSelection.rooms[leg]=+el.value;specialSelection.ids[leg]=[];
  }
  if(el.dataset.specialRig!==undefined){
    const leg=+el.dataset.specialRig, id=+el.value;
    const set=new Set(specialSelection.ids[leg]??[]);
    if(el.checked)set.add(id);else set.delete(id);
    specialSelection.ids[leg]=[...set];
  }
  if(el.dataset.enterpriseRoom!==undefined)enterpriseRooms[+el.dataset.enterpriseRoom]=+el.value;
  if(el.dataset.enterpriseRig!==undefined)enterpriseSelection[el.id.slice('enterprise-gpu-'.length)]=+el.value||null;
  if(el.id.startsWith('model-billing-')||el.id.startsWith('model-api-')||el.id.startsWith('model-subscription-')||el.id==='model-name')return;
  if(el.id==='day-contract-plan')dayPlan=el.value;
  if(el.dataset.dayRig!==undefined){const id=Number(el.dataset.dayRig);if(el.checked)dayRigs.add(id);else dayRigs.delete(id);}
  if(el.id==='model-select'){modelKey=el.value;approvedGPUs.clear();}
  if(el.id==='dataset-select')datasetKey=el.value;
  if(el.id==='training-select')training=+el.value;
  if(el.dataset.gpu){const id=+el.dataset.gpu;if(el.checked)approvedGPUs.add(id);else approvedGPUs.delete(id);}
  if(el.dataset.leaseGpu){const id=+el.dataset.leaseGpu;if(el.checked)leaseIds.add(id);else leaseIds.delete(id);}
  if(el.id.startsWith('lease-')){const current=offers(g).find(o=>o.id===offerId)??offers(g)[0];if(current)leaseTerms={id:current.id,...readNegotiation()};return;}
  if(el.id!=='import-file')render(true);
});
document.addEventListener('input',e=>{
  if(e.target.matches('input[type=search][data-workshop-input]')&&workshopViewChange(workshopView,e.target))render(true);
});
document.addEventListener('keydown',e=>{
  if(document.body.classList.contains('desk-camera')&&!$('internet').open){
    if(e.code==='Escape')room3d?.returnFromDesk();
    e.preventDefault();return;
  }
  if(front){
    if(e.code==='Escape'&&!$('dialog').open){
      e.preventDefault();
      if(front==='pause')void handleFront('resume');
      else if(['settings','scenarios','confirm','admin'].includes(front))void handleFront('back');
    }
    if(!$('dialog').open&&e.code==='Tab'){
      const items=[...$('front-screen').querySelectorAll('button:not(:disabled),input,select')];
      const first=items[0],last=items.at(-1),selected=document.activeElement;
      if(e.shiftKey&&selected===first){e.preventDefault();last?.focus();}
      else if(!e.shiftKey&&selected===last){e.preventDefault();first?.focus();}
    }
    return;
  }
  if($('internet').open){
    if(e.code==='Space'&&!e.repeat&&!e.target.closest('button,input,select,textarea')){e.preventDefault();speed=speed?0:1;render(true);}
    return;
  }
  if(e.code==='KeyI'&&!e.repeat&&!e.target.closest('input,select,dialog')&&!e.ctrlKey&&!e.metaKey){e.preventDefault();document.querySelector('[data-action=toggleInspector]').click();return;}
  if(e.defaultPrevented||e.target.closest('[data-game-controls]'))return;
  if(freePlace&&!e.target.closest('input,select,dialog')&&!e.ctrlKey&&!e.metaKey){
    if(e.code==='Escape'){e.preventDefault();clearFree();render(true);return;}
    if(e.code==='KeyR'){e.preventDefault();document.querySelector('[data-action=freeRotate]')?.click();return;}
    if(e.code==='Enter'&&e.target.tagName!=='BUTTON'&&freePicked){e.preventDefault();confirmFree();return;}
  }
  if(e.code==='Escape'&&(yard.kind||yard.moving)&&!$('dialog').open){
    yard={...yard,kind:null,moving:false,hover:null};render(true);return;
  }
  if(e.code==='Escape'&&!$('dialog').open&&!e.repeat){e.preventDefault();modalTrigger=document.activeElement;save();showFront('pause');return;}
  if(e.code==='KeyR'&&tab==='build'&&(yard.kind||yard.moving)&&!e.target.closest('input,select,dialog')&&!e.ctrlKey&&!e.metaKey){
    e.preventDefault();yard.rotation=(yard.rotation+1)%4;render(true);return;
  }
  if(e.code==='Space'&&!e.repeat&&!e.target.closest('button,input,select,dialog')&&!$('dialog').open){
    e.preventDefault();speed=speed?0:1;render(true);
  }
});
function pump(){
  const now=performance.now(), stopped=Boolean(front)||!activeRun||document.hidden,dt=frameDelta(now,lastTime,stopped);
  lastTime=now;if(stopped)return;
  elapsed+=dt;
  if(speed&&(g.marks.bought||g.usedGpu?.phase==='ordered'||g.challenge||g.scenario||g.net.shops.orders.some(o=>o.qty>o.cancelled+o.batches.reduce((n,b)=>n+b.delivered,0))||g.net.banks.loan||g.systems.some(s=>s.provider?.pending||s.provider?.active)||g.garageClient)){
    frameCarry+=dt*speed/10;
    if(frameCarry>=.125){
      const seen=sound?new Set(g.net.world.inbox.map(mail=>mail.id)):null;
      const priorCard=g.usedGpu?.phase;
      while(frameCarry>=.125){advance(g,.125);frameCarry-=.125;}
      if(sound&&priorCard==='ordered'&&g.usedGpu?.phase==='delivered')audio.play('delivery');
      if(seen&&g.net.world.inbox.some(mail=>mail.id.startsWith('delivered:')&&!seen.has(mail.id)))audio.play('delivery');
    }
  }
  if(now-paintAt>=500){render();paintAt=now;}
  if(elapsed>=3){save();elapsed=0;}
}
document.addEventListener('visibilitychange',()=>{lastTime=performance.now();if(document.hidden)save();});
window.addEventListener('pagehide',save);
function setEco(enabled){
  eco=enabled;
  try{localStorage.setItem(graphicsKey,eco?'eco':'standard');}catch{}
  applyAppearance();
}
$('front-screen').addEventListener('input',event=>{
  const slider=event.target;
  if(!slider.matches('[data-volume]'))return;
  volume=slider.valueAsNumber;
  slider.nextElementSibling.textContent=volume+'%';
  audio.setVolume(volume);
  if(volume>0&&!sound){
    sound=true;audio.setEnabled(true);void audio.unlock();
    $('front-screen').querySelector('[data-front-setting=sound]').checked=true;
  }
  saveInterface();
});
function setFrontOption(el){
  const key=el.dataset.frontSetting;
  if(key==='instant')instant=el.checked;
  if(key==='compact')compact=el.checked;
  if(key==='sensitivity')sensitivity=Number(el.value);
  if(key==='theme'&&['system','dark','light'].includes(el.value))theme=el.value;
  if(key==='eco')setEco(el.checked);
  if(key==='glass')glass=el.checked;
  if(key==='sound'){sound=el.checked;audio.setEnabled(sound);if(sound)void audio.unlock();}
  if(key==='tips'){
    tipsForNew=el.checked;
    if(activeRun&&frontBack==='pause'){g.intro={tips:el.checked};save();}
  }
  saveInterface();if(activeRun)render(true);paintFront();
}
async function handleFront(action,key,target){
  if(launching)return;
  if(sound)void audio.unlock();
  switch(action){
    case 'continue':continueRun();break;
    case 'new':
      checkSaves();
      if(mainSaved.raw||mainSaved.error)showFront('confirm',{back:front});
      else void launchRun(createFreshGame(),{commit:true,startSpeed:1});
      break;
    case 'confirmNew':save();void launchRun(createFreshGame(),{commit:true,startSpeed:1});break;
    case 'export':
      downloadSave(front==='admin'?encode(g):mainSaved.raw??(activeRun?encode(g):saved.raw),'Rackroom-backup.json');break;
    case 'import':inputSave();break;
    case 'admin':case 'adminAsk':case 'adminConfirm':case 'adminStop':
      if(!activeRun||g.scenario||g.challenge||!['pause','admin'].includes(front))return;
      adminResult='';
      if(action==='adminStop'||(action==='adminConfirm'&&pending)){
        adminResult=adminCommand(g,action==='adminStop'?'stop':pending);
        save();render(true);
      }
      pending=action==='adminAsk'&&credits.includes(+key)?+key:0;
      showFront('admin',{back:'pause'});break;
    case 'settings':case 'scenarios':showFront(action,{back:front});break;
    case 'back':showFront(frontBack);break;
    case 'resume':if(activeRun){showFront(null);focusGame();}break;
    case 'menu':save();checkSaves();showFront('menu');break;
    case 'scenario':{
      if(!(key==='1'||isChallengeId(key)))return;
      const checkpoint=savedMode(key);
      if(checkpoint.error){showFront('error',{error:checkpoint.error});return;}
      try{const item=checkpoint.game??loadMode(key);void launchRun(item,{commit:!checkpoint.game,startSpeed:0});}
      catch(error){showFront('error',{error:error.message});}
      break;
    }
    case 'ecoRetry':case 'retry':{
      if(action==='ecoRetry')setEco(true);
      if(retryRun){const {next,commit,startSpeed}=retryRun;void launchRun(next,{commit,startSpeed,rebuild:true});}
      else void boot();
      break;
    }
  }
}
audio.setVolume(volume);
audio.setEnabled(sound);
installGameControls();
setInterval(pump,125);
void boot();

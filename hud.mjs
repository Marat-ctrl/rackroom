const business=new Set(['business','rent','models','finance','enterprise','garageClient','special','coinDesk','dayContract']);
const building=new Set(['build','floorPlan','freeBuild']);
const hardware=new Set(['shop','workbench','storageDesk','walkService']);
export function paneGroup(pane){
  if(business.has(pane))return 'business';
  if(building.has(pane))return 'build';
  if(hardware.has(pane))return 'shop';
  return 'system';
}
const actionFor={
  'нет питания':'Проверить питание',
  'нет сети':'Проверить сеть',
  'перегрев':'Проверить охлаждение',
  'идёт обслуживание':'Открыть обслуживание',
  'задача приостановлена':'Открыть диспетчерскую'
};
const systemCause={grid:'Авария питания',net:'Сбой сети',cool:'Сбой охлаждения'};
const jobCause={'grid-off':'нет питания','thermal-trip':'перегрев',maintenance:'идёт обслуживание',power:'нет питания',network:'нет сети',cooling:'перегрев'};
function rigProblem(g,rig,{zones=[],assignments=[],offline=()=>false}){
  const sys=g.systems[rig.room], rack=sys.units?.find(unit=>unit.id===rig.rack);
  const zone=zones.find(z=>z.zone===(rack?.zone??0));
  const task=assignments.find(job=>job.rigIds?.includes(rig.id));
  if(!sys.power||zone&&!zone.online)return 'нет питания';
  if(rig.tripped)return 'перегрев';
  if(offline(rig.id))return 'идёт обслуживание';
  if(['mine','serve','rent'].includes(rig.mode)&&zone&&(!zone.network||zone.netAvailable===0))return 'нет сети';
  if(task?.state==='paused')return jobCause[task.reason]??(task.electricalIssue?'нет питания':'задача приостановлена');
  return null;
}
export function modelServiceReason(g,m,options={}){
  if(m.phase!=='live')return null;
  const rows=m.ids.map(id=>g.rigs.find(r=>r.id===id)).filter(Boolean);
  if(!rows.length)return null;
  const issues=rows.map(rig=>rigProblem(g,rig,options));
  return issues.every(Boolean)?issues[0]:null;
}
export function rackroomNotices(g,options={}){
  const sys=g.systems[g.room], result=[];
  if(sys.site==='bedroom'&&['delivered','open'].includes(g.usedGpu?.phase))
    result.push({key:'delivery',kind:'delivery',label:g.usedGpu.phase==='open'?'Карта распакована':'Коробка на столе'});
  if(!Array.isArray(sys.units))return result;
  const racks=sys.units.filter(unit=>unit.kind==='rack');
  for(const rack of racks){
    const peers=g.rigs.filter(r=>r.room===g.room&&r.rack===rack.id);
    const zone=options.zones?.find(z=>z.zone===(rack.zone??0));
    const affected=peers.filter(r=>r.mode!=='idle'||r.tripped).map(r=>[r,rigProblem(g,r,options)]).find(([,problem])=>problem);
    const reason=affected?.[1]??(!sys.power?'нет питания':zone&&!zone.online&&peers.length?'нет питания':null);
    if(reason)result.push({key:'rack:'+rack.id,kind:'issue',rack:rack.id,slot:rack.slot,rigId:affected?.[0].id??null,
      label:'Стойка '+String(rack.slot+1).padStart(2,'0'),reason,action:actionFor[reason]});
  }
  const incident=options.incident;
  if(!result.some(item=>item.kind==='issue')){
    if(incident&&incident.start<=g.hour&&g.hour<incident.start+incident.length)
      result.push({key:'facility',kind:'issue',rack:null,label:systemCause[incident.type]??'Авария на площадке',reason:'проверь диспетчерскую',action:'Открыть диспетчерскую'});
    else if(!sys.power)result.push({key:'facility',kind:'issue',rack:null,label:'Зал обесточен',reason:'выключено питание',action:'Открыть диспетчерскую'});
  }
  return result;
}

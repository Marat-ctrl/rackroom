const linkFamilies={
  copper:['network','rj45',[]],
  optical:['network','sfp',[]],
  fabric:['network','qsfp',[]],
  sas:['storage','mini-sas',['sata','sas']],
  nvme:['storage','oculink',['nvme']]
};

const links=[
  // Model, price, level, port count, rate per port (Gb/s), PCIe lanes, idle W, direct/expanded bays.
  ['copper','Rima 1D',15,0,1,1,1,2.1,0],
  ['copper','Rima 1D Duo',23,0,2,1,1,3.2,0],
  ['copper','Rima 2S',27,0,1,2.5,1,3.8,0],
  ['copper','Rima 5F',42,1,2,5,2,6.1,0],
  ['copper','Rima 10T',61,1,2,10,4,9.3,0],
  ['optical','Sayan Trail',41,0,1,10,2,4.7,0],
  ['optical','Sayan Ridge',58,1,2,10,4,6.2,0],
  ['optical','Sayan Spur',64,1,1,25,4,6.7,0],
  ['optical','Sayan Ridge 25',90,1,2,25,4,8.9,0],
  ['optical','Sayan Summit',136,2,4,25,8,15.2,0],
  ['fabric','Boreal Arc 40',83,1,1,40,4,7.2,0],
  ['fabric','Boreal Arc 50',96,1,1,50,4,8.1,0],
  ['fabric','Boreal Span',137,2,2,50,8,12.1,0],
  ['fabric','Boreal Polar',156,2,1,100,8,11.3,0],
  ['fabric','Boreal Twin',239,2,2,100,16,19.5,0],
  ['sas','Orel S6 Compact',29,0,1,24,4,5.5,4],
  ['sas','Orel S6 Pair',45,0,2,24,4,7.7,8],
  ['sas','Orel S12 Pair',63,1,2,48,8,9.4,8],
  ['sas','Orel S12 Wide',89,1,4,48,8,12.5,16],
  ['sas','Orel S24 Expander',135,2,4,96,16,16.1,24],
  ['nvme','Polar N2',43,0,2,16,4,4.3,2],
  ['nvme','Polar N4',68,1,4,16,4,6.9,4],
  ['nvme','Polar Fast 4',96,1,4,32,8,8.7,4],
  ['nvme','Polar N8',138,2,8,24,8,12.9,8],
  ['nvme','Polar Switch 16',218,2,8,32,16,19.2,16]
];

const chassisFamilies={
  compact:['tower',['mini-itx'],['sfx']],
  tower:['tower',['atx','micro-atx','mini-itx'],['atx','sfx']],
  frame:['tower',['atx','micro-atx','mini-itx'],['atx']],
  short:['rack',['micro-atx','mini-itx'],['sfx','crps']],
  general:['rack',['atx','micro-atx','mini-itx'],['atx','crps']],
  compute:['rack',['e-atx','atx','micro-atx'],['crps']],
  shelf:['rack',['mini-itx'],['crps']]
};

const chassis=[
  // Model, price, level, U, depth, slots, GPUs, bays, air-cooling limit (W), fan W, cooler mm, radiator mm.
  ['compact','Lira S3',29,0,0,264,2,1,2,180,3.2,47,0],
  ['compact','Lira S5',44,0,0,309,3,1,3,255,4.8,68,120],
  ['compact','Lira Air',63,1,0,350,3,1,4,360,7.3,84,240],
  ['compact','Lira Tall',79,1,0,384,4,2,4,410,9.9,111,240],
  ['tower','Brig Town',35,0,0,391,4,1,4,310,5.2,145,120],
  ['tower','Brig Loft',53,0,0,425,5,2,5,460,7.4,159,240],
  ['tower','Brig Draft',75,1,0,462,6,2,6,620,12.3,168,280],
  ['tower','Brig High',106,2,0,527,8,3,8,820,18.5,181,360],
  ['frame','Iney Bench',31,0,0,352,3,1,2,380,3.6,180,0],
  ['frame','Iney Duo',45,0,0,421,5,2,3,570,6.2,180,240],
  ['frame','Iney Workshop',72,1,0,500,7,3,4,980,11.3,187,280],
  ['frame','Iney Span',104,2,0,572,9,4,4,1450,19.1,192,360],
  ['short','Arka Edge 2',52,0,2,328,2,1,3,260,8.3,52,0],
  ['short','Arka Edge 3',63,0,3,351,3,1,4,390,10.6,84,120],
  ['short','Arka Relay 3',78,1,3,390,4,2,4,520,14.2,89,120],
  ['short','Arka Relay 4',98,1,4,430,5,2,6,690,16.1,128,240],
  ['general','Mayak Core 2',69,0,2,482,3,1,4,440,14.1,58,0],
  ['general','Mayak Core 3',88,1,3,535,4,2,6,600,17.2,88,120],
  ['general','Mayak Core 4',114,1,4,568,6,2,8,850,21.5,142,240],
  ['general','Mayak Vault 4',151,2,4,638,7,3,12,1010,31.0,149,280],
  ['compute','Skala Jet 2',127,1,2,622,4,2,4,950,39.6,54,0],
  ['compute','Skala Jet 4',179,2,4,688,7,4,6,1860,62.2,122,240],
  ['compute','Skala Spur 4',231,2,4,734,10,6,6,2370,74.9,129,360],
  ['compute','Skala Flow 6',309,2,6,809,14,8,8,3350,128.5,179,360],
  ['shelf','Osoka Tray 8',81,0,2,456,1,0,8,210,13.2,54,0],
  ['shelf','Osoka Tray 12',104,1,2,564,1,0,12,260,18.4,54,0],
  ['shelf','Osoka Vault 18',167,2,3,621,1,0,18,350,28.6,85,0],
  ['shelf','Osoka Vault 24',218,2,4,723,1,0,24,495,39.8,115,0]
];

const slug=name=>name.toLowerCase().replaceAll(' ','-');
const makeLink=([family,name,price,level,ports,perPortGbps,pcieLanes,watts,driveBays])=>{
  const [role,portType,supports]=linkFamilies[family];
  const gbps=ports*perPortGbps;
  const port=family==='optical'&&perPortGbps>10?'sfp28':portType;
  return Object.freeze({id:'link-'+slug(name),category:'link',family,name,price,level,role,
    interface:port,ports,perPortGbps,gbps,pcieLanes,watts,idleW:watts,driveBays,
    networkGbps:role==='network'?gbps:0,storageGbps:role==='storage'?gbps:0,
    driveInterfaces:Object.freeze([...supports])});
};

const makeCase=([family,name,price,level,sizeU,depthMm,slots,gpus,driveBays,coolingWatts,watts,maxCoolerMm,radiatorMm])=>{
  const [mount,boards,supplies]=chassisFamilies[family];
  const extended=family==='compute'&&depthMm>=730;
  return Object.freeze({id:'case-'+slug(name),category:'case',family,name,price,level,mount,rack:mount==='rack',
    sizeU,depthMm,slots,gpus,driveBays,coolingWatts,airflow:coolingWatts,watts,idleW:watts,maxCoolerMm,radiatorMm,
    formFactors:Object.freeze(extended?['ssi-eeb',...boards]:[...boards]),psuFormFactors:Object.freeze([...supplies])});
};

export const siteParts=Object.freeze([...links.map(makeLink),...chassis.map(makeCase)]);

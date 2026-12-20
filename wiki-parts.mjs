import {partsById,partsList} from './parts-catalog.mjs';

export const escapeWiki=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const normalize=value=>String(value??'').toLocaleLowerCase('ru').replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const specs={
  gpu:['Видеокарты',[['vram','Видеопамять','ГБ'],['watts','Мощность','Вт'],['lengthMm','Длина','мм'],['slots','Занимаемые слоты'],['pcie','Поколение PCIe'],['lanes','Линии PCIe'],['connectors','Разъёмы питания'],['compute','Игровая вычислительная мощность']]],
  cpu:['Процессоры',[['socket','Сокет'],['cores','Ядра'],['threads','Потоки'],['clockGhz','Базовая частота','ГГц'],['boostGhz','Частота ускорения','ГГц'],['tdp','Тепловой пакет','Вт'],['memory','Тип памяти'],['ecc','ECC']]],
  ram:['Память',[['memory','Тип памяти'],['gb','Объём комплекта','ГБ'],['modules','Модулей'],['speed','Скорость','МТ/с'],['ecc','ECC']]],
  drive:['Накопители',[['media','Тип'],['capacity','Ёмкость','ГБ'],['interface','Интерфейс'],['formFactor','Форм-фактор'],['read','Чтение','МБ/с'],['write','Запись','МБ/с'],['endurance','Ресурс','ТБ записи']]],
  board:['Материнские платы',[['socket','Сокет'],['formFactor','Форм-фактор'],['memory','Тип памяти'],['ramSlots','Слоты памяти'],['maxRamGb','Предел памяти','ГБ'],['ecc','ECC'],['cpuTdp','Предел процессора','Вт'],['gpuSlots','Слоты GPU'],['nvmeSlots','Слоты NVMe'],['sataPorts','Порты SATA']]],
  psu:['Блоки питания',[['watts','Номинальная мощность','Вт'],['efficiency','КПД','%'],['gpuConnectors','Разъёмы GPU'],['formFactor','Форм-фактор'],['redundant','Резервирование']]],
  cooling:['Охлаждение',[['sockets','Сокеты'],['tdp','Отвод тепла','Вт'],['watts','Потребление','Вт'],['heightMm','Высота','мм'],['liquid','Жидкостное'],['radiatorMm','Радиатор','мм']]],
  link:['Сетевые карты и контроллеры',[['interface','Интерфейс'],['ports','Порты'],['perPortGbps','Скорость порта','Гбит/с'],['networkGbps','Пропускная способность сети','Гбит/с'],['storageGbps','Канал накопителей','Гбит/с'],['driveInterfaces','Интерфейсы накопителей'],['driveBays','Подключаемые накопители']]],
  case:['Корпуса и рамы',[['mount','Тип монтажа'],['sizeU','Высота в стойке','U'],['depthMm','Глубина','мм'],['maxGpuMm','Предельная длина GPU','мм'],['formFactors','Форматы плат'],['psuFormFactors','Форматы БП'],['gpus','Вместимость GPU'],['driveBays','Отсеки накопителей'],['maxCoolerMm','Предельная высота кулера','мм'],['radiatorMm','Радиатор','мм']]]
};
const numbers=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3});
const format=(value,unit)=>{
  if(typeof value==='boolean')return value?'Да':'Нет';
  if(Array.isArray(value))return value.join(', ');
  if(typeof value==='number')return numbers.format(unit==='%'?value*100:value)+(unit?' '+unit:'');
  return value;
};
const index=partsList.map(part=>({part,terms:normalize([part.id,part.name,part.sku,part.family,specs[part.category][0],
  ...specs[part.category][1].flatMap(([key])=>typeof part[key]==='number'||typeof part[key]==='boolean'?[]:[part[key]])].join(' '))}));
const pageSize=18;

export function wikiPartIndex(query,requestPage){
  const words=normalize(query).split(' ').filter(Boolean);
  const exact=partsById[String(query).toLocaleLowerCase('ru').trim()];
  const hits=exact?[{part:exact}]:words.length?index.filter(row=>words.every(word=>row.terms.includes(word))):index;
  const pages=Math.max(1,Math.ceil(hits.length/pageSize));
  const page=Math.max(0,Math.min(pages-1,Number.isFinite(requestPage)?Math.trunc(requestPage):0));
  const start=page*pageSize;
  const rows=hits.slice(start,start+pageSize).map(({part})=>'<button type="button" class="wiki-card" data-net-action="wikiPart" data-id="'+escapeWiki(part.id)+'"><strong>'+escapeWiki(part.name)+'</strong><span>'+escapeWiki(specs[part.category][0])+'</span></button>').join('');
  const pageButton=(target,label)=>'<button type="button" data-net-action="wikiPartPage" data-id="'+target+'">'+label+'</button>';
  return '<section class="wiki-topic"><h3 class="wiki-count">Детали · '+hits.length+'</h3>'+
    (rows?'<div class="wiki-grid">'+rows+'</div>':'<p class="wiki-empty">По запросу нет деталей. Попробуй модель, ID или тип памяти.</p>')+
    (pages>1?'<nav class="wiki-jumps" aria-label="Страницы каталога">'+(page>0?pageButton(page-1,'← Назад'):'')+
      '<span>Страница '+(page+1)+' из '+pages+'</span>'+(page+1<pages?pageButton(page+1,'Дальше →'):'')+'</nav>':'')+'</section>';
}

export function wikiPartArticle(id,query){
  const part=partsById[id];
  if(!part)return '';
  const [category,fields]=specs[part.category];
  const rows=fields.filter(([key])=>part[key]!=null&&(!Array.isArray(part[key])||part[key].length)).map(([key,title,unit])=>
    '<div><dt>'+escapeWiki(title)+'</dt><dd>'+escapeWiki(format(part[key],unit))+'</dd></div>').join('');
  return '<button type="button" data-net-action="wikiIndex">← '+(query?'К результатам':'В справочник')+'</button>'+
    '<article class="wiki-article"><header><span>'+escapeWiki(category)+'</span><h2>'+escapeWiki(part.name)+'</h2>'+
    '<p>ID: '+escapeWiki(part.id)+(part.sku?' · Артикул: '+escapeWiki(part.sku):'')+'</p></header>'+
    '<dl class="wiki-specs">'+rows+'</dl><p>Характеристики из игрового каталога. Совместимость проверь на своей сборке.</p>'+
    '<div class="wiki-jumps" aria-label="Действия с деталью"><button type="button" data-net-action="wikiStore" data-id="'+escapeWiki(part.category)+
    '" data-part="'+escapeWiki(part.id)+'">В магазин</button><button type="button" data-net-action="wikiJump" data-id="workbench">К конструктору</button>'+
    '<button type="button" data-net-page="bench">На Стенд</button></div></article>';
}

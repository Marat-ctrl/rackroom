import {platformParts} from './platform-parts.mjs';
import {computeParts} from './compute-parts.mjs';
import {siteParts} from './site-parts.mjs';

import {extraCompute,extraComputePilot} from './catalog-add-compute.mjs';
import {extraPlatform,extraPlatformPilot} from './catalog-add-platform.mjs';

export const partCategories=Object.freeze(['gpu','cpu','ram','drive','board','psu','cooling','link','case']);
export const legacyParts=Object.freeze([...computeParts,...platformParts,...siteParts]);
const pilot=typeof __RACKROOM_CATALOG_PILOT__!=='undefined'&&__RACKROOM_CATALOG_PILOT__;
const stock=[...legacyParts,...(pilot?extraComputePilot:extraCompute),...(pilot?extraPlatformPilot:extraPlatform)];
export const partsList=Object.freeze(partCategories.flatMap(category=>stock.filter(part=>part.category===category)));
export const partsById=Object.freeze(Object.assign(Object.create(null),Object.fromEntries(partsList.map(part=>[part.id,part]))));
export const partCounts=Object.freeze(Object.fromEntries(partCategories.map(category=>[category,partsList.filter(part=>part.category===category).length])));

if(partsList.length!==stock.length||Object.keys(partsById).length!==stock.length)
  throw new Error('В каталоге деталей есть дубль ID или неизвестная категория.');

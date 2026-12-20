import {atlasCss} from './interface-art.mjs';
import {build} from 'esbuild';
import {readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
const packed=await build({entryPoints:['app.mjs'],bundle:true,minify:true,write:false,format:'iife',target:'safari17',define:{__RACKROOM_CATALOG_PILOT__:process.env.RACKROOM_CATALOG_PILOT==='1'?'true':'false'},legalComments:'inline'});
const js=packed.outputFiles[0].text;
const [layout,baseCss,workshopCss,netCss,frontCss,introCss,netRefreshCss,controlsCss,hudCss,modelsCss,internetCss]=await Promise.all(['public/index.html','public/rackroom.css','public/workshop.css','public/net.css','public/front-screen.css','public/first-run.css','public/net-world-refresh.css','public/game-controls.css','public/hud-23.css','public/models-23.css','public/internet-23.css'].map(p=>readFile(p,'utf8')));
const illustrated=await Promise.all(['hardware','sites','services'].map(async name=>{
  const bytes=await readFile('public/art/'+name+'.jpg').catch(error=>{if(error.code!=='ENOENT')throw error;});
  return bytes?atlasCss(name,bytes):'';
}));
const [artStyles,guideStyles,benchStyles,upgradeStyles,achievementStyles,wiki26Styles,catalog26Styles]=await Promise.all(['public/interface-24.css','public/wiki-24.css','public/bench-25.css','public/upgrade-25.css','public/achievements-25.css','public/wiki-26.css','public/catalog-26.css'].map(p=>
  readFile(p,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;return '';})));
const css=[baseCss,workshopCss,netCss,frontCss,introCss,netRefreshCss,controlsCss,hudCss,modelsCss,internetCss,artStyles,guideStyles,benchStyles,upgradeStyles,achievementStyles,wiki26Styles,catalog26Styles,...illustrated,await readFile('public/desktop.css','utf8')].join('\n');
const media=await Promise.all([0,1].map(async i=>'<meta id="film-'+i+'" content="data:video/mp4;base64,'+(await readFile('public/media/'+i+'.mp4')).toString('base64')+'">'));
const out=process.env.RACKROOM_BUILD_DIR??'dist';
await mkdir(out,{recursive:true});
await writeFile(out+'/Rackroom.html',layout.replace('</head>',()=>media.join('')+'</head>').replace('<link rel="stylesheet" href="rackroom.css">',()=>'<style>'+css+'</style>').replace('<script src="rackroom.js" defer></script>',()=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>'));
await copyFile('node_modules/three/LICENSE',out+'/Three.js-LICENSE.txt');

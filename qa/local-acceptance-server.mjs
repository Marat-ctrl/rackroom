import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const directory=process.argv[2]??'/tmp/rackroom13';
await mkdir(directory,{recursive:true});
const pages=new Set(['start','final','before','after','hot','layout','enterprise']);
const chain={start:'/final?chain=1',final:'/layout?chain=1',layout:'/enterprise?chain=1',enterprise:'/before?chain=1'};
const destinations={start:'/start-result',final:'/final-result',layout:'/layout-result',enterprise:'/enterprise-result'};
createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1'), name=url.pathname.slice(1);
    if(req.method==='GET'&&pages.has(name)){
      let html=await readFile(join(directory,name+'.html'),'utf8');
      if(url.searchParams.get('chain')==='1'&&chain[name]){
        const reporter=`<script>
          const reportFetch=fetch.bind(window);
          window.fetch=async(path,options)=>{
            const result=await reportFetch(path,options);
            if(path===${JSON.stringify(destinations[name])}&&result.ok)location.assign(${JSON.stringify(chain[name])});
            return result;
          };
        </script>`;
        html=html.replace('</head>',()=>reporter+'</head>');
      }
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html);return;
    }
    const label=name.startsWith('evidence/')?name.split('/')[1]:name.replace(/-result$/,'');
    if(req.method==='POST'&&pages.has(label)){
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>30e6)throw Error('Result too large');chunks.push(chunk);}
      const {canvases={},...report}=JSON.parse(Buffer.concat(chunks).toString());
      for(const [key,value] of Object.entries(canvases)){
        if(!/^[a-z0-9-]+$/.test(key)||typeof value!=='string')throw Error('Invalid capture key');
        const image=value.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/);
        if(!image)throw Error('Invalid capture MIME type');
        await writeFile(join(directory,label+'-'+key+'.'+(image[1]==='jpeg'?'jpg':'png')),Buffer.from(image[2],'base64'));
      }
      await writeFile(join(directory,label+'-result.json'),JSON.stringify(report,null,2));
      res.writeHead(204);res.end();return;
    }
    res.writeHead(404);res.end();
  }catch(error){if(!res.headersSent)res.writeHead(500);res.end(error.message);}
}).listen(4769,'127.0.0.1');

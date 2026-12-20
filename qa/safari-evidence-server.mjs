import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const directory=process.argv[2]??'/tmp/rackroom-safari';
await mkdir(directory,{recursive:true});
const labels=new Set(['before','after','hot']);
const checks=new Set(['acceptance-final','outages']);
createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    const label=path.split('/').at(-1);
    if(req.method==='GET'&&(labels.has(label)||label==='acceptance'||checks.has(label))){
      let html=await readFile(join(directory,label+'.html'),'utf8');
      if(checks.has(label)){
        const follow=label==='acceptance-final'?'/outages':null;
        const reporter=`<script>
          const reporter=new MutationObserver(async()=>{
            const nodes=[...document.querySelectorAll('[role=status]')];
            const report=nodes.map(node=>node.textContent).find(text=>text.startsWith('Проверка')&&/ПРОШЛА|НЕ ПРОШЛА/.test(text));
            if(!report)return;
            reporter.disconnect();
            await fetch('/results/${label}',{method:'POST',body:JSON.stringify({result:report,userAgent:navigator.userAgent})});
            if(${JSON.stringify(follow)})location.assign(${JSON.stringify(follow)});
          });
          reporter.observe(document.body,{subtree:true,childList:true});
        </script>`;
        html=html.replace('</body>',()=>reporter+'</body>');
      }
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(html);return;
    }
    if(req.method==='POST'&&path==='/results/'+label&&checks.has(label)){
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>10000)throw Error('Result too large');chunks.push(chunk);}
      const result=JSON.parse(Buffer.concat(chunks).toString());
      if(typeof result.result!=='string')throw Error('Invalid result');
      await writeFile(join(directory,label+'.json'),JSON.stringify(result,null,2));
      res.writeHead(204);res.end();return;
    }
    if(req.method==='POST'&&path==='/evidence/'+label&&labels.has(label)){
      const chunks=[];let size=0;
      for await(const chunk of req){size+=chunk.length;if(size>24e6)throw Error('Evidence too large');chunks.push(chunk);}
      const {canvases,...data}=JSON.parse(Buffer.concat(chunks).toString());
      const accepted=new Set(['garage','hall','inside','rack','infra','heat','load','mode']);
      for(const [name,url] of Object.entries(canvases)){
        if(!accepted.has(name)||!url.startsWith('data:image/png;base64,'))throw Error('Unexpected image');
        await writeFile(join(directory,label+'-'+name+'.png'),Buffer.from(url.split(',')[1],'base64'));
      }
      await writeFile(join(directory,label+'.json'),JSON.stringify(data,null,2));
      res.writeHead(204);res.end();return;
    }
    res.writeHead(404);res.end();
  }catch(error){if(!res.headersSent)res.writeHead(500);res.end(error.message);}
}).listen(4768,'127.0.0.1');

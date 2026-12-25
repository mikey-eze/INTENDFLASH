import {createServer} from 'node:http';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {handle,generate,digest} from './lib/handler.mjs';
import {sqlite} from './lib/sqlite.mjs';
import {resolve} from 'node:path';
const assets={'index.html':'text/html','mark.svg':'image/svg+xml','400Regular.ttf':'font/ttf','700Bold.ttf':'font/ttf','OFL.txt':'text/plain','art.js':'text/javascript','campus.js':'text/javascript','style.css':'text/css','pilot.css':'text/css'};
export function localServer(db,adminHash){
 return createServer(async(req,res)=>{
  try{
   const host='127.0.0.1:'+res.socket.localPort;
   if(req.headers.host!==host||!/^\/(?!\/)/.test(req.url))return res.writeHead(403).end();
   const url=new URL('http://'+host+req.url);
   res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('Cache-Control','no-store');
   res.setHeader('X-Frame-Options','DENY');
   res.setHeader('Referrer-Policy','no-referrer');
   const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
   if(req.method==='GET'&&Object.hasOwn(assets,file)){
    res.setHeader('Content-Type',assets[file]+'; charset=utf-8');
    return res.end(readFileSync(new URL('./public/'+file,import.meta.url)));
   }
   if(!url.pathname.startsWith('/api/'))return res.writeHead(404).end();
   let buf=Buffer.alloc(0);
   for await(const chunk of req){
     if(buf.length+chunk.length>8192)return res.writeHead(413).end();
     buf=Buffer.concat([buf,chunk]);
   }
   const response=await handle(new Request(url,{method:req.method,headers:req.headers,body:buf.length?buf:undefined}),db,adminHash);
   res.writeHead(response.status,Object.fromEntries(response.headers));
   res.end(await response.text());
  }catch{res.writeHead(500).end()}
 });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const dir=new URL('./.local/',import.meta.url);
 mkdirSync(dir,{recursive:true,mode:0o700});
 const db=sqlite(fileURLToPath(new URL('campus.sqlite',dir)));
 const key=generate(),port=Number(process.env.PORT||4242);
 const server=localServer(db,digest(key));
 server.listen(port,'127.0.0.1',()=>{
   console.log('Open http://127.0.0.1:'+server.address().port);
   console.log('Local admin ID  ADMIN\nKey for this run  '+key+'\nKeep this terminal private. Stop with Ctrl+C.');
 });
}


'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const D=require('./store'),M=require('./model'),Mail=require('./mail');
const assets=new Map(Object.entries({
  '/':'text/html','/app.js':'text/javascript','/style.css':'text/css','/pilot.css':'text/css',
  '/art.js':'text/javascript','/mark.svg':'image/svg+xml','/OFL.txt':'text/plain',
  '/400Regular.ttf':'font/ttf','/700Bold.ttf':'font/ttf'
}));
async function body(req){
  M.requireOk(req.headers['content-type']==='application/json','Use JSON.',415);
  req.setEncoding('utf8');
  let raw='';
  for await(const part of req){raw+=part;M.requireOk(raw.length<8192,'Payload too large.',413)}
  try{const data=JSON.parse(raw);if(data&&typeof data==='object'&&!Array.isArray(data))return data}
  catch{}
  M.check(false,'Invalid request.');
}
function create({db,origin,mail={mode:'off'},clock=M.clock,post=fetch}){
  const base=new URL(origin);
  if(base.origin!==origin||!(base.protocol==='https:'||base.hostname==='127.0.0.1'||base.hostname==='localhost'))
    throw Error('Set PUBLIC_ORIGIN to an exact HTTPS origin or local loopback URL without trailing slash.');
  D.load(db);
  const secure=base.protocol==='https:',key=secure?'__Host-intendflash':'intendflash';
  const cookie=(token,max)=>`${key}=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${max}${secure?'; Secure':''}`;
  const worker=Mail.worker(db,mail,post,clock),attempts=new Map();
  let lastTick=-1,lastSuccess=0,inflight=0;
  function sync(){
    const now=clock();
    if(now!==lastTick){
      D.mutate(db,null,null,null,now,mail.mode);
      lastTick=now;
    }else db.prepare('SELECT 1 FROM state WHERE id=1').get();
    lastSuccess=Date.now();
    return now;
  }
  sync();
  const interval=setInterval(()=>{
    try{const now=sync();worker(now).catch(()=>console.error('Outbox worker unavailable.'))}
    catch{console.error('Database or clock unavailable. Check health and free space.')}
  },1000);
  interval.unref();
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
    const reply=(code,data,type='application/json')=>{
      res.writeHead(code,{'Content-Type':type});
      res.end(type==='application/json'?JSON.stringify(data):data);
    };
    try{
      const route=new URL(req.url,origin),p=route.pathname,get=req.method==='GET';
      if(get&&p==='/healthz'){
        const ok=Date.now()-lastSuccess<12000;
        return reply(ok?200:503,{ok,lastTick});
      }
      M.requireOk(req.headers.host===base.host);
      if(get&&assets.has(p)){
        const file=p==='/'?'index.html':p.slice(1);
        return reply(200,fs.readFileSync(path.join(__dirname,'public',file)),assets.get(p));
      }
      M.requireOk(['GET','POST'].includes(req.method),'Use GET or POST.',405);
      if(!get)M.requireOk(req.headers.origin===origin);
      const data=get?null:await body(req);
      const token=(req.headers.cookie||'').split(/; */).find(x=>x.startsWith(key+'='))?.slice(key.length+1)||'';
      if(!get&&p==='/api/login'){
        M.check(typeof data.id==='string'&&typeof data.password==='string'&&data.password.length<=160&&data.id.length<=32,'Check your sign-in details.');
        const id=data.id.trim().toUpperCase();
        const client=process.env.TRUST_CADDY==='yes'?req.headers['x-forwarded-for']?.split(',').at(-1).trim():req.socket.remoteAddress;
        const now=Date.now();
        for(const [k,record] of attempts)if(record.until<=now)attempts.delete(k);
        M.requireOk(inflight<2,'Please wait a moment and try again.',429);
        for(const [k,max] of [['account:'+id,10],['client:'+client,60]]){
          const record=attempts.get(k)||{n:0,until:now+600000};
          M.requireOk(record.n<max,'Too many attempts. Try later.',429);
          record.n++;attempts.set(k,record);
        }
        inflight++;
        let session;
        try{session=await D.verify(db,id,data.password,data.portal)}finally{inflight--}
        M.requireOk(session,'Check the portal, ID and password.',401);
        attempts.delete('account:'+id);
        db.prepare('DELETE FROM sessions WHERE token=?').run(D.digest(token));
        res.setHeader('Set-Cookie',cookie(session,28800));
        return reply(200,{ok:true});
      }
      if(!get&&p==='/api/logout'){
        db.prepare('DELETE FROM sessions WHERE token=?').run(D.digest(token));
        res.setHeader('Set-Cookie',cookie('',0));return reply(200,{ok:true});
      }
      const uid=D.getUser(db,token);
      M.requireOk(uid,'Please sign in.',401);
      const now=sync();
      if(get&&p==='/api/view'){
        const date=route.searchParams.get('date')||M.day(now);
        M.stamp(date,'00:00');
        const s=D.load(db),view=D.view(db,s,uid,now,date);
        return reply(200,{...view,mailMode:mail.mode});
      }
      if(get&&p==='/api/lookup'){
        const s=D.load(db),e=s.events[route.searchParams.get('event')];
        M.requireOk(e?.owner===uid&&e.status==='Open');
        const student=s.users[route.searchParams.get('id')?.toUpperCase()];
        M.check(student?.role==='student','No matching student in this section.');
        return reply(200,{id:student.id,name:student.name});
      }
      if(!get&&p==='/api/action'){
        M.check(data.action&&typeof data.action.op==='string','Specify an action.');
        const result=D.mutate(db,uid,data.action,data.rev,now,mail.mode);
        return reply(200,{rev:result.rev});
      }
      return reply(404,{error:'Unknown route.'});
    }catch(err){
      if(!err.status)console.error('Unexpected request error',err.code||err.name);
      reply(err.status||500,{error:err.status?err.message:'Unable to process the request.'});
    }
  });
  server.once('close',()=>clearInterval(interval));
  return server;
}
if(require.main===module){
  process.umask(0o077);
  const port=Number(process.env.PORT||4180);
  const origin=process.env.PUBLIC_ORIGIN||`http://127.0.0.1:${port}`;
  const bind=process.env.BIND||'127.0.0.1';
  if(bind!=='127.0.0.1'&&!origin.startsWith('https://'))throw Error('A public bind requires HTTPS at the reverse proxy.');
  const db=D.open(),mail=Mail.config(process.env);
  const server=create({db,origin,mail});
  server.listen(port,bind,()=>console.log(`INTENDFLASH · ${origin} · mail ${mail.mode}`));
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>server.close(()=>{db.close();process.exit(0)}));
}
module.exports={create};


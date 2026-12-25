
'use strict';
// Optional, loopback-only prototype. The account chooser is deliberately simulated.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const Campus = require('./domain');
const assets = {
  '/':'text/html', '/index.html':'text/html', '/mark.svg':'image/svg+xml',
  '/app.js':'text/javascript','/domain.js':'text/javascript','/art.js':'text/javascript',
  '/style.css':'text/css','/400Regular.ttf':'font/ttf','/700Bold.ttf':'font/ttf','/OFL.txt':'text/plain'
};

function mailSettings(env){
  const inbox=(env.TEST_OUTLOOK_EMAIL || '').trim();
  const live=env.SEND_TEST_MAIL==='yes';
  if(inbox&&!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(inbox))throw Error('Set exactly one test address.');
  if(live&&(!inbox||!env.MS_GRAPH_TOKEN))throw Error('Test sending requires one TEST_OUTLOOK_EMAIL and a delegated MS_GRAPH_TOKEN.');
  return {inbox,live,token:env.MS_GRAPH_TOKEN};
}

async function sendTest({inbox,token,live},notice,post=fetch){
  if(!live||!notice.mail)return 'skipped';
  const result=await post('https://graph.microsoft.com/v1.0/me/sendMail',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
    headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
    body:JSON.stringify({message:{
      subject:'[INTENDFLASH demo] '+notice.title,
      body:{contentType:'Text',content:notice.body},
      toRecipients:[{emailAddress:{address:inbox}}]
    }})
  });
  if(result.status===202)return 'accepted';
  if(result.status===429)return {retry:Math.max(30,Number(result.headers.get('retry-after'))||60)};
  return `failed (${result.status})`;
}

function start(){
  const settings=mailSettings(process.env);
  const port=Number(process.env.PORT||4178);
  const host='127.0.0.1:'+port;
  const dir=path.join(__dirname,'.data'), file=path.join(dir,'demo.json');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  let db=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{state:Campus.seed(),queue:[]};
  function persist(data){
    fs.writeFileSync(file+'.next',JSON.stringify(data),{mode:0o600});
    fs.renameSync(file+'.next',file); db=data;
  }
  // Retry explicit throttling only. A timeout may have reached Graph, so avoid sending twice.
  let working=false;
  async function deliver(){
    if(!settings.live||working)return;
    const job=db.queue.find(x=>x.status==='waiting'&&x.inbox===settings.inbox&&x.after<=Date.now());
    if(!job)return;
    working=true;
    try{
      job.status='sending';persist(db);
      const outcome=await sendTest(settings,job.notice);
      if(outcome.retry&&job.retries<3){
        job.retries++;
        job.status='waiting';job.after=Date.now()+outcome.retry*1000;
      }else job.status=outcome.retry?'rate limited':outcome;
    }catch{job.status='unknown, check the sender mailbox before retrying'}
    finally{
      working=false;
      console.log('Demo notification',job.notice.id,job.status);
      persist(db);
    }
  }
  if(settings.live)setInterval(deliver,2000).unref();
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const reply=(code,data,mime='application/json')=>{
      res.writeHead(code,{'Content-Type':mime});
      res.end(mime==='application/json'?JSON.stringify(data):data);
    };
    if(req.headers.host!==host)return reply(403,{error:'Open the loopback URL printed by the server.'});
    const route=req.url.split('?')[0];
    if(req.method==='GET'&&Object.hasOwn(assets,route)){
      return reply(200,fs.readFileSync(path.join(__dirname,route==='/'?'index.html':route.slice(1))),assets[route]);
    }
    if(req.method==='GET'&&route==='/config.js'){
      const config={inbox:settings.inbox,live:settings.live,state:db.state};
      return reply(200,`window.DEMO = ${JSON.stringify(config)};`,'text/javascript');
    }
    if(req.method!=='POST'||route!=='/actions')return reply(404,{error:'Not found.'});
    if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return reply(403,{error:'Use the demo page.'});
    try{
      let body='';
      req.setEncoding('utf8');
      for await(const part of req){
        body+=part;
        if(body.length>8192)return reply(413,{error:'Action too large.'});
      }
      const {actor,action,revision}=JSON.parse(body);
      if(revision!==db.state.revision)return reply(409,{error:'The roster changed. Review it and try again.',state:db.state});
      const reset=action.action==='reset';
      const next=reset?{...Campus.seed(),revision:revision+1}:Campus.apply(db.state,actor,action);
      const queue=reset?[]:db.queue.slice();
      if(settings.live&&!reset){
        const additions=next.notices.slice(0,next.notices.length-db.state.notices.length);
        for(const notice of additions.reverse())if(notice.mail)queue.push({notice,inbox:settings.inbox,status:'waiting',after:0,retries:0});
      }
      persist({state:next,queue});
      reply(200,{state:next});
    }catch(e){
      reply(400,{error:e.code?'Could not save the change.':e.message});
    }
  });
  server.listen(port,'127.0.0.1',()=>console.log(`INTENDFLASH · http://${host} · ${settings.live?'Live test mail enabled':'Simulated outbox'}`));
}
if(require.main===module)start();
module.exports={sendTest,mailSettings};


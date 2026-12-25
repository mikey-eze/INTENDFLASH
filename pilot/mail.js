
'use strict';
const {load,digest,tx}=require('./store');
const {day,timetable}=require('./model');
function config(env){
  const mode=env.MAIL_MODE||'off';
  if(mode==='off')return {mode};
  if(mode!=='test')throw Error('Supported mail modes are off and test.');
  const {GRAPH_TENANT_ID:tenant,GRAPH_CLIENT_ID:client,GRAPH_CLIENT_SECRET:secret,
         GRAPH_SENDER:sender,TEST_RECIPIENT:to}=env;
  const email=/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if(![sender,to].every(a=>typeof a==='string'&&email.test(a))||!secret||![tenant,client].every(a=>/^[\da-f-]{36}$/i.test(a)))
    throw Error('Test mode requires an approved Microsoft app, sender and one recipient.');
  return {mode,tenant,client,secret,sender,to};
}
function worker(db,cfg,post=fetch,readClock){
  // Never send a backlog to a different account after a configuration change.
  const route=cfg.mode==='test'?digest(JSON.stringify([cfg.tenant,cfg.client,cfg.sender,cfg.to])):'off';
  tx(db,()=>{
    db.exec('CREATE TABLE IF NOT EXISTS routing(id INTEGER PRIMARY KEY CHECK(id=1), route TEXT NOT NULL)');
    const last=db.prepare('SELECT route FROM routing WHERE id=1').get();
    if(last&&last.route!==route)db.exec("UPDATE mail SET status='held',detail='Review changed mail settings' WHERE status='waiting'");
    db.prepare('INSERT OR REPLACE INTO routing VALUES(1,?)').run(route);
  });
  // Do not guess whether a request interrupted after transmission reached Graph.
  db.exec("UPDATE mail SET status='uncertain' WHERE status='sending'");
  let busy=false,access='',expires=0;
  async function run(now){
    if(busy||cfg.mode!=='test')return;
    const job=db.prepare("SELECT * FROM mail WHERE status='waiting' AND due<=? ORDER BY rowid LIMIT 1").get(Date.now());
    if(!job)return;
    busy=true;
    function set(status,detail,delay=0){
      db.prepare('UPDATE mail SET status=?,detail=?,due=? WHERE id=?').run(status,detail,Date.now()+delay,job.id);
    }
    function current(){
      const minute=readClock?readClock():now;
      const s=load(db),n=s.messages.find(m=>m.id===job.id);
      if(!n||s.digests[job.jobkey]?.id!==job.id)return false;
      const p=timetable(s,day(n.at)).find(x=>x.pid===n.pid);
      if(!p||p.cancelled||p.teacher!==n.to||minute>=p.end)return false;
      if(n.mailKey.endsWith('/Start')&&minute>=p.end-10)return false;
      return n;
    }
    let transmitted=false;
    try{
      const n=current();
      if(!n){set('expired','No longer current');return;}
      db.prepare("UPDATE mail SET status='sending',attempts=attempts+1 WHERE id=?").run(job.id);
      if(!access||Date.now()>=expires){
        const token=await post(`https://login.microsoftonline.com/${cfg.tenant}/oauth2/v2.0/token`,{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
          body:new URLSearchParams({client_id:cfg.client,client_secret:cfg.secret,
            scope:'https://graph.microsoft.com/.default',grant_type:'client_credentials'})
        });
        if(!token.ok){set('failed','Token request '+token.status);return}
        const payload=await token.json();
        if(!payload.access_token)throw Error('No token returned');
        access=payload.access_token;expires=Date.now()+Math.max(0,(Number(payload.expires_in)||0)-120)*1000;
      }
      if(!current()){set('superseded','Changed before send');return}
      transmitted=true;
      const res=await post(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.sender)}/sendMail`,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
        headers:{Authorization:`Bearer ${access}`,'Content-Type':'application/json'},
        body:JSON.stringify({message:{
          subject:'[INTENDFLASH TEST] '+n.title,
          body:{contentType:'Text',content:'Fictional pilot records only.\n\n'+n.body},
          toRecipients:[{emailAddress:{address:cfg.to}}]
        }})
      });
      if(res.status===202)set('accepted','Graph accepted. Delivery unconfirmed.');
      else if(res.status===429&&job.attempts<3)set('waiting','Rate limited',1000*Math.max(10,Number(res.headers.get('retry-after'))||60));
      else if(res.status===401&&job.attempts===0){access='';set('waiting','Refresh token',5000)}
      else set(res.status>=500?'uncertain':'failed','Graph HTTP '+res.status);
    }catch{set(transmitted?'uncertain':'failed',transmitted?'Inspect sent items before any retry.':'Token request failed.')}
    finally{busy=false}
  }
  return run;
}
module.exports={config,worker};


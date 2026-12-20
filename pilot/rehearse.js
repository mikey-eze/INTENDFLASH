
'use strict';
// A one-event rehearsal with the actual scheduler. No clock injection or external mail.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const D=require('./store'),M=require('./model'),{create}=require('./server');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'intendflash-test-'));
let db,server;
const log=(event,data={})=>console.log(JSON.stringify({utc:new Date().toISOString(),event,...data}));
const port=Number(process.env.REHEARSAL_PORT||18347),base=`http://127.0.0.1:${port}`;
async function connect(){
  db=D.open(dir);server=create({db,origin:base,mail:{mode:'off'}});
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
}
async function shutdown(){
  if(server?.listening)await new Promise(resolve=>server.close(resolve));
  if(db?.isOpen)db.close();
}
async function run(){
  const start=M.clock()+3,end=start+11,date=M.day(start);
  if(date!==M.day(end)||M.day(M.clock())!==date)throw Error('Run outside the midnight crossover.');
  const config=structuredClone(require('./campus.example.json'));
  config.accounts=config.accounts.filter(a=>['ADMIN','FAC01','FAC02','DEMO101','DEMO102'].includes(a.id));
  config.weekly=[[new Date(start*60000).getUTCDay(),'COA',M.hm(start),M.hm(end),'FAC01']];
  log('fixture',{date,from:M.hm(start),list:M.hm(end-10),end:M.hm(end),zone:'Asia/Kolkata',mail:'off'});
  db=D.open(dir);
  const accounts=await D.init(db,config);db.close();
  await connect();
  const cookies={};
  async function request(id,route,data){
    const response=await fetch(base+'/api/'+route,{method:data?'POST':'GET',headers:{Origin:base,'Content-Type':'application/json',Cookie:cookies[id]||''},body:data?JSON.stringify(data):undefined});
    const result=await response.json();assert.equal(response.status,200,result.error);
    if(route==='login')cookies[id]=response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  for(const a of accounts.filter(a=>a.id!=='ADMIN')){
    await request(a.id,'login',{...a,portal:a.id.startsWith('DEMO')?'student':'teacher'});
  }
  const view=id=>request(id,'view');
  let event;
  async function act(id,op,params={}){
    const {rev}=await view(id);
    await request(id,'action',{rev,action:{event,op,...params}});
    log('action',{id,op});
  }
  await act('FAC02','create',{title:'Pilot rehearsal',venue:'Room A',description:'Fictional data',category:'Workshop',date,
    from:M.hm(start),to:M.hm(end),deadlineDate:date,deadline:M.hm(start),cap:2,od:true});
  event=(await view('FAC02')).events[0].id;
  const pid='p'+start;
  for(const student of ['DEMO101','DEMO102']){
    await act(student,'register');
    await act('FAC02','request',{student});
    await act('FAC01','permit',{student,pid,value:'Approved'});
  }
  assert.equal((await view('DEMO101')).events[0].roster,undefined);
  async function observe(t,kind){
    const due=(t-330)*60000;
    await wait(Math.max(0,due-Date.now()+2200));
    // Query only the persisted snapshot first. A page request must not trigger this check.
    const snapshot=D.load(db);
    const alerts=snapshot.messages.filter(m=>m.mailKey&&m.to==='FAC01');
    const n=alerts.find(m=>m.mailKey.endsWith('/'+kind));
    assert.ok(n);assert.equal(n.at,t);assert.equal(alerts.length,kind==='Start'?1:2);
    assert.equal(db.prepare("SELECT count(*) AS n FROM mail WHERE status='preview'").get().n,alerts.length);
    log('persisted_by_scheduler',{kind,scheduledIST:M.hm(t),verifiedAfterMs:Date.now()-due,alerts:alerts.length,body:n.body});
    return n;
  }
  const first=await observe(start,'Start');
  assert.match(first.body,/DEMO101/);assert.match(first.body,/DEMO102/);
  await act('FAC02','mark',{student:'DEMO101',kind:'In'});
  await shutdown();await connect();
  log('server_restarted');
  const second=await observe(end-10,'List');
  assert.match(second.body,/DEMO101.*Verified/);assert.doesNotMatch(second.body,/DEMO102/);
  const teacher=await view('FAC01');assert.equal(teacher.messages.filter(x=>x.mailKey).length,2);
  assert.equal((await view('FAC02')).messages.filter(x=>x.mailKey).length,0);
  log('PASS',{participants:2,verified:1,noShow:1,duplicateAlerts:0,externalEmails:0});
}
run().catch(err=>{console.error(err.message);process.exitCode=1}).finally(async()=>{
  await shutdown();fs.rmSync(dir,{recursive:true,force:true});
});



'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {DatabaseSync,backup}=require('node:sqlite');
const {mkdtempSync,rmSync}=require('node:fs'),{tmpdir}=require('node:os'),{join}=require('node:path');
const D=require('../store'),M=require('../model'),{create}=require('../server'),Mail=require('../mail');
const sample=require('../campus.example.json'),date='2026-12-21';
const now=t=>M.stamp(date,t),pid='p'+now('09:10');
const newEvent={op:'create',title:'Sprint',description:'Test',category:'Workshop',venue:'Lab',date,from:'09:10',to:'11:10',deadlineDate:date,deadline:'09:10',cap:3,od:true};
const u='DEMO101',v='DEMO102',w='DEMO103',co='FAC02',teacher='FAC01';
function setup(t,config=sample,mode='off'){
  const dir=mkdtempSync(join(tmpdir(),'flash-'));
  const db=D.open(dir);
  t.after(()=>{if(db.isOpen)db.close();rmSync(dir,{recursive:true,force:true})});
  db.prepare('INSERT INTO state VALUES(1,?)').run(JSON.stringify(M.initialize(config)));
  const load=()=>D.load(db);
  const call=(by,a,when='08:30',rev=load().rev)=>D.mutate(db,by,a,rev,now(when),mode);
  const e=Object.keys(call(co,newEvent).events)[0];
  const act=(by,op,params={},time,rev)=>call(by,{op,event:e,...params},time,rev);
  function prepare(student){
    act(student,'register');act(co,'request',{student});
    act(teacher,'permit',{student,pid,value:'Approved'});
  }
  return {db,dir,e,call,act,prepare,load,
    tick:when=>call(null,null,when),mails:()=>load().messages.filter(m=>m.mailKey),
    view:(id,when='09:15')=>D.view(db,load(),id,now(when),date)};
}
test('parallel registrations reserve only the remaining seats, reject duplicates and preserve revisions',t=>{
  const a=setup(t),rev=a.load().rev,slot={slotStart:now('09:10'),slotEnd:now('11:10')};
  for(const id of [u,v,w])a.act(id,'register',slot,'08:35',rev);
  for(const id of [u,'DEMO104'])assert.throws(()=>a.act(id,'register',slot,'08:35',rev),/Registration/);
  assert.equal(a.view(co).events[0].count,3);
  assert.equal(a.load().rev,rev+3);
});
test('roster access moves immediately, observer cannot write, unrelated students see no roster',t=>{
  const a=setup(t);a.prepare(u);
  a.act(co,'team',{student:v,role:'Student coordinator',from:'09:00',to:'11:30'});
  assert.equal(a.view(v).events[0].roster.length,2);
  assert.equal(a.view(v).events[0].roster[0].marks,undefined);
  assert.equal(a.view(w).events[0].roster,undefined);
  assert.ok(!JSON.stringify(a.view(w)).includes(u));
  assert.throws(()=>a.act(v,'mark',{student:v,kind:'In'},'09:10'));
  a.act('ADMIN','assign',{teacher:'FAC03'});
  assert.throws(()=>a.act(co,'mark',{student:u,kind:'In'},'09:10'));
  a.act('FAC03','mark',{student:u,kind:'In'},'09:10');
  assert.equal(a.view('FAC03').events[0].roster[0].inside,true);
  assert.equal(a.view(co).events.length,0);assert.equal(a.view(co).teaching[0].students.length,1);
});
test('attendance and permission differ, rechecks required and no-show cannot get OD',t=>{
  const a=setup(t);a.prepare(u);a.prepare(v);a.tick('09:10');
  a.act(co,'mark',{student:u,kind:'In'},'09:10');
  a.tick('10:00');a.tick('10:00');
  assert.equal(a.mails().length,2);assert.match(a.mails()[0].body,/DEMO101.*Verified/);assert.doesNotMatch(a.mails()[0].body,/DEMO102/);
  assert.throws(()=>a.act(teacher,'credit',{student:u,pid,value:'Granted'},'10:00'));
  assert.throws(()=>a.act(teacher,'credit',{student:v,pid,value:'Granted'},'10:10'));
  a.act(teacher,'credit',{student:u,pid,value:'Granted'},'10:10');
  assert.equal(a.view(co,'10:12').teaching[0].students[0].presence,'Needs recheck');
  a.act(co,'undo',{student:u,reason:'Wrong roll'},'10:12');
  assert.equal(a.view(teacher,'10:12').teaching[0].students[0].credit,undefined);
});
test('early departure, corrected notice and a mandatory partial decision reason',t=>{
  const a=setup(t);a.prepare(u);
  a.act(co,'mark',{student:u,kind:'In'},'09:10');a.tick('10:00');
  a.act(co,'mark',{student:u,kind:'Out'},'10:03');
  assert.equal(a.mails().length,3);assert.match(a.mails()[0].body,/Partial/);
  const action={student:u,pid,value:'Granted'};
  assert.throws(()=>a.act(teacher,'credit',action,'10:10'));
  a.act(teacher,'credit',{...action,reason:'Reviewed shift log'},'10:10');
});
test('inactive classes, substitutions, reapproval and same-day schedule changes',t=>{
  const a=setup(t);a.prepare(u);
  a.call('ADMIN',{op:'class',teacher:'FAC03',date,pid,cancelled:false});
  assert.equal(a.view('FAC03').teaching[0].students[0].permit,undefined);
  assert.throws(()=>a.act(teacher,'permit',{student:u,pid,value:'Approved'}));
  a.act(co,'move',{...newEvent,op:'move',from:'09:30',to:'10:05'});
  assert.equal(a.view(u).events[0].mine.classes.length,0);
  a.act(co,'cancel');a.tick('10:00');assert.equal(a.mails().length,0);
  const b=setup(t,{...sample,holidays:[date]});b.act(u,'register');
  assert.throws(()=>b.act(co,'request',{student:u}),/No active/);
  assert.equal(b.view(u).events[0].mine.requested,false);
});
test('restart during the final window generates only a current list; preview rows stay inert',async t=>{
  const a=setup(t);a.prepare(u);a.tick('10:03');
  assert.equal(a.mails().length,1);assert.match(a.mails()[0].title,/Attendance/);
  let sent=false;
  await Mail.worker(a.db,{mode:'test'},()=>{sent=true})(now('10:04'));
  assert.equal(sent,false);
  const copy=join(a.dir,'backup.db');await backup(a.db,copy);
  const restored=new DatabaseSync(copy);
  try{assert.deepEqual(D.load(restored),a.load());assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok')}
  finally{restored.close()}
});
test('the test outbox targets one address and does not retry ambiguous outcomes',async t=>{
  const a=setup(t,sample,'test');a.prepare(u);a.tick('09:10');
  const cfg={mode:'test',tenant:'tenant',client:'client',sender:'sender@example.org',to:'test@example.org',secret:'fixture'};
  let sends=0,recipients;
  const work=Mail.worker(a.db,cfg,async (url,req)=>{
    if(url.includes('login.microsoftonline'))return {ok:true,json:async()=>({access_token:'mock'})};
    sends++;recipients=JSON.parse(req.body).message.toRecipients;throw Error('connection dropped');
  });
  await work(now('09:10'));await work(now('09:11'));
  assert.deepEqual(recipients,[{emailAddress:{address:cfg.to}}]);assert.equal(sends,1);
  assert.equal(a.view('ADMIN').mail[0].status,'uncertain');
  assert.throws(()=>Mail.config({MAIL_MODE:'live'}));
});
test('distinct class owners, coordinator notifications, rejected registration and non-OD events',t=>{
  const a=setup(t);a.act(u,'register');
  assert.equal(a.view(co).messages.filter(n=>n.title==='New registration').length,1);
  const next=a.call(co,{...newEvent,manual:true,od:false,title:'Social',from:'14:00',to:'15:00'});
  const event=Object.keys(next.events).at(-1);
  a.act(u,'register',{event});assert.equal(a.view(u).events[1].mine.status,'Pending');
  a.act(co,'review',{student:u,event,value:'Accepted'});
  assert.throws(()=>a.act(co,'request',{student:u,event}));
  a.act(v,'register',{event});a.act(co,'review',{student:v,event,value:'Declined'});
  assert.equal(a.view(v).events[1].mine.status,'Declined');
});
test('real login, role checks, stale writes, session invalidation and staff-only lookup',async t=>{
  const a=setup(t);const c=await D.credentials(u);
  a.db.prepare('INSERT INTO accounts(id,salt,pass) VALUES(?,?,?)').run(u,c.salt,c.pass);
  const origin='http://127.0.0.1:19738';
  const server=create({db:a.db,origin,clock:()=>now('08:30')});
  await new Promise(resolve=>server.listen(19738,'127.0.0.1',resolve));
  try{
    let cookie='';
    const call=(p,data,from=origin)=>fetch(origin+p,{method:data?'POST':'GET',headers:{cookie,origin:from,'content-type':'application/json'},body:data&&JSON.stringify(data)});
    assert.equal((await call('/api/view')).status,401);
    const creds={id:u,password:c.password,portal:'student'};
    assert.equal((await call('/api/login',creds,'https://unrelated.example')).status,403);
    assert.equal((await call('/api/login',{...creds,portal:'teacher'})).status,401);
    const login=await call('/api/login',creds);assert.equal(login.status,200);
    assert.match(login.headers.get('set-cookie'),/HttpOnly/);cookie=login.headers.get('set-cookie').split(';')[0];
    const state=await (await call('/api/view')).json();assert.equal(state.user.id,u);
    assert.equal((await call('/api/lookup?event='+a.e+'&id='+v)).status,403);
    assert.equal((await call('/api/action',{actor:'ADMIN',action:{op:'assign',teacher:'FAC03',event:a.e},rev:state.rev})).status,403);
    assert.equal((await call('/api/action',{action:{op:'register',event:a.e},rev:0})).status,409);
    await call('/api/logout',{});assert.equal((await call('/api/view')).status,401);
  }finally{await new Promise(r=>server.close(r))}
});


test('ending student coordinator duty immediately revokes the view and retains attendance history',t=>{
  const a=setup(t);a.prepare(u);
  a.act(co,'team',{student:v,role:'Student coordinator',from:'09:00',to:'11:30'});
  a.act(co,'request',{student:v});
  a.act(teacher,'permit',{student:v,pid,value:'Approved'});
  assert.equal(a.view(v).events[0].roster.length,2);
  assert.throws(()=>a.act(v,'revoke',{student:v,reason:'Self'}));
  a.act(co,'mark',{student:v,kind:'In'},'09:10');
  a.act(co,'revoke',{student:v,reason:'Shift changed'},'09:20');
  assert.equal(a.view(v,'09:21').events[0].roster,undefined);
  assert.equal(a.view(v,'09:21').events[0].mine.marks.at(-1).kind,'Out');
  assert.equal(a.view(v,'09:21').events[0].mine.classes.length,1);
  assert.equal(a.view(v,'09:21').events[0].mine.classes[0].presence,'Partial');
  assert.throws(()=>a.act(co,'mark',{student:v,kind:'In'},'09:21'));
});
test('a pending request expires at the period end and cannot be approved retroactively',t=>{
  const a=setup(t);a.act(u,'register');a.act(co,'request',{student:u});
  assert.throws(()=>a.act(teacher,'permit',{student:u,pid,value:'Approved'},'10:10'));
  assert.equal(a.view(u,'10:10').events[0].mine.classes[0].ended,true);
});
test('mock Graph throttling, acceptance and holding the backlog when the recipient changes',async t=>{
  const a=setup(t,sample,'test');a.prepare(u);a.tick('09:10');
  const cfg={mode:'test',tenant:'tenant',client:'client',sender:'sender@example.org',to:'test@example.org',secret:'fixture'};
  let calls=0;
  const post=async url=>{
    if(url.includes('login.microsoftonline'))return {ok:true,json:async()=>({access_token:'mock',expires_in:3600})};
    if(++calls===1)return {status:429,headers:new Headers({'retry-after':'30'})};
    return {status:202};
  };
  const work=Mail.worker(a.db,cfg,post);
  await work(now('09:10'));await work(now('09:10'));
  assert.equal(calls,1);
  assert.equal(a.view('ADMIN').mail[0].status,'waiting');
  a.db.exec('UPDATE mail SET due=0');
  await work(now('09:11'));
  assert.equal(a.view('ADMIN').mail[0].status,'accepted');
  a.tick('10:00');
  await Mail.worker(a.db,{...cfg,to:'changed@example.org'},post)(now('10:01'));
  assert.equal(calls,2);assert.equal(a.view('ADMIN').mail[0].status,'held');
});


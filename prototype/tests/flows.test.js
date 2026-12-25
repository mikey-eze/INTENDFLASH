
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../domain');
const {sendTest,mailSettings}=require('../server');
const student='DEMO101',viewer='DEMO102',volunteer='DEMO103',id='e1';
function demo(){
  let s=C.seed();
  const act=(actor,action,options={})=>s=C.apply(s,actor,{action,id,...options});
  return {
    act,get data(){return s},
    event:()=>s.events[id],
    record:u=>s.events[id].people[u],
    step:until=>act(student,'advance',{until}),
    mark:(u,kind)=>act('t1','mark',{u,kind}),
    mail:()=>s.notices.filter(n=>n.mail).reverse()
  };
}
test('self-registration, duplicate prevention and separate per-class decisions',()=>{
  const d=demo();
  d.act(student,'register');
  assert.throws(()=>d.act(student,'register'));
  assert.equal(d.record(student).authorised,false);
  d.act('t1','authorise',{u:student});
  assert.deepEqual(C.match(d.data,d.event(),d.record(student)).map(p=>p.teacher),['t1','t2']);
  assert.throws(()=>d.act('t2','permit',{pid:'p550',u:student,value:'Approved'}));
  d.act('t1','permit',{pid:'p550',u:student,value:'Approved'});
  d.step(550);d.mark(student,'In');d.step(600);
  assert.match(d.mail().at(-1).body,/DEMO101.*Verified/);
  assert.throws(()=>d.act('t1','credit',{pid:'p550',u:student,value:'Granted'}));
  d.step(610);
  d.act('t1','credit',{pid:'p550',u:student,value:'Granted'});
  assert.equal(d.record(student).decisions.p550.credit,'Granted');
  assert.equal(d.record(student).decisions.p610,undefined);
});
test('Monday generates two previews per class and skips no-shows',()=>{
  const d=demo();d.step(550);d.mark(volunteer,'In');d.step(610);d.mark(volunteer,'Check');d.step(670);
  assert.deepEqual(d.mail().map(n=>[n.at,n.to]),[[550,'t1'],[600,'t1'],[610,'t2'],[660,'t2']]);
  for(const n of [d.mail()[1],d.mail()[3]]){
    assert.doesNotMatch(n.body,/DEMO102/);
    assert.match(n.body,/DEMO103.*Verified/);
  }
  assert.throws(()=>d.act('t1','credit',{pid:'p550',u:viewer,value:'Granted'}));
});
test('recheck each period, correction after list, partial visits and audit',()=>{
  const d=demo();d.step(550);d.mark(volunteer,'In');d.mark(viewer,'In');d.step(603);
  d.mark(volunteer,'Out');
  assert.match(d.mail().at(-1).title,/Correction/);
  assert.match(d.mail().at(-1).body,/DEMO103.*Partial/);
  d.step(670);
  assert.match(d.mail().at(-1).body,/DEMO102.*Needs recheck/);
  assert.doesNotMatch(d.mail().at(-1).body,/DEMO103/);
  assert.throws(()=>d.act('t1','credit',{pid:'p550',u:volunteer,value:'Granted'}));
  d.act('t1','credit',{pid:'p550',u:volunteer,value:'Granted',reason:'Approved duty'});
  d.act('t1','undo',{u:volunteer,reason:'Accidental check-out'});
  assert.equal(d.record(volunteer).decisions.p550.credit,undefined);
  assert.match(d.data.audit[0].log,/Accidental/);
});
test('read-only team cannot write, handover preserves the roster and blocks old access',()=>{
  const d=demo();
  assert.ok(C.canSeeRoster(d.event(),viewer,d.data.now));
  assert.throws(()=>d.act(viewer,'team',{u:student,role:'Volunteer',start:550,end:670}));
  d.step(550);d.mark(volunteer,'In');
  assert.throws(()=>d.act(viewer,'mark',{u:viewer,kind:'In'}));
  assert.throws(()=>d.act('t2','assign',{teacher:'t2'}));
  d.act('office','assign',{teacher:'t3'});
  assert.throws(()=>d.mark(volunteer,'Out'));
  assert.equal(d.record(volunteer).marks.length,1);
  d.act('t3','mark',{u:volunteer,kind:'Out'});
  assert.equal(d.record(volunteer).marks.length,2);
  assert.equal(C.periods(d.data,0)[0].teacher,'t1');
  d.step(670);d.act('t3','close');assert.ok(!C.canSeeRoster(d.event(),viewer,670));
});
test('manual registration, volunteer hours and no OD events',()=>{
  const d=demo();
  d.act(student,'register',{id:'e2'});
  assert.equal(d.data.events.e2.people[student].status,'Pending');
  d.act('t1','review',{id:'e2',u:student,value:'Accepted'});
  d.act('t1','team',{role:'Volunteer',u:student,start:530,end:620});
  assert.equal(d.record(student).start,530);
  d.act(student,'register',{id:'e3'});
  assert.throws(()=>d.act('t1','authorise',{id:'e3',u:student}));
});
test('cancelled event and cancelled period stop delivery',()=>{
  const d=demo();d.act('t1','cancel');d.step(670);assert.equal(d.mail().length,0);
  const b=demo();b.act('office','period',{day:0,pid:'p550',teacher:'t1',cancel:true});b.step(670);
  assert.deepEqual(b.mail().map(m=>m.at),[610,660]);
});
test('staff substitution invalidates the previous decision and routes to substitute',()=>{
  const d=demo();
  d.act('office','period',{day:0,pid:'p550',teacher:'t3',cancel:false});
  assert.equal(d.record(viewer).decisions.p550,undefined);
  d.step(550);assert.equal(d.mail()[0].to,'t3');
});
test('schedule change preserves roster and requires a new permission',()=>{
  const d=demo();d.act('t1','reschedule',{start:610,end:730,deadline:610});
  assert.equal(d.record(volunteer).start,610);
  assert.equal(d.record(volunteer).authorised,false);
  assert.deepEqual(d.record(volunteer).decisions,{});
  d.step(670);assert.equal(d.mail().length,0);
});
test('overlaps, capacity limits and deadlines block new registrations',()=>{
  const d=demo();
  d.act('t1','create',{data:{title:'Workshop A',cap:1,venue:'A',type:'Workshop',start:551,end:610,deadline:540,od:true}});
  d.act(student,'register',{id:'e8'});
  assert.throws(()=>d.act(student,'register'),/conflict/);
  assert.throws(()=>d.act('DEMO110','register',{id:'e8'}));
  d.act(student,'withdraw',{id:'e8'});
  d.step(540);assert.throws(()=>d.act(student,'register',{id:'e8'}));
});
test('Graph transport is off by default and cannot redirect to another recipient',async()=>{
  let called=0;
  const notice={mail:true,title:'Test',body:'Demo',to:'other@example.org'};
  const fake=async(url,opts)=>{
    called++;
    assert.equal(url,'https://graph.microsoft.com/v1.0/me/sendMail');
    const {message}=JSON.parse(opts.body);
    assert.deepEqual(message.toRecipients,[{emailAddress:{address:'test@example.org'}}]);
    return {status:202};
  };
  assert.equal(await sendTest(mailSettings({}),notice,fake),'skipped');
  assert.equal(called,0);
  assert.throws(()=>mailSettings({SEND_TEST_MAIL:'yes'}));
  assert.throws(()=>mailSettings({TEST_OUTLOOK_EMAIL:'a@example.org,b@example.org'}));
  const options=mailSettings({SEND_TEST_MAIL:'yes',MS_GRAPH_TOKEN:'mock',TEST_OUTLOOK_EMAIL:'test@example.org'});
  assert.equal(await sendTest(options,notice,fake),'accepted');
  assert.equal(called,1);
  assert.deepEqual(await sendTest(options,notice,async()=>({status:429,headers:new Headers({'retry-after':'45'})})),{retry:45});
});


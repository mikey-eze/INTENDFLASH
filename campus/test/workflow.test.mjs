import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {handle,digest,generate} from '../lib/handler.mjs';
import {sqlite} from '../lib/sqlite.mjs';
import {postgres} from '../lib/postgres.mjs';
import {localServer} from '../local.mjs';
import {stamp} from '../lib/model.mjs';
const url='https://local.invalid',date='2027-01-04';
const migration=new URL('../netlify/database/migrations/20261225010000_campus.sql',import.meta.url);

async function workflow(store){
 const admin=generate(),hash=digest(admin),credentials={ADMIN:admin},cookies={};
 let now=stamp(date,'08:00');
 async function call(id,path,body,status=200,headers={}){
   const r=await handle(new Request(url+'/api/'+path,{method:body?'POST':'GET',
    headers:{origin:url,'content-type':'application/json','x-intendflash':'1',cookie:cookies[id]||'',...headers},
    body:body?JSON.stringify(body):undefined}),store,hash,now);
   const value=await r.json();
   assert.equal(r.status,status,[path,id,body?.action?.op,value.error].join(' '));
   assert(!JSON.stringify(value).includes(hash));
   if(r.headers.has('set-cookie')){
     const c=r.headers.get('set-cookie');assert.match(c,/HttpOnly.+Secure/);
     cookies[id]=c.split(';')[0];
   }
   return value;
 }
 const sign=id=>call(id,'login',{id,key:credentials[id]});
 const view=(id,status=200)=>call(id,'view',null,status);
 const act=async(id,op,opt={},status=200,rev)=>call(id,'action',{rev:rev??(await view(id)).rev,action:{op,...opt}},status);
 await call('ANON','health');
 await view('ANON',401);
 await call('ADMIN','login',{id:'ADMIN',key:generate()},401);
 await call('ADMIN','login',{id:'ADMIN',key:admin},403,{origin:'https://another.invalid'});
 assert.equal(await store.read(),null);
 await sign('ADMIN');
 const first=await view('ADMIN');assert.equal(first.user.role,'admin');
 for(const field of ['members','events','teaching','messages','audit','calendar'])assert.equal(first[field].length,0);
 await act('ADMIN','section',{section:'Workshop'});
 await act('ADMIN','section',{section:'Overwritten'},409,first.rev);
 for(const id of ['TEACH','COORD','STU1','STU2','OBS','VOL']){
   await act('ADMIN','member',{code:id,name:id,email:id+'@example.invalid',role:['TEACH','COORD'].includes(id)?'teacher':'student',publish:true});
   credentials[id]=(await act('ADMIN','key',{code:id})).accessKey;
   await sign(id);
 }
 await act('ADMIN','period',{date,from:'09:10',to:'10:10',teacher:'TEACH',subject:'Class',weeks:2});
 await act('COORD','create',{title:'Event',venue:'Hall',category:'Talk',description:'Isolated rehearsal',date,from:'09:10',to:'11:10',deadlineDate:date,deadline:'09:10',cap:2,od:true});
 const event=(await view('COORD')).events[0].id;
 const work=(id,op,opt={},status=200)=>act(id,op,{event,...opt},status);
 const pid='p'+stamp(date,'09:10');
 for(const student of ['STU1','STU2']){
  await work(student,'register');
  await work('COORD','request',{student});
  await work('TEACH','permit',{student,pid,value:'Approved'});
 }
 await work('COORD','team',{student:'OBS',role:'Student coordinator',from:'09:00',to:'11:00'});
 await work('COORD','team',{student:'VOL',role:'Volunteer',from:'09:00',to:'11:00'});
 assert.equal((await view('OBS')).events[0].roster.length,4);
 assert.equal((await view('STU1')).events[0].roster,undefined);
 await work('OBS','mark',{student:'STU1',kind:'In'},403);
 await work('VOL','section',{section:'Fake'},403);
 await work('VOL','key',{code:'TEACH'},403);
 const lists=async()=> (await view('TEACH')).messages.filter(x=>x.mailKey);
 assert.equal((await lists()).length,0);
 now=stamp(date,'09:10');assert.equal((await lists()).length,1);
 await work('COORD','mark',{student:'STU1',kind:'In'});
 now=stamp(date,'09:59');assert.equal((await lists()).length,1);
 now=stamp(date,'10:00');
 const messages=await lists();assert.equal(messages.length,2);assert.match(messages[0].body,/STU1 .*Verified/);assert.doesNotMatch(messages[0].body,/STU2/);
 now=stamp(date,'10:10');
 await work('TEACH','credit',{student:'STU2',pid,value:'Granted'},422);
 await work('TEACH','credit',{student:'STU1',pid,value:'Granted'});
 assert.equal((await view('STU1')).events[0].mine.classes[0].credit,'Granted');
 await work('ADMIN','assign',{teacher:'ADMIN'});
 await work('COORD','mark',{student:'STU1',kind:'Check'},403);
 await act('ADMIN','access',{code:'OBS',disable:true});
 await view('OBS',401);
 await act('ADMIN','key',{code:'TEACH'});
 await view('TEACH',401);
 await call('TEACH','login',{id:'TEACH',key:credentials.TEACH},401);
 const saved=JSON.stringify(await store.read());
 for(const key of Object.values(credentials))assert(!saved.includes(key));
 const previous=cookies.ADMIN;await call('ADMIN','logout',{});cookies.ADMIN=previous;await view('ADMIN',401);
 now+=481;await view('VOL',401);
}
test('Role permissions, attendance, teacher notices, OD and key rotation',async()=>{
 const db=sqlite();try{await workflow(db)}finally{db.close()}
});
test('Postgres migration, complete workflow, reporting views and competing writes',{skip:!process.env.PGLITE_ENTRY},async()=>{
 const {PGlite}=await import(process.env.PGLITE_ENTRY);
 const db=new PGlite();
 try{
  await db.exec(readFileSync(migration,'utf8'));
  const store=postgres(db);
  await workflow(store);
  const a=await store.read(),b=await store.read();
  assert.deepEqual((await Promise.all([store.save(a),store.save(b)])).sort(),[false,true]);
  const report=await db.query('SELECT * FROM intendflash_registrations');
  assert.equal(report.rows.length,4);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM intendflash_members')).rows).includes('accessHash'),false);
 }finally{await db.close()}
});
test('Loopback HTTP login and database persistence after restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'flash-')),file=join(dir,'test.sqlite'),key=generate();
 let server,db;
 try{
  for(let n=0;n<2;n++){
   db=sqlite(file);
   server=localServer(db,digest(key));server.listen(0,'127.0.0.1');await once(server,'listening');
   const origin='http://127.0.0.1:'+server.address().port;
   const post=(path,body,cookie='')=>fetch(origin+'/api/'+path,{method:'POST',headers:{origin,cookie,'x-intendflash':'1','content-type':'application/json'},body:JSON.stringify(body)});
   assert.match(await (await fetch(origin)).text(),/INTENDFLASH/);
   assert.equal((await fetch(origin+'/.local/campus.sqlite')).status,404);
   const login=await post('login',{id:'ADMIN',key});assert.equal(login.status,200);
   const cookie=login.headers.get('set-cookie').split(';')[0];
   const data=await (await fetch(origin+'/api/view',{headers:{cookie}})).json();
   if(!n)assert.equal((await post('action',{rev:data.rev,action:{op:'section',section:'Persistent'}},cookie)).status,200);
   else assert.equal(data.section,'Persistent');
   server.close();await once(server,'close');db.close();
  }
 }finally{if(server?.listening)server.close();if(db?.isOpen)db.close();rmSync(dir,{recursive:true,force:true})}
});
test('Owner activation requires a valid signed-in admin and retires the setup key', async()=>{
  const store=sqlite(),bootstrap=generate(),owner=digest(bootstrap),permanent=generate();
  let cookie='';
  const call=async (route,body)=>{
   const res=await handle(new Request(url+'/api/'+route,{method:body?'POST':'GET',
     headers:{cookie,origin:url,'x-intendflash':'1','content-type':'application/json'},body:body?JSON.stringify(body):undefined}),store,owner);
   if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
   return res;
  };
  const sign=key=>call('login',{id:'ADMIN',key});
  try{
   const action={op:'activate',publicId:'IF-'+digest(permanent)};
   assert.equal((await call('action',{action,rev:0})).status,401);
   assert.equal((await sign(bootstrap)).status,200);
   const prev=cookie, {rev}=await (await call('view')).json();
   assert.equal((await call('action',{action,rev})).status,200);
   cookie=prev;
   assert.equal((await call('view')).status,401);
   assert.equal((await sign(bootstrap)).status,401);
   assert.equal((await sign(permanent)).status,200);
   const current=await (await call('view')).json();
   assert.equal((await call('action',{action,rev:current.rev})).status,403);
   assert(!JSON.stringify(current).includes(action.publicId.slice(3)));
  }finally{store.close()}
});

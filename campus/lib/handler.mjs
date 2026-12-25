import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import * as M from './model.mjs';
import {view} from './view.mjs';

export const generate=()=>randomBytes(32).toString('base64url');
export const digest=value=>createHash('sha256').update(value).digest('hex');
function same(a,b){
  return !!a&&!!b&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
}
const empty=()=>({rev:0,section:'',schedule:{},exceptions:{},digests:{},events:{},messages:[],log:[],sessions:{},
  users:{ADMIN:{id:'ADMIN',name:'Campus admin',role:'admin',publisher:false,email:''}}});
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:null;
const conflict='Someone updated this section. Refresh and try again.';
const failed='Check the ID and access key.';
const expire='Sign in to continue.';
const ok=(condition,status,message)=>{if(!condition)throw Object.assign(new Error(message),{status})};
function reply(data,status=200,cookie){
  return Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
    ...(cookie?{'Set-Cookie':cookie}:{})}});
}
function revoke(s,id){
  for(const [key,session] of Object.entries(s.sessions))if(session.id===id)delete s.sessions[key];
}
const jsonBody=async request=>{
  const raw=await request.text();
  ok(raw.length<8192,413,'Request too large.');
  try{
    const body=JSON.parse(raw);
    if(body&&typeof body==='object'&&!Array.isArray(body))return body;
  }catch{}
  ok(false,400,'Use a JSON object.');
};
export async function handle(req,store,owner,now=M.clock()){
 try{
  ok(/^[0-9a-f]{64}$/.test(owner||''),503,'Admin setup is required.');
  const url=new URL(req.url);
  const local=url.protocol==='http:'&&url.hostname==='127.0.0.1';
  ok(local||url.protocol==='https:',403,'HTTPS required.');
  const route=url.pathname;
  const get=['/api/view','/api/lookup','/api/health'].includes(route);
  ok(get||['/api/login','/api/logout','/api/action'].includes(route),404,'Unknown route.');
  ok(req.method===(get?'GET':'POST'),405,'Incorrect method.');
  const site=req.headers.get('sec-fetch-site');
  ok(!site||site==='same-origin',403,'Use the original site.');
  if(!get){
    ok(req.headers.get('origin')===url.origin&&req.headers.get('x-intendflash')==='1'&&
      req.headers.get('content-type')==='application/json',403,'Use this app to submit changes.');
    ok(Number(req.headers.get('content-length')||0)<8192,413,'Request too large.');
  }
  if(route==='/api/health'){
    await store.check();
    return reply({ok:true,service:'intendflash',version:3});
  }
  const name=local?'flashlocal':'__Host-intendflash';
  const cookie=(token,ttl)=>name+'='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+ttl+(local?'':'; Secure');
  const token=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
  const sid=digest(token||'');
  if(!token&&route!=='/api/login')return reply({error:expire},401);
  const body=get?{}:await jsonBody(req);
  const date=url.searchParams.get('date')||M.day(now);
  M.stamp(date,'00:00');
  for(let i=0;i<4;i++){
    const s=(await store.read())??empty();
    for(const [k,t] of Object.entries(s.sessions))if(t.expires<=now)delete s.sessions[k];
    const hash=id=>id==='ADMIN'?(s.adminVerifier||owner):own(s.users,id)?.accessHash;
    if(route==='/api/login'){
      const id=typeof body.id==='string'?body.id.trim().toUpperCase():'';
      const user=own(s.users,id),attempt=digest(String(body.key||'').trim());
      ok(same(attempt,hash(id)||'0'.repeat(64))&&user&&!user.disabled,401,failed);
      const secret=generate();
      if(token)delete s.sessions[sid];
      const prior=Object.entries(s.sessions).filter(([,v])=>v.id===id).sort((a,b)=>a[1].expires-b[1].expires);
      while(prior.length>=4)delete s.sessions[prior.shift()[0]];
      s.sessions[digest(secret)]={id,expires:now+480,binding:digest(hash(id))};
      if(await store.save(s))return reply({ok:true},200,cookie(secret,28800));
      continue;
    }
    const session=own(s.sessions,sid),id=session?.id;
    if(route==='/api/logout'){
      delete s.sessions[sid];
      if(!session||await store.save(s))return reply({ok:true},200,cookie('',0));
      continue;
    }
    ok(session&&own(s.users,id)&&!s.users[id].disabled&&hash(id)&&same(session.binding,digest(hash(id))),401,expire);
    if(route==='/api/view'){
      const tag=digest(JSON.stringify([id,s.rev,now,date]));
      if(req.headers.get('x-view-tag')===tag)return reply({unchanged:true});
      return reply({...view(s,id,now,date),token:tag});
    }
    if(route==='/api/lookup'){
      const event=own(s.events,url.searchParams.get('event'));
      M.requireOk(event?.owner===id&&event.status==='Open');
      const student=own(s.users,(url.searchParams.get('id')||'').toUpperCase());
      M.check(student?.role==='student'&&!student.disabled,'No matching student.');
      return reply({id:student.id,name:student.name});
    }
    const a=body.action;
    M.check(!!a&&typeof a==='object'&&!Array.isArray(a)&&typeof a.op==='string','Specify an action.');
    for(const k of ['teacher','student','event','pid','code'])if(Object.hasOwn(a,k))M.check(typeof a[k]==='string','Invalid ID.');
    const e=own(s.events,a.event);
    const sameSlot=a.op==='register'&&e&&e.start===a.slotStart&&e.end===a.slotEnd;
    ok(s.rev===body.rev||sameSlot,409,conflict);
    let accessKey;
    if(a.op==='activate'){
      M.requireOk(id==='ADMIN'&&!s.adminVerifier);
      M.check(typeof a.publicId==='string'&&/^IF-[a-f0-9]{64}$/.test(a.publicId),'Invalid public ID.');
      s.adminVerifier=a.publicId.slice(3);
      revoke(s,id);
      s.log.unshift({id:generate(),by:id,at:now,detail:'Admin key activated'});
      if(await store.save(s))return reply({activated:true},200,cookie('',0));
      continue;
    }
    if(a.op==='key'){
      const u=own(s.users,a.code);
      M.requireOk(id==='ADMIN'&&u&&a.code!=='ADMIN'&&!u.disabled);
      accessKey=generate();
      u.accessHash=digest(accessKey);
      revoke(s,u.id);
      s.log.unshift({id:generate(),by:id,at:now,detail:'Issued a new key for '+u.id});
    }else{
      M.apply(s,id,a,now);
      if(a.op==='access'&&a.disable){
        revoke(s,a.code);
        delete s.users[a.code].accessHash;
      }
      M.plan(s,now);
    }
    if(await store.save(s))return reply({rev:s.rev+1,accessKey});
  }
  return reply({error:conflict},409);
 }catch(err){
  if(Number.isInteger(err.status)&&err.status>=400&&err.status<500)return reply({error:err.message},err.status);
  return reply({error:'The private service is unavailable. Check server setup.'},503);
 }
}


'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {promisify}=require('node:util');
const crypto=require('node:crypto');
const M=require('./model');
const dataDir=()=>path.resolve(process.env.DATA_DIR||path.join(__dirname,'.data'));
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const derive=promisify(crypto.scrypt);
const passwordHash=(p,salt)=>derive(p,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024});
const newSecret=()=>crypto.randomBytes(24).toString('base64url');
function open(dir=dataDir()){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(path.join(dir,'campus.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,salt TEXT NOT NULL,pass BLOB NOT NULL,enabled INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid TEXT NOT NULL,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS mail(id TEXT PRIMARY KEY, jobkey TEXT, teacher TEXT, status TEXT, attempts INTEGER, due INTEGER, detail TEXT);
    CREATE INDEX IF NOT EXISTS due ON mail(status,due);`);
  return db;
}
function tx(db,f){
  db.exec('BEGIN IMMEDIATE');
  try{const result=f();db.exec('COMMIT');return result}
  catch(err){db.exec('ROLLBACK');throw err}
}
function load(db){
  const cell=db.prepare('SELECT body FROM state WHERE id=1').get();
  if(!cell)throw Error('Initialize this pilot first with node manage.js init');
  return JSON.parse(cell.body);
}
async function credentials(id){
  const password=newSecret(),salt=newSecret();
  return {id,password,salt,pass:await passwordHash(password,salt)};
}
async function init(db,config){
  const state=M.initialize(config);
  if(db.prepare('SELECT 1 FROM state').get())throw Error('Already initialized. Refusing to overwrite pilot data.');
  const accounts=[];
  for(const id of Object.keys(state.users))accounts.push(await credentials(id));
  tx(db,()=>{
    db.prepare('INSERT INTO state VALUES(1,?)').run(JSON.stringify(state));
    for(const a of accounts)db.prepare('INSERT INTO accounts(id,salt,pass) VALUES(?,?,?)').run(a.id,a.salt,a.pass);
  });
  return accounts.map(a=>({id:a.id,password:a.password}));
}
async function verify(db,id,password,portal){
  const row=db.prepare('SELECT * FROM accounts WHERE id=? AND enabled=1').get(id);
  const attempt=await passwordHash(password,row?.salt||'unused-login-salt');
  if(!row||!crypto.timingSafeEqual(attempt,row.pass))return null;
  const current=db.prepare('SELECT * FROM accounts WHERE id=? AND enabled=1').get(id);
  if(!current||current.salt!==row.salt)return null;
  const user=load(db).users[id];
  if(portal!==(user.role==='student'?'student':'teacher'))return null;
  const token=newSecret();
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),id,Date.now()+8*3600000);
  return token;
}
function getUser(db,token){
  return db.prepare('SELECT uid FROM sessions JOIN accounts ON uid=accounts.id WHERE token=? AND expires>? AND enabled=1').get(digest(token),Date.now())?.uid;
}
function commit(db,s,previous,mode){
  s.rev++;
  const additions=s.messages.slice(0,s.messages.length-previous);
  for(const n of additions)if(n.mailKey){
    db.prepare("UPDATE mail SET status='superseded' WHERE jobkey=? AND status='waiting'").run(n.mailKey);
    db.prepare('INSERT INTO mail VALUES(?,?,?,?,0,?,?)').run(n.id,n.mailKey,n.to,mode==='off'?'preview':'waiting',Date.now(),mode);
  }
  db.prepare('UPDATE state SET body=? WHERE id=1').run(JSON.stringify(s));
}
function mutate(db,uid,action,expected,now,mode='off'){
  return tx(db,()=>{
    const s=load(db),before=s.messages.length;
    if(action){
      // Parallel sign-ups can share a stale page. Recheck the slot and capacity in this transaction.
      const e=typeof action.event==='string'&&Object.hasOwn(s.events,action.event)?s.events[action.event]:null;
      const sameSlot=action.op==='register'&&e&&e.start===action.slotStart&&e.end===action.slotEnd;
      M.requireOk(sameSlot||expected===s.rev,'Records changed. Refresh and review before submitting.',409);
      M.check(action&&typeof action==='object'&&!Array.isArray(action),'Invalid action.');
      for(const k of ['teacher','student','event','op','pid'])if(Object.hasOwn(action,k))M.check(typeof action[k]==='string','Invalid ID.');
      M.apply(s,uid,action,now);
    }
    M.tick(s,now);
    if(action||s.messages.length!==before)commit(db,s,before,mode);
    return s;
  });
}
function view(db,s,id,now,date){
  const user=s.users[id],admin=user.role==='admin',student=user.role==='student';
  const classes=M.timetable(s,date);
  const teachers=student?[]:Object.values(s.users).filter(x=>x.role==='teacher').map(x=>admin?x:{id:x.id,name:x.name});
  const info=(u,r)=>({id:u,name:s.users[u].name,role:r.role,status:r.status,start:r.start,end:r.end,
    requested:r.requested,revoked:!!r.revoked,inside:M.inside(r),marks:r.marks.map(({kind,at})=>({kind,at}))});
  const events=[];
  for(const e of Object.values(s.events)){
    const own=e.owner===id,observer=M.observer(e,id,now),r=e.roster[id];
    if(!admin&&!own&&!student)continue;
    if(student&&!r&&(e.status!=='Open'||e.end<=now))continue;
    const {roster,...details}=e;
    const entry={...details,count:M.partCount(e),own,observer,ownerName:s.users[e.owner]?.name||'Unassigned'};
    if(student)delete entry.owner;
    if(own||observer)entry.roster=Object.entries(roster).filter(([,x])=>x.status!=='Withdrawn').map(([key,x])=>{
      const line=info(key,x);
      if(observer){delete line.marks;delete line.requested;delete line.inside}
      return line;
    });
    if(r)entry.mine={...info(id,r),classes:M.periods(s,e,r).map(p=>({
      subject:p.subject,when:M.hm(p.start),ended:p.end<=now,permit:r.decisions[p.pid]?.permit,credit:r.decisions[p.pid]?.credit,
      presence:M.presence(r,p,now)
    }))};
    events.push(entry);
  }
  const teaching=classes.filter(p=>p.teacher===id&&!p.cancelled).map(p=>({...p,students:M.rows(s,p).map(({u,r,d,e})=>({
    ...info(u,r),event:e.id,title:e.title,permit:d.permit,credit:d.credit,presence:M.presence(r,p,now),
    marks:r.marks.filter(m=>m.at>=p.start&&m.at<p.end).map(({kind,at})=>({kind,at}))
  }))}));
  const messages=s.messages.filter(n=>{
    if(n.to!==id)return false;
    if(!n.pid)return true;
    const p=M.timetable(s,M.day(+n.pid.slice(1))).find(x=>x.pid===n.pid);
    return p?.teacher===id&&!p.cancelled;
  }).slice(0,150);
  return {user,teachers,section:s.section,rev:s.rev,now,date,events:events.sort((a,b)=>a.start-b.start),
    teaching,messages,calendar:classes.map(p=>({...p,teacherName:s.users[p.teacher]?.name||'Unassigned'})),
    audit:admin?s.log.slice(0,250):[],mail:admin?db.prepare('SELECT * FROM mail ORDER BY rowid DESC LIMIT 100').all():[]};
}
module.exports={open,tx,load,init,verify,mutate,view,getUser,digest,credentials,dataDir};


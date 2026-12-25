
'use strict';
// Times are integer minutes since the Unix epoch, shifted to campus time (India).
const randomUUID=()=>crypto.randomUUID();
const clock = () => Math.floor(Date.now()/60000)+330;
const day = t => new Date(t*60000).toISOString().slice(0,10);
const hm = t => new Date(t*60000).toISOString().slice(11,16);
function requireOk(ok,message='You do not have access to this action.',code=403){
  if(!ok) throw Object.assign(new Error(message),{status:code});
}
const check=(ok,msg)=>requireOk(ok,msg,422);
function stamp(date,time){
  check(typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        typeof time==='string' && /^[0-2]\d:[0-5]\d$/.test(time),'Use a valid date and time.');
  const t=Date.parse(`${date}T${time}:00Z`)/60000;
  check(Number.isFinite(t)&&day(t)===date&&hm(t)===time,'Invalid campus time.');
  return t;
}
function field(v,len=70){
  check(typeof v==='string'&&v.trim()&&v.length<=len&&!/[\x00-\x1f]/.test(v),'Check the required text fields.');
  return v.trim();
}
const overlaps=(a,b)=>a.start<b.end&&a.end>b.start;
const active=r=>['Accepted','Pending'].includes(r?.status);
const partCount=e=>Object.values(e.roster).filter(r=>active(r)&&r.role==='Participant').length;
const entries=o=>Object.entries(o);
function timetable(s,date){
  return (s.schedule[date]||[]).map(p=>({...p,...s.exceptions[p.pid]})).sort((a,b)=>a.start-b.start);
}
function periods(s,e,r){
  return !e.od||e.status==='Cancelled'||!r?.requested||r.status!=='Accepted'?[]:
    timetable(s,e.date).filter(p=>!p.cancelled&&p.teacher&&p.end>(r.requestedAt??0)&&overlaps(p,r));
}
function rows(s,p){
  if(!p.teacher||p.cancelled)return [];
  const list=[];
  for(const e of Object.values(s.events)){
    if(e.date!==p.date||!e.od||e.status==='Cancelled')continue;
    for(const [u,r] of entries(e.roster)){
      if(!r.requested||p.end<=r.requestedAt||r.status!=='Accepted'||!overlaps(r,p))continue;
      list.push({e,u,r,d:r.decisions[p.pid]||{}});
    }
  }
  return list;
}
function inside(r){return ['In','Check'].includes(r.marks.at(-1)?.kind)}
function presence(r,p,now){
  const before=r.marks.filter(m=>m.at<p.start),during=r.marks.filter(m=>m.at>=p.start&&m.at<p.end&&m.at<=now);
  const already=inside({marks:before});
  const confirmed=during.find(m=>m.kind==='Check'||m.kind==='In');
  if(!confirmed)return already||during.length?'Needs recheck':(now>=p.end?'Absent':'Unverified');
  if(during.some(m=>m.kind==='Out')||r.start>p.start||r.end<p.end||(!already&&confirmed.at>p.start))return 'Partial';
  return 'Verified';
}
function notice(s,to,at,title,body,pid='',mailKey=''){
  s.messages.unshift({id:randomUUID(),to,at,title,body,pid,mailKey});
}
function audit(s,by,at,detail){s.log.unshift({id:randomUUID(),at,by,detail});}
function publishDigest(s,p,now,kind){
  const key=`${p.pid}/${p.teacher}/${kind}`;
  const old=s.digests[key];
  const list=rows(s,p),start=kind==='Start';
  if(!list.length&&!old)return;
  const lines=[],pending=list.filter(x=>!x.d.permit).length;
  for(const {r,d,e,u} of list){
    if(d.permit!=='Approved')continue;
    const status=presence(r,p,now);
    if(!start&&['Unverified','Absent'].includes(status))continue;
    const note=start?`${hm(r.start)} to ${hm(r.end)}`:
      `${status} · ${r.marks.filter(m=>m.at>=p.start&&m.at<p.end).map(m=>m.kind+' '+hm(m.at)).join(', ')||'No new check'}`;
    lines.push(`${u} · ${r.role} · ${e.title} · ${note}`);
  }
  const body=[`${s.section} · ${p.date} · ${hm(p.start)} to ${hm(p.end)} IST`,
    ...(lines.length?lines:[start?'No approved permissions.':'No verified attendance.']),
    ...(pending?[`${pending} permission request(s) pending.`]:[]),
    start?'Permission only. Check event presence before OD.':'Review partial visits and missing checks. OD requires a teacher decision.'].join('\n');
  if(old?.body===body)return;
  const title=`${p.subject} · ${old?'Updated ':''}${start?'Class start':'Attendance list'}`;
  notice(s,p.teacher,now,title,body,p.pid,key);
  s.digests[key]={body,id:s.messages[0].id};
}
function newEntry(e,role,status='Accepted'){
  return {role,status,start:e.start,end:e.end,requested:false,marks:[],decisions:{}};
}
function available(s,e,u,r){
  check(!Object.values(s.events).some(x=>x!==e&&x.status!=='Cancelled'&&active(x.roster[u])&&overlaps(x.roster[u],r)),'Another registration or duty overlaps these hours.');
}
function isOwner(e,id){return !!e&&e.owner===id}
function observer(e,id,now){
  const r=e.roster[id];
  return e.status==='Open'&&now<r?.end&&!r?.revoked&&r?.status==='Accepted'&&r.role==='Student coordinator';
}
function slot(a,now){
  const start=stamp(a.date,a.from),end=stamp(a.date,a.to),deadline=stamp(a.deadlineDate,a.deadline);
  check(start>now&&start-now<=366*1440&&end>start&&deadline<=start&&deadline>now,'Check event hours and the deadline. Only future events within one year are supported.');
  return {date:a.date,start,end,deadline};
}
function apply(s,id,a,now){
  const usr=s.users[id],admin=usr.role==='admin',staff=usr.role==='teacher'||admin;
  const e=typeof a.event==='string'&&Object.hasOwn(s.events,a.event)?s.events[a.event]:null;
  const owner=staff&&isOwner(e,id),write=owner&&e.status==='Open';
  const u=a.student||id;
  const student=s.users[u]?.role==='student';
  const r=student&&e?.roster[u];
  const target=a.teacher;
  const isTeacher=canTeach(s,target);
  const send=(to,title,msg,pid)=>{if(to)notice(s,to,now,title,msg,pid)};
  let note='';
  switch(a.op){
    case 'section':case 'member':case 'access':case 'period':{
      requireOk(admin);note=configure(s,a,now);break;
    }
    case 'create':{
      requireOk(admin||staff&&usr.publisher);
      const assigned=admin?target:id;
      check(canTeach(s,assigned),'Select a coordinator.');
      check(Number.isInteger(a.cap)&&a.cap>0&&a.cap<=500,'Capacity must be between 1 and 500.');
      const event=randomUUID();
      s.events[event]={id:event,title:field(a.title),venue:field(a.venue),category:field(a.category,35),description:field(a.description,350),
        ...slot(a,now),cap:a.cap,owner:assigned,manual:a.manual===true,od:a.od===true,roster:{},status:'Open',art:Object.keys(s.events).length%7};
      note=`Published ${a.title} · ${assigned}`;send(assigned,'Coordinator assignment',a.title);break;
    }
    case 'publisher':
      requireOk(admin&&target!=='ADMIN'&&isTeacher&&typeof a.allow==='boolean');
      s.users[target].publisher=a.allow;note=`${target} · create events ${a.allow?'enabled':'disabled'}`;break;
    case 'assign':{
      requireOk(admin&&e?.status==='Open'&&(isTeacher||target===''));
      const was=e.owner;
      check(was!==target,'Choose a different coordinator.');
      e.owner=target;
      note=`${e.title} · ${was||'Unassigned'} to ${target||'Unassigned'}`;
      send(was,'Assignment ended',e.title);send(target,'New assignment',e.title);break;
    }
    case 'class':{
      requireOk(admin&&(isTeacher||a.cancelled===true));
      const p=timetable(s,a.date).find(p=>p.pid===a.pid);
      check(p&&p.end>now,'Invalid or finished period.');
      check(p.teacher!==target||p.cancelled!==!!a.cancelled,'Choose a change.');
      const affected=rows(s,p);
      s.exceptions[p.pid]={teacher:target||null,cancelled:a.cancelled===true};
      for(const v of affected){
        delete v.r.decisions[p.pid];
        send(v.u,'Class reassigned or cancelled',`${p.date} · ${p.subject} · Review your permission.`);
      }
      for(const key of Object.keys(s.digests))if(key.startsWith(p.pid+'/'))delete s.digests[key];
      note=`${p.date} · ${p.subject} · ${a.cancelled?'cancelled':target}`;
      send(p.teacher,'Schedule changed',note);
      if(!a.cancelled)send(target,'Check assigned class permissions',note,p.pid);break;
    }
    case 'register':{
      requireOk(student&&id===u&&e?.status==='Open');
      check(e.deadline>now&&partCount(e)<e.cap&&!active(r)&&r?.status!=='Declined','Registration closed, full or already processed.');
      const record=newEntry(e,'Participant',e.manual?'Pending':'Accepted');
      available(s,e,id,record);e.roster[id]=record;
      note=`Registration · ${id} · ${e.title}`;send(e.owner,'New registration',note);break;
    }
    case 'withdraw':{
      requireOk(student&&id===u&&active(r)&&r.role==='Participant'&&now<r.start&&e.status==='Open');
      for(const p of periods(s,e,r))send(p.teacher,'Permission withdrawn',`${id} · ${e.title}`,p.pid);
      r.status='Withdrawn';r.requested=false;note=`Withdrawn · ${id}`;send(e.owner,'Withdrawal',note);break;
    }
    case 'review':
      requireOk(write&&r?.status==='Pending'&&['Accepted','Declined'].includes(a.value)&&now<r.end);
      r.status=a.value;send(u,'Registration '+a.value,e.title);note=`Registration ${a.value} · ${u}`;break;
    case 'team':{
      requireOk(write&&student&&!s.users[u].disabled&&['Volunteer','Student coordinator'].includes(a.role));
      check(!active(r)&&!r?.marks.length,'This person is already on the roster.');
      check(now<e.end,'Event already ended.');
      const entry={...newEntry(e,a.role),start:stamp(e.date,a.from),end:stamp(e.date,a.to)};
      check(entry.end>entry.start&&entry.end>now,'Check duty hours.');
      available(s,e,u,entry);e.roster[u]=entry;note=`${u} · ${a.role} · ${e.title}`;
      send(u,a.role,e.title+' · '+hm(entry.start)+' to '+hm(entry.end));break;
    }
    case 'revoke':{
      requireOk(write&&r?.status==='Accepted'&&r.role!=='Participant'&&!r.revoked);
      check(now<r.end,'This shift has ended.');
      const reason=field(a.reason,200);
      const affected=periods(s,e,r);
      r.revoked=true;
      if(!r.marks.length){
        r.status='Withdrawn';r.requested=false;
      }else{
        // Keep evidence and completed decisions. Close an active visit in this minute.
        if(inside(r))r.marks.push({kind:'Out',at:now,by:id});
        r.end=now;
      }
      for(const p of affected)if(p.end>now)send(p.teacher,'Duty ended',u+' · '+e.title,p.pid);
      note=u+' · Duty ended · '+reason;
      send(u,'Duty ended',e.title);break;
    }
    case 'request':{
      requireOk(write&&r?.status==='Accepted'&&!r.requested&&e.od&&now<r.end);
      r.requested=true;const list=periods(s,e,r).filter(p=>p.end>now);
      check(list.length,'No active or upcoming assigned class overlaps this duty.');
      r.requestedAt=now;
      for(const p of list)send(p.teacher,p.subject+' · Permission request',`${u} · ${e.title} · ${e.date}`,p.pid);
      send(u,'Class permission requested',e.title);note=`OD requested · ${u}`;break;
    }
    case 'permit':case 'credit':{
      requireOk(staff&&r);
      const p=periods(s,e,r).find(p=>p.pid===a.pid&&p.teacher===id);
      requireOk(p&&p.end>r.requestedAt);
      const d=r.decisions[p.pid]??={};
      if(a.op==='permit'){
        requireOk(now<p.end&&!d.permit&&['Approved','Declined'].includes(a.value));
        d.permit=a.value;
      }else{
        requireOk(d.permit==='Approved'&&!d.credit&&now>=p.end&&['Granted','Denied'].includes(a.value));
        const state=presence(r,p,now);
        check(a.value==='Denied'||['Verified','Partial'].includes(state),'Presence has not been verified.');
        if(state==='Partial'&&a.value==='Granted')d.reason=field(a.reason,200);
        d.credit=a.value;
      }
      note=`${p.subject} · ${a.op==='credit'?'OD':'Permission'} ${a.value} · ${u}${d.reason?' · '+d.reason:''}`;
      send(u,note,e.title);break;
    }
    case 'mark':case 'undo':{
      requireOk(write&&r?.status==='Accepted');
      if(a.op==='mark'){
        check(r.start<=now&&now<r.end,'Outside duty hours.');
        check(inside(r)?['Check','Out'].includes(a.kind):a.kind==='In','That attendance action is no longer available.');
        check(!(a.kind==='Check'&&r.marks.at(-1)?.at===now),'Already checked this minute.');
        r.marks.push({kind:a.kind,by:id,at:now});note=`${u} · ${a.kind}`;
      }else{
        const reason=field(a.reason,200);check(r.marks.length,'No mark to correct.');
        const mark=r.marks.pop();note=`${u} · Removed ${mark.kind} at ${hm(mark.at)} · ${reason}`;
        for(const p of periods(s,e,r))if(p.end<=now&&p.end>mark.at){
          const d=r.decisions[p.pid];if(d){delete d.credit;delete d.reason}
          send(p.teacher,'Attendance correction · review again',`${p.subject} · ${u} · ${e.title}`,p.pid);
          send(u,'Attendance record corrected',p.subject+' · '+e.title);
        }
      }
      break;
    }
    case 'move':{
      requireOk(write&&now<e.start&&Object.values(e.roster).every(v=>!v.marks.length));
      const next=slot(a,now),delta=next.start-e.start;
      note=`${e.title} · Moved from ${e.date} ${hm(e.start)} to ${next.date} ${hm(next.start)}`;
      for(const [who,v] of entries(e.roster))if(active(v)){
        for(const p of periods(s,e,v))send(p.teacher,'Old permission cancelled',`${who} · ${note}`,p.pid);
        send(who,'Fresh permission required',note);
        v.start=v.role==='Participant'?next.start:v.start+delta;
        v.end=v.role==='Participant'?next.end:v.end+delta;
        check(day(v.start)===next.date&&day(v.end)===next.date&&v.start>now,'Revised duty hours must stay on the event date.');
        available(s,e,who,v);v.requested=false;delete v.requestedAt;v.decisions={};
      }
      Object.assign(e,next);break;
    }
    case 'cancel':case 'close':{
      requireOk(write);
      const cancel=a.op==='cancel';
      const last=Math.max(e.end,...Object.values(e.roster).map(v=>v.end));
      check(cancel?now<e.end:now>=last,cancel?'Event already ended.':'Wait until all shifts end.');
      for(const [who,v] of entries(e.roster))if(active(v)){
        send(who,cancel?'Event cancelled':'Roster finalised',e.title);
        if(cancel)for(const p of periods(s,e,v))send(p.teacher,'Event cancelled',e.title,p.pid);
      }
      e.status=cancel?'Cancelled':'Closed';note=e.title+' · '+e.status;break;
    }
    default:check(false,'Unknown action.');
  }
  audit(s,id,now,note+(e?` [${e.id}]`:''));
}

function canTeach(s,id){
  const u=s.users[id];
  return !!u&&!u.disabled&&(u.role==='teacher'||u.role==='admin');
}
function configure(s,a,now){
  if(a.op==='section'){
    s.section=field(a.section,24);
    return 'Section name set to '+s.section;
  }
  if(a.op==='member'){
    const id=field(a.code,32).toUpperCase(),name=field(a.name,60),email=field(a.email,200).toLowerCase();
    check(/^[A-Z0-9][A-Z0-9_-]{1,31}$/.test(id)&&!Object.hasOwn(s.users,id),'Use a unique ID with 2–32 letters or numbers.');
    check(['teacher','student'].includes(a.role),'Select student or teacher.');
    check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)&&!Object.values(s.users).some(u=>u.email===email),'Enter a valid email that is not already assigned.');
    s.users[id]={id,name,email,role:a.role,publisher:a.role==='teacher'&&a.publish===true};
    return `Added ${a.role} · ${id}`;
  }
  if(a.op==='access'){
    const code=field(a.code,32),u=s.users[code];
    check(u&&u.role!=='admin'&&!!u.disabled!==a.disable&&typeof a.disable==='boolean','Check the selected account.');
    u.disabled=a.disable;
    if(a.disable&&u.role==='teacher'){
      u.publisher=false;
      for(const e of Object.values(s.events))if(e.owner===code&&e.status==='Open')e.owner='ADMIN';
      for(const date of Object.keys(s.schedule))for(const p of timetable(s,date)){
        if(p.teacher!==code||p.end<=now||p.cancelled)continue;
        apply(s,'ADMIN',{op:'class',date,pid:p.pid,teacher:'ADMIN',cancelled:false},now);
      }
    }
    return (u.disabled?'Suspended ':'Restored ')+code;
  }
  if(a.op==='period'){
    check(canTeach(s,a.teacher),'Select a teacher.');
    const subject=field(a.subject,35);
    const start=stamp(a.date,a.from),end=stamp(a.date,a.to);
    const repeat=Number(a.weeks||1);
    check(Number.isInteger(repeat)&&repeat>=1&&repeat<=26,'Use between 1 and 26 weeks.');
    check(end>now&&end-start>10&&end+(repeat-1)*10080<=now+366*1440,'Choose a current or future class longer than ten minutes within one year.');
    for(let i=0;i<repeat;i++){
      const t=start+10080*i,date=day(t);
      const p={pid:'p'+t,date,start:t,end:end+10080*i,subject,teacher:a.teacher,cancelled:false};
      check(!timetable(s,date).some(x=>overlaps(p,x)),'Another period already occupies this time on '+date+'.');
      (s.schedule[date]??=[]).push(p);
      for(const {u,e} of rows(s,p))notice(s,p.teacher,now,subject+' · Permission request',u+' · '+e.title+' · '+date,p.pid);
    }
    return `Scheduled ${subject} · ${a.date} · ${a.from} · ${a.teacher} · ${repeat} class${repeat===1?'':'es'}`;
  }
  check(false,'Invalid action.');
}

// Pre-store in-app lists and enforce their release minute on the server.
function plan(s,now){
  const pending=new Map(),published=new Map();
  s.messages=s.messages.filter(n=>{
    if(!n.mailKey)return true;
    if(n.at>now){pending.set(n.mailKey,n);return false}
    if(!published.has(n.mailKey))published.set(n.mailKey,n);
    return true;
  });
  s.digests=Object.fromEntries([...published].map(([k,n])=>[k,{body:n.body,id:n.id}]));
  for(const date of Object.keys(s.schedule)){
    if(date<day(now))continue;
    for(const p of timetable(s,date)){
      if(!p.teacher||p.cancelled||now>=p.end)continue;
      for(const [kind,due] of [['Start',p.start],['List',p.end-10]]){
        if(kind==='Start'&&now>=p.end-10)continue;
        const key=`${p.pid}/${p.teacher}/${kind}`;
        const before=s.messages.length;
        publishDigest(s,p,Math.max(due,now),kind);
        const prev=pending.get(key);
        if(s.messages.length!==before&&prev&&prev.body===s.messages[0].body)s.messages[0]=prev;
      }
    }
  }
  s.messages.sort((a,b)=>b.at-a.at);
}

export {apply,timetable,rows,periods,partCount,observer,inside,presence,plan,stamp,day,clock,hm,check,requireOk};

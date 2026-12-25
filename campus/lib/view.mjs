import * as M from './model.mjs';
export function view(s,id,now,date){
  const user=s.users[id],admin=user.role==='admin',student=user.role==='student';
  const classes=M.timetable(s,date);
  const basic=({id,name,role,publisher})=>({id,name,role,publisher});
  const teachers=student?[]:Object.values(s.users).filter(x=>!x.disabled&&x.role!=='student').map(basic);
  const members=admin?Object.values(s.users).filter(x=>x.role!=='admin').map(x=>({...basic(x),email:x.email,linked:!!x.accessHash,disabled:!!x.disabled})):[];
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
    if(n.to!==id||n.at>now)return false;
    if(!n.pid)return true;
    const p=M.timetable(s,M.day(+n.pid.slice(1))).find(x=>x.pid===n.pid);
    return p?.teacher===id&&!p.cancelled;
  }).slice(0,150);
  return {todayCount:M.timetable(s,M.day(now)).filter(p=>!p.cancelled).length,hasClasses:admin&&Object.keys(s.schedule).some(d=>M.timetable(s,d).some(p=>p.teacher===id&&!p.cancelled)),user:basic(user),members,teachers,section:s.section,rev:s.rev,now,date,events:events.sort((a,b)=>a.start-b.start),
    teaching,messages,calendar:classes.map(p=>({...p,teacherName:s.users[p.teacher]?.name||'Unassigned'})),
    audit:admin?s.log.slice(0,250):[]};
}

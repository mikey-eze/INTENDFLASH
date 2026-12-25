
'use strict';
// Pure demo rules. All times are campus-local minutes from Monday, 21 December.
const Campus = (() => {
  const DAY=1440, ADMIN='office', base=Date.UTC(2026,11,21);
  const at=(day,minutes)=>day*DAY+minutes;
  const day=n=>Math.floor(n/DAY);
  const date=(n,opts={weekday:'short',day:'numeric',month:'short'})=>
    new Date(base+day(n)*86400000).toLocaleDateString('en-GB',{...opts,timeZone:'UTC'});
  const iso=n=>new Date(base+day(n)*86400000).toISOString().slice(0,10);
  const parse=(date,time='00:00')=>(Date.parse(`${date}T${time}:00Z`)-base)/60000;
  const hhmm=n=>`${String(Math.floor(n%DAY/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
  const time=n=>`${Math.floor(n%DAY/60)%12||12}:${hhmm(n).slice(-2)} ${n%DAY>=720?'PM':'AM'}`;
  const overlap=(a,b)=>a.start<b.end && a.end>b.start;
  const active=r=>r && ['Accepted','Pending'].includes(r.status);
  const count=e=>Object.values(e.people).filter(r=>active(r)&&r.role==='Participant').length;
  const staff={t1:'Dr Asha Rao', t2:'Dr Kiran Das', t3:'Prof Nisha Ali', office:'Campus Admin'};
  const students=Object.fromEntries(['Saif','Mira Jain','Arjun Roy','Anika Rao','Rishi Paul','Zoya Khan','Dev Kumar','Kavya S','Noor Ali','Vikram P','Riya B','Imran Shah'].map((n,i)=>['DEMO'+(101+i),n]));
  const names={...staff,...students};
  const teachers=['t1','t2','t3'];
  const monday=['COA','DBMS','Library','Aptitude','AOA','DSUP Lab'];
  const week=[monday,['DMS','AOA','OOP','DBMS Lab','Holistic hour'],['OOP','DBMS','COA','Library','DMS','Holistic hour'],['OOP','DSUP','Library','Mentor','COA','OOPS Lab'],['AOA','Certification','DMS','DBMS','AOA Lab'],[],[]];
  const owner={COA:'t1',DBMS:'t2',OOP:'t3',DMS:'t1',AOA:'t3',Aptitude:'t2',DSUP:'t2','DBMS Lab':'t2','OOPS Lab':'t3','AOA Lab':'t3','DSUP Lab':'t1'};
  function periods(s,d) {
    let start=at(d,550);
    return week[d%7].map(subject=>{
      if(start%DAY===730) start=at(d,780);
      const length=subject.includes('Lab')||['Holistic hour','Certification'].includes(subject)?120:60;
      const id='p'+start;
      const p={id,start,end:start+length,subject,teacher:owner[subject]||'',cancel:false,...s.overrides[id]};
      start+=length;
      return p;
    });
  }
  const record=(e,role='Participant',status='Accepted')=>({role,status,start:e.start,end:e.end,authorised:false,marks:[],decisions:{}});
  const samples=[
    ['CodeSprint ’26','Hackathon','Innovation Hub',0,550,670,'Build a campus tool in two hours. Bring a laptop and join a team at the venue. The best working demo wins the sprint.',60],
    ['Design in Motion','Workshop','Design Studio',1,610,730,'Explore typography and motion through a hands-on poster exercise. Bring your own laptop.',32],
    ['Open Mic Night','Cultural','Open Air Theatre',2,960,1080,'An evening of live music, poetry and stand-up. Perform a piece or come along to cheer.',90],
    ['Robo Wars','Competition','Mechanical Block',3,780,900,'Watch student-built robots compete in a knockout arena. Teams should arrive early for equipment checks.',48],
    ['The Photo Walk','Workshop','Main Quadrangle',4,550,670,'A guided walk through campus with the photography club. Any camera or phone works.',25],
    ['Data Dash','Hackathon','CSE Lab 2',7,550,730,'Turn an open dataset into a story and pitch your findings to the panel.',40],
    ['Circuit Breakers','Competition','Electronics Lab',8,780,900,'Debug a circuit with your partner and race the clock. All components are supplied.',30]
  ];
  function seed(){
    const s={now:530,events:{},overrides:{},notices:[],audit:[],saved:{},serial:7,revision:0};
    samples.forEach(([title,type,venue,d,start,end,description,cap],i)=>{
      const id='e'+(i+1);
      const e=s.events[id]={id,title,type,venue,description,start:at(d,start),end:at(d,end),cap,
        deadline:at(d,start),owner:i<4?'t1':'t2',od:i!==2,manual:i===1,art:i,people:{},state:'Open'};
      if(i===0){
        Object.keys(students).slice(1,6).forEach((u,j)=>{
          let r=e.people[u]=record(e,['Student coordinator','Volunteer','Participant','Participant','Participant'][j]);
          r.authorised=true;
          if(j<3) for(let p of periods(s,d).filter(p=>overlap(p,r)))r.decisions[p.id]={permit:'Approved'};
        });
      }
    });
    return s;
  }
  const match=(s,e,r)=> e.od&&e.state!=='Cancelled'&&r?.authorised&&r.status==='Accepted'?
    periods(s,day(r.start)).filter(p=>!p.cancel&&p.teacher&&overlap(p,r)):[];
  const decision=(r,p)=>r.decisions[p.id]||{};
  const inside=r=>['In','Check'].includes(r.marks.at(-1)?.kind);
  function presence(r,p,now){
    const marks=r.marks.filter(m=>m.at>=p.start&&m.at<p.end&&m.at<=now);
    const evidence=marks.filter(m=>m.kind!=='Out');
    const last=marks.at(-1);
    if(!evidence.length){
      if(last || r.marks.some(m=>m.at<p.start)&&inside({marks:r.marks.filter(m=>m.at<p.start)}))return 'Needs recheck';
      return now>=p.end?'Absent':'Unverified';
    }
    if(marks.some(m=>m.kind==='Out')||evidence[0].at>p.start&& !inside({marks:r.marks.filter(m=>m.at<p.start)})||r.start>p.start||r.end<p.end)return 'Partial';
    return 'Verified';
  }
  function rows(s,p){
    const list=[];
    for(const e of Object.values(s.events))for(const [u,r] of Object.entries(e.people)){
      if(match(s,e,r).some(x=>x.id===p.id))list.push({u,e,r,p,status:presence(r,p,s.now),...decision(r,p)});
    }
    return list;
  }
  function notify(s,to,title,body,mail=false,key='',pid=''){
    s.notices.unshift({to,title,body,mail,at:s.now,key,pid,id:'m'+(s.notices.length+1)});
  }
  function digest(s,p,kind){
    if(!p.teacher||p.cancel)return;
    const list=rows(s,p), key=p.id+':'+kind+':'+p.teacher;
    const prev=s.notices.find(n=>n.key===key);
    if(!list.length&&!prev)return;
    const allowed=list.filter(a=>a.permit==='Approved');
    const heading=`CSE-E · ${p.subject} · ${date(p.start)} · ${time(p.start)} – ${time(p.end)}`;
    const start=kind==='Class start';
    const lines=allowed.filter(a=>start||['Verified','Partial','Needs recheck'].includes(a.status)).map(a=>{
      const info=start?`Expected ${time(a.r.start)} – ${time(a.r.end)}`:
        `${a.status} · ${a.r.marks.filter(m=>m.at<p.end).map(m=>m.kind+' '+time(m.at)).join(', ')||'Check needed'}`;
      return `${a.u} · ${names[a.u]} · ${a.e.title} · ${a.r.role} · ${info}`;
    });
    const pending=list.filter(a=>!a.permit).length;
    const body=[heading,...(lines.length?lines:[start?'No approved permissions yet.':'No verified attendance yet.']),
       ...(pending?[`${pending} permission request(s) still pending.`]:[]),
       start?'Permission only. Check presence before granting OD.':'Partial or missing checks require review. The teacher decides OD.'].join('\n\n');
    if(prev?.body===body)return;
    notify(s,p.teacher,`${p.subject} · ${prev?'Correction':kind}`,body,true,key,p.id);
  }
  function refresh(s){
    for(const p of periods(s,day(s.now))){
      if(p.start<=s.now&&s.now<p.end)digest(s,p,s.now>=p.end-10?'Attendance list':'Class start');
    }
  }
  function advance(s,until){
    must(Number.isInteger(until)&&until>s.now&&until<=DAY*365,'Choose a later demo time within one year.');
    for(let d=day(s.now);d<=day(until);d++)for(const p of periods(s,d)){
      for(let [t,kind] of [[p.start,'Class start'],[p.end-10,'Attendance list']]){
        if(s.now<t&&t<=until){
          s.now=t;
          digest(s,p,kind);
          if(kind==='Attendance list'&&!p.cancel&&rows(s,p).some(row=>!row.permit)){
            notify(s,p.teacher,p.subject+' · Permission reminder','Pending requests need review. No OD will be granted automatically.',false,'',p.id);
          }
        }
      }
    }
    s.now=until;
  }
  function must(ok,msg='Your account no longer has access to this action.'){if(!ok)throw Error(msg);}
  function checkSlot(s,e,u,r){
    const other=Object.values(s.events).find(x=>x.id!==e.id&&x.state!=='Cancelled'&&active(x.people[u])&&overlap(x.people[u],r));
    must(!other,`Time conflict with ${other?.title}. Cancel the other place first.`);
  }
  function canSeeRoster(e,u,now){
    return e.owner===u || e.state==='Open'&&now<e.end&&e.people[u]?.role==='Student coordinator'&&e.people[u]?.status==='Accepted';
  }
  function canRegister(s,e){
    return e.state==='Open'&&s.now<e.deadline&&count(e)<e.cap;
  }
  function apply(old,actor,a){
    const s=structuredClone(old);
    const e=s.events[a.id],u=a.u||actor,r=e?.people[u];
    const owns=e?.owner===actor && teachers.includes(actor);
    const writable=owns&&e.state==='Open';
    const admin=actor===ADMIN;
    must(names[actor]);
    let log='';
    switch(a.action){
      case 'advance':advance(s,a.until);break;
      case 'save':{
        must(e&&students[actor]);
        const set=s.saved[actor]??={}; set[e.id]=!set[e.id]; break;
      }
      case 'create':{
        must(admin||teachers.includes(actor)&&Object.values(s.events).some(x=>x.owner===actor&&x.state==='Open'));
        const v=a.data;
        must(v.title.trim()&&v.venue.trim()&&v.start>s.now&&v.end>v.start&&day(v.start)===day(v.end)&&v.deadline<=v.start&&v.deadline>s.now&&Number.isInteger(v.cap)&&v.cap>0,'Check the venue, capacity and future times. Registration must close by the start.');
        const id='e'+(++s.serial);
        must(!admin||teachers.includes(v.owner),'Choose a faculty coordinator.');
        s.events[id]={title:v.title.trim(),venue:v.venue.trim(),type:v.type,description:v.description,cap:v.cap,start:v.start,end:v.end,deadline:v.deadline,manual:v.manual,od:v.od,id,owner:admin?v.owner:actor,state:'Open',art:1+s.serial%6,people:{}};
        log=`Published ${v.title} · ${names[s.events[id].owner]}`; break;
      }
      case 'assign':{
        must(admin&&e&&(!a.teacher||teachers.includes(a.teacher)));
        log=`${e.title} · ${names[e.owner]||'Unassigned'} to ${names[a.teacher]||'Unassigned'}`;
        if(e.owner)notify(s,e.owner,'Coordinator access changed',log);
        e.owner=a.teacher;
        if(e.owner)notify(s,e.owner,'You are the coordinator',log);
        break;
      }
      case 'register':{
        must(u===actor&&students[actor]&&canRegister(s,e)&&!active(r)&&r?.status!=='Declined','Registration unavailable. Refresh the event details.');
        const data=record(e,'Participant',e.manual?'Pending':'Accepted');
        checkSlot(s,e,u,data);e.people[u]=data;
        if(e.owner)notify(s,e.owner,'New registration',`${names[u]} · ${e.title}`);
        break;
      }
      case 'withdraw':
        must(actor===u&&students[u]&&active(r)&&r.role==='Participant'&&s.now<r.start&&e.state==='Open','Only a future participant registration can be cancelled.');
        for(const p of match(s,e,r))notify(s,p.teacher,'Registration withdrawn',`${u} · ${e.title}`);
        r.status='Withdrawn';r.authorised=false;break;
      case 'team':{
        must(writable&&students[u]&&['Student coordinator','Volunteer'].includes(a.role)&&!active(r),'Choose an available student from the list.');
        must(day(a.start)===day(e.start)&&day(a.end)===day(e.end)&&a.start<a.end&&a.end>s.now,'Enter valid duty hours on the event date.');
        const data={...record(e,a.role),start:a.start,end:a.end};
        checkSlot(s,e,u,data); e.people[u]=data;
        notify(s,u,a.role,`${e.title} · ${time(a.start)} – ${time(a.end)}`);log=`Added ${u} as ${a.role} · ${e.title}`;break;
      }
      case 'review':
        must(writable&&r?.status==='Pending'&&['Accepted','Declined'].includes(a.value));
        r.status=a.value;notify(s,u,`${e.title} · ${a.value}`,'Your registration was reviewed.');break;
      case 'authorise':{
        must(writable&&e.od&&r?.status==='Accepted'&&!r.authorised&&s.now<r.end);
        r.authorised=true;
        const ps=match(s,e,r);
        must(ps.length,'No assigned class overlaps these hours. Check the timetable.');
        for(const p of ps)notify(s,p.teacher,`${p.subject} · Permission request`,`${names[u]} · ${u}\n${e.title} · ${date(p.start)} · ${time(r.start)} – ${time(r.end)}`,false,'',p.id);
        notify(s,u,'Permission requested',e.title);log=`Requested OD for ${u} · ${e.title}`;break;
      }
      case 'permit':case 'credit':{
        const p=match(s,e,r).find(x=>x.id===a.pid);
        must(p&&p.teacher===actor);
        const dec=r.decisions[p.id]??={};
        if(a.action==='permit'){
          must(['Approved','Declined'].includes(a.value)&&!dec.credit);
          dec.permit=a.value;
        }else{
          must(s.now>=p.end&&dec.permit==='Approved'&&['Granted','Denied'].includes(a.value),'Decide OD after the period ends and permission is approved.');
          const status=presence(r,p,s.now);
          must(a.value==='Denied'||['Verified','Partial'].includes(status),'No verified event presence for this period.');
          must(a.value!=='Granted'||status!=='Partial'||a.reason?.trim(),'Explain the partial attendance decision.');
          dec.credit=a.value;
        }
        log=`${p.subject} · ${u} · ${a.action==='credit'?'OD':'Permission'} ${a.value} ${a.reason||''}`;
        notify(s,u,log,e.title);break;
      }
      case 'mark':case 'undo':{
        must(writable&&r?.status==='Accepted');
        let removedTime;
        if(a.action==='undo'){
          must(r.marks.length&&a.reason?.trim(),'A correction needs a reason.');
          const removed=r.marks.pop();removedTime=removed.at;
          log=`Undid ${removed.kind} at ${time(removed.at)} for ${u} · ${a.reason}`;
        }else{
          must(r.start<=s.now&&s.now<r.end,'Advance the demo clock to this student’s duty hours.');
          must(inside(r)?['Out','Check'].includes(a.kind):a.kind==='In','This attendance record has changed.');
          must(a.kind!=='Check'||r.marks.at(-1)?.at!==s.now,'Already verified this minute.');
          r.marks.push({kind:a.kind,at:s.now,by:actor});
          log=`${a.kind} · ${e.title} · ${u}`;
        }
        for(const p of match(s,e,r))if(s.now>=p.end&&a.action==='undo'&&removedTime>=p.start&&removedTime<p.end){
          const d=r.decisions[p.id];if(d)delete d.credit;
          digest(s,p,'Attendance list');
        }
        break;
      }
      case 'reschedule':{
        must(writable&&s.now<e.start&&Object.values(e.people).every(x=>!x.marks.length),'Only events that have not started can move.');
        must(a.start>s.now&&a.end>a.start&&day(a.start)===day(a.end)&&a.deadline>s.now&&a.deadline<=a.start,'Check the new times and deadline.');
        const changed=new Set();
        const delta=a.start-e.start;
        log=`Rescheduled ${e.title} from ${date(e.start)} ${time(e.start)} to ${date(a.start)} ${time(a.start)}`;
        for(const [key,v] of Object.entries(e.people))if(active(v)){
          changed.add(key);
          for(const p of match(s,e,v))changed.add(p.teacher);
          v.start=v.role==='Participant'?a.start:v.start+delta;
          v.end=v.role==='Participant'?a.end:v.end+delta;
          must(day(v.start)===day(a.start)&&day(v.end)===day(a.start)&&v.start>s.now,'The new duty hours fall outside the event day or in the past.');
          checkSlot(s,e,key,v);
          v.authorised=false;v.decisions={};
        }
        e.start=a.start;e.end=a.end;e.deadline=a.deadline;
        for(const key of changed)notify(s,key,'New event time',log+'. Fresh permission is required.');
        break;
      }
      case 'close':case 'cancel':{
        must(writable);
        if(a.action==='close')must(s.now>=Math.max(e.end,...Object.values(e.people).map(v=>v.end)),'Wait for all duty hours to end.');
        else must(s.now<e.end,'This event already ended.');
        const recipients=new Set();
        for(const [key,v] of Object.entries(e.people))if(active(v)){
          recipients.add(key);for(const p of match(s,e,v))recipients.add(p.teacher);
        }
        e.state=a.action==='close'?'Closed':'Cancelled';log=e.title+' · '+e.state;
        for(const key of recipients)notify(s,key,log,'Event status changed. Check your dashboard.');
        break;
      }
      case 'period':{
        must(admin);
        const p=periods(s,a.day).find(x=>x.id===a.pid);
        must(p&&s.now<p.end&&(teachers.includes(a.teacher)||a.cancel),'Choose a valid upcoming class and teacher.');
        if(p.teacher===a.teacher&&p.cancel===a.cancel)break;
        const before=rows(s,p);
        s.overrides[p.id]={teacher:a.teacher,cancel:a.cancel};
        if(p.teacher)notify(s,p.teacher,'Period assignment changed',`${date(p.start)} · ${p.subject}`);
        for(const {r,u} of before){delete r.decisions[p.id];notify(s,u,'Timetable changed',p.subject+' · Check your permission status.');}
        if(!a.cancel&&a.teacher)notify(s,a.teacher,'Check your assigned class',`${date(p.start)} · ${p.subject}`);
        log=`${p.subject} · ${date(p.start)} · ${a.cancel?'Cancelled':names[a.teacher]}`;break;
      }
      default: throw Error('Unknown action.');
    }
    if(log)s.audit.unshift({by:actor,at:s.now,log});
    refresh(s);s.revision++;return s;
  }
  return {seed,apply,at,day,date,iso,parse,hhmm,time,overlap,students,teachers,names,ADMIN,active,count,periods,inside,canSeeRoster,canRegister,rows,presence,match,decision};
})();
if(typeof module!=='undefined')module.exports=Campus;


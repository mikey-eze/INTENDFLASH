
'use strict';
const $=sel=>document.querySelector(sel),app=$('#app'),modal=$('#modal');
let state,screen,date='',selected='',noticeTimer,posting=false,viewToken=0,openRev;
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const day=t=>new Date(t*60000).toISOString().slice(0,10),hm=t=>new Date(t*60000).toISOString().slice(11,16);
const pretty=d=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{month:'short',weekday:'short',day:'numeric',timeZone:'UTC'});
const range=p=>`${hm(p.start)} – ${hm(p.end)}`;
const brand=`<div class="brand"><img width="32" height="32" src="/mark.svg" alt="">INTENDFLASH</div>`;
const btn=(cmd,label,css='outline',glyph='')=>`<button type="button" class="${css}" data-cmd="${esc(cmd)}">${glyph?icon(glyph,17):''}${esc(label)}</button>`;
const tag=v=>`<span class="tag ${['Approved','Granted','Verified','Open','Accepted','In'].includes(v)?'green':['Cancelled','Denied','Declined','Absent','failed'].includes(v)?'red':''}">${esc(v)}</span>`;
const sub=(title,detail='')=>`<div class="grow"><h3>${esc(title)}</h3><small>${esc(detail)}</small></div>`;
const empty=(h,d)=>`<div class="empty">${icon('cal',28)}<h3>${esc(h)}</h3><p>${esc(d)}</p></div>`;
const options=(list,chosen)=>list.map(([id,label])=>`<option value="${esc(id)}" ${id===chosen?'selected':''}>${esc(label)}</option>`).join('');
const input=(label,name,value='',type='text',extra='')=>`<label>${label}<input required type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`;
const pair=(a,b)=>`<div class="cols">${a}${b}</div>`;
const choose=(label,name,opts)=>`<label>${label}<select name="${name}">${opts}</select></label>`;
const box=(name,label,checked=false)=>`<label class="toggle"><input name="${name}" type="checkbox" ${checked?'checked':''}>${label}</label>`;
const teachers=()=>state.teachers.map(t=>[t.id,t.role==='admin'?'Site admin':t.name+' · '+t.id]);
const admin=()=>state.user.role==='admin',student=()=>state.user.role==='student';
const myRosters=()=>state.events.filter(e=>e.own||e.observer);
const err=m=>`<p role="alert" class="bad">${esc(m)}</p>`;
function say(text){
  clearTimeout(noticeTimer);$('#toast').textContent=text;$('#toast').classList.add('on');
  noticeTimer=setTimeout(()=>$('#toast').classList.remove('on'),4000);
}
function closeDialog(){modal.close();modal.innerHTML=''}
function dialog(name,op,body,label='Confirm'){
  openRev=state.rev;
  modal.innerHTML=`<div class="dialogtop"><h2 id="mt">${esc(name)}</h2>${btn('close-dialog','Close','plain')}</div><div class="dialogbody">
    <form data-op="${esc(op)}">${body}<p class="bad" role="alert"></p><div class="actions end"><button class="primary" type="submit">${esc(label)}</button></div></form></div>`;
  modal.showModal();
}
async function api(route,data,token){
  const response=await fetch('/api/'+route,data?{method:'POST',headers:{'Content-Type':'application/json','X-IntendFlash':'1'},body:JSON.stringify(data)}:{cache:'no-store',headers:token?{'X-View-Tag':token}:{}});
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('The server did not return app data.');
  const result=await response.json();
  if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});
  return result;
}

function signIn(feedback='',status=401){
  state=null;screen=null;date='';selected='';viewToken++;closeDialog();
  document.title='INTENDFLASH · Sign in';
  const unavailable=status!==401&&status!==403;
  app.innerHTML=`<div class="gatewrap"><div class="gate"><div class="gateart">${brand}${art.hero}<h2>Campus events<br>and attendance.</h2></div>
    <div class="sign">${brand.replace('brand','brand mini')}<h1>${unavailable?'Service unavailable':'Welcome back'}</h1>
    <p>${unavailable?esc(feedback):'Use the ID and private key issued to you by the campus administrator.'}</p>
    ${unavailable?btn('retry','Try again','large primary'):`<form data-op="login">
    ${input('Roll number or staff ID','id','','text','autocomplete="username" maxlength="32" autocapitalize="characters" spellcheck="false"')}
    ${input('Access key','key','','password','autocomplete="current-password" maxlength="96"')}
    <p class="bad" role="alert">${esc(feedback)}</p>
    <button class="primary large" type="submit">Sign in</button></form>`}
    <small>Private campus pilot · All times in IST</small></div></div></div>`;
}
function showKey(id,key){
  closeDialog();
  modal.innerHTML=`<div class="dialogtop"><h2 id="mt">Access key for ${esc(id)}</h2>${btn('close-dialog','Close','plain')}</div>
    <div class="dialogbody"><p>This key is shown once. Give it privately to the account holder. The previous key and sessions have expired.</p>
    <input id="issued" aria-label="New access key" readonly value="${esc(key)}" spellcheck="false"><div class="actions end">${btn('copy-key','Copy key','primary')}</div></div>`;
  modal.showModal();
}
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()});

async function refresh(force=false){
  const token=++viewToken;
  try{
    const data=await api('view'+(date?'?date='+encodeURIComponent(date):''),null,force?null:state?.token);
    if(token!==viewToken||data.unchanged)return;
    const changed=!state||state.user.id!==data.user.id||state.rev!==data.rev||state.now!==data.now||state.date!==data.date;
    if(state&&state.user.id!==data.user.id){closeDialog();screen=null}
    if(modal.open&&modal.querySelector('form')&&changed&&data.rev!==openRev){
      const form=modal.querySelector('form');
      const [op,id]=form.dataset.op.split(':');
      const old=state.events.find(e=>e.id===id),current=data.events.find(e=>e.id===id);
      const unchangedRegistration=op==='register'&&old&&current&&current.start===old.start&&current.end===old.end&&current.status==='Open';
      if(unchangedRegistration||op==='create')openRev=data.rev;
      else {closeDialog();say('Data changed. Review the updated records before trying again.')}
    }
    if(state?.user.id===data.user.id&&data.messages[0]&&data.messages[0].id!==state.messages[0]?.id)say(data.messages[0].title);
    state=data;
    if(changed||force)render();
  }catch(e){
    if(token!==viewToken)return;
    if(e.status===401||e.status===403)signIn(state?'Please sign in again.':'',e.status);
    else if(!state)signIn('Server unavailable. Try again.',503);
    else say('Connection interrupted. Checking again shortly.');
  }
}
async function submit(action){
  if(posting)return;
  posting=true;viewToken++;
  try{
    const saved=await api('action',{action,rev:modal.open?openRev:state.rev});closeDialog();await refresh(true);
    if(saved.accessKey&&state)showKey(action.code,saved.accessKey);else say('Saved');
  }catch(e){
    if([401,403,409].includes(e.status)){closeDialog();await refresh(true)}
    if(modal.open)modal.querySelector('.bad').textContent=e.message;else say(e.message);
  }finally{posting=false}
}
function eventControls(e){
  if(e.status!=='Open')return tag(e.status);
  const r=e.mine;
  if(r?.revoked)return tag('Duty ended');
  if(r&&r.status!=='Withdrawn')return `${tag(r.status)}${r.role==='Participant'&&state.now<r.start&&['Pending','Accepted'].includes(r.status)?btn('withdraw:'+e.id,'Withdraw'):''}`;
  if(e.deadline<=state.now)return tag('Closed');
  if(e.count>=e.cap)return tag('Full');
  return btn('register:'+e.id,'Register','primary');
}
function explore(){
  const events=state.events.filter(e=>e.status==='Open'&&e.end>state.now);
  if(!events.length)return empty('No upcoming events','Published events will appear here.');
  const [e,...others]=events;
  const details=e=>`<div class="details"><span>${pretty(e.date)} · ${range(e)}</span><span>${esc(e.venue)}</span></div>
    <p>${esc(e.description)}</p><small>${e.cap-e.count} seats left · ${e.od?'OD eligible':'No OD'}</small>`;
  return `<section class="hero"><div class="heroart">${art.hero}</div><div class="hero-content">
    <div class="eyebrow">${icon('star',15,true)} ${esc(e.category)}</div><h2>${esc(e.title)}</h2>${details(e)}<div class="actions">${eventControls(e)}</div></div></section>
    ${others.length?'<div class="section"><h2>More events</h2></div>':''}
    <div class="cards">${others.map(x=>`<article class="card"><div class="art">${art.posters[x.art]}</div><div class="card-body"><h3>${esc(x.title)}</h3>${details(x)}<div class="actions">${eventControls(x)}</div></div></article>`).join('')}</div>`;
}
function mine(){
  const list=state.events.filter(e=>e.mine);
  return list.map(e=>`<section class="panel"><div class="line">${sub(e.title,`${pretty(e.date)} · ${range(e.mine)} · ${e.mine.role}`)}<div class="actions">${eventControls(e)}</div></div>
    ${e.mine.classes.map(p=>`<div class="line">${sub(p.subject,p.when)}${tag(p.permit||(p.ended?'Expired':'Permission pending'))}${tag(p.presence)}${tag('OD '+(p.credit||(p.permit==='Declined'||(!p.permit&&p.ended)?'ineligible':'pending')))}</div>`).join('')||`<small>${e.status==='Cancelled'?'Event cancelled':!e.od?'No OD for this event':e.mine.requested?'No active class assignments':'No open class permission requests'}</small>`}</section>`).join('')||empty('No registrations','Check Explore events to find an event.');
}
function teaching(){
  return state.teaching.map(p=>`<section class="panel"><div class="line">${sub(p.subject,`${range(p)} · Attendance list at ${hm(p.end-10)}`)}${tag(p.students.length+' requests')}</div>
    ${p.students.map(r=>{
      const k=`:${r.event}:${r.id}:${p.pid}`;
      const status=r.presence;
      let controls='';
      if(!r.permit&&state.now<p.end)controls=btn('approve'+k,'Approve','primary')+btn('decline'+k,'Decline');
      else if(r.permit==='Approved'&&!r.credit&&state.now>=p.end)
        controls=(['Partial','Verified'].includes(status)?btn((status==='Partial'?'partial':'grant')+k,'Grant OD','primary'):'')+btn('deny'+k,'Deny OD');
      return `<div class="entry"><div class="line">${sub(r.name+' · '+r.id,`${r.title} · ${r.role}`)}${tag(r.permit||(state.now>=p.end?'Expired':'Pending'))}${tag(status)}${tag('OD '+(r.credit||(r.permit==='Declined'||(!r.permit&&state.now>=p.end)?'ineligible':'pending')))}</div>
        <small>Duty ${range(r)} · ${r.marks.map(x=>esc(x.kind)+' '+hm(x.at)).join(', ')||'No checks in this class'}</small><div class="actions">${controls}</div></div>`;
    }).join('')||'<small>No requests.</small>'}</section>`).join('')||empty('No assigned classes','Choose another date.');
}
function calendar(){
  return `<div class="panel">${state.calendar.map(p=>`<div class="line">${sub(p.subject,range(p))}${p.cancelled?tag('Cancelled'):esc(p.teacherName)}${admin()&&state.now<p.end?btn('period:'+p.pid,'Change'):''}</div>`).join('')||empty('No classes scheduled','Check the selected day.')}</div>`;
}
function roster(){
  const items=myRosters(),e=items.find(x=>x.id===selected)||items[0];
  if(!e)return empty('No assignments','The admin can appoint a coordinator for an event.');
  selected=e.id;
  const edit=e.own&&e.status==='Open';
  const key=':'+e.id;
  return `<div class="actions"><select aria-label="Assigned events" id="roster">${options(items.map(x=>[x.id,x.title]),e.id)}</select>
    ${e.observer?tag('Read only'):btn('export'+key,'Export CSV')}
    ${edit&&state.now<e.end?btn('team'+key,'Add organiser','primary','plus')+btn('cancel'+key,'Cancel event')+(state.now<e.start?btn('move'+key,'Reschedule'):''):edit?btn('close'+key,'Finalise'):''}</div>
    <section class="panel"><div class="line">${sub(e.title,`${pretty(e.date)} · ${range(e)} · ${e.venue}`)}${tag(e.status)}</div>
      <div class="summary">${[['Participants',e.count+' / '+e.cap],['Organisers',e.roster.filter(r=>r.role!=='Participant').length],['Checked in',e.roster.filter(r=>r.inside).length],['Pending',e.roster.filter(r=>r.status==='Pending').length]].map(([label,n])=>`<div><b>${e.observer&&label==='Checked in'?'—':n}</b>${label}</div>`).join('')}</div>
    ${e.roster.map(r=>{
      const k=key+':'+r.id;
      let controls='';
      if(edit&&r.status==='Pending')controls=btn('accept'+k,'Accept','primary')+btn('refuse'+k,'Decline');
      if(edit&&r.status==='Accepted'){
        if(!r.requested&&e.od&&state.now<r.end)controls+=btn('request'+k,'Request OD');
        if(state.now>=r.start&&state.now<r.end)controls+=r.inside?btn('recheck'+k,'Recheck','primary')+btn('out'+k,'Check out'):btn('in'+k,'Check in','primary');
        if(r.marks.length)controls+=btn('undo'+k,'Correct');
        if(r.role!=='Participant'&&!r.revoked&&state.now<r.end)controls+=btn('revoke'+k,'End duty');
      }
      return `<div class="entry"><div class="line">${sub(r.name+' · '+r.id,`${r.role} · ${range(r)}`)}${tag(r.revoked?'Duty ended':r.status)}${r.inside?tag('In'):''}${r.requested?tag('OD requested'):''}</div>
      <small>${r.marks?.map(x=>esc(x.kind)+' '+hm(x.at)).join(' · ')||''}</small><div class="actions">${controls}</div></div>`;
    }).join('')||'<p>No registrations yet.</p>'}</section>`;
}

function overview(){
  const teachers=state.members.filter(x=>x.role==='teacher'&&!x.disabled).length;
  const students=state.members.filter(x=>x.role==='student'&&!x.disabled).length;
  const upcoming=state.events.filter(e=>e.status==='Open'&&e.end>state.now);
  const soon=upcoming[0];
  const title=state.section||'Set up your section';
  const copy=state.section?'Manage the people, classes and events in this section.':'Give your section a name, add students and teachers, then enter the class timetable.';
  return `<section class="hero dashboard"><div class="heroart">${art.hero}</div><div class="hero-content">
    <div class="eyebrow">${icon('star',16,true)} Campus administration</div>
    <h2>${esc(title)}</h2><p>${copy}</p><div class="actions">${btn('section',state.section?'Edit section':'Name section','primary')}${btn('member','Add person','outline','plus')}</div>
    </div></section>
    <div class="quickstats">${[['people','Students',students],['people','Teachers',teachers],['assign','Open events',upcoming.length],['calendar','Classes today',state.todayCount]].map(([page,label,count])=>`<button class="stat" data-cmd="page:${page}"><span>${label}</span><b>${count}</b></button>`).join('')}</div>
    <div class="section"><h2>Upcoming events</h2>${btn('page:assign','Manage coordinators')}</div>
    ${!soon?`<div class="panel starter"><div class="line"><div class="tile">${icon('cal',23)}</div>${sub('No upcoming events','Create an event to open registration.')}${btn('create','Create event','primary','plus')}</div></div>`:upcoming.map(e=>`<div class="panel"><div class="line">${sub(e.title,pretty(e.date)+' · '+range(e)+' · '+e.venue)}${tag(e.count+' / '+e.cap+' registered')}${e.own?btn('roster:'+e.id,'Open roster'):btn('assign:'+e.id,e.ownerName)}</div></div>`).join('')}`;
}
function people(){
  return `<div class="panel"><div class="line">${sub('Section directory','Add people and issue private keys. A new key replaces the old one. No email is sent.')}${btn('member','Add person','primary','plus')}</div>
  ${state.members.map(m=>`<div class="line">${sub(m.name+' · '+m.id,m.email)}${tag(m.role==='teacher'?(m.publisher?'Teacher · publisher':'Teacher'):'Student')}${tag(m.disabled?'Suspended':m.linked?'Key issued':'Needs key')}${m.disabled?'':btn('key:'+m.id,m.linked?'Replace key':'Issue key')}${btn('access:'+m.id,m.disabled?'Restore':'Suspend')}</div>`).join('')||empty('No members yet','Add a student or teacher to get started.')}</div>`;
}
function manage(){
  const list=state.teachers.filter(t=>t.role==='teacher');
  return `<section class="panel"><h2>Event publishing</h2><p>Allow a teacher to create events. Existing assignments stay in place when publishing access changes.</p>
    ${list.map(t=>`<div class="line">${sub(t.name,t.id)}${btn('publisher:'+t.id,t.publisher?'Remove publishing access':'Allow publishing')}</div>`).join('')||btn('member','Add a teacher','outline')}</section>
    <section class="panel"><h2>Coordinator assignments</h2>${state.events.map(e=>`<div class="line">${sub(e.title,pretty(e.date))}${esc(e.ownerName)}${e.status==='Open'?btn('assign:'+e.id,'Change'):tag(e.status)}</div>`).join('')||'<p>You can coordinate an event yourself or assign a teacher.</p>'}</section>`;
}

function inbox(){
  return `<section class="panel">${state.messages.map(n=>`<article class="message">${sub(n.title,day(n.at)+' · '+hm(n.at)+' IST')}<p>${esc(n.body)}</p></article>`).join('')||empty('No notifications yet','New messages will appear here automatically.')}</section>`;
}

function activity(){
  return `<div class="panel">${state.audit.map(x=>`<div class="message">${sub(x.detail.replace(/ \[[\da-f-]{36}\]$/i,''),`${x.by} · ${day(x.at)} ${hm(x.at)} IST`)}</div>`).join('')||empty('No activity yet','Changes to this section will appear here.')}</div>`;
}
function render(){
  const pages=student()?{discover:['Explore events',explore],mine:['My events',mine]}:admin()?{home:['Overview',overview],people:['People',people],assign:['Coordinators',manage],history:['Activity',activity]}:{classes:['My classes',teaching]};
  if(admin()&&(state.hasClasses||state.teaching.length))pages.classes=['My classes',teaching];
  if(myRosters().length)pages.roster=[student()?'Team view':'Coordinator',roster];
  pages.calendar=['Timetable',calendar];pages.inbox=['Notifications',inbox];
  if(!Object.hasOwn(pages,screen))screen=Object.keys(pages)[0];
  const [name,html]=pages[screen];
  const hasDate=['classes','calendar'].includes(screen);
  app.innerHTML=`<header class="mast">${brand}<span class="who">${esc(state.user.name)}${state.section?' · '+esc(state.section):''}</span>
    <span class="meta clocktext">${icon('clock',16)}${pretty(day(state.now))} · ${hm(state.now)} IST</span>${btn('logout','Sign out')}</header>
    <main><div class="bar"><nav>${Object.entries(pages).map(([k,[title]])=>btn('page:'+k,title,'chip '+(k===screen?'picked':''))).join('')}</nav>
    ${state.user.publisher||admin()?btn('create','Create event','primary','plus'):''}</div>
    <div class="pagehead"><h1>${name}</h1>${hasDate?`<div class="days"><input id="date" aria-label="Selected date" type="date" value="${esc(state.date)}">${btn('today','Today')}${admin()&&screen==='calendar'?btn('addperiod','Add class','primary','plus'):''}</div>`:''}</div>
    ${html()}<footer>In-app notifications · All times in IST · Official attendance stays with the college</footer></main>`;
  document.title='INTENDFLASH · '+name;
}

function schedule(e){
  const t=e?.start??(state.now+1440);
  return `${input('Date','date',day(t),'date')}${pair(input('Start','from',e?hm(t):'09:10','time'),input('End','to',e?hm(e.end):'11:10','time'))}
    ${pair(input('Registration closes','deadlineDate',day(e?.deadline??t),'date'),input('Time','deadline',e?hm(e.deadline):'09:10','time'))}`;
}
function exportCsv(e){
  const quote=v=>'"'+String(v).replace(/^[\s]*[=+\-@]/,m=>"'"+m).replaceAll('"','""')+'"';
  const contents=[['ID','Name','Role','Date','Duty','Registration','Event marks (IST)'],...e.roster.map(r=>[r.id,r.name,r.role,e.date,range(r),r.status,r.marks.map(m=>m.kind+' '+hm(m.at)).join(' | ')])];
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([contents.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv'}));
  a.download='roster-'+e.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
document.addEventListener('click',async ev=>{
  const cmd=ev.target.closest('[data-cmd]')?.dataset.cmd;
  if(!cmd)return;
  const [op,event,studentId,pid]=cmd.split(':');
  if(op==='retry')return refresh(true);
  if(op==='copy-key'){
    const key=$('#issued');key.select();
    try{await navigator.clipboard.writeText(key.value);say('Copied')}catch{say('Select the key and copy it manually.')}
    return;
  }
  if(op==='logout'){
    if(posting)return;
    posting=true;viewToken++;
    try{await api('logout',{});signIn()}catch{say('Could not sign out. Try again.')}finally{posting=false}
    return;
  }
  if(op==='roster'){selected=event;screen='roster';return render()}
  if(op==='page'){screen=event;if(event==='calendar'&&ev.target.closest('.stat')){date='';return refresh(true)}return render()}
  if(op==='close-dialog')return closeDialog();
  if(op==='today'){date='';return refresh(true)}
  const e=state.events.find(x=>x.id===event);
  const context={event,student:studentId,pid};
  switch(op){

    case 'section':return dialog('Section name',cmd,input('Section','section',state.section,'text','maxlength="24"'),'Save section');
    case 'key':return dialog('Issue a private access key?',cmd,`<p>Any previous key and sessions for ${esc(event)} will stop working. Save the new key when it appears.</p>`,'Issue key');
    case 'member':return dialog('Add person',cmd,
      choose('Role','role',options([['student','Student'],['teacher','Teacher']],screen==='assign'?'teacher':'student'))+
      input('Full name','name','','text','maxlength="60"')+input('Roll number or staff ID','code','','text','maxlength="32" minlength="2"')+
      input('Email address','email','','email','maxlength="200"')+
      `<div id="publishing" ${screen!=='assign'?'hidden':''}>${box('publish','Allow this teacher to create events')}</div>`+
      '<p class="muted">Issue a key in People when you are ready. Use fictional records for the demo.</p>','Add person');
    case 'access':{
      const m=state.members.find(u=>u.id===event);
      return dialog(m.disabled?'Restore access?':'Suspend access?',cmd,`<p>${esc(m.name)} · ${esc(m.id)}</p><p>${m.disabled?'This account will regain access to its role.':'This person will lose access to the app.'+ (m.role==='teacher'?' The site admin will take over open events and remaining classes. Class permissions will need review.':'')}</p>`,m.disabled?'Restore':'Suspend');
    }
    case 'addperiod':return dialog('Schedule a class',cmd,input('Subject','subject','','text','maxlength="35"')+
      choose('Teacher','teacher',options(teachers()))+input('First date','date',state.date,'date')+
      pair(input('Start','from','','time'),input('End','to','','time'))+
      input('Number of weeks','weeks',1,'number','min="1" max="26"')+
      '<p class="muted">For one class, keep 1. Each additional week repeats the class on the same weekday. Times use IST.</p>','Save class');

    case 'create':return dialog('Publish an event',cmd,input('Name','title')+pair(input('Venue','venue'),input('Category','category','Workshop'))+input('Description','description')+schedule()+input('Participant limit','cap',35,'number','min="1" max="500"')+(admin()?choose('Coordinator','teacher',options(teachers())):'')+box('manual','Review registrations individually')+box('od','Allow OD requests',true),'Publish');
    case 'move':return dialog('Move event',cmd,schedule(e)+'<p>This keeps registrations and requires fresh class permission.</p>','Save');
    case 'assign':return dialog('Change coordinator',cmd,choose('Teacher','teacher',options([...teachers(),['','Remove coordinator']],e.owner))+'<p>Current event records stay with the event.</p>');
    case 'period':{
      const p=state.calendar.find(x=>x.pid===event);
      return dialog('Change '+p.subject,cmd,choose('Teacher','teacher',options(teachers(),p.teacher))+box('cancelled','Cancelled for this date',p.cancelled)+'<p>Earlier permissions for this class will be cleared.</p>');
    }
    case 'publisher':return dialog('Publishing access',cmd,`<p>Change permission to create events for ${esc(state.teachers.find(t=>t.id===event).name)}?</p>`);
    case 'team':return dialog('Assign an organiser',cmd,input('Student roll number','student')+choose('Role','role',options([['Volunteer','Volunteer'],['Student coordinator','Student coordinator · read only']]))+pair(input('From','from',hm(e.start),'time'),input('Until','to',hm(e.end),'time')),'Check roll number');
    case 'export':return exportCsv(e);
    case 'register':return dialog(e.title,cmd,`<p>${pretty(e.date)} · ${range(e)} · ${esc(e.venue)}</p><p>${esc(e.description)}</p><p>${e.manual?'Coordinator approval required.':'Instant registration.'} ${e.od?'OD is reviewed separately.':'No academic OD.'}</p>`,'Confirm registration');
    case 'cancel':case 'withdraw':case 'close':return dialog({cancel:'Cancel event?',withdraw:'Withdraw registration?',close:'Finalise attendance?'}[op],cmd,`<p>${esc(e.title)} · ${pretty(e.date)}</p>`);
    case 'revoke':return dialog('End duty and remove access?',cmd,input('Reason for ending duty','reason'),'End duty');
    case 'partial':case 'undo':return dialog(op==='partial'?'Grant OD for partial attendance?':'Remove the latest mark?',cmd,input('Reason for this decision','reason'));
    case 'accept':case 'refuse':return submit({...context,op:'review',value:op==='accept'?'Accepted':'Declined'});
    case 'approve':case 'decline':return submit({...context,op:'permit',value:op==='approve'?'Approved':'Declined'});
    case 'grant':case 'deny':return submit({...context,op:'credit',value:op==='grant'?'Granted':'Denied'});
    case 'in':case 'out':case 'recheck':return submit({...context,op:'mark',kind:{in:'In',out:'Out',recheck:'Check'}[op]});
    case 'request':return submit({...context,op});
  }
});
document.addEventListener('submit',async ev=>{
  ev.preventDefault();
  const form=ev.target,v=Object.fromEntries(new FormData(form)),[op,event,studentId,pid]=form.dataset.op.split(':');
  const button=form.querySelector('button[type=submit]');
  button.disabled=true;
  try{
    if(op==='login'){
      await api('login',{id:v.id.trim(),key:v.key.trim()});form.reset();await refresh(true);return;
    }
    if(op==='team'&&!form.dataset.verified){
      const info=await api('lookup?event='+event+'&id='+encodeURIComponent(v.student.trim()));
      if(!form.isConnected)return;
      form.dataset.verified=info.id;form.elements.student.readOnly=true;
      form.elements.student.value=info.id;
      button.textContent='Assign '+info.name;form.querySelector('.bad').textContent='';return;
    }
    const action={...v,event,op,student:studentId,pid};
    if(op==='key')action.code=event;
    if(op==='member')action.publish=!!v.publish;
    if(op==='access')Object.assign(action,{code:event,disable:!state.members.find(m=>m.id===event).disabled});
    if(op==='addperiod'){action.op='period';date=v.date}
    if(op==='team')action.student=form.dataset.verified;
    if(op==='register'){
      const selectedEvent=state.events.find(e=>e.id===event);
      action.slotStart=selectedEvent.start;action.slotEnd=selectedEvent.end;
    }
    if(op==='partial')Object.assign(action,{op:'credit',value:'Granted'});
    if(op==='publisher')Object.assign(action,{teacher:event,allow:!state.teachers.find(t=>t.id===event).publisher});
    if(op==='period')Object.assign(action,{op:'class',pid:event,date:state.date,cancelled:!!v.cancelled});
    if(op==='create')Object.assign(action,{cap:Number(v.cap),od:!!v.od,manual:!!v.manual});
    await submit(action);
  }catch(e){form.querySelector('.bad').textContent=e.message}
  finally{button.disabled=false}
});
document.addEventListener('change',ev=>{
  const t=ev.target;
  if(t.name==='role'&&$('#publishing'))$('#publishing').hidden=t.value!=='teacher';
  if(t.id==='roster'){selected=t.value;render()}
  if(t.id==='date'){date=t.value;refresh(true)}
  if(t.name==='date'&&t.form?.elements.deadlineDate)t.form.elements.deadlineDate.value=t.value;
});
refresh(true);
setInterval(()=>{if(state&&!posting&&!document.hidden)refresh()},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state&&!posting)refresh(true)});


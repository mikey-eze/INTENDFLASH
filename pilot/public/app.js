
'use strict';
const $=sel=>document.querySelector(sel),app=$('#app'),modal=$('#modal');
let state,screen,portal='student',date='',selected='',noticeTimer,posting=false,viewToken=0,openRev;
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
const teachers=()=>state.teachers.map(t=>[t.id,t.name]);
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
async function api(route,data){
  const response=await fetch('/api/'+route,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});
  const result=await response.json();
  if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});
  return result;
}
function signIn(feedback=''){
  state=null;screen=null;date='';selected='';viewToken++;closeDialog();
  app.innerHTML=`<div class="gatewrap"><div class="gate"><div class="gateart">${brand}${art.hero}<h2>Campus events<br>and attendance.</h2></div>
    <div class="sign">${brand.replace('brand','brand mini')}<h1>Sign in</h1><small>INTENDFLASH · Single-section pilot</small>
    <div class="tabs">${['student','teacher'].map(p=>btn('portal:'+p,p==='student'?'Student':'Teacher',portal===p?'dark':'plain')).join('')}</div>
    <form data-op="login">${input(portal==='student'?'Roll number':'Teacher or admin ID','id','','text','autocomplete="username" maxlength="32"')}
    ${input('Password','password','','password','autocomplete="current-password" maxlength="160"')}${err(feedback)}
    <button type="submit" class="primary large">Sign in</button></form><p class="muted">Use the pilot credentials issued by your administrator. Your college password stays with the college.</p></div></div></div>`;
}
async function refresh(force=false){
  const token=++viewToken;
  try{
    const data=await api('view'+(date?'?date='+encodeURIComponent(date):''));
    if(token!==viewToken)return;
    const changed=!state||state.user.id!==data.user.id||state.rev!==data.rev||state.now!==data.now||state.date!==data.date||JSON.stringify(data.mail)!==JSON.stringify(state.mail);
    if(state&&state.user.id!==data.user.id){closeDialog();screen=null}
    if(modal.open&&changed&&data.rev!==openRev){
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
    if(e.status===401)signIn();
    else if(!state)signIn('Server unavailable. Try again.');
    else say('Connection interrupted. Checking again shortly.');
  }
}
async function submit(action){
  if(posting)return;
  posting=true;viewToken++;
  try{
    await api('action',{action,rev:modal.open?openRev:state.rev});closeDialog();await refresh(true);say('Saved');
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
function manage(){
  return `<section class="panel"><h2>Who can create events?</h2><p>Changing this permission leaves existing assignments intact.</p>
    ${state.teachers.map(t=>`<div class="line">${sub(t.name,t.id)}${btn('publisher:'+t.id,t.publisher?'Remove publishing access':'Allow publishing')}</div>`).join('')}</section>
    <section class="panel"><div class="section"><h2>Coordinator assignments</h2></div>${state.events.map(e=>`<div class="line">${sub(e.title,pretty(e.date))}${esc(e.ownerName)}${e.status==='Open'?btn('assign:'+e.id,'Change'):tag(e.status)}</div>`).join('')||'<p>Publish an event to assign its coordinator.</p>'}</section>`;
}
function inbox(){
  return `<section class="panel">${state.messages.map(n=>`<article class="message">${sub(n.title,day(n.at)+' · '+hm(n.at)+' IST')}<p>${esc(n.body)}</p></article>`).join('')||empty('No notifications yet','New messages will appear here automatically.')}</section>`;
}
function activity(){
  return `<div class="panel"><h2>Outbox · ${state.mailMode==='off'?'preview only':'one test recipient'}</h2><p>Accepted means Microsoft has taken the request for processing.</p>
    ${state.mail.map(j=>`<div class="line">${sub(j.jobkey,j.detail)}${tag(j.status)}</div>`).join('')||'<small>No queued notifications</small>'}</div>
    <div class="panel"><h2>Activity log</h2>${state.audit.map(x=>`<div class="message">${sub(x.detail,`${x.by} · ${day(x.at)} ${hm(x.at)} IST`)}</div>`).join('')}</div>`;
}
function render(){
  const pages=student()?{discover:['Explore events',explore],mine:['My events',mine]}:admin()?{assign:['Coordinators',manage],history:['Activity',activity]}:{classes:['My classes',teaching]};
  if(myRosters().length)pages.roster=[student()?'Team view':'Coordinator',roster];
  pages.calendar=['Timetable',calendar];pages.inbox=['Notifications',inbox];
  if(!pages[screen])screen=Object.keys(pages)[0];
  const [name,html]=pages[screen];
  const hasDate=['classes','calendar'].includes(screen);
  app.innerHTML=`<header class="mast">${brand}<span class="who">${esc(state.user.name)} · ${esc(state.section)}</span>
    <span class="meta clocktext">${icon('clock',16)}${pretty(day(state.now))} · ${hm(state.now)} IST</span>${btn('logout','Sign out')}</header>
    <main><div class="bar"><nav>${Object.entries(pages).map(([k,[title]])=>btn('page:'+k,title,'chip '+(k===screen?'picked':''))).join('')}</nav>
    ${state.user.publisher||admin()?btn('create','Create event','primary','plus'):''}</div>
    <div class="pagehead"><h1>${name}</h1>${hasDate?`<div class="days"><input id="date" aria-label="Selected date" type="date" value="${esc(state.date)}">${btn('today','Today')}</div>`:''}</div>
    ${html()}<p class="muted">Pilot · ${state.mailMode==='off'?'Email previews only':'Email to test inbox only'} · No college attendance writeback</p></main>`;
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
  if(op==='portal'){portal=event;return signIn()}
  if(op==='logout'){try{await api('logout',{});signIn()}catch{say('Sign-out failed. Retry before leaving this device.')}return}
  if(op==='page'){screen=event;return render()}
  if(op==='close-dialog')return closeDialog();
  if(op==='today'){date='';return refresh(true)}
  const e=state.events.find(x=>x.id===event);
  const context={event,student:studentId,pid};
  switch(op){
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
      await api('login',{...v,portal});await refresh(true);return;
    }
    if(op==='team'&&!form.dataset.verified){
      const info=await api('lookup?event='+event+'&id='+encodeURIComponent(v.student.trim()));
      if(!form.isConnected)return;
      form.dataset.verified=info.id;form.elements.student.readOnly=true;
      form.elements.student.value=info.id;
      button.textContent='Assign '+info.name;form.querySelector('.bad').textContent='';return;
    }
    const action={...v,event,op,student:studentId,pid};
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
  if(t.id==='roster'){selected=t.value;render()}
  if(t.id==='date'){date=t.value;refresh(true)}
  if(t.name==='date'&&t.form?.elements.deadlineDate)t.form.elements.deadlineDate.value=t.value;
});
refresh(true);
setInterval(()=>{if(state&&!posting&&!document.hidden)refresh()},4000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state&&!posting)refresh(true)});


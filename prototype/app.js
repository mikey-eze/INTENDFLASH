
'use strict';
const {day,date,iso,parse,hhmm,time,students,teachers,names,ADMIN,active,count,periods,inside,canSeeRoster,canRegister,rows,presence,match,decision}=Campus;
const $=q=>document.querySelector(q);
const app=$('#app'),modal=$('#modal'),toast=$('#toast');
const KEY='intendflash.v3', personal=Object.keys(students)[0];
const shared=!!window.DEMO?.state;
let s=window.DEMO?.state||JSON.parse(localStorage.getItem(KEY)||'null')||Campus.seed();
let user=sessionStorage.getItem('account')||personal, page='',type='All',query='',selected='',viewDay=day(s.now),loginType='',timer,menu=false;
const inbox=()=>window.DEMO?.inbox||localStorage.getItem('demo-inbox')||'';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isStudent=()=>!!students[user];
const admin=()=>user===ADMIN;
const events=()=>Object.values(s.events).sort((a,b)=>a.start-b.start);
const managed=()=>events().filter(e=>canSeeRoster(e,user,s.now));
const initialPage=()=>isStudent()?'discover':admin()?'admin':'classes';
const initials=u=>names[u].replace(/^(Dr |Prof )/,'').split(' ').map(n=>n[0]).slice(0,2).join('');
const role=u=>students[u]?'Student':u===ADMIN?'Admin':'Teacher';
const range=x=>`${time(x.start)} – ${time(x.end)}`;
const opt=(k,v,chosen)=>`<option value="${esc(k)}"${k===chosen?' selected':''}>${esc(v)}</option>`;
const tag=(label,tone='')=>`<span class="tag ${tone||(['Approved','Granted','Accepted','Verified','Present','Open'].includes(label)?'green':['Denied','Declined','Cancelled','Absent'].includes(label)?'red':'')}">${esc(label)}</span>`;
const btn=(action,label,style='',ico='',extra='')=>`<button type="button" data-do="${esc(action)}" class="${style}" ${extra}>${ico?icon(ico,17):''}${esc(label)}</button>`;
const ib=(action,ico,title,style='',filled=false)=>`<button data-do="${esc(action)}" type="button" class="ib ${style}" title="${esc(title)}" aria-label="${esc(title)}">${icon(ico,19,filled)}</button>`;
const empty=(title,body)=>`<div class="empty">${icon('cal',30)}<h3>${esc(title)}</h3><p>${esc(body)}</p></div>`;
const meta=(ico,v)=>`<span class="meta">${icon(ico,16)}${esc(v)}</span>`;
const title=(name,controls='')=>`<div class="section"><h2>${esc(name)}</h2>${controls}</div>`;
const pair=(k,v)=>`<div class="pair"><span>${esc(k)}</span><strong>${v}</strong></div>`;
const avatar=u=>`<span class="avatar">${esc(initials(u))}</span>`;
function say(m){toast.textContent=m;toast.classList.add('on');clearTimeout(timer);timer=setTimeout(()=>toast.classList.remove('on'),3600)}
function show(h,html,wide=false){
  modal.className=wide?'wide':'';
  modal.innerHTML=`<div class="dialogtop"><h2 id="modal-title">${esc(h)}</h2>${ib('dismiss','close','Close')}</div><div class="dialogbody">${html}</div>`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function closeModal(){modal.close();modal.innerHTML=''}
function navigate(p){menu=false;page=p;query='';type='All';viewDay=day(s.now);closeModal();render();window.scrollTo(0,0)}
async function change(action,msg,after){
  const current=JSON.parse(localStorage.getItem(KEY)||'null');
  if(!shared&&current&&current.revision!==s.revision){s=current;closeModal();render();say('Records changed in another tab. Please try again.');return}
  try{
    let next;
    if(shared){
      const reply=await fetch('/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({actor:user,revision:s.revision,action})});
      const result=await reply.json();
      if(!reply.ok){
        if(reply.status===409){s=result.state;closeModal();render()}
        throw Error(result.error);
      }
      next=result.state;
    }else {
      next=action.action==='reset'?{...Campus.seed(),revision:s.revision+1}:Campus.apply(s,user,action);
    }
    localStorage.setItem(KEY,JSON.stringify(next));s=next;
  }catch(err){
    const error=modal.querySelector('.error');
    if(error)error.textContent=err.message;
    else if(modal.open)modal.querySelector('.dialogbody').insertAdjacentHTML('afterbegin',`<p class="error">${esc(err.message)}</p>`);
    else say(err.message);
    return;
  }
  closeModal();if(action.action==='advance')viewDay=day(s.now);
  render();if(after)after();if(msg)say(msg);
}
window.addEventListener('storage',e=>{
  if(e.key===KEY){s=JSON.parse(e.newValue)||Campus.seed();closeModal();menu=false;render();say('Demo updated in another tab.')}
});
function nav(){
  let items=isStudent()?[['discover','discover','Explore events'],['mine','ticket','My events'],['saved','book','Saved events']]:
    admin()?[['admin','admin','Coordinators'],['history','list','Activity log']]:[['classes','list','My classes']];
  items.push(['calendar','cal','Timetable']);
  if(!admin()&&managed().length)items.push(['roster','people',isStudent()?'Team view':'Coordinator']);
  if(!isStudent())items.push(['mail','mail','Test outbox']);
  return items;
}
function render(){
  if(!nav().some(n=>n[0]===page))page=initialPage();
  let messages=s.notices.filter(n=>n.to===user);
  const unread=messages.length>+(localStorage.getItem('read-'+user)||0);
  const sidebar=`<aside class="${menu?'mobile':''}">
    <div class="brand"><img src="mark.svg" alt="" width="33" height="33">INTENDFLASH${ib('menu','close','Close menu','mobile-only')}</div>
    <div class="navblock"><small>${role(user)} portal</small>
    ${nav().map(([key,i,t])=>btn('go:'+key,t,'nav '+(key===page?'active':''),i)).join('')}</div>
    <div class="spacer"></div>
    <div class="navblock tools"><small>Prototype</small>${btn('login','Switch account','nav','switch')}${btn('clock','Demo clock','nav','clock')}${btn('guide','Demo guide','nav','help')}</div>
    <div class="campus"><b>MITS</b><span>Madanapalle</span></div>
    </aside>`;
  const header=`<header>${ib('menu','menu','Open menu','mobile-only')}
    <div class="crumb">${icon('discover',17)}<span>Campus</span>${icon('right',14)}<b>${role(user)} portal</b></div>
    <button type="button" class="timecontrol" data-do="clock" aria-label="Change demo time">${icon('clock',16)}<span>${date(s.now)}</span><b>${time(s.now)}</b></button>
    ${ib('notifications','bell','Notifications','bell '+(unread?'unread':''))}
    <button type="button" class="profile" data-do="login" aria-label="Switch account">${avatar(user)}<span><b>${esc(names[user])}</b><em>${isStudent()?'CSE-E':role(user)}</em></span>${icon('down',15)}</button></header>`;
  const screens={discover:explore,mine:myEvents,saved:saved,calendar:calendar,admin:adminPage,roster:roster,classes:classes,mail:mail,history:historyPage};
  app.innerHTML=`${menu?'<div data-do="menu" class="backdrop"></div>':''}${sidebar}<div class="workspace">${header}<main>${screens[page]()}</main></div>`;
  document.title=nav().find(n=>n[0]===page)[2]+' · INTENDFLASH';
}
function savedButton(e){
  const on=s.saved[user]?.[e.id];
  return ib('save:'+e.id,'book',on?'Remove from saved':'Save event','save'+(on?' selected':''),!!on);
}
function eventAction(e){
  const r=e.people[user];
  if(e.state!=='Open')return e.state;
  if(active(r)||r?.status==='Declined')return r.status==='Accepted'?'Registered':r.status;
  if(s.now>=e.deadline)return 'Registration closed';
  return count(e)>=e.cap?'Full':'Register now';
}
function hero(e){
  const action=eventAction(e);
  return `<section class="hero">
    <div class="heroart">${art.hero}</div>
    <div class="hero-content"><div class="eyebrow">${icon('star',15,true)} Featured event</div>
      <h2>${esc(e.title)}</h2>
      <div class="details">${meta('cal',date(e.start))}${meta('clock',range(e))}${meta('pin',e.venue)}</div>
      <div class="actions">${btn('detail:'+e.id,action==='Register now'?action:'View event','primary large')}${savedButton(e)}</div>
    </div>
    </section>`;
}
function cards(items){
  if(!items.length)return empty('No events found','Try another search or category.');
  return `<div class="cards">${items.map(e=>`<article class="card">
    <div class="art">${art.posters[e.art]}${savedButton(e)}
    <div class="date"><b>${date(e.start,{day:'numeric'})}</b><span>${date(e.start,{month:'short'})}</span></div></div>
    <div class="card-body"><div class="category">${esc(e.type)}${e.od?`<span class="od">OD eligible</span>`:''}</div>
    <h3><button class="hit" data-do="detail:${e.id}">${esc(e.title)}</button></h3>
    ${meta('clock',range(e))}${meta('pin',e.venue)}
    <div class="card-foot">${meta('people',`${e.cap-count(e)} seats left`)}${eventAction(e)==='Register now'?'<b>View details</b>':tag(eventAction(e))}</div></div></article>`).join('')}</div>`;
}
const types=['All','Workshop','Hackathon','Cultural','Competition'];
const upcoming=()=>events().filter(e=>e.state==='Open'&&e.end>s.now);
function filtered(){
  return upcoming().filter(e=>(type==='All'||type===e.type)&&(`${e.title} ${e.type} ${e.venue}`.toLowerCase().includes(query.trim().toLowerCase()))&& (query.trim()||type!=='All'||e.id!==upcoming()[0]?.id));
}
function explore(){
  const f=upcoming()[0];
  return `<div class="pagehead"><h1>Explore events</h1><div class="search">${icon('search',18)}<input id="search" value="${esc(query)}" placeholder="Search events" aria-label="Search events"></div></div>
  <div id="feature" ${query||type!=='All'?'hidden':''}>${f?hero(f):''}</div>
  <div class="section filters"><h2 id="listing">${query?'Search results':'Upcoming events'}</h2>
  <div class="chips">${types.map(t=>btn('filter:'+t,t,'chip '+(type===t?'picked':''))).join('')}</div></div>
  <div id="results">${cards(filtered())}</div>`;
}
function saved(){
  const list=events().filter(e=>s.saved[user]?.[e.id]);
  return `<h1>Saved events</h1>${list.length?cards(list):empty('Nothing saved yet','Select a bookmark on any event to save it here.')}`;
}
function statusBlock(e,r){
  const ps=match(s,e,r);
  return `<p>${tag(e.state==='Cancelled'?'Cancelled':r.status)} ${esc(r.role)} · ${esc(range(r))}</p>
    ${ps.length?ps.map(p=>{const d=decision(r,p);return pair(p.subject+' · '+time(p.start),`${tag(d.permit||'Permission pending')} ${tag(presence(r,p,s.now))} ${tag('OD '+(d.credit||'pending'))}`)}).join(''):
      `<p class="muted">${e.state==='Cancelled'?'Event cancelled.':!e.od?'No academic OD for this event.':!active(r)?'Registration inactive.':r.authorised?'No assigned classes overlap.':r.status==='Pending'?'Awaiting registration review.':'Waiting for the coordinator to request class permission.'}</p>`}`;
}
function myEvents(){
  const items=events().filter(e=>e.people[user]);
  return `<h1>My events</h1>${items.length?items.map(e=>`<div class="panel">${title(e.title,btn('detail:'+e.id,'View details','outline'))}${meta('cal',date(e.start))}${statusBlock(e,e.people[user])}</div>`).join(''):empty('No registrations yet','Register for an event to track your permission, presence and OD here.')+btn('go:discover','Explore events','primary')}`;
}
function detail(e){
  const status=eventAction(e),r=e.people[user],can=status==='Register now';
  show(e.title,`<div class="banner">${art.posters[e.art]}</div>
    <div class="actions">${tag(e.type)} ${tag(e.od?'OD eligible':'No OD')}${tag(e.manual?'Review required':'Instant acceptance')}</div>
    <p>${esc(e.description)}</p>${pair('When',date(e.start)+' · '+range(e))}${pair('Venue',esc(e.venue))}${pair('Registration closes',date(e.deadline)+' · '+time(e.deadline))}${pair('Places left',e.cap-count(e)+' of '+e.cap)}
    ${r?statusBlock(e,r):''}
    ${can?`<p class="muted">Register as ${esc(names[user])} · ${user} · CSE-E. Class permission is separate.</p>`:''}
    <div class="actions end">${savedButton(e)}${can?btn('register:'+e.id,'Confirm registration','primary'):tag(status)}
    ${active(r)&&r.role==='Participant'&&s.now<r.start&&e.state==='Open'?btn('withdraw:'+e.id,'Cancel registration','outline danger'):''}</div>`);
}
function dayBar(){
  return `<div class="days">${ib('day:-1','left','Previous day','outline')}<input type="date" aria-label="Timetable day" id="viewday" value="${iso(viewDay*1440)}" min="${iso(0)}" max="${iso(364*1440)}">${ib('day:1','right','Next day','outline')}${btn('day:0','Today','outline')}</div>`;
}
function calendar(){
  const list=periods(s,viewDay);
  return `<div class="pagehead"><h1>Timetable</h1>${dayBar()}</div>${title('CSE-E · '+date(viewDay*1440))}
  <div class="panel">${list.length?list.map(p=>`<div class="line"><div><h3>${esc(p.subject)}</h3>${meta('clock',range(p))}</div><div>${p.cancel?tag('Cancelled'):esc(names[p.teacher]||'No teacher assigned')}</div>
  ${admin()?btn('period:'+p.id,'Edit','outline','edit'):s.now>=p.start&&s.now<p.end&&!p.cancel?tag('Now','green'):''}</div>`).join(''):empty('No classes scheduled','Choose another day.')}</div>`;
}
function classes(){
  const ps=periods(s,viewDay).filter(p=>p.teacher===user&&!p.cancel);
  return `<div class="pagehead"><h1>My classes</h1>${dayBar()}</div>${title('CSE-E · '+date(viewDay*1440))}
  ${ps.length?ps.map(p=>{
    const list=rows(s,p);
    return `<section class="panel">${title(p.subject+' · '+range(p),tag('List at '+time(p.end-10)))}
      ${list.length?list.map(({u,r,e,status,permit,credit})=>{
        const key=`${e.id}:${u}:${p.id}`;
        return `<div class="line flexwrap"><div class="grow"><h3>${esc(names[u])} <small>${u}</small></h3>${esc(e.title)} · ${r.role}<div class="muted">${range(r)} ${r.marks.length?' · '+r.marks.filter(m=>m.at<p.end).map(m=>m.kind+' '+time(m.at)).join(', '):''}</div></div>
        <div class="actions">${tag(status)}${permit?tag(permit):''}${credit?tag('OD '+credit):''}</div>
        <div class="actions">${!permit?btn('approve:'+key,'Approve','primary')+btn('deny:'+key,'Decline','outline'):permit==='Approved'&&!credit&&s.now>=p.end?(['Verified','Partial'].includes(status)?btn('grant:'+key,'Grant OD','primary'):'')+btn('reject:'+key,'Deny OD','outline'):permit==='Approved'&&!credit?tag('OD after '+time(p.end)):''}</div></div>`;
      }).join(''):'<p class="muted">No event permissions for this class.</p>'}</section>`;
  }).join(''):empty('No assigned classes','Choose another date or switch teacher accounts.')}`;
}
function historyPage(){return `<h1>Activity log</h1><div class="panel">${s.audit.length?s.audit.map(x=>`<div class="line"><strong>${esc(x.log)}</strong><span class="muted">${esc(names[x.by])} · ${date(x.at)} ${time(x.at)}</span></div>`).join(''):empty('No changes yet','Coordinator handovers, attendance changes and decisions will appear here.')}</div>`}
function createButton(){return btn('create','Create event','primary','plus')}
function adminPage(){
  return `<div class="pagehead"><h1>Coordinators</h1>${createButton()}</div>
  <p>Assign a teacher to each event. Changing the coordinator keeps all registrations and attendance.</p>
  <section class="panel">${events().map(e=>`<div class="line"><div class="grow"><h3>${esc(e.title)}</h3>${meta('cal',date(e.start))}</div><strong>${esc(names[e.owner]||'Unassigned')}</strong>${btn('assign:'+e.id,'Change','outline','switch')}</div>`).join('')}</section>`;
}
function roster(){
  const items=managed();
  const e=items.find(v=>v.id===selected)||items[0];selected=e.id;
  const readonly=isStudent(),canEdit=!readonly&&e.state==='Open';
  const list=Object.entries(e.people).filter(([,r])=>r.status!=='Withdrawn');
  return `<div class="pagehead"><h1>${readonly?'Team view':'Coordinator'}</h1>${readonly?tag('Read only'):createButton()}</div>
    <div class="actions wrap"><select aria-label="Managed event" id="manage">${items.map(x=>opt(x.id,x.title,x.id===e.id?x.id:null)).join('')}</select>
    ${canEdit?btn('team:'+e.id,'Add team member','outline','plus')+(s.now<e.start?btn('move:'+e.id,'Reschedule','outline','cal'):'')+btn('eventmenu:'+e.id,s.now<e.end?'Cancel event':'Finalise','outline'):''}</div>
    <section class="panel">${title(e.title,tag(e.state))}
    <div class="details">${meta('cal',date(e.start))}${meta('clock',range(e))}${meta('pin',e.venue)}</div>
    <div class="summary">${[['Participants',count(e)+' / '+e.cap],['Organisers',list.filter(([,r])=>r.role!=='Participant').length],['Checked in',list.filter(([,r])=>inside(r)).length],['Pending review',list.filter(([,r])=>r.status==='Pending').length]].map(([x,n])=>`<div><b>${n}</b>${x}</div>`).join('')}</div>
    ${list.length?list.map(([u,r])=>{
      const key=e.id+':'+u,opened=s.now>=r.start&&s.now<r.end,attended=inside(r);
      return `<div class="line flexwrap"><div class="grow"><h3>${esc(names[u])} <small>${u}</small></h3><div>${r.role} · ${range(r)}</div>
      ${r.marks.length?`<small>${r.marks.map(m=>m.kind+' '+time(m.at)).join(' · ')}</small>`:''}</div>
      <div class="actions">${tag(r.status)}${r.authorised?tag('Requested'):''}${attended?tag('Present'):r.marks.length?tag('Left'):''}</div>
      ${canEdit?`<div class="actions">${r.status==='Pending'?btn('accept:'+key,'Accept','primary')+btn('decline:'+key,'Decline','outline'):r.status==='Accepted'?[
        e.od&&!r.authorised&&s.now<r.end?btn('authorise:'+key,'Request OD','outline'):'',
        opened?attended?btn('check:'+key,'Recheck','primary')+btn('out:'+key,'Check out','outline'):btn('in:'+key,'Check in','primary'):'',
        r.marks.length?btn('undo:'+key,'Correct','outline'):''].join(''):''}</div>`:''}</div>`;
    }).join(''):empty('No registrations yet','Students can now discover this event.')}</section>
    ${canEdit?'<p class="muted">Check-in opens at the start of each duty. Use the demo clock to advance time. Recheck presence for every new period.</p>':''}`;
}


function visibleNotice(n){
  return n.to===user&&(!n.pid||periods(s,day(+n.pid.slice(1))).some(p=>p.id===n.pid&&p.teacher===user&&!p.cancel));
}
function notices(list){
  return list.length?list.map(n=>`<div class="message"><div class="line"><div><h3>${esc(n.title)}</h3><small>${date(n.at)} · ${time(n.at)}${n.mail?' · '+esc(names[n.to]):''}</small></div>${n.mail?tag('Preview'):''}</div><p>${esc(n.body)}</p>
    ${n.mail&&inbox()?`<a class="button outline" href="mailto:${encodeURIComponent(inbox()).replace('%40','@')}?subject=${encodeURIComponent('[INTENDFLASH test] '+n.title)}&amp;body=${encodeURIComponent(n.body)}">${icon('mail',16)}Open email draft</a>`:''}</div>`).join(''):empty('No messages yet','Advance the demo clock or complete an event action to see updates.');
}
function mail(){
  const list=s.notices.filter(n=>n.mail&&(admin()||visibleNotice(n)));
  return `<h1>Test outbox</h1><div class="panel">${title('Outlook previews',tag(window.DEMO?.live?'Test sending enabled':'Simulation'))}
  ${pair('Test recipient',esc(inbox()||'No test address set'))}
  <p class="muted">${window.DEMO?.live?'New notices go only to the configured test inbox. Check the local server log for delivery status.':'These are previews. Open a draft in your email app to review and send it yourself. No automatic email leaves this demo.'}</p>
  ${!window.DEMO?.inbox?btn('recipient','Set test inbox','outline','mail'):''}</div>
  <div class="panel">${notices(list)}</div>`;
}
function login(tab){
  loginType=tab;
  const accounts=tab==='Student'?Object.keys(students):[...teachers,ADMIN];
  show('Switch account',`<div class="tabs">${['Student','Teacher'].map(t=>btn('tab:'+t,t+' login',tab===t?'dark':'plain')).join('')}</div>
    <p class="muted">Choose a demo account. All profiles share this browser’s sample data.</p>
    ${accounts.map(u=>{
      const extra=events().some(e=>canSeeRoster(e,u,s.now))?(students[u]?' · Read-only team':' · Coordinator'):'';
      return `<button class="account" data-do="account:${u}">${avatar(u)}<span><b>${esc(names[u])}</b><small>${students[u]?u:role(u)}${extra}</small></span>${u===user?tag('Current','green'):icon('right')}</button>`;
    }).join('')}`);
}
const input=(label,name,value='',type='text',extra='required')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const select=(label,name,options)=>`<label>${label}<select name="${name}">${options}</select></label>`;
const teacherOpts=t=>teachers.map(k=>opt(k,names[k],t)).join('');
function form(h,action,fields,submit,wide=false){
  show(h,`<form data-action="${esc(action)}">${fields}<p class="error" role="alert"></p><div class="actions end">${btn('dismiss','Back','outline')}<button type="submit" class="primary">${esc(submit)}</button></div></form>`,wide);
}
function demoClock(){
  const p=periods(s,day(s.now)),times=new Set([s.now+10]);
  for(const x of p.filter(x=>x.teacher&&!x.cancel)){times.add(x.start);times.add(x.end-10);times.add(x.end)}
  for(const e of upcoming())times.add(e.start);
  const next=[...times].sort((a,b)=>a-b).filter(t=>t>s.now).slice(0,7);
  form('Demo clock','clock',`<p>${date(s.now)} · <b>${time(s.now)} IST</b></p>
    <p>Jump ahead to trigger class notices and attendance lists. The clock stays paused between steps.</p>
    <div class="quick">${next.map(t=>btn('jump:'+t,(day(t)!==day(s.now)?date(t)+' · ':'')+time(t)+(p.some(x=>x.end-10===t)?' · List':''),'outline')).join('')}</div>
    <div class="cols">${input('Date','date',iso(s.now+10),'date',`min="${iso(s.now)}" required`)}${input('Time','time',hhmm(s.now+10),'time')}</div>
    ${btn('reset','Reset demo data','link danger','reset')}`,'Advance time');
}
function guide(){
  show('Try the Monday demo',`<ol class="guide"><li><b>Student</b><p>Register for CodeSprint ’26 as Saif. Use Switch account to try each role.</p></li><li><b>Teacher login · Dr Asha Rao</b><p>Open Coordinator, request OD for Saif, then approve the COA request in My classes. Dr Kiran Das handles DBMS.</p></li><li><b>Simulate the event</b><p>As Dr Asha Rao, move the clock to 9:10 AM. Check in Saif in Coordinator. At 10:00 AM, open Test outbox to see the list.</p></li><li><b>Grant attendance</b><p>At 10:10 AM, decide OD for COA. Recheck participation for DBMS. The next list appears at 11:00 AM.</p></li><li><b>Try a handover</b><p>Under Teacher login, choose Campus Admin to change the coordinator. Mira’s student login shows the read-only roster.</p></li></ol>
    <p class="muted">Demo accounts. Changes stay in ${shared?'your local server':'this browser'}. ${window.DEMO?.live?'Live test delivery is on.':'Email delivery is simulated.'} Reset the demo to start again.</p>
    <div class="actions">${btn('login','Switch account','primary')}${btn('reset','Reset demo','outline','reset')}</div>`);
}
function publish(){
  const start=(day(s.now)+1)*1440+550;
  form('Create event','create',`
    ${input('Event name','title','','text','maxlength="60" required')}
    <div class="cols">${select('Category','type',types.slice(1).map(t=>opt(t,t)).join(''))}${input('Capacity','cap',40,'number','min="1" max="5000" required')}</div>
    ${input('Venue','venue','','text','required maxlength="60"')}
    ${input('Event date','date',iso(start),'date',`required min="${iso(s.now)}" max="${iso(364*1440)}"`)}
    <div class="cols">${input('Start','start',hhmm(start),'time')}${input('End','end',hhmm(start+120),'time')}</div>
    ${input('Registration deadline','deadline',iso(start)+'T'+hhmm(start),'datetime-local')}
    ${admin()?select('Coordinator','teacher',teacherOpts('t1')):''}
    ${input('Short description','description','','text','maxlength="300"')}
    <label class="toggle"><input type="checkbox" name="manual">Review registrations manually</label>
    <label class="toggle"><input type="checkbox" name="od" checked>Allow on-duty requests</label>`,'Publish event');
}
function team(e){
  const options=Object.keys(students).filter(k=>!active(e.people[k]));
  if(!options.length)return show('Add team member','All demo students are already on this roster.');
  form('Add team member','team:'+e.id,`
    ${select('Roll number · CSE-E','roll',options.map(u=>opt(u,u+' · '+names[u])).join(''))}
    ${select('Event role','role',opt('Volunteer','Volunteer')+opt('Student coordinator','Student coordinator · read only'))}
    <p>Duty hours · ${date(e.start)}</p><div class="cols">${input('Start','start',hhmm(e.start),'time')}${input('End','end',hhmm(e.end),'time')}</div>`,'Add to event');
}
function action(key){
  const [act,id,u,pid]=key.split(':'),e=s.events[id];
  switch(act){
    case 'dismiss':closeModal();break;
    case 'go':navigate(id);break;
    case 'menu':menu=!menu;render();break;
    case 'login':login(isStudent()?'Student':'Teacher');break;
    case 'tab':login(id);break;
    case 'account':user=id;sessionStorage.setItem('account',id);selected='';navigate(initialPage());say('Signed in as '+names[user]);break;
    case 'clock':demoClock();break;
    case 'guide':guide();break;
    case 'reset':form('Reset the demo?','reset','<p>Restore the original events, sample accounts and Monday’s 8:50 AM clock. This clears changes in this browser.</p>','Reset demo');break;
    case 'jump':change({action:'advance',until:+id},'Demo clock advanced');break;
    case 'notifications':
      localStorage.setItem('read-'+user,s.notices.filter(n=>n.to===user).length);
      render();show('Notifications',notices(s.notices.filter(visibleNotice)));break;
    case 'recipient':form('Test inbox','recipient',input('Outlook email','email',inbox(),'email','required pattern="[a-zA-Z0-9._+]+@[a-zA-Z0-9.]+"'),'Save');break;
    case 'filter':type=id;render();break;
    case 'save':change({action:'save',id},s.saved[user]?.[id]?'Removed from saved':'Event saved');break;
    case 'detail':detail(e);break;
    case 'register':change({action:'register',id},e.manual?'Registration pending review':'Registered · Check My events for updates');break;
    case 'withdraw':form('Cancel registration?','withdraw:'+id,`<p>Release your place at ${esc(e.title)} and withdraw the permission request.</p>`,'Cancel registration');break;
    case 'day':viewDay=id==='0'?day(s.now):Math.max(0,Math.min(364,viewDay+Number(id)));render();break;
    case 'period':{
      const p=periods(s,viewDay).find(x=>x.id===id);
      form(p.subject+' · '+date(p.start),'period:'+id,select('Teacher','teacher',teacherOpts(p.teacher))+`<label class="toggle"><input type="checkbox" name="cancel" ${p.cancel?'checked':''}>Cancel this period</label><p class="muted">Only this date changes. A substitute reviews permissions again.</p>`,'Save period');break;
    }
    case 'assign':form('Change coordinator','assign:'+id,`<p>${esc(e.title)} · ${esc(names[e.owner]||'Unassigned')}</p>${select('New coordinator','teacher',teacherOpts(e.owner)+opt('','Remove assignment',e.owner))}<p>Access changes immediately. Existing event records stay in place.</p>`,'Save assignment');break;
    case 'create':publish();break;
    case 'team':team(e);break;
    case 'move':
      form('Reschedule event','move:'+id,`<p>New hours require fresh permissions. Registration stays in place. Team shifts move by the same amount as the start time.</p>
        ${input('Event date','date',iso(e.start),'date')}
        <div class="cols">${input('Start','start',hhmm(e.start),'time')}${input('End','end',hhmm(e.end),'time')}</div>
        ${input('Registration deadline','deadline',iso(e.deadline)+'T'+hhmm(e.deadline),'datetime-local')}`,'Update event');break;
    case 'eventmenu':{
      const end=Math.max(e.end,...Object.values(e.people).map(x=>x.end));
      if(s.now>=end)form('Finalise attendance','close:'+id,'<p>Close the roster and end read-only access. Teachers can still review OD.</p>','Finalise event');
      else if(s.now<e.end)form('Cancel event?','cancel:'+id,'<p>Cancel this event and notify the affected students and teachers. This stops all future class alerts for the event.</p>','Cancel event');
      else show('Duty hours still active',`Finalise this event after ${time(end)}.`);break;
    }
    case 'authorise':change({action:'authorise',id,u},'Permission requested for matching classes');break;
    case 'accept':case 'decline':change({action:'review',id,u,value:act==='accept'?'Accepted':'Declined'},'Registration updated');break;
    case 'in':case 'out':case 'check':change({action:'mark',kind:{in:'In',out:'Out',check:'Check'}[act],id,u},'Attendance recorded');break;
    case 'approve':case 'deny':change({action:'permit',id,u,pid,value:act==='approve'?'Approved':'Declined'},'Permission updated');break;
    case 'grant':case 'reject':{
      const p=match(s,e,e.people[u]).find(x=>x.id===pid);
      if(act==='grant'&&presence(e.people[u],p,s.now)==='Partial')form('Review partial attendance',key,input('Reason for granting OD','reason'),'Grant OD');
      else change({action:'credit',id,u,pid,value:act==='grant'?'Granted':'Denied'},'OD decision recorded');break;
    }
    case 'undo':form('Correct last mark',key,`<p>Remove the latest mark for ${esc(names[u])}. The change will be logged.</p>${input('Reason','reason')}`,'Remove last mark');break;
  }
}
document.addEventListener('click',event=>{
  const clicked=event.target.closest('[data-do]');
  if(clicked)action(clicked.dataset.do);
  if(event.target===modal){
    const bounds=modal.getBoundingClientRect();
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)closeModal();
  }
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&menu&&!modal.open){menu=false;render()}});
document.addEventListener('input',ev=>{
  if(ev.target.id==='search'){
    query=ev.target.value;$('#feature').hidden=!!query||type!=='All';
    $('#listing').textContent=query?'Search results':'Upcoming events';$('#results').innerHTML=cards(filtered());
  }
});
document.addEventListener('change',ev=>{
  const t=ev.target;
  if(t.id==='manage'){selected=t.value;render()}
  if(t.id==='viewday'&&t.value&&t.validity.valid){viewDay=day(parse(t.value));render()}
  if(t.name==='date'&&(t.form?.dataset.action==='create'||t.form?.dataset.action.startsWith('move:'))&&t.value)t.form.elements.deadline.value=t.value+'T'+t.form.elements.start.value;
});
document.addEventListener('submit',ev=>{
  ev.preventDefault();
  const [act,id,u,pid]=ev.target.dataset.action.split(':'),v=Object.fromEntries(new FormData(ev.target)),e=s.events[id];
  switch(act){
    case 'clock':change({action:'advance',until:parse(v.date,v.time)},'Demo clock advanced');break;
    case 'reset':{
      change({action:'reset'},'Monday demo restored',()=>{
      Object.keys(names).forEach(k=>localStorage.removeItem('read-'+k));
      user=personal;sessionStorage.setItem('account',user);selected='';navigate('discover');});break;
    }
    case 'recipient':if(!window.DEMO?.inbox){localStorage.setItem('demo-inbox',v.email);closeModal();render()}break;
    case 'assign':change({action:'assign',id,teacher:v.teacher},'Coordinator saved');break;
    case 'period':change({action:'period',day:viewDay,pid:id,teacher:v.teacher,cancel:!!v.cancel},'Timetable updated');break;
    case 'move':change({action:'reschedule',id,start:parse(v.date,v.start),end:parse(v.date,v.end),deadline:parse(...v.deadline.split('T'))},'Schedule updated');break;
    case 'team':change({action:'team',id,u:v.roll,role:v.role,start:parse(iso(e.start),v.start),end:parse(iso(e.start),v.end)},'Team member added');break;
    case 'create':{
      let start=parse(v.date,v.start),end=parse(v.date,v.end);
      change({action:'create',data:{...v,start,end,owner:v.teacher,deadline:parse(...v.deadline.split('T')),manual:!!v.manual,od:!!v.od,cap:+v.cap}},'Event published',()=>{selected='e'+s.serial;render()});break;
    }
    case 'undo':change({action:act,id,u,reason:v.reason},'Correction logged');break;
    case 'grant':change({action:'credit',id,u,pid,value:'Granted',reason:v.reason},'OD granted');break;
    case 'withdraw':case 'close':case 'cancel':change({action:act,id},'Updated');break;
  }
});
render();


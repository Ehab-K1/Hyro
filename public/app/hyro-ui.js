/* Hyro interface (V1 design, served by Hyro V2). No personal data or prompts live in this file. */
{

/* ---------- basics ---------- */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=u=>/^https:\/\//i.test(String(u||''))?String(u):'';
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const addDays=(iso,n)=>{const [y,m,d]=iso.split('-').map(Number);const t=new Date(y,m-1,d+n);return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())};
const dayDiff=(a,b)=>{const p=s=>{const [y,m,d]=String(s).slice(0,10).split('-').map(Number);return new Date(y,m-1,d)};return Math.round((p(b)-p(a))/864e5)};
const nowISO=()=>new Date().toISOString();
const longDate=()=>new Date().toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
const ago=iso=>{if(!iso)return'';const s=(Date.now()-new Date(iso))/1e3;if(s<60)return'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';const d=Math.floor(s/86400);return d<30?d+'d ago':new Date(iso).toLocaleDateString('en-CA',{month:'short',day:'numeric'})};
const fmtDate=s=>{if(!s)return'';const [y,m,d]=String(s).slice(0,10).split('-').map(Number);if(!y)return String(s);return new Date(y,m-1,d).toLocaleDateString('en-CA',{month:'short',day:'numeric'})};
const money=n=>n?'$'+(n>=1000?Math.round(n/100)/10+'K':n):'';
const uid=()=>crypto.randomUUID();
const slug=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
let toastT;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),3400)};
const copy=async(text,msg)=>{try{await navigator.clipboard.writeText(text);toast(msg||'Copied')}catch(e){openModal(`<h2>Copy this</h2><p class="muted">Your browser blocked the clipboard. Select and copy:</p><textarea class="inp" style="min-height:160px" readonly>${esc(text)}</textarea><div class="cta"><button class="btn" data-act="mclose">Done</button></div>`)}};

const I={
home:'<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
radar:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6-6"/>',
pipe:'<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
net:'<circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 20c.8-3.4 2.6-5 5-5s4.2 1.6 5 5M12 20c.8-3.4 2.6-5 5-5s4.2 1.6 5 5"/>',
talk:'<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8"/>',
chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
bolt:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',check:'<path d="m4 12 5 5L20 6"/>',send:'<path d="M3 11 21 3l-8 18-2-8z"/>',
doc:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
alert:'<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4-6.5 8-6.5s7 2 8 6.5"/>',
form:'<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"/>',
arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
target:'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/><circle cx="12" cy="12" r="3"/>',
ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
down:'<path d="M12 4v12M6 11l6 6 6-6M4 20h16"/>',img:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>'};
const ico=(k,cls='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="${cls}" aria-hidden="true">${I[k]||''}</svg>`;

const STAGES=[['discovered','Discovered'],['evaluated','Evaluated'],['preparing','Preparing'],['review','Ready for review'],['ready','Ready to submit'],['submitted','Submitted'],['verify','Verification required'],['screening','Recruiter screening'],['interviewing','Interviewing'],['final','Final round'],['offer','Offer'],['accepted','Accepted'],['rejected','Rejected'],['noreply','No response'],['withdrawn','Withdrawn'],['archived','Archived']];
const STAGE=Object.fromEntries(STAGES);
const RADAR=['discovered','evaluated'],PREP=['preparing','review','ready'],SENT=['submitted','verify','screening','interviewing','final','offer','accepted'],RESP=['screening','interviewing','final','offer','accepted'],INTV=['screening','interviewing','final'],CLOSED=['rejected','noreply','withdrawn','archived'];
const BOARD=[['Preparing',['preparing']],['Ready for review',['review']],['Ready to submit',['ready']],['Submitted',['submitted','verify']],['Screening',['screening']],['Interviewing',['interviewing','final']],['Offer',['offer','accepted']],['Closed',CLOSED]];
const WEIGHTS={skills:25,experience:20,comp:15,direction:10,fresh:10,education:10,location:5,referral:5};
const WLABEL={skills:'Demonstrated skills',experience:'Relevant experience',comp:'Compensation',direction:'Career direction',fresh:'Posting freshness',education:'Education',location:'Location and flexibility',referral:'Referral potential'};
const FAMILY={sdr:'Sales development',ae:'Account executive',cs:'Onboarding and success',analyst:'Business analysis',pm:'Project coordination',product:'Product',solutions:'Solutions and sales engineering',ecom:'E-commerce and operations',other:'Other'};
const CSTAT=['To send','Next batch','Request sent','Connected','Messaged','Replied','Referral asked','Referred','Not now','No reply'];

/* ---------- state ---------- */
const S={profile:null,settings:null,jobs:new Map(),contacts:new Map(),activity:[],feedback:[],runs:[],reviews:[],approvals:[],meta:{},ready:false,err:'',view:'home',sel:null,tab:'overview',pipe:matchMedia('(max-width: 700px)').matches?'list':'board',q:'',run:{},runAt:{},img:{},usage:{}};
let db=null,installPrompt=null;
const api=(p,b,m)=>window.hyroApi(p,b,m);
const prefs=()=>S.profile?.prefs||{};
const floor=()=>Number(prefs().floorOTE||0);
const kfmt=n=>n?'$'+Math.round(n/1000)+'K':'';
const target=()=>Number(prefs().targetOTE||0);
const jobs=()=>[...S.jobs.values()].filter(j=>!j.demo);
const scoreOf=j=>j.score&&typeof j.score.total==='number'?j.score.total:(j.fit10?j.fit10*10:null);
const sclass=s=>s==null?'':s>=90?'s90':s>=80?'s80':s>=70?'s70':'';
const mission=()=>{const st=S.settings?.missionStart||today();return Math.max(1,dayDiff(st,today())+1)};
const snoozed=j=>j.snoozedUntil&&j.snoozedUntil>today();
function priority(j){let p=(scoreOf(j)??60);if(j.meetsFloor==='yes')p+=8;if(j.meetsFloor==='no')p-=25;if(j.eligibility?.status==='blocked')p-=60;if(j.postedAt){const a=dayDiff(j.postedAt,today());p+=a<=1?10:a<=3?6:a<=7?2:a>21?-6:0}if(j.stage==='ready')p+=4;return p}
const queue=()=>jobs().filter(j=>(j.stage==='ready'||j.stage==='review')&&!snoozed(j)).sort((a,b)=>priority(b)-priority(a));
const usage=k=>{S.usage[k]=(S.usage[k]||0)+1};

/* ---------- data ---------- */
async function saveJob(id,patch,note){
  if(!db){toast('Not connected to your data');return false}
  const j=S.jobs.get(id);const data={...patch,updatedAt:nowISO()};if(note)data._note=note;
  try{await db.doc('jobs/'+id).update(data);const {_note,...keep}=data;
    S.jobs.set(id,{...(j||{id}),...keep,timeline:note?[...(j?.timeline||[]),{at:nowISO(),text:note}]:(j?.timeline||[])});return true}
  catch(e){toast('Could not save: '+(e?.message||e));return false}
}
async function saveContact(id,patch){if(!db)return;const c=S.contacts.get(id);if(!c)return;const data={...patch,updatedAt:nowISO()};
  try{await db.doc('contacts/'+id).update(data);const {_event,...keep}=data;S.contacts.set(id,{...c,...keep,history:_event?[...(c.history||[]),{at:nowISO(),..._event}]:c.history})}catch(e){toast('Could not save that: '+(e?.message||e))}}
async function log(text,kind='you',jobId){if(!db)return;try{await db.doc('activity/'+uid()).set({at:nowISO(),text,kind,jobId:jobId||null})}catch(e){}}
async function saveProfile(patch){try{await db.doc('profile/main').update(patch);S.profile={...S.profile,...patch}}catch(e){toast('Could not save profile: '+(e?.message||e))}}
async function saveSettings(patch){try{if(S.settings)await db.doc('settings/main').update(patch);else await db.doc('settings/main').set(patch);S.settings={...(S.settings||{}),...patch}}catch(e){toast('Could not save settings')}}
async function flushUsage(){if(!Object.keys(S.usage).length)return;const add=S.usage;S.usage={};try{await api('usage',{counts:add})}catch(e){}}

let rt;const schedule=()=>{clearTimeout(rt);rt=setTimeout(render,40)};
const arrivals=new Set();

// Keep confirmed stages independent of optimistic edits and metadata polling.
// A first snapshot (including a restored search) never earns a celebration.
const confirmedStages=new Map();
const milestoneCopy={review:'Ready for your review',interviewing:'Interview secured',offer:'Offer received'};
// Keep background updates available to screen readers without covering the page.
function showMoment(job){
  const node=$('#hyroMoment');
  if(node)node.textContent=milestoneCopy[job.stage]+' · '+job.company;
}
function updateStages(jobs){
  const moments=[];
  for(const job of jobs){
    const old=confirmedStages.get(job.id);
    confirmedStages.set(job.id,job.stage);
    if(!old||old===job.stage||!Object.hasOwn(milestoneCopy,job.stage))continue;
    if(job.stage==='interviewing'&&['final','offer','accepted'].includes(old))continue;
    if(job.stage==='offer'&&old==='accepted')continue;
    moments.push(job);
  }
  // A batch of updates should produce one notice, prioritizing the furthest step.
  const order=['review','interviewing','offer'];
  if(moments.length)showMoment(moments.sort((a,b)=>order.indexOf(b.stage)-order.indexOf(a.stage))[0]);
}
// Keep the launch layer outside the live view so a fast snapshot cannot
// interrupt the entrance. Slow loads reveal the page from the far end of the rail.
function beginLaunch(){
  const box=$('.hyro-opening'), target=$('.side .hyro-word');
  if(!box||!target)return;
  const mark=target.cloneNode(true);
  box.replaceChildren(mark);
  box.insertAdjacentHTML('beforeend','<div class="hyro-rail" aria-hidden="true"></div><span>Opening your job queue…</span>');
  document.body.append(box);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let closing=false;
  function remove(){
    box.remove();
    target.style.removeProperty('opacity');
    document.removeEventListener('keydown',remove,true);
    reduce.removeEventListener('change',remove);
    clearTimeout(safety);
  }
  const safety=setTimeout(remove,10500);
  document.addEventListener('keydown',remove,true);
  reduce.addEventListener('change',remove);
  async function settle(){
    const dot=mark.querySelector('.hyro-dot');
    const effects=dot.getAnimations();
    const scan=effects.find(effect=>effect.animationName==='hyroScan');
    const sweeping=scan&&scan.effect.getComputedTiming().progress!=null;
    if(!sweeping)scan?.cancel();
    await Promise.allSettled(effects.filter(effect=>sweeping||effect!==scan).map(effect=>effect.finished));
    if(!box.isConnected)return;
    if(sweeping){
      // Continue from the actual dot centre, even after a resize. The same
      // circle covers the furthest corner before revealing the rendered view.
      const rect=dot.querySelector('circle').getBoundingClientRect();
      const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
      const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
      const disc=document.createElement('div');
      disc.className='hyro-wipe';
      box.append(disc);
      await disc.animate([
        {clipPath:`circle(${rect.width/2}px at ${x}px ${y}px)`},
        {clipPath:`circle(${radius+2}px at ${x}px ${y}px)`}
      ],{duration:530,easing:'cubic-bezier(.5,0,.23,1)',fill:'forwards'}).finished;
      if(!box.isConnected)return;
      box.classList.add('hyro-uncover');
      await disc.animate([{opacity:1},{opacity:0}],
        {duration:350,easing:'ease-out',fill:'forwards'}).finished;
      return;
    }
    const from=mark.getBoundingClientRect(),to=target.getBoundingClientRect();
    if(!from.width||!to.width||to.bottom<=0)return;
    target.style.opacity='0';
    box.classList.add('hyro-settling');
    const dx=to.left-from.left,dy=to.top-from.top;
    await mark.animate([{transform:'none'},
      {transform:`translate(${dx}px,${dy}px) scale(${to.width/from.width})`}],
      {duration:610,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'}).finished;
  }
  return failed=>{
    if(failed||reduce.matches||!mark.animate||!mark.getAnimations||document.hidden){remove();return}
    if(closing||!box.isConnected)return;
    closing=true;
    settle().catch(()=>{}).finally(remove);
  };
}
let finishLaunch;
function listen(){
  const doc=(p,f)=>db.doc(p).onSnapshot(s=>{f(s.exists?s.data():null);S.loaded[p]=1;check();schedule()},e=>{S.err=e?.message||String(e);schedule()});
  const col=(p,f)=>db.collection(p).onSnapshot(q=>{f(q.docs.map(d=>({...d.data(),id:d.data().id||d.id})));S.loaded[p]=1;check();schedule()},e=>{S.err=e?.message||String(e);schedule()});
  S.loaded={};
  doc('profile/main',d=>S.profile=d);doc('settings/main',d=>S.settings=d);
  doc('meta/main',d=>{S.meta=d||{}});
  col('jobs',a=>{
    updateStages(a);
    if(S.ready)for(const j of a)if(!S.jobs.has(j.id)&&RADAR.includes(j.stage))arrivals.add(j.id);
    S.jobs=new Map(a.map(x=>[x.id,x]));
    // runtime emits metadata before jobs. Read the current job before drawing its progress.
    const active=S.meta.active||{};
    for(const id of Object.keys(S.run)){
      const job=S.jobs.get(id);
      if(!active[id]&&!job?.progress?.running&&
          (job?.progress?.error||job?.progress?.done?.includes('queue')||Date.now()-(S.runAt[id]||0)>6000))delete S.run[id];
    }
    for(const id of Object.keys(active))S.run[id]=S.jobs.get(id)?.progress?.running||'queued';
    for(const id of confirmedStages.keys())if(!S.jobs.has(id))confirmedStages.delete(id);
  });col('contacts',a=>{S.contacts=new Map(a.map(x=>[x.id,x]))});
  col('activity',a=>{S.activity=a.sort((x,y)=>String(y.at).localeCompare(String(x.at))).slice(0,80)});
  col('feedback',a=>{S.feedback=a.sort((x,y)=>String(y.at).localeCompare(String(x.at)))});
  col('runs',a=>{S.runs=a.sort((x,y)=>String(y.at).localeCompare(String(x.at)))});
  col('reviews',a=>{S.reviews=a.sort((x,y)=>String(y.at).localeCompare(String(x.at)))});
  col('approvals',a=>{S.approvals=a});
}
function check(){if(['profile/main','settings/main','jobs','contacts','activity'].every(k=>S.loaded[k]))S.ready=true}

/* ---------- navigation ---------- */
const VIEWS=[['home','Home','home','h'],['radar','Radar','radar','r'],['pipeline','Pipeline','pipe','p'],['network','Network','net','n'],['interviews','Interviews','talk','i'],['insights','Insights','chart','s']];
function go(v){if(S.view===v)return;S.view=v;try{history.replaceState(null,'','#'+v)}catch(e){}render();window.scrollTo(0,0);usage('view_'+v)}
function renderNav(){
  $('#nav').innerHTML=VIEWS.map(([k,l,ic,key])=>`<button class="nav" data-go="${k}" title="G ${key.toUpperCase()}" ${S.view===k?'aria-current="page"':''}>${ico(ic)}${l}</button>`).join('');
  $('#mob').innerHTML=VIEWS.map(([k,l,ic])=>`<button data-go="${k}" ${S.view===k?'aria-current="page"':''}>${ico(ic)}${l}</button>`).join('');
  const st=S.settings||{};
  const initials=(S.profile?.fullName||S.profile?.name||'').trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase();
  $('#pilot').innerHTML=`<button class="account" data-act="settings" aria-label="Settings and health" title="Settings and health">${esc(initials)||ico('user')}</button>`;
}

/* A day marker records elapsed time. Application counts only change with job state. */
function routeMap(day){
  const position=Math.min(29,Math.max(0,day-1))/29;
  return `<svg class="routeMap" viewBox="0 0 380 165" aria-hidden="true">
    <path d="M0 151Q78 35 179 107T380 50V165H0" fill="var(--hill)"/>
    <path d="M0 158Q111 150 202 81T380 64V165H0" fill="var(--ridge)"/>
    <path d="M0 157Q69 100 125 126T261 138T380 98V165H0" fill="var(--slope)"/>
    <g fill="none" stroke-linecap="round">
      <path d="M34 154Q127 133 117 111C107 84 231 112 233 77S328 59 328 35" stroke="var(--bg)" stroke-width="10"/>
      <path d="M34 154Q127 133 117 111C107 84 231 112 233 77S328 59 328 35" stroke="var(--acc)" stroke-width="2" stroke-dasharray="2 6"/>
      <path class="trail" d="M34 154Q127 133 117 111C107 84 231 112 233 77S328 59 328 35" stroke="var(--acc)" stroke-width="4" pathLength="1" stroke-dasharray="${position} 1"/>
    </g>
    <path d="M328 35V6" stroke="var(--ink)" stroke-width="2"/><path d="M329 6v16l24-8z" fill="var(--marker)"/>
    <circle r="8" stroke="var(--bg)" stroke-width="4" fill="var(--marker)"/>
  </svg>`;
}
function companyMark(name){
  return `<i class="companyMark" aria-hidden="true">${esc(Array.from(name||'?')[0].toUpperCase())}</i>`;
}
function compose(){
  if(S.view!=='home')go('home');
  const field=$('#qa');
  if(!field)return;
  field.closest('details').open=true;
  field.focus();
}

/* ---------- shared pieces ---------- */
const G=window.hyroGlance;
/* Screens redraw when data refreshes. Sections someone opened stay open. */
const foldKey=d=>d.querySelector('summary')?.textContent.replace(/\d+/g,'').trim();
const openFolds=el=>new Set([...el.querySelectorAll('details[open]')].map(foldKey));
const reopen=(el,keys)=>{if(keys.size)for(const d of el.querySelectorAll('details'))if(keys.has(foldKey(d)))d.open=true};
/* First points in view, the rest one tap away. */
function notesHtml(text,show=3){const n=G.notes(text);if(n.points.length===show+1)show++;if(!n.points.length&&!n.links.length)return'';const li=a=>a.map(p=>`<li>${esc(p)}</li>`).join(''),more=n.points.slice(show);
  return `${n.points.length?`<ul class="points">${li(n.points.slice(0,show))}</ul>`:''}${more.length?`<details class="more"><summary>${more.length} more</summary><ul class="points">${li(more)}</ul></details>`:''}${n.links.length?`<p class="links">${n.links.map(l=>`<a href="${esc(safe(l.url))}" target="_blank" rel="noopener">${esc(l.label)}${ico('ext')}</a>`).join('')}</p>`:''}`}
function payTag(j){const m=j.meetsFloor;return m==='yes'?`<span class="tag ok">${floor()?'Clears '+kfmt(floor()):'Meets your pay floor'}</span>`:m==='no'?`<span class="tag bad">Below floor</span>`:`<span class="tag warn">Pay: check</span>`}
function jobCard(j,extra=''){const s=scoreOf(j);
  return `<div class="job" data-open="${esc(j.id)}" tabindex="0"><div class="score ${sclass(s)}">${s??'–'}<small>${s==null?'unscored':'score'}</small></div>
  <div><div class="co">${esc(j.company)}</div><div class="ti">${esc(j.title)}</div><div class="meta">${j.location?`<span>${esc(G.place(j.location))}</span>`:''}${j.pay?.text?`<span>${esc(G.pay(j.pay.text))}</span>`:''}${j.postedAt?`<span>${esc(fmtDate(j.postedAt))}</span>`:''}</div></div>
  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">${payTag(j)}${RADAR.includes(j.stage)?'':`<span class="tag">${esc(STAGE[j.stage]||j.stage)}</span>`}${extra}</div></div>`}
const empty=(t,b='')=>`<div class="empty"><p style="margin:0 0 4px;color:var(--ink);font-weight:600">${t}</p><p style="margin:0">${b}</p></div>`;

/* ---------- home ---------- */
function homeShell(){const h=new Date().getHours(),g=h<5?'Good evening':h<12?'Good morning':h<17?'Good afternoon':'Good evening';
  return `<section data-view="home"><div class="hello"><div><div class="eyebrow">${esc(new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}))}</div><h1>${g}, <span>${esc(S.profile?.name||'there')}.</span></h1><p id="sub" class="visuallyHidden"></p></div><button class="btn" data-act="focus">${ico('target')} Focus mode <span class="kbd" style="color:inherit;opacity:.7">F</span></button></div>
  <details class="composer"><summary>Paste a posting or search for a role</summary><div class="add"><textarea id="qa" rows="2" placeholder="Paste a job link, drop a screenshot or describe a role…" aria-label="Add a job"></textarea>
  <div class="bar"><div class="chips" id="qachips"><span class="faint small">Try:</span><button class="chip" data-fill="https://">Job link</button><button class="chip" data-fill="Find ${esc(((prefs().families||[])[0]||'new').toLowerCase())} roles${S.profile?.city?' in '+esc(S.profile.city):''} posted this week">Find roles</button></div>
  <span style="flex:1"></span><label class="btn ghost sm" tabindex="0" role="button" title="Attach a screenshot of a posting">${ico('img')}<span id="imgn">Screenshot</span><input type="file" id="qaimg" accept="image/*" multiple hidden></label><button class="btn pri" data-act="process" id="qago">Process <span class="kbd" style="color:#fff;border-color:rgb(255 255 255/.4)">⌘↵</span></button></div></div>
  </details><div id="dyn"></div></section>`}
function homeDyn(){
  const J=jobs(),q=queue(),sent=J.filter(j=>SENT.includes(j.stage)),resp=J.filter(j=>RESP.includes(j.stage)),offers=J.filter(j=>['offer','accepted'].includes(j.stage));
  const verify=J.filter(j=>j.stage==='verify'),fresh=J.filter(j=>RADAR.includes(j.stage)).sort((a,b)=>(scoreOf(b)??0)-(scoreOf(a)??0));
  const due=J.filter(j=>j.nextDate&&j.nextDate<=addDays(today(),2)&&!CLOSED.includes(j.stage)&&!PREP.includes(j.stage)).sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
  const mins=q.length*4+(nMoves().length?3:0)+(S.profile?.onboarding?.done?0:3)+verify.length*2+(S.approvals||[]).reduce((a,p)=>a+Math.ceil((p.est_seconds||60)/60),0);
  const ready=q.filter(j=>j.stage==='ready');
  const reviews=q.filter(j=>j.stage==='review');
  $('#sub').textContent=`${reviews.length} to review · ${ready.length} ready to submit · about ${mins} minutes`;
  const needs=[];
  (S.approvals||[]).slice(0,6).forEach(p=>needs.push([p.kind==='human_check'||p.kind==='missing_answer'?'w':'a',p.kind==='submit_application'?'send':p.kind==='missing_answer'?'user':'alert',p.title,[p.what_happened,p.est_seconds?'About '+Math.max(1,Math.round(p.est_seconds/60))+' min':''].filter(Boolean).join(' · '),'apv:'+p.id,'Open']));
  if(!S.profile?.onboarding?.done)needs.push(['a','user','Finish setting up Hyro','About 3 minutes: your resume, what you want, and the facts only you can confirm.','onboard','Start']);
  if(ready.length)needs.push(['a','send',`${ready.length} ready to submit`,ready[0].company+' is first','open:'+ready[0].id,'Open']);
  if(verify.length)needs.push(['w','alert',`Confirm ${verify.length} submission${verify.length>1?'s':''}`,'Did they go through?','verify','Check']);
  const mv=nMoves()[0];if(mv)needs.push(['i','net',mv.title,G.first(mv.why),'gonet','See']);
  due.slice(0,3).forEach(j=>needs.push(['w','clock',`${j.company}: ${j.nextStep||'follow up'}`,`Due ${fmtDate(j.nextDate)}`,'open:'+j.id,'Open']));
  if(fresh.length)needs.push(['o','radar',`${fresh.length} new role${fresh.length>1?'s':''} on Radar`,`Best: ${fresh[0].company}${scoreOf(fresh[0])!=null?', '+scoreOf(fresh[0]):''}`,'goradar','See']);
  const did=S.activity.filter(a=>a.kind!=='you').slice(0,4);
  const next=(S.settings?.next||[]).slice(0,5);
  const pending=S.approvals?.[0],job=pending&&S.jobs.get(pending.job_id);
  const question=pending?.kind==='missing_answer'&&pending.payload?.questions?.[0]?.label;
  const first=needs.shift()|| (reviews.length
    ? ['a','doc','Review your application',reviews[0].company+' · '+reviews[0].title,'reviewdocs:'+reviews[0].id,'Review documents']
    : ['a','radar',J.length?'You’re caught up.':'What would you like to do next?','Search by role or paste a posting.','findroles','Find roles']);
  const action=question?'Answer question':pending?.kind==='submit_application'?'Review submission':first[5];
  const feed=(rows)=>`<ul class="feed">${rows.map(([time,text])=>`<li><time>${esc(time)}</time><span>${esc(text)}</span></li>`).join('')}</ul>`;
  $('#dyn').innerHTML=`<div class="brief">
    <div><section class="decision">
      <div class="eyebrow">${pending?'Needs you · About '+Math.max(1,Math.ceil((pending.est_seconds||60)/60))+' min':'Next step'}</div>
      <h2>${esc(question||first[2])}</h2>
      ${job?`<div class="identity">${companyMark(job.company)}<div><b>${esc(job.company)}</b><small>${esc(job.title)}</small></div></div>`:`<p>${esc(first[3])}</p>`}
      <div class="cta"><button class="btn pri" data-act="${esc(first[4])}">${esc(action)} ${ico('arrow')}</button></div>
    </section>
    ${reviews.length?`<section class="sec"><h2>Ready for review <small>${reviews.length}</small></h2>
      ${reviews.slice(0,4).map(j=>`<button class="reviewRow" data-open="${esc(j.id)}">${companyMark(j.company)}<span><b>${esc(j.company)}</b><small>${esc(j.title)}</small></span><strong>${scoreOf(j)!=null?scoreOf(j)+'/100':''}</strong>${ico('arrow')}</button>`).join('')}
      <button class="btn ghost" data-act="approveall">Review all packages</button></section>`:''}
    ${needs.length?`<section class="sec"><h2>Also waiting</h2>${needs.map(([c,ic,t,s,act,b])=>`<div class="strip"><div class="ic ${c}">${ico(ic)}</div><div class="t"><b>${esc(t)}</b><span>${esc(s)}</span></div><button class="btn sm" data-act="${esc(act)}">${b}</button></div>`).join('')}</section>`:''}
    </div>
    <aside><h2>Your 30-day search</h2><span class="muted">Day ${mission()}${mission()<=30?' of 30':''}</span>
      ${routeMap(mission())}
      <div class="figures">${[[sent.length-verify.length,'Submitted'],[J.filter(j=>INTV.includes(j.stage)).length,'Interviews'],[offers.length,'Offers']].map(([n,t])=>`<div><b>${n}</b>${t}</div>`).join('')}</div>
      <section class="sec"><h2>While you were away</h2>${did.length?feed(did.map(a=>[ago(a.at),a.text])):'<p class="muted">New matches and finished drafts will appear here.</p>'}</section>
      <div class="strip"><div class="t"><b>Background tasks</b><span>${S.settings?.paused?'Paused':next.length?'Next role checks: '+esc(next.map(n=>n.when).join(', ')):'On'}</span></div><button class="switch" role="switch" aria-label="Background tasks" aria-checked="${!S.settings?.paused}" data-act="pause"></button></div>
    </aside></div>
    ${fresh.length?`<section class="sec"><h2>New on Radar <button class="btn sm ghost" data-go="radar">View ${fresh.length} roles →</button></h2><div class="jobs">${fresh.slice(0,3).map(j=>jobCard(j)).join('')}</div></section>`:''}`;
  const trail=$('.trail'),point=trail.getPointAtLength(trail.getTotalLength()*Math.min(1,Math.max(0,(mission()-1)/29)));
  $('.routeMap circle').setAttribute('transform',`translate(${point.x} ${point.y})`);
}

/* ---------- radar ---------- */
function radarView(){const R=jobs().filter(j=>RADAR.includes(j.stage)).sort((a,b)=>(scoreOf(b)??-1)-(scoreOf(a)??-1));
  const groups=[['Top matches',x=>x>=90],['Strong matches',x=>x>=80&&x<90],['Worth a look',x=>x>=70&&x<80],['Stretch roles',x=>x>=60&&x<70],['Long shots',x=>x!=null&&x<60],['Not scored yet',x=>x==null]];
  return `<section data-view="radar"><div class="hello"><div><h1>Radar</h1><p>Closest matches first. Nothing gets sent from here.</p></div><button class="btn" data-act="findroles">${ico('radar')} Find roles now</button></div>
  ${R.length?groups.map(([t,f])=>{const L=R.filter(j=>f(scoreOf(j)));return L.length?`<div class="sec"><h2>${t}<span class="faint small">${L.length}</span></h2><div class="jobs">${L.map(j=>jobCard(j,`<span style="display:flex;gap:6px"><button class="btn sm pri" data-act="prep:${esc(j.id)}">Prepare</button><button class="btn sm ghost" data-act="arch:${esc(j.id)}" aria-label="Archive ${esc(j.title)}" title="Archive">×</button></span>`)).join('')}</div></div>`:''}).join(''):empty('Radar is empty','Find a role by title or add a job link above.')}
  <details class="more"><summary>How scores work</summary><p class="small muted">Out of 100: skills 25, experience 20, pay 15, direction 10, freshness 10, education 10, location 5, referral 5. This is Hyro's own ranking, not an employer's ATS score or a prediction of an interview.</p></details></section>`}

/* ---------- pipeline ---------- */
function pipeShell(){return `<section data-view="pipeline"><div class="hello"><div><h1>Pipeline</h1></div></div>
  <div class="toolbar"><input class="search" id="pq" placeholder="Search company, role, note…" value="${esc(S.q)}" aria-label="Search pipeline"><div class="chips"><button class="chip" aria-pressed="${S.pipe==='board'}" data-pipe="board">Board</button><button class="chip" aria-pressed="${S.pipe==='list'}" data-pipe="list">List</button></div><button class="btn sm" data-act="export">${ico('down')} Export CSV</button></div><div id="dyn"></div></section>`}
function pipeDyn(){const q=S.q.toLowerCase();const L=jobs().filter(j=>!RADAR.includes(j.stage)).filter(j=>!q||[j.company,j.title,j.notes,j.location].join(' ').toLowerCase().includes(q));
  if(!L.length){$('#dyn').innerHTML=q?empty('No matches','Try a shorter title or a company name.'):empty('Your first draft will land here','Choose a role on Radar to get started.')+'<button class="btn pri" data-go="radar">Browse Radar</button>';return}
  if(S.pipe==='board'){$('#dyn').innerHTML=`<div class="board">${BOARD.map(([t,st])=>{const C=L.filter(j=>st.includes(j.stage)).sort((a,b)=>priority(b)-priority(a));return `<div class="col"><h3>${t}<span>${C.length}</span></h3>${C.map(j=>`<div class="mini" role="button" data-open="${esc(j.id)}" tabindex="0"><b>${esc(j.company)}</b>${esc(j.title)}<div class="meta"><span>${scoreOf(j)!=null?'Score '+scoreOf(j):''}</span><span>${j.stage==='verify'?'<span class="tag warn">Verify</span>':j.nextDate?esc(fmtDate(j.nextDate)):''}</span></div></div>`).join('')}</div>`}).join('')}</div>`;return}
  $('#dyn').innerHTML=`<div class="scroll"><table class="pipe"><thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Score</th><th>Pay</th><th>Next step</th></tr></thead><tbody>${L.sort((a,b)=>priority(b)-priority(a)).map(j=>`<tr class="click" data-open="${esc(j.id)}"><td><button class="rowLink" data-open="${esc(j.id)}">${esc(j.company)}</button></td><td>${esc(j.title)}</td><td><span class="tag ${j.stage==='ready'||RESP.includes(j.stage)?'acc':j.stage==='verify'?'warn':''}">${esc(STAGE[j.stage]||j.stage)}</span></td><td>${scoreOf(j)??''}</td><td>${esc(G.pay(j.pay?.text))}</td><td><span class="clip" title="${esc(j.nextStep||'')}">${esc(j.nextStep||'')}</span></td></tr>`).join('')}</tbody></table></div>`}

/* ---------- network ---------- */
const N=window.hyroPeople;
const net={q:'',co:'',more:false,found:null};
const people=()=>[...S.contacts.values()];
/* Waits for new data. A refresh already under way may have started too early, so check for the person and ask again. */
const reload=async id=>{await db.refresh();if(id&&!S.contacts.has(id))await db.refresh()};
const bg=()=>S.profile?.background||{orgs:[],schools:[]};
const theirJobs=c=>jobs().filter(j=>(c.jobIds||[]).includes(j.id)&&!CLOSED.includes(j.stage));
const jobFor=c=>theirJobs(c)[0]||jobs().find(j=>N.plain(j.company)===N.plain(c.company)&&!CLOSED.includes(j.stage)&&!RADAR.includes(j.stage));
const nMoves=()=>N.moves(jobs(),people(),bg(),today());
const face=(name,cls='')=>`<i class="face h${N.hue(name)} ${cls}" aria-hidden="true">${esc(N.initials(name))}</i>`;
const faces=(names,max=3)=>`<span class="faces">${names.slice(0,max).map(n=>face(n,'xs')).join('')}</span>`;
/* Contour lines, drawn from the company name, so everyone at one company shares the same ground. */
function contour(seed){
  let h=11;for(const c of String(seed))h=(h*33+c.charCodeAt(0))>>>0;
  const r=n=>{h=(h*1103515245+12345)>>>0;return (h>>>16)%n};
  const a=r(46)-23,b=r(50)-25,c=r(46)-23,d=r(40)-20;
  return `<svg class="contour" viewBox="0 0 300 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5">${[-1,0,1,2,3,4,5,6].map(i=>`<path d="M-10 ${i*15+a}C50 ${i*15+b-6} 96 ${i*17+c+8} 150 ${i*14+d}S250 ${i*16-a} 310 ${i*15+b}"/>`).join('')}</g></svg>`;
}
/* One segment per person: outlined when found, solid once they are connected. */
function ring(e){
  const n=Math.min(10,e.people.length),gap=n>1?3.2:0,len=n?100/n-gap:0;
  const L=[...e.people].sort((a,b)=>N.state(b).step-N.state(a).step);
  const box='x="3" y="3" width="66" height="66" rx="22" pathLength="100"';
  return `<svg class="ring" viewBox="0 0 72 72" aria-hidden="true">${n?L.slice(0,n).map((c,i)=>{const s=N.state(c).step;return `<rect ${box} class="${s>=2?'in':s===1?'asked':'found'}" stroke-dasharray="${len} ${100-len}" stroke-dashoffset="${-(i*100/n+gap/2)}"/>`}).join(''):`<rect ${box} class="none" stroke-dasharray="1.6 2.4"/>`}</svg>`;
}
const cap=s=>s?s[0].toUpperCase()+s.slice(1):'';
const linkedinOf=c=>safe(c.linkedin)||N.linkedin(c.name+' '+(c.company||''));
function stateTag(c){const s=N.state(c);if(!s.label)return'';return `<span class="tag ${s.step>=2?'acc':s.step===1?'warn':''}">${esc(s.label)}</span>`}
function actionBtn(c,cls=''){const a=N.nextAction(c);return `<button class="btn ${cls}" data-act="${a.act}:${esc(c.id)}:${esc(a.arg)}">${esc(a.label)}</button>`}
/* The single best reason to talk to this person. */
function tieLine(c,why){
  const shared=N.inCommon(c,bg())[0];
  if(why)return `<p class="tie">${esc(why)}</p>`;
  if(shared)return `<p class="tie strong">${esc(N.commonText(shared))}</p>`;
  if(c.mutuals?.length)return `<p class="tie">${faces(c.mutuals,2)}<span>Knows ${esc(N.list(c.mutuals.slice(0,2)))}</span></p>`;
  if(c.mutualCount&&!(c.why&&['manager','recruiter'].includes(c.kind)))return `<p class="tie"><span>${c.mutualCount} ${c.mutualCount===1?'person':'people'} in common</span></p>`;
  return c.why?`<p class="tie">${esc(cap(c.why))}</p>`:'';
}
function tile(c,why=''){
  return `<article class="tile h${N.hue(c.company)}">
    <button class="cover" data-person="${esc(c.id)}" tabindex="-1" aria-hidden="true">${contour(c.company)}</button>
    ${stateTag(c)}
    ${face(c.name)}
    <h3><button data-person="${esc(c.id)}">${esc(c.name)}</button></h3>
    <p class="role">${esc(c.title||N.KIND[c.kind]||'')}</p>
    ${net.co?'':`<p class="at">${esc(c.company)}</p>`}
    ${tieLine(c,why)}
    ${actionBtn(c,N.state(c).step>=2?'pri':'')}
  </article>`;
}
function netShell(){return `<section data-view="network"><div class="hello"><div><h1>Network</h1><p id="netsub"></p></div><button class="btn" data-act="addperson">Add someone</button></div>
  <div class="finder"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/></svg><input id="nq" type="search" autocomplete="off" placeholder="Search people, companies, schools" aria-label="Search people" value="${esc(net.q)}"></div>
  <div id="netdyn"></div></section>`}
function netDyn(){
  const el=$('#netdyn');if(!el)return;const C=people(),J=jobs(),cos=N.companies(J,C),applying=cos.filter(e=>e.jobs.length),covered=applying.filter(e=>e.people.length).length,inside=applying.filter(e=>e.inside).length;
  $('#netsub').textContent=!applying.length?'People who can help you get in, and how you’re connected to them.'
    :inside?`You’re connected at ${inside} of the ${applying.length} companies you’re applying to.`
    :covered?`You’ve found people at ${covered} of the ${applying.length} companies you’re applying to. Nobody has connected yet.`
    :`You’re applying to ${applying.length} ${applying.length===1?'company':'companies'} and know nobody there yet.`;
  const html=net.q.trim()?netSearch(C,cos):netHome(C,J,cos);
  if(el._html===html)return;
  const strip=$('.cos')?.scrollLeft||0,act=el.contains(document.activeElement)?document.activeElement.dataset.act||'':'';
  el._html=html;el.innerHTML=html;
  if($('.cos'))$('.cos').scrollLeft=strip;
  if(act)el.querySelector(`[data-act="${CSS.escape(act)}"]`)?.focus({preventScroll:true});
}
function netHome(C,J,cos){
  if(net.co&&!cos.some(e=>e.key===net.co))net.co='';
  const e=cos.find(x=>x.key===net.co),shown=e?e.people:C;
  const order=(a,b)=>N.rank(b,J,bg(),today())-N.rank(a,J,bg(),today());
  const via=N.connectors(shown).filter(x=>x.open.length||x.askedAt);
  const mv=nMoves();
  const news=C.flatMap(c=>(c.history||[]).filter(h=>!['added','lookup'].includes(h.kind)).map(h=>({...h,c}))).sort((a,b)=>String(b.at).localeCompare(String(a.at))).filter((h,i,L)=>L.findIndex(x=>x.c.id===h.c.id)===i).slice(0,5);
  return `${cos.length?`<div class="cos" role="group" aria-label="Companies">${cos.map(x=>`<button class="coTile" data-act="netco:${esc(x.key)}" aria-pressed="${x.key===net.co}"><span class="mark">${ring(x)}${companyMark(x.name)}</span><b>${esc(x.name)}</b><small>${x.people.length?x.inside?x.inside+' connected':x.people.length+(x.people.length===1?' person':' people'):'No one yet'}</small></button>`).join('')}</div>`:''}
  <div class="netGrid"><div class="who">${e?companyPage(e,order):C.length?peopleGrid([...C].sort(order)):`<div class="empty"><p>Start with one person</p><p>Search for a company above, or paste a LinkedIn profile you already have open.</p><div class="cta"><button class="btn pri" data-act="addperson">Add someone</button></div></div>`}</div>
  ${mv.length&&!e?`<section class="movesec"><h2>Good next moves</h2>${mv.map(moveRow).join('')}</section>`:''}
  ${via.length?`<section class="intros"><h2>People who can introduce you</h2>${via.slice(0,net.more?40:4).map(introRow).join('')}${via.length>4&&!net.more?`<button class="btn sm ghost" data-act="netmore">Show ${via.length-4} more</button>`:''}</section>`:''}
  ${news.length&&!e?`<section class="news"><h2>Lately</h2><ul>${news.map(h=>`<li>${face(h.c.name,'sm')}<div><button data-person="${esc(h.c.id)}">${esc(h.c.name)}</button><span>${esc(h.text)}, ${esc(ago(h.at))}</span></div></li>`).join('')}</ul></section>`:''}</div>`;
}
function peopleGrid(L){const some=L.filter(c=>c.status!=='Not now'),paused=L.filter(c=>c.status==='Not now');
  return `<div class="tiles">${some.map(c=>tile(c)).join('')}</div>${paused.length?`<details class="paused"><summary>${paused.length} paused</summary><div class="tiles">${paused.map(c=>tile(c)).join('')}</div></details>`:''}`}
function moveRow(m){
  const who=m.type==='person'?face(m.person.name):m.type==='intro'?face(m.via.name):companyMark(m.company.name);
  const btn=m.type==='person'?`<button class="btn sm pri" data-act="${m.act}:${esc(m.person.id)}:${esc(m.arg)}">${esc(m.label)}</button>${m.wait?`<button class="btn sm ghost" data-act="cwait:${esc(m.person.id)}">Not yet</button>`:`<button class="btn sm ghost" data-person="${esc(m.person.id)}">Profile</button>`}`
    :m.type==='intro'?`<button class="btn sm" data-act="intro:${esc(N.plain(m.via.name))}">Write to ${esc(N.first(m.via.name))}</button>`
    :`<button class="btn sm" data-act="netco:${esc(m.company.key)}">Look for people</button>`;
  return `<div class="move">${who}<div><b>${esc(m.title)}</b><p>${esc(m.why)}</p><div class="go">${btn}</div></div></div>`;
}
function introRow(x){
  const who=(x.open.length?x.open:x.knows).slice(0,3);
  return `<div class="intro">${face(x.name,'sm')}<div><b>${esc(x.name)}</b><p>Knows ${N.list(who.map(c=>`<button data-person="${esc(c.id)}">${esc(c.name)}</button>`))}${net.co?'':' at '+esc(N.list([...new Set(who.map(c=>c.company))]))}</p></div>${x.askedAt?`<span class="tag acc">Asked ${esc(fmtDate(x.askedAt))}</span>`:`<button class="btn sm" data-act="intro:${esc(N.plain(x.name))}">Ask</button>`}</div>`;
}
const GROUPS=[['Doing the hiring',['manager','recruiter']],['Would be your teammates',['peer','alumni','other']],['Senior leaders',['leader']]];
function companyPage(e,order){
  const open=e.jobs.map(j=>`<button class="roleLink" data-open="${esc(j.id)}">${esc(N.shortRole(j.title))}<small>${esc(STAGE[j.stage]||'')}</small></button>`).join('');
  return `<header class="coHead h${N.hue(e.name)}">${contour(e.name)}<div>${companyMark(e.name)}<h2>${esc(e.name)}</h2><button class="btn sm" data-act="netco:">Show everyone</button></div></header>
  ${open?`<div class="roles">${open}</div>`:''}
  ${GROUPS.map(([t,k])=>{const L=e.people.filter(c=>k.includes(c.kind)).sort(order);return L.length?`<section class="group"><h2>${t}</h2><div class="tiles">${L.map(c=>tile(c)).join('')}</div></section>`:''}).join('')}
  ${finder(e.name,e.jobs,e.people.length?`Find more people at ${e.name}`:`Find your first person at ${e.name}`)}`;
}
/* Live search on the web, plus LinkedIn searches that open in the person's own account. */
function finder(company,js,title){
  const role=N.shortRole(js?.[0]?.title),q=`${role?role+' managers and recruiters':'Recruiters and managers'} at ${company}`;
  return `<section class="beyond"><h2>${esc(title)}</h2>
    <div class="cta"><button class="btn pri" data-act="findpeople" data-q="${esc(q)}" data-co="${esc(company)}" data-role="${esc(role)}" ${net.found?.busy?'disabled':''}>${net.found?.busy?'Searching…':'Search the web'}</button><button class="btn" data-act="addperson:${esc(N.plain(company))}">Paste a LinkedIn profile</button></div>
    ${foundList(q)}
    <h3>Or open a search in your LinkedIn</h3><div class="links">${N.shortcuts(company,js,bg()).map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}${ico('ext')}</a>`).join('')}</div></section>`;
}
function foundList(q){const f=net.found;if(!f||f.q!==q)return'';
  if(f.busy)return `<p class="muted" role="status">Reading public work pages. This takes about half a minute.</p>`;
  if(f.err)return `<div class="note" role="alert">${esc(f.err)}</div>`;
  if(!f.list.length)return `<p class="muted">No public pages named anyone who fits. Try a job title, or use the LinkedIn searches.</p>`;
  return `<div class="tiles">${f.list.map((p,i)=>`<article class="tile h${N.hue(p.company)}"><span class="cover">${contour(p.company)}</span>${face(p.name)}<h3>${esc(p.name)}</h3><p class="role">${esc(p.title)}</p><p class="at">${esc(p.company)}</p>${p.why?`<p class="tie">${esc(cap(p.why))}</p>`:''}${safe(p.source)?`<a class="src" href="${esc(safe(p.source))}" target="_blank" rel="noopener">Where Hyro found them</a>`:''}<button class="btn" data-act="addfoundperson:${i}" ${p.added?'disabled':''}>${p.added?'Added':'Add to network'}</button></article>`).join('')}</div>`}
function netSearch(C,cos){
  const q=net.q.trim(),hits=C.map(c=>[c,N.match(c,q)]).filter(x=>x[1].hit).sort((a,b)=>N.rank(b[0],jobs(),bg(),today())-N.rank(a[0],jobs(),bg(),today()));
  const words=N.plain(q),co=words?cos.filter(e=>(' '+e.key).includes(' '+words)):[],via=words?N.connectors(C).filter(x=>(' '+N.plain(x.name)).includes(' '+words)):[];
  const web=q;
  return `${co.length?`<div class="cos">${co.map(x=>`<button class="coTile" data-act="netco:${esc(x.key)}"><span class="mark">${ring(x)}${companyMark(x.name)}</span><b>${esc(x.name)}</b><small>${x.people.length?x.people.length+(x.people.length===1?' person':' people'):'No one yet'}</small></button>`).join('')}</div>`:''}
  <h2 class="count" role="status">${hits.length?`${hits.length} ${hits.length===1?'person':'people'} in your network`:'Nobody in your network matches'}</h2>
  ${hits.length?`<div class="tiles wide">${hits.map(([c,m])=>tile(c,m.why)).join('')}</div>`:''}
  ${via.length?`<section class="intros flat"><h2>Can introduce you</h2>${via.map(introRow).join('')}</section>`:''}
  <section class="beyond"><h2>Look beyond your network</h2><div class="cta"><button class="btn ${hits.length?'':'pri'}" data-act="findpeople" data-q="${esc(web)}" ${net.found?.busy?'disabled':''}>${net.found?.busy?'Searching…':'Search the web'}</button><a class="btn" href="${esc(N.linkedin(q))}" target="_blank" rel="noopener">Search LinkedIn ${ico('ext')}</a></div>${foundList(web)}</section>`;
}
async function findPeople(d){
  const q=d.q;net.found={q,busy:true,list:[],company:d.co||'',role:d.role||''};netDyn();
  try{const r=await api('people/search',{query:q,company:d.co||'',role:d.role||''});net.found={...net.found,busy:false,list:(r.people||[]).map(p=>({...p,added:people().some(c=>(p.linkedin&&c.linkedin===p.linkedin)||(N.plain(c.name)===N.plain(p.name)&&N.plain(c.company)===N.plain(p.company)))}))}}
  catch(e){net.found={...net.found,busy:false,err:e.message||String(e)}}
  usage('people_search');if(S.view==='network')netDyn();
}
async function addFoundPerson(i){const p=net.found?.list?.[i];if(!p)return;
  const js=jobs().filter(j=>N.plain(j.company)===N.plain(p.company)&&!CLOSED.includes(j.stage)&&!RADAR.includes(j.stage));
  try{const r=await api('people',{person:p,jobIds:js.map(j=>j.id),forRole:N.shortRole(js[0]?.title),from:'search'});p.added=true;await reload(r.id);netDyn();toast(`${p.name} is in your network`);usage('person_added')}catch(e){toast(e.message||String(e))}}

/* ---------- a person's profile ---------- */
function openPerson(id,keep){
  if(!S.contacts.get(id))return;
  if($('#modal').classList.contains('on'))closeModal();
  if(!S.sel)drawerTrigger=document.activeElement;
  S.sel='p:'+id;S.tab='';renderDrawer();
  const d=$('#drawer');d.classList.add('on');$('#scrim').classList.add('on');d.setAttribute('aria-hidden','false');
  if(!keep)d.querySelector('.dbody').scrollTop=0;
  syncLayers();d.querySelector('.x')?.focus({preventScroll:true});usage('open_person')
}
function pathTo(c){
  const me=S.profile?.fullName||S.profile?.name||'You',m=(c.mutuals||[]).slice(0,3),common=N.inCommon(c,bg());
  if(m.length)return `<div class="path"><span class="node">${face(me,'sm')}<small>You</small></span><i></i><span class="node many">${m.map(n=>`<span>${face(n,'sm')}<small>${esc(n)}</small></span>`).join('')}</span><i></i><span class="node">${face(c.name,'sm')}<small>${esc(N.first(c.name))}</small></span></div>
    <div class="cta">${m.map(n=>`<button class="btn sm" data-act="intro:${esc(N.plain(n))}">Ask ${esc(N.first(n))} for an introduction</button>`).join('')}</div>`;
  return `${common.length?'':`<p class="muted">${c.mutualCount?`LinkedIn shows ${c.mutualCount} ${c.mutualCount===1?'person':'people'} you both know. Open the profile to see who, then add their names here so you can ask for an introduction.`:'No one in common yet. If LinkedIn shows a mutual connection, add their name here.'}</p>`}`;
}
function renderPerson(id){
  const c=S.contacts.get(id),d=$('#drawer');if(!c){d.innerHTML='';return}
  if(d.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select'))return;
  d.setAttribute('aria-label',c.name);
  const p=c.profile||{},st=N.state(c),J=theirJobs(c),common=N.inCommon(c,bg());
  const near=people().filter(x=>x.id!==c.id&&N.plain(x.company)===N.plain(c.company)).sort((a,b)=>N.rank(b,jobs(),bg(),today())-N.rank(a,jobs(),bg(),today())).slice(0,8);
  const H=[...(c.history||[])].reverse(),org=new Set(bg().orgs.map(N.plain));
  const shared=new Set(common.map(x=>N.plain(x.name)));
  const same=d.dataset.job===S.sel,offset=same?d.querySelector('.dbody')?.scrollTop:0,act=d.contains(document.activeElement)?document.activeElement.dataset.act:'';
  const edit=(k,l)=>`<button class="btn sm ghost" data-act="${k}:${esc(c.id)}">${l}</button>`;
  const folds=same?openFolds(d):new Set();
  d.dataset.job=S.sel;d.dataset.tab='';
  d.innerHTML=`<div class="dbody person" tabindex="0">
    <div class="banner h${N.hue(c.company)}">${contour(c.company)}<button class="x" data-act="close" aria-label="Close">×</button></div>
    <div class="top">${face(c.name,'xl')}<div class="acts">${actionBtn(c,'pri')}<a class="btn" href="${esc(linkedinOf(c))}" target="_blank" rel="noopener">${safe(c.linkedin)?'LinkedIn':'Find on LinkedIn'} ${ico('ext')}</a></div></div>
    <h2 class="pname">${esc(c.name)}</h2>
    <p class="headline">${esc(p.headline||[c.title,c.company].filter(Boolean).join(' at '))}</p>
    <p class="muted facts">${[N.KIND[c.kind],p.location].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('')}${c.verified?'':'<span class="tag warn">Check the profile before you write</span>'}</p>
    <ol class="rel" aria-label="Where you stand">${N.STEPS.map((l,i)=>`<li class="${i<st.step?'past':i===st.step?'now':''}" ${i===st.step?'aria-current="step"':''}>${l}</li>`).join('')}</ol>
    ${c.nextDate&&st.step>0&&st.step<4&&c.nextStep?`<p class="small muted">${esc(c.nextStep)} on ${esc(fmtDate(c.nextDate))}</p>`:''}
    ${c.why||p.about?`<section><h3>Why ${esc(N.first(c.name))}</h3>${c.why?`<p>${esc(cap(c.why))}.</p>`:''}${p.about?`<p>${esc(p.about)}</p>`:''}</section>`:''}
    ${J.length?`<section><h3>Can help with</h3><div class="roles">${J.map(j=>`<button class="roleLink" data-open="${esc(j.id)}">${esc(N.shortRole(j.title))}<small>${esc(STAGE[j.stage]||'')}</small></button>`).join('')}</div></section>`:''}
    <section><h3>How you’re connected ${edit('mutuals',c.mutuals?.length?'Edit':'Add a name')}</h3>${common.map(x=>`<p class="shared">${esc(N.commonText(x))}</p>`).join('')}${pathTo(c)}</section>
    <section><h3>Career ${p.experience?.length?edit('history','Edit'):''}</h3>
      ${p.experience?.length?`<ol class="career">${p.experience.map(x=>`<li>${companyMark(x.org)}<div><b>${esc(x.title||x.org)}</b><span>${x.title?esc(x.org):''}</span>${x.dates?`<small>${esc(x.dates)}</small>`:''}</div>${shared.has(N.plain(x.org))?'<span class="tag acc">You too</span>':''}</li>`).join('')}</ol>`
      :`<p class="muted">No career history yet. It shows where your paths crossed and gives you something real to write about.</p><div class="cta"><button class="btn" data-act="lookup:${esc(c.id)}" ${net.looking===c.id?'disabled':''}>${net.looking===c.id?'Looking…':'Look them up'}</button><button class="btn" data-act="history:${esc(c.id)}">Paste it from LinkedIn</button></div>`}
      ${p.education?.length?`<h3 class="sub">Education</h3><ol class="career">${p.education.map(x=>`<li>${companyMark(x.school)}<div><b>${esc(x.school)}</b><span>${esc(x.credential||'')}</span></div>${shared.has(N.plain(x.school))?'<span class="tag acc">You too</span>':''}</li>`).join('')}</ol>`:''}
      ${p.links?.length?`<h3 class="sub">Talks and articles</h3><ul class="reads">${p.links.map(x=>`<li><a href="${esc(safe(x.url))}" target="_blank" rel="noopener">${esc(x.text)}</a>${x.date?` <small>${esc(x.date)}</small>`:''}</li>`).join('')}</ul>`:''}
      ${p.sources?.length?`<p class="small muted">Read ${p.checkedAt?esc(fmtDate(p.checkedAt))+' ':''}from ${p.sources.map(u=>{let h='';try{h=new URL(u).hostname.replace(/^www\./,'')}catch(e){}return h?`<a href="${esc(safe(u))}" target="_blank" rel="noopener">${esc(h)}</a>`:''}).filter(Boolean).join(', ')}</p>`:''}
    </section>
    <section><h3>You and ${esc(N.first(c.name))} ${edit('pnote','Add a note')}</h3>
      ${c.notes?`<p style="white-space:pre-wrap">${esc(c.notes)}</p>`:''}
      ${H.length?`<ol class="talk">${H.map(h=>`<li><time>${esc(fmtDate(h.at))}</time><div>${esc(h.text)}${h.body?`<blockquote>${esc(h.body)}</blockquote>`:''}</div></li>`).join('')}</ol>`:'<p class="muted">Nothing yet. Messages you send and replies you log will build up here.</p>'}
    </section>
    ${near.length?`<section><h3>Also at ${esc(c.company)}</h3><div class="near">${near.map(x=>`<button data-person="${esc(x.id)}">${face(x.name)}<b>${esc(x.name)}</b><small>${esc(x.title||'')}</small></button>`).join('')}</div></section>`:''}
    <details class="fix"><summary>Correct or remove</summary><div class="field"><label for="cst">Where you stand</label><select class="inp" id="cst" data-cstat="${esc(c.id)}">${CSTAT.map(s=>`<option ${s===c.status?'selected':''}>${s}</option>`).join('')}</select></div><div class="cta">${c.status==='Not now'?'':`<button class="btn sm" data-act="cset:${esc(c.id)}:Not now">Pause for now</button>`}<button class="btn sm" data-act="rmperson:${esc(c.id)}">Remove from network</button></div></details>
  </div>`;
  reopen(d,folds);
  d.querySelector('.dbody').scrollTop=offset||0;
  if(act)d.querySelector(`[data-act="${CSS.escape(act)}"]`)?.focus({preventScroll:true});
}

/* ---------- writing to someone ---------- */
let msg=null;
const SENT_AS={connect:['request','Request sent','You sent a connection request','Check if they accepted'],message:['message','Messaged','You sent a message','See if they replied'],referral:['referral','Referral asked','You asked for a referral','See if they can refer you'],nudge:['message',null,'You followed up','See if they replied'],thanks:['message','Referred','You said thank you','']};
function openCompose(id,kind){const c=S.contacts.get(id);if(!c)return;const j=jobFor(c);msg={id,kind,copied:false};
  const title={connect:`Connect with ${c.name}`,message:`Message ${c.name}`,referral:`Ask ${N.first(c.name)} for a referral`,nudge:`Follow up with ${c.name}`,thanks:`Thank ${N.first(c.name)}`}[kind];
  composer({who:c.name,sub:[c.title,c.company].filter(Boolean).join(' at '),title,text:N.draft(kind,c,j,bg()),url:linkedinOf(c),limit:kind==='connect'?N.LIMIT:0,help:''});
}
function openIntro(key){const e=N.connectors(people()).find(x=>N.plain(x.name)===key);if(!e)return;if(!e.open.length)e.open=e.knows;
  msg={intro:e,copied:false};
  composer({who:e.name,sub:'Knows '+N.list(e.open.slice(0,3).map(c=>c.name)),title:`Ask ${N.first(e.name)} for an introduction`,text:N.introDraft(e,jobFor(e.open[0])),url:N.linkedin(e.name,true),limit:0,help:'Send it wherever you normally talk. A text works too.'});
}
function composer(o){openModal(`<div class="mhead">${face(o.who)}<div><h2>${esc(o.title)}</h2><p>${esc(o.sub)}</p></div></div>
  <div class="field"><label for="mtext">Your message</label><textarea class="inp" id="mtext" rows="6" ${o.limit?`data-limit="${o.limit}"`:''}>${esc(o.text)}</textarea><p class="hint" id="mcount" ${o.limit?'':'hidden'}></p>${o.help?`<p class="hint">${esc(o.help)}</p>`:''}</div>
  <div class="cta"><a class="btn pri" id="mgo" href="${esc(o.url)}" target="_blank" rel="noopener" data-act="msgcopy">Copy and open LinkedIn</a><button class="btn" id="msent" data-act="msgsent">I sent it</button><button class="btn ghost" data-act="mclose">Not now</button></div>`);countMsg()}
function countMsg(){const t=$('#mtext'),n=$('#mcount');if(!t||!n||!t.dataset.limit)return;const over=t.value.length-(+t.dataset.limit);n.textContent=over>0?`${over} characters over LinkedIn’s ${t.dataset.limit}-character limit for free accounts`:`${t.value.length} of ${t.dataset.limit} characters`;n.classList.toggle('over',over>0)}
async function msgSent(){if(!msg)return;const body=$('#mtext')?.value.trim()||'';const m=msg;
  if(m.intro){for(const c of m.intro.open)await saveContact(c.id,{_event:{kind:'intro',via:m.intro.name,text:`You asked ${m.intro.name} to introduce you`,body}});
    log(`Asked ${m.intro.name} for an introduction`);closeModal();toast(`Noted. ${N.first(m.intro.name)} could open ${m.intro.open.length===1?'a door':m.intro.open.length+' doors'} for you.`)}
  else{const c=S.contacts.get(m.id),[kind,to,text,next]=SENT_AS[m.kind],status=to&&N.state({status:to}).step>=N.state(c).step?to:null;
    await saveContact(m.id,{...(status?{status}:{}),...(m.kind==='connect'?{sentOn:today(),...(body.length<=300?{note:body}:{})}:{}),nextStep:next,nextDate:next?addDays(today(),5):'',_event:{kind,text,body}});
    log(`${text.replace('You ','').replace(/^./,x=>x.toUpperCase())}: ${c.name}, ${c.company}`);closeModal();toast(next?`Saved. Hyro will remind you on ${fmtDate(addDays(today(),5))}.`:'Saved')}
  msg=null;usage('message_sent');await db.refresh(true);schedule()}
async function setStanding(id,status){const c=S.contacts.get(id);if(!c)return;
  const E={Connected:['accepted','Accepted your request'],Replied:['reply','Wrote back to you'],Referred:['referred','Referred you'],'Not now':['status','You paused this']}[status]||['status','Marked as '+status];
  const next={Connected:['Say hello',today()],Replied:['Reply',today()],Referred:['',''],'Not now':['','']}[status]||['',''];
  await saveContact(id,{status,nextStep:next[0],nextDate:next[1],_event:{kind:E[0],text:E[1]}});
  if(status!=='Not now')log(`${c.name} (${c.company}): ${E[1].toLowerCase()}`);
  toast({Connected:`Connected with ${N.first(c.name)}. Say hello while it’s fresh.`,Replied:`Good. ${N.first(c.name)} is talking to you.`,Referred:`${N.first(c.name)} referred you.`,'Not now':'Paused'}[status]||'Updated');
  await db.refresh(true);schedule()}

/* ---------- adding and editing people ---------- */
function openAddPerson(key){const e=N.companies(jobs(),people()).find(x=>x.key===key);
  openModal(`<h2>Add someone</h2><p class="muted" style="margin-top:0">A recruiter, a friend of a friend, anyone who could help.</p>
  <div class="field"><label for="ap_li">LinkedIn profile link</label><input class="inp" id="ap_li" inputmode="url" autocomplete="off" placeholder="https://www.linkedin.com/in/…"></div>
  <div class="two"><div class="field"><label for="ap_name">Name</label><input class="inp" id="ap_name" autocomplete="off"></div><div class="field"><label for="ap_co">Company</label><input class="inp" id="ap_co" autocomplete="off" value="${esc(e?.name||'')}"></div></div>
  <div class="field"><label for="ap_title">Job title</label><input class="inp" id="ap_title" autocomplete="off"></div>
  <div class="field"><label for="ap_kind">How they fit in</label><select class="inp" id="ap_kind">${[['peer','On the team I’d join'],['manager','Runs the team'],['recruiter','Recruiter'],['leader','Senior leader'],['alumni','We share a school or employer'],['other','Something else']].map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></div>
  <div class="field"><label for="ap_mut">People you both know (optional)</label><input class="inp" id="ap_mut" autocomplete="off" placeholder="Names, separated by commas"></div>
  <div class="cta"><button class="btn pri" data-act="saveperson">Add to network</button><button class="btn ghost" data-act="mclose">Cancel</button></div>`)}
async function savePerson(){const v=k=>$('#ap_'+k)?.value.trim()||'',company=v('co');
  if(!v('name')){toast('Add their name first');$('#ap_name').focus();return}if(!company){toast('Add where they work');$('#ap_co').focus();return}
  const js=jobs().filter(j=>N.plain(j.company)===N.plain(company)&&!CLOSED.includes(j.stage)&&!RADAR.includes(j.stage));
  try{const r=await api('people',{person:{name:v('name'),company:js[0]?.company||company,title:v('title'),kind:v('kind'),linkedin:v('li')},mutuals:v('mut').split(',').map(x=>x.trim()).filter(Boolean),jobIds:js.map(j=>j.id),forRole:N.shortRole(js[0]?.title)});
    await reload(r.id);closeModal();toast(r.existing?'Already in your network':'Added to your network');usage('person_added');if(r.id)openPerson(r.id)}catch(e){toast(e.message||String(e))}}
function openHistory(id){const c=S.contacts.get(id),p=c.profile||{};
  openModal(`<h2>${esc(N.first(c.name))}’s career</h2><p class="muted" style="margin-top:0">On their LinkedIn profile, select the Experience section, copy it and paste it here. Or type one job per line: title, company, years.</p>
  <div class="field"><label for="ph_x">Experience</label><textarea class="inp" id="ph_x" rows="8">${esc((p.experience||[]).map(x=>[x.title,x.org,x.dates].filter(Boolean).join(', ')).join('\n'))}</textarea></div>
  <div class="field"><label for="ph_s">Schools, one per line</label><textarea class="inp" id="ph_s" rows="2" style="min-height:64px">${esc((p.education||[]).map(x=>[x.school,x.credential].filter(Boolean).join(', ')).join('\n'))}</textarea></div>
  <div class="cta"><button class="btn pri" data-act="savehistory:${esc(id)}">Save</button><button class="btn ghost" data-act="mclose">Cancel</button></div>`)}
async function saveHistory(id){const c=S.contacts.get(id),raw=$('#ph_x').value.trim(),experience=N.parseHistory(raw);
  if(raw&&!experience.length){toast('Hyro couldn’t read that. Try one job per line: title, company, years.');return}
  const education=$('#ph_s').value.split('\n').map(l=>{const [school,...r]=l.split(',');return {school:school.trim(),credential:r.join(',').trim()}}).filter(x=>x.school);
  await saveContact(id,{profile:{...(c.profile||{}),experience,education}});await db.refresh(true);closeModal();
  const hit=N.inCommon(S.contacts.get(id),bg())[0];toast(hit?N.commonText(hit)+'. Lead with that.':'Career saved');renderDrawer();schedule()}
function openMutuals(id){const c=S.contacts.get(id);openModal(`<h2>Who do you both know?</h2><p class="muted" style="margin-top:0">LinkedIn shows mutual connections near the top of ${esc(N.first(c.name))}’s profile.</p><div class="field"><label for="pm">Names, separated by commas</label><input class="inp" id="pm" autocomplete="off" value="${esc((c.mutuals||[]).join(', '))}"></div><div class="cta"><button class="btn pri" data-act="savemutuals:${esc(id)}">Save</button><a class="btn" href="${esc(linkedinOf(c))}" target="_blank" rel="noopener">Open LinkedIn ${ico('ext')}</a><button class="btn ghost" data-act="mclose">Cancel</button></div>`)}
function openNote(id){const c=S.contacts.get(id);openModal(`<h2>Note about ${esc(N.first(c.name))}</h2><div class="field"><label for="pn">What do you want to remember?</label><textarea class="inp" id="pn" rows="4" placeholder="What you talked about, what they offered to do"></textarea></div><div class="cta"><button class="btn pri" data-act="savepnote:${esc(id)}">Save note</button><button class="btn ghost" data-act="mclose">Cancel</button></div>`)}
async function lookUp(id){net.looking=id;renderDrawer();try{const r=await api('people/'+id+'/lookup',{});net.looking='';await db.refresh();toast(r.found?'Career history added':'No public page clearly matched them. Paste it from LinkedIn instead.')}catch(e){net.looking='';openModal(`<h2>Lookup didn’t run</h2><p>${esc(e.message||e)}</p><div class="cta"><button class="btn pri" data-act="history:${esc(id)}">Paste it from LinkedIn</button><button class="btn ghost" data-act="mclose">Close</button></div>`)}renderDrawer()}
/* The same people, shown inside a job. */
function jobPeople(j){
  const P=people().filter(c=>(c.jobIds||[]).includes(j.id)||N.plain(c.company)===N.plain(j.company)).sort((a,b)=>N.rank(b,[j],bg(),today())-N.rank(a,[j],bg(),today()));
  const via=N.connectors(P).filter(x=>x.open.length||x.askedAt);
  return `${P.length?`<ul class="plist">${P.map(c=>`<li>${face(c.name)}<div><button data-person="${esc(c.id)}">${esc(c.name)}</button><span>${esc(c.title||'')}</span>${tieLine(c)}</div>${stateTag(c)}${actionBtn(c,'sm')}</li>`).join('')}</ul>`:''}
  ${via.length?`<section class="intros flat"><h3>People who can introduce you</h3>${via.slice(0,4).map(introRow).join('')}</section>`:''}
  ${P.length?`<button class="btn" data-act="netgo:${esc(N.plain(j.company))}">Find more people at ${esc(j.company)}</button>`:`<div class="empty"><p>Nobody at ${esc(j.company)} yet</p><p>One person inside can get your application read. Start with a recruiter or someone in the same role.</p><div class="cta"><button class="btn pri" data-act="netgo:${esc(N.plain(j.company))}">Find people at ${esc(j.company)}</button></div></div>`}`;
}

/* ---------- interviews ---------- */
function ivView(){const L=jobs().filter(j=>INTV.includes(j.stage)||j.stage==='offer');
  return `<section data-view="interviews"><div class="hello"><div><h1>Interviews</h1><p>Pick a role to practise for.</p></div></div>
  ${L.length?`<div class="jobs">${L.map(j=>jobCard(j,`<button class="btn sm pri" data-act="prepack:${esc(j.id)}">${j.prep?'Open prep':'Build prep pack'}</button>`)).join('')}</div>`:empty('No interviews yet','Change a role’s status in Pipeline when an interview lands.')+`<div class="cta" style="justify-content:center"><button class="btn" data-act="practice">${ico('talk')} Practise on your top application</button></div>`}</section>`}

/* ---------- insights ---------- */
function insView(){const J=jobs();const built=J.filter(j=>!RADAR.includes(j.stage)),sent=J.filter(j=>SENT.includes(j.stage)),resp=J.filter(j=>RESP.includes(j.stage)),iv=J.filter(j=>['interviewing','final','offer','accepted'].includes(j.stage)),off=J.filter(j=>['offer','accepted'].includes(j.stage));
  const mx=Math.max(1,J.length);const bar=(l,n,sub='')=>`<div class="barrow"><span>${l}</span><div class="track"><div class="fill" style="width:${n/mx*100}%"></div></div><span class="v">${n}${sub}</span></div>`;
  const grp=k=>{const m={};J.filter(j=>!RADAR.includes(j.stage)).forEach(j=>{const g=k(j)||'Unknown';m[g]=m[g]||{n:0,s:0,r:0};m[g].n++;if(SENT.includes(j.stage))m[g].s++;if(RESP.includes(j.stage))m[g].r++});return Object.entries(m).sort((a,b)=>b[1].n-a[1].n)};
  const tbl=(t,rows)=>rows.every(([g])=>g==='Unknown')?'':`<div class="card"><h2>${t}</h2><div class="scroll"><table><thead><tr><th></th><th>Built</th><th>Sent</th><th>Replies</th></tr></thead><tbody>${rows.map(([g,v])=>`<tr><td>${esc(g)}</td><td>${v.n}</td><td>${v.s}</td><td>${v.r}</td></tr>`).join('')}</tbody></table></div></div>`;
  const lag=sent.filter(j=>j.appliedAt&&j.createdAt).map(j=>dayDiff(String(j.createdAt).slice(0,10),String(j.appliedAt).slice(0,10)));const avg=lag.length?Math.round(lag.reduce((a,b)=>a+b,0)/lag.length):null;
  const rv=S.reviews[0];const fb=S.feedback.slice(0,12);
  if(!J.length&&!rv)return `<section data-view="insights"><div class="hello"><h1>Insights</h1></div>${empty('A blank slate','Add your first role to start tracking replies.')}<button class="btn pri" data-act="addjob">Add a job</button></section>`;
  return `<section data-view="insights"><div class="hello"><div><h1>${sent.length?`${resp.length} repl${resp.length===1?'y':'ies'} from ${sent.length} application${sent.length===1?'':'s'}`:'Insights start with your first submissions'}</h1><p>${avg!=null&&avg>0?`Packages wait ${avg} day${avg===1?'':'s'} on average before you submit.`:''}</p></div></div>
  <div class="card"><h2>Search progress</h2><div class="bars">${bar('Opportunities',J.length)}${bar('Packages built',built.length)}${bar('Submitted',sent.length)}${bar('Recruiter replies',resp.length)}${bar('Interviews',iv.length)}${bar('Offers',off.length)}</div></div>
  <div class="two" style="margin-top:14px">${tbl('By role family',grp(j=>FAMILY[j.family]||j.family))}${tbl('By source',grp(j=>j.source))}</div>
  <div class="sec"><h2>This week’s review</h2>${rv?`<div class="card"><p class="faint small" style="margin-top:0">${esc(fmtDate(rv.at))}</p>${['working','under','change','next'].map(k=>rv[k]?`<p><b>${{working:'Working',under:'Underperforming',change:'What should change',next:'What Hyro will do differently'}[k]}:</b> ${esc(rv[k])}</p>`:'').join('')}</div>`:`<p class="muted">Your first one arrives ${esc(fmtDate(addDays(S.settings?.missionStart||today(),7)))}.</p>`}</div>
  <div class="sec"><h2>Your feedback <button class="btn sm" data-act="feedback">Give feedback</button></h2>${fb.length?`<div class="scroll"><table class="stack"><thead><tr><th>When</th><th>You said</th><th>Status</th><th>What changed</th></tr></thead><tbody>${fb.map(f=>`<tr><td class="faint">${esc(fmtDate(f.at))}</td><td>${esc(f.text)}</td><td><span class="tag ${f.status==='done'?'ok':f.status==='planned'?'info':''}">${esc({new:'New',planned:'Planned',done:'Done',wont:'Not doing'}[f.status]||'New')}</span></td><td class="small">${esc(f.response||'')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Nothing yet. Tell Hyro what to fix, any time.</p>'}</div></section>`}

/* ---------- job drawer ---------- */
let drawerTrigger,modalTrigger;
function syncLayers(){
  const modal=$('#modal').classList.contains('on');
  $('#drawer').inert=modal;
  for(const el of [$('.app'),$('#mob')])el.inert=modal||!!S.sel;
  document.body.classList.toggle('locked',modal||!!S.sel);
}
function restoreTrigger(el){
  if(el?.isConnected&&!el.closest('[inert]'))el.focus({preventScroll:true});
  else{
    const key=el?.dataset.act?'act':el?.dataset.open?'open':el?.dataset.person?'person':null;
    const target=key&&document.querySelector(`[data-${key}="${CSS.escape(el.dataset[key])}"]`);
    (target||$('#drawer.on .x')||$('.brand')).focus({preventScroll:true});
  }
}
function openJob(id,tab){
  if(!S.sel)drawerTrigger=document.activeElement;
  S.sel=id;S.tab=tab||'overview';renderDrawer();
  $('#drawer').classList.add('on');$('#scrim').classList.add('on');
  $('#drawer').setAttribute('aria-hidden','false');
  syncLayers();$('#drawer .x')?.focus({preventScroll:true});usage('open_job')
}
function closeJob(){
  if(!S.sel)return;
  S.sel=null;$('#drawer').classList.remove('on');$('#scrim').classList.remove('on');
  syncLayers();restoreTrigger(drawerTrigger);
  $('#drawer').setAttribute('aria-hidden','true');
}
const journeyStages=['review','ready','submitted','screening','interviewing','final','offer'];
function progressLine(stage){
  if(!journeyStages.includes(stage))return '';
  const index={review:0,ready:0,submitted:1,screening:1,interviewing:2,final:2,offer:3}[stage];
  const prompt={
    review:'Check your drafts before you approve them.',
    ready:'Your drafts are approved. Submit when you’re ready.',
    submitted:'Application sent. Watch for a reply.',
    screening:'Get ready for the recruiter call.',
    interviewing:'Interview secured. Get ready for the conversation.',
    final:'Final round. Revisit your strongest examples.'
  };
  const labels=['Review','Submitted','Interview','Offer'];
  const details=stage==='offer'
    ? '<details class="offer-review"><summary>Review your offer</summary><ul><li>Compare base pay, bonus and equity.</li><li>Check benefits, time off and start date.</li><li>Confirm the deadline to reply in writing.</li></ul></details>'
    : `<p>${prompt[stage]}</p>`;
  return `<section class="hyro-path" data-step="${index}" data-state="${stage}" aria-label="Application progress">
    <ol>${labels.map((label,n)=>`<li ${n===index?'aria-current="step"':''}><i>${n===index&&stage==='interviewing'?'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-9"/></svg>':''}</i>${label}</li>`).join('')}</ol>
    ${details}
  </section>`;
}
function advancePath(drawer,from,preparing){
  const path=drawer.querySelector('.hyro-path');
  if(!path||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const index=Number(path.dataset.step);
  if(!preparing&&(!Number.isInteger(from)||index<=from))return;
  const active=path.querySelector('[aria-current] i');
  const rail=path.querySelector('ol');
  const to=active.getBoundingClientRect();
  const distance=preparing?preparing.right-to.left-to.width/2:(from-index)*rail.clientWidth/4;
  const rise=preparing?preparing.top+preparing.height/2-to.top-to.height/2:0;
  path.style.setProperty('--start',preparing?'0%':(from*25)+'%');
  active.animate?.([{transform:`translate(${distance}px,${rise}px) scale(.55)`},{transform:'none'}],
    {duration:460,easing:'cubic-bezier(.2,.7,.2,1)'});
  path.classList.add('advancing');
  Promise.allSettled(path.getAnimations({subtree:true}).map(a=>a.finished))
    .then(()=>path.classList.remove('advancing'));
}
const STEPS=[['extract','Extract and verify the posting'],['evaluate','Evaluate your fit'],['keywords','Pull the keywords that matter'],['research','Research the company and find referral contacts'],['resume','Tailor your resume'],['letter','Write your cover letter'],['answers','Prepare screening answers'],['outreach','Write personalized outreach'],['queue','Queue it for your approval'],['track','Track it automatically']];
function preparationMeter(j){
  const done=j.progress?.done||[];
  const count=STEPS.filter(([key])=>done.includes(key)).length;
  const pct=count/STEPS.length*100;
  return `<div class="hyro-progress" role="progressbar" aria-label="Application steps completed" aria-valuenow="${count}" aria-valuemin="0" aria-valuemax="${STEPS.length}">
    <div class="hyro-rail"><i style="width:${pct}%"></i></div>
    <small>${count} of ${STEPS.length}</small>
  </div>`;
}
function stepsHtml(j){const p=j.progress||{},done=p.done||[],cur=S.run[j.id]&&S.run[j.id]!=='queued'?S.run[j.id]:(p.running&&p.running!=='queued'?p.running:'');return `<ol class="steps">${STEPS.map(([k,l])=>{const c=done.includes(k)?'done':cur===k?'run':(p.error&&p.failed===k)?'err':'';return `<li class="${c}"><i>${c==='done'?'✓':''}</i>${l}</li>`}).join('')}</ol>${p.error?`<div class="note" style="border-color:var(--bad)">${esc(p.error)}</div>`:''}`}
function renderDrawer(){if(String(S.sel).startsWith('p:')){renderPerson(S.sel.slice(2));return}
  const j=S.jobs.get(S.sel);const d=$('#drawer');d.setAttribute('aria-label','Job details');if(!j){d.innerHTML='';return}
  if(d.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select'))return;
  const s=scoreOf(j),busy=!!(S.run[j.id]||j.progress?.running);
  const tabs=[['overview','Overview'],['docs','Documents'],['answers','Answers'],['people','People'],...(j.prep?[['prep','Prep']]:[]),['timeline','Timeline']];
  const previous=d.querySelector('.dbody');
  const same=d.dataset.job===j.id&&d.dataset.tab===S.tab;
  const priorStep=same?Number(previous?.querySelector('.hyro-path')?.dataset.step):NaN;
  const oldMeter=same?d.querySelector('.hyro-progress i'):null;
  const before=oldMeter?.style.width;
  const oldRect=oldMeter?.getBoundingClientRect();
  const offset=same?previous?.scrollTop:0;
  const focused=d.contains(document.activeElement)?document.activeElement.dataset.act:null;
  const completed=same?d.querySelectorAll('.steps .done').length:0;
  const folds=same?openFolds(d):new Set();
  d.dataset.job=j.id;d.dataset.tab=S.tab;
  let body='';
  if(busy||(j.progress&&!(j.progress.done||[]).includes('queue')&&j.progress.error)){body=`<h3 style="font-size:17px">${busy?'Hyro is working on this':'Paused partway'}</h3><p class="muted small">${busy?'Hyro works on the server. Each step saves as it finishes, so you can close this, even your phone, and come back.':'Progress is saved. Pick up where it stopped.'}</p>${preparationMeter(j)}${stepsHtml(j)}${!busy?`<div class="cta"><button class="btn pri" data-act="resume:${esc(j.id)}">Continue</button></div>`:''}<hr style="border:0;border-top:1px solid var(--line);margin:22px 0">`}
  if(S.tab==='overview'){const sc=j.score?.parts,why=j.score?.why||{},R=j.requirements||[],gaps=R.filter(r=>r.status==='gap'),near=R.filter(r=>r.status==='transferable').length,ok=R.length-gaps.length-near;
    const req=r=>`<div class="req"><i class="${esc(r.status==='proven'?'met':r.status)}"></i><div>${esc(r.text)}${r.kind==='must'?' <span class="tag">Must have</span>':''}<small>${esc(r.evidence||'')}</small></div></div>`;
    const facts=[['Pay',G.pay(j.pay?.text)],['Where',G.place(j.location)],['Next',j.nextStep?G.first(j.nextStep)+(j.nextDate>=today()?', '+fmtDate(j.nextDate):''):'']].filter(r=>r[1]);
    const all=[['Pay',j.pay?.text],['Location',j.location],['Work mode',j.workMode],['Type',j.employmentType],['Posted',j.postedAt?fmtDate(j.postedAt):''],['Closes',j.closingDate],['Req ID',j.reqId],['Source',j.source],['Next step',j.nextStep]].filter(r=>r[1]);
    body+=`${busy?'':progressLine(j.stage)}
    ${s!=null?`<div class="fitPanel"><strong style="--fit:${Math.max(0,Math.min(100,s))}%"><span>${esc(s)}</span></strong><div><b>${s>=80?'Strong match':s>=60?'Worth a look':'Stretch role'}</b>${R.length?`<br>You meet ${ok} of ${R.length} requirements${near?`, and ${near} more ${near===1?'is':'are'} close`:''}`:''}</div></div>`:''}
    ${facts.length?`<dl class="glance">${facts.map(([a,b])=>`<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`:''}
    ${j.eligibility?.knockouts?.length?`<div class="sec"><h3>${j.eligibility.status==='blocked'?'This could rule you out':'Check you’re eligible'}</h3>${j.eligibility.knockouts.map(k=>`<div class="req"><i class="${k.severity==='blocker'?'gap':'transferable'}"></i><div>${esc(k.text)}</div></div>`).join('')}</div>`:''}
    ${j.summary?`<div class="sec"><h3>What you’d do</h3><p>${esc(j.summary)}</p></div>`:''}
    ${j.angle?`<div class="sec"><h3>Lead with this</h3><p>${esc(j.angle)}</p></div>`:''}
    ${j.risk?`<div class="sec"><h3>Watch for</h3><p>${esc(j.risk)}</p></div>`:''}
    ${j.notes?`<div class="sec"><h3>Good to know</h3>${notesHtml(j.notes)}</div>`:''}
    ${gaps.length?`<div class="sec"><h3>${gaps.length===1?'One gap':gaps.length+' gaps'}</h3>${gaps.map(req).join('')}</div>`:''}
    <div class="folds">
    ${ok+near>0?`<details><summary>What you bring <small>${ok+near}</small></summary>${R.filter(r=>r.status!=='gap').map(req).join('')}</details>`:''}
    ${sc?`<details><summary>How the score adds up</summary><div class="bars">${Object.keys(WEIGHTS).map(k=>`<div class="barrow"><span>${WLABEL[k]}</span><div class="track"><div class="fill" style="width:${Math.round((sc[k]||0)/WEIGHTS[k]*100)}%;background:${(sc[k]||0)/WEIGHTS[k]<.5?'var(--warn)':'var(--ink)'}"></div></div><span class="v">${Math.round(sc[k]||0)}/${WEIGHTS[k]}</span></div>`).join('')}</div>${Object.entries(why).map(([k,v])=>v?`<p class="small"><b>${esc(WLABEL[k]||k)}:</b> ${esc(v)}</p>`:'').join('')}<p class="small muted">Hyro's own ranking, not an employer's ATS score.</p></details>`:''}
    ${j.keywords?.length?`<details><summary>Keywords <small>${j.keywords.length}</small></summary><div class="chips">${j.keywords.map(k=>`<span class="tag">${esc(k)}</span>`).join('')}</div></details>`:''}
    ${all.length?`<details><summary>Full details</summary><table><tbody>${all.map(([a,b])=>`<tr><td class="muted" style="width:110px">${a}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></details>`:''}
    </div>${sc?'':`<button class="btn sm" data-act="evaluate:${esc(j.id)}" ${busy?'disabled':''}>${s!=null?'Score it again':'Score this job'}</button>`}`}
  if(S.tab==='docs'){const c=j.content,f=j.files||{};
    body+=`<div class="cta" style="margin-top:0">${c?`<button class="btn" data-act="docx:resume:${esc(j.id)}">${ico('down')} Resume .docx</button><button class="btn" data-act="docx:letter:${esc(j.id)}">${ico('down')} Cover letter .docx</button>`:''}${safe(f.resumePdf)?`<a class="btn" href="${esc(safe(f.resumePdf))}" target="_blank" rel="noopener">${ico('doc')} Resume PDF</a>`:''}${safe(f.letterPdf)?`<a class="btn" href="${esc(safe(f.letterPdf))}" target="_blank" rel="noopener">${ico('doc')} Letter PDF</a>`:''}</div>
    ${j.warnings?.length?`<div class="note" style="border-color:var(--warn)"><b>Check before sending:</b> ${j.warnings.map(esc).join(' · ')}</div>`:''}
    ${c?`<div class="field"><div class="lab">Want a change?</div><div style="display:flex;gap:8px"><input class="inp" id="rev" placeholder="e.g. shorten the letter" aria-label="Change request"><button class="btn dark" data-act="revise:${esc(j.id)}" ${busy?'disabled':''}>Revise</button></div></div>
    <h3 style="margin:22px 0 10px;font-size:16px">Resume</h3>${resumeHtml(c)}<h3 style="margin:26px 0 10px;font-size:16px">Cover letter</h3>${letterHtml(c)}`
    :(f.resumePdf?`<p class="muted">Your PDFs are in Drive. Rebuild them here to edit them and get screening answers.</p><button class="btn" data-act="prep:${esc(j.id)}" ${busy?'disabled':''}>Rebuild in Hyro</button>`:empty('No documents yet','Prepare the package and Hyro writes both.'))}`}
  if(S.tab==='answers'){const A=j.answers||[];body+=A.length?A.map((a,i)=>`<div class="qa"><b>${esc(a.q)}</b><p>${esc(a.a)}</p><div class="row"><button class="btn sm ghost" data-act="cpans:${esc(j.id)}:${i}">${ico('copy')} Copy</button></div></div>`).join('')+`<button class="btn" data-act="cpall:${esc(j.id)}">${ico('copy')} Copy all answers</button>`:empty('No screening answers yet','They are written with the package.')}
  if(S.tab==='people'){const o=j.outreach||{};
    body+=jobPeople(j);
    if(o.peerAsk||o.followUp)body+=`<details class="more"><summary>Saved messages</summary>${[['After a peer accepts: referral ask',o.peerAsk],['After the manager accepts',o.managerAfter],['One follow-up, 5–7 days later',o.followUp]].filter(x=>x[1]).map(([t,m],i)=>`<div class="qa"><b>${t}</b><p>${esc(m)}</p><div class="row"><button class="btn sm ghost" data-act="cptext:${esc(j.id)}:${i}">${ico('copy')} Copy</button></div></div>`).join('')}</details>`}
  if(S.tab==='prep'&&j.prep){const p=j.prep;body+=`${p.cheat?`<div class="card soft"><b>Cheat sheet</b><p style="white-space:pre-wrap;margin:6px 0 0">${esc(p.cheat)}</p></div>`:''}${p.overview?`<div class="sec"><h2 style="font-size:17px">Company</h2><p>${esc(p.overview)}</p></div>`:''}${(p.talkingPoints||[]).length?`<div class="sec"><h2 style="font-size:17px">Talking points</h2><ul>${p.talkingPoints.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>`:''}<div class="sec"><h2 style="font-size:17px">Likely questions</h2>${(p.questions||[]).map(q=>`<details class="ask"><summary>${esc(q.q)}</summary>${q.why?`<p class="muted small">${esc(q.why)}</p>`:''}<p>${esc(q.answer||'')}</p></details>`).join('')}</div>${(p.weaknesses||[]).length?`<div class="sec"><h2 style="font-size:17px">Soft spots and how to answer</h2>${p.weaknesses.map(w=>`<div class="qa"><b>${esc(w.w)}</b><p>${esc(w.response)}</p></div>`).join('')}</div>`:''}${(p.ask||[]).length?`<div class="sec"><h2 style="font-size:17px">Questions to ask them</h2><ul>${p.ask.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>`:''}${p.thankYou?`<div class="sec"><h2 style="font-size:17px">Thank-you note</h2><div class="qa"><p>${esc(p.thankYou)}</p><div class="row"><button class="btn sm ghost" data-act="cpty:${esc(j.id)}">${ico('copy')} Copy</button></div></div></div>`:''}`}
  if(S.tab==='timeline'){const T=[...(j.timeline||[])].reverse();body+=T.length?`<ul class="feed">${T.map(t=>`<li><time>${esc(fmtDate(t.at))}</time><span>${esc(t.text)}</span></li>`).join('')}</ul>`:'<p class="muted">No events yet.</p>'}
  const st=j.stage;let foot='';
  if(RADAR.includes(st))foot=`<button class="btn pri" data-act="prep:${esc(j.id)}" ${busy?'disabled':''}>Prepare package</button><button class="btn" data-act="arch:${esc(j.id)}">Archive</button>`;
  else if(st==='review')foot=S.tab==='docs'
    ?`<button class="btn pri" data-act="approve:${esc(j.id)}">Approve package</button><span class="small muted">This won’t submit it.</span>`
    :`<button class="btn pri" data-act="tab:docs">Review documents ${ico('arrow')}</button><button class="btn ghost" data-act="approve:${esc(j.id)}">Approve package</button>`;
  else if(st==='ready')foot=`${safe(j.applyUrl||j.url)?`<a class="btn" href="${esc(safe(j.applyUrl||j.url))}" target="_blank" rel="noopener">${ico('ext')} Open posting</a>`:''}<button class="btn" data-act="fill:${esc(j.id)}">${ico('form')} Fill with Hyro</button><button class="btn pri" data-act="submitted:${esc(j.id)}">${ico('check')} I submitted it</button>`;
  else if(['interviewing','final'].includes(st)&&S.tab!=='prep')foot=`<button class="btn pri" data-act="prepack:${esc(j.id)}" ${busy?'disabled':''}>${j.prep?'Open prep':'Build prep pack'} ${ico('arrow')}</button>`;
  else if(st==='verify')foot=`<button class="btn pri" data-act="submitted:${esc(j.id)}">Confirm it went through</button>`;
  foot+=`<span style="flex:1"></span><select class="inp" style="width:auto;min-height:44px;padding:6px 10px" data-stage="${esc(j.id)}" aria-label="Status">${STAGES.map(([k,l])=>`<option value="${k}" ${k===st?'selected':''}>${l}</option>`).join('')}</select>${!CLOSED.includes(st)&&!SENT.includes(st)?`<button class="btn ghost" data-act="snooze:${esc(j.id)}">Snooze</button>`:''}`;
  d.innerHTML=`<div class="dhead"><div style="display:flex;justify-content:space-between;gap:12px"><div><div class="co">${esc(j.company)}${safe(j.url)?` <a href="${esc(safe(j.url))}" target="_blank" rel="noopener" class="faint">See posting</a>`:''}</div><h2>${esc(j.title)}</h2><div class="meta" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${s!=null&&S.tab!=='overview'?`<span class="tag ${s>=80?'acc':''}">Score ${s}</span>`:''}${payTag(j)}<span class="tag">${esc(STAGE[st]||st)}</span>${j.family?`<span class="tag">${esc(FAMILY[j.family]||j.family)}</span>`:''}</div></div><button class="x" data-act="close" aria-label="Close">×</button></div>
  <div class="tabs" role="tablist" aria-label="Job sections">${tabs.map(([k,l])=>`<button class="tab" role="tab" id="section-${k}" aria-controls="jobPanel" tabindex="${S.tab===k?0:-1}" aria-selected="${S.tab===k}" data-act="tab:${k}">${l}</button>`).join('')}</div></div>
  <div class="dbody" id="jobPanel" role="tabpanel" tabindex="0" aria-labelledby="section-${S.tab}">${body}</div><div class="dfoot">${foot}</div>`;
  reopen(d,folds);

  const meter=d.querySelector('.hyro-progress i');
  if(before&&meter&&before!==meter.style.width&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    meter.animate?.([{width:before},{width:meter.style.width}],{duration:270,easing:'ease-out'});
  }
  d.querySelector('.dbody').scrollTop=offset||0;
  advancePath(d,priorStep,oldRect);
  const tab=d.querySelector('[aria-selected=true]');
  if(tab)d.querySelector('.tabs').scrollLeft=tab.offsetLeft-18;
  if(focused){
    const next=focused.startsWith('tab:')?tab:d.querySelector(`[data-act="${CSS.escape(focused)}"]`);
    (next||tab)?.focus({preventScroll:true});
  }
  if(same)d.querySelectorAll('.steps .done i').forEach((icon,i)=>{if(i>=completed)icon.classList.add('earned')});

}
function resumeHtml(c){const r=c.resume,cd=c.candidate;return `<div class="paper"><div class="nm">${esc(String(cd.name).toUpperCase())}</div><div class="ct">${cd.contact.map(x=>esc(x.text)).join('  |  ')}</div><div class="hl">${esc(r.headline)}</div>${r.stats?.length?`<div class="st">${r.stats.map(([n,l])=>`<div><b>${esc(n)}</b><span>${esc(l)}</span></div>`).join('')}</div>`:''}<h4>SUMMARY</h4><p>${esc(r.summary)}</p><h4>EXPERIENCE</h4>${r.roles.map(x=>`<div class="rl"><b>${esc(x.title)} | <span>${esc(x.org)}</span></b><em>${esc(x.dates)}</em></div>${x.desc?`<div style="color:#595959;font-style:italic">${esc(x.desc)}</div>`:''}<ul>${x.bullets.map(b=>`<li>${esc(b)}</li>`).join('')}</ul>`).join('')}${(r.projects||[]).length?`<h4>PROJECTS</h4>${r.projects.map(x=>`<div class="rl"><b>${esc(x.title)} | <span>${esc(x.org)}</span></b><em>${esc(x.dates||'')}</em></div><ul>${x.bullets.map(b=>`<li>${esc(b)}</li>`).join('')}</ul>`).join('')}`:''}<h4>EDUCATION</h4><div class="rl"><b>${esc(r.education.degree)} | <span>${esc(r.education.school)}</span></b><em>${esc(r.education.location||'')}</em></div><div style="color:#595959;font-style:italic">${esc(r.education.detail||'')}</div><h4>SKILLS</h4>${r.skills.map(([l,t])=>`<div><b>${esc(l)}:</b> ${esc(t)}</div>`).join('')}</div>`}
function letterHtml(c){const l=c.letter,cd=c.candidate;if(!l)return'';return `<div class="paper"><div class="nm">${esc(String(cd.name).toUpperCase())}</div><div class="ct" style="border-bottom:1.5px solid #1f4e79;padding-bottom:8px">${cd.contact.map(x=>esc(x.text)).join('  |  ')}</div><p style="margin-top:16px">${esc(l.date)}</p><p>${(l.recipient||[]).map(esc).join('<br>')}</p><p><b>Re: ${esc(l.re)}</b></p><p>${esc(l.greeting)}</p>${l.hook?`<div class="hook"><b>${esc(l.hook[0])}</b> ${esc(l.hook[1]||'')}</div>`:''}${l.stats?.length?`<div class="st">${l.stats.map(([n,x])=>`<div><b>${esc(n)}</b><span>${esc(x)}</span></div>`).join('')}</div>`:''}${l.paragraphs.map(p=>`<p>${esc(p)}</p>`).join('')}<p>${esc(l.closing||'Sincerely,')}</p><p><b>${esc(cd.signature)}</b></p></div>`}

/* ---------- focus mode ---------- */
let fi=0;
function focusView(){
  const q=queue();
  if(!q.length)return `<section data-view="focus" class="focus"><h1>All caught up.</h1><p>Nothing left to review or submit.</p><div class="cta"><button class="btn pri" data-go="radar">Browse Radar</button><button class="btn" data-go="home">Back home</button></div></section>`;
  if(fi>=q.length)fi=0;
  const j=q[fi],f=j.files||{},review=j.stage==='review';
  const id=esc(j.id),url=safe(j.applyUrl||j.url);
  return `<section data-view="focus" class="focus">
    <div class="focusTop"><span class="eyebrow">Focus mode</span><button class="btn ghost" data-go="home">Exit <span class="kbd">Esc</span></button></div>
    <h1>One thing at a time.</h1>
    <p class="muted">${review?'Read it, then approve it.':'Your documents are ready to send.'}</p>
    <div class="sheet" data-stack="${Math.min(2,q.length-fi-1)}">
      <div class="meter"><i style="width:${100*(fi+1)/q.length}%"></i></div>
      <div class="eyebrow">${fi+1} / ${q.length} · ${review?'Review':'Ready to submit'}</div>
      <h2>${esc(j.title)}</h2>
      <div class="identity">${companyMark(j.company)}<div><b>${esc(j.company)}</b><small>${esc([G.place(j.location),G.pay(j.pay?.text),scoreOf(j)!=null?'Fit '+scoreOf(j):''].filter(Boolean).join(' · '))}</small></div></div>
      ${j.nextStep?`<p>${esc(G.first(j.nextStep))}</p>`:''}
      ${j.angle||j.notes?`<p class="muted">${esc(G.first(j.angle||j.notes))}</p>`:''}
      <div class="cta">${review?`<button class="btn pri" data-act="reviewdocs:${id}">Review documents ${ico('arrow')}</button>`:''}
        ${url?`<a class="btn ${review?'ghost':'pri'}" href="${esc(url)}" target="_blank" rel="noopener">${ico('ext')} Open application</a>`:''}
        <button class="btn ${review?'ghost':url?'':'pri'}" data-act="fill:${id}">${ico('form')} Fill with Hyro</button>
      </div>
      <details><summary>Documents and submission record</summary>
  <div class="cta">${safe(f.resumePdf)?`<a class="btn" href="${esc(safe(f.resumePdf))}" target="_blank" rel="noopener">${ico('doc')} Resume</a>`:j.content?`<button class="btn" data-act="docx:resume:${esc(j.id)}">${ico('down')} Resume</button>`:''}${safe(f.letterPdf)?`<a class="btn" href="${esc(safe(f.letterPdf))}" target="_blank" rel="noopener">${ico('doc')} Cover letter</a>`:j.content?`<button class="btn" data-act="docx:letter:${esc(j.id)}">${ico('down')} Cover letter</button>`:''}${j.answers?.length?`<button class="btn" data-act="cpall:${esc(j.id)}">${ico('copy')} Answers</button>`:''}<button class="btn ghost" data-open="${esc(j.id)}">Details</button></div>
      <button class="btn ghost" data-act="submitted:${id}">${ico('check')} I submitted it</button></details>
    </div>
    <div class="cta"><button class="btn ghost sm" data-act="snooze:${id}">Snooze a day</button><button class="btn ghost sm" data-act="skip:${id}">Not for me</button><button class="btn sm" data-act="fnext">Next ${ico('arrow')}</button></div>
    <p class="small muted keys"><span class="kbd">S</span> Record submission · <span class="kbd">C</span> Fill · <span class="kbd">→</span> Next</p></section>`}

/* ---------- modals ---------- */
function openModal(html){
  const box=$('#mbox'),modal=$('#modal');
  if(!modal.classList.contains('on'))modalTrigger=document.activeElement;
  box.innerHTML=html;box.scrollTop=0;
  modal.setAttribute('aria-label',box.querySelector('h2')?.textContent||'Hyro');
  modal.classList.add('on');syncLayers();
  box.focus({preventScroll:true});
}
function closeModal(){
  if(!$('#modal').classList.contains('on'))return;
  $('#modal').classList.remove('on');$('#mbox').innerHTML='';
  syncLayers();restoreTrigger(modalTrigger);
}
function openOnboarding(){location.href='/onboarding'}

function openSettings(){const st=S.settings||{},A=st.automations||[];const SC={planned:['Planned',''],configured:['Configured','info'],running:['Running','ok'],completed:['Completed','ok'],blocked:['Blocked','warn'],failed:['Failed','bad'],awaiting:['Awaiting your OK','warn']};
  openModal(`<h2>Autopilot</h2>
  <div class="field"><div class="lab">Mode</div><div class="chips">${[['manual','Manual'],['assisted','Assisted'],['autopilot','Autopilot']].map(([k,l])=>`<button class="chip" aria-pressed="${(st.mode||'assisted')===k}" data-act="setmode:${k}">${l}</button>`).join('')}</div>
  <p class="hint" style="margin-top:8px">${{manual:'Hyro prepares everything. You submit it yourself.',assisted:'Hyro prepares everything and fills supported forms, then waits for your yes before each Submit.',autopilot:'Hyro may submit without asking, only on approved portals and within your rules. No portal is approved yet, so it still asks every time. Needs your authenticator code.'}[st.mode||'assisted']}</p></div>
  <div class="field" style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><div class="lab" style="margin:0">Pause everything</div><p class="hint" style="margin:4px 0 0">Stops all background work.</p></div><button class="switch" role="switch" aria-checked="${!!st.paused}" data-act="pause2" aria-label="Pause"></button></div>
  <div class="two"><div class="field"><label for="s_limit">Applications to prepare a day</label><input class="inp" id="s_limit" type="number" min="0" max="25" value="${esc(st.dailyLimit??5)}"></div><div class="field"><label for="s_thr">Only if they score at least</label><input class="inp" id="s_thr" type="number" min="50" max="100" value="${esc(st.threshold??75)}"></div></div>
  <div class="field"><label for="s_start">Search started on</label><input class="inp" id="s_start" type="date" value="${esc(st.missionStart||today())}"></div>
  <button class="btn" data-act="saveset">Save settings</button>
  <details class="more"><summary>What’s running <small>${A.filter(a=>a.status==='running'||a.status==='completed').length} of ${A.length}</small></summary>${A.length?A.map(a=>{const [l,c]=SC[a.status]||[a.status,''];return `<div class="strip"><div class="t"><b>${esc(a.name)}</b><span>${esc(a.note||'')}${a.last?' · last run '+esc(ago(a.last)):''}</span></div><span class="tag ${c}">${esc(l)}</span></div>`}).join(''):'<p class="muted small">No automations recorded yet.</p>'}
  ${S.runs.length?`<details style="margin-top:12px"><summary class="small muted" style="cursor:pointer">Execution log (${S.runs.length})</summary><ul class="feed">${S.runs.slice(0,30).map(r=>`<li><time>${esc(ago(r.at))}</time><span><b>${esc(r.kind||'run')}</b> · ${esc(r.status||'')} · ${esc(r.summary||'')}</span></li>`).join('')}</ul></details>`:''}</details>
  <div class="sec"><h2 style="font-size:17px">Your data</h2><div class="cta" style="margin-top:0"><button class="btn" data-act="backup">${ico('down')} Download everything</button><button class="btn" data-act="export">${ico('down')} Export applications (CSV)</button><button class="btn" data-act="facts">Your facts</button><button class="btn" data-act="onboard">Edit profile and preferences</button><label class="btn" role="button" tabindex="0">Import a Hyro backup<input type="file" id="impfile" accept="application/json,.json" hidden></label><span id="inst"></span></div></div>
  <div class="sec"><h2 style="font-size:17px">Account and security</h2><p class="muted small" style="margin-top:0">${esc(S.meta.user?.email||'')} · ${S.meta.user?.mfa?'Authenticator on':'<b>Authenticator not set up</b>'}</p><div class="cta" style="margin-top:0"><a class="btn" href="/settings/security">Security, devices and account</a><a class="btn" href="/settings/connect">Connected portals</a><a class="btn ghost" href="/legal/privacy" target="_blank">Privacy</a><form method="post" action="/auth/signout" style="display:inline"><button class="btn ghost">Sign out</button></form></div></div>
  <div class="cta"><button class="btn ghost" data-act="mclose">Close</button></div>`);
  if(installPrompt){const e=$('#inst');if(e)e.innerHTML='<button class="btn" data-act="install">Install the app</button>'}}

/* ---------- Your facts: fix, hide or remove one at a time ---------- */
let FD=null,FX={};
async function openFacts(){FX={};openModal('<h2>Your facts</h2><p class="muted">Loading…</p>');
  try{FD=await api('facts');drawFacts()}catch(e){openModal(`<h2>Your facts</h2><p>${esc(e.message||e)}</p><div class="cta"><button class="btn" data-act="facts">Try again</button><button class="btn ghost" data-act="mclose">Close</button></div>`)}}
async function factChange(id,patch,said){const b=document.activeElement;if(b?.dataset?.act)b.disabled=true;
  try{await api('facts/'+id,patch||undefined,patch?'PATCH':'DELETE');FD=await api('facts');FX={};drawFacts();toast(said)}catch(e){if(b)b.disabled=false;toast(e.message||String(e))}}
function drawFacts(){const box=$('#mbox'),at=box.scrollTop,L=FD.facts,say=f=>f.kind==='metric'?`${f.metricValue||''} ${f.metricLabel||f.text}`.trim():f.text;
  const row=f=>FX.id===f.id?`<div class="fact on">${FX.ask?`<p><b>Remove this for good?</b><br>${esc(say(f))}</p><p class="hint">Running setup again or restoring a backup won’t bring it back.</p><div class="cta"><button class="btn pri" data-act="factremove:${f.id}">Remove</button><button class="btn ghost" data-act="factedit:${f.id}">Keep it</button></div>`
    :`${f.kind==='metric'?`<div class="two"><div class="field"><label for="fval">Number</label><input class="inp" id="fval" maxlength="40" value="${esc(f.metricValue||'')}"></div><div class="field"><label for="flabel">What it measures</label><input class="inp" id="flabel" maxlength="160" value="${esc(f.metricLabel||'')}"></div></div>`:`<label for="ftext" class="visuallyHidden">What really happened</label><textarea class="inp" id="ftext" rows="3" maxlength="1000">${esc(f.text)}</textarea>`}
      <div class="cta"><button class="btn pri" data-act="factsave:${f.id}">Save</button><button class="btn" data-act="${f.use==='private'?'factuse':'factprivate'}:${f.id}">${f.use==='private'?'Use it again':'Keep it private'}</button><button class="btn" data-act="factask:${f.id}">Remove</button><button class="btn ghost" data-act="factstop">Cancel</button></div>`}</div>`
    :`<div class="fact"><p>${esc(say(f))}${f.use==='private'?' <span class="tag">Private</span>':''}</p><button class="btn sm ghost" data-act="factedit:${f.id}" aria-label="Edit: ${esc(say(f))}">Edit</button></div>`;
  const clash=L.filter(f=>f.status==='needs_answer').map(f=>[L.find(x=>x.id===f.conflictsWith),f]).filter(p=>p[0]),busy=new Set(clash.flat().map(f=>f.id)),rest=L.filter(f=>!busy.has(f.id));
  const known=new Set(FD.experiences.map(e=>e.id)),group=(t,a)=>a.length?`<section class="factset"><h3>${esc(t)}</h3>${a.map(row).join('')}</section>`:'';
  box.innerHTML=`<h2>Your facts</h2><p class="muted" style="margin-top:0">This is what Hyro writes from. Fix or remove anything that isn’t right.</p>
  ${clash.map(p=>`<div class="note"><b>Which is right?</b><div class="cta">${p.map(f=>`<button class="btn" data-act="factright:${f.id}">${esc(say(f))}</button>`).join('')}</div></div>`).join('')}
  ${FD.experiences.map(e=>group([e.title,e.organization].filter(Boolean).join(', '),rest.filter(f=>f.experienceId===e.id&&f.kind!=='not_on_record'))).join('')}
  ${group('Everything else',rest.filter(f=>!known.has(f.experienceId)&&f.kind!=='not_on_record'))}${group('Hyro never claims these',rest.filter(f=>f.kind==='not_on_record'))}
  ${L.length?'':'<p>Nothing yet. Add your resume in setup and it shows up here.</p>'}
  <div class="cta"><button class="btn ghost" data-act="mclose">Close</button></div>`;box.scrollTop=at}

function openFeedback(jobId){openModal(`<h2>Make Hyro better</h2><p class="muted" style="margin-top:0">What’s annoying, missing or great? You’ll see what changed under Insights.</p>
  <div class="chips" id="fbarea">${['Something broke','Too much work for me','Documents','Outreach','Job matches','Idea','Love this'].map((a,i)=>`<button class="chip" aria-pressed="${i===0?'false':'false'}" data-fba="${esc(a)}">${a}</button>`).join('')}</div>
  <div class="field"><textarea class="inp" id="fbtext" placeholder="Say it however it comes out."></textarea></div>
  <div class="cta"><button class="btn pri" data-act="fbsave${jobId?':'+esc(jobId):''}">Send to Hyro</button><button class="btn ghost" data-act="mclose">Cancel</button></div>`)}
async function saveFB(jobId){const t=$('#fbtext')?.value.trim();if(!t){toast('Write a few words first');return}const area=[...document.querySelectorAll('[data-fba][aria-pressed=true]')].map(b=>b.dataset.fba);
  try{await db.doc('feedback/'+uid()).set({at:nowISO(),text:t,area,view:S.view,jobId:jobId||S.sel||null,status:'new'});closeModal();toast('Got it. Hyro will act on this.');usage('feedback')}catch(e){toast('Could not save feedback')}}

function openEvidence(id){const j=S.jobs.get(id);openModal(`<h2>Submitted to ${esc(j.company)}?</h2><p class="muted" style="margin-top:0">How do you know it went through?</p>
  <div class="chips" style="flex-direction:column;align-items:stretch">${[['page','I saw the confirmation page'],['email','I got a confirmation email'],['unsure','Not sure it went through']].map(([k,l],i)=>`<button class="chip" style="text-align:left;padding:11px 14px;font-size:15px" aria-pressed="${i===0}" data-ev="${k}">${l}</button>`).join('')}</div>
  <div class="field"><label for="evtxt">Confirmation number or note (optional)</label><input class="inp" id="evtxt"></div>
  <div class="cta"><button class="btn pri" data-act="evsave:${esc(id)}">Save</button><button class="btn ghost" data-act="mclose">Cancel</button></div>`)}
async function saveEvidence(id){const j=S.jobs.get(id);const k=document.querySelector('[data-ev][aria-pressed=true]')?.dataset.ev||'unsure';const note=$('#evtxt')?.value.trim()||'';
  try{const r=await api('jobs/'+id+'/submitted',{kind:k,note});closeModal();usage('submitted');await db.refresh();toast(r.ok?`Submitted to ${j.company}. Follow up ${fmtDate(addDays(today(),7))}.`:'Marked for verification.');
    if(r.ok){const icon=document.createElement('span');icon.className='earned';icon.innerHTML=ico('check');$('#toast').prepend(icon)}
    if(S.view==='focus')render()}catch(e){toast(e.message||String(e))}}

/* ---------- Hyro server ---------- */
async function runPipeline(id,full=true){if(S.run[id])return;S.run[id]='queued';S.runAt[id]=Date.now();renderDrawer();schedule();
  try{await api('jobs/'+id+'/run',{full});db.refresh(true);usage(full?'prepare':'evaluate')}catch(e){delete S.run[id];renderDrawer();schedule();toast(e.message||String(e))}}
const fileB64=f=>new Promise((res,rej)=>{if(f.size>2e6){rej(new Error('Screenshots must be under 2 MB'));return}const r=new FileReader();r.onload=()=>res({media_type:f.type==='image/jpg'?'image/jpeg':f.type,data:String(r.result).split(',')[1]});r.onerror=()=>rej(new Error('Could not read the screenshot'));r.readAsDataURL(f)});
async function processInput(){const t=$('#qa').value.trim();const imgs=S.img.home||[];if(!t&&!imgs.length){toast('Paste a job link, description or screenshot first');$('#qa').focus();return}
  usage('process');const urlm=t.match(/https?:\/\/[^\s<>"]+/);
  if(!imgs.length&&!urlm&&t.length<300){findRoles(t);return}
  const btn=$('#qago');if(btn)btn.disabled=true;
  try{const images=imgs.length?await Promise.all(imgs.map(fileB64)):[];const r=await api('jobs',{text:t,images});S.img.home=[];$('#imgn').textContent='Screenshot';$('#qa').value='';
    if(r.duplicate)toast('Already tracking this one');else{S.run[r.id]='extract';S.runAt[r.id]=Date.now()}await db.refresh(true);openJob(r.id)}
  catch(e){toast(e.message||String(e))}finally{if(btn)btn.disabled=false}}
async function findRoles(q){openModal(`<h2>Finding roles</h2><p class="muted" style="margin-top:0">Searching for “${esc(q)}”…</p><ol class="steps"><li class="run"><i></i>Searching job boards and career sites, then checking each posting is still open</li></ol>`);
  try{const r=await api('discover',{query:q});const L=(r.jobs||[]).filter(x=>x&&x.company&&x.title&&safe(x.url));S.found=L;
    openModal(`<h2>${L.length} posting${L.length===1?'':'s'} found</h2><p class="muted" style="margin-top:0">For “${esc(q)}”. Add the ones worth scoring to Radar.</p>${L.length?L.map((x,i)=>`<div class="strip"><div class="t"><b>${esc(x.company)} · ${esc(x.title)}</b><span>${esc([x.location,x.payText,x.postedDate?'Posted '+fmtDate(x.postedDate):'Date unknown',x.open===true?'Checked open':''].filter(Boolean).join(' · '))}</span><span class="faint small" style="display:block">${esc(x.why||'')}</span></div><a class="btn sm ghost" href="${esc(safe(x.url))}" target="_blank" rel="noopener">${ico('ext')}</a><button class="btn sm" data-act="addfound:${i}">Add</button></div>`).join(''):'<p>Nothing solid came back. Try a broader search or paste a posting.</p>'}<div class="cta">${L.length?`<button class="btn pri" data-act="addallfound">Add all and score them</button>`:''}<button class="btn ghost" data-act="mclose">Close</button></div>`)}
  catch(e){openModal(`<h2>Search didn't finish</h2><p>${esc(e.message||e)}</p><div class="cta"><button class="btn" data-act="mclose">Close</button></div>`)}}
async function addFound(i,score){const x=(S.found||[])[i];if(!x||x.added)return;const dup=jobs().find(j=>j.url===x.url||(j.company===x.company&&j.title===x.title));if(dup){x.added=1;toast('Already tracking '+x.company);return}
  try{const r=await api('discover/add',{items:[x],score});x.added=1;await db.refresh(true);return r.ids?.[0]}catch(e){toast(e.message||String(e))}}
async function addAllFound(){const L=(S.found||[]).filter(x=>!x.added&&!jobs().some(j=>j.url===x.url));if(!L.length)return 0;const r=await api('discover/add',{items:L.slice(0,10),score:true});L.forEach(x=>x.added=1);await db.refresh(true);return (r.ids||[]).length}
async function saveFile(filename,blob){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
async function downloadDoc(kind,id){const j=S.jobs.get(id);if(!j?.content){toast('No document yet');return}toast('Building '+(kind==='resume'?'resume':'cover letter')+'…');
  try{const r=await fetch('/api/jobs/'+id+'/docx?kind='+kind,{credentials:'same-origin'});if(!r.ok)throw new Error('Could not build the document');const cd=r.headers.get('content-disposition')||'';const name=(cd.match(/filename="([^"]+)"/)||[])[1]||'document.docx';await saveFile(name,await r.blob());usage('download')}catch(e){toast(e.message||String(e))}}
async function revise(id){const j=S.jobs.get(id),inst=$('#rev')?.value.trim();if(!inst){toast('Say what to change');return}if(S.run[id])return;S.run[id]='resume';toast('Revising…');renderDrawer();
  try{const r=await api('jobs/'+id+'/revise',{instruction:inst});delete S.run[id];await db.refresh(true);toast('Revised'+(r.changed?': '+r.changed.slice(0,80):''));usage('revise');renderDrawer()}
  catch(e){delete S.run[id];renderDrawer();toast(e.message||String(e))}}
async function buildPrep(id){const j=S.jobs.get(id);if(j.prep){openJob(id,'prep');return}if(S.run[id])return;S.run[id]='prep';toast('Building your prep pack…');
  try{await api('jobs/'+id+'/prep',{});delete S.run[id];await db.refresh(true);openJob(id,'prep');usage('prep')}catch(e){delete S.run[id];toast(e.message||String(e))}}
async function fillWithHyro(id){try{await api('jobs/'+id+'/fill',{});toast('Hyro is filling the form in a sealed browser. It will ask you before Submit.');usage('fill');db.refresh(true)}catch(e){toast(e.message||String(e))}}
let PR=null;
function practice(){const j=queue()[0]||jobs().filter(x=>SENT.includes(x.stage))[0];if(!j){toast('Add or prepare a job first');return}PR={j,msgs:[],out:[]};drawPR(true)}
async function drawPR(first){const box=()=>openModal(`<h2>Mock interview · ${esc(PR.j.company)}</h2><div id="prlog" style="max-height:52vh;overflow:auto">${PR.out.map(m=>`<div class="qa" style="${m.me?'background:var(--panel)':''}"><b>${m.me?'You':'Interviewer'}</b><p>${esc(m.t)}</p></div>`).join('')}${PR.busy?'<p class="muted">Thinking…</p>':''}</div><div class="field"><textarea class="inp" id="prin" placeholder="Answer out loud first, then type the gist…"></textarea></div><div class="cta"><button class="btn pri" data-act="prsend" ${PR.busy?'disabled':''}>Answer</button><button class="btn ghost" data-act="mclose">End</button></div>`);
  if(first){PR.busy=1;box();try{const r=await api('practice',{jobId:PR.j.id,messages:[]});PR.msgs.push({role:'user',content:'Start now with a one-line welcome and question 1.'},{role:'assistant',content:r.text});PR.out.push({t:r.text})}catch(e){PR.out.push({t:'Could not start: '+(e.message||e)})}PR.busy=0}box();const l=$('#prlog');if(l)l.scrollTop=l.scrollHeight}
async function prSend(){const t=$('#prin')?.value.trim();if(!t||PR.busy)return;PR.out.push({t,me:1});PR.msgs.push({role:'user',content:t});PR.busy=1;drawPR();
  try{const r=await api('practice',{jobId:PR.j.id,messages:PR.msgs});PR.msgs.push({role:'assistant',content:r.text});PR.out.push({t:r.text})}catch(e){PR.msgs.pop();PR.out.push({t:'Hiccup: '+(e.message||e)})}PR.busy=0;drawPR();usage('practice')}

/* ---------- Action Center ---------- */
function openApproval(id){const p=(S.approvals||[]).find(x=>x.id===id);if(!p){toast('Already handled');return}const j=p.job_id&&S.jobs.get(p.job_id);const pay=p.payload||{};
  const qs=p.kind==='missing_answer'?(pay.questions||[]):[];
  openModal(`<h2>${esc(p.title)}</h2>${j?`<p class="muted" style="margin-top:0">${esc(j.company)} · ${esc(j.title)}</p>`:''}
  ${qs.length?'<details><summary>Why Hyro needs this</summary>':''}
  ${p.what_happened?`<p><b>What happened:</b> ${esc(p.what_happened)}</p>`:''}${p.why_needed?`<p><b>Why you:</b> ${esc(p.why_needed)}</p>`:''}${p.recommended?`<div class="note"><b>Recommended:</b> ${esc(p.recommended)}</div>`:''}${p.after?`<p class="small muted">After: ${esc(p.after)}</p>`:''}
  ${qs.length?'</details>':''}
  ${pay.screenshot?`<p><a class="btn sm" href="/api/evidence?path=${encodeURIComponent(pay.screenshot)}" target="_blank" rel="noopener">${ico('img')} See what Hyro filled</a></p>`:''}
  ${qs.map((q,i)=>`<div class="field"><label for="apq${i}">${esc(q.label)}${q.sensitive?' <span class="tag warn">Only you can answer</span>':''}</label><input class="inp" id="apq${i}" data-q="${esc(q.label)}" autocomplete="off"></div>`).join('')}
  ${qs.length?'<p class="hint">Hyro reuses your answer on future forms. Leave it empty to skip.</p>':''}
  <div class="cta">${p.kind==='submit_application'&&pay.mode!=='manual'?`<button class="btn pri" data-act="apvgo:${esc(p.id)}">${ico('send')} Approve and submit</button>`:p.kind==='missing_answer'?`<button class="btn pri" data-act="apvgo:${esc(p.id)}">Save answers and continue</button>`:`${safe(pay.url)?`<a class="btn pri" href="${esc(safe(pay.url))}" target="_blank" rel="noopener">${ico('ext')} Open the form</a>`:''}${j?`<button class="btn" data-act="submitted:${esc(j.id)}">${ico('check')} I submitted it</button>`:''}`}<button class="btn ghost" data-act="apvno:${esc(p.id)}">${p.kind==='submit_application'?'Not now':'Dismiss'}</button></div>`)}
async function resolveApproval(id,yes){const p=(S.approvals||[]).find(x=>x.id===id);if(!p)return;const body={decision:yes?'approve':'decline'};
  if(yes&&p.kind==='missing_answer')body.answers=[...document.querySelectorAll('[data-q]')].map(e=>({question:e.dataset.q,answer:e.value.trim()})).filter(x=>x.answer);
  try{const r=await api('approvals/'+id,body);closeModal();toast(yes?(r.next||'Done'):'Dismissed');await db.refresh(true)}catch(e){toast(e.message||String(e))}}
function openAutopilot(){openModal(`<h2>Turn on Autopilot</h2><p class="muted" style="margin-top:0">Autopilot lets Hyro submit without asking each time, inside strict rules. Today no portal is approved for unattended submission, so Hyro will still ask before every Submit until one is.</p>
  <div class="note" id="aptext">Loading…</div><div class="two"><div class="field"><label for="ap_min">Only jobs scoring at least</label><input class="inp" id="ap_min" type="number" min="60" max="100" value="85"></div><div class="field"><label for="ap_day">At most per day</label><input class="inp" id="ap_day" type="number" min="1" max="10" value="3"></div></div>
  <label style="display:flex;gap:8px;align-items:flex-start;margin:10px 0"><input type="checkbox" id="ap_ok"> <span>I agree to the authorization above.</span></label>
  <div class="cta"><button class="btn pri" data-act="apgo">Turn on</button><button class="btn ghost" data-act="mclose">Cancel</button></div><p class="hint">Needs your authenticator code. Set one up under Security if you haven't.</p>`);
  api('autopilot').then(r=>{const e=$('#aptext');if(e){e.textContent=r.text;e.dataset.text=r.text}}).catch(()=>{})}
async function enableAutopilot(){if(!$('#ap_ok')?.checked){toast('Tick the box to agree first');return}const t=$('#aptext')?.dataset.text||'';
  try{await api('autopilot',{enable:true,accept:t,rules:{minScore:+$('#ap_min').value,dailyLimit:+$('#ap_day').value}});closeModal();toast('Autopilot is on, within your rules.');await db.refresh(true);openSettings()}
  catch(e){if(/authenticator/i.test(e.message)){openModal(`<h2>One more step</h2><p>${esc(e.message)}.</p><div class="cta"><a class="btn pri" href="/settings/security?next=autopilot">Go to Security</a><button class="btn ghost" data-act="mclose">Cancel</button></div>`)}else toast(e.message)}}
async function importBackup(f){if(!f)return;if(f.size>8e6){toast('That file is too large');return}let data;try{data=JSON.parse(await f.text())}catch(e){toast('That is not a Hyro backup file');return}
  openModal('<h2>Importing…</h2><p class="muted">Adding your jobs, contacts and history to this account only.</p>');
  try{const r=await api('import',data);openModal(`<h2>Imported</h2><p>${r.jobs} jobs, ${r.contacts} contacts and ${r.activity} activity entries${r.profile?', plus your profile and preferences':''}.${r.skipped?' '+r.skipped+' duplicates were skipped.':''}</p><div class="cta"><button class="btn pri" data-act="mclose">Done</button></div>`);await db.refresh()}
  catch(e){openModal(`<h2>Import didn't finish</h2><p>${esc(e.message)}</p><div class="cta"><button class="btn" data-act="mclose">Close</button></div>`)}}

function csv(){const H=['Company','Role','Status','Score','Pay','Location','Applied','Next step','Next date','Posting','Source','Notes'];const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  return [H.join(','),...jobs().map(j=>[j.company,j.title,STAGE[j.stage]||j.stage,scoreOf(j)??'',j.pay?.text,j.location,j.appliedAt,j.nextStep,j.nextDate,j.url,j.source,j.notes].map(q).join(','))].join('\n')}
async function backup(){location.href='/api/account/export'}

/* ---------- render + events ---------- */
function render(){renderNav();const v=$('#view');
  if(!S.ready&&!S.noDb&&!S.err)return;
  if(finishLaunch){
    finishLaunch(!S.ready||!S.profile);
    finishLaunch=null;
  }
  if(!S.ready||!S.profile){v.innerHTML=S.noDb?`<div class="empty"><p style="color:var(--ink);font-weight:600;margin:0 0 6px">Hyro can't reach your data here</p><p style="margin:0">Check your connection and reload. If it keeps happening, sign out and back in.</p></div>`:S.err?`<div class="empty"><p style="color:var(--ink);font-weight:600;margin:0 0 6px">Still connecting…</p><p style="margin:0">${esc(S.err)}</p></div>`:`<div class="empty"><p style="color:var(--ink);font-weight:600;margin:0 0 6px">Hyro is being set up</p><p style="margin:0">Your account is ready. Finish setup to start.</p></div>`;return}
  if(S.view==='home'){if(!v.querySelector('[data-view=home]')){v.innerHTML=homeShell();if(S.draft){compose();$('#qa').value=S.draft;S.draft=''}}homeDyn()}
  else if(S.view==='pipeline'){if(!v.querySelector('[data-view=pipeline]'))v.innerHTML=pipeShell();pipeDyn()}
  else if(S.view==='network'){if(!v.querySelector('[data-view=network]'))v.innerHTML=netShell();netDyn()}
  else{const a=document.activeElement;
    const current=v.querySelector('.sheet');
    const previous=current?.dataset.job;
    const expanded=current?.querySelector('details')?.open;
    const folds=v.querySelector(`[data-view=${S.view}]`)?openFolds(v):new Set();
    if(!(v.contains(a)&&a.matches('select,input,textarea')))v.innerHTML=({radar:radarView,interviews:ivView,insights:insView,focus:focusView}[S.view]||homeShell)();
    if(S.view!=='focus')reopen(v,folds);
    const sheet=v.querySelector('.sheet');
    if(sheet){
      sheet.dataset.job=queue()[fi]?.id;
      if(previous!==sheet.dataset.job)sheet.classList.add('arriving');
      else sheet.querySelector('details').open=!!expanded;
    }
  }
  v.querySelectorAll('table.stack').forEach(table=>{
    const labels=Array.from(table.querySelectorAll('th'),el=>el.textContent);
    table.querySelectorAll('tbody tr').forEach(row=>Array.from(row.cells).forEach((cell,i)=>cell.dataset.l=labels[i]||''));
  });
  for(const row of v.querySelectorAll('.job[data-open]'))if(arrivals.delete(row.dataset.open))row.classList.add('arriving');
  if(S.sel)renderDrawer();
  if(!S.obShown&&!S.profile.onboarding?.done&&!S.profile.hasFactBank){S.obShown=true;setTimeout(openOnboarding,400)}}

document.addEventListener('click',async e=>{const t=e.target.closest('[data-go],[data-person],[data-open],[data-act],[data-fill],[data-pipe],[data-ob],[data-fba],[data-ev]');if(!t)return;
  if(t.dataset.go){closeJob();closeModal();go(t.dataset.go);return}
  if(t.dataset.person){openPerson(t.dataset.person);return}
  if(t.dataset.open){openJob(t.dataset.open);return}
  if(t.dataset.fill){const q=$('#qa');q.value=t.dataset.fill;q.focus();q.setSelectionRange(q.value.length,q.value.length);return}
  if(t.dataset.pipe){S.pipe=t.dataset.pipe;document.querySelectorAll('[data-pipe]').forEach(b=>b.setAttribute('aria-pressed',b===t));render();return}
  if(t.dataset.ob){const k=t.dataset.ob,v=t.dataset.num==='true'?Number(t.dataset.val):t.dataset.val;['excluded','notes'].forEach(x=>{const el=$('#ob_'+x);if(el)OB[x]=el.value});const sc=$('#mbox').scrollTop;
    if(t.dataset.type==='multi'){const a=new Set(OB[k]||[]);a.has(v)?a.delete(v):a.add(v);OB[k]=[...a]}else OB[k]=v;drawOB();$('#mbox').scrollTop=sc;return}
  if(t.dataset.fba){t.setAttribute('aria-pressed',t.getAttribute('aria-pressed')!=='true');return}
  if(t.dataset.ev){document.querySelectorAll('[data-ev]').forEach(b=>b.setAttribute('aria-pressed',b===t));return}
  const [a,x,y]=t.dataset.act.split(':');const J=x&&S.jobs.get(x);
  switch(a){
   case 'close':closeJob();break;case 'mclose':closeModal();break;
   case 'process':processInput();break;
   case 'addjob':compose();break;
   case 'focus':fi=0;closeJob();go('focus');break;case 'fnext':fi++;render();break;
   case 'onboard':case 'obsave':openOnboarding();break;
   case 'facts':openFacts();break;
   case 'factedit':FX={id:x};drawFacts();($('#ftext')||$('#fval'))?.focus();break;
   case 'factstop':FX={};drawFacts();break;
   case 'factask':FX={id:x,ask:true};drawFacts();break;
   case 'factsave':{const n=$('#fval');const p=n?{metricValue:n.value.trim(),metricLabel:$('#flabel').value.trim()}:{text:$('#ftext').value.trim()};if(Object.values(p).some(v=>!v)){toast('Say it in a few words');break}factChange(x,p,'Saved. Hyro uses this from now on.');break}
   case 'factprivate':factChange(x,{use:'private'},'Private. Hyro won’t use it in applications.');break;
   case 'factuse':factChange(x,{use:'applications'},'Hyro can use it again.');break;
   case 'factright':factChange(x,{thisIsRight:true},'Got it. The other one is gone.');break;
   case 'factremove':factChange(x,null,'Removed. Setup won’t bring it back.');break;
   case 'verify':{const v=jobs().find(j=>j.stage==='verify');if(v)openJob(v.id);break}
   case 'gonet':go('network');break;case 'goradar':go('radar');break;
   case 'reviewdocs':openJob(x,'docs');break;
   case 'open':openJob(x);break;
   case 'findroles':{openModal(`<h2>Find roles</h2><p class="muted" style="margin-top:0">Hyro searches job boards and company career pages right now.</p><div class="field"><input class="inp" id="frq" value="${esc((prefs().families||[]).map(k=>FAMILY[k]||k).slice(0,3).join(', ')+' roles'+(S.profile?.city?' in '+S.profile.city:'')+' posted this week')}"></div><div class="cta"><button class="btn pri" data-act="frgo">Search</button><button class="btn ghost" data-act="mclose">Cancel</button></div>`);break}
   case 'frgo':{const q=$('#frq')?.value.trim();if(q)findRoles(q);break}
   case 'addfound':{await addFound(+x,false);t.textContent='Added';t.disabled=true;break}
   case 'addallfound':{closeModal();try{const n=await addAllFound();toast(`Added ${n}. Scoring them now…`);go('radar')}catch(e){toast(e.message||String(e))}break}
   case 'prep':case 'resume':{const j=J;if(!j)break;if(j.progress?.error)await saveJob(x,{progress:{...j.progress,error:''}});openJob(x);runPipeline(x,true);break}
   case 'evaluate':runPipeline(x,false);break;
   case 'arch':await saveJob(x,{stage:'archived'},'Archived');toast('Archived');if(S.sel===x)closeJob();break;
   case 'approve':await saveJob(x,{stage:'ready',nextStep:J.nextStep&&!/Review the package/.test(J.nextStep)?J.nextStep:'Submit the application',nextDate:today()},'You approved the package');log(`Approved ${J.company} · ${J.title}`,'you',x);toast('Approved. It is in your submit queue.');break;
   case 'tab':S.tab=x;renderDrawer();break;
   case 'fill':fillWithHyro(x);break;
   case 'apv':openApproval(x);break;case 'apvgo':resolveApproval(x,true);break;case 'apvno':resolveApproval(x,false);break;
   case 'apgo':enableAutopilot();break;
   case 'submitted':openEvidence(x);break;case 'evsave':saveEvidence(x);break;
   case 'snooze':await saveJob(x,{snoozedUntil:addDays(today(),1)},'Snoozed until tomorrow');toast('Snoozed until tomorrow');if(S.view==='focus')render();break;
   case 'skip':await saveJob(x,{stage:'archived'},'Skipped in focus mode');toast('Skipped');render();break;
   case 'docx':downloadDoc(x,y);break;case 'revise':revise(x);break;
   case 'cpans':copy(J.answers[+y].a);break;case 'cpall':copy((J.answers||[]).map(q=>q.q+'\n'+q.a).join('\n\n'),'All answers copied');break;
   case 'cptext':{const o=J.outreach||{};copy([o.peerAsk,o.managerAfter,o.followUp].filter(Boolean)[+y]||'');break}
   case 'cpty':copy(J.prep?.thankYou||'');break;
   case 'compose':openCompose(x,y);break;case 'intro':openIntro(x);break;
   case 'msgcopy':{if(msg)msg.copied=true;copy($('#mtext').value,'Copied. Paste it into LinkedIn.');$('#msent').classList.add('pri');$('#mgo').classList.remove('pri');break}
   case 'msgsent':await msgSent();break;
   case 'cset':await setStanding(x,y);break;
   case 'cwait':await saveContact(x,{nextDate:addDays(today(),4)});toast('Hyro will ask again on '+fmtDate(addDays(today(),4)));schedule();break;
   case 'netco':net.co=net.co===x?'':x;net.q='';net.found=null;if($('#nq'))$('#nq').value='';netDyn();if(net.co)$('.coTile[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});break;
   case 'netgo':net.co=x;net.q='';net.found=null;closeJob();if(S.view==='network'){render()}else go('network');break;
   case 'netmore':net.more=true;netDyn();break;
   case 'findpeople':findPeople({...t.dataset});break;case 'addfoundperson':t.disabled=true;await addFoundPerson(+x);break;
   case 'addperson':openAddPerson(x);break;case 'saveperson':await savePerson();break;
   case 'history':openHistory(x);break;case 'savehistory':await saveHistory(x);break;
   case 'mutuals':openMutuals(x);break;case 'savemutuals':await saveContact(x,{mutuals:$('#pm').value.split(',').map(n=>n.trim()).filter(Boolean)});closeModal();toast('Saved');renderDrawer();schedule();break;
   case 'pnote':openNote(x);break;case 'savepnote':{const b=$('#pn').value.trim();if(!b){toast('Write a few words first');break}await saveContact(x,{_event:{kind:'note',text:'Your note',body:b}});closeModal();toast('Note saved');renderDrawer();break}
   case 'lookup':lookUp(x);break;
   case 'rmperson':{const c=S.contacts.get(x);openModal(`<h2>Remove ${esc(c.name)}?</h2><p>This deletes their profile, your notes and the message history from Hyro. It can’t be undone. Nothing changes on LinkedIn.</p><div class="cta"><button class="btn pri" data-act="rmgo:${esc(x)}">Remove</button><button class="btn ghost" data-act="mclose">Keep</button></div>`);break}
   case 'rmgo':try{await api('people/'+x,undefined,'DELETE');S.contacts.delete(x);closeModal();closeJob();await db.refresh(true);toast('Removed')}catch(e){toast(e.message||String(e))}break;
   case 'approveall':{const L=jobs().filter(j=>j.stage==='review');openModal(`<h2>Approve ${L.length} package${L.length>1?'s':''}</h2><p class="muted" style="margin-top:0">Approving moves each one to Ready to submit. Nothing is submitted or sent. Open any to read the documents first.</p>${L.map(j=>`<div class="strip"><div class="t"><b>${esc(j.company)} · ${esc(j.title)}</b><span>${scoreOf(j)!=null?'Score '+scoreOf(j)+' · ':''}${esc(j.pay?.text||'Pay not posted')}</span>${(j.warnings||[]).length?`<span class="faint" style="display:block">${j.warnings.length} thing${j.warnings.length>1?'s':''} to check</span>`:''}</div><button class="btn sm ghost" data-open="${esc(j.id)}">Read</button></div>`).join('')}<div class="cta"><button class="btn pri" data-act="approveallgo">Approve all</button><button class="btn ghost" data-act="mclose">Not yet</button></div>`);break}
   case 'approveallgo':{const L=jobs().filter(j=>j.stage==='review');for(const j of L)await saveJob(j.id,{stage:'ready',nextStep:'Submit the application',nextDate:today()},'You approved the package');log(`Approved ${L.length} packages`,'you');closeModal();toast(`${L.length} approved and queued`);break}
   case 'prepack':buildPrep(x);break;case 'practice':practice();break;case 'prsend':prSend();break;
   case 'export':copy(csv(),'Applications copied as CSV. Paste into any spreadsheet.');break;
   case 'backup':backup();break;case 'install':try{await installPrompt?.prompt();installPrompt=null}catch(e){toast('Install was not completed')}break;
   case 'settings':openSettings();break;case 'feedback':openFeedback(x);break;case 'fbsave':saveFB(x);break;
   case 'pause':case 'pause2':{const p=!S.settings?.paused;await saveSettings({paused:p});log(p?'Paused Autopilot':'Resumed Autopilot','you');toast(p?'Autopilot paused. No background work will run.':'Autopilot on.');if(a==='pause2')openSettings();break}
   case 'setmode':if(x==='autopilot'){if(S.settings?.autopilotAllowed){toast('Autopilot is already on')}else openAutopilot();break}if(S.settings?.mode==='autopilot')await api('autopilot',{enable:false});await saveSettings({mode:x});await db.refresh();openSettings();break;
   case 'saveset':{const lim=Math.max(0,Math.min(25,+$('#s_limit').value||0)),thr=Math.max(50,Math.min(100,+$('#s_thr').value||75)),st=$('#s_start').value||S.settings?.missionStart;await saveSettings({dailyLimit:lim,threshold:thr,missionStart:st});toast('Settings saved');break}
  }});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.dataset.stage){const id=t.dataset.stage,v=t.value,j=S.jobs.get(id);const patch={stage:v};if(SENT.includes(v)&&!j.appliedAt){openEvidence(id);t.value=j.stage;return}
    if(INTV.includes(v))patch.nextStep='Prepare for the interview';
    if(!await saveJob(id,patch,`Status → ${STAGE[v]}`)){t.value=j.stage;return}
    log(`${j.company}: ${STAGE[v]}`,'you',id);
    if(!Object.hasOwn(milestoneCopy,v))toast('Status updated');
    t.blur();schedule()}
  if(t.dataset.cstat){const id=t.dataset.cstat;t.blur();await saveContact(id,{status:t.value,...(t.value==='Request sent'?{sentOn:today(),nextStep:'Check if they accepted',nextDate:addDays(today(),5)}:{}),_event:{kind:'status',text:'Marked as '+t.value}});toast('Updated');schedule()}
  if(t.id==='impfile'){importBackup(t.files[0]);t.value='';return}
  if(t.id==='qaimg'){const f=[...t.files].filter(x=>x.type.startsWith('image/')).slice(0,3);S.img.home=f;$('#imgn').textContent=f.length?f.length+' attached':'Screenshot';t.value=''}});
document.addEventListener('input',e=>{if(e.target.id==='nq'){net.q=e.target.value;netDyn()}if(e.target.id==='mtext')countMsg();
  if(e.target.id==='ap_li'&&!$('#ap_name').value)$('#ap_name').value=N.nameFromLink(e.target.value);
  if(e.target.id==='pq'){S.q=e.target.value;render()}if(e.target.id==='qa'){const q=e.target;q.style.height='auto';q.style.height=Math.min(260,q.scrollHeight)+'px'}});
document.addEventListener('paste',e=>{if(e.target.id!=='qa')return;const f=[...(e.clipboardData?.files||[])].filter(x=>x.type.startsWith('image/'));if(f.length){e.preventDefault();S.img.home=f.slice(0,3);$('#imgn').textContent=f.length+' attached';toast('Screenshot attached. Press Process.')}});
document.addEventListener('dragover',e=>{if(S.view==='home')e.preventDefault()});document.addEventListener('drop',e=>{if(S.view!=='home'||!$('#qa'))return;compose();const f=[...(e.dataTransfer?.files||[])].filter(x=>x.type.startsWith('image/'));if(f.length){e.preventDefault();S.img.home=f.slice(0,3);$('#imgn').textContent=f.length+' attached';toast('Screenshot attached. Press Process.')}});
let gk=0;
function layerKeys(e){
  if(e.key==='Escape')return false;
  const layer=$('#modal.on')||$('#drawer.on');
  if(e.target.matches('label:has(input[type=file])')&&['Enter',' '].includes(e.key)){
    e.preventDefault();e.target.querySelector('input').click();return true;
  }
  if(!layer)return false;
  if(e.key==='Tab'){
    const items=[...layer.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')]
      .filter(el=>el.tabIndex>=0&&!el.disabled&&el.getClientRects().length);
    if(!items.length){e.preventDefault();return true}
    if(!items.includes(e.target)||e.target===items[e.shiftKey?0:items.length-1]){
      e.preventDefault();items[e.shiftKey?items.length-1:0].focus();
    }
  }
  if(e.target.matches('.tab')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
    e.preventDefault();
    const tabs=[...layer.querySelectorAll('.tab')];
    const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(tabs.indexOf(e.target)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    tabs[next].click();
  }
  return layer.id==='modal'||e.target.matches('.tab');
}
document.addEventListener('keydown',e=>{if(layerKeys(e))return;const tag=e.target.tagName,typing=/INPUT|TEXTAREA|SELECT/.test(tag)||e.target.isContentEditable;
  if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&e.target.id==='qa'){e.preventDefault();processInput();return}
  if(e.key==='Enter'&&e.target.id==='rev'){e.preventDefault();revise(S.sel);return}
  if(e.key==='Enter'&&e.target.id==='nq'){e.preventDefault();$('#netdyn .tile h3 button')?.focus();return}
  if(e.key==='Escape'){if($('#modal').classList.contains('on'))closeModal();else if(S.sel)closeJob();else if(S.view==='focus')go('home');return}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();closeJob();if(S.view!=='home')go('home');compose();return}
  if(typing||e.metaKey||e.ctrlKey||e.altKey)return;
  if((e.key==='Enter'||e.key===' ')&&e.target.dataset?.open){e.preventDefault();openJob(e.target.dataset.open);return}
  if(gk&&Date.now()-gk<900){const v=VIEWS.find(x=>x[3]===e.key.toLowerCase());gk=0;if(v){closeJob();go(v[0])}return}
  if(e.key==='g'){gk=Date.now();return}
  if(e.key==='/'){e.preventDefault();closeJob();if(S.view!=='home')go('home');compose();return}
  if(e.key==='f'&&!S.sel){fi=0;go('focus');return}
  if(S.view==='focus'&&!S.sel&&!$('#modal').classList.contains('on')){const j=queue()[fi];if(!j)return;if(e.key==='s')openEvidence(j.id);if(e.key==='c')t_claude(j);if(e.key==='ArrowRight'){fi++;render()}}});
const t_claude=j=>fillWithHyro(j.id);
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});

/* ---------- boot ---------- */
async function start(d){finishLaunch=beginLaunch();if(d?.view&&d.view!=='focus')S.view=d.view;
  const h=location.hash.slice(1);if(VIEWS.some(v=>v[0]===h)||h==='focus')S.view=h;render();
  const lt=setTimeout(()=>{if(!S.ready){S.err='This is taking longer than usual. Your data is safe; it will appear as soon as the connection answers.';render()}},10000);
  db=window.hyroDb;listen();
  const w=setInterval(()=>{if(S.ready){clearTimeout(lt);clearInterval(w)}},300);
  setInterval(flushUsage,45000);addEventListener('pagehide',flushUsage);
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
  addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(v&&v!==S.view&&(VIEWS.some(x=>x[0]===v)||v==='focus')){S.view=v;render()}})}
start({});
}

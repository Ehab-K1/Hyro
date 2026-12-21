// Use the original runtime to expose mock hyroDb and hyroApi over an in-memory transport.
const scenario = new URLSearchParams(location.search).get('state');
const now = new Date(), iso = minutes => new Date(+now-minutes*60000).toISOString();
const candidate = {name:'Mira Chen',signature:'Mira Chen',contact:[{text:'Toronto, ON'},{text:'mira@example.test'}]};
const content = {candidate,resume:{headline:'Implementation specialist',summary:'I help clinics move from spreadsheets to shared scheduling tools.',
roles:[{title:'Onboarding coordinator',org:'Tern Health',dates:'2023–2026',bullets:['Guided 28 clinics through scheduling migrations.','Cut setup time from 12 days to nine with a shared readiness checklist.']}],
education:{degree:'BA, Communications',school:'Lakeview College'},skills:[['Delivery','Data mapping, training, launch planning']]},
letter:{date:iso(0).slice(0,10),re:'Implementation Specialist',greeting:'Dear hiring team,',paragraphs:['At Tern Health, I helped 28 clinics move scheduling systems without losing a day of appointments. I would bring the same careful launch planning to your customer team.']}};
const jobs = [
 ['Wrenfield','Implementation Specialist','review',92],['Juniper Ferry','Customer Onboarding Lead','ready',88],
 ['Redwood Atlas','Business Systems Analyst','preparing',81],['Kitepath','Client Operations Analyst','evaluated',91],
 ['Elm Ledger','Implementation Consultant','evaluated',78],['Meridian Loom','Project Coordinator','screening',84],
 ['Copper Finch','Customer Success Manager','interviewing',87],['Fernwork','Delivery Analyst','submitted',86],
 ['Hearthline','Customer Enablement Specialist','review',85],['Tidal Yard','Solutions Consultant','rejected',72]
].map(([company,title,stage,total],i)=>({
 id:'j'+i,company,title,stage,url:'https://example.test/jobs/'+i,platform:'greenhouse',location:'Toronto · Hybrid',pay:{text:'$82K–98K CAD'},postedAt:iso(150+i*110),createdAt:iso(140),updatedAt:iso(7+i),meetsFloor:'yes',score:{total,parts:i?undefined:{skills:23,experience:18,comp:15,direction:10,fresh:10,education:8,location:5,referral:3}},
 summary:'Guide new clients from kickoff to launch. Coordinate data imports, run training and track adoption.',angle:'Lead with the clinic migrations.',risk:'Occasional travel to customer sites.',
 requirements:[{text:'Client onboarding',kind:'must',status:'proven',evidence:'Led migrations for 28 clinics.'},{text:'Salesforce',kind:'preferred',status:'gap',evidence:'No direct experience listed.'}],
 keywords:['Data migration','Training','Launch planning'],verified:true,content:['preparing','evaluated'].includes(stage)?null:content,
 answers:[{q:'How do you manage a delayed launch?',a:'I identify which data is missing, assign an owner and agree on a revised date with the client.'}],
 outreach:{peerAsk:'Could you tell me how your team handles customer handoffs?'},prep:{cheat:'Describe the 28 clinic rollouts. Explain why the checklist saved three days.',questions:[{q:'How do you measure adoption?',answer:'I check weekly active users against the training roster.'}],ask:['What usually delays your launches?']},
 progress:i===2?{done:['extract','evaluate','keywords'],running:'research'}:{done:i===3||i===4?['extract','evaluate']:'extract evaluate keywords research resume letter answers outreach queue track'.split(' ')},
 appliedAt:[5,6,7,9].includes(i)?iso(3400):'',nextStep:i===6?'Panel interview at 11 am':'',nextDate:i===6?iso(-1440).slice(0,10):'',
 timeline:[{at:iso(135),text:'Posting verified'},{at:iso(120),text:'Fit scored at '+total+'/100'}]
}));
Object.assign(jobs[1],{summary:'',angle:'',risk:'',score:null,requirements:[],keywords:[],pay:{text:'$60K base + $40K commission = $100K OTE, uncapped, plus equity'},location:'Toronto, 40 Example St W · hybrid, 3 days in office (posting says 2; confirm)',nextStep:'Submit on their careers page. The board copy has an old form.',
 notes:'Posted Dec 11. Asks for 1 to 3 years of onboarding, which you have. Main gap is Salesforce, and the letter says so. Not a sales role; confirm the pay range on the first call. Onboarding kit (https://example.test/kit)\nOther links: https://jobs.example.test/123'});
Object.assign(jobs[0],{requirements:[...jobs[0].requirements,{text:'Training design',kind:'must',status:'proven',evidence:'Ran weekly sessions for clinic staff.'},{text:'Healthcare software',kind:'preferred',status:'transferable',evidence:'Scheduling tools for clinics.'}]});
const day=n=>{const d=new Date(+now-n*864e5);return d.toISOString().slice(0,10)};
const contacts=[
 ['Iris Moss','Implementation Lead','Wrenfield','manager','To send','Leads the team this role joins','j0',['Noor Haddad','Felix Arden'],{location:'Toronto',about:'Runs clinic rollouts across Ontario and trains new specialists.',experience:[{title:'Implementation Lead',org:'Wrenfield',dates:'2023 – Present'},{title:'Onboarding Coordinator',org:'Tern Health',dates:'2020 – 2023'},{title:'Support Associate',org:'Bluebird Software',dates:'2018 – 2020'}],education:[{school:'Lakeview College',credential:'BA, Communications'}],links:[{text:'Panel: getting clinics live in two weeks',url:'https://example.test/panel',date:'Sep 2026'}],sources:['https://example.test/team'],checkedAt:iso(600),by:'hyro'}],
 ['Theo Lane','Talent Partner','Wrenfield','recruiter','Request sent','Recruits for customer teams','j0',[]],
 ['Ada Birch','Implementation Specialist','Wrenfield','peer','Replied','Does this job today','j0',['Noor Haddad'],{experience:[{title:'Implementation Specialist',org:'Wrenfield',dates:'2024 – Present'},{title:'Clinic Administrator',org:'Maple Family Health',dates:'2021 – 2024'}],education:[{school:'Lakeview College',credential:'Diploma, Health Administration'}],by:'you'}],
 ['Samir Okafor','Senior Implementation Specialist','Wrenfield','peer','To send','Same role, one level up','j0',['Lena Ortiz']],
 ['Greta Voss','VP Customer Experience','Wrenfield','leader','Next batch','Owns onboarding and support','j0',[]],
 ['Jonah Pike','Customer Onboarding Manager','Juniper Ferry','manager','To send','Likely hiring manager','j1',['Noor Haddad']],
 ['Mei Tanaka','Onboarding Specialist','Juniper Ferry','peer','Connected','On the onboarding team','j1',[],{experience:[{title:'Onboarding Specialist',org:'Juniper Ferry',dates:'2025 – Present'},{title:'Account Coordinator',org:'Tern Health',dates:'2022 – 2025'}],by:'you'}],
 ['Caleb Frost','Recruiter','Copper Finch','recruiter','Referred','Booked your interview','j6',[]]
].map(([name,title,company,kind,status,why,job,mutuals,profile],i)=>({id:'c'+i,name,title,company,kind,status,why,jobIds:[job],mutuals,mutualCount:i===4?3:null,verified:i!==5,forRole:'',note:'',linkedin:'https://www.linkedin.com/in/example-'+i+'/',profile:profile||{},
 sentOn:status==='Request sent'?day(5):'',nextStep:status==='Request sent'?'Check if they accepted':'',nextDate:status==='Request sent'?day(0):'',notes:'',
 history:{'Request sent':[{at:iso(7200),kind:'request',text:'You sent a connection request',body:'Hi Theo, I\'m applying for the Implementation Specialist role at Wrenfield. I\'d love to connect in case you\'re hiring for it.'}],
  Replied:[{at:iso(8000),kind:'request',text:'You sent a connection request'},{at:iso(4300),kind:'accepted',text:'Accepted your request'},{at:iso(4200),kind:'message',text:'You sent a message',body:'Thanks for connecting, Ada. What does the team look for that the posting doesn\'t say?'},{at:iso(190),kind:'reply',text:'Wrote back to you'}],
  Connected:[{at:iso(1500),kind:'accepted',text:'Accepted your request'}],Referred:[{at:iso(2900),kind:'referred',text:'Referred you'}]}[status]||[]}));
const found=[{name:'Rosa Lindqvist',title:'Recruiter, Customer Teams',company:'Redwood Atlas',kind:'recruiter',why:'Posts the business systems openings',source:'https://example.test/careers',linkedin:'',profile:{}},{name:'Idris Bell',title:'Manager, Business Systems',company:'Redwood Atlas',kind:'manager',why:'Leads the team with this opening',source:'https://example.test/talk',linkedin:'',profile:{}}];
const fixture={serverTime:iso(0),partial:false,user:{email:'mira@example.test',mfa:true,aal:'aal2'},profile:{name:'Mira',fullName:candidate.name,city:'Toronto',country:'CA',currency:'CAD',hasFactBank:true,onboarding:{done:true},background:{orgs:['Tern Health'],schools:['Lakeview College']},prefs:{floorOTE:75000,targetOTE:95000,families:['cs','analyst']}},
settings:{mode:'assisted',dailyLimit:5,threshold:75,missionStart:iso(10080).slice(0,10),automations:[{name:'Job discovery (3 times a day)',status:'running',note:'At 08:00, 12:00, 16:00 your time',last:iso(60)},{name:'Email status tracking',status:'planned',note:'Needs a connected job inbox'}],next:[{when:'16:00',text:'Discovery run'}]},
jobs,contacts,jobIds:jobs.map(j=>j.id),active:{j2:'running'},capabilities:{},reviews:[],feedback:[],runs:[{id:'r1',kind:'Discovery',status:'completed',summary:'Found two matches',at:iso(60)}],
activity:['Wrenfield package ready for review','Interview scheduled at Copper Finch','Two openings added to Radar'].map((text,i)=>({id:'e'+i,text,kind:'hyro',at:iso(5+i*25)})),
approvals:[{id:'a1',kind:'missing_answer',job_id:'j1',title:'Confirm travel availability',what_happened:'Juniper Ferry asks about travel.',why_needed:'Your profile has no travel preference.',recommended:'Confirm your availability.',after:'Hyro can continue filling the form.',est_seconds:30,payload:{questions:[{label:'Can you travel twice a month?'}]}}]};
if(scenario==='empty') Object.assign(fixture,{jobs:[],jobIds:[],contacts:[],activity:[],runs:[],approvals:[],active:{}});
window.fetch=async (path,opts)=>{
 if(scenario==='loading')return new Promise(()=>{});
 const sent=opts?.body?JSON.parse(opts.body):{};
 if(path==='/api/doc'&&sent.path?.startsWith('contacts/')){const c=contacts.find(x=>x.id===sent.path.slice(9)),{_event,...rest}=sent.data;Object.assign(c,rest);if(_event)c.history=[...c.history,{at:new Date().toISOString(),..._event}];return Response.json({ok:true})}
 if(path==='/api/doc')return Response.json({ok:true});
 if(path==='/api/usage')return Response.json({ok:true});
 if(path==='/api/people/search'){await new Promise(r=>setTimeout(r,900));return Response.json({people:found})}
 if(path==='/api/people'){const c={id:'c'+contacts.length,status:'To send',history:[],mutuals:sent.mutuals||[],mutualCount:null,verified:true,why:'',note:'',linkedin:'',notes:'',profile:{},...sent.person,jobIds:sent.jobIds||[]};contacts.push(c);return Response.json({id:c.id})}
 if(path.endsWith('/lookup'))return Response.json({found:false});
 if(path.startsWith('/api/people/')&&opts?.method==='DELETE'){contacts.splice(contacts.findIndex(c=>path.endsWith('/'+c.id)),1);return Response.json({ok:true})}
 const data=path.startsWith('/api/state')?fixture:path==='/api/discover'?{jobs:jobs.slice(3,5).map(j=>({...j,url:j.url+'/new',open:true}))}:path==='/api/practice'?{text:'Walk me through your most challenging client launch.'}:null;
 return Response.json(data||{error:'Read-only preview'},{status:data?200:403});
};
document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault()},true);
const shot=new URLSearchParams(location.search).get('shot')||'';
if(shot) addEventListener('load',()=>{
 function act(a){
   let el=document.querySelector('[data-act="'+a+'"]')
   if(!el){el=document.createElement('button');el.hidden=true;el.dataset.act=a;document.body.append(el)}
   el.click()
 }
 if(shot==='pipeline')document.querySelector('[data-pipe=board]').click()
 if(shot==='table')document.querySelector('[data-pipe=list]').click()
 if(shot.startsWith('drawer-')){act('open:j0');act('tab:'+shot.slice(7))}
 if(shot==='progress')act('open:j2')
 if(shot==='person')setTimeout(()=>{const b=document.createElement('button');b.dataset.person='c0';b.hidden=true;document.body.append(b);b.click()},400)
 if(shot==='network-company')act('netco:wrenfield')
 if(shot==='network-empty')act('netco:redwood atlas')
 if(shot==='network-search')setTimeout(()=>{const q=document.querySelector('#nq');q.value='tern';q.dispatchEvent(new Event('input',{bubbles:true}))},400)
 const actions={settings:'settings',feedback:'feedback',evidence:'submitted:j1',approval:'apv:a1',autopilot:'setmode:autopilot',find:'findroles',practice:'practice',batch:'compose:c0:connect',packages:'approveall',results:'findroles'}
 if(actions[shot])act(actions[shot])
 if(['manual','submit'].includes(shot))act('apv:a1')
 if(shot==='clipboard'){Object.defineProperty(navigator,'clipboard',{value:null});act('cpans:j0:0')}
 if(shot==='verification'){act('setmode:autopilot');document.querySelector('#ap_ok').checked=true;act('apgo')}
 if(shot.startsWith('import-')){
 act('settings');const input=document.querySelector('#impfile'),dt=new DataTransfer()
 dt.items.add(new File(['{}'],'preview.json'));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}))
 }
 if(shot.startsWith('search-'))act('findroles')
 if(shot==='results'||shot.startsWith('search-')){document.querySelector('#frq').value='Customer onboarding';act('frgo')}
})
if(['submit','manual'].includes(shot)) fixture.approvals=[{id:'a1',job_id:'j1',kind:'submit_application',title:'Review your application',what_happened:'Your application is ready.',recommended:'Check the role and your answers before submitting.',payload:{mode:shot,url:'https://example.test/jobs/1'}}]
const mockFetch=window.fetch;
window.fetch=async (url,opts)=>{
 if(url==='/api/autopilot')return opts.body?Response.json({error:'Confirm your authenticator code'},{status:403}):Response.json({text:'Prepare eligible roles within my limits. Ask me before submitting any application.'})
 if(url==='/api/discover'&&shot==='search-error')return Response.json({error:'Search timed out.'},{status:503})
 if(url==='/api/discover'&&shot==='search-busy'||url==='/api/import'&&shot==='import-busy')return new Promise(()=>{})
 if(url==='/api/import'&&shot==='import-success')return Response.json({jobs:10,contacts:3,activity:3})
 return mockFetch(url,opts)
}

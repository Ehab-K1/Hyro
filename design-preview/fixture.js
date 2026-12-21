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
const contacts=['Iris Moss','Theo Lane','Ada Birch'].map((name,i)=>({id:'c'+i,name,company:'Wrenfield',title:['Implementation Lead','Recruiter','Client Partner'][i],jobIds:['j0'],status:i===2?'Connected':'To send',kind:'peer',verified:true,why:'Works on clinic rollouts',note:'Hi '+name.split(' ')[0]+', I saw your team is hiring. How do new specialists learn your launch process?'}));
const fixture={serverTime:iso(0),partial:false,user:{email:'mira@example.test',mfa:true,aal:'aal2'},profile:{name:'Mira',fullName:candidate.name,city:'Toronto',country:'CA',currency:'CAD',hasFactBank:true,onboarding:{done:true},prefs:{floorOTE:75000,targetOTE:95000,families:['cs','analyst']}},
settings:{mode:'assisted',dailyLimit:5,threshold:75,missionStart:iso(10080).slice(0,10),automations:[{name:'Job discovery (3 times a day)',status:'running',note:'At 08:00, 12:00, 16:00 your time',last:iso(60)},{name:'Email status tracking',status:'planned',note:'Needs a connected job inbox'}],next:[{when:'16:00',text:'Discovery run'}]},
jobs,contacts,jobIds:jobs.map(j=>j.id),active:{j2:'running'},capabilities:{},reviews:[],feedback:[],runs:[{id:'r1',kind:'Discovery',status:'completed',summary:'Found two matches',at:iso(60)}],
activity:['Wrenfield package ready for review','Interview scheduled at Copper Finch','Two openings added to Radar'].map((text,i)=>({id:'e'+i,text,kind:'hyro',at:iso(5+i*25)})),
approvals:[{id:'a1',kind:'missing_answer',job_id:'j1',title:'Confirm travel availability',what_happened:'Juniper Ferry asks about travel.',why_needed:'Your profile has no travel preference.',recommended:'Confirm your availability.',after:'Hyro can continue filling the form.',est_seconds:30,payload:{questions:[{label:'Can you travel twice a month?'}]}}]};
if(scenario==='empty') Object.assign(fixture,{jobs:[],jobIds:[],contacts:[],activity:[],runs:[],approvals:[],active:{}});
window.fetch=async path=>{
 if(scenario==='loading')return new Promise(()=>{});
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
 const actions={settings:'settings',feedback:'feedback',evidence:'submitted:j1',approval:'apv:a1',autopilot:'setmode:autopilot',find:'findroles',practice:'practice',batch:'approvebatch',packages:'approveall',results:'findroles'}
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

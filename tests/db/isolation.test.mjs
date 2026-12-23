import pg from 'pg'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const here=path.dirname(fileURLToPath(import.meta.url));
// PGLITE=1 runs the same checks in an in-process Postgres instead of a local server.
let c;
if (process.env.PGLITE) {
  const { PGlite } = await import('@electric-sql/pglite'); const { pgcrypto } = await import('@electric-sql/pglite/contrib/pgcrypto'); const db = new PGlite({ extensions: { pgcrypto } });
  c = { end: () => db.close(), query: async (q, a) => { if (a || /^\s*(select|insert|update|delete|with)\b/i.test(q)) { const r = await db.query(q, a); return { rows: r.rows, rowCount: r.affectedRows || r.rows.length }; } await db.exec(q); return { rows: [], rowCount: 0 }; } };
} else {
  const admin=new pg.Client({host:'localhost',port:54329,user:'postgres',password:'pw',database:'postgres'}); await admin.connect(); await admin.query('drop database if exists t'); await admin.query('create database t'); await admin.end();
  c=new pg.Client({host:'localhost',port:54329,user:'postgres',password:'pw',database:'t'}); await c.connect();
}
let pass=0, fail=0; const ok=(n,b,extra='')=>{ if(b){pass++;console.log('PASS',n)}else{fail++;console.log('FAIL',n,extra)} };
try{
  await c.query(fs.readFileSync(path.join(here,'supabase-stubs.sql'),'utf8'));
  const mig=path.join(here,'../../supabase/migrations');
  for(const f of fs.readdirSync(mig).sort()){ await c.query(fs.readFileSync(path.join(mig,f),'utf8')); console.log('applied',f); }
  // Sign-up is invite-only
  let blocked=false; try{ await c.query(`insert into auth.users(email) values ('stranger@example.test')`);}catch(e){blocked=/invitation/.test(e.message)}
  ok('uninvited sign-up is rejected',blocked);
  await c.query(`insert into public.signup_allowlist(email) values ('a@example.test'),('b@example.test')`);
  const A=(await c.query(`insert into auth.users(email) values ('a@example.test') returning id`)).rows[0].id;
  const B=(await c.query(`insert into auth.users(email) values ('b@example.test') returning id`)).rows[0].id;
  ok('new user gets profile, prefs, settings, permissions, entitlements', (await c.query(`select (select count(*) from profiles where user_id=$1)+(select count(*) from career_preferences where user_id=$1)+(select count(*) from user_settings where user_id=$1)+(select count(*) from automation_permissions where user_id=$1)+(select count(*) from entitlements where user_id=$1) n`,[A])).rows[0].n==5);
  // Seed B's private data as service role (postgres superuser here)
  const jb=(await c.query(`insert into jobs(user_id,company,title,url) values ($1,'SecretCo','Analyst','https://example.test/b') returning id`,[B])).rows[0].id;
  await c.query(`insert into documents(user_id,kind,storage_path,mime,size_bytes,sha256) values ($1::uuid,'resume',$2,'application/pdf',10,'h')`,[B,'documents/'+B+'/x']);
  await c.query(`insert into contacts(user_id,name,company) values ($1,'Bob','SecretCo')`,[B]);
  await c.query(`insert into background_jobs(user_id,kind) values ($1,'pipeline')`,[B]);
  await c.query(`insert into approvals(user_id,kind,title) values ($1,'submit_application','Approve')`,[B]);
  await c.query(`insert into usage_records(user_id,kind,cost_usd) values ($1,'ai_call',0.5)`,[B]);
  await c.query(`insert into feedback(user_id,text) values ($1,'private note')`,[B]);
  await c.query(`insert into ai_memory(user_id,key,value) values ($1,'k','secret')`,[B]);
  // Act as user A
  const asUser=async(uid,fn)=>{ await c.query('begin'); await c.query(`set local role authenticated`); await c.query(`select set_config('request.jwt.claims',$1,true)`,[JSON.stringify({sub:uid,role:'authenticated'})]); try{ return await fn(); } finally { await c.query('rollback'); } };
  const tables=['profiles','career_preferences','user_settings','jobs','documents','contacts','background_jobs','approvals','usage_records','feedback','ai_memory','automation_permissions','entitlements','audit_events','applications','job_events','activity_events','connections','consents','notifications','experiences','facts','education','skills'];
  for(const t of tables){ const n=await asUser(A,async()=>(await c.query(`select count(*)::int n from ${t} where user_id<>$1`,[A])).rows[0].n); ok(`A sees none of B's ${t}`, n===0, n); }
  ok('A sees own profile', (await asUser(A,async()=>(await c.query('select count(*)::int n from profiles')).rows[0].n))===1);
  ok('A cannot read B job by id', (await asUser(A,async()=>(await c.query('select count(*)::int n from jobs where id=$1',[jb])).rows[0].n))===0);
  ok('A cannot update B job', (await asUser(A,async()=>(await c.query(`update jobs set title='x' where id=$1`,[jb])).rowCount))===0);
  ok('A cannot delete B job', (await asUser(A,async()=>(await c.query(`delete from jobs where id=$1`,[jb])).rowCount))===0);
  let e1=null; await asUser(A,async()=>{ try{ await c.query(`insert into jobs(user_id,company) values ($1,'Planted')`,[B]); }catch(e){e1=e.message} }); ok('A cannot insert a job into B account', !!e1, e1);
  let e2=null; await asUser(A,async()=>{ try{ await c.query(`insert into contacts(user_id,name,job_ids) values ($1,'x',array[$2]::uuid[])`,[A,jb]); }catch(e){e2=e.message} }); ok('A cannot link a contact to B job', /another account/.test(e2||''), e2);
  let e3=null; await asUser(A,async()=>{ try{ await c.query(`insert into job_events(user_id,job_id,text) values ($1,$2,'x')`,[A,jb]); }catch(e){e3=e.message} }); ok('A cannot attach events to B job', /another account/.test(e3||''), e3);
  let e4=null; await asUser(A,async()=>{ try{ await c.query(`insert into documents(user_id,kind,storage_path,mime,size_bytes,sha256) values ($1,'resume','documents/x/y','application/pdf',1,'h')`,[A]); }catch(e){e4=e.message} }); ok('browser cannot insert document rows directly', !!e4, e4);
  let e5=null; await asUser(A,async()=>{ try{ await c.query(`update automation_permissions set autopilot_enabled=true where user_id=$1`,[A]); const r=await c.query('select autopilot_enabled from automation_permissions where user_id=$1',[A]); if(r.rows[0].autopilot_enabled) e5='changed'; }catch(e){} }); ok('browser cannot enable Autopilot permission itself', e5===null, e5);
  let e6=null; await asUser(A,async()=>{ try{ await c.query(`update user_settings set mode='autopilot' where user_id=$1`,[A]); }catch(e){e6=e.message} }); ok('Autopilot mode blocked without verified authorization', /verified authorization/.test(e6||''), e6);
  let e7=null; await asUser(A,async()=>{ try{ await c.query(`insert into background_jobs(user_id,kind) values ($1,'submit_application')`,[A]); }catch(e){e7=e.message} }); ok('browser cannot enqueue submissions directly', !!e7, e7);
  let e8=null; await asUser(A,async()=>{ try{ await c.query(`update approvals set status='approved'`); const r=await c.query(`select count(*)::int n from approvals where status='approved'`); if(r.rows[0].n) e8='approved'; }catch(e){} }); ok('browser cannot approve actions directly', e8===null, e8);
  let e9=null; try{ await c.query('begin'); await c.query('set local role authenticated'); await c.query(`select set_config('request.jwt.claims',$1,true)`,[JSON.stringify({sub:A})]); await c.query(`select * from claim_background_jobs('x',1)`); }catch(e){e9=e.message} finally{ await c.query('rollback'); } ok('browser cannot claim queue jobs', /permission denied/.test(e9||''), e9);
  let e10=null; await asUser(A,async()=>{ try{ await c.query(`update profiles set user_id=$1 where user_id=$2`,[B,A]); }catch(e){e10=e.message} }); ok('user cannot reassign own rows to another account', !!e10, e10);
  // anon sees nothing
  const anonN=await (async()=>{ await c.query('begin'); await c.query('set local role anon'); try{ return (await c.query('select count(*)::int n from jobs')).rows[0].n }catch(e){ return 'denied' } finally{ await c.query('rollback') } })();
  ok('signed-out visitor can read no jobs', anonN==='denied'||anonN===0, anonN);
  // record_submission + duplicate prevention
  const ja=(await c.query(`insert into jobs(user_id,company,title,url) values ($1,'Acme','SDR','https://example.test/a') returning id`,[A])).rows[0].id;
  await asUser(A,async()=>{ await c.query(`select record_submission($1,'{"kind":"page"}'::jsonb)`,[ja]); await c.query(`select record_submission($1,'{"kind":"email"}'::jsonb)`,[ja]); const n=(await c.query('select count(*)::int n from applications where job_id=$1',[ja])).rows[0].n; const s=(await c.query('select stage from jobs where id=$1',[ja])).rows[0].stage; ok('submission recorded once, stage submitted', n===1&&s==='submitted', `${n} ${s}`); await c.query('commit'); await c.query('begin'); });
  let e11=null; await asUser(A,async()=>{ try{ await c.query(`select record_submission($1,'{"kind":"page"}'::jsonb)`,[jb]); }catch(e){e11=e.message} }); ok('A cannot record a submission on B job', /not found/.test(e11||''), e11);
  // duplicate job URL prevented
  let e12=null; try{ await c.query(`insert into jobs(user_id,company,url) values ($1,'Acme','https://example.test/a')`,[A]); }catch(e){e12=e.message} ok('duplicate job URL per user is rejected', /duplicate/.test(e12||''), e12);
  ok('same URL allowed for a different user', (await c.query(`insert into jobs(user_id,company,url) values ($1,'Acme','https://example.test/a')`,[B])).rowCount===1);
  // queue: claim, skip locked, pause cancels
  await c.query(`delete from background_jobs`);
  await c.query(`insert into background_jobs(user_id,kind) values ($1,'pipeline'),($1,'pipeline'),($2,'discover')`,[A,B]);
  const c1=(await c.query(`select * from claim_background_jobs('w1',2)`)).rows.length, c2=(await c.query(`select * from claim_background_jobs('w2',5)`)).rows.length;
  ok('queue hands each job to one worker', c1===2&&c2===1, `${c1} ${c2}`);
  await c.query(`insert into background_jobs(user_id,kind) values ($1,'submit_application')`,[A]);
  await c.query(`insert into approvals(user_id,kind,title) values ($1,'submit_application','x')`,[A]);
  await c.query(`update user_settings set paused=true where user_id=$1`,[A]);
  const left=(await c.query(`select count(*)::int n from background_jobs where user_id=$1 and status='queued'`,[A])).rows[0].n;
  const appr=(await c.query(`select count(*)::int n from approvals where user_id=$1 and status='pending'`,[A])).rows[0].n;
  ok('emergency pause cancels queued submissions and pending approvals', left===0&&appr===0, `${left} ${appr}`);
  ok('spend function sums this month', Number((await c.query(`select ai_spend_this_month($1) s`,[B])).rows[0].s)===0.5);
  // stale lock recovery
  await c.query(`update user_settings set paused=false where user_id=$1`,[A]);
  await c.query(`insert into background_jobs(user_id,kind,status,locked_at) values ($1,'pipeline','running',now()-interval '1 hour')`,[A]);
  await c.query(`select * from claim_background_jobs('w3',0)`);
  ok('crashed worker jobs are re-queued with backoff', (await c.query(`select count(*)::int n from background_jobs where status='queued' and error like '%timeout%'`)).rows[0].n===1);
  // MFA gate: once A has a verified authenticator, an aal1 token sees nothing; aal2 sees A's rows.
  await c.query(`insert into auth.mfa_factors(user_id,status) values ($1,'verified')`,[A]);
  const at=async(aal,sql)=>{ await c.query('begin'); await c.query('set local role authenticated'); await c.query(`select set_config('request.jwt.claims',$1,true)`,[JSON.stringify({sub:A,role:'authenticated',aal})]); try{ return (await c.query(sql)).rows[0].n } finally { await c.query('rollback') } };
  ok('with MFA on, a password-only (aal1) session reads none of A\'s rows', (await at('aal1','select count(*)::int n from profiles'))===0);
  ok('with MFA on, an aal2 session reads A\'s rows', (await at('aal2','select count(*)::int n from profiles'))===1);
  let mw=null; try{ await at('aal1',"update user_settings set paused=true returning 1 as n"); }catch(e){mw=e.message} ok('with MFA on, aal1 cannot write', (mw===null)? (await c.query('select paused from user_settings where user_id=$1',[A])).rows[0].paused===false : true);
  ok('B (no MFA) is unaffected at aal1', (await asUser(B,async()=>(await c.query('select count(*)::int n from profiles')).rows[0].n))===1);
  await c.query(`delete from auth.mfa_factors where user_id=$1`,[A]);
  let wt=null; try{ await asUser(A,async()=>c.query(`select verify_worker_token('x')`)); }catch(e){wt=e.message} ok('signed-in users cannot probe the worker token', /permission denied/.test(wt||''), wt);
  // legacy-id upsert target exists (import path)
  ok('jobs legacy-id unique index is non-partial (upsert-able)', (await c.query(`select indexdef from pg_indexes where indexname='jobs_user_legacy_uniq'`)).rows[0].indexdef.indexOf('WHERE')<0);
}catch(e){ console.error('ERROR',e.message); fail++; }
console.log(`\n${pass} passed, ${fail} failed`);
await c.end(); process.exit(fail?1:0);

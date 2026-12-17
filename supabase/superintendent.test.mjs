import { PGlite } from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
const sql=readFileSync('../RRM_Dashboard/supabase/schema.sql','utf8')
const tables=['profiles','jobsites','workers','submissions','equipment_fleet','worker_attendance']
const setup=tables.map(t=>sql.split('CREATE TABLE IF NOT EXISTS public.'+t+' (')[1].split(');')[0]).map((s,i)=>'CREATE TABLE public.'+tables[i]+' ('+s+');').join('\n')
const uid='11111111-1111-4111-8111-111111111111', adm='22222222-2222-4222-8222-222222222222'
await db.exec(`create role authenticated; create role anon; create schema auth; grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid',true)::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select '{"email":"super@example.test"}'::jsonb $$;
${setup}
create table companies(id text,name text);
create table toolbox_topics(id text,status text,assigned_companies jsonb);
create table support_tickets(id text,user_email text,user_role text,company_name text,jobsite_name text,status text);
create table support_ticket_messages(ticket_id text,sender_role text);
create table faqs(id text);
create table jobsite_trades(jobsite_id text);
create table jobsite_setup_item_states(jobsite_id text);
create table checklist_templates(jobsite_id text);
grant all on all tables in schema public to authenticated,anon;
${tables.map(t=>'create policy permissive on '+t+' for all using(true) with check(true);').join('\n')}
insert into auth.users values ('${uid}'),('${adm}');
insert into profiles(id,email,role) values ('${adm}','admin@example.test','super_admin'), ('${uid}','super@example.test','foreman');
insert into companies values ('a','Alpha'),('b','Beta');
insert into jobsites(id,name,company_name,job_number) values ('1','One','Alpha','A01'),('2','Two','Alpha','A02'),('3','Three','Beta','B01');
insert into workers(id,name,job_site_id,company_name) values ('w1','Worker One','1','Alpha'),('w2','Worker Two','3','Beta');
`)
await db.exec(readFileSync('supabase/superintendent.sql','utf8'))
await db.exec(`set role authenticated; set app.uid='${adm}';`)
const assign=sites=>db.exec(`update profiles set company_id='a',company_name='Alpha',role='superintendent',assigned_jobsites='${JSON.stringify(sites)}' where id='${uid}'`)
await assert.rejects(assign(['3']),/valid sites/)
await assert.rejects(assign([]),/valid sites/)
await assign(['1'])
await db.exec(`set app.uid='${uid}';`)
const rows=async q=>(await db.query(q)).rows
assert.deepEqual(await rows('select id from jobsites'),[{id:'1'}])
assert.equal((await rows('select * from profiles')).length,1)
assert.equal((await rows('select * from workers')).length,0)
assert.deepEqual(await rows('select id from supervisor_crew()'),[{id:'w1'}])
assert.deepEqual(await rows("select * from supervisor_expiry('3')"),[])
assert.deepEqual(await rows("update profiles set role='boss' returning id"),[])
const submit=(site,mod)=>db.exec(`insert into submissions(id,module_type,title,company_name,foreman_name,foreman_email,job_site_id) values ('${site+mod}','${mod}','Test','Alpha','Sue','super@example.test','${site}')`)
await db.exec("insert into support_tickets values('t','super@example.test','superintendent','Alpha','One','open')")
await db.exec("insert into support_ticket_messages values('t','superintendent')")
await assert.rejects(db.exec("insert into support_tickets values('b','super@example.test','superintendent','Beta','Three','open')"),/row-level/)
await assert.rejects(db.exec("insert into support_ticket_messages values('t','super_admin')"),/row-level/)
await submit('1','near_miss')
await db.exec("select supervisor_follow_up('1near_miss','Guard installed')")
assert.equal((await rows("select data->'siteFollowUps'->0->>'message' as note from submissions"))[0].note,"Guard installed")
await assert.rejects(db.exec("select supervisor_follow_up('unknown','Test')"),/unavailable/)
await assert.rejects(submit('1','customer_coi'),/row-level/)
await assert.rejects(submit('2','near_miss'),/row-level/)
await assert.rejects(submit('3','near_miss'),/row-level/)
assert.deepEqual(await rows("delete from submissions returning id"),[])
await db.exec(`set app.uid='${adm}';`)
await assign(['2'])
await db.exec(`set app.uid='${uid}';`)
assert.equal((await rows('select * from submissions')).length,0)
console.log('PASS: assignment, isolation, read-only records, submission rights and revocation')
assert.equal((await rows("select * from support_tickets")).length,0)
const {default:ts}=await import(new URL('./node_modules/typescript/lib/typescript.js', (await import('node:url')).pathToFileURL(process.cwd()+'/')))
const source=readFileSync('../RRM_Dashboard/src/supervisorAccess.ts','utf8')
const js=ts.transpile(source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022})
const {supervisorPage,supervisorModules}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
for(const [slug] of supervisorModules) assert.ok(supervisorPage('/modules/'+slug,null))
for(const path of ['/admin-portal','/boss-portal','/modules/customer-coi','/modules/loss-control','/modules/schedule-meeting','/modules/referral','/modules/unknown']) assert.equal(supervisorPage(path,null),null)
assert.equal(supervisorPage('/modules/subcontractor-coi','upload'),'subcontractor-coi')
assert.equal(supervisorPage('/modules/certifications','edit'),'certifications')
assert.equal(supervisorPage('/','operations'),'home')
console.log('PASS: supervisor routes and scoped support')
await db.close()





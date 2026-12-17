-- Apply once to the shared database after the admin and field schemas.
-- Test in staging first. This removes anonymous access to the listed business tables.
begin;
alter table public.profiles add column if not exists company_id text,
 add column if not exists assigned_jobsites jsonb default '[]',
 add column if not exists status text default 'active',
 add column if not exists language_preference text default 'en';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
 check (role in ('admin','super_admin','boss','foreman','superintendent'));

-- Only the authenticated administrator's second, server-checked profile write can grant access.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,email,full_name,role,company_name,phone)
 values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name','New Member'),
 'foreman',coalesce(new.raw_user_meta_data->>'company_name','General Contractor'),
 coalesce(new.raw_user_meta_data->>'phone','')) on conflict(id) do nothing;
 return new;
end $$;

create schema if not exists rrm_private;
revoke all on schema rrm_private from public;
grant usage on schema rrm_private to authenticated;
create or replace function rrm_private.actor() returns text
language sql stable security definer set search_path='' as $$
 select role from public.profiles where id=auth.uid() and status='active'
$$;
create or replace function rrm_private.site_allowed(site text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
 select 1 from public.profiles p join public.companies c on c.id::text=p.company_id::text
 join public.jobsites j on j.company_name=c.name and j.id::text=site
 where p.id=auth.uid() and p.status='active' and p.role='superintendent'
 and p.company_name=c.name and p.assigned_jobsites ? site
 and not exists(select 1 from public.companies x where x.name=c.name and x.id<>c.id))
$$;
create or replace function rrm_private.guard_assignment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and coalesce(rrm_private.actor(),'') not in ('super_admin','admin') then
   if tg_op='UPDATE' and (old.role,old.company_id,old.company_name,old.assigned_jobsites,old.status,old.id,old.email)
      is distinct from (new.role,new.company_id,new.company_name,new.assigned_jobsites,new.status,new.id,new.email)
   then raise exception 'Administrator required for access changes'; end if;
   if tg_op='INSERT' and new.role<>'foreman' then raise exception 'Administrator required'; end if;
 end if;
 if new.role='superintendent' and new.status='active' then
   if coalesce(jsonb_array_length(new.assigned_jobsites),0)=0 or
      (select count(*) from public.companies c where c.name=new.company_name)<>1 or
      not exists(select 1 from public.companies c where c.id::text=new.company_id::text and c.name=new.company_name)
      or exists(select 1 from jsonb_array_elements_text(new.assigned_jobsites) s(site)
        where not exists(select 1 from public.jobsites j where j.id::text=s.site and j.company_name=new.company_name))
   then raise exception 'Choose valid sites from one uniquely identified company'; end if;
 end if;
 return new;
end $$;
drop trigger if exists rrm_assignment on public.profiles;
create trigger rrm_assignment before insert or update on public.profiles for each row execute function rrm_private.guard_assignment();

alter table if exists public.support_tickets drop constraint if exists support_tickets_user_role_check;
alter table if exists public.support_tickets add constraint support_tickets_user_role_check
 check(user_role in ('foreman','boss','super_admin','admin','superintendent')) not valid;
alter table if exists public.support_ticket_messages drop constraint if exists support_ticket_messages_sender_role_check;
alter table if exists public.support_ticket_messages add constraint support_ticket_messages_sender_role_check
 check(sender_role in ('foreman','boss','super_admin','admin','superintendent')) not valid;

-- Restrictive policies intersect existing permissive policies (including USING(true)).
-- The public schema here is shared by the field and administration apps.
do $migration$
declare t text; rd text; ins text; upd text; legacy text := 'rrm_private.actor() in (''foreman'',''boss'',''admin'',''super_admin'')';
begin
 foreach t in array array['profiles','companies','jobsites','workers','submissions','equipment_fleet',
 'worker_attendance','faqs','toolbox_topics','checklist_templates','jobsite_trades','jobsite_setup_item_states',
 'coi_requests','coi_records','company_trades','support_tickets','support_ticket_messages','subcontractor_coi']
 loop
  if to_regclass('public.'||t) is null then continue; end if;
  rd:='false'; ins:='false'; upd:='false';
  case
   when t='profiles' then
    rd:='id=auth.uid()';
   when t='jobsites' then rd:='rrm_private.site_allowed(id::text)';
   when t='submissions' then
    rd:=$q$rrm_private.site_allowed(job_site_id) and (module_type in ('daily_checklist','toolbox_talk','near_miss','equipment_inspection')
      or (module_type in ('add_equipment','claim_alert') and lower(foreman_email)=lower(auth.jwt()->>'email')))$q$;
    ins:=$q$rrm_private.site_allowed(job_site_id) and lower(foreman_email)=lower(auth.jwt()->>'email')
      and module_type in ('daily_checklist','toolbox_talk','near_miss','equipment_inspection','add_equipment','claim_alert')
      and coalesce(data->>'resolutionStatus','') not in ('closed_by_admin','resolved_by_boss')
      and coalesce(data->>'approvalStatus','pending_approval')='pending_approval'$q$;
   when t='support_tickets' then
    rd:=$q$lower(user_email)=lower(auth.jwt()->>'email') and exists
      (select 1 from public.jobsites j where j.name=support_tickets.jobsite_name
        and j.company_name=support_tickets.company_name and rrm_private.site_allowed(j.id::text))$q$;
    ins:=rd||' and user_role=''superintendent'' and status=''open''';
   when t='support_ticket_messages' then
    rd:='exists(select 1 from public.support_tickets ticket where ticket.id::text=support_ticket_messages.ticket_id::text)';
    ins:=rd||' and sender_role=''superintendent''';
   when t='equipment_fleet' then
    rd:='rrm_private.site_allowed(job_site_id)';
    ins:=rd||' and insurance_status=''under_review''';
   when t='worker_attendance' then
    rd:='rrm_private.site_allowed(job_site_id)';
    ins:=rd; upd:=rd;
   when t='checklist_templates' then rd:='jobsite_id is null or rrm_private.site_allowed(jobsite_id)';
   when t in ('jobsite_trades','jobsite_setup_item_states') then
    rd:='rrm_private.site_allowed(jobsite_id)'; ins:=rd; upd:=rd;
   when t='faqs' then rd:=$q$to_jsonb(faqs)->>'status'='published' and to_jsonb(faqs)->>'target_audience'='all'$q$;
   when t='toolbox_topics' then
    rd:=$q$status='active' and (assigned_companies='[]'::jsonb or exists
       (select 1 from public.profiles p where p.id=auth.uid() and
       (assigned_companies ? p.company_id::text or assigned_companies ? p.company_name)))$q$;
   else null;
  end case;
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon',t);
  execute format('revoke truncate on public.%I from authenticated',t);
  execute format('create policy rrm_read on public.%I as restrictive for select to authenticated using (%s or (rrm_private.actor()=''superintendent'' and (%s)))',t,legacy,rd);
  execute format('create policy rrm_insert on public.%I as restrictive for insert to authenticated with check (%s or (rrm_private.actor()=''superintendent'' and (%s)))',t,legacy,ins);
  execute format('create policy rrm_update on public.%I as restrictive for update to authenticated using (%s or (rrm_private.actor()=''superintendent'' and (%s))) with check (%s or (rrm_private.actor()=''superintendent'' and (%s)))',t,legacy,upd,legacy,upd);
  execute format('create policy rrm_delete on public.%I as restrictive for delete to authenticated using (%s)',t,legacy);
  execute format('create policy rrm_supervisor on public.%I for all to authenticated using (rrm_private.actor()=''superintendent'') with check (rrm_private.actor()=''superintendent'')',t);
 end loop;
end $migration$;
create policy rrm_admin_profile on public.profiles for all to authenticated
 using (rrm_private.actor() in ('admin','super_admin')) with check (rrm_private.actor() in ('admin','super_admin'));
create policy rrm_profile_remove on public.profiles as restrictive for delete to authenticated
 using (rrm_private.actor() in ('admin','super_admin'));
create policy rrm_profile_create on public.profiles as restrictive for insert to authenticated
 with check (rrm_private.actor() in ('admin','super_admin'));

-- Never return certificate files or policy numbers to the field supervisor.
create or replace function public.supervisor_crew() returns table(id text,name text,role text,trade text,job_site_id text)
language sql stable security definer set search_path='' as $$
 select w.id::text,w.name,w.role,w.trade,w.job_site_id from public.workers w
 where w.active and rrm_private.site_allowed(w.job_site_id)
$$;
create or replace function public.supervisor_expiry(site text) returns table(name text,expires text,kind text)
language sql stable security definer set search_path='' as $$
 select w.name||' - '||coalesce(x->>'name','Certification'), x->>'expiresDate','certifications'
 from public.workers w cross join lateral jsonb_array_elements(coalesce(w.certifications,'[]'::jsonb)) x
 where w.job_site_id=site and w.active and rrm_private.site_allowed(site)
 union all
 (select distinct on (s.data->>'subcontractorName') s.data->>'subcontractorName', s.data->>'policyExpDate','subcontractor-coi'
 from public.submissions s where s.job_site_id=site and rrm_private.site_allowed(site)
 and s.module_type='subcontractor_coi' and s.data ? 'policyExpDate' order by s.data->>'subcontractorName', s.created_at desc)
$$;
revoke all on function public.supervisor_crew(), public.supervisor_expiry(text) from public;
grant execute on function public.supervisor_crew(), public.supervisor_expiry(text) to authenticated;
-- Append a dated note without granting general UPDATE or final closure rights.
create or replace function public.supervisor_follow_up(report_id text, message text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if coalesce(length(trim(message)),0) not between 3 and 2000 then
   raise exception 'Enter a follow-up between 3 and 2000 characters';
 end if;
 update public.submissions s
 set data=jsonb_set(s.data,'{siteFollowUps}',coalesce(s.data->'siteFollowUps','[]'::jsonb) ||
     jsonb_build_array(jsonb_build_object('author',auth.uid(),'message',trim(message),'at',now())))
 where s.id=report_id and s.module_type='near_miss' and rrm_private.site_allowed(s.job_site_id)
   and coalesce(s.data->>'resolvedInField','false')<>'true'
   and coalesce(s.data->>'resolutionStatus','') not in ('closed_by_admin','resolved_by_boss','resolved_on_site');
 if not found then raise exception 'Report closed or unavailable'; end if;
end $$;
revoke all on function public.supervisor_follow_up(text,text) from public;
grant execute on function public.supervisor_follow_up(text,text) to authenticated;
commit;


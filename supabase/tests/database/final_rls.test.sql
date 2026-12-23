begin;
alter table public.events alter column checkin_token drop default;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Inspect effective database state, not only the migration source.
select is((select count(*) from pg_catalog.pg_policies
  where schemaname='public' and policyname like 'TEMPORARY DEVELOPMENT %'),0::bigint,
  'no prototype policy remains');
select is((select count(*) from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and not c.relrowsecurity),0::bigint,
  'every public application table has RLS enabled');
select ok(not exists(select 1 from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','v')
    and (has_table_privilege('anon',c.oid,'SELECT')
      or has_table_privilege('anon',c.oid,'INSERT')
      or has_table_privilege('anon',c.oid,'UPDATE')
      or has_table_privilege('anon',c.oid,'DELETE'))),
  'anon has no operational table or view privileges');
select ok(not exists(select 1 from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r'
    and (has_any_column_privilege('authenticated',c.oid,'INSERT')
      or has_any_column_privilege('authenticated',c.oid,'UPDATE')
      or has_table_privilege('authenticated',c.oid,'DELETE'))),
  'authenticated has no raw application table writes, including per-column grants');
select ok(not exists(select 1 from pg_catalog.pg_default_acl d
  join pg_catalog.pg_namespace n on n.oid=d.defaclnamespace
  join pg_catalog.pg_roles owner_role on owner_role.oid=d.defaclrole
  cross join lateral pg_catalog.aclexplode(d.defaclacl) acl
  where n.nspname='public' and owner_role.rolname='postgres' and acl.grantee in
    ((select oid from pg_catalog.pg_roles where rolname='anon'),
     (select oid from pg_catalog.pg_roles where rolname='authenticated'))),
  'future objects created by postgres do not default to client-role privileges');
select ok((select 'security_invoker=true'=any(c.reloptions) from pg_catalog.pg_class c
  where c.oid='public.officer_point_totals'::regclass)
  and (select 'security_invoker=true'=any(c.reloptions) from pg_catalog.pg_class c
  where c.oid='public.dashboard_summary'::regclass)
  and (select 'security_invoker=true'=any(c.reloptions) from pg_catalog.pg_class c
  where c.oid='public.point_history'::regclass),
  'all exposed views invoke underlying RLS as the caller');
select ok(not exists(select 1 from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and has_function_privilege('anon',p.oid,'EXECUTE')
    and p.oid not in (
      'public.get_active_cappy_phrases()'::regprocedure,
      'public.get_event_checkin(uuid)'::regprocedure,
      'public.submit_event_member_checkin(uuid,text,text)'::regprocedure
    )),
  'anon cannot execute any public application function except the Cappy display reader');
-- One reviewed allowlist catches newly exposed RPCs without a brittle count.
-- Required entry points are checked separately; private processing stays closed.
select ok(not has_function_privilege('authenticated','private.process_finished_events()','EXECUTE')
  and not has_function_privilege('authenticated','private.bulk_add_event_officers_legacy(bigint,bigint[],text)','EXECUTE')
  and not has_function_privilege('authenticated','private.process_due_tasks()','EXECUTE')
  and has_function_privilege('authenticated','public.claim_current_officer_identity()','EXECUTE')
  and has_function_privilege('authenticated','public.save_event_with_links(text,text,bigint,text,date,timestamptz,timestamptz,bigint[],bigint,text,text)','EXECUTE')
  and has_function_privilege('authenticated','public.save_event_with_signup_sheet(text,text,bigint,text,date,timestamptz,timestamptz,bigint[],text,bigint,text,text)','EXECUTE')
  and has_function_privilege('authenticated','public.create_event_location(text)','EXECUTE')
  and has_function_privilege('authenticated','public.rename_event_location(bigint,text)','EXECUTE')
  and has_function_privilege('authenticated','public.delete_event_location(bigint)','EXECUTE')
  and has_function_privilege('authenticated','public.confirm_premature_participation(bigint,text)','EXECUTE')
  and has_function_privilege('authenticated','public.change_event_signup(bigint,bigint,boolean)','EXECUTE')
  and has_function_privilege('authenticated','public.bulk_add_event_officers(bigint,bigint[])','EXECUTE')
  and has_function_privilege('authenticated','public.set_event_notification_settings(bigint,boolean,bigint[],bigint[],integer[],text,bigint,integer)','EXECUTE')
  and has_function_privilege('authenticated','public.set_task_notification_settings(bigint,boolean,bigint[],bigint[],integer[],text,bigint,integer)','EXECUTE')
  and has_function_privilege('authenticated','public.mark_all_notifications_read()','EXECUTE')
  and has_function_privilege('authenticated','public.set_task_due_time(bigint,time,text,bigint,integer)','EXECUTE')
  and has_function_privilege('authenticated','public.create_colored_catalog_value(text,text,text)','EXECUTE')
  and has_function_privilege('authenticated','public.set_catalog_color(text,bigint,text)','EXECUTE'),
  'essential checked RPCs remain callable and private processing stays closed');
select ok(has_function_privilege('authenticated','public.self_assign_task(bigint)','EXECUTE')
  and has_function_privilege('authenticated','public.bulk_assign_task_officers(bigint,bigint[])','EXECUTE')
  and has_function_privilege('authenticated','public.set_task_assignment_completion(bigint,bigint,boolean)','EXECUTE')
  and has_function_privilege('authenticated','public.set_task_assignment_completion(bigint,bigint,boolean,text)','EXECUTE')
  and has_function_privilege('authenticated','public.self_complete_task_assignment(bigint,text)','EXECUTE')
  and has_function_privilege('authenticated','public.approve_task_assignment_completion(bigint,bigint,text)','EXECUTE')
  and has_function_privilege('authenticated','public.reject_task_assignment_completion(bigint,bigint,text)','EXECUTE')
  and has_function_privilege('authenticated','public.set_task_need_status(bigint,boolean,text)','EXECUTE')
  and has_function_privilege('authenticated','public.remove_task_assignment(bigint,bigint)','EXECUTE')
  and has_function_privilege('authenticated','public.update_task_details(bigint,text,text,text,bigint,date,numeric)','EXECUTE')
  and has_table_privilege('authenticated','public.task_officer_assignments','SELECT')
  and not has_any_column_privilege('authenticated','public.task_officer_assignments','INSERT')
  and not has_any_column_privilege('authenticated','public.task_officer_assignments','UPDATE')
  and not has_table_privilege('authenticated','public.task_officer_assignments','DELETE'),
  'new Task read access and trusted mutation RPCs are granted without raw writes');
select ok(to_regprocedure('public.assign_task(bigint,bigint)') is null
  and to_regprocedure('public.save_event(text,text,bigint,text,timestamptz,timestamptz,bigint[],bigint)') is null
  and to_regprocedure('public.complete_task(bigint)') is null
  and to_regprocedure('public.approve_task(bigint)') is null
  and to_regprocedure('private.assign_task(bigint,bigint)') is null
  and to_regprocedure('private.save_event(text,text,bigint,text,timestamptz,timestamptz,bigint[],bigint)') is null
  and to_regprocedure('private.complete_task(bigint)') is null
  and to_regprocedure('private.approve_task(bigint)') is null
  and to_regprocedure('private.award_task(bigint)') is null,
  'retired compatibility RPCs and unused private helpers are absent');
select ok(to_regprocedure('public.delete_warning(bigint)') is not null
  and to_regprocedure('public.restore_warning(bigint)') is not null
  and to_regprocedure('private.delete_warning(bigint)') is not null
  and has_function_privilege('authenticated','public.delete_warning(bigint)','EXECUTE')
  and has_function_privilege('authenticated','public.restore_warning(bigint)','EXECUTE'),
  'trusted Warning Delete/Restore RPCs remain callable');
select ok(to_regprocedure('public.correct_historical_event_time_slots(bigint,bigint,bigint[])') is not null
  and has_function_privilege('authenticated',
    'public.correct_historical_event_time_slots(bigint,bigint,bigint[])','EXECUTE')
  and not has_function_privilege('anon',
    'public.correct_historical_event_time_slots(bigint,bigint,bigint[])','EXECUTE')
  and not has_function_privilege('authenticated',
    'private.correct_historical_event_time_slots(bigint,bigint,bigint[])','EXECUTE'),
  'historical Time Slot correction is exposed only through the authenticated trusted RPC');
select ok(not exists(select 1 from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and has_function_privilege('authenticated',p.oid,'EXECUTE')
    and p.oid not in (
      'public.get_active_cappy_phrases()'::regprocedure,
      'public.get_cappy_phrase_catalog(boolean)'::regprocedure,
      'public.change_cappy_phrase(text,bigint,bigint,text,text)'::regprocedure,
      'public.save_cappy_phrase_batch(text,bigint,text,text[])'::regprocedure,
      'public.change_event_signup(bigint,bigint,boolean)'::regprocedure,
      'public.change_event_time_slot_signup(bigint,bigint,bigint[],text)'::regprocedure,
      'public.bulk_add_event_officers(bigint,bigint[])'::regprocedure,
      'public.bulk_add_event_officers_to_slots(bigint,bigint[],bigint[])'::regprocedure,
      'public.correct_historical_event_time_slots(bigint,bigint,bigint[])'::regprocedure,
      'public.save_officer(text,bigint,text,bigint[],bigint,text,text,text)'::regprocedure,
      'public.save_officer_avatar(bigint,text,text)'::regprocedure,
      'public.claim_current_officer_identity()'::regprocedure,
      'public.set_officer_application_role(bigint,text)'::regprocedure,
      'public.cancel_event(bigint)'::regprocedure,
      'public.restore_event(bigint)'::regprocedure,
      'public.add_manual_transaction(bigint,numeric,text,text,bigint)'::regprocedure,
      'public.create_position(text)'::regprocedure,
      'public.rename_position(bigint,text)'::regprocedure,
      'public.delete_position(bigint)'::regprocedure,
      'public.create_branch(text)'::regprocedure,
      'public.rename_branch(bigint,text)'::regprocedure,
      'public.delete_branch(bigint)'::regprocedure,
      'public.create_event_type(text)'::regprocedure,
      'public.create_colored_catalog_value(text,text,text)'::regprocedure,
      'public.set_catalog_color(text,bigint,text)'::regprocedure,
      'public.rename_event_type(bigint,text)'::regprocedure,
      'public.delete_event_type(bigint)'::regprocedure,
      'public.restore_event_type(bigint)'::regprocedure,
      'public.restore_branch(bigint)'::regprocedure,
      'public.restore_position(bigint)'::regprocedure,
      'public.restore_event_location(bigint)'::regprocedure,
      'public.set_participation_rate(numeric)'::regprocedure,
      'public.remove_participation_award(bigint)'::regprocedure,
      'public.create_warning(bigint,text)'::regprocedure,
      'public.update_warning(bigint,text)'::regprocedure,
      'public.decide_warning(bigint,text)'::regprocedure,
      'public.delete_warning(bigint)'::regprocedure,
      'public.restore_warning(bigint)'::regprocedure,
      'public.set_event_notification_settings(bigint,boolean,bigint[],bigint[],integer[],text,bigint,integer)'::regprocedure,
      'public.set_task_notification_settings(bigint,boolean,bigint[],bigint[],integer[],text,bigint,integer)'::regprocedure,
      'public.set_task_due_time(bigint,time,text,bigint,integer)'::regprocedure,
      'public.mark_notification_read(bigint)'::regprocedure,
      'public.set_notification_read_status(bigint,boolean)'::regprocedure,
      'public.mark_notification_opened(bigint)'::regprocedure,
      'public.mark_notifications_reviewed(text,bigint)'::regprocedure,
      'public.mark_all_notifications_read()'::regprocedure,
      'public.void_warning(bigint)'::regprocedure,
      'public.remove_event(bigint)'::regprocedure,
      'public.delete_event(bigint)'::regprocedure,
      'public.restore_deleted_event(bigint)'::regprocedure,
      'public.update_point_transaction(bigint,numeric)'::regprocedure,
      'public.remove_point_transaction(bigint)'::regprocedure,
      'public.save_event_with_links(text,text,bigint,text,date,timestamptz,timestamptz,bigint[],bigint,text,text)'::regprocedure,
      'public.save_event_with_signup_sheet(text,text,bigint,text,date,timestamptz,timestamptz,bigint[],text,bigint,text,text)'::regprocedure,
      'public.save_event_with_capacity_and_time_slots(text,text,bigint,text,date,timestamptz,timestamptz,bigint[],text,integer,bigint,text,text,jsonb)'::regprocedure,
      'public.save_task(text,text,text,bigint,date,numeric,boolean)'::regprocedure,
      'public.create_recurring_event(text,text,bigint,text,bigint[],text,text,uuid,text,date[],timestamptz[],timestamptz[])'::regprocedure
      ,'public.create_recurring_event(text,text,bigint,text,bigint[],text,text,text,uuid,text,date[],timestamptz[],timestamptz[])'::regprocedure
      ,'public.create_recurring_event_with_capacity_and_time_slots(text,text,bigint,text,bigint[],text,text,text,integer,uuid,text,date[],timestamptz[],timestamptz[],jsonb)'::regprocedure
      ,'public.create_recurring_task(text,text,text,bigint,numeric,boolean,uuid,text,date[])'::regprocedure
      ,'public.remove_task(bigint)'::regprocedure
      ,'public.restore_event_archive(bigint)'::regprocedure
      ,'public.restore_task(bigint)'::regprocedure
      ,'public.mutate_recurring_event(bigint,text,text,uuid,bigint,integer,jsonb,text,date[])'::regprocedure
      ,'public.mutate_recurring_event_with_capacity_and_time_slots(bigint,text,text,uuid,bigint,integer,jsonb,text,date[],boolean,integer)'::regprocedure
      ,'public.mutate_recurring_task(bigint,text,text,uuid,bigint,integer,jsonb,text,date[])'::regprocedure
      ,'public.set_task_event_links(bigint[],bigint[])'::regprocedure
      ,'public.save_task_with_events(text,text,text,bigint,date,numeric,boolean,bigint[])'::regprocedure
      ,'public.create_recurring_task_with_events(text,text,text,bigint,numeric,boolean,uuid,text,date[],bigint[])'::regprocedure
      ,'public.update_task_details_with_events(bigint,text,text,text,bigint,date,numeric,bigint[])'::regprocedure
      ,'public.mutate_recurring_task_with_events(bigint,text,text,uuid,bigint,integer,jsonb,text,date[],bigint[])'::regprocedure
      ,'public.set_own_task_assignment_progress(bigint,boolean,text)'::regprocedure
      ,'public.self_assign_task(bigint)'::regprocedure
      ,'public.bulk_assign_task_officers(bigint,bigint[])'::regprocedure
      ,'public.set_task_assignment_completion(bigint,bigint,boolean)'::regprocedure
      ,'public.set_task_assignment_completion(bigint,bigint,boolean,text)'::regprocedure
      ,'public.set_task_need_status(bigint,boolean,text)'::regprocedure
      ,'public.self_complete_task_assignment(bigint,text)'::regprocedure
      ,'public.approve_task_assignment_completion(bigint,bigint,text)'::regprocedure
      ,'public.reject_task_assignment_completion(bigint,bigint,text)'::regprocedure
      ,'public.remove_task_assignment(bigint,bigint)'::regprocedure
      ,'public.update_task_details(bigint,text,text,text,bigint,date,numeric)'::regprocedure
      ,'public.create_event_location(text)'::regprocedure
      ,'public.rename_event_location(bigint,text)'::regprocedure
      ,'public.delete_event_location(bigint)'::regprocedure
      ,'public.create_task_type(text)'::regprocedure
      ,'public.rename_task_type(bigint,text)'::regprocedure
      ,'public.delete_task_type(bigint)'::regprocedure
      ,'public.restore_task_type(bigint)'::regprocedure
      ,'public.confirm_premature_participation(bigint,text)'::regprocedure
      ,'public.set_branch_active(bigint,boolean)'::regprocedure
      ,'public.set_position_active(bigint,boolean)'::regprocedure
      ,'public.event_signup_counts()'::regprocedure
      ,'public.save_event_with_capacity(text,text,bigint,text,date,timestamptz,timestamptz,bigint[],text,integer,bigint,text,text)'::regprocedure
      ,'public.create_recurring_event_with_capacity(text,text,bigint,text,bigint[],text,text,text,integer,uuid,text,date[],timestamptz[],timestamptz[])'::regprocedure
      ,'public.mutate_recurring_event_with_capacity(bigint,text,text,uuid,bigint,integer,jsonb,text,date[],boolean,integer)'::regprocedure
      ,'public.mutate_recurring_event_lifecycle(bigint,text,text,uuid,bigint,integer)'::regprocedure
      ,'public.mutate_recurring_task_lifecycle(bigint,text,text,uuid,bigint,integer)'::regprocedure
      ,'public.record_google_calendar_sync_results(bigint[],bigint[],jsonb)'::regprocedure
      ,'public.apply_google_calendar_sync_results(bigint[],bigint[],jsonb)'::regprocedure
      ,'public.get_google_calendar_sync_event(bigint)'::regprocedure
      ,'public.current_linked_active_officer_id()'::regprocedure
      ,'public.get_event_checkin(uuid)'::regprocedure
      ,'public.submit_event_member_checkin(uuid,text,text)'::regprocedure
      ,'public.confirm_event_attendance(bigint,bigint[])'::regprocedure
      ,'public.qr_change_event_signup(uuid,boolean,text)'::regprocedure
      ,'public.qr_set_event_time_slots(uuid,bigint[])'::regprocedure
      ,'public.set_event_attendance(bigint,bigint,boolean,bigint)'::regprocedure
      ,'public.get_event_members(bigint)'::regprocedure
      ,'public.get_event_member_count(bigint)'::regprocedure
      ,'public.save_event_member(bigint,text,text,bigint)'::regprocedure
      ,'public.delete_event_member(bigint,bigint)'::regprocedure
      ,'public.save_academic_period(text,date,date,bigint)'::regprocedure
      ,'public.academic_period_context()'::regprocedure
      ,'public.assert_academic_period_writable(bigint)'::regprocedure
      ,'public.assert_academic_period_context_writable(text)'::regprocedure
      ,'public.academic_period_point_summary(bigint)'::regprocedure
      ,'public.add_negative_point(bigint,bigint,bigint,text)'::regprocedure
      ,'public.change_event_signup(bigint,bigint,boolean,text)'::regprocedure
      ,'public.bulk_add_event_officers(bigint,bigint[],text)'::regprocedure
      ,'public.save_event_with_resources(text,text,bigint,text,date,timestamptz,timestamptz,bigint[],text,integer,bigint,text,text,jsonb,jsonb)'::regprocedure
      ,'public.save_event_with_resources_and_officers(text,text,bigint,text,date,timestamptz,timestamptz,bigint[],text,integer,text,text,jsonb,jsonb,jsonb,text)'::regprocedure
      ,'public.create_recurring_event_with_resources(text,text,bigint,text,bigint[],text,text,text,integer,uuid,text,date[],timestamptz[],timestamptz[],jsonb,jsonb)'::regprocedure
      ,'public.create_recurring_event_with_resources_and_officers(text,text,bigint,text,bigint[],text,text,text,integer,uuid,text,date[],timestamptz[],timestamptz[],jsonb,jsonb,jsonb,text)'::regprocedure
      ,'public.mutate_recurring_event_with_resources(bigint,text,text,uuid,bigint,integer,jsonb,text,date[],boolean,integer,jsonb)'::regprocedure
      ,'public.save_task_with_resources(text,text,text,bigint,date,numeric,boolean,bigint[],jsonb)'::regprocedure
      ,'public.save_task_with_resources_and_officers(text,text,text,bigint,date,numeric,boolean,bigint[],jsonb,bigint[])'::regprocedure
      ,'public.create_recurring_task_with_resources(text,text,text,bigint,numeric,boolean,uuid,text,date[],bigint[],jsonb)'::regprocedure
      ,'public.create_recurring_task_with_resources_and_officers(text,text,text,bigint,numeric,boolean,uuid,text,date[],bigint[],jsonb,bigint[],text)'::regprocedure
      ,'public.update_task_details_with_resources(bigint,text,text,text,bigint,date,numeric,bigint[],jsonb)'::regprocedure
      ,'public.mutate_recurring_task_with_resources(bigint,text,text,uuid,bigint,integer,jsonb,text,date[],bigint[],jsonb)'::regprocedure
      ,'public.save_event_with_resources_atomic(jsonb,text,text,bigint,text,date,timestamptz,timestamptz,bigint[],uuid,text,integer,bigint,text,text,jsonb,jsonb,jsonb,text)'::regprocedure
      ,'public.create_recurring_event_with_resources_atomic(jsonb,text,text,bigint,text,bigint[],text,text,text,integer,uuid,text,date[],timestamptz[],timestamptz[],jsonb,jsonb,jsonb,text)'::regprocedure
      ,'public.mutate_recurring_event_with_resources_atomic(jsonb,bigint,text,text,uuid,bigint,integer,jsonb,text,date[],boolean,integer,jsonb)'::regprocedure
      ,'public.save_task_with_resources_atomic(jsonb,text,text,text,bigint,date,numeric,boolean,bigint[],jsonb,uuid,bigint[])'::regprocedure
      ,'public.create_recurring_task_with_resources_atomic(jsonb,text,text,text,bigint,numeric,boolean,uuid,text,date[],bigint[],jsonb,bigint[],text)'::regprocedure
      ,'public.update_task_details_with_resources_atomic(jsonb,bigint,text,text,text,bigint,date,numeric,bigint[],jsonb)'::regprocedure
      ,'public.mutate_recurring_task_with_resources_atomic(jsonb,bigint,text,text,uuid,bigint,integer,jsonb,text,date[],bigint[],jsonb)'::regprocedure
    )), 'authenticated has no unreviewed public RPC entry point');

-- Fixtures are inserted as database owner. Every probe below changes to the
-- real PostgREST roles with a request JWT sub; all fixture writes roll back.
insert into auth.users(id,email) values
  ('00000000-0000-4000-8000-000000000401','rls-admin@example.org'),
  ('00000000-0000-4000-8000-000000000402','rls-lead@example.org'),
  ('00000000-0000-4000-8000-000000000403','rls-officer@example.org'),
  ('00000000-0000-4000-8000-000000000404','rls-inactive@example.org'),
  ('00000000-0000-4000-8000-000000000405','rls-unlinked@example.org');
insert into officers(id,name,utep_email,position_id,application_role,status,auth_user_id) values
  (-401,'RLS Admin','rls-admin@example.org',(select id from positions where name='Officer'),'admin','active','00000000-0000-4000-8000-000000000401'),
  (-402,'RLS Lead','rls-lead@example.org',(select id from positions where name='Lead'),'officer','active','00000000-0000-4000-8000-000000000402'),
  (-403,'RLS Officer','rls-officer@example.org',(select id from positions where name='Officer'),'officer','active','00000000-0000-4000-8000-000000000403'),
  (-404,'RLS Inactive','rls-inactive@example.org',(select id from positions where name='Officer'),'officer','inactive','00000000-0000-4000-8000-000000000404');
insert into officer_branches(officer_id,branch_id)
  select -402,id from branches where name='intro';
insert into events(id,name,description,location,event_type_id,starts_at,ends_at) values
  (-401,'RLS Global','Test event','TBA',(select id from event_types where name='Meeting'),'2099-09-20 09:00-06','2099-09-20 10:00-06'),
  (-402,'RLS Intro','Test event','TBA',(select id from event_types where name='Meeting'),'2099-09-20 09:00-06','2099-09-20 10:00-06'),
  (-403,'RLS ICPC','Test event','TBA',(select id from event_types where name='Meeting'),'2099-09-20 09:00-06','2099-09-20 10:00-06');
insert into event_branches(event_id,branch_id)
  select -402,id from branches where name='intro'
  union all select -403,id from branches where name='icpc';
insert into point_transactions(id,officer_id,points,reason,award_type) values
  (-401,-403,2,'RLS active points','manual'),
  (-402,-403,5,'RLS removed points','manual');
update point_transactions set removed_at=now(),removed_by='00000000-0000-4000-8000-000000000401' where id=-402;
insert into officer_warnings(id,officer_id,reason,status) values
  (-401,-403,'RLS approved own','approved'),
  (-402,-403,'RLS pending own','pending'),
  (-403,-403,'RLS rejected own','rejected'),
  (-404,-402,'RLS other approved','approved');
insert into warning_approvals(warning_id,approver_id,approver_role) values
  (-402,'00000000-0000-4000-8000-000000000401','President');
insert into audit_logs(id,actor_id,action,entity_type,entity_id) values
  (-401,'00000000-0000-4000-8000-000000000401','rls_test','officer','-403');

-- Anonymous: actual SELECT, INSERT, UPDATE, DELETE, RPC, and view requests.
set local role anon;
select throws_ok($$select * from officers$$,'42501',null,'anon cannot list officers or read contact emails');
select throws_ok($$select * from point_transactions$$,'42501',null,'anon cannot read points');
select throws_ok($$select * from dashboard_summary$$,'42501',null,'anon cannot read dashboard view');
select throws_ok($$select save_officer('Attack',17,'active',null,null,'attack-anon@example.org')$$,
  '42501',null,'anon cannot invoke trusted mutation');
select throws_ok($$select private.process_finished_events()$$,
  '42501',null,'anon cannot invoke private points processor');
reset role;

-- A valid authenticated role with no officer, or an inactive linked officer,
-- gets no application rows, including aggregate views and warning data.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000405',true);
set local role authenticated;
select is((select count(*) from officers),0::bigint,'unlinked user sees no officers');
select is((select count(*) from events),0::bigint,'unlinked user sees no events');
select is((select count(*) from dashboard_summary),0::bigint,'unlinked user sees no aggregate dashboard row');
select is((select count(*) from officer_warnings),0::bigint,'unlinked user sees no warnings');
select is(claim_current_officer_identity(),null::bigint,
  'unlinked account cannot claim an unrelated officer');
select throws_ok($$select change_event_signup(-402,-403,false)$$,
  'P0001','Unauthorized','unlinked user cannot call signup RPC successfully');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000404',true);
select is((select count(*) from officers),0::bigint,'inactive linked officer sees no officers');
select is((select count(*) from dashboard_summary),0::bigint,'inactive linked officer sees no dashboard row');
select is(claim_current_officer_identity(),null::bigint,
  'inactive account cannot reclaim application access');

-- Normal officer: peer reads work, but every direct mutation path is shut.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000403',true);
select is((select count(*) from officers),4::bigint,'normal officer can read peer directory including inactive history');
select is((select utep_email from officers where id=-401),'rls-admin@example.org',
  'approved officer can read permitted peer contact email');
select is((select count(*) from point_transactions),2::bigint,'normal officer can read point history');
select is((select total_points from officer_point_totals where id=-403),2::numeric,
  'point totals exclude removed transactions');
select is((select count(*) from dashboard_summary),1::bigint,'normal officer can read dashboard summary');
select is((select count(*) from officer_warnings),1::bigint,
  'normal officer sees only own approved warning');
select is((select count(*) from officer_warnings where id in (-402,-403,-404)),0::bigint,
  'normal officer cannot see pending, rejected, or other warning');
select is((select count(*) from warning_approvals),0::bigint,'normal officer cannot enumerate warning approvals');
select is((select count(*) from audit_logs),0::bigint,'normal officer cannot read System Log');
select throws_ok($$insert into officers(name,utep_email,position_id) values('Attack','attack-officer@example.org',17)$$,
  '42501',null,'normal officer cannot insert officer');
select throws_ok($$insert into events(name,description,location,event_type_id,starts_at,ends_at) values('Attack','Test event','TBA',1,'2099-09-20 09:00-06','2099-09-20 10:00-06')$$,
  '42501',null,'normal officer cannot create event directly');
select throws_ok($$insert into event_officers(event_id,officer_id) values(-402,-403)$$,
  '42501',null,'self-signup direct insert is denied in favor of trusted RPC');
select lives_ok($$select change_event_signup(-402,-403,false)$$,
  'normal officer can self-signup through trusted RPC');
select lives_ok($$select change_event_signup(-402,-403,true)$$,
  'normal officer can self-signout through trusted RPC');
select throws_ok($$insert into point_transactions(officer_id,points,reason,award_type) values(-403,1000000,'Attack','manual')$$,
  '42501',null,'normal officer cannot forge points directly');
select throws_ok($$insert into officer_warnings(officer_id,reason) values(-402,'Attack')$$,
  '42501',null,'normal officer cannot create warning');
select throws_ok($$insert into audit_logs(action,entity_type,entity_id) values('fake','officer','-403')$$,
  '42501',null,'normal officer cannot forge audit entry');

-- Lead: same peer reads, no raw write to acquire another branch or event.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000402',true);
select is((select count(*) from events),3::bigint,'Lead can read operational events');
select is((select count(*) from officer_warnings),1::bigint,'Lead sees own approved warning only');
select is((select count(*) from audit_logs),0::bigint,'Lead cannot read audit logs');
select throws_ok($$insert into event_branches(event_id,branch_id) values(-403,1)$$,
  '42501',null,'Lead cannot take over unrelated event by raw branch insert');
select lives_ok($$select change_event_signup(-402,-403,false)$$,
  'Lead can manage another signup through trusted scoped RPC');
select lives_ok($$select change_event_signup(-403,-403,false)$$,
  'Lead trusted RPC can manage signups across Event Branches');
select lives_ok($$select cancel_event(-402)$$,'Lead can cancel managed event via trusted RPC');

-- Admin: broad reads and checked RPC writes; raw writes stay denied.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000401',true);
select is((select count(*) from officer_warnings),4::bigint,'admin reads every warning');
select is((select count(*) from audit_logs where id=-401),1::bigint,
  'admin reads the fixture System Log record alongside new mutation entries');
select throws_ok($$update officers set application_role='officer' where id=-401$$,
  '42501',null,'admin cannot bypass role-management safeguards with raw update');
select throws_ok($$delete from point_transactions where id=-401$$,
  '42501',null,'admin cannot erase point history directly');
select throws_ok($$delete from audit_logs where id=-401$$,
  '42501',null,'admin cannot delete audit history directly');
select throws_ok($$delete from officer_warnings where id=-401$$,
  '42501',null,'admin cannot physically delete warning history');
select lives_ok($$select delete_warning(-401)$$,
  'Admin can reversibly delete a Warning through the trusted RPC');
select is((select count(*) from officer_warnings where id=-401),1::bigint,
  'Warning row remains after reversible deletion');
select isnt((select deleted_at from officer_warnings where id=-401),null::timestamptz,
  'Admin Delete records its lifecycle marker');
select is((select count(*) from audit_logs where action='warning.deleted' and entity_id='-401' and actor_officer_id=-401),1::bigint,
  'Admin Delete records an attributed audit entry');
select lives_ok($$select restore_warning(-401)$$,
  'Admin can restore a Warning through the trusted RPC');
select is((select deleted_at from officer_warnings where id=-401),null::timestamptz,
  'Admin Restore clears the deletion marker');
select is((select count(*) from audit_logs where action='warning.restored' and entity_id='-401' and actor_officer_id=-401),1::bigint,
  'Admin Restore records an attributed audit entry');
select lives_ok($$select save_officer('RLS created',17,'active',null,null,'rls-created@example.org')$$,
  'admin officer-save RPC still works after raw writes are revoked');
select lives_ok($$select save_event_with_links('RLS admin event','Test event',(select id from event_types where name='Meeting'),'TBA','2099-09-22'::date,'2099-09-22 09:00-06','2099-09-22 10:00-06',null)$$,
  'admin event-save RPC still creates global events');
select lives_ok($$select add_manual_transaction(-403,1,'RLS admin correction','correction')$$,
  'admin points RPC still works');
select lives_ok($$select set_officer_application_role(-403,'admin')$$,
  'admin role-management RPC still works');
select lives_ok($$select cancel_event(-401)$$,
  'admin cancellation RPC still works on global events');

select * from finish();
rollback;

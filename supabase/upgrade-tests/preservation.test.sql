begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

select is((select count(*) from public.point_transactions where participation_attendance_withdrawn),
  0::bigint,'historical Points are never classified as attendance withdrawals');

select results_eq($$select e.id,to_jsonb(e)-'delete_points_suspended'-'participation_rate_version'-'checkin_token'
  from public.events e join upgrade_fixture.pre_event_delete_events old using(id) order by e.id$$,
  $$select id,original from upgrade_fixture.pre_event_delete_events order by id$$,
  'Event Delete migration preserves legacy cancelled and archived Event fields');
select results_eq($$select p.id,to_jsonb(p)-'event_delete_suspended'-'participation_attendance_withdrawn'
  from public.point_transactions p join upgrade_fixture.pre_event_delete_points old using(id) order by p.id$$,
  $$select id,original from upgrade_fixture.pre_event_delete_points order by id$$,
  'Event Delete migration preserves legacy linked Point values and removal meanings');
select is((select count(*) from public.events where id in (93301,93302) and not delete_points_suspended),
  2::bigint,'legacy archived and cancelled Events are never classified as new Deletes');
select is((select count(*) from public.point_transactions where id in (93301,93302,93303)
  and not event_delete_suspended),3::bigint,'legacy Points are never marked suspended by Event Delete');
select is((select count(*) from public.event_calendar_sync_failures),0::bigint,
  'historical upgrade does not invent Calendar synchronization failures');

select results_eq($$select t.id,to_jsonb(t)-'due_time'-'no_longer_needed_at'-'no_longer_needed_by' from tasks t
  join upgrade_fixture.pre_task_corrections_tasks original using(id) order by t.id$$,
 $$select id,original from upgrade_fixture.pre_task_corrections_tasks order by id$$,
 'historical Task correction migration preserves all existing Task fields and lifecycle');
select results_eq($$select a.task_id,a.officer_id,to_jsonb(a)-'removed_at'-'removed_by'-'completion_approval_pending'-'started_at'
  from task_officer_assignments a join upgrade_fixture.pre_task_corrections_assignments original
    using(task_id,officer_id) order by a.task_id,a.officer_id$$,
 $$select task_id,officer_id,original from upgrade_fixture.pre_task_corrections_assignments order by task_id,officer_id$$,
 'historical Task correction migration preserves assignment, completion and approval history');
select results_eq($$select p.id,to_jsonb(p)-'task_reconciliation_suspended'-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p
  join upgrade_fixture.pre_task_corrections_points original using(id) order by p.id$$,
 $$select id,original from upgrade_fixture.pre_task_corrections_points order by id$$,
 'historical Task correction migration preserves every existing Point amount, removal and actor');
select results_eq($$select id,to_jsonb(a) from audit_logs a order by id$$,
 $$select id,original from upgrade_fixture.pre_task_corrections_audit order by id$$,
 'historical Task correction migration preserves every existing audit');

select results_eq($$select id,to_jsonb(t)-'due_time'-'no_longer_needed_at'-'no_longer_needed_by' from tasks t order by id$$,
 $$select id,original from upgrade_fixture.pre_task_delete_restore_tasks order by id$$,
 'Task Delete/Restore migration preserves all historical Task lifecycle fields');
select results_eq($$select task_id,officer_id,to_jsonb(a)-'completion_approval_pending'-'started_at' from task_officer_assignments a order by task_id,officer_id$$,
 $$select task_id,officer_id,original from upgrade_fixture.pre_task_delete_restore_assignments order by task_id,officer_id$$,
 'Task Delete/Restore migration preserves assignment and completion history');
select results_eq($$select id,to_jsonb(p)-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p order by id$$,
 $$select id,original from upgrade_fixture.pre_task_delete_restore_points order by id$$,
 'Task Delete/Restore migration does not reclassify historical Point removals');
select results_eq($$select id,to_jsonb(a) from audit_logs a order by id$$,
 $$select id,original from upgrade_fixture.pre_task_delete_restore_audit order by id$$,
 'Task Delete/Restore migration preserves existing audit evidence');

-- Recoverable catalogs add availability only; all prior IDs/values/flags stay.
select results_eq($$select id,to_jsonb(p) from positions p order by id$$,
 $$select id,original from upgrade_fixture.pre_recoverable_positions order by id$$,
 'recoverable catalogs preserve required/custom Position IDs, codes and legacy retirement');
select results_eq($$select id,to_jsonb(b)-'color' from branches b order by id$$,
 $$select id,original from upgrade_fixture.pre_recoverable_branches order by id$$,
 'recoverable catalogs preserve Branch IDs and prior availability');
select results_eq($$select id,to_jsonb(t)-'color' from event_types t order by id$$,
 $$select id,original from upgrade_fixture.pre_recoverable_types order by id$$,
 'recoverable catalogs preserve historical Event Types and unavailable values');
select results_eq($$select id,to_jsonb(l)-'is_active' from event_locations l order by id$$,
 $$select id,original from upgrade_fixture.pre_recoverable_locations order by id$$,
 'recoverable catalogs preserve location IDs, text and normalization');
select results_eq($$select id,event_type_id,location,location_id from events order by id$$,
 $$select * from upgrade_fixture.pre_recoverable_events order by id$$,
 'recoverable catalogs never rewrite historical Event references or location snapshots');
select results_eq($$select officer_id,branch_id from officer_branches order by officer_id,branch_id$$,
 $$select * from upgrade_fixture.pre_recoverable_memberships order by officer_id,branch_id$$,
 'recoverable catalogs preserve all Officer Branch memberships');

-- Direct Admin management changes new writes only, never legacy history.
select results_eq($$select id,to_jsonb(w)-'deleted_at'-'deleted_by'-'origin' from officer_warnings w order by id$$,
 $$select id,original from upgrade_fixture.pre_direct_admin_warnings order by id$$,
 'direct Admin migration preserves every Warning including pending/rejected/voided states');
select results_eq($$select warning_id,approver_id,to_jsonb(a) from warning_approvals a order by warning_id,approver_id$$,
 $$select warning_id,approver_id,original from upgrade_fixture.pre_direct_admin_approvals order by warning_id,approver_id$$,
 'direct Admin migration preserves approval snapshots, actor IDs, decisions and timestamps');

select results_eq($$select id,officer_id,reason,status,created_at,voided_at,voided_by from officer_warnings order by id$$,
 $$select id,officer_id,reason,status,created_at,voided_at,voided_by from upgrade_fixture.pre_recoverable_warning_rows order by id$$,
 'recoverable Warning migration preserves legacy identity, status, reason and Void history');
select is((select count(*) from officer_warnings where deleted_at is not null),0::bigint,
 'historical Warnings are not inferred to be deleted');
select results_eq($$select warning_id,approver_id,to_jsonb(a) from warning_approvals a order by warning_id,approver_id$$,
 $$select warning_id,approver_id,original from upgrade_fixture.pre_recoverable_warning_approvals order by warning_id,approver_id$$,
 'recoverable Warning migration preserves every approval record');

-- New Event and Task lifecycle fields do not rewrite rows snapshotted earlier.
select results_eq($$select p.id,to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'event_delete_suspended'-'participation_attendance_withdrawn'
  from point_transactions p join upgrade_fixture.pre_independent_manual_points original using(id) order by p.id$$,
 $$select id,original from upgrade_fixture.pre_independent_manual_points order by id$$,
 'independent manual migration preserves every historical Point row including direct edits and removals');
select results_eq($$select id,to_jsonb(a) from audit_logs a order by id$$,
 $$select id,original from upgrade_fixture.pre_independent_manual_audit order by id$$,
 'independent manual migration preserves every audit row and actor');
select results_eq($$select id,to_jsonb(e)-'delete_points_suspended'-'participation_rate_version'-'checkin_token' from events e order by id$$,
 $$select id,original from upgrade_fixture.pre_independent_manual_events order by id$$,
 'independent manual migration preserves rates, processing markers and lifecycle combinations');
select results_eq($$select to_jsonb(eo)-'participation_type'-'checked_in_at'-'attendance_absent_at' from event_officers eo order by event_id,officer_id$$,
 $$select original || jsonb_build_object('removed_at',null) from upgrade_fixture.pre_independent_manual_signups order by (original->>'event_id')::bigint,(original->>'officer_id')::bigint$$,
 'independent manual migration preserves canonical signups');
select results_eq($$select to_jsonb(s)-'checked_in_at'-'attendance_absent_at' from event_time_slot_officers s order by slot_id,officer_id$$,
 $$select original from upgrade_fixture.pre_independent_manual_slots order by (original->>'slot_id')::bigint,(original->>'officer_id')::bigint$$,
 'independent manual migration preserves slot selections');

select is((select count(*) from point_transactions where participation_superseded_at is not null),0::bigint,
 'participation upgrade never invents premature-removal intent');
select is((select count(*) from point_transactions where participation_schedule_suspended),0::bigint,
 'participation upgrade never invents mechanical schedule suspension on historical rows');
select is((select count(*) from private.event_participation_basis),0::bigint,
 'participation upgrade leaves historical eligibility basis explicitly unknown');

select is(to_regclass('public.event_waitlist')::text,null::text,
  'operational Waitlist table is removed after the contract migration');
select results_eq(
  $$select (details->>'waitlist_id')::bigint,(details->>'event_id')::bigint,
      (details->>'officer_id')::bigint,(details->>'joined_at')::timestamptz
    from audit_logs where action='event.waitlist_retired' and entity_id='92201'
    order by (details->>'waitlist_id')::bigint$$,
  $$select id,event_id,officer_id,joined_at from upgrade_fixture.pre_event_waitlist order by id$$,
  'each pending Waitlist entry is retired with its Event, Officer, and original join time');
select is((select count(*) from audit_logs where action='event.waitlist_retired'
  and entity_id='92201' and details->>'waitlist_id'='92211'),1::bigint,
  'pre-existing retirement history is not duplicated');
select is((select count(*) from event_officers where event_id=92201 and officer_id in (92203,92204)),0::bigint,
  'pending Officers are not promoted into confirmed signups');
select is((select count(*) from point_transactions where event_id=92201),
  (select count(*) from upgrade_fixture.pre_event_points),
  'Waitlist retirement awards no participation Points');
select results_eq(
  $$select to_jsonb(a) from audit_logs a where entity_id='92201'
      and action in ('event.waitlist_joined','event.waitlist_left','event.waitlist_promoted')
    order by action,id$$,
  $$select original from upgrade_fixture.pre_event_waitlist_audit
    order by original->>'action',(original->>'id')::bigint$$,
  'historical Waitlist join, leave, and promotion audit records remain unchanged');
select results_eq(
  $$select event_id,officer_id from event_officers where event_id=92201 order by event_id,officer_id$$,
  $$select event_id,officer_id from upgrade_fixture.pre_event_officers order by event_id,officer_id$$,
  'confirmed Event signups remain unchanged');
select results_eq(
  $$select to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'event_time_slot_id'-'slot_selection_removed'-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p where event_id=92201$$,
  $$select original from upgrade_fixture.pre_event_points$$,
  'existing Event Point transactions remain unchanged');
select is((select max_volunteers from events where id=92201),2,
  'Event capacity remains unchanged by Waitlist deactivation');

select is((select count(*)::integer from cron.job
  where jobname='cappy-process-finished-events'),0,
  'historical upgrade replay leaves the Event processor unscheduled');

select results_eq(
  $$select id,name,utep_email,personal_email,classification,status,created_at from officers where id between 90001 and 90003 order by id$$,
  $$select (original->>'id')::bigint,original->>'name',original->>'utep_email',original->>'personal_email',original->>'classification',original->>'status',(original->>'created_at')::timestamptz from upgrade_fixture.officers order by (original->>'id')::bigint$$,
  'officer identities, contacts, status and timestamps survive');
select results_eq(
  $$select o.id,p.name from officers o join positions p on p.id=o.position_id where o.id between 90001 and 90003 order by o.id$$,
  $$values (90001::bigint,'Lead'),(90002::bigint,'Secretary'),(90003::bigint,'Lead')$$,
  'detailed positions migrate to generic positions without changing officer IDs');
select ok(exists(select 1 from officer_branches ob join branches b on b.id=ob.branch_id where ob.officer_id=90001 and b.name='icpc'),
  'ICPC Lead retains and gains the intended ICPC membership');
select is((select count(*) from officer_branches where officer_id=90002),0::bigint,
  'global Secretary remains without a branch');
select ok(exists(select 1 from officer_branches ob join branches b on b.id=ob.branch_id where ob.officer_id=90003 and b.name='outreach'),
  'Chief Outreach becomes Lead plus outreach');
select is((select count(*) from branches where name='outreach'),1::bigint,'outreach exists once');
select results_eq(
  $$select id,name,description,location,starts_at,ends_at,status,created_at from events where id between 90001 and 90003 order by id$$,
  $$select (original->>'id')::bigint,original->>'name',case when original->>'description'='' then 'Description unavailable' else original->>'description' end,coalesce(original->>'location','TBA'),(original->>'starts_at')::timestamptz,(original->>'ends_at')::timestamptz,original->>'status',(original->>'created_at')::timestamptz from upgrade_fixture.events where (original->>'id')::bigint between 90001 and 90003 order by (original->>'id')::bigint$$,
  'event identities, schedules, statuses and timestamps survive');
select is((select count(*) from events where id between 90001 and 90006
  and location_id is not null),6::bigint,
  'existing Events are connected to reusable locations during migration');
select has_column('events','location_id',
  'reusable location links are added without replacing Event location snapshots');
select results_eq(
  $$select e.id,e.name,t.name,e.starts_at,e.ends_at,e.description,e.location from events e join event_types t on t.id=e.event_type_id where e.id between 90004 and 90006 order by e.id$$,
  $$select (original->>'id')::bigint,original->>'name',original->>'type',(original->>'starts_at')::timestamptz,(original->>'ends_at')::timestamptz,case when original->>'description'='' then 'Description unavailable' else original->>'description' end,coalesce(original->>'location','TBA') from upgrade_fixture.events where (original->>'id')::bigint between 90004 and 90006 order by (original->>'id')::bigint$$,
  'timed General, Intro and ICPC Events retain their IDs, schedules and historical type labels');
select is((select count(*) from event_branches where event_id=90002),0::bigint,
  'historical zero-branch event is global');
select results_eq($$select * from event_branches where event_id=90001 order by branch_id$$,
  $$select * from upgrade_fixture.event_branches where event_id=90001 order by branch_id$$,
  'historical event branch links survive');
select results_eq($$select * from event_branches where event_id between 90004 and 90006 order by event_id,branch_id$$,
  $$select * from upgrade_fixture.event_branches where event_id between 90004 and 90006 order by event_id,branch_id$$,
  'timed legacy Event branch links survive');
select results_eq($$select event_id,officer_id,removed_at from event_officers where event_id=90001$$,
  $$select event_id,officer_id,null::timestamptz from upgrade_fixture.event_officers where event_id=90001$$,
  'historical signups survive with a null removal marker');
select results_eq($$select event_id,officer_id,removed_at from event_officers where event_id between 90004 and 90006 order by event_id,officer_id$$,
  $$select event_id,officer_id,null::timestamptz from upgrade_fixture.event_officers where event_id between 90004 and 90006 order by event_id,officer_id$$,
  'timed legacy Event officer participation survives');
select results_eq(
  $$select to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'removed_at'-'removed_by'-'updated_at'-'updated_by'-'task_id'-'created_by_officer_id'-'updated_by_officer_id'-'removed_by_officer_id'-'event_time_slot_id'-'slot_selection_removed'-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p where id between 90001 and 90002 order by id$$,
  $$select original from upgrade_fixture.points where (original->>'id')::bigint between 90001 and 90002 order by (original->>'id')::bigint$$,
  'point transaction IDs, values, timestamps and actors survive');
select results_eq(
  $$select to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'task_id'-'created_by_officer_id'-'updated_by_officer_id'-'removed_by_officer_id'-'event_time_slot_id'-'slot_selection_removed'-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p where id in (90003,90004) order by id$$,
  $$select original from upgrade_fixture.points where (original->>'id')::bigint in (90003,90004) order by (original->>'id')::bigint$$,
  'active and removed legacy Event transactions retain their IDs, associations, values, actors and timestamps');
select is((select count(*) from point_transactions where id=90003),1::bigint,
  'removed historical transaction is not duplicated');
select is((select count(*) from point_transactions where event_id=90004 and award_type='participation'),1::bigint,
  'removed participation history is not recreated under another transaction ID');
select isnt((select removed_at from point_transactions where id=90003),null::timestamptz,
  'removed historical transaction remains removed');
select is((select removed_at from point_transactions where id=90004),null::timestamptz,
  'active historical transaction remains active');
select has_column('audit_logs','actor_officer_id','stable audit actor identity is additive');
select has_column('warning_approvals','approver_officer_id','stable warning approver identity is additive');
select has_column('events','deleted_by_officer_id','stable Event deletion actor identity is additive');
select has_column('point_transactions','created_by_officer_id','stable point creator identity is additive');
select has_column('point_transactions','updated_by_officer_id','stable point updater identity is additive');
select has_column('point_transactions','removed_by_officer_id','stable point remover identity is additive');
select is((select actor_officer_id from audit_logs where id=91001),91001::bigint,
  'known historical audit actor maps by exact current Auth UUID');
select is((select approver_officer_id from warning_approvals where warning_id=91001),91001::bigint,
  'warning snapshot maps to its intended Officer');
select is((select deleted_by_officer_id from events where id=91001),91001::bigint,
  'Event deletion actor maps to its Officer');
select results_eq(
  $$select created_by_officer_id,updated_by_officer_id,removed_by_officer_id from point_transactions where id=91001$$,
  $$values (91001::bigint,91001::bigint,91001::bigint)$$,
  'point creation, update and removal actors map to their Officer');
select results_eq(
  $$select actor_id,actor_officer_id from audit_logs where id in (91001,91002) order by id$$,
  $$values ('20000000-0000-0000-0000-000000009101'::uuid,91001::bigint),
    ('20000000-0000-0000-0000-000000009103'::uuid,null::bigint)$$,
  'UUID provenance survives and an unmappable actor remains explicit');
select is((select created_by_officer_id from point_transactions where id=91002),null::bigint,
  'unmappable point actor remains unknown');

-- Relinking changes the current authentication principal, not business history.
update public.officers set auth_user_id='20000000-0000-0000-0000-000000009102'
  where id=91001;
select is((select actor_officer_id from audit_logs where id=91001),91001::bigint,
  'historical audit entry still resolves after Auth relink');
select is((select approver_officer_id from warning_approvals where warning_id=91001),91001::bigint,
  'warning snapshot remains with the same Officer after Auth relink');
select is((select created_by_officer_id from point_transactions where id=91001),91001::bigint,
  'point history still resolves after Auth relink');
select is((select created_by_name from point_history where id=91001),'Historical Actor',
  'point history read resolves actor by stable Officer identity');
select is((select actor_officer_id from audit_logs where id=91002),null::bigint,
  'an unknown actor is not reassigned after another Officer relinks');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000009102',true);
set local role authenticated;
select is((select count(*) from warning_approvals where warning_id=91001),1::bigint,
  'relinked Officer retains RLS visibility of their pending warning snapshot');
select lives_ok($$select decide_warning(91001,'approved')$$,
  'relinked Officer can decide the warning assigned to their stable identity');
select throws_ok($$update public.point_transactions set created_by_officer_id=91002 where id=91001$$,
  '42501',null,'authenticated clients cannot forge stable actor IDs with direct writes');
select throws_ok($$select add_manual_transaction(91002,1,'Not authorized','manual')$$,
  'P0001','Admin required','a relinked non-admin cannot claim another Officer identity through a write RPC');
reset role;

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000009104',true);
set local role authenticated;
select lives_ok($$select add_manual_transaction(91002,1,'Current stable attribution','manual')$$,
  'authorized admin can award points to another Officer');
reset role;
select is((select created_by_officer_id from point_transactions where reason='Current stable attribution'),
  91004::bigint,'new point transaction stores the authenticated Officer as actor, not its recipient');
select is((select actor_officer_id from audit_logs where action='points.manual_created'
  and entity_id=(select id::text from point_transactions where reason='Current stable attribution')),
  91004::bigint,'new System Log entry stores the authenticated Officer identity');
select lives_ok($$select update_point_transaction(
  (select id from point_transactions where reason='Current stable attribution'),2)$$,
  'authorized admin can update a point transaction');
select lives_ok($$select remove_point_transaction(
  (select id from point_transactions where reason='Current stable attribution'))$$,
  'authorized admin can remove a point transaction');
select results_eq(
  $$select created_by_officer_id,updated_by_officer_id,removed_by_officer_id
    from point_transactions where reason='Current stable attribution'$$,
  $$values (91004::bigint,91004::bigint,91004::bigint)$$,
  'new point create, update and remove actions each store the session Officer');
insert into events(id,name,description,location,event_type_id,event_date,starts_at,ends_at)
values (91002,'Current deletion actor','Historical test','TBA',
  (select id from event_types where name='Meeting'),'2099-10-01',
  '2099-10-01 09:00-06','2099-10-01 10:00-06');
select lives_ok($$select remove_event(91002)$$,
  'authorized admin can remove an Event');
select is((select deleted_by_officer_id from events where id=91002),91004::bigint,
  'new Event deletion stores the session Officer');

select is((select count(*) from point_transactions where id=90005),0::bigint,
  'participation transaction for a truly untimed legacy Event is removed');
select is((select count(*) from event_officers where event_id=90007),0::bigint,
  'officer participation for a truly untimed legacy Event is removed');
select is((select count(*) from event_branches where event_id=90007),0::bigint,
  'branch links for a truly untimed legacy Event are removed');
select is((select count(*) from events where id=90007),0::bigint,
  'truly untimed legacy Event is removed separately from timed historical types');
select is((select count(*) from event_types where name in ('General','Intro','ICPC')),3::bigint,
  'referenced legacy Event Type catalog values remain readable');
select results_eq(
  $$select id,name,created_at from event_types where name <> 'Session' order by id$$,
  $$select (row->>'id')::bigint,row->>'name',(row->>'created_at')::timestamptz from upgrade_fixture.pre_hardening_event_types order by (row->>'id')::bigint$$,
  'Event Type IDs, labels and timestamps survive hardening');
select is((select count(*) from event_types where available_for_new_events),4::bigint,
  'Meeting, Social, Workshop and Session remain available for new Events');
select is((select count(*) from event_types where name='Session' and available_for_new_events),1::bigint,
  'Session is available for new Events after upgrade');
select is((select count(*) from event_types where name in ('General','Intro','ICPC') and available_for_new_events),0::bigint,
  'historical Event Types are retired without deleting their rows');
select results_eq(
  $$select e.id,e.event_type_id,t.name from events e join event_types t on t.id=e.event_type_id where e.id between 90004 and 90006 order by e.id$$,
  $$select (e.row->>'id')::bigint,(e.row->>'event_type_id')::bigint,t.row->>'name' from upgrade_fixture.pre_hardening_events e join upgrade_fixture.pre_hardening_event_types t on (t.row->>'id')::bigint=(e.row->>'event_type_id')::bigint where (e.row->>'id')::bigint between 90004 and 90006 order by (e.row->>'id')::bigint$$,
  'historical Events retain their exact type IDs and labels');
select is((select jsonb_agg(to_jsonb(e)-'deleted_by_officer_id'-'signup_sheet_url'-'max_volunteers'-'delete_points_suspended'-'participation_rate_version'-'checkin_token' order by id)
  from events e where exists(select 1 from upgrade_fixture.pre_hardening_events f
    where (f.row->>'id')::bigint=e.id)),
  (select jsonb_agg(row order by (row->>'id')::bigint) from upgrade_fixture.pre_hardening_events),
  'upgrade preserves every historical Event row and lifecycle value');
select is((select count(*) from events e join upgrade_fixture.pre_hardening_events f on (f.row->>'id')::bigint=e.id where e.signup_sheet_url is not null),
  0::bigint,'historical Events retain a null optional signup sheet');
select is((select jsonb_agg(to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'created_by_officer_id'-'updated_by_officer_id'-'removed_by_officer_id'-'event_time_slot_id'-'slot_selection_removed'-'event_delete_suspended'-'participation_attendance_withdrawn' order by id)
  from point_transactions p where exists(select 1 from upgrade_fixture.pre_hardening_points f
    where (f.row->>'id')::bigint=p.id)),
  (select jsonb_agg(row order by (row->>'id')::bigint) from upgrade_fixture.pre_hardening_points),
  'hardening leaves Point history and lifecycle metadata intact');
select is((select jsonb_agg(to_jsonb(b)-'is_active'-'color' order by id) from branches b),
  (select jsonb_agg(row order by (row->>'id')::bigint) from upgrade_fixture.pre_hardening_branches),
  'Branch names, IDs and timestamps survive normalization');
select is((select count(*) from branches where color <> '#64748b'),0::bigint,
  'existing Branch values receive the safe catalog color default');
select is((select count(*) from event_types where color <> '#64748b'),0::bigint,
  'existing Event Types receive the safe catalog color default');
select is((select count(*) from task_types where color <> '#64748b'),0::bigint,
  'existing Task Types receive the safe catalog color default');
select ok(not exists(select 1 from branches where not is_active),
  'existing Branches default active when retirement is introduced');
select is((select jsonb_agg(to_jsonb(p)-'code'-'is_active' order by id) from positions p),
  (select jsonb_agg(row order by (row->>'id')::bigint) from upgrade_fixture.pre_hardening_positions),
  'Position names, IDs and timestamps survive normalization');
select ok(not exists(select 1 from positions where not is_active),
  'existing Positions default active when retirement is introduced');
select is((select jsonb_agg(to_jsonb(p)-'code'-'is_active' order by id) from positions p),
  (select jsonb_agg(row order by (row->>'id')::bigint) from upgrade_fixture.pre_position_machine_positions),
  'Position IDs, labels and timestamps survive identity backfill');
select is((select count(*) from upgrade_fixture.pre_position_machine_officers original
    left join officers current on current.id=original.id
    where current.id is null or current.position_id is distinct from original.position_id),
  0::bigint,'all pre-existing Officer to Position relationships survive identity backfill');
select results_eq(
  $$select code from positions where code is not null order by code$$,
  $$values ('lead'),('officer'),('president'),('secretary'),
    ('vice_president_academics'),('vice_president_operations')$$,
  'all six canonical Positions receive stable machine identities');
select ok((select convalidated from pg_catalog.pg_constraint where conrelid='public.events'::regclass and conname='events_local_hours_check'),
  'upgrade validates the existing Event local-hours constraint');

insert into auth.users(id) values
 ('20000000-0000-0000-0000-000000000002'),
 ('20000000-0000-0000-0000-000000000003'),
 ('20000000-0000-0000-0000-000000000004');
insert into officers(id,name,utep_email,position_id,status,application_role,auth_user_id) values
  (-90010,'Upgrade test admin','upgrade-admin@example.org',(select id from positions where name='Officer'),'active','admin',
    '20000000-0000-0000-0000-000000000002');
update officers set auth_user_id='20000000-0000-0000-0000-000000000003' where id=90001;
select set_config('test.upgrade_awarded_point_id',
  (select (original->>'id') from upgrade_fixture.pre_task_delete_restore_points
    where original->>'task_id'='90801'),true);
set local role anon;
select throws_ok($$select count(*) from event_locations$$,'42501',null,
  'anonymous account cannot read Event Locations after upgrade');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',true);
select is((select count(*) from event_locations),0::bigint,
  'unmatched account cannot read Event Locations after upgrade');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true);
select is((select count(*) from event_locations),0::bigint,
  'inactive Officer cannot read Event Locations after upgrade');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select ok((select count(*) from event_locations)>0,
  'active linked Officer reads Event Locations after upgrade');
select lives_ok($$select remove_task(90801)$$,
  'upgraded delete RPC suspends a synthetic existing Task award');
select ok((select task_reconciliation_suspended from point_transactions
  where task_id=90801 and award_type='task'),
  'upgraded delete distinguishes its suspension from historical removal');
select lives_ok($$select restore_task(90801)$$,
  'upgraded restore RPC reconciles a synthetic existing Task award');
select is((select id from point_transactions where task_id=90801 and award_type='task'),
  current_setting('test.upgrade_awarded_point_id')::bigint,
  'upgraded recovery reuses the pre-existing award identity');
select is((select removed_at from point_transactions where task_id=90801 and award_type='task'),
  null::timestamptz,'upgraded recovery reactivates an eligible historical award');
select lives_ok($$select remove_task(90802)$$,
  'upgraded delete accepts a Task with an independent historical removal');
select lives_ok($$select restore_task(90802)$$,
  'upgraded restore preserves independent historical removal intent');
select isnt((select removed_at from point_transactions where task_id=90802 and award_type='task'),
  null::timestamptz,'upgraded restore does not reactivate the independently removed award');
select ok(not (select task_reconciliation_suspended from point_transactions
  where task_id=90802 and award_type='task'),
  'upgraded restore does not relabel independent history as a Task-delete suspension');
select is((select actor_officer_id from audit_logs where action='task.deleted' and entity_id='90801'),
  -90010::bigint,'upgraded Task lifecycle audit uses the authenticated Admin identity');
select throws_ok($$select save_event_with_links('Rejected General','Description',
  (select id from event_types where name='General'),'TBA','2099-09-20',
  '2099-09-20 09:00-06','2099-09-20 10:00-06','{}'::bigint[])$$,
  'P0001','Invalid event type','trusted Event API rejects General for new Events');
select throws_ok($$select save_event_with_links('Rejected Intro','Description',
  (select id from event_types where name='Intro'),'TBA','2099-09-20',
  '2099-09-20 09:00-06','2099-09-20 10:00-06','{}'::bigint[])$$,
  'P0001','Invalid event type','trusted Event API rejects Intro for new Events');
select throws_ok($$select save_event_with_links('Rejected ICPC','Description',
  (select id from event_types where name='ICPC'),'TBA','2099-09-20',
  '2099-09-20 09:00-06','2099-09-20 10:00-06','{}'::bigint[])$$,
  'P0001','Invalid event type','trusted Event API rejects ICPC for new Events');
select lives_ok($$select save_event_with_links('Accepted Meeting','Description',
  (select id from event_types where name='Meeting'),'TBA','2099-09-20',
  '2099-09-20 09:00-06','2099-09-20 10:00-06','{}'::bigint[])$$,
  'trusted Event API accepts Meeting');
select lives_ok($$select save_event_with_links('Accepted Social','Description',
  (select id from event_types where name='Social'),'TBA','2099-09-20',
  '2099-09-20 09:00-06','2099-09-20 10:00-06','{}'::bigint[])$$,
  'trusted Event API accepts Social');
select lives_ok($$select save_event_with_links('Accepted Workshop','Description',
  (select id from event_types where name='Workshop'),'TBA','2099-09-20',
  '2099-09-20 09:00-06','2099-09-20 10:00-06','{}'::bigint[])$$,
  'trusted Event API accepts Workshop');
reset role;
select private.process_finished_events();
select is((select total_points from officer_point_totals where id=90001),12.25::numeric,
  'historical signed Point history stays intact and newly processed Volunteer participation uses2/hour');
select throws_ok($$insert into officers(name,position_id,personal_email) values
  ('Duplicate historical contact',(select id from positions where name='Officer'),'HISTORY@MINERS.UTEP.EDU')$$,
  '23505',null,'historical UTEP contact is protected across email fields');
select hasnt_column('positions','can_manage_branch_events','obsolete capability flag is gone');
select hasnt_column('events','flyer_status','flyer event column is gone');
select hasnt_column('application_config','flyer_completion_points','flyer configuration is gone');
select is((select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'),34::bigint,
  'final schema adds Cappy phrases and Event attendance without the retired Waitlist table');
select is((select count(*) from public.events where id in (90001,90002,90003,90004,90005,90006,90680,90681,92201,93301,93302) and checkin_token is not null),0::bigint,
  'upgraded historical Events retain signup-based participation without a QR token');
select results_eq($$select phrase_group,count(*) from public.cappy_phrases where is_active group by phrase_group order by phrase_group$$,
  $$values ('dizzy',3::bigint),('regular',158::bigint)$$,
  'upgrade preserves both original Cappy phrase groups without seed data');
select is((select count(*) from events where recurrence_series_id is not null and id not in (90680,90681)),0::bigint,
  'existing Events remain standalone after the additive recurrence migration');
select is((select count(*) from tasks where recurrence_series_id is not null and id not in (90680,90681)),0::bigint,
  'existing Tasks remain standalone after the additive recurrence migration');
select has_column('events','recurrence_key','Event occurrence identity is additive');
select has_column('tasks','recurrence_key','Task occurrence identity is additive');
select has_column('tasks','due_time','Task due time is optional and additive');
select has_column('tasks','no_longer_needed_at','Task need status timestamp is additive');
select has_column('tasks','no_longer_needed_by','Task need status actor is additive');
select is((select count(*) from tasks where no_longer_needed_at is null and no_longer_needed_by is null),
  (select count(*) from tasks), 'existing Tasks default to Needed without changing historical lifecycle');
select is((select jsonb_agg(to_jsonb(e)-'deleted_by_officer_id'-'signup_sheet_url'-'max_volunteers'-'delete_points_suspended'-'participation_rate_version'-'checkin_token' order by id) from events e where id in (90680,90681)),
 (select jsonb_agg(row order by (row->>'id')::bigint) from upgrade_fixture.recurring_events),'scope migration preserves existing recurring Event rows including cancellation');
select is((select jsonb_agg(to_jsonb(t)-'due_time'-'no_longer_needed_at'-'no_longer_needed_by' order by id) from tasks t where id in (90680,90681)),
 (select jsonb_agg(row order by (row->>'id')::bigint) from upgrade_fixture.recurring_tasks),'scope migration preserves existing recurring Task rows');
select is((select to_jsonb(a)-'removed_at'-'removed_by'-'completion_approval_pending'-'started_at' from task_officer_assignments a where task_id=90680 and officer_id=90001),(select row from upgrade_fixture.recurring_assignment),'recurring assignment completion and approval history remains canonical');
select is((select to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'created_by_officer_id'-'updated_by_officer_id'-'removed_by_officer_id'-'event_time_slot_id'-'slot_selection_removed'-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p where id=90680),(select row from upgrade_fixture.recurring_award),'scope migration preserves existing awarded Task points');
select is((select to_jsonb(t)-'due_time'-'no_longer_needed_at'-'no_longer_needed_by' from tasks t where id=90790),(select row from upgrade_fixture.pre_task_standalone),'Task transition preserves standalone Task fields and creator');
select is((select to_jsonb(a)-'removed_at'-'removed_by'-'completion_approval_pending'-'started_at' from task_officer_assignments a where task_id=90790 and officer_id=90001),(select row from upgrade_fixture.pre_task_assignment),'canonical Task assignment preserves its original completion and approval values');
select is((select to_jsonb(a)-'removed_at'-'removed_by'-'completion_approval_pending'-'started_at' from task_officer_assignments a where task_id=90790 and officer_id=90001),(select row from upgrade_fixture.pre_task_contract_assignment),'contract recovers any assignment history that remained only in the projection');
select ok((select count(*)=2 and bool_and(completion_approval_pending is false) from task_officer_assignments
  where (task_id,officer_id) in ((90680,90001),(90790,90001))),
  'historical assignments default to accepted rather than awaiting approval');
select has_column('task_officer_assignments','started_at','Task board start timestamp is optional and additive');
select is((select count(*) from task_officer_assignments where started_at is not null),0::bigint,
  'existing Task assignments default to unstarted without rewriting historical progress');
select is((select to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'event_time_slot_id'-'slot_selection_removed'-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p where id=90790),(select row from upgrade_fixture.pre_task_award),'Task Point history and actor attribution survive the transition');
select is((select to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'event_time_slot_id'-'slot_selection_removed'-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p where id=90790),(select row from upgrade_fixture.pre_task_contract_award),'Task Point transactions survive contract migration unchanged');
select is((select to_jsonb(a) from audit_logs a where entity_type='task' and entity_id='90790' and action='task.completion_changed'),
  (select row from upgrade_fixture.pre_task_contract_audit),'Task audit/System Log history survives contract migration unchanged');
select ok(to_regclass('public.task_assignments') is null,'legacy Task assignment table is removed');
select ok(not exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.task_officer_assignments'::regclass and not tgisinternal and tgname='task_assignments_sync_officer_assignments')
  and to_regprocedure('private.sync_legacy_task_assignment(bigint)') is null
  and to_regprocedure('private.sync_legacy_task_assignment_write()') is null,
  'legacy Task projection synchronization trigger and helpers are removed');
select ok(position('task_assignments' in pg_catalog.pg_get_functiondef('private.mutate_recurring_task(bigint,text,text,uuid,bigint,integer,jsonb,text,date[])'::regprocedure))=0
  and position('task_assignments' in pg_catalog.pg_get_functiondef('private.prevent_task_due_date_rewrite_after_award()'::regprocedure))=0,
  'recurring Task and due-date guards use canonical assignments only');
select is((select to_jsonb(a)-'removed_at'-'removed_by'-'completion_approval_pending'-'started_at' from task_officer_assignments a where task_id=90680 and officer_id=90001),
  (select row from upgrade_fixture.recurring_assignment),
  'recurring assignment backfill retains completion and historical approval values');
select is((select starts_on::text||'/'||ends_on::text from event_series where id=90680),'2099-10-01/2099-10-02','existing Event series bounds backfilled');
select is((select starts_on::text||'/'||ends_on::text from task_series where id=90680),'2099-10-01/2099-10-02','existing Task series bounds backfilled');
-- An explicit Admin confirmation can supersede a legacy unknown-basis
-- premature removal after a reviewed schedule correction. Migration itself
-- neither classifies nor activates this existing row.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000032701',true);
set local role authenticated;
select save_event_with_links('Removed automatic history','Synthetic reviewed correction',
 (select id from event_types where name='Meeting'),'Campus','2099-01-02',
 '2099-01-02 09:00-07','2099-01-02 11:00-07','{}'::bigint[],92302);
select is(confirm_premature_participation(92302,'Synthetic source records explicitly confirm the original schedule was premature'),true,
 'legacy removed row requires explicit authorized confirmation');
select is((select count(*) from point_transactions where event_id=92302 and award_type='participation' and removed_at is null),0::bigint,
 'legacy confirmation does not grant credit before corrected end');
select save_event_with_links('Removed automatic history','Synthetic reviewed correction',
 (select id from event_types where name='Meeting'),'Campus','2021-01-02',
 '2021-01-02 09:00-07','2021-01-02 11:00-07','{}'::bigint[],92302);
reset role;
select is((select points from point_transactions where event_id=92302 and award_type='participation' and removed_at is null),2::numeric,
 'corrected historical Event awards legitimate participation once at1/hour');
select is((select to_jsonb(p)-'participation_superseded_at'-'participation_schedule_suspended'-'task_reconciliation_suspended'-'event_delete_suspended'-'participation_attendance_withdrawn' from point_transactions p where id=92302),
 (select original from upgrade_fixture.pre_independent_manual_points where id=92302),
 'legacy premature amount, transaction identity and removal attribution remain intact');
select is((select participation_points_per_hour_at_end from events where id=92302),2.5::numeric,
 'new legitimate credit never erases legacy2.5 snapshot');
select ok(exists(select 1 from audit_logs where action='points.premature_participation_confirmed'
 and entity_id='92302' and details->>'previous_basis_known'='false' and actor_officer_id=92301),
 'reviewed unknown legacy basis and confirming Admin are explicit audit evidence');
select is((select jsonb_build_object('id', id, 'task_type', task_type, 'title', title,
    'branch_id', branch_id, 'due_date', due_date, 'points', points, 'created_by', created_by)
  from tasks where id = 92347),
  (select to_jsonb(f) from upgrade_fixture.pre_task_type_catalog_task f),
  'Task Type catalog migration preserves existing Task values and references');
select ok(exists(select 1 from task_types where name='Post' and available_for_new_tasks),
  'existing Task types are backfilled as available');
select ok((select convalidated from pg_catalog.pg_constraint
  where conrelid='public.tasks'::regclass and conname='tasks_task_type_fkey'),
  'Task type foreign key validates after historical rows are backfilled');

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select no_plan();

insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000005021','attendance-admin@example.test'),
 ('00000000-0000-4000-8000-000000005022','attendance-officer@example.test'),
 ('00000000-0000-4000-8000-000000005023','attendance-other@example.test'),
 ('00000000-0000-4000-8000-000000005024','attendance-lead@example.test'),
 ('00000000-0000-4000-8000-000000005025','attendance-compatible@example.test');
insert into officers(id,name,utep_email,position_id,status,application_role,auth_user_id) values
 (-5021,'Attendance Admin','attendance-admin@example.test',(select id from positions where code='officer'),'active','admin','00000000-0000-4000-8000-000000005021'),
 (-5022,'Attendance Officer','attendance-officer@example.test',(select id from positions where code='officer'),'active','officer','00000000-0000-4000-8000-000000005022'),
 (-5023,'Unconfirmed Officer','attendance-other@example.test',(select id from positions where code='officer'),'active','officer','00000000-0000-4000-8000-000000005023'),
 (-5024,'Cross Branch Lead','attendance-lead@example.test',(select id from positions where code='lead'),'active','officer','00000000-0000-4000-8000-000000005024'),
 (-5025,'Compatible Bulk Officer','attendance-compatible@example.test',(select id from positions where code='officer'),'active','officer','00000000-0000-4000-8000-000000005025');
alter table public.events alter column checkin_token drop default;
insert into events(id,name,description,location,event_type_id,event_date,starts_at,ends_at)
 values(-5022,'Pre-rollout Event','Synthetic','Campus',(select id from event_types where name='Meeting'),
   '2020-01-01','2020-01-01 09:00-07','2020-01-01 11:00-07');
alter table public.events alter column checkin_token set default gen_random_uuid();
insert into events(id,name,description,location,event_type_id,event_date,starts_at,ends_at)
 values(-5021,'Attendance test','Synthetic','Campus',(select id from event_types where name='Meeting'),
   '2020-01-01','2020-01-01 09:00-07','2020-01-01 11:00-07');
insert into event_officers(event_id,officer_id) values(-5021,-5022),(-5021,-5023);

select ok((select checkin_token is not null from events where id=-5021),'new occurrences receive an Attendance token by default');
select ok((select checkin_token is null from events where id=-5022),'pre-rollout occurrences retain signup-based participation');
select is((select count(distinct checkin_token) from events where id=-5021),1::bigint,'occurrence receives one opaque token');
select lives_ok($$update events set name='Renamed attendance test',event_date='2020-01-02',starts_at='2020-01-02 09:00-07',ends_at='2020-01-02 11:00-07' where id=-5021$$,
 'schedule edits retain the occurrence');

select set_config('event.attendance_test_token',(select checkin_token::text from events where id=-5021),true);
set local role anon;
select lives_ok($$select public.submit_event_member_checkin(current_setting('event.attendance_test_token')::uuid,'  Maria  ','  MARIA@example.test ')$$,
 'a public member can check in after the Event while its period is writable');
select lives_ok($$select public.submit_event_member_checkin(current_setting('event.attendance_test_token')::uuid,'Different name','maria@EXAMPLE.test')$$,
 'case and whitespace variants return generic success');
select throws_ok($$select public.submit_event_member_checkin(current_setting('event.attendance_test_token')::uuid,'Invalid','test@')$$,
 '23514',null,'malformed Member emails are rejected');
reset role;
select is((select count(*) from event_members where event_id=-5021),1::bigint,'normalized Member email counts once');
select is((select full_name from event_members where event_id=-5021),'Maria','duplicate keeps the original name');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005022',true);
set local role authenticated;
select lives_ok($$select public.confirm_event_attendance(-5021,'{}'::bigint[])$$,
 'a registered Officer can confirm attendance after the Event');
select is((select count(*) from point_transactions where event_id=-5021 and officer_id=-5022 and removed_at is null),1::bigint,
 'post-event confirmation grants one automatic award');
select is((select points from point_transactions where event_id=-5021 and officer_id=-5022 and removed_at is null),4::numeric,
 'Volunteer award uses the full Event duration');
select is((select count(*) from point_transactions where event_id=-5021 and officer_id=-5023 and removed_at is null),0::bigint,
 'unconfirmed signup receives no automatic award');
select throws_ok($$select public.get_event_members(-5021)$$,'P0001','Attendance manager access required',
 'ordinary Officers cannot read Member names or email records');
reset role;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005021',true);
set local role authenticated;
select is(public.bulk_add_event_officers(-5021,array[-5024]::bigint[],'volunteer'),
 '{"event_id":-5021,"added_officer_ids":[-5024],"awarded_officer_ids":[],"points_per_officer":null}'::jsonb,
 'manager bulk signup reports no awards before attendance');
select is((select count(*) from point_transactions where event_id=-5021 and officer_id=-5024),0::bigint,
 'bulk signup does not create even a removed Point award before attendance');
select lives_ok($$select public.bulk_add_event_officers(-5021,array[-5025]::bigint[])$$,
 'the legacy bulk overload still registers an Officer on a new occurrence');
select is((select count(*) from point_transactions where event_id=-5021 and officer_id=-5025),0::bigint,
 'legacy bulk overload also withholds Points until attendance');
reset role;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005021',true);
set local role authenticated;
select is((select count(*) from public.get_event_members(-5021)),1::bigint,
 'authorized manager can read Member records');
select lives_ok($$select public.set_event_attendance(-5021,-5023,true,null)$$,
 'authorized manager can correct an Officer attendance record');
select is((select count(*) from point_transactions where event_id=-5021 and officer_id=-5023 and removed_at is null),1::bigint,
 'corrected attendance reconciles one automatic award');
reset role;

insert into event_branches(event_id,branch_id) values(-5021,(select id from branches where name='icpc'));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005024',true);
set local role authenticated;
select is((select count(*) from public.get_event_members(-5021)),1::bigint,
 'Lead can view Member data across Branches');
select lives_ok($$select public.set_event_attendance(-5021,-5022,true,null)$$,
 'Lead can correct attendance across Branches');
select throws_ok($$select private.bulk_add_event_officers_legacy(-5021,array[-5024]::bigint[],'volunteer')$$,
 '42501',null,'legacy 3-arg bulk helper is not directly executable by authenticated');
select throws_ok($$select private.bulk_add_event_officers_two_arg_legacy(-5021,array[-5024]::bigint[])$$,
 '42501',null,'legacy 2-arg bulk helper is not directly executable by authenticated');
reset role;

update point_transactions set points=7 where event_id=-5021 and officer_id=-5023 and removed_at is null;

-- Switching Volunteer -> Attend after Event end while checked in reprices credit immediately.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005022',true);
set local role authenticated;
select throws_ok($$select public.qr_change_event_signup(current_setting('event.attendance_test_token')::uuid,false,'attendee')$$,
 'P0001','QR signup is closed','QR type changes stop at Event end');
select throws_ok($$select public.qr_change_event_signup(current_setting('event.attendance_test_token')::uuid,true,'volunteer')$$,
 'P0001','QR signup is closed','QR cancellation stops at Event end');
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005021',true);
set local role authenticated;
select public.set_event_attendance(-5021,-5023,false,null);
select public.set_event_attendance(-5021,-5023,true,null);
select is((select points from point_transactions where event_id=-5021 and officer_id=-5023 and removed_at is null),7::numeric,
 'attendance alone restores the edited amount');
reset role;
update event_officers set participation_type='attendee' where event_id=-5021 and officer_id=-5022;
select is((select points from point_transactions where event_id=-5021 and officer_id=-5022 and removed_at is null),2::numeric,
 'switching Volunteer to Attend reprices automatic participation credit to 1/hour');
reset role;

select is((select points from point_transactions where event_id=-5021 and officer_id=-5023 and removed_at is null),7::numeric,
 'switching participation type preserves another Officer’s manual Points correction');

-- A type correction during absence must override a prior direct edit.
select public.set_event_attendance(-5021,-5023,false,null);
update event_officers set participation_type='attendee' where event_id=-5021 and officer_id=-5023;
select public.set_event_attendance(-5021,-5023,true,null);
select is((select points from point_transactions where event_id=-5021 and officer_id=-5023 and removed_at is null),2::numeric,
 'type change while absent reprices restored credit');

-- Simulate a check-in awaiting reconciliation when the manager adds another Officer.
update event_officers set checked_in_at=now() where event_id=-5021 and officer_id=-5024;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005021',true);
set local role authenticated;
select is(public.bulk_add_event_officers(-5021,array[-5021]::bigint[],'attendee'),
 '{"event_id":-5021,"added_officer_ids":[-5021],"awarded_officer_ids":[-5024],"points_per_officer":4}'::jsonb,
 'bulk signup reports the reconciled Officer ID and actual Volunteer award');
reset role;

-- One bulk signup can reconcile pending check-ins at different participation rates.
insert into events(id,name,description,location,event_type_id,event_date,starts_at,ends_at)
 values(-5027,'Mixed awards','Synthetic','Campus',(select id from event_types where name='Meeting'),
   '2020-01-01','2020-01-01 09:00-07','2020-01-01 11:00-07');
insert into event_officers(event_id,officer_id,participation_type,checked_in_at)
 values(-5027,-5024,'volunteer',now()),(-5027,-5025,'attendee',now());
set local role authenticated;
select is(public.bulk_add_event_officers(-5027,array[-5021]::bigint[],'attendee'),
 '{"event_id":-5027,"added_officer_ids":[-5021],"awarded_officer_ids":[-5025,-5024],"points_per_officer":null}'::jsonb,
 'mixed awards report both checked-in Officers without claiming a uniform amount');
reset role;
select is((select jsonb_object_agg(officer_id,points) from point_transactions
 where event_id=-5027 and removed_at is null and award_type='participation'),
 '{"-5024":4,"-5025":2}'::jsonb,'Volunteer and Attendee receive their respective awards');

-- QR signup enforces native capacity and unselected shifts do not persist implicit absence.
update events set max_volunteers=5 where id=-5021;
insert into auth.users(id,email) values ('00000000-0000-4000-8000-000000005026','attendance-overflow@example.test');
insert into officers(id,name,utep_email,position_id,status,application_role,auth_user_id) values
 (-5026,'Overflow Officer','attendance-overflow@example.test',(select id from positions where code='officer'),'active','officer','00000000-0000-4000-8000-000000005026');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005026',true);
set local role authenticated;
select throws_ok($$select public.qr_change_event_signup(current_setting('event.attendance_test_token')::uuid,false,'volunteer')$$,
 'P0001','QR signup is closed','late signup rejected');
reset role;

insert into events(id,name,description,location,event_type_id,event_date,starts_at,ends_at)
 values(-5023,'Slotted attendance test','Synthetic','Campus',(select id from event_types where name='Workshop'),
   '2020-01-01','2020-01-01 09:00-07','2020-01-01 12:00-07');
insert into event_time_slots(id,event_id,starts_at,ends_at,capacity) values
 (-50231,-5023,'2020-01-01 09:00-07','2020-01-01 10:00-07',1),
 (-50232,-5023,'2020-01-01 10:00-07','2020-01-01 11:00-07',2),
 (-50233,-5023,'2020-01-01 11:00-07','2020-01-01 12:00-07',2);
select set_config('event.attendance_slotted_token',(select checkin_token::text from events where id=-5023),true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005022',true);
set local role authenticated;
select throws_ok($$select public.qr_set_event_time_slots(current_setting('event.attendance_slotted_token')::uuid,array[-50231]::bigint[])$$,
 'P0001','QR signup is closed','late shift signup rejected');
reset role;
insert into event_officers(event_id,officer_id) values(-5023,-5022);
insert into event_time_slot_officers(event_id,slot_id,officer_id,created_by)
 select -5023,id,-5022,auth.uid() from event_time_slots where event_id=-5023;
set local role authenticated;
select lives_ok($$select public.confirm_event_attendance(-5023,array[-50231,-50233]::bigint[])$$,
 'Officer confirms first and third shifts');
select is((select sum(points) from point_transactions where event_id=-5023 and officer_id=-5022 and removed_at is null),4::numeric,
 'two confirmed one-hour Volunteer shifts award 4 Points');
select is((select attendance_absent_at from event_time_slot_officers where event_id=-5023 and officer_id=-5022 and slot_id=-50232),null::timestamptz,
 'unselected shift does not persist an explicit absence timestamp');
reset role;

-- Exercise capacity on open occurrences.
insert into events(id,name,description,location,event_type_id,event_date,starts_at,ends_at,max_volunteers)
 select n,'Open signup','Synthetic','Campus',(select id from event_types where name='Workshop'),
 d,(d+time '09:00') at time zone 'America/Denver',(d+time '11:00') at time zone 'America/Denver',
 case when n=-5028 then 1 end
 from (select (now() at time zone 'America/Denver')::date+1 d) dt cross join (values(-5028),(-5029)) ids(n);
insert into event_time_slots(id,event_id,starts_at,ends_at,capacity)
 select -50291,id,starts_at,ends_at,1 from events where id=-5029;
select set_config('event.open_token',(select checkin_token::text from events where id=-5028),true);
select set_config('event.open_slots',(select checkin_token::text from events where id=-5029),true);
set local role authenticated;
select public.qr_change_event_signup(current_setting('event.open_token')::uuid,false,'volunteer');
select public.qr_set_event_time_slots(current_setting('event.open_slots')::uuid,array[-50291]::bigint[]);
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005023',true);
set local role authenticated;
select throws_ok($$select public.qr_change_event_signup(current_setting('event.open_token')::uuid,false,'volunteer')$$,
 'P0001','Event capacity has been reached','QR signup enforces Event capacity');
select throws_ok($$select public.qr_set_event_time_slots(current_setting('event.open_slots')::uuid,array[-50291]::bigint[])$$,
 'P0001','A selected Time Slot is full','QR Time Slot signup enforces slot capacity');
reset role;

-- Authorized managers can reset an upcoming Event attendance status back to Pending,
-- while past Events reject Pending resets.
insert into events(id,name,description,location,event_type_id,event_date,starts_at,ends_at)
 select -5024,'Upcoming pending test','Synthetic','Campus',(select id from event_types where name='Meeting'),
   d,(d + time '09:00') at time zone 'America/Denver',(d + time '11:00') at time zone 'America/Denver'
 from (select (now() at time zone 'America/Denver')::date + 2 as d) upcoming;
insert into event_officers(event_id,officer_id) values(-5024,-5022);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005021',true);
set local role authenticated;
select lives_ok($$select public.set_event_attendance(-5024,-5022,true,null)$$,
 'manager can mark checked in before Event end');
select lives_ok($$select public.set_event_attendance(-5024,-5022,null,null)$$,
 'manager can reset checked-in attendance back to pending before Event end');
select ok((select checked_in_at is null and attendance_absent_at is null from event_officers where event_id=-5024 and officer_id=-5022),
 'pending reset clears both checked_in_at and attendance_absent_at');
select lives_ok($$select public.set_event_attendance(-5024,-5022,false,null)$$,
 'manager can mark absent before Event end');
select lives_ok($$select public.set_event_attendance(-5024,-5022,null,null)$$,
 'manager can reset explicit absence back to pending before Event end');
select throws_ok($$select public.set_event_attendance(-5021,-5022,null,null)$$,
 'P0001','Pending is only available before the Event ends',
 'past Events reject resetting attendance to pending');
reset role;

-- A cleared selection is an explicit withdrawal, even if processing runs again.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005022',true);
set local role authenticated;
select lives_ok($$select public.confirm_event_attendance(-5023,array[-50231,-50232,-50233]::bigint[])$$,
 'Officer confirms all three registered shifts');
select is((select sum(points) from point_transactions where event_id=-5023 and removed_at is null),6::numeric,
 'three confirmed shifts earn six Points');
select lives_ok($$select public.confirm_event_attendance(-5023,'{}'::bigint[])$$,
 'Officer can clear the entire selection');
reset role;
select is((select count(*) from event_time_slot_officers where event_id=-5023 and officer_id=-5022
 and checked_in_at is null and attendance_absent_at is null),3::bigint,
 'clearing all shifts preserves three signups without recording absence');
select lives_ok($$select private.process_finished_events()$$,'finished Event processing can follow withdrawal');
select is((select count(*) from point_history where event_id=-5023 and removed_at is not null
 and participation_attendance_withdrawn and not participation_schedule_suspended),3::bigint,
 'withdrawn awards remain removed without schedule suspension');
select is((select count(*) from point_transactions where event_id=-5023 and removed_at is null),0::bigint,
 'processing does not re-award withdrawn shifts');

set local role authenticated;
select lives_ok($$select public.confirm_event_attendance(-5023,array[-50231,-50232,-50233]::bigint[])$$,
 'Officer can reconfirm all three shifts');
reset role;
select lives_ok($$select private.process_finished_events()$$,'finished Event processing can follow reconfirmation');
select is((select array_agg(event_time_slot_id order by event_time_slot_id) from point_transactions
 where event_id=-5023 and removed_at is null),array[-50233,-50232,-50231]::bigint[],
 'reconfirmation and processing leave exactly one active award per shift');

select is((select count(*) from point_history where event_id=-5023 and removed_at is null
 and not participation_attendance_withdrawn and not participation_schedule_suspended),3::bigint,
 'reconfirmed awards have neither withdrawal nor schedule suspension flags');

-- A signup can outlive its last shift when a manager changes the schedule.
insert into event_officers(event_id,officer_id) values(-5023,-5025);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005025',true);
set local role authenticated;
select throws_ok($$select public.qr_set_event_time_slots(current_setting('event.attendance_slotted_token')::uuid,'{}'::bigint[])$$,
 'P0001','QR signup is closed','cannot withdraw after Event end');
reset role;
select ok((select removed_at is null from event_officers where event_id=-5023 and officer_id=-5025),
 'late empty QR selection preserves signup');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005022',true);

-- A schedule suspension converted to an absence must still reprice on return.
update point_transactions set points=7 where event_id=-5021 and officer_id=-5022;
update private.event_participation_basis set schedule_suspended=true
 where transaction_id in (select id from point_transactions where event_id=-5021 and officer_id=-5022);
update point_transactions set removed_at=now(),participation_schedule_suspended=true
 where event_id=-5021 and officer_id=-5022;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005021',true);
select public.set_event_attendance(-5021,-5022,false,null);
select public.set_event_attendance(-5021,-5022,true,null);
select is((select points from point_transactions where event_id=-5021 and officer_id=-5022 and removed_at is null),2::numeric,
 'withdrawal preserves pending schedule repricing');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005022',true);

-- Simulate stale forms whose Event became unavailable after loading.
update events set status='cancelled' where id=-5024;
update events set deleted_at=now(),deleted_by='00000000-0000-4000-8000-000000005021' where id=-5023;
insert into academic_periods(name,starts_on,ends_on) values('Closed attendance period','2020-01-02','2020-01-03');
create temporary table blocked_attendance as
 select id,checkin_token,reason,
   case when id=-5021 then 'Historical period is read-only' else 'Check-in is unavailable' end checkin_error,
   case when id=-5021 then 'Historical period is read-only' else 'Attendance is unavailable' end manager_error
 from events join (values (-5024,'cancelled'),(-5023,'deleted'),(-5021,'closed-period')) cases(id,reason) using(id);
grant select on blocked_attendance to anon,authenticated;

set local role anon;
select throws_ok(format($$select public.submit_event_member_checkin(%L,'Late','late@example.test')$$,checkin_token),
 'P0001',checkin_error,reason || ' Event rejects public Member check-in') from blocked_attendance;
reset role;
set local role authenticated;
select throws_ok(format($$select public.confirm_event_attendance(%s,'{}'::bigint[])$$,id),
 'P0001',checkin_error,reason || ' Event rejects Officer confirmation') from blocked_attendance;
select throws_ok(format($$select public.qr_change_event_signup(%L,true,'volunteer')$$,checkin_token),
 'P0001',checkin_error,reason || ' Event rejects QR signup changes') from blocked_attendance;
select throws_ok(format($$select public.qr_set_event_time_slots(%L,'{}'::bigint[])$$,checkin_token),
 'P0001',checkin_error,reason || ' Event rejects QR shift changes') from blocked_attendance;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000005021',true);
select throws_ok(format($$select public.set_event_attendance(%s,-5022,false,null)$$,id),
 'P0001',manager_error,reason || ' Event rejects manager attendance corrections') from blocked_attendance;
select throws_ok(format($$select public.save_event_member(%s,'Late','late@example.test')$$,id),
 'P0001',manager_error,reason || ' Event rejects manager Member additions') from blocked_attendance;
reset role;

select * from finish();
rollback;

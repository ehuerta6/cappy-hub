begin;
alter table public.events alter column checkin_token drop default;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000601','admin-pr6@example.org'),
 ('00000000-0000-4000-8000-000000000602','officer-pr6@example.org'),
 ('00000000-0000-4000-8000-000000000603','lead-pr6@example.org');
insert into officers(id,name,utep_email,position_id,application_role,auth_user_id) values
 (-601,'Admin PR6','admin-pr6@example.org',(select id from positions where name='President'),'admin','00000000-0000-4000-8000-000000000601'),
 (-602,'Officer PR6','officer-pr6@example.org',(select id from positions where name='Officer'),'officer','00000000-0000-4000-8000-000000000602'),
 (-603,'Lead PR6','lead-pr6@example.org',(select id from positions where name='Lead'),'officer','00000000-0000-4000-8000-000000000603');


select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000602',true);
set local role authenticated;
select throws_ok($$select create_position('Unauthorized')$$,'P0001','Admin required','ordinary officer cannot create position');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000603',true);
select throws_ok($$select create_colored_catalog_value('branch','Unauthorized color','#2563eb')$$,
 'P0001','Admin required','Lead cannot create a colored catalog value');
select throws_ok($$select set_catalog_color('branch',(select id from branches where name='intro'),'#2563eb')$$,
 'P0001','Admin required','Lead cannot change a catalog color');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000601',true);
select lives_ok($$select create_position('  Mentor  ')$$,'admin creates a custom position');
select throws_ok($$select rename_position((select id from positions where name='Lead'),'Other')$$,
 'P0001','Required positions cannot be renamed','canonical Lead cannot be renamed');
select throws_ok($$select delete_position((select id from positions where name='Lead'))$$,
 'P0001','Required positions cannot be deleted','canonical Lead cannot be deleted');
-- The stable code protects the baseline row even if its presentation label
-- changes, and a custom Position can reuse the old display name safely.
reset role;
update positions set name='Branch Lead' where code='lead';
update positions set name='Club President' where code='president';
insert into positions(name) values('Lead');
insert into positions(name) values('President');
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000604','deceptive-lead@example.org'),
 ('00000000-0000-4000-8000-000000000605','deceptive-president@example.org'),
 ('00000000-0000-4000-8000-000000000606','renamed-president@example.org');
insert into officers(id,name,utep_email,position_id,application_role,status,auth_user_id)
values (-604,'Custom Deceptive Lead','deceptive-lead@example.org',
  (select id from positions where name='Lead' and code is null),'officer','active',
  '00000000-0000-4000-8000-000000000604'),
 (-605,'Custom Deceptive President','deceptive-president@example.org',
  (select id from positions where name='President' and code is null),'officer','active',
  '00000000-0000-4000-8000-000000000605'),
 (-606,'Renamed Baseline President','renamed-president@example.org',
  (select id from positions where code='president'),'officer','active',
  '00000000-0000-4000-8000-000000000606');
insert into branches(name) values('position-identity-test');
insert into officer_branches(officer_id,branch_id)
values(-603,(select id from branches where name='position-identity-test'));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000603',true);
set local role authenticated;
select lives_ok($$select save_event_with_links('Stable Lead','Test event',(select id from event_types where name='Meeting'),'TBA','2099-09-20'::date,'2099-09-20 09:00-06','2099-09-20 10:00-06',array[(select id from branches where name='position-identity-test')],null,null,null)$$,
  'renaming the baseline Lead label does not remove branch authorization');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000604',true);
select throws_ok($$select save_event_with_links('Deceptive Lead','Test event',(select id from event_types where name='Meeting'),'TBA','2099-09-20'::date,'2099-09-20 11:00-06','2099-09-20 12:00-06',array[(select id from branches where name='position-identity-test')],null,null,null)$$,
  'P0001','Event outside branch scope',
  'custom Position named Lead does not get branch authorization');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000605',true);
select throws_ok($$select save_event_with_links('Deceptive President','Test event',(select id from event_types where name='Meeting'),'TBA','2099-09-20'::date,'2099-09-20 13:00-06','2099-09-20 14:00-06','{}'::bigint[],null,null,null)$$,
  'P0001','Event outside branch scope',
  'custom Position named President does not receive executive access');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000606',true);
select lives_ok($$select save_event_with_links('Renamed President','Test event',(select id from event_types where name='Meeting'),'TBA','2099-09-20'::date,'2099-09-20 15:00-06','2099-09-20 16:00-06','{}'::bigint[],null,null,null)$$,
  'renaming the baseline President label preserves executive access');
reset role;
select is((select position_id from officers where id=-603),
  (select id from positions where code='lead'),
  'baseline Position keeps its ID and Officer relationship after label rename');
select is((select count(*) from positions where code is not null),6::bigint,
  'all six baseline Positions have machine identities');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000601',true);
select throws_ok($$select rename_position((select id from positions where code='lead'),'Other')$$,
 'P0001','Required positions cannot be renamed','machine identity keeps baseline rename protection');
select throws_ok($$select delete_position((select id from positions where code='lead'))$$,
 'P0001','Required positions cannot be deleted','machine identity keeps baseline delete protection');
reset role;
set local role authenticated;
select lives_ok($$select rename_position((select id from positions where name='Mentor'),'Senior Mentor')$$,
 'admin renames position');
select throws_ok($$select rename_position((select id from positions where name='Senior Mentor'),'  OFFICER  ')$$,
 '23505',null,'position rename rejects normalized duplicates');
select lives_ok($$select delete_position((select id from positions where name='Senior Mentor'))$$,
 'admin deletes unused custom position');

select lives_ok($$select create_branch('  research  ')$$,'admin creates branch');
select throws_ok($$select create_branch('  RESEARCH  ')$$,'23505',null,
 'branch creation rejects normalized duplicates');
select throws_ok($$select create_branch(E'\t intro \t')$$,'23505',null,
 'branch creation rejects tab-padded normalized duplicates');
select lives_ok($$select rename_branch((select id from branches where name='research'),'research-new')$$,
 'admin renames branch');
select throws_ok($$select rename_branch((select id from branches where name='research-new'),'  InTro  ')$$,
 '23505',null,'branch rename rejects normalized duplicates');
select throws_ok($$select create_position('  LEAD  ')$$,'23505',null,
 'position creation cannot duplicate a required position');
select lives_ok($$select delete_branch((select id from branches where name='research-new'))$$,
 'admin deletes unused branch');

select lives_ok($$select create_event_type('Seminar')$$,'Admin creates a manageable Event Type');
select lives_ok($$select rename_event_type((select id from event_types where name='Seminar'),'Seminar New')$$,'Admin renames Event Type');
select lives_ok($$select delete_event_type((select id from event_types where name='Seminar New'))$$,'Admin recoverably deletes Event Type');
select is((select color from branches where name='intro'),'#64748b'::text,
 'existing Branch values receive the safe default color');
select lives_ok($$select create_colored_catalog_value('branch','Color test','#2563eb')$$,
 'Admin creates a Branch with a selected color');
select is((select color from branches where name='Color test'),'#2563eb'::text,
 'selected Branch color is persisted');
select lives_ok($$select set_catalog_color('branch',(select id from branches where name='Color test'),'#be123c')$$,
 'Admin changes a catalog color');
select is((select color from branches where name='Color test'),'#be123c'::text,
 'updated catalog color is persisted');
select throws_ok($$select set_catalog_color('branch',(select id from branches where name='Color test'),'red')$$,
 'P0001','Color must be a 6-digit HEX value','invalid custom color is rejected');
select throws_ok($$select create_colored_catalog_value('position','Invalid scope','#2563eb')$$,
 'P0001','Invalid color catalog','color mutation is restricted to supported catalogs');
select is((select color from event_types where name='Meeting'),'#64748b'::text,
 'existing Event Types receive the safe default color');
select is((select color from task_types where name='Flyer'),'#64748b'::text,
 'existing Task Types receive the safe default color');
select lives_ok($$select create_colored_catalog_value('event_type','Color Event','#0f766e')$$,
 'Admin creates an Event Type with a selected color');
select lives_ok($$select create_colored_catalog_value('task_type','Color Task','#15803d')$$,
 'Admin creates a Task Type with a selected color');
select lives_ok($$select set_catalog_color('event_type',(select id from event_types where name='Color Event'),'#be123c')$$,
 'Admin changes an Event Type color');
select lives_ok($$select set_catalog_color('task_type',(select id from task_types where name='Color Task'),'#b45309')$$,
 'Admin changes a Task Type color');
select is((select color from event_types where name='Color Event'),'#be123c'::text,
 'updated Event Type color is persisted');
select is((select color from task_types where name='Color Task'),'#b45309'::text,
 'updated Task Type color is persisted');
select is((select count(*) from audit_logs where action in ('position.created','position.renamed','position.deleted')),
 3::bigint,'position create, rename and delete audited once each');

reset role;
insert into positions(name) values('Historian');
update officers set position_id=(select id from positions where name='Historian') where id=-602;
insert into branches(name) values('officer-reference'),('event-reference');
insert into branches(name) values('task-reference');
insert into officer_branches(officer_id,branch_id)
 values(-602,(select id from branches where name='officer-reference'));
insert into events(id,name,description,location,event_type_id,starts_at,ends_at)
 values(-601,'PR6 event','Test event','TBA',(select id from event_types where name='Workshop'),
 '2099-09-20 09:00-06','2099-09-20 10:00-06');
insert into event_branches(event_id,branch_id)
 values(-601,(select id from branches where name='event-reference'));
insert into tasks(title,description,task_type,branch_id,due_date,points,created_by)
 values('Branch dependency fixture','Keep branch attached to task','Flyer',
   (select id from branches where name='task-reference'),'2099-09-20',1,-601);

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000601',true);
set local role authenticated;
select lives_ok($$select rename_position((select id from positions where name='Historian'),'Club Historian')$$,
 'referenced position can be renamed');
select lives_ok($$select delete_position((select id from positions where name='Club Historian'))$$,'referenced Position stays recoverable');
select lives_ok($$select rename_branch((select id from branches where name='officer-reference'),'officer-renamed')$$,
 'membership branch can be renamed');
select lives_ok($$select delete_branch((select id from branches where name='officer-renamed'))$$,'membership Branch stays recoverable');
select lives_ok($$select rename_branch((select id from branches where name='event-reference'),'event-renamed')$$,
 'event branch can be renamed');
select lives_ok($$select delete_branch((select id from branches where name='event-renamed'))$$,'Event Branch stays recoverable');
select lives_ok($$select delete_branch((select id from branches where name='task-reference'))$$,'Task Branch stays recoverable');
select * from finish();
rollback;

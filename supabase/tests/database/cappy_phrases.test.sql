begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000050301','phrase-admin@example.org'),
 ('00000000-0000-4000-8000-000000050302','phrase-officer@example.org');
insert into officers(id,name,utep_email,position_id,status,application_role,auth_user_id) values
 (-50301,'Phrase Admin','phrase-admin@example.org',(select id from positions where name='Officer'),'active','admin','00000000-0000-4000-8000-000000050301'),
 (-50302,'Phrase Officer','phrase-officer@example.org',(select id from positions where name='Officer'),'active','officer','00000000-0000-4000-8000-000000050302');

select throws_ok($$insert into cappy_phrases(phrase_group,text) values ('regular',E' \t')$$,
 '23514',null,'blank phrases violate the database constraint');
select throws_ok($$insert into cappy_phrases(phrase_group,text) values ('invalid','phrase')$$,
 '23503',null,'unknown groups violate the database constraint');

set local role anon;
select results_eq($$select phrase_group,cardinality(phrases) from get_active_cappy_phrases() order by phrase_group$$,
 $$values ('dizzy',3),('regular',158)$$,'login can read both original groups without seed data');
select ok((select bool_and(to_jsonb(r) - 'phrase_group' - 'phrases' = '{}'::jsonb)
 from get_active_cappy_phrases() r),'display rows contain only the group and text array');
select throws_ok($$select * from cappy_phrases$$,'42501',null,'login cannot access catalog metadata');
select throws_ok($$select * from get_cappy_phrase_catalog(true)$$,'42501',null,'login cannot read the Admin snapshot');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000050302',true);
select is((select count(*) from cappy_phrases),0::bigint,'RLS hides catalog records from Officers');
select is((select count(*) from get_active_cappy_phrases()),2::bigint,'Officers can see display data');
select throws_ok($$select * from get_cappy_phrase_catalog(true)$$,'P0001','Admin required','Officers cannot read revisions');
select throws_ok($$select * from save_cappy_phrase_batch('regular',1,'edit_all','{}')$$,'P0001','Admin required','Officers cannot replace phrases');
select throws_ok($$select change_cappy_phrase('regular',1,1,'delete','')$$,'P0001','Admin required','Officers cannot mutate a phrase');
select throws_ok($$update cappy_phrases set is_active=false$$,'42501',null,'direct updates are denied');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000050301',true);
select is((select count(*) from cappy_phrases),161::bigint,'Admins can read the full catalog');
select throws_ok($$select * from save_cappy_phrase_batch('unknown',1,'add',array['x'])$$,
 'P0001','Invalid phrase group','only supported groups can change');
select results_eq($$select * from save_cappy_phrase_batch('regular',1,'add',
 array[E'\tHello, "world"  ','Hello, "world"','   ','two sum? six seven'])$$,
 $$values (1,0)$$,'Add only inserts new trimmed lines');
select is((select jsonb_array_length(phrases) from get_cappy_phrase_catalog(true)
 where phrase_group='regular' and revision=2),159,'snapshot pairs the full group and its revision');
select throws_ok($$select * from save_cappy_phrase_batch('regular',1,'edit_all','{}')$$,
 '40001','Cappy phrases changed','a stale replacement cannot retire another edit');
select throws_ok($$select * from save_cappy_phrase_batch('regular',2,'edit_all',array[E'bad\nline'])$$,
 '23514',null,'a failed insertion rolls back the entire replacement');
select results_eq($$select * from save_cappy_phrase_batch('regular',2,'edit_all',array['Hello, "world"','new'])$$,
 $$values (1,158)$$,'omissions permanently delete old phrases while the retained phrase keeps its identity');
select is((select count(*) from cappy_phrases where phrase_group='regular'),2::bigint,
 'Edit all physically removes omitted phrases from the catalog');
select results_eq($$select * from save_cappy_phrase_batch('regular',3,'edit_all',array['new','Hello, "world"','new'])$$,
 $$values (0,0)$$,'reordering or repeating entries does not change the group');
select change_cappy_phrase('regular',3,(select id from cappy_phrases where text='new'),'update','updated');
select throws_ok($$select * from save_cappy_phrase_batch('regular',3,'add',array['stale'])$$,
 '40001','Cappy phrases changed','individual edits invalidate stale additions');
select change_cappy_phrase('regular',4,(select id from cappy_phrases where text='updated'),'delete','');
select is((select count(*) from cappy_phrases where phrase_group='regular'),1::bigint,
 'single delete physically removes the phrase from the catalog');
select throws_ok($$select * from get_cappy_phrase_catalog(false)$$,
 'P0001','Deleted Cappy phrases are not available','deleted catalog snapshot is disabled for Cappy Phrases');
select throws_ok($$select change_cappy_phrase('regular',5,1,'restore','')$$,
 'P0001','Invalid phrase operation','restore operation is rejected for Cappy Phrases');
select is((select revision from get_cappy_phrase_catalog(true) where phrase_group='dizzy'),1::bigint,
 'the other group stays untouched');
set local role anon;
select is((select phrases from get_active_cappy_phrases() where phrase_group='regular'),
 array['Hello, "world"'],'login cannot see deleted phrases');
set local role authenticated;
select results_eq($$select * from save_cappy_phrase_batch('regular',5,'add',
 array(select 'line '||i from generate_series(1,1001) i))$$,$$values (1001,0)$$,'large batches save together');
select is((select cardinality(phrases) from get_active_cappy_phrases() where phrase_group='regular'),
 1002,'display and catalog aggregate beyond the API row cap');
select is((select jsonb_array_length(phrases) from get_cappy_phrase_catalog(true) where phrase_group='regular'),
 1002,'Edit all sees every active line');
reset role;
select ok(exists(select 1 from audit_logs where action='cappy_phrase.group_replaced'
  and actor_officer_id=-50301 and jsonb_array_length(details->'removed_ids')=158),
  'batch audit identifies the actor and permanently removed records');
select ok(exists(select 1 from audit_logs where action='cappy_phrase.deleted'
  and actor_officer_id=-50301 and details->'after' = 'null'::jsonb),
  'single delete audit records permanent removal with null after state');
select * from finish();
rollback;

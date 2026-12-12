begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000098601','avatar-owner@example.org'),
 ('00000000-0000-4000-8000-000000098602','avatar-peer@example.org'),
 ('00000000-0000-4000-8000-000000098603','avatar-admin@example.org'),
 ('00000000-0000-4000-8000-000000098604','avatar-inactive@example.org'),
 ('00000000-0000-4000-8000-000000098605','avatar-unlinked@example.org');
insert into officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
values
 (-98601,'Avatar Owner','avatar-owner@example.org',(select id from positions where name='Officer'),'active','officer','00000000-0000-4000-8000-000000098601'),
 (-98602,'Avatar Peer','avatar-peer@example.org',(select id from positions where name='Officer'),'active','officer','00000000-0000-4000-8000-000000098602'),
 (-98603,'Avatar Admin','avatar-admin@example.org',(select id from positions where name='Officer'),'active','admin','00000000-0000-4000-8000-000000098603'),
 (-98604,'Avatar Inactive','avatar-inactive@example.org',(select id from positions where name='Officer'),'inactive','admin','00000000-0000-4000-8000-000000098604');

select ok(not has_function_privilege('anon','save_officer_avatar(bigint,text,text)','EXECUTE'),
 'signed-out clients cannot call the avatar RPC');
select ok(not has_column_privilege('authenticated','officers','avatar_key','UPDATE'),
 'direct client updates remain unavailable');
select ok((select avatar_key is null and avatar_bg is null from officers where id=-98601),
 'existing Officers can use defaults without a saved choice');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000098601',true);
select lives_ok($$select save_officer_avatar(-98601,'wizard','#A1B2C3')$$,
 'an active Officer saves their own avatar and background');
select throws_ok($$select save_officer_avatar(-98601,'bad-asset','#123456')$$,
 '23514',null,'the database rejects an unknown asset');
select throws_ok($$select save_officer_avatar(-98601,'wizard','sage')$$,
 '23514',null,'the database rejects a non-hex color');
select throws_ok($$select save_officer_avatar(-98601,'wizard')$$,
 '23514',null,'the database rejects a partial update');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000098602',true);
select is((select avatar_key || ':' || avatar_bg from officers where id=-98601),
 'wizard:#a1b2c3','another active Officer sees both persisted fields');
select throws_ok($$select save_officer_avatar(-98601,'coder','#123456')$$,
 '42501',null,'a peer cannot change the avatar');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000098603',true);
select lives_ok($$select save_officer_avatar(-98601,'coder','#123456')$$,
 'an active Admin can customize another Officer');
select lives_ok($$select save_officer_avatar(-98601)$$,
 'an active Admin can reset another Officer to their defaults');
select ok((select avatar_key is null and avatar_bg is null from officers where id=-98601),
 'reset clears both fields together');

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000098604',true);
select throws_ok($$select save_officer_avatar(-98601,'coder','#123456')$$,
 '42501',null,'an inactive Admin cannot edit avatars');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000098605',true);
select throws_ok($$select save_officer_avatar(-98601,'coder','#123456')$$,
 '42501',null,'an unlinked account cannot edit avatars');

reset role;
select is((select count(*) from audit_logs
  where entity_type='officer' and entity_id='-98601' and action='officer.avatar_updated'),
  3::bigint,'only successful changes are audited');
select ok(exists(select 1 from audit_logs
  where entity_type='officer' and entity_id='-98601' and action='officer.avatar_updated'
    and actor_officer_id=-98603 and details->'before'->>'avatar_key'='wizard'
    and details->'after'->>'avatar_key'='coder'),
  'the Admin edit records its actor and before/after avatar');

select * from finish();
rollback;

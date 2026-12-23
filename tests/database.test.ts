import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const databaseContainer =
  process.env.CAPPY_TEST_DB_CONTAINER ?? "supabase_db_cappy-hub";
const concurrentFixtureId = -9821801;

const psqlArgs = [
  "exec",
  "-i",
  databaseContainer,
  "psql",
  "-U",
  "postgres",
  "-d",
  "postgres",
  "-A",
  "-t",
  "-v",
  "ON_ERROR_STOP=1",
];

function runSql(sql: string) {
  return execFileSync("docker", psqlArgs, {
    input: sql,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function startSql(sql: string, keepStdinOpen = false) {
  const child = spawn("docker", psqlArgs, {
    stdio: ["pipe", "pipe", "pipe"],
  });
  let output = "";
  let errors = "";
  const markerWaiters: Array<{
    marker: string;
    resolve: () => void;
    reject: (error: Error) => void;
  }> = [];

  child.stdout.on("data", (chunk: Buffer) => {
    output += chunk.toString();
    for (const waiter of markerWaiters) {
      if (output.includes(waiter.marker)) waiter.resolve();
    }
  });
  child.stderr.on("data", (chunk: Buffer) => {
    errors += chunk.toString();
  });
  child.once("close", () => {
    for (const waiter of markerWaiters) {
      if (!output.includes(waiter.marker)) {
        waiter.reject(new Error(`psql exited before ${waiter.marker}`));
      }
    }
  });

  const closed = new Promise<{
    code: number | null;
    output: string;
    errors: string;
  }>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, output, errors }));
  });

  if (keepStdinOpen) child.stdin.write(sql);
  else child.stdin.end(sql);
  return {
    closed,
    write(input: string) {
      child.stdin.write(input);
    },
    end() {
      child.stdin.end();
    },
    waitFor(marker: string) {
      if (output.includes(marker)) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        markerWaiters.push({ marker, resolve, reject });
      });
    },
  };
}

it("enforces the MVP invariants and concurrent award uniqueness in local PostgreSQL", async () => {
  // Run real SQL assertions. A missing database or failed assertion fails npm test.
  execFileSync("node_modules/.bin/supabase", ["test", "db", "--local"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    stdio: "inherit",
    timeout: 120_000,
  });

  runSql(`
    delete from public.point_transactions where officer_id=${concurrentFixtureId};
    delete from public.events where id=${concurrentFixtureId};
    delete from public.officers where id=${concurrentFixtureId};
    insert into public.officers(id,name,utep_email,position_id,status)
      values (${concurrentFixtureId},'Concurrent award fixture',
        'concurrent-award-fixture@example.test',
        (select id from public.positions where name='Officer'),'active');
    insert into public.events(id,name,description,location,event_type_id,event_date,
      starts_at,ends_at,status)
      values (${concurrentFixtureId},'Concurrent award fixture','Test event',
        'Concurrent award fixture location',
        (select id from public.event_types where name='Meeting'),
        date '2099-01-01','2099-01-01 09:00-07','2099-01-01 10:00-07','upcoming');
  `);

  try {
    const firstInsert = startSql(`
      begin;
      insert into public.point_transactions(officer_id,event_id,points,reason,award_type)
        values (${concurrentFixtureId},${concurrentFixtureId},1,'Concurrent first','participation');
      \\echo HOLDER_INSERTED
      select pg_catalog.pg_sleep(1.5);
      commit;
    `);
    await firstInsert.waitFor("HOLDER_INSERTED");

    const competingInsertStartedAt = Date.now();
    const secondInsert = startSql(`
      insert into public.point_transactions(officer_id,event_id,points,reason,award_type)
        values (${concurrentFixtureId},${concurrentFixtureId},2,'Concurrent second','participation');
    `);
    const [firstResult, secondResult] = await Promise.all([
      firstInsert.closed,
      secondInsert.closed,
    ]);

    expect(firstResult.code).toBe(0);
    expect(secondResult.code).not.toBe(0);
    expect(secondResult.errors).toContain(
      "one_active_ordinary_participation_award_per_officer_event",
    );
    expect(Date.now() - competingInsertStartedAt).toBeGreaterThan(500);
    expect(
      runSql(
        `select count(*) from public.point_transactions where officer_id=${concurrentFixtureId} and event_id=${concurrentFixtureId};`,
      ).trim(),
    ).toBe("1");
  } finally {
    runSql(`
      delete from public.point_transactions where officer_id=${concurrentFixtureId};
      delete from public.events where id=${concurrentFixtureId};
      delete from public.event_locations where name='Concurrent award fixture location'
        and not exists (select 1 from public.events where location_id=public.event_locations.id);
      delete from public.officers where id=${concurrentFixtureId};
    `);
  }
}, 150_000);

it("serializes concurrent signup requests so capacity cannot be overfilled", async () => {
  const eventId = -981780;
  const managerId = "00000000-0000-4000-8000-000000009781";
  const firstOfficerId = -981781;
  const secondOfficerId = -981782;
  runSql(`
    delete from public.audit_logs where actor_officer_id in (${firstOfficerId},${secondOfficerId},-981783);
    delete from public.point_transactions where event_id=${eventId};
    delete from public.event_officers where event_id=${eventId};
    delete from public.events where id=${eventId};
    delete from public.officers where id in (${firstOfficerId},${secondOfficerId},-981783);
    delete from auth.users where id='${managerId}';
    insert into auth.users(id,email) values ('${managerId}','capacity-concurrency@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values (-981783,'Capacity concurrency manager','capacity-concurrency@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${managerId}');
    insert into public.officers(id,name,utep_email,position_id,status)
      values (${firstOfficerId},'Capacity concurrency first','capacity-first@example.test',
        (select id from public.positions where name='Officer'),'active'),
        (${secondOfficerId},'Capacity concurrency second','capacity-second@example.test',
        (select id from public.positions where name='Officer'),'active');
    with event_start as (
      select ((now() at time zone 'America/Denver')::date + 3 + time '10:00') as starts_at_local
    )
    insert into public.events(id,name,description,location,event_type_id,event_date,starts_at,ends_at,status,max_volunteers)
      select ${eventId},'Capacity concurrency','Test event','TBA',
        (select id from public.event_types where name='Meeting'),
        starts_at_local::date,
        starts_at_local at time zone 'America/Denver',
        (starts_at_local + interval '1 hour') at time zone 'America/Denver',
        'upcoming',1
      from event_start;
  `);

  try {
    const firstSignup = startSql(`
      begin;
      select set_config('request.jwt.claim.sub','${managerId}',true);
      select id from public.events where id=${eventId} for update;
      \\echo CAPACITY_EVENT_LOCKED
      select pg_catalog.pg_sleep(1.5);
      select public.change_event_signup(${eventId},${firstOfficerId},false);
      commit;
    `);
    await firstSignup.waitFor("CAPACITY_EVENT_LOCKED");
    const competingSignupStartedAt = Date.now();
    const secondSignup = startSql(`
      begin;
      select set_config('request.jwt.claim.sub','${managerId}',true);
      select public.change_event_signup(${eventId},${secondOfficerId},false);
      commit;
    `);
    const [firstResult, secondResult] = await Promise.all([
      firstSignup.closed,
      secondSignup.closed,
    ]);
    expect(firstResult.code).toBe(0);
    expect(secondResult.code).not.toBe(0);
    expect(secondResult.errors).toContain("Event capacity has been reached");
    expect(Date.now() - competingSignupStartedAt).toBeGreaterThan(500);
    expect(
      runSql(
        `select count(*) from public.event_officers where event_id=${eventId};`,
      ).trim(),
    ).toBe("1");
  } finally {
    runSql(`
      delete from public.audit_logs where actor_officer_id in (${firstOfficerId},${secondOfficerId},-981783);
      delete from public.point_transactions where event_id=${eventId};
      delete from public.event_officers where event_id=${eventId};
      delete from public.events where id=${eventId};
      delete from public.officers where id in (${firstOfficerId},${secondOfficerId},-981783);
      delete from auth.users where id='${managerId}';
    `);
  }
}, 30_000);

it("revokes authenticated execution of Presenter Slot mutations", () => {
  expect(
    runSql(`
      select bool_and(not has_function_privilege('authenticated', function_name, 'execute'))
      from unnest(array[
        'public.add_presenter_slot(bigint)',
        'public.reorder_presenter_slots(bigint,bigint[])',
        'public.remove_presenter_slot(bigint)',
        'public.change_presenter_slot(bigint,bigint,boolean)',
        'public.update_presenter_slot_details(bigint,text,text,text,text)',
        'private.add_presenter_slot(bigint)',
        'private.reorder_presenter_slots(bigint,bigint[])',
        'private.remove_presenter_slot(bigint)',
        'private.change_presenter_slot(bigint,bigint,boolean)',
        'private.update_presenter_slot_details(bigint,text,text,text,text)'
      ]) as functions(function_name);
    `).trim(),
  ).toBe("t");
});

it("restricts self-reported Task completion, reviews it, and awards only approved work", () => {
  const officerId = -433001;
  const otherOfficerId = -433002;
  const leadId = -433003;
  const adminId = -433004;
  const taskId = -433011;
  const leadTaskId = -433012;
  const otherBranchTaskId = -433013;
  const adminTaskId = -433014;
  const futureTaskId = -433015;
  const historicalTaskId = -433016;
  const historicalPeriodId = 433016;
  const officerAuth = "00000000-0000-4000-8000-000000433001";
  const otherOfficerAuth = "00000000-0000-4000-8000-000000433002";
  const leadAuth = "00000000-0000-4000-8000-000000433003";
  const adminAuth = "00000000-0000-4000-8000-000000433004";
  runSql(`
    delete from public.audit_logs where details->>'task_id' in ('${taskId}','${leadTaskId}','${otherBranchTaskId}','${adminTaskId}','${futureTaskId}','${historicalTaskId}');
    delete from public.notifications where entity_id in (${taskId},${leadTaskId},${otherBranchTaskId},${adminTaskId},${futureTaskId},${historicalTaskId});
    delete from public.point_transactions where task_id in (${taskId},${leadTaskId},${otherBranchTaskId},${adminTaskId},${futureTaskId},${historicalTaskId});
    delete from public.task_officer_assignments where task_id in (${taskId},${leadTaskId},${otherBranchTaskId},${adminTaskId},${futureTaskId},${historicalTaskId});
    delete from public.tasks where id in (${taskId},${leadTaskId},${otherBranchTaskId},${adminTaskId},${futureTaskId},${historicalTaskId});
    delete from public.academic_periods where id=${historicalPeriodId};
    delete from public.officer_branches where officer_id=${leadId};
    delete from public.officers where id in (${officerId},${otherOfficerId},${leadId},${adminId});
    delete from auth.users where id in ('${officerAuth}','${otherOfficerAuth}','${leadAuth}','${adminAuth}');
    insert into auth.users(id,email) values
      ('${officerAuth}','completion-officer@example.test'),
      ('${otherOfficerAuth}','completion-other@example.test'),
      ('${leadAuth}','completion-lead@example.test'),
      ('${adminAuth}','completion-admin@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values
        (${officerId},'Completion Officer','completion-officer@example.test',(select id from public.positions where code='officer'),'active','officer','${officerAuth}'),
        (${otherOfficerId},'Completion Other Officer','completion-other@example.test',(select id from public.positions where code='officer'),'active','officer','${otherOfficerAuth}'),
        (${leadId},'Completion Lead','completion-lead@example.test',(select id from public.positions where code='lead'),'active','officer','${leadAuth}'),
        (${adminId},'Completion Admin','completion-admin@example.test',(select id from public.positions where code='officer'),'active','admin','${adminAuth}');
    insert into public.officer_branches(officer_id,branch_id)
      select ${leadId},id from public.branches where name='intro';
    insert into public.tasks(id,title,description,task_type,branch_id,due_date,points,created_by)
      values
        (${taskId},'Completion approval test','Synthetic','Flyer',(select id from public.branches where name='intro'),(statement_timestamp() at time zone 'America/Denver')::date-1,4,${leadId}),
        (${leadTaskId},'Lead self completion test','Synthetic','Flyer',(select id from public.branches where name='intro'),(statement_timestamp() at time zone 'America/Denver')::date-1,3,${leadId}),
        (${otherBranchTaskId},'Other branch approval test','Synthetic','Flyer',(select id from public.branches where name='social'),(statement_timestamp() at time zone 'America/Denver')::date-1,2,${adminId}),
        (${adminTaskId},'Admin self completion test','Synthetic','Flyer',(select id from public.branches where name='social'),(statement_timestamp() at time zone 'America/Denver')::date-1,2,${adminId}),
        (${futureTaskId},'Future due completion test','Synthetic','Flyer',(select id from public.branches where name='intro'),(statement_timestamp() at time zone 'America/Denver')::date+3,2,${leadId}),
        (${historicalTaskId},'Historical read-only completion test','Synthetic','Flyer',(select id from public.branches where name='intro'),date '2020-03-01',2,${leadId});
    insert into public.task_officer_assignments(task_id,officer_id,assigned_by)
      values (${taskId},${officerId},${leadId}),(${taskId},${otherOfficerId},${leadId}),
        (${leadTaskId},${leadId},${leadId}),(${otherBranchTaskId},${otherOfficerId},${adminId}),
        (${adminTaskId},${adminId},${adminId}),(${adminTaskId},${otherOfficerId},${adminId}),
        (${futureTaskId},${officerId},${leadId}),
        (${historicalTaskId},${officerId},${leadId});
    insert into public.academic_periods(id,name,starts_on,ends_on)
      values (${historicalPeriodId},'Historical completion test',date '2020-01-01',date '2020-06-30');
  `);
  try {
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      select public.self_complete_task_assignment(${taskId},'none'); commit;
    `);
    expect(
      runSql(
        `select completion_approval_pending from public.task_officer_assignments where task_id=${taskId} and officer_id=${officerId};`,
      ).trim(),
    ).toBe("t");
    expect(
      runSql(
        `select count(*) from public.point_transactions where task_id=${taskId} and award_type='task';`,
      ).trim(),
    ).toBe("0");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      do $$ begin
        perform public.self_complete_task_assignment(${taskId},'none');
        raise exception 'duplicate completion should fail';
      exception when others then
        if sqlerrm not like '%Task completion already submitted%' then raise; end if;
      end $$; commit;
    `);
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      do $$ begin
        perform public.self_complete_task_assignment(${leadTaskId},'none');
        raise exception 'another Officer assignment should fail';
      exception when others then
        if sqlerrm not like '%Task assignment not found%' then raise; end if;
      end $$; commit;
    `);

    runSql(
      `update public.task_officer_assignments set removed_at=statement_timestamp(), removed_by=${leadId} where task_id=${taskId} and officer_id=${otherOfficerId};`,
    );
    expect(
      runSql(
        `select count(*) from public.notifications where recipient_officer_id=${otherOfficerId} and kind='task.assignment_removed' and entity_id=${taskId};`,
      ).trim(),
    ).toBe("1");
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      do $$ begin
        perform public.set_task_assignment_completion(${taskId},${otherOfficerId},true);
        raise exception 'removed assignment correction should fail';
      exception when others then
        if sqlerrm not like '%Task assignment not found%' then raise; end if;
      end $$; commit;
    `);
    expect(
      runSql(
        `select (removed_at is not null and completed_at is null and approved_at is null)::text from public.task_officer_assignments where task_id=${taskId} and officer_id=${otherOfficerId};`,
      ).trim(),
    ).toBe("true");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      do $$ begin
        perform public.set_task_assignment_completion(${taskId},${otherOfficerId},false);
        raise exception 'ordinary Officers cannot change another completion';
      exception when others then
        if sqlerrm not like '%Only Leads or Admins can change another Officer completion%' then raise; end if;
      end $$; commit;
    `);
    expect(
      runSql(
        `select completion_approval_pending::text || ':' || (completed_at is not null)::text from public.task_officer_assignments where task_id=${taskId} and officer_id=${officerId};`,
      ).trim(),
    ).toBe("true:true");
    expect(
      runSql(
        `select count(*) from public.notifications where recipient_officer_id=${officerId} and kind='task.completion_rejected' and entity_id=${taskId};`,
      ).trim(),
    ).toBe("0");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      select public.reject_task_assignment_completion(${taskId},${officerId},'none'); commit;
    `);
    expect(
      runSql(
        `select (completed_at is null)::text||':'||completion_approval_pending from public.task_officer_assignments where task_id=${taskId} and officer_id=${officerId};`,
      ).trim(),
    ).toBe("true:false");
    expect(
      runSql(
        `select count(*) from public.notifications where recipient_officer_id=${officerId} and kind='task.completion_rejected' and entity_id=${taskId};`,
      ).trim(),
    ).toBe("1");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      select public.self_complete_task_assignment(${taskId},'none'); commit;
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      select public.approve_task_assignment_completion(${taskId},${officerId},'none'); commit;
    `);
    expect(
      runSql(
        `select count(*)||':'||sum(points) from public.point_transactions where task_id=${taskId} and award_type='task' and removed_at is null;`,
      ).trim(),
    ).toBe("1:4");
    expect(
      runSql(
        `select completion_approval_pending from public.task_officer_assignments where task_id=${taskId} and officer_id=${officerId};`,
      ).trim(),
    ).toBe("f");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      select public.self_complete_task_assignment(${leadTaskId},'none'); commit;
    `);
    expect(
      runSql(
        `select (not completion_approval_pending and approved_by=${leadId})::text from public.task_officer_assignments where task_id=${leadTaskId} and officer_id=${leadId};`,
      ).trim(),
    ).toBe("true");
    expect(
      runSql(
        `select count(*) from public.point_transactions where task_id=${leadTaskId} and award_type='task' and removed_at is null;`,
      ).trim(),
    ).toBe("1");
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      do $$ begin
        perform public.set_task_assignment_completion(${leadTaskId},${leadId},false);
        raise exception 'managers cannot use the other-Officer control on themselves';
      exception when others then
        if sqlerrm not like '%Leads and Admins may only change another Officer%completion%' then raise; end if;
      end $$; commit;
    `);

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${otherOfficerAuth}',true);
      select public.self_complete_task_assignment(${otherBranchTaskId},'none'); commit;
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      do $$ begin
        perform public.approve_task_assignment_completion(${otherBranchTaskId},${otherOfficerId},'none');
        raise exception 'cross-Branch approval should fail';
      exception when others then
        if sqlerrm not like '%Task outside branch scope%' then raise; end if;
      end $$; commit;
    `);
    expect(
      runSql(
        `select completion_approval_pending from public.task_officer_assignments where task_id=${otherBranchTaskId} and officer_id=${otherOfficerId};`,
      ).trim(),
    ).toBe("t");
    expect(
      runSql(
        `select count(*) from public.point_transactions where task_id=${otherBranchTaskId} and award_type='task';`,
      ).trim(),
    ).toBe("0");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      select public.set_task_assignment_completion(${otherBranchTaskId},${otherOfficerId},true); commit;
    `);
    expect(
      runSql(
        `select (completed_at is not null and not completion_approval_pending and approved_by=${leadId})::text from public.task_officer_assignments where task_id=${otherBranchTaskId} and officer_id=${otherOfficerId};`,
      ).trim(),
    ).toBe("true");
    expect(
      runSql(
        `select count(*)||':'||sum(points) from public.point_transactions where task_id=${otherBranchTaskId} and award_type='task' and removed_at is null;`,
      ).trim(),
    ).toBe("1:2");
    expect(
      runSql(
        `select count(*) from public.notifications where recipient_officer_id=${otherOfficerId} and kind='task.completion_changed' and entity_id=${otherBranchTaskId};`,
      ).trim(),
    ).toBe("1");
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      select public.set_task_assignment_completion(${otherBranchTaskId},${otherOfficerId},true); commit;
    `);
    expect(
      runSql(
        `select count(*) from public.notifications where recipient_officer_id=${otherOfficerId} and kind='task.completion_changed' and entity_id=${otherBranchTaskId};`,
      ).trim(),
    ).toBe("1");
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      select public.set_task_assignment_completion(${otherBranchTaskId},${otherOfficerId},false); commit;
    `);
    expect(
      runSql(
        `select count(*) from public.point_transactions where task_id=${otherBranchTaskId} and award_type='task' and removed_at is null;`,
      ).trim(),
    ).toBe("0");
    expect(
      runSql(
        `select (count(*)=1 and bool_and(removed_at is not null))::text from public.point_transactions where task_id=${otherBranchTaskId} and award_type='task';`,
      ).trim(),
    ).toBe("true");
    expect(
      runSql(
        `select count(*) from public.notifications where recipient_officer_id=${otherOfficerId} and kind='task.completion_changed' and entity_id=${otherBranchTaskId};`,
      ).trim(),
    ).toBe("2");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${adminAuth}',true);
      select public.self_complete_task_assignment(${adminTaskId},'none'); commit;
    `);
    expect(
      runSql(
        `select (not completion_approval_pending and approved_by=${adminId})::text from public.task_officer_assignments where task_id=${adminTaskId} and officer_id=${adminId};`,
      ).trim(),
    ).toBe("true");
    expect(
      runSql(
        `select count(*) from public.point_transactions where task_id=${adminTaskId} and award_type='task' and removed_at is null;`,
      ).trim(),
    ).toBe("1");
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${adminAuth}',true);
      select public.set_task_assignment_completion(${adminTaskId},${otherOfficerId},true); commit;
    `);
    expect(
      runSql(
        `select (completed_at is not null and approved_by=${adminId})::text from public.task_officer_assignments where task_id=${adminTaskId} and officer_id=${otherOfficerId};`,
      ).trim(),
    ).toBe("true");
    expect(
      runSql(
        `select count(*) from public.notifications where recipient_officer_id=${otherOfficerId} and kind='task.completion_changed' and entity_id=${adminTaskId};`,
      ).trim(),
    ).toBe("1");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      select public.self_complete_task_assignment(${futureTaskId},'none'); commit;
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      select public.set_task_assignment_completion(${futureTaskId},${officerId},false); commit;
    `);
    expect(
      runSql(
        `select (completed_at is null and not completion_approval_pending)::text from public.task_officer_assignments where task_id=${futureTaskId} and officer_id=${officerId};`,
      ).trim(),
    ).toBe("true");
    expect(
      runSql(
        `select count(*) from public.notifications where recipient_officer_id=${officerId} and kind='task.completion_changed' and entity_id=${futureTaskId};`,
      ).trim(),
    ).toBe("1");
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      select public.self_complete_task_assignment(${futureTaskId},'none'); commit;
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      select public.approve_task_assignment_completion(${futureTaskId},${officerId},'none'); commit;
    `);
    expect(
      runSql(
        `select count(*) from public.point_transactions where task_id=${futureTaskId} and award_type='task';`,
      ).trim(),
    ).toBe("0");
    runSql(
      `update public.tasks set due_date=(statement_timestamp() at time zone 'America/Denver')::date-1 where id=${futureTaskId};`,
    );
    expect(
      runSql(
        `select count(*) from public.point_transactions where task_id=${futureTaskId} and award_type='task' and removed_at is null;`,
      ).trim(),
    ).toBe("1");

    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      do $$ begin
        perform public.self_complete_task_assignment(${historicalTaskId},'${historicalPeriodId}');
        raise exception 'historical completion should fail';
      exception when others then
        if sqlerrm not like '%Historical period is read-only%' then raise; end if;
      end $$; commit;
    `);
    expect(
      runSql(
        `select (completed_at is null and not completion_approval_pending)::text from public.task_officer_assignments where task_id=${historicalTaskId} and officer_id=${officerId};`,
      ).trim(),
    ).toBe("true");
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      do $$ begin
        perform public.set_task_assignment_completion(
          ${historicalTaskId},${officerId},true,'${historicalPeriodId}');
        raise exception 'historical manager completion should fail';
      exception when others then
        if sqlerrm not like '%Historical period is read-only%' then raise; end if;
      end $$; commit;
    `);
    runSql(`
      begin; set local role authenticated;
      select set_config('request.jwt.claim.sub','${leadAuth}',true);
      do $$ begin
        perform public.set_task_assignment_completion(${historicalTaskId},${officerId},true);
        raise exception 'legacy RPC must not bypass historical write protection';
      exception when others then
        if sqlerrm not like '%Historical period is read-only%' then raise; end if;
      end $$; commit;
    `);
  } finally {
    runSql(`
      delete from public.audit_logs where actor_officer_id in (${officerId},${otherOfficerId},${leadId},${adminId})
        or details->>'task_id' in ('${taskId}','${leadTaskId}','${otherBranchTaskId}','${adminTaskId}','${futureTaskId}','${historicalTaskId}');
      delete from public.notifications where entity_id in (${taskId},${leadTaskId},${otherBranchTaskId},${adminTaskId},${futureTaskId},${historicalTaskId});
      delete from public.point_transactions where task_id in (${taskId},${leadTaskId},${otherBranchTaskId},${adminTaskId},${futureTaskId},${historicalTaskId});
      delete from public.task_officer_assignments where task_id in (${taskId},${leadTaskId},${otherBranchTaskId},${adminTaskId},${futureTaskId},${historicalTaskId});
      delete from public.tasks where id in (${taskId},${leadTaskId},${otherBranchTaskId},${adminTaskId},${futureTaskId},${historicalTaskId});
      delete from public.officer_branches where officer_id=${leadId};
      delete from public.officers where id in (${officerId},${otherOfficerId},${leadId},${adminId});
      delete from auth.users where id in ('${officerAuth}','${otherOfficerAuth}','${leadAuth}','${adminAuth}');
      delete from public.academic_periods where id=${historicalPeriodId};
    `);
  }
}, 30_000);

it("serializes concurrent Time Slot registrations so per-slot capacity is not exceeded", async () => {
  const eventId = -981760;
  const slotId = -981761;
  const managerId = "00000000-0000-4000-8000-000000009760";
  const firstOfficerId = -981762;
  const secondOfficerId = -981763;
  const managerOfficerId = -981764;

  runSql(`
    delete from public.audit_logs where entity_id='${eventId}' or actor_officer_id in (${firstOfficerId},${secondOfficerId},${managerOfficerId});
    delete from public.point_transactions where event_id=${eventId};
    delete from public.event_officers where event_id=${eventId};
    delete from public.event_time_slots where event_id=${eventId};
    delete from public.events where id=${eventId};
    delete from public.officers where id in (${firstOfficerId},${secondOfficerId},${managerOfficerId});
    delete from auth.users where id='${managerId}';
    insert into auth.users(id,email) values ('${managerId}','time-slot-concurrency@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values (${managerOfficerId},'Time Slot concurrency manager','time-slot-manager@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${managerId}');
    insert into public.officers(id,name,utep_email,position_id,status)
      values (${firstOfficerId},'Time Slot concurrency first','time-slot-first@example.test',
        (select id from public.positions where name='Officer'),'active'),
        (${secondOfficerId},'Time Slot concurrency second','time-slot-second@example.test',
        (select id from public.positions where name='Officer'),'active');
    with event_start as (
      select ((now() at time zone 'America/Denver')::date + 3 + time '10:00') as starts_at_local
    )
    insert into public.events(id,name,description,location,event_type_id,event_date,starts_at,ends_at,status,max_volunteers)
      select ${eventId},'Time Slot concurrency','Test Event','TBA',
        (select id from public.event_types where name='Meeting'),starts_at_local::date,
        starts_at_local at time zone 'America/Denver',
        (starts_at_local + interval '2 hours') at time zone 'America/Denver','upcoming',2
      from event_start;
    insert into public.event_time_slots(id,event_id,starts_at,ends_at,capacity)
      select ${slotId},id,starts_at,ends_at,1 from public.events where id=${eventId};
  `);

  try {
    const firstRegistration = startSql(`
      begin;
      select set_config('request.jwt.claim.sub','${managerId}',true);
      select id from public.events where id=${eventId} for update;
      \\echo TIME_SLOT_EVENT_LOCKED
      select pg_catalog.pg_sleep(1.5);
      select public.change_event_time_slot_signup(${eventId},${firstOfficerId},array[${slotId}]::bigint[],'join_selected');
      commit;
    `);
    await firstRegistration.waitFor("TIME_SLOT_EVENT_LOCKED");
    const competingRegistrationStartedAt = Date.now();
    const secondRegistration = startSql(`
      begin;
      select set_config('request.jwt.claim.sub','${managerId}',true);
      select public.change_event_time_slot_signup(${eventId},${secondOfficerId},array[${slotId}]::bigint[],'join_selected');
      commit;
    `);
    const [firstResult, secondResult] = await Promise.all([
      firstRegistration.closed,
      secondRegistration.closed,
    ]);

    expect(firstResult.code).toBe(0);
    expect(secondResult.code).not.toBe(0);
    expect(secondResult.errors).toContain("A selected Time Slot is full");
    expect(Date.now() - competingRegistrationStartedAt).toBeGreaterThan(500);
    expect(
      runSql(
        `select count(*) from public.event_time_slot_officers where event_id=${eventId};`,
      ).trim(),
    ).toBe("1");
    expect(
      runSql(
        `select count(*) from public.event_officers where event_id=${eventId};`,
      ).trim(),
    ).toBe("1");
  } finally {
    runSql(`
      delete from public.audit_logs where entity_id='${eventId}' or actor_officer_id in (${firstOfficerId},${secondOfficerId},${managerOfficerId});
      delete from public.point_transactions where event_id=${eventId};
      delete from public.event_officers where event_id=${eventId};
      delete from public.event_time_slots where event_id=${eventId};
      delete from public.events where id=${eventId};
      delete from public.officers where id in (${firstOfficerId},${secondOfficerId},${managerOfficerId});
      delete from auth.users where id='${managerId}';
    `);
  }
}, 30_000);

it("serializes concurrent historical Time Slot corrections for one signup", async () => {
  const eventId = -981750;
  const firstSlotId = -981751;
  const secondSlotId = -981752;
  const managerId = "00000000-0000-4000-8000-000000009750";
  const managerOfficerId = -981753;
  const targetOfficerId = -981754;
  const originalAwardId = -981755;

  runSql(`
    delete from public.audit_logs where entity_id='${eventId}' or actor_officer_id=${managerOfficerId};
    delete from public.point_transactions where event_id=${eventId};
    delete from public.event_time_slot_officers where event_id=${eventId};
    delete from public.event_officers where event_id=${eventId};
    delete from public.event_time_slots where event_id=${eventId};
    delete from public.events where id=${eventId};
    delete from public.officers where id in (${managerOfficerId},${targetOfficerId});
    delete from auth.users where id='${managerId}';
    insert into auth.users(id,email) values ('${managerId}','historical-slot-race@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values (${managerOfficerId},'Historical slot race manager','historical-slot-race@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${managerId}');
    insert into public.officers(id,name,utep_email,position_id,status)
      values (${targetOfficerId},'Historical slot race target','historical-slot-target@example.test',
        (select id from public.positions where name='Officer'),'active');
    insert into public.events(id,name,description,location,event_type_id,event_date,starts_at,ends_at,status,
      participation_points_per_hour_at_end,checkin_token)
      values (${eventId},'Historical slot race','Synthetic','TBA',
        (select id from public.event_types where name='Meeting'),'2020-01-01',
        '2020-01-01 09:00-07','2020-01-01 11:00-07','past',1,null);
    insert into public.event_officers(event_id,officer_id) values (${eventId},${targetOfficerId});
    insert into public.event_time_slots(id,event_id,starts_at,ends_at) values
      (${firstSlotId},${eventId},'2020-01-01 09:00-07','2020-01-01 10:00-07'),
      (${secondSlotId},${eventId},'2020-01-01 10:00-07','2020-01-01 11:00-07');
    insert into public.event_time_slot_officers(event_id,slot_id,officer_id)
      values (${eventId},${firstSlotId},${targetOfficerId});
    insert into public.point_transactions(id,officer_id,event_id,event_time_slot_id,points,reason,award_type)
      values (${originalAwardId},${targetOfficerId},${eventId},${firstSlotId},1,
        'Event time slot participation','participation');
  `);

  try {
    const firstCorrection = startSql(`
      begin;
      select set_config('request.jwt.claim.sub','${managerId}',true);
      select id from public.events where id=${eventId} for update;
      \\echo HISTORICAL_SLOT_EVENT_LOCKED
      select pg_catalog.pg_sleep(1.5);
      select public.correct_historical_event_time_slots(${eventId},${targetOfficerId},array[${secondSlotId}]::bigint[]);
      commit;
    `);
    await firstCorrection.waitFor("HISTORICAL_SLOT_EVENT_LOCKED");
    const competingCorrectionStartedAt = Date.now();
    const secondCorrection = startSql(`
      begin;
      select set_config('request.jwt.claim.sub','${managerId}',true);
      select public.correct_historical_event_time_slots(${eventId},${targetOfficerId},array[${firstSlotId}]::bigint[]);
      commit;
    `);
    const [firstResult, secondResult] = await Promise.all([
      firstCorrection.closed,
      secondCorrection.closed,
    ]);

    expect(firstResult.code).toBe(0);
    expect(secondResult.code).toBe(0);
    expect(Date.now() - competingCorrectionStartedAt).toBeGreaterThan(500);
    expect(
      runSql(
        `select array_agg(slot_id order by slot_id) from public.event_time_slot_officers where event_id=${eventId} and officer_id=${targetOfficerId};`,
      ).trim(),
    ).toBe(`{${firstSlotId}}`);
    expect(
      runSql(
        `select removed_at is null from public.point_transactions where id=${originalAwardId};`,
      ).trim(),
    ).toBe("t");
    expect(
      runSql(
        `select count(*) from public.point_transactions where event_id=${eventId} and officer_id=${targetOfficerId} and award_type='participation' and removed_at is null;`,
      ).trim(),
    ).toBe("1");
    expect(
      runSql(
        `select count(*) from public.event_officers where event_id=${eventId} and officer_id=${targetOfficerId} and removed_at is null;`,
      ).trim(),
    ).toBe("1");
  } finally {
    runSql(`
      delete from public.audit_logs where entity_id='${eventId}' or actor_officer_id=${managerOfficerId};
      delete from public.point_transactions where event_id=${eventId};
      delete from public.event_time_slot_officers where event_id=${eventId};
      delete from public.event_officers where event_id=${eventId};
      delete from public.event_time_slots where event_id=${eventId};
      delete from public.events where id=${eventId};
      delete from public.officers where id in (${managerOfficerId},${targetOfficerId});
      delete from auth.users where id='${managerId}';
    `);
  }
}, 30_000);

it("preserves independent manual credit during concurrent processing and intentional manual submissions", async () => {
  const id = -327900;
  const admin = "00000000-0000-4000-8000-000000327900";
  runSql(`
    insert into auth.users(id,email) values('${admin}','manual-concurrency@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values(${id},'Manual concurrency Admin','manual-concurrency@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${admin}');
    insert into public.events(id,name,description,location,event_type_id,starts_at,ends_at,checkin_token)
      values(${id},'Manual concurrency','Synthetic','TBA',
        (select id from public.event_types where name='Meeting'),'2020-01-01 09:00-07','2020-01-01 11:00-07',null);
    insert into public.event_officers(event_id,officer_id) values(${id},${id});
  `);
  try {
    const processing = startSql(`
      begin;
      select private.process_finished_events();
      \\echo AUTOMATIC_PROCESSED
      select pg_catalog.pg_sleep(1.5);
      commit;
    `);
    await processing.waitFor("AUTOMATIC_PROCESSED");
    const manual = startSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.add_manual_transaction(${id},3,'Concurrent addition','manual',${id});
      commit;
    `);
    expect(runSql("select private.process_finished_events();").trim()).toBe(
      "0",
    );
    const outcomes = await Promise.all([processing.closed, manual.closed]);
    for (const outcome of outcomes)
      expect(outcome.code, outcome.errors).toBe(0);

    const first = startSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.add_manual_transaction(${id},-1,'Intentional first deduction','manual',${id});
      \\echo MANUAL_INSERTED
      select pg_catalog.pg_sleep(1.5);
      commit;
    `);
    await first.waitFor("MANUAL_INSERTED");
    const second = startSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.add_manual_transaction(${id},-1,'Intentional second deduction','manual',${id});
      commit;
    `);
    for (const outcome of await Promise.all([first.closed, second.closed]))
      expect(outcome.code, outcome.errors).toBe(0);
    runSql(`
      begin;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.bulk_add_event_officers(${id},array[${id}]::bigint[]);
      select public.bulk_add_event_officers(${id},array[${id}]::bigint[]);
      commit;
    `);
    expect(
      runSql(
        `select count(*) from public.point_transactions where event_id=${id} and award_type='participation';`,
      ).trim(),
    ).toBe("1");
    expect(
      runSql(
        `select count(*) from public.point_transactions where event_id=${id} and award_type='manual';`,
      ).trim(),
    ).toBe("3");
    expect(
      runSql(
        `select sum(points) from public.point_transactions where event_id=${id} and award_type='manual';`,
      ).trim(),
    ).toBe("1");
    expect(
      runSql(
        `select count(*) from public.audit_logs where action='points.participation_created' and details->>'event_id'='${id}';`,
      ).trim(),
    ).toBe("1");
    expect(
      runSql(
        `select count(*) from public.audit_logs where action='points.manual_created' and actor_officer_id=${id};`,
      ).trim(),
    ).toBe("3");
  } finally {
    runSql(`
      delete from public.audit_logs where actor_officer_id=${id} or details->>'event_id'='${id}';
      delete from public.point_transactions where event_id=${id};
      delete from public.event_officers where event_id=${id};
      delete from public.events where id=${id};
      delete from public.officers where id=${id};
      delete from auth.users where id='${admin}';
    `);
  }
}, 30_000);

it("serializes schedule corrections with processing and retries without duplicate participation", async () => {
  const id = -982328;
  const actor = "00000000-0000-4000-8000-000009823280";
  runSql(`
    insert into auth.users(id,email) values('${actor}','schedule-concurrency@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values(${id},'Schedule concurrency','schedule-concurrency@example.test',
      (select id from public.positions where code='officer'),'active','admin','${actor}');
    insert into public.events(id,name,description,location,event_type_id,starts_at,ends_at,checkin_token)
      values(${id},'Schedule concurrency','Synthetic','Campus',
      (select id from public.event_types where name='Meeting'),'2020-01-01 09:00-07','2020-01-01 11:00-07',null);
    insert into public.event_officers(event_id,officer_id) values(${id},${id});
  `);
  try {
    const processing = startSql(`begin;
      select * from public.events where id=${id} for update;
      select 'schedule-event-locked';
      select pg_sleep(0.4);
      select private.process_finished_events();
      commit;`);
    await processing.waitFor("schedule-event-locked");
    const correcting = startSql(`begin;
      select set_config('request.jwt.claim.sub','${actor}',true);
      set local role authenticated;
      select public.save_event_with_links('Schedule concurrency','Corrected',(select id from public.event_types where name='Meeting'),
        'Campus','2099-01-01','2099-01-01 09:00-07','2099-01-01 11:00-07','{}'::bigint[],${id});
      commit;`);
    const [processor, correction] = await Promise.all([
      processing.closed,
      correcting.closed,
    ]);
    expect(processor.code, processor.errors).toBe(0);
    expect(correction.code, correction.errors).toBe(0);
    expect(
      runSql(
        `select count(*) from public.point_transactions where event_id=${id} and removed_at is null;`,
      ).trim(),
    ).toBe("0");
    expect(
      runSql(
        `select count(*) from public.event_officers where event_id=${id};`,
      ).trim(),
    ).toBe("1");
    runSql(`begin;
      select set_config('request.jwt.claim.sub','${actor}',true);
      set local role authenticated;
      select public.save_event_with_links('Schedule concurrency','Corrected',
        (select id from public.event_types where name='Meeting'),'Campus','2021-01-01',
        '2021-01-01 09:00-07','2021-01-01 10:30-07','{}'::bigint[],${id});
      commit;`);
    const retries = await Promise.all([
      startSql("select private.process_finished_events();").closed,
      startSql("select private.process_finished_events();").closed,
    ]);
    for (const retry of retries) expect(retry.code, retry.errors).toBe(0);
    expect(
      runSql(
        `select count(*),sum(points)::numeric(10,2) from public.point_transactions where event_id=${id} and removed_at is null;`,
      ).trim(),
    ).toBe("1|3.00");
    expect(
      runSql(
        `select count(*) from public.point_transactions where event_id=${id};`,
      ).trim(),
    ).toBe("1");
  } finally {
    runSql(`delete from public.audit_logs where entity_id='${id}' or details->>'event_id'='${id}';
      delete from public.point_transactions where event_id=${id};
      delete from public.event_officers where event_id=${id};
      delete from public.events where id=${id};
      delete from public.officers where id=${id};
      delete from auth.users where id='${actor}';`);
  }
});

it("serializes Warning corrections with complete before/after audit history", async () => {
  const id = -335900;
  const admin = "00000000-0000-4000-8000-000000335900";
  runSql(`
    insert into auth.users(id,email) values('${admin}','warning-concurrency@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values(${id},'Warning concurrency Admin','warning-concurrency@example.test',
        (select id from public.positions where code='officer'),'active','admin','${admin}');
    insert into public.officer_warnings(id,officer_id,reason,status)
      values(${id},${id},'Original historical reason','pending');
  `);
  try {
    const first = startSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.update_warning(${id},'First correction');
      \\echo WARNING_CORRECTED
      select pg_catalog.pg_sleep(1);
      commit;
    `);
    await first.waitFor("WARNING_CORRECTED");
    const second = startSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.update_warning(${id},'Second correction');
      commit;
    `);
    for (const outcome of await Promise.all([first.closed, second.closed]))
      expect(outcome.code, outcome.errors).toBe(0);
    runSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.update_warning(${id},'Second correction');
      commit;
    `);
    expect(
      runSql(
        `select reason || ':' || status from public.officer_warnings where id=${id};`,
      ).trim(),
    ).toBe("Second correction:pending");
    expect(
      runSql(
        `select string_agg((details->'before'->>'reason')||' -> '||(details->'after'->>'reason'),';' order by id) from public.audit_logs where entity_type='warning' and entity_id='${id}' and action='warning.updated' and actor_officer_id=${id};`,
      ).trim(),
    ).toBe(
      "Original historical reason -> First correction;First correction -> Second correction",
    );
  } finally {
    runSql(`
      delete from public.audit_logs where actor_officer_id=${id};
      delete from public.officer_warnings where id=${id};
      delete from public.officers where id=${id};
      delete from auth.users where id='${admin}';
    `);
  }
}, 30_000);

it("serializes historical Task corrections with processor retries without duplicate awards", async () => {
  const id = -331900;
  const admin = "00000000-0000-4000-8000-000000331900";
  runSql(`
    insert into auth.users(id,email) values('${admin}','task-concurrency@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values(${id},'Task concurrency Admin','task-concurrency@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${admin}');
    insert into public.tasks(id,title,description,task_type,branch_id,due_date,points,created_by)
      values(${id},'Concurrent Task','Synthetic','Flyer',
        (select id from public.branches where name='intro'),
        (statement_timestamp() at time zone 'America/Denver')::date-1,5,${id});
    insert into public.task_officer_assignments(task_id,officer_id,assigned_by,completed_at)
      values(${id},${id},${id},now());
  `);
  try {
    const processing = startSql(`
      begin;
      select private.process_due_tasks();
      \\echo TASK_PROCESSED
      select pg_catalog.pg_sleep(1.5);
      commit;
    `);
    await processing.waitFor("TASK_PROCESSED");
    const correction = startSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.update_task_details(${id},'Concurrent Task','Synthetic','Flyer',
        (select id from public.branches where name='intro'),
        (statement_timestamp() at time zone 'America/Denver')::date-1,9);
      commit;
    `);
    expect(runSql("select private.process_due_tasks();").trim()).toBe("0");
    for (const outcome of await Promise.all([
      processing.closed,
      correction.closed,
    ]))
      expect(outcome.code, outcome.errors).toBe(0);
    runSql(
      "select private.process_due_tasks(); select private.process_due_tasks();",
    );
    expect(
      runSql(`select count(*)||':'||sum(points) from public.point_transactions
      where task_id=${id} and award_type='task' and removed_at is null;`).trim(),
    ).toBe("1:9");
    expect(
      runSql(`select count(*) from public.audit_logs where action='points.task_created'
      and details->>'task_id'='${id}';`).trim(),
    ).toBe("1");
    const future = startSql(`
      begin;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.update_task_details(${id},'Concurrent Task','Synthetic','Flyer',
        (select id from public.branches where name='intro'),
        (statement_timestamp() at time zone 'America/Denver')::date+1,9);
      \\echo TASK_CORRECTED_FUTURE
      select pg_catalog.pg_sleep(1.5);
      commit;
    `);
    await future.waitFor("TASK_CORRECTED_FUTURE");
    expect(runSql("select private.process_due_tasks();").trim()).toBe("0");
    expect((await future.closed).code).toBe(0);
    runSql("select private.process_due_tasks();");
    expect(
      runSql(`select count(*) from public.point_transactions where task_id=${id}
      and removed_at is null;`).trim(),
    ).toBe("0");
    expect(
      runSql(
        `select count(*) from public.point_transactions where task_id=${id};`,
      ).trim(),
    ).toBe("1");
  } finally {
    runSql(`
      delete from public.audit_logs where actor_officer_id=${id} or details->>'task_id'='${id}';
      delete from public.point_transactions where task_id=${id};
      delete from public.task_officer_assignments where task_id=${id};
      delete from public.tasks where id=${id};
      delete from public.officers where id=${id};
      delete from auth.users where id='${admin}';
    `);
  }
}, 30_000);

it("serializes concurrent Task delete and restore without duplicate awards or audits", async () => {
  const id = -332900;
  const admin = "00000000-0000-4000-8000-000000332900";
  runSql(`
    insert into auth.users(id,email) values('${admin}','task-delete-concurrency@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values(${id},'Task delete concurrency Admin','task-delete-concurrency@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${admin}');
    insert into public.tasks(id,title,description,task_type,branch_id,due_date,points,created_by)
      values(${id},'Concurrent delete and restore','Synthetic','Flyer',
        (select id from public.branches where name='intro'),
        (statement_timestamp() at time zone 'America/Denver')::date-1,5,${id});
    insert into public.task_officer_assignments(task_id,officer_id,assigned_by,completed_at)
      values(${id},${id},${id},statement_timestamp()-interval '2 days');
    insert into public.point_transactions(officer_id,task_id,points,reason,award_type,created_by)
      values(${id},${id},5,'Task completion: Concurrent delete and restore','task','${admin}');
  `);
  try {
    const deletion = startSql(`
      begin;
      select id from public.tasks where id=${id} for update;
      \\echo TASK_DELETE_LOCKED
      select pg_catalog.pg_sleep(1.5);
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.remove_task(${id});
      commit;
    `);
    await deletion.waitFor("TASK_DELETE_LOCKED");
    const restoreStartedAt = Date.now();
    const restoration = startSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${admin}',true);
      select public.restore_task(${id});
      commit;
    `);
    const [deleteResult, restoreResult] = await Promise.all([
      deletion.closed,
      restoration.closed,
    ]);

    expect(deleteResult.code, deleteResult.errors).toBe(0);
    expect(restoreResult.code, restoreResult.errors).toBe(0);
    expect(Date.now() - restoreStartedAt).toBeGreaterThan(500);
    expect(
      runSql(
        `select removed_at is null from public.tasks where id=${id};`,
      ).trim(),
    ).toBe("t");
    expect(
      runSql(`select count(*)||':'||sum(points) from public.point_transactions
        where task_id=${id} and award_type='task' and removed_at is null;`).trim(),
    ).toBe("1:5");
    expect(
      runSql(`select count(*) from public.audit_logs where action='task.deleted'
        and entity_id='${id}';`).trim(),
    ).toBe("1");
    expect(
      runSql(`select count(*) from public.audit_logs where action='task.restored'
        and entity_id='${id}';`).trim(),
    ).toBe("1");
  } finally {
    runSql(`
      delete from public.audit_logs where actor_officer_id=${id} or entity_id='${id}'
        or details->>'task_id'='${id}';
      delete from public.point_transactions where task_id=${id};
      delete from public.task_officer_assignments where task_id=${id};
      delete from public.tasks where id=${id};
      delete from public.officers where id=${id};
      delete from auth.users where id='${admin}';
    `);
  }
}, 30_000);

it("serializes concurrent recurring lifecycle requests using the series revision", async () => {
  const id = -333290;
  const actor = "00000000-0000-4000-8000-000000333290";
  const firstRequest = "00000000-0000-4000-8000-000000333291";
  const secondRequest = "00000000-0000-4000-8000-000000333292";
  const restoreRequest = "00000000-0000-4000-8000-000000333293";
  runSql(`
    insert into auth.users(id,email) values('${actor}','recurring-lifecycle-concurrency@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values(${id},'Recurring lifecycle Admin','recurring-lifecycle-concurrency@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${actor}');
    insert into public.event_series(id,request_key,recurrence_rule,created_by,starts_on,ends_on)
      values(${id},'${firstRequest}','RRULE:FREQ=DAILY;INTERVAL=1;COUNT=2',${id},
        current_date-2,current_date-1);
    insert into public.events(id,name,description,location,event_type_id,event_date,starts_at,ends_at,status,
      recurrence_series_id,recurrence_key)
      select ${id}-n,'Concurrent recurring lifecycle','Synthetic','Campus',
        (select id from public.event_types where name='Meeting'),current_date-2+n,
        ((current_date-2+n)+time '10:00') at time zone 'America/Denver',
        ((current_date-2+n)+time '11:00') at time zone 'America/Denver','past',${id},current_date-2+n
      from generate_series(0,1) n;
  `);
  try {
    const firstMutation = startSql(`
      begin;
      select id from public.event_series where id=${id} for update;
      \\echo RECURRING_LIFECYCLE_LOCKED
      select pg_catalog.pg_sleep(1.5);
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${actor}',true);
      select public.mutate_recurring_event_lifecycle(${id},'following','delete','${firstRequest}',${id},0);
      commit;
    `);
    await firstMutation.waitFor("RECURRING_LIFECYCLE_LOCKED");
    const staleMutation = startSql(`
      begin;
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${actor}',true);
      select public.mutate_recurring_event_lifecycle(${id},'series','delete','${secondRequest}',${id},0);
      commit;
    `);
    const [firstResult, staleResult] = await Promise.all([
      firstMutation.closed,
      staleMutation.closed,
    ]);
    expect(firstResult.code, firstResult.errors).toBe(0);
    expect(staleResult.code).not.toBe(0);
    expect(staleResult.errors).toContain(
      "Series changed; reload and try again",
    );
    expect(
      runSql(
        `select count(*) from public.events where recurrence_series_id=${id} and deleted_at is not null;`,
      ).trim(),
    ).toBe("2");
    expect(
      runSql(`select revision from public.event_series where id=${id};`).trim(),
    ).toBe("1");
    expect(
      runSql(`set role authenticated; select set_config('request.jwt.claim.sub','${actor}',false);
        select public.mutate_recurring_event_lifecycle(${id},'series','restore','${restoreRequest}',${id},1);`),
    ).toContain("{-333290,-333291}");
    expect(
      runSql(
        `select count(*) from public.events where recurrence_series_id=${id} and deleted_at is null;`,
      ).trim(),
    ).toBe("2");
  } finally {
    runSql(`
      delete from private.recurrence_lifecycle_occurrences
        where delete_request_key in ('${firstRequest}','${restoreRequest}');
      delete from private.recurrence_lifecycle_mutations
        where request_key in ('${firstRequest}','${restoreRequest}');
      delete from private.recurrence_mutations
        where request_key in ('${firstRequest}','${secondRequest}','${restoreRequest}');
      delete from public.audit_logs where entity_id in ('${id}','${id - 1}')
        or details->>'event_id' in ('${id}','${id - 1}');
      delete from public.point_transactions where event_id in (${id},${id - 1});
      delete from public.events where recurrence_series_id=${id};
      delete from public.event_series where id=${id};
      delete from public.officers where id=${id};
      delete from auth.users where id='${actor}';
    `);
  }
}, 30_000);

it("locks recurring reminder settings in the same order as Event edits", async () => {
  const seriesId = -333300;
  const actor = "00000000-0000-4000-8000-000000333300";
  const requestKey = "00000000-0000-4000-8000-000000333301";
  const applicationName = "cappy-403-settings-lock-order";
  runSql(`
    insert into auth.users(id,email) values('${actor}','settings-lock-order@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
      values(${seriesId},'Settings lock-order Admin','settings-lock-order@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${actor}');
    insert into public.event_series(id,request_key,recurrence_rule,created_by,starts_on,ends_on)
      values(${seriesId},'${requestKey}','RRULE:FREQ=DAILY;INTERVAL=1;COUNT=2',${seriesId},
        current_date+2,current_date+3);
    insert into public.events(id,name,description,location,event_type_id,event_date,starts_at,ends_at,status,
      recurrence_series_id,recurrence_key)
      select ${seriesId}-n,'Settings lock-order Event','Synthetic','Campus',
        (select id from public.event_types where name='Meeting'),current_date+2+n,
        (((current_date+2+n)+time '10:00') at time zone 'America/Denver'),
        (((current_date+2+n)+time '11:00') at time zone 'America/Denver'),'upcoming',${seriesId},current_date+2+n
      from generate_series(0,1) n;
  `);
  try {
    const seriesEdit = startSql(`
      begin;
      select id from public.event_series where id=${seriesId} for update;
      \\echo SETTINGS_SERIES_LOCKED
      select pg_catalog.pg_sleep(3);
      update public.events set name='Concurrent Settings Event' where id=${seriesId};
      commit;
    `);
    await seriesEdit.waitFor("SETTINGS_SERIES_LOCKED");
    const settingsEdit = startSql(`
      begin;
      select set_config('application_name','${applicationName}',true);
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${actor}',true);
      select public.set_event_notification_settings(${seriesId},false,'{}','{}','{120}',
        'series',${seriesId},0);
      commit;
    `);
    const waitDeadline = Date.now() + 15_000;
    let blockedOnSeries = false;
    while (!blockedOnSeries && Date.now() < waitDeadline) {
      blockedOnSeries =
        runSql(`select count(*) from pg_catalog.pg_stat_activity
          where application_name='${applicationName}' and wait_event_type='Lock';`).trim() ===
        "1";
      if (!blockedOnSeries)
        await new Promise((resolve) => setTimeout(resolve, 40));
    }
    expect(blockedOnSeries).toBe(true);
    const [seriesResult, settingsResult] = await Promise.all([
      seriesEdit.closed,
      settingsEdit.closed,
    ]);
    expect(seriesResult.code, seriesResult.errors).toBe(0);
    expect(settingsResult.code, settingsResult.errors).toBe(0);
    expect(
      runSql(`select count(*) from public.event_reminder_offsets
        where event_id in (${seriesId},${seriesId - 1}) and minutes_before=120;`).trim(),
    ).toBe("2");
  } finally {
    runSql(`
      delete from public.notifications where entity_type='event'
        and entity_id in (${seriesId},${seriesId - 1});
      delete from public.audit_logs where entity_id in ('${seriesId}','${seriesId - 1}')
        or details->>'event_id' in ('${seriesId}','${seriesId - 1}');
      delete from public.events where recurrence_series_id=${seriesId};
      delete from public.event_series where id=${seriesId};
      delete from public.officers where id=${seriesId};
      delete from auth.users where id='${actor}';
    `);
  }
}, 30_000);

it("serializes concurrent Warning creation at the three-warning threshold", async () => {
  const officerId = -333400;
  const leadId = -333401;
  const firstAdminId = -333402;
  const secondAdminId = -333403;
  const firstActor = "00000000-0000-4000-8000-000000333402";
  const secondActor = "00000000-0000-4000-8000-000000333403";
  const applicationName = "cappy-403-warning-threshold";
  runSql(`
    insert into auth.users(id,email) values
      ('${firstActor}','warning-threshold-admin-a@example.test'),
      ('${secondActor}','warning-threshold-admin-b@example.test');
    insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id)
    values
      (${officerId},'Warning threshold Officer','warning-threshold-target@example.test',
        (select id from public.positions where name='Officer'),'active','officer',null),
      (${leadId},'Warning threshold Lead','warning-threshold-lead@example.test',
        (select id from public.positions where name='Lead'),'active','officer',null),
      (${firstAdminId},'Warning threshold Admin A','warning-threshold-admin-a@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${firstActor}'),
      (${secondAdminId},'Warning threshold Admin B','warning-threshold-admin-b@example.test',
        (select id from public.positions where name='Officer'),'active','admin','${secondActor}');
    insert into public.officer_warnings(officer_id,reason,status) values
      (${officerId},'Existing warning one','approved'),
      (${officerId},'Existing warning two','approved');
  `);
  try {
    const firstCreation = startSql(`
      begin;
      select set_config('application_name','${applicationName}-a',true);
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${firstActor}',true);
      select public.create_warning(${officerId},'Concurrent warning A');
      \\echo WARNING_CREATED_A
      select pg_catalog.pg_sleep(2);
      commit;
    `);
    await firstCreation.waitFor("WARNING_CREATED_A");
    const secondCreation = startSql(`
      begin;
      select set_config('application_name','${applicationName}-b',true);
      set local role authenticated;
      select set_config('request.jwt.claim.sub','${secondActor}',true);
      select public.create_warning(${officerId},'Concurrent warning B');
      commit;
    `);
    const waitDeadline = Date.now() + 15_000;
    let waitingForThresholdLock = false;
    while (!waitingForThresholdLock && Date.now() < waitDeadline) {
      waitingForThresholdLock =
        runSql(`select count(*) from pg_catalog.pg_stat_activity
          where application_name='${applicationName}-b' and wait_event_type='Lock';`).trim() ===
        "1";
      if (!waitingForThresholdLock)
        await new Promise((resolve) => setTimeout(resolve, 40));
    }
    expect(waitingForThresholdLock).toBe(true);
    const [firstResult, secondResult] = await Promise.all([
      firstCreation.closed,
      secondCreation.closed,
    ]);
    expect(firstResult.code, firstResult.errors).toBe(0);
    expect(secondResult.code).not.toBe(0);
    expect(secondResult.errors).toContain(
      "Officer already has 3 active Warnings",
    );
    expect(
      runSql(`select count(*) from public.notifications
        where kind='warning.threshold' and recipient_officer_id=${leadId}
          and href='/officers/${officerId}';`).trim(),
    ).toBe("1");
  } finally {
    runSql(`
      delete from public.officer_warnings where officer_id=${officerId};
      delete from public.notifications where href='/officers/${officerId}';
      delete from public.audit_logs where details->>'officer_id'='${officerId}';
      delete from public.officers where id in (${officerId},${leadId},${firstAdminId},${secondAdminId});
      delete from auth.users where id in ('${firstActor}','${secondActor}');
    `);
  }
}, 30_000);

it.each([
  {
    label: "a UTEP email correction while the personal email is empty",
    officerId: -443101,
    authUserId: "00000000-0000-4000-8000-000000443101",
    claimedEmail: "claim-race-utep@example.test",
    officerEmails: { utep: "claim-race-utep@example.test", personal: null },
    correction: `utep_email='claim-race-utep-corrected@example.test'`,
    linked: false,
  },
  {
    label: "a personal email correction while the UTEP email is empty",
    officerId: -443102,
    authUserId: "00000000-0000-4000-8000-000000443102",
    claimedEmail: "claim-race-personal@example.test",
    officerEmails: { utep: null, personal: "claim-race-personal@example.test" },
    correction: `personal_email='claim-race-personal-corrected@example.test'`,
    linked: false,
  },
  {
    label: "an unrelated Officer edit that keeps the matching email",
    officerId: -443103,
    authUserId: "00000000-0000-4000-8000-000000443103",
    claimedEmail: "claim-race-unchanged@example.test",
    officerEmails: {
      utep: "claim-race-unchanged@example.test",
      personal: null,
    },
    correction: `name='Claim race renamed'`,
    linked: true,
  },
])(
  "rechecks a waiting first identity claim after $label",
  async ({
    officerId,
    authUserId,
    claimedEmail,
    officerEmails,
    correction,
    linked,
  }) => {
    const sqlEmail = (email: string | null) =>
      email === null ? "null" : `'${email}'`;
    const cleanup = `
      delete from public.audit_logs where entity_type='officer' and entity_id='${officerId}';
      delete from public.officers where id=${officerId};
      delete from auth.users where id='${authUserId}';
    `;
    runSql(`
      ${cleanup}
      insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
        values ('${authUserId}','${claimedEmail}',now(),'{"provider":"google"}'::jsonb);
      insert into public.officers(id,name,position_id,utep_email,personal_email,status)
        values (${officerId},'Claim race Officer',
          (select id from public.positions where name='Officer'),
          ${sqlEmail(officerEmails.utep)},${sqlEmail(officerEmails.personal)},'active');
    `);

    try {
      // The Admin edit holds the Officer row lock without committing. The
      // claimant still sees the previously committed matching email.
      const applicationSuffix = `${process.pid}_${Date.now()}`;
      const adminApplication = `claim_race_admin_${applicationSuffix}`;
      const claimApplication = `claim_race_claim_${applicationSuffix}`;
      const adminEdit = startSql(
        `
        set application_name='${adminApplication}';
        begin;
        update public.officers set ${correction} where id=${officerId};
        \\echo CLAIM_RACE_EDIT_LOCKED
      `,
        true,
      );
      await adminEdit.waitFor("CLAIM_RACE_EDIT_LOCKED");
      const claim = startSql(`
        set application_name='${claimApplication}';
        begin;
        select set_config('request.jwt.claim.sub','${authUserId}',true);
        set local role authenticated;
        \\echo CLAIM_RESULT_START
        select coalesce(public.claim_current_officer_identity()::text,'none');
        commit;
      `);
      const adminPid = runSql(`
        select pid from pg_catalog.pg_stat_activity
        where application_name='${adminApplication}';
      `).trim();
      const deadline = Date.now() + 5_000;
      let observedBlock = false;
      try {
        while (Date.now() < deadline) {
          const blocked = runSql(`
            select coalesce(
              ${adminPid} = any(pg_catalog.pg_blocking_pids(claim.pid)), false
            )
            from pg_catalog.pg_stat_activity as claim
            where claim.application_name='${claimApplication}';
          `).trim();
          if (blocked === "t") {
            observedBlock = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      } finally {
        adminEdit.write("commit;\n");
        adminEdit.end();
      }
      expect(observedBlock).toBe(true);
      const [adminResult, claimResult] = await Promise.all([
        adminEdit.closed,
        claim.closed,
      ]);
      expect(adminResult.code).toBe(0);
      expect(claimResult.code).toBe(0);
      expect(claimResult.output.split("CLAIM_RESULT_START")[1]).toContain(
        linked ? String(officerId) : "none",
      );
      expect(
        runSql(`
          select coalesce(auth_user_id::text,'unlinked')
          from public.officers where id=${officerId};
        `).trim(),
      ).toBe(linked ? authUserId : "unlinked");
      expect(
        runSql(`
          select count(*) from public.audit_logs
          where action='officer.auth_linked' and entity_id='${officerId}';
        `).trim(),
      ).toBe(linked ? "1" : "0");
    } finally {
      runSql(cleanup);
    }
  },
  30_000,
);

it("reconciles a deferred Event once when processors run concurrently", async () => {
  const eventId = -442901;
  const officerId = -442902;
  const cleanup = `
    delete from public.audit_logs where entity_type='point_transaction' and entity_id in
      (select id::text from public.point_transactions where event_id=${eventId});
    delete from public.audit_logs where entity_type='event' and entity_id='${eventId}';
    delete from private.event_participation_basis where transaction_id in
      (select id from public.point_transactions where event_id=${eventId});
    delete from public.point_transactions where event_id=${eventId};
    delete from public.event_officers where event_id=${eventId};
    delete from public.events where id=${eventId};
    delete from public.officers where id=${officerId};
  `;
  runSql(`
    ${cleanup}
    insert into public.officers(id,name,utep_email,position_id,status)
      values (${officerId},'Deferred concurrency Officer','deferred-concurrency@example.test',
        (select id from public.positions where name='Officer'),'active');
    insert into public.events(id,name,description,location,event_type_id,starts_at,ends_at,status,checkin_token)
      values (${eventId},'Deferred concurrency','Test event','TBA',
        (select id from public.event_types where name='Meeting'),
        '2020-05-01 09:00-06','2020-05-01 11:00-06','past',null);
    insert into public.event_officers(event_id,officer_id,participation_type)
      values (${eventId},${officerId},'volunteer');
    select private.process_finished_events();
    -- Move into the future (suspends the award), then let the corrected
    -- schedule end without another edit.
    update public.events set event_date='2099-05-01',
      starts_at='2099-05-01 09:00-06',ends_at='2099-05-01 12:00-06' where id=${eventId};
    alter table public.events disable trigger events_reconcile_participation_schedule;
    update public.events set event_date='2020-05-02',
      starts_at='2020-05-02 09:00-06',ends_at='2020-05-02 12:00-06' where id=${eventId};
    alter table public.events enable trigger events_reconcile_participation_schedule;
  `);

  try {
    expect(
      runSql(`
        select count(*) from public.point_transactions where event_id=${eventId}
          and removed_at is not null and participation_schedule_suspended;
      `).trim(),
    ).toBe("1");
    const firstProcessor = startSql(`
      begin;
      select private.process_finished_events();
      \\echo DEFERRED_PROCESSOR_HOLDING
      select pg_catalog.pg_sleep(1.5);
      commit;
    `);
    await firstProcessor.waitFor("DEFERRED_PROCESSOR_HOLDING");
    const secondProcessor = startSql(`
      begin;
      select private.process_finished_events();
      commit;
    `);
    const [firstResult, secondResult] = await Promise.all([
      firstProcessor.closed,
      secondProcessor.closed,
    ]);
    expect(firstResult.code).toBe(0);
    expect(secondResult.code).toBe(0);
    expect(
      runSql(`
        select count(*)||':'||coalesce(sum(points),0)::numeric(10,2)
        from public.point_transactions where event_id=${eventId}
          and award_type='participation' and removed_at is null;
      `).trim(),
    ).toBe("1:6.00");
    expect(
      runSql(`
        select count(*) from public.point_transactions where event_id=${eventId}
          and award_type='participation';
      `).trim(),
    ).toBe("1");
    expect(
      runSql(`
        select details->>'awards_created' from public.audit_logs
        where action='event.participation_processed' and entity_id='${eventId}'
        order by id desc limit 1;
      `).trim(),
    ).toBe("0");
    expect(
      runSql(`
        select count(*) from public.audit_logs
        where action='points.participation_reconciled' and entity_id in
          (select id::text from public.point_transactions where event_id=${eventId});
      `).trim(),
    ).toBe("1");
  } finally {
    runSql(cleanup);
  }
}, 30_000);

it("serializes Officer confirmation behind an uncommitted manager absence correction", async () => {
  const eventId = -502901;
  const officerId = -502902;
  const adminId = -502903;
  const officerAuth = "00000000-0000-4000-8000-000000502902";
  const adminAuth = "00000000-0000-4000-8000-000000502903";
  const session = `attendance_${process.pid}_${Date.now()}`;
  const cleanup = `
    delete from public.audit_logs where actor_officer_id in (${adminId},${officerId})
      or (entity_type='event' and entity_id='${eventId}')
      or (entity_type='point_transaction' and entity_id in
        (select id::text from public.point_transactions where event_id=${eventId}));
    delete from private.event_participation_basis where transaction_id in
      (select id from public.point_transactions where event_id=${eventId});
    delete from public.point_transactions where event_id=${eventId};
    delete from public.event_officers where event_id=${eventId};
    delete from public.events where id=${eventId};
    delete from public.officers where id in (${adminId},${officerId});
    delete from auth.users where id in ('${adminAuth}','${officerAuth}');
  `;

  try {
    runSql(`
      begin;
      ${cleanup}
      insert into auth.users(id,email) values
        ('${adminAuth}','attendance-race-admin@example.test'),
        ('${officerAuth}','attendance-race-officer@example.test');
      insert into public.officers(id,name,utep_email,position_id,status,application_role,auth_user_id) values
        (${adminId},'Attendance race Admin','attendance-race-admin@example.test',
          (select id from public.positions where code='officer'),'active','admin','${adminAuth}'),
        (${officerId},'Attendance race Officer','attendance-race-officer@example.test',
          (select id from public.positions where code='officer'),'active','officer','${officerAuth}');
      insert into public.events(id,name,description,location,event_type_id,event_date,starts_at,ends_at,status)
        values (${eventId},'Attendance race','Test event','TBA',
          (select id from public.event_types where name='Meeting'),
          '2020-05-01','2020-05-01 09:00-06','2020-05-01 11:00-06','past');
      insert into public.event_officers(event_id,officer_id,participation_type)
        values (${eventId},${officerId},'volunteer');
      commit;
    `);

    const manager = startSql(
      `
      begin;
      set local application_name='${session}_manager';
      select set_config('request.jwt.claim.sub','${adminAuth}',true);
      set local role authenticated;
      select public.set_event_attendance(${eventId},${officerId},false,null);
      \\echo ABSENCE_LOCKED
    `,
      true,
    );
    await manager.waitFor("ABSENCE_LOCKED");
    const officer = startSql(`
      begin;
      set local application_name='${session}_officer';
      set local lock_timeout='10s';
      select set_config('request.jwt.claim.sub','${officerAuth}',true);
      set local role authenticated;
      select public.confirm_event_attendance(${eventId},'{}'::bigint[]);
      commit;
    `);

    // Require real contention before committing the correction.
    let blocked = false;
    try {
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        blocked =
          runSql(`
          select m.pid = any(pg_blocking_pids(o.pid))
          from pg_stat_activity m cross join pg_stat_activity o
          where m.application_name='${session}_manager' and o.application_name='${session}_officer';
        `).trim() === "t";
        if (blocked) break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      // The processor must skip the locked Event while confirmation waits.
      runSql(
        "set lock_timeout='2s'; select private.process_finished_events();",
      );
    } finally {
      manager.write("commit;\n");
      manager.end();
    }
    for (const result of await Promise.all([manager.closed, officer.closed])) {
      expect(result.code, result.errors).toBe(0);
    }
    expect(blocked).toBe(true);
    runSql("select private.process_finished_events();");
    expect(
      runSql(`
      select checked_in_at is not null and attendance_absent_at is null and removed_at is null
      from public.event_officers where event_id=${eventId} and officer_id=${officerId};
      select count(*)=1 and bool_and(officer_id=${officerId} and points=4)
      from public.point_transactions where event_id=${eventId} and award_type='participation' and removed_at is null;
    `).trim(),
    ).toBe("t\nt");
    expect(
      runSql(`
      select action,actor_officer_id,details->>'officer_id' from public.audit_logs
      where entity_type='event' and entity_id='${eventId}'
        and action in ('event.attendance_corrected','event.attendance_confirmed')
      order by action;
    `)
        .trim()
        .split("\n"),
    ).toEqual([
      `event.attendance_confirmed|${officerId}|${officerId}`,
      `event.attendance_corrected|${adminId}|${officerId}`,
    ]);
  } finally {
    runSql(cleanup);
  }
}, 30_000);

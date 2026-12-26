import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { migrationSqlForUpgradeTest } from "./upgrade-test-migration.mjs";

process.env.SUPABASE_TELEMETRY_DISABLED = "true";
const databaseContainer =
  process.env.CAPPY_TEST_DB_CONTAINER ?? "supabase_db_cappy-hub";

// Deliberately no URL/linked-project option: resets ONLY the local development DB.
const cli = (args) =>
  execFileSync("node_modules/.bin/supabase", args, { stdio: "inherit" });
const psql = (sql) =>
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      databaseContainer,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input: sql, stdio: ["pipe", "inherit", "inherit"] },
  );
const capturePsql = (sql) => {
  try {
    return {
      status: 0,
      stdout: execFileSync(
        "docker",
        [
          "exec",
          "-i",
          databaseContainer,
          "psql",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "-v",
          "ON_ERROR_STOP=1",
        ],
        { input: sql, encoding: "utf8" },
      ),
      stderr: "",
    };
  } catch (error) {
    return {
      status: error.status,
      stdout: error.stdout?.toString() ?? "",
      stderr: error.stderr?.toString() ?? "",
    };
  }
};
try {
  // Build the recorded old schema with live data, then replay each migration
  // to the production predecessor before adding data that requires untimed
  // Events. Apply the exact candidate migration last to test the real upgrade.
  cli(["db", "reset", "--local", "--no-seed", "--version", "20260927170954"]);
  psql(readFileSync("supabase/fixtures/pr1-poc.sql"));
  const migrations = readdirSync("supabase/migrations")
    .filter(
      (file) =>
        file.endsWith(".sql") &&
        file.slice(0, 14) > "20260927170954" &&
        file.slice(0, 14) < "20261001060843",
    )
    .sort();
  for (const migration of migrations) {
    psql(
      migrationSqlForUpgradeTest(
        migration,
        readFileSync(`supabase/migrations/${migration}`, "utf8"),
      ),
    );
  }
  psql(readFileSync("supabase/fixtures/pre-simplify-untimed.sql"));
  psql(readFileSync("supabase/migrations/20261001060843_simplify_events.sql"));
  const followupMigrations = readdirSync("supabase/migrations")
    .filter(
      (file) => file.endsWith(".sql") && file.slice(0, 14) > "20261001060843",
    )
    .sort();
  for (const migration of followupMigrations) {
    if (migration.endsWith("_historical_task_corrections.sql")) {
      psql(
        readFileSync("supabase/fixtures/pre-historical-task-corrections.sql"),
      );
    }
    if (migration.endsWith("_task_delete_restore.sql")) {
      psql(readFileSync("supabase/fixtures/pre-task-type-catalog.sql"));
    }
    if (migration.endsWith("_task_delete_restore.sql")) {
      psql(readFileSync("supabase/fixtures/pre-task-delete-restore.sql"));
    }
    if (migration.endsWith("_direct_admin_warnings.sql")) {
      psql(readFileSync("supabase/fixtures/pre-direct-admin-warnings.sql"));
    }
    if (migration.endsWith("_recoverable_warning_deletion.sql")) {
      psql(
        readFileSync("supabase/fixtures/pre-recoverable-warning-deletion.sql"),
      );
    }
    if (migration.endsWith("_recoverable_catalogs.sql")) {
      psql(readFileSync("supabase/fixtures/pre-recoverable-catalogs.sql"));
    }
    if (migration.endsWith("_independent_manual_points.sql")) {
      psql(readFileSync("supabase/fixtures/pre-event-delete-restore.sql"));
      psql(readFileSync("supabase/fixtures/pre-independent-manual-points.sql"));
    }
    if (migration.endsWith("_stable_officer_actor_attribution.sql")) {
      psql(
        readFileSync("supabase/fixtures/pre-stable-officer-attribution.sql"),
      );
    }
    if (migration === "20261003042248_recurring_series_scopes.sql") {
      psql(readFileSync("supabase/fixtures/pre-series-scopes.sql"));
    }
    if (migration === "20261004000000_task_officer_completion_workflow.sql") {
      psql(readFileSync("supabase/fixtures/pre-task-officer-assignments.sql"));
    }
    if (
      migration ===
      "20261007120000_remove_legacy_task_assignment_projection.sql"
    ) {
      psql(readFileSync("supabase/fixtures/pre-task-assignment-contract.sql"));
    }
    if (migration === "20261019150000_disable_event_waitlists.sql") {
      psql(readFileSync("supabase/fixtures/pre-event-waitlist-transition.sql"));
    }
    if (migration === "20261031000000_event_delete_restore.sql") {
      psql(`create table upgrade_fixture.pre_event_delete_events as
        select id,to_jsonb(e) original from public.events e where id in (93301,93302);
        create table upgrade_fixture.pre_event_delete_points as
        select id,to_jsonb(p) original from public.point_transactions p where id in (93301,93302,93303);`);
    }
    if (migration.endsWith("_harden_catalogs_lifecycle_and_rls.sql")) {
      psql(`create table upgrade_fixture.pre_hardening_events as select to_jsonb(e) row from public.events e;
        create table upgrade_fixture.pre_hardening_points as select to_jsonb(p) row from public.point_transactions p;
        create table upgrade_fixture.pre_hardening_branches as select to_jsonb(b) row from public.branches b;
        create table upgrade_fixture.pre_hardening_positions as select to_jsonb(p) row from public.positions p;
        create table upgrade_fixture.pre_hardening_event_types as select to_jsonb(t) row from public.event_types t;`);
    }
    if (migration === "20261110184834_flexible_event_task_resource_links.sql") {
      const longLegacyUrl = `https://upgrade.example.org/${"x".repeat(2050)}`;
      psql(`create table upgrade_fixture.pre_resource_link_backfill(event_id bigint not null);
        with inserted as (
          insert into public.events(name,description,event_type_id,location,event_date,starts_at,ends_at,
            slides_url,meeting_notes_url,signup_sheet_url)
          values('Resource link migration fixture','Created before resource-link migration',
            (select id from public.event_types order by id limit 1),'TBA','2099-11-10',
            '2099-11-10 16:00Z','2099-11-10 17:00Z','${longLegacyUrl}',
            'https://upgrade.example.org/notes','https://upgrade.example.org/signup')
          returning id
        ) insert into upgrade_fixture.pre_resource_link_backfill(event_id) select id from inserted;`);
    }
    if (migration === "20261007000000_position_machine_identity.sql") {
      psql(`create table upgrade_fixture.pre_position_machine_positions as
        select to_jsonb(p) row from public.positions p;
        create table upgrade_fixture.pre_position_machine_officers as
        select id, position_id from public.officers;`);
    }
    if (migration === "20261008000000_one_active_primary_event_award.sql") {
      const original = capturePsql(
        "select to_jsonb(p)::text from public.point_transactions p where id=90001;",
      );
      if (original.status !== 0 || !original.stdout.trim()) {
        throw new Error("Could not capture the preflight history fixture");
      }
      psql(`insert into public.point_transactions
        (id,officer_id,event_id,points,reason,award_type)
        values (-180180,90001,90001,1,'Migration preflight conflict','manual');`);

      const beforeRejectedMigration = capturePsql(
        "select jsonb_agg(to_jsonb(p) order by p.id)::text from public.point_transactions p where p.id in (90001,-180180);",
      );
      const rejectedMigration = capturePsql(
        readFileSync(`supabase/migrations/${migration}`, "utf8"),
      );
      const rejection = `${rejectedMigration.stdout}\n${rejectedMigration.stderr}`;
      if (
        rejectedMigration.status === 0 ||
        !rejection.includes("Cannot enforce one active primary Event award") ||
        !rejection.includes("Officer 90001, Event 90001") ||
        !rejection.includes("-180180")
      ) {
        throw new Error(
          `Expected migration preflight to name the conflicting Officer, Event and transaction IDs. Output:\n${rejection}`,
        );
      }
      const afterRejectedMigration = capturePsql(
        "select jsonb_agg(to_jsonb(p) order by p.id)::text from public.point_transactions p where p.id in (90001,-180180);",
      );
      if (
        beforeRejectedMigration.status !== 0 ||
        afterRejectedMigration.status !== 0 ||
        beforeRejectedMigration.stdout.trim() !==
          afterRejectedMigration.stdout.trim()
      ) {
        throw new Error(
          "Rejected migration preflight changed conflicting Point history",
        );
      }
      const originalAfterFailure = capturePsql(
        "select to_jsonb(p)::text from public.point_transactions p where id=90001;",
      );
      if (original.stdout.trim() !== originalAfterFailure.stdout.trim()) {
        throw new Error(
          "Rejected migration preflight modified an existing Point transaction",
        );
      }
      psql("delete from public.point_transactions where id=-180180;");
    }
    if (migration.endsWith("_immediate_task_points.sql")) {
      // Keep this extra scenario outside the historical snapshot comparisons.
      psql(`begin;
        insert into public.tasks(id,title,description,task_type,branch_id,due_date,points,created_by)
        values (95110,'Early completion','Upgrade coverage','Post',1,current_date+7,6,90001);
        insert into public.task_officer_assignments
          (task_id,officer_id,assigned_by,completed_at,completion_approval_pending)
        values (95110,90002,90001,now(),false),(95110,90001,90001,now(),true);
        ${readFileSync(`supabase/migrations/${migration}`, "utf8")}
        select private.process_due_tasks();
        do $$ begin
        if (select count(*) from public.point_transactions where task_id=95110) <> 1
          or not exists (select 1 from public.point_transactions where task_id=95110
            and officer_id=90002 and points=6 and removed_at is null and award_type='task') then
          raise exception 'Expected exactly one approved future Task award on upgrade';
        end if;
      end $$;
      rollback;`);
    }
    psql(readFileSync(`supabase/migrations/${migration}`));
    if (migration === "20261110184834_flexible_event_task_resource_links.sql") {
      const longLegacyUrl = `https://upgrade.example.org/${"x".repeat(2050)}`;
      psql(`do $$ declare fixture_id bigint; found_links jsonb;
        begin
          select event_id into fixture_id from upgrade_fixture.pre_resource_link_backfill;
          select coalesce(jsonb_agg(jsonb_build_object('legacy_key',legacy_key,'url',url)
            order by legacy_key),'[]'::jsonb) into found_links
          from public.resource_links where event_id=fixture_id;
          if found_links is distinct from '${JSON.stringify([
            {
              legacy_key: "meeting_notes",
              url: "https://upgrade.example.org/notes",
            },
            {
              legacy_key: "signup_sheet",
              url: "https://upgrade.example.org/signup",
            },
            { legacy_key: "slides", url: longLegacyUrl },
          ])}'::jsonb then
            raise exception 'Resource link migration did not preserve all preexisting Event URLs: %',found_links;
          end if;
        end $$;
        delete from public.events where id=(select event_id from upgrade_fixture.pre_resource_link_backfill);
        drop table upgrade_fixture.pre_resource_link_backfill;`);
    }
  }
  cli([
    "test",
    "db",
    "--local",
    "supabase/upgrade-tests/preservation.test.sql",
  ]);
} finally {
  // Restore a clean latest local schema even if an assertion fails.
  cli(["db", "reset", "--local", "--no-seed"]);
}

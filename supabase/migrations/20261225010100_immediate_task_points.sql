-- #511: keep the existing caller signature. Approval determines eligibility.
create or replace function private.reconcile_task_award(
  p_task_id bigint, p_officer_id bigint, p_denver_today date
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  task_row public.tasks%rowtype;
  assignment public.task_officer_assignments%rowtype;
  award public.point_transactions%rowtype;
  award_id bigint;
  actor_uuid uuid := auth.uid();
  eligible boolean;
  had_award boolean;
begin
  -- Every mutation and processor locks Task first, then assignment and award.
  select * into task_row from public.tasks where id = p_task_id;
  if not found or task_row.removed_at is not null then return false; end if;
  select * into assignment from public.task_officer_assignments
    where task_id = p_task_id and officer_id = p_officer_id for update;
  if not found then return false; end if;
  eligible := assignment.removed_at is null and assignment.completed_at is not null
    and not assignment.completion_approval_pending;
  select * into award from public.point_transactions
    where task_id = p_task_id and officer_id = p_officer_id and award_type = 'task'
    for update;
  had_award := found;
  if not eligible then
    if had_award and award.removed_at is null then
      if actor_uuid is null then raise exception 'A manager is required to reverse Task points'; end if;
      update public.point_transactions set
        removed_at = pg_catalog.clock_timestamp(), removed_by = actor_uuid,
        removed_by_officer_id = null, task_reconciliation_suspended = true,
        updated_at = pg_catalog.clock_timestamp(), updated_by = actor_uuid,
        updated_by_officer_id = null where id = award.id;
      perform private.write_audit_log('points.task_removed', 'point_transaction', award.id::text,
        pg_catalog.jsonb_build_object('transaction_id',award.id,'task_id',p_task_id,
          'task_title',task_row.title,'officer_id',p_officer_id,'points',award.points,
          'reason',award.reason,'before',pg_catalog.to_jsonb(award),
          'after',(select pg_catalog.to_jsonb(p) from public.point_transactions p where id=award.id),
          'reconciliation_reason',case when assignment.removed_at is not null then 'assignment_removed'
            when assignment.completion_approval_pending then 'completion_pending_approval'
            else 'completion_reversed' end));
      return true;
    end if;
    return false;
  end if;
  if had_award then
    -- Admin/legacy removals remain excluded. Only known mechanical suspension
    -- may be reversed; ordinary retries preserve direct edits and audit history.
    if award.removed_at is null or not award.task_reconciliation_suspended then return false; end if;
    update public.point_transactions set removed_at=null,removed_by=null,removed_by_officer_id=null,
      task_reconciliation_suspended=false,updated_at=pg_catalog.clock_timestamp(),
      updated_by=actor_uuid,updated_by_officer_id=null where id=award.id;
    perform private.write_audit_log('points.task_reactivated','point_transaction',award.id::text,
      pg_catalog.jsonb_build_object('transaction_id',award.id,'task_id',p_task_id,
        'task_title',task_row.title,'officer_id',p_officer_id,'points',award.points,'reason',award.reason,
        'before',pg_catalog.to_jsonb(award),
        'after',(select pg_catalog.to_jsonb(p) from public.point_transactions p where id=award.id)));
    return true;
  end if;
  insert into public.point_transactions(officer_id,task_id,points,reason,award_type,created_by)
    values(p_officer_id,p_task_id,task_row.points,'Task completion: '||task_row.title,'task',actor_uuid)
    on conflict(task_id,officer_id) where award_type='task' do nothing returning id into award_id;
  if award_id is null then return false; end if;
  perform private.write_audit_log('points.task_created','point_transaction',award_id::text,
    pg_catalog.jsonb_build_object('transaction_id',award_id,'task_id',p_task_id,
      'task_title',task_row.title,'officer_id',p_officer_id,'points',task_row.points,
      'reason','Task completion: '||task_row.title));
  return true;
end;
$$;
revoke all on function private.reconcile_task_award(bigint, bigint, date)
  from public, anon, authenticated;

create or replace function private.process_due_tasks() returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  task_row public.tasks%rowtype;
  assignment record;
  denver_today date := (pg_catalog.statement_timestamp() at time zone 'America/Denver')::date;
  processed_count integer := 0;
begin
  for task_row in
    select * from public.tasks
    where removed_at is null
      and exists (select 1 from public.task_officer_assignments a
        where a.task_id = tasks.id and a.completed_at is not null
          and not a.completion_approval_pending and a.removed_at is null
          and not exists (select 1 from public.point_transactions p
            where p.task_id=a.task_id and p.officer_id=a.officer_id and p.award_type='task'
              and not p.task_reconciliation_suspended))
    order by due_date, id for update skip locked
  loop
    for assignment in
      select officer_id from public.task_officer_assignments
      where task_id = task_row.id and completed_at is not null
        and not completion_approval_pending and removed_at is null
      order by officer_id for update
    loop
      perform private.reconcile_task_award(task_row.id, assignment.officer_id, denver_today);
    end loop;
    processed_count := processed_count + 1;
  end loop;
  return processed_count;
end;
$$;

drop function private.task_award_due(date,date);

-- Backfill eligible completions once. The cron job retries locked Tasks.
select private.process_due_tasks();

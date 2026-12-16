-- Issue #500: Track individual Officer start progress on Task assignments for
-- the Tasks Board without altering existing assignments, approvals, or Points.

alter table public.task_officer_assignments
  add column started_at timestamptz;

create or replace function private.set_own_task_assignment_progress(
  p_task_id bigint,
  p_started boolean,
  p_period_context text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  task_row public.tasks%rowtype;
  assignment public.task_officer_assignments%rowtype;
  actor_id bigint := private.current_active_officer_id();
  before_status text;
  after_status text;
  was_completed boolean;
  was_pending boolean;
begin
  if actor_id is null then raise exception 'Unauthorized'; end if;
  if p_started is null then raise exception 'Select a progress state'; end if;

  select * into task_row from public.tasks where id = p_task_id for update;
  if not found then raise exception 'Task not found'; end if;
  if task_row.removed_at is not null then raise exception 'Task has been removed'; end if;
  if task_row.no_longer_needed_at is not null then
    raise exception 'Task is closed as no longer needed';
  end if;
  perform private.assert_task_period_writable(task_row.due_date, p_period_context);

  select * into assignment from public.task_officer_assignments
    where task_id = p_task_id and officer_id = actor_id and removed_at is null
    for update;
  if not found then raise exception 'Task assignment not found'; end if;

  was_pending := assignment.completion_approval_pending;
  was_completed := assignment.completed_at is not null and not was_pending;

  if was_completed and not private.can_manage_branches(array[task_row.branch_id]) then
    raise exception 'Approved completion requires a Lead or Admin to change';
  end if;

  before_status := case
    when was_pending then 'In review'
    when was_completed then 'Done'
    when assignment.started_at is not null then 'In progress'
    else 'To do'
  end;
  after_status := case when p_started then 'In progress' else 'To do' end;

  if before_status is distinct from after_status then
    update public.task_officer_assignments set
      completed_at = null,
      completion_approval_pending = false,
      approved_at = null,
      approved_by = null,
      started_at = case
        when p_started then coalesce(assignment.started_at, pg_catalog.clock_timestamp())
        else null
      end
    where task_id = p_task_id and officer_id = actor_id and removed_at is null;

    if was_completed then
      perform private.reconcile_task_award(
        p_task_id,
        actor_id,
        (pg_catalog.statement_timestamp() at time zone 'America/Denver')::date
      );
    end if;

    perform private.write_audit_log(
      'task.progress_changed',
      'task',
      p_task_id::text,
      pg_catalog.jsonb_build_object(
        'task_id', p_task_id,
        'task_title', task_row.title,
        'officer_id', actor_id,
        'actor_id', actor_id,
        'before', pg_catalog.jsonb_build_object('status', before_status),
        'after', pg_catalog.jsonb_build_object('status', after_status)
      )
    );
  end if;
end;
$$;

create function public.set_own_task_assignment_progress(
  p_task_id bigint,
  p_started boolean,
  p_period_context text
) returns void language sql security definer set search_path = '' as $$
  select private.set_own_task_assignment_progress(p_task_id, p_started, p_period_context)
$$;

revoke all on function private.set_own_task_assignment_progress(bigint, boolean, text),
  public.set_own_task_assignment_progress(bigint, boolean, text)
  from public, anon, authenticated;
grant execute on function public.set_own_task_assignment_progress(bigint, boolean, text)
  to authenticated;

-- Rejection returns only the affected Officer to In progress so they can revise
-- and resubmit without losing progress or affecting any other participant.
create or replace function private.reject_task_assignment_completion(
  p_task_id bigint,
  p_officer_id bigint,
  p_period_context text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  task_row public.tasks%rowtype;
  assignment public.task_officer_assignments%rowtype;
  actor_id bigint := private.current_active_officer_id();
begin
  if actor_id is null then raise exception 'Unauthorized'; end if;
  select * into task_row from public.tasks where id = p_task_id for update;
  if not found then raise exception 'Task not found'; end if;
  if task_row.removed_at is not null then raise exception 'Task has been removed'; end if;
  perform private.assert_task_period_writable(task_row.due_date, p_period_context);
  if not private.can_manage_branches(array[task_row.branch_id]) then
    raise exception 'Task outside branch scope';
  end if;
  select * into assignment from public.task_officer_assignments
    where task_id = p_task_id and officer_id = p_officer_id for update;
  if not found then raise exception 'Task assignment not found'; end if;
  if assignment.removed_at is not null then raise exception 'Task assignment has been removed'; end if;
  if not assignment.completion_approval_pending then
    raise exception 'Task completion is not awaiting approval';
  end if;
  if assignment.officer_id = actor_id then
    raise exception 'A different Task manager must review this completion';
  end if;

  update public.task_officer_assignments set
    completed_at = null,
    completion_approval_pending = false,
    approved_at = null,
    approved_by = null,
    started_at = coalesce(assignment.started_at, pg_catalog.clock_timestamp())
  where task_id = p_task_id and officer_id = p_officer_id;

  perform private.write_audit_log('task.completion_rejected', 'task', p_task_id::text,
    pg_catalog.jsonb_build_object('task_id', p_task_id, 'task_title', task_row.title,
      'officer_id', p_officer_id, 'actor_id', actor_id));
  perform private.reconcile_task_award(p_task_id, p_officer_id,
    (pg_catalog.statement_timestamp() at time zone 'America/Denver')::date);
  perform private.create_notification(p_officer_id, 'task.completion_rejected',
    'Completion not approved: ' || task_row.title,
    'A Lead or Admin did not approve this completion. You can mark the Task complete again when it is done.',
    'task', task_row.id, '/tasks/' || task_row.id, 'important',
    'task.completion_rejected:' || p_task_id || ':' || p_officer_id || ':' || assignment.completed_at::text);
end;
$$;

-- Re-joining a removed uncompleted assignment starts cleanly in To do; closed
-- No longer needed Tasks cannot be newly self-assigned.
create or replace function private.self_assign_task(p_task_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  task_row public.tasks%rowtype;
  actor_id bigint := private.current_active_officer_id();
  inserted_officer bigint;
begin
  if actor_id is null then raise exception 'Unauthorized'; end if;
  select * into task_row from public.tasks where id = p_task_id for update;
  if not found then raise exception 'Task not found'; end if;
  if task_row.removed_at is not null then raise exception 'Task has been removed'; end if;
  if task_row.no_longer_needed_at is not null then
    raise exception 'Task is closed as no longer needed';
  end if;
  if exists(select 1 from public.task_officer_assignments where task_id = p_task_id
      and officer_id = actor_id and removed_at is not null and completed_at is not null) then
    raise exception 'A manager must restore a completed Task assignment';
  end if;
  insert into public.task_officer_assignments(task_id, officer_id, assigned_by)
    values (p_task_id, actor_id, actor_id)
    on conflict (task_id, officer_id) do update set
      removed_at = null,
      removed_by = null,
      started_at = null
      where task_officer_assignments.removed_at is not null
    returning officer_id into inserted_officer;
  if inserted_officer is not null then
    perform private.write_audit_log('task.officer_added', 'task', p_task_id::text,
      pg_catalog.jsonb_build_object('task_id', p_task_id, 'task_title', task_row.title,
        'officer_id', actor_id, 'actor_id', actor_id, 'self_assigned', true));
  end if;
  perform private.reconcile_task_award(p_task_id, actor_id,
    (pg_catalog.statement_timestamp() at time zone 'America/Denver')::date);
end;
$$;

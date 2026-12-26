-- #508: lock the occurrence before checking the cutoff. Attendance stays open.
create or replace function public.qr_change_event_signup(p_token uuid,p_remove boolean,p_participation_type text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e public.events%rowtype; actor bigint:=private.current_active_officer_id(); changed integer;
begin
  if actor is null then raise exception 'Unauthorized'; end if;
  if p_participation_type not in ('volunteer','attendee') then raise exception 'Select Volunteer or Attend'; end if;
  select * into e from public.events where checkin_token=p_token for update;
  if not found or e.checkin_token is null or e.deleted_at is not null or e.status='cancelled' then
    raise exception 'Check-in is unavailable';
  end if;
  perform private.assert_event_period_writable(e.event_date);
  if e.ends_at <= pg_catalog.clock_timestamp() then
    raise exception 'QR signup is closed';
  end if;
  if exists(select 1 from public.event_time_slots where event_id=e.id) then
    raise exception 'Use Time Slot signup for this Event';
  end if;
  if p_remove then
    update public.event_officers set removed_at=pg_catalog.clock_timestamp()
      where event_id=e.id and officer_id=actor and removed_at is null;
    get diagnostics changed=row_count;
  else
    perform 1 from public.officers where id=actor and status='active' for share;
    if not found then raise exception 'Officer is not active'; end if;
    if not exists(select 1 from public.event_officers where event_id=e.id and officer_id=actor and removed_at is null) then
      if e.max_volunteers is not null and (
          select count(*) from public.event_officers where event_id=e.id and removed_at is null) >= e.max_volunteers then
        raise exception 'Event capacity has been reached';
      end if;
    end if;
    update public.event_officers set removed_at=null,participation_type=p_participation_type
      where event_id=e.id and officer_id=actor and removed_at is not null;
    get diagnostics changed=row_count;
    if changed=0 then
      update public.event_officers set participation_type=p_participation_type
        where event_id=e.id and officer_id=actor and removed_at is null
          and participation_type is distinct from p_participation_type;
      get diagnostics changed=row_count;
    end if;
    if changed=0 and not exists(select 1 from public.event_officers where event_id=e.id and officer_id=actor) then
      insert into public.event_officers(event_id,officer_id,participation_type)
        values(e.id,actor,p_participation_type);
      get diagnostics changed=row_count;
    end if;
  end if;
  if changed>0 then
    perform private.reconcile_event_participation(e.id,false);
    perform private.write_audit_log(case when p_remove then 'event.signout' else 'event.signup' end,
      'event',e.id::text,pg_catalog.jsonb_build_object('officer_id',actor,
        'actor_id',actor,'qr_token',p_token,'removed',p_remove,
        'participation_type',p_participation_type,'at',pg_catalog.clock_timestamp()));
  end if;
  return not p_remove and exists(select 1 from public.event_officers where event_id=e.id
    and officer_id=actor and removed_at is null);
end;
$$;
revoke all on function public.qr_change_event_signup(uuid,boolean,text) from public,anon;
grant execute on function public.qr_change_event_signup(uuid,boolean,text) to authenticated;

create or replace function public.qr_set_event_time_slots(p_token uuid,p_slot_ids bigint[])
returns void language plpgsql security definer set search_path = '' as $$
declare e public.events%rowtype; actor bigint:=private.current_active_officer_id();
  selected bigint[]; current_slots bigint[]; slot_row record;
begin
  if actor is null then raise exception 'Unauthorized'; end if;
  select * into e from public.events where checkin_token=p_token for update;
  if not found or e.checkin_token is null or e.deleted_at is not null or e.status='cancelled' then
    raise exception 'Check-in is unavailable';
  end if;
  perform private.assert_event_period_writable(e.event_date);
  if e.ends_at <= pg_catalog.clock_timestamp() then
    raise exception 'QR signup is closed';
  end if;
  if not exists(select 1 from public.event_time_slots where event_id=e.id) then
    raise exception 'This Event has no Volunteer Time Slots';
  end if;
  if array_position(coalesce(p_slot_ids,'{}'::bigint[]),null) is not null then
    raise exception 'Invalid Time Slot selection';
  end if;
  select coalesce(array_agg(distinct requested.id order by requested.id),'{}'::bigint[]) into selected
    from unnest(coalesce(p_slot_ids,'{}'::bigint[])) requested(id);
  if exists(select 1 from unnest(selected) requested(id)
      where not exists(select 1 from public.event_time_slots s where s.event_id=e.id and s.id=requested.id)) then
    raise exception 'One or more Time Slots do not belong to this Event';
  end if;
  select coalesce(array_agg(x.slot_id order by x.slot_id),'{}'::bigint[]) into current_slots
    from public.event_time_slot_officers x join public.event_officers eo
      on eo.event_id=x.event_id and eo.officer_id=x.officer_id and eo.removed_at is null
    where x.event_id=e.id and x.officer_id=actor;
  -- A historical correction can leave an active signup with no shifts.
  -- Empty QR selections unregister the Officer even in that state.
  if current_slots=selected and exists(select 1 from public.event_officers eo
      where eo.event_id=e.id and eo.officer_id=actor and eo.removed_at is null)
      = (cardinality(selected)>0) then return; end if;
  perform 1 from public.officers where id=actor and status='active' for share;
  if not found then raise exception 'Officer is not active'; end if;
  if cardinality(selected)>0 then
    if exists(select 1 from public.event_officers where event_id=e.id and officer_id=actor
        and participation_type='attendee') then
      raise exception 'Attend signup cannot select Volunteer Time Slots';
    end if;
    if not exists(select 1 from public.event_officers where event_id=e.id and officer_id=actor and removed_at is null) then
      if e.max_volunteers is not null and (
          select count(*) from public.event_officers where event_id=e.id and removed_at is null) >= e.max_volunteers then
        raise exception 'Event capacity has been reached';
      end if;
    end if;
    for slot_row in select id,capacity from public.event_time_slots
      where event_id=e.id and id=any(selected) and not (id=any(current_slots))
      order by id for update
    loop
      if slot_row.capacity is not null and (
          select count(*) from public.event_time_slot_officers x
          join public.event_officers eo on eo.event_id=x.event_id and eo.officer_id=x.officer_id and eo.removed_at is null
          where x.slot_id=slot_row.id) >= slot_row.capacity then
        raise exception 'A selected Time Slot is full';
      end if;
    end loop;
    if exists(select 1 from public.event_officers where event_id=e.id and officer_id=actor and removed_at is not null) then
      delete from public.event_time_slot_officers where event_id=e.id and officer_id=actor;
      update public.event_officers set removed_at=null,participation_type='volunteer'
        where event_id=e.id and officer_id=actor;
    elsif not exists(select 1 from public.event_officers where event_id=e.id and officer_id=actor) then
      insert into public.event_officers(event_id,officer_id,participation_type)
        values(e.id,actor,'volunteer');
    end if;
    delete from public.event_time_slot_officers x where x.event_id=e.id and x.officer_id=actor
      and not (x.slot_id=any(selected));
    insert into public.event_time_slot_officers(event_id,slot_id,officer_id,created_by)
      select e.id,requested.id,actor,auth.uid() from unnest(selected) requested(id)
      where not exists(select 1 from public.event_time_slot_officers x
        where x.event_id=e.id and x.slot_id=requested.id and x.officer_id=actor);
  else
    delete from public.event_time_slot_officers where event_id=e.id and officer_id=actor;
    update public.event_officers set removed_at=pg_catalog.clock_timestamp()
      where event_id=e.id and officer_id=actor and removed_at is null;
  end if;
  perform private.reconcile_event_participation(e.id,false);
  perform private.write_audit_log('event.time_slot_signup','event',e.id::text,
    pg_catalog.jsonb_build_object('officer_id',actor,'actor_id',actor,'selected_slot_ids',selected,
      'qr_token',p_token,'at',pg_catalog.clock_timestamp()));
end;
$$;
revoke all on function public.qr_set_event_time_slots(uuid,bigint[]) from public,anon;
grant execute on function public.qr_set_event_time_slots(uuid,bigint[]) to authenticated;

-- #509: keep a pending correction with the private award basis.
alter table private.event_participation_basis
  add column reprice_on_return boolean not null default false;

-- For withdrawals predating this migration, only flag a type change with
-- positive evidence from the last recorded calculation.
update private.event_participation_basis b set reprice_on_return=true
from public.point_transactions p
join public.event_officers eo on eo.event_id=p.event_id and eo.officer_id=p.officer_id
where b.transaction_id=p.id and p.participation_attendance_withdrawn
  and p.event_time_slot_id is null and eo.participation_type <> (
    select l.details->>'participation_type' from public.audit_logs l
    where l.entity_type='point_transaction' and l.entity_id=p.id::text
      and l.action in ('points.participation_created','points.participation_reconciled')
    order by l.created_at desc,l.id desc limit 1
  );

create or replace function private.reconcile_event_participation(
  p_event_id bigint,p_source_changed boolean,p_reprice_officer_id bigint
) returns bigint[] language plpgsql security definer set search_path = '' as $$
declare e public.events%rowtype; target record; award public.point_transactions%rowtype;
  basis private.event_participation_basis%rowtype; amount numeric; award_id bigint;
  changed bigint[]:='{}'::bigint[]; prior_points numeric; was_removed boolean; rate numeric;
  basis_missing boolean;
begin
  select * into e from public.events where id=p_event_id for update;
  if not found or e.deleted_at is not null or e.status='cancelled' then return changed; end if;
  if (e.checkin_token is not null) then
    for award in select p.* from public.point_transactions p where p.event_id=e.id
      and p.award_type='participation' and (p.removed_at is null or p.participation_schedule_suspended)
      and p.participation_superseded_at is null
      and not exists(select 1 from public.event_officers eo where eo.event_id=e.id
        and eo.officer_id=p.officer_id and eo.removed_at is null and (
          (p.event_time_slot_id is null and eo.checked_in_at is not null) or
          (p.event_time_slot_id is not null and exists(select 1 from public.event_time_slot_officers x
            where x.event_id=e.id and x.officer_id=p.officer_id and x.slot_id=p.event_time_slot_id
              and x.checked_in_at is not null))))
      order by p.id for update
    loop
      if award.participation_schedule_suspended then
        update private.event_participation_basis set schedule_suspended=false, reprice_on_return=true
          where transaction_id=award.id;
      end if;
      update public.point_transactions set removed_at=pg_catalog.clock_timestamp(),removed_by=null,
        removed_by_officer_id=null,participation_schedule_suspended=false,
        participation_attendance_withdrawn=true where id=award.id;
      perform private.write_audit_log('points.participation_attendance_withdrawn','point_transaction',award.id::text,
        pg_catalog.jsonb_build_object('transaction_id',award.id,'event_id',e.id,
          'officer_id',award.officer_id,'slot_id',award.event_time_slot_id,
          'withdrawal_source','attendance','before',pg_catalog.to_jsonb(award)));
    end loop;
  end if;
  -- Remember source corrections even while the Officer is absent.
  if p_source_changed or p_reprice_officer_id is not null then
    update private.event_participation_basis b set reprice_on_return=true
      from public.point_transactions p
      where p.id=b.transaction_id and p.event_id=e.id and p.participation_attendance_withdrawn
        and (p_source_changed or p.officer_id=p_reprice_officer_id);
  end if;
  if e.ends_at>pg_catalog.now() then
    for award in select p.* from public.point_transactions p where p.event_id=p_event_id
      and p.award_type='participation' and p.removed_at is null and p.participation_superseded_at is null
      order by p.id for update
    loop
      select * into basis from private.event_participation_basis where transaction_id=award.id;
      basis_missing:=not found;
      insert into private.event_participation_basis(transaction_id,starts_at,ends_at,schedule_suspended)
        values(award.id,e.starts_at,e.ends_at,true)
        on conflict(transaction_id) do update set starts_at=excluded.starts_at,ends_at=excluded.ends_at,schedule_suspended=true;
      update public.point_transactions set removed_at=pg_catalog.clock_timestamp(),removed_by=null,
        removed_by_officer_id=null,participation_schedule_suspended=true where id=award.id;
      perform private.write_audit_log('points.participation_suspended','point_transaction',award.id::text,
        pg_catalog.jsonb_build_object('transaction_id',award.id,'event_id',e.id,'before',pg_catalog.to_jsonb(award),
          'previous_basis_known',not basis_missing,
          'previous_basis',case when basis_missing then null else pg_catalog.to_jsonb(basis) end,
          'corrected_starts_at',e.starts_at,'corrected_ends_at',e.ends_at,'suspension_source','schedule_correction'));
    end loop;
    return changed;
  end if;
  update public.events set participation_points_per_hour_at_end=coalesce(participation_points_per_hour_at_end,2),
    participation_rate_version=case when participation_points_per_hour_at_end is null
      then 'volunteer_attendee' else participation_rate_version end
    where id=e.id and participation_points_per_hour_at_end is null;
  if e.participation_points_per_hour_at_end is null then e.participation_rate_version:='volunteer_attendee'; end if;
  for target in
    select eo.officer_id,null::bigint slot_id,e.starts_at,e.ends_at,eo.participation_type
      from public.event_officers eo where eo.event_id=e.id and eo.removed_at is null
        and (not (e.checkin_token is not null) or eo.checked_in_at is not null)
        and not exists(select 1 from public.event_time_slots s where s.event_id=e.id)
    union all
    select x.officer_id,s.id,s.starts_at,s.ends_at,'volunteer'::text
      from public.event_time_slot_officers x join public.event_time_slots s on s.id=x.slot_id and s.event_id=x.event_id
      join public.event_officers eo on eo.event_id=x.event_id and eo.officer_id=x.officer_id and eo.removed_at is null
      where x.event_id=e.id and (not (e.checkin_token is not null) or x.checked_in_at is not null)
    order by officer_id,slot_id nulls first
  loop
    rate:=case when e.participation_rate_version='volunteer_attendee'
      then case target.participation_type when 'volunteer' then 2 else 1 end else 1 end;
    amount:=private.event_participation_points(target.starts_at,target.ends_at,rate);
    select * into award from public.point_transactions p where p.event_id=e.id and p.officer_id=target.officer_id
      and p.award_type='participation' and p.event_time_slot_id is not distinct from target.slot_id
      and p.participation_superseded_at is null for update;
    if not found then
      insert into public.point_transactions(officer_id,event_id,event_time_slot_id,points,reason,award_type)
        values(target.officer_id,e.id,target.slot_id,amount,
          case when target.slot_id is null then 'Event participation' else 'Event time slot participation' end,'participation')
        returning id into award_id;
      perform private.write_audit_log('points.participation_created','point_transaction',award_id::text,
        pg_catalog.jsonb_build_object('transaction_id',award_id,'event_id',e.id,'officer_id',target.officer_id,
          'time_slot_id',target.slot_id,'basis_starts_at',target.starts_at,'basis_ends_at',target.ends_at,
          'scheduled_hours',extract(epoch from(target.ends_at-target.starts_at))::numeric/3600,
          'rate',rate,'participation_type',target.participation_type,'points',amount,
          'supersedes_transaction_id',(select max(p.id) from public.point_transactions p
            where p.event_id=e.id and p.officer_id=target.officer_id
              and p.event_time_slot_id is not distinct from target.slot_id and p.participation_superseded_at is not null)));
      changed:=pg_catalog.array_append(changed,award_id);
    else
      select * into basis from private.event_participation_basis where transaction_id=award.id;
      basis_missing:=not found;
      if award.removed_at is not null and not coalesce(basis.schedule_suspended,false)
          and not award.participation_attendance_withdrawn and not award.slot_selection_removed then continue; end if;
      if p_source_changed or target.officer_id=p_reprice_officer_id
          or coalesce(basis.schedule_suspended,false) or award.participation_attendance_withdrawn
          or award.slot_selection_removed then
        -- Reconfirmation alone restores the stored amount, including an Admin edit.
        if award.participation_attendance_withdrawn and not award.slot_selection_removed
            and not basis.reprice_on_return and basis.starts_at=target.starts_at
            and basis.ends_at=target.ends_at and not p_source_changed
            and target.officer_id is distinct from p_reprice_officer_id then
          amount:=award.points;
        end if;
        prior_points:=award.points; was_removed:=award.removed_at is not null;
        update public.point_transactions set points=amount,removed_at=null,removed_by=null,removed_by_officer_id=null,
          participation_schedule_suspended=false,participation_attendance_withdrawn=false,
          slot_selection_removed=false where id=award.id;
        insert into private.event_participation_basis(transaction_id,starts_at,ends_at,schedule_suspended)
          values(award.id,target.starts_at,target.ends_at,false)
          on conflict(transaction_id) do update set starts_at=excluded.starts_at,ends_at=excluded.ends_at,schedule_suspended=false,reprice_on_return=false;
        if prior_points is distinct from amount or was_removed or basis_missing then
          perform private.write_audit_log('points.participation_reconciled','point_transaction',award.id::text,
            pg_catalog.jsonb_build_object('transaction_id',award.id,'event_id',e.id,'officer_id',award.officer_id,
              'before_points',prior_points,'after_points',amount,
              'previous_basis_known',not basis_missing,
              'previous_basis',case when basis_missing then null else pg_catalog.to_jsonb(basis) end,
              'basis_starts_at',target.starts_at,'basis_ends_at',target.ends_at,'rate',rate,
              'participation_type',target.participation_type,'reactivated',was_removed,
              'attendance_reconfirmed',award.participation_attendance_withdrawn));
          changed:=pg_catalog.array_append(changed,award.id);
        end if;
      end if;
    end if;
  end loop;
  return changed;
end;
$$;
revoke all on function private.reconcile_event_participation(bigint,boolean,bigint) from public,anon,authenticated;

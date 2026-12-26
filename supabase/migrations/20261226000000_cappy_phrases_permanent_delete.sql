-- Cappy Phrases use permanent deletion instead of reversible Delete/Restore.
-- Other catalogs keep their existing recoverable lifecycle.

-- Permanently remove any previously soft-deleted Cappy phrases so none remain
-- visible or recoverable in the catalog.
delete from public.cappy_phrases where not is_active;

drop policy "Admins can read the Cappy phrase catalog" on public.cappy_phrases;
create policy "Admins can read the Cappy phrase catalog" on public.cappy_phrases
  for select to authenticated using ((select private.current_is_admin()) and is_active);

create or replace function private.get_cappy_phrase_catalog(p_active boolean)
returns table (phrase_group text, revision bigint, phrases jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.current_is_admin() then raise exception 'Admin required'; end if;
  if p_active is not true then raise exception 'Deleted Cappy phrases are not available'; end if;
  return query
    select g.phrase_group, g.revision, coalesce(
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',p.id,'text',p.text)
        order by p.id) filter (where p.id is not null), '[]'::jsonb)
    from private.cappy_phrase_groups g left join public.cappy_phrases p
      on p.phrase_group = g.phrase_group and p.is_active
    group by g.phrase_group, g.revision;
end;
$$;

create or replace function private.change_cappy_phrase(
  p_group text, p_expected_revision bigint, p_id bigint, p_operation text, p_text text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  old_row public.cappy_phrases;
  new_row public.cappy_phrases;
begin
  perform private.lock_cappy_phrase_group(p_group, p_expected_revision);
  if p_operation is null or p_operation not in ('update','delete') then
    raise exception 'Invalid phrase operation';
  end if;

  if p_operation = 'delete' then
    delete from public.cappy_phrases
    where id = p_id and phrase_group = p_group and is_active
    returning * into old_row;
    if not found then raise exception 'Phrase not found'; end if;

    update private.cappy_phrase_groups set revision = revision + 1 where phrase_group = p_group;
    perform private.write_audit_log('cappy_phrase.deleted',
      'cappy_phrase', p_id::text, pg_catalog.jsonb_build_object('before',old_row,'after',null));
    return;
  end if;

  select * into old_row from public.cappy_phrases
    where id = p_id and phrase_group = p_group and is_active;
  if not found then raise exception 'Phrase not found'; end if;

  update public.cappy_phrases set
    text = private.trim_cappy_phrase(p_text)
  where id = p_id returning * into new_row;
  if new_row is not distinct from old_row then return; end if;

  update private.cappy_phrase_groups set revision = revision + 1 where phrase_group = p_group;
  perform private.write_audit_log('cappy_phrase.updated',
    'cappy_phrase', p_id::text, pg_catalog.jsonb_build_object('before',old_row,'after',new_row));
end;
$$;

-- Add accepts one or many lines. Only Edit all may permanently delete omitted lines.
create or replace function private.save_cappy_phrase_batch(
  p_group text, p_expected_revision bigint, p_mode text, p_phrases text[]
) returns table (added integer, removed integer)
language plpgsql security definer set search_path = '' as $$
declare
  desired text[];
  added_ids bigint[];
  removed_ids bigint[];
begin
  perform private.lock_cappy_phrase_group(p_group, p_expected_revision);
  if p_mode is null or p_mode not in ('add','edit_all') or p_phrases is null then
    raise exception 'Invalid phrase batch';
  end if;

  select coalesce(pg_catalog.array_agg(clean order by first_line), '{}'::text[]) into desired
  from (
    select private.trim_cappy_phrase(line) as clean, min(n) as first_line
    from pg_catalog.unnest(p_phrases) with ordinality as lines(line,n)
    group by private.trim_cappy_phrase(line)
  ) distinct_lines where clean <> '';

  if p_mode = 'edit_all' then
    with deleted_rows as (
      delete from public.cappy_phrases
      where phrase_group = p_group and is_active and not (text = any(desired))
      returning id
    ) select pg_catalog.array_agg(id) into removed_ids from deleted_rows;
  end if;

  with inserted as (
    insert into public.cappy_phrases (phrase_group,text)
    select p_group, line from pg_catalog.unnest(desired) as lines(line)
    where not exists (select 1 from public.cappy_phrases p
      where p.phrase_group = p_group and p.is_active and p.text = line)
    returning id
  ) select pg_catalog.array_agg(id) into added_ids from inserted;

  added := coalesce(pg_catalog.cardinality(added_ids),0);
  removed := coalesce(pg_catalog.cardinality(removed_ids),0);
  if added + removed > 0 then
    update private.cappy_phrase_groups set revision = revision + 1 where phrase_group = p_group;
    perform private.write_audit_log(
      case when p_mode = 'add' then 'cappy_phrase.batch_added' else 'cappy_phrase.group_replaced' end,
      'cappy_phrase', p_group, pg_catalog.jsonb_build_object(
        'added_ids',added_ids,'removed_ids',removed_ids));
  end if;
  return next;
end;
$$;

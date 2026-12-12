-- The shipped avatar catalog is the allowlist. Keep it in sync when adding assets.
alter table public.officers
  add column avatar_key text,
  add column avatar_bg text,
  add constraint officers_avatar_preference_check check (
    (avatar_key is null and avatar_bg is null)
    or (
      avatar_key is not null and avatar_bg is not null
      and avatar_key in (
        'classic', 'coder', 'coffee', 'scholar', 'gamer', 'nerd', 'robot', 'sleepy', 'hacker', 'scientist',
        'chef', 'doctor', 'firefighter', 'astronaut', 'detective', 'artist', 'pilot', 'builder', 'musician', 'judge',
        'soccer', 'basketball', 'baseball', 'tennis', 'boxer', 'skater', 'swimmer', 'football', 'karate', 'cyclist',
        'cool', 'party', 'yuzu', 'cowboy', 'beanie', 'bucket', 'sombrero', 'flower', 'crown', 'heart',
        'wizard', 'pirate', 'ninja', 'knight', 'viking', 'santa', 'pumpkin', 'alien', 'sprout', 'samurai'
      )
      and avatar_bg ~ '^#[0-9a-fA-F]{6}$'
    )
  );

-- Existing Officer SELECT policies already govern avatar visibility.
-- Only the active owner or an active Admin may change these fields.
create function public.save_officer_avatar(
  p_officer_id bigint,
  p_avatar_key text default null,
  p_avatar_bg text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  old_avatar_key text;
  old_avatar_bg text;
  new_avatar_bg text := pg_catalog.lower(p_avatar_bg);
begin
  select avatar_key, avatar_bg into old_avatar_key, old_avatar_bg
  from public.officers
  where id = p_officer_id and (
    (auth_user_id = (select auth.uid()) and status = 'active')
    or (select private.current_is_admin())
  )
  for update;

  if not found then
    raise exception 'You may only change your own Officer avatar unless you are an active Admin' using errcode = '42501';
  end if;

  if (old_avatar_key, old_avatar_bg) is distinct from (p_avatar_key, new_avatar_bg) then
    update public.officers
    set avatar_key = p_avatar_key, avatar_bg = new_avatar_bg
    where id = p_officer_id;

    perform private.write_audit_log(
      'officer.avatar_updated', 'officer', p_officer_id::text,
      pg_catalog.jsonb_build_object(
        'before', pg_catalog.jsonb_build_object('avatar_key', old_avatar_key, 'avatar_bg', old_avatar_bg),
        'after', pg_catalog.jsonb_build_object('avatar_key', p_avatar_key, 'avatar_bg', new_avatar_bg)
      )
    );
  end if;
end;
$$;

revoke all on function public.save_officer_avatar(bigint, text, text) from public, anon, authenticated;
grant execute on function public.save_officer_avatar(bigint, text, text) to authenticated;

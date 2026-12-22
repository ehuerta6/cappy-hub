-- One lock and monotonic revision per group. All writers lock the group
-- before touching its phrases, including individual edits and restores.
create table private.cappy_phrase_groups (
  phrase_group text primary key check (phrase_group in ('regular', 'dizzy')),
  revision bigint not null default 1
);
revoke all on private.cappy_phrase_groups from public, anon, authenticated;
insert into private.cappy_phrase_groups (phrase_group) values ('regular'), ('dizzy');

-- Match the editor's String.trim(), including non-breaking spaces.
create function private.trim_cappy_phrase(value text)
returns text language sql immutable strict set search_path = '' as $$
  select pg_catalog.btrim(value, E' \t\n\r\f\013\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')
$$;
revoke all on function private.trim_cappy_phrase(text) from public, anon, authenticated;

create table public.cappy_phrases (
  id bigint generated always as identity primary key,
  phrase_group text not null references private.cappy_phrase_groups(phrase_group),
  text text not null check (text <> '' and text = private.trim_cappy_phrase(text)
    and text !~ E'[\r\n]'),
  is_active boolean not null default true
);
create unique index cappy_phrases_active_group_text_uidx
  on public.cappy_phrases (phrase_group, text) where is_active;

alter table public.cappy_phrases enable row level security;
revoke all on public.cappy_phrases from public, anon, authenticated;
grant select on public.cappy_phrases to authenticated;
create policy "Admins can read the Cappy phrase catalog" on public.cappy_phrases
  for select to authenticated using ((select private.current_is_admin()));

-- The only signed-out read. Return at most two rows even above the API row
-- limit. No caller-controlled arguments, administrative fields or private grants.
create function public.get_active_cappy_phrases()
returns table (phrase_group text, phrases text[])
language sql stable security definer set search_path = '' as $$
  select p.phrase_group, pg_catalog.array_agg(p.text order by p.id)
  from public.cappy_phrases p where p.is_active group by p.phrase_group
$$;
revoke all on function public.get_active_cappy_phrases() from public;
grant execute on function public.get_active_cappy_phrases() to anon, authenticated;

-- A single snapshot binds each complete list to the revision being reviewed,
-- including an empty group. Never fetch the revision in a separate request.
create function private.get_cappy_phrase_catalog(p_active boolean)
returns table (phrase_group text, revision bigint, phrases jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.current_is_admin() then raise exception 'Admin required'; end if;
  return query
    select g.phrase_group, g.revision, coalesce(
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',p.id,'text',p.text)
        order by p.id) filter (where p.id is not null), '[]'::jsonb)
    from private.cappy_phrase_groups g left join public.cappy_phrases p
      on p.phrase_group = g.phrase_group and p.is_active = p_active
    group by g.phrase_group, g.revision;
end;
$$;

create function public.get_cappy_phrase_catalog(p_active boolean)
returns table (phrase_group text, revision bigint, phrases jsonb)
language sql stable security invoker set search_path = '' as $$
  select * from private.get_cappy_phrase_catalog(p_active)
$$;

create function private.lock_cappy_phrase_group(p_group text, p_expected_revision bigint)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  current_revision bigint;
begin
  if not private.current_is_admin() then raise exception 'Admin required'; end if;
  select revision into current_revision from private.cappy_phrase_groups
    where phrase_group = p_group for update;
  if not found then raise exception 'Invalid phrase group'; end if;
  if current_revision is distinct from p_expected_revision then
    raise exception 'Cappy phrases changed' using errcode = '40001';
  end if;
end;
$$;
revoke all on function private.lock_cappy_phrase_group(text,bigint) from public, anon, authenticated;

create function private.change_cappy_phrase(
  p_group text, p_expected_revision bigint, p_id bigint, p_operation text, p_text text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  old_row public.cappy_phrases;
  new_row public.cappy_phrases;
begin
  perform private.lock_cappy_phrase_group(p_group, p_expected_revision);
  if p_operation is null or p_operation not in ('update','delete','restore') then
    raise exception 'Invalid phrase operation';
  end if;
  select * into old_row from public.cappy_phrases
    where id = p_id and phrase_group = p_group and is_active = (p_operation <> 'restore');
  if not found then raise exception 'Phrase not found'; end if;

  update public.cappy_phrases set
    text = case when p_operation = 'update' then private.trim_cappy_phrase(p_text) else text end,
    is_active = p_operation <> 'delete'
  where id = p_id returning * into new_row;
  if new_row is not distinct from old_row then return; end if;

  update private.cappy_phrase_groups set revision = revision + 1 where phrase_group = p_group;
  perform private.write_audit_log('cappy_phrase.' || p_operation || 'd',
    'cappy_phrase', p_id::text, pg_catalog.jsonb_build_object('before',old_row,'after',new_row));
end;
$$;

create function public.change_cappy_phrase(
  p_group text, p_expected_revision bigint, p_id bigint, p_operation text, p_text text
) returns void language sql security invoker set search_path = '' as $$
  select private.change_cappy_phrase(p_group,p_expected_revision,p_id,p_operation,p_text)
$$;

-- Add accepts one or many lines. Only Edit all may retire omitted lines.
create function private.save_cappy_phrase_batch(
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
    with retired as (
      update public.cappy_phrases set is_active = false
      where phrase_group = p_group and is_active and not (text = any(desired))
      returning id
    ) select pg_catalog.array_agg(id) into removed_ids from retired;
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

create function public.save_cappy_phrase_batch(
  p_group text, p_expected_revision bigint, p_mode text, p_phrases text[]
) returns table (added integer, removed integer)
language sql security invoker set search_path = '' as $$
  select * from private.save_cappy_phrase_batch(p_group,p_expected_revision,p_mode,p_phrases)
$$;

revoke all on function
  private.get_cappy_phrase_catalog(boolean), public.get_cappy_phrase_catalog(boolean),
  private.change_cappy_phrase(text,bigint,bigint,text,text), public.change_cappy_phrase(text,bigint,bigint,text,text),
  private.save_cappy_phrase_batch(text,bigint,text,text[]), public.save_cappy_phrase_batch(text,bigint,text,text[])
from public, anon, authenticated;
grant execute on function
  private.get_cappy_phrase_catalog(boolean), public.get_cappy_phrase_catalog(boolean),
  private.change_cappy_phrase(text,bigint,bigint,text,text), public.change_cappy_phrase(text,bigint,bigint,text,text),
  private.save_cappy_phrase_batch(text,bigint,text,text[]), public.save_cappy_phrase_batch(text,bigint,text,text[])
to authenticated;

-- Preserve all 158 existing Regular phrases and 3 Dizzy reactions on fresh installs and upgrades.
insert into public.cappy_phrases (phrase_group, text)
values
  ('regular', 'i wanna scratch my butt'),
  ('regular', 'brain empty, only grass'),
  ('regular', 'did i leave the oven on'),
  ('regular', 'thinking about a really cool rock'),
  ('regular', 'my single braincell is buffering'),
  ('regular', 'i could destroy a tangerine right now'),
  ('regular', 'standing here on purpose'),
  ('regular', 'forgot why i walked into this div'),
  ('regular', 'if i don''t move, nobody assigns me tasks'),
  ('regular', 'staring respectfully'),
  ('regular', 'what if grass was blue'),
  ('regular', 'forgot to blink for 4 minutes'),
  ('regular', 'eating a leaf at 2am'),
  ('regular', 'mentally in a hot spring'),
  ('regular', 'yuzu on my head, problems behind me'),
  ('regular', 'zero survival instincts, 100% vibes'),
  ('regular', 'please do not inspect element me'),
  ('regular', 'i pay zero rent in this card'),
  ('regular', 'am i a gif? no. i am still.'),
  ('regular', 'who put me on top of this border'),
  ('regular', 'lowkey just here for the free pizza'),
  ('regular', 'currently dissociating in 8-bit'),
  ('regular', 'my knees click when i stand up'),
  ('regular', 'suspiciously quiet in here'),
  ('regular', 'did you know capybaras can sleep underwater?'),
  ('regular', 'did you know my teeth never stop growing?'),
  ('regular', 'did you know birds literally use us as ubers?'),
  ('regular', 'did you know ''hydrochoerus'' means water pig?'),
  ('regular', 'did you know i can sprint 35 km/h? i just don''t.'),
  ('regular', 'did you know capybaras make their own sunscreen?'),
  ('regular', 'did you know i can hold my breath for 5 minutes?'),
  ('regular', 'did you know capybaras eat 8 lbs of grass a day?'),
  ('regular', 'did you know capybaras digest their grass twice?'),
  ('regular', 'did you know capybaras purr like giant cats?'),
  ('regular', 'did you know capybaras bark when startled?'),
  ('regular', 'did you know i have webbed feet?'),
  ('regular', 'did you know capybaras whistle to talk?'),
  ('regular', 'did you know we''re basically huge guinea pigs?'),
  ('regular', 'did you know baby capybaras can swim at birth?'),
  ('regular', 'did you know we live in squads of 10 to 20?'),
  ('regular', 'you lost hella aura bro'),
  ('regular', '+1000 aura'),
  ('regular', 'tung tung tung sahur'),
  ('regular', 'skibidi dop dop dop yes yes'),
  ('regular', '67'),
  ('regular', 'mogged'),
  ('regular', 'chopped'),
  ('regular', 'hmmm that''s a tricky one'),
  ('regular', 'tuple'),
  ('regular', 'malloc'),
  ('regular', 'mutex'),
  ('regular', 'what if soup was dry'),
  ('regular', 'chat is this real'),
  ('regular', 'amogus'),
  ('regular', 'bing chilling'),
  ('regular', 'ok i pull up'),
  ('regular', 'just a chill guy'),
  ('regular', 'silently mewing'),
  ('regular', 'tralalero tralala'),
  ('regular', 'bombardiro crocodilo'),
  ('regular', 'it''s joever. wait. we are so back'),
  ('regular', 'we are so cooked (respectfully)'),
  ('regular', 'locked in. do not perceive the capybara'),
  ('regular', 'low cortisol capybara mode'),
  ('regular', 'nah i''d win'),
  ('regular', 'valid crashout'),
  ('regular', 'type shi'),
  ('regular', 'bro is onto nothing'),
  ('regular', 'standing on business (sitting actually)'),
  ('regular', 'aura farming in the admin panel'),
  ('regular', 'unemployed friend at 2pm'),
  ('regular', 'me when i lie'),
  ('regular', 'that''s crazy bro (didn''t read)'),
  ('regular', 'who up pondering they orb'),
  ('regular', 'my bad gang'),
  ('regular', 'twin'),
  ('regular', 'bro thinks he''s him'),
  ('regular', 'not too much on me'),
  ('regular', 'clock it'),
  ('regular', 'no shot'),
  ('regular', 'holy airball'),
  ('regular', 'son i''m crine'),
  ('regular', 'put the fries in the bag bro'),
  ('regular', 'who is we? like nintendo wii?'),
  ('regular', 'unc status reached'),
  ('regular', 'zero motion today'),
  ('regular', 'nonchalant final boss'),
  ('regular', 'bro visited his friend'),
  ('regular', 'this feels performative'),
  ('regular', 'icl vro i''m tired'),
  ('regular', 'trigger warning: job application'),
  ('regular', 'stop glazing the compiler'),
  ('regular', 'skill issue i fear'),
  ('regular', 'soft-blocking my responsibilities'),
  ('regular', 'doommaxxing on main'),
  ('regular', 'okay brochacho'),
  ('regular', 'boiiiiiiiiiii'),
  ('regular', 'tiki tiki tikiiii'),
  ('regular', 'fix this no mistakes'),
  ('regular', 'make no mistakes i will watch'),
  ('regular', 'you''re absolutely right! (deletes prod)'),
  ('regular', 'accept all changes and pray'),
  ('regular', 'cursor tab tab tab'),
  ('regular', 'great catch! let me break 3 other files'),
  ('regular', 'fix this. do not touch any other file.'),
  ('regular', 'adding "no mistakes" to my 400-line claude.md'),
  ('regular', 'ultrathink harder, my grade depends on this'),
  ('regular', 'i will tip $200 if this compiles first try'),
  ('regular', 'typing "pls" to a gpu cluster at 2am'),
  ('regular', 'updating .cursorrules like it''s gonna read it'),
  ('regular', 'apologies for the confusion! (sends same bug)'),
  ('regular', 'i see the issue now! (has not read the file)'),
  ('regular', '// rest of your code goes here'),
  ('regular', 'api integration complete (it''s a hardcoded mock)'),
  ('regular', 'all tests pass (i deleted the failing ones)'),
  ('regular', 'you''re right, that package doesn''t exist!'),
  ('regular', '--dangerously-skip-permissions and good vibes'),
  ('regular', 'burned 2m tokens fixing a missing semicolon'),
  ('regular', 'compacting context... forgets the whole repo'),
  ('regular', 'hit my 5-hour limit halfway through a refactor'),
  ('regular', 'agent asked "did you delete src/?" (it did)'),
  ('regular', '4 agents running, 0 humans reading the diff'),
  ('regular', 'my undo button is git reset --hard head'),
  ('regular', 'watching the terminal cook while i stare blankly'),
  ('regular', 'imagine actually reading code in big 2026'),
  ('regular', 'left "generated with claude code" in the commit'),
  ('regular', 'another purple gradient shadcn landing page'),
  ('regular', '900-line pr for a typo. lgtm, ship it.'),
  ('regular', 'em dashes in the code comments. dead giveaway.'),
  ('regular', 'tab-completed my degree, now it''s a whiteboard'),
  ('regular', 'no one knows how it works, not even the model'),
  ('regular', 'L + ratio + time limit exceeded'),
  ('regular', 'let him cook (he is using a hashmap)'),
  ('regular', '-1000 aura for forgetting the base case'),
  ('regular', 'trying to act nonchalant after a segfault'),
  ('regular', 'that edge case is literal rage bait'),
  ('regular', 'lowkenuinely forgot how dfs works'),
  ('regular', 'not a clanker, just a pixel rodent'),
  ('regular', 'zero ai slop. 100% artisanal bugs'),
  ('regular', 'we got cappy hub before gta 6'),
  ('regular', 'nihilist penguin walking away from java'),
  ('regular', 'two sum? six seven'),
  ('regular', '0.1 + 0.2 !== 0.3'),
  ('regular', 'O(n!) seems fine to me'),
  ('regular', 'did you know this site is 1% sugar?'),
  ('regular', 'git push --force (don''t)'),
  ('regular', 'git blame says it wasn''t me'),
  ('regular', 'turing complete!'),
  ('regular', 'keyboard compatible!'),
  ('regular', 'still waiting on that PR review'),
  ('regular', 'probably a race condition'),
  ('regular', 'who wrote this? oh. me.'),
  ('regular', 'it compiled on the first try (scary)'),
  ('regular', 'undefined is not a function'),
  ('regular', 'rm -rf node_modules and pray'),
  ('regular', 'also try terraria!'),
  ('regular', 'reticulating splines'),
  ('regular', '100% organic pixels'),
  ('dizzy', 'bro stop clicking me i''m dizzy'),
  ('dizzy', 'too many thoughts, brain overheating'),
  ('dizzy', 'hold on the pixels are spinning');

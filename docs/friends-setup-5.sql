-- Zruxr: developer profile. Run this AFTER friends-setup-4.sql.
-- Open the file, press Ctrl+A to copy everything inside it, paste it into Supabase > SQL Editor, and press Run.
-- It is safe to run twice.
--
-- It adds a "developer" flag that only YOU can switch on, from this SQL Editor. Nobody can give it to
-- themselves from the app: the app has no way to write it. A flagged account gets a Developer tag, a special
-- badge and the exclusive "dev" banner on its profile card.
--
-- To flag your account, run this on its own (change the name to your Zruxr username):
--   update public.profiles set is_dev = true where lower(username) = lower('YOUR_USERNAME');

alter table public.profiles add column if not exists is_dev boolean not null default false;

-- Lets the app ask whether the signed-in account is flagged (to offer the dev banner).
create or replace function public.friends_is_dev()
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select coalesce((select is_dev from public.profiles where user_id = auth.uid()), false);
$$;

create or replace function public.friends_set_profile(p_bio text, p_banner text, p_accent text, p_showcase jsonb, p_badges jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  bio text := left(regexp_replace(coalesce(p_bio, ''), '[[:cntrl:]]', ' ', 'g'), 140);
  banner text := coalesce(p_banner, 'dusk');
  accent text := coalesce(p_accent, '#7aa2ff');
  show_arr jsonb := '[]'::jsonb;
  badge_arr jsonb := '[]'::jsonb;
  el jsonb;
  dev boolean;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if banner !~ '^[a-z0-9_]{1,20}$' then raise exception 'bad banner'; end if;
  if accent !~ '^#[0-9a-fA-F]{6}$' then raise exception 'bad colour'; end if;
  if jsonb_typeof(coalesce(p_showcase, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_badges, '[]'::jsonb)) <> 'array' then
    raise exception 'bad lists';
  end if;
  for el in select * from jsonb_array_elements(coalesce(p_showcase, '[]'::jsonb)) limit 3 loop
    if jsonb_typeof(el) = 'string' then
      show_arr := show_arr || to_jsonb(left(regexp_replace(el #>> '{}', '[[:cntrl:]]', ' ', 'g'), 60));
    end if;
  end loop;
  for el in select * from jsonb_array_elements(coalesce(p_badges, '[]'::jsonb)) limit 3 loop
    if jsonb_typeof(el) = 'string' and (el #>> '{}') ~ '^[a-z0-9_]{1,40}$' then
      badge_arr := badge_arr || el;
    end if;
  end loop;
  perform public.friends_ensure_profile();
  select is_dev into dev from public.profiles where user_id = uid;
  if banner = 'dev' and not coalesce(dev, false) then raise exception 'banner is not available'; end if;
  update public.profiles
     set card = jsonb_build_object('bio', bio, 'banner', banner, 'accent', accent, 'showcase', show_arr, 'badges', badge_arr)
   where user_id = uid;
end;
$$;

create or replace function public.friends_profile(friendship_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  f public.friendships%rowtype;
  p public.profiles%rowtype;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into f from public.friendships where id = friendship_id and uid in (requester, addressee) and status = 'accepted';
  if not found then return null; end if;
  select * into p from public.profiles where user_id = case when f.requester = uid then f.addressee else f.requester end;
  if not found then return null; end if;
  return jsonb_build_object(
    'username', p.username,
    'avatar_color', p.avatar_color,
    'avatar', p.avatar,
    'card', p.card,
    'dev', p.is_dev,
    'since', f.created_at,
    'shared', p.show_activity,
    'total_seconds', case when p.show_activity then p.total_play_seconds end,
    'library', case when p.show_activity then p.library else '[]'::jsonb end
  );
end;
$$;

revoke all on function public.friends_is_dev() from public, anon;
revoke all on function public.friends_set_profile(text, text, text, jsonb, jsonb) from public, anon;
revoke all on function public.friends_profile(uuid) from public, anon;
grant execute on function public.friends_is_dev() to authenticated;
grant execute on function public.friends_set_profile(text, text, text, jsonb, jsonb) to authenticated;
grant execute on function public.friends_profile(uuid) to authenticated;

notify pgrst, 'reload schema';

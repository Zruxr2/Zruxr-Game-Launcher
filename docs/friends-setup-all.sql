-- ============================================================================
-- ZRUXR FRIENDS: EVERYTHING IN ONE FILE
--
-- How to use it (about 1 minute):
--   1. Open your Supabase project and go to  SQL Editor  (left menu).
--   2. Press  New query.
--   3. Click inside the empty box, paste ALL of this file (Ctrl+A in this file, copy, paste).
--   4. Press  Run.  You should see "Success. No rows returned".
--
-- It is safe to run again whenever you want, for example after an update.
-- It sets up: friends and requests, profile pictures, messages (with Seen and notifications),
-- profile cards, the developer flag, and the Messages inbox.
-- ============================================================================


-- ############################ friends-setup.sql ############################
-- ============================================================================
-- Zruxr Friends: database setup
-- Run this ONCE in Supabase: open your project, go to SQL Editor, press
-- "New query", paste everything below, press Run. It is safe to run again.
--
-- How it stays private:
--  * Row Level Security is switched on and there are NO open policies, so the
--    public key in the app cannot read or change these tables directly.
--  * Everything goes through the functions at the bottom. Each one only ever
--    returns what the signed-in person is allowed to see (their own friends,
--    and only what those friends chose to share).
--  * People can't browse other users. The only way to find someone is to send
--    a request to their exact username, and the answer never says whether the
--    name exists but has requests turned off.
-- ============================================================================

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  show_activity boolean not null default true,   -- friends may see what I'm playing
  allow_requests boolean not null default true,  -- people may send me requests
  now_playing text,
  now_playing_at timestamptz,
  last_game text,
  last_played timestamptz,
  total_play_seconds bigint not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_username_key on public.profiles (lower(username));

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester <> addressee)
);
-- one friendship per pair of people, whichever way round the request went
create unique index if not exists friendships_pair_key
  on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee_idx on public.friendships (addressee);
create index if not exists friendships_requester_idx on public.friendships (requester);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
revoke all on table public.profiles from anon, authenticated;
revoke all on table public.friendships from anon, authenticated;
-- (no policies on purpose: only the functions below can touch these tables)

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Makes sure the signed-in person has a profile. The username is the part of their login before the "@".
create or replace function public.friends_ensure_profile()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  uname text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select lower(split_part(email, '@', 1)) into uname from auth.users where id = uid;
  if uname is null or uname = '' then raise exception 'no username'; end if;
  insert into public.profiles (user_id, username) values (uid, uname)
  on conflict (user_id) do nothing;
end;
$$;

-- Everything the Friends page needs, in one call.
create or replace function public.friends_overview()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  me jsonb;
  fr jsonb;
  inc jsonb;
  outg jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.friends_ensure_profile();

  select jsonb_build_object('username', username, 'show_activity', show_activity, 'allow_requests', allow_requests)
    into me from public.profiles where user_id = uid;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', f.id,
      'username', p.username,
      -- "playing" only counts if the game reported itself in the last 3 minutes
      'playing', case when p.show_activity and p.now_playing is not null and p.now_playing_at > now() - interval '3 minutes' then p.now_playing end,
      'last_game', case when p.show_activity then p.last_game end,
      'last_played', case when p.show_activity then p.last_played end,
      'total_seconds', case when p.show_activity then p.total_play_seconds end
    ) order by lower(p.username)), '[]'::jsonb)
    into fr
    from public.friendships f
    join public.profiles p on p.user_id = case when f.requester = uid then f.addressee else f.requester end
   where f.status = 'accepted' and uid in (f.requester, f.addressee);

  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'username', p.username) order by f.created_at), '[]'::jsonb)
    into inc
    from public.friendships f join public.profiles p on p.user_id = f.requester
   where f.addressee = uid and f.status = 'pending';

  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'username', p.username) order by f.created_at), '[]'::jsonb)
    into outg
    from public.friendships f join public.profiles p on p.user_id = f.addressee
   where f.requester = uid and f.status = 'pending';

  return jsonb_build_object('me', me, 'friends', fr, 'incoming', inc, 'outgoing', outg);
end;
$$;

-- Send a friend request by exact username. Returns one word:
-- sent | accepted (they had already asked you) | already_friends | already_sent | self | not_found | rate_limited
create or replace function public.friends_send_request(target text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  tid uuid;
  ex public.friendships%rowtype;
  recent int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.friends_ensure_profile();
  target := lower(trim(coalesce(target, '')));
  if target = '' or length(target) > 40 then return 'not_found'; end if;

  select user_id into tid from public.profiles where lower(username) = target;
  if tid is null then return 'not_found'; end if;
  if tid = uid then return 'self'; end if;

  select * into ex from public.friendships
   where least(requester, addressee) = least(uid, tid) and greatest(requester, addressee) = greatest(uid, tid);
  if found then
    if ex.status = 'accepted' then return 'already_friends'; end if;
    if ex.requester = uid then return 'already_sent'; end if;
    update public.friendships set status = 'accepted' where id = ex.id; -- they asked first: that's a yes
    return 'accepted';
  end if;

  -- people who turned requests off look exactly like people who don't exist
  if not (select allow_requests from public.profiles where user_id = tid) then return 'not_found'; end if;

  select count(*) into recent from public.friendships where requester = uid and created_at > now() - interval '1 hour';
  if recent >= 20 then return 'rate_limited'; end if;

  insert into public.friendships (requester, addressee) values (uid, tid);
  return 'sent';
end;
$$;

-- Accept or decline a request somebody sent you.
create or replace function public.friends_respond(request_id uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  if accept then
    update public.friendships set status = 'accepted'
     where id = request_id and addressee = uid and status = 'pending';
  else
    delete from public.friendships where id = request_id and addressee = uid and status = 'pending';
  end if;
end;
$$;

-- Remove a friend, or cancel a request you sent. Either person can do it.
create or replace function public.friends_remove(friendship_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  delete from public.friendships where id = friendship_id and uid in (requester, addressee);
end;
$$;

-- Privacy switches.
create or replace function public.friends_set_privacy(p_show_activity boolean, p_allow_requests boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.friends_ensure_profile();
  update public.profiles
     set show_activity = coalesce(p_show_activity, show_activity),
         allow_requests = coalesce(p_allow_requests, allow_requests),
         -- turning activity off also wipes what was already shown
         now_playing = case when p_show_activity is false then null else now_playing end
   where user_id = uid;
end;
$$;

-- The app reports what you're playing (or that you stopped) and your total play time.
create or replace function public.friends_presence(p_game text, p_playing boolean, p_total bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  g text := nullif(left(trim(coalesce(p_game, '')), 100), '');
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.friends_ensure_profile();
  update public.profiles set
    now_playing = case when p_playing and g is not null then g else null end,
    now_playing_at = case when p_playing and g is not null then now() else null end,
    last_game = coalesce(g, last_game),
    last_played = case when g is not null then now() else last_played end,
    total_play_seconds = least(greatest(coalesce(p_total, total_play_seconds), 0), 1000000000)
  where user_id = uid;
end;
$$;

-- Only signed-in people may call these (not the anonymous public key).
revoke all on function public.friends_ensure_profile() from public, anon;
revoke all on function public.friends_overview() from public, anon;
revoke all on function public.friends_send_request(text) from public, anon;
revoke all on function public.friends_respond(uuid, boolean) from public, anon;
revoke all on function public.friends_remove(uuid) from public, anon;
revoke all on function public.friends_set_privacy(boolean, boolean) from public, anon;
revoke all on function public.friends_presence(text, boolean, bigint) from public, anon;
grant execute on function public.friends_ensure_profile() to authenticated;
grant execute on function public.friends_overview() to authenticated;
grant execute on function public.friends_send_request(text) to authenticated;
grant execute on function public.friends_respond(uuid, boolean) to authenticated;
grant execute on function public.friends_remove(uuid) to authenticated;
grant execute on function public.friends_set_privacy(boolean, boolean) to authenticated;
grant execute on function public.friends_presence(text, boolean, bigint) to authenticated;

-- Tell Supabase's API to notice the new functions right away.
notify pgrst, 'reload schema';

-- ############################ friends-setup-2.sql ############################
-- ============================================================================
-- Zruxr Friends: upgrade 2
-- Run this ONCE in Supabase (SQL Editor > New query > paste > Run), AFTER
-- friends-setup.sql. Safe to run again.
--
-- Adds: block list, invite to play, Busy/Invisible status, profile colour,
-- game library sharing (for profile card + compare games).
-- Same privacy rules as before: tables are locked, only these functions work,
-- and friends only ever see what you chose to share.
-- ============================================================================

alter table public.profiles add column if not exists status text not null default 'online';
alter table public.profiles add column if not exists avatar_color text;
alter table public.profiles add column if not exists library jsonb not null default '[]'::jsonb;
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check check (status in ('online', 'busy', 'invisible'));

create table if not exists public.friend_blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists friend_blocks_blocked_idx on public.friend_blocks (blocked);

create table if not exists public.friend_invites (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references auth.users (id) on delete cascade,
  recipient uuid not null references auth.users (id) on delete cascade,
  game text not null,
  created_at timestamptz not null default now()
);
create index if not exists friend_invites_recipient_idx on public.friend_invites (recipient);
create index if not exists friend_invites_sender_idx on public.friend_invites (sender, created_at);

alter table public.friend_blocks enable row level security;
alter table public.friend_invites enable row level security;
revoke all on table public.friend_blocks from anon, authenticated;
revoke all on table public.friend_invites from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Everything the Friends page needs (replaces the old version)
-- ---------------------------------------------------------------------------
create or replace function public.friends_overview()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  me jsonb;
  fr jsonb;
  inc jsonb;
  outg jsonb;
  blk jsonb;
  inv jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.friends_ensure_profile();

  select jsonb_build_object('username', username, 'show_activity', show_activity, 'allow_requests', allow_requests,
                            'status', status, 'avatar_color', avatar_color)
    into me from public.profiles where user_id = uid;

  -- friends who chose Invisible look offline: no "playing", no last game
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', f.id,
      'username', p.username,
      'status', case when p.status = 'invisible' then 'offline' else p.status end,
      'avatar_color', p.avatar_color,
      'playing', case when p.show_activity and p.status <> 'invisible' and p.now_playing is not null and p.now_playing_at > now() - interval '3 minutes' then p.now_playing end,
      'last_game', case when p.show_activity then p.last_game end,
      'last_played', case when p.show_activity and p.status <> 'invisible' then p.last_played end,
      'total_seconds', case when p.show_activity then p.total_play_seconds end
    ) order by lower(p.username)), '[]'::jsonb)
    into fr
    from public.friendships f
    join public.profiles p on p.user_id = case when f.requester = uid then f.addressee else f.requester end
   where f.status = 'accepted' and uid in (f.requester, f.addressee);

  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'username', p.username) order by f.created_at), '[]'::jsonb)
    into inc
    from public.friendships f join public.profiles p on p.user_id = f.requester
   where f.addressee = uid and f.status = 'pending';

  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'username', p.username) order by f.created_at), '[]'::jsonb)
    into outg
    from public.friendships f join public.profiles p on p.user_id = f.addressee
   where f.requester = uid and f.status = 'pending';

  select coalesce(jsonb_agg(jsonb_build_object('user_id', b.blocked, 'username', p.username) order by lower(p.username)), '[]'::jsonb)
    into blk
    from public.friend_blocks b join public.profiles p on p.user_id = b.blocked
   where b.blocker = uid;

  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'from', p.username, 'game', i.game, 'at', i.created_at) order by i.created_at desc), '[]'::jsonb)
    into inv
    from public.friend_invites i join public.profiles p on p.user_id = i.sender
   where i.recipient = uid and i.created_at > now() - interval '1 day';

  return jsonb_build_object('me', me, 'friends', fr, 'incoming', inc, 'outgoing', outg, 'blocked', blk, 'invites', inv);
end;
$$;

-- ---------------------------------------------------------------------------
-- Send a request (replaces the old version): blocked people look like "not found"
-- ---------------------------------------------------------------------------
create or replace function public.friends_send_request(target text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  tid uuid;
  ex public.friendships%rowtype;
  recent int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.friends_ensure_profile();
  target := lower(trim(coalesce(target, '')));
  if target = '' or length(target) > 40 then return 'not_found'; end if;

  select user_id into tid from public.profiles where lower(username) = target;
  if tid is null then return 'not_found'; end if;
  if tid = uid then return 'self'; end if;

  -- they blocked me: same answer as "no such person"
  if exists (select 1 from public.friend_blocks where blocker = tid and blocked = uid) then return 'not_found'; end if;
  -- I blocked them: tell me so I can unblock
  if exists (select 1 from public.friend_blocks where blocker = uid and blocked = tid) then return 'you_blocked'; end if;

  select * into ex from public.friendships
   where least(requester, addressee) = least(uid, tid) and greatest(requester, addressee) = greatest(uid, tid);
  if found then
    if ex.status = 'accepted' then return 'already_friends'; end if;
    if ex.requester = uid then return 'already_sent'; end if;
    update public.friendships set status = 'accepted' where id = ex.id;
    return 'accepted';
  end if;

  if not (select allow_requests from public.profiles where user_id = tid) then return 'not_found'; end if;

  select count(*) into recent from public.friendships where requester = uid and created_at > now() - interval '1 hour';
  if recent >= 20 then return 'rate_limited'; end if;

  insert into public.friendships (requester, addressee) values (uid, tid);
  return 'sent';
end;
$$;

-- ---------------------------------------------------------------------------
-- Block list
-- ---------------------------------------------------------------------------
-- Block the other person in a friendship or request (removes the friendship too).
create or replace function public.friends_block(friendship_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  f public.friendships%rowtype;
  other uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into f from public.friendships where id = friendship_id and uid in (requester, addressee);
  if not found then return; end if;
  other := case when f.requester = uid then f.addressee else f.requester end;
  insert into public.friend_blocks (blocker, blocked) values (uid, other) on conflict do nothing;
  delete from public.friendships where id = f.id;
  delete from public.friend_invites where (sender = uid and recipient = other) or (sender = other and recipient = uid);
end;
$$;

create or replace function public.friends_unblock(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  delete from public.friend_blocks where blocker = uid and blocked = p_user;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invite to play
-- ---------------------------------------------------------------------------
-- Returns: sent | not_friends | rate_limited
create or replace function public.friends_invite(friendship_id uuid, p_game text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  f public.friendships%rowtype;
  other uuid;
  g text := nullif(left(trim(coalesce(p_game, '')), 100), '');
  recent int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if g is null then return 'not_friends'; end if;
  select * into f from public.friendships where id = friendship_id and uid in (requester, addressee) and status = 'accepted';
  if not found then return 'not_friends'; end if;
  other := case when f.requester = uid then f.addressee else f.requester end;
  if exists (select 1 from public.friend_blocks where blocker = other and blocked = uid) then return 'not_friends'; end if;

  select count(*) into recent from public.friend_invites where sender = uid and created_at > now() - interval '1 hour';
  if recent >= 15 then return 'rate_limited'; end if;

  -- one open invite per friend: a new one replaces the old one
  delete from public.friend_invites where sender = uid and recipient = other;
  insert into public.friend_invites (sender, recipient, game) values (uid, other, g);
  return 'sent';
end;
$$;

create or replace function public.friends_dismiss_invite(invite_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  delete from public.friend_invites where id = invite_id and recipient = uid;
  delete from public.friend_invites where created_at < now() - interval '2 days'; -- tidy up
end;
$$;

-- ---------------------------------------------------------------------------
-- Status + profile colour
-- ---------------------------------------------------------------------------
create or replace function public.friends_set_status(p_status text, p_color text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.friends_ensure_profile();
  if p_status is not null and p_status not in ('online', 'busy', 'invisible') then raise exception 'bad status'; end if;
  if p_color is not null and p_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'bad colour'; end if;
  update public.profiles set
    status = coalesce(p_status, status),
    avatar_color = coalesce(p_color, avatar_color),
    now_playing = case when p_status = 'invisible' then null else now_playing end
  where user_id = uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Game library sharing: just names + seconds played, up to 300 games.
-- Only friends can see it, and only if "Show what I'm playing" is on.
-- ---------------------------------------------------------------------------
create or replace function public.friends_sync_library(p_library jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  clean jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_library is null or jsonb_typeof(p_library) <> 'array' then raise exception 'bad library'; end if;
  perform public.friends_ensure_profile();
  select coalesce(jsonb_agg(jsonb_build_object('n', n, 's', s)), '[]'::jsonb) into clean from (
    select left(trim(e ->> 'n'), 100) as n,
           least(greatest(coalesce((e ->> 's')::bigint, 0), 0), 100000000) as s
      from jsonb_array_elements(p_library) e
     where jsonb_typeof(e) = 'object' and coalesce(trim(e ->> 'n'), '') <> '' and (e ->> 's') ~ '^[0-9]{1,12}$'
     limit 300
  ) t;
  update public.profiles set library = clean where user_id = uid;
end;
$$;

-- A friend's profile card: top games and their game list (for "compare games").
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
    'since', f.created_at,
    'shared', p.show_activity,
    'total_seconds', case when p.show_activity then p.total_play_seconds end,
    'library', case when p.show_activity then p.library else '[]'::jsonb end
  );
end;
$$;

-- Only signed-in people may call these.
revoke all on function public.friends_overview() from public, anon;
revoke all on function public.friends_send_request(text) from public, anon;
revoke all on function public.friends_block(uuid) from public, anon;
revoke all on function public.friends_unblock(uuid) from public, anon;
revoke all on function public.friends_invite(uuid, text) from public, anon;
revoke all on function public.friends_dismiss_invite(uuid) from public, anon;
revoke all on function public.friends_set_status(text, text) from public, anon;
revoke all on function public.friends_sync_library(jsonb) from public, anon;
revoke all on function public.friends_profile(uuid) from public, anon;
grant execute on function public.friends_overview() to authenticated;
grant execute on function public.friends_send_request(text) to authenticated;
grant execute on function public.friends_block(uuid) to authenticated;
grant execute on function public.friends_unblock(uuid) to authenticated;
grant execute on function public.friends_invite(uuid, text) to authenticated;
grant execute on function public.friends_dismiss_invite(uuid) to authenticated;
grant execute on function public.friends_set_status(text, text) to authenticated;
grant execute on function public.friends_sync_library(jsonb) to authenticated;
grant execute on function public.friends_profile(uuid) to authenticated;

notify pgrst, 'reload schema';

-- ############################ friends-setup-3.sql ############################
-- ============================================================================
-- Zruxr Friends: upgrade 3
-- Run this ONCE in Supabase (SQL Editor > New query > paste > Run), AFTER
-- friends-setup.sql and friends-setup-2.sql. Safe to run again.
--
-- Adds: profile pictures and messages between friends.
--  * A profile picture is a tiny (96 x 96) image stored on your profile. Only accepted friends see it.
--  * Messages: text only, up to 500 characters, only between accepted friends. Nobody else can read them.
--    The server keeps the newest 300 per friendship and deletes anything older than 30 days.
--    Limit: 20 messages per minute per person. Blocking someone stops messages both ways.
-- Same privacy rules as before: the tables are locked and only these functions work.
-- ============================================================================

alter table public.profiles add column if not exists avatar text;

create table if not exists public.friend_messages (
  id uuid primary key default gen_random_uuid(),
  friendship uuid not null references public.friendships (id) on delete cascade,
  sender uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists friend_messages_thread_idx on public.friend_messages (friendship, created_at desc);
create index if not exists friend_messages_rate_idx on public.friend_messages (sender, created_at);
alter table public.friend_messages enable row level security;
revoke all on table public.friend_messages from anon, authenticated;

-- A tiny profile picture, as a data URL (jpeg or png, up to 40,000 characters). Null removes it.
create or replace function public.friends_set_avatar(p_avatar text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_avatar is not null and (length(p_avatar) > 40000 or p_avatar !~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/=]+$') then
    raise exception 'bad picture';
  end if;
  perform public.friends_ensure_profile();
  update public.profiles set avatar = p_avatar where user_id = uid;
end;
$$;

-- Send a message to an accepted friend. Returns: sent | empty | not_friends | rate_limited
create or replace function public.friends_send_message(p_friendship uuid, p_body text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  f public.friendships%rowtype;
  other uuid;
  msg text := left(trim(coalesce(p_body, '')), 500);
  recent int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if msg = '' then return 'empty'; end if;
  select * into f from public.friendships where id = p_friendship and uid in (requester, addressee) and status = 'accepted';
  if not found then return 'not_friends'; end if;
  other := case when f.requester = uid then f.addressee else f.requester end;
  if exists (select 1 from public.friend_blocks where (blocker = uid and blocked = other) or (blocker = other and blocked = uid)) then
    return 'not_friends';
  end if;
  select count(*) into recent from public.friend_messages where sender = uid and created_at > now() - interval '1 minute';
  if recent >= 20 then return 'rate_limited'; end if;
  insert into public.friend_messages (friendship, sender, body) values (f.id, uid, msg);
  delete from public.friend_messages where friendship = f.id and created_at < now() - interval '30 days';
  delete from public.friend_messages where id in (
    select id from public.friend_messages where friendship = f.id order by created_at desc offset 300);
  return 'sent';
end;
$$;

-- The newest 60 messages of a conversation, oldest first. Opening it marks the other person's messages as read.
create or replace function public.friends_messages(p_friendship uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  f public.friendships%rowtype;
  out jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into f from public.friendships where id = p_friendship and uid in (requester, addressee) and status = 'accepted';
  if not found then return '[]'::jsonb; end if;
  update public.friend_messages set read_at = now() where friendship = f.id and sender <> uid and read_at is null;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'mine', t.sender = uid, 'body', t.body, 'at', t.created_at) order by t.created_at), '[]'::jsonb)
    into out
    from (select * from public.friend_messages where friendship = f.id order by created_at desc limit 60) t;
  return out;
end;
$$;

-- ---------------------------------------------------------------------------
-- Replaced versions: now also carry the picture, and unread message counts
-- ---------------------------------------------------------------------------
create or replace function public.friends_overview()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  me jsonb;
  fr jsonb;
  inc jsonb;
  outg jsonb;
  blk jsonb;
  inv jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.friends_ensure_profile();

  select jsonb_build_object('username', username, 'show_activity', show_activity, 'allow_requests', allow_requests,
                            'status', status, 'avatar_color', avatar_color, 'avatar', avatar)
    into me from public.profiles where user_id = uid;

  -- friends who chose Invisible look offline: no "playing", no last game
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', f.id,
      'username', p.username,
      'status', case when p.status = 'invisible' then 'offline' else p.status end,
      'avatar_color', p.avatar_color,
      'avatar', p.avatar,
      'unread', (select count(*) from public.friend_messages m where m.friendship = f.id and m.sender <> uid and m.read_at is null),
      'playing', case when p.show_activity and p.status <> 'invisible' and p.now_playing is not null and p.now_playing_at > now() - interval '3 minutes' then p.now_playing end,
      'last_game', case when p.show_activity then p.last_game end,
      'last_played', case when p.show_activity and p.status <> 'invisible' then p.last_played end,
      'total_seconds', case when p.show_activity then p.total_play_seconds end
    ) order by lower(p.username)), '[]'::jsonb)
    into fr
    from public.friendships f
    join public.profiles p on p.user_id = case when f.requester = uid then f.addressee else f.requester end
   where f.status = 'accepted' and uid in (f.requester, f.addressee);

  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'username', p.username) order by f.created_at), '[]'::jsonb)
    into inc
    from public.friendships f join public.profiles p on p.user_id = f.requester
   where f.addressee = uid and f.status = 'pending';

  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'username', p.username) order by f.created_at), '[]'::jsonb)
    into outg
    from public.friendships f join public.profiles p on p.user_id = f.addressee
   where f.requester = uid and f.status = 'pending';

  select coalesce(jsonb_agg(jsonb_build_object('user_id', b.blocked, 'username', p.username) order by lower(p.username)), '[]'::jsonb)
    into blk
    from public.friend_blocks b join public.profiles p on p.user_id = b.blocked
   where b.blocker = uid;

  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'from', p.username, 'game', i.game, 'at', i.created_at) order by i.created_at desc), '[]'::jsonb)
    into inv
    from public.friend_invites i join public.profiles p on p.user_id = i.sender
   where i.recipient = uid and i.created_at > now() - interval '1 day';

  return jsonb_build_object('me', me, 'friends', fr, 'incoming', inc, 'outgoing', outg, 'blocked', blk, 'invites', inv);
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
    'since', f.created_at,
    'shared', p.show_activity,
    'total_seconds', case when p.show_activity then p.total_play_seconds end,
    'library', case when p.show_activity then p.library else '[]'::jsonb end
  );
end;
$$;

revoke all on function public.friends_set_avatar(text) from public, anon;
revoke all on function public.friends_send_message(uuid, text) from public, anon;
revoke all on function public.friends_messages(uuid) from public, anon;
revoke all on function public.friends_overview() from public, anon;
revoke all on function public.friends_profile(uuid) from public, anon;
grant execute on function public.friends_set_avatar(text) to authenticated;
grant execute on function public.friends_send_message(uuid, text) to authenticated;
grant execute on function public.friends_messages(uuid) to authenticated;
grant execute on function public.friends_overview() to authenticated;
grant execute on function public.friends_profile(uuid) to authenticated;

notify pgrst, 'reload schema';

-- ############################ friends-setup-4.sql ############################
-- Zruxr: profile cards (bio, banner, colour, showcase games, badges).
-- Run this AFTER friends-setup.sql, friends-setup-2.sql and friends-setup-3.sql.
-- Open the file, copy everything inside it, paste it into Supabase > SQL Editor, and press Run.
-- It is safe to run twice. Friends keeps working if you skip it; profiles just stay plain.

alter table public.profiles add column if not exists card jsonb;

-- Saves the card. Everything is checked here, whatever the app sends.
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
  update public.profiles
     set card = jsonb_build_object('bio', bio, 'banner', banner, 'accent', accent, 'showcase', show_arr, 'badges', badge_arr)
   where user_id = uid;
end;
$$;

-- A friend's profile now includes their card.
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
    'since', f.created_at,
    'shared', p.show_activity,
    'total_seconds', case when p.show_activity then p.total_play_seconds end,
    'library', case when p.show_activity then p.library else '[]'::jsonb end
  );
end;
$$;

revoke all on function public.friends_set_profile(text, text, text, jsonb, jsonb) from public, anon;
revoke all on function public.friends_profile(uuid) from public, anon;
grant execute on function public.friends_set_profile(text, text, text, jsonb, jsonb) to authenticated;
grant execute on function public.friends_profile(uuid) to authenticated;

notify pgrst, 'reload schema';

-- ############################ friends-setup-5.sql ############################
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

-- ############################ friends-setup-6.sql ############################
-- Zruxr Friends, part 6: message previews for notifications.
-- Run this once in Supabase: SQL Editor -> New query -> paste everything in this file -> Run.
-- It is safe to run more than once. Run friends-setup.sql to friends-setup-5.sql first.
--
-- Adds one function that returns the newest UNREAD message from each friend WITHOUT marking it read,
-- so the launcher can show "name: message" in a notification and the unread badge stays correct.

create or replace function public.friends_unread_preview()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'friendship', t.friendship,
             'username', t.username,
             'body', left(t.body, 200),
             'at', t.created_at,
             'count', t.n) order by t.created_at desc)
      from (
        select distinct on (m.friendship) m.friendship, p.username, m.body, m.created_at,
               (select count(*) from public.friend_messages x where x.friendship = m.friendship and x.sender <> uid and x.read_at is null) as n
          from public.friend_messages m
          join public.friendships f on f.id = m.friendship and f.status = 'accepted' and uid in (f.requester, f.addressee)
          join public.profiles p on p.user_id = m.sender
         where m.sender <> uid and m.read_at is null
         order by m.friendship, m.created_at desc
      ) t
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.friends_unread_preview() from public, anon;
grant execute on function public.friends_unread_preview() to authenticated;

notify pgrst, 'reload schema';

-- ############################ friends-setup-7.sql ############################
-- Zruxr Friends, part 7: "Seen" marks and a "New messages" line in chats.
-- Run this once in Supabase: SQL Editor -> New query -> paste everything in this file -> Run.
-- It is safe to run more than once. Run friends-setup.sql to friends-setup-6.sql first.
--
-- friends_messages now also says, for each message:
--   read -> when the other person read your message (so the chat can show "Seen 3:42 PM")
--   new  -> true if the message was unread when you opened the chat (so it can draw a "New messages" line)
-- Old versions of the launcher ignore the two extra fields, so nothing breaks if people haven't updated.

create or replace function public.friends_messages(p_friendship uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  f public.friendships%rowtype;
  fresh uuid[];
  out jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into f from public.friendships where id = p_friendship and uid in (requester, addressee) and status = 'accepted';
  if not found then return '[]'::jsonb; end if;

  select coalesce(array_agg(id), '{}') into fresh
    from public.friend_messages where friendship = f.id and sender <> uid and read_at is null;

  update public.friend_messages set read_at = now() where friendship = f.id and sender <> uid and read_at is null;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'mine', t.sender = uid, 'body', t.body, 'at', t.created_at,
           'read', case when t.sender = uid then t.read_at end,
           'new', t.id = any(fresh)) order by t.created_at), '[]'::jsonb)
    into out
    from (select * from public.friend_messages where friendship = f.id order by created_at desc limit 60) t;
  return out;
end;
$$;

revoke all on function public.friends_messages(uuid) from public, anon;
grant execute on function public.friends_messages(uuid) to authenticated;

notify pgrst, 'reload schema';

-- ############################ friends-setup-8.sql ############################
-- Zruxr Friends, part 8: the Messages inbox (last message from each friend).
-- Part of friends-setup-all.sql. Safe to run more than once.

create or replace function public.friends_inbox()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', t.id,
             'username', t.username,
             'body', left(t.body, 200),
             'at', t.at,
             'mine', t.mine,
             'unread', t.unread) order by t.at desc)
      from (
        select * from (
          select distinct on (m.friendship)
                 m.friendship as id,
                 p.username,
                 m.body,
                 m.created_at as at,
                 (m.sender = uid) as mine,
                 (select count(*) from public.friend_messages x
                   where x.friendship = m.friendship and x.sender <> uid and x.read_at is null) as unread
            from public.friend_messages m
            join public.friendships f on f.id = m.friendship and f.status = 'accepted' and uid in (f.requester, f.addressee)
            join public.profiles p on p.user_id = case when f.requester = uid then f.addressee else f.requester end
           order by m.friendship, m.created_at desc
        ) latest
        order by latest.at desc
        limit 60
      ) t
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.friends_inbox() from public, anon;
grant execute on function public.friends_inbox() to authenticated;

notify pgrst, 'reload schema';

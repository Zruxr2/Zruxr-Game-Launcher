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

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

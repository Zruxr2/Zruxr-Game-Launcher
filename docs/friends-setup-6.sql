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

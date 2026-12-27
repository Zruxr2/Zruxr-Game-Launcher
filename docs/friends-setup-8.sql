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

# Setting up Friends (one time, 3 minutes)

Friends runs on the same Supabase project that already handles accounts. The app side is built in; the server needs one file.

1. Open your project at [supabase.com](https://supabase.com) and go to **SQL Editor**.
2. Press **New query**.
3. Open [`friends-setup-all.sql`](friends-setup-all.sql). Click inside it, press **Ctrl+A** to select everything, then **Ctrl+C** to copy.
4. Click in the query box, press **Ctrl+V** to paste, then press **Run**. You should see "Success". It is safe to run again.
5. Open Zruxr, sign in, go to **Friends**.

That one file is everything. The numbered files (`friends-setup.sql` to `friends-setup-8.sql`) are the same thing in smaller pieces, kept only for reference. Don't run them as well.

If you copy the **file name** instead of what is inside the file, Supabase says "syntax error near docs/...". Copy the contents.

If Friends still says it isn't switched on, wait a minute and reopen the page (Supabase takes a moment to notice new functions).

**Developer profile (optional, only for the project owner).** Run this in a new query, with your Zruxr username in place of `YOUR_USERNAME`:

`update public.profiles set is_dev = true where lower(username) = lower('YOUR_USERNAME');`

## How it works

- Everyone gets a profile with their username. People find each other only by typing an **exact username**; there is no list of users to browse.
- A friend request must be accepted. If two people ask each other, they become friends right away.
- Friends see your **current game, last game and total hours**. Turn that off in **Friends, Privacy, Show what I'm playing**. **Allow friend requests** stops new people adding you.
- While a game runs, Zruxr tells the server once a minute. If it stops hearing from you for 3 minutes, you show as not playing.

## Profile cards

- In the app, press **Edit profile** on the Friends page. Pick a bio (140 characters), a banner, an accent colour, up to 3 showcase games and up to 3 achievements as badges.
- Friends see the card when they press **Profile** on your row.
- It needs [`friends-setup-4.sql`](friends-setup-4.sql) in Supabase, run after setup-3. Without it your card is saved on your PC and sent later.
- Only a short text, a banner name, a colour and a few names are sent. The server checks every one of them.

## Developer profile

The project owner can flag their own account so its profile card gets a **Developer** tag, a **Made Zruxr** badge and an exclusive animated banner.

1. Run `friends-setup-5.sql` once (copy everything inside it, paste it into the SQL Editor, press Run).
2. In the SQL Editor, run this on its own, with your Zruxr username in place of `YOUR_USERNAME`:
   `update public.profiles set is_dev = true where lower(username) = lower('YOUR_USERNAME');`
3. Open **Edit profile** in Zruxr. The new banner is the last one in the list.

Nobody can give this to themselves. The app has no way to write the flag, and the server refuses the banner for any account that isn't flagged. Setting `is_dev` back to `false` removes it.

## Pictures and messages

- Your profile picture is the one you already set. Zruxr shrinks it to 96 x 96 and shares it with your **accepted friends only**. Click your own picture on the Friends page to change it.
- **Message** opens a chat with a friend. Messages are plain text, up to 500 characters. No pictures, files or links are sent as anything but text.
- A notification says "<name> sent you a message" and never shows what it says. **Busy** mutes it, and so does turning notifications off.
- Limits: 20 messages a minute. Only the newest 300 messages per friendship are kept, and anything older than 30 days is deleted.
- **Block** or **Remove** stops messages both ways.

## Privacy and safety

- The tables have Row Level Security on with **no open policies**. The public key in the app cannot read them directly. Everything goes through functions that only return what the signed-in person may see.
- A person who turned requests off looks the same as a username that doesn't exist.
- Requests are limited to 20 per hour per person.
- **Block** removes the person and stops them finding or adding you (they just see "not found"). Unblock anytime from the Blocked list.
- Invites are limited to 15 per hour, and only go to accepted friends who haven't blocked you.
- **Invisible** makes you look offline and hides your current game. **Busy** is shown to friends and mutes your notifications.
- Profile cards and compare games share only game **names and hours** with accepted friends, and only while **Show what I'm playing** is on.

## Message notifications (optional)

Run `docs/friends-setup-all.sql` once, the same way as the others (Supabase, SQL Editor, New query, paste the whole file, Run). It lets Zruxr read the newest unread message without marking it read, so notifications can show what was written. Without it, notifications only say who wrote.

## Seen on messages (optional)

Run `docs/friends-setup-all.sql` once, the same way as the others (Supabase, SQL Editor, New query, paste the whole file, Run). Chats then show Sent / Seen under your latest message and a New messages line. Without it, chats work as before.

# Changelog

All notable changes to Zruxr are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

For versions before 1.2.4, see the [Releases](../../releases) page.

## [Unreleased]

## [4.0.0] - 2026-12-27

### Added

- **A new Friends page.** Sections for Friends, Messages, Activity, Requests and Privacy. Your profile sits on top with your picture, counts and status. Friends are grouped as Playing now and Everyone else, with search, bigger pictures, a status dot and a ⋯ menu (Invite, Block, Remove).
- **Messages list.** Your last chat with each friend, newest first, with a preview, the time and an unread count. Needs the server upgrade in `docs/friends-setup-all.sql`; without it only chats with new messages are listed.
- **Activity.** Who is playing right now and what your friends played in the last two weeks, with a "You have it" tag for games in your library.
- The Friends page remembers the section you were on.
- **One setup file for the server.** `docs/friends-setup-all.sql` replaces the numbered files. It is safe to run again.

### Docs

- **New README.** It now opens with the trailer, lists every feature that exists today (it still mentioned the removed Discover row), and has a Friends setup section, a shortcuts table and a short roadmap. The long "publish an update" guide moved to `docs/RELEASING.md`, and old "What's new" sections live in this changelog only.
- The trailer and the retro desktop cut are in `docs/media/`, each with a poster and a short preview GIF that the README shows.
- New pictures of Library, Friends, Messages, profile card, Downloads, game page, Ctrl+K, Stats, Settings and eight themes, all from the 4.0.0 look. The old ones that still showed the Tools tab are gone.

### Security

- Only the launcher's own window may call the app's functions (every IPC handler now checks who is asking).
- The hero Play button and the download button now put names and labels on the page as plain text, never as HTML.
- Checked and unchanged: sandbox and context isolation are on, the page policy blocks inline code and outside connections, navigation and new windows are blocked, file paths must come from the file dialogs, download links must be public https addresses, and the server tables are locked behind fixed, signed-in-only functions (checked on a real PostgreSQL 16).

## [3.5.4] - 2026-12-26

### Fixed

- Game names no longer show "Free Download", version tags or "Repack". New games are named cleanly, games already in your library are cleaned once when Zruxr starts, and friends' profiles, Stats and the Friends page show clean titles too. Names you typed yourself are left alone. The Downloads page still shows the original title.

## [3.5.3] - 2026-12-26

### Added

- **"Seen" on messages.** Under your latest message the chat now says Sent, then Seen with the time once your friend has read it. A "New messages" line shows where you left off, days are labelled Today and Yesterday, and a Jump to latest button appears if you're reading older messages when a new one arrives. Needs `docs/friends-setup-7.sql` in Supabase. Without it, chats work as before, just without Seen.
- **Sending feedback.** Your message appears right away as Sending. If it fails it says Not sent with Try again and Delete, instead of vanishing. A character counter shows when you're near the 500 limit.

### Fixed

- The Windows window buttons (minimise, maximise, close) are now clearly readable on every theme, including a custom one.
- In a short window (about 700 pixels high or less) the top panel is smaller, so the search row and your first games show without scrolling.
- A custom theme whose text colour is too close to its background no longer makes the app unreadable. Zruxr shows black or white text instead, and tells you.
- Friend checks can no longer overlap on a slow connection, which could have sent the same notification twice.
- Move game now checks again, after you pick the folder, that the game isn't running.
- The Download button says Download anyway when the drive doesn't have enough space.
- Game details no longer fail on old saved Steam info that lacks genres.
- Removed leftover code: the Discover feature, an old hover panel and made-up download counts.

## [3.5.2] - 2026-12-24

### Added

- **Friend popups.** Small cards slide in when a friend comes online or starts a game (with a "You own this" tag if you have it). Nothing to set up on the server. Turn them off in Settings, and they stay quiet while your status is Busy.
- **While you were away.** When you open Zruxr after a while, one card lists who played and for how long, with the game they played last. A friend who put in 3 hours or more also gets a "is really into ..." card. Playtime comes from the friend's total, so the game shown is their most recent one.
- **Message notifications.** A new message now shows a card with what your friend wrote and a Reply button, and a Windows notification with the same text when Zruxr isn't in front (click it to open that chat). Friends are checked every 20 seconds instead of every minute. There is a Settings switch to hide the message text. Run `docs/friends-setup-6.sql` once in Supabase to show the text; without it you still get "name sent you a message".

### Fixed

- Games downloaded from a source now keep the same cover in the Library that the Downloads page showed. The Library used a stricter search and gave up on titles the Downloads page could find.

## [3.5.0] - 2026-12-24

### Added

- **Profile cards.** Edit your profile from the Friends page: a short bio, a banner, an accent colour, up to 3 showcase games and up to 3 badges. Friends see it when they open your profile. Run `docs/friends-setup-4.sql` once in Supabase to switch it on.
- **Achievements.** 22 of them (hours, games played, library size, one long game, finished games, favourites, friends, sources) in Bronze, Silver and Gold, with progress bars on the Stats page and a pop-up when you unlock one.
- **Developer profile** for the project owner: a Developer tag, a Made Zruxr badge and an exclusive banner on their profile card. It is switched on from Supabase, so nobody can give it to themselves.
- **Library search and A-Z bar.** A search box and your filters stay at the top while you scroll, and when sorted by name a letter bar jumps to any letter.
- **New look for games without a cover:** a poster with the game's own icon (or a big initial) instead of a flat colour block.
- **More ways to add a source.** Choose a list from a file on your PC, or paste it in. Big lists and slow links now work: the 8 MB limit is now 64 MB, and the timer only counts silence instead of the whole download.

### Changed

- **Discover is gone** from the Library, along with its setting.

### Fixed

- Jumping to a letter no longer hides the first row under the search bar.

## [3.4.0] - 2026-12-23

### Added

- **Friends with pictures and messages.** You see each other's profile pictures, and each friend row has a **Message** button that opens a chat. A badge shows unread messages. Run `docs/friends-setup-3.sql` once in Supabase to switch it on (see docs/FRIENDS.md).
- **Screenshot gallery.** Pick a game's screenshots folder and its newest pictures show in the Edit window. A click opens one.
- **Milestones** on the Stats page (hours played, games played, one long game, games finished), plus an **I finished this game** box in the Edit window and a **Finished** filter in the Library.
- **Find covers.** The Library gets a **No cover** filter and a **Find covers** button. Zruxr also retries missing covers every two days instead of every week.
- **First-launch setup.** An empty Library now shows four steps (add games, add a source, connect a debrid account, pick a theme) and ticks them off as you go.
- **Copy debug info** in Settings. It copies your version, system and recent errors, with no passwords, links or folder names, so you can paste it when you report a problem.
- **TorBox support** next to Real-Debrid and AllDebrid. Zruxr creates the download, waits until TorBox has it ready, then downloads the biggest file inside the launcher.
- **Controller and Big Picture mode.** Settings > Big Picture mode (or F11) goes full screen with a bigger layout. A controller moves around: D-pad or stick to move, A to select, B to go back, LB and RB to switch pages, Y to search.
- **Library views.** Grid, List and Compact, next to the sort box. List is one row per game with the buttons on the right. Compact is small covers with names only. Zruxr remembers your choice.
- **Custom theme.** Pick **Custom** in Settings > Theme, then choose a background, text and accent colour. Zruxr works out the panels, lines and muted text, and the window's title bar follows your background.
- **Check files.** In a game's Edit window, it remembers every file the first time and compares later, so a missing or changed file shows up.
- **Move game.** Moves a game Zruxr installed to another folder or drive. It checks the copy before deleting the original and changes nothing if anything is off.
- **Notes and a screenshots folder** for each game, with an Open button.
- **Copy save backups to a folder** (Settings), for example OneDrive or Dropbox. Each new backup is copied there too.
- **Pick for me** button in the big panel chooses a random installed game and asks before starting it.

### Fixed

- **Startup logo letters** were blocked by the app's security rules, so they all appeared at once. They animate one by one again.
- **Settings did not save.** A bug made every settings change fail, so themes, toggles and sizes could silently do nothing. They save again, and a test now guards against it.
- **Spacing.** The account picture sits centred in the side menu instead of against the edge, and the side menu and page have proper margins in a narrow window. The toolbar under the big panel no longer overlaps the stat cards when the window is narrow.

## [3.3.1] - 2026-12-20

### Changed

- **The window buttons no longer cover the panel.** The big panel now starts below them, and you can drag the window by the empty strip along the top.
- **The panel's backdrop is the game's own art,** blurred and dimmed so the text stays readable. Games with no cover keep the big outlined letter.
- **The Z logo has no dot any more,** and the app icon is a clean Z. Themes now tint the big panel, its backdrop and the page glow, so switching theme changes the whole look.

## [3.3.0] - 2026-12-19

### Added

- **A whole new look.** A side menu with icons replaces the top tabs, and a big rounded panel shows the game you played last: the title types in letter by letter, the cover tilts with your mouse, and there is a big Play button. Search, sort and the add buttons sit under it. Pages fade in, stats count up once, and the active menu item has a sliding marker.
- **New logo and app icon.**
- **Six new themes:** Ember, Ocean, Rose, Volt, Nord and Sand (a warm light theme).
- **Small touches.** Menu items show their shortcut keys, clicking the logo takes you to Library with a little bounce, and **Ctrl+K** (jump to any game, page or action) is restyled to match.

### Removed

- The code box on Library and Downloads, and the Classic layout.

## [3.2.0] - 2026-12-18

### Added

- **Game save backup.** In a game's Edit window, pick the folder where it keeps its saves. Zruxr zips it after every play session and keeps the last 5. Back up now and Restore are there too; restoring first saves what is there now, so you can undo it.
- **Real-Debrid and AllDebrid.** Connect an account in Settings and hosts that normally open in your browser (GoFile, MediaFire and so on) download inside Zruxr. The token is kept encrypted on your PC.
- **Launch options per game** (for example `-windowed`), in the Edit window.
- **Add play time** for a game you played somewhere else. Time can only be added, not removed.
- **Desktop shortcut** for a game. It starts the game through Zruxr, so play time still counts.
- **Pause all / Resume all** on the Downloads page, and a **Downloads at once** setting (1 to 5).
- **Accent colour picker** in Settings, with a Reset button.

### Changed

- Settings are kept in memory instead of being read from disk on every call.
- A download whose archive turns out to be damaged now says so, and **Retry** downloads it again from scratch.

## [3.1.2] - 2026-12-16

### Added

- **The code box is set up with a plain text file.** Edit `bonus.json` (code, link, title and the banner text). No script and no encryption. See [docs/BONUS.md](docs/BONUS.md).
- **A key button in the top bar** brings the code box back after you closed it with the cross.
- The big animated pop-up now also plays on the very first start of a brand new install, right after the welcome screen.
- **The big animated pop-up also plays after an update installs.** The first time Zruxr starts on a new version, the version number rolls in and the changes are listed, then **Let's go**. If someone skipped versions, they see the changes from every version they missed. (This replaces the small "What's new" window.)

## [3.1.1] - 2026-12-16

### Changed

- **The banner is now a code box.** Type the right code and a download of your choice starts (set it up with `node scripts/make-bonus.js "code" "https://filekeeper.net/..."`, see [docs/BONUS.md](docs/BONUS.md)). The link is stored encrypted in `bonus.json`, with the code as the key, so it is safe to commit. With no `bonus.json` the banner never shows. This replaces the "Surprise me" banner from 3.1.0.

## [3.1.0] - 2026-12-16

### Added

- **A big animated update pop-up.** When a new version is found, a full-screen pop-up shows the version number rolling in, a live progress bar, and a **Restart & update** button once it is ready. It shows once when the update is found and once when it is ready; **Later** leaves the small bar at the bottom.
- **"Surprise me" banner** on the Library and Downloads pages. It opens a random game from your sources. The cross hides it for good.

### Removed

- **The Tools tab and the Secret tab**, with their code, settings, tests, docs and the `SECRET_LINK_JSON` / `TOOLS_CONFIG_JSON` release steps. The "Tools" announcement pop-up is gone too. You can delete those two repository secrets on GitHub.

## [3.0.4] - 2026-12-12

Hosts that open in your browser now hand the file back by themselves.

### Added

- **Zruxr spots your browser download.** After you press **Open in browser**, Zruxr watches your Downloads folder. When a finished `.zip`, `.rar`, `.7z`, `.iso`, `.exe` or similar file appears, the pop-up offers it with a **Use this file** button. Nothing is moved until you press it. **I downloaded it** still works if the file isn't spotted.
- **Checks on GitHub.** CI now has a lint job (catches duplicate names and reassigned constants) and a smoke test that starts the real app on Windows and opens every tab. Neither blocks a release yet.

## [3.0.3] - 2026-12-11

A speed-up for the Downloads page.

### Changed

- **Downloads redraws are much lighter.** The filtered, sorted list and the shelves are remembered until something actually changes, instead of being rebuilt several times a second while a download runs.
- **Search waits for a short pause in typing** before filtering, so typing in a big list stays smooth.
- **Sorting by name is faster** (one shared collator instead of a fresh comparison each time).
- **Opening Downloads is faster.** The sections of each source are worked out once and reused until the source changes.

## [3.0.2] - 2026-12-04

Hosts with bot protection now open in your browser, and FileKeeper is more reliable.

### Added

- **Only Pixeldrain and FileKeeper download inside Zruxr.** Every other host has bot protection, so a pop-up now explains that and sends you to your web browser. Download the file there, then press **I downloaded it** and pick the file; Zruxr unpacks it and adds the game.
- **"File not found" in the launcher.** If FileKeeper or Pixeldrain says the file was removed (404/410), the download fails right away with a clear message instead of waiting.
- **Status text while FileKeeper counts down** on the progress card.

### Fixed

- FileKeeper's card could freeze on some PCs. Windows was slowing the hidden page down; that is switched off, and a stuck countdown now brings the window forward after 8 seconds. (Not yet confirmed on other PCs.)

## [3.0.1] - 2026-12-03

FileKeeper downloads now start by themselves, covers are better, and sources refresh when you open Zruxr.

### Added

- **FileKeeper downloads start by themselves, quietly.** FileKeeper loads in the background and a small animated card shows the steps (Opening FileKeeper, Starting your download, Download started). The launcher presses the "click here" link once the page's countdown is over. If it needs you (the link didn't work, the page failed to load, or a check appears), the window comes to the front. **Settings > Show the FileKeeper window** always shows it instead.
- **Sources refresh on launch.** Every source is read again a few seconds after the launcher opens, so the lists are always fresh. A source that can't be reached keeps its old list.
- **Generated covers.** Games with no picture anywhere get a calm colour from their name and a big first letter instead of an empty card.

### Changed

- **FileKeeper** hint now says it starts by itself, and to click the "click here" link once if nothing happens.

### Fixed

- Covers were missing for titles with "Free Download", "Full Bundle" and similar words in the name. Those words are ignored when searching, and a longer title also falls back to its first word.
- Download stats showed numbers with no labels and the speed graph sat in the corner. The labels are back, and the graph now starts at the left and grows.
- Game details showed session lengths in the wrong format.

## [3.0.0] - 2026-12-01

A big update: new look, rebuilt Downloads with game pages and trailers, faster downloads and many library features.

### Added

- **Downloads shelves.** The Downloads page opens with "Recently added", then a row per category; "See all" opens a category and "Back to browse" returns. Search, sections, source or sort switch to the normal grid.
- **Wide banner cards** using the game's Steam banner; hover shows the Download button, options count, Steam reviews and Metacritic.
- **Game page** with banner, download and wishlist buttons, description, release and publisher, trailers and screenshots, system requirements and similar games.
- **Picked for you** row and **Surprise me** button, based on the categories you play most.
- **Wishlist** (star on cards, row and chip on Downloads, button on the game page).
- **Badges:** "In library" and "Update" on download cards; "Update available" on library cards when a source lists a newer version.
- **Disk space check** in the download window (warns when the game won't fit).
- **Download history** (History link on Downloads): status, size, host and date, with Retry, Resume, Show and Remove.
- **18+ section** with blurred covers and a Settings switch.
- **Faster downloads:** files of 64 MB and up are downloaded in pieces over several connections when the host allows it; paused downloads continue without redoing finished pieces. Settings > Download connections (1 turns it off).
- **Download next** for queued items and a **speed limit** in Settings.
- **Library:** a "Just downloaded" row; filters (Installed, Never played, Not installed, Updates, File missing); Sort > Biggest first.
- **File missing · Find it:** looks in the game's folder for the right program when a game's file has vanished (Play does the same).
- **Tools tab** (hosted list, "New" badge, welcome pop-up) and **Add source** for people's own tools lists. Pastebin, GitHub and gist links are converted to the raw text address.
- **Secret tab: GitHub list.** After the code is entered, the tab shows cards for GitHub projects (name, description, language, optional stars). Each button opens the repository in your browser. The list lives in your own `secret-link.json` (see [docs/SECRET.md](docs/SECRET.md)), so no repository names are in the app or on GitHub. The old single download card still works if `secret-link.json` has a `url`.
- **Tools tab warning:** a note at the top says most files are torrent files, to only download what you trust, and to scan everything first.
- **Ctrl+K command bar**, **right-click menu**, **Collections**, **Game details** (sessions, 14-day chart).
- **Backup and restore** (Settings).
- **Loading screen** with game cards that follow the mouse (Settings switch), a tip, and a "Welcome back" line.
- **Update check on launch**, a **What's new** pop-up, soft **sounds** (Settings switch).
- **Help button** on the empty library and the "Want to download games?" box.
- **Slim scrollbars** and a smoother feel for the new pages.

### Changed

- **New look.** Library with floating covers that follow your mouse, a big greeting with a Play button, a numbers row and "Jump back in". Pill buttons and tabs, glass captions, rounder panels. All six themes kept.
- **Stats page** redesigned (daily average, busiest day, taller chart).
- **Download categories** are rounded chips with icons and counts.
- **Gofile** links stay but show "(doesn't work well)" and are no longer picked first.

### Removed

- **BuzzHeavier** links (they stopped working). Games that only had BuzzHeavier links leave the list after sources are re-read.

### Fixed

- A crash ("Cannot read properties of null") when starting some downloads.

## [1.2.8] - 2026-11-28

### Added

- **Secret section.** A hidden, code-protected tab with a single Download button. The link lives in a private `secret-link.json` (see `secret-link.example.json`) that is not uploaded to GitHub. Pressing Download asks where to save (your Downloads folder is suggested), then shows the download in the Downloads tab.
- **Torrent files.** If a download turns out to be a `.torrent` file, a window explains the next steps (install a torrent app such as qBittorrent, then open the file) with **Open in torrent app** and **Get qBittorrent** buttons. Zruxr has no torrent client of its own.
- **The Downloads tab shows whenever you have a download**, even when no source has been added.

### Changed

- **Gentler auto-update.** The update now waits a minute after Zruxr opens, never downloads while a game is running, no longer makes the window redraw hundreds of times a second during the download, and closes the tray icon before installing so nothing holds the installer up.

### Removed

- The "GTA VI coming soon" banner on the Library page.

## [1.2.7] - 2026-11-24

### Changed

- **Downloads page redesign.** A flatter, plainer look: bare covers, text tabs for sections, a thin Download button, and a one-line beta note.

### Added

- **New startup screen.** The Z draws itself inside a spinning ring over a soft moving glow, the name fades in letter by letter, and a thin bar fills as Zruxr loads. It fades out smoothly into the app and respects reduced motion.
- **Simple FileKeeper view.** On FileKeeper download pages, the page counts down as normal. When its "If the download doesn't start automatically, click here." line appears, a plain dark screen covers the page (the main Download button and the ads are never shown) and only that line shows, in the middle of the screen. You press the link yourself. "Show the whole page" is always available. Turn it off in Settings > Simple FileKeeper view. There is also a **Copy debug info** button in the host panel that copies what the page is doing (web addresses cut down to host names) so problems can be reported.
- **Hover panel on Downloads.** Hover a game and a panel floats beside it with what the game is (short description, genres, single-player/co-op, developer, release date, Metacritic when Steam has one), plus size, source, hosts, backups, date added and version/DLC tags. It also shows the game's banner and 3 screenshots. All of it comes from the Steam store, is looked up only when you hover, and is cached on your PC. The Downloads page also got a cleaner look.
- **Friends upgrade** (run `docs/friends-setup-2.sql` once): **block list**, **invite to play** (your friend gets a notification), **Busy / Invisible** status, **profile cards** (profile colour, top games, total hours), **compare games** (who played shared games more), and a **Friends are playing** row on the Library page.
- **Friend notifications.** A Windows notification for new requests, game invites, and when a friend starts a game you own. Turn it off in Friends > Privacy. Muted while you're Busy.
- **Game won't start? helper.** One click checks the usual causes: missing file, empty file, tiny launcher .exe, Visual C++, DirectX, admin-only games and Windows Security detections, with a button to fix each one.

## [1.2.6] - 2026-11-22

Uninstall like Steam, live download stats, themes, and a GTA VI banner.

### Added

- **Uninstall keeps the game in your library.** For games Zruxr downloaded, **Uninstall** (after a confirm box) deletes the game's files but leaves the game in your library, with its play time, cover and favorite. It shows **Not installed** with an **Install** button, which downloads it again and puts it back in the same spot. **Remove from library** still removes it fully. Only things Zruxr itself downloaded are ever deleted, and only inside the download folder.
- **Download stats.** Each running download shows a speed graph (last minute), current and average speed, time left, elapsed time, when it will finish, and the total speed of all downloads.
- **Friends.** Add friends by username, accept or decline requests, see who is playing right now, their last game and hours, and choose what you share. Needs one setup script run in Supabase: `docs/FRIENDS.md`.
- **Downloads sections.** Clickable sections on the Downloads page: Big titles, Co-op & multiplayer, New, Open world, Shooters, RPG, Horror, Racing & sports, Survival & building, Small & indie. Co-op and New games get a badge.
- **Runs in the tray.** Closing the window hides Zruxr to the tray instead of quitting, so games keep running and play time keeps counting. Open it again by clicking the tray icon, quit from its right-click menu, or turn it off in Settings.
- **The create-account screen only shows on the very first launch** after installing. Sign in or create an account later from Settings.
- **Themes.** Settings, Appearance: Dark, Midnight, Violet, Crimson, Forest and Light. The window's title bar changes colour too.
- **"Antivirus removed it" warning.** If a finished download disappears within 15 minutes of being saved, the Downloads list says so, with an **Open Windows Security** button and a reminder to only restore files you trust.
- **"GTA VI coming soon" banner** at the top of the Library (shown once you've added a source).
- **Uninstall works on every game with a file**, including ones added by hand or with Scan PC. For those, Zruxr works out the game's own folder, shows you the exact path to confirm, and refuses shared or system folders (Downloads, Documents, Program Files, a drive root and so on). It can't re-download games it didn't download itself.

### Security

- **Password guessing is slowed down:** five wrong sign-ins in a row lock sign-in for a minute.
- **Files are saved safely.** The library, settings, profile and source lists are written to a temporary file first, then swapped in, so a crash or power cut can't corrupt them.
- **Only one Zruxr can run at a time** (a second launch just brings the first to the front), so two copies can't overwrite each other's data.
- **Stricter page security policy:** the launcher window can no longer load plugins, frames, forms or make its own network calls.

## [1.2.5] - 2026-11-10

A fix for downloads adding the wrong program to your library, and help for games that won't start.

### Added

- **"Game won't start?" help.** If a game closes within 20 seconds (and you didn't press Stop), or can't start, the library shows a notice: "If it did not open or keeps crashing, the wrong .exe may be selected" with **Change .exe** and **Show folder** buttons. A tip under the library also says so.
- **Change .exe with one click.** **Edit** on a game now lists the other programs found in its folder, best first (with size and location), so you can switch without browsing. Browse still works.

### Fixed

- **Editing a game after restarting Zruxr did nothing** (renaming or changing the cover was silently ignored until you picked its file again). The game's current file is now accepted.

- **Wrong .exe chosen after a download.** Finished downloads used a simple "biggest program wins" rule, so a big tool, config program, updater or launcher could be picked instead of the game. Downloads now use the same smarter picker as Scan PC (new `exe-pick.js`): it skips helper programs and extras folders (Tools, Server, Editor, Bonus, Crack and similar), prefers a name that matches the game, prefers Unreal's `-Win64-Shipping.exe` over its stub, and only uses a "Launcher" when nothing better exists.

## [1.2.4] - 2026-11-07

Downloads now finish the job: they land in the launcher's own folder, archives are unpacked for you, and the game shows up in your library without a manual scan. More file hosts are supported, and update notices are clearer.

### Added

- **Choose where a download is saved.** Pressing Download opens a "Save to" step. The default is inside Zruxr's own folder (`%APPDATA%\Zruxr\Games`); **Change** picks another folder for that one download, and a tick box makes it the new default.
- **Automatic unpacking** of `.rar` and `.zip` downloads, in a background worker so the launcher stays responsive on multi-GB archives. Progress shows on the Download button and in the Downloads list.
- **Automatic library add.** After unpacking, Zruxr finds the game's `.exe` (largest real program; uninstallers, crash handlers and redistributables are ignored) and adds it to the library, named from the download title so cover art is found. A downloaded `.exe` is added straight away. Games already in the library are not added twice.
- **Tidy folders.** An archive with a single top-level folder is flattened (no `Game/Game/game.exe`); loose files go in a folder named after the game; name clashes get ` (1)`.
- **Retry for failed unpacks.** A password-protected, damaged or out-of-space archive shows a plain message and is kept; Retry unpacks again without downloading.
- **More file hosts.** Links that aren't Pixeldrain (Gofile, FileKeeper, BuzzHeavier, FuckingFast, MediaFire) open in a panel inside the launcher. Every host's page shows what to press ("Press Download and wait"; FileKeeper: the button under the main Download button), and a blocked popup shows a large orange warning. The download is caught and continues in the Downloads list.
- **Host chooser in the Download dialog.** Every host a game offers is listed, best first (Pixeldrain first). A host with a known problem can be marked in brackets: edit `HOST_ISSUES` in `resolvers.js`.
- **Sorting on the Downloads page:** source order, A to Z, Z to A, largest, smallest, newest, oldest. The choice is remembered.
- **Beta notices** on the Downloads page, in the host panel and in the Download dialog.
- **Update notice and Settings > Updates.** "New version available" appears as soon as an update is found (with progress), then "Restart now" when it is ready. Settings has a **Check now** button and shows the real reason when an update check fails.
- **Host panel tools.** Switch host without leaving the panel, **Open in browser**, and **I downloaded it** (pick a file you saved yourself and it joins the normal flow). `Esc` closes the panel.
- New download states: **Waiting for you** (host check in progress) and **Unpacking**.
- Unit tests (`npm test`, plain Node), a CI workflow, contributing and security notes, and issue/PR templates.

### Changed

- **Captcha hosts removed** (DataNodes, AkiraBox, Fikper, 1Fichier and similar). FileKeeper and Gofile are kept. VikingFile is not used. A game that only has links on removed hosts is hidden.
- **A failed direct download tries the game's other hosts.** If Pixeldrain refuses a download, Zruxr opens the next host's page instead of stopping with an error.
- **Update errors are no longer hidden.** The updater logs everything to `updater.log` in the data folder and retries after 10 minutes (not 4 hours) after an error.

- The default download folder moved from `Downloads\Zruxr` to `%APPDATA%\Zruxr\Games`. Existing downloads stay where they are; a folder set in Settings is still respected.
- Sources now keep every usable `https` link instead of only Pixeldrain links. Pixeldrain still comes first and still downloads automatically.
- New dependencies: `node-unrar-js` (RAR) and `extract-zip` (ZIP).
- `package.json` now has `license`, `repository`, `bugs`, `homepage` and a `test` script.

### Fixed

- **Games missing from the Downloads page.** Cards with no Steam cover are kept (with a letter placeholder) instead of being removed; titles containing words like "patch", "update" or "demo" are no longer hidden; the minimum size is 20 MB instead of 100 MB; and a large source is no longer cut off at 5,000 entries before unusable links are dropped.
- Sources are re-read once in the background after updating, so the new host rules apply without pressing refresh.

### Security

- Save locations are still decided by the main process: the renderer can only use the default folder or one just picked in the folder dialog.
- Archive entry names are sanitised while unpacking, so an archive can't write outside its own folder.
- The host panel is sandboxed (no Node access, context isolation) with its own cookie store, no permission prompts, and can only visit public web pages: `localhost`, private network ranges, `file:` and other non-web addresses are blocked.
- Pop-ups to other sites are blocked; a pop-up from the same site is followed as the page's next step.
- Only one file is accepted per host page, and unexpected program downloads (`.msi`, `.scr`, `.apk`, scripts and similar) are refused. A `.exe` delivered by a web page is never added to the library automatically.

### Upgrade notes

- Sources are refreshed automatically once after updating. Games that only have links on removed (captcha) hosts disappear from the list.
- **From source:** run `npm install` (two new dependencies), then commit the updated `package-lock.json`.

### Known limitations

- Downloads from file hosts are in beta. A host may refuse to continue in an embedded page: use another host, **Open in browser**, or **I downloaded it**.
- Only `.rar` and `.zip` are unpacked. `.7z`, `.iso` and multi-part RARs are downloaded but left for you to extract.
- A page download can't resume after a restart; Retry reopens the page.

[Unreleased]: ../../compare/v3.0.1...HEAD
[3.0.1]: ../../compare/v3.0.0...v3.0.1
[3.0.0]: ../../compare/v1.2.8...v3.0.0
[1.2.8]: ../../compare/v1.2.7...v1.2.8
[1.2.7]: ../../compare/v1.2.6...v1.2.7
[1.2.6]: ../../compare/v1.2.5...v1.2.6
[1.2.5]: ../../compare/v1.2.4...v1.2.5
[1.2.4]: ../../compare/v1.2.3...v1.2.4

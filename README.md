<div align="center">

<img src="docs/logo.png" alt="Zruxr" width="96" height="96" />

# ZRUXR

**Your games. Your files. No store.**

A fast, dark game launcher for Windows. Point it at any `.exe` and Zruxr finds the cover art, tracks your play time and keeps your library looking sharp. Browse and download games from sources you add, with trailers, screenshots and faster downloads.

[![Download](https://img.shields.io/badge/Download-latest%20release-f0f0f0?style=for-the-badge&labelColor=0a0a0a)](../../releases/latest)

![Platform](https://img.shields.io/badge/platform-Windows-8d8d8d?style=flat-square&labelColor=0a0a0a)
![Electron](https://img.shields.io/badge/built%20with-Electron-8d8d8d?style=flat-square&labelColor=0a0a0a)
![License](https://img.shields.io/badge/license-MIT-8d8d8d?style=flat-square&labelColor=0a0a0a)
[![CI](https://github.com/Zruxr2/Zruxr-Launcher/actions/workflows/ci.yml/badge.svg)](https://github.com/Zruxr2/Zruxr-Launcher/actions/workflows/ci.yml)

<br />

<img src="docs/library.png" alt="Zruxr library view" width="900" />

</div>

<br />

## A quick look

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/downloads-shelves.png" alt="Downloads page with shelves" /></td>
    <td width="50%"><img src="docs/screenshots/game-page.png" alt="Game page" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Downloads.</b> Shelves, banner cards, wishlist, Surprise me</sub></td>
    <td align="center"><sub><b>Game page.</b> Trailers, screenshots, requirements, similar games</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/stats.png" alt="Stats page" /></td>
    <td width="50%"><img src="docs/screenshots/command-bar.png" alt="Ctrl+K command bar" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Stats.</b> Daily average, busiest day, 7-day chart</sub></td>
    <td align="center"><sub><b>Ctrl+K.</b> Search games, tabs and actions</sub></td>
  </tr>
</table>

> The games in these pictures are made-up examples.

## Shortcuts

- **Ctrl+K**: search games, tabs and actions
- **/**: search the library
- **Right-click** a game: quick actions and details

## Tools

The **Tools** tab loads its list from a JSON file you host, and anyone can press **Add source** to add their own list (Pastebin, GitHub and gist links work). It says "Coming soon" until a list is set up. See [docs/TOOLS.md](docs/TOOLS.md).

## Secret

The **Secret** tab is locked behind a code. When unlocked it shows a list of GitHub projects you choose, as cards with an **Open on GitHub** button. The list comes from your own `secret-link.json`. See [docs/SECRET.md](docs/SECRET.md).

## Why Zruxr

Most launchers want you to buy things. Zruxr doesn't sell anything. It's for the games you already have: installed from a disc, downloaded from a developer's site, from an itch.io zip, or sitting in a folder on your drive. Add the `.exe`, and it looks and feels like the rest of your library.

## What's new in 3.0.1

- **FileKeeper starts by itself.** It loads quietly in the background with a small progress card, and the window only pops up if you are needed
- **Sources refresh every time you open Zruxr**
- **Better covers:** titles with "Free Download" in the name find their art, and games with none get a clean generated cover
- Fixed the download stats labels and speed graph

## What's new in 3.0.0
The biggest update yet: a new look, a new Downloads page with game pages and trailers, faster downloads, and a pile of quality-of-life features.

###### New look
- Floating game covers on the Library page that follow your mouse, a big greeting and a **Play** button for the last game you played
- A numbers row (games, playtime, installed, downloads) and a **Jump back in** row
- Softer glass-style panels, pill buttons and tabs, all six themes kept
- A loading screen where game cards follow your mouse (turn it off in Settings), plus a tip and a "Welcome back" line
- A cleaner, better-looking **Stats** page

#### Downloads, rebuilt
- **Wide banner cards** with the game's Steam banner behind them. Hover for the Download button, options count, Steam reviews and Metacritic
- **Shelves:** "Recently added" on top, then a row per category (Big titles, Co-op, RPG, Horror and more). **Back to browse** brings you back
- **Game pages:** click a game for its banner, description, release date and publisher, **trailers and screenshots**, system requirements and similar games
- **Picked for you** row and a **Surprise me** button, both based on what you play
- **Wishlist** with a star on every card
- **"In library"** and **"Update"** badges, so you don't download a game twice and you know when a newer version is listed
- **Disk space check** before you download, with a warning when a game won't fit
- **Download history** with Retry, Show and Remove
- **18+ section** with blurred covers (switch off in Settings)
- Category chips with icons and counts

#### Faster and smoother downloads
- **Big files download in pieces over several connections at once** (Settings > Download connections), and a paused download carries on without redoing finished pieces
- **Pause, resume, Download next and a speed limit**
- FileKeeper starts by itself, quietly: a small progress card shows while it works in the background, and the window only pops up if you're needed
- BuzzHeavier links were removed because they stopped working. Gofile links stay but are marked "doesn't work well"

#### Your library
- **Just downloaded** row at the top of the Library
- **Filters:** Installed, Never played, Not installed, Updates and File missing, plus **Sort > Biggest first**
- **File missing · Find it:** if a game's file disappears, Zruxr finds the right program in its folder
- **Collections** to group games your way
- **Game details** with sessions and a 14-day chart
- **Right-click menu** on games, and **Ctrl+K** to search games, tabs and actions
- **Backup and restore** your library, play history and collections in Settings

#### Tools
- A **Tools** tab with a "New" badge, loaded from a list you host, with a warning to only download what you trust and scan everything first
- **Add source:** anyone can add their own tools list from a Pastebin, GitHub or gist link

#### Secret
- The **Secret** tab shows a list of **GitHub projects** as cards, each with an **Open on GitHub** button, loaded from your own `secret-link.json`

#### Also
- Update check at launch, a **What's new** pop-up after updates, soft sounds (off switch in Settings)
- A **Help** button on the empty library and the "Want to download games?" box
- Fixed a crash when starting some downloads

Full list: [CHANGELOG.md](CHANGELOG.md).

## Features

### Your library

- **Scan PC finds your games.** Steam libraries (read from Steam's own files), Epic, GOG and your Games folders. Tick the ones you want and add them in one go. "Whole PC" mode searches every drive, and you can scan a single folder. It only reads folder and file names; nothing is changed or uploaded.
- **Add any game by hand.** Choose its `.exe` (or `.bat` / `.cmd`).
- **Cover art, automatically.** Zruxr looks the game up by name (and by its folder name) and downloads the portrait art. You never upload an image. If a game can't be found, it gets a clean generated cover, and Zruxr checks again once a week. You can also **use your own image**.
- **Play time that tracks itself.** Launch from Zruxr and the clock runs until the game closes. Totals are saved as you play, and a "Jump back in" banner puts your last game one click away.
- **A library that feels good.** Hover a cover for Play, star your favorites, sort by name, last played, most played or recently added, and press `/` to search. Each cover's main colour becomes the soft glow behind it. Small, medium or large covers.
- **Help when a game won't start.** If a game closes within about 20 seconds, or can't start, Zruxr says so and offers **Change .exe**. **Edit** also lists the other programs in the game's folder, best first, so you can switch with one click.
- **Filters and sorting.** Installed, Never played, Not installed, Updates and File missing, plus **Biggest first**. A **Just downloaded** row sits at the top.
- **File missing? Find it.** If a game's file disappears, Zruxr looks in its folder for the right program and fixes it for you.
- **Collections, right-click menu and Ctrl+K** to organise and jump around quickly. **Game details** shows sessions and a 14-day chart.
- **Backup and restore** your library, play history and collections in Settings.
- **Stats you'll actually look at.** Total hours, this week, daily average, busiest day, a 7-day chart and your most played games.
- **Discover, kept small.** A slim row on the home page shows what's popular on Steam: top sellers, top free, new releases and what's on sale. Click a game to open its store page. Hide it with one click, or turn it off in Settings.

### Downloads (beta)

- **Sources.** Press **Add source** and paste a web address: a JSON list (including Hydra-style lists), a web page or open folder that links to files, or a direct file link. Press refresh on a source to re-read it.
- **Shelves and banner cards.** Downloads opens with **Recently added**, **Picked for you** (from what you play) and a row per category. Each card has the game's banner, tags and size. Hover for the Download button, Steam reviews and Metacritic. **See all** opens a category and **Back to browse** returns. Games with no art get a clean generated cover.
- **A page for every game.** Click a card for the banner, description, release date, publisher, **trailers and screenshots**, system requirements and similar games.
- **Wishlist, Surprise me and badges.** Star a game to save it. **Surprise me** opens a random one. Cards show **In library** and **Update** when a source lists a newer version.
- **18+ section.** Adult games are kept in their own section with blurred covers (switch the blur off in Settings).
- **Search and sort.** Search the list and sort it by source order, name, size or date. Your choice is remembered.
- **Pick the host and the folder.** Pixeldrain downloads by itself. FileKeeper, FuckingFast, MediaFire and Gofile (marked "doesn't work well") open in a panel inside the launcher that tells you what to press, and shows a big orange warning when a popup was blocked. FileKeeper works quietly in the background and starts by itself; the window only pops up if you're needed (or turn on "Show the FileKeeper window" in Settings). Hosts that make you solve captchas are not used. The save window shows free disk space and warns if a game won't fit.
- **Faster downloads.** Big files download in pieces over several connections when the host allows it (Settings > Download connections). Pause, resume, **Download next** and a speed limit all work, and a paused download carries on without redoing finished pieces.
- **Live download stats.** Every running download shows a speed graph, current and average speed, time left and when it will finish, plus the combined speed of all downloads.
- **Download history.** See everything you downloaded, with Retry, Show and Remove.
- **Uninstall like Steam.** **Uninstall** deletes a game's files but keeps it in your library, with its play time and cover. Games Zruxr downloaded get an **Install** button to download them again. Uninstall shows you the exact folder first and refuses shared or system folders. **Remove from library** removes the game completely.
- **It finishes the job.** Zruxr unpacks `.rar` and `.zip` files in the background, tidies the folder, finds the game's `.exe` and adds it to your library. Up to three downloads run at once.
- **Fallbacks.** If a host won't work in the panel: switch host, **Open in browser**, or **I downloaded it** to hand over a file you saved yourself.

See [Downloads in detail](#downloads-in-detail).

### The app

- **Updates itself.** The installed version checks GitHub Releases, downloads new versions in the background and shows "New version available" with progress, then **Restart now** (or installs when you close Zruxr). **Settings > Updates** has a **Check now** button and shows the reason if a check fails.
- **Accounts are optional.** Zruxr works fully without one. With a free account, your game list and play time follow you between PCs.
- **Downloads that explain themselves.** Hover a game for a description, genres, banner and screenshots from Steam. On FileKeeper links, an optional simple view hides the page and shows only the link you need to click.
- **Cool startup.** An animated logo and loading bar when Zruxr opens.
- **Friends.** Add people by username, see who is playing what, invite them to a game, block people, set Busy/Invisible, and compare games on a profile card. You choose what to share, and nothing is public. Needs a one-time setup: [docs/FRIENDS.md](docs/FRIENDS.md).
- **Themes.** Dark, Midnight, Violet, Crimson, Forest or Light, in Settings.
- **Keeps running in the tray.** Closing the window hides Zruxr to the system tray, so a game you're playing keeps being tracked. Right-click the tray icon to quit, or turn this off in Settings.
- **Yours to tweak.** Cover size, start with Windows, a startup animation you can turn off, and switches for the Discover row and the Downloads tab.
- **Safe by design.** Your sign-in is encrypted with Windows' own keychain and never reaches the page, repeated wrong passwords lock sign-in for a minute, your library is saved crash-safely, only one copy of Zruxr runs at a time, and the page has a strict content policy. The window can only run files you picked in the launcher's own dialogs, host pages run sandboxed and can only reach public web pages, and archives can't write outside their own folder.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/library.png" alt="Library" /></td>
    <td width="50%"><img src="docs/screenshots/downloads-cards.png" alt="Downloads banner cards" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Library: greeting, Play button, numbers, Jump back in</sub></td>
    <td align="center"><sub>Downloads: banner cards with hover info</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/scan.png" alt="Scanning for installed games" /></td>
    <td width="50%"><img src="docs/settings.png" alt="Settings tab" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Scan PC finds your installed games</sub></td>
    <td align="center"><sub>Settings</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/startup-screen.png" alt="Startup screen" /></td>
    <td width="50%"><img src="docs/screenshots/download-stats.png" alt="Live download stats" /></td>
  </tr>
  <tr>
    <td align="center"><sub>The startup screen</sub></td>
    <td align="center"><sub>Live download stats</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/friends.png" alt="Friends page" /></td>
    <td width="50%"><img src="docs/screenshots/friend-profile.png" alt="Friend profile card" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Friends</sub></td>
    <td align="center"><sub>Profile card and compare games</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/game-wont-start.png" alt="Game won't start helper" /></td>
    <td width="50%"><img src="docs/screenshots/themes.png" alt="Themes" /></td>
  </tr>
  <tr>
    <td align="center"><sub>"Game won't start?" helper</sub></td>
    <td align="center"><sub>Six themes</sub></td>
  </tr>
</table>

> The games shown above are made-up examples. Some older pictures (startup, friends, themes) come from earlier versions and the look may differ slightly.

## Download

Grab the latest build from the [**Releases**](../../releases/latest) page:

| File | What it is |
| --- | --- |
| `Zruxr-Installer-x.y.z.exe` | Animated installer (runs the setup below for you). Updates itself. |
| `Zruxr-Portable-x.y.z.exe` | One file. Double-click to run, no install. Doesn't update itself. |
| `Zruxr-Setup-x.y.z.exe` | Installer with Start menu and desktop shortcuts, plus an uninstaller. Updates itself. |

Windows SmartScreen may warn about an unknown publisher because the app isn't code-signed. Choose **More info**, then **Run anyway**.

## Using it

1. Click **Scan PC** to find installed games, tick the ones you want and press **Add**. Or click **Add game** and choose a game's `.exe` (or `.bat` / `.cmd`) yourself.
2. Confirm the name if you added one by hand. The name is what's used to find the cover.
3. Hover the cover and press **Play**, or double-click it.

If a cover is wrong or missing, hover the game, click **Edit**, fix the name, or pick your own image. **Find automatically** switches back.

**Game won't start, or closes straight away?** The wrong `.exe` may be selected. Zruxr notices when a game closes within about 20 seconds and offers **Change .exe**. You can also hover the game, press **Edit**, and click another program from the list of what's in its folder (or **Browse**).

**Shortcuts:** `1` to `5` switch tabs, `/` searches, `Esc` clears the search (and closes a host panel).

Your library is saved in `%APPDATA%\Zruxr\library.json`, with covers in a `covers` folder beside it and your preferences in `settings.json`.

## Downloads in detail

### Adding a source

Press **Add source** and paste an address. Zruxr reads it and lists every game it finds. Press refresh on a source any time to re-read it. Only add sources you trust and have the right to download from.

### Choosing where a game goes

Press **Download** on a game and a small dialog opens:

- **Download from**: every host the game has, best first (Pixeldrain first). A host with a known problem can be marked in brackets (see below). The best host without a known problem is pre-selected.
- **Save to**: `%APPDATA%\Zruxr\Games` by default. **Change** picks a different folder for this one download, and a tick box makes it the new default. The default can also be changed in Settings.

Downloads run in the background (up to three at once), with pause, resume and an optional SHA-256 check.

### After a download finishes

1. `.rar` and `.zip` files are unpacked in the background (the launcher stays responsive), with progress shown on the button.
2. If the archive holds one top-level folder, that folder becomes the game folder (no `Game/Game/game.exe`).
3. The game's `.exe` is picked with the same rules Scan PC uses (`exe-pick.js`): helper programs, installers, crash handlers and extras folders are skipped, a name that matches the game wins, Unreal's `-Win64-Shipping.exe` beats its small stub, and a "Launcher" is only used when nothing better exists. It is added to your library, named from the download title so cover art is found. If it picked wrong, use **Change .exe** (see [Using it](#using-it)).
4. The archive is deleted once it has unpacked cleanly. If unpacking fails (password, damaged file, no disk space) the archive is kept and **Retry** unpacks it again without downloading.
5. If an archive only contains an installer (`setup.exe`), nothing is added: open the folder, run it, then use **Scan PC**.

A downloaded `.exe` is added straight away. If a host gives you a `.torrent` file, Zruxr keeps it and shows a window explaining how to open it in a torrent app such as qBittorrent (Zruxr has no torrent client of its own). Other archive types (`.7z`, `.iso`, multi-part RARs) are downloaded but not unpacked yet.

### Hosts that open in a panel

Pixeldrain links are fetched by the launcher itself. For any other `https` link, Zruxr opens the host's page in a panel **inside the launcher**. Press the host's Download button, like in any browser (the panel tells you which one: on FileKeeper it is the button under the main Download button) and wait. If a popup is blocked, a big orange warning appears; press Download again and wait. The moment the site starts the file, the panel closes and the download carries on in your Downloads list.

- **Switch host** with the buttons at the top of the panel if one isn't working.
- **Open in browser** opens the page in your normal browser if it refuses to continue here.
- **I downloaded it** lets you pick a file you saved yourself: it is moved to your save folder, unpacked and added to your library like any other download.
- Closing the panel before the file starts cancels that download. Pause, cancel and Retry work as usual; a page download can't resume across a restart, so Retry reopens the page.

Safety rules for the panel: it is sandboxed with its own cookies, pop-ups to other sites are blocked (a pop-up from the same site is followed), it can only visit public web pages (never your PC or home network), and an unexpected program download from an ad (`.msi`, `.scr`, `.apk`, and so on) is refused. A `.exe` that comes from a web page is never added to your library automatically.

Sources are re-read once automatically after an update that changes the host rules (as in 1.2.4), so the current rules apply. Every source is also re-read each time the launcher opens, and you can press refresh on a source any time.

### Marking a host as having problems

The note shown next to a host comes from one line in `resolvers.js`:

```js
const HOST_ISSUES = {}; // nothing is marked right now
// to mark one: { gofile: "having issues" }
```

Add a host's name (the part before `.com`/`.io`) to mark it, or delete the entry once it works again.

## Run from source

You'll need [Node.js](https://nodejs.org) (LTS).

```bash
npm install
npm start
```

Run the tests (plain Node, nothing to install):

```bash
npm test
```

### Build your own .exe

Run these on Windows, in the project folder, after `npm install`:

| Command | Output (in `dist/`) |
| --- | --- |
| `npm run dist:portable` | Portable single-file `.exe` |
| `npm run dist:setup` | NSIS installer |
| `npm run dist` | Both |

The app icon is `build/icon.png`. Swap it for your own image (at least 256 x 256) before building.

<details>
<summary><b>If Electron says it "failed to install correctly"</b></summary>

Newer versions of npm block install scripts by default, which stops Electron from downloading its binary. Approve the script and rebuild:

```bash
npm install-scripts approve electron
npm rebuild electron
```

If that still doesn't work, delete `node_modules` and run `npm install` again.

</details>

## Accounts and sync

An account is completely optional. Zruxr asks once, the first time you open it after installing, and you can click **Not now** to use everything offline. Accounts use [Supabase](https://supabase.com). People sign in with a username and password, and the app handles the rest. Sign-in sessions are stored encrypted with Windows' own credential protection, so you stay signed in between launches. There is no email on an account, so there is no password reset: a forgotten password can't be recovered.

If you fork this and want your own backend, create a Supabase project, then replace `SUPABASE_URL` and `ANON_KEY` at the top of `cloud.js`. The anon key is designed to be public, but make sure Row Level Security is switched on for your tables so users can only read and write their own library.

## Known limitations

- Favorites and the per-day history behind the Stats chart live on your PC only. They don't sync to your account yet. Total play time does.
- Play time is measured from the process Zruxr starts. A game that opens through its own launcher and then closes it will stop the timer early. Zruxr will show the "Change .exe" notice in that case; if the launcher is the right file, just dismiss it.
- `.lnk` shortcuts aren't supported yet. Pick the real `.exe` instead.
- Automatic covers only match games that exist on Steam, and only on a close name match. That's deliberate, so unofficial games don't end up with the wrong art.
- "Start with Windows" only works in the installed or portable app, not under `npm start`.
- Scan PC doesn't find Microsoft Store / Xbox games, and some Epic games may need the Epic launcher open to run from Zruxr.
- "Whole PC" scans can take a few minutes, and stop after four.
- The Discover row needs an internet connection. It uses Steam's public store data and stays hidden when offline.
- Friends needs a one-time setup of your Supabase project: see [docs/FRIENDS.md](docs/FRIENDS.md). Run `docs/friends-setup-2.sql` too for block list, invites, status and profile cards.
- Pages from file hosts are shown inside the launcher, but some hosts may refuse to continue in an embedded page (downloads are in beta). Use another host, **Open in browser**, or **I downloaded it**.
- Only `.rar` and `.zip` are unpacked. `.7z`, `.iso` and multi-part RARs are left for you to extract.
- Downloads are in beta: some hosts or games may fail, and the list only shows games with a link on a supported host.
- No built-in torrent client: `.torrent` files are handed to your own torrent app.
- Windows only for now.

## Roadmap

- [x] 3.0: new Downloads page, parallel downloads, wishlist, filters, Tools
- [x] 3.0.1: quiet FileKeeper downloads, better covers, sources refresh on launch
- [ ] `.lnk` shortcut support
- [ ] `.7z` unpacking
- [ ] Remember each host's success rate and rank hosts automatically
- [ ] Sync favorites and daily history
- [x] Friends: see what others are playing (needs the one-time Supabase setup)
- [x] Auto-update from GitHub Releases (installed version only)
- [x] Download to a chosen folder, unpack archives and add games automatically
- [x] Hosts that need a click, shown inside the launcher
- [x] Sorting and searching on the Downloads page
- [x] "Change .exe" help for games that won't start
- [x] Uninstall that keeps the game in your library
- [x] Live download stats and themes
- [ ] Collections and tags
- [ ] Controller-friendly "big screen" mode

## Auto-update

The installed version (`Zruxr-Setup-x.y.z.exe`) checks GitHub Releases on start and every few hours, downloads new versions in the background and installs them when Zruxr closes (or right away via **Restart now**). The portable `.exe` doesn't update itself.

To publish an update, either let GitHub do it or do it by hand.

**Automatic (recommended).** Bump `version` in `package.json`, add the version to [CHANGELOG.md](CHANGELOG.md), commit, then push a tag that matches it:

```bash
git tag v3.0.1
git push origin v3.0.1
```

The **Release** workflow (`.github/workflows/release.yml`) runs the tests, checks the tag matches `package.json`, builds the installer and portable `.exe` on Windows, and publishes them with `latest.yml` and the `.blockmap` to a normal (non-draft) GitHub release. The release text is taken from `docs/release-notes/vX.Y.Z.md` if that file exists. The animated `Zruxr-Installer` is built locally with `npm run dist` and can be added to the release by hand.

**By hand.** Run `npm run dist`, then create a GitHub release tagged `vX.Y.Z` and attach **all** of these from `dist/`: `Zruxr-Setup-X.Y.Z.exe`, `Zruxr-Setup-X.Y.Z.exe.blockmap`, `latest.yml` (and the portable `.exe` if you want). Without `latest.yml` installed copies can't see the update.

**If people on the old version don't see the update**, check these in order:

1. **The version number.** `latest.yml` is generated from `version` in `package.json`. If it is the same as (or lower than) what people already have, nobody is offered an update. Open `latest.yml`: its `version:` line must be higher than the old version. (Release 1.2.5 is offered to everyone on 1.2.4 and older.)
2. **Use the `latest.yml` that was built with the installer.** Don't write it by hand or copy it from another build: it contains the installer's file name, size and `sha512`, and a mismatch makes the download fail.
3. **All three files on the release:** `Zruxr-Setup-X.Y.Z.exe`, its `.blockmap` and `latest.yml`. The file name inside `latest.yml` must match the uploaded asset exactly. The animated `Zruxr-Installer-X.Y.Z.exe` on its own is not enough.
4. **The release must be published**, not a draft or a pre-release, and the repository must be public. The tag must be `vX.Y.Z`.
5. **Only the installed version updates.** The portable `.exe` and `npm start` never do.
6. **The old version must already contain the updater.** A version built before auto-update existed has to be reinstalled by hand once.
7. Open **Settings > Updates** or `updater.log` in the data folder on an old copy: it says what the updater saw and why it failed.

## Antivirus keeps deleting a download

Zruxr shows a red warning in **Downloads** when a finished file disappears soon after it was saved, with a button that opens Windows Security. Open **Protection history** to see what was removed and why. Zruxr will never tell you to switch your antivirus off. If you trust a file, restore it and exclude only the Zruxr download folder. Running Zruxr as administrator does not help, and makes any bad file more dangerous.

## Responsible use

Zruxr is a launcher and download manager. It doesn't include, host, recommend or index any games, and it ships with no sources. You choose what to add, and you're responsible for making sure you have the right to download and use it. Scan downloaded files with your own antivirus.

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## Credits

Typeface: [Inter](https://rsms.me/inter/) by Rasmus Andersson, used under the SIL Open Font License (see `renderer/fonts/LICENSE-Inter.txt`). Cover art and the Discover row use Steam's public store data for display in your own library; all artwork belongs to its respective owners. Zruxr isn't affiliated with or endorsed by Valve.

## License

[MIT](LICENSE)

<div align="center">

<img src="docs/logo.png" alt="Zruxr" width="96" height="96" />

# ZRUXR

**Your games. Your files. No store.**

A fast, dark game launcher for Windows. Point it at any `.exe` and Zruxr finds the cover art, tracks your play time and keeps your library looking sharp. Add your own download sources, play with friends in the loop, and keep everything in one place.

[![Download](https://img.shields.io/badge/Download-latest%20release-f0f0f0?style=for-the-badge&labelColor=0a0a0a)](../../releases/latest)

[![Release](https://img.shields.io/github/v/release/Zruxr2/Zruxr-Launcher?style=flat-square&labelColor=0a0a0a&color=8d8d8d)](../../releases/latest)
![Platform](https://img.shields.io/badge/platform-Windows-8d8d8d?style=flat-square&labelColor=0a0a0a)
![Electron](https://img.shields.io/badge/built%20with-Electron-8d8d8d?style=flat-square&labelColor=0a0a0a)
![License](https://img.shields.io/badge/license-MIT-8d8d8d?style=flat-square&labelColor=0a0a0a)
[![Discord](https://img.shields.io/badge/Discord-join%20the%20server-8d8d8d?style=flat-square&labelColor=0a0a0a&logo=discord&logoColor=white)](https://discord.gg/Vs3CXtRqkw)

<br />
<br />

<table>
  <tr>
    <td align="center">
      <a href="docs/media/zruxr_retro_desktop.mp4">
        <img src="docs/media/retro-preview.gif" alt="Zruxr retro desktop cut: a figure built from old desktop icons" width="720" />
      </a>
    </td>
  </tr>
  <tr>
    <td align="center">
      <sub><b>RETRO DESKTOP CUT</b> · 27 seconds · the GIF is silent</sub>
    </td>
  </tr>
</table>

<a href="docs/media/zruxr_retro_desktop.mp4"><img src="https://img.shields.io/badge/%E2%96%B6%20Watch%20the%20trailer-with%20sound-f0f0f0?style=for-the-badge&labelColor=0a0a0a" alt="Watch the trailer with sound" /></a>

<br />
<br />

<img src="docs/library.png" alt="Zruxr library view" width="900" />

</div>

<br />

**Jump to:** [Features](#features) · [Screenshots](#screenshots) · [Download](#download) · [Quick start](#quick-start) · [Friends](#friends-setup) · [Downloads in detail](#downloads-in-detail) · [Run from source](#run-from-source) · [Known limitations](#known-limitations) · [Community](#community) · [Contributing](#contributing)

## Why Zruxr

Most launchers want you to buy things. Zruxr doesn't sell anything. It's for the games you already have: installed from a disc, downloaded from a developer's site, from an itch.io zip, or sitting in a folder you've had for years. It puts them in one good-looking place, tracks how long you play, and (if you want) helps you download from lists you add yourself and play alongside friends.

## What's new in 4.0.0

- **A new Friends page** with sections: **Friends**, **Messages**, **Activity**, **Requests** and **Privacy**. Your profile card is on top. Friends are grouped as *Playing now* and *Everyone else*, with search, bigger pictures, a status dot and a ⋯ menu for Invite, Block and Remove.
- **Messages list:** your last chat with each friend, newest first, with an unread count.
- **Activity:** who is playing right now and what your friends played lately.
- **Safer:** only the launcher window can call the app's functions, and names and labels are always shown as text.
- **One server file:** run `docs/friends-setup-all.sql` once in Supabase. Steps in [docs/FRIENDS.md](docs/FRIENDS.md).

Every version is listed in [CHANGELOG.md](CHANGELOG.md) and on the [Releases](../../releases) page.

## Features

### Your library

- **Scan PC finds your games.** Steam libraries (read from Steam's own files), Epic, GOG and your Games folders. Tick the ones you want and add them in one go. "Whole PC" mode searches every drive, and you can scan a single folder. It only reads folder and file names; nothing is changed or uploaded.
- **Add any game by hand.** Choose its `.exe` (or `.bat` / `.cmd`).
- **Cover art, automatically.** Zruxr looks the game up by name (and by its folder name) and downloads the portrait art. If a game can't be found it gets a clean generated poster with its own icon, and Zruxr tries again every two days. A **No cover** filter and a **Find covers** button help you catch the rest, and you can always **use your own image**.
- **Play time that tracks itself.** Launch from Zruxr and the clock runs until the game closes. Totals are saved as you play, and a **Jump back in** row puts your last game one click away.
- **Three views.** Grid, List or Compact, with small, medium or large covers. Each cover's main colour becomes the soft glow behind it.
- **Search, sort and filter.** Press `/` to search; a search box and your filters stay at the top while you scroll, and a letter bar jumps to any letter when sorted by name. Sort by last played, most played, recently added, name or biggest first. Filters: Installed, Never played, Not installed, Updates, File missing, Finished and No cover.
- **Favorites and Collections.** Star the games you love and group the rest your own way.
- **Pick for me.** Can't decide? One button picks a random installed game and asks before starting it.
- **Right-click menu and Ctrl+K.** Quick actions on any game, and a command bar that searches games, pages and actions.
- **Backup and restore** your library, play history and collections from Settings.

### Tools for each game

Open a game's **Edit** window:

- **Won't start?** If a game closes within about 20 seconds, Zruxr says so and offers **Change .exe**. Edit also lists the other programs in the game's folder, best first. **Diagnose** checks the common causes and links the Visual C++ and DirectX downloads.
- **File missing? Find it.** If a game's file disappears, Zruxr looks in its folder for the right program and fixes it.
- **Launch options** such as `-windowed`, **notes**, and an **I finished this game** box.
- **Add play time** for a game you played somewhere else (time can only be added).
- **Save backups.** Pick the folder where the game keeps its saves. Zruxr zips it after every session and keeps the last 5. **Restore** first saves what is there now. Optionally copy each backup to a folder such as OneDrive or Dropbox.
- **Screenshot gallery.** Pick a game's screenshots folder and its newest pictures show in the Edit window.
- **Check files** remembers every file the first time and compares later, so a missing or changed file shows up.
- **Move game** moves a game Zruxr installed to another folder or drive, checks the copy, then removes the original. If anything is off, nothing changes.
- **Desktop shortcut** that starts the game through Zruxr, so play time still counts.
- **Uninstall like Steam.** Deletes the game's files but keeps it in your library with its play time and cover. It shows the exact folder first and refuses shared or system folders.

### Stats and achievements

- **Stats you'll actually look at:** total hours, this week, daily average, busiest day, a 7-day chart and your most played games.
- **Milestones** for hours played, games played, one long game and games finished.
- **22 achievements** in Bronze, Silver and Gold, with progress bars and a pop-up when you unlock one. You can show up to three on your profile.

### Downloads (beta)

- **Sources.** Press **Add source** and paste a web address, or **choose a list from a file** on your PC, or **paste it in** as text. Zruxr reads JSON lists (including Hydra-style lists), web pages and open folders that link to files, and direct file links. Big lists and slow links work, and every source is re-read when Zruxr opens.
- **Shelves and banner cards.** Downloads opens with **Recently added**, **Picked for you** (from what you play) and a row per category. Hover a card for the Download button, Steam reviews and Metacritic.
- **A page for every game.** Banner, description, release date, publisher, **trailers and screenshots**, system requirements and similar games.
- **Wishlist, Surprise me and badges.** Star a game to save it. **Surprise me** opens a random one. Cards show **In library** and **Update** when a source lists a newer version.
- **18+ section** with blurred covers (switch the blur off in Settings), plus search and sorting that Zruxr remembers.
- **Fast and tidy.** Big files download in pieces over several connections. Pause, resume, **Download next**, **Pause all / Resume all**, a speed limit and 1 to 5 downloads at once. Every running download shows a speed graph, current and average speed and time left. A disk space check warns you before a game won't fit.
- **It finishes the job.** Zruxr unpacks `.rar` and `.zip` in the background, tidies the folder, finds the game's `.exe` and adds it to your library.
- **Debrid accounts.** Connect **Real-Debrid**, **AllDebrid** or **TorBox** in Settings and hosts that normally open in your browser (GoFile, MediaFire and so on) download inside Zruxr. Your token is kept encrypted on your PC.
- **Fallbacks.** If a host won't work in the panel: switch host, **Open in browser**, or **I downloaded it**. Zruxr also spots a finished file in your Downloads folder and offers it.
- **Download history** with Retry, Show and Remove. If an antivirus deletes a file, Zruxr tells you and points to Windows Security.

See [Downloads in detail](#downloads-in-detail).

### Friends

Friends is optional and nothing is public. You choose what to share. It needs a one-time server setup: see [Friends setup](#friends-setup).

- **Sections:** Friends, Messages, Activity, Requests and Privacy, with your profile card on top.
- **Profile pictures and profile cards.** A short bio, a banner, an accent colour, up to 3 showcase games and up to 3 achievement badges. Friends see it when they open your profile, and can **compare games** with you.
- **Messages.** Chat with any friend. A chat shows Sent, then Seen with the time, a "New messages" line, and Today / Yesterday labels. If a message fails to send you can try again.
- **Notifications and popups.** A new message shows what your friend wrote with a Reply button, and a Windows notification when Zruxr isn't in front. Cards slide in when a friend comes online or starts a game, and a **While you were away** card sums up what they played. Turn any of it off in Settings; popups stay quiet while you're set to Busy.
- **Activity.** Who is playing right now, and what friends played in the last two weeks, with a "You have it" tag for games in your library.
- **Invite a friend** to the game you're playing, **block** people, and set yourself **Online**, **Busy** or **Invisible**.
- **Privacy.** Hide what you're playing, stop new friend requests, and choose whether notifications show the message text.

### Look and feel

- **12 themes plus Custom.** Dark, Midnight, Violet, Crimson, Forest, Light, Ember, Ocean, Rose, Volt, Nord and Sand. Pick **Custom** to choose your own background, text and accent colours. The Windows title bar and window buttons follow the theme, and unreadable text is fixed for you.
- **Big Picture mode and controller.** Press **F11** for a full-screen layout. A controller moves around: D-pad or stick to move, A to select, B to go back, LB and RB to switch pages.
- **A big panel for your last game** with its art behind it, a typed-in title and a Play button.
- **Animated startup, soft sounds and a "What's new" pop-up** after each update. All can be turned off.
- **First-launch setup.** An empty Library shows four steps (add games, add a source, connect a debrid account, pick a theme) and ticks them off as you go.

### The app

- **Updates itself.** The installed version checks GitHub Releases, downloads new versions in the background and shows a pop-up with a progress bar and **Restart & update**. **Settings > Updates** has a **Check now** button.
- **Accounts are optional.** Zruxr works fully without one. With a free account, your game list and play time follow you between PCs.
- **Lives in the tray.** Closing the window hides Zruxr to the system tray so a game you're playing keeps being tracked. Quit from the tray menu, or turn this off in Settings. Optional **Start with Windows**.
- **Copy debug info** in Settings copies your version, system and recent errors (no passwords, links or folder names) so you can paste it into a bug report.
- **Safe by design.** Your sign-in is encrypted with Windows' own keychain and never reaches the page. Repeated wrong passwords lock sign-in for a minute. Your library is saved crash-safely and only one copy of Zruxr runs at a time. The window runs in a sandbox with a strict content policy, only the launcher window can call the app's functions, and it can only run files you picked in the launcher's own file dialogs. Download links must be public https addresses.

### Shortcuts

| Key | Does |
| --- | --- |
| `Ctrl+K` | Search games, pages and actions |
| `/` | Search the library |
| `Esc` | Clear the search, close a panel |
| `1` to `5` | Library, Favorites, Stats, Friends, Settings |
| `F11` | Big Picture mode |
| Right-click a game | Quick actions and details |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/library.png" alt="Library" /></td>
    <td width="50%"><img src="docs/screenshots/friends.png" alt="Friends page" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Library.</b> Greeting, Play button, numbers, Jump back in</sub></td>
    <td align="center"><sub><b>Friends.</b> Playing now, search, status and a ⋯ menu</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/friends-messages.png" alt="Messages list" /></td>
    <td width="50%"><img src="docs/screenshots/friend-profile.png" alt="Friend profile card" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Messages.</b> Last chat with each friend, unread counts</sub></td>
    <td align="center"><sub><b>Profile card</b> and compare games</sub></td>
  </tr>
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
  <tr>
    <td width="50%"><img src="docs/scan.png" alt="Scanning for installed games" /></td>
    <td width="50%"><img src="docs/screenshots/download-stats.png" alt="Live download stats" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Scan PC</b> finds your installed games</sub></td>
    <td align="center"><sub><b>Live download stats</b></sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/settings.png" alt="Settings page" /></td>
    <td width="50%"><img src="docs/screenshots/themes.png" alt="Eight of the themes" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Settings.</b> Look, popups, downloads and accounts</sub></td>
    <td align="center"><sub><b>Themes.</b> Eight of the twelve</sub></td>
  </tr>
</table>

> The games and people in these pictures are made-up examples.

## Download

Grab the latest build from the [**Releases**](../../releases/latest) page:

| File | What it is |
| --- | --- |
| `Zruxr-Installer-x.y.z.exe` | Animated installer (runs the setup below for you). Updates itself. |
| `Zruxr-Portable-x.y.z.exe` | One file. Double-click to run, no install. Doesn't update itself. |
| `Zruxr-Setup-x.y.z.exe` | Installer with Start menu and desktop shortcuts, plus an uninstaller. Updates itself. |

Windows SmartScreen may warn about an unknown publisher because the app isn't code-signed. Choose **More info**, then **Run anyway**.

## Quick start

1. Click **Scan PC** to find installed games, tick the ones you want and press **Add**. Or click **Add game** and choose a game's `.exe` (or `.bat` / `.cmd`) yourself.
2. Confirm the name if you added one by hand. The name is what's used to find the cover.
3. Hover the cover and press **Play**, or double-click it.

If a cover is wrong or missing, hover the game, click **Edit**, fix the name, or pick your own image. **Find automatically** switches back.

**Game won't start, or closes straight away?** The wrong `.exe` may be selected. Zruxr notices when a game closes within about 20 seconds and offers **Change .exe**. You can also hover the game, press **Edit**, and click another program from the list.

Your library is saved in `%APPDATA%\Zruxr\library.json`, with covers in a `covers` folder beside it and your preferences in `settings.json`.

## Friends setup

Friends runs on the same Supabase project that handles accounts. The app side is built in; the server needs **one file, once** (about a minute):

1. In your Supabase project, open **SQL Editor** and press **New query**.
2. Open [`docs/friends-setup-all.sql`](docs/friends-setup-all.sql), press **Ctrl+A** then **Ctrl+C**, and paste it into the query box.
3. Press **Run**. You should see "Success". It is safe to run again.

Paste what is *inside* the file, not its name. Full guide, including the optional developer profile: [docs/FRIENDS.md](docs/FRIENDS.md).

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
3. The game's `.exe` is picked with the same rules Scan PC uses (`exe-pick.js`): helper programs, installers, crash handlers and extras folders are skipped, a name that matches the game wins, Unreal's `-Win64-Shipping.exe` beats its small stub, and a "Launcher" is only used when nothing better exists. It is added to your library, named from the download title so cover art is found. If it picked wrong, use **Change .exe** (see [Using it](#quick-start)).
4. The archive is deleted once it has unpacked cleanly. If unpacking fails (password, damaged file, no disk space) the archive is kept and **Retry** unpacks it again without downloading.
5. If an archive only contains an installer (`setup.exe`), nothing is added: open the folder, run it, then use **Scan PC**.

A downloaded `.exe` is added straight away. If a host gives you a `.torrent` file, Zruxr keeps it and shows a window explaining how to open it in a torrent app such as qBittorrent (Zruxr has no torrent client of its own). Other archive types (`.7z`, `.iso`, multi-part RARs) are downloaded but not unpacked yet.

### FileKeeper and hosts that open in your browser

Pixeldrain links are fetched by the launcher itself. **FileKeeper** loads quietly in the background, waits out its countdown and presses the download link for you (a small card shows the steps; **Settings > Show the FileKeeper window** shows the page instead). If the page needs you, the window comes to the front.

Every other host has bot protection, so a pop-up explains that and sends you to your normal browser:

1. Press **Open in browser** and download the file there.
2. Zruxr watches your Downloads folder, and when a finished `.zip`, `.rar`, `.7z`, `.iso` or `.exe` appears it offers it with a **Use this file** button. Nothing moves until you press it.
3. If it isn't spotted (your browser saves somewhere else), press **I downloaded it** and pick the file yourself.

Either way the file is moved to your save folder, unpacked and added to your library like any other download. If FileKeeper or Pixeldrain says the file was removed, the download fails right away with "File not found". Every source is re-read each time the launcher opens, and you can press refresh on a source any time.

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
- Automatic covers only match games that exist on Steam, and only on a close name match. That's deliberate, so unofficial games don't end up with the wrong art. Others get a generated poster.
- "Start with Windows" only works in the installed or portable app, not under `npm start`.
- Scan PC doesn't find Microsoft Store / Xbox games, and some Epic games may need the Epic launcher open to run from Zruxr.
- "Whole PC" scans can take a few minutes, and stop after four.
- Friends needs the one-time Supabase setup above. Messages arrive within about 20 seconds, not instantly, and "online" only means a friend hasn't set Invisible.
- Pages from file hosts are shown inside the launcher, but some hosts may refuse to continue in an embedded page (downloads are in beta). Use another host, **Open in browser**, or **I downloaded it**.
- Only `.rar` and `.zip` are unpacked. `.7z`, `.iso` and multi-part RARs are left for you to extract.
- Downloads are in beta: some hosts or games may fail, and the list only shows games with a link on a supported host.
- No built-in torrent client: `.torrent` files are handed to your own torrent app.
- The installer isn't code-signed yet, so Windows SmartScreen shows a warning.
- Windows only for now.

## Roadmap

Done so far is in [CHANGELOG.md](CHANGELOG.md). Still to do:

- [ ] `.lnk` shortcut support
- [ ] `.7z` unpacking
- [ ] Remember each host's success rate and rank hosts automatically
- [ ] Sync favorites and daily history
- [ ] Code-sign the Windows installer

## Releasing an update

Installed copies of Zruxr update themselves from GitHub Releases. To publish a new version, bump `version` in `package.json`, add it to [CHANGELOG.md](CHANGELOG.md), and push a matching tag (`git tag v4.0.0`, `git push origin v4.0.0`). The full guide, including what to check if people don't see an update, is in [docs/RELEASING.md](docs/RELEASING.md).

## Antivirus keeps deleting a download

Zruxr shows a red warning in **Downloads** when a finished file disappears soon after it was saved, with a button that opens Windows Security. Open **Protection history** to see what was removed and why. Zruxr will never tell you to switch your antivirus off. If you trust a file, restore it and exclude only the Zruxr download folder. Running Zruxr as administrator does not help, and makes any bad file more dangerous.

## Responsible use

Zruxr is a launcher and download manager. It doesn't include, host, recommend or index any games, and it ships with no sources. You choose what to add, and you're responsible for making sure you have the right to download and use it. Scan downloaded files with your own antivirus.

## Community

Questions, bug reports, ideas or just want to see what other people are playing? Join the Discord: **[https://discord.gg/Vs3CXtRqkw](https://discord.gg/Vs3CXtRqkw)**

Bug reports are easiest with **Settings > Copy debug info** pasted in.

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## Credits

Typeface: [Inter](https://rsms.me/inter/) by Rasmus Andersson, used under the SIL Open Font License (see `renderer/fonts/LICENSE-Inter.txt`). Cover art uses Steam's public store data for display in your own library; all artwork belongs to its respective owners. Zruxr isn't affiliated with or endorsed by Valve.

## License

[MIT](LICENSE)

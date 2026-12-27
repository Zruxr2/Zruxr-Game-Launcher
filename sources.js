'use strict';
// Sources + Downloads.
//
// A "source" is any web address the user adds: a JSON list of files, a web page or open
// directory that links to files, or a direct link to one file. Zruxr reads it, lists what
// it finds, and downloads the files the user picks (resumable, a few at a time).
//
// Safety rules:
//  - only http(s) addresses are ever fetched
//  - the renderer sends ids / addresses; file names and save paths are decided here
//  - downloaded files are never run automatically
//  - a link that answers with a web page instead of a file is reported, not saved

const { app, ipcMain, dialog, shell, WebContentsView, session, clipboard } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const { parseSource, isHttpUrl, titleFromUrl, sizeText, searchTitle } = require('./sources-parse');
const { downloadParallel, doneBytes, CHUNK: PAR_CHUNK } = require('./parallel');
const { onlyDownloadable, resolveLink, canDownload, canOpenInBrowser, isExternalHost, hostLabel, canUse, isPublicWebUrl, describeHosts, hostHint, popupText } = require('./resolvers');
const { findGameExe, settleExtracted } = require('./postprocess');
const { recordSpeed, writeFileAtomic } = require('./install-utils');
const { categorize } = require('./categories');
const { spotlightScript } = require('./host-auto');

const MAX_SOURCE_BYTES = 64 * 1024 * 1024; // a source list is text; never read more than this
const MAX_ITEMS_PER_SOURCE = 20000; // games kept per source, counted AFTER links we can't use are dropped
const MAX_SCANNED_ITEMS = 60000; // how many entries of a list are looked at
const RULES_VERSION = 3; // bump when the allowed hosts change: sources are then re-read once
const MAX_CRAWL_PAGES = 40;
const MAX_CRAWL_DEPTH = 3;
let MAX_ACTIVE = 3; // changed in Settings ("Downloads at once")
const IDLE_MS = 30000; // a download with no data for this long is treated as stalled
const LAUNCHABLE = new Set(['.exe', '.bat', '.cmd']);
const UNPACKABLE = { '.rar': 'rar', '.zip': 'zip' };
// A page opened for a host's quick check must never hand us something that runs on its own.
const BLOCKED_DOWNLOADS = new Set(['.msi', '.msix', '.appx', '.scr', '.apk', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.ps1', '.jar', '.lnk', '.dll', '.com', '.hta', '.reg', '.crx', '.dmg', '.pkg', '.deb', '.sh']);
const HOST_SESSION = 'persist:zruxr-hosts'; // cookies for the host pages live here, apart from the launcher's own
const OTHER_ARCHIVES = new Set(['.7z', '.iso', '.tar', '.gz', '.tgz', '.bz2', '.xz', '.001']);
const UA = 'Zruxr-Launcher';

const id12 = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

function init({ send, dataDir, getDownloadDir, getSimpleHost, getShowHostWindow, debrid, setDownloadDir, allowPath, addGame, getGame, getWindow, findCover, searchSteam, coverUrlsFor, downloadFirstImage, coversDir, computeTint }) {
  const sourcesFile = () => path.join(dataDir(), 'sources.json');
  const cacheDir = () => path.join(dataDir(), 'sources-cache');
  const downloadsFile = () => path.join(dataDir(), 'downloads.json');

  // ---------- Sources ----------
  function readJson(file, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return fallback;
    }
  }
  function writeJson(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomic(file, JSON.stringify(data));
  }

  const loadSources = () => readJson(sourcesFile(), []);
  const saveSources = (list) => writeJson(sourcesFile(), list);
  const loadItems = (sid) => readJson(path.join(cacheDir(), `${sid}.json`), []);
  const saveItems = (sid, items) => writeJson(path.join(cacheDir(), `${sid}.json`), items);

  // Reads a text response with a hard size cap and a timeout.
  // The timer only counts silence: it restarts whenever data arrives, so a big list on a slow
  // connection still finishes. Nothing may take longer than five minutes in total.
  async function fetchText(url, { timeoutMs = 30000 } = {}) {
    if (!isHttpUrl(url)) throw new Error('Only http:// and https:// addresses can be added.');
    const ctrl = new AbortController();
    let timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const hardStop = setTimeout(() => ctrl.abort(), 5 * 60 * 1000);
    const kick = () => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), timeoutMs); };
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        redirect: 'follow',
        headers: { 'User-Agent': UA, Accept: 'application/json, text/html;q=0.9, */*;q=0.5' },
      });
      if (!res.ok) throw new Error(`The site answered ${res.status} ${res.statusText || ''}`.trim());
      const contentType = res.headers.get('content-type') || '';
      const looksText = /text|json|xml/i.test(contentType) || !contentType;
      if (!looksText) {
        // A direct link to a file: don't read the body, just describe it.
        const length = Number(res.headers.get('content-length')) || 0;
        const disposition = res.headers.get('content-disposition') || '';
        res.body?.cancel().catch(() => {});
        return { text: '', contentType, finalUrl: res.url || url, file: { length, disposition } };
      }
      const reader = res.body.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        kick();
        total += value.length;
        if (total > MAX_SOURCE_BYTES) {
          reader.cancel().catch(() => {});
          throw new Error('That list is bigger than 64 MB, which is more than Zruxr can read. Try a smaller list.');
        }
        chunks.push(value);
      }
      return { text: Buffer.concat(chunks).toString('utf8'), contentType, finalUrl: res.url || url };
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('The site was too slow to send this list. Try again, or save the list as a file and use \u201cChoose a file\u201d.');
      throw e;
    } finally {
      clearTimeout(timer);
      clearTimeout(hardStop);
    }
  }

  // A list that lives on this PC: a file the person picked, or text they pasted.
  const localDir = () => path.join(dataDir(), 'sources-local');
  function readLocalText(source) {
    const file = source.local === 'file' ? source.file : path.join(localDir(), `${String(source.id).replace(/[^a-z0-9]/gi, '')}.txt`);
    if (!file) throw new Error('This list has no file any more.');
    let st;
    try { st = fs.statSync(file); } catch { throw new Error('Could not find that file any more. Remove this source and add it again.'); }
    if (st.size > MAX_SOURCE_BYTES) throw new Error('That file is bigger than 64 MB, which is more than Zruxr can read.');
    return fs.readFileSync(file, 'utf8');
  }
  function scanLocal(source) {
    const text = readLocalText(source);
    const parsed = parseSource(text, '', 'https://local.invalid/');
    if (!parsed) throw new Error('No downloadable files were found in that list.');
    return { name: parsed.name || source.name, items: parsed.items, skipped: parsed.skipped };
  }

  // Reads one source address and returns { name, items, skipped }.
  async function scanSource(url) {
    const first = await fetchText(url);
    if (first.file) {
      const title = fileNameFromDisposition(first.file.disposition) || titleFromUrl(first.finalUrl);
      return {
        name: title,
        skipped: 0,
        items: [{ title, url: first.finalUrl, size: sizeText(first.file.length), sha256: '', date: '' }],
      };
    }
    const parsed = parseSource(first.text, first.contentType, first.finalUrl);
    if (!parsed) throw new Error('No downloadable files were found at that address.');

    let { name, items, skipped } = parsed;
    if (parsed.kind === 'html' && parsed.folders.length) {
      // Open directory: look inside sub-folders too (same site, limited depth and pages).
      const seen = new Set([first.finalUrl]);
      let queue = parsed.folders.map((u) => ({ u, depth: 1 }));
      let pages = 1;
      const known = new Set(items.map((i) => i.url));
      while (queue.length && pages < MAX_CRAWL_PAGES && items.length < MAX_SCANNED_ITEMS) {
        const { u, depth } = queue.shift();
        if (seen.has(u)) continue;
        seen.add(u);
        pages++;
        try {
          const page = await fetchText(u, { timeoutMs: 12000 });
          if (page.file) continue;
          const sub = parseSource(page.text, page.contentType, page.finalUrl);
          if (!sub || sub.kind !== 'html') continue;
          for (const it of sub.items) if (!known.has(it.url)) { known.add(it.url); items.push(it); }
          skipped += sub.skipped;
          if (depth < MAX_CRAWL_DEPTH) queue.push(...sub.folders.map((f) => ({ u: f, depth: depth + 1 })));
        } catch {
          /* an unreadable sub-folder shouldn't fail the whole source */
        }
      }
    }
    if (!items.length) throw new Error('No downloadable files were found at that address.');
    return { name, items: items.slice(0, MAX_SCANNED_ITEMS), skipped };
  }

  function hostName(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
  }

  async function applyScan(source) {
    try {
      const res = source.local ? scanLocal(source) : await scanSource(source.url);
      // Keep only games that have a link we can use (Pixeldrain, or a host opened in a window).
      res.items = onlyDownloadable(res.items).slice(0, MAX_ITEMS_PER_SOURCE);
      if (!res.items.length) throw new Error('No games with a downloadable link were found in this source.');
      source.name = res.name || source.name || (source.local ? 'My list' : hostName(source.url));
      source.count = res.items.length;
      source.skipped = res.skipped;
      source.error = null;
      source.rulesV = RULES_VERSION;
      source.updatedAt = new Date().toISOString();
      // Remember when each game first showed up, for sources that give no dates ("Recently added").
      // The very first read marks everything as old (0), so only games added later count as new.
      const before = new Map();
      try { for (const it of loadItems(source.id) || []) before.set(it.url, it.seen || 0); } catch {}
      const first = before.size === 0;
      const nowMs = Date.now();
      saveItems(source.id, res.items.map((it) => ({ ...it, id: id12(source.id + it.url), seen: before.has(it.url) ? before.get(it.url) : first ? 0 : nowMs })));
    } catch (e) {
      source.error = e.message || 'Could not read this source.';
    }
    return source;
  }

  ipcMain.handle('sources:list', () => loadSources());

  ipcMain.handle('sources:add', async (_e, rawUrl) => {
    const url = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) throw new Error('Enter a full address starting with http:// or https://');
    if (!isHttpUrl(url)) throw new Error('That does not look like a valid address.');
    const sources = loadSources();
    if (sources.some((s) => s.url === url)) throw new Error('That source is already added.');
    const source = {
      id: id12(url + Date.now()),
      url,
      name: hostName(url),
      addedAt: new Date().toISOString(),
      updatedAt: null,
      count: 0,
      skipped: 0,
      error: null,
    };
    await applyScan(source);
    if (source.error) throw new Error(source.error); // don't keep a source that gave nothing on first read
    sources.push(source);
    saveSources(sources);
    return source;
  });

  // Add a list from a file on this PC.
  ipcMain.handle('sources:addFile', async () => {
    const win = getWindow && getWindow();
    const res = await dialog.showOpenDialog(win, { title: 'Choose a source list', properties: ['openFile'], filters: [{ name: 'Source lists', extensions: ['json', 'txt', 'html', 'htm'] }, { name: 'All files', extensions: ['*'] }] });
    if (res.canceled || !res.filePaths[0]) return null;
    const file = res.filePaths[0];
    const sources = loadSources();
    if (sources.some((s) => s.local === 'file' && s.file === file)) throw new Error('That file is already added.');
    const source = { id: id12('file:' + file + Date.now()), url: 'file: ' + path.basename(file), local: 'file', file, name: path.basename(file).replace(/\.[^.]+$/, ''), addedAt: new Date().toISOString(), updatedAt: null, count: 0, skipped: 0, error: null };
    await applyScan(source);
    if (source.error) throw new Error(source.error);
    sources.push(source);
    saveSources(sources);
    return source;
  });

  // Add a list from text the person pasted.
  ipcMain.handle('sources:addText', async (_e, rawText, rawName) => {
    const text = String(rawText || '');
    if (!text.trim()) throw new Error('Paste the list first.');
    if (text.length > MAX_SOURCE_BYTES) throw new Error('That is more than 64 MB, which is more than Zruxr can read.');
    const name = String(rawName || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60) || 'Pasted list';
    const sources = loadSources();
    const source = { id: id12('text:' + Date.now() + text.length), url: 'pasted list', local: 'text', name, addedAt: new Date().toISOString(), updatedAt: null, count: 0, skipped: 0, error: null };
    fs.mkdirSync(localDir(), { recursive: true });
    writeFileAtomic(path.join(localDir(), `${source.id}.txt`), text);
    await applyScan(source);
    if (source.error) { try { fs.rmSync(path.join(localDir(), `${source.id}.txt`), { force: true }); } catch {} throw new Error(source.error); }
    sources.push(source);
    saveSources(sources);
    return source;
  });

  ipcMain.handle('sources:refresh', async (_e, sid) => {
    const sources = loadSources();
    const source = sources.find((s) => s.id === sid);
    if (!source) return null;
    await applyScan(source);
    saveSources(sources);
    return source;
  });

  ipcMain.handle('sources:remove', (_e, sid) => {
    saveSources(loadSources().filter((s) => s.id !== sid));
    itemsCache.delete(sid);
    try { fs.rmSync(path.join(localDir(), `${String(sid).replace(/[^a-z0-9]/gi, '')}.txt`), { force: true }); } catch {}
    try { fs.rmSync(path.join(cacheDir(), `${String(sid).replace(/[^a-z0-9]/gi, '')}.json`), { force: true }); } catch {}
    return true;
  });

  const itemsCache = new Map(); // source id -> { sig, items }
  // Every item from every source, flattened for the search box.
  ipcMain.handle('sources:items', () => {
    const out = [];
    for (const s of loadSources()) {
      // Reading and sorting thousands of games into sections is slow, so it is remembered until the file changes.
      let sig = '';
      try { const st = fs.statSync(path.join(cacheDir(), `${s.id}.json`)); sig = `${st.mtimeMs}:${st.size}:${s.name}:${Math.floor(Date.now() / 3600000)}`; } catch {} // the hour is in the key because "New" depends on today
      const hit = sig && itemsCache.get(s.id);
      if (hit && hit.sig === sig) { for (const it of hit.items) out.push(it); continue; }
      const items = loadItems(s.id).map((it) => ({ ...it, sourceId: s.id, sourceName: s.name, sections: categorize(it) }));
      if (sig) itemsCache.set(s.id, { sig, items });
      for (const it of items) out.push(it);
    }
    const visibleGames = onlyDownloadable(out);
    return visibleGames;
  });

  // Read every source again a moment after start-up (quietly, one at a time), so the lists are fresh each
  // time the launcher opens. A source that can't be reached keeps its old list and just shows the error.
  setTimeout(async () => {
    try {
      const sources = loadSources();
      if (!sources.length) return;
      for (const s of sources) await applyScan(s);
      saveSources(sources);
      send('sources:changed', true);
    } catch { /* best effort: the person can still press Refresh */ }
  }, 3000);

  // ---------- Cover art for the download cards ----------
  // Looked up by (cleaned) title with the same Steam search the library uses, one card at a
  // time as it scrolls into view. Results are remembered, including "no cover found" for a week.
  const coverCacheFile = () => path.join(dataDir(), 'source-covers.json');
  let coverCache = null;
  const WEEK = 24 * 3600 * 1000; // retry misses daily
  const pendingCovers = new Map(); // key -> Promise
  let coverSlots = 3;
  const coverWaiters = [];

  async function withCoverSlot(fn) {
    if (coverSlots <= 0) await new Promise((r) => coverWaiters.push(r));
    coverSlots--;
    try { return await fn(); } finally { coverSlots++; coverWaiters.shift()?.(); }
  }


  // Looser lookup for titles the strict match misses: shorter queries, best word overlap wins.
  const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !['the', 'of', 'and', 'edition', 'deluxe', 'definitive', 'complete', 'goty'].includes(w));
  async function looseCover(query) {
    const w = words(query);
    const variants = [...new Set([
      query.split(/\s*[:\-–]\s*/)[0],
      w.slice(0, 4).join(' '),
      w.slice(0, 3).join(' '),
      w.slice(0, 2).join(' '),
      w[0] && w[0].length >= 5 ? w[0] : '',
    ].map((v) => v.trim()).filter((v) => v.length >= 3))];
    for (const term of variants) {
      let items = [];
      try { items = await searchSteam(term); } catch { continue; }
      const tw = new Set(words(term));
      let best = null;
      let bestScore = 0;
      for (const it of items.slice(0, 6)) {
        const iw = words(it.name);
        const hits = iw.filter((x) => tw.has(x)).length;
        const score = hits / Math.max(tw.size, iw.length || 1);
        if (score > bestScore) { bestScore = score; best = it; }
      }
      // last variant: accept the top result if it shares the first word
      if (!best && items[0] && w[0] && words(items[0].name).includes(w[0])) best = items[0];
      if (best) {
        const img = await downloadFirstImage(coverUrlsFor(best.id));
        if (img) return img;
      }
    }
    return null;
  }

  // One lookup for both the Downloads cards and the Library, so a game never has art in one place and not the other.
  async function lookupCover(title) {
    const query = searchTitle(String(title || '').slice(0, 300));
    if (query.length < 2) return null;
    const key = query.toLowerCase();
    if (!coverCache) coverCache = readJson(coverCacheFile(), {});
    const hit = coverCache[key];
    if (hit && hit.v === 2 && (hit.file ? fs.existsSync(path.join(coversDir(), hit.file)) : Date.now() - hit.at < WEEK)) {
      return hit.file ? { file: hit.file, tint: hit.tint || null } : null;
    }
    if (pendingCovers.has(key)) return pendingCovers.get(key);
    const job = withCoverSlot(async () => {
      let img = null;
      try { img = await findCover({ name: query, path: '' }); } catch {}
      if (!img) { try { img = await looseCover(query); } catch {} }
      let entry = { file: null, at: Date.now(), v: 2 };
      if (img) {
        const file = `src-${id12(key)}${img.ext}`;
        fs.mkdirSync(coversDir(), { recursive: true });
        fs.writeFileSync(path.join(coversDir(), file), img.buf);
        entry = { file, tint: computeTint(file), at: Date.now(), v: 2 };
      }
      coverCache[key] = entry;
      try { writeJson(coverCacheFile(), coverCache); } catch {}
      return entry.file ? { file: entry.file, tint: entry.tint || null } : null;
    }).finally(() => pendingCovers.delete(key));
    pendingCovers.set(key, job);
    return job;
  }
  ipcMain.handle('sources:cover', (_e, title) => lookupCover(title));

  // ---------- Downloads ----------
  const downloads = new Map(); // id -> entry (see makeEntry)
  const controllers = new Map(); // id -> AbortController

  function makeEntry(fields) {
    return {
      id: crypto.randomBytes(6).toString('hex'),
      url: '',
      title: '',
      sourceName: '',
      sha256: '',
      fileName: '',
      dir: '', // folder chosen for this download ('' = the default download folder)
      filePath: '',
      partPath: '',
      total: 0,
      received: 0,
      speed: 0,
      linkIndex: 0, // which of the item's links the panel is showing
      adopted: false,
      via: 'direct', // 'direct' (fetched by the launcher) | 'browser' (the person finishes the host's check in a window)
      status: 'queued', // queued | waiting | downloading | paused | extracting | done | error
      error: '',
      archivePath: '', // the downloaded archive while it is waiting to be / being unpacked
      tmpDir: '', // temporary folder used while unpacking
      extractPct: 0,
      verifiedAt: 0, // when a finished file was last seen on disk
      missing: false, // a finished file vanished soon after it was saved (usually antivirus)
      reinstallOf: '', // library game id when this download is re-installing an uninstalled game
      startedAt: 0,
      avgSpeed: 0,
      peakSpeed: 0,
      speedHistory: [],
      addedToLibrary: false,
      note: '',
      addedAt: new Date().toISOString(),
      ...fields,
    };
  }

  function publicEntry(d) {
    const { partPath, par, ...rest } = d;
    return rest;
  }

  function persist() {
    writeJson(downloadsFile(), [...downloads.values()].slice(-200).map(({ speedHistory, ...rest }) => rest));
  }

  let pushTimer = null;
  function push(immediate = false) {
    const go = () => {
      pushTimer = null;
      send('downloads:changed', [...downloads.values()].map(publicEntry));
    };
    if (immediate) { clearTimeout(pushTimer); go(); return; }
    if (!pushTimer) pushTimer = setTimeout(go, 250);
  }

  // Restore history. Anything that was mid-download when the app closed becomes "paused".
  for (const d of readJson(downloadsFile(), [])) {
    if (!d || typeof d.id !== 'string') continue;
    if (d.via === 'browser' && (d.status === 'waiting' || d.status === 'downloading' || d.status === 'paused')) {
      d.status = 'error';
      d.error = 'This download was interrupted. Press Retry to open the page again.';
      if (d.partPath) { try { fs.rmSync(d.partPath, { force: true }); } catch {} d.partPath = ''; }
      d.received = 0;
    }
    if (d.status === 'extracting') {
      d.status = 'error';
      d.error = 'Unpacking was interrupted. Press Retry to unpack it again.';
      if (d.tmpDir) { try { fs.rmSync(d.tmpDir, { recursive: true, force: true }); } catch {} d.tmpDir = ''; }
    }
    if (d.status === 'downloading' || d.status === 'queued') d.status = 'paused';
    if (d.status === 'paused') {
      let size = 0;
      if (d.partPath) { try { size = fs.statSync(d.partPath).size; } catch {} }
      // Only an error if data we already had has vanished. A download that never got going just restarts.
      if (!size && d.received > 0) { d.status = 'error'; d.error = 'Partial file is gone. Remove it and download again.'; }
      d.received = d.par ? (size ? doneBytes(d.par) : 0) : size; // a download done in pieces counts only the finished pieces
    }
    d.speed = 0;
    downloads.set(d.id, d);
  }

  function fileNameFromDisposition(header) {
    if (!header) return '';
    let m = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
    if (m) { try { return decodeURIComponent(m[1].trim().replace(/^"|"$/g, '')); } catch {} }
    m = /filename\s*=\s*"([^"]+)"/.exec(header) || /filename\s*=\s*([^;]+)/.exec(header);
    return m ? m[1].trim() : '';
  }

  // Builds a safe file name: no folders, no characters Windows rejects, no reserved names.
  function safeFileName(name) {
    let n = path.basename(String(name || '').replace(/\\/g, '/'));
    n = n.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^[. ]+|[. ]+$/g, '');
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(n)) n = '_' + n;
    if (n.length > 150) {
      const ext = path.extname(n).slice(0, 12);
      n = n.slice(0, 150 - ext.length) + ext;
    }
    return n || 'download';
  }

  function uniquePath(dir, name) {
    const ext = path.extname(name);
    const base = path.basename(name, ext);
    let candidate = path.join(dir, name);
    for (let i = 1; fs.existsSync(candidate); i++) candidate = path.join(dir, `${base} (${i})${ext}`);
    return candidate;
  }

  function activeCount() {
    let n = 0;
    for (const d of downloads.values()) if (d.status === 'downloading') n++;
    return n;
  }

  function pump() {
    // "Download next" puts a queued download at the front of the line.
    const waiting = [...downloads.values()].filter((d) => d.status === 'queued').sort((a, b) => (b.priority || 0) - (a.priority || 0));
    for (const d of waiting) {
      if (activeCount() >= MAX_ACTIVE) break;
      if (!controllers.has(d.id)) run(d); // an old aborted run may still be winding down
    }
  }

  // Speed limit for all downloads together (bytes per second, 0 = no limit), shared between the active ones.
  let limitBps = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let connections = 4;
  function makeThrottle() {
    let t0 = Date.now(), bytes = 0;
    return async function throttle(n, signal) {
      if (!limitBps) { t0 = Date.now(); bytes = 0; return; }
      bytes += n;
      const cap = limitBps / Math.max(1, activeCount());
      const wait = (bytes / cap) * 1000 - (Date.now() - t0);
      if (wait > 5) await sleep(Math.min(wait, 1000));
      if (Date.now() - t0 > 2000) { t0 = Date.now(); bytes = 0; }
      if (signal && signal.aborted) return;
    };
  }

  async function sha256File(file) {
    return new Promise((resolve, reject) => {
      const h = crypto.createHash('sha256');
      fs.createReadStream(file).on('data', (c) => h.update(c)).on('error', reject).on('end', () => resolve(h.digest('hex')));
    });
  }

  // Turns a failed response into a readable message. Pixeldrain explains rate limits and
  // daily caps in a small JSON body, so show that instead of just the status code.
  async function describeFailure(r) {
    if (r.status === 404 || r.status === 410) return 'File not found. The host says it was removed, or the link in the source is old.';
    const base = `The site answered ${r.status} ${r.statusText || ''}`.trim();
    try {
      const ty = (r.headers.get('content-type') || '').toLowerCase();
      if (!ty.includes('json')) return base;
      const text = (await r.text()).slice(0, 4000);
      const j = JSON.parse(text);
      const msg = String((j && (j.message || j.value)) || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      return msg ? `${base}: ${msg}` : base;
    } catch {
      return base;
    }
  }

  // reader.read() that gives up if no data arrives for IDLE_MS.
  function readWithIdle(reader) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('The connection stalled (no data for 30 seconds). Press resume to continue where it stopped.')),
        IDLE_MS
      );
      reader.read().then(
        (v) => { clearTimeout(timer); resolve(v); },
        (e) => { clearTimeout(timer); reject(e); }
      );
    });
  }

  // Direct links from a debrid service for downloads running right now (short lived, so never saved to disk).
  const debridUrls = new Map();
  const dlUrl = (d) => debridUrls.get(d.id) || resolveLink(d.url);

  async function run(d) {
    d.status = 'downloading';
    d.error = '';
    d.speed = 0;
    const ctrl = new AbortController();
    controllers.set(d.id, ctrl);
    push(true);

    let out = null;
    let linkFailed = false; // true when the host itself refused us (as opposed to a disk or unpacking problem)
    try {
      const dir = d.dir || getDownloadDir();
      fs.mkdirSync(dir, { recursive: true });
      if (!d.partPath) d.partPath = path.join(dir, `${d.id}.zruxr-part`);

      let start = 0;
      try { start = fs.statSync(d.partPath).size; } catch {}
      if (d.par) start = 0; // a download done in pieces is resumed piece by piece, not from the end of the file
      const headers = { 'User-Agent': UA };
      if (start > 0) headers.Range = `bytes=${start}-`;

      // Hosts that need a browser can go through Real-Debrid / AllDebrid instead: ask for a direct link first.
      debridUrls.delete(d.id);
      if (d.debrid) {
        let why = '';
        for (const u of [d.url, ...(d.alts || [])].filter((x) => isExternalHost(x))) {
          try {
            const r = await debrid.unrestrict(u, ctrl.signal);
            debridUrls.set(d.id, r.url);
            if (r.name && !d.fileName) d.fileName = r.name;
            break;
          } catch (e) {
            if (ctrl.signal.aborted) throw e;
            why = e.message;
          }
        }
        if (!debridUrls.has(d.id)) { linkFailed = true; throw new Error(why || 'The debrid service could not get a direct link.'); }
      }

      // Try the main link, then any mirrors the source listed, until one answers with a file.
      let res = null;
      let lastErr = '';
      for (const u of (debridUrls.has(d.id) ? [debridUrls.get(d.id)] : [d.url, ...(d.alts || [])].filter(canDownload))) {
        try {
          const r = await fetch(resolveLink(u), { signal: ctrl.signal, redirect: 'follow', headers });
          const ty = (r.headers.get('content-type') || '').toLowerCase();
          if (r.ok && !(ty.includes('text/html') && !/attachment/i.test(r.headers.get('content-disposition') || ''))) {
            res = r;
            if (u !== d.url) { d.alts = [d.url, ...(d.alts || []).filter((x) => x !== u)]; d.url = u; }
            break;
          }
          if (r.status === 416) { lastErr = 'The partial file does not match the server.'; res = r; break; }
          lastErr = r.ok ? 'This link opens a web page, not a file.' : await describeFailure(r);
          try { await r.body?.cancel(); } catch {}
        } catch (e) {
          if (ctrl.signal.aborted) throw e;
          lastErr = e.message;
        }
      }
      if (!res) {
        linkFailed = true;
        // Rate limits and server trouble say nothing about the link being dead.
        const dead = !/\b(429|403|5\d\d)\b/.test(lastErr) && !/^File not found/.test(lastErr);
        throw new Error(dead ? `${lastErr} (the link in this source looks dead)` : lastErr);
      }
      if (res.status === 416) {
        // The partial file doesn't match what the server has. Start over.
        res.body?.cancel().catch(() => {});
        fs.rmSync(d.partPath, { force: true });
        start = 0;
        res = await fetch(dlUrl(d), { signal: ctrl.signal, redirect: 'follow', headers: { 'User-Agent': UA } });
      }
      if (!res.ok) throw new Error(await describeFailure(res));

      const type = (res.headers.get('content-type') || '').toLowerCase();
      const disposition = res.headers.get('content-disposition') || '';
      if (type.includes('text/html') && !/attachment/i.test(disposition)) {
        res.body?.cancel().catch(() => {});
        throw new Error('This link opens a web page, not a file. Open it in your browser to find the real download link.');
      }

      const resumed = res.status === 206 && start > 0;
      if (!resumed) start = 0;
      const length = Number(res.headers.get('content-length')) || 0;
      d.total = length ? start + length : 0;
      d.received = start;

      if (!d.fileName) {
        d.fileName = safeFileName(fileNameFromDisposition(disposition) || titleFromUrl(res.url || d.url));
      }

      const throttle = makeThrottle();
      let lastTick = Date.now();
      let lastBytes = d.received;
      const tick = () => {
        const now = Date.now();
        if (now - lastTick >= 500) {
          d.speed = Math.round(((d.received - lastBytes) * 1000) / (now - lastTick));
          if (!d.startedAt) d.startedAt = now;
          recordSpeed(d, d.speed);
          lastTick = now;
          lastBytes = d.received;
          push();
        }
      };

      // Big files from a server that allows it: pull several pieces at once.
      let inPieces = false;
      if (!resumed && res.status === 200 && length >= 64 * 1024 * 1024 && connections > 1 && !d.noParallel
          && /bytes/i.test(res.headers.get('accept-ranges') || '')) {
        res.body?.cancel().catch(() => {});
        if (!d.par || d.par.total !== length || d.par.chunk !== PAR_CHUNK) { d.par = { total: length, chunk: PAR_CHUNK, done: [] }; try { fs.rmSync(d.partPath, { force: true }); } catch {} }
        d.received = doneBytes(d.par);
        lastBytes = d.received;
        try {
          await downloadParallel({
            url: res.url || dlUrl(d), partPath: d.partPath, total: length, chunk: PAR_CHUNK, conns: connections,
            done: new Set(d.par.done), headers: { 'User-Agent': UA }, signal: ctrl.signal, throttle,
            onBytes: (n) => { d.received += n; tick(); },
            onChunk: (i) => { d.par.done.push(i); },
          });
          inPieces = true;
        } catch (e) {
          if (ctrl.signal.aborted) throw e;
          if (e.code !== 'NO_RANGE') throw e;
          // The server said it could, but can't: do it the ordinary way from now on.
          d.noParallel = true; d.par = null;
          try { fs.rmSync(d.partPath, { force: true }); } catch {}
          start = 0; d.received = 0; lastBytes = 0;
          res = await fetch(dlUrl(d), { signal: ctrl.signal, redirect: 'follow', headers: { 'User-Agent': UA } });
          if (!res.ok) throw new Error(await describeFailure(res));
        }
      }

      if (!inPieces) {
        out = fs.createWriteStream(d.partPath, { flags: resumed ? 'a' : 'w' });
        const writeErr = new Promise((_, rej) => out.on('error', rej));
        writeErr.catch(() => {});

        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await Promise.race([readWithIdle(reader), writeErr]);
          if (done) break;
          if (!out.write(value)) await Promise.race([new Promise((r) => out.once('drain', r)), writeErr]);
          d.received += value.length;
          await throttle(value.length, ctrl.signal);
          tick();
        }
        await new Promise((r) => out.end(r));
        out = null;
      }
      d.par = null;

      if (d.total && d.received < d.total) throw new Error('The connection closed before the file finished.');

      if (d.sha256) {
        const got = await sha256File(d.partPath);
        if (got !== d.sha256) {
          fs.rmSync(d.partPath, { force: true });
          throw new Error('The file does not match its checksum, so it was deleted. Try downloading again.');
        }
      }

      d.filePath = uniquePath(dir, d.fileName);
      fs.renameSync(d.partPath, d.filePath);
      d.fileName = path.basename(d.filePath);
      d.partPath = '';
      d.total = d.total || d.received;
      d.status = 'done';
      d.speed = 0;
      postProcess(d); // unpack archives / add games to the library
    } catch (e) {
      if (out) out.destroy();
      if (ctrl.signal.aborted) {
        // pause() / cancel() already set the status
      } else {
        d.status = 'error';
        d.error = e.message || 'Download failed.';
        d.speed = 0;
        ctrl.abort(); // make sure a stalled connection is really closed
        // The direct link failed but the game has other hosts: open the next one so the person is not stuck.
        if (linkFailed && hostLinks(d).length) {
          try { if (d.partPath) fs.rmSync(d.partPath, { force: true }); } catch {}
          d.partPath = '';
          d.via = 'browser';
          d.debrid = false; // the debrid service could not help: continue in the browser
          d.status = 'waiting';
          d.linkIndex = 0;
          d.received = 0;
          d.total = 0;
          d.error = '';
          d.note = `${e.message || 'The direct download failed'}. Trying another host.`;
          try { openHost(d); } catch (err) { failBrowserDownload(d, err.message); }
        }
      }
    } finally {
      if (controllers.get(d.id) === ctrl) controllers.delete(d.id);
      debridUrls.delete(d.id);
      persist();
      push(true);
      pump();
    }
  }

  // ---------- After a download: unpack, then add the game to the library ----------
  const workers = new Map(); // download id -> Worker while unpacking
  let extractChain = Promise.resolve(); // unpack one archive at a time

  function postProcess(d) {
    const ext = path.extname(d.filePath).toLowerCase();
    if (UNPACKABLE[ext]) {
      d.archivePath = d.filePath;
      d.status = 'extracting';
      d.extractPct = 0;
      d.error = '';
      d.note = '';
      extractChain = extractChain.then(() => extractArchive(d)).catch(() => {});
    } else if (LAUNCHABLE.has(ext) && d.via === 'browser' && !d.adopted) {
      // It came from a web page, so be careful: leave it for the person to check first.
      d.note = 'Downloaded from a web page, so it was not added automatically. Check it, then use Add to library.';
    } else if (LAUNCHABLE.has(ext)) {
      autoAdd(d, d.filePath).then(() => { persist(); push(true); });
    } else if (ext === '.torrent') {
      // Zruxr has no torrent client. It keeps the small .torrent file and points the person to a torrent app.
      d.torrent = true;
      d.note = 'This is a torrent file, not the game itself. Open it with a torrent app such as qBittorrent to download the game.';
    } else if (OTHER_ARCHIVES.has(ext)) {
      d.note = `Zruxr can't unpack ${ext} files yet. Extract it yourself, then use Scan PC.`;
    }
  }

  async function autoAdd(d, exePath, installDir) {
    try {
      // Remember where it went and how to get it again, so it can be uninstalled and reinstalled later.
      const meta = {
        install: installDir ? { dir: installDir, root: path.dirname(installDir) } : { file: exePath, root: path.dirname(exePath) },
        dl: { title: d.title, url: d.url, alts: d.alts || [], sha256: d.sha256 || '', sourceName: d.sourceName || '', dir: d.dir || '' },
        reinstallOf: d.reinstallOf || '',
      };
      await addGame(exePath, searchTitle(d.title) || d.title || path.basename(exePath, '.exe'), meta);
      d.addedToLibrary = true;
    } catch {
      d.note = 'Downloaded, but it could not be added to the library automatically.';
    }
  }

  function runWorker(d, archive, target, kind) {
    return new Promise((resolve, reject) => {
      const w = new Worker(path.join(__dirname, 'extract-worker.js'), { workerData: { archive, target, kind } });
      workers.set(d.id, w);
      let finished = false;
      w.on('message', (m) => {
        if (m.type === 'progress') { d.extractPct = m.pct; push(); }
        else if (m.type === 'done') { finished = true; resolve(); }
        else if (m.type === 'error') { finished = true; reject(new Error(m.message)); }
      });
      w.on('error', (e) => { finished = true; reject(e); });
      w.on('exit', () => {
        workers.delete(d.id);
        if (!finished) reject(new Error('The unpacker stopped unexpectedly.'));
      });
    });
  }

  async function extractArchive(d) {
    if (!downloads.has(d.id) || d.status !== 'extracting') return; // removed while waiting
    const archive = d.archivePath;
    const kind = UNPACKABLE[path.extname(archive).toLowerCase()];
    const dir = path.dirname(archive);
    const tmp = path.join(dir, `.zruxr-extract-${d.id}`);
    d.tmpDir = tmp;
    const cleanTmp = () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} };
    try {
      cleanTmp();
      fs.mkdirSync(tmp, { recursive: true });
      push(true);
      await runWorker(d, archive, tmp, kind);
      if (!downloads.has(d.id)) { cleanTmp(); return; }

      const base = path.basename(archive, path.extname(archive));
      const nice = safeFileName(searchTitle(d.title) || base);
      const dest = settleExtracted(tmp, dir, nice, uniquePath);
      const found = findGameExe(dest, d.title);
      try { fs.rmSync(archive, { force: true }); } catch {} // unpacked fine, so the archive is no longer needed
      d.archivePath = '';
      d.tmpDir = '';
      d.status = 'done';
      if (found.exe) {
        d.filePath = found.exe;
        d.fileName = path.basename(found.exe);
        await autoAdd(d, found.exe, dest);
      } else {
        d.filePath = dest;
        d.fileName = path.basename(dest);
        d.note = found.installerOnly
          ? 'Unpacked, but it only contains an installer. Open the folder and run it, then use Scan PC.'
          : 'Unpacked, but no game .exe was found. Open the folder to look.';
      }
    } catch (e) {
      cleanTmp();
      if (!downloads.has(d.id)) return;
      d.tmpDir = '';
      d.status = 'error';
      d.damaged = /damaged or incomplete/i.test(e.message || ''); // Retry then downloads it again instead of unpacking the same bad file
      d.error = d.damaged ? 'The archive looks damaged or incomplete. Press Retry to download it again.' : `Unpacking failed: ${e.message || 'unknown error'}`; // otherwise the archive is kept so Retry just unpacks again
    } finally {
      persist();
      push(true);
    }
  }

  // ---------- Hosts that open in a window (Gofile, FileKeeper, ...) ----------
  // The host's page opens in a panel inside the launcher. The person does the host's own check
  // (press Download, wait) like in any browser. As soon as the page starts a file download the
  // launcher takes it over: it is saved to the chosen folder, shown in the downloads list,
  // unpacked and added to the library like any other download.
  const PANEL = { top: 68, side: 28, bottom: 28, header: 104 }; // header = 56px title row + 48px how-to strip // layout shared with the renderer's panel
  const hostJobs = new Map(); // webContents id -> download id
  const hostViews = new Map(); // download id -> WebContentsView
  const hostItems = new Map(); // download id -> Electron DownloadItem
  let hostSession = null;
  let activeHost = null; // download id whose page is on screen right now
  const hostLog = new Map(); // download id -> last few things the host page did (for "Copy debug info")
  const logHost = (did, msg) => {
    const a = hostLog.get(did) || [];
    a.push(`${new Date().toISOString().slice(11, 19)} ${String(msg).replace(/https?:\/\/[^\s"'<>)]+/g, (m) => '[' + (hostOf(m) || 'link') + ']').slice(0, 200)}`);
    if (a.length > 40) a.shift();
    hostLog.set(did, a);
  };
  const showWinOn = () => { try { return getShowHostWindow ? getShowHostWindow() === true : false; } catch { return false; } };
  const simpleOn = () => { try { return getSimpleHost ? getSimpleHost() !== false : true; } catch { return true; } };
  const hostKeyOf = (u) => { const p = hostOf(u).split('.'); return p.length > 1 ? p[p.length - 2] : p[0]; };
  let resizeHooked = false;

  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const siteOf = (u) => hostOf(u).split('.').slice(-2).join('.'); // good enough to tell "same site" apart
  const hostLinks = (d) => [d.url, ...(d.alts || [])].filter(canOpenInBrowser);
  const mainWin = () => { const w = getWindow && getWindow(); return w && !w.isDestroyed() ? w : null; };

  function getHostSession() {
    if (!hostSession) {
      hostSession = session.fromPartition(HOST_SESSION);
      hostSession.setPermissionRequestHandler((_wc, _permission, cb) => cb(false)); // no camera, location, notifications...
      hostSession.on('will-download', onHostDownload);
      // For "Copy debug info": which requests the host page made and how they ended (host + path with long ids removed).
      const shortUrl = (u) => {
        try { const x = new URL(u); return x.hostname + x.pathname.replace(/[A-Za-z0-9_-]{16,}/g, '[id]').slice(0, 80); } catch { return '(bad address)'; }
      };
      const KINDS = new Set(['xhr', 'subFrame', 'mainFrame']);
      hostSession.webRequest.onCompleted((det) => {
        const did = hostJobs.get(det.webContentsId);
        if (did && KINDS.has(det.resourceType)) logHost(did, `net ${det.method} ${det.statusCode} ${det.resourceType}: ${shortUrl(det.url)}`);
      });
      hostSession.webRequest.onErrorOccurred((det) => {
        const did = hostJobs.get(det.webContentsId);
        if (did && det.error !== 'net::ERR_ABORTED') logHost(did, `net FAILED ${det.error} ${det.resourceType}: ${shortUrl(det.url)}`);
      });
    }
    return hostSession;
  }

  function relayoutHost() {
    const win = mainWin();
    const view = activeHost && hostViews.get(activeHost);
    if (!win || !view) return;
    const [w, h] = win.getContentSize();
    // 1px inside the panel's border so the rounded card still shows around the page
    view.setBounds({
      x: PANEL.side + 1,
      y: PANEL.top + PANEL.header,
      width: Math.max(240, w - PANEL.side * 2 - 2),
      height: Math.max(200, h - PANEL.top - PANEL.header - PANEL.bottom - 1),
    });
  }

  const hostStatus = (d, message, popup) => send('hostview:status', { id: d.id, message: message || '', popup: !!popup, host: hostOf(hostViews.get(d.id)?.webContents.getURL() || '') });

  function sendHostPanel(d) {
    const links = hostLinks(d);
    const idx = Math.min(d.linkIndex || 0, Math.max(0, links.length - 1));
    send('hostview:open', {
      id: d.id,
      title: d.title,
      layout: PANEL,
      links: describeHosts(links).map((h, i) => ({ label: h.label, issue: h.issue, active: i === idx })), // same names as the download dialog
      host: hostOf(hostViews.get(d.id)?.webContents.getURL() || links[idx] || ''),
      hint: links[idx] ? hostHint(links[idx]) : '', // what to press on this host's page
    });
  }

  // ---- quiet mode: FileKeeper loads in the background (kept "on screen" far off to the left so Chromium doesn't slow
  // it down) and the launcher shows a small progress card. The window comes to the front only if the person is needed.
  const hiddenJobs = new Map(); // download id -> { t0, step, timer, revealed }
  // The page keeps a normal size, but only its top-left pixel pokes into the window's bottom-right corner. Completely outside
  // the window, Chromium decides nobody can see the page and pauses it (the countdown stalls); one pixel inside, it keeps running.
  const hiddenBounds = () => { const win = mainWin(); const [w, h] = win ? win.getContentSize() : [1200, 800]; return { x: Math.max(0, w - 1), y: Math.max(0, h - 1), width: 1000, height: 700 }; };
  let hiddenResizeHooked = false;
  const replaceHidden = () => { for (const [did, job] of hiddenJobs) { const v = hostViews.get(did); if (v && !job.revealed) { try { v.setBounds(hiddenBounds()); } catch {} } } };
  const tellWait = (d, step) => send('hostview:wait', { id: d.id, title: d.title, step, host: 'FileKeeper' });

  function startHidden(d, view) {
    const win = mainWin();
    if (!win) throw new Error('The launcher window is not available.');
    const wc = view.webContents;
    try { wc.setBackgroundThrottling(false); wc.setAudioMuted(true); } catch {}
    win.contentView.addChildView(view);
    view.setBounds(hiddenBounds());
    if (!hiddenResizeHooked) { hiddenResizeHooked = true; win.on('resize', replaceHidden); }
    const job = { t0: Date.now(), step: 'open', timer: null, revealed: false };
    hiddenJobs.set(d.id, job);
    logHost(d.id, 'quiet mode: the page loads in the background');
    tellWait(d, 'open');
    job.timer = setInterval(async () => {
      if (wc.isDestroyed()) { endHidden(d.id, 'closed'); return; }
      let st = null;
      try { st = await wc.executeJavaScript('window.__zrState ? window.__zrState() : null', true); } catch { /* page is changing */ }
      if (!hiddenJobs.has(d.id) || job.revealed) return;
      if (st && job.step === 'open') { job.step = 'wait'; tellWait(d, 'wait'); } // the page is up: now it waits out its own countdown
      if (st && st.seen && job.step !== 'click') { job.step = 'click'; tellWait(d, 'click'); }
      if (st && st.missing) { failMissing(d, 'FileKeeper'); return; }
      if (st && st.count != null) { // the page's own countdown: if it stops moving, the page is being held back, so show it
        if (st.count !== job.lastCount) { job.lastCount = st.count; job.lastChange = Date.now(); logHost(d.id, `page countdown: ${st.count}`); }
        else if (Date.now() - job.lastChange > 8000) { revealHost(d, 'the page countdown stopped moving'); return; }
      }
      if ((st && (st.fallback || st.off)) || Date.now() - job.t0 > 40000) revealHost(d, 'it needs you');
    }, 500);
  }

  // The host says the file is gone: say so in the launcher instead of leaving the person waiting.
  function failMissing(d, host) {
    logHost(d.id, `${host} says the file is not there`);
    endHidden(d.id, 'closed');
    destroyHostView(d.id);
    failBrowserDownload(d, `File not found. ${host} says it was removed or has expired.${hostLinks(d).length > 1 ? ' Try another host for this game.' : ''}`);
  }

  function endHidden(did, reason) {
    const job = hiddenJobs.get(did);
    if (!job) return;
    clearInterval(job.timer);
    hiddenJobs.delete(did);
    send('hostview:waitEnd', { id: did, reason });
  }

  function revealHost(d, why) {
    const job = hiddenJobs.get(d.id);
    const view = hostViews.get(d.id);
    if (!job || job.revealed || !view) return;
    job.revealed = true;
    clearInterval(job.timer);
    logHost(d.id, `bringing the window to the front (${why})`);
    try { view.webContents.executeJavaScript('window.__zrReveal && window.__zrReveal()', true).catch(() => {}); } catch {}
    send('hostview:waitEnd', { id: d.id, reason: 'reveal' });
    showHostView(d);
  }

  function showHostView(d) {
    const win = mainWin();
    if (!win) throw new Error('The launcher window is not available.');
    for (const [id, v] of hostViews) if (id !== d.id) { try { win.contentView.removeChildView(v); } catch {} }
    const view = hostViews.get(d.id);
    win.contentView.addChildView(view);
    activeHost = d.id;
    if (!resizeHooked) { resizeHooked = true; win.on('resize', relayoutHost); }
    relayoutHost();
    sendHostPanel(d);
  }

  // Take the page off the screen without losing it (the download may be about to start).
  function hideHostView(did) {
    endHidden(did, 'closed');
    const win = mainWin();
    const view = hostViews.get(did);
    if (win && view) { try { win.contentView.removeChildView(view); } catch {} }
    if (activeHost === did) { activeHost = null; send('hostview:close', { id: did }); }
  }

  function destroyHostView(did) {
    hostLog.delete(did);
    hideHostView(did);
    const view = hostViews.get(did);
    hostViews.delete(did);
    if (view) {
      for (const [wcId, id] of hostJobs) if (id === did) hostJobs.delete(wcId);
      try { view.webContents.close(); } catch {}
    }
  }

  function failBrowserDownload(d, message) {
    d.status = 'error';
    d.error = message;
    d.speed = 0;
    persist();
    push(true);
  }

  function createHostView(d) {
    const view = new WebContentsView({
      webPreferences: { session: getHostSession(), nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true },
    });
    const wc = view.webContents;
    hostJobs.set(wc.id, d.id);
    hostViews.set(d.id, view);

    // Identify as a normal browser: the "Electron/x" and app-name parts make some sites refuse to load.
    try {
      let ua = wc.getUserAgent().replace(/\sElectron\/\S+/, '');
      if (app.name) ua = ua.replace(new RegExp(`\\s${app.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\/\\S+`, 'i'), '');
      wc.setUserAgent(ua);
    } catch {}

    const note = (msg, popup) => { const cur = downloads.get(d.id); if (cur && cur.status === 'waiting') { cur.note = msg; push(); } hostStatus(d, msg, popup); };

    // A pop-up from the same site is usually the next step of its own page, so follow it in this
    // panel. Pop-ups to other sites are almost always ads: refuse them (and say so).
    wc.setWindowOpenHandler(({ url }) => {
      logHost(d.id, `pop-up ${isPublicWebUrl(url) && siteOf(url) === siteOf(wc.getURL()) ? 'followed' : 'refused'}: ${url}`);
      if (isPublicWebUrl(url) && siteOf(url) === siteOf(wc.getURL())) {
        setImmediate(() => { try { wc.loadURL(url).catch(() => {}); } catch {} });
      } else {
        note(popupText(wc.getURL() || hostLinks(d)[d.linkIndex || 0] || ''), true); // shown as a big warning in the panel: the next click usually works
      }
      return { action: 'deny' };
    });
    // Only ordinary web pages: never this computer or the home network, never other kinds of address.
    const guard = (e, url) => {
      if (url === 'about:blank') return;
      if (!isPublicWebUrl(url)) { logHost(d.id, `blocked jump: ${url}`); e.preventDefault(); note(`Blocked a jump to ${hostOf(url) || 'a non-web address'}.`); }
    };
    wc.on('will-navigate', guard);
    wc.on('will-redirect', guard);
    // Simple view: hide the host's page except the one Download button the person needs to press.
    // The click itself is the person's own, so the host sees a normal visit.
    // Only for FileKeeper pages. It runs as soon as the page's HTML exists (dom-ready), so the plain countdown screen
    // is up while the host is still loading its own download links. Until then the view is dark, not white.
    // It does NOT depend on the download's status, and it is started from several moments (page text ready, page loaded,
    // in-page changes) plus a short repeat check after every navigation, because any single moment can be missed.
    // The script ignores repeats, so extra tries are harmless.
    // Automatic click: the page script says where the "click here" link is, and the launcher presses it with a real
    // mouse click (two tries at most). If that doesn't start a download, the script gives the link back to the person.
    let clicker = null, clicks = 0, lastClick = 0;
    const startClicker = () => {
      if (clicker) return;
      clicker = setInterval(async () => {
        if (wc.isDestroyed()) { clearInterval(clicker); return; }
        if (clicks >= 2 || Date.now() - lastClick < 6000) return;
        try {
          const pt = await wc.executeJavaScript('window.__zrClickPoint ? window.__zrClickPoint() : null', true);
          if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
          const x = Math.round(pt.x), y = Math.round(pt.y);
          wc.sendInputEvent({ type: 'mouseMove', x, y });
          wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
          wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
          clicks++; lastClick = Date.now();
          logHost(d.id, `auto-clicked the link (try ${clicks})`);
        } catch { /* page changed under us: try again on the next beat */ }
      }, 400);
    };
    wc.once('destroyed', () => clearInterval(clicker));
    let simpleLogged = 0;
    const simpleNote = (msg) => { if (simpleLogged++ < 6) logHost(d.id, `simple view: ${msg}`); };
    const inject = (why) => {
      if (wc.isDestroyed()) return;
      const url = wc.getURL();
      if (!url || url === 'about:blank') return;
      const isFk = hostKeyOf(url) === 'filekeeper';
      const on = simpleOn() && isFk;
      if (!on) { if (why === 'dom-ready') simpleNote(isFk ? 'turned off in settings' : 'not used (not a FileKeeper page)'); return; }
      wc.executeJavaScript(spotlightScript('filekeeper', hostHint(url), { auto: true, hidden: !!(hiddenJobs.get(d.id) && !hiddenJobs.get(d.id).revealed) }), true)
        .then(() => { simpleNote(`started (${why})`); startClicker(); })
        .catch((err) => simpleNote(`could not start (${why}): ${String(err && err.message).slice(0, 80)}`));
    };
    let poll = null;
    const startPoll = () => {
      clearInterval(poll);
      let n = 0;
      poll = setInterval(() => {
        if (wc.isDestroyed() || ++n > 30) { clearInterval(poll); return; }
        inject('repeat check');
      }, 500);
    };
    wc.on('did-start-navigation', (_e, _url, _inPlace, isMainFrame) => { if (isMainFrame) startPoll(); });
    wc.on('dom-ready', () => inject('dom-ready'));
    wc.on('did-finish-load', () => inject('page loaded'));
    wc.on('did-stop-loading', () => inject('stopped loading'));
    wc.on('did-navigate-in-page', () => inject('in-page change'));
    startPoll();
    // Hide FileKeeper's own page from the very first moment (the page's body is made see-through, our plain screen is
    // not part of the body), so the person never sees the site while it counts down. The page script shows it again
    // when it gives up, and this timer does so after 8 seconds no matter what, so a failed script can't leave it blank.
    // The page script (which draws the "Downloading" screen) is started right when the page is committed, and this style
    // hides the host's own page in the meantime.
    const HIDE_CSS = 'html:not([data-zr-show]) body { opacity: 0 !important; } html:not([data-zr-show]) { background: #0b0b0d !important; }';
    wc.on('did-navigate', (_e, url, code) => {
      logHost(d.id, `went to: ${url}`);
      if ((code === 404 || code === 410) && hostKeyOf(url) === 'filekeeper' && d.status === 'waiting') { failMissing(d, 'FileKeeper'); return; }
      hostStatus(d, '');
      if (simpleOn() && hostKeyOf(url) === 'filekeeper') {
        wc.insertCSS(HIDE_CSS).catch(() => {});
        inject('page committed');
        setTimeout(() => { if (!wc.isDestroyed()) wc.executeJavaScript("document.documentElement.setAttribute('data-zr-show','1')", true).catch(() => {}); }, 8000);
      }
    });
    wc.on('console-message', (...args) => {
      const ev = args[0] && typeof args[0].message === 'string' ? args[0] : { level: args[1], message: args[2] };
      if (ev.level === 'error' || ev.level === 3 || ev.level === 'warning' || ev.level === 2) logHost(d.id, `page console: ${String(ev.message).slice(0, 160)}`);
    });
    wc.on('did-navigate-in-page', () => hostStatus(d, ''));

    wc.on('did-fail-load', (_e, code, desc, failedUrl, isMainFrame) => {
      logHost(d.id, `load failed (${isMainFrame ? 'page' : 'part'}) ${code} ${desc}: ${failedUrl}`);
      if (!isMainFrame || code === -3) return; // -3: a redirect cancelled the first load; not an error
      { const j = hiddenJobs.get(d.id); if (j && !j.revealed) revealHost(d, 'the page did not load'); }
      wc.executeJavaScript("document.getElementById('zr-backdrop')&&document.getElementById('zr-backdrop').remove()", true).catch(() => {});
      note(`The page did not load (${desc || 'no connection'}). Try another host above, or open it in your browser.`);
    });
    return view;
  }

  // Show (or create and show) the page for a waiting download.
  function openHost(d) {
    let view = hostViews.get(d.id);
    const links = hostLinks(d);
    const link = links[d.linkIndex || 0] || links[0];
    // Hosts with bot protection can't run in here: tell the person, then send them to their own browser.
    if (link && isExternalHost(link)) {
      d.external = true;
      send('hostview:external', { id: d.id, title: d.title, host: hostLabel(link) });
      return;
    }
    d.external = false;
    if (!view || view.webContents.isDestroyed()) {
      if (!link) throw new Error('None of this download\'s hosts are supported any more. Remove it and pick the game again.');
      view = createHostView(d);
      view.webContents.loadURL(link).catch(() => {}); // failures are reported by did-fail-load
    }
    const job = hiddenJobs.get(d.id);
    if (job && !job.revealed) { tellWait(d, job.step); return; } // already working quietly in the background
    if (!job && link && simpleOn() && !showWinOn() && hostKeyOf(link) === 'filekeeper') { startHidden(d, view); return; }
    showHostView(d);
  }

  function onHostDownload(_event, item, webContents) {
    const did = hostJobs.get(webContents.id);
    const d = did && downloads.get(did);
    // Not from one of our pages, or a second file after we already have this one: refuse it.
    if (!d || hostItems.has(d.id) || d.status !== 'waiting') { item.cancel(); return; }

    const name = safeFileName(item.getFilename());
    const ext = path.extname(name).toLowerCase();
    if (BLOCKED_DOWNLOADS.has(ext)) {
      item.cancel(); // typically an ad trying to push a program: ignore it and keep waiting
      d.note = `Blocked an unexpected download (${name}). Keep going with the host's page.`;
      push(true);
      hostStatus(d, d.note);
      return;
    }

    const dir = d.dir || getDownloadDir();
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { item.cancel(); failBrowserDownload(d, `Could not create the save folder: ${e.message}`); destroyHostView(d.id); return; }
    d.partPath = path.join(dir, `.zruxr-${d.id}.part`);
    item.setSavePath(d.partPath);
    hostItems.set(d.id, item);

    d.fileName = name;
    d.total = item.getTotalBytes() || 0;
    d.received = 0;
    d.status = 'downloading';
    d.note = '';
    d.error = '';
    endHidden(d.id, 'started');
    hideHostView(d.id); // the panel goes away; the page is kept until the file is finished
    persist();
    push(true);

    let lastTick = Date.now();
    let lastBytes = 0;
    item.on('updated', (_e, state) => {
      if (!downloads.has(d.id)) return;
      d.received = item.getReceivedBytes();
      if (!d.total) d.total = item.getTotalBytes() || 0;
      if (state === 'progressing') d.status = item.isPaused() ? 'paused' : 'downloading';
      const now = Date.now();
      if (now - lastTick >= 500) {
        d.speed = item.isPaused() ? 0 : Math.round(((d.received - lastBytes) * 1000) / (now - lastTick));
        if (!d.startedAt) d.startedAt = now;
        recordSpeed(d, d.speed);
        lastTick = now;
        lastBytes = d.received;
      }
      push();
    });

    item.once('done', async (_e, state) => {
      hostItems.delete(d.id);
      destroyHostView(d.id);
      if (!downloads.has(d.id)) { try { fs.rmSync(d.partPath, { force: true }); } catch {} return; } // cancelled by the person
      d.speed = 0;
      if (state !== 'completed') {
        try { fs.rmSync(d.partPath, { force: true }); } catch {}
        d.partPath = '';
        failBrowserDownload(d, state === 'cancelled' ? 'The download was cancelled.' : 'The connection dropped before the file finished. Press Retry to try again.');
        return;
      }
      try {
        if (d.sha256) {
          const got = await sha256File(d.partPath);
          if (got !== d.sha256) {
            fs.rmSync(d.partPath, { force: true });
            d.partPath = '';
            failBrowserDownload(d, 'The file does not match its checksum, so it was deleted. Try downloading again.');
            return;
          }
        }
        d.filePath = uniquePath(dir, d.fileName);
        fs.renameSync(d.partPath, d.filePath);
        d.fileName = path.basename(d.filePath);
        d.partPath = '';
        d.total = d.total || d.received;
        d.status = 'done';
        postProcess(d); // unpack archives / add games to the library
      } catch (e) {
        failBrowserDownload(d, e.message || 'Could not save the file.');
        return;
      }
      persist();
      push(true);
    });
  }

  // ---- what the panel's buttons do ----
  ipcMain.handle('downloads:hostSwitch', (_e, did, index) => {
    const d = downloads.get(did);
    const view = hostViews.get(did);
    const links = d ? hostLinks(d) : [];
    if (!d || !view || d.status !== 'waiting' || !Number.isInteger(index) || index < 0 || index >= links.length) return false;
    d.linkIndex = index;
    d.note = '';
    try { view.webContents.loadURL(links[index]).catch(() => {}); } catch {}
    sendHostPanel(d);
    return true;
  });

  // Close the panel. Before the file has started that means "never mind": the download is dropped.
  ipcMain.handle('downloads:hostClose', (_e, did) => {
    const d = downloads.get(did);
    if (!d) { hideHostView(did); return true; }
    if (d.status === 'waiting') {
      downloads.delete(did);
      destroyHostView(did);
      persist();
      push(true);
    } else {
      hideHostView(did);
    }
    return true;
  });

  // "Copy debug info": what the host page looks like to the script and what it did, to the clipboard.
  // Every web address is cut down to its host name first, so no download tokens leave the computer.
  ipcMain.handle('downloads:hostDebug', async (_e, did) => {
    const view = hostViews.get(did);
    if (!view || view.webContents.isDestroyed()) return false;
    let dom = '';
    try { dom = String(await view.webContents.executeJavaScript('window.__zrDebug ? window.__zrDebug() : "(simple view script is not running on this page)"', true)); }
    catch (e) { dom = `(could not read the page: ${e.message})`; }
    const text = ['Zruxr host debug', `launcher page: ${hostOf(view.webContents.getURL())}`, dom, 'events:', ...(hostLog.get(did) || ['(none)'])].join('\n');
    clipboard.writeText(text.slice(0, 12000));
    return true;
  });

  // The page works better in the person's own browser (some captchas refuse embedded pages).
  ipcMain.handle('downloads:hostBrowser', (_e, did) => {
    const d = downloads.get(did);
    const view = hostViews.get(did);
    const links = d ? hostLinks(d) : [];
    const current = view && view.webContents.getURL();
    const target = current && canOpenInBrowser(current) ? current : links[d ? d.linkIndex || 0 : 0];
    if (!target || !canOpenInBrowser(target)) return false;
    shell.openExternal(target);
    if (d && d.status === 'waiting') startBrowserWatch(did);
    return true;
  });

  // Takes a file the person downloaded in their own browser and joins it to the normal flow
  // (moved to the save folder, unpacked, added to the library).
  async function adoptFile(d, did, src) {
    const dir = d.dir || getDownloadDir();
    try {
      fs.mkdirSync(dir, { recursive: true });
      const dest = uniquePath(dir, safeFileName(path.basename(src)));
      try { fs.renameSync(src, dest); } catch { await fs.promises.copyFile(src, dest); fs.rmSync(src, { force: true }); }
      stopBrowserWatch(did);
      destroyHostView(did);
      d.filePath = dest;
      d.fileName = path.basename(dest);
      d.total = d.received = fs.statSync(dest).size;
      d.adopted = true; // the person picked this file themselves
      d.note = '';
      d.status = 'done';
      postProcess(d);
    } catch (e) {
      throw new Error(`Could not use that file: ${e.message}`);
    }
    persist();
    push(true);
    return true;
  }

  // "I downloaded it myself": pick the file by hand.
  ipcMain.handle('downloads:hostAdopt', async (_e, did) => {
    const d = downloads.get(did);
    if (!d || d.status !== 'waiting') return false;
    const res = await dialog.showOpenDialog(mainWin() || undefined, {
      title: 'Choose the file you downloaded',
      defaultPath: app.getPath('downloads'),
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return false;
    return adoptFile(d, did, res.filePaths[0]);
  });

  // After the person opens a host in their browser, watch their Downloads folder for a new, finished
  // file and offer it ("Use this file"). Nothing is moved until they press the button, and the path
  // comes from here, never from the page.
  const browserWatches = new Map(); // download id -> { timer, startedAt, seen, found }
  const WATCH_EXT = /\.(zip|rar|7z|iso|exe|msi|tar|gz|tgz|bz2|xz|001)$/i;
  const PARTIAL_EXT = /\.(crdownload|part|partial|tmp|download|opdownload|aria2)$/i;
  function stopBrowserWatch(did) {
    const w = browserWatches.get(did);
    if (w) { clearInterval(w.timer); browserWatches.delete(did); }
  }
  function startBrowserWatch(did) {
    stopBrowserWatch(did);
    const w = { timer: null, startedAt: Date.now(), seen: new Map(), found: null, busy: false };
    browserWatches.set(did, w);
    const folder = app.getPath('downloads');
    w.timer = setInterval(async () => {
      const d = downloads.get(did);
      if (!d || d.status !== 'waiting' || Date.now() - w.startedAt > 45 * 60 * 1000) { stopBrowserWatch(did); return; }
      if (w.busy || w.found) return;
      w.busy = true;
      try {
        for (const name of await fs.promises.readdir(folder)) {
          if (PARTIAL_EXT.test(name) || !WATCH_EXT.test(name)) continue;
          const full = path.join(folder, name);
          let st;
          try { st = await fs.promises.stat(full); } catch { continue; }
          if (!st.isFile() || st.size <= 0 || st.mtimeMs < w.startedAt - 2000) continue;
          const prev = w.seen.get(full);
          if (prev && prev.size === st.size && Date.now() - prev.since >= 3000) {
            w.found = { path: full, name, size: st.size };
            send('hostview:found', { id: did, name, size: st.size });
            break;
          }
          if (!prev || prev.size !== st.size) w.seen.set(full, { size: st.size, since: Date.now() });
        }
      } catch { /* folder unreadable: the person can still pick the file by hand */ }
      w.busy = false;
    }, 1500);
  }
  ipcMain.handle('downloads:hostUseFound', async (_e, did) => {
    const d = downloads.get(did);
    const w = browserWatches.get(did);
    if (!d || d.status !== 'waiting' || !w || !w.found) return false;
    if (!fs.existsSync(w.found.path)) { w.found = null; return false; }
    return adoptFile(d, did, w.found.path);
  });

  function enqueue({ url, title, sourceName, sha256, alts, dir, reinstallOf }) {
    if (!isHttpUrl(url) || String(url).length > 4096) throw new Error('That download address is not valid.');
    const viaDebrid = !canDownload(url) && isExternalHost(url) && !!debrid && debrid.connected();
    const direct = canDownload(url) || viaDebrid;
    if (!direct && !canOpenInBrowser(url)) throw new Error('That kind of link cannot be downloaded. It must be an https link to a file or a download page.');
    // Same file already waiting or running? Don't start it twice.
    for (const d of downloads.values()) {
      if (d.url === url && (d.status === 'queued' || d.status === 'waiting' || d.status === 'downloading' || d.status === 'paused')) return publicEntry(d);
    }
    const d = makeEntry({
      url,
      alts: (Array.isArray(alts) ? alts : []).filter(canUse).slice(0, 5), // a direct download keeps the other hosts as a fallback
      via: direct ? 'direct' : 'browser',
      debrid: viaDebrid,
      status: direct ? 'queued' : 'waiting',
      title: String(title || titleFromUrl(url)).slice(0, 200),
      sourceName: String(sourceName || '').slice(0, 100),
      sha256: /^[a-f0-9]{64}$/i.test(sha256 || '') ? sha256.toLowerCase() : '',
      dir: dir || '',
      reinstallOf: typeof reinstallOf === 'string' ? reinstallOf : '',
    });
    downloads.set(d.id, d);
    persist();
    push(true);
    if (direct) pump();
    else {
      try { openHost(d); } catch (e) { failBrowserDownload(d, e.message); }
    }
    return publicEntry(d);
  }

  ipcMain.handle('downloads:list', () => [...downloads.values()].map(publicEntry));

  // Start by picking an item from a source (id lookup) or by pasting a direct link.
  ipcMain.handle('downloads:start', (_e, req = {}) => {
    // The renderer never gets to invent a save path: it may only use the default folder or a
    // folder the user just picked in the folder dialog (see downloads:pickDirFor).
    let dir = '';
    if (typeof req.dir === 'string' && req.dir) {
      if (!path.isAbsolute(req.dir) || !(req.dir === getDownloadDir() || chosenDirs.has(req.dir))) {
        throw new Error('That save folder was not chosen from the folder picker. Pick it again.');
      }
      dir = req.dir === getDownloadDir() ? '' : req.dir;
      if (req.makeDefault) { setDownloadDir(req.dir); dir = ''; }
    }
    if (req.sourceId && req.itemId) {
      const source = loadSources().find((s) => s.id === req.sourceId);
      const item = source && loadItems(source.id).find((i) => i.id === req.itemId);
      if (!item) throw new Error('That item is no longer in the source. Refresh the source and try again.');
      // The same ranked list of links the download dialog showed; hostIndex says which one was picked.
      const ranked = onlyDownloadable([item])[0];
      if (!ranked) throw new Error('This game has no link that can be downloaded.');
      const links = [ranked.url, ...ranked.alts];
      let pick = 0;
      if (req.hostIndex !== undefined && req.hostIndex !== null) {
        if (!Number.isInteger(req.hostIndex) || req.hostIndex < 0 || req.hostIndex >= links.length) throw new Error('That download host is not available any more. Try again.');
        pick = req.hostIndex;
      }
      const rest = links.filter((_, i) => i !== pick); // the others stay available as "try another host"
      return enqueue({ url: links[pick], title: item.title, sourceName: source.name, sha256: item.sha256, alts: rest, dir });
    }
    return enqueue({ url: String(req.url || '').trim(), title: req.title, sourceName: 'Direct link', alts: req.alts, dir }); // alts are re-checked in enqueue
  });

  // Install again a game that was uninstalled: fresh links from the source if it still lists the game,
  // otherwise the links saved when it was first downloaded.
  ipcMain.handle('game:install', (_e, gameId) => {
    const g = getGame && getGame(gameId);
    if (!g || !g.dl || !g.dl.url) throw new Error('Zruxr does not know where to download this game from. Use Locate to point to it instead.');
    for (const d of downloads.values()) {
      if (d.reinstallOf === gameId && ['queued', 'waiting', 'downloading', 'paused', 'extracting'].includes(d.status)) return publicEntry(d);
    }
    const saved = [g.dl.url, ...(g.dl.alts || [])];
    let links = saved;
    let sha = g.dl.sha256;
    try {
      for (const s of loadSources()) {
        const item = loadItems(s.id).find((i) => {
          const r = onlyDownloadable([i])[0];
          return r && [r.url, ...r.alts].some((u) => saved.includes(u));
        });
        if (item) {
          const r = onlyDownloadable([item])[0];
          links = [r.url, ...r.alts];
          sha = item.sha256 || sha;
          break;
        }
      }
    } catch {}
    // Only reuse a custom folder if it still exists; otherwise fall back to the default folder.
    const dir = g.dl.dir && chosenDirs.has(g.dl.dir) ? g.dl.dir : '';
    return enqueue({ url: links[0], title: g.dl.title || g.name, sourceName: g.dl.sourceName, sha256: sha, alts: links.slice(1), dir, reinstallOf: gameId });
  });

  // Antivirus often deletes a file moments after it is saved, and the download then just looks like it
  // vanished. Watch finished files for a while; if one that was there goes missing, say so.
  const WATCH_MS = 15 * 60 * 1000;
  setInterval(() => {
    let changed = false;
    for (const d of downloads.values()) {
      if (d.status !== 'done' || !d.filePath || d.missing) continue;
      let there = false;
      try { there = fs.existsSync(d.filePath); } catch {}
      if (there) {
        if (!d.verifiedAt) { d.verifiedAt = Date.now(); changed = true; }
      } else if (d.verifiedAt && Date.now() - d.verifiedAt < WATCH_MS) {
        d.missing = true;
        d.note = 'This file disappeared right after downloading. Your antivirus probably removed it.';
        changed = true;
      }
    }
    if (changed) { persist(); push(true); }
  }, 4000).unref();

  // Opens the Windows Security page that lists what the antivirus removed. Fixed address, nothing from the page.
  ipcMain.handle('downloads:openSecurity', () => {
    if (process.platform !== 'win32') return false;
    shell.openExternal('windowsdefender://threat').catch(() => {});
    return true;
  });

  function doPause(did) {
    const d = downloads.get(did);
    if (!d || (d.status !== 'downloading' && d.status !== 'queued')) return false;
    if (d.via === 'browser') {
      const item = hostItems.get(did);
      if (!item) return false;
      item.pause();
    }
    d.status = 'paused';
    d.speed = 0;
    controllers.get(did)?.abort();
    persist();
    push(true);
    return true;
  }
  ipcMain.handle('downloads:pause', (_e, did) => doPause(did));

  ipcMain.handle('downloads:next', (_e, did) => {
    const d = downloads.get(did);
    if (!d || d.status !== 'queued') return false;
    d.priority = Date.now();
    pump();
    push(true);
    return true;
  });

  function doResume(did) {
    const d = downloads.get(did);
    if (!d || (d.status !== 'paused' && d.status !== 'error')) return false;
    if (d.status === 'error' && d.damaged) {
      // A damaged archive unpacks just as badly the second time: throw it away and fetch it again.
      for (const f of [d.archivePath, d.filePath, d.partPath]) { if (f) try { fs.rmSync(f, { force: true }); } catch {} }
      d.damaged = false; d.archivePath = ''; d.filePath = ''; d.partPath = ''; d.received = 0; d.total = 0; d.par = null;
    }
    if (d.status === 'error' && d.archivePath && fs.existsSync(d.archivePath)) {
      d.filePath = d.archivePath;
      postProcess(d); // the download itself is fine: just unpack again
      push(true);
      return true;
    }
    if (d.via === 'browser') {
      const item = hostItems.get(did);
      if (item && item.canResume()) { item.resume(); d.status = 'downloading'; d.error = ''; push(true); return true; }
      // The page's download is gone (error or app restart): open the page again.
      d.status = 'waiting';
      d.error = '';
      d.note = '';
      d.received = 0;
      d.total = 0;
      persist();
      push(true);
      try { openHost(d); } catch (e) { failBrowserDownload(d, e.message); }
      return true;
    }
    d.status = 'queued';
    d.error = '';
    push(true);
    pump();
    return true;
  }
  ipcMain.handle('downloads:resume', (_e, did) => doResume(did));

  // "Pause all" / "Resume all" in the Downloads header. Pages waiting in a window have nothing to pause.
  ipcMain.handle('downloads:pauseAll', () => { let n = 0; for (const d of [...downloads.values()]) if ((d.status === 'downloading' || d.status === 'queued') && d.via !== 'browser' && doPause(d.id)) n++; return n; });
  ipcMain.handle('downloads:resumeAll', () => { let n = 0; for (const d of [...downloads.values()]) if (d.status === 'paused' && doResume(d.id)) n++; return n; });

  // Bring the host's page back to the front (it may be hidden behind other windows).
  ipcMain.handle('downloads:focus', (_e, did) => {
    const d = downloads.get(did);
    if (!d || d.status !== 'waiting') return false;
    try { openHost(d); } catch { return false; }
    return true;
  });

  // Cancel a running/paused download (deletes the partial file) or clear a finished one from the list.
  ipcMain.handle('downloads:remove', (_e, did) => {
    const d = downloads.get(did);
    if (!d) return false;
    controllers.get(did)?.abort();
    if (d.via === 'browser') {
      const item = hostItems.get(did);
      downloads.delete(did); // so the 'done' handler knows it was cancelled on purpose
      if (item) { try { item.cancel(); } catch {} }
      destroyHostView(did);
      if (d.partPath) setTimeout(() => { try { fs.rmSync(d.partPath, { force: true }); } catch {} }, 300);
      persist();
      push(true);
      return true;
    }
    if (d.status === 'extracting') {
      workers.get(did)?.terminate();
      if (d.tmpDir) setTimeout(() => { try { fs.rmSync(d.tmpDir, { recursive: true, force: true }); } catch {} }, 500);
    }
    if (d.status !== 'done' && d.partPath) {
      // give an aborting stream a moment to release the file before deleting it
      setTimeout(() => { try { fs.rmSync(d.partPath, { force: true }); } catch {} }, 300);
    }
    downloads.delete(did);
    persist();
    push(true);
    return true;
  });

  // .torrent files: open with whatever torrent app the PC has, or send the person to get qBittorrent.
  ipcMain.handle('downloads:openTorrent', async (_e, did) => {
    const d = downloads.get(did);
    if (!d || d.status !== 'done' || !d.torrent || !d.filePath || !fs.existsSync(d.filePath)) return 'That file is no longer there.';
    return shell.openPath(d.filePath); // '' when it opened, otherwise a reason
  });
  ipcMain.handle('downloads:getTorrentApp', () => { shell.openExternal('https://www.qbittorrent.org/download.php'); return true; });

  ipcMain.handle('downloads:show', (_e, did) => {
    const d = downloads.get(did);
    if (d && d.status === 'done' && d.filePath && fs.existsSync(d.filePath)) {
      shell.showItemInFolder(d.filePath);
      return true;
    }
    return false;
  });

  // For a finished .exe/.bat/.cmd: allow the library to add it, and return its path and a name.
  ipcMain.handle('downloads:prepareGame', (_e, did) => {
    const d = downloads.get(did);
    if (!d || d.status !== 'done' || !fs.existsSync(d.filePath)) return null;
    if (!LAUNCHABLE.has(path.extname(d.filePath).toLowerCase())) return null;
    allowPath(d.filePath);
    return { name: path.basename(d.filePath, path.extname(d.filePath)), path: d.filePath };
  });

  ipcMain.handle('downloads:dir', () => getDownloadDir());

  // Folder picker for a single download. It only returns the choice (it does not change the
  // default); the choice is remembered here so downloads:start can accept it.
  const chosenDirs = new Set();
  ipcMain.handle('downloads:pickDirFor', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Choose where to save this download',
      defaultPath: app.getPath('downloads'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    chosenDirs.add(res.filePaths[0]);
    return res.filePaths[0];
  });

  // Free space on the drive a download would go to (the default folder, or one picked in the dialog).
  ipcMain.handle('downloads:space', async (_e, dir) => {
    let target = typeof dir === 'string' && dir ? dir : getDownloadDir();
    if (!path.isAbsolute(target) || (dir && target !== getDownloadDir() && !chosenDirs.has(target))) target = getDownloadDir();
    for (let i = 0; i < 12 && target && !fs.existsSync(target); i++) target = path.dirname(target); // folder may not exist yet
    try {
      const st = await fs.promises.statfs(target);
      return { free: Number(st.bavail) * Number(st.bsize), dir: target };
    } catch { return { free: null, dir: target }; }
  });

  ipcMain.handle('downloads:pickDir', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Choose where downloads are saved',
      defaultPath: getDownloadDir(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return getDownloadDir();
    setDownloadDir(res.filePaths[0]);
    return res.filePaths[0];
  });

  app.on('before-quit', () => {
    for (const c of controllers.values()) c.abort();
    persist();
  });

  return {
    // The cover the Downloads page found for this title (or finds it now): { buf, ext } or null.
    async coverFor(title) {
      const hit = await lookupCover(title);
      if (!hit || !hit.file) return null;
      try { return { buf: fs.readFileSync(path.join(coversDir(), hit.file)), ext: path.extname(hit.file) || '.jpg' }; } catch { return null; }
    },
    setParallel(n) { MAX_ACTIVE = Math.max(1, Math.min(5, Math.round(Number(n) || 3))); pump(); },
    setConnections(n) { connections = Math.max(1, Math.min(8, Math.round(Number(n) || 4))); },
    setLimit(mbPerSecond) { limitBps = Math.max(0, Math.round(Number(mbPerSecond) || 0)) * 1024 * 1024; },
    // The person deleted this file/folder on purpose (Uninstall): don't report it as removed by antivirus.
    forgetPath(target) {
      const t = path.resolve(target).toLowerCase();
      for (const d of downloads.values()) {
        const f = d.filePath && path.resolve(d.filePath).toLowerCase();
        if (f && (f === t || f.startsWith(t + path.sep))) { d.verifiedAt = 0; d.missing = false; }
      }
    },
  };
}

module.exports = { init };
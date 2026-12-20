'use strict';
// Real-Debrid and AllDebrid. A debrid service turns a link from a file host (GoFile, MediaFire, ...) into a direct
// download, so it can run inside Zruxr instead of in the browser. The token is stored encrypted (Electron safeStorage,
// i.e. Windows DPAPI) in its own file and is never sent to the page. TorBox works in several steps (create the
// download, wait until it is ready, ask for the link), so it has its own code path below.
const fs = require('fs');

const PROVIDERS = {
  realdebrid: { label: 'Real-Debrid' },
  alldebrid: { label: 'AllDebrid' },
  torbox: { label: 'TorBox' },
};
const TIMEOUT_MS = 20000;

function create({ file, safeStorage, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), torboxWaitMs = 90000 }) {
  let cfg = null; // { provider, token } in memory only
  function load() {
    if (cfg) return cfg;
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (PROVIDERS[raw.provider] && typeof raw.token === 'string') {
        cfg = { provider: raw.provider, token: safeStorage.decryptString(Buffer.from(raw.token, 'base64')) };
      }
    } catch { cfg = null; }
    return cfg;
  }

  async function call(provider, token, what, link, signal) {
    const timer = AbortSignal.timeout(TIMEOUT_MS);
    const sig = signal ? AbortSignal.any([signal, timer]) : timer;
    const auth = { Authorization: `Bearer ${token}`, 'User-Agent': 'Zruxr' };
    let res;
    if (provider === 'torbox') {
      res = await fetchImpl('https://api.torbox.app/v1/api/user/me', { headers: auth, signal: sig });
    } else if (provider === 'realdebrid') {
      const base = 'https://api.real-debrid.com/rest/1.0';
      res = what === 'check'
        ? await fetchImpl(`${base}/user`, { headers: auth, signal: sig })
        : await fetchImpl(`${base}/unrestrict/link`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `link=${encodeURIComponent(link)}`, signal: sig });
    } else {
      const base = 'https://api.alldebrid.com/v4';
      res = what === 'check'
        ? await fetchImpl(`${base}/user?agent=zruxr`, { headers: auth, signal: sig })
        : await fetchImpl(`${base}/link/unlock?agent=zruxr&link=${encodeURIComponent(link)}`, { headers: auth, signal: sig });
    }
    let body = null;
    try { body = await res.json(); } catch {}
    return { res, body };
  }

  // TorBox: create the web download, wait until it is ready, then ask for the direct link of its biggest file.
  async function torboxUnlock(token, link, signal) {
    const base = 'https://api.torbox.app/v1/api';
    const auth = { Authorization: `Bearer ${token}`, 'User-Agent': 'Zruxr' };
    const withTimeout = () => (signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS));
    const json = async (res) => { try { return await res.json(); } catch { return null; } };
    const created = await fetchImpl(`${base}/webdl/createwebdownload`, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `link=${encodeURIComponent(link)}`, signal: withTimeout(),
    });
    const cb = await json(created);
    const id = cb && cb.data && (cb.data.webdownload_id || cb.data.id);
    if (!created.ok || !cb || cb.success === false || !id) throw new Error(explain('torbox', created, cb));
    const deadline = Date.now() + torboxWaitMs;
    let info = null;
    for (;;) {
      const r = await fetchImpl(`${base}/webdl/mylist?id=${encodeURIComponent(id)}&bypass_cache=true`, { headers: auth, signal: withTimeout() });
      const b = await json(r);
      info = b && b.data && (Array.isArray(b.data) ? b.data[0] : b.data);
      if (info && (info.download_finished || info.download_present || /^(cached|completed|uploading)$/i.test(String(info.download_state || '')))) break;
      if (info && /^(failed|error|expired)/i.test(String(info.download_state || ''))) throw new Error('TorBox could not fetch that file.');
      if (Date.now() > deadline) throw new Error('TorBox is still preparing that file. Try again in a minute.');
      await sleep(2000);
      if (signal && signal.aborted) throw new Error('Cancelled.');
    }
    const files = Array.isArray(info.files) ? info.files.filter((f) => f && f.id != null) : [];
    const biggest = files.sort((a, b) => (b.size || 0) - (a.size || 0))[0];
    const q = `token=${encodeURIComponent(token)}&web_id=${encodeURIComponent(id)}${biggest ? `&file_id=${encodeURIComponent(biggest.id)}` : ''}`;
    const dl = await fetchImpl(`${base}/webdl/requestdl?${q}`, { headers: auth, signal: withTimeout() });
    const db = await json(dl);
    const url = db && db.data;
    if (!dl.ok || typeof url !== 'string' || !/^https:\/\//i.test(url)) throw new Error(explain('torbox', dl, db));
    const name = biggest ? String(biggest.short_name || biggest.name || '').split('/').pop() : '';
    return { url, name: name.slice(0, 200) };
  }

  function explain(provider, res, body) {
    const label = PROVIDERS[provider].label;
    if (res.status === 401 || res.status === 403) return `${label} did not accept the token. Check it and try again.`;
    const msg = body && (body.error || (body.error_code != null && String(body.error_code)) || (body.error && body.error.message));
    if (provider === 'alldebrid' && body && body.status === 'error' && body.error) return `${label}: ${body.error.message || body.error.code}`;
    if (provider === 'torbox' && body && (body.detail || body.error)) return `${label}: ${String(body.detail || body.error).slice(0, 100)}`;
    if (res.status === 429) return `${label} says too many requests. Wait a minute.`;
    return `${label} refused the link${msg ? ` (${String(msg).slice(0, 80)})` : ` (error ${res.status})`}.`;
  }

  return {
    providers: () => Object.entries(PROVIDERS).map(([id, p]) => ({ id, label: p.label })),
    available: () => { try { return !!safeStorage.isEncryptionAvailable(); } catch { return false; } },
    connected: () => !!load(),
    state() {
      const c = load();
      return { available: this.available(), connected: !!c, provider: c ? c.provider : '', label: c ? PROVIDERS[c.provider].label : '' };
    },
    async set(provider, token) {
      token = String(token || '').trim();
      if (!PROVIDERS[provider]) throw new Error('Pick Real-Debrid, AllDebrid or TorBox.');
      if (!/^[A-Za-z0-9_.-]{8,200}$/.test(token)) throw new Error('That does not look like a token. Copy it again without spaces.');
      if (!this.available()) throw new Error('Windows could not provide secure storage, so Zruxr will not keep the token.');
      let check;
      try { check = await call(provider, token, 'check'); } catch (e) { throw new Error(`Could not reach ${PROVIDERS[provider].label}: ${e.message}`); }
      const okBody = check.body && (provider === 'alldebrid' ? check.body.status === 'success' : provider === 'torbox' ? check.body.success !== false : true);
      if (!check.res.ok || !okBody) throw new Error(explain(provider, check.res, check.body));
      fs.writeFileSync(file, JSON.stringify({ provider, token: safeStorage.encryptString(token).toString('base64') }));
      cfg = { provider, token };
      return this.state();
    },
    clear() {
      cfg = null;
      try { fs.rmSync(file, { force: true }); } catch {}
      return this.state();
    },
    // -> { url, name } (https direct link) or throws with a readable message.
    async unrestrict(link, signal) {
      const c = load();
      if (!c) throw new Error('No Real-Debrid or AllDebrid account is connected.');
      if (!/^https:\/\//i.test(String(link))) throw new Error('Only https links can be sent to a debrid service.');
      if (c.provider === 'torbox') {
        try { return await torboxUnlock(c.token, link, signal); } catch (e) {
          if (signal && signal.aborted) throw e;
          throw new Error(/^TorBox/.test(e.message) ? e.message : `Could not reach TorBox: ${e.message}`);
        }
      }
      let r;
      try { r = await call(c.provider, c.token, 'unlock', link, signal); } catch (e) {
        if (signal && signal.aborted) throw e;
        throw new Error(`Could not reach ${PROVIDERS[c.provider].label}: ${e.message}`);
      }
      const { res, body } = r;
      let url = '';
      let name = '';
      if (c.provider === 'realdebrid') { url = body && body.download; name = body && body.filename; }
      else if (body && body.status === 'success' && body.data) { url = body.data.link; name = body.data.filename; }
      if (!res.ok || typeof url !== 'string' || !/^https:\/\//i.test(url)) throw new Error(explain(c.provider, res, body));
      return { url, name: typeof name === 'string' ? name.slice(0, 200) : '' };
    },
  };
}

module.exports = { create, PROVIDERS };

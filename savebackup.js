'use strict';
// Game save backups: copies a save folder into a .zip kept in Zruxr's own data folder, and puts it back.
// No zip library needed to WRITE (zlib + a CRC table); restoring uses extract-zip, which already refuses
// entries that try to escape the target folder.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MAX_FILES = 5000;
const MAX_BYTES = 500 * 1024 * 1024;
const KEEP = 5;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// All regular files under dir (no symlinks), as { full, rel }. Throws a readable error past the limits.
function collect(dir) {
  const out = [];
  let bytes = 0;
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const full = path.join(d, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(full, r);
      else if (e.isFile()) {
        bytes += fs.statSync(full).size;
        if (out.length >= MAX_FILES) throw new Error(`That folder has more than ${MAX_FILES} files. Pick the actual save folder.`);
        if (bytes > MAX_BYTES) throw new Error('That folder is bigger than 500 MB. Pick the actual save folder.');
        out.push({ full, rel: r });
      }
    }
  };
  walk(dir, '');
  return out;
}

function dosTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

function writeZip(srcDir, destFile) {
  const files = collect(srcDir);
  if (!files.length) throw new Error('That folder is empty, so there is nothing to back up.');
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const data = fs.readFileSync(f.full);
    const name = Buffer.from(f.rel, 'utf8');
    const comp = zlib.deflateRawSync(data);
    const useDeflate = comp.length < data.length;
    const body = useDeflate ? comp : data;
    const crc = crc32(data);
    const { time, date } = dosTime(fs.statSync(f.full).mtime);
    const method = useDeflate ? 8 : 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(time, 10); lh.writeUInt16LE(date, 12); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, name, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(method, 10);
    ch.writeUInt16LE(time, 12); ch.writeUInt16LE(date, 14); ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += lh.length + name.length + body.length;
  }
  const cdSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(offset, 16);
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  const tmp = `${destFile}.part`;
  fs.writeFileSync(tmp, Buffer.concat([...parts, ...central, end]));
  fs.renameSync(tmp, destFile);
  return { files: files.length };
}

const NAME_RE = /^\d{8}-\d{6}(?:-[a-z]+)?\.zip$/;
const stamp = (d = new Date()) => {
  const p = (n, l = 2) => String(n).padStart(l, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

function list(backupDir) {
  let names = [];
  try { names = fs.readdirSync(backupDir).filter((n) => NAME_RE.test(n)); } catch { return []; }
  return names.sort().reverse().map((name) => {
    let size = 0;
    try { size = fs.statSync(path.join(backupDir, name)).size; } catch {}
    return { name, size };
  });
}

// kind '' = normal, 'auto' = after a play session, 'before' = safety copy taken before a restore.
// Only normal/auto backups count towards the keep-last-5 rule.
function backup(srcDir, backupDir, kind = '') {
  const st = fs.statSync(srcDir);
  if (!st.isDirectory()) throw new Error('The save folder is not a folder.');
  const base = `${stamp()}${kind ? `-${kind}` : ''}`;
  let name = `${base}.zip`;
  // Two backups in the same second: nudge the clock forward by a second until the name is free.
  for (let i = 1; fs.existsSync(path.join(backupDir, name)); i++) {
    if (i > 60) throw new Error('Too many backups at once. Try again in a moment.');
    name = `${stamp(new Date(Date.now() + i * 1000))}${kind ? `-${kind}` : ''}.zip`;
  }
  const { files } = writeZip(srcDir, path.join(backupDir, name));
  const regular = list(backupDir).filter((b) => !/-before\.zip$/.test(b.name));
  for (const old of regular.slice(KEEP)) { try { fs.unlinkSync(path.join(backupDir, old.name)); } catch {} }
  const before = list(backupDir).filter((b) => /-before\.zip$/.test(b.name));
  for (const old of before.slice(2)) { try { fs.unlinkSync(path.join(backupDir, old.name)); } catch {} }
  return { name, files };
}

async function restore(backupDir, name, destDir) {
  if (!NAME_RE.test(String(name))) throw new Error('Unknown backup.');
  const zipFile = path.join(backupDir, name);
  if (!fs.existsSync(zipFile)) throw new Error('That backup is gone.');
  if (fs.existsSync(destDir) && collectSafe(destDir)) backup(destDir, backupDir, 'before'); // undo point
  fs.mkdirSync(destDir, { recursive: true });
  const extract = require('extract-zip');
  await extract(zipFile, { dir: path.resolve(destDir) });
}
function collectSafe(dir) { try { return collect(dir).length > 0; } catch { return false; } }

module.exports = { backup, restore, list, writeZip, collect, crc32, NAME_RE, KEEP };

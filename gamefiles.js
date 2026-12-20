'use strict';
// "Check files" and "Move game". Check files remembers every file's name and size the first time and compares
// against that later, so a missing or changed file shows up. (It is not a checksum against the original download.)
const fs = require('fs');
const path = require('path');

const MAX_FILES = 30000;

function walk(dir, out = [], rel = '') {
  let entries;
  try { entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (out.length > MAX_FILES) return out;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(dir, out, r);
    else if (e.isFile()) { try { out.push([r, fs.statSync(path.join(dir, r)).size]); } catch {} }
  }
  return out;
}

function snapshot(dir) {
  const files = walk(dir);
  if (files.length > MAX_FILES) throw new Error('That folder has too many files to check.');
  return { at: new Date().toISOString(), files };
}

// -> { total, missing: [...], changed: [...], added: n }
function compare(manifest, dir) {
  const now = new Map(walk(dir));
  const missing = [];
  const changed = [];
  for (const [rel, size] of manifest.files) {
    if (!now.has(rel)) missing.push(rel);
    else if (now.get(rel) !== size) changed.push(rel);
  }
  const known = new Set(manifest.files.map((f) => f[0]));
  let added = 0;
  for (const rel of now.keys()) if (!known.has(rel)) added += 1;
  return { total: manifest.files.length, missing, changed, added };
}

function inside(child, parent) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// Moves a folder into destParent. Same drive: a rename. Other drive: copy, check the copy, then delete the original.
// Returns the new folder path. Throws a readable message and leaves the original alone if anything is off.
async function moveDir(src, destParent) {
  src = path.resolve(src);
  destParent = path.resolve(destParent);
  if (!fs.existsSync(src) || !fs.statSync(src).isDirectory()) throw new Error('The game folder was not found.');
  if (path.dirname(src) === src) throw new Error('Refusing to move a drive root.');
  if (src === destParent || inside(destParent, src)) throw new Error('Pick a folder outside the game folder.');
  if (path.dirname(src) === destParent) throw new Error('The game is already in that folder.');
  if (!fs.existsSync(destParent) || !fs.statSync(destParent).isDirectory()) throw new Error('That destination folder does not exist.');
  const dest = path.join(destParent, path.basename(src));
  if (fs.existsSync(dest)) throw new Error(`There is already a "${path.basename(src)}" in that folder.`);
  try {
    fs.renameSync(src, dest);
    return dest;
  } catch (e) {
    if (e.code !== 'EXDEV') throw new Error(`Could not move it: ${e.message}`);
  }
  const before = walk(src);
  try {
    await fs.promises.cp(src, dest, { recursive: true, errorOnExist: true, force: false });
    const after = new Map(walk(dest));
    for (const [rel, size] of before) if (after.get(rel) !== size) throw new Error(`The copy of "${rel}" does not match.`);
  } catch (e) {
    try { fs.rmSync(dest, { recursive: true, force: true }); } catch {}
    throw new Error(`The move was cancelled and nothing was changed: ${e.message}`);
  }
  fs.rmSync(src, { recursive: true, force: true });
  return dest;
}

// Re-point a path from the old folder to the new one.
function rebase(p, from, to) {
  if (typeof p !== 'string') return p;
  const rel = path.relative(from, p);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return p;
  return path.join(to, rel);
}

module.exports = { snapshot, compare, moveDir, rebase, inside };

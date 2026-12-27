'use strict';
// Small checks for things that come from other people (their picture) or go to them (a message).

// A friend's profile picture arrives as a data URL. Only a small jpeg or png is accepted; anything else is ignored.
function safeAvatar(v) {
  return typeof v === 'string' && v.length <= 40000 && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null;
}

// Messages are plain text, at most 500 characters. Control characters become spaces.
function cleanMessage(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\r\n?/g, '\n').trim().slice(0, 500);
}

// A profile card: a short bio, a banner look, one accent colour, up to 3 showcase games and up to 3 badges.
// Used before a card is saved or sent, and again on a friend's card before it is shown.
// 'dev' is only for the developer's account. The server refuses it for anyone else, and the app only shows it for a flagged account.
const BANNERS = ['dusk', 'ember', 'ocean', 'forest', 'rose', 'mono', 'aurora', 'sunset', 'dev'];
const noControl = (s) => String(s).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
function cleanProfile(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const bio = typeof v.bio === 'string' ? noControl(v.bio).slice(0, 140) : '';
  const banner = typeof v.banner === 'string' && BANNERS.includes(v.banner) ? v.banner : 'dusk';
  const accent = typeof v.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.accent) ? v.accent.toLowerCase() : '#7aa2ff';
  const showcase = (Array.isArray(v.showcase) ? v.showcase : []).filter((x) => typeof x === 'string').map((x) => noControl(x).slice(0, 60)).filter(Boolean).slice(0, 3);
  const badges = (Array.isArray(v.badges) ? v.badges : []).filter((x) => typeof x === 'string' && /^[a-z0-9_]{1,40}$/.test(x)).slice(0, 3);
  return { bio, banner, accent, showcase, badges };
}

module.exports = { safeAvatar, cleanMessage, cleanProfile, BANNERS };

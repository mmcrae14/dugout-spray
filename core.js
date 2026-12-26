/* Dugout Spray — core: constants, storage, game model and the stats engine.
   Loaded first; the other scripts share these top-level names. */
'use strict';

const VERSION = '2.11.0';
const K = {
  settings: 'ds2.settings', index: 'ds2.index', current: 'ds2.current', notes: 'ds2.notes', draft: 'ds2.draft',
  game: id => 'ds2.game.' + id
};
const GAME_PREFIX = 'ds2.game.';
const DEFAULT_CODES = ['FBA', 'FBI', 'FBM', 'FBO', 'FBU', '2FB', 'CUT', 'CB', 'SL', 'CH', 'SPLIT'];
const UNKNOWN = '?';
// Scouting another team's game from the stands: a simple pitch set (pitch type is optional)
const SCOUT_CODES = ['FB', 'Breaking', 'CH'];

// Pitch results. Count rules: B adds a ball, CS/SS add a strike, F adds a strike only below 2.
const PR = [
  { k: 'B', label: 'Ball', cls: 'ball' },
  { k: 'CS', label: 'Called strike', cls: 'strike' },
  { k: 'SS', label: 'Swing & miss', cls: 'strike' },
  { k: 'F', label: 'Foul', cls: 'foul' },
  { k: 'X', label: 'In play', cls: 'play' },
  { k: 'HBP', label: 'Hit by pitch', cls: 'hbp' }
];
const PR_LABEL = Object.fromEntries(PR.map(r => [r.k, r.label]));
const PR_SHORT = { B: 'B', CS: 'CS', SS: 'SS', F: 'F', X: 'IP', HBP: 'HBP' };
const SWING = new Set(['SS', 'F', 'X']);
const isStrike = r => r !== 'B' && r !== 'HBP';
const CONTACTS = [
  { k: 'GB', label: 'Ground ball', color: 'var(--c-gb)' },
  { k: 'LD', label: 'Line drive', color: 'var(--c-ld)' },
  { k: 'FB', label: 'Fly ball', color: 'var(--c-fb)' },
  { k: 'PU', label: 'Pop up', color: 'var(--c-pu)' },
  { k: 'BU', label: 'Bunt', color: 'var(--c-bu)' }
];
const CONTACT_COLOR = Object.fromEntries(CONTACTS.map(c => [c.k, c.color]));
const IPR = [
  { k: 'OUT', label: 'Out', outs: 1 },
  { k: 'DP', label: 'Double play', outs: 2 },
  { k: 'FC', label: "Fielder's choice", outs: 1 },
  { k: 'ROE', label: 'Error', outs: 0 },
  { k: '1B', label: 'Single', outs: 0, hit: true },
  { k: '2B', label: 'Double', outs: 0, hit: true },
  { k: '3B', label: 'Triple', outs: 0, hit: true },
  { k: 'HR', label: 'Home run', outs: 0, hit: true }
];
const IPR_MAP = Object.fromEntries(IPR.map(r => [r.k, r]));
const COUNTS = ['0-0', '1-0', '0-1', '2-0', '1-1', '0-2', '3-0', '2-1', '1-2', '3-1', '2-2', '3-2'];
const COUNT_GROUPS = [
  { label: 'Pitcher ahead', test: (b, s) => s > b },
  { label: 'Even', test: (b, s) => s === b },
  { label: 'Hitter ahead', test: (b, s) => b > s && !(b === 3 && s === 2) },
  { label: 'Two strikes', test: (b, s) => s === 2 }
];

// Field geometry (SVG viewBox 0 0 100 84). Home plate at (50,78), fence radius 66.
const FW = 100, FH = 84, HOME = { x: 50, y: 78 };

/* ---------------- utilities ---------------- */
const $ = sel => document.querySelector(sel);
function uid(p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function norm(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
function clamp01(n) { return Math.max(0, Math.min(1, n)); }
function pct(n, d) { return d ? Math.round((100 * n) / d) : 0; }
function pctStr(n, d) { return d ? pct(n, d) + '%' : '—'; }
function avg3(h, ab) { if (!ab) return '—'; const v = (h / ab).toFixed(3); return v.startsWith('0') ? v.slice(1) : v; }
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function fmtDate(iso) {
  if (!iso) return '';
  iso = String(iso);
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const opts = { month: 'short', day: 'numeric' };
  if (y !== new Date().getFullYear()) opts.year = 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}
function fmtWhen(ts) {
  if (!ts) return 'never';
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
function inningLabel(n) { const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function isPlaceholder(name) { return !name || /^hitter \d+$/i.test(String(name).trim()); }
function shortName(name) {
  const n = String(name || '').trim();
  if (!n) return '—';
  const parts = n.split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : n;
}
function tally(list) {
  const m = new Map();
  for (const x of list) m.set(x, (m.get(x) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ×${n}`).join(', ');
}

/* ---------------- storage ---------------- */
// Saves the iPad refused, by key, with the data that still needs saving. The warning stays up until every one is saved.
const unsaved = new Map();
function saveWarning() {
  banner(unsaved.size ? '⚠️ NOT SAVED: this iPad’s storage is full or blocked. Keep the app open. Go to Home → Back up now, then delete old games in Rosters & data.' : null);
}
function lsGet(k, fb) {
  try { const v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v); } catch (e) { return fb; }
}
// Real data comes before the kept copy of an unfinished lineup: if there's no room, the copy goes and the save is tried again.
function store(k, text) {
  try { localStorage.setItem(k, text); }
  catch (e) {
    if (localStorage.getItem(K.draft) == null) throw e;
    localStorage.removeItem(K.draft);
    localStorage.setItem(k, text);
  }
}
function lsSet(k, v) {
  try {
    store(k, JSON.stringify(v));
    if (unsaved.delete(k)) saveWarning();
    return true;
  } catch (e) {
    unsaved.set(k, v);
    saveWarning();
    return false;
  }
}
function lsDel(k) {
  try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
  if (unsaved.delete(k)) saveWarning();
}
// After space is freed: save everything that was refused.
function retryUnsaved() { for (const [k, v] of [...unsaved]) lsSet(k, v); }

const settings = Object.assign(
  { codes: DEFAULT_CODES.slice(), lastBackupAt: 0, hideInstall: false, sun: false },
  lsGet(K.settings, {})
);
function saveSettings() { lsSet(K.settings, settings); }
// Notes, rosters and pop times changed: they need backing up too (games carry their own time).
function markChanged() { settings.changedAt = Date.now(); saveSettings(); }

let notes = lsGet(K.notes, {});
// When each note was last edited, so a restore keeps whichever copy is newer.
let notesT = lsGet('ds2.notesT', {});
function saveNotes() { lsSet(K.notes, notes); lsSet('ds2.notesT', notesT); }
// Team info (Scout opponents): catcher pop times. { [team key]: { pops: [{ id, name, num, t, date, at }] } }
let teamInfo = lsGet('ds2.teaminfo', {});
function saveTeamInfo() { lsSet('ds2.teaminfo', teamInfo); markChanged(); }
function hitterNoteKey(opp, name) { return norm(opp) + '|' + norm(name); }
function teamNoteKey(opp) { return norm(opp) + '|__team__'; }

// Team rosters, one per team (ours included), keyed by norm(team name):
// { team, updatedAt, players: [{ id, num, name, pos, grade, bats }] }. pos is what the roster lists ("INF, RHP").
let rosters = lsGet('ds2.rosters', {});
if (!rosters || typeof rosters !== 'object' || Array.isArray(rosters)) rosters = {};
function saveRosters() { lsSet('ds2.rosters', rosters); markChanged(); }
function getRoster(team) { return rosters[norm(team)] || null; }
function putRoster(team, players) {
  const name = String(team || '').trim();
  if (!name) return null;
  const r = { team: name, updatedAt: Date.now(), players };
  rosters[norm(name)] = r;
  saveRosters();
  return r;
}
// Hitters are told apart by name, so two players who share one need the number in the name ("John Smith 22").
// The player already on the roster under the plain name keeps it, whatever order the new list is in.
// "unclear" lists names that appear twice without different numbers: those stay one player and the coach is told.
function splitSameNames(players, team) {
  const cur = (getRoster(team) || { players: [] }).players, unclear = [], split = [], renumbered = [];
  const known = n => cur.find(x => norm(x.name) === norm(n));
  const out = players.map(p => {
    const group = players.filter(x => norm(x.name) === norm(p.name)), full = `${p.name} ${p.num}`;
    if (p.num && known(full)) return Object.assign({}, p, { name: full });
    const plain = known(p.name);
    if (group.length < 2) {
      if (plain && plain.num && p.num && plain.num !== p.num) renumbered.push(`${p.name} #${plain.num} → #${p.num}`);
      return p;
    }
    if (p.num && plain && plain.num && !group.some(x => x.num === plain.num)) { split.push(full); return Object.assign({}, p, { name: full }); }
    const keeper = (plain && plain.num && group.find(x => x.num === plain.num)) || group[0];
    if (p === keeper) return p;
    if (!p.num || !keeper.num || p.num === keeper.num) { if (!unclear.includes(p.name)) unclear.push(p.name); return p; }
    split.push(full);
    return Object.assign({}, p, { name: full });
  });
  return { players: out, unclear, split, renumbered };
}
// Today's unfinished games follow the roster: put its numbers on the players already in them. Finished and older games
// keep the numbers worn then. The game's own time stays as it is, so a scouted game still opens on the half being charted.
// list: check these games instead, without saving them (used for the copies Undo keeps)
function rosterToToday(teams, list) {
  const keys = [].concat(teams).map(norm).filter(Boolean);
  let changed = 0;
  for (const g of list || allGames()) {
    if (g.date !== todayISO() || g.endedAt || !keys.includes(norm(g.opponent))) continue;
    const r = rosters[norm(g.opponent)] || keys.map(k => rosters[k]).find(Boolean);   // its own team's, or the new name of a renamed one
    let ch = 0;
    for (const h of r ? Object.values(g.hitters) : []) {
      const p = !isPlaceholder(h.name) && r.players.find(x => norm(x.name) === norm(h.name));
      if (p && p.num && p.num !== h.num) { h.num = p.num; ch++; }
    }
    if (ch && !list) lsSet(K.game(g.id), g);
    changed += ch;
  }
  return changed;
}
// Merge players into a team's roster by name: new names are added; # / position / grade / bats are
// updated when the incoming row has them. Returns counts.
function mergeRoster(team, incoming) {
  const cur = getRoster(team);
  const players = cur ? cur.players.map(p => Object.assign({}, p)) : [];
  let added = 0, updated = 0;
  for (const p of incoming) {
    if (!p || !p.name || isPlaceholder(p.name)) continue;
    const m = players.find(x => norm(x.name) === norm(p.name));
    if (!m) { players.push({ id: uid('r'), num: p.num || '', name: p.name.trim(), pos: p.pos || '', grade: p.grade || '', bats: p.bats || '' }); added++; continue; }
    let ch = false;
    for (const f of ['num', 'pos', 'grade', 'bats']) if (p[f] && p[f] !== m[f]) { m[f] = p[f]; ch = true; }
    if (ch) updated++;
  }
  if (added || updated || !cur) putRoster(cur ? cur.team : team, players);
  return { added, updated };
}

let index = lsGet(K.index, []);
const cache = new Map();
let game = null;

function summary(g) {
  return {
    id: g.id, date: g.date, opponent: g.opponent, createdAt: g.createdAt, updatedAt: g.updatedAt,
    endedAt: g.endedAt || null,
    scout: g.scout || null,
    abs: g.atBats.filter(a => a.end).length,
    pitches: g.atBats.reduce((n, a) => n + a.pitches.length, 0)
  };
}
// Self-heal: any saved game missing from the index gets put back.
function rebuildIndex() {
  const known = new Set(index.map(s => s.id));
  let changed = false;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(GAME_PREFIX)) {
        const id = key.slice(GAME_PREFIX.length);
        if (!known.has(id)) {
          const g = lsGet(key, null);
          if (validGame(g)) { index.push(summary(g)); changed = true; }
        }
      }
    }
  } catch (e) { /* ignore */ }
  const before = index.length;
  index = index.filter(s => { try { return localStorage.getItem(K.game(s.id)) != null; } catch (e) { return true; } });
  if (changed || index.length !== before) lsSet(K.index, index);
}
// A game must have this shape or the stats screens can't read it (guards against bad restore files).
function validGame(g) {
  return !!(g && typeof g.id === 'string' && g.id && Array.isArray(g.atBats) && Array.isArray(g.order) && g.order.length &&
    g.hitters && typeof g.hitters === 'object' && Array.isArray(g.pitchers) && g.pitchers.length &&
    g.atBats.every(a => a && Array.isArray(a.pitches) && a.pitches.every(p => p && typeof p === 'object')));
}
// Stricter check for games coming from a backup file: anything the screens can't show is turned away.
function safeToRestore(g) {
  const obj = x => !!x && typeof x === 'object' && !Array.isArray(x), str = x => typeof x === 'string';
  const id = x => str(x) && /^[\w-]+$/.test(x);   // ids go into the page as they are
  const num = x => x == null || Number.isFinite(x);
  return validGame(g) && num(g.updatedAt) && num(g.createdAt) && id(g.id) && g.order.every(id) && str(g.date) && str(g.opponent) &&
    ['inning', 'outs', 'curSlot'].every(k => Number.isInteger(g[k]) && g[k] >= 0) &&
    g.order.every(id => obj(g.hitters[id])) && Object.values(g.hitters).every(h => obj(h) && str(h.name)) &&
    g.pitchers.every(p => obj(p) && id(p.id) && str(p.name)) &&
    g.atBats.every(a => id(a.id) && (a.inning == null || Number.isFinite(a.inning)) && a.pitches.every(p => obj(p) && str(p.code) && num(p.b) && num(p.s) && Object.prototype.hasOwnProperty.call(PR_LABEL, p.r)) &&
      (a.end == null || (obj(a.end) && str(a.end.type) && (!a.end.spray || (Number.isFinite(a.end.spray.x) && Number.isFinite(a.end.spray.y)))))) &&
    (g.runnerOuts == null || (Array.isArray(g.runnerOuts) && g.runnerOuts.every(o => obj(o) && id(o.pid) && Number.isFinite(o.inning)))) &&
    (g.scout == null || (obj(g.scout) && str(g.scout.team) && id(g.scout.other) && (g.scout.side === 'away' || g.scout.side === 'home')));
}
function loadGame(id) {
  if (!id) return null;
  if (game && game.id === id) return game;
  if (cache.has(id)) return cache.get(id);
  const g = lsGet(K.game(id), null);
  if (!validGame(g)) return null;
  cache.set(id, g);
  return g;
}
// Rough size of everything this app keeps on the iPad (localStorage stores 2 bytes per character).
const STORAGE_LIMIT = 5 * 1024 * 1024;
function storageBytes() {
  let n = 0;
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('ds2.')) n += (k.length + (localStorage.getItem(k) || '').length) * 2; } } catch (e) { /* ignore */ }
  return n;
}
function allGames() { return index.map(s => loadGame(s.id)).filter(Boolean); }
// Games we played (our pitchers). Scouted games (two other teams) are kept out of our pitching numbers.
function ourGames() { return allGames().filter(g => !g.scout); }
const ourP = precs => precs.filter(x => !x.g.scout);
// A scouted game is saved as two linked games, one per batting team. g.scout = { id, side: 'away'|'home', team (the team pitching), other (the linked game's id) }
function scoutOther(g) { return g && g.scout ? loadGame(g.scout.other) : null; }
function scoutTeams(s) { return s.scout.side === 'away' ? [s.opponent, s.scout.team] : [s.scout.team, s.opponent]; }
function scoutTitle(s) { const [a, h] = scoutTeams(s); return `${a} @ ${h}`; }
function halfLabel(g) { return (g.scout.side === 'away' ? '▲ Top ' : '▼ Bot ') + inningLabel(g.inning); }
function saveGame(g) {
  // In a scouted game the half saved last is the live one, so its time is always the newer of the two.
  const linked = g.scout && index.find(x => x.id === g.scout.other);
  g.updatedAt = Math.max(Date.now(), linked ? (linked.updatedAt || 0) + 1 : 0);
  const ok = lsSet(K.game(g.id), g);
  const s = summary(g);
  const i = index.findIndex(x => x.id === g.id);
  if (i >= 0) index[i] = s; else index.push(s);
  lsSet(K.index, index);
  lsSet(K.current, g.id);
  cache.set(g.id, g);
  return ok;
}
function saveRaw(g) {
  // keeps the game's own updatedAt (used by restore). False when the iPad had no room: nothing is changed then.
  try { store(K.game(g.id), JSON.stringify(g)); } catch (e) { return false; }
  if (unsaved.delete(K.game(g.id))) saveWarning();   // an older copy that was refused must not come back over this one
  cache.set(g.id, g);
  const s = summary(g);
  const i = index.findIndex(x => x.id === g.id);
  if (i >= 0) index[i] = s; else index.push(s);
  lsSet(K.index, index);
  return true;
}
function latestGameId() {
  const s = index.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
  return s ? s.id : null;
}
function needsBackup() { return (settings.changedAt || 0) > (settings.lastBackupAt || 0) || index.some(s => (s.updatedAt || 0) > (settings.lastBackupAt || 0)); }

/* ---------------- game model ---------------- */
function newGameObj({ opponent, date, pitcherName, rows }) {
  const hitters = {}, order = [];
  rows.forEach((r, i) => {
    const id = uid('h');
    hitters[id] = { id, name: (r.name || '').trim() || `Hitter ${i + 1}`, num: (r.num || '').trim(), bats: r.bats || 'R', pos: (r.pos || '').trim().toUpperCase() };
    order.push(id);
  });
  const pid = uid('p');
  const now = Date.now();
  return {
    id: uid('g'), v: 2, createdAt: now, updatedAt: now, endedAt: null,
    date: date || todayISO(), opponent: (opponent || '').trim() || 'Opponent',
    hitters, order,
    pitchers: [{ id: pid, name: (pitcherName || '').trim() || 'Pitcher 1' }], pitcherId: pid,
    inning: 1, outs: 0, curSlot: 0,
    atBats: []
  };
}
const curBid = g => g.order[g.curSlot] || g.order[0];
const hitter = (g, id) => g.hitters[id] || { name: '?', num: '', bats: 'R' };
const pitcherName = (g, pid) => (g.pitchers.find(p => p.id === pid) || { name: '?' }).name;
function openAB(g, bid) {
  for (let i = g.atBats.length - 1; i >= 0; i--) {
    const ab = g.atBats[i];
    if (ab.batterId === bid && !ab.end) return ab;
  }
  return null;
}
function applyPitch(b, s, r) {
  if (r === 'B') return [b + 1, s];
  if (r === 'CS' || r === 'SS') return [b, s + 1];
  if (r === 'F') return [b, Math.min(2, s + 1)];
  return [b, s];
}
function countAfter(ab) {
  let b = 0, s = 0;
  for (const p of ab.pitches) [b, s] = applyPitch(b, s, p.r);
  return [Math.min(b, 3), Math.min(s, 2)];
}
function lastCode(ab) { return ab.pitches.length ? ab.pitches[ab.pitches.length - 1].code : ''; }
function endLabel(ab, short) {
  const e = ab.end;
  if (!e) return 'In progress';
  switch (e.type) {
    case 'K': return short ? (e.look ? 'Kʟ' : 'K') : (e.look ? 'K looking' : 'K swinging');
    case 'BB': return short ? 'BB' : 'Walk';
    case 'HBP': return 'HBP';
    case 'NR': return short ? '—' : 'No result';
    case 'CI': return short ? 'CI' : "Catcher's interference";
    case 'IP': return `${e.contact || ''} ${short ? e.result : (IPR_MAP[e.result] || {}).label || e.result}`.trim();
  }
  return '';
}
const OUT_RESULTS = new Set(['OUT', 'DP', 'FC']);
function isHit(ab) { return !!(ab.end && ab.end.type === 'IP' && IPR_MAP[ab.end.result] && IPR_MAP[ab.end.result].hit); }
function isOutAB(ab) { return !!(ab.end && (ab.end.type === 'K' || (ab.end.type === 'IP' && OUT_RESULTS.has(ab.end.result)))); }
function isOfficialAB(ab) { return !!(ab.end && (ab.end.type === 'K' || ab.end.type === 'IP')); }
function outsOn(ab) { if (!ab.end) return 0; if (ab.end.type === 'K') return 1; if (ab.end.type === 'IP') return (IPR_MAP[ab.end.result] || {}).outs || 0; return 0; }
function lineFor(abs) {
  const done = abs.filter(a => a.end && a.end.type !== 'NR');
  if (!done.length) return 'No at-bats yet';
  const off = done.filter(isOfficialAB).length;
  const h = done.filter(isHit).length;
  const extras = [];
  const k = done.filter(a => a.end.type === 'K').length;
  const bb = done.filter(a => a.end.type === 'BB').length;
  const hbp = done.filter(a => a.end.type === 'HBP').length;
  if (k) extras.push(k + ' K');
  if (bb) extras.push(bb + ' BB');
  if (hbp) extras.push(hbp + ' HBP');
  return `${h}-for-${off}` + (extras.length ? ' · ' + extras.join(', ') : '');
}
function sprayAngle(sp) {
  // degrees from straightaway center; negative = left field
  const x = sp.x * FW - HOME.x, y = HOME.y - sp.y * FH;
  return Math.atan2(x, y) * 180 / Math.PI;
}
// Pull/Middle/Oppo for R and L hitters; Left/Middle/Right for switch hitters
function sprayDir(sp, bats) {
  const a = sprayAngle(sp);
  if (a < -15) return bats === 'L' ? 'Oppo' : bats === 'S' ? 'Left' : 'Pull';
  if (a > 15) return bats === 'L' ? 'Pull' : bats === 'S' ? 'Right' : 'Oppo';
  return 'Middle';
}

/* ---------------- stats engine ---------------- */
// A hitter's identity across games: same opponent + same name. Unnamed slots stay per game.
function hkey(g, bid) {
  const h = hitter(g, bid);
  return isPlaceholder(h.name) ? g.id + '|' + bid : norm(g.opponent) + '|' + norm(h.name);
}
function teamGames(opp) { return allGames().filter(g => norm(g.opponent) === norm(opp)); }
function sortGames(list) { return list.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.createdAt - a.createdAt); }

// Flatten games into at-bat records and pitch records with context attached.
function collect(games) {
  const abs = [], pitches = [];
  for (const g of games) {
    const pn = Object.fromEntries(g.pitchers.map(p => [p.id, p.name]));
    for (const ab of g.atBats) {
      const h = hitter(g, ab.batterId);
      const lastP = ab.pitches[ab.pitches.length - 1];
      const rec = {
        ab, g, hkey: hkey(g, ab.batterId), hname: h.name, num: h.num, bats: h.bats || 'R', pos: h.pos || '', opp: g.opponent,
        pname: lastP ? (pn[lastP.pid] || '?') : ''
      };
      abs.push(rec);
      ab.pitches.forEach((p, i) => pitches.push({
        p, ab, g, rec, i, last: i === ab.pitches.length - 1,
        pname: pn[p.pid] || '?', pkey: norm(pn[p.pid] || '?'), bats: rec.bats, hkey: rec.hkey
      }));
    }
  }
  return { abs, pitches };
}

function hitterSummary(recs) {
  const done = recs.map(r => r.ab).filter(a => a.end && a.end.type !== 'NR');
  const res = r => done.filter(a => a.end.type === 'IP' && a.end.result === r).length;
  const typ = t => done.filter(a => a.end.type === t).length;
  const ip = done.filter(a => a.end.type === 'IP');
  const con = Object.fromEntries(CONTACTS.map(c => [c.k, ip.filter(a => a.end.contact === c.k).length]));
  const dirs = { Pull: 0, Middle: 0, Oppo: 0, Left: 0, Right: 0 };
  let sprayN = 0;
  for (const r of recs) {
    const a = r.ab;
    if (a.end && a.end.type === 'IP' && a.end.spray) { dirs[sprayDir(a.end.spray, r.bats)]++; sprayN++; }
  }
  const allP = recs.flatMap(r => r.ab.pitches);
  const fps = recs.map(r => r.ab.pitches[0]).filter(Boolean);
  return {
    pa: done.length, ab: done.filter(isOfficialAB).length, h: done.filter(isHit).length,
    d2: res('2B'), d3: res('3B'), hr: res('HR'), roe: res('ROE'),
    k: typ('K'), bb: typ('BB'), hbp: typ('HBP'),
    con, ipN: ip.length, dirs, sprayN,
    pitches: allP.length,
    swings: allP.filter(p => SWING.has(p.r)).length, whiffs: allP.filter(p => p.r === 'SS').length,
    fpN: fps.length, fpSwing: fps.filter(p => SWING.has(p.r)).length,
    games: new Set(recs.map(r => r.g.id)).size
  };
}

// Per-pitch-type outcomes; "end" fields credit the pitch that ended the at-bat.
function byPitch(precs) {
  const m = new Map();
  for (const x of precs) {
    const c = x.p.code;
    if (!m.has(c)) m.set(c, { code: c, n: 0, B: 0, CS: 0, SS: 0, F: 0, X: 0, HBP: 0, k: 0, outs: 0, hits: 0, xbh: 0, bb: 0, gb: 0, ipEnd: 0 });
    const s = m.get(c);
    s.n++;
    s[x.p.r] = (s[x.p.r] || 0) + 1;
    if (x.last && x.ab.end) {
      const e = x.ab.end;
      if (e.type === 'K') s.k++;
      if (isOutAB(x.ab)) s.outs++;
      if (isHit(x.ab)) { s.hits++; if (e.result !== '1B') s.xbh++; }
      if (e.type === 'BB' || e.type === 'HBP') s.bb++;
      if (e.type === 'IP') { s.ipEnd++; if (e.contact === 'GB') s.gb++; }
    }
  }
  return codeSort([...m.values()]);
}
function codeSort(list) {
  // a scouted pitcher's list (FB / Breaking / CH) keeps that order; ours follow the pitch buttons
  const scoutOnly = list.every(x => SCOUT_CODES.includes(x.code) || x.code === UNKNOWN);
  const order = scoutOnly ? SCOUT_CODES.concat([UNKNOWN]) : settings.codes.concat(SCOUT_CODES, [UNKNOWN]);
  const rank = c => { const i = order.indexOf(c); return i < 0 ? 98 : i; };
  return list.sort((a, b) => rank(a.code) - rank(b.code) || a.code.localeCompare(b.code));
}
function codeOrder(precs) {
  const used = new Set(precs.map(x => x.p.code));
  return codeSort([...used].map(code => ({ code }))).map(x => x.code);
}

// Outs made on the bases (caught stealing, pickoff…) while this pitcher was in. No pitcher named = all of them.
function runnerOuts(games, pk) {
  return games.reduce((n, g) => n + (g.runnerOuts || []).filter(o => !pk || norm(pitcherName(g, o.pid)) === pk).length, 0);
}
// Games he pitched in, counting one where his only out was on the bases
function gamesPitched(precs, games, pk) {
  return new Set([...precs.map(x => x.g.id), ...games.filter(g => runnerOuts([g], pk)).map(g => g.id)]).size;
}
// onBases: outs on the bases to add to his innings
function pitcherSummary(precs, onBases) {
  const ends = precs.filter(x => x.last && x.ab.end && x.ab.end.type !== 'NR');
  const fp = precs.filter(x => x.i === 0);
  const outs = ends.reduce((n, x) => n + outsOn(x.ab), 0) + (onBases || 0);
  return {
    n: precs.length,
    strikes: precs.filter(x => isStrike(x.p.r)).length,
    fpN: fp.length, fpS: fp.filter(x => isStrike(x.p.r)).length,
    bf: ends.length,
    k: ends.filter(x => x.ab.end.type === 'K').length,
    bb: ends.filter(x => x.ab.end.type === 'BB').length,
    hbp: ends.filter(x => x.ab.end.type === 'HBP').length,
    h: ends.filter(x => isHit(x.ab)).length,
    hr: ends.filter(x => x.ab.end.type === 'IP' && x.ab.end.result === 'HR').length,
    outs, ip: `${Math.floor(outs / 3)}.${outs % 3}`,
    swings: precs.filter(x => SWING.has(x.p.r)).length,
    whiffs: precs.filter(x => x.p.r === 'SS').length,
    games: new Set(precs.map(x => x.g.id)).size
  };
}

// Group at-bat records by hitter (keeps lineup order of the newest game first)
function groupHitters(recs) {
  const m = new Map();
  for (const r of recs) {
    if (!m.has(r.hkey)) m.set(r.hkey, { hkey: r.hkey, name: r.hname, num: r.num, bats: r.bats, pos: '', opp: r.opp, recs: [], slot: 99 });
    const e = m.get(r.hkey);
    if (r.pos) e.pos = r.pos;
    e.recs.push(r);
    const s = r.g.order.indexOf(r.ab.batterId);
    if (s >= 0) e.slot = Math.min(e.slot, s + 1);
  }
  return [...m.values()];
}

// The scouting read on one hitter: what we've done to them and suggestions to get them out.
function scoutPlan(recs, precs) {
  const S = hitterSummary(recs);
  const T = byPitch(precs);
  const tips = [];
  if (!S.pa && !precs.length) return { S, T, tips: [{ kind: 'muted', text: 'No history on this hitter yet. It fills in as you chart.' }] };
  const outPitches = T.filter(t => t.outs > 0 && t.hits === 0).sort((a, b) => (b.outs * 2 + b.SS) - (a.outs * 2 + a.SS));
  if (outPitches.length) {
    const t = outPitches[0];
    tips.push({ kind: 'good', text: `Best out pitch: <b>${esc(t.code)}</b> — ${t.outs} out${t.outs > 1 ? 's' : ''}${t.k ? ` (${t.k} K)` : ''}, no hits.` });
  }
  const whiff = T.filter(t => t.SS >= 2).sort((a, b) => b.SS - a.SS)[0];
  if (whiff && !(outPitches[0] && outPitches[0].code === whiff.code)) {
    tips.push({ kind: 'good', text: `Swings through <b>${esc(whiff.code)}</b>: ${whiff.SS} misses in ${whiff.n} seen.` });
  }
  const hurt = T.filter(t => t.hits > 0 && t.hits >= t.outs).sort((a, b) => b.hits - a.hits);
  if (hurt.length) {
    tips.push({ kind: 'bad', text: `Has hit <b>${hurt.map(t => esc(t.code)).join(', ')}</b> — ${hurt.map(t => `${esc(t.code)}: ${t.hits} hit${t.hits > 1 ? 's' : ''}${t.xbh ? ` (${t.xbh} for extra bases)` : ''}`).join('; ')}.` });
  }
  if (S.fpN >= 3) {
    const r = S.fpSwing / S.fpN;
    if (r >= 0.6) tips.push({ kind: 'info', text: `Swings at the first pitch (${S.fpSwing} of ${S.fpN}). Don't groove 0-0.` });
    else if (r <= 0.25) tips.push({ kind: 'info', text: `Takes the first pitch (${S.fpN - S.fpSwing} of ${S.fpN}). Steal strike one.` });
  }
  const ks = precs.filter(x => x.last && x.ab.end && x.ab.end.type === 'K').map(x => x.p.code);
  if (ks.length) tips.push({ kind: 'good', text: `Strikeouts came on: <b>${esc(tally(ks))}</b>.` });
  if (S.sprayN >= 3) {
    const pull = S.dirs.Pull, oppo = S.dirs.Oppo;
    if (pull / S.sprayN >= 0.6) tips.push({ kind: 'info', text: `Pull hitter: ${pull} of ${S.sprayN} balls in play to the pull side.` });
    else if (oppo / S.sprayN >= 0.5) tips.push({ kind: 'info', text: `Goes the other way: ${oppo} of ${S.sprayN} balls in play to the opposite field.` });
  }
  if (S.ipN >= 3) {
    if (S.con.GB / S.ipN >= 0.6) tips.push({ kind: 'info', text: `Ground-ball hitter: ${S.con.GB} of ${S.ipN} on the ground.` });
    else if ((S.con.FB + S.con.PU) / S.ipN >= 0.6) tips.push({ kind: 'info', text: `Hits it in the air: ${S.con.FB + S.con.PU} of ${S.ipN} fly/pop.` });
  }
  if (S.pa && S.pa < 3) tips.push({ kind: 'muted', text: `Small sample — only ${S.pa} plate appearance${S.pa > 1 ? 's' : ''}.` });
  if (!tips.length) tips.push({ kind: 'muted', text: 'No clear pattern yet.' });
  return { S, T, tips };
}

/* ---------------- name / position helpers (used by the roster reader) ---------------- */
const POSITIONS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'EH', 'DP', 'FLEX', 'UT', 'IF', 'OF'];
// Common misreads of position abbreviations (words like "Center" are left alone: they can be surnames).
const POS_FIX = { IB: '1B', LB: '1B', '1ST': '1B', '2ND': '2B', '3RD': '3B', ZB: '2B', '5S': 'SS', S5: 'SS' };
function asPos(tok) {
  const t = String(tok).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (POSITIONS.includes(t)) return t;
  const f = POS_FIX[t];
  return f && POSITIONS.includes(f) ? f : null;
}
const LINEUP_HEADER = /^(line\s*-?up|batting\s+order|starters?|order|no\.?|#|name|player|pos(ition)?|bats?|team|date|home|visitors?|vs\.?|opponent|jersey|starting)$/i;
function titleCaseIfCaps(s) { return s && s === s.toUpperCase() && /[A-Z]{2}/.test(s) ? titleCase(s) : s; }
function titleCase(s) {
  return s.toLowerCase().replace(/(^|[\s'\-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bMc([a-z])/g, (m, c) => 'Mc' + c.toUpperCase());
}
function parseLineupLine(raw) {
  let s = String(raw).replace(/[|_•·*~"“”]+/g, ' ').replace(/\s+/g, ' ').trim();
  const r = { nums: [], name: '', pos: null, bats: null };
  if (!s) return r;
  // bats in brackets: (L) [R] (S) (B)
  s = s.replace(/[(\[]\s*([LRSB])\s*[)\]]/i, (m, b) => { r.bats = b.toUpperCase() === 'B' ? 'S' : b.toUpperCase(); return ' '; });
  const toks = s.split(' ').filter(Boolean);
  if (toks.length === 1 && asPos(toks[0])) { r.pos = asPos(toks[0]); return r; }   // a lone position (column-by-column text)
  // Classify: numbers, multi-letter positions (SS, CF, 1B…) anywhere, everything else is a name word for now.
  const items = toks.map(t => {
    if (/^#?\d{1,2}[.):\-]?$/.test(t) || /^[#№]\d{1,3}$/.test(t)) return { k: 'num', v: t.replace(/^[#№]/, '').replace(/[.,:;)\-]+$/, ''), hash: /^[#№]/.test(t) };
    const p = asPos(t);
    if (p && p.length > 1) return { k: 'pos', v: p };
    return { k: 'word', v: t };
  });
  // Single letters at the end of the name are the position (P, C) or bats (L, R, S, B), but only
  // when nothing but numbers/positions follows; "J C Smith" keeps C as an initial.
  for (let pass = 0; pass < 2; pass++) {
    let last = -1;
    for (let i = items.length - 1; i >= 0; i--) if (items[i].k === 'word') { last = i; break; }
    if (last < 1 || items.slice(0, last).every(x => x.k !== 'word')) break;   // keep at least one name word
    const t = items[last].v.toUpperCase();
    let prevW = last - 1; while (prevW >= 0 && items[prevW].k !== 'word') prevW--;
    if (prevW >= 0 && /,$/.test(items[prevW].v)) break;   // "Ortega, L": L is a first initial
    if (!r.bats && /^[LRSB]$/.test(t)) { r.bats = t === 'B' ? 'S' : t; items[last].k = 'used'; continue; }
    if (/^[PC]$/.test(t)) { items[last] = { k: 'pos', v: t }; continue; }
    break;
  }
  const firstW = items.findIndex(x => x.k === 'word');
  let lastW = -1;
  items.forEach((x, i) => { if (x.k === 'word') lastW = i; });
  for (let i = 0; i < items.length; i++) {
    const x = items[i];
    if (x.k === 'num') r.nums.push({ v: x.v, hash: x.hash, after: firstW >= 0 && i > lastW });
    else if (x.k === 'pos' && !r.pos) r.pos = x.v;
  }
  let name = items.filter(x => x.k === 'word').map(x => x.v).join(' ').replace(/^[^A-Za-z]+|[^A-Za-z.')]+$/g, '').trim();
  const comma = name.match(/^([A-Za-z'\-]+(?:\s+(?:Jr|Sr|II|III)\.?)?),\s*(.+)$/);
  if (comma) name = `${comma[2]} ${comma[1]}`.trim();
  if (name && name === name.toUpperCase()) name = titleCase(name);
  if (/[A-Za-z]{2}/.test(name)) r.name = name.replace(/\s+/g, ' ');
  return r;
}
/* ---------------- roster reader (MaxPreps and plain lists) ----------------
   A MaxPreps roster page copied in Safari comes through as cells separated by tabs/new lines:
   "# Player Grade Position Height Weight", then per player: number, name, grade, positions, height, weight.
   Plain lists ("12 John Smith SS") work too. Returns [{ num, name, pos, grade }]. */
const ROSTER_POS = /^(?:RHP|LHP|P|C|1B|2B|3B|SS|IF|INF|MIF|CIF|OF|LF|CF|RF|UT|UTL|UTIL|DH|EH|CI|MI)$/i;
const GRADE_RE = /^(?:fr|so|jr|sr|freshman|sophomore|junior|senior|[6-9]th|1[0-2]th|9|1[0-2])\.?$/i;
const ROSTER_NOISE = /^(?:claimed profile|view profile|profile|photo|-+|—|n\/a|tbd|captain|\(c\))$/i;
const ROSTER_HEAD = /^(?:#|no\.?|num(?:ber)?|jersey|player|players|name|athlete|grade|gr\.?|yr\.?|year|class|cl\.?|pos(?:ition)?s?|ht\.?|height|wt\.?|weight|b\/t|bats|throws)$/i;
function rosterPosCell(c) {
  const parts = String(c).toUpperCase().split(/\s*[,\/]\s*|\s+/).filter(Boolean);
  return parts.length && parts.every(t => ROSTER_POS.test(t)) ? parts.join(', ') : null;
}
function isHeightOrWeight(c) { return /^\d['’]\s*\d{0,2}["”]?$|^\d-\d{1,2}$|^\d{3}(\s*lbs?\.?)?$/i.test(c); }
function rosterNameCell(c) {
  if (!/[A-Za-z]{2}/.test(c) || /\d/.test(c) || c.length > 40) return null;
  if (ROSTER_NOISE.test(c) || ROSTER_HEAD.test(c) || GRADE_RE.test(c) || rosterPosCell(c)) return null;
  const words = c.split(/\s+/);
  if (words.length > 5) return null;
  let name = c.replace(/\s+/g, ' ').trim();
  const comma = name.match(/^([A-Za-z'\-]+(?:\s+(?:Jr|Sr|II|III)\.?)?),\s*(.+)$/);
  if (comma) name = `${comma[2]} ${comma[1]}`.trim();
  if (name === name.toUpperCase()) name = titleCase(name);
  return name;
}
function parseRosterText(text) {
  const raw = String(text || '').replace(/\r/g, '');
  const cells = raw.split(/[\n\t]+/).map(c => c.trim()).filter(Boolean);
  // MaxPreps-style table: a header with Player/Name followed shortly by Grade/Position.
  const hi = cells.findIndex((c, i) => /^(player|name|athlete)s?$/i.test(c) && cells.slice(i + 1, i + 5).some(x => /^(grade|gr\.?|yr\.?|class|pos(ition)?)$/i.test(x)));
  const hasGrades = cells.filter(c => GRADE_RE.test(c) && /[a-z]/i.test(c)).length >= 3;
  if (hi >= 0 || hasGrades) {
    const out = [];
    let pending = '', cur = null;
    for (let i = Math.max(0, hi + 1); i < cells.length; i++) {
      const c = cells[i];
      if (/^(staff|coaches|head coach|all-time roster|volunteer|privacy policy)\b/i.test(c) && out.length) break;
      if (/^#?\d{1,2}$/.test(c)) { pending = c.replace('#', ''); cur = null; continue; }
      if (GRADE_RE.test(c) && /[a-z]/i.test(c)) { if (cur && !cur.grade) cur.grade = c.replace(/\.$/, '') + '.'; continue; }
      const pos = rosterPosCell(c);
      if (pos) { if (cur && !cur.pos) cur.pos = pos; continue; }
      if (isHeightOrWeight(c) || ROSTER_NOISE.test(c) || ROSTER_HEAD.test(c)) continue;
      const name = rosterNameCell(c);
      if (!name) { pending = ''; continue; }
      // a real roster row has a grade within the next few cells
      const ahead = cells.slice(i + 1, i + 5);
      const gi = ahead.findIndex(x => GRADE_RE.test(x) && /[a-z]/i.test(x));
      const nameBefore = ahead.slice(0, gi < 0 ? 0 : gi).some(x => rosterNameCell(x) && !ROSTER_NOISE.test(x));
      if (gi < 0 || nameBefore) { pending = ''; cur = null; continue; }
      cur = { num: pending, name, pos: '', grade: '' };
      out.push(cur);
      pending = '';
    }
    return dedupeRoster(out);
  }
  // Plain list: one player per line ("12 John Smith SS", "Smith, John #12 RHP").
  const out = [];
  for (const line of raw.split('\n').map(l => l.trim()).filter(Boolean)) {
    if (LINEUP_HEADER.test(line.replace(/[:.]$/, '')) || /^(name|player)\b.*\b(pos|position|no|#|grade)\b/i.test(line)) continue;
    const posTxt = [];
    const cleaned = line.replace(/\b(RHP|LHP|INF|UTL|UTIL|MIF|CIF)\b/gi, m => { posTxt.push(m.toUpperCase()); return ' '; })
      .replace(/\b(Fr|So|Jr|Sr)\.(?=\s|$)/g, ' ');
    const r = parseLineupLine(cleaned);
    if (!r.name) continue;
    const num = r.nums.length ? r.nums[0].v : '';
    const pos = [r.pos, ...posTxt].filter(Boolean).join(', ');
    out.push({ num, name: r.name, pos, grade: '', bats: r.bats || '' });
  }
  return dedupeRoster(out);
}
// Text copied by the "Copy roster" Safari bookmark (see roster-bookmark.src.js): {"ds":"roster","team":…,"players":[…]}
function parseRosterClip(text) {
  const t = String(text || '').trim();
  if (!t.startsWith('{') || t.indexOf('"ds"') < 0) return null;
  let d;
  try { d = JSON.parse(t); } catch (e) { return null; }
  if (!d || d.ds !== 'roster' || !Array.isArray(d.players)) return null;
  const players = d.players.filter(p => p && typeof p.name === 'string' && /[A-Za-z]{2}/.test(p.name)).map(p => ({
    num: String(p.num || '').replace(/[^0-9]/g, '').slice(0, 3), name: titleCaseIfCaps(p.name.trim().replace(/\s+/g, ' ')).slice(0, 40),
    pos: String(p.pos || '').toUpperCase().slice(0, 20), grade: String(p.grade || '').slice(0, 6)
  }));
  return { team: typeof d.team === 'string' ? d.team.trim().slice(0, 40) : '', players: dedupeRoster(players) };
}
// Drops a row only when the same name and number is listed twice; two players who share a name are sorted out in splitSameNames.
function dedupeRoster(list) {
  const seen = new Set();
  return list.filter(p => { if (!p.num) return true; const k = norm(p.name) + '|' + p.num; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 80);
}

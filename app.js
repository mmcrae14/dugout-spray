/* Dugout Spray — app: UI state, live charting, games/backup/export, actions and boot.
   Loaded last (after core.js, xlsx.js, views.js). */
'use strict';

/* ---------------- UI state ---------------- */
const ui = {
  tab: 'home',              // 'home' | 'chart' (Game day) | 'scout' (opponents) | 'pitchers' | 'data' (rosters & data) | 'card' (dugout card) | 'preport' (pitcher report)
  cardOpp: null,           // opponent shown on the Dugout card
  prep: null,              // pitcher report: { pk, name, gameId }
  code: null, res: null,   // a pitch is logged once both are picked (either order)
  flow: null,              // ball-in-play flow: { abId, stage: 'field'|'contact', spray, contact }
  leftView: 'spray',       // Game day left panel: 'spray' | 'scout' (this hitter) | 'pitcher' (today) | 'team' (today)
  showPast: false,
  teams: { osel: null, psel: null, pscope: 'all', tscope: 'all', hscope: 'all', hand: 'all' },   // osel: Scout opponents page, psel: Our pitchers page
  exportScope: 'game',
  setup: null
};
let undoStack = [];
let updateAvailable = null;   // newer version number found online (see checkForUpdate)

function pushUndo(label) {
  const o = scoutOther(game);   // scouted game: both halves go back together
  undoStack.push({ g: JSON.stringify(game), o: o ? JSON.stringify(o) : null, label });
  if (undoStack.length > 60) undoStack.shift();
}
function mutate(label, fn) {
  if (!game) return;
  pushUndo(label);
  const inn = game.inning;
  fn(game);
  if (game.inning !== inn) runnerOutsOff(game, Infinity);   // however this inning was reached, it starts at 0 outs
  saveGame(game);
  if (ui.halfDone) { ui.halfDone = false; nextHalfAfterOuts(); }
  render();
}
/* ---------------- scouted games: half innings ----------------
   Each batting team is its own linked game. Half index H = 2 × (inning − 1) + (0 top / 1 bottom). */
function enterHalf(g) {
  game = g;
  lsSet(K.current, g.id);
  ui.code = ui.res = null;
  ui.flow = null;
  restoreFlow();
}
function nextHalfAfterOuts() {
  const g = game, o = scoutOther(g);
  if (!o) return;
  const H = 2 * (g.inning - 2) + (g.scout.side === 'away' ? 0 : 1) + 1;
  o.inning = Math.floor(H / 2) + 1; o.outs = 0;
  runnerOutsOff(o, Infinity);
  saveGame(o);
  enterHalf(o);
  toast(`${halfLabel(o)} · ${o.opponent} batting · Up: ${hitter(o, curBid(o)).name}`);
}
function switchHalf(dir) {
  const g = game, o = scoutOther(g);
  if (!o) { toast("Can't find the other team's half of this game"); return; }
  const H = 2 * (g.inning - 1) + (g.scout.side === 'away' ? 0 : 1) + dir;
  if (H < 0) return;
  pushUndo('Half inning');
  if (dir > 0) g.inning++;
  g.outs = 0;
  saveGame(g);
  o.inning = Math.floor(H / 2) + 1; o.outs = 0;
  runnerOutsOff(o, Infinity);
  saveGame(o);
  enterHalf(o);
  render();
}
// A roster was saved: today's unfinished games take its numbers, and so do the copies Undo goes back to.
function rosterSaved(teams) {
  const n = rosterToToday(teams);
  for (const s of undoStack) for (const k of ['g', 'o']) {
    const g = s[k] && JSON.parse(s[k]);
    if (g && rosterToToday(teams, [g])) s[k] = JSON.stringify(g);
  }
  return n;
}
function undo() {
  const snap = undoStack.pop();
  if (!snap) { toast('Nothing to undo'); return; }
  if (snap.o) saveGame(JSON.parse(snap.o));
  game = JSON.parse(snap.g);
  saveGame(game);
  ui.code = ui.res = null;
  ui.flow = null;
  restoreFlow();
  toast('Undid: ' + snap.label);
  render();
}
// If the current hitter's open at-bat ended on "In play" without a result, reopen the in-play flow.
function restoreFlow() {
  if (!game) return;
  const ab = openAB(game, curBid(game));
  if (ab && ab.pitches.length && ab.pitches[ab.pitches.length - 1].r === 'X') {
    ui.flow = { abId: ab.id, stage: 'field', spray: null, contact: null };
  }
}
function setGame(g) {
  game = g;
  undoStack = [];
  ui.code = ui.res = null;
  ui.flow = null;
  if (g) { lsSet(K.current, g.id); restoreFlow(); }
}

/* ---------------- pitch logging ---------------- */
// A double tap must not log a second pitch: right after a save, another tap where that button was is ignored.
// (The screen may have changed under the finger, so it goes by the place, not the button.)
let lastTap = null, savedTap = null;
function holdSpot() { savedTap = lastTap && { r: lastTap, t: performance.now() }; }
function isDoubleTap(e) {
  if (!savedTap || !(e.detail > 0) || performance.now() - savedTap.t > 400) return false;
  const r = savedTap.r;
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}
function tapCode(code) {
  if (ui.flow) return;
  ui.code = (ui.code === code) ? null : code;
  tryCommit();
  render();
}
function tapResult(r) {
  if (ui.flow) return;
  ui.res = (ui.res === r) ? null : r;
  tryCommit();
  render();
}
function tryCommit() {
  if (!ui.res || (!ui.code && !(game && game.scout))) return;   // scouting: the pitch type is optional
  const code = ui.code || UNKNOWN, r = ui.res;
  ui.code = ui.res = null;
  logPitch(code, r);
}
function logPitch(code, r) {
  holdSpot();
  mutate(`${code} – ${PR_LABEL[r]}`, g => {
    const bid = curBid(g);
    let ab = openAB(g, bid);
    if (!ab) {
      ab = { id: uid('ab'), batterId: bid, inning: g.inning, pitches: [], end: null, t: Date.now() };
      g.atBats.push(ab);
    }
    const [b, s] = countAfter(ab);
    ab.pitches.push({ code, r, b, s, pid: g.pitcherId, t: Date.now() });
    const [nb, ns] = applyPitch(b, s, r);
    if (r === 'HBP') finishAB(g, ab, { type: 'HBP' });
    else if (nb >= 4) finishAB(g, ab, { type: 'BB' });
    else if (ns >= 3) finishAB(g, ab, { type: 'K', look: r === 'CS' });
    else if (r === 'X') ui.flow = { abId: ab.id, stage: 'field', spray: null, contact: null };
  });
}
function finishAB(g, ab, end) {
  ab.end = end;
  ab.endT = Date.now();
  const who = hitter(g, ab.batterId).name;
  let msg = `${who}: ${endLabel(ab)}${ab.pitches.length ? ' on ' + lastCode(ab) : ''}`;
  if (end.type === 'NR') {
    g.inning++; g.outs = 0;
    if (g.scout) { ui.halfDone = true; toast(msg); return; }
    toast(`${msg} · ${inningLabel(g.inning)} inning — ${who} leads off`);
    return;
  }
  const idx = g.order.indexOf(ab.batterId);
  if (idx >= 0) g.curSlot = (idx + 1) % g.order.length;
  g.outs += outsOn(ab);
  if (g.outs >= 3) {
    g.inning++; g.outs = 0;
    if (g.scout) { ui.halfDone = true; toast(msg + ' · 3 outs'); return; }
    msg += ` · 3 outs → ${inningLabel(g.inning)}`;
  }
  msg += ` · Up: ${hitter(g, curBid(g)).name}`;
  toast(msg);
}
function finishInPlay(result) {
  const f = ui.flow;
  if (!f) return;
  if (!f.contact) { toast('Pick GB / LD / FB / PU / Bunt first'); return; }
  holdSpot();
  mutate(`${f.contact} ${result}`, g => {
    const ab = g.atBats.find(a => a.id === f.abId);
    if (!ab) return;
    finishAB(g, ab, { type: 'IP', contact: f.contact, result, spray: f.spray });
  });
  ui.flow = null;
  render();
}

/* ---------------- rendering ---------------- */
function render() {
  document.documentElement.dataset.theme = settings.sun ? 'sun' : 'night';
  $('#top').hidden = ui.tab === 'home';
  $('#top').innerHTML = ui.tab === 'home' ? '' : renderTop();
  const main = $('#main');
  const keep = {};
  main.querySelectorAll('[data-keep]').forEach(el => { keep[el.dataset.keep] = [el.scrollTop, el.scrollLeft]; });
  let html = '';
  if (ui.tab === 'home') html = renderHome();
  else if (ui.tab === 'chart') html = renderChart();
  else if (ui.tab === 'scout' || ui.tab === 'pitchers') html = renderTeams(ui.tab);
  else if (ui.tab === 'card') html = `<div class="dcWrap" data-keep="dcard">${dugoutCardHTML(ui.cardOpp)}</div>`;
  else if (ui.tab === 'preport') html = `<div class="prWrap" data-keep="prep">${pitcherReportHTML(ui.prep.name, ui.prep.gameId, ui.prep.hand)}</div>`;
  else html = renderGames();
  main.innerHTML = html;
  markWideTables();
  main.querySelectorAll('[data-keep]').forEach(el => {
    const k = keep[el.dataset.keep];
    if (k) { el.scrollTop = k[0]; el.scrollLeft = k[1]; }
  });
}

// A table wider than its box gets a "swipe for more" line above it, so cut-off columns aren't missed
function markWideTables() {
  document.querySelectorAll('#main .tblWrap').forEach(w => {
    const more = w.scrollWidth > w.clientWidth + 2, hint = w.previousElementSibling && w.previousElementSibling.classList.contains('moreHint');
    if (more && !hint) w.insertAdjacentHTML('beforebegin', '<div class="moreHint">Swipe the table sideways for more →</div>');
    if (!more && hint) w.previousElementSibling.remove();
  });
}
window.addEventListener('resize', () => setTimeout(markWideTables, 100));

function renderTop() {
  const home = `<button class="btn sm homeBtn" data-a="home" aria-label="Home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7M6 10v10h12V10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>Home</button>`;
  const upd = updateAvailable ? `<button class="btn sm primary" data-a="updateApp" title="A newer version of the app is available">⬆ Update</button>` : '';
  const backup = upd + (needsBackup()
    ? `<button class="btn sm ghost" data-a="backup" title="Back up all games to Google Drive"><span class="backupDot">●</span> Back up</button>`
    : '');
  if (ui.tab !== 'chart' || !game) {
    const live = game && !game.endedAt && ui.tab !== 'chart' ? `<button class="btn sm" data-a="tab" data-v="chart">▶ Back to game</button>` : '';
    const card = ui.tab === 'card' ? `<button class="btn sm" data-a="cardBack">← ${esc(ui.cardOpp)}</button><button class="btn sm primary" data-a="print">Print / PDF</button><button class="btn sm" data-a="saveReport" title="Save the card as a file to Drive or Files">Save as file</button>`
      : (ui.tab === 'scout' || ui.tab === 'pitchers') ? `<button class="btn sm" data-a="print">Print / PDF</button><button class="btn sm" data-a="saveReport" title="Save this report as a file to Drive or Files">Save as file</button>`
      : ui.tab === 'preport' ? `<button class="btn sm" data-a="prBack">← ${esc(ui.prep.name)}</button><select class="inp prPick" data-change="prGame" aria-label="Game">${pitcherGames(ui.prep.pk).map(g => `<option value="${esc(g.id)}" ${g.id === ui.prep.gameId ? 'selected' : ''}>${esc(fmtDate(g.date))} vs ${esc(g.opponent)}</option>`).join('')}</select><button class="btn sm primary" data-a="print">Print / PDF</button><button class="btn sm" data-a="saveReport" title="Save the report as a file to Drive or Files">Save as file</button>` : '';
    return `${home}<div class="secName">${esc(SECTIONS[ui.tab] || '')}</div><div class="spacer"></div>${card}${backup}${live}`;
  }
  const g = game;
  const pc = g.atBats.reduce((n, ab) => n + ab.pitches.filter(p => p.pid === g.pitcherId).length, 0);
  const outs = [0, 1, 2].map(i => `<i class="${i < g.outs ? 'on' : ''}"></i>`).join('');
  return `
    ${home}
    ${g.scout ? '<span class="scoutBadge">SCOUTING</span>' : ''}
    <button class="btn sm gameBtn" data-a="editGame"><span class="ell">${g.scout ? esc(scoutTitle(g)) : 'vs ' + esc(g.opponent)} · ${esc(fmtDate(g.date))}</span></button>
    <div class="innBox">
      <button class="btn sm ghost" data-a="inning" data-d="-1" aria-label="Previous inning">‹</button>
      <span class="lbl">${g.scout ? esc(halfLabel(g)) : inningLabel(g.inning)}</span>
      <button class="btn sm ghost" data-a="inning" data-d="1" aria-label="Next inning">›</button>
      <button class="btn sm ghost outs" data-a="outs" aria-label="Outs">${outs}</button>
    </div>
    <button class="btn sm" data-a="pitcher"><span class="ell" style="max-width:150px">P: ${esc(pitcherName(g, g.pitcherId))}</span> <span class="muted">${pc}</span></button>
    <button class="btn sm" data-a="undo" ${undoStack.length ? '' : 'disabled'}>↶ Undo</button>
    <div class="spacer"></div>
    ${backup}`;
}

/* ---------------- Home ---------------- */
const SECTIONS = { chart: 'Game day', scout: 'Scout opponents', pitchers: 'Our pitchers', data: 'Rosters & data', card: 'Dugout card', preport: 'Pitcher report' };
const ICONS = {
  scout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
  pitchers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 20V11M12 20V5M19 20v-6"/></svg>',
  data: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/></svg>'
};
function homeGameHTML() {
  const g = game;
  const field = `<svg class="hField" viewBox="0 0 200 200" aria-hidden="true"><path d="M100 190 L10 100 A127 127 0 0 1 190 100 Z" fill="var(--accent)"/><path d="M100 170 L60 130 L100 90 L140 130 Z" fill="var(--panel)"/></svg>`;
  if (!g || g.endedAt) {
    const last = sortGames(index)[0];
    return `<section class="hHero">${field}
      <div class="hStack">
        <div class="hLive muted">GAME DAY</div>
        <h1>${index.length ? 'Ready for the next one' : 'Chart your first game'}</h1>
        <div class="hSit">${last ? `Last game: ${last.scout ? 'scouted ' + esc(scoutTitle(last)) : 'vs ' + esc(last.opponent)}, ${esc(fmtDate(last.date))}${last.endedAt ? ' · final' : ''}` : 'Load the opponent’s roster first, then start the game.'}</div>
      </div>
      <div class="hGo">
        <button class="btn primary big" data-a="newGame">Start a new game</button>
        <div class="row hAlts">${g ? `<button class="hAlt" data-a="tab" data-v="chart">Open the last game</button>` : ''}<button class="hAlt" data-a="scoutGame">Scout a game</button></div>
      </div>
    </section>`;
  }
  const bid = curBid(g);
  const h = hitter(g, bid);
  const ab = openAB(g, bid);
  const [b, s] = ab ? countAfter(ab) : [0, 0];
  const { abs, pitches } = collect([g]);
  const P = pitcherSummary(pitches.filter(x => x.pkey === norm(pitcherName(g, g.pitcherId))));
  const S = hitterSummary(abs);
  const n = g.order.length;
  const due = [0, 1, 2].slice(0, n).map(k => hitter(g, g.order[(g.curSlot + k) % n]));
  return `<section class="hHero">${field}
    <div class="hStack">
      <div class="hLive"><i></i>${g.scout ? 'SCOUTING IN PROGRESS' : 'GAME IN PROGRESS'}</div>
      <h1 class="ell">${g.scout ? esc(scoutTitle(g)) : 'vs ' + esc(g.opponent)}</h1>
      <div class="hSit">${g.scout ? esc(halfLabel(g)) + ' · ' + esc(g.opponent) + ' batting' : inningLabel(g.inning) + ' inning'} · ${h.num ? '#' + esc(h.num) + ' ' : ''}${esc(h.name)} up · ${b}-${s}</div>
      <div class="hNums">
        <div><b>${P.n}</b><span>Pitches</span></div>
        <div><b>${pctStr(P.strikes, P.n)}</b><span>Strikes</span></div>
        <div><b>${S.k}</b><span>K</span></div>
        <div><b>${S.h}-for-${S.ab}</b><span>${g.scout ? 'Hitters' : 'Them'}</span></div>
      </div>
      <div class="hDue"><div class="lab">DUE UP</div><div class="row2">${due.map(x => `<div class="p">${x.num ? `<em>#${esc(x.num)}</em>` : ''}${esc(shortName(x.name))}</div>`).join('')}</div></div>
    </div>
    <div class="hGo">
      <button class="btn primary big" data-a="tab" data-v="chart">${g.scout ? 'Resume scouting' : 'Resume game'}</button>
      <div class="row hAlts"><button class="hAlt" data-a="endGame">Mark final &amp; back up</button><button class="hAlt" data-a="newGame">Start a different game</button><button class="hAlt" data-a="scoutGame">Scout a game</button></div>
    </div>
  </section>`;
}
function renderHome() {
  const { opps, pitchers } = teamIndex();
  const nR = Object.keys(rosters).length;
  const sec = (k, color, sub) => `<button class="hSec" data-a="tab" data-v="${k}">
      <span class="ic" style="color:${color};background:${color.replace('rgb(', 'rgba(').replace(')', ',0.15)')}">${ICONS[k]}</span>
      <span class="tx"><span class="t">${esc(SECTIONS[k])}</span><span class="s">${sub}</span></span>
      <span class="chev">›</span></button>`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  setTimeout(updateOfflineStatus, 0);
  return `<div class="homeWrap" data-keep="home"><div class="home">
    <div class="hTop">
      <svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="8" width="24" height="24" rx="3" transform="rotate(45 20 20)" fill="none" stroke="var(--accent)" stroke-width="3"/><circle cx="20" cy="20" r="3.2" fill="var(--accent)"/></svg>
      <div class="name">Dugout Spray</div>
      <div class="date">${esc(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }))}</div>
    </div>
    ${draftCardHTML()}
    <div class="hGrid">
      ${homeGameHTML()}
      <div class="hSecs">
        ${sec('scout', 'rgb(96,165,250)', `Game plans · ${plural(opps.filter(o => o.games.length).length, 'team')} charted`)}
        ${sec('pitchers', 'rgb(34,197,94)', `Mix, results, reports · ${plural(pitchers.length, 'pitcher')}`)}
        ${sec('data', 'rgb(192,132,252)', `${plural(nR, 'roster')} · ${plural(index.filter(s => !(s.scout && s.scout.side === 'home')).length, 'saved game')} · backup`)}
      </div>
    </div>
    <div class="hFoot">
      <span id="homeOffline"></span>
      <span>${needsBackup() ? `<button class="hAlt warn" data-a="backup">● Back up now</button>${settings.lastBackupAt ? ` · last ${esc(fmtWhen(settings.lastBackupAt))}` : ''}` : settings.lastBackupAt ? `Backed up ${esc(fmtWhen(settings.lastBackupAt))}` : 'Nothing to back up yet'}</span>
      ${storageBytes() > STORAGE_LIMIT * 0.8 ? '<span class="backupDot">Storage almost full: back up, then delete old games</span>' : ''}
      <span>v${VERSION}</span>
      ${updateAvailable ? `<button class="btn sm primary" data-a="updateApp">⬆ Update to ${esc(updateAvailable)}</button>` : ''}
    </div>
    ${installTipHTML()}
  </div></div>`;
}

function noGameHTML(extra) {
  return `<div class="page"><div class="empty">
    <h2>No game open</h2>
    <p>${extra || 'Start a game to chart pitches and spray.'}</p>
    <button class="btn primary" data-a="newGame">Start a new game</button>
    ${index.length ? `<p class="muted small" style="margin-top:14px">Or open a saved game from <b>Rosters &amp; data</b>.</p>` : ''}
  </div>${installTipHTML()}</div>`;
}
function installTipHTML() {
  const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  if (standalone || settings.hideInstall) return '';
  return `<div class="card" style="max-width:640px;margin:16px auto">
    <h2>Put this on your Home Screen</h2>
    <p class="muted">In Safari tap <b>Share → Add to Home Screen</b>, then always open it from that icon.
    The Home Screen app works with no internet, and Safari keeps its data <b>separate</b> from it, so mixing the two makes games look “lost”.</p>
    <div class="row end"><button class="btn sm ghost" data-a="hideInstall">Got it</button></div>
  </div>`;
}

function renderChart() {
  if (!game) return noGameHTML();
  const g = game;
  const bid = curBid(g);
  const h = hitter(g, bid);
  const ab = openAB(g, bid);
  const [b, s] = ab ? countAfter(ab) : [0, 0];
  const myABs = g.atBats.filter(a => a.batterId === bid);

  const lineup = g.order.map((id, i) => {
    const hh = hitter(g, id);
    const o = openAB(g, id);
    const live = o && o.pitches.length ? `<span class="live">${countAfter(o).join('-')}</span>` : '';
    const done = g.atBats.filter(a => a.batterId === id && a.end && a.end.type !== 'NR');
    const last = done.length ? endLabel(done[done.length - 1], true) : '';
    return `<button class="lu ${i === g.curSlot ? 'on' : ''}" data-a="slot" data-i="${i}">
      <span class="n">${i + 1}</span>
      <span class="nm ell">${esc(shortName(hh.name))}</span>
      <span class="sub ell">${live || esc(last) || '&nbsp;'}</span>
    </button>`;
  }).join('');

  // history on this hitter across every game vs this opponent (incl. today)
  const key = hkey(g, bid);
  const { abs: tAbs, pitches: tP } = collect(teamGames(g.opponent));
  const hRecs = tAbs.filter(r => r.hkey === key);
  const hPrecs = tP.filter(x => x.hkey === key);
  const pastRecs = hRecs.filter(r => r.g.id !== g.id && r.ab.end);
  const noteText = notes[hitterNoteKey(g.opponent, h.name)];
  const plan = scoutPlan(hRecs, ourP(hPrecs));
  const firstTip = g.scout ? null : plan.tips.find(t => t.kind !== 'muted');

  let leftMain;
  if (ui.leftView !== 'spray' && !ui.flow) {
    const body = ui.leftView === 'pitcher' ? pitcherScoutHTML(g) : ui.leftView === 'team' ? teamScoutHTML(g) : hitterScoutHTML(hRecs, ourP(hPrecs));
    leftMain = `<div class="fieldWrap scoutWrap" data-keep="scout-${ui.leftView}">${body}</div>`;
  } else {
    const dots = [];
    if (ui.showPast) pastRecs.forEach(r => { const d = dotFromAB(r.ab, r.g, 0, true); if (d) dots.push(d); });
    myABs.forEach((a, i) => { const d = dotFromAB(a, null, i + 1, false); if (d) dots.push(d); });
    const armed = !!ui.flow;
    const fieldMsg = ui.flow ? (ui.flow.stage === 'field' ? 'Tap where the ball went' : (ui.flow.spray ? 'Tap again to move it' : '')) : '';
    leftMain = `<div class="fieldWrap ${armed ? 'armed' : ''}">
      ${fieldSVG(dots, { interactive: true, ref: true, pending: ui.flow && ui.flow.spray })}
      ${fieldMsg ? `<div class="fieldMsg">${fieldMsg}</div>` : ''}
      ${legendHTML()}
    </div>`;
  }

  const chips = myABs.slice().reverse().map(a => {
    const n = myABs.indexOf(a) + 1;
    const open = !a.end;
    return `<button class="abChip ${open ? 'open' : ''}" data-a="abDetail" data-id="${a.id}">
      <span class="t">AB ${n} · ${inningLabel(a.inning)} · ${a.pitches.length}p</span>
      <span class="o ell">${open ? 'In progress ' + countAfter(a).join('-') : esc(endLabel(a))}</span>
      <span class="t ell">${a.pitches.length ? 'on ' + esc(lastCode(a)) : ''}</span>
    </button>`;
  }).join('');

  const left = `
    <div class="card hhead">
      <div class="who">
        <div class="nm ell">${h.num ? '#' + esc(h.num) + ' ' : ''}${esc(h.name)} <span class="tag">${esc(h.bats || 'R')}</span>${h.pos ? ` <span class="tag">${esc(h.pos)}</span>` : ''}</div>
        <div class="line ell">Today: ${esc(lineFor(myABs))}${pastRecs.length ? ` · Before: ${esc(lineFor(pastRecs.map(r => r.ab)))}` : ''}</div>
        ${firstTip ? `<div class="line ell tipline ${firstTip.kind}">${firstTip.text}</div>` : noteText ? `<div class="line ell">📝 ${esc(noteText)}</div>` : ''}
      </div>
      <div class="seg">
        ${[['spray', 'Spray'], ['scout', 'Hitter'], ['pitcher', 'Pitcher'], ['team', 'Team']].map(([k, l]) => `<button class="${(ui.flow ? 'spray' : ui.leftView) === k ? 'on' : ''}" data-a="leftView" data-v="${k}">${l}</button>`).join('')}
      </div>
      <button class="btn sm" data-a="hitterNotes">Notes${noteText ? ' •' : ''}</button>
      ${ui.leftView === 'spray' || ui.flow ? `<button class="btn sm ${ui.showPast ? 'on' : ''}" data-a="togglePast" ${pastRecs.length ? '' : 'disabled'}>Past (${pastRecs.length})</button>` : ''}
    </div>
    ${leftMain}
    <div class="abStrip" data-keep="abstrip">${chips || '<div class="empty">No at-bats yet for this hitter today.</div>'}</div>`;

  const seq = ab && ab.pitches.length
    ? ab.pitches.map((p, i) => `<span class="pch">${i + 1}. <b>${esc(p.code)}</b> <span class="r${p.r}">${PR_SHORT[p.r]}</span></span>`).join('')
    : '<span class="muted small">First pitch of the at-bat</span>';
  const balls = [0, 1, 2].map(i => `<i class="${i < b ? 'on' : ''}"></i>`).join('');
  const strikes = [0, 1].map(i => `<i class="${i < s ? 'on' : ''}"></i>`).join('');
  const pc = g.atBats.reduce((n, a) => n + a.pitches.filter(p => p.pid === g.pitcherId).length, 0);
  const tallyMap = {};
  for (const a of g.atBats) for (const p of a.pitches) if (p.pid === g.pitcherId && p.b === b && p.s === s) tallyMap[p.code] = (tallyMap[p.code] || 0) + 1;
  const tallyStr = Object.entries(tallyMap).sort((x, y) => y[1] - x[1]).map(([c, n]) => `<b>${esc(c)}</b> ${n}`).join(' · ');

  let controls;
  if (ui.flow) controls = renderInPlay();
  else {
    const codes = g.scout ? SCOUT_CODES.concat([UNKNOWN]) : settings.codes.concat([UNKNOWN]);
    let hint = g.scout ? 'Tap the pitch if you can tell, then the result.' : 'Tap the pitch and the result, in either order.';
    if (ui.code) hint = `<b>${esc(ui.code)}</b> picked — now tap the result.`;
    if (ui.res) hint = `<b>${PR_LABEL[ui.res]}</b> picked — now tap the pitch.`;
    controls = `
      <div class="card">
        <div class="secTitle">Pitch${g.scout ? ' · optional' : ''}</div>
        <div class="codes${g.scout ? ' scoutCodes' : ''}">${codes.map(c => `<button class="btn ${ui.code === c ? 'on' : ''}" data-a="code" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      </div>
      <div class="card">
        <div class="secTitle">Result</div>
        <div class="results">${PR.map(r => `<button class="btn ${r.cls} ${ui.res === r.k ? 'on' : ''}" data-a="res" data-v="${r.k}">${r.label}</button>`).join('')}</div>
        <div class="row" style="margin-top:8px;justify-content:space-between">
          <div class="hint">${hint}</div>
          <button class="btn sm ghost" data-a="more">More…</button>
        </div>
      </div>`;
  }

  const right = `
    <div class="card">
      <div class="countBox">
        <div class="cnt"><span class="b">${b}</span>-<span class="s">${s}</span></div>
        <div class="bs"><span class="ball">B ${balls}</span><span class="strk">S ${strikes}</span></div>
        <div class="pcLine ell">${esc(pitcherName(g, g.pitcherId))}${g.scout ? ` (${esc(g.scout.team)})` : ''} · ${pc} pitches today</div>
      </div>
      <div class="todayCnt ell">${tallyStr ? `At ${b}-${s} today: ${tallyStr}` : `No pitches at ${b}-${s} yet today`}</div>
    </div>
    <div class="card"><div class="seq" data-keep="seq">${seq}</div></div>
    ${controls}`;

  return `<section class="chart" style="--n:${g.order.length}">
    <div class="lineup">${lineup}</div>
    <div class="colL">${left}</div>
    <div class="colR" data-keep="right">${right}</div>
  </section>`;
}

function renderInPlay() {
  const f = ui.flow;
  const ab = game.atBats.find(a => a.id === f.abId);
  const code = ab ? lastCode(ab) : '';
  if (f.stage === 'field') {
    return `<div class="card">
      <div class="flowTitle">Ball in play on ${esc(code)}</div>
      <p class="muted" style="margin:0 0 10px">Tap the field where the ball went.</p>
      <div class="row">
        <button class="btn" data-a="noLocation">No location</button>
        <button class="btn danger" data-a="cancelInPlay">Cancel</button>
      </div>
    </div>`;
  }
  return `<div class="card">
      <div class="flowTitle">Ball in play on ${esc(code)}</div>
      <div class="secTitle">Contact</div>
      <div class="contacts">${CONTACTS.map(c => `<button class="btn ${f.contact === c.k ? 'on' : ''}" data-a="contact" data-v="${c.k}" style="color:${f.contact === c.k ? 'inherit' : c.color}">${c.k === 'BU' ? 'Bunt' : c.k}</button>`).join('')}</div>
    </div>
    <div class="card">
      <div class="secTitle">Result</div>
      <div class="ipr">${IPR.map(r => `<button class="btn" data-a="ipr" data-v="${r.k}" ${f.contact ? '' : 'style="opacity:.55"'}>${r.k === 'OUT' ? 'Out' : r.k}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px;justify-content:space-between">
        <div class="hint">${f.spray ? 'Location set.' : '<b>No location</b> — tap the field to add one.'}</div>
        <button class="btn sm danger" data-a="cancelInPlay">Cancel</button>
      </div>
    </div>`;
}

/* ---------------- games / backup / export ---------------- */
function exportScopes() {
  const list = [];
  if (game) list.push(['game', `This game (${game.scout ? 'scouted ' + scoutTitle(game) : 'vs ' + game.opponent}, ${fmtDate(game.date)})`]);
  if (game) list.push(['opp:' + norm(game.opponent), `All games vs ${game.opponent}`]);
  list.push(['all', `Every game (${index.length})`]);
  const seen = new Set(game ? [norm(game.opponent)] : []);
  for (const s of sortGames(index)) { const k = norm(s.opponent); if (!seen.has(k)) { seen.add(k); list.push(['opp:' + k, `All games vs ${s.opponent}`]); } }
  return list;
}
function gamesForExport(scope) {
  if (scope === 'game' && game) {
    const o = scoutOther(game);
    if (o) return { games: [game, o], label: `Scouted ${scoutTitle(game)} ${game.date}`, slug: `${game.date}-scouted-${norm(scoutTitle(game))}` };
    return { games: [game], label: `vs ${game.opponent} ${game.date}`, slug: `${game.date}-${norm(game.opponent)}` };
  }
  if (scope.startsWith('opp:')) {
    const k = scope.slice(4);
    const gs = allGames().filter(g => norm(g.opponent) === k);
    const name = gs[0] ? gs[0].opponent : k;
    return { games: gs, label: `All games vs ${name}`, slug: `vs-${k}` };
  }
  return { games: allGames(), label: 'Every game', slug: 'all-games' };
}
function renderGames() {
  const sorted = sortGames(index);
  const ids = new Set(index.map(x => x.id));
  const isCur = s => game && (game.id === s.id || (s.scout && game.id === s.scout.other));
  const rows = sorted.filter(s => !(s.scout && s.scout.side === 'home' && ids.has(s.scout.other))).map(s => {
    const o = s.scout ? index.find(x => x.id === s.scout.other) : null;
    const abs = s.abs + (o ? o.abs : 0), pitches = s.pitches + (o ? o.pitches : 0);
    return `<div class="gameRow ${isCur(s) ? 'cur' : ''}">
      <div class="info">
        <div class="o ell">${s.scout ? `<span class="scoutBadge">SCOUTED</span> ${esc(scoutTitle(s))}` : 'vs ' + esc(s.opponent)}</div>
        <div class="muted small">${esc(fmtDate(s.date))} · ${abs} at-bats · ${pitches} pitches${s.endedAt ? ' · final' : ''}${loadGame(s.id) ? '' : ' · <span class="backupDot">damaged, can\'t open — restore it from a backup</span>'}</div>
      </div>
      ${isCur(s) ? `<button class="btn sm" data-a="endGame">${game.endedAt ? 'Reopen' : 'Mark final'}</button>` : !loadGame(s.id) ? '' : `<button class="btn sm" data-a="openGame" data-id="${s.id}">Open</button>`}
      <button class="btn sm danger" data-a="deleteGame" data-id="${s.id}">Delete</button>
    </div>`;
  }).join('');
  const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  const scopes = exportScopes();
  if (!scopes.some(([k]) => k === ui.exportScope)) ui.exportScope = scopes[0] ? scopes[0][0] : 'all';
  setTimeout(updatePersistStatus, 0);
  return `<div class="page" data-keep="games">
    <div class="card">
      <h2>Backup</h2>
      <div class="row small"><span class="muted">Last backup: <b>${esc(fmtWhen(settings.lastBackupAt))}</b>${needsBackup() ? ' · <span class="backupDot">changes since then</span>' : ''}</span></div>
      <div class="row"><button class="btn primary" data-a="backup">Back up now</button><button class="btn" data-a="restore">Restore from file</button></div>
      <p class="muted small" style="margin:0">Back up: in the share sheet tap <b>Drive</b> (or <b>Save to Files → Google Drive</b>). Restore adds or updates games, rosters and notes from a backup file and never deletes anything; use it to copy everything onto a second iPad.</p>
    </div>
    <div class="card">
      <h2>Team rosters</h2>
      <div class="row"><button class="btn primary" data-a="rosterPasteNew">📋 Paste roster</button><button class="btn" data-a="rosterNew">⬇ Load from MaxPreps (how-to)</button></div>
      ${Object.values(rosters).sort((a, b) => (settings.ourTeam === norm(b.team)) - (settings.ourTeam === norm(a.team)) || a.team.localeCompare(b.team)).map(r => `<div class="gameRow"><div class="info"><div class="o ell">${esc(r.team)}${settings.ourTeam === norm(r.team) ? ' <span class="tag">our team</span>' : ''}</div><div class="muted small">${r.players.length} players · updated ${esc(fmtWhen(r.updatedAt))}</div></div><button class="btn sm" data-a="rosterOpen" data-t="${esc(r.team)}">Edit</button></div>`).join('') || '<div class="muted small">No rosters yet. Load each opponent from MaxPreps at home; mark your own roster as <b>our team</b> for one-tap pitcher choices.</div>'}
    </div>
    <div class="card">
      <h2>Saved games</h2>
      ${rows || '<div class="muted" style="padding:10px 0">No games yet.</div>'}
    </div>
    <div class="card">
      <h2>Reports & spreadsheet</h2>
      <div class="row">
        <select class="inp" style="max-width:380px" data-change="exportScope">${scopes.map(([k, l]) => `<option value="${esc(k)}" ${k === ui.exportScope ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <button class="btn primary" data-a="exportXlsx">Export spreadsheet</button>
      </div>
      <p class="muted small" style="margin:0">One file for Google Sheets / Excel: games, pitchers, pitch mix by count, results by pitch, hitters, hitter vs each pitch, every at-bat and every pitch. For a printable report, open the team in <b>Scout opponents</b> or the pitcher in <b>Our pitchers</b>.</p>
    </div>
    <details class="card settingsBox" ${updateAvailable ? 'open' : ''}>
      <summary><h2>Settings & help</h2></summary>
      <div class="grid2">
        <div class="card">
          <h2>Pitch buttons</h2>
          <p class="muted small" style="margin:0">Comma-separated, in the order you want them. “?” (unknown) is always added.</p>
          <input class="inp" id="codesInput" value="${esc(settings.codes.join(', '))}" />
          <div class="row"><button class="btn" data-a="saveCodes">Save pitch buttons</button><button class="btn ghost" data-a="resetCodes">Reset</button></div>
        </div>
        <div class="card">
          <h2>Display & device</h2>
          <div class="row"><button class="btn ${settings.sun ? 'on' : ''}" data-a="toggleSun">☀︎ Sunlight mode ${settings.sun ? 'on' : 'off'}</button></div>
          <div class="muted small">Running as: <b>${standalone ? 'Home Screen app ✓' : 'Safari tab — add to Home Screen for offline use'}</b><br><span id="offlineStatus"></span><br><span id="persistStatus"></span><br>${storageLineHTML()}<br>Version <b>${VERSION}</b>${updateAvailable ? ` · <span class="backupDot">version ${esc(updateAvailable)} is available</span>` : ''}</div>
          <div class="row"><button class="btn sm" data-a="checkUpdate">Check for update</button><button class="btn sm ${updateAvailable ? 'primary' : ''}" data-a="updateApp">Update app now</button></div>
        </div>
        <div class="card">
          <h2>Game-day checklist</h2>
          <div class="checklist">
            <div><b>Before</b><ul>
              <li>Open the app from the <b>Home Screen icon</b>, not Safari.</li>
              <li>At home: <b>Copy roster</b> bookmark on MaxPreps → <b>Paste roster</b>.</li>
              <li><b>New game</b> → opponent → tap each spot, then the player → <b>Pos</b>.</li></ul></div>
            <div><b>During</b><ul>
              <li>Tap <b>pitch + result</b> for every pitch. Wrong tap? <b>Undo</b>.</li>
              <li>Pitching change: tap <b>P:</b> in the top bar. Sub: <b>More… → Substitution</b>.</li>
              <li>Coach asks something? <b>Hitter</b>, <b>Pitcher</b> or <b>Team</b> above the field.</li>
              <li>Game plans and season numbers: <b>Home → Scout opponents</b> or <b>Our pitchers</b>.</li></ul></div>
            <div><b>After</b><ul>
              <li><b>Home → Mark final &amp; back up</b>, then tap <b>Drive</b> in the share sheet.</li></ul></div>
            <div><b>Rules</b><ul>
              <li>Chart each game on <b>one iPad only</b>. Others get it with <b>Restore</b>.</li>
              <li>Never delete the Home Screen app without a fresh backup.</li></ul></div>
          </div>
        </div>
      </div>
    </details>
    ${installTipHTML()}
  </div>`;
}
function storageLineHTML() {
  const used = storageBytes(), p = pct(used, STORAGE_LIMIT);
  const mb = (used / 1048576).toFixed(1);
  return p >= 70
    ? `<span class="backupDot">Storage: ${mb} MB of about 5 MB (${p}%). Back up, then delete old seasons' games.</span>`
    : `Storage: ${mb} MB of about 5 MB (${p}%)`;
}
// True once this copy of the app (this exact version) is fully saved on the iPad for use with no internet.
async function offlineReady() {
  try {
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller || !window.caches) return false;
    if (!await caches.has('dugout-spray-v' + VERSION)) return false;
    const c = await caches.open('dugout-spray-v' + VERSION);   // sw.js CACHE is kept equal to this
    return (await c.keys()).length >= APP_FILES.length;
  } catch (e) { return false; }
}
// Same list as ASSETS in sw.js. If iOS cut the background save short, the app fills in its own
// offline copy — only when the website has this same version, so files are never mixed.
const APP_FILES = ['./', './index.html', './app.css', './core.js', './xlsx.js', './views.js', './app.js', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
async function ensureOfflineCopy() {
  try {
    if (!window.caches || await offlineReady()) return;
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return;   // the service worker does the first save
    const c = await caches.open('dugout-spray-v' + VERSION);
    await c.addAll(APP_FILES.map(u => new Request(u, { cache: 'reload' })));
    if (await offlineReady() && settings.offlineReadyFor !== VERSION) {
      settings.offlineReadyFor = VERSION; saveSettings();
      toast('Saved on this iPad: the app now opens with no internet ✓');
    }
    updateOfflineStatus();
  } catch (e) { /* try again next time the app opens with internet */ }
}
function updateOfflineStatus() {
  const el = document.getElementById('offlineStatus');
  const hm = document.getElementById('homeOffline');
  if (!el && !hm) return;
  offlineReady().then(ok => {
    if (hm) hm.innerHTML = ok ? '<span class="ok">✓ Ready offline</span>' : '<span class="backupDot">Not saved for offline yet</span>';
    if (el) el.innerHTML = ok ? 'Offline: <b>ready — opens with no internet ✓</b>'
      : '<span class="backupDot">Offline: not ready yet. Keep the app open with internet for about 30 seconds.</span>';
  });
}
function updatePersistStatus() {
  updateOfflineStatus();
  const el = document.getElementById('persistStatus');
  if (!el || !navigator.storage || !navigator.storage.persisted) return;
  navigator.storage.persisted().then(p => {
    el.innerHTML = p ? 'Storage: <b>protected from automatic clearing ✓</b>' : 'Storage: not yet protected (back up regularly)';
  }).catch(() => {});
}

// Share a file (iPad share sheet → Drive / Save to Files); falls back to a download.
async function shareFile(blob, name, type) {
  let file = null, shareFailed = false;
  try { file = new File([blob], name, { type }); } catch (e) { /* older Safari */ }
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; shareFailed = true; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return shareFailed ? 'unsure' : 'downloaded';
}
function slugify(s) { return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

async function backup() {
  const stamp = Math.max(Date.now(), ...index.map(s => s.updatedAt || 0));   // changes made while the share sheet is open still need a backup
  const data = { app: 'dugout-spray', v: 2, exportedAt: new Date().toISOString(), settings: { codes: settings.codes, ourTeam: settings.ourTeam || '' }, notes, notesT, rosters, teamInfo, games: allGames() };
  const d = new Date();
  const name = `dugout-spray-backup-${todayISO()}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.json`;
  const res = await shareFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), name, 'application/json');
  if (res === 'cancelled') { toast('Backup cancelled — nothing saved'); return; }
  if (res === 'unsure') { toast('Sharing did not work. Look for the file in Downloads, or tap Back up again.'); return; }
  settings.lastBackupAt = stamp;
  saveSettings();
  toast('Backup file created');
  render();
}
async function exportXlsx(scope) {
  const { games, label, slug } = gamesForExport(scope);
  if (!games.length) { toast('No games in that selection'); return; }
  const blob = buildWorkbook(games, label);
  const res = await shareFile(blob, `dugout-spray-${slugify(slug)}.xlsx`, XLSX_MIME);
  if (res !== 'cancelled') toast('Spreadsheet created');
}
function restoreFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try { data = JSON.parse(reader.result); } catch (e) { toast('That file is not a Dugout Spray backup'); return; }
    if (!data || data.app !== 'dugout-spray' || !Array.isArray(data.games)) { toast('That file is not a Dugout Spray backup'); return; }
    let added = 0, updated = 0, skipped = 0, noRoom = 0;
    for (const g of data.games) {
      if (!safeToRestore(g)) { skipped++; continue; }
      const mine = loadGame(g.id);
      if (!mine) { if (saveRaw(g)) added++; else noRoom++; }
      else if ((g.updatedAt || 0) > (mine.updatedAt || 0)) { if (!saveRaw(g)) { noRoom++; continue; } updated++; if (game && (game.id === g.id || (game.scout && game.scout.other === g.id))) undoStack = []; if (game && game.id === g.id) setGame(g); }
    }
    if (data.notes && typeof data.notes === 'object') {
      const bt = (data.notesT && typeof data.notesT === 'object') ? data.notesT : {};
      for (const [k, v] of Object.entries(data.notes)) {
        if (typeof v !== 'string' || !v) continue;
        if (!notes[k] || (bt[k] || 0) > (notesT[k] || 0)) { notes[k] = v; notesT[k] = bt[k] || 0; }
      }
      saveNotes(); markChanged();
    }
    // Pitch buttons: take the backup's list if this iPad still has the default one.
    const bc = data.settings && Array.isArray(data.settings.codes) ? data.settings.codes.filter(c => typeof c === 'string' && c && c !== UNKNOWN) : [];
    if (bc.length && settings.codes.join() === DEFAULT_CODES.join() && bc.join() !== settings.codes.join()) { settings.codes = bc; saveSettings(); }
    // Rosters: take a team's roster from the backup when this iPad has none or an older one.
    let rosterN = 0;
    if (data.rosters && typeof data.rosters === 'object') {
      for (const [k, r] of Object.entries(data.rosters)) {
        if (!r || typeof r.team !== 'string' || !Array.isArray(r.players)) continue;
        const players = r.players.filter(p => p && typeof p.name === 'string' && p.name.trim()).map(p => ({ id: String(p.id || uid('r')), num: String(p.num || ''), name: p.name.trim(), pos: String(p.pos || ''), grade: String(p.grade || ''), bats: String(p.bats || '') }));
        const mine = rosters[norm(r.team)];
        if (!mine || (r.updatedAt || 0) > (mine.updatedAt || 0)) { rosters[norm(r.team)] = { team: r.team, updatedAt: r.updatedAt || Date.now(), players }; rosterN++; }
      }
      if (rosterN) { saveRosters(); rosterSaved(Object.values(rosters).map(r => r.team)); }
    }
    if (data.settings && typeof data.settings.ourTeam === 'string' && data.settings.ourTeam && !settings.ourTeam) { settings.ourTeam = data.settings.ourTeam; saveSettings(); }
    // Team info: pop times are added together (each time is kept once)
    if (data.teamInfo && typeof data.teamInfo === 'object') {
      for (const [k, v] of Object.entries(data.teamInfo)) {
        if (!v || !Array.isArray(v.pops)) continue;
        const mine = teamInfo[k] || (teamInfo[k] = { pops: [] });
        for (const p of v.pops) if (p && p.id && typeof p.name === 'string' && typeof p.t === 'number' && !mine.pops.some(x => x.id === p.id)) mine.pops.push({ id: String(p.id), name: p.name, num: String(p.num || ''), t: p.t, date: String(p.date || ''), at: p.at || 0 });
        mine.pops.sort((a, b) => (a.at || 0) - (b.at || 0));
      }
      saveTeamInfo();
    }
    if (!game && index.length) setGame(loadGame(latestGameId()));
    const half = scoutOther(game);   // a scouted game that was charted further: go to the half being charted
    if (updated && half && (half.updatedAt || 0) > (game.updatedAt || 0)) setGame(half);
    if (noRoom) alert(`${noRoom} game${noRoom > 1 ? 's were' : ' was'} NOT restored: this iPad's storage is full. Keep the backup file. Delete old games in Rosters & data, then restore again.`);
    toast(`Restore ${noRoom ? 'not finished' : 'done'}: ${added} added, ${updated} updated${rosterN ? `, ${rosterN} roster${rosterN > 1 ? 's' : ''}` : ''}${skipped ? `, ${skipped} damaged game${skipped > 1 ? 's' : ''} skipped` : ''}`);
    render();
  };
  reader.readAsText(file);
}
async function saveReport() {
  if (ui.tab === 'card') return saveCard();
  if (ui.tab === 'preport') return savePReport();
  const src = document.querySelector('.tmain');
  if (!src) return;
  let css = '';
  try { css = await (await fetch('app.css')).text(); } catch (e) { /* offline with no cache: plain file */ }
  css = css.replace('@media print {', '@media all {');
  const clone = src.cloneNode(true);
  const live = src.querySelectorAll('textarea');
  clone.querySelectorAll('textarea').forEach((t, i) => {
    const v = live[i] ? live[i].value : '';
    const div = document.createElement('div');
    div.className = 'note'; div.style.whiteSpace = 'pre-wrap'; div.style.minHeight = '0';
    div.textContent = v || '—';
    t.replaceWith(div);
  });
  const h = src.querySelector('h2');
  const title = h ? h.textContent.replace(/\s+/g, ' ').trim() : 'Report';
  const html = `<!doctype html><html lang="en" data-theme="sun"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — Dugout Spray</title><style>${css}\nhtml,body{overflow:auto!important;height:auto!important}</style></head>
<body><div id="app"><main id="main"><div class="teams"><section class="tmain">${clone.innerHTML}</section></div></main></div>
<p style="color:#666;font:12px sans-serif;margin:16px">Dugout Spray report · ${esc(new Date().toLocaleString())}</p></body></html>`;
  const res = await shareFile(new Blob([html], { type: 'text/html' }), `dugout-spray-report-${slugify(title) || 'report'}.html`, 'text/html');
  if (res !== 'cancelled') toast('Report file created');
}

async function saveCard() {
  const card = document.querySelector('.dcard');
  if (!card) return;
  let css = '';
  try { css = await (await fetch('app.css')).text(); } catch (e) { /* offline with no cache: plain file */ }
  const title = `${ui.cardOpp} dugout card`;
  const html = `<!doctype html><html lang="en" data-theme="sun"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — Dugout Spray</title><style>${css}\nhtml,body{overflow:auto!important;height:auto!important;background:#fff}</style></head>
<body><div class="dcWrap">${card.outerHTML}</div></body></html>`;
  const res = await shareFile(new Blob([html], { type: 'text/html' }), `dugout-card-${slugify(ui.cardOpp) || 'team'}.html`, 'text/html');
  if (res !== 'cancelled') toast('Dugout card file created');
}

async function savePReport() {
  const pages = document.querySelectorAll('.prPage');
  if (!pages.length) return;
  let css = '';
  try { css = await (await fetch('app.css')).text(); } catch (e) { /* offline with no cache: plain file */ }
  const g = loadGame(ui.prep.gameId);
  const title = `${ui.prep.name} pitcher report ${g ? g.date + ' vs ' + g.opponent : ''}`.trim();
  const html = `<!doctype html><html lang="en" data-theme="sun"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — Dugout Spray</title><style>${css}\nhtml,body{overflow:auto!important;height:auto!important;background:#fff}</style></head>
<body><div class="prWrap">${[...pages].map(p => { const c = p.cloneNode(true); c.querySelectorAll('.noprint').forEach(x => x.remove()); return c.outerHTML; }).join('')}</div></body></html>`;
  const res = await shareFile(new Blob([html], { type: 'text/html' }), `pitcher-report-${slugify(`${ui.prep.name} ${g ? g.date + ' vs ' + g.opponent : ''}`) || 'pitcher'}.html`, 'text/html');
  if (res !== 'cancelled') toast('Pitcher report file created');
}

/* ---------------- modals ---------------- */
function openModal(html, sticky) {
  // sticky: a stray tap outside the window does nothing (used where typing would be lost)
  const m = $('#modal');
  m.innerHTML = `<div class="backdrop-hit" data-a="${sticky ? 'noop' : 'closeModal'}" style="position:absolute;inset:0"></div>${html}`;
  m.hidden = false;
  const panel = m.querySelector('.panel');
  if (panel) { panel.style.position = 'relative'; panel.dataset.a = 'noop'; }
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; ui.setup = null; }

/* ---------------- lineup builder (New game / Edit lineup) ----------------
   Left: the batting order. Right: the team's roster. Tap a spot, then tap a player (or drag a player
   onto a spot); tap Pos to pick the position; tap R/L/S to change how he bats. */
// A lineup being entered for a new game is kept on the iPad after every change, in case the app closes before Start game.
// It is only a copy: if there's no room for it, nothing else is affected and no warning is shown.
const DRAFT_SIDE = ['opponent', 'pitcher', 'rows'];
const namedRows = side => side ? side.rows.filter(r => r.name.trim()).length : 0;
function saveDraft() {
  const st = ui.setup;
  if (!st || st.mode === 'edit') return;
  const pick = s => Object.fromEntries(DRAFT_SIDE.map(k => [k, s[k]]));
  const some = s => !!s && !!(s.opponent.trim() || s.pitcher.trim() || namedRows(s));
  if (!some(st) && !some(st.other)) { clearDraft(); return; }
  const d = Object.assign({ mode: st.mode, date: st.date, day: st.day, side: st.side }, pick(st), st.other ? { other: pick(st.other) } : {});
  try { localStorage.setItem(K.draft, JSON.stringify(d)); } catch (e) { clearDraft(); }   // no room: better none than an older one
}
function clearDraft() { try { localStorage.removeItem(K.draft); } catch (e) { /* ignore */ } }
function getDraft() {
  const d = lsGet(K.draft, null), str = x => typeof x === 'string' ? x : '';
  const side = s => s && Array.isArray(s.rows) && s.rows.length && s.rows.length <= 12 && s.rows.every(r => r && typeof r === 'object') ? {
    opponent: str(s.opponent), pitcher: str(s.pitcher), sel: null, posFor: null, filter: '',
    rows: s.rows.map(r => ({ hid: null, name: str(r.name), num: str(r.num), pos: str(r.pos), bats: ['R', 'L', 'S'].includes(r.bats) ? r.bats : 'R' }))
  } : null;
  const a = side(d), b = d && d.mode === 'scout' ? side(d.other) : null;
  if (!a || !['new', 'scout'].includes(d.mode) || (d.mode === 'scout' && !b)) return null;
  // the date was left on the day it was typed: a lineup entered the night before is for today
  const moved = !str(d.date) || d.date === d.day;
  const st = Object.assign({ mode: d.mode, date: moved ? todayISO() : d.date, day: moved ? todayISO() : str(d.day) }, a);
  if (b) Object.assign(st, { side: d.side === 'home' ? 'home' : 'away', other: b });
  return st;
}
function draftText(st) {
  const n = namedRows(st) + namedRows(st.other), of = st.rows.length + (st.other ? st.other.rows.length : 0);
  const [a, h] = st.side === 'home' ? [st.other, st] : [st, st.other];
  return { title: st.other ? `${a.opponent.trim() || 'Away team'} @ ${h.opponent.trim() || 'Home team'}` : st.opponent.trim() ? 'vs ' + st.opponent.trim() : 'New game', sub: `${n} of ${of} hitters entered` };
}
function draftCardHTML() {
  const st = getDraft();
  if (!st) return '';
  const t = draftText(st);
  return `<section class="hDraft"><div class="tx"><div class="k">UNFINISHED LINEUP</div><b class="ell">${esc(t.title)}</b><span>${t.sub}</span></div>
    <button class="btn" data-a="draftDrop">Throw it away</button><button class="btn primary" data-a="draftGo">Continue lineup</button></section>`;
}
// New game or Scout a game while another lineup is unfinished: ask first, so it can't be replaced by accident.
function newSetup(mode) {
  const st = getDraft();
  if (!st) { openSetup(mode); return; }
  const t = draftText(st);
  holdSpot();   // the second tap of a double tap must not land on a button in this window
  openModal(`<div class="panel narrow">
    <div class="ph"><h2>You have an unfinished lineup</h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
    <div class="pb list">
      <div><b>${esc(t.title)}</b><div class="muted small">${t.sub}</div></div>
      <button class="btn primary" data-a="draftGo">Continue lineup</button>
      <button class="btn" data-a="draftOver" data-v="${mode}">Throw it away and start over</button>
    </div>
  </div>`);
}

const EMPTY_ROW = () => ({ hid: null, name: '', num: '', pos: '', bats: 'R' });
const FIELD_POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const PICK_POS = [...FIELD_POS, 'DH', 'EH'];

function openSetup(mode) {
  if (mode === 'edit' && game) {
    ui.setup = {
      mode, opponent: game.opponent, date: game.date, pitcher: '', sel: null, posFor: null, filter: '',
      rows: game.order.map(id => { const h = hitter(game, id); return { hid: id, was: id, name: isPlaceholder(h.name) ? '' : h.name, num: h.num || '', pos: h.pos || '', bats: h.bats || 'R' }; })
    };
    // Today's game follows the roster. A finished or older game keeps the numbers worn then, except one changed while this window is open.
    if (game.date === todayISO() && !game.endedAt) syncRowNums();
    else ui.setup.seen = rosterNums(game.opponent);
  } else if (mode === 'scout') {
    // Scout a game: two lineups. The side being edited lives in the usual fields; the other waits in st.other.
    const side = () => ({ opponent: '', rows: Array.from({ length: 9 }, EMPTY_ROW), sel: 0, posFor: null, filter: '', pitcher: '' });
    ui.setup = Object.assign({ mode: 'scout', date: todayISO(), day: todayISO(), side: 'away' }, side(), { other: side() });
  } else {
    ui.setup = { mode: 'new', opponent: '', date: todayISO(), day: todayISO(), pitcher: '', sel: 0, posFor: null, filter: '', rows: Array.from({ length: 9 }, EMPTY_ROW) };
  }
  renderSetup();
}
const SIDE_KEYS = ['opponent', 'rows', 'sel', 'posFor', 'filter', 'pitcher'];
function swapSide(st) {
  const cur = {};
  SIDE_KEYS.forEach(k => { cur[k] = st[k]; st[k] = st.other[k]; });
  st.other = cur;
  st.side = st.side === 'away' ? 'home' : 'away';
  st.clearFilter = true;
}
// Pitchers we know for another team: their roster's pitchers, pitchers seen when we scouted them, and P in their lineups.
function teamPitcherNames(team) {
  const k = norm(team);
  if (!k) return [];
  const out = [];
  const r = getRoster(team);
  if (r) r.players.filter(p => /\b(P|RHP|LHP)\b/i.test(p.pos || '')).forEach(p => out.push(p.name));
  for (const g of sortGames(allGames())) {
    if (g.scout && norm(g.scout.team) === k) g.pitchers.forEach(p => out.push(p.name));
    if (norm(g.opponent) === k) Object.values(g.hitters).filter(h => h.pos === 'P').forEach(h => out.push(h.name));
  }
  const seen = new Set();
  return out.filter(n => n && !/^pitcher \d+$/i.test(n) && !seen.has(norm(n)) && seen.add(norm(n))).slice(0, 12);
}
function readSetup() {
  const st = ui.setup;
  if (!st) return;
  const m = $('#modal');
  const v = id => { const el = m.querySelector('#' + id); return el ? el.value : null; };
  const o = v('suOpp'); if (o !== null) st.opponent = o;
  const d = v('suDate'); if (d !== null) st.date = d;
  const p = v('suPitcher'); if (p !== null) st.pitcher = p;
  const ot = v('suOther'); if (ot !== null && st.other) st.other.opponent = ot;
}
// Saved spelling of a team (from its roster or earlier games), so "central " and "Central" stay one team.
function teamSpelling(name) {
  const k = norm(name);
  if (!k) return String(name || '').trim();
  if (rosters[k]) return rosters[k].team;
  const s = index.find(x => norm(x.opponent) === k);
  return s ? s.opponent : String(name).trim();
}
// The team's roster plus anyone charted against them who isn't on it yet.
function teamPlayers(team) {
  if (!String(team || '').trim()) return [];
  const known = knownRoster(team);
  const r = getRoster(team);
  const list = r ? r.players.map(p => Object.assign({}, p, { src: 'roster' })) : [];
  for (const p of list) {
    const k = known.find(x => norm(x.name) === norm(p.name));
    if (k) { p.lastPos = k.pos; if (!p.bats) p.bats = k.bats; if (!p.num) p.num = k.num; }
  }
  for (const k of known) if (!list.some(p => norm(p.name) === norm(k.name))) list.push({ id: '', num: k.num, name: k.name, pos: '', grade: '', bats: k.bats, lastPos: k.pos, src: 'games' });
  const n = v => (v === '' || v == null ? 999 : Number(v));
  return list.sort((a, b) => n(a.num) - n(b.num) || a.name.localeCompare(b.name));
}
function defaultPos(p) {
  if (p.lastPos) return p.lastPos;
  const t = String(p.pos || '').split(/\s*,\s*/).filter(Boolean);
  return t.length === 1 && FIELD_POS.includes(t[0]) ? t[0] : '';
}
function ourPitcherNames() {
  const out = [];
  const r = settings.ourTeam && rosters[settings.ourTeam];
  if (r) { const ps = r.players.filter(p => /\b(P|RHP|LHP)\b/i.test(p.pos || '')); (ps.length ? ps : r.players).forEach(p => out.push(p.name)); }
  for (const g of sortGames(ourGames())) for (const p of g.pitchers) out.push(p.name);
  const seen = new Set();
  return out.filter(n => n && !/^pitcher \d+$/i.test(n) && !seen.has(norm(n)) && seen.add(norm(n))).slice(0, 16);
}
function teamChoices() {
  const m = new Map();
  for (const s of sortGames(index)) if (s.opponent && !m.has(norm(s.opponent))) m.set(norm(s.opponent), s.opponent);
  for (const [k, r] of Object.entries(rosters)) if (!m.has(k)) m.set(k, r.team);
  if (settings.ourTeam) m.delete(settings.ourTeam);
  return [...m.values()].slice(0, 18);
}
function renderSetup() {
  const st = ui.setup;
  if (!st) return;
  const m = $('#modal');
  const keep = {};
  if (!m.hidden) m.querySelectorAll('[data-keepscroll]').forEach(el => { keep[el.dataset.keepscroll] = el.scrollTop; });
  const f = m.querySelector('#rFilter');
  if (st.clearFilter) { st.filter = ''; st.clearFilter = false; } else if (f) st.filter = f.value;
  const opp = st.opponent.trim();
  const scout = st.mode === 'scout';
  const players = teamPlayers(opp);
  st.list = players;
  const slotOf = new Map();
  st.rows.forEach((r, i) => { if (r.name) slotOf.set(norm(r.name), i); });
  const usedPos = new Set(st.rows.map(r => r.pos).filter(Boolean));
  const slots = st.rows.map((r, i) => {
    const sub = st.mode === 'edit' && r.name && r.was && r.was !== r.hid && !isPlaceholder(hitter(game, r.was).name);
    const grid = st.posFor === i ? `<div class="posGrid">${PICK_POS.map(p => `<button class="btn sm ${r.pos === p ? 'on' : ''} ${usedPos.has(p) && r.pos !== p && FIELD_POS.includes(p) ? 'used' : ''}" data-a="setPos" data-i="${i}" data-v="${p}">${p}</button>`).join('')}<button class="btn sm ghost" data-a="setPos" data-i="${i}" data-v="">None</button><button class="btn sm primary" data-a="posDone">Done</button></div>` : '';
    return `<div class="bslot ${i === st.sel ? 'sel' : ''} ${r.name ? '' : 'empty'}" data-slot="${i}">
        <span class="grip" data-drag="slot" data-i="${i}" aria-label="Drag to move">≡</span>
        <span class="bn">${i + 1}</span>
        <button class="bpl" data-a="selSlot" data-i="${i}">${r.name ? `<b class="bnum">${r.num ? '#' + esc(r.num) : ''}</b><span class="ell">${esc(r.name)}</span>${sub ? '<span class="subTag">SUB</span>' : ''}` : `<span class="muted">${i === st.sel ? (opp ? 'Tap a player →' : scout ? 'Enter the team first' : 'Pick the opponent first') : 'Empty'}</span>`}</button>
        <button class="btn sm bpos ${r.pos ? '' : 'need'}" data-a="posPick" data-i="${i}">${esc(r.pos || 'Pos')}</button>
        <button class="btn sm bbat" data-a="batCycle" data-i="${i}" title="Bats (tap to change)">${esc(r.bats || 'R')}</button>
        ${r.name ? `<button class="btn sm ghost bx" data-a="slotClear" data-i="${i}" aria-label="Take out of the lineup">✕</button>` : '<span></span>'}
      </div>${grid}`;
  }).join('');
  const plist = players.map((p, k) => {
    const s = slotOf.get(norm(p.name));
    return `<button class="rp ${s != null ? 'in' : ''}" data-a="pickPlayer" data-k="${k}" data-drag="player" data-search="${esc(norm((p.num || '') + ' ' + p.name))}">
      <b class="rn">${p.num ? '#' + esc(p.num) : ''}</b><span class="ell">${esc(p.name)}</span>
      <span class="rtag">${esc([p.pos || p.lastPos, p.grade].filter(Boolean).join(' · '))}</span>${s != null ? `<span class="inTag">${s + 1}</span>` : ''}</button>`;
  }).join('');
  const teams = teamChoices();
  const pitchers = st.mode === 'new' ? ourPitcherNames() : scout ? teamPitcherNames(opp) : [];
  const awayName = scout ? (st.side === 'away' ? st.opponent : st.other.opponent) : '';
  const homeName = scout ? (st.side === 'home' ? st.opponent : st.other.opponent) : '';
  const teamBox = (side, label, val) => `<div><label class="f">${label}</label><input class="inp" id="${st.side === side ? 'suOpp' : 'suOther'}" list="oppList" value="${esc(val)}" placeholder="${label}" autocapitalize="words" autocomplete="off" data-change="${st.side === side ? 'setupOpp' : 'setupOther'}" enterkeyhint="done" /></div>`;
  const rosterHead = opp ? (getRoster(opp) ? `${esc(getRoster(opp).team)} roster (${players.length})` : players.length ? `${esc(opp)} — from earlier games (${players.length})` : `${esc(opp)} roster`) : 'Roster';
  openModal(`<div class="panel wide">
    <div class="ph"><h2>${st.mode === 'edit' ? `Edit lineup / subs${game && game.scout ? ' — ' + esc(game.opponent) : ''}` : scout ? 'Scout a game <span class="scoutBadge">SCOUTING</span>' : 'New game'}</h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
    <div class="pb" data-keepscroll="pb">
      ${scout ? `<div class="suTop">
        ${teamBox('away', 'Away team', awayName)}
        <div><label class="f">Date</label><input class="inp" id="suDate" type="date" value="${esc(st.date)}" /></div>
        ${teamBox('home', 'Home team', homeName)}
      </div>
      <div class="suSides"><button class="${st.side === 'away' ? 'on' : ''}" data-a="suSide" data-v="away"><span class="ell">${esc(awayName || 'Away team')} lineup (away)</span></button><button class="${st.side === 'home' ? 'on' : ''}" data-a="suSide" data-v="home"><span class="ell">${esc(homeName || 'Home team')} lineup (home)</span></button></div>
      <p class="muted small" style="margin:0">Set both lineups. Scouted games go on each team's scouting page and never count toward Our pitchers.</p>
      <div class="suPitch"><label class="f">${esc(opp || 'This team')}'s starting pitcher</label><input class="inp" id="suPitcher" list="pList" value="${esc(st.pitcher)}" placeholder="Optional — or mark P in the lineup" autocapitalize="words" autocomplete="off" /></div>` : `<div class="suTop">
        <div><label class="f">${game && game.scout && st.mode === 'edit' ? 'Batting team' : 'Opponent'}</label><input class="inp" id="suOpp" list="oppList" value="${esc(st.opponent)}" placeholder="Opponent" autocapitalize="words" autocomplete="off" data-change="setupOpp" enterkeyhint="done" /></div>
        <div><label class="f">Date</label><input class="inp" id="suDate" type="date" value="${esc(st.date)}" /></div>
        ${st.mode === 'new' ? `<div><label class="f">Our starting pitcher</label><input class="inp" id="suPitcher" list="pList" value="${esc(st.pitcher)}" placeholder="Pitcher name" autocapitalize="words" autocomplete="off" /></div>` : ''}
      </div>`}
      <datalist id="oppList">${teams.map(o => `<option value="${esc(o)}">`).join('')}</datalist>
      <datalist id="pList">${pitchers.map(o => `<option value="${esc(o)}">`).join('')}</datalist>
      ${(st.mode === 'new' || scout) && !opp && teams.length ? `<div class="chips"><span class="muted small">${scout ? 'Team:' : 'Opponent:'}</span>${teams.filter(t => !scout || norm(t) !== norm(st.other.opponent)).map(t => `<button class="btn sm" data-a="pickTeam" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      ${(st.mode === 'new' || scout) && pitchers.length ? `<div class="chips"><span class="muted small">${scout ? esc(opp) + ' pitcher:' : 'Our pitcher:'}</span>${pitchers.map(n => `<button class="btn sm ${norm(st.pitcher) === norm(n) ? 'on' : ''}" data-a="pickPitcher" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
      <div class="lb">
        <div class="lcol">
          <div class="row" style="justify-content:space-between">
            <div class="secTitle" style="margin:0">Batting order</div>
            <div class="row">
              ${st.mode !== 'edit' ? `<button class="btn sm" data-a="copyLineup">Last lineup</button>` : ''}
              <button class="btn sm" data-a="slotMinus" ${st.rows.length <= 1 ? 'disabled' : ''} aria-label="Remove a spot">−</button>
              <button class="btn sm" data-a="slotPlus" ${st.rows.length >= 12 ? 'disabled' : ''} aria-label="Add a spot">+</button>
            </div>
          </div>
          <div class="blist">${slots}</div>
          <p class="muted small" style="margin:0">${st.mode === 'edit' ? 'Substitution: tap the spot, then tap the new player. The sub gets his own at-bats; drag ≡ to change the order.' : 'Tap a spot, then a player (or drag a player onto a spot). Drag ≡ to move a spot.'}</p>
        </div>
        <div class="rcol">
          <div class="row" style="justify-content:space-between">
            <div class="secTitle ell" style="margin:0">${rosterHead}</div>
            <div class="row">
              <button class="btn sm" data-a="rosterImport">⬇ MaxPreps</button>
              <button class="btn sm" data-a="rosterEdit">Edit roster</button>
            </div>
          </div>
          ${players.length > 8 ? `<input class="inp" id="rFilter" data-filter="#rList" placeholder="Find name or #" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(st.filter || '')}" />` : ''}
          <div id="rList" class="rlist" data-keepscroll="r">${plist || `<div class="muted small" style="padding:10px">${opp ? `No roster for ${esc(opp)} yet. Tap <b>⬇ MaxPreps</b> at home to load it, or add players below.` : 'Pick or type the opponent to see their roster.'}</div>`}<div class="qEmpty muted small" hidden style="padding:10px">No match.</div></div>
          <div class="addP">
            <input class="inp" id="apNum" placeholder="#" inputmode="numeric" autocomplete="off" enterkeyhint="next" />
            <input class="inp" id="apName" placeholder="Add a player" autocapitalize="words" autocomplete="off" autocorrect="off" enterkeyhint="done" />
            <button class="btn sm primary" data-a="addPlayer">Add</button>
          </div>
        </div>
      </div>
    </div>
    <div class="pf"><button class="btn ghost" data-a="closeModal">Cancel</button><button class="btn primary" data-a="saveSetup">${st.mode === 'edit' ? 'Save lineup' : scout ? 'Start scouting' : 'Start game'}</button></div>
  </div>`, true);
  m.querySelector('.panel').dataset.a = 'noop';
  m.querySelectorAll('[data-keepscroll]').forEach(el => { if (keep[el.dataset.keepscroll]) el.scrollTop = keep[el.dataset.keepscroll]; });
  const nf = m.querySelector('#rFilter');
  if (nf && st.filter) nf.dispatchEvent(new Event('input', { bubbles: true }));
  if (st.focus) { const el = m.querySelector(st.focus); st.focus = null; if (el) el.focus(); }
  saveDraft();
}
function nextEmpty(rows, from) {
  for (let k = 0; k < rows.length; k++) { const i = (from + k) % rows.length; if (!rows[i].name) return i; }
  return -1;
}
function placePlayer(p, i) {
  const st = ui.setup;
  if (!st || !p) return;
  readSetup();
  const rows = st.rows;
  if (i == null || i < 0 || i >= rows.length) i = nextEmpty(rows, 0);
  if (i < 0) { toast('The lineup is full. Tap a spot first to replace that player.'); return; }
  const j = rows.findIndex(r => r.name && norm(r.name) === norm(p.name));
  if (j === i) { st.sel = null; renderSetup(); return; }
  if (j >= 0) {
    const gap = [i, j].some(k => rows[k].hid !== rows[k].was);   // someone was taken out of one of these spots: its count stays with the spot
    [rows[i], rows[j]] = [rows[j], rows[i]];   // already batting: the two spots trade places
    if (gap) [rows[i].was, rows[j].was] = [rows[j].was, rows[i].was];
  } else {
    const old = rows[i];
    const row = { hid: null, name: p.name, num: p.num || '', pos: old.name ? old.pos : (old.pos || defaultPos(p)), bats: p.bats || 'R' };
    if (st.mode === 'edit') {
      const back = game && Object.values(game.hitters).find(x => norm(x.name) === norm(p.name) && !rows.some(r => r.hid === x.id));
      if (back) { row.hid = back.id; if (st.seen && back.num && !p.typed) row.num = back.num; }   // re-entry keeps his record (and, in an older game, the number he wore)
      else if (old.hid && !old.name) row.hid = old.hid;               // naming a "Hitter 3" placeholder
      row.was = old.was;   // who had this spot when the window opened: his count goes to whoever ends up here
    }
    rows[i] = row;
  }
  const ne = nextEmpty(rows, i);
  st.sel = ne >= 0 ? ne : null;
  st.posFor = null;
  st.clearFilter = true;
  renderSetup();
}
function moveSlot(from, to) {
  const st = ui.setup;
  if (!st || from === to || from < 0 || to < 0) return;
  readSetup();
  const [r] = st.rows.splice(from, 1);
  st.rows.splice(to, 0, r);
  st.sel = null; st.posFor = null;
  renderSetup();
}
// Everyone we've charted on this team, newest game first (used to fix names read off a card).
function knownRoster(opp) {
  const seen = new Map();
  for (const g of sortGames(teamGames(opp))) for (const id of Object.keys(g.hitters)) {
    const h = g.hitters[id];
    if (isPlaceholder(h.name) || seen.has(norm(h.name))) continue;
    seen.set(norm(h.name), { name: h.name, num: h.num || '', bats: h.bats || 'R', pos: h.pos || '' });
  }
  return [...seen.values()];
}
function previousLineup(opp) {
  if (!opp) return null;
  const games = sortGames(allGames().filter(g => norm(g.opponent) === norm(opp) && (!game || g.id !== game.id || ui.setup.mode === 'new')));
  return games[0] || null;
}
// The lineup's players for the roster. A player already on the roster keeps the number it has there:
// the lineup may have come from an older game.
function lineupPlayers(side) {
  const have = (getRoster(side.opponent) || { players: [] }).players;
  return side.rows.filter(r => r.name.trim()).map(r => {
    const name = r.name.trim(), on = have.some(p => norm(p.name) === norm(name));
    return { name, num: on ? '' : (r.num || '').trim(), bats: r.bats };
  });
}
function saveSetup() {
  readSetup();
  const st = ui.setup;
  if (!st) return;
  if (st.mode === 'scout') return saveScoutSetup(st);
  if (!st.opponent.trim()) { toast('Enter the opponent'); return; }
  st.opponent = teamSpelling(st.opponent);
  if (st.mode === 'edit' && game.scout && norm(st.opponent) === norm(game.scout.team)) { toast('Pick two different teams'); return; }
  const upNow = st.mode === 'edit' ? curBid(game) : null;
  const spotCut = !!upNow && !st.rows.some(r => r.hid === upNow || r.was === upNow);   // the spot that is up was taken off the end
  if (spotCut && ui.flow) { toast('Finish or cancel the ball in play before removing this spot'); return; }
  if (st.mode === 'new') clearDraft();   // before saving: the game needs the room more
  // Everyone in the lineup goes on the team's roster.
  const named = lineupPlayers(st);
  if (named.length) mergeRoster(st.opponent, named);
  if (st.mode === 'new') {
    const g = newGameObj({ opponent: st.opponent, date: st.date, pitcherName: st.pitcher, rows: st.rows });
    setGame(g);
    saveGame(g);
    closeModal();
    ui.tab = 'chart';
    ui.teams.osel = null;
    toast(`Game started vs ${g.opponent}`);
    requestPersist();
    render();
    return;
  }
  mutate('Lineup edit', g => {
    g.opponent = st.opponent.trim();
    const o = scoutOther(g);
    g.date = st.date || g.date;
    if (o && (norm(o.scout.team) !== norm(g.opponent) || o.date !== g.date)) { o.scout.team = g.opponent; o.date = g.date; saveGame(o); }
    const order = [];
    st.rows.forEach((r, i) => {
      const name = r.name.trim() || `Hitter ${i + 1}`;
      if (r.hid && g.hitters[r.hid]) {
        Object.assign(g.hitters[r.hid], { name, num: (r.num || '').trim(), bats: r.bats, pos: (r.pos || '').trim().toUpperCase() });
        order.push(r.hid);
      } else {
        const id = uid('h');
        g.hitters[id] = { id, name, num: (r.num || '').trim(), bats: r.bats, pos: (r.pos || '').trim().toUpperCase() };
        order.push(id);
      }
    });
    // A hitter who left the lineup mid at-bat: whoever has his spot takes over the count (the pitches stay on the record).
    st.rows.forEach((r, i) => {
      if (!r.was || order.includes(r.was)) return;
      const open = openAB(g, r.was), own = openAB(g, order[i]);
      if (own ? (!open || r.was !== curBid(g)) : order[i] === curBid(g)) return;   // the hitter who is up keeps his own count, even 0-0
      if (own) Object.assign(own, { end: { type: 'NR' }, endT: Date.now() });   // an old unfinished count of his can't stand in for the live one
      if (open) { open.batterId = order[i]; open.subFor = r.was; }
    });
    const cur = curBid(g), cutAB = spotCut ? openAB(g, cur) : null;
    if (cutAB) Object.assign(cutAB, { end: { type: 'NR' }, endT: Date.now() });
    g.order = order;
    // still his turn: the same hitter, or whoever took his spot, wherever that spot was moved to
    let ci = order.indexOf(cur);
    if (ci < 0) ci = st.rows.findIndex(r => r.was === cur);
    g.curSlot = ci >= 0 ? ci : g.curSlot < order.length ? g.curSlot : 0;   // the last spot is gone: back to the top of the order
  });
  closeModal();
  render();
  toast(spotCut ? `Lineup saved. That spot was removed. Up: ${hitter(game, curBid(game)).name}` : 'Lineup saved');
}

// Scout a game: two linked games, one per batting team. Away bats first.
function saveScoutSetup(st) {
  const A = st.side === 'away' ? st : st.other, H = st.side === 'away' ? st.other : st;
  if (!A.opponent.trim() || !H.opponent.trim()) { toast('Enter both teams'); return; }
  A.opponent = teamSpelling(A.opponent); H.opponent = teamSpelling(H.opponent);
  if (norm(A.opponent) === norm(H.opponent)) { toast('Pick two different teams'); return; }
  clearDraft();
  for (const side of [A, H]) {
    const named = lineupPlayers(side);
    if (named.length) mergeRoster(side.opponent, named);
  }
  // a team's starter: typed in, or whoever is at P in its lineup
  const starter = side => (side.pitcher || '').trim() || ((side.rows.find(r => r.pos === 'P' && r.name.trim()) || {}).name || '');
  const ga = newGameObj({ opponent: A.opponent, date: st.date, pitcherName: starter(H), rows: A.rows });
  const gh = newGameObj({ opponent: H.opponent, date: st.date, pitcherName: starter(A), rows: H.rows });
  const sid = uid('s');
  ga.scout = { id: sid, side: 'away', team: H.opponent, other: gh.id };
  gh.scout = { id: sid, side: 'home', team: A.opponent, other: ga.id };
  saveGame(gh);
  setGame(ga);
  saveGame(ga);
  closeModal();
  ui.tab = 'chart';
  ui.leftView = 'spray';
  ui.teams.osel = null;
  toast(`Scouting ${A.opponent} @ ${H.opponent} · Top 1st, ${A.opponent} batting`);
  requestPersist();
  render();
}

/* ---------------- team rosters ---------------- */
// The "Copy roster" Safari bookmark. Readable source: roster-bookmark.src.js. It runs only on maxpreps.com,
// reads the roster table on the page and copies it; nothing is sent anywhere.
const ROSTER_BOOKMARK = "javascript:(function(){var t=document.querySelector('table');if(!/maxpreps\\.com$/.test(location.hostname)||!t){alert('Open a team\u2019s Roster page on maxpreps.com, then tap this bookmark again.');return;}var hs=[].map.call(t.querySelectorAll('th'),function(h){return h.innerText.trim().toLowerCase();});function col(re,d){for(var i=0;i<hs.length;i++){if(re.test(hs[i]))return i;}return d;}var cN=col(/^(\\x23|no\\.?|num)/,0),cP=col(/player|name|athlete/,1),cG=col(/grade|yr|class/,2),cX=col(/pos/,3);function txt(c){return c?c.innerText.trim():'';}var ps=[];[].forEach.call(t.querySelectorAll('tr'),function(r){var c=r.querySelectorAll('td');if(c.length<2)return;var cell=c[cP],a=cell&&cell.querySelector('a');var n=((a?a.innerText:txt(cell)).split('\\n').map(function(x){return x.trim();}).filter(Boolean)[0])||'';if(!n||/claimed profile/i.test(n))return;var pos=txt(c[cX]),g=txt(c[cG]);ps.push({num:txt(c[cN]).replace(/[^0-9]/g,''),name:n,grade:g==='-'?'':g,pos:pos==='-'?'':pos});});if(!ps.length){alert('No players found on this page. Open the team\u2019s Roster tab on MaxPreps.');return;}var m=document.title.match(/^(.*?)\\s+(?:(?:Varsity|JV|Junior Varsity|Freshman)\\s+)?(?:Baseball|Softball)/i);var team=m?m[1].trim():'';var s=JSON.stringify({ds:'roster',v:1,team:team,players:ps});var o=document.getElementById('dsRosterBox');if(o)o.remove();var d=document.createElement('div');d.id='dsRosterBox';d.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font:16px -apple-system,Helvetica,sans-serif';var b=document.createElement('div');b.style.cssText='background:white;color:black;border-radius:16px;padding:20px;width:88vw;max-width:380px;text-align:center;box-sizing:border-box;display:flex;flex-direction:column';var h=document.createElement('div');h.style.cssText='font-size:19px;font-weight:700;margin-bottom:6px';h.textContent=(team||'This team')+': '+ps.length+' players';var p=document.createElement('div');p.style.cssText='color:dimgray;font-size:14px;margin-bottom:14px';p.textContent=ps.slice(0,4).map(function(x){return (x.num?x.num+' ':'')+x.name;}).join(', ')+(ps.length>4?', \u2026':'');var k=document.createElement('button');k.style.cssText='font-size:18px;font-weight:700;padding:14px;border-radius:12px;border:0;background:rgb(21,128,61);color:white;align-self:stretch';k.textContent='Copy roster';var q=document.createElement('div');q.style.cssText='color:dimgray;font-size:13px;margin-top:10px';q.textContent='Then open Dugout Spray \u2192 Paste roster.';var x=document.createElement('button');x.style.cssText='background:none;border:0;color:gray;font-size:15px;margin-top:10px;padding:8px';x.textContent='Close';function done(){k.textContent='Copied \u2713 Now open Dugout Spray';k.style.background='rgb(51,51,51)';}function fb(){var ta=document.createElement('textarea');ta.value=s;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.appendChild(ta);ta.focus();ta.setSelectionRange(0,s.length);var ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();if(ok)done();else alert('Could not copy. Try again.');}k.onclick=function(){if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(s).then(done,fb);}else fb();};x.onclick=function(){d.remove();};d.onclick=function(e){if(e.target===d)d.remove();};d.dataset.roster=s;b.appendChild(h);b.appendChild(p);b.appendChild(k);b.appendChild(q);b.appendChild(x);d.appendChild(b);document.body.appendChild(d);})();";
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back below */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(ta); ta.focus(); ta.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  ta.remove();
  return ok;
}
// Read pasted roster text: the bookmark's copy, a MaxPreps page copied by hand, or a typed list.
function readRosterText() {
  const R = ui.rost;
  const clip = parseRosterClip(R.text);
  R.clipNote = '';
  R.fromClip = !!clip;
  if (clip) {
    if (!R.team.trim()) R.team = clip.team;
    else if (clip.team && norm(clip.team) !== norm(R.team)) R.clipNote = `This roster was copied from the MaxPreps page for <b>${esc(clip.team)}</b>. Check that it's the right team.`;
    R.preview = clip.players;
  } else R.preview = parseRosterText(R.text);
  if (!R.preview.length) { R.preview = null; toast('No players found. On MaxPreps tap the Copy roster bookmark, then Paste roster here.'); return; }
  renderRoster();
}
function openRoster(team, view, back) {
  const r = getRoster(team);
  ui.rost = {
    team: r ? r.team : String(team || '').trim(), orig: r ? r.team : '', view: view || 'edit', back: !!back,
    rows: r ? r.players.map(p => Object.assign({}, p)) : [], text: '', preview: null,
    ours: !!r && settings.ourTeam === norm(r.team)
  };
  if (ui.rost.view === 'edit' && !ui.rost.rows.length) for (let i = 0; i < 3; i++) ui.rost.rows.push({ id: uid('r'), num: '', name: '', pos: '', grade: '', bats: '' });
  renderRoster();
}
function readRoster() {
  const R = ui.rost, m = $('#modal');
  if (!R) return;
  const t = m.querySelector('#rsTeam'); if (t) R.team = t.value;
  const o = m.querySelector('#rsOurs'); if (o) R.ours = o.checked;
  const tx = m.querySelector('#riText'); if (tx) R.text = tx.value;
  m.querySelectorAll('.rsRow[data-i]').forEach(row => {
    const p = R.rows[Number(row.dataset.i)];
    if (!p) return;
    p.num = row.querySelector('[data-f=num]').value.trim();
    p.name = row.querySelector('[data-f=name]').value.trim();
    p.pos = row.querySelector('[data-f=pos]').value.trim().toUpperCase();
    p.bats = row.querySelector('[data-f=bats]').value;
  });
}
function renderRoster() {
  const R = ui.rost;
  if (R.view === 'import') {
    const cur = getRoster(R.team);
    const pv = R.preview;
    let pvHtml = '';
    if (pv) {
      const isNew = p => !cur || !cur.players.some(x => norm(x.name) === norm(p.name));
      const nNew = pv.filter(isNew).length;
      pvHtml = `<div class="scanNote">Found <b>${pv.length} player${pv.length === 1 ? '' : 's'}</b>${cur ? ` · ${nNew} new, ${pv.length - nNew} already on the roster (number and position updated)` : ''}.</div>
        <div class="rsPrev">${pv.map(p => `<div><b class="rn">${p.num ? '#' + esc(p.num) : ''}</b><span class="ell">${esc(p.name)}</span><span class="rtag">${esc([p.pos, p.grade].filter(Boolean).join(' · '))}</span>${isNew(p) && cur ? '<span class="subTag">NEW</span>' : ''}</div>`).join('')}</div>`;
    }
    openModal(`<div class="panel">
      <div class="ph"><h2>Load roster from MaxPreps</h2><button class="btn sm ghost" data-a="rosterBack">Back</button></div>
      <div class="pb">
        <div><label class="f">Team</label><input class="inp" id="rsTeam" value="${esc(R.team)}" placeholder="Filled in from MaxPreps" autocapitalize="words" autocomplete="off" /></div>
        ${pv ? '' : `<div class="pasteBox">
          <button class="btn primary big" data-a="rosterPaste">📋 Paste roster</button>
          <div class="muted small">At home, on the team's <b>Roster</b> page on maxpreps.com, tap your <b>Copy roster</b> bookmark, then come back and tap <b>Paste roster</b>.</div>
        </div>
        <details class="howTo" ${settings.bookmarkSet ? '' : 'open'}>
          <summary><b>One-time setup:</b> add the Copy roster bookmark to Safari</summary>
          <ol class="scanSteps">
            <li>Tap <button class="btn sm" data-a="copyBookmark">Copy bookmark code</button></li>
            <li>In <b>Safari</b>, open any page (maxpreps.com is fine). Tap <b>Share</b> (□↑) → <b>Add Bookmark</b>. Name it <b>Copy roster</b>, choose <b>Favorites</b>, tap <b>Save</b>.</li>
            <li>Tap the <b>Bookmarks</b> button (📖) → <b>Favorites</b> → <b>Edit</b> → tap <b>Copy roster</b>. Tap the address line, clear it (ⓧ), press and hold → <b>Paste</b>. Tap <b>Done</b>.</li>
            <li>To use it: open a team's <b>Roster</b> on maxpreps.com, tap the address bar, and tap <b>Copy roster</b> under Favorites (or open it from 📖). Tap <b>Copy roster</b> in the box that appears.</li>
          </ol>
          <button class="btn sm ghost" data-a="bookmarkDone">${settings.bookmarkSet ? 'Done ✓' : 'I’ve set it up — hide these steps'}</button>
        </details>`}
        <details class="howTo" ${(pv || R.text) && !R.fromClip ? 'open' : ''}>
          <summary>Or paste a roster you copied by hand / type a list</summary>
          <p class="muted small" style="margin:6px 0">Select the player list on MaxPreps (or the whole page), <b>Copy</b>, press and hold in the box, <b>Paste</b>, then <b>Read roster</b>. Or type one player per line: <i>12 John Smith SS</i>.</p>
          <textarea class="note" id="riText" style="min-height:${pv ? 70 : 140}px" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="12 John Smith SS
7 Luis Ortega CF">${esc(R.text)}</textarea>
        </details>
        ${R.clipNote ? `<div class="scanNote">${R.clipNote}</div>` : ''}
        ${pvHtml}
      </div>
      <div class="pf"><button class="btn ghost" data-a="rosterBack">Back</button><button class="btn" data-a="rosterRead">Read roster</button>${pv && pv.length ? `<button class="btn primary" data-a="rosterImportSave">Save ${pv.length} player${pv.length === 1 ? '' : 's'}</button>` : ''}</div>
    </div>`, true);
    return;
  }
  const rows = R.rows.map((p, i) => `<div class="rsRow" data-i="${i}">
      <input class="inp" data-f="num" placeholder="#" value="${esc(p.num)}" inputmode="numeric" autocomplete="off" />
      <input class="inp" data-f="name" placeholder="Name" value="${esc(p.name)}" autocapitalize="words" autocomplete="off" autocorrect="off" />
      <input class="inp" data-f="pos" placeholder="Pos" value="${esc(p.pos)}" autocapitalize="characters" autocomplete="off" />
      <select class="inp" data-f="bats">${[['', 'Bats'], ['R', 'R'], ['L', 'L'], ['S', 'S']].map(([v, l]) => `<option value="${v}" ${p.bats === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn sm ghost" data-a="rosterDelRow" data-i="${i}" aria-label="Remove player">✕</button>
    </div>`).join('');
  openModal(`<div class="panel">
    <div class="ph"><h2>Roster</h2><button class="btn sm ghost" data-a="rosterBack">${R.back ? 'Back' : 'Close'}</button></div>
    <div class="pb">
      <div><label class="f">Team</label><input class="inp" id="rsTeam" value="${esc(R.team)}" placeholder="Team name" autocapitalize="words" autocomplete="off" /></div>
      <label class="row small"><input type="checkbox" id="rsOurs" ${R.ours ? 'checked' : ''} style="width:22px;height:22px" /> This is <b>our team</b> (its pitchers show up as one-tap choices for our pitcher)</label>
      <div class="row"><button class="btn sm" data-a="rosterToImport">⬇ Load from MaxPreps</button><button class="btn sm" data-a="rosterAddRow">+ Add player</button></div>
      <div class="rsRow rsHead muted small"><span>#</span><span>Name</span><span>Pos</span><span>Bats</span><span></span></div>
      <div class="list">${rows || '<div class="muted small">No players yet.</div>'}</div>
    </div>
    <div class="pf">${R.orig ? '<button class="btn danger" data-a="rosterDelete" style="margin-right:auto">Delete roster</button>' : ''}<button class="btn ghost" data-a="rosterBack">Cancel</button><button class="btn primary" data-a="rosterSave">Save roster</button></div>
  </div>`, true);
}
// A number changed on the roster while the lineup window is open: show it in the batting order too,
// or saving the lineup would put the old number back.
function syncRowNums() {
  const st = ui.setup;
  for (const side of [st, st && st.other]) {
    if (!side || !side.opponent || !getRoster(side.opponent)) continue;
    const list = getRoster(side.opponent).players, seen = side.seen;
    for (const r of side.rows) {
      const p = r.name.trim() && list.find(x => norm(x.name) === norm(r.name));
      if (!p || !p.num) continue;
      if (seen && (seen.team !== norm(side.opponent) || !seen.nums.has(norm(p.name)) || seen.nums.get(norm(p.name)) === p.num)) continue;   // older game: not changed just now
      r.num = p.num;
    }
    if (seen) side.seen = rosterNums(side.opponent);
  }
}
function rosterNums(team) {
  return { team: norm(team), nums: new Map((getRoster(team) || { players: [] }).players.map(p => [norm(p.name), p.num])) };
}
function rosterDone(team) {
  const R = ui.rost;
  ui.rost = null;
  if (R && R.back && ui.setup) {
    if (team && (!ui.setup.opponent.trim() || norm(ui.setup.opponent) === norm(R.orig) || norm(ui.setup.opponent) === norm(team))) ui.setup.opponent = team;
    syncRowNums();
    renderSetup();
  } else { closeModal(); render(); }
}
function saveRosterEdits() {
  readRoster();
  const R = ui.rost;
  const team = R.team.trim();
  if (!team) { toast('Enter the team name'); return; }
  const players = R.rows.filter(p => p.name).map(p => ({ id: p.id || uid('r'), num: p.num, name: p.name, pos: p.pos, grade: p.grade || '', bats: p.bats || '' }));
  const twin = players.find((p, i) => players.some((x, j) => j < i && norm(x.name) === norm(p.name)));
  if (twin) { toast(`Two players are named ${twin.name}. Add the number to one name, like “${twin.name} ${twin.num || '22'}”.`); return; }
  // renamed players: update the open lineup builder too
  const before = getRoster(R.orig || team);
  if (before && ui.setup) for (const r of ui.setup.rows) {
    const o = r.name && before.players.find(x => norm(x.name) === norm(r.name));
    const p = o && players.find(x => x.id === o.id);
    if (p) { r.name = p.name; if (p.num && p.num !== o.num) r.num = p.num; }
  }
  if (R.orig && norm(R.orig) !== norm(team)) { delete rosters[norm(R.orig)]; if (settings.ourTeam === norm(R.orig)) settings.ourTeam = ''; }
  putRoster(teamSpelling(team) === team ? team : team, players);
  if (R.ours) settings.ourTeam = norm(team);
  else if (settings.ourTeam === norm(team)) settings.ourTeam = '';
  saveSettings();
  const live = rosterSaved([team, R.orig]);
  toast(`Roster saved: ${team}, ${players.length} players${live ? ' · today’s game updated' : ''}`);
  rosterDone(team);
}

function openPitcher() {
  const g = game;
  const all = g.scout ? teamPitcherNames(g.scout.team) : [...new Set(ourGames().flatMap(x => x.pitchers.map(p => p.name)))];
  const suggest = g.scout ? teamPitcherNames(g.scout.team) : ourPitcherNames();
  const list = g.pitchers.map(p => {
    const n = g.atBats.reduce((c, ab) => c + ab.pitches.filter(x => x.pid === p.id).length, 0);
    return `<button class="btn ${p.id === g.pitcherId ? 'on' : ''}" data-a="setPitcher" data-id="${p.id}"><span>${esc(p.name)}</span><span class="muted">${n} pitches</span></button>`;
  }).join('');
  openModal(`<div class="panel narrow">
    <div class="ph"><h2>${g.scout ? `${esc(g.scout.team)} pitcher` : 'Our pitcher'}</h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
    <div class="pb">
      <div class="list">${list}</div>
      ${(() => { const have = new Set(g.pitchers.map(p => norm(p.name))); const ch = suggest.filter(n => !have.has(norm(n))); return ch.length ? `<div class="chips">${ch.map(n => `<button class="btn sm" data-a="pitcherChip" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''; })()}
      <div><label class="f">New pitcher</label>
        <div class="row" style="flex-wrap:nowrap"><input class="inp" id="newPitcher" list="pList2" placeholder="Name" autocapitalize="words" autocomplete="off" />
        <button class="btn primary" data-a="addPitcher">Bring in</button></div>
        <datalist id="pList2">${all.map(o => `<option value="${esc(o)}">`).join('')}</datalist>
      </div>
    </div>
  </div>`);
}
function openMore() {
  openModal(`<div class="panel narrow">
    <div class="ph"><h2>More</h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
    <div class="pb list">
      <button class="btn" data-a="endNR">Inning ended during this at-bat (caught stealing, pickoff…)</button>
      <button class="btn" data-a="endCI">Catcher's interference</button>
      <button class="btn" data-a="editGame">Substitution / fix the lineup</button>
    </div>
  </div>`);
}
function openNotes() {
  const g = game, h = hitter(g, curBid(g));
  const k = hitterNoteKey(g.opponent, h.name);
  openModal(`<div class="panel narrow">
    <div class="ph"><h2>${esc(h.name)} — notes</h2><button class="btn sm ghost" data-a="closeModal">Done</button></div>
    <div class="pb">
      <p class="muted small" style="margin:0">Saved for every game vs ${esc(g.opponent)}.</p>
      <textarea class="note" data-note="${esc(k)}" style="min-height:160px" placeholder="Hunts first-pitch fastball, will bunt, steals on 1st move…">${esc(notes[k] || '')}</textarea>
    </div>
  </div>`);
}
function openABDetail(id) {
  const g = game;
  const ab = g.atBats.find(a => a.id === id);
  if (!ab) return;
  const h = hitter(g, ab.batterId);
  const lines = ab.pitches.map((p, i) => `<div><b style="width:24px">${i + 1}.</b><span style="width:40px">${p.b}-${p.s}</span><b style="width:60px">${esc(p.code)}</b><span>${PR_LABEL[p.r]}</span><span class="muted" style="margin-left:auto">${esc(pitcherName(g, p.pid))}</span></div>`).join('');
  openModal(`<div class="panel narrow">
    <div class="ph"><h2>${esc(h.name)} · ${inningLabel(ab.inning)}</h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
    <div class="pb">
      <div><b>${esc(endLabel(ab))}</b></div>
      <div class="pitchList">${lines || '<div class="muted">No pitches.</div>'}</div>
    </div>
    <div class="pf"><button class="btn danger" data-a="deleteAB" data-id="${ab.id}">Delete this at-bat</button></div>
  </div>`);
}

/* ---------------- actions ---------------- */
function newAB(g) {
  const bid = curBid(g);
  let ab = openAB(g, bid);
  if (!ab) { ab = { id: uid('ab'), batterId: bid, inning: g.inning, pitches: [], end: null, t: Date.now() }; g.atBats.push(ab); }
  return ab;
}
// The inning is over without the hitter finishing (caught stealing, pickoff): next inning, or the other team when scouting.
function endInningOf(g) {
  const ab = openAB(g, curBid(g));
  if (ab) { finishAB(g, ab, { type: 'NR' }); return; }
  g.inning++; g.outs = 0;
  if (g.scout) ui.halfDone = true;
  else toast(`${inningLabel(g.inning)} inning — ${hitter(g, curBid(g)).name} leads off`);
}
// runner: a runner made the last out. With two outs already it is the third, so it goes on the pitcher's innings.
function endInning(runner) {
  ui.code = ui.res = null;
  mutate('Inning ended', g => { if (runner && g.outs === 2) addRunnerOut(g); endInningOf(g); });
}
function addRunnerOut(g) { (g.runnerOuts = g.runnerOuts || []).push({ pid: g.pitcherId, inning: g.inning, t: Date.now() }); }
// The outs were set by hand (n lower), or the inning was reopened at 0 outs: those runner outs are no longer in the count (off),
// so taking one back later must not remove another out.
function runnerOutsOff(g, n) {
  for (const o of (g.runnerOuts || []).filter(o => o.inning === g.inning && !o.off).slice(-n)) o.off = true;
}
const lastRunnerOut = g => { const o = (g.runnerOuts || []).filter(o => o.inning === g.inning).pop(); return o && (o.off || g.outs > 0) ? o : null; };
function openOuts() {
  const g = game;
  openModal(`<div class="panel narrow">
    <div class="ph"><h2>Outs: ${g.outs}</h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
    <div class="pb list">
      <button class="btn primary outBtn" data-a="runnerOut"><span>Runner out${g.outs === 2 ? ' (ends the inning)' : ''}<small>Caught stealing, pickoff, out on the bases</small></span></button>
      <div class="muted small">Counts toward ${esc(pitcherName(g, g.pitcherId))}’s innings.</div>
      ${lastRunnerOut(g) ? '<button class="btn" data-a="runnerBack">Take back the last runner out</button>' : ''}
      <div class="secTitle">Just fix the number of outs</div>
      <div class="outFix">${[0, 1, 2].map(n => `<button class="btn ${g.outs === n ? 'on' : ''}" data-a="setOuts" data-v="${n}">${n}</button>`).join('')}</div>
      <button class="btn" data-a="outsEnd">End the inning</button>
      <div class="muted small">These don’t change the pitcher’s innings.${lastRunnerOut(g) ? ' If Runner out was a mistake, use Take back.' : ''}</div>
    </div>
  </div>`);
}
const actions = {
  noop() {},
  tab(d) { holdSpot(); ui.tab = d.v; render(); },
  closeModal() {
    const st = ui.setup;
    if (st && st.mode !== 'edit') {
      const n = namedRows(st) + namedRows(st.other);
      if (n && !confirm(`Throw this lineup away? ${n} player${n === 1 ? '' : 's'} entered.\n\nOK throws it away. Cancel keeps you here.`)) return;
      clearDraft();
    }
    closeModal(); render();
  },
  draftGo() { const st = getDraft(); if (!st) { render(); return; } holdSpot(); ui.setup = st; st.sel = nextEmpty(st.rows, 0); if (st.sel < 0) st.sel = null; syncRowNums(); renderSetup(); },
  draftDrop() { const st = getDraft(); if (st && !confirm(`Throw away the unfinished lineup (${draftText(st).title}, ${draftText(st).sub})?`)) return; clearDraft(); render(); },
  draftOver(d) {
    const st = getDraft();
    if (st && !confirm(`Throw away the unfinished lineup (${draftText(st).title}, ${draftText(st).sub})?`)) return;
    holdSpot(); clearDraft(); openSetup(d.v); },
  undo() { closeModal(); undo(); },
  code(d) { tapCode(d.v); },
  res(d) { tapResult(d.v); },
  slot(d) {
    if (ui.flow) { toast('Finish or cancel the ball in play first'); return; }
    const i = Number(d.i);
    if (i === game.curSlot) return;
    ui.code = ui.res = null;
    mutate('Change hitter', g => { g.curSlot = i; });
  },
  inning(d) {
    if (ui.flow) { toast('Finish or cancel the ball in play first'); return; }
    const dir = Number(d.d), h = hitter(game, curBid(game)), ab = openAB(game, curBid(game));
    if (dir > 0 && ab && ab.pitches.length) {
      // the hitter starts over next inning, so his unfinished count can't carry forward
      if (confirm(`${h.name} is still up (${countAfter(ab).join('-')}). End the inning during this at-bat?\n\n${h.name} will lead off the next inning with a new count.`)) endInning();
      return;
    }
    if (game.scout) { switchHalf(dir); return; }
    if (game.inning + dir < 1) return;
    mutate('Inning change', g => { g.inning += dir; g.outs = 0; });
  },
  outs() {
    if (ui.flow) { toast('Finish or cancel the ball in play first'); return; }
    holdSpot();
    openOuts();
  },
  runnerOut() {
    holdSpot(); closeModal();
    if (game.outs >= 2) { endInning(true); return; }
    mutate('Runner out', g => { addRunnerOut(g); g.outs++; });
    toast(`Runner out · ${game.outs} out${game.outs === 1 ? '' : 's'}`);
  },
  runnerBack() {
    holdSpot(); closeModal();
    if (!lastRunnerOut(game)) return;
    mutate('Take back runner out', g => { const o = lastRunnerOut(g); g.runnerOuts.splice(g.runnerOuts.indexOf(o), 1); if (!o.off) g.outs--; });
    toast(`Runner out taken back · ${game.outs} out${game.outs === 1 ? '' : 's'}`);
  },
  setOuts(d) {
    holdSpot(); closeModal();
    const n = Number(d.v);
    if (n !== game.outs) mutate('Outs change', g => { if (n < g.outs) runnerOutsOff(g, g.outs - n); g.outs = n; });
  },
  outsEnd() { holdSpot(); closeModal(); ui.code = ui.res = null; actions.inning({ d: '1' }); },
  togglePast() { ui.showPast = !ui.showPast; render(); },
  leftView(d) { ui.leftView = d.v; render(); },
  noLocation() { if (ui.flow) { ui.flow.stage = 'contact'; ui.flow.spray = null; render(); } },
  contact(d) { if (ui.flow) { ui.flow.contact = d.v; if (ui.flow.stage === 'field') ui.flow.stage = 'contact'; render(); } },
  ipr(d) { finishInPlay(d.v); },
  cancelInPlay() {
    const f = ui.flow;
    if (!f) return;
    ui.flow = null;
    mutate('Ball in play', g => {
      const ab = g.atBats.find(a => a.id === f.abId);
      if (!ab) return;
      const last = ab.pitches[ab.pitches.length - 1];
      if (last && last.r === 'X') ab.pitches.pop();
      if (!ab.pitches.length && !ab.end) g.atBats = g.atBats.filter(a => a.id !== ab.id);
    });
    toast('Ball in play removed — re-log that pitch');
  },
  more() { openMore(); },
  endNR() { holdSpot(); closeModal(); endInning(true); },
  endCI() { closeModal(); ui.code = ui.res = null; mutate("Catcher's interference", g => finishAB(g, newAB(g), { type: 'CI' })); },
  pitcher() { openPitcher(); },
  setPitcher(d) { closeModal(); mutate('Pitcher change', g => { g.pitcherId = d.id; }); toast('Pitching: ' + pitcherName(game, game.pitcherId)); },
  addPitcher() {
    const name = ($('#newPitcher').value || '').trim();
    if (!name) { toast('Type the pitcher’s name'); return; }
    closeModal();
    mutate('New pitcher', g => {
      let p = g.pitchers.find(x => norm(x.name) === norm(name));
      if (!p) { p = { id: uid('p'), name }; g.pitchers.push(p); }
      g.pitcherId = p.id;
    });
    toast('Now pitching: ' + name);
  },
  hitterNotes() { openNotes(); },
  abDetail(d) { openABDetail(d.id); },
  deleteAB(d) {
    if (!confirm('Delete this at-bat and its pitches? (Undo can bring it back.)')) return;
    const done = game.atBats.some(a => a.id === d.id && a.end);
    closeModal();
    mutate('Delete at-bat', g => { g.atBats = g.atBats.filter(a => a.id !== d.id); });
    ui.flow = null; restoreFlow(); render();
    if (done) toast('At-bat deleted. Outs, inning and who’s up did not change: check them.');
  },
  newGame() { newSetup('new'); },
  editGame() { if (game) openSetup('edit'); },
  slotPlus() { readSetup(); const st = ui.setup; if (st.rows.length < 12) { st.rows.push(Object.assign(EMPTY_ROW(), { was: (st.cut || []).pop() })); st.sel = st.rows.length - 1; } renderSetup(); },
  slotMinus() {
    readSetup(); const st = ui.setup;
    if (st.rows.length <= 1) return;
    const last = st.rows[st.rows.length - 1];
    if (last.name && !confirm(`Take ${last.name} out of the last spot?`)) return;
    (st.cut = st.cut || []).push(st.rows.pop().was);   // put back with + : the spot keeps its count
    if (st.sel >= st.rows.length) st.sel = null; renderSetup();
  },
  selSlot(d) { readSetup(); const st = ui.setup, i = Number(d.i); st.sel = st.sel === i ? null : i; st.posFor = null; renderSetup(); },
  pickPlayer(d) { const st = ui.setup; if (!st || !st.list) return; placePlayer(st.list[Number(d.k)], st.sel); },
  posDone() { readSetup(); ui.setup.posFor = null; renderSetup(); },
  posPick(d) { readSetup(); const st = ui.setup, i = Number(d.i); st.posFor = st.posFor === i ? null : i; renderSetup(); },
  setPos(d) {
    readSetup();
    const st = ui.setup, i = Number(d.i), v = d.v, r = st.rows[i];
    // a fielding position can only be held by one player: the other one gets this player's old position
    if (FIELD_POS.includes(v)) st.rows.forEach((x, j) => { if (j !== i && x.pos === v) x.pos = r.pos && FIELD_POS.includes(r.pos) ? r.pos : ''; });
    r.pos = v;
    // move straight on to the next player who still needs a position
    let nx = -1;
    for (let k = 1; k < st.rows.length; k++) { const j = (i + k) % st.rows.length; if (st.rows[j].name && !st.rows[j].pos) { nx = j; break; } }
    st.posFor = nx >= 0 ? nx : null;
    renderSetup();
  },
  batCycle(d) { readSetup(); const r = ui.setup.rows[Number(d.i)]; r.bats = { R: 'L', L: 'S', S: 'R' }[r.bats] || 'R'; renderSetup(); },
  slotClear(d) {
    readSetup(); const st = ui.setup, i = Number(d.i), old = st.rows[i];
    const row = EMPTY_ROW();
    row.pos = old.pos;
    if (st.mode === 'edit') { row.was = old.was; if (old.hid && !old.name) row.hid = old.hid; }
    st.rows[i] = row; st.sel = i; st.posFor = null; renderSetup();
  },
  pickTeam(d) { readSetup(); ui.setup.opponent = d.v; ui.setup.sel = nextEmpty(ui.setup.rows, 0); renderSetup(); },
  pickPitcher(d) { readSetup(); ui.setup.pitcher = d.v; renderSetup(); },
  addPlayer() {
    readSetup();
    const st = ui.setup;
    const num = ($('#apNum').value || '').replace(/[^0-9]/g, '').slice(0, 3);
    let name = titleCaseIfCaps(($('#apName').value || '').trim().replace(/\s+/g, ' '));
    if (!st.opponent.trim()) { toast('Enter the opponent first'); return; }
    if (!name) { toast('Type the player’s name'); $('#apName').focus(); return; }
    st.opponent = teamSpelling(st.opponent);
    const same = teamPlayers(st.opponent).find(p => norm(p.name) === norm(name));
    if (same && num && same.num !== num && confirm(`${same.name} is already on this team${same.num ? ' as #' + same.num : ' with no number'}. Is #${num} a different player?\n\nOK adds “${name} ${num}” as a new player. Cancel keeps one player and makes him #${num}.`)) name = `${name} ${num}`;
    const renum = !!num && (st.sel == null || (!!same && same.num !== num));
    mergeRoster(st.opponent, [{ name, num }]);
    rosterSaved([st.opponent]);
    if (num) { syncRowNums(); for (const r of st.rows) if (norm(r.name) === norm(name)) r.num = num; }
    if (renum && st.rows.some(r => norm(r.name) === norm(name))) {   // already batting: only his number changed
      st.focus = '#apNum'; st.clearFilter = true; renderSetup(); toast(`${name} is #${num}`); return;
    }
    st.focus = '#apNum';
    placePlayer({ name, num, bats: '', typed: !!num }, st.sel);
  },
  rosterImport() { readSetup(); if (!ui.setup.opponent.trim()) { toast('Enter the opponent first'); return; } ui.setup.opponent = teamSpelling(ui.setup.opponent); openRoster(ui.setup.opponent, 'import', true); },
  rosterEdit() { readSetup(); if (!ui.setup.opponent.trim()) { toast('Enter the opponent first'); return; } ui.setup.opponent = teamSpelling(ui.setup.opponent); openRoster(ui.setup.opponent, 'edit', true); },
  rosterOpen(d) { openRoster(d.t, 'edit', false); },
  rosterNew() { openRoster('', 'import', false); },
  rosterBack() {
    const R = ui.rost;
    if (R && R.view === 'import' && R.fromEdit) { readRoster(); R.view = 'edit'; R.preview = null; renderRoster(); return; }
    rosterDone(null);
  },
  rosterToImport() { readRoster(); Object.assign(ui.rost, { view: 'import', fromEdit: true, preview: null, clipNote: '', text: '' }); renderRoster(); },
  rosterRead() { readRoster(); readRosterText(); },
  async rosterPaste() {
    readRoster();
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch (e) { text = ''; }
    if (!text.trim()) { toast('Nothing to paste. Copy the roster on MaxPreps first, or press and hold in the box below → Paste.'); const d = $('#modal').querySelectorAll('details.howTo'); if (d[1]) d[1].open = true; return; }
    ui.rost.text = text;
    readRosterText();
  },
  rosterPasteNew() { openRoster('', 'import', false); actions.rosterPaste(); },
  async copyBookmark() {
    const ok = await copyText(ROSTER_BOOKMARK);
    toast(ok ? 'Bookmark code copied. Now do step 2 in Safari.' : 'Could not copy. Try again.');
  },
  bookmarkDone() { readRoster(); settings.bookmarkSet = !settings.bookmarkSet; saveSettings(); renderRoster(); },
  rosterImportSave() {
    readRoster();
    const R = ui.rost;
    const team = R.team.trim();
    if (!team) { toast('Enter the team name'); return; }
    const names = splitSameNames(R.preview || [], teamSpelling(team));
    const res = mergeRoster(teamSpelling(team), names.players), live = rosterSaved([teamSpelling(team)]);
    if (names.split.length) alert(`Some players share a name, so the number was added to keep their stats apart: ${names.split.join(', ')}.`);
    if (names.renumbered.length) alert(`Number changed: ${names.renumbered.join(', ')}.\n\nIf that is a different player with the same name, tap Edit roster, fix the number, and add the new player with his number in the name.`);
    if (names.unclear.length) alert(`Listed twice without different numbers, so kept as one player: ${names.unclear.join(', ')}.\n\nIf they are two players, tap Edit roster and add the second one with his number in the name.`);
    toast(`Roster saved for ${teamSpelling(team)}: ${res.added} added${res.updated ? `, ${res.updated} updated` : ''}${live ? ' · today’s game updated' : ''}`);
    if (R.fromEdit) { const back = R.back; openRoster(team, 'edit', back); return; }
    if (!R.back) { openRoster(team, 'edit', false); return; }
    rosterDone(teamSpelling(team));
  },
  rosterAddRow() { readRoster(); ui.rost.rows.push({ id: uid('r'), num: '', name: '', pos: '', grade: '', bats: '' }); renderRoster(); const ins = $('#modal').querySelectorAll('.rsRow[data-i] [data-f=num]'); if (ins.length) ins[ins.length - 1].focus(); },
  rosterDelRow(d) { readRoster(); ui.rost.rows.splice(Number(d.i), 1); renderRoster(); },
  rosterSave() { saveRosterEdits(); },
  rosterDelete() {
    const R = ui.rost;
    if (!R || !R.orig) return;
    if (!confirm(`Delete the ${R.orig} roster? Games and stats are not affected.`)) return;
    delete rosters[norm(R.orig)]; saveRosters();
    if (settings.ourTeam === norm(R.orig)) { settings.ourTeam = ''; saveSettings(); }
    toast('Roster deleted');
    rosterDone(null);
  },
  pitcherChip(d) { const el = $('#newPitcher'); if (el) { el.value = d.v; actions.addPitcher(); } },
  copyLineup() {
    readSetup();
    const prev = previousLineup(ui.setup.opponent);
    if (!prev) { toast(ui.setup.opponent ? 'No earlier game vs ' + ui.setup.opponent : 'Enter the opponent first'); return; }
    ui.setup.rows = prev.order.map(id => { const h = hitter(prev, id); return { hid: null, name: isPlaceholder(h.name) ? '' : h.name, num: h.num || '', pos: h.pos || '', bats: h.bats || 'R' }; });
    ui.setup.sel = null;
    syncRowNums();
    renderSetup();
    toast('Copied lineup from ' + fmtDate(prev.date));
  },
  saveSetup() { holdSpot(); saveSetup(); },
  scoutGame() { newSetup('scout'); },
  suSide(d) { readSetup(); const st = ui.setup; if (!st || st.side === d.v) return; swapSide(st); renderSetup(); },
  endGame() {
    mutate(game.endedAt ? 'Reopen game' : 'Mark final', g => {
      g.endedAt = g.endedAt ? null : Date.now();
      const o = scoutOther(g);
      if (o) { o.endedAt = g.endedAt; saveGame(o); }
    });
    if (game.endedAt) backup();   // opens the share sheet right away: pick Drive
  },
  openGame(d) {
    if (ui.flow) { toast('Finish or cancel the ball in play first'); return; }
    holdSpot();
    let g = loadGame(d.id);
    const o = scoutOther(g);
    const half = x => 2 * x.inning + (x.scout.side === 'home' ? 1 : 0);
    if (o && ((o.updatedAt || 0) > (g.updatedAt || 0) || (o.updatedAt === g.updatedAt && half(o) < half(g)))) g = o;   // scouted game: open the half that was being charted
    if (!g) { toast('Could not open that game'); return; }
    setGame(g);
    ui.tab = 'chart';
    render();
    toast(g.scout ? `Opened scouting: ${scoutTitle(g)} (${fmtDate(g.date)})` : `Opened vs ${g.opponent} (${fmtDate(g.date)})`);
  },
  deleteGame(d) {
    const s = index.find(x => x.id === d.id);
    if (!s) return;
    const both = [d.id].concat(s.scout && index.some(x => x.id === s.scout.other) ? [s.scout.other] : []);
    const what = s.scout ? `the scouted game ${scoutTitle(s)}` : `the game vs ${s.opponent}`;
    if (!confirm(`Permanently delete ${what} on ${fmtDate(s.date)}?\n\nThis cannot be undone unless it is in a backup file.`)) return;
    for (const id of both) { lsDel(K.game(id)); cache.delete(id); }
    index = index.filter(x => !both.includes(x.id));
    lsSet(K.index, index);
    retryUnsaved();
    if (game && both.includes(game.id)) { const next = latestGameId(); setGame(next ? loadGame(next) : null); if (!game) lsDel(K.current); }
    ui.teams.osel = ui.teams.psel = null;
    toast('Game deleted');
    render();
  },
  backup() { backup(); },
  restore() { const inp = $('#restoreInput'); inp.value = ''; inp.click(); },
  exportXlsx() { exportXlsx(ui.exportScope); },
  exportTeam(d) { exportXlsx('opp:' + d.k); },
  print() { window.print(); },
  checkUpdate() { checkForUpdate(true); },
  updateApp() { updateApp(); },
  saveReport() { saveReport(); },
  saveCodes() {
    const raw = ($('#codesInput').value || '').split(',').map(s => s.trim().toUpperCase()).filter(s => s && s !== UNKNOWN);
    const codes = [...new Set(raw)];
    if (!codes.length) { toast('Enter at least one pitch'); return; }
    settings.codes = codes; saveSettings(); toast('Pitch buttons saved'); render();
  },
  resetCodes() { settings.codes = DEFAULT_CODES.slice(); saveSettings(); render(); },
  toggleSun() { settings.sun = !settings.sun; saveSettings(); render(); },
  hideInstall() { settings.hideInstall = true; saveSettings(); render(); },
  home() { if (ui.flow) { toast('Finish or cancel the ball in play first'); return; } ui.tab = 'home'; render(); },
  // Scout opponents / Our pitchers pages
  teamSel(d) { if (d.t === 'pitcher') ui.teams.psel = { t: d.t, k: d.k }; else ui.teams.osel = { t: d.t, k: d.k }; ui.teams.tscope = 'all'; render(); const m = document.querySelector('.tmain'); if (m) m.scrollTop = 0; },
  openCard(d) { ui.cardOpp = d.t; ui.tab = 'card'; render(); const w = document.querySelector('.dcWrap'); if (w) w.scrollTop = 0; },
  cardBack() { ui.tab = 'scout'; ui.teams.osel = { t: 'team', k: norm(ui.cardOpp) }; render(); },
  // Pitcher report: opens on the game picked on his page if he pitched in it, else his latest game
  openPReport(d) {
    const gs = pitcherGames(d.k);
    if (!gs.length) return toast('No charted pitches for this pitcher yet');
    const sc = ui.teams.pscope, picked = sc.startsWith('game:') && gs.find(g => g.id === sc.slice(5));
    ui.prep = { pk: d.k, name: d.t, gameId: (picked || gs[0]).id };
    ui.tab = 'preport'; render(); const w = document.querySelector('.prWrap'); if (w) w.scrollTop = 0;
  },
  prHand(d) { ui.prep.hand = d.v; render(); },
  prBack() { ui.tab = 'pitchers'; ui.teams.psel = { t: 'pitcher', k: ui.prep.pk }; render(); },
  openHitter(d) { ui.tab = 'scout'; ui.teams.osel = { t: 'hitter', k: d.k, opp: d.opp }; ui.teams.hscope = 'all'; render(); const m = document.querySelector('.tmain'); if (m) m.scrollTop = 0; },
  teamHand(d) { ui.teams.hand = d.v; render(); },
  popAdd(d) {
    const name = ($('#popName').value || '').trim();
    const t = parseFloat(String($('#popTime').value || '').replace(',', '.'));
    if (!name) { toast('Type the catcher'); return; }
    if (!(t >= 1.4 && t <= 3.5)) { toast('Type the pop time in seconds, like 2.05'); return; }
    const r = getRoster(d.n);
    const pl = r && r.players.find(p => norm(p.name) === norm(name));
    const info = teamInfo[d.t] || (teamInfo[d.t] = { pops: [] });
    info.pops.push({ id: uid('pop'), name: pl ? pl.name : name, num: pl ? (pl.num || '') : '', t: Math.round(t * 100) / 100, date: todayISO(), at: Date.now() });
    saveTeamInfo();
    render();
    const el = $('#popTime'); if (el) el.focus();
    toast(`Pop time ${t.toFixed(2)} saved for ${pl ? pl.name : name}`);
  },
  popDel(d) {
    const info = teamInfo[d.t];
    const p = info && info.pops.find(x => x.id === d.id);
    if (!p) return;
    if (!confirm(`Remove the ${p.t.toFixed(2)} pop time for ${p.name} (${fmtDate(p.date)})?`)) return;
    info.pops = info.pops.filter(x => x.id !== d.id);
    saveTeamInfo();
    render();
  },
  theirPitcher(d) {
    const precs = theirPitcherRecs(d.t).filter(x => x.pkey === d.k);
    if (!precs.length) return;
    openModal(`<div class="panel wide">
      <div class="ph"><h2>${esc(precs[0].pname)} <span class="muted small">${esc(precs[0].g.scout.team)} · scouted</span></h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
      <div class="pb">${theirPitcherDetailHTML(d.t, d.k)}</div>
    </div>`);
  }
};
// <select> changes
const changes = {
  teamPScope(v) { ui.teams.pscope = v; render(); },
  prGame(v) { ui.prep.gameId = v; render(); const w = document.querySelector('.prWrap'); if (w) w.scrollTop = 0; },
  teamTScope(v) { ui.teams.tscope = v; render(); },
  teamHScope(v) { ui.teams.hscope = v; render(); },
  exportScope(v) { ui.exportScope = v; },
  setupOther(v) { if (!ui.setup || !ui.setup.other) return; readSetup(); ui.setup.other.opponent = teamSpelling(v); renderSetup(); },
  setupOpp(v) { if (!ui.setup) return; readSetup(); ui.setup.opponent = teamSpelling(v); if (ui.setup.sel == null) ui.setup.sel = nextEmpty(ui.setup.rows, 0); renderSetup(); }
};

let suppressClick = false;   // set right after a drag so the drop isn't also read as a tap
document.addEventListener('click', e => {
  if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = actions[el.dataset.a];
  if (!fn || el.dataset.a === 'noop') return;
  e.preventDefault();
  if (isDoubleTap(e)) return;
  savedTap = null;   // a different button was tapped, so the next tap here is a new one
  lastTap = e.detail > 0 ? el.getBoundingClientRect() : null;
  try { fn(el.dataset, el, e); } catch (err) { console.error(err); toast('Something went wrong: ' + err.message); }
});
document.addEventListener('change', e => {
  const k = e.target.dataset && e.target.dataset.change;
  if (k && changes[k]) { try { changes[k](e.target.value, e.target); } catch (err) { console.error(err); toast('Something went wrong: ' + err.message); } }
});

// Placing a ball in play. A quick tap places the dot where the finger lands. Press and slide shows a
// magnifier above the finger (so the finger doesn't hide the spot); lift to place the dot.
const LOUPE = 132, LOUPE_ZOOM = 2;
let place = null;
function fieldPoint(svg, e) {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  return { x: clamp01(pt.x / FW), y: clamp01(pt.y / FH) };
}
function placeMove(e) {
  const sp = fieldPoint(place.svg, e);
  if (!sp) return;
  place.sp = sp;
  const cx = sp.x * FW, cy = sp.y * FH;
  place.dot.setAttribute('cx', cx); place.dot.setAttribute('cy', cy);
  if (!place.loupe) return;
  // the field area shown in the loupe, centered on the finger
  const u = place.unitsPerPx * LOUPE / LOUPE_ZOOM;
  place.lsvg.setAttribute('viewBox', `${cx - u / 2} ${cy - u / 2} ${u} ${u}`);
  place.ldot.setAttribute('cx', cx); place.ldot.setAttribute('cy', cy);
  let top = e.clientY - LOUPE - 36;
  if (top < 8) top = e.clientY + 36;
  const left = Math.max(8, Math.min(window.innerWidth - LOUPE - 8, e.clientX - LOUPE / 2));
  place.loupe.style.transform = `translate(${left}px, ${top}px)`;
}
function showLoupe(e) {
  if (!place || place.loupe) return;
  const l = document.createElement('div');
  l.className = 'loupe';
  const s = place.svg.cloneNode(true);
  s.removeAttribute('data-field');
  s.querySelectorAll('.pending, .placing').forEach(n => n.remove());
  const d = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  d.setAttribute('class', 'placing'); d.setAttribute('r', '0.9');
  s.appendChild(d);
  l.appendChild(s);
  l.insertAdjacentHTML('beforeend', '<i class="lx"></i><i class="ly"></i>');
  document.body.appendChild(l);
  Object.assign(place, { loupe: l, lsvg: s, ldot: d });
  placeMove(e);
}
function placeEnd(commit) {
  if (!place) return;
  clearTimeout(place.timer);
  if (place.loupe) place.loupe.remove();
  const p = place; place = null;
  if (!commit || !ui.flow) { p.dot.remove(); if (ui.flow) render(); return; }
  ui.flow.spray = p.sp;
  if (ui.flow.stage === 'field') ui.flow.stage = 'contact';
  render();
}
document.addEventListener('pointerdown', e => {
  const svg = e.target.closest && e.target.closest('svg[data-field]');
  if (!svg || !ui.flow || place) return;
  const sp = fieldPoint(svg, e);
  if (!sp) return;
  e.preventDefault();
  try { svg.setPointerCapture(e.pointerId); } catch (_) {}
  svg.querySelectorAll('.pending').forEach(n => n.remove());
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('class', 'placing'); dot.setAttribute('r', '2.1');
  svg.appendChild(dot);
  const r = svg.getBoundingClientRect();
  // field units per screen pixel (the field keeps its shape, so use the tighter fit)
  const unitsPerPx = Math.max(FW / r.width, FH / r.height);
  place = { svg, id: e.pointerId, sp, dot, unitsPerPx, x: e.clientX, y: e.clientY, loupe: null };
  place.timer = setTimeout(() => { if (place) showLoupe(place.last || e); }, 160);
  placeMove(e);
});
document.addEventListener('pointermove', e => {
  if (!place || e.pointerId !== place.id) return;
  place.last = e;
  if (!place.loupe && Math.hypot(e.clientX - place.x, e.clientY - place.y) > 6) showLoupe(e);
  placeMove(e);
});
document.addEventListener('pointerup', e => { if (place && e.pointerId === place.id) { placeMove(e); placeEnd(true); } });
document.addEventListener('pointercancel', e => { if (place && e.pointerId === place.id) placeEnd(false); });

// Typing: notes save as you type; search boxes filter in place (no re-render, keeps the keyboard up)
let noteTimer = null;
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.note) {
    const k = t.dataset.note;
    if (t.value.trim()) notes[k] = t.value; else delete notes[k];
    notesT[k] = Date.now();
    settings.changedAt = Date.now();
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { saveNotes(); saveSettings(); }, 300);
    return;
  }
  if (ui.setup && ['suOpp', 'suOther', 'suDate', 'suPitcher'].includes(t.id)) { readSetup(); saveDraft(); return; }
  if (t.dataset && t.dataset.filter) {
    const box = document.querySelector(t.dataset.filter);
    if (!box) return;
    const words = norm(t.value).split(' ').filter(Boolean);
    let shown = 0;
    box.querySelectorAll('[data-search]').forEach(el => {
      const hit = !words.length || words.every(w => el.dataset.search.includes(w));
      el.hidden = !hit;
      if (hit) shown++;
      // when searching, show hitters inside collapsed teams
      const kids = el.closest('.sideKids');
      if (kids) kids.toggleAttribute('data-searching', !!words.length);
    });
    box.querySelectorAll('[data-group]').forEach(gp => { gp.hidden = !gp.querySelector('[data-search]:not([hidden])'); });
    const empty = box.querySelector('.qEmpty');
    if (empty) empty.hidden = shown > 0;
  }
});
document.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.note) { clearTimeout(noteTimer); saveNotes(); saveSettings(); if (ui.tab === 'chart' && $('#modal').hidden) render(); } });

// Enter in the lineup builder's "add a player" boxes
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !ui.setup) return;
  if (e.target.id === 'apNum') { e.preventDefault(); const n = $('#apName'); if (n) n.focus(); }
  else if (e.target.id === 'apName') { e.preventDefault(); actions.addPlayer(); }
  else if (e.target.id === 'suOpp') { e.preventDefault(); e.target.blur(); }
});

// Drag and drop in the lineup builder: a roster player onto a spot, or a spot (by its ≡ handle) to a new place.
// Built on pointer events so it works with a finger on the iPad. A mostly-vertical move on the roster scrolls.
let drag = null;
document.addEventListener('pointerdown', e => {
  const h = e.target.closest && e.target.closest('[data-drag]');
  if (!h || !ui.setup || $('#modal').hidden) return;
  drag = { type: h.dataset.drag, i: Number(h.dataset.i), k: Number(h.dataset.k), x: e.clientX, y: e.clientY, id: e.pointerId, el: h.dataset.drag === 'slot' ? h.closest('.bslot') : h, on: false, over: null };
});
document.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) {
    if (Math.hypot(dx, dy) < 10) return;
    if (drag.type === 'player' && Math.abs(dy) > Math.abs(dx) * 1.2) { drag = null; return; }   // scrolling the roster
    drag.on = true;
    const r = drag.el.getBoundingClientRect();
    const g = drag.el.cloneNode(true);
    g.classList.add('dragGhost'); g.removeAttribute('data-a'); g.style.width = Math.min(r.width, 320) + 'px';
    document.body.appendChild(g);
    drag.ghost = g; drag.ox = Math.min(e.clientX - r.left, 40); drag.oy = e.clientY - r.top;
    drag.el.classList.add('dragging');
  }
  e.preventDefault();
  drag.ghost.style.transform = `translate(${e.clientX - drag.ox}px, ${e.clientY - drag.oy}px)`;
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const slot = under && under.closest && under.closest('[data-slot]');
  document.querySelectorAll('.bslot.over').forEach(x => { if (x !== slot) x.classList.remove('over'); });
  if (slot) slot.classList.add('over');
  drag.over = slot ? Number(slot.dataset.slot) : null;
}, { passive: false });
document.addEventListener('touchmove', e => { if (drag && drag.on) e.preventDefault(); }, { passive: false });
function endDrag(cancel) {
  const d = drag;
  drag = null;
  if (!d || !d.on) return;
  if (d.ghost) d.ghost.remove();
  d.el.classList.remove('dragging');
  document.querySelectorAll('.bslot.over').forEach(x => x.classList.remove('over'));
  suppressClick = true; setTimeout(() => { suppressClick = false; }, 400);
  if (cancel || d.over == null || !ui.setup) return;
  if (d.type === 'player') placePlayer(ui.setup.list[d.k], d.over);
  else moveSlot(d.i, d.over);
}
document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) endDrag(false); });
document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) endDrag(true); });

$('#restoreInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) restoreFromFile(f); });

/* ---------------- misc ---------------- */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
function banner(msg) {
  const b = $('#banner');
  if (!msg) { b.hidden = true; b.textContent = ''; return; }
  b.textContent = msg; b.hidden = false;
}
let persistAsked = false;
function requestPersist() {
  if (persistAsked || !navigator.storage || !navigator.storage.persist) return;
  persistAsked = true;
  navigator.storage.persist().catch(() => {});
}
document.addEventListener('pointerdown', requestPersist, { once: true });
window.addEventListener('error', e => { console.error(e.error || e.message); });

/* ---------------- boot ---------------- */
rebuildIndex();
try {
  const cur = lsGet(K.current, null);
  const g = (cur && loadGame(cur)) || loadGame(latestGameId());
  setGame(g || null);
  // A game in progress (not marked final, charted in the last 12 hours) opens straight to Game day.
  const s = g && index.find(x => x.id === g.id);
  if (g && !g.endedAt && s && Date.now() - (s.updatedAt || 0) < 12 * 3600 * 1000) ui.tab = 'chart';
  render();
} catch (err) {
  // a game that can't be shown must never lock the coach out of the rest
  console.error(err);
  setGame(null); ui.tab = 'data';
  try { render(); toast('The last game could not be shown. Your other games are here.'); }
  catch (e2) { console.error(e2); banner('⚠️ Something saved on this iPad could not be shown. Do not delete the app. Your games are still stored.'); }
}

// On an iPad/iPhone Safari tab, data is separate from the Home Screen app and Safari may erase it
// after 7 days without a visit. Say so every time until they switch.
{
  const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  const appleTouch = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (appleTouch && !standalone) banner('⚠️ You are in a Safari tab. Games saved here are separate from the Home Screen app, and Safari can erase them after 7 days. Use Share → Add to Home Screen and open it from the icon.');
}

/* ---------------- updates ----------------
   iOS doesn't reliably update Home Screen apps on its own, so the app asks the website which
   version is current (only when there's internet) and offers an Update button. Updating replaces
   the app's files only; games, notes and settings are never touched. */
async function checkForUpdate(manual) {
  const before = updateAvailable;
  try {
    const res = await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('update check: ' + res.status);
    const txt = await res.text();
    const m = txt.match(/dugout-spray-v([\d.]+)/);
    const latest = m && m[1];
    if (latest && latest !== VERSION) {
      updateAvailable = latest;
      if (manual) toast(`Version ${latest} is available — tap Update app now`);
    } else {
      updateAvailable = null;
      if (manual) toast(`You have the latest version (${VERSION})`);
      ensureOfflineCopy();
    }
    if (updateAvailable !== before) {   // redraw only for news, and never over a box being typed in
      const el = document.activeElement;
      const typing = (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) || [...document.querySelectorAll('#main input, #main textarea')].some(x => x.value !== x.defaultValue);
      if (!typing && !place) render();
    }
  } catch (e) {
    if (manual) toast('No internet here — check for updates when you have a connection');
  }
}
async function updateApp() {
  if (ui.flow) { toast('Finish or cancel the ball in play first'); return; }
  if (unsaved.size) { alert('Not updated: some of your data is not saved on this iPad yet, and updating would lose it.\n\nGo to Home → Back up now, then delete old games in Rosters & data until the NOT SAVED warning goes away.'); return; }
  if (!navigator.onLine) { toast('Update needs internet — your games are safe, try again with a connection'); return; }
  if (!confirm('Update the app now? It reloads in a few seconds. Your games, notes and settings stay on this iPad.')) return;
  banner('Updating… keep the app open. This can take a minute.');
  // The version on this iPad stays in place until every file of the new one is saved, so losing signal can't break the app.
  const failed = () => { saveWarning(); toast('The update did not finish. Nothing changed: keep using the app and try again later.'); };
  try {
    const res = await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' });
    const m = res.ok && (await res.text()).match(/dugout-spray-v([\d.]+)/);
    if (!m) { failed(); return; }
    if (m[1] === VERSION) { updateAvailable = null; await ensureOfflineCopy(); saveWarning(); toast(`You have the latest version (${VERSION})`); render(); return; }
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) {
      const saved = async v => await caches.has('dugout-spray-v' + v) ? (await (await caches.open('dugout-spray-v' + v)).keys()).length : 0;
      const ready = async () => await saved(m[1]) >= APP_FILES.length && !(await saved(VERSION));   // the old copy is removed only once the new one has taken over
      reg.update().catch(() => {});
      const until = Date.now() + 60000;
      while (!(await ready())) {
        if (Date.now() > until) { failed(); return; }
        await new Promise(r => setTimeout(r, 500));
      }
    } else {
      const all = await Promise.all(['./', 'index.html', 'app.css', 'core.js', 'xlsx.js', 'views.js', 'app.js'].map(f => fetch(f, { cache: 'reload' })));
      if (!all.every(r => r.ok)) { failed(); return; }
    }
  } catch (e) { console.error(e); failed(); return; }
  saveWarning();
  if (unsaved.size) { alert('The update is ready, but some of your data is not saved on this iPad yet. Keep the app open.\n\nGo to Home → Back up now, then delete old games in Rosters & data until the NOT SAVED warning goes away.'); return; }
  if (ui.flow || !$('#modal').hidden) { toast('Update ready. It will load the next time you open the app.'); return; }   // don't interrupt charting
  location.replace(location.pathname + '?updated=' + Date.now());
}

const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]sw=1/.test(location.search);
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !isLocal) {
  const announceOffline = () => offlineReady().then(ok => {
    if (ok && settings.offlineReadyFor !== VERSION) {
      settings.offlineReadyFor = VERSION; saveSettings();
      toast('Saved on this iPad: the app now opens with no internet ✓');
    }
    updateOfflineStatus();
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => setTimeout(announceOffline, 500));
  navigator.serviceWorker.ready.then(() => setTimeout(announceOffline, 1000));
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
if (location.protocol.startsWith('http') && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  if (/[?&]updated=/.test(location.search)) { setTimeout(() => toast(`Updated to version ${VERSION}`), 300); history.replaceState(null, '', location.pathname); }
  setTimeout(() => checkForUpdate(false), 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(false); });
}

// test hook (harmless in production)
window.__ds = { get game() { return game; }, ui, settings, index: () => index, buildWorkbook, allGames };

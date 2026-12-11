/* Dugout Spray — app: UI state, live charting, games/backup/export, actions and boot.
   Loaded last (after core.js, xlsx.js, views.js). */
'use strict';

/* ---------------- UI state ---------------- */
const ui = {
  tab: 'chart',
  code: null, res: null,   // a pitch is logged once both are picked (either order)
  flow: null,              // ball-in-play flow: { abId, stage: 'field'|'contact', spray, contact }
  leftView: 'spray',       // chart screen: 'spray' or 'scout'
  showPast: false,
  ask: { q: 'getout', hid: null, pkey: null, scope: 'opp', count: '0-0' },
  teams: { sel: null, pscope: 'all', tscope: 'all', hscope: 'all', hand: 'all' },
  exportScope: 'game',
  setup: null
};
let undoStack = [];
let updateAvailable = null;   // newer version number found online (see checkForUpdate)

function pushUndo(label) {
  undoStack.push({ g: JSON.stringify(game), label });
  if (undoStack.length > 60) undoStack.shift();
}
function mutate(label, fn) {
  if (!game) return;
  pushUndo(label);
  fn(game);
  saveGame(game);
  render();
}
function undo() {
  const snap = undoStack.pop();
  if (!snap) { toast('Nothing to undo'); return; }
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
  ui.ask.hid = null; ui.ask.pkey = null;
  if (g) { lsSet(K.current, g.id); restoreFlow(); }
}

/* ---------------- pitch logging ---------------- */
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
  if (!ui.code || !ui.res) return;
  const code = ui.code, r = ui.res;
  ui.code = ui.res = null;
  logPitch(code, r);
}
function logPitch(code, r) {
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
    toast(`${msg} · ${inningLabel(g.inning)} inning — ${who} leads off`);
    return;
  }
  const idx = g.order.indexOf(ab.batterId);
  if (idx >= 0) g.curSlot = (idx + 1) % g.order.length;
  g.outs += outsOn(ab);
  if (g.outs >= 3) { g.inning++; g.outs = 0; msg += ` · 3 outs → ${inningLabel(g.inning)}`; }
  msg += ` · Up: ${hitter(g, curBid(g)).name}`;
  toast(msg);
}
function finishInPlay(result) {
  const f = ui.flow;
  if (!f) return;
  if (!f.contact) { toast('Pick GB / LD / FB / PU / Bunt first'); return; }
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
  $('#top').innerHTML = renderTop();
  const main = $('#main');
  const keep = {};
  main.querySelectorAll('[data-keep]').forEach(el => { keep[el.dataset.keep] = [el.scrollTop, el.scrollLeft]; });
  let html = '';
  if (ui.tab === 'chart') html = renderChart();
  else if (ui.tab === 'ask') html = renderAsk();
  else if (ui.tab === 'teams') html = renderTeams();
  else html = renderGames();
  main.innerHTML = html;
  main.querySelectorAll('[data-keep]').forEach(el => {
    const k = keep[el.dataset.keep];
    if (k) { el.scrollTop = k[0]; el.scrollLeft = k[1]; }
  });
}

function renderTop() {
  const tabs = [['chart', 'Chart'], ['ask', 'Ask'], ['teams', 'Teams'], ['games', 'Games']];
  const tabHTML = `<div class="seg tabs">${tabs.map(([k, l]) => `<button class="${ui.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}">${l}</button>`).join('')}</div>`;
  const upd = updateAvailable ? `<button class="btn sm primary" data-a="updateApp" title="A newer version of the app is available">⬆ Update</button>` : '';
  const backup = upd + (needsBackup()
    ? `<button class="btn sm ghost" data-a="backup" title="Back up all games to Google Drive"><span class="backupDot">●</span> Back up</button>`
    : '');
  if (!game) return `<div class="brand">Dugout Spray</div><div class="spacer"></div>${backup}${tabHTML}`;
  const g = game;
  const pc = g.atBats.reduce((n, ab) => n + ab.pitches.filter(p => p.pid === g.pitcherId).length, 0);
  const outs = [0, 1, 2].map(i => `<i class="${i < g.outs ? 'on' : ''}"></i>`).join('');
  return `
    <div class="brand">Dugout Spray</div>
    <button class="btn sm gameBtn" data-a="editGame"><span class="ell">vs ${esc(g.opponent)} · ${esc(fmtDate(g.date))}</span></button>
    <div class="innBox">
      <button class="btn sm ghost" data-a="inning" data-d="-1" aria-label="Previous inning">‹</button>
      <span class="lbl">${inningLabel(g.inning)}</span>
      <button class="btn sm ghost" data-a="inning" data-d="1" aria-label="Next inning">›</button>
      <button class="btn sm ghost outs" data-a="outs" aria-label="Outs">${outs}</button>
    </div>
    <button class="btn sm" data-a="pitcher"><span class="ell" style="max-width:150px">P: ${esc(pitcherName(g, g.pitcherId))}</span> <span class="muted">${pc}</span></button>
    <button class="btn sm" data-a="undo" ${undoStack.length ? '' : 'disabled'}>↶ Undo</button>
    <div class="spacer"></div>
    ${backup}
    ${tabHTML}`;
}

function noGameHTML(extra) {
  return `<div class="page"><div class="empty">
    <h2>No game open</h2>
    <p>${extra || 'Start a game to chart pitches and spray.'}</p>
    <button class="btn primary" data-a="newGame">Start a new game</button>
    ${index.length ? `<p class="muted small" style="margin-top:14px">Or open a saved game from the Games tab.</p>` : ''}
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
  const plan = scoutPlan(hRecs, hPrecs);
  const firstTip = plan.tips.find(t => t.kind !== 'muted');

  let leftMain;
  if (ui.leftView === 'scout' && !ui.flow) {
    leftMain = `<div class="fieldWrap scoutWrap" data-keep="scout">${scoutHTML(hRecs, hPrecs)}</div>`;
  } else {
    const dots = [];
    if (ui.showPast) pastRecs.forEach(r => { const d = dotFromAB(r.ab, r.g, 0, true); if (d) dots.push(d); });
    myABs.forEach((a, i) => { const d = dotFromAB(a, null, i + 1, false); if (d) dots.push(d); });
    const armed = !!ui.flow;
    const fieldMsg = ui.flow ? (ui.flow.stage === 'field' ? 'Tap where the ball went' : (ui.flow.spray ? 'Tap again to move it' : '')) : '';
    leftMain = `<div class="fieldWrap ${armed ? 'armed' : ''}">
      ${fieldSVG(dots, { interactive: true, pending: ui.flow && ui.flow.spray })}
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
        <button class="${ui.leftView === 'spray' || ui.flow ? 'on' : ''}" data-a="leftView" data-v="spray">Spray</button>
        <button class="${ui.leftView === 'scout' && !ui.flow ? 'on' : ''}" data-a="leftView" data-v="scout">Scout</button>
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
    const codes = settings.codes.concat([UNKNOWN]);
    let hint = 'Tap the pitch and the result, in either order.';
    if (ui.code) hint = `<b>${esc(ui.code)}</b> picked — now tap the result.`;
    if (ui.res) hint = `<b>${PR_LABEL[ui.res]}</b> picked — now tap the pitch.`;
    controls = `
      <div class="card">
        <div class="secTitle">Pitch</div>
        <div class="codes">${codes.map(c => `<button class="btn ${ui.code === c ? 'on' : ''}" data-a="code" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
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
        <div class="pcLine ell">${esc(pitcherName(g, g.pitcherId))} · ${pc} pitches today</div>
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
  if (game) list.push(['game', `This game (vs ${game.opponent}, ${fmtDate(game.date)})`]);
  if (game) list.push(['opp:' + norm(game.opponent), `All games vs ${game.opponent}`]);
  list.push(['all', `Every game (${index.length})`]);
  const seen = new Set(game ? [norm(game.opponent)] : []);
  for (const s of sortGames(index)) { const k = norm(s.opponent); if (!seen.has(k)) { seen.add(k); list.push(['opp:' + k, `All games vs ${s.opponent}`]); } }
  return list;
}
function gamesForExport(scope) {
  if (scope === 'game' && game) return { games: [game], label: `vs ${game.opponent} ${game.date}`, slug: `${game.date}-${norm(game.opponent)}` };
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
  const rows = sorted.map(s => `<div class="gameRow ${game && game.id === s.id ? 'cur' : ''}">
      <div class="info">
        <div class="o ell">vs ${esc(s.opponent)}</div>
        <div class="muted small">${esc(fmtDate(s.date))} · ${s.abs} at-bats · ${s.pitches} pitches${s.endedAt ? ' · final' : ''}${loadGame(s.id) ? '' : ' · <span class="backupDot">damaged, can\'t open — restore it from a backup</span>'}</div>
      </div>
      ${game && game.id === s.id || !loadGame(s.id) ? '' : `<button class="btn sm" data-a="openGame" data-id="${s.id}">Open</button>`}
      <button class="btn sm danger" data-a="deleteGame" data-id="${s.id}">Delete</button>
    </div>`).join('');
  const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
  const scopes = exportScopes();
  if (!scopes.some(([k]) => k === ui.exportScope)) ui.exportScope = scopes[0] ? scopes[0][0] : 'all';
  setTimeout(updatePersistStatus, 0);
  return `<div class="page" data-keep="games">
    <div class="grid2">
      <div class="card">
        <h2>Game</h2>
        <div class="row">
          <button class="btn primary" data-a="newGame">New game</button>
          ${game ? `<button class="btn" data-a="editGame">Edit lineup / subs</button>
          <button class="btn" data-a="endGame">${game.endedAt ? 'Reopen game' : 'Mark game final'}</button>` : ''}
        </div>
        ${game ? `<div class="muted small">Open: vs ${esc(game.opponent)}, ${esc(fmtDate(game.date))}</div>` : ''}
      </div>
      <div class="card">
        <h2>Back up to Google Drive</h2>
        <p class="muted small" style="margin:0">Last backup: <b>${esc(fmtWhen(settings.lastBackupAt))}</b>${needsBackup() ? ' · <span class="backupDot">changes since then</span>' : ''}</p>
        <div class="row">
          <button class="btn primary" data-a="backup">Back up all games</button>
          <button class="btn" data-a="restore">Restore from file</button>
        </div>
        <p class="muted small" style="margin:0">In the share sheet tap <b>Drive</b> (install the Google Drive app once). If Drive isn't listed, tap <b>Save to Files → Google Drive</b>. To restore, choose the file from Google Drive in the picker. Restoring only adds or updates games; it never deletes.</p>
      </div>
    </div>
    <div class="card">
      <h2>Export for Google Sheets / Excel</h2>
      <p class="muted small" style="margin:0">One file with 10 tabs: games, pitchers, pitch mix by count (two layouts), results by pitch, hitters, hitter vs each pitch, every at-bat and every pitch. Opens in Google Sheets with filters on every column.</p>
      <div class="row">
        <select class="inp" style="max-width:380px" data-change="exportScope">${scopes.map(([k, l]) => `<option value="${esc(k)}" ${k === ui.exportScope ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <button class="btn primary" data-a="exportXlsx">Export spreadsheet</button>
        <button class="btn" data-a="csv">Pitch-by-pitch CSV</button>
      </div>
      <p class="muted small" style="margin:0">For a printable scouting report or pitcher report, open the team or pitcher in <b>Teams</b> and tap <b>Print / PDF</b>.</p>
    </div>
    <div class="card">
      <h2>All saved games (${index.length})</h2>
      ${rows || '<div class="muted" style="padding:10px 0">No games yet.</div>'}
    </div>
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
    </div>
    <div class="card">
      <h2>Game-day checklist</h2>
      <div class="grid2 checklist">
        <div><b>Before</b><ul>
          <li>Open the app from the <b>Home Screen icon</b>, not Safari.</li>
          <li>Games → <b>New game</b> → opponent → <b>Use last lineup vs this opponent</b> → fix names.</li>
          <li>Spell names the same every time. That is how a hitter's history follows them.</li></ul></div>
        <div><b>During</b><ul>
          <li>Tap <b>pitch + result</b> for every pitch. Wrong tap? <b>Undo</b>.</li>
          <li>Pitching change: tap <b>P:</b> in the top bar. Sub: More… → Edit lineup → <b>Sub</b>.</li>
          <li>Coach asks something? <b>Scout</b> above the field, or the <b>Ask</b> tab.</li></ul></div>
        <div><b>After</b><ul>
          <li>Games → <b>Mark game final</b>. The share sheet opens: tap <b>Drive</b>.</li>
          <li>Check the backup file shows up in Google Drive.</li></ul></div>
        <div><b>Rules</b><ul>
          <li>Chart each game on <b>one iPad only</b>. Other devices get it with <b>Restore from file</b>.</li>
          <li>Never delete the Home Screen app without a fresh backup; that erases its games.</li></ul></div>
      </div>
    </div>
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
    if (ui.tab === 'games') updateOfflineStatus();
  } catch (e) { /* try again next time the app opens with internet */ }
}
function updateOfflineStatus() {
  const el = document.getElementById('offlineStatus');
  if (!el) return;
  offlineReady().then(ok => {
    el.innerHTML = ok ? 'Offline: <b>ready — opens with no internet ✓</b>'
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
  let file = null;
  try { file = new File([blob], name, { type }); } catch (e) { /* older Safari */ }
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
function slugify(s) { return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

async function backup() {
  const data = { app: 'dugout-spray', v: 2, exportedAt: new Date().toISOString(), settings: { codes: settings.codes }, notes, notesT, games: allGames() };
  const d = new Date();
  const name = `dugout-spray-backup-${todayISO()}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.json`;
  const res = await shareFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), name, 'application/json');
  if (res === 'cancelled') { toast('Backup cancelled — nothing saved'); return; }
  settings.lastBackupAt = Date.now();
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
    let added = 0, updated = 0, skipped = 0;
    for (const g of data.games) {
      if (!validGame(g)) { skipped++; continue; }
      const mine = loadGame(g.id);
      if (!mine) { cache.delete(g.id); saveRaw(g); added++; }
      else if ((g.updatedAt || 0) > (mine.updatedAt || 0)) { cache.delete(g.id); saveRaw(g); updated++; if (game && game.id === g.id) setGame(g); }
    }
    if (data.notes && typeof data.notes === 'object') {
      const bt = (data.notesT && typeof data.notesT === 'object') ? data.notesT : {};
      for (const [k, v] of Object.entries(data.notes)) {
        if (typeof v !== 'string' || !v) continue;
        if (!notes[k] || (bt[k] || 0) > (notesT[k] || 0)) { notes[k] = v; notesT[k] = bt[k] || 0; }
      }
      saveNotes();
    }
    // Pitch buttons: take the backup's list if this iPad still has the default one.
    const bc = data.settings && Array.isArray(data.settings.codes) ? data.settings.codes.filter(c => typeof c === 'string' && c && c !== UNKNOWN) : [];
    if (bc.length && settings.codes.join() === DEFAULT_CODES.join() && bc.join() !== settings.codes.join()) { settings.codes = bc; saveSettings(); }
    if (!game && index.length) setGame(loadGame(latestGameId()));
    toast(`Restore done: ${added} added, ${updated} updated${skipped ? `, ${skipped} damaged game${skipped > 1 ? 's' : ''} skipped` : ''}`);
    render();
  };
  reader.readAsText(file);
}
function exportCSV() {
  const { games, slug } = gamesForExport(ui.exportScope);
  if (!games.length) { toast('No games in that selection'); return; }
  const cols = ['date', 'opponent', 'inning', 'pitcher', 'slot', 'hitter', 'pos', 'bats', 'ab_id', 'pitch_no', 'count', 'pitch', 'result', 'ab_result', 'contact', 'spray_x', 'spray_y'];
  const q = v => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [cols.join(',')];
  for (const g of sortGames(games).reverse()) for (const ab of g.atBats) {
    const h = hitter(g, ab.batterId);
    ab.pitches.forEach((p, i) => {
      const last = i === ab.pitches.length - 1;
      const e = last && ab.end ? ab.end : null;
      lines.push([g.date, g.opponent, ab.inning, pitcherName(g, p.pid), g.order.indexOf(ab.batterId) + 1 || '', h.name, h.pos || '', h.bats, ab.id, i + 1, `${p.b}-${p.s}`, p.code, PR_LABEL[p.r],
        e ? endLabel(ab) : '', e ? e.contact || '' : '', e && e.spray ? e.spray.x.toFixed(3) : '', e && e.spray ? e.spray.y.toFixed(3) : ''].map(q).join(','));
    });
  }
  shareFile(new Blob([lines.join('\n')], { type: 'text/csv' }), `dugout-spray-${slugify(slug)}.csv`, 'text/csv');
}

// The Teams page as a standalone, printable file (light theme, one page per hitter).
// Save it to Drive or Files; open it there and use Share → Print, or print from a computer.
async function saveReport() {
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

function openSetup(mode) {
  if (mode === 'edit' && game) {
    ui.setup = {
      mode, opponent: game.opponent, date: game.date, pitcher: '',
      rows: game.order.map(id => { const h = hitter(game, id); return { hid: id, name: isPlaceholder(h.name) ? '' : h.name, num: h.num || '', pos: h.pos || '', bats: h.bats || 'R' }; })
    };
  } else {
    ui.setup = {
      mode: 'new', opponent: '', date: todayISO(), pitcher: '',
      rows: Array.from({ length: 9 }, () => ({ hid: null, name: '', num: '', pos: '', bats: 'R' }))
    };
  }
  renderSetup();
}
function readSetup() {
  const st = ui.setup;
  if (!st) return;
  const m = $('#modal');
  const v = id => { const el = m.querySelector('#' + id); return el ? el.value : ''; };
  st.opponent = v('suOpp'); st.date = v('suDate'); st.pitcher = v('suPitcher');
  m.querySelectorAll('.luRow').forEach((row, i) => {
    if (!st.rows[i]) return;
    st.rows[i].num = row.querySelector('[data-f=num]').value;
    st.rows[i].name = row.querySelector('[data-f=name]').value;
    st.rows[i].pos = row.querySelector('[data-f=pos]').value.trim().toUpperCase();
    st.rows[i].bats = row.querySelector('[data-f=bats]').value;
  });
}
function renderSetup() {
  const st = ui.setup;
  const opps = [...new Set(index.map(s => s.opponent))].filter(Boolean);
  const pitchers = [...new Set(allGames().flatMap(g => g.pitchers.map(p => p.name)))];
  const rows = st.rows.map((r, i) => `<div class="luRow">
      <span class="slot ${r.scan || ''}">${i + 1}</span>
      <input class="inp" data-f="num" placeholder="#" value="${esc(r.num)}" inputmode="numeric" />
      <input class="inp" data-f="name" placeholder="Hitter ${i + 1}" value="${esc(r.name)}" autocapitalize="words" autocomplete="off" ${r.scan ? `title="${r.scan === 'match' ? 'Matched to an earlier game' + (r.read && r.read !== r.name ? ' (card read “' + esc(r.read) + '”)' : '') : 'New name — check it against the card'}"` : ''} />
      <input class="inp" data-f="pos" placeholder="Pos" value="${esc(r.pos || '')}" list="posList" maxlength="4" autocapitalize="characters" autocomplete="off" />
      <select class="inp" data-f="bats">${['R', 'L', 'S'].map(b => `<option ${r.bats === b ? 'selected' : ''}>${b}</option>`).join('')}</select>
      ${st.mode === 'edit' && r.hid ? `<button class="btn sm" data-a="subIn" data-i="${i}" title="Replace with a substitute">Sub</button>` : '<span></span>'}
    </div>`).join('');
  openModal(`<div class="panel">
    <div class="ph"><h2>${st.mode === 'edit' ? 'Edit game & lineup' : 'New game'}</h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
    <div class="pb">
      <div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
        <div><label class="f">Opponent</label><input class="inp" id="suOpp" list="oppList" value="${esc(st.opponent)}" placeholder="Opponent" autocapitalize="words" autocomplete="off" /></div>
        <div><label class="f">Date</label><input class="inp" id="suDate" type="date" value="${esc(st.date)}" /></div>
        ${st.mode === 'new' ? `<div><label class="f">Our starting pitcher</label><input class="inp" id="suPitcher" list="pList" value="${esc(st.pitcher)}" placeholder="Pitcher name" autocapitalize="words" autocomplete="off" /></div>` : ''}
      </div>
      <datalist id="oppList">${opps.map(o => `<option value="${esc(o)}">`).join('')}</datalist>
      <datalist id="posList">${POSITIONS.map(o => `<option value="${o}">`).join('')}</datalist>
      ${st.scanNote ? `<div class="scanNote">${st.scanNote}</div>` : ''}
      <datalist id="pList">${pitchers.map(o => `<option value="${esc(o)}">`).join('')}</datalist>
      <div class="row" style="justify-content:space-between">
        <div class="secTitle" style="margin:0">Their lineup</div>
        <div class="row">
          <button class="btn sm primary" data-a="scanLineup">📷 Scan lineup card</button>
          ${st.mode === 'new' ? `<button class="btn sm" data-a="copyLineup">Use last lineup vs this opponent</button>` : ''}
          <button class="btn sm" data-a="slotMinus" ${st.rows.length <= 1 ? 'disabled' : ''}>− slot</button>
          <button class="btn sm" data-a="slotPlus" ${st.rows.length >= 12 ? 'disabled' : ''}>+ slot</button>
        </div>
      </div>
      <div class="quickFill">
        <div class="muted small">Quick fill, top to bottom in batting order (spaces between; use - to skip one):</div>
        <div class="qfRow">
          <input class="inp" id="qfNum" placeholder="#: 23 35 12 4 10 …" autocomplete="off" autocorrect="off" spellcheck="false" />
          <input class="inp" id="qfPos" placeholder="Pos: 2 7 1 5 6 or C LF P …" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" />
          <input class="inp" id="qfBats" placeholder="Bats: R R L S …" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" />
          <button class="btn sm primary" data-a="quickFill">Fill</button>
        </div>
      </div>
      <div class="list">${rows}</div>
      ${st.mode === 'edit' ? '<p class="muted small">Fix a typo by editing the name. For a substitution tap <b>Sub</b> so the new player gets their own at-bats.</p>' : ''}
    </div>
    <div class="pf"><button class="btn ghost" data-a="closeModal">Cancel</button><button class="btn primary" data-a="saveSetup">${st.mode === 'edit' ? 'Save' : 'Start game'}</button></div>
  </div>`, true);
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
function renderScan() {
  const st = ui.setup;
  const known = index.find(x => norm(x.opponent) === norm(st.opponent));
  if (known) st.opponent = known.opponent;   // use the saved spelling of the team
  const roster = st.opponent.trim() ? knownRoster(st.opponent) : [];
  openModal(`<div class="panel">
    <div class="ph"><h2>Scan lineup card</h2><button class="btn sm ghost" data-a="scanBack">Back</button></div>
    <div class="pb">
      <ol class="scanSteps">
        <li>Take a photo of the whole card with the <b>Camera</b> app.</li>
        <li>Open the photo, tap the <b>Live Text</b> button (bottom corner), then <b>Copy All</b>.</li>
        <li>Come back here, press and hold in the box below, tap <b>Paste</b>, then <b>Read lineup</b>.</li>
      </ol>
      <p class="muted small" style="margin:0">Names come through in batting order. Jersey numbers and positions are filled in when the text keeps each row together, or from earlier games vs this team; otherwise type them in. Typing one hitter per line works too.</p>
      <textarea class="note" id="scanText" style="min-height:220px" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="1  12  Tyler Brooks  SS
2  7  Luis Ortega  CF
…">${esc(st.scanText || '')}</textarea>
      <p class="muted small" style="margin:0">${roster.length ? `Names are matched to the <b>${roster.length} hitters</b> already charted vs ${esc(st.opponent)}, so spelling, numbers and bats stay consistent.` : st.opponent.trim() ? `No earlier games vs ${esc(st.opponent)}, so names are used as read.` : 'Tip: enter the opponent first so names can be matched to earlier games.'}</p>
    </div>
    <div class="pf"><button class="btn ghost" data-a="scanBack">Back</button><button class="btn primary" data-a="readLineup">Read lineup</button></div>
  </div>`, true);
}
function readLineup() {
  const st = ui.setup;
  const text = ($('#scanText') || {}).value || '';
  st.scanText = text;
  const rows = parseLineupText(text, st.opponent.trim() ? knownRoster(st.opponent) : []);
  if (!rows.length) { toast('No names found — try scanning again, or type one hitter per line'); return; }
  // Editing a game: a hitter already in this game keeps their id (and at-bats) wherever they now bat.
  // Matching is by name, never by slot, so a reordered card can't hand one player's at-bats to another.
  const mine = st.mode === 'edit' && game ? Object.values(game.hitters).filter(h => !isPlaceholder(h.name)) : [];
  const taken = new Set();
  st.rows = rows.map(r => {
    const h = mine.find(x => !taken.has(x.id) && norm(x.name) === norm(r.name));
    if (h) taken.add(h.id);
    return { hid: h ? h.id : null, name: r.name, num: r.num || '', pos: r.pos || '', bats: r.bats || 'R', scan: r.matched ? 'match' : 'new', read: r.read || '' };
  });
  const m = rows.filter(r => r.matched).length;
  st.scanNote = `Read <b>${rows.length} hitters</b> from the card.` +
    (m ? ` <span class="okText">${m} matched earlier games</span> (green numbers).` : '') +
    (rows.length - m ? ` <b>Check the ${rows.length - m === rows.length ? '' : 'other '}names, numbers and positions against the card</b>, then save.` : ' Check, then save.');
  renderSetup();
}
// Type a whole column at once (jersey #s, positions, bats) instead of tapping each slot.
// Positions can be letters (SS) or scorebook numbers (6 = SS).
function quickFill() {
  const val = id => (($('#' + id) || {}).value || '').trim();
  const nums = val('qfNum'), pos = val('qfPos'), bats = val('qfBats');
  readSetup();
  const st = ui.setup;
  const toks = v => v.split(/[\s,;\/|]+/).filter(Boolean);
  let n = 0, p = 0, b = 0;
  toks(nums).forEach((t, i) => { const r = st.rows[i]; if (r && /^#?\d{1,3}$/.test(t)) { r.num = t.replace('#', ''); n++; } });
  toks(pos).forEach((t, i) => { const r = st.rows[i]; const v = asPos(t) || POS_NUM[Number(t)]; if (r && v) { r.pos = v; p++; } });
  toks(bats).forEach((t, i) => { const r = st.rows[i]; const v = t.toUpperCase().replace(/^B$/, 'S'); if (r && /^[LRS]$/.test(v)) { r.bats = v; b++; } });
  if (!n && !p && !b) { toast('Type the numbers or positions in batting order, with spaces between'); return; }
  renderSetup();
  toast(`Filled ${[n && n + ' numbers', p && p + ' positions', b && b + ' bats'].filter(Boolean).join(', ')} — check them against the card`);
}
function previousLineup(opp) {
  if (!opp) return null;
  const games = sortGames(allGames().filter(g => norm(g.opponent) === norm(opp) && (!game || g.id !== game.id || ui.setup.mode === 'new')));
  return games[0] || null;
}
function saveSetup() {
  readSetup();
  const st = ui.setup;
  if (!st) return;
  if (!st.opponent.trim()) { toast('Enter the opponent'); return; }
  // reuse an existing spelling so "central" and "Central " stay the same team
  const known = index.find(s => norm(s.opponent) === norm(st.opponent));
  if (known) st.opponent = known.opponent;
  if (st.mode === 'new') {
    const g = newGameObj({ opponent: st.opponent, date: st.date, pitcherName: st.pitcher, rows: st.rows });
    setGame(g);
    saveGame(g);
    closeModal();
    ui.tab = 'chart';
    ui.teams.sel = null;
    toast(`Game started vs ${g.opponent}`);
    requestPersist();
    render();
    return;
  }
  mutate('Lineup edit', g => {
    g.opponent = st.opponent.trim();
    g.date = st.date || g.date;
    const order = [];
    st.rows.forEach((r, i) => {
      const name = r.name.trim() || `Hitter ${i + 1}`;
      if (r.hid && g.hitters[r.hid]) {
        Object.assign(g.hitters[r.hid], { name, num: r.num.trim(), bats: r.bats, pos: (r.pos || '').trim().toUpperCase() });
        order.push(r.hid);
      } else {
        const id = uid('h');
        g.hitters[id] = { id, name, num: r.num.trim(), bats: r.bats, pos: (r.pos || '').trim().toUpperCase() };
        order.push(id);
        // Pinch hitter mid at-bat: the substitute inherits the count (the pitches stay on the record).
        const open = r.oldHid ? openAB(g, r.oldHid) : null;
        if (open) { open.batterId = id; open.subFor = r.oldHid; }
      }
    });
    const cur = curBid(g);
    g.order = order;
    const ci = order.indexOf(cur);
    g.curSlot = ci >= 0 ? ci : Math.min(g.curSlot, order.length - 1);
  });
  closeModal();
  render();
  toast('Lineup saved');
}

function openPitcher() {
  const g = game;
  const all = [...new Set(allGames().flatMap(x => x.pitchers.map(p => p.name)))];
  const list = g.pitchers.map(p => {
    const n = g.atBats.reduce((c, ab) => c + ab.pitches.filter(x => x.pid === p.id).length, 0);
    return `<button class="btn ${p.id === g.pitcherId ? 'on' : ''}" data-a="setPitcher" data-id="${p.id}"><span>${esc(p.name)}</span><span class="muted">${n} pitches</span></button>`;
  }).join('');
  openModal(`<div class="panel narrow">
    <div class="ph"><h2>Our pitcher</h2><button class="btn sm ghost" data-a="closeModal">Close</button></div>
    <div class="pb">
      <div class="list">${list}</div>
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
      <button class="btn" data-a="pitcher">Change pitcher</button>
      <button class="btn" data-a="editGame">Edit lineup / substitution</button>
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
const actions = {
  noop() {},
  tab(d) { ui.tab = d.v; if (d.v === 'ask' && game) { ui.ask.hid = curBid(game); ui.ask.pkey = norm(pitcherName(game, game.pitcherId)); } render(); },
  closeModal() { closeModal(); render(); },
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
  inning(d) { mutate('Inning change', g => { g.inning = Math.max(1, g.inning + Number(d.d)); g.outs = 0; }); },
  outs() { mutate('Outs change', g => { g.outs = (g.outs + 1) % 3; }); },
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
  endNR() {
    closeModal();
    mutate('Inning ended mid at-bat', g => {
      const ab = openAB(g, curBid(g));
      if (ab) finishAB(g, ab, { type: 'NR' });
      else { g.inning++; g.outs = 0; toast(`${inningLabel(g.inning)} inning — ${hitter(g, curBid(g)).name} leads off`); }
    });
  },
  endCI() { closeModal(); mutate("Catcher's interference", g => finishAB(g, newAB(g), { type: 'CI' })); },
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
    closeModal();
    mutate('Delete at-bat', g => { g.atBats = g.atBats.filter(a => a.id !== d.id); });
    ui.flow = null; restoreFlow(); render();
  },
  newGame() { openSetup('new'); },
  editGame() { if (game) openSetup('edit'); },
  slotPlus() { readSetup(); if (ui.setup.rows.length < 12) ui.setup.rows.push({ hid: null, name: '', num: '', pos: '', bats: 'R' }); renderSetup(); },
  scanLineup() { readSetup(); renderScan(); },
  scanBack() { const t = $('#scanText'); if (t) ui.setup.scanText = t.value; renderSetup(); },
  readLineup() { readLineup(); },
  quickFill() { quickFill(); },
  slotMinus() { readSetup(); if (ui.setup.rows.length > 1) ui.setup.rows.pop(); renderSetup(); },
  subIn(d) { readSetup(); const r = ui.setup.rows[Number(d.i)]; if (r.hid) r.oldHid = r.hid; r.hid = null; r.name = ''; r.num = ''; renderSetup(); const el = $('#modal').querySelectorAll('[data-f=name]')[Number(d.i)]; if (el) el.focus(); },
  copyLineup() {
    readSetup();
    const prev = previousLineup(ui.setup.opponent);
    if (!prev) { toast(ui.setup.opponent ? 'No earlier game vs ' + ui.setup.opponent : 'Enter the opponent first'); return; }
    ui.setup.rows = prev.order.map(id => { const h = hitter(prev, id); return { hid: null, name: isPlaceholder(h.name) ? '' : h.name, num: h.num || '', pos: h.pos || '', bats: h.bats || 'R' }; });
    ui.setup.scanNote = '';
    renderSetup();
    toast('Copied lineup from ' + fmtDate(prev.date));
  },
  saveSetup() { saveSetup(); },
  endGame() {
    mutate(game.endedAt ? 'Reopen game' : 'Mark final', g => { g.endedAt = g.endedAt ? null : Date.now(); });
    if (game.endedAt) backup();   // opens the share sheet right away: pick Drive
  },
  openGame(d) {
    if (ui.flow) { toast('Finish or cancel the ball in play first'); return; }
    const g = loadGame(d.id);
    if (!g) { toast('Could not open that game'); return; }
    setGame(g);
    ui.tab = 'chart';
    render();
    toast(`Opened vs ${g.opponent} (${fmtDate(g.date)})`);
  },
  deleteGame(d) {
    const s = index.find(x => x.id === d.id);
    if (!s) return;
    if (!confirm(`Permanently delete the game vs ${s.opponent} on ${fmtDate(s.date)} (${s.pitches} pitches)?\n\nThis cannot be undone unless it is in a backup file.`)) return;
    lsDel(K.game(d.id));
    cache.delete(d.id);
    index = index.filter(x => x.id !== d.id);
    lsSet(K.index, index);
    if (game && game.id === d.id) { const next = latestGameId(); setGame(next ? loadGame(next) : null); if (!game) lsDel(K.current); }
    ui.teams.sel = null;
    toast('Game deleted');
    render();
  },
  backup() { backup(); },
  restore() { const inp = $('#restoreInput'); inp.value = ''; inp.click(); },
  csv() { exportCSV(); },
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
  // Ask tab
  askQ(d) { ui.ask.q = d.v; render(); },
  askScope(d) { ui.ask.scope = d.v; render(); },
  askCount(d) { ui.ask.count = d.v; render(); },
  askNow() { if (game) { ui.ask.hid = curBid(game); ui.ask.pkey = norm(pitcherName(game, game.pitcherId)); } render(); },
  // Teams tab
  teamSel(d) { ui.teams.sel = { t: d.t, k: d.k }; ui.teams.tscope = 'all'; render(); const m = document.querySelector('.tmain'); if (m) m.scrollTop = 0; },
  openHitter(d) { ui.tab = 'teams'; ui.teams.sel = { t: 'hitter', k: d.k, opp: d.opp }; ui.teams.hscope = 'all'; render(); const m = document.querySelector('.tmain'); if (m) m.scrollTop = 0; },
  teamHand(d) { ui.teams.hand = d.v; render(); }
};
// <select> changes
const changes = {
  askHitter(v) { ui.ask.hid = v; render(); },
  askPitcher(v) { ui.ask.pkey = v; render(); },
  teamPScope(v) { ui.teams.pscope = v; render(); },
  teamTScope(v) { ui.teams.tscope = v; render(); },
  teamHScope(v) { ui.teams.hscope = v; render(); },
  exportScope(v) { ui.exportScope = v; }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = actions[el.dataset.a];
  if (!fn || el.dataset.a === 'noop') return;
  e.preventDefault();
  try { fn(el.dataset, el, e); } catch (err) { console.error(err); toast('Something went wrong: ' + err.message); }
});
document.addEventListener('change', e => {
  const k = e.target.dataset && e.target.dataset.change;
  if (k && changes[k]) { try { changes[k](e.target.value, e.target); } catch (err) { console.error(err); toast('Something went wrong: ' + err.message); } }
});

// Field taps (pointerdown so it feels instant)
document.addEventListener('pointerdown', e => {
  const svg = e.target.closest && e.target.closest('svg[data-field]');
  if (!svg || !ui.flow) return;
  const ctm = svg.getScreenCTM();
  if (!ctm) return;
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  ui.flow.spray = { x: clamp01(pt.x / FW), y: clamp01(pt.y / FH) };
  if (ui.flow.stage === 'field') ui.flow.stage = 'contact';
  render();
});

// Typing: notes save as you type; search boxes filter in place (no re-render, keeps the keyboard up)
let noteTimer = null;
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.note) {
    const k = t.dataset.note;
    if (t.value.trim()) notes[k] = t.value; else delete notes[k];
    notesT[k] = Date.now();
    clearTimeout(noteTimer);
    noteTimer = setTimeout(saveNotes, 300);
    return;
  }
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
document.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.note) { clearTimeout(noteTimer); saveNotes(); if (ui.tab === 'chart' && $('#modal').hidden) render(); } });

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
{
  const cur = lsGet(K.current, null);
  const g = (cur && loadGame(cur)) || loadGame(latestGameId());
  setGame(g || null);
}
render();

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
  try {
    const txt = await (await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' })).text();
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
    render();
  } catch (e) {
    if (manual) toast('No internet here — check for updates when you have a connection');
  }
}
async function updateApp() {
  if (ui.flow) { toast('Finish or cancel the ball in play first'); return; }
  if (!navigator.onLine) { toast('Update needs internet — your games are safe, try again with a connection'); return; }
  if (!confirm('Update the app now? It reloads in a few seconds. Your games, notes and settings stay on this iPad.')) return;
  toast('Updating…');
  try {
    // Pull every file fresh from the website first, so nothing old is reused.
    const files = ['./', 'index.html', 'app.css', 'core.js', 'xlsx.js', 'views.js', 'app.js', 'manifest.webmanifest', 'sw.js'];
    await Promise.all(files.map(f => fetch(f, { cache: 'reload' })));
  } catch (e) { toast('Update needs internet — nothing changed'); return; }
  try {
    if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    if (window.caches) for (const k of await caches.keys()) if (k.startsWith('dugout-spray')) await caches.delete(k);
  } catch (e) { /* keep going: a reload still picks up the fresh files */ }
  location.replace(location.pathname + '?updated=' + Date.now());
}

const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]sw=1/.test(location.search);
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !isLocal) {
  const announceOffline = () => offlineReady().then(ok => {
    if (ok && settings.offlineReadyFor !== VERSION) {
      settings.offlineReadyFor = VERSION; saveSettings();
      toast('Saved on this iPad: the app now opens with no internet ✓');
    }
    if (ui.tab === 'games') updateOfflineStatus();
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

/* Dugout Spray — shared views (field, scout card, tables), the Ask tab, the Teams tab,
   and the Excel workbook builder. Uses names from core.js; `ui` comes from app.js. */
'use strict';

/* ---------------- field ---------------- */
function fieldSVG(dots, opts) {
  opts = opts || {};
  const p = [];
  p.push(`<svg class="field" viewBox="0 0 ${FW} ${FH}" preserveAspectRatio="xMidYMid meet" ${opts.interactive ? 'data-field="1"' : ''}>`);
  p.push(`<rect class="f-bg" x="0" y="0" width="${FW}" height="${FH}"/>`);
  p.push(`<path class="f-grass" d="M50 78 L3.33 31.33 A66 66 0 0 1 96.67 31.33 Z"/>`);
  p.push(`<path class="f-dirt" d="M50 81 L27 58 A32 32 0 0 1 73 58 Z"/>`);
  p.push(`<circle class="f-dirt" cx="50" cy="78" r="3.4"/>`);
  p.push(`<polygon class="f-infgrass" points="50,75.4 60.6,65.3 50,54.7 39.4,65.3"/>`);
  p.push(`<circle class="f-dirt" cx="50" cy="65.9" r="1.9"/>`);
  p.push(`<line class="f-guide" x1="41.98" y1="48.06" x2="32.92" y2="14.25"/><line class="f-guide" x1="58.02" y1="48.06" x2="67.08" y2="14.25"/>`);
  p.push(`<line class="f-line" x1="50" y1="78" x2="3.33" y2="31.33"/><line class="f-line" x1="50" y1="78" x2="96.67" y2="31.33"/>`);
  p.push(`<path class="f-fence" d="M3.33 31.33 A66 66 0 0 1 96.67 31.33"/>`);
  for (const [x, y] of [[62.7, 65.3], [50, 52.6], [37.3, 65.3]]) {
    p.push(`<rect class="f-base" x="${x - 0.9}" y="${y - 0.9}" width="1.8" height="1.8" transform="rotate(45 ${x} ${y})"/>`);
  }
  p.push(`<polygon class="f-base" points="49,77.3 51,77.3 51,78.3 50,79.2 49,78.3"/>`);
  p.push(`<text class="f-lbl" x="19" y="34">LF</text><text class="f-lbl" x="50" y="20">CF</text><text class="f-lbl" x="81" y="34">RF</text>`);
  for (const d of dots) {
    const cx = (d.x * FW).toFixed(2), cy = (d.y * FH).toFixed(2);
    const col = CONTACT_COLOR[d.contact] || 'var(--muted)';
    const cls = `dot ${d.hit ? 'hit' : 'out'} ${d.past ? 'past' : ''}`;
    const style = d.hit ? `fill:${col}` : `stroke:${col}`;
    p.push(`<circle class="${cls}" cx="${cx}" cy="${cy}" r="${d.past ? 1.6 : 2.1}" style="${style}"><title>${esc(d.title || '')}</title></circle>`);
    if (d.n && !d.past) p.push(`<text class="dotn" x="${cx}" y="${cy}" style="fill:${d.hit ? '#fff' : col}">${d.n}</text>`);
  }
  if (opts.pending) p.push(`<circle class="pending" cx="${(opts.pending.x * FW).toFixed(2)}" cy="${(opts.pending.y * FH).toFixed(2)}" r="2.4"/>`);
  p.push('</svg>');
  return p.join('');
}
function legendHTML() {
  return `<div class="legend">${CONTACTS.map(c => `<span><i style="background:${c.color}"></i>${c.k}</span>`).join('')}<span>● hit ○ out</span></div>`;
}
function dotFromAB(ab, g, n, past) {
  const sp = ab.end && ab.end.spray;
  if (!sp) return null;
  const date = g ? fmtDate(g.date) + ' ' : '';
  return { x: sp.x, y: sp.y, contact: ab.end.contact, hit: isHit(ab) || ab.end.result === 'ROE', n, past, title: `${date}${endLabel(ab)} on ${lastCode(ab)}` };
}
function sprayBlock(recs, cls) {
  const dots = recs.map(r => dotFromAB(r.ab, r.g, 0, false)).filter(Boolean);
  return `<div class="fieldWrap ${cls || 'sprayBig'}">${fieldSVG(dots)}${legendHTML()}${dots.length ? '' : '<div class="fieldMsg muted-msg">No balls in play yet</div>'}</div>`;
}

/* ---------------- small builders ---------------- */
function statBoxes(list) {
  return `<div class="stats">${list.map(([k, v]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('')}</div>`;
}
function table(head, rows, cls) {
  return `<div class="tblWrap"><table class="t ${cls || ''}"><tr>${head.map(h => `<th class="${/^[<]?(Pitch|Hitter|Pitcher|Date|Opponent|Sequence|Pitches|Result|Count|Game)\b/.test(h) ? 'tl' : ''}">${h}</th>`).join('')}</tr>${rows.join('')}</table></div>`;
}
function seqHTML(ab) {
  return ab.pitches.map(p => `<span class="sq"><b>${esc(p.code)}</b><span class="r${p.r}">${PR_SHORT[p.r]}</span></span>`).join(' ');
}
function hitterSummaryBoxes(S, bats) {
  const dirs = bats === 'S' ? [['Left', S.dirs.Left], ['Middle', S.dirs.Middle], ['Right', S.dirs.Right]] : [['Pull', S.dirs.Pull], ['Middle', S.dirs.Middle], ['Oppo', S.dirs.Oppo]];
  return statBoxes([
    ['AVG', `${avg3(S.h, S.ab)} <small>${S.h}-${S.ab}</small>`],
    ['K', S.k], ['BB/HBP', S.bb + S.hbp], ['XBH', S.d2 + S.d3 + S.hr],
    ['GB', S.con.GB], ['LD', S.con.LD], ['FB/PU', S.con.FB + S.con.PU],
    ...dirs.map(([k, v]) => [k, pctStr(v, S.sprayN)]),
    ['1st-pitch swing', pctStr(S.fpSwing, S.fpN)], ['Whiff%', pctStr(S.whiffs, S.swings)]
  ]);
}
function hitterPitchTable(T) {
  if (!T.length) return '<div class="muted">No pitches yet.</div>';
  return table(['Pitch', 'Seen', 'Swing%', 'Miss', 'Foul', 'Called K/str', 'Hits', 'Outs', 'K'],
    T.map(t => `<tr><td>${esc(t.code)}</td><td>${t.n}</td><td>${pctStr(t.SS + t.F + t.X, t.n)}</td><td>${t.SS || ''}</td><td>${t.F || ''}</td><td>${t.CS || ''}</td>
      <td class="${t.hits ? 'bad' : ''}">${t.hits || ''}</td><td class="${t.outs ? 'good' : ''}">${t.outs || ''}</td><td>${t.k || ''}</td></tr>`));
}
function pitcherPitchTable(T) {
  if (!T.length) return '<div class="muted">No pitches yet.</div>';
  const total = T.reduce((n, t) => n + t.n, 0);
  return table(['Pitch', 'Thrown', 'Usage', 'Strike%', 'Whiff%', 'In play', 'Hits', 'GB%', 'K', 'BB/HBP'],
    T.map(t => `<tr><td>${esc(t.code)}</td><td>${t.n}</td><td>${pctStr(t.n, total)}</td><td>${pctStr(t.n - t.B - t.HBP, t.n)}</td>
      <td>${pctStr(t.SS, t.SS + t.F + t.X)}</td><td>${t.ipEnd}</td><td class="${t.hits ? 'bad' : ''}">${t.hits}</td><td>${pctStr(t.gb, t.ipEnd)}</td><td>${t.k}</td><td>${t.bb}</td></tr>`));
}
function mixRow(label, items, codes, cls) {
  const n = items.length;
  const by = {};
  for (const x of items) by[x.p.code] = (by[x.p.code] || 0) + 1;
  let top = null, topN = 0;
  for (const c of codes) if ((by[c] || 0) > topN) { top = c; topN = by[c]; }
  const strikes = items.filter(x => isStrike(x.p.r)).length;
  const cells = codes.map(c => {
    const k = by[c] || 0;
    const pc = pct(k, n);
    const bg = k ? `background:rgba(var(--accent-rgb),${(0.08 + (pc / 100) * 0.6).toFixed(2)})` : '';
    return `<td class="cell ${c === top && n ? 'top' : ''}" style="${bg}">${k ? `<b>${pc}%</b><small>${k}</small>` : '<small class="muted">·</small>'}</td>`;
  }).join('');
  return `<tr class="${cls || ''}"><td>${label}</td>${cells}<td><b>${n}</b></td><td>${n ? pct(strikes, n) + '%' : '—'}</td></tr>`;
}
function mixTable(precs, onlyCounts) {
  if (!precs.length) return '<div class="muted">No pitches for this selection yet.</div>';
  const codes = codeOrder(precs);
  const key = x => `${x.p.b}-${x.p.s}`;
  const counts = onlyCounts || COUNTS;
  let body = counts.map(c => mixRow(c, precs.filter(x => key(x) === c), codes)).join('');
  if (!onlyCounts) {
    body += COUNT_GROUPS.map(gp => mixRow(gp.label, precs.filter(x => gp.test(x.p.b, x.p.s)), codes, 'grp')).join('');
    body += mixRow('All counts', precs, codes, 'grp');
  }
  return `<div class="tblWrap"><table class="t"><tr><th class="tl">Count</th>${codes.map(c => `<th>${esc(c)}</th>`).join('')}<th>Total</th><th>Strike%</th></tr>${body}</table></div>`;
}
function abTable(recs, opts) {
  opts = opts || {};
  if (!recs.length) return '<div class="muted">No at-bats yet.</div>';
  const rows = recs.slice().reverse().map(r => `<tr>
      ${opts.hitter ? `<td class="tl">${esc(r.hname)}</td>` : ''}
      ${opts.date ? `<td class="tl">${esc(fmtDate(r.g.date))}${opts.opp ? ' vs ' + esc(r.opp) : ''}</td>` : ''}
      <td>${inningLabel(r.ab.inning)}</td>
      ${opts.pitcher === false ? '' : `<td class="tl">${esc(r.pname)}</td>`}
      <td class="tl wrap">${seqHTML(r.ab)}</td>
      <td class="tl"><b class="${isHit(r.ab) ? 'bad' : isOutAB(r.ab) ? 'good' : ''}">${esc(endLabel(r.ab))}</b></td>
    </tr>`);
  const head = [];
  if (opts.hitter) head.push('Hitter');
  if (opts.date) head.push('Date');
  head.push('Inn');
  if (opts.pitcher !== false) head.push('Pitcher');
  head.push('Sequence', 'Result');
  return table(head, rows);
}
function tipsHTML(tips) {
  return `<ul class="tips">${tips.map(t => `<li class="${t.kind}">${t.text}</li>`).join('')}</ul>`;
}
// The in-game "what have we done / how do we get them out" card
function scoutHTML(recs, precs, opts) {
  opts = opts || {};
  const { S, T, tips } = scoutPlan(recs, precs);
  const games = S.games;
  const head = S.pa
    ? `vs our pitching: <b>${S.h}-for-${S.ab}</b>${S.k ? ` · ${S.k} K` : ''}${S.bb + S.hbp ? ` · ${S.bb + S.hbp} BB/HBP` : ''}${S.d2 + S.d3 + S.hr ? ` · ${S.d2 + S.d3 + S.hr} XBH` : ''} <span class="muted">(${games} game${games === 1 ? '' : 's'}, ${S.pitches} pitches)</span>`
    : '<span class="muted">No completed at-bats yet</span>';
  return `<div class="scout">
    <div class="scoutHead">${head}</div>
    <div class="secTitle">How to get this hitter out</div>
    ${tipsHTML(tips)}
    <div class="secTitle">Each pitch vs this hitter</div>
    ${hitterPitchTable(T)}
    <div class="secTitle">What we've thrown (newest first)</div>
    ${abTable(recs, { date: opts.dates !== false })}
  </div>`;
}
function hitterRowsTable(groups, opts) {
  opts = opts || {};
  if (!groups.length) return '<div class="muted">No hitters yet.</div>';
  const rows = groups.map(gr => {
    const S = hitterSummary(gr.recs);
    const last = gr.recs.filter(r => r.ab.end && r.ab.end.type !== 'NR').slice(-1)[0];
    const link = opts.link ? `data-a="openHitter" data-k="${esc(gr.hkey)}" data-opp="${esc(gr.opp)}"` : '';
    return `<tr ${link} class="${opts.link ? 'click' : ''}">
      <td>${gr.slot < 99 ? gr.slot : ''}</td><td class="tl"><b>${esc(gr.name)}</b> <span class="muted">${esc(gr.bats)}${gr.pos ? ' · ' + esc(gr.pos) : ''}</span></td>
      <td>${S.pa}</td><td>${S.h}-${S.ab}</td><td>${avg3(S.h, S.ab)}</td><td>${S.d2 + S.d3 + S.hr}</td><td>${S.k}</td><td>${S.bb + S.hbp}</td>
      <td>${pctStr(S.con.GB, S.ipN)}</td><td>${gr.bats === 'S' ? '—' : pctStr(S.dirs.Pull, S.sprayN)}</td>
      <td class="tl">${last ? esc(endLabel(last.ab)) + ' on ' + esc(lastCode(last.ab)) : ''}</td></tr>`;
  });
  return table(['#', 'Hitter', 'PA', 'H-AB', 'AVG', 'XBH', 'K', 'BB', 'GB%', 'Pull%', 'Last'], rows);
}

/* ---------------- Ask tab ---------------- */
const QUESTIONS = [
  { id: 'getout', grp: 'hitter', q: 'How do we get this hitter out?', k: 'plan out approach attack scout beat strategy pitch to' },
  { id: 'today', grp: 'hitter', q: 'What has this hitter done today?', k: 'today at-bats results this game' },
  { id: 'history', grp: 'hitter', q: 'Every at-bat we have on this hitter', k: 'history all at-bats sequences past games log' },
  { id: 'spray', grp: 'hitter', q: 'Where does this hitter hit the ball?', k: 'spray pull oppo shift ground fly location defense positioning' },
  { id: 'bypitch', grp: 'hitter', q: 'How does this hitter handle each pitch?', k: 'pitch types fastball curve slider change swing miss chase' },
  { id: 'first', grp: 'hitter', q: 'What does this hitter do on the first pitch?', k: 'first pitch swing take 0-0 aggressive' },
  { id: 'twostrike', grp: 'hitter', q: 'What gets this hitter with two strikes?', k: 'two strikes 2 strike putaway put away strikeout k' },
  { id: 'pcount', grp: 'pitcher', q: "What's our pitcher's pitch count and line?", k: 'pitch count strikes line walks innings tired how many' },
  { id: 'pmix', grp: 'pitcher', q: 'What has our pitcher thrown in each count?', k: 'count mix sequence tendencies predictable' },
  { id: 'incount', grp: 'pitcher', q: 'What do we throw in a specific count?', k: 'count 0-0 1-0 0-1 2-0 1-1 0-2 3-0 2-1 1-2 3-1 2-2 3-2 full' },
  { id: 'working', grp: 'pitcher', q: "Which of our pitcher's pitches are working?", k: 'working best strike whiff hits allowed effective' },
  { id: 'lineup', grp: 'team', q: 'How has their lineup done?', k: 'lineup team hitters box score' },
  { id: 'hurting', grp: 'team', q: 'Who is hurting us?', k: 'dangerous hits hot best hitters damage' },
  { id: 'teamspray', grp: 'team', q: 'Team spray chart', k: 'team spray shift defense positioning where' }
];
const GRP_LABEL = { hitter: 'About a hitter', pitcher: 'About our pitcher', team: 'About their team' };

function askScopeGames() {
  const a = ui.ask;
  if (a.scope === 'game') return [game];
  if (a.scope === 'opp') return teamGames(game.opponent);
  return allGames();
}
function askScopeLabel() {
  const a = ui.ask;
  if (a.scope === 'game') return 'today';
  if (a.scope === 'opp') return `all games vs ${game.opponent}`;
  return 'all games';
}
function renderAsk() {
  if (!game) return noGameHTML('Open a game to ask questions about it.');
  const a = ui.ask;
  if (!a.hid || !game.hitters[a.hid]) a.hid = curBid(game);
  if (!a.pkey) a.pkey = norm(pitcherName(game, game.pitcherId));
  const ids = game.order.slice();
  for (const id of Object.keys(game.hitters)) if (!ids.includes(id) && game.atBats.some(x => x.batterId === id)) ids.push(id);
  const hOpts = ids.map(id => { const h = hitter(game, id); const s = game.order.indexOf(id); return `<option value="${id}" ${id === a.hid ? 'selected' : ''}>${s >= 0 ? s + 1 + '. ' : 'Former: '}${esc(h.name)}</option>`; }).join('');
  const pitchers = new Map();
  for (const g of allGames()) for (const p of g.pitchers) pitchers.set(norm(p.name), p.name);
  const pOpts = [...pitchers.entries()].map(([k, v]) => `<option value="${esc(k)}" ${k === a.pkey ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const scopes = [['game', 'Today'], ['opp', `All vs ${game.opponent}`], ['all', 'Season']]
    .map(([k, l]) => `<button class="${a.scope === k ? 'on' : ''}" data-a="askScope" data-v="${k}">${esc(l)}</button>`).join('');
  const qList = ['hitter', 'pitcher', 'team'].map(gp => `<div class="qGroup" data-group><div class="secTitle">${GRP_LABEL[gp]}</div>
      ${QUESTIONS.filter(q => q.grp === gp).map(q => `<button class="btn qbtn ${a.q === q.id ? 'on' : ''}" data-a="askQ" data-v="${q.id}" data-search="${esc((q.q + ' ' + q.k).toLowerCase())}">${esc(q.q)}</button>`).join('')}</div>`).join('');
  return `<div class="ask">
    <div class="askBar card">
      <div class="askSel"><label class="f">Hitter</label><select class="inp" data-change="askHitter">${hOpts}</select></div>
      <div class="askSel"><label class="f">Our pitcher</label><select class="inp" data-change="askPitcher">${pOpts}</select></div>
      <div class="askSel"><label class="f">Look at</label><div class="seg">${scopes}</div></div>
      <button class="btn sm" data-a="askNow" title="Jump to the hitter and pitcher in the game right now">↺ Current batter</button>
    </div>
    <aside class="qList" data-keep="qlist">
      <input class="inp" placeholder="Search questions: first pitch, two strikes, pitch count…" data-filter=".qList" value="" autocomplete="off" />
      ${qList}
      <div class="muted small qEmpty" hidden>No question matches. Try fewer words.</div>
    </aside>
    <section class="answer" data-keep="answer">${renderAnswer()}</section>
  </div>`;
}
function renderAnswer() {
  const a = ui.ask;
  const q = QUESTIONS.find(x => x.id === a.q) || QUESTIONS[0];
  const g = game;
  const h = hitter(g, a.hid);
  const scope = askScopeLabel();
  let title = esc(q.q), body = '';
  const hData = (sc) => {
    const games = sc === 'game' ? [g] : teamGames(g.opponent);
    const key = hkey(g, a.hid);
    const { abs, pitches } = collect(games);
    return { recs: abs.filter(r => r.hkey === key), precs: pitches.filter(x => x.hkey === key) };
  };
  const hScope = a.scope === 'game' ? 'game' : 'opp';
  const hScopeLabel = hScope === 'game' ? 'today' : `all games vs ${g.opponent}`;
  const pData = () => collect(askScopeGames()).pitches.filter(x => x.pkey === a.pkey);
  const pName = (() => { for (const gg of allGames()) for (const p of gg.pitchers) if (norm(p.name) === a.pkey) return p.name; return '?'; })();

  if (q.grp === 'hitter') {
    const { recs, precs } = q.id === 'today' ? hData('game') : hData(hScope);
    title = `${esc(q.q.replace('this hitter', h.name))} <span class="muted">· ${q.id === 'today' ? 'today' : hScopeLabel}</span>`;
    if (q.id === 'getout') body = scoutHTML(recs, precs);
    else if (q.id === 'today') body = `<div class="scoutHead">${esc(lineFor(recs.map(r => r.ab)))}</div>${abTable(recs)}`;
    else if (q.id === 'history') body = abTable(recs, { date: true });
    else if (q.id === 'spray') body = hitterSummaryBoxes(hitterSummary(recs), h.bats) + sprayBlock(recs);
    else if (q.id === 'bypitch') body = hitterPitchTable(byPitch(precs));
    else if (q.id === 'first') {
      const first = precs.filter(x => x.i === 0);
      const sw = first.filter(x => SWING.has(x.p.r)).length;
      body = `<div class="scoutHead">Swung at <b>${sw} of ${first.length}</b> first pitches (${pctStr(sw, first.length)}).</div>
        ${table(['Pitch', 'Result', 'Date', 'Inn'], first.slice().reverse().map(x => `<tr><td class="tl">${esc(x.p.code)}</td><td class="tl">${PR_LABEL[x.p.r]}${x.last && x.ab.end ? ' → ' + esc(endLabel(x.ab)) : ''}</td><td class="tl">${esc(fmtDate(x.g.date))}</td><td>${inningLabel(x.ab.inning)}</td></tr>`))}`;
    } else if (q.id === 'twostrike') {
      const two = precs.filter(x => x.p.s === 2);
      const ks = two.filter(x => x.last && x.ab.end && x.ab.end.type === 'K').map(x => x.p.code);
      body = `<div class="scoutHead">${two.length} two-strike pitches seen. ${ks.length ? `Strikeouts on: <b>${esc(tally(ks))}</b>` : 'No strikeouts yet.'}</div>${hitterPitchTable(byPitch(two))}`;
    }
  } else if (q.grp === 'pitcher') {
    const precs = pData();
    title = `${esc(q.q.replace("our pitcher's", pName + "'s").replace('our pitcher', pName))} <span class="muted">· ${scope}</span>`;
    if (q.id === 'pcount') {
      const P = pitcherSummary(precs);
      const byInn = new Map();
      for (const x of precs) { const k = x.g.id + '|' + x.ab.inning; byInn.set(k, (byInn.get(k) || 0) + 1); }
      body = statBoxes([['Pitches', P.n], ['Strike%', pctStr(P.strikes, P.n)], ['1st-pitch K%', pctStr(P.fpS, P.fpN)], ['IP (outs)', P.ip], ['Batters', P.bf], ['K', P.k], ['BB', P.bb], ['HBP', P.hbp], ['Hits', P.h], ['Whiff%', pctStr(P.whiffs, P.swings)]]) +
        (a.scope === 'game' ? `<div class="secTitle" style="margin-top:12px">Pitches by inning</div>${table(['Inning', 'Pitches'], [...byInn.entries()].map(([k, n]) => `<tr><td>${inningLabel(+k.split('|')[1])}</td><td>${n}</td></tr>`))}` : '');
    } else if (q.id === 'pmix') body = mixTable(precs);
    else if (q.id === 'working') body = pitcherPitchTable(byPitch(precs));
    else if (q.id === 'incount') {
      const chips = COUNTS.map(c => `<button class="${a.count === c ? 'on' : ''}" data-a="askCount" data-v="${c}">${c}</button>`).join('');
      const inC = precs.filter(x => `${x.p.b}-${x.p.s}` === a.count);
      title = `What does ${esc(pName)} throw at ${a.count}? <span class="muted">· ${scope}</span>`;
      body = `<div class="seg wrapSeg" style="margin-bottom:10px">${chips}</div>${mixTable(inC, [a.count])}<div class="secTitle" style="margin-top:12px">What happened on those pitches</div>${pitcherPitchTable(byPitch(inC))}`;
    }
  } else {
    const games = a.scope === 'game' ? [g] : teamGames(g.opponent);
    const { abs } = collect(games);
    const sl = a.scope === 'game' ? 'today' : `all games vs ${g.opponent}`;
    title = `${esc(q.q.replace('their', g.opponent + "'s"))} <span class="muted">· ${sl}</span>`;
    const groups = groupHitters(abs).sort((x, y) => x.slot - y.slot);
    if (q.id === 'lineup') body = hitterRowsTable(groups, { link: true });
    else if (q.id === 'hurting') {
      const ranked = groups.map(gr => ({ gr, S: hitterSummary(gr.recs) })).filter(x => x.S.h || x.S.con.LD)
        .sort((x, y) => (y.S.h * 2 + y.S.d2 + y.S.d3 * 2 + y.S.hr * 3 + y.S.con.LD) - (x.S.h * 2 + x.S.d2 + x.S.d3 * 2 + x.S.hr * 3 + x.S.con.LD));
      body = ranked.length ? hitterRowsTable(ranked.map(x => x.gr), { link: true }) : '<div class="muted">Nobody has hurt us yet.</div>';
    } else if (q.id === 'teamspray') body = hitterSummaryBoxes(hitterSummary(abs), 'R') + sprayBlock(abs);
  }
  return `<div class="card"><h2 class="ansTitle">${title}</h2><div class="ansBody">${body}</div></div>`;
}

/* ---------------- Teams tab ---------------- */
function teamIndex() {
  const opps = new Map();
  for (const s of sortGames(allGames())) {
    const k = norm(s.opponent);
    if (!opps.has(k)) opps.set(k, { key: k, name: s.opponent, games: [] });
    opps.get(k).games.push(s);
  }
  const pitchers = new Map();
  for (const g of allGames()) for (const p of g.pitchers) {
    const k = norm(p.name);
    if (!pitchers.has(k)) pitchers.set(k, { key: k, name: p.name, n: 0 });
    pitchers.get(k).n += g.atBats.reduce((c, ab) => c + ab.pitches.filter(x => x.pid === p.id).length, 0);
  }
  return { opps: [...opps.values()], pitchers: [...pitchers.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}
function renderTeams() {
  const T = ui.teams;
  const { opps, pitchers } = teamIndex();
  if (!opps.length && !pitchers.length) return noGameHTML('No games saved yet.');
  if (!T.sel) T.sel = game ? { t: 'team', k: norm(game.opponent) } : { t: 'pitcher', k: 'all' };
  const sel = T.sel;
  const selTeam = sel.t === 'team' ? sel.k : sel.t === 'hitter' ? norm(sel.opp) : null;
  const side = `
    <input class="inp" placeholder="Find a player or team…" data-filter=".tside" autocomplete="off" />
    <div class="secTitle">Our pitchers</div>
    <button class="btn side ${sel.t === 'pitcher' && sel.k === 'all' ? 'on' : ''}" data-a="teamSel" data-t="pitcher" data-k="all" data-search="all pitchers staff"><span>All pitchers</span></button>
    ${pitchers.map(p => `<button class="btn side ${sel.t === 'pitcher' && sel.k === p.key ? 'on' : ''}" data-a="teamSel" data-t="pitcher" data-k="${esc(p.key)}" data-search="${esc(p.key)}"><span class="ell">${esc(p.name)}</span><span class="muted small">${p.n} p</span></button>`).join('')}
    <div class="secTitle">Opponents</div>
    ${opps.map(o => {
      const open = selTeam === o.key;
      const hitters = groupHitters(collect(o.games).abs).filter(gr => !isPlaceholder(gr.name)).sort((a, b) => a.slot - b.slot || a.name.localeCompare(b.name));
      return `<button class="btn side ${sel.t === 'team' && sel.k === o.key ? 'on' : ''}" data-a="teamSel" data-t="team" data-k="${esc(o.key)}" data-search="${esc(o.key + ' ' + hitters.map(h => norm(h.name)).join(' '))}"><span class="ell"><b>${esc(o.name)}</b></span><span class="muted small">${o.games.length} g</span></button>
        <div class="sideKids" ${open ? '' : 'data-collapsed'}>${hitters.map(h => `<button class="btn side kid ${sel.t === 'hitter' && sel.k === h.hkey ? 'on' : ''}" data-a="openHitter" data-k="${esc(h.hkey)}" data-opp="${esc(o.name)}" data-search="${esc(norm(h.name) + ' ' + o.key)}"><span class="ell">${h.slot < 99 ? h.slot + '. ' : ''}${esc(h.name)}</span><span class="muted small">${esc(h.bats)}</span></button>`).join('')}</div>`;
    }).join('')}
    <div class="muted small qEmpty" hidden>Nothing matches.</div>`;
  let main = '';
  if (sel.t === 'pitcher') main = renderPitcherPage(sel.k, opps);
  else if (sel.t === 'team') main = renderTeamPage(sel.k, opps);
  else main = renderHitterPage(sel.k, sel.opp);
  return `<div class="teams"><aside class="tside" data-keep="tside">${side}</aside><section class="tmain" data-keep="tmain">${main}</section></div>`;
}
function scopeSelect(change, value, options) {
  return `<select class="inp" data-change="${change}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}
function renderPitcherPage(pk, opps) {
  const T = ui.teams;
  const gamesAll = sortGames(allGames());
  const options = [['all', 'All games'], ...opps.map(o => ['opp:' + o.key, 'All vs ' + o.name]), ...gamesAll.map(g => ['game:' + g.id, `${fmtDate(g.date)} vs ${g.opponent}`])];
  const sc = T.pscope;
  const games = sc === 'all' ? gamesAll : sc.startsWith('opp:') ? gamesAll.filter(g => norm(g.opponent) === sc.slice(4)) : gamesAll.filter(g => g.id === sc.slice(5));
  let precs = collect(games).pitches;
  if (pk !== 'all') precs = precs.filter(x => x.pkey === pk);
  if (T.hand !== 'all') precs = precs.filter(x => x.bats === T.hand);
  const name = pk === 'all' ? 'All pitchers' : (precs[0] && precs[0].pname) || pk;
  const P = pitcherSummary(precs);
  const hands = [['all', 'All hitters'], ['R', 'vs RHH'], ['L', 'vs LHH'], ['S', 'vs Switch']].map(([k, l]) => `<button class="${T.hand === k ? 'on' : ''}" data-a="teamHand" data-v="${k}">${l}</button>`).join('');
  const glog = sortGames(games).map(g => {
    const ps = precs.filter(x => x.g.id === g.id);
    if (!ps.length) return '';
    const S = pitcherSummary(ps);
    return `<tr><td class="tl">${esc(fmtDate(g.date))} vs ${esc(g.opponent)}</td><td>${S.n}</td><td>${pctStr(S.strikes, S.n)}</td><td>${S.ip}</td><td>${S.bf}</td><td>${S.k}</td><td>${S.bb + S.hbp}</td><td>${S.h}</td></tr>`;
  }).filter(Boolean);
  return `<div class="pageHead"><h2>${esc(name)}</h2><div class="row noprint">${scopeSelect('teamPScope', sc, options)}<div class="seg">${hands}</div><button class="btn sm" data-a="print">Print / PDF</button><button class="btn sm" data-a="saveReport" title="Save this report as a file to Drive or Files">Save as file</button></div></div>
    ${statBoxes([['Pitches', P.n], ['Strike%', pctStr(P.strikes, P.n)], ['1st-pitch K%', pctStr(P.fpS, P.fpN)], ['IP', P.ip], ['K', P.k], ['BB/HBP', P.bb + P.hbp], ['Hits', P.h], ['Whiff%', pctStr(P.whiffs, P.swings)], ['Games', P.games]])}
    <div class="card"><h2>What we throw in each count</h2><p class="muted small">Row = count before the pitch. Outlined = most-used pitch.</p>${mixTable(precs)}</div>
    <div class="card"><h2>How each pitch did</h2>${pitcherPitchTable(byPitch(precs))}</div>
    <div class="card"><h2>Game log</h2>${glog.length ? table(['Game', 'Pitches', 'Strike%', 'IP', 'Batters', 'K', 'BB/HBP', 'H'], glog) : '<div class="muted">No games.</div>'}</div>`;
}
function renderTeamPage(tk, opps) {
  const o = opps.find(x => x.key === tk);
  if (!o) return '<div class="empty">Team not found.</div>';
  const T = ui.teams;
  const options = [['all', `All ${o.games.length} games`], ...o.games.map(g => ['game:' + g.id, `${fmtDate(g.date)}`])];
  const sc = T.tscope.startsWith('game:') && o.games.some(g => 'game:' + g.id === T.tscope) ? T.tscope : 'all';
  const games = sc === 'all' ? o.games : o.games.filter(g => 'game:' + g.id === sc);
  const { abs, pitches } = collect(games);
  const groups = groupHitters(abs).sort((a, b) => a.slot - b.slot || a.name.localeCompare(b.name));
  const S = hitterSummary(abs);
  const nk = teamNoteKey(o.name);
  return `<div class="pageHead"><h2>${esc(o.name)}</h2><div class="row noprint">${scopeSelect('teamTScope', sc, options)}
      <button class="btn sm" data-a="rosterOpen" data-t="${esc(o.name)}">Roster</button><button class="btn sm" data-a="exportTeam" data-k="${esc(o.key)}">Excel for ${esc(o.name)}</button><button class="btn sm" data-a="print">Print / PDF</button><button class="btn sm" data-a="saveReport" title="Save this report as a file to Drive or Files">Save as file</button></div></div>
    ${statBoxes([['Games', games.length], ['PA', S.pa], ['AVG', avg3(S.h, S.ab)], ['K', S.k], ['BB/HBP', S.bb + S.hbp], ['XBH', S.d2 + S.d3 + S.hr], ['GB%', pctStr(S.con.GB, S.ipN)], ['1st-pitch swing', pctStr(S.fpSwing, S.fpN)], ['Whiff%', pctStr(S.whiffs, S.swings)]])}
    <div class="card"><h2>Hitters</h2><p class="muted small noprint">Tap a hitter for the full scouting card.</p>${hitterRowsTable(groups, { link: true })}</div>
    <div class="grid2">
      <div class="card"><h2>Team spray</h2>${sprayBlock(abs, 'sprayMid')}</div>
      <div class="card"><h2>How each of our pitches did vs them</h2>${pitcherPitchTable(byPitch(pitches))}
        <div class="secTitle" style="margin-top:12px">Team notes</div>
        <textarea class="note" data-note="${esc(nk)}" placeholder="Bunts a lot, runs on first move…">${esc(notes[nk] || '')}</textarea></div>
    </div>
    <div class="printOnly">${groups.filter(gr => !isPlaceholder(gr.name)).map(gr => {
      const precs = pitches.filter(x => x.hkey === gr.hkey);
      return `<div class="card printCard"><h2>${gr.slot < 99 ? gr.slot + '. ' : ''}${esc(gr.name)} <span class="tag">${esc(gr.bats)}</span></h2>
        <div class="printGrid">${sprayBlock(gr.recs, 'sprayPrint')}<div>${scoutHTML(gr.recs, precs)}</div></div></div>`;
    }).join('')}</div>`;
}
function renderHitterPage(hk, oppName) {
  const T = ui.teams;
  const games = teamGames(oppName);
  const { abs, pitches } = collect(games);
  let recs = abs.filter(r => r.hkey === hk);
  let precs = pitches.filter(x => x.hkey === hk);
  if (!recs.length) return '<div class="empty">No at-bats for this hitter.</div>';
  const gameIds = [...new Set(recs.map(r => r.g.id))];
  const options = [['all', 'All games vs ' + oppName], ...sortGames(gameIds.map(id => loadGame(id)).filter(Boolean)).map(g => ['game:' + g.id, fmtDate(g.date)])];
  const sc = options.some(o => o[0] === T.hscope) ? T.hscope : 'all';
  if (sc !== 'all') { recs = recs.filter(r => 'game:' + r.g.id === sc); precs = precs.filter(x => 'game:' + x.g.id === sc); }
  const r0 = recs[recs.length - 1] || abs.find(r => r.hkey === hk);
  const name = r0.hname, bats = r0.bats;
  const nk = hitterNoteKey(oppName, name);
  return `<div class="pageHead"><h2>${r0.num ? '#' + esc(r0.num) + ' ' : ''}${esc(name)} <span class="tag">${esc(bats)}</span> <span class="muted small">${esc(oppName)}</span></h2>
      <div class="row noprint"><button class="btn sm" data-a="teamSel" data-t="team" data-k="${esc(norm(oppName))}">← ${esc(oppName)}</button>${scopeSelect('teamHScope', sc, options)}<button class="btn sm" data-a="print">Print / PDF</button><button class="btn sm" data-a="saveReport" title="Save this report as a file to Drive or Files">Save as file</button></div></div>
    ${hitterSummaryBoxes(hitterSummary(recs), bats)}
    <div class="grid2">
      <div class="card"><h2>Spray</h2>${sprayBlock(recs, 'sprayMid')}</div>
      <div class="card"><h2>Scouting notes</h2><p class="muted small">Kept for every game vs ${esc(oppName)}.</p>
        <textarea class="note" data-note="${esc(nk)}" style="min-height:140px" placeholder="Hunts first-pitch fastball, will bunt with runner on…">${esc(notes[nk] || '')}</textarea></div>
    </div>
    <div class="card">${scoutHTML(recs, precs)}</div>`;
}

/* ---------------- Excel workbook ---------------- */
function buildWorkbook(games, scopeLabel) {
  const { abs, pitches } = collect(sortGames(games).reverse());
  const sheets = [];
  sheets.push({ name: 'Read me', rows: [
    ['Dugout Spray export', ''],
    ['Scope', scopeLabel], ['Exported', new Date().toLocaleString()], ['Games', games.length], ['Pitches', pitches.length], ['', ''],
    ['Tab', 'What it shows'],
    ['Games', 'One row per game: pitches, batters faced, K, BB, hits allowed'],
    ['Pitchers', 'Each of our pitchers: strike%, first-pitch strike%, K, BB, hits, whiff%'],
    ['Pitch mix by count', 'Every pitcher × count × pitch: how often and what happened (best for pivot tables)'],
    ['Count grid', 'Each pitcher and count with the % of each pitch across the row'],
    ['Pitch results', 'Each pitcher × pitch type: usage, strike%, whiff%, hits, GB%, K'],
    ['Hitters', 'Each opponent hitter: line, K, BB, contact, spray direction, best out pitch'],
    ['Hitter vs pitch', 'Each hitter × pitch type: seen, swings, misses, hits, outs'],
    ['At-bats', 'Every at-bat with full pitch sequence and result'],
    ['Pitches', 'Every pitch: count, pitch, result, and how the at-bat ended (raw data)'],
    ['', ''], ['Tip', 'In Google Sheets use Data → Create a filter, or Insert → Pivot table on the Pitches or Pitch mix tabs.']
  ] });
  // Games
  sheets.push({ name: 'Games', rows: [['Date', 'Opponent', 'Our pitchers', 'Pitches', 'Strike%', 'Batters', 'K', 'BB', 'HBP', 'Hits', 'Final']].concat(
    sortGames(games).map(g => {
      const ps = pitches.filter(x => x.g.id === g.id);
      const P = pitcherSummary(ps);
      return [g.date, g.opponent, g.pitchers.map(p => p.name).join(', '), P.n, pct(P.strikes, P.n), P.bf, P.k, P.bb, P.hbp, P.h, g.endedAt ? 'Yes' : ''];
    })) });
  // Pitchers
  const pkeys = [...new Set(pitches.map(x => x.pkey))];
  sheets.push({ name: 'Pitchers', rows: [['Pitcher', 'Games', 'Pitches', 'Strike%', '1st-pitch strike%', 'IP', 'Batters', 'K', 'BB', 'HBP', 'Hits', 'HR', 'Whiff%', 'K%', 'BB%']].concat(
    pkeys.map(k => {
      const ps = pitches.filter(x => x.pkey === k);
      const P = pitcherSummary(ps);
      return [ps[0].pname, P.games, P.n, pct(P.strikes, P.n), pct(P.fpS, P.fpN), P.ip, P.bf, P.k, P.bb, P.hbp, P.h, P.hr, pct(P.whiffs, P.swings), pct(P.k, P.bf), pct(P.bb, P.bf)];
    })) });
  // Pitch mix by count (long)
  const mixRows = [['Pitcher', 'Count', 'Balls', 'Strikes', 'Pitch', 'Pitches', '% of count', 'Strike%', 'Swing & miss', 'Hits', 'Outs (ended AB)']];
  for (const k of pkeys) for (const c of COUNTS) {
    const inC = pitches.filter(x => x.pkey === k && `${x.p.b}-${x.p.s}` === c);
    if (!inC.length) continue;
    for (const t of byPitch(inC)) mixRows.push([inC[0].pname, c, +c[0], +c[2], t.code, t.n, pct(t.n, inC.length), pct(t.n - t.B - t.HBP, t.n), t.SS, t.hits, t.outs]);
  }
  sheets.push({ name: 'Pitch mix by count', rows: mixRows });
  // Count grid (wide)
  const allCodes = codeOrder(pitches);
  const grid = [['Pitcher', 'Count', 'Pitches', ...allCodes.map(c => c + ' %'), 'Strike%']];
  for (const k of ['__all__', ...pkeys]) for (const c of COUNTS) {
    const inC = pitches.filter(x => (k === '__all__' || x.pkey === k) && `${x.p.b}-${x.p.s}` === c);
    if (!inC.length) continue;
    grid.push([k === '__all__' ? 'ALL PITCHERS' : inC[0].pname, c, inC.length, ...allCodes.map(code => pct(inC.filter(x => x.p.code === code).length, inC.length)), pct(inC.filter(x => isStrike(x.p.r)).length, inC.length)]);
  }
  sheets.push({ name: 'Count grid', rows: grid });
  // Pitch results
  const pr = [['Pitcher', 'Pitch', 'Thrown', 'Usage %', 'Strike%', 'Whiff%', 'Balls in play', 'Hits', 'Extra-base hits', 'GB%', 'K', 'BB/HBP']];
  for (const k of pkeys) {
    const ps = pitches.filter(x => x.pkey === k);
    for (const t of byPitch(ps)) pr.push([ps[0].pname, t.code, t.n, pct(t.n, ps.length), pct(t.n - t.B - t.HBP, t.n), pct(t.SS, t.SS + t.F + t.X), t.ipEnd, t.hits, t.xbh, pct(t.gb, t.ipEnd), t.k, t.bb]);
  }
  sheets.push({ name: 'Pitch results', rows: pr });
  // Hitters
  const groups = groupHitters(abs);
  const hr = [['Opponent', 'Hitter', '#', 'Bats', 'Pos', 'Games', 'PA', 'AB', 'H', '2B', '3B', 'HR', 'AVG', 'K', 'BB', 'HBP', 'GB', 'LD', 'FB', 'PU', 'Bunt', 'Pull %', 'Middle %', 'Oppo %', '1st-pitch swing %', 'Whiff %', 'Best out pitch', 'Has hit']];
  for (const gr of groups) {
    const S = hitterSummary(gr.recs);
    const { T } = scoutPlan(gr.recs, pitches.filter(x => x.hkey === gr.hkey));
    const best = T.filter(t => t.outs > 0 && t.hits === 0).sort((a, b) => b.outs - a.outs)[0];
    const hurt = T.filter(t => t.hits > 0).map(t => `${t.code} (${t.hits})`).join(', ');
    hr.push([gr.opp, gr.name, gr.num || '', gr.bats, gr.pos || '', S.games, S.pa, S.ab, S.h, S.d2, S.d3, S.hr, S.ab ? Math.round(S.h / S.ab * 1000) / 1000 : '', S.k, S.bb, S.hbp,
      S.con.GB, S.con.LD, S.con.FB, S.con.PU, S.con.BU,
      gr.bats === 'S' ? '' : pct(S.dirs.Pull, S.sprayN), pct(S.dirs.Middle, S.sprayN), gr.bats === 'S' ? '' : pct(S.dirs.Oppo, S.sprayN),
      pct(S.fpSwing, S.fpN), pct(S.whiffs, S.swings), best ? best.code : '', hurt]);
  }
  sheets.push({ name: 'Hitters', rows: hr });
  // Hitter vs pitch
  const hv = [['Opponent', 'Hitter', 'Pitch', 'Seen', 'Swings', 'Swing & miss', 'Fouls', 'Called strikes', 'Balls', 'In play', 'Hits', 'Outs', 'K']];
  for (const gr of groups) for (const t of byPitch(pitches.filter(x => x.hkey === gr.hkey))) hv.push([gr.opp, gr.name, t.code, t.n, t.SS + t.F + t.X, t.SS, t.F, t.CS, t.B, t.ipEnd, t.hits, t.outs, t.k]);
  sheets.push({ name: 'Hitter vs pitch', rows: hv });
  // At-bats
  const ar = [['Date', 'Opponent', 'Inning', 'Pitcher', 'Slot', 'Hitter', 'Pos', 'Bats', 'Pitches', 'Sequence', 'Final count', 'Final pitch', 'Result', 'Contact', 'In-play result', 'Direction', 'Spray X', 'Spray Y']];
  for (const r of abs) {
    const ab = r.ab, e = ab.end || {};
    const [b, s] = countAfter(ab);
    ar.push([r.g.date, r.opp, ab.inning, r.pname, r.g.order.indexOf(ab.batterId) + 1 || '', r.hname, r.pos, r.bats, ab.pitches.length,
      ab.pitches.map(p => `${p.code}-${PR_SHORT[p.r]}`).join(' '), ab.pitches.length ? `${ab.pitches[ab.pitches.length - 1].b}-${ab.pitches[ab.pitches.length - 1].s}` : `${b}-${s}`,
      lastCode(ab), endLabel(ab), e.contact || '', e.type === 'IP' ? e.result : '', e.spray ? sprayDir(e.spray, r.bats) : '',
      e.spray ? Math.round(e.spray.x * 1000) / 1000 : '', e.spray ? Math.round(e.spray.y * 1000) / 1000 : '']);
  }
  sheets.push({ name: 'At-bats', rows: ar });
  // Pitches
  const pr2 = [['Date', 'Opponent', 'Inning', 'Pitcher', 'Hitter', 'Bats', 'Pitch # in AB', 'Count', 'Balls', 'Strikes', 'Pitch', 'Result', 'Strike?', 'Swing?', 'Ended AB?', 'AB result', 'Contact']];
  for (const x of pitches) {
    const e = x.last && x.ab.end ? x.ab.end : null;
    pr2.push([x.g.date, x.g.opponent, x.ab.inning, x.pname, x.rec.hname, x.bats, x.i + 1, `${x.p.b}-${x.p.s}`, x.p.b, x.p.s, x.p.code, PR_LABEL[x.p.r],
      isStrike(x.p.r) ? 1 : 0, SWING.has(x.p.r) ? 1 : 0, e ? 1 : 0, e ? endLabel(x.ab) : '', e && e.contact ? e.contact : '']);
  }
  sheets.push({ name: 'Pitches', rows: pr2 });
  return buildXlsx(sheets);
}

/* Dugout Spray — shared views (field, scout card, tables), the Game day Hitter/Pitcher/Team panels, the Scout opponents and Our pitchers pages,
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
  if (opts.ref) p.push(fieldRefMarks());
  p.push(`<line class="f-line" x1="50" y1="78" x2="3.33" y2="31.33"/><line class="f-line" x1="50" y1="78" x2="96.67" y2="31.33"/>`);
  p.push(`<path class="f-fence" d="M3.33 31.33 A66 66 0 0 1 96.67 31.33"/>`);
  for (const [x, y] of [[62.7, 65.3], [50, 52.6], [37.3, 65.3]]) {
    p.push(`<rect class="f-base" x="${x - 0.9}" y="${y - 0.9}" width="1.8" height="1.8" transform="rotate(45 ${x} ${y})"/>`);
  }
  p.push(`<polygon class="f-base" points="49,77.3 51,77.3 51,78.3 50,79.2 49,78.3"/>`);
  if (opts.interactive) p.push(fielderMarks());
  else p.push(`<text class="f-lbl" x="19" y="34">LF</text><text class="f-lbl" x="50" y="20">CF</text><text class="f-lbl" x="81" y="34">RF</text>`);
  for (const d of dots) {
    const cx = (d.x * FW).toFixed(2), cy = (d.y * FH).toFixed(2);
    const col = CONTACT_COLOR[d.contact] || 'var(--muted)';
    const cls = `dot ${d.hit ? 'hit' : 'out'} ${d.past ? 'past' : ''}`;
    const style = d.hit ? `fill:${col}` : `stroke:${col}`;
    p.push(`<circle class="${cls}" cx="${cx}" cy="${cy}" r="${d.past ? 1.6 : (opts.dotR || 2.1)}" style="${style}"><title>${esc(d.title || '')}</title></circle>`);
    if (d.n && !d.past) p.push(`<text class="dotn" x="${cx}" y="${cy}" style="fill:${d.hit ? '#fff' : col}">${d.n}</text>`);
  }
  if (opts.pending) p.push(`<circle class="pending" cx="${(opts.pending.x * FW).toFixed(2)}" cy="${(opts.pending.y * FH).toFixed(2)}" r="2.4"/>`);
  p.push('</svg>');
  return p.join('');
}
// Reference marks for judging where a ball went. Scale: 1 unit is about 5 ft (90 ft bases, fence about 330 ft).
// Angle 0 is straight to center field; negative is toward left field.
function fieldPt(r, deg) { const a = deg * Math.PI / 180; return [HOME.x + r * Math.sin(a), HOME.y - r * Math.cos(a)]; }
function fieldArc(r) { const [x1, y1] = fieldPt(r, -45), [x2, y2] = fieldPt(r, 45); return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`; }
function fieldRefMarks() {
  const p = [];
  // warning track: a band just inside the fence
  const [a1, b1] = fieldPt(66, -45), [a2, b2] = fieldPt(66, 45), [c2, d2] = fieldPt(62.5, 45), [c1, d1] = fieldPt(62.5, -45);
  p.push(`<path class="f-track" d="M${a1.toFixed(2)} ${b1.toFixed(2)} A66 66 0 0 1 ${a2.toFixed(2)} ${b2.toFixed(2)} L${c2.toFixed(2)} ${d2.toFixed(2)} A62.5 62.5 0 0 0 ${c1.toFixed(2)} ${d1.toFixed(2)} Z"/>`);
  // depth: in front of the outfielders, and behind them
  p.push(`<path class="f-depth" d="${fieldArc(44)}"/><path class="f-depth" d="${fieldArc(57)}"/>`);
  // extra lanes between the gap lines and the foul lines
  for (const deg of [-30, 30]) { const [x1, y1] = fieldPt(33, deg), [x2, y2] = fieldPt(62.5, deg); p.push(`<line class="f-lane" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`); }
  return p.join('');
}
// Where each fielder normally stands (charting field only)
const FIELDERS = [['LF', 51, -28], ['CF', 52, 0], ['RF', 51, 28], ['SS', 29, -13], ['2B', 29, 13], ['3B', 22, -37], ['1B', 22, 37]];
function fielderMarks() {
  return FIELDERS.map(([k, r, deg]) => { const [x, y] = fieldPt(r, deg); return `<circle class="f-pos" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="1.2"/><text class="f-posl" x="${x.toFixed(2)}" y="${(y - 2.2).toFixed(2)}">${k}</text>`; }).join('');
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
  // smaller dots when there are many, so a team's chart doesn't turn into one blob
  const dotR = dots.length > 60 ? 1.35 : dots.length > 30 ? 1.65 : undefined;
  return `<div class="fieldWrap ${cls || 'sprayBig'}">${fieldSVG(dots, { dotR, ref: true })}${legendHTML()}${dots.length ? '' : '<div class="fieldMsg muted-msg">No balls in play yet</div>'}</div>`;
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
function mixRow(label, items, codes, cls, now) {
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
  return `<tr class="${cls || ''} ${now ? 'now' : ''}"><td>${now ? '▶ ' : ''}${label}</td>${cells}<td><b>${n}</b></td><td>${n ? pct(strikes, n) + '%' : '—'}</td></tr>`;
}
function mixTable(precs, onlyCounts, nowCount) {
  if (!precs.length) return '<div class="muted">No pitches for this selection yet.</div>';
  const codes = codeOrder(precs);
  const key = x => `${x.p.b}-${x.p.s}`;
  const counts = onlyCounts || COUNTS;
  let body = counts.map(c => mixRow(c, precs.filter(x => key(x) === c), codes, '', c === nowCount)).join('');
  if (!onlyCounts) {
    body += COUNT_GROUPS.map(gp => mixRow(gp.label, precs.filter(x => gp.test(x.p.b, x.p.s)), codes, 'grp')).join('');
    body += mixRow('All counts', precs, codes, 'grp');
  }
  return `<div class="tblWrap${onlyCounts ? '' : ' tall'}"><table class="t mix"><tr><th class="tl">Count</th>${codes.map(c => `<th>${esc(c)}</th>`).join('')}<th>Total</th><th>Strike%</th></tr>${body}</table></div>`;
}
function abTable(recs, opts) {
  opts = opts || {};
  if (!recs.length) return '<div class="muted">No at-bats yet.</div>';
  const rows = recs.slice().reverse().map(r => `<tr>
      ${opts.hitter ? `<td class="tl">${esc(r.hname)}</td>` : ''}
      ${opts.date ? `<td class="tl">${esc(fmtDate(r.g.date))}${opts.opp ? ' vs ' + esc(r.opp) : ''}${r.g.scout ? ' <span class="tag">scouted</span>' : ''}</td>` : ''}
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
  const nSc = new Set(recs.filter(r => r.g.scout).map(r => r.g.id)).size;
  const head = S.pa
    ? `${nSc ? 'All games' : 'vs our pitching'}: <b>${S.h}-for-${S.ab}</b>${S.k ? ` · ${S.k} K` : ''}${S.bb + S.hbp ? ` · ${S.bb + S.hbp} BB/HBP` : ''}${S.d2 + S.d3 + S.hr ? ` · ${S.d2 + S.d3 + S.hr} XBH` : ''} <span class="muted">(${games} game${games === 1 ? '' : 's'}${nSc ? `, ${nSc} scouted` : ''}, ${S.pitches} pitches)</span>`
    : '<span class="muted">No completed at-bats yet</span>';
  return `<div class="scout">
    <div class="scoutHead">${head}</div>
    ${opts.extra || ''}
    <div class="secTitle">How to get this hitter out</div>
    ${tipsHTML(tips)}
    <div class="secTitle">Each pitch vs this hitter</div>
    ${hitterPitchTable(T)}
    <div class="secTitle">${nSc ? 'Every at-bat' : "What we've thrown"} (newest first)</div>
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

/* ---------------- chart screen: Hitter / Pitcher / Team panels ---------------- */
// This hitter, every game vs this team: how to get him out, first pitch, two strikes, each pitch, history.
function hitterScoutHTML(recs, precs) {
  const first = precs.filter(x => x.i === 0);
  const sw = first.filter(x => SWING.has(x.p.r)).length;
  const two = precs.filter(x => x.p.s === 2);
  const ks = two.filter(x => x.last && x.ab.end && x.ab.end.type === 'K').map(x => x.p.code);
  const facts = [
    first.length ? `First pitch: swung at <b>${sw} of ${first.length}</b>` : '',
    two.length ? `Two strikes: ${ks.length ? `struck out on <b>${esc(tally(ks))}</b>` : 'no strikeouts yet'} <span class="muted">(${two.length} pitches)</span>` : ''
  ].filter(Boolean);
  return scoutHTML(recs, precs, { extra: facts.length ? `<div class="scoutFacts">${facts.map(f => `<span>${f}</span>`).join('')}</div>` : '' });
}
// Our pitcher today: line, what he throws in each count (current count marked), which pitches work.
// (Season and vs-team numbers live in Our pitchers.)
function pitcherScoutHTML(g) {
  const name = pitcherName(g, g.pitcherId);
  const games = [g];
  const precs = collect(games).pitches.filter(x => x.pkey === norm(name));
  const P = pitcherSummary(precs);
  const ab = openAB(g, curBid(g));
  const [b, s] = ab ? countAfter(ab) : [0, 0];
  let byInn = '';
  {
    const m = new Map();
    for (const x of precs) m.set(x.ab.inning, (m.get(x.ab.inning) || 0) + 1);
    byInn = [...m.entries()].sort((x, y) => x[0] - y[0]).map(([i, n]) => `${inningLabel(i)} <b>${n}</b>`).join(' · ');
  }
  return `<div class="scout">
    <div class="scoutHead"><b>${esc(name)}</b> <span class="muted">today</span></div>
    ${statBoxes([['Pitches', P.n], ['Strike%', pctStr(P.strikes, P.n)], ['1st-pitch K%', pctStr(P.fpS, P.fpN)], ['Batters', P.bf], ['K', P.k], ['BB/HBP', P.bb + P.hbp], ['Hits', P.h], ['Whiff%', pctStr(P.whiffs, P.swings)]])}
    ${byInn ? `<div class="muted small">Pitches by inning: ${byInn}</div>` : ''}
    <div class="secTitle">${g.scout ? 'What he throws' : 'What we throw'} in each count <span class="muted">(now ${b}-${s})</span></div>
    ${mixTable(precs, null, `${b}-${s}`)}
    <div class="secTitle">Which pitches are working</div>
    ${pitcherPitchTable(byPitch(precs))}
  </div>`;
}
// Their team today: who is hurting us and the lineup's results. (Every game vs them lives in Scout opponents.)
function teamScoutHTML(g) {
  const { abs } = collect([g]);
  const groups = groupHitters(abs).sort((x, y) => x.slot - y.slot);
  const S = hitterSummary(abs);
  const hurt = groups.map(gr => ({ gr, S: hitterSummary(gr.recs) })).filter(x => x.S.h || x.S.con.LD)
    .sort((x, y) => (y.S.h * 2 + y.S.d2 + y.S.d3 * 2 + y.S.hr * 3 + y.S.con.LD) - (x.S.h * 2 + x.S.d2 + x.S.d3 * 2 + x.S.hr * 3 + x.S.con.LD)).slice(0, 3);
  return `<div class="scout">
    <div class="scoutHead"><b>${esc(g.opponent)}</b> <span class="muted">today${S.pa ? ` · ${S.h}-for-${S.ab} · ${S.k} K · ${S.bb + S.hbp} BB/HBP` : ''}</span></div>
    <div class="secTitle">${g.scout ? "Who's hitting" : "Who's hurting us"}</div>
    ${hurt.length ? tipsHTML(hurt.map(x => ({ kind: 'bad', text: `<b>${esc(x.gr.name)}</b>: ${x.S.h}-for-${x.S.ab}${x.S.d2 + x.S.d3 + x.S.hr ? `, ${x.S.d2 + x.S.d3 + x.S.hr} XBH` : ''}${x.S.con.LD ? `, ${x.S.con.LD} line drive${x.S.con.LD > 1 ? 's' : ''}` : ''}` }))) : `<div class="muted small">${g.scout ? 'No hits yet.' : 'Nobody has hurt us yet.'}</div>`}
    <div class="secTitle">Their lineup</div>
    ${groups.length ? hitterRowsTable(groups) : '<div class="muted">No at-bats yet.</div>'}
  </div>`;
}

/* ---------------- Scout opponents / Our pitchers ---------------- */
function teamIndex() {
  const opps = new Map();
  for (const s of sortGames(allGames())) {
    const k = norm(s.opponent);
    if (!opps.has(k)) opps.set(k, { key: k, name: s.opponent, games: [] });
    opps.get(k).games.push(s);
  }
  // teams with a roster but nothing charted yet (so notes and pop times can be kept before we see them)
  for (const [k, r] of Object.entries(rosters).sort((a, b) => a[1].team.localeCompare(b[1].team))) {
    if (!opps.has(k) && k !== settings.ourTeam) opps.set(k, { key: k, name: r.team, games: [] });
  }
  const pitchers = new Map();
  for (const g of ourGames()) for (const p of g.pitchers) {
    const k = norm(p.name);
    if (!pitchers.has(k)) pitchers.set(k, { key: k, name: p.name, n: 0 });
    pitchers.get(k).n += g.atBats.reduce((c, ab) => c + ab.pitches.filter(x => x.pid === p.id).length, 0);
  }
  return { opps: [...opps.values()], pitchers: [...pitchers.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}
function renderTeams(mode) {
  const T = ui.teams;
  const { opps, pitchers } = teamIndex();
  const scout = mode === 'scout';
  if (scout ? !opps.length : !pitchers.length) return noGameHTML(scout ? 'No opponents yet. Every game you chart or scout builds their scouting report here, and every roster you load shows up here too.' : 'No pitches charted yet. Every game you chart builds our pitchers’ reports here.');
  const key = scout ? 'osel' : 'psel';
  if (scout && T.osel && !opps.some(o => o.key === (T.osel.t === 'hitter' ? norm(T.osel.opp) : T.osel.k))) T.osel = null;
  if (!T[key]) T[key] = scout ? { t: 'team', k: game && opps.some(o => o.key === norm(game.opponent)) ? norm(game.opponent) : opps[0].key } : { t: 'pitcher', k: 'all' };
  const sel = T[key];
  const selTeam = sel.t === 'team' ? sel.k : sel.t === 'hitter' ? norm(sel.opp) : null;
  const oppsSide = () => opps.map(o => {
      const open = selTeam === o.key;
      const hitters = groupHitters(collect(o.games).abs).filter(gr => !isPlaceholder(gr.name)).sort((a, b) => a.slot - b.slot || a.name.localeCompare(b.name));
      return `<button class="btn side ${sel.t === 'team' && sel.k === o.key ? 'on' : ''}" data-a="teamSel" data-t="team" data-k="${esc(o.key)}" data-search="${esc(o.key + ' ' + hitters.map(h => norm(h.name)).join(' '))}"><span class="ell"><b>${esc(o.name)}</b></span><span class="muted small">${o.games.length ? o.games.length + ' g' : 'roster'}</span></button>
        <div class="sideKids" ${open ? '' : 'data-collapsed'}>${hitters.map(h => `<button class="btn side kid ${sel.t === 'hitter' && sel.k === h.hkey ? 'on' : ''}" data-a="openHitter" data-k="${esc(h.hkey)}" data-opp="${esc(o.name)}" data-search="${esc(norm(h.name) + ' ' + o.key)}"><span class="ell">${h.slot < 99 ? h.slot + '. ' : ''}${esc(h.name)}</span><span class="muted small">${esc(h.bats)}</span></button>`).join('')}</div>`;
    }).join('') + '<div class="muted small qEmpty" hidden>Nothing matches.</div>';
  const side = scout ? `
    <input class="inp" placeholder="Find a hitter or team…" data-filter=".tside" autocomplete="off" />
    <div class="secTitle">Opponents</div>
    ${oppsSide()}` : `
    <input class="inp" placeholder="Find a pitcher…" data-filter=".tside" autocomplete="off" />
    <div class="secTitle">Our pitchers</div>
    <button class="btn side ${sel.t === 'pitcher' && sel.k === 'all' ? 'on' : ''}" data-a="teamSel" data-t="pitcher" data-k="all" data-search="all pitchers staff"><span>All pitchers</span></button>
    ${pitchers.map(p => `<button class="btn side ${sel.t === 'pitcher' && sel.k === p.key ? 'on' : ''}" data-a="teamSel" data-t="pitcher" data-k="${esc(p.key)}" data-search="${esc(p.key)}"><span class="ell">${esc(p.name)}</span><span class="muted small">${p.n} p</span></button>`).join('')}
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
  const gamesAll = sortGames(ourGames());
  const options = [['all', 'All games'], ...opps.filter(o => o.games.some(g => !g.scout)).map(o => ['opp:' + o.key, 'All vs ' + o.name]), ...gamesAll.map(g => ['game:' + g.id, `${fmtDate(g.date)} vs ${g.opponent}`])];
  const sc = T.pscope;
  const games = sc === 'all' ? gamesAll : sc.startsWith('opp:') ? gamesAll.filter(g => norm(g.opponent) === sc.slice(4)) : gamesAll.filter(g => g.id === sc.slice(5));
  let precs = collect(games).pitches;
  if (pk !== 'all') precs = precs.filter(x => x.pkey === pk);
  if (T.hand !== 'all') precs = precs.filter(x => x.bats === T.hand);
  const name = pk === 'all' ? 'All pitchers' : (precs[0] && precs[0].pname) || (gamesAll.flatMap(g => g.pitchers).find(p => norm(p.name) === pk) || { name: pk }).name;
  const bases = gs => T.hand === 'all' ? runnerOuts(gs, pk === 'all' ? '' : pk) : 0;   // a runner's out has no hitter, so it can't be split by hand
  const P = pitcherSummary(precs, bases(games));
  const hands = [['all', 'All hitters'], ['R', 'vs RHH'], ['L', 'vs LHH'], ['S', 'vs Switch']].map(([k, l]) => `<button class="${T.hand === k ? 'on' : ''}" data-a="teamHand" data-v="${k}">${l}</button>`).join('');
  const glog = sortGames(games).map(g => {
    const ps = precs.filter(x => x.g.id === g.id);
    if (!ps.length && !bases([g])) return '';
    const S = pitcherSummary(ps, bases([g]));
    return `<tr><td class="tl">${esc(fmtDate(g.date))} vs ${esc(g.opponent)}</td><td>${S.n}</td><td>${pctStr(S.strikes, S.n)}</td><td>${S.ip}</td><td>${S.bf}</td><td>${S.k}</td><td>${S.bb + S.hbp}</td><td>${S.h}</td></tr>`;
  }).filter(Boolean);
  return `<div class="pageHead"><h2>${esc(name)}</h2><div class="row noprint">${scopeSelect('teamPScope', sc, options)}<div class="seg">${hands}</div>${pk !== 'all' ? `<button class="btn sm primary" data-a="openPReport" data-k="${esc(pk)}" data-t="${esc(name)}"${pitcherGames(pk).length ? '' : ' disabled'}>Pitcher report</button>` : ''}</div></div>
    ${statBoxes([['Pitches', P.n], ['Strike%', pctStr(P.strikes, P.n)], ['1st-pitch K%', pctStr(P.fpS, P.fpN)], ['IP', P.ip], ['K', P.k], ['BB/HBP', P.bb + P.hbp], ['Hits', P.h], ['Whiff%', pctStr(P.whiffs, P.swings)], ['Games', T.hand === 'all' ? gamesPitched(precs, games, pk === 'all' ? '' : pk) : P.games]])}
    <div class="card"><h2>What we throw in each count</h2><p class="muted small">Row = count before the pitch. Outlined = most-used pitch.</p>${mixTable(precs)}</div>
    <div class="card"><h2>How each pitch did</h2>${pitcherPitchTable(byPitch(precs))}</div>
    <div class="card"><h2>Game log</h2>${glog.length ? table(['Game', 'Pitches', 'Strike%', 'IP', 'Batters', 'K', 'BB/HBP', 'H'], glog) : '<div class="muted">No games.</div>'}</div>`;
}
function renderTeamPage(tk, opps) {
  const o = opps.find(x => x.key === tk);
  if (!o) return '<div class="empty">Team not found.</div>';
  const T = ui.teams;
  const nUs = o.games.filter(g => !g.scout).length, nSc = o.games.length - nUs;
  const options = [['all', `All ${o.games.length} game${o.games.length === 1 ? '' : 's'}`]];
  if (nUs && nSc) options.push(['us', `Games vs us (${nUs})`], ['scout', `Scouted (${nSc})`]);
  options.push(...o.games.map(g => ['game:' + g.id, `${fmtDate(g.date)}${g.scout ? ' · scouted vs ' + g.scout.team : ''}`]));
  const sc = options.some(x => x[0] === T.tscope) ? T.tscope : 'all';
  const games = sc === 'all' ? o.games : sc === 'us' ? o.games.filter(g => !g.scout) : sc === 'scout' ? o.games.filter(g => g.scout) : o.games.filter(g => 'game:' + g.id === sc);
  const { abs, pitches } = collect(games);
  const ours = ourP(pitches);
  const groups = groupHitters(abs).sort((a, b) => a.slot - b.slot || a.name.localeCompare(b.name));
  const S = hitterSummary(abs);
  const head = `<div class="pageHead"><h2>${esc(o.name)}</h2><div class="row noprint">${o.games.length ? scopeSelect('teamTScope', sc, options) : ''}
      <button class="btn sm primary" data-a="openCard" data-t="${esc(o.name)}" ${o.games.length ? '' : 'disabled'}>Dugout card</button><button class="btn sm" data-a="rosterOpen" data-t="${esc(o.name)}">Roster</button>${o.games.length ? `<button class="btn sm" data-a="exportTeam" data-k="${esc(o.key)}">Excel for ${esc(o.name)}</button>` : ''}</div></div>`;
  const theirs = theirPitchersHTML(o);
  if (!o.games.length) {
    return `${head}
    <div class="card"><p class="muted" style="margin:0">Nothing charted on ${esc(o.name)} yet. Their numbers fill in when you play them or <b>scout one of their games</b> (Home → Scout a game).</p></div>
    ${theirs}
    ${teamInfoHTML(o)}`;
  }
  return `${head}
    ${nSc && sc === 'all' ? `<div class="srcLine">From <b>${nUs} game${nUs === 1 ? '' : 's'} vs us</b> and <b>${nSc} scouted</b>.</div>` : ''}
    ${statBoxes([['Games', games.length], ['PA', S.pa], ['AVG', avg3(S.h, S.ab)], ['K', S.k], ['BB/HBP', S.bb + S.hbp], ['XBH', S.d2 + S.d3 + S.hr], ['GB%', pctStr(S.con.GB, S.ipN)], ['1st-pitch swing', pctStr(S.fpSwing, S.fpN)], ['Whiff%', pctStr(S.whiffs, S.swings)]])}
    <div class="card"><h2>Hitters</h2><p class="muted small noprint">Tap a hitter for the full scouting card.</p>${hitterRowsTable(groups, { link: true })}</div>
    <div class="card"><h2>How each of our pitches did vs them</h2>${nSc ? '<p class="muted small">Only games vs us.</p>' : ''}${ours.length ? pitcherPitchTable(byPitch(ours)) : '<div class="muted">No games vs us in this selection.</div>'}</div>
    ${theirs}
    <div class="grid2">
      <div class="card"><h2>Team spray</h2>${sprayBlock(abs, 'sprayMid')}</div>
      ${teamInfoHTML(o)}
    </div>
    <div class="printOnly">${groups.filter(gr => !isPlaceholder(gr.name)).map(gr => {
      const precs = ours.filter(x => x.hkey === gr.hkey);
      return `<div class="card printCard"><h2>${gr.slot < 99 ? gr.slot + '. ' : ''}${esc(gr.name)} <span class="tag">${esc(gr.bats)}</span></h2>
        <div class="printGrid">${sprayBlock(gr.recs, 'sprayPrint')}<div>${scoutHTML(gr.recs, precs)}</div></div></div>`;
    }).join('')}</div>`;
}
// Team info: catcher pop times (average, best) and the team notes
function popGroups(tk) {
  const list = ((teamInfo[tk] || {}).pops || []);
  const m = new Map();
  for (const p of list) {
    const k = norm(p.name);
    if (!m.has(k)) m.set(k, { name: p.name, num: p.num || '', list: [] });
    const e = m.get(k); e.list.push(p); if (p.num) e.num = p.num;
  }
  return [...m.values()].map(e => {
    const ts = e.list.map(p => p.t);
    return Object.assign(e, { avg: ts.reduce((a, b) => a + b, 0) / ts.length, best: Math.min(...ts), last: e.list.map(p => p.date).sort().slice(-1)[0] });
  }).sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name));
}
function teamInfoHTML(o) {
  const nk = teamNoteKey(o.name);
  const groups = popGroups(o.key);
  const r = getRoster(o.name);
  const players = r ? r.players.slice().sort((a, b) => (/\bC\b/i.test(b.pos || '') - /\bC\b/i.test(a.pos || '')) || a.name.localeCompare(b.name)) : [];
  const lastName = ((teamInfo[o.key] || {}).pops || []).slice(-1).map(p => p.name)[0] || (players[0] && /\bC\b/i.test(players[0].pos || '') ? players[0].name : '');
  const rows = groups.map(e => `<tr><td class="tl"><b>${e.num ? '#' + esc(e.num) + ' ' : ''}${esc(e.name)}</b></td><td class="big">${e.avg.toFixed(2)}</td><td>${e.best.toFixed(2)}</td><td>${e.list.length}</td><td>${esc(fmtDate(e.last))}</td></tr>
      <tr class="popTimes"><td colspan="5">${e.list.map(p => `<button class="popT" data-a="popDel" data-t="${esc(o.key)}" data-id="${esc(p.id)}" title="Tap to remove">${p.t.toFixed(2)}</button>`).join('')}</td></tr>`).join('');
  return `<div class="card teamInfo"><h2>Team info</h2>
    <div class="secTitle">Catcher pop times</div>
    ${rows ? `<div class="tblWrap"><table class="t popTbl"><tr><th class="tl">Catcher</th><th>Avg</th><th>Best</th><th>Throws</th><th>Last</th></tr>${rows}</table></div><p class="muted small noprint" style="margin:4px 0 0">Tap a time to remove it.</p>` : '<p class="muted small" style="margin:0">No pop times yet.</p>'}
    <div class="popAdd noprint">
      <input class="inp" id="popName" list="popList" placeholder="Catcher" value="${esc(lastName)}" autocapitalize="words" autocomplete="off" autocorrect="off" />
      <input class="inp" id="popTime" placeholder="2.05" inputmode="decimal" autocomplete="off" enterkeyhint="done" />
      <button class="btn primary" data-a="popAdd" data-t="${esc(o.key)}" data-n="${esc(o.name)}">Add time</button>
      <datalist id="popList">${players.map(p => `<option value="${esc(p.name)}">${p.num ? '#' + esc(p.num) : ''} ${esc(p.pos || '')}</option>`).join('')}</datalist>
    </div>
    <div class="secTitle" style="margin-top:14px">Notes</div>
    <textarea class="note" data-note="${esc(nk)}" style="min-height:140px" placeholder="Bunts a lot, runs on first move…">${esc(notes[nk] || '')}</textarea>
  </div>`;
}
// Their pitchers: only from games we scouted (when we play a team we chart our pitchers, not theirs)
function theirPitcherRecs(tk) {
  const games = allGames().filter(g => g.scout && norm(g.scout.team) === tk);
  return collect(games).pitches;
}
function theirPitchersHTML(o) {
  const precs = theirPitcherRecs(o.key);
  if (!precs.length) return '';
  const by = new Map();
  for (const x of precs) { if (!by.has(x.pkey)) by.set(x.pkey, []); by.get(x.pkey).push(x); }
  const typed = list => list.filter(x => SCOUT_CODES.includes(x.p.code));
  const goTo = list => { const t = typed(list); if (!t.length) return '—'; const top = SCOUT_CODES.map(k => [k, t.filter(x => x.p.code === k).length]).sort((a, b) => b[1] - a[1])[0]; return `${top[0]} ${pct(top[1], t.length)}%`; };
  const rows = [...by.entries()].sort((a, b) => b[1].length - a[1].length).map(([k, list]) => {
    const P = pitcherSummary(list), t = typed(list);
    return `<tr class="click" data-a="theirPitcher" data-t="${esc(o.key)}" data-k="${esc(k)}"><td class="tl"><b>${esc(list[0].pname)}</b></td><td>${P.games}</td><td>${P.n}</td><td>${pctStr(P.strikes, P.n)}</td>
      ${SCOUT_CODES.map(c => `<td>${pctStr(t.filter(x => x.p.code === c).length, t.length)}</td>`).join('')}<td>${P.k}</td><td>${P.bb + P.hbp}</td>
      <td>${goTo(list.filter(x => x.p.s > x.p.b))}</td><td>${goTo(list.filter(x => x.p.s === 2))}</td></tr>`;
  });
  return `<div class="card"><h2>Their pitchers</h2><p class="muted small">From scouted games only (we don't chart their pitchers when we play them). Pitch types as seen from the stands; FB / Breaking / CH are shares of the pitches with a type.</p>
    ${table(['Pitcher', 'Games', 'Pitches', 'Strike%', 'FB', 'Breaking', 'CH', 'K', 'BB/HBP', 'When ahead', '2 strikes'], rows)}
    <p class="muted small noprint" style="margin:6px 0 0">Tap a pitcher for what he throws in each count.</p></div>`;
}
function theirPitcherDetailHTML(tk, pk) {
  const precs = theirPitcherRecs(tk).filter(x => x.pkey === pk);
  if (!precs.length) return '<div class="muted">No pitches.</div>';
  const P = pitcherSummary(precs);
  return `${statBoxes([['Pitches', P.n], ['Strike%', pctStr(P.strikes, P.n)], ['1st-pitch K%', pctStr(P.fpS, P.fpN)], ['Batters', P.bf], ['K', P.k], ['BB/HBP', P.bb + P.hbp], ['Hits', P.h], ['Whiff%', pctStr(P.whiffs, P.swings)]])}
    <div class="secTitle">What he throws in each count</div>${mixTable(precs)}
    <div class="secTitle">How each pitch did</div>${pitcherPitchTable(byPitch(precs))}`;
}
function renderHitterPage(hk, oppName) {
  const T = ui.teams;
  const games = teamGames(oppName);
  const { abs, pitches } = collect(games);
  let recs = abs.filter(r => r.hkey === hk);
  let precs = ourP(pitches).filter(x => x.hkey === hk);
  if (!recs.length) return '<div class="empty">No at-bats for this hitter.</div>';
  const gameIds = [...new Set(recs.map(r => r.g.id))];
  const options = [['all', 'All games vs ' + oppName], ...sortGames(gameIds.map(id => loadGame(id)).filter(Boolean)).map(g => ['game:' + g.id, fmtDate(g.date) + (g.scout ? ' · scouted vs ' + g.scout.team : '')])];
  const sc = options.some(o => o[0] === T.hscope) ? T.hscope : 'all';
  if (sc !== 'all') { recs = recs.filter(r => 'game:' + r.g.id === sc); precs = precs.filter(x => 'game:' + x.g.id === sc); }
  const r0 = recs[recs.length - 1] || abs.find(r => r.hkey === hk);
  const name = r0.hname, bats = r0.bats;
  const nk = hitterNoteKey(oppName, name);
  return `<div class="pageHead"><h2>${r0.num ? '#' + esc(r0.num) + ' ' : ''}${esc(name)} <span class="tag">${esc(bats)}</span> <span class="muted small">${esc(oppName)}</span></h2>
      <div class="row noprint"><button class="btn sm" data-a="teamSel" data-t="team" data-k="${esc(norm(oppName))}">← ${esc(oppName)}</button>${scopeSelect('teamHScope', sc, options)}</div></div>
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
  const { abs, pitches: allP } = collect(sortGames(games).reverse());
  const pitches = ourP(allP);   // pitcher and pitch-type tabs: our pitchers only
  const sheets = [];
  sheets.push({ name: 'Read me', rows: [
    ['Dugout Spray export', ''],
    ['Scope', scopeLabel], ['Exported', new Date().toLocaleString()], ['Games', games.length], ['Pitches', allP.length], ['', ''],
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
    ['Scouted games', 'Games between two other teams: their hitters are in Hitters, At-bats and Pitches (marked Scouted); pitcher and pitch-type tabs are our pitchers only'],
    ['', ''], ['Tip', 'In Google Sheets use Data → Create a filter, or Insert → Pivot table on the Pitches or Pitch mix tabs.']
  ] });
  // Games
  sheets.push({ name: 'Games', rows: [['Date', 'Opponent', 'Our pitchers', 'Pitches', 'Strike%', 'Batters', 'K', 'BB', 'HBP', 'Hits', 'Final']].concat(
    sortGames(games).map(g => {
      const ps = allP.filter(x => x.g.id === g.id);
      const P = pitcherSummary(ps);
      return [g.date, g.scout ? `${g.opponent} (scouted vs ${g.scout.team})` : g.opponent, (g.scout ? 'Theirs: ' : '') + g.pitchers.map(p => p.name).join(', '), P.n, pct(P.strikes, P.n), P.bf, P.k, P.bb, P.hbp, P.h, g.endedAt ? 'Yes' : ''];
    })) });
  // Pitchers
  // (a pitcher whose only out was on the bases has no pitches)
  const pkeys = [...new Set(pitches.map(x => x.pkey))], ours = games.filter(g => !g.scout);
  const baseOnly = new Map(ours.flatMap(g => (g.runnerOuts || []).map(o => pitcherName(g, o.pid))).filter(n => !pkeys.includes(norm(n))).map(n => [norm(n), n]));
  sheets.push({ name: 'Pitchers', rows: [['Pitcher', 'Games', 'Pitches', 'Strike%', '1st-pitch strike%', 'IP', 'Batters', 'K', 'BB', 'HBP', 'Hits', 'HR', 'Whiff%', 'K%', 'BB%']].concat(
    [...pkeys, ...baseOnly.keys()].map(k => {
      const ps = pitches.filter(x => x.pkey === k);
      const P = pitcherSummary(ps, runnerOuts(ours, k));
      return [ps.length ? ps[0].pname : baseOnly.get(k), gamesPitched(ps, ours, k), P.n, pct(P.strikes, P.n), pct(P.fpS, P.fpN), P.ip, P.bf, P.k, P.bb, P.hbp, P.h, P.hr, pct(P.whiffs, P.swings), pct(P.k, P.bf), pct(P.bb, P.bf)];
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
  const ar = [['Date', 'Batting team', 'Inning', 'Pitcher', 'Slot', 'Hitter', 'Pos', 'Bats', 'Pitches', 'Sequence', 'Final count', 'Final pitch', 'Result', 'Contact', 'In-play result', 'Direction', 'Spray X', 'Spray Y', 'Scouted']];
  for (const r of abs) {
    const ab = r.ab, e = ab.end || {};
    const [b, s] = countAfter(ab);
    ar.push([r.g.date, r.opp, ab.inning, r.pname, r.g.order.indexOf(ab.batterId) + 1 || '', r.hname, r.pos, r.bats, ab.pitches.length,
      ab.pitches.map(p => `${p.code}-${PR_SHORT[p.r]}`).join(' '), ab.pitches.length ? `${ab.pitches[ab.pitches.length - 1].b}-${ab.pitches[ab.pitches.length - 1].s}` : `${b}-${s}`,
      lastCode(ab), endLabel(ab), e.contact || '', e.type === 'IP' ? e.result : '', e.spray ? sprayDir(e.spray, r.bats) : '',
      e.spray ? Math.round(e.spray.x * 1000) / 1000 : '', e.spray ? Math.round(e.spray.y * 1000) / 1000 : '', r.g.scout ? 'Yes' : '']);
  }
  sheets.push({ name: 'At-bats', rows: ar });
  // Pitches
  const pr2 = [['Date', 'Batting team', 'Inning', 'Pitcher', 'Hitter', 'Bats', 'Pitch # in AB', 'Count', 'Balls', 'Strikes', 'Pitch', 'Result', 'Strike?', 'Swing?', 'Ended AB?', 'AB result', 'Contact', 'Scouted']];
  for (const x of allP) {
    const e = x.last && x.ab.end ? x.ab.end : null;
    pr2.push([x.g.date, x.g.opponent, x.ab.inning, x.pname, x.rec.hname, x.bats, x.i + 1, `${x.p.b}-${x.p.s}`, x.p.b, x.p.s, x.p.code, PR_LABEL[x.p.r],
      isStrike(x.p.r) ? 1 : 0, SWING.has(x.p.r) ? 1 : 0, e ? 1 : 0, e ? endLabel(x.ab) : '', e && e.contact ? e.contact : '', x.g.scout ? 'Yes' : '']);
  }
  sheets.push({ name: 'Pitches', rows: pr2 });
  return buildXlsx(sheets);
}

/* ---------------- Dugout card: one printable page per opponent ----------------
   Whole lineup on one sheet: team strip, then one row per hitter in the latest game's batting order
   (spray, type, how to get him out, what he has hit, notes). Uses every charted game vs the team. */
function dugoutCardHTML(oppName) {
  const games = sortGames(teamGames(oppName));
  if (!games.length) return '<div class="empty">No games charted vs this team yet.</div>';
  const { abs } = collect(games);
  const pitches = ourP(collect(games).pitches);   // pitch types: games vs us only
  const nSc = games.filter(g => g.scout).length;
  const T = hitterSummary(abs);
  const allBy = byPitch(pitches);
  const best = allBy.filter(t => t.n >= 8).sort((a, b) => (b.outs - b.hits * 2 + b.SS) - (a.outs - a.hits * 2 + a.SS)).slice(0, 2).filter(t => t.outs > 0);
  const hurt = allBy.filter(t => t.hits >= 2).sort((a, b) => b.hits - a.hits).slice(0, 2);
  const team = `<div class="dcTeam">
      <div><div class="k">${nSc ? 'As a lineup (all games)' : 'As a lineup vs us'}</div><div class="v">${avg3(T.h, T.ab)} AVG · ${pctStr(T.k, T.pa)} K · ${pctStr(T.bb + T.hbp, T.pa)} BB</div></div>
      <div><div class="k">First pitch</div><div class="v">${T.fpN ? `Swing ${pctStr(T.fpSwing, T.fpN)} of the time` : '—'}</div></div>
      <div><div class="k">Works best vs them</div><div class="v">${best.map(t => `${esc(t.code)} <span class="dim">(${t.outs} outs, ${t.SS} whiffs)</span>`).join(' · ') || '—'}</div></div>
      <div><div class="k">They've hit</div><div class="v">${hurt.map(t => `${esc(t.code)} <span class="dim">(${t.hits} hits)</span>`).join(' · ') || '—'}</div></div>
    </div>`;

  // batting order from the most recent game; everyone else goes in "Also seen"
  const latest = games[0];
  const order = latest.order.map(bid => hkey(latest, bid));
  const groups = groupHitters(abs).filter(gr => !isPlaceholder(gr.name));
  const inLineup = order.map((k, i) => ({ gr: groups.find(gr => gr.hkey === k), i })).filter(x => x.gr);
  const others = groups.filter(gr => !order.includes(gr.hkey)).sort((a, b) => a.slot - b.slot || a.name.localeCompare(b.name));

  const read = gr => {
    const precs = pitches.filter(x => x.hkey === gr.hkey);
    const plan = scoutPlan(gr.recs, precs);
    const outT = plan.T.filter(t => t.outs > 0 && t.hits === 0).sort((a, b) => (b.outs * 2 + b.SS) - (a.outs * 2 + a.SS)).slice(0, 2);
    const whiffT = plan.T.filter(t => t.SS >= 2).sort((a, b) => b.SS - a.SS)[0];
    const ks = precs.filter(x => x.last && x.ab.end && x.ab.end.type === 'K').map(x => x.p.code);
    const top = outT.length ? outT : whiffT ? [whiffT] : [];
    const hurtT = plan.T.filter(t => t.hits > 0 && t.hits >= t.outs).sort((a, b) => b.hits - a.hits);
    return { S: plan.S, top, ks, whiffT, hurtT };
  };
  const rows = inLineup.map(({ gr, i }) => {
    const { S, top, ks, whiffT, hurtT } = read(gr);
    const dots = gr.recs.map(r => dotFromAB(r.ab, r.g, 0, false)).filter(Boolean);
    const sub = [ks.length ? `K on ${esc(tally(ks))}` : '', whiffT ? `misses ${esc(whiffT.code)} ${whiffT.SS}×` : ''].filter(Boolean).join(' · ');
    const getOut = top.length ? `<div class="go">${top.map(t => esc(t.code)).join(' · ')}</div><div class="meta">${sub || `${top[0].outs} out${top[0].outs > 1 ? 's' : ''}, no hits`}</div>` : '<span class="meta">No pattern yet</span>';
    const watch = hurtT.length ? hurtT.map(t => `<b>${esc(t.code)}</b> ${t.hits}H${t.xbh ? ` (${t.xbh} XBH)` : ''}`).join(' · ') : '<span class="meta">—</span>';
    const taker = S.fpN && S.fpSwing / S.fpN <= 0.25;
    const fp = S.fpN >= 3 ? (S.fpSwing / S.fpN >= 0.6 ? 'Swinger' : taker ? 'Taker' : 'Mixed') + ` <span class="meta">${taker ? S.fpN - S.fpSwing : S.fpSwing}/${S.fpN}</span>` : '<span class="meta">—</span>';
    const type = [];
    if (S.sprayN >= 3) type.push(S.dirs.Pull / S.sprayN >= 0.6 ? 'Pull' : S.dirs.Oppo / S.sprayN >= 0.5 ? 'Oppo' : 'All fields');
    if (S.ipN >= 3) { if (S.con.GB / S.ipN >= 0.6) type.push('Ground ball'); else if ((S.con.FB + S.con.PU) / S.ipN >= 0.6) type.push('In the air'); }
    const note = notes[hitterNoteKey(oppName, gr.name)];
    const h = hitter(latest, latest.order[i]);
    const pos = h.pos || gr.pos || '';
    return `<tr>
        <td class="slot">${i + 1}</td>
        <td><div class="nm">${gr.num ? '#' + esc(gr.num) + ' ' : ''}${esc(gr.name)}</div><div class="meta">${esc(pos)}${pos ? ' · ' : ''}Bats ${esc(gr.bats)}</div></td>
        <td><div class="ln">${S.h}-${S.ab}</div><div class="meta">${S.k} K · ${S.bb + S.hbp} BB${S.d2 + S.d3 + S.hr ? ` · ${S.d2 + S.d3 + S.hr} XBH` : ''}</div></td>
        <td><div class="spr">${fieldSVG(dots, { dotR: 3.2 })}</div></td>
        <td><div class="ty">${type.join(' · ') || '<span class="meta">—</span>'}</div><div class="meta">1st pitch: ${fp}</div></td>
        <td>${getOut}</td>
        <td class="wo">${watch}</td>
        <td>${note ? `<div class="nt">${esc(note)}</div>` : '<div class="write"></div><div class="write"></div>'}</td>
      </tr>`;
  }).join('');
  const also = others.length ? `<div class="dcAlso"><b>Also seen:</b> ${others.map(gr => {
      const { S, top } = read(gr);
      return `${gr.num ? '#' + esc(gr.num) + ' ' : ''}${esc(gr.name)} <span class="meta">${S.h}-${S.ab}${top.length ? ' · out pitch ' : ''}</span>${top.length ? `<b class="good">${top.map(t => esc(t.code)).join(', ')}</b>` : ''}`;
    }).join(' &nbsp;·&nbsp; ')}</div>` : '';

  const dates = games.map(g => fmtDate(g.date)).reverse().join(', ');
  const pa = abs.filter(r => r.ab.end && r.ab.end.type !== 'NR').length;
  return `<div class="dcard">
    <div class="dcHead"><div><h1>${esc(oppName)}</h1><div class="sub">Dugout card · ${games.length} game${games.length > 1 ? 's' : ''} charted${nSc ? ` (${nSc} scouted)` : ''} (${esc(dates)}) · ${pa} plate appearances</div></div>
      <div class="right">Printed ${esc(fmtDate(todayISO()))}<br>Dugout Spray</div></div>
    ${team}
    <table class="dc">
      <colgroup><col style="width:3.5%"><col style="width:15%"><col style="width:7.5%"><col style="width:8.5%"><col style="width:13%"><col><col style="width:14.5%"><col style="width:14.5%"></colgroup>
      <thead><tr><th></th><th>Hitter</th><th>${nSc ? 'Line' : 'vs us'}</th><th>Spray</th><th>Type</th><th>Get him out</th><th>Watch out</th><th>Notes</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${also}
    <div class="dcFoot">${CONTACTS.map(c => `<span><i style="background:${c.color}"></i>${c.label}</span>`).join('')}<span>● filled = hit · ○ open = out</span><span class="right">Lineup order from the most recent game (${esc(fmtDate(latest.date))})</span></div>
  </div>`;
}

/* ---------------- Pitcher report: one pitcher, one game, data only ----------------
   Page 1: counting + rate lines, each pitch, pitch by count. Page 2: pitch calls by count. Page 3: after 3 pitches, batter results,
   balls in play, inning by inning. Page 4: every batter. "Season" = every game charted for him. */
const PR_CGROUPS = [
  { label: 'First pitch', sub: '0-0', test: (b, s) => b === 0 && s === 0 },
  { label: 'Ahead', sub: '0-1, 0-2, 1-2', test: (b, s) => s > b },
  { label: 'Even', sub: '1-1, 2-2', test: (b, s) => b === s && b > 0 },
  { label: 'Behind', sub: '1-0, 2-0, 2-1, 3-0, 3-1', test: (b, s) => b > s && !(b === 3 && s === 2) },
  { label: 'Full', sub: '3-2', test: (b, s) => b === 3 && s === 2 }
];
const prReached = ab => !!(ab.end && (isHit(ab) || ab.end.type === 'BB' || ab.end.type === 'HBP' || ab.end.type === 'CI' || (ab.end.type === 'IP' && ab.end.result === 'ROE')));
// Games our pitcher (by name) threw in, newest first
function pitcherGames(pk) { return sortGames(ourGames().filter(g => g.pitchers.some(p => norm(p.name) === pk) && (runnerOuts([g], pk) || g.atBats.some(a => a.pitches.some(p => norm(pitcherName(g, p.pid)) === pk))))); }
// Every number on the report for one pitcher over a set of games.
// Batters (and their results) belong to whoever threw the last pitch of the at-bat.
function pitcherReportData(games, pk) {
  const { abs, pitches } = collect(games);
  const precs = pitches.filter(x => x.pkey === pk);
  const ABs = abs.filter(r => r.ab.end && r.ab.end.type !== 'NR' && r.ab.pitches.length && norm(r.pname) === pk).map(r => r.ab);
  const H = ABs.filter(isHit);
  return {
    S: pitcherSummary(precs), precs, ABs, n: precs.length,
    cnt: r => precs.filter(x => x.p.r === r).length,
    bf: ABs.length, outs: ABs.reduce((t, a) => t + outsOn(a), 0) + runnerOuts(games, pk),
    ab: ABs.filter(isOfficialAB).length, H,
    tb: H.reduce((t, a) => t + ({ '1B': 1, '2B': 2, '3B': 3, HR: 4 })[a.end.result], 0),
    k: ABs.filter(a => a.end.type === 'K').length, bb: ABs.filter(a => a.end.type === 'BB').length, hbp: ABs.filter(a => a.end.type === 'HBP').length,
    ip: ABs.filter(a => a.end.type === 'IP'),
    saw3: ABs.filter(a => a.pitches.length >= 3),
    two3: ABs.filter(a => a.pitches.length >= 3 && a.pitches.slice(0, 3).filter(p => isStrike(p.r)).length >= 2),
    short: ABs.filter(a => a.pitches.length <= 3),
    six: ABs.filter(a => a.pitches.length >= 6),
    after3: (b, s) => ABs.filter(a => a.pitches.length >= 4 && a.pitches[3].b === b && a.pitches[3].s === s)
  };
}
// Pitch calls by count: how each pitch did in each part of the count, this game beside the season.
const PC_FEW = 10;   // a number based on fewer than this many is too little to judge: shown in gray italics
function pitchCallsHTML(game, season, hand) {
  const mine = l => hand === 'all' ? l : l.filter(x => x.bats === hand);
  const G = mine(game), Z = mine(season);
  const pc = (n, d) => d ? Math.round(100 * n / d) + '%' : '—';
  const avg = (n, d) => d ? (n / d).toFixed(3).replace(/^0/, '') : '—';
  // at-bats and hits belong to the pitch that ended them
  const sum = l => {
    const end = l.filter(x => x.last && isOfficialAB(x.ab)), hits = end.filter(x => isHit(x.ab));
    const st = l.filter(x => isStrike(x.p.r)).length;
    return { n: l.length, st, good: st - hits.length, sw: l.filter(x => SWING.has(x.p.r)).length, miss: l.filter(x => x.p.r === 'SS').length, ab: end.length, h: hits.length,
      tb: hits.reduce((t, x) => t + ({ '1B': 1, '2B': 2, '3B': 3, HR: 4 })[x.ab.end.result], 0) };
  };
  const few = n => n && n < PC_FEW ? ' prFew' : '';   // by what the number is based on: pitches, swings or at-bats
  const row = (label, g, z, gN, zN, cls) => `<tr class="${cls || ''}"><td>${label}</td><td>${g.n || '—'}</td><td>${g.n ? pc(g.n, gN) : '—'}</td><td class="${few(g.n)}">${pc(g.st, g.n)}</td><td class="${few(g.n)}">${pc(g.good, g.n)}</td><td>${g.ab ? `${g.h}-${g.ab}` : '—'}</td>
      <td class="prSea prDiv">${z.n}</td><td class="prSea">${pc(z.n, zN)}</td><td class="prSea${few(z.n)}">${pc(z.st, z.n)}</td><td class="prSea${few(z.n)}">${pc(z.good, z.n)}</td><td class="prSea${few(z.sw)}">${pc(z.miss, z.sw)}</td><td class="prSea${few(z.ab)}">${avg(z.h, z.ab)}</td><td class="prSea${few(z.ab)}">${avg(z.tb, z.ab)}</td></tr>`;
  const body = PR_CGROUPS.map(gp => {
    const inG = G.filter(x => gp.test(x.p.b, x.p.s)), inZ = Z.filter(x => gp.test(x.p.b, x.p.s));
    return `<tr class="prGrp"><td colspan="13">${gp.label} <span>${gp.sub}</span></td></tr>` + (inZ.length
      ? codeOrder(inZ).map(c => row(esc(c), sum(inG.filter(x => x.p.code === c)), sum(inZ.filter(x => x.p.code === c)), inG.length, inZ.length)).join('')
      : '<tr><td colspan="13" class="prNone">No pitches</td></tr>');
  }).join('');
  return `<table class="prT prCalls"><thead><tr class="prTop"><th></th><th colspan="5">This game</th><th colspan="7" class="prSea prDiv">Season</th></tr>
    <tr><th>Pitch</th><th>Thrown</th><th>Usage</th><th>Strike %</th><th>Good %</th><th>H-AB</th><th class="prSea prDiv">Thrown</th><th class="prSea">Usage</th><th class="prSea">Strike %</th><th class="prSea">Good %</th><th class="prSea">Whiff %</th><th class="prSea">AVG</th><th class="prSea">SLG</th></tr></thead>
    <tbody>${body}${Z.length ? row('All counts', sum(G), sum(Z), G.length, Z.length, 'prTot') : ''}</tbody></table>`;
}
const PC_HANDS = [['all', 'All hitters'], ['R', 'vs RHH'], ['L', 'vs LHH'], ['S', 'vs Switch']];
function pitcherReportHTML(pname, gameId, hand) {
  hand = hand || 'all';
  const pk = norm(pname);
  const g = loadGame(gameId);
  if (!g) return '<div class="empty">Game not found.</div>';
  const seasonGames = pitcherGames(pk);
  const R = pitcherReportData([g], pk), Z = pitcherReportData(seasonGames, pk);
  const pc = (n, d) => d ? Math.round(100 * n / d) + '%' : '—';
  const avg = (n, d) => d ? (n / d).toFixed(3).replace(/^0/, '') : '—';
  const ipStr = o => `${Math.floor(o / 3)}.${o % 3}`;
  const perInn = r => r.outs ? (r.n / (r.outs / 3)).toFixed(1) : '—';
  const perBF = r => r.bf ? (r.n / r.bf).toFixed(1) : '—';
  const whip = r => r.outs ? ((r.bb + r.H.length) / (r.outs / 3)).toFixed(2) : '—';
  const obp = r => avg(r.H.length + r.bb + r.hbp, r.ab + r.bb + r.hbp);
  const bip = r => r.ip.filter(a => a.end.result !== 'HR');
  const babip = r => avg(bip(r).filter(isHit).length, bip(r).length);
  // 1-2-3 inning: three batters in the inning, all his, all retired (a fielder's choice puts the batter on base)
  let one23 = 0;
  { const by = {}; for (const a of g.atBats) { if (!a.end || a.end.type === 'NR') continue; (by[a.inning] = by[a.inning] || []).push(a); }
    for (const k in by) { const l = by[k]; if (l.length === 3 && l.every(a => R.ABs.includes(a) && isOutAB(a) && a.end.result !== 'FC')) one23++; } }
  const box = (v, k, sub) => `<div><div class="v">${v}</div><div class="k">${k}</div><div class="s">${sub || '&nbsp;'}</div></div>`;
  const ss = v => `season ${v}`;
  const xbh = R.H.filter(a => a.end.result !== '1B').length;
  const line1 = [box(ipStr(R.outs), 'Innings'), box(R.n, 'Pitches'), box(R.bf, 'Batters'), box(perInn(R), 'Pitches / inning', ss(perInn(Z))), box(perBF(R), 'Pitches / batter', ss(perBF(Z))),
    box(R.k, 'K'), box(R.bb, 'BB'), box(R.hbp, 'HBP'), box(R.H.length, 'Hits', xbh ? `${xbh} extra-base` : ''), box(one23, '1-2-3 innings')].join('');
  const line2 = [box(pc(R.S.strikes, R.n), 'Strike %', ss(pc(Z.S.strikes, Z.n))), box(pc(R.S.fpS, R.S.fpN), '1st-pitch strike %', ss(pc(Z.S.fpS, Z.S.fpN))),
    box(pc(R.cnt('CS') + R.cnt('SS'), R.n), 'CSW %', ss(pc(Z.cnt('CS') + Z.cnt('SS'), Z.n))), box(pc(R.S.whiffs, R.S.swings), 'Whiff %', ss(pc(Z.S.whiffs, Z.S.swings))),
    box(pc(R.k, R.bf), 'K %', ss(pc(Z.k, Z.bf))), box(pc(R.bb, R.bf), 'BB %', ss(pc(Z.bb, Z.bf))), box(whip(R), 'WHIP', ss(whip(Z))),
    box(avg(R.H.length, R.ab), 'Opp AVG', ss(avg(Z.H.length, Z.ab))), box(obp(R), 'Opp OBP', ss(obp(Z))), box(avg(R.tb, R.ab), 'Opp SLG', ss(avg(Z.tb, Z.ab)))].join('');

  // Each pitch
  const BP = byPitch(R.precs);
  const tot = BP.reduce((o, t) => { for (const k of ['n', 'B', 'CS', 'SS', 'F', 'X', 'HBP', 'hits', 'k']) o[k] += t[k] || 0; return o; }, { n: 0, B: 0, CS: 0, SS: 0, F: 0, X: 0, HBP: 0, hits: 0, k: 0 });
  const pRow = (t, label, cls) => `<tr class="${cls || ''}"><td>${label}</td><td>${t.n}</td><td>${pc(t.n, tot.n)}</td><td>${pc(t.n - t.B - t.HBP, t.n)}</td><td>${pc(t.CS + t.SS, t.n)}</td><td>${t.B + t.HBP}</td><td>${t.CS}</td><td>${t.SS}</td><td>${t.F}</td><td>${t.X}</td><td>${t.hits}</td><td>${t.k}</td></tr>`;
  const pitchTable = `<table class="prT"><thead><tr><th>Pitch</th><th>Thrown</th><th>Usage</th><th>Strike %</th><th>CSW %</th><th>Balls</th><th>Called str.</th><th>Swing &amp; miss</th><th>Foul</th><th>In play</th><th>Hits</th><th>K</th></tr></thead><tbody>
    ${BP.map(t => pRow(t, esc(t.code))).join('')}${pRow(tot, 'Total', 'prTot')}</tbody></table>`;
  const codes = BP.map(t => t.code);
  const countTable = `<table class="prT"><thead><tr><th>Count</th>${codes.map(c => `<th>${esc(c)}</th>`).join('')}<th>Total</th></tr></thead><tbody>${PR_CGROUPS.map(gp => {
    const xs = R.precs.filter(x => gp.test(x.p.b, x.p.s));
    return `<tr><td>${gp.label} <span class="prCs">${gp.sub}</span></td>${codes.map(c => { const n = xs.filter(x => x.p.code === c).length; return `<td>${n || '<span class="prZ">·</span>'}</td>`; }).join('')}<td class="prRt">${xs.length}</td></tr>`;
  }).join('')}</tbody></table>`;

  // Results rows: Out (includes K and fielder's choice) + Hits + BB/HBP + Error/CI = Batters
  const rr = (label, list, cls) => `<tr class="${cls || ''}"><td>${label}</td><td>${list.length}</td><td>${list.filter(isOutAB).length}</td><td>${list.filter(a => a.end.type === 'K').length}</td><td>${list.filter(isHit).length}</td><td>${list.filter(a => a.end.type === 'BB' || a.end.type === 'HBP').length}</td><td>${list.filter(a => a.end.type === 'CI' || (a.end.type === 'IP' && a.end.result === 'ROE')).length}</td></tr>`;
  const rHead = first => `<thead><tr><th>${first}</th><th>Batters</th><th>Out</th><th>K</th><th>Hits</th><th>BB / HBP</th><th>Error / CI</th></tr></thead>`;
  const a3 = `<div class="prBoxes">
      <div><div class="k">2 of first 3 pitches strikes</div><div class="v">${R.two3.length} of ${R.saw3.length} · ${pc(R.two3.length, R.saw3.length)}</div><div class="s">Batters who saw 3+ pitches · season ${pc(Z.two3.length, Z.saw3.length)}</div></div>
      <div><div class="k">At-bats over in 3 pitches or fewer</div><div class="v">${R.short.length} of ${R.bf} · ${pc(R.short.length, R.bf)}</div><div class="s">season ${pc(Z.short.length, Z.bf)}</div></div>
      <div><div class="k">At-bats of 6+ pitches</div><div class="v">${R.six.length} of ${R.bf}</div><div class="s">season ${pc(Z.six.length, Z.bf)}</div></div>
    </div>
    <table class="prT">${rHead('Where the at-bat stood after 3 pitches')}<tbody>
      ${rr('Over in 1–3 pitches', R.short)}${rr('0-2', R.after3(0, 2))}${rr('1-2', R.after3(1, 2))}${rr('2-1', R.after3(2, 1))}${rr('3-0', R.after3(3, 0))}${rr('All batters', R.ABs, 'prTot')}
    </tbody></table>`;
  const fpNotInPlay = R.ABs.filter(a => a.pitches[0].r !== 'X' && a.pitches[0].r !== 'HBP');
  const lead = []; { const seen = new Set(); for (const a of g.atBats) { if (!a.end || a.end.type === 'NR' || seen.has(a.inning)) continue; seen.add(a.inning); if (R.ABs.includes(a)) lead.push(a); } }
  const resTable = `<table class="prT">${rHead('Batters')}<tbody>
    ${rr('After 0-1', fpNotInPlay.filter(a => a.pitches[0].r !== 'B'))}${rr('After 1-0', fpNotInPlay.filter(a => a.pitches[0].r === 'B'))}
    ${rr('Got to 2 strikes', R.ABs.filter(a => a.pitches.some(p => p.s === 2) || a.end.type === 'K'))}${rr('Got to 3 balls', R.ABs.filter(a => a.pitches.some(p => p.b === 3) || a.end.type === 'BB'))}
    ${rr('Leadoff batter of inning', lead)}</tbody></table>`;
  const bt = R.ip.filter(a => a.end.contact);
  const bRow = (k, label) => { const l = bt.filter(a => a.end.contact === k); return `<tr><td>${label}</td><td>${l.length}</td><td>${pc(l.length, bt.length)}</td><td>${l.filter(isHit).length}</td></tr>`; };
  const bipTable = `<table class="prT"><thead><tr><th>Ball in play</th><th>Total</th><th>%</th><th>Hits</th></tr></thead><tbody>
    ${bRow('GB', 'Ground ball')}${bRow('LD', 'Line drive')}${bRow('FB', 'Fly ball')}${bRow('PU', 'Pop up')}${bRow('BU', 'Bunt')}
    <tr class="prTot"><td>BABIP</td><td colspan="3">${babip(R)} <span class="prCs">season ${babip(Z)}</span></td></tr></tbody></table>`;
  const inns = [...new Set(R.ABs.map(a => a.inning))].sort((a, b) => a - b);
  const innTable = `<table class="prT"><thead><tr><th>Inning</th><th>Batters</th><th>Pitches</th><th>Strike %</th><th>K</th><th>BB</th><th>HBP</th><th>H</th></tr></thead><tbody>${inns.map(i => {
    const L = R.ABs.filter(a => a.inning === i), ps = R.precs.filter(x => x.ab.inning === i);
    return `<tr><td>${inningLabel(i)}</td><td>${L.length}</td><td>${ps.length}</td><td>${pc(ps.filter(x => isStrike(x.p.r)).length, ps.length)}</td><td>${L.filter(a => a.end.type === 'K').length}</td><td>${L.filter(a => a.end.type === 'BB').length}</td><td>${L.filter(a => a.end.type === 'HBP').length}</td><td>${L.filter(isHit).length}</td></tr>`;
  }).join('')}</tbody></table>`;
  const logRows = R.ABs.map((a, i) => {
    const h = hitter(g, a.batterId);
    const mine = a.pitches.filter(p => norm(pitcherName(g, p.pid)) === pk);
    return `<tr><td>${i + 1}</td><td>${inningLabel(a.inning)}</td><td class="prL">${h.num ? '#' + esc(h.num) + ' ' : ''}${esc(h.name)} <span class="prCs">${esc(h.bats || 'R')}</span></td><td>${mine.length}</td><td class="prL prSeq">${mine.map(p => `<span class="prPP">${esc(p.code)}<i>${PR_SHORT[p.r]}</i></span>`).join('')}</td><td class="prL">${esc(endLabel(a))}</td></tr>`;
  }).join('');

  const head = pg => `<div class="prHead"><div><h1>${esc(pname)}</h1><div class="prSub">vs ${esc(g.opponent)} · ${esc(fmtDate(g.date))}</div></div><div class="prRight">Pitcher report · page ${pg} of 4<br>Dugout Spray</div></div>`;
  const foot = txt => `<div class="prFoot"><span>${txt}</span><span class="prRight">Printed ${esc(fmtDate(todayISO()))}</span></div>`;
  return `<div class="prPage">${head(1)}
      <div class="prLine">${line1}</div>
      <div class="prLine">${line2}</div>
      <div><div class="prH2">Each pitch</div>${pitchTable}</div>
      <div><div class="prH2">Pitch thrown by count</div>${countTable}</div>
      ${foot(`Strike = called, swinging, foul or in play; balls include HBP. CSW = called strikes + swing &amp; miss ÷ pitches. Whiff = swing &amp; miss ÷ swings. K% / BB% ÷ batters. WHIP = (BB + H) ÷ innings. Opp AVG / SLG ÷ at-bats; OBP = (H + BB + HBP) ÷ (AB + BB + HBP); sacrifices aren't charted, so they count as at-bats. Innings = outs on his batters + runner outs logged while he pitched. Season = ${seasonGames.length} game${seasonGames.length === 1 ? '' : 's'} charted for him.`)}
    </div>
    <div class="prPage">${head(2)}
      <div class="prCallHead"><div class="prH2">Pitch calls by count · ${PC_HANDS.find(h => h[0] === hand)[1]}</div>
        <div class="prHand noprint">${PC_HANDS.map(([k, l]) => `<button class="${k === hand ? 'on' : ''}" data-a="prHand" data-v="${k}">${l}</button>`).join('')}</div></div>
      <div>${pitchCallsHTML(R.precs, Z.precs, hand)}</div>
      ${foot(`Good % = strikes that weren't hits ÷ pitches. Gray italics = based on fewer than ${PC_FEW} (pitches, swings or at-bats). H-AB, AVG, SLG = at-bats that ended on that pitch. Season = ${seasonGames.length} game${seasonGames.length === 1 ? '' : 's'}, this one included.`)}
    </div>
    <div class="prPage">${head(3)}
      <div><div class="prH2">After 3 pitches</div>${a3}</div>
      <div><div class="prH2">Batter results</div>${resTable}</div>
      <div class="prTwo"><div><div class="prH2">Balls in play</div>${bipTable}</div><div><div class="prH2">Inning by inning</div>${innTable}</div></div>
      ${foot(`Out includes strikeouts (K is shown separately as well) and fielder's choices. Out + Hits + BB/HBP + Error/CI = Batters. After 0-1 / 1-0 = first pitch a strike / a ball, not put in play. BABIP = hits on balls in play (not HR) ÷ balls in play. 1-2-3 inning = three batters, three outs, nobody reached. Hits and K count on the pitch that ended the at-bat; a batter belongs to the pitcher who threw his last pitch.`)}
    </div>
    <div class="prPage">${head(4)}
      <div><div class="prH2">Every batter</div>
      <table class="prT prLog"><thead><tr><th>#</th><th>Inn</th><th class="prL">Batter</th><th>Pitches</th><th class="prL">Sequence</th><th class="prL">Result</th></tr></thead><tbody>${logRows || '<tr><td colspan="6" class="prL">No batters.</td></tr>'}</tbody></table>
      <div class="prNote">B ball · CS called strike · SS swing &amp; miss · F foul · IP in play · HBP hit by pitch</div></div>
      ${foot('')}
    </div>`;
}

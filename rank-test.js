// Loads the site's logic (everything before the rendering section) and checks rankings and tie-breakers.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(process.argv[2], 'utf8');
const logic = html.slice(html.indexOf('<script>') + 8, html.indexOf('// ---------- rendering'));
const ctx = { localStorage: { getItem: () => null, setItem() {} }, console };
vm.createContext(ctx);
vm.runInContext(logic + '\nthis.api = { get S() { return S; }, set S(v) { S = v; }, fresh, ranked, stats, genRound, playoffTeams, makePlayoff, series, bracketState, seedOrder, assignCourts, stampFinishes, stageTimes, clock, valid, pairName };', ctx);
const A = ctx.api;
const order = () => A.ranked().map(s => s.i + 1);        // 1-based pair numbers
const game = (ta, tb, a, b) => ({ ta: ta.map(p => p - 1), tb: tb.map(p => p - 1), a, b });
const fill = r => ({ type: 'random', courts: r });
const eq = (x, y, m) => assert.strictEqual(JSON.stringify(x), JSON.stringify(y), m);
let pass = 0; const t = (name, fn) => { fn(); pass++; console.log('ok  ' + name); };

t('wins first: a 1-0 pair beats a 0-1 pair even with worse PD', () => {
  A.S = A.fresh();
  A.S.rounds = [fill([game([1, 2], [3, 4], 21, 19), game([5, 6], [7, 8], 2, 21), game([9, 10], [11, 12], 21, 20 - 18), game([13, 14], [15, 16], 21, 0)])];
  const o = order();
  assert(o.indexOf(1) < o.indexOf(15), 'pair 1 (1-0, +2) must rank above pair 15 (0-1)');
  assert(o.indexOf(3) > o.indexOf(13));
});

t('same wins: point differential decides', () => {
  A.S = A.fresh();
  A.S.rounds = [fill([game([1, 2], [3, 4], 21, 10), game([5, 6], [7, 8], 21, 19), game([9, 10], [11, 12], 21, 15), game([13, 14], [15, 16], 21, 20)])];
  // winners: 1,2 (+11)  9,10 (+6)  5,6 (+2)  13,14 (+1)
  eq(order().slice(0, 8), [1, 2, 9, 10, 5, 6, 13, 14]);
  // losers: 15,16 (-1) 7,8 (-2) 11,12 (-6) 3,4 (-11)
  eq(order().slice(8), [15, 16, 7, 8, 11, 12, 3, 4]);
});

t('same wins and PD: points for decides', () => {
  A.S = A.fresh();
  A.S.rounds = [fill([game([1, 2], [3, 4], 21, 19), game([5, 6], [7, 8], 25, 23), game([9, 10], [11, 12], 23, 21), game([13, 14], [15, 16], 22, 20)])];
  // all winners +2: PF 25 (5,6) > 23 (9,10) > 22 (13,14) > 21 (1,2)
  eq(order().slice(0, 8), [5, 6, 9, 10, 13, 14, 1, 2]);
  // losers all -2: PF 23 (7,8) > 21 (11,12) > 20 (15,16) > 19 (3,4)
  eq(order().slice(8), [7, 8, 11, 12, 15, 16, 3, 4]);
});

t('everything equal: lower pair number goes first', () => {
  A.S = A.fresh();
  A.S.rounds = [fill([game([1, 2], [3, 4], 21, 19), game([5, 6], [7, 8], 21, 19), game([9, 10], [11, 12], 21, 19), game([13, 14], [15, 16], 21, 19)])];
  eq(order(), [1, 2, 5, 6, 9, 10, 13, 14, 3, 4, 7, 8, 11, 12, 15, 16]);
});

t('stats add up across rounds (W, L, PD, PF) and skip unfinished games', () => {
  A.S = A.fresh();
  A.S.rounds = [
    fill([game([1, 2], [3, 4], 21, 15), game([5, 6], [7, 8], 18, 21), game([9, 10], [11, 12], 21, 19), game([13, 14], [15, 16], 21, 11)]),
    fill([game([1, 5], [9, 13], 19, 21), game([2, 6], [10, 14], 21, 17), game([3, 7], [11, 15], 21, 23), game([4, 8], [12, 16], 14, null)]),
  ];
  const s = A.stats()[0]; // pair 1: won 21-15, lost 19-21
  eq([s.w, s.l, s.pf, s.pa], [1, 1, 40, 36]);
  const p4 = A.stats()[3]; // pair 4: lost 15-21, R2 game unfinished
  eq([p4.w, p4.l, p4.pf, p4.pa], [0, 1, 15, 21]);
  const tie = game([1, 2], [3, 4], 20, 20); A.S.rounds = [fill([tie])];
  assert.strictEqual(A.stats()[0].w + A.stats()[0].l, 0, 'a tied score counts as unfinished');
});

t('Swiss round seeds courts from current rankings (1-4, 5-8, 9-12, 13-16)', () => {
  A.S = A.fresh();
  A.S.rounds = [
    fill([game([1, 2], [3, 4], 21, 10), game([5, 6], [7, 8], 21, 12), game([9, 10], [11, 12], 21, 14), game([13, 14], [15, 16], 21, 16)]),
    fill([game([1, 5], [9, 13], 21, 11), game([2, 6], [10, 14], 21, 13), game([3, 7], [11, 15], 21, 15), game([4, 8], [12, 16], 21, 17)]),
  ];
  A.genRound();
  const r = A.ranked().map(s => s.i), r3 = A.S.rounds[2];
  r3.courts.forEach((g, ci) => {
    const onCourt = [...g.ta, ...g.tb].sort((x, y) => x - y), expect = r.slice(ci * 4, ci * 4 + 4).sort((x, y) => x - y);
    eq(onCourt, expect, `court ${ci + 1}`);
  });
});

t('playoff teams: upper = top 8 snake (1+8, 2+7, 3+6, 4+5), lower = 9-16 snake', () => {
  A.S = A.fresh();
  A.S.rounds = [fill([game([1, 2], [3, 4], 21, 10), game([5, 6], [7, 8], 21, 12), game([9, 10], [11, 12], 21, 14), game([13, 14], [15, 16], 21, 16)])];
  const r = order(), pt = A.playoffTeams(), n = t => t.map(p => p + 1);
  eq(pt.upper.map(n), [[r[0], r[7]], [r[1], r[6]], [r[2], r[5]], [r[3], r[4]]]);
  eq(pt.lower.map(n), [[r[8], r[15]], [r[9], r[14]], [r[10], r[13]], [r[11], r[12]]]);
});

t('playoff series: best of 1 and best of 3, semis 1v4 and 2v3', () => {
  assert.strictEqual(A.series([{ a: 21, b: 18 }], 1).win, 0);
  assert.strictEqual(A.series([{ a: 21, b: 18 }, { a: 15, b: 21 }, { a: null, b: null }], 3).win, null);
  const s = A.series([{ a: 21, b: 18 }, { a: 15, b: 21 }, { a: 19, b: 21 }], 3);
  eq([s.a, s.b, s.win], [1, 2, 1]);
  A.S = A.fresh(); A.S.bestOf = { Semifinal: 1, Final: 3 };
  const bk = A.makePlayoff().upper;
  bk.rounds[0][0][0] = { a: 15, b: 21 }; bk.rounds[0][1][0] = { a: 21, b: 12 };
  const st = A.bracketState(bk);
  eq(st.rounds[0].map(m => m.seeds), [[0, 3], [1, 2]]);
  eq(st.rounds[1][0].seeds, [3, 1], 'seed 4 upset seed 1, seed 2 beat seed 3');
});

t('seeding order puts 1 and 2 on opposite sides', () => {
  eq(A.seedOrder(2), [0, 1]); eq(A.seedOrder(4), [0, 3, 1, 2]); eq(A.seedOrder(8), [0, 7, 3, 4, 1, 6, 2, 5]);
});

const playAll = () => { for (const k of ['upper', 'lower']) for (const rd of A.S.playoff[k].rounds) for (const m of rd) { m[0] = { a: 21, b: 15 }; m[1] = { a: 21, b: 15 }; } }; // two wins covers best of 3
t('32 pairs: 8 courts, quarterfinals, every match on its own court at the start', () => {
  A.S = A.fresh({ pairs: 32, random: 1, swiss: 2 });
  for (let r = 0; r < 3; r++) { A.genRound(); A.S.rounds[r].courts.forEach(g => { g.a = 21; g.b = 10; }); }
  eq(A.S.rounds.map(r => r.courts.length), [8, 8, 8]);
  eq(A.S.rounds.map(r => r.type), ['random', 'swiss', 'swiss']);
  A.S.playoff = A.makePlayoff();
  const st = A.bracketState(A.S.playoff.upper);
  eq(st.rounds.map(r => r.map(m => m.name)[0]), ['Quarterfinal', 'Semifinal', 'Final']);
  eq(st.rounds[0].map(m => m.seeds), [[0, 7], [3, 4], [1, 6], [2, 5]]);
  A.assignCourts();
  const first = Object.entries(A.S.playoff.courts).filter(([k]) => k.split('-')[1] === '0').map(([, c]) => c);
  eq([...first].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8], 'all 8 quarterfinals on different courts');
  playAll(); assert.strictEqual(A.bracketState(A.S.playoff.upper).champ, 0, 'top seed wins when every top team wins');
});

t('20 pairs: 5 teams a bracket, top seeds get byes, no court double-booked', () => {
  A.S = A.fresh({ pairs: 20, random: 2, swiss: 0 });
  for (let r = 0; r < 2; r++) { A.genRound(); A.S.rounds[r].courts.forEach(g => { g.a = 21; g.b = 10; }); }
  A.S.playoff = A.makePlayoff();
  const st = A.bracketState(A.S.playoff.upper);
  eq(st.rounds[0].map(m => m.bye), [true, false, true, true], 'seeds 1, 2, 3 get byes; 4 plays 5');
  eq(st.rounds[1].map(m => m.seeds.map(s => s === null ? null : s + 1)), [[1, null], [2, 3]], 'seeds 2 and 3 meet straight away');
  A.assignCourts();
  // matches playable at the same moment must be on different courts
  const startNow = ['upper', 'lower'].flatMap(k => A.bracketState(A.S.playoff[k]).rounds.flat().filter(m => m.known && m.win == null).map(m => A.S.playoff.courts[`${k}-${m.r}-${m.j}`]));
  assert.strictEqual(new Set(startNow).size, startNow.length, 'no court double-booked: ' + startNow);
  assert(startNow.every(c => c >= 1 && c <= 5));
  playAll(); assert.strictEqual(A.bracketState(A.S.playoff.lower).champ, 0);
});

t('8 pairs: two teams a bracket, straight to the final', () => {
  A.S = A.fresh({ pairs: 8, random: 1, swiss: 1 });
  A.S.playoff = A.makePlayoff();
  const st = A.bracketState(A.S.playoff.upper);
  eq(st.rounds.map(r => r.length), [1]); assert.strictEqual(st.rounds[0][0].name, 'Final');
});

t('empty names fall back to the grey default', () => {
  A.S = A.fresh(); A.S.pairs[2] = ['Sam', '  '];
  assert.strictEqual(A.pairName(0), '1A & 1B'); assert.strictEqual(A.pairName(2), 'Sam & 3B');
});

t('old saves (fixed 16-pair format) still load', () => {
  const old = { tab: 'playoffs', pairs: Array.from({ length: 16 }, () => ['', '']), rounds: [], bestOf: { semi: 1, final: 3 },
    playoff: { upper: { teams: [[0, 7], [1, 6], [2, 5], [3, 4]], semis: [[0, 1, 2].map(() => ({ a: null, b: null })), [0, 1, 2].map(() => ({ a: null, b: null }))], final: [0, 1, 2].map(() => ({ a: null, b: null })) },
      lower: { teams: [[8, 15], [9, 14], [10, 13], [11, 12]], semis: [[0, 1, 2].map(() => ({ a: null, b: null })), [0, 1, 2].map(() => ({ a: null, b: null }))], final: [0, 1, 2].map(() => ({ a: null, b: null })) } } };
  assert(A.valid(old)); eq(old.config, { pairs: 16, random: 2, swiss: 3, courts: 4 }); assert(old.schedule.gameMin === 20); eq(old.bestOf, { Semifinal: 1, Final: 3 });
  assert(!A.valid({ ...A.fresh(), config: { pairs: 18, random: 2, swiss: 3 } }), 'pairs must be a multiple of 4');
});

t('every size 8-40 and court count: courts are never double-booked and never left idle while a match waits', () => {
  for (let pairs = 8; pairs <= 40; pairs += 4) for (let courts = 1; courts <= pairs / 4; courts++) for (let trial = 0; trial < 8; trial++) {
    A.S = A.fresh({ pairs, random: 1, swiss: 0, courts });
    A.S.playoff = A.makePlayoff();
    for (;;) {
      A.assignCourts();
      const map = A.S.playoff.courts;
      const live = ['upper', 'lower'].flatMap(k => A.bracketState(A.S.playoff[k]).rounds.flat().filter(m => m.known && m.win == null).map(m => ({ k, m, c: map[`${k}-${m.r}-${m.j}`] ?? null })));
      if (!live.length) break;
      const on = live.filter(x => x.c != null).map(x => x.c);
      assert.strictEqual(new Set(on).size, on.length, `${pairs}p/${courts}c: court clash ${on}`);
      assert(on.every(c => c >= 1 && c <= courts), `${pairs}p/${courts}c: court out of range ${on}`);
      assert.strictEqual(on.length, Math.min(courts, live.length), `${pairs}p/${courts}c: a court sits idle while a match waits`);
      const playing = live.filter(x => x.c != null), pick = playing[Math.floor(Math.random() * playing.length)], g = A.S.playoff[pick.k].rounds[pick.m.r][pick.m.j];
      const w = Math.random() < 0.5; g[0] = g[1] = { a: w ? 21 : 10, b: w ? 10 : 21 };
    }
    for (const k of ['upper', 'lower']) assert(A.bracketState(A.S.playoff[k]).champ != null, `${pairs} pairs: no champion`);
  }
});

t('pool round on fewer courts: extra games wait and take the court that frees up', () => {
  A.S = A.fresh({ pairs: 16, random: 2, swiss: 3, courts: 3 });
  A.genRound(); A.assignCourts();
  const r = A.S.rounds[0];
  eq(r.courts.map(g => g.court ?? null), [1, 2, 3, null], 'game 4 waits');
  r.courts[1].a = 21; r.courts[1].b = 15; A.assignCourts();
  eq(r.courts.map(g => g.court ?? null), [1, 2, 3, 2], 'game 4 takes court 2, game 2 keeps it as where it was played');
  r.courts[1].a = null; A.assignCourts(); // un-finishing game 2 must not put two live games on court 2
  const live = r.courts.filter(g => g.a == null || g.b == null).map(g => g.court).filter(c => c != null);
  assert.strictEqual(new Set(live).size, live.length, 'no clash after an edit: ' + live);
});

t('predicted times: waves on fewer courts, breaks, best of 3, and real finish times', () => {
  A.S = A.fresh({ pairs: 16, random: 2, swiss: 3, courts: 3 });
  A.S.schedule = { start: '18:00', gameMin: 20, breaks: [{ after: 4, min: 15 }] };
  const t = A.stageTimes(), at = i => [A.clock(t[i].start), A.clock(t[i].end)].join('-');
  eq(t.map(x => x.name), ['Round 1', 'Round 2', 'Round 3', 'Round 4', 'Round 5', 'Semifinals', 'Finals']);
  eq([at(0), at(4)], ['6:00 PM-6:40 PM', '8:40 PM-9:20 PM'], '4 games on 3 courts = 2 waves of 20 min');
  eq([at(5), at(6)], ['9:35 PM-10:15 PM', '10:15 PM-11:15 PM'], '15 min break, 4 semis in 2 waves, 2 finals best of 3 = 60 min');
  A.S.config.courts = 4;
  eq(A.clock(A.stageTimes()[0].end), '6:20 PM', 'one wave with 4 courts');
  // Round 1 really finished at 6:31 PM: everything after starts from there
  const d = new Date(); d.setHours(18, 31, 0, 0); A.S.rounds = [{ type: 'random', courts: [], doneAt: d.getTime() }];
  eq([A.clock(A.stageTimes()[0].end), A.clock(A.stageTimes()[1].start)], ['6:31 PM', '6:31 PM']);
});

console.log(`\n${pass} checks passed`);

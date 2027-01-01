// How the fish live. Each group of fish has a way of life ("mode"), from the "Bahamas reef life reference" sheet:
// still: a school that hangs beside a coral. swarm: a loose, moving group. graze: they bite the coral and the algae. sand: they take mouthfuls of sand.
// pair: they visit one coral after the other. rest: it sits near the bottom. hide: below a coral. hover: it hangs in one place. roam: alone along the edge of the reef. cruise: open water, away from the reefs.
// shy: how near you can come. paddle: fish that swim with their side fins. deep: height above the ground.
function makeFish(sea) {
const { baseAt, R, W, wrap, near, over, clamp, lerp, ease, step, floorAt, rockAt, cave, reefs, me, bits, ROCK, bitten, cloud } = sea, CM = 1.27;      // CM: length of one centimetre in the sea. It is the same for all fish, and it agrees with the size of the corals.
const PARROT = /parrot|stoplight|princess|redband|midnight/;      // you can hear these eat
const PADDLE = new Set('stoplight stoplight2 queenparrot princess princess2 redband rainbowparrot blueparrot midnight bluehead bluehead2 hogfish spanishhog queenangel frenchangel grayangel rockbeauty foureye banded tang tang2 surgeon trigger sergeant'.split(' '));
const groups = [], rnd = (a, b) => a + R() * (b - a), int = (a, b) => Math.floor(rnd(a, b + 1)), any = a => a[Math.floor(R() * a.length)], turn = d => Math.atan2(Math.sin(d), Math.cos(d));
const ground = (x, y) => rockAt(x, y);
// How high a fish swims. Most stay in the usual zone of their type; some go much higher. Fish that hide, rest, or eat from the sand stay low.
const big_ = (cm, h) => h < 15 || R() < .15 ? h : Math.max(12 + cm * .08, h * lerp(1, .45, step(34, 62, cm)));      // the larger the fish, the nearer it usually stays to the bottom
const SLOW = [.25, .9];      // from here on the side fins help to stop: body lengths per second, each second
const height = (mode, [lo, hi]) => { const h = rnd(lo, hi); return mode === 'rest' || mode === 'hide' || mode === 'sand' ? h : mode === 'graze' ? h + R() ** 3 * 26 : h + R() ** 2 * (mode === 'cruise' ? 70 : 64) - R() * 8; };
function add(mode, names, x, y, o = {}) {
  const g = { mode, x: wrap(x), y: wrap(y), a: R() * TAU, t: rnd(2, 14), q: o.q, home: [x, y], shy: 62, speed: 40, deep: [18, 34], ...o, fish: [] }; g.speed *= .8; if (o.wide && (mode === 'cruise' || mode === 'swarm')) g.wide = o.wide = o.wide * .8;   // small fish: slower, and closer together
  for (const n of names) {
    const cm = FISH[n][5], L = (cm < 24 ? 24 - (24 - cm) * .75 : cm) * CM * rnd(.88, 1.06);      // the smallest fish are drawn larger than they are, so you can see what they are
    let ox = 0, oy = 0;
    for (let k = 0, best = -1; k < 24; k++) { const a = R() * TAU, d = Math.sqrt(R()) * (o.wide || 60), x = Math.cos(a) * d * 1.35, y = Math.sin(a) * d * .8; let m = 1e9; for (const f of g.fish) m = Math.min(m, Math.hypot((f.ox - x) * .7, (f.oy - y) * 1.5) - (f.L + L) * .4); if (m > best || !k) { best = m; ox = x; oy = y; } if (m > 4) break; }
    const f = { n, L, ox, oy, a: g.a, v: 10, ph: R() * 9, own: big_(FISH[n][5], height(mode, g.deep)), wave2: R() * TAU, z: 30, s: R(), t: rnd(0, 5), roll: 0, bend: 0, tail: 0, rate: 3, w: 0, w0: 0, wave: .3, flap: .3, brake: 0, vs: 10, bite: 0, fear: 0, wary: 0, hold: 0, fx: 0, fy: 0, look: 0, p: PADDLE.has(n), sx: 0, sy: 0 };
    f.x = wrap(g.x + ox); f.y = wrap(g.y + oy); f.gx = f.x; f.gy = f.y; f.z = ground(f.x, f.y) + f.own; g.fish.push(f);
  }
  groups.push(g); return g;
}
const many = (n, c) => Array(c).fill(n);
// a place on the reef; lo, hi: how much rock is there
function onReef(q, lo, hi, far = 2) { let x, y; for (let t = 0; t < 40; t++) { const a = R() * TAU, d = Math.sqrt(R()) * q.r * far; x = q.x + Math.cos(a) * d; y = q.y + Math.sin(a) * d; const m = floorAt(x, y)[2]; if (m >= lo && m <= hi) break; } return [x, y]; }
// a place over the open sand, some way from the reef
const outside = (q, lo = 90, hi = 380) => { const a = R() * TAU, d = q.r * 1.1 + lerp(lo, hi, R() ** 1.4); return [wrap(q.x + Math.cos(a) * d), wrap(q.y + Math.sin(a) * d)]; };
const corals = q => q.corals;
// The fish of one reef, in four levels. They come one group at a time (yield), long before you see the reef.
// Common: on every reef. Usual: every reef has some of these types, a larger reef has more. Uncommon, and the largest fish: only on the large, tall reefs. Rare: on any reef, but seldom
function* settle(q) { const T = q.tall, k = [0, .6, 1, 1.35][T], some_ = (a, b) => Math.max(1, Math.round(rnd(a, b) * k)), put = add, mix = a => { a = [...a]; for (let i = a.length; --i > 0;) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const c = corals(q), big = c.filter(p => ['elkhorn', 'staghorn', 'pillar', 'boulder', 'lobedstar', 'mountstar'].includes(p.n)), beside = () => { const p = any(big.length ? big : c); if (!p) return onReef(q, .5, 1); const a = R() * TAU; return [p.x + Math.cos(a) * p.r * .95, p.y + Math.sin(a) * p.r * .95]; };
  // common
  yield put('still', many('frenchgrunt', some_(5, 8)), ...beside(), { q, wide: 74, deep: [22, 46] });
  yield put('swarm', [...many('bluehead2', some_(4, 7)), ...many('bluehead', some_(1, 2))], ...onReef(q, .5, 1), { q, wide: 90, deep: [22, 44], speed: 74, shy: 45 });
  yield put('swarm', many('sergeant', some_(3, 7)), ...onReef(q, .5, 1), { q, wide: 95, deep: [40, 70], speed: 34 });
  yield put('graze', [...many('tang', some_(3, 5)), ...many('surgeon', T > 1 ? 1 : 0), ...many('tang2', int(0, 2))], ...onReef(q, .5, 1), { q, wide: 105, deep: [15, 24], speed: 50 });
  // usual
  const usual = [
    () => put('graze', ['stoplight', ...many('stoplight2', some_(1, 3))], ...onReef(q, .5, 1), { q, wide: 120, deep: [16, 24], speed: 46 }),
    () => put('graze', any([['queenparrot', 'queenparrot'], ['princess', 'princess2', 'princess2'], ['redband', 'redband']]), ...onReef(q, .5, 1), { q, wide: 100, deep: [15, 24], speed: 46 }),
    () => put('pair', many(any(['foureye', 'foureye', 'banded']), 2), ...onReef(q, .5, 1), { q, deep: [20, 28], speed: 34, shy: 40 }),
    () => put('sand', many('hogfish', 1), ...onReef(q, 0, .04, 1.25), { q, wide: 80, deep: [14, 17], speed: 34, shy: 70 }),
    () => put('swarm', many('spanishhog', int(1, 2)), ...onReef(q, .5, 1), { q, wide: 50, deep: [20, 30], speed: 52 }),
    () => put('rest', [any(['redhind', 'coney', 'graysby'])], ...onReef(q, .1, .9), { q, deep: [7, 9], speed: 60, shy: 66 }),
    () => { if (!c.length) return; const p = any(c), a = R() * TAU; return put('hide', many('squirrel', int(2, 4)), p.x + Math.cos(a) * p.r * .8, p.y + Math.sin(a) * p.r * .8, { q, wide: 34, deep: [10, 14], speed: 24, shy: 40 }); },
    () => put('still', many(any(['bluegrunt', 'whitegrunt', 'schoolmaster', 'graysnapper']), some_(4, 7)), ...beside(), { q, wide: 78, deep: [24, 48], shy: 78 }),
    () => put('swarm', many('yellowtail', some_(3, 6)), ...onReef(q, .3, 1), { q, wide: 130, deep: [60, 92], speed: 56, shy: 70 }),
    () => put('still', many('lane', some_(4, 7)), ...onReef(q, .01, .2, 1.2), { q, wide: 62, deep: [14, 24], shy: 80 }),
    () => put('pair', ['rockbeauty'], ...onReef(q, .6, 1), { q, deep: [22, 30], speed: 40 })];
  for (const f of mix(usual).slice(0, [0, 2, 5, 8][T])) yield f();
  if (T > 2) {
    // uncommon
    const edge = (n, m = 1) => put('roam', many(n, m), q.x + q.r, q.y, { q, wide: 60, deep: [26, 40], speed: 42, shy: 100, far: rnd(.95, 1.15) }), uncommon = [
      () => put('pair', many(any(['frenchangel', 'grayangel']), 2), ...onReef(q, .5, 1), { q, deep: [34, 46], speed: 36, shy: 34 }),
      () => put('pair', many('queenangel', int(1, 2)), ...onReef(q, .5, 1), { q, deep: [30, 42], speed: 38 }),
      () => { if (!c.length) return; const p = any(c); return put('hover', ['lionfish'], p.x + p.r * .7, p.y + p.r * .5, { q, deep: [20, 26], speed: 14, shy: 0 }); },
      () => edge('trigger'), () => edge('margate', 2), () => put('sand', many('surgeon', int(3, 5)), ...onReef(q, 0, .04, 1.25), { q, wide: 80, deep: [12, 16], speed: 44 })];
    for (const f of mix(uncommon).slice(0, 4)) yield f();
  }
  if (T > 2) {
    // the largest fish of the reef
    const large = [
      () => put('rest', ['nassau'], ...onReef(q, .1, .9), { q, deep: [7, 9], speed: 60, shy: 66 }),
      () => put('hover', [any(['blackgrouper', 'yellowfin'])], ...onReef(q, .5, 1), { q, deep: [38, 54], speed: 46, shy: 96 }),
      () => put('roam', [any(['mutton', 'dogsnapper'])], q.x + q.r, q.y, { q, wide: 60, deep: [26, 40], speed: 42, shy: 100, far: rnd(.95, 1.15) }),
      () => put('sand', many('blueparrot', int(2, 4)), ...onReef(q, 0, .03, 1.25), { q, wide: 95, deep: [15, 18], speed: 48, shy: 80 }),
      () => put('swarm', many('spadefish', 7), ...onReef(q, .2, 1, 1.1), { q, wide: 135, deep: [74, 112], speed: 34, shy: 95 }),
      () => put('roam', ['cero'], q.x + q.r, q.y, { q, wide: 10, deep: [84, 96], speed: 96, shy: 100, far: 1.15 })];
    for (const f of mix(large).slice(0, 2)) yield f();
  }
  // rare: a reef of any size can have them
  if (R() < [0, .05, .08, .25][T]) yield any([
    () => put('graze', ['rainbowparrot'], ...onReef(q, .5, 1), { q, wide: 80, deep: [22, 28], speed: 50, shy: 190 }),
    () => put('graze', many('midnight', 3), ...onReef(q, .5, 1), { q, wide: 100, deep: [15, 24], speed: 46 }),
    () => put('hover', ['tiger'], ...onReef(q, .5, 1), { q, deep: [38, 54], speed: 46, shy: 96 })])();
  // below the overhangs of a tall reef: you see them through the holes, and they come out at the edge
  for (let k = 0, made = 0; k < 14 && made < (q.r > 200 ? 2 : 1); k++) { const [x, y] = onReef(q, .3, 1); if (rockAt(x, y) < 28) continue; made++; const g = add('swarm', many(any(['squirrel', 'frenchgrunt', 'bluehead2', 'bluegrunt']), int(4, 6)), x, y, { q, wide: 125, deep: [8, 12], speed: 34, shy: 36, below: 1 }); for (const f of g.fish) { f.own = rnd(5, 9); f.z = baseAt(x, y) + f.own; } yield; }
}
// Lobsters live in holes: below real rock, with the head at the way out. (x, y): the edge of the rock, a: the way out, L: length of the body, in_: which part of the body is at the edge (.70: only the antennae look out)
// How deep the open space below the rock goes in from its edge. It needs a floor without steps and a low ceiling, as wide as the lobster
const lobs = []; function inside(x, y, a, z) { const c = Math.cos(a), s = Math.sin(a); let d = 4; for (; d < 100; d += 4) for (const w of d < 9 ? [0] : [-8, 0, 8]) { const r = cave(x - c * d - s * w, y - s * d + c * w); if (!r || !r[1] || r[1] - r[0] < 5 || r[1] - r[0] > 44 || Math.abs(r[0] - z) > 8) return d - 4; } return 96; }
function* hole(q, not) {
  for (let t = 0; t < 6000; t++) { if (t % 60 === 59) yield;
    const [x, y] = onReef(q, .0, 1, 1.25); if (not && Math.hypot(near(x, not.x), near(y, not.y)) < 150) continue; const r = cave(x, y); if (!r || !r[1] || r[1] - r[0] < 5 || r[1] - r[0] > 40) continue; const z = r[0];
    const a0 = R() * TAU; for (let k = 0; k < 8; k++) { const a = a0 + k * TAU / 8, c = Math.cos(a), s = Math.sin(a); let e = 0; for (let d = 3; d < 45; d += 3) { const o = cave(x + c * d, y + s * d); if (!o) break; if (!o[1]) { e = d; break; } }
      if (!e) continue; let ok = true, top = Math.max(z, baseAt(x, y)); for (let d = 6; d <= 36 && ok; d += 6) { const u = x + c * (e + d), v = y + s * (e + d), o = cave(u, v); if (!o || o[1] || Math.abs(o[0] - z) > 8 || d < 30 && over(u, v, 1) > o[0] + 7) ok = false; else top = Math.max(top, o[0], baseAt(u, v)); }
      const deep = ok ? inside(x + c * e, y + s * e, a, z) : 0; if (deep >= 46) return { x: wrap(x + c * e), y: wrap(y + s * e), a, z: top, low: z }; } }
  return null;
}
// Rare: most reefs have none
function* dens(q) {
  let first = null; for (let m = q.tall > 2 ? 2 : q.tall > 1 ? R() < .15 ? 2 : 1 : 0; m--;) { const h = yield* hole(q, first); yield; if (!h) return; first = h; const spotted = R() < .34;
  for (let k = !spotted && R() < .2 ? 2 : 1, i = 0; i < k; i++) { const side = i * (R() < .5 ? -1 : 1) * rnd(24, 34), x = h.x - Math.sin(h.a) * side, y = h.y + Math.cos(h.a) * side, o = cave(x + Math.cos(h.a) * 12, y + Math.sin(h.a) * 12); if (i && (!o || o[1])) continue;
    const deep = inside(x, y, h.a, h.low) - 10; if (deep < 36) continue; const cm = spotted ? rnd(15, 23) : 19 + 26 * R() ** 1.7, L = Math.min((cm < 24 ? 24 - (24 - cm) * .75 : cm) * CM, deep / 1.40);      // it must fit into the hole with all of its body, and some space behind it
    let shut = true; for (let d = 9; d < L * 1.36 && shut; d += 3) for (const w of [-.12, 0, .12]) { const v = cave(x - Math.cos(h.a) * d - Math.sin(h.a) * w * L, y - Math.sin(h.a) * d + Math.cos(h.a) * w * L); if (!v || !v[1]) shut = false; } if (!shut) continue;      // rock above every part of it
    lobs.push({ n: spotted ? 'spottedlobster' : 'spinylobster', q, x: wrap(x), y: wrap(y), a0: h.a + rnd(-.03, .03), a: h.a, z: h.z + 5, L, look: (spotted ? 1 : 0) + rnd(.02, .98), ph: R() * 90, s: R() * 9, most: Math.min(.95, deep / L - .62), in_: .70, fear: 0, scared: 0, sx: 0, sy: 0 }); } }
}
// It sits deep in its hole, and only its antennae show and feel around. When you dive near, it pulls them in at once, and they come out again after some seconds
function lobsters(dt, time) {
  for (let i = lobs.length; i--;) if (lobs[i].left !== undefined && (lobs[i].left -= dt) <= 0) lobs.splice(i, 1);
  for (const f of lobs) { const d = Math.hypot(near(f.x, me.x), near(f.y, me.y)); if (d > 1500) continue; if (me.d > .45 && d < 95 + f.L) f.scared = 4 + f.s; f.scared = Math.max(0, f.scared - dt);
    f.fear += ((f.scared > 0 ? 1 : 0) - f.fear) * ease(f.scared > 0 ? 7 : .5, dt); const calm_ = .70 - .035 * Math.sin(time * .11 + f.s * 5) - .02 * Math.sin(time * .29 + f.s * 3), to = lerp(calm_, Math.max(calm_, f.most), f.fear); f.in_ += (to - f.in_) * ease(f.scared > 0 ? 6 : .7, dt); f.a = f.a0 + 0.03 * Math.sin(time * .17 + f.s * 2); f.ph += dt * (1 + f.fear * 2.5 + 2 * clamp(Math.abs(to - f.in_) * 6)); }
}
// open water, away from the reefs: only jacks (and the barracuda)
const open = () => { let x, y; for (let t = 0; t < 60; t++) { x = R() * W; y = R() * W; if (reefs.every(q => Math.hypot(near(x, q.x), near(y, q.y)) > q.r * 1.5 + 260)) break; } return [x, y]; };
for (const [n, c, wide, speed, times, deep] of [['horseeye', 9, 190, 82, 1, [70, 118]], ['bluerunner', 11, 130, 112, 1, [66, 104]], ['barjack', 5, 80, 104, 2, [54, 90]], ['yellowjack', 3, 90, 88, 1, [56, 84]]])
  for (let i = 0; i < times; i++) add('cruise', many(n, c), ...open(), { wide, speed, deep, shy: 95, a: R() * TAU });

// How high a fish swims. Over the reef: its own height. Away from every reef it goes down near the sand, and comes up a little from time to time
const away_ = (f, g) => { let d = 1e9; if (g.q) d = Math.hypot(near(f.x, g.q.x), near(f.y, g.q.y)) - g.q.r; if (d > 0) for (const q of reefs) d = Math.min(d, Math.hypot(near(f.x, q.x), near(f.y, q.y)) - q.r); return step(-10, 90, d); };
const high_ = (f, g, time) => { if ((f.awt = (f.awt || 0) - 1) < 0) { f.awt = 12; f.far_ = away_(f, g); } if (!f.far_) return f.own; const low = 6 + f.L * .12 + (g.mode === 'cruise' ? 12 : 3) * (.4 + f.s) + 20 * step(.25, 1.1, .7 * Math.sin(time * .13 + g.home[0]) + .5 * Math.sin(time * .21 + f.wave2)); return lerp(f.own, Math.min(f.own, low), f.far_); };
// A fish cannot turn on one point. It swims through a curve: the head goes first, the body bends, and the tail pushes. The slower it swims, the slower it can turn.
function steer(f, d, quick, dt) {
  const flee = f.fear > .35, most = Math.min(flee ? 7.5 : 3.4, .24 + f.v / (f.L * (flee ? .24 : .46)));
  f.w0 += (clamp(d * quick, -most, most) - f.w0) * ease(flee ? 18 : 5.5, dt); f.w += (f.w0 - f.w) * ease(flee ? 18 : 6.5, dt); const a = f.a + f.w * dt, h = f.L * .24;
  f.x = wrap(f.x + (Math.cos(f.a) - Math.cos(a)) * h); f.y = wrap(f.y + (Math.sin(f.a) - Math.sin(a)) * h); f.a = a; f.turn = f.w;   // the shoulders stay on the curve and the tail swings out
}
function swim(f, tx, ty, want, dt, quick = 2) {
  const dx = near(tx, f.x), dy = near(ty, f.y), l = Math.hypot(dx, dy), d = turn(Math.atan2(dy, dx) - f.a), wide = Math.abs(d), snake = f.fear > .35 ? 0 : Math.sin(f.ph * .16 + f.s * 40) * .15;
  steer(f, (d + snake) * (l > 6 ? 1 : l / 6), quick, dt); let v = want * (l > 6 ? 1 : l / 6) * lerp(1, .5, clamp((wide - .4) * .8)); if (wide > .5) v = Math.max(v, f.L * .55);   // it must move to turn
  f.v += (v - f.v) * ease(v > f.v ? (f.fear > .35 ? 8 : 1.7) : 1.1, dt); f.x = wrap(f.x + Math.cos(f.a) * f.v * dt); f.y = wrap(f.y + Math.sin(f.a) * f.v * dt); return l;
}
function hang(f, x, y, a, dt) {   // stay in one place and look one way
  steer(f, turn(a - f.a), .8, dt); f.v += (5 - f.v) * ease(1.6, dt); const k = ease(.9, dt); f.x = wrap(f.x + near(x, f.x) * k); f.y = wrap(f.y + near(y, f.y) * k);
}
const puff = (f, n, col) => { if (bits.length < 90) for (let i = 0; i < n; i++) { const a = f.a + Math.PI * (Math.random() - .5) * 2, v = 6 + Math.random() * 20, r = f.L * .47; bits.push({ x: f.x + Math.cos(f.a) * r, y: f.y + Math.sin(f.a) * r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 5, t: 0, T: .8 + Math.random() * 1.1 }); } };
// You dive: the fish near you swim away. They wait at a distance, look at you, and come back little by little. A few are curious and come nearer.
const RING = f => 85 + f.L * .3 + 125 * f.wary;
let was = 0, looks = 0;
function alarm(f, g, time, far) { f.wary = 1; f.hold = time + .15 + .4 * f.s; f.fx = me.x; f.fy = me.y; f.look = 0; f.scare = time + far / 520; f.way = Math.atan2(near(f.y, me.y), near(f.x, me.x)) + (Math.random() + Math.random() - 1) * .8; f.soft = 1; }
const CURIOUS = /angel|trigger|hogfish|spanishhog|nassau|graysby|sergeant|schoolmaster|yellowtail|barjack|margate|mutton/;
function curious(f, g, i, time, md, dt) {      // it comes, looks at you for some seconds, and goes
  const quiet = Math.hypot(me.vx, me.vy) < 90, at = 62 + f.L * .55 + 16 * f.s;
  if (f.look > time) { if (!quiet && md < at * 1.3) { f.look = 0; f.next = time + 12; looks--; return false; }
    f.side += dt * .10 * (f.s < .5 ? -1 : 1); const x = wrap(me.x + Math.cos(f.side) * at), y = wrap(me.y + Math.sin(f.side) * at), l = Math.hypot(near(x, f.x), near(y, f.y)); if (l > f.L * .6) swim(f, x, y, clamp(l * .55, 14, 46), dt, 1.8); else hang(f, x, y, Math.atan2(near(me.y, f.y), near(me.x, f.x)), dt); return true; }
  if (f.look) { f.look = 0; f.next = time + 14 + 20 * Math.random(); looks--; }
  if (me.d > .8 && quiet && looks < 3 && f.wary < .5 && !(f.next > time) && md > at && md < 380 && !g.below && CURIOUS.test(f.n) && f.s < .55 && Math.random() < dt * .16) { f.look = time + 9 + 8 * Math.random(); f.side = Math.atan2(near(f.y, me.y), near(f.x, me.x)); looks++; }
  return false;
}
const FAR = 1100; let turn_ = 0;
const close = (g, d) => g.fish.some(f => Math.hypot(near(f.x, me.x), near(f.y, me.y)) < d);
function update(dt_, time) {
  const dt = dt_; turn_++;
  lobsters(dt, time);
  const danger = me.d > .45 ? step(.45, .9, me.d) : 0, dived = danger > 0 && !was; was = danger; if (me.d < .3) { for (const g of groups) for (const f of g.fish) if (f.look) { f.look = 0; f.next = time + 5; } } looks = 0; for (const g of groups) for (const f of g.fish) if (f.look) looks++;
  const calm_ = lerp(.38, 1, step(50, 130, Math.hypot(me.vx, me.vy)));      // when you are still, they come much nearer before they are afraid
  if (dived) for (const g of groups) if (g.mode !== 'cruise' && g.mode !== 'hide' && !g.below) for (const f of g.fish) { const d = Math.hypot(near(f.x, me.x), near(f.y, me.y)); if (d < 230) alarm(f, g, time, d); }
  groups.forEach((g, no) => {      // a group that is far outside the picture moves in each second picture only, with the double time
    g.wait_ = (g.wait_ || 0) + dt_; if (g.far_ > FAR && (turn_ + no) & 1) return; const dt = Math.min(g.wait_, .1); g.wait_ = 0; let near_ = 1e9;
    const gd = Math.hypot(near(g.x, me.x), near(g.y, me.y)); g.t -= dt;
    if (g.mode === 'cruise') {
      let want = g.a + Math.sin(time * .17 + g.home[0]) * .4 * dt * 4; const sp = g.speed * (.9 + .15 * Math.sin(time * .3 + g.home[1]));
      if (gd > 1500 && g.t < 0) { g.t = rnd(14, 30); g.pass = Math.atan2(near(me.y, g.y), near(me.x, g.x)) + rnd(-.22, .22); } if (g.pass != null) { want = g.pass; if (gd < 700) g.pass = null; }     // later it comes past you again
      for (const q of reefs) { const dx = near(g.x, q.x), dy = near(g.y, q.y), d = Math.hypot(dx, dy), edge = q.r * 1.5 + 230; if (d < edge) { const out = Math.atan2(dy, dx); want = out + clamp(turn(want - out), -1.25, 1.25); } }   // round the reefs, not over them
      if (danger && gd < 230) { const out = Math.atan2(near(g.y, me.y), near(g.x, me.x)); want = out + clamp(turn(want - out), -1.2, 1.2); }
      g.a += clamp(turn(want - g.a), -.55, .55) * dt; g.x = wrap(g.x + Math.cos(g.a) * sp * dt); g.y = wrap(g.y + Math.sin(g.a) * sp * dt); g.sp = sp;
      if (gd > 1600) { for (const f of g.fish) { const c = Math.cos(g.a), s = Math.sin(g.a); f.x = wrap(g.x + f.ox * c - f.oy * s); f.y = wrap(g.y + f.ox * s + f.oy * c); f.a = g.a; f.v = sp; } return; }
    } else {
      if (gd > 1500 && !close(g, 1300)) return;      // far away: it rests. But not while one of its fish is still near you
      if (g.t < 0) {          // time for a new place
        const q = g.q;
        if (g.mode === 'graze' && !g.dig && R() < (PARROT.test(g.fish[0].n) ? .55 : .15)) { g.dig = true; [g.x, g.y] = onReef(q, 0, .03, 1.2); g.t = rnd(16, 30); for (const f of g.fish) if (!f.bite) f.t = Math.min(f.t, rnd(0, 2.5)); }      // the parrotfish leave the rock for a time, and take mouthfuls of sand beside it
        else if (g.mode === 'swarm' || g.mode === 'graze') { g.dig = false; const out = !g.below && !g.out && R() < .42; g.out = out; [g.x, g.y] = g.below ? onReef(q, .15, 1) : out ? outside(q) : onReef(q, .5, 1); g.t = out ? rnd(18, 34) : rnd(14, 30); g.low = out && R() < .75; }      // sometimes they swim out over the sand, and then they come back
        else if (g.mode === 'sand') { [g.x, g.y] = R() < .5 ? outside(q, 40, 330) : onReef(q, 0, .03, 1.25); g.t = rnd(20, 40); }
        else if (g.mode === 'pair' && R() < .2) { [g.x, g.y] = outside(q, 30, 200); g.t = rnd(9, 16); g.low = true; }
        else if (g.mode === 'pair') { g.low = false; const c = corals(q), p = c.length ? any(c) : g, a = R() * TAU; g.x = wrap(p.x + Math.cos(a) * (p.r || 0) * .7); g.y = wrap(p.y + Math.sin(a) * (p.r || 0) * .7); g.t = rnd(7, 15); }
        else if (g.mode === 'roam') { g.way = (g.way ?? R() * TAU) + (g.dir ||= R() < .5 ? -1 : 1) * rnd(.4, .8); const far = R() ** 1.6 * 300, d = q.r * g.far + far; g.low = far > 60; g.x = wrap(q.x + Math.cos(g.way) * d); g.y = wrap(q.y + Math.sin(g.way) * d); g.t = rnd(5, 10); }
        else if (g.mode === 'hover') { g.x = wrap(g.home[0] + rnd(-50, 50)); g.y = wrap(g.home[1] + rnd(-50, 50)); g.t = rnd(12, 26); g.a += rnd(-.8, .8); }
        else { g.a += rnd(-.7, .7); g.t = rnd(9, 20); }
      }
    }
    const lead = g.fish[0];
    g.fish.forEach((f, i) => {
      const mx = near(f.x, me.x), my = near(f.y, me.y), md = Math.hypot(mx, my); if (md < near_) near_ = md; let want = g.speed * (.85 + .3 * f.s), biting = 0, roll = 0; f.t -= dt; if (f.wary > 0 && time > f.hold) f.wary = Math.max(0, f.wary - dt / (2.6 + 1.3 * f.s));
      // You come near: the first fish starts, and the alarm goes through the school. Each one shoots away in its own direction; later they come together again.
      if (danger && !f.look && md < (g.fish.length > 2 ? g.shy * 1.35 : g.shy) * calm_ + f.L * .3) { if (g.fish.length > 2 && !(time < g.calm)) { g.calm = time + 4.5; for (const h of g.fish) { h.soft = 0; h.wary = Math.max(h.wary, .55); h.hold = time + .4; h.fx = me.x; h.fy = me.y; h.scare = time + Math.hypot(near(h.x, f.x), near(h.y, f.y)) / 800; h.way = Math.atan2(near(h.y, me.y), near(h.x, me.x)) + (Math.random() + Math.random() - 1) * 1.5; } } else if (!f.scare) f.fear = Math.max(f.fear, 1); }
      if (f.scare && time > f.scare) { f.scare = 0; f.fear = f.soft ? .66 + .2 * f.s : 1.7 + Math.random() * .7; } if (f.fear <= .35) f.way = null; f.fear = Math.max(0, f.fear - dt * .8);
      if (f.fear > .35) {      // you came too near: a quick start, then calm again
        let out = f.way ?? Math.atan2(my, mx) + (f.s - .5) * .9; if (g.mode !== 'cruise') { const hx = near(g.x, f.x), hy = near(g.y, f.y), home = step(240, 640, Math.hypot(hx, hy)); if (home > 0) { const off = Math.atan2(my, mx), to = off + clamp(turn(Math.atan2(hy, hx) - off), -1.75, 1.75); out += turn(to - out) * home; } }      // far from home it does not swim away for ever: it goes round you and back
        swim(f, f.x + Math.cos(out) * 90, f.y + Math.sin(out) * 90, clamp(130 + f.L * 1.4, 150, 360) * Math.min(1, f.fear) * (g.mode === 'cruise' ? 1.25 : 1) * (g.mode === 'hide' ? .5 : f.soft ? .85 : 1), dt, 5.5);
        if (g.mode === 'rest') { f.gx = f.x; f.gy = f.y; } f.t = Math.max(f.t, .5);
      } else if (curious(f, g, i, time, md, dt)) {
      } else if (f.wary > .04 && g.mode !== 'cruise' && g.mode !== 'hide' && !g.below && Math.hypot(near(f.x, f.fx), near(f.y, f.fy)) < RING(f) + 90 && Math.hypot(near(g.x, f.fx), near(g.y, f.fy)) < RING(f) + (g.wide || 60)) {      // it waits, and the circle gets smaller
        const a = Math.atan2(near(f.y, f.fy), near(f.x, f.fx)) + Math.sin(time * .21 + f.s * 40) * .10, r = RING(f) * (.86 + .28 * f.s), x = wrap(f.fx + Math.cos(a) * r), y = wrap(f.fy + Math.sin(a) * r), l = Math.hypot(near(x, f.x), near(y, f.y)); if (l > f.L * .7) swim(f, x, y, clamp(l * 1.2, 18, want * 1.6), dt, 2.2); else hang(f, x, y, a + Math.PI + (f.s - .5) * 1.5, dt); f.bite = 0; f.gx = f.x; f.gy = f.y;
      } else if (g.mode === 'cruise') {
        const c = Math.cos(g.a), s = Math.sin(g.a), wx = f.ox + Math.sin(time * .5 + f.ph * .1 + i) * 9, wy = f.oy + Math.cos(time * .43 + i * 1.7) * 9, tx = wrap(g.x + wx * c - wy * s), ty = wrap(g.y + wx * s + wy * c), back = near(tx, f.x) * c + near(ty, f.y) * s;
        swim(f, tx + c * 130, ty + s * 130, clamp(g.sp + back * .8, g.sp * .55, g.sp * 1.7), dt, 2.6);
      } else if (g.mode === 'still' || g.mode === 'hide') {
        const x = wrap(g.x + f.ox + Math.sin(time * .35 + i * 2.1) * 4), y = wrap(g.y + f.oy + Math.cos(time * .3 + i * 1.3) * 4), l = Math.hypot(near(x, f.x), near(y, f.y));
        if (l > f.L * 1.1) swim(f, x, y, clamp(l * .5, 16, want), dt); else hang(f, x, y, g.a + Math.sin(i * 7.3) * .28 + Math.sin(time * .4 + i) * .08, dt);
      } else if (g.mode === 'rest') {
        const l = Math.hypot(near(f.gx, f.x), near(f.gy, f.y)); if (f.t < 0) { f.t = rnd(12, 30); if (R() < .5) { const [x, y] = onReef(g.q, .1, .9); if (Math.hypot(near(x, f.x), near(y, f.y)) < 260) { f.gx = wrap(x); f.gy = wrap(y); } } }
        if (l > Math.max(24, f.L * .55)) swim(f, f.gx, f.gy, clamp(l * .7, 14, want), dt); else { f.v *= 1 - ease(2.5, dt); f.w0 *= 1 - ease(4, dt); f.turn = f.w *= 1 - ease(4, dt); }
      } else if (g.mode === 'hover') { const l = Math.hypot(near(g.x, f.x), near(g.y, f.y)); if (l > Math.max(26, f.L * .7)) swim(f, g.x, g.y, clamp(l * .3, 8, want), dt, 1); else hang(f, g.x, g.y, g.a, dt); }
      else if (g.mode === 'pair' || g.mode === 'roam') {
        const back = i ? f.L * .55 : 0, side = i ? f.L * .62 : 0, x = i ? lead.x - Math.cos(lead.a) * back - Math.sin(lead.a) * side : g.x, y = i ? lead.y - Math.sin(lead.a) * back + Math.cos(lead.a) * side : g.y, l = Math.hypot(near(x, f.x), near(y, f.y));
        if (l > f.L * .5) swim(f, x, y, clamp(l * .7, 12, want * (i ? 1.35 : 1)), dt, 1.8); else { hang(f, x, y, g.mode === 'pair' ? Math.atan2(near(g.y, f.y), near(g.x, f.x)) + f.s - .5 : lead.a, dt); if (g.mode === 'pair') biting = .4; }
      } else {                                        // swarm, graze, sand: each fish has its own next place
        const l = Math.hypot(near(f.gx, f.x), near(f.gy, f.y)); if (f.bite > 0) {
          f.bite -= dt; biting = 1; f.v *= 1 - ease(4, dt); f.w0 *= 1 - ease(6, dt); f.turn = f.w *= 1 - ease(6, dt); const b = Math.sin((f.bite % .9) / .9 * TAU); f.x = wrap(f.x + Math.cos(f.a) * b * 13 * dt); f.y = wrap(f.y + Math.sin(f.a) * b * 13 * dt); roll = (f.s < .5 ? -1 : 1) * .26;
          if ((f.last = (f.last || 0) - dt) < 0 && b > .8) { f.last = .7; if ((g.mode === 'sand' || g.dig) && floorAt(f.x, f.y)[2] < .15) { puff(f, 3); cloud(f.x + Math.cos(f.a) * f.L * .5, f.y + Math.sin(f.a) * f.L * .5, f.a, f.L); } else if (Math.random() < .35) puff(f, 1); if (PARROT.test(f.n)) bitten(f); }
          if (f.bite <= 0) f.t = 0;
        } else if (f.t <= 0 || l < Math.max(9, f.L * .4) + (g.mode === 'swarm' ? 16 + f.L * .6 : 0)) {
          if (l < Math.max(14, f.L * .45) && g.mode !== 'swarm' && !f.done) { f.bite = rnd(1.8, 4.6); f.done = 1; } else { let best = 9; for (let k = 0; k < 4; k++) { const a = R() * TAU, d = Math.sqrt(R()) * g.wide, x = wrap(g.x + Math.cos(a) * d), y = wrap(g.y + Math.sin(a) * d), dx = near(x, f.x), dy = near(y, f.y), cost = Math.abs(turn(Math.atan2(dy, dx) - f.a)) + (Math.hypot(dx, dy) < f.L ? 2 : 0); if (cost < best) { best = cost; f.gx = x; f.gy = y; } } f.t = rnd(5, 10); f.done = 0; if ((g.mode === 'sand' || g.dig) && floorAt(f.gx, f.gy)[2] > .1) f.t = 0; }
        } else swim(f, f.gx, f.gy, g.mode === 'swarm' ? want : clamp(l * .9, 14, want), dt, g.mode === 'swarm' && g.speed > 60 ? 3.6 : 2);
      }
      { const low_ = g.mode === 'rest' || g.mode === 'hide' || g.mode === 'sand' || g.dig || biting === 1, over_ = g.below || g.mode === 'rest' || g.mode === 'hide' ? 0 : over(f.x + Math.cos(f.a) * f.v * .4, f.y + Math.sin(f.a) * f.v * .4, 0), to = Math.max((g.below ? baseAt(f.x, f.y) : ground(f.x, f.y)) + high_(f, g, time) * (biting === 1 ? .75 : 1) * (low_ ? 1 : 1 + .40 * Math.sin(time * .17 + f.wave2) + .16 * Math.sin(time * .41 + f.wave2 * 3)), over_ && over_ + f.L * .12 + 3, g.below || low_ ? 0 : baseAt(f.x + Math.cos(f.a) * f.v * 1.1, f.y + Math.sin(f.a) * f.v * 1.1) + f.L * .10 + 6); f.z += clamp((to - f.z) * ease(to > f.z ? 3 : 1.4, dt), -70 * dt, (f.fear > .35 ? 260 : 120) * dt); }   // it swims over a solid coral, not through it
      const fast = clamp(f.v / (f.L * 2.2 + 30)); f.roll += (clamp((f.turn || 0) * .16, -.36, .36) + roll + Math.sin(time * 1.1 + f.s * 40) * .05 - f.roll) * ease(3.2, dt); f.bend += (clamp((f.turn || 0) * .30, -.52, .52) - f.bend) * ease(5, dt); f.tail += (f.bend - f.tail) * ease(f.fear > .35 ? 7 : 3, dt); const push_ = Math.min(1, Math.abs(f.w) * .55);   // a turn needs strong beats of the tail
      f.wave += ((f.p ? .20 + .95 * fast * fast : g.mode === 'rest' && f.v < 4 ? .08 : .46 + 1.0 * fast) + push_ * .55 - f.wave) * ease(2.2, dt); f.flap += ((f.p ? .52 : .22) * (1 - fast * .6) - f.flap) * ease(3, dt); { const slows = (f.vs - f.v) / Math.max(dt, .004) / f.L; f.vs = f.v; f.slows = (f.slows || 0) + (slows - (f.slows || 0)) * ease(9, dt);
        const b = clamp((f.slows - SLOW[0]) / SLOW[1]); f.push = (f.push || 0) + (b - (f.push || 0)) * ease(b > (f.push || 0) ? 10 : 3, dt); f.beat = f.push > .06 ? (f.beat || 0) + dt * (7 + 2 * f.s) : 0; f.brake = f.push * .72 * (.5 - .5 * Math.cos(f.beat));
        const w = f.turn || 0; f.ts = (f.ts || 0) + (w - (f.ts || 0)) * ease(2.5, dt); const c = w * (f.ts || w) < 0 || Math.abs(w) > Math.abs(f.ts) ? clamp((Math.abs(w - f.ts) - .62) / .6) : 0; f.sharp = (f.sharp || 0) + (c - (f.sharp || 0)) * ease(c > (f.sharp || 0) ? 9 : 4, dt); }      // how hard it slows down, not how slow it is: the side fins push out in short pulses
      f.rate += (Math.min(f.fear > .35 ? 24 : 13, 2.2 + f.v * (6.2 / (f.L * .55 + 14)) * (f.p ? .75 : 1) + (f.p ? 1.6 : 0) + push_ * 2.4) - f.rate) * ease(f.fear > .35 ? 8 : 2, dt); f.ph += dt * f.rate;   // the beat changes slowly, so the wave never jumps
    });
    g.far_ = near_;
  });
}
const low = [], high = [], sort_ = () => { low.length = high.length = 0; for (const g of groups) for (const f of g.fish) (f.under = !!g.below, g.below || g.mode === 'rest' || g.mode === 'hide' ? low : high).push(f); high.sort((a, b) => a.own - b.own); };
// Only the reefs near you have fish. The others get them when you come nearer, still far out of view.
let work = null, dirty = true;
function drop(q) { if (!q.fish) return; q.fish = q.den = q.told = false; for (let i = lobs.length; i--;) if (lobs[i].q === q) lobs.splice(i, 1); if (work && work.q === q) work = null; for (let i = groups.length; i--;) if (groups[i].q === q) groups.splice(i, 1); dirty = true; }
function tend(all) {
  do {
    if (work) { if (work.g.next().done) { work = null; dirty = true; } }
    else { let best = null, bd = 2300; for (const q of reefs) { const d = Math.hypot(near(q.x, me.x), near(q.y, me.y)) - q.r; if (q.fish) { if (d > 2700 && !groups.some(g => g.q === q && close(g, 1000))) drop(q); } else if (d < bd) { bd = d; best = q; } } let hid = null, hd = 1300; if (++turn_ % 8 === 0) for (const q of reefs) if (q.fish && !q.den) { const d = Math.hypot(near(q.x, me.x), near(q.y, me.y)) - q.r; if (d < hd && [[-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7], [0, 0]].every(([a, b]) => cave(q.x + a * q.r, q.y + b * q.r))) { hd = d; hid = q; } }      // the reefs near you get their lobsters before a far reef gets its fish
      if (best && !(hid && bd > 500)) { best.fish = true; work = { q: best, g: settle(best) }; }
      else { const q = hid; if (q) { q.den = true; work = { q, g: dens(q) }; } } }      // lobsters come when all of the rock is there
  } while (all && work);
  if (dirty && !work) { dirty = false; sort_(); }
}
return { groups, lobs, update, low, high, CM, tend, drop };
}

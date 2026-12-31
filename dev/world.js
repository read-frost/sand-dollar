// The sea without an end. It is made in square pieces from one number (the seed): the same place always gives the same piece, and nobody has to store it.
// Everything here uses the real place (it can be any number). WORLD takes nothing from outside, so it also runs on a second thread (see "the moving window" in game.js).
const WORLD = env => {
const { seed, fl, W, SIZE, shapes, LAYER, ROCK } = env, K = fl.k, TAU = Math.PI * 2, T1 = W / 512, NS = SIZE / T1;      // SIZE: width of a piece. NS: points of the map across a piece
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, near = (v, c) => v - c;
const rngFrom = s => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash2 = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695040)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, y, per, s) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s); return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g; };      // it never repeats
const pick = (r, table) => { let n = r() * table.reduce((a, t) => a + t[1], 0); for (const t of table) if ((n -= t[1]) < 0) return t[0]; return table[0][0]; };
const cellRng = (i, j, s) => rngFrom((hash2(i, j, seed + s) * 4294967296) ^ Math.imul(s, 0x9e3779b1));
const memo = (f, most) => { const m = new Map(); return (i, j, k) => { const key = i + ',' + j + ',' + k; let v = m.get(key); if (v === undefined) { if (m.size > most) m.clear(); v = f(i, j, k); m.set(key, v); } return v; }; };

// ---------- regions ----------
// The sea is in long belts, one after the other, as near a real coast: a broken line of reefs on a high back, deep open sand, a wide belt of reef patches, sand again, and so on.
// The belts lie along the ridges of the sand. They bend, become wide and thin, have gaps, and in some regions they almost go away, so it is never an exact pattern.
// line, patch: 0 to 1, how much this place is part of a reef line or of a belt of patches. deep: 0 shallow, 1 deep. In front of a reef line the bottom goes down a little more
const BELT = 8400, KL = Math.hypot(...K), wav = (x, y, len, s) => vnoise(x / len, y / len, 0, seed + s), top_ = (t, at, half) => 1 - step(half * .55, half * 1.25, Math.abs(((t - at + 1.5) % 1 + 1) % 1 - .5));
const zone = (x, y) => {
  const c = (K[0] * x + K[1] * y) / KL, l = (K[1] * x - K[0] * y) / KL, t = (c + (wav(x, y, 7000, 101) - .5) * 5200 + (wav(x, y, 2400, 102) - .5) * 1500) / BELT, th = (t - .12) * TAU, wild = wav(x, y, 9500, 107);
  const line = top_(t, .12, .066 * (.6 + .9 * wav(x, y, 3100, 105))) * step(.27, .40, vnoise(l / 1500, c / 4200, 0, seed + 106)) * step(.16, .34, wild), patch = top_(t, .56, .115 * (.55 + .95 * wav(x, y, 3600, 108))) * step(.22, .46, wav(x, y, 2100, 109)) * (1 - step(.70, .86, wild));
  // Sometimes many large reefs stand close together, over some thousand units: a big reef system
  const big = step(.665, .73, wav(x, y, 5600, 111) * .8 + wav(x, y, 1700, 112) * .2);
  return { line, patch, big, deep: clamp(.52 - .25 * Math.cos(th) - .07 * Math.cos(2 * th) + .09 * Math.sin(th) + .20 * top_(t, .035, .042) - .16 * big + (wav(x, y, 4700, 110) - .5) * .42, .02, .98) };
};
const weedy = (x, y) => step(.52, .66, vnoise(x / 5200, y / 5200, 0, seed + 103) * .75 + vnoise(x / 1900, y / 1900, 0, seed + 104) * .25);

// calm: areas where the ridges are small and pale, with little dark sand on them. 0 to 1
const calm = (x, y) => step(.50, .60, vnoise(x / 2600, y / 2600, 0, seed + 121) * .7 + vnoise(x / 900, y / 900, 0, seed + 122) * .3);

// ---------- reefs ----------
// Each cell has one possible reef in two rounds: first the large ones, then small patches between them. Where two are too close, the one with the higher number stays. So no cell must know what was made before.
const UP = Math.atan2(-68, -14), CR = 470, full = q => q.r * (1 + (q.long - 1) * .6);
const maybeReef = memo((i, j, k) => {
  const R = cellRng(i, j, 7 + k), x = (i + R()) * CR, y = (j + R()) * CR, z = zone(x, y), front = Math.max(z.line, z.big), wall = front >= z.patch, g = Math.max(front, z.patch); if (R() > (k ? Math.max(front, z.patch * .85) : Math.max(.022, front, z.patch * .8))) return null;
  const q = { id: i + ',' + j + ',' + k, x, y, r: k ? 64 + 80 * R() : g < .3 ? 120 + 110 * R() : wall ? 185 + (165 + 60 * z.big) * R() : 125 + 150 * R() ** 1.4, a: wall && z.line > .3 ? UP + Math.PI / 2 + (R() - .5) * 1.1 : R() * TAU, long: (wall ? 1.15 : 1) + R() * .6, b: [R() * TAU, R() * TAU, R() * TAU], g, wall: wall ? step(.3, .8, g) : 0, gap: wall ? lerp(700, -120, step(0, .6, g)) : lerp(700, 240, step(0, .7, g)), rank: R() + (k ? 0 : g * .4), s: R() * 4294967296 >>> 0 };
  // Layers: small reefs have 1, medium 2, large 3. Large ones are rare, belong to the reef lines, and have more space round them
  if (q.r > 250 && (!q.wall || q.s % 100 < 42)) q.r = 185 + (q.r - 185) * .36; q.tall = q.r < 158 ? 1 : q.r < 262 ? 2 : 3;
  q.holes = []; for (let t = 0, n = (q.r < 185 ? 0 : q.r < 245 ? 1 : q.r < 295 ? 2 : 3) >> (q.wall > .5 ? 1 : 0); t < 60 && q.holes.length < n; t++) {      // large reefs have large holes. Some go down to the sand, and some to a lower floor of old rock and sand
    const a = R() * TAU, d = Math.sqrt(R()) * q.r * .62, lx = Math.cos(a) * d * q.long, ly = Math.sin(a) * d / Math.sqrt(q.long), h = { x: lx * Math.cos(q.a) - ly * Math.sin(q.a), y: lx * Math.sin(q.a) + ly * Math.cos(q.a), r: 46 + R() * 34 + (q.r - 185) * .12, a: R() * TAU, w: 1 + R() * .45, low: q.holes.length ? !q.holes[0].low : R() < .5 };
    if (q.holes.every(o => Math.hypot(o.x - h.x, o.y - h.y) > (o.r + h.r) * 1.25)) q.holes.push(h); }
  // Channels of sand go through many of the larger reefs. In some places the rock still lies above them: a short tunnel.
  q.ways = []; for (let n = q.r < 165 ? 0 : (R() < .24 ? 1 : 0) + (q.r > 265 && R() < .12 ? 1 : 0); n--;) { const way = { a: q.ways.length ? q.ways[0].a + 1.1 + R() * .9 : R() * TAU, off: (R() - .5) * q.r * .7, w: 17 + R() * 12, bend: 14 + R() * 26, ph: R() * TAU, roofs: [] }; for (let k = 1 + R() * 3.2 | 0, t = 0; k > way.roofs.length && t < 30; t++) { const o = { s: (R() - .5) * q.r * 1.5, l: 10 + R() * 34 }; if (way.roofs.every(p => Math.abs(p.s - o.s) > p.l + o.l + 40)) way.roofs.push(o); } q.ways.push(way); }
  return q;
}, 6000);
const close = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < full(a) + full(b) + Math.max(a.gap, b.gap) + (a.tall > 2 !== b.tall > 2 ? 130 : 0);
const reefIn = memo((i, j, k) => {
  const q = maybeReef(i, j, k); if (!q) return null;
  for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { if (u || v) { const o = maybeReef(i + u, j + v, k); if (o && o.rank > q.rank && close(o, q)) return null; } if (k) { const o = reefIn(i + u, j + v, 0); if (o && close(o, q)) return null; } }
  return q;
}, 6000);
const reefsBy = (x, y, far) => { const out = []; for (let j = Math.floor((y - far) / CR); j <= Math.floor((y + far) / CR); j++) for (let i = Math.floor((x - far) / CR); i <= Math.floor((x + far) / CR); i++) for (const k of [0, 1]) { const q = reefIn(i, j, k); if (q) out.push(q); } return out; };

// ---------- sand bars ----------
// One current makes them all, so they are long, calm curves that lie almost parallel to each other, far apart.
const CB = 1000, HIGH = 15, barAt = (q, s) => q.bend[0] * Math.sin(s / q.L * 1.7 + q.bend[1]) + q.bend[2] * Math.sin(s / q.L * 4.1 + q.bend[3]);
const maybeBar = memo((i, j, k) => {
  const R = cellRng(i, j, 5 + k * 20), a = UP + (R() + R() - 1) * .15, q = { x: (i + R()) * CB, y: (j + R()) * CB, L: 330 + R() * 420, nx: Math.cos(a), ny: Math.sin(a), s: .55 + R() * .45, bend: [40 + R() * 50, R() * TAU, 8 + R() * 12, R() * TAU], rank: R(), n: R() * 4294967296 >>> 0, pts: [] };
  for (let k = -4; k <= 4; k++) { const s = q.L * k / 4, d = barAt(q, s); q.pts.push([q.x - q.ny * s + q.nx * d, q.y + q.nx * s + q.ny * d]); }
  const rs = reefsBy(q.x, q.y, 1750); return q.pts.every(([x, y]) => rs.every(o => Math.hypot(o.x - x, o.y - y) > o.r * 1.9 + 190)) ? q : null;
}, 3000);
const crowd = (o, q) => Math.hypot(o.x - q.x, o.y - q.y) < 2700 && q.pts.some(([x, y]) => o.pts.some(([u, v]) => Math.hypot(u - x, v - y) < 880));
const barIn = memo((i, j, k) => {
  const q = maybeBar(i, j, k); if (!q) return null;
  for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { if (u || v) { const o = maybeBar(i + u, j + v, k); if (o && o.rank > q.rank && crowd(o, q)) return null; } for (let n = 0; n < k; n++) { const o = barIn(i + u, j + v, n); if (o && crowd(o, q)) return null; } }
  return q;
}, 4000);
const barsBy = (x, y, far) => { const out = []; for (let j = Math.floor((y - far) / CB); j <= Math.floor((y + far) / CB); j++) for (let i = Math.floor((x - far) / CB); i <= Math.floor((x + far) / CB); i++) for (const k of [0, 1, 2]) { const q = barIn(i, j, k); if (q) out.push(q); } return out; };
const barsOf = memo((i, j) => barsBy((i + .5) * SIZE, (j + .5) * SIZE, SIZE * .71 + 1050), 400), reefsOf = memo((i, j) => reefsBy((i + .5) * SIZE, (j + .5) * SIZE, SIZE * .71 + 1500), 400);
// The nearest bar: the same rule as barNear in game.js
function barNear(x, y) {
  let best = null; for (const q of barsOf(Math.floor(x / SIZE), Math.floor(y / SIZE))) {
    const dx = x - q.x, dy = y - q.y, s = dy * q.nx - dx * q.ny, e = Math.abs(s) / q.L; if (e > 1.1) continue; const c = dx * q.nx + dy * q.ny; if (Math.abs(c) > 640) continue;
    const f = (barAt(q, s + 2) - barAt(q, s - 2)) / 4, l = Math.hypot(1, f), d = (c - barAt(q, s)) / l, k = q.s * (1 - step(.15, 1, e)) * (1 - step(330, 436, Math.abs(d)));
    if (!best || k > best.k || k === best.k && Math.abs(d) < Math.abs(best.d)) best = { q, s, d, k, nx: (q.nx + q.ny * f) / l, ny: (q.ny - q.nx * f) / l }; }
  return best;
}
// The same noise as vn() in the shaders
function floorHash(x, y, s) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) >>> 0; h = Math.imul(h ^ h >>> 13, 1274126177) >>> 0; h = Math.imul(h ^ h >>> 15, 2246822519) >>> 0; return ((h ^ h >>> 16) & 0xffff) / 65535; }
function floorNoise(x, y, per, s) { const i = Math.floor(x), j = Math.floor(y), m = n => (n % per + per) % per, e = t => t * t * (3 - 2 * t), f = e(x - i), g = e(y - j), h = (a, b) => floorHash(m(i + a), m(j + b), s); return lerp(lerp(h(0, 0), h(1, 0), f), lerp(h(0, 1), h(1, 1), f), g); }
function bankAt(x, y) {
  const b = barNear(x, y); if (b && b.k > 0) b.k = Math.min(b.k, barK(x, y)); if (!b || b.k <= 0) return { k: 0, d: -999, nx: 0, ny: 0, h: 0, foot: 0 };
  const n1 = floorNoise(x / 640, y / 640, 10, 31), n2 = floorNoise(x / 160, y / 160, 40, 32), wide = lerp(50, 13, step(.25, .75, n1 * .45 + n2 * .55)), d = b.d + (n2 - .5) * 9, up = step(-wide, 9, d);
  return { k: b.k, d, nx: b.nx, ny: b.ny, foot: -wide, h: b.k * HIGH * (up * (1 - step(5, 270, d)) - .30 * (1 - up) * Math.exp(-Math.max(-d - wide, 0) / 90)) };
}

// Between two larger reefs: old, broken coral on the sand. 0 to 1
const between = (x, y, rs) => { let a = 1e9, b = 1e9; for (const q of rs) { if (q.r < 150) continue; const d = Math.hypot(near(x, q.x), near(y, q.y)) - q.r * 1.25; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b > 560 ? 0 : (1 - step(300, 560, b)) * step(.34, .50, vnoise(x / 420, y / 420, 0, seed + 123)); };
// A bed of seagrass and seaweed on the high side of some sand bars. It ends at the edge of the bar, and it is thickest there. b: from barNear()
// Its form is never a rectangle: it is deep in the middle and gets thin along the edge to both ends, its back is uneven, and behind it are some loose patches
const bedOf = (b, x, y) => { if (!b || b.q.n % 100 > 60 || b.d < -9) return 0; const u = .8 * x + .6 * y, v = .8 * y - .6 * x, n = (len, k) => vnoise(u / len, v / len, 0, seed + k) - .5, big = n(330, 128), mid = n(120, 124), small = n(46, 129), q = b.q, in_ = step(8, 90, b.d);
  const t = Math.abs(b.s / q.L + ((q.n * 7 % 100) / 100 - .5) * .34 + (big * .34 + mid * .22 + small * .08) * (.35 + .65 * in_)) / .86; if (t >= 1.05) return 0; const lim = (330 + (q.n * 13 % 100) * 1.9) * Math.max(0, 1 - t * t) ** .75 * (1 + big * 1.1), e = b.d + (mid * 170 + small * 70) * in_;
  const body = (1 - step(lim * .74, lim * 1.02 + 26, e)) * (1 - step(.86, 1.03, t)), loose = step(.16, .30, mid + small * .35) * (1 - step(lim * 1.1 + 60, lim * 1.35 + 130, b.d)) * (1 - step(.7, 1, t)) * .8;
  return Math.max(body, loose) * lerp(1, .45 + .55 * step(-.16, .14, n(150, 125) + small * .4), step(25, 95, e)); };

// ---------- the map ----------
// o: [how strong the sand waves are, how they bend, rock, how deep the water is]
const bend0 = (u, v) => fl.warp * (vnoise(u * 5, v * 5, 5, seed + 3) * 15 + vnoise(u * 14, v * 14, 14, seed + 4) * 3.4 + vnoise(u * 40, v * 40, 40, seed + 5) * .9);
// The rock is not all one height: low shelves, middle steps and high heads. 1 = the normal height (ROCK * .9). FS_FLOOR, the corals and the fish all use it.
const levels = (x, y) => { const u = x / W, v = y / W, n = vnoise(u * 25, v * 25, 25, seed + 61) * .62 + vnoise(u * 62, v * 62, 62, seed + 62) * .30 + vnoise(u * 150, v * 150, 150, seed + 63) * .08, l = .36 + .60 * step(.35, .55, n) + (n - .5) * .3; return Math.min(1.02, Math.max(.34, l)); };
// Above that rock, a medium reef has one more layer, and a large one has two: plates that hang over the lower ones. Their heights. great: in some regions the reefs are very tall
const heights = (x, y) => { const u = x / W, v = y / W, great = step(.52, .66, vnoise(u * 6, v * 6, 6, seed + 64)), n = vnoise(u * 20, v * 20, 20, seed + 65); return [1.62 + .22 * great + (n - .5) * .34, 2.62 + .50 * great + (vnoise(u * 17, v * 17, 17, seed + 66) - .5) * .5]; };
let lay2 = 0, lay3 = 0;      // mapAt() gives these: where the two upper layers are, 0 to 1, as the rock itself
let beside_ = false;      // and this: a reef is so near that its shadow can come here
let shade = 0;      // and this: how much light a reef takes from the sand round it. A large reef takes more, and farther out
let roof = 0;      // mapAt() also gives this: 1 = the rock here is only a roof above a channel
function mapAt(x, y, near_, map, o, h = barNear(x, y)) {
  const u = x / W, v = y / W;
  let reef = 0, foot = 0, halo = 0, deep_ = 0, floor_ = 0, open_ = 0, firm = 0, cut_ = 0, above = 0; roof = 0; shade = 0; beside_ = false; lay2 = lay3 = 0;
  for (const q of near_) {
    const dx = near(x, q.x), dy = near(y, q.y), far = Math.hypot(dx, dy) / q.r; if (far > 4.2) continue;
    // a long, bent shape with bays and points, and small rocks near it
    const c = Math.cos(q.a), n = Math.sin(q.a), lx = (dx * c + dy * n) / q.long, ly = (dy * c - dx * n) * Math.sqrt(q.long), th = Math.atan2(ly, lx), d = Math.hypot(lx, ly) / q.r / (1 + .24 * Math.sin(2 * th + q.b[0]) + .20 * Math.sin(3 * th + q.b[1]) + .10 * Math.sin(5 * th + q.b[2]));
    if (far < 2.2) for (const g of q.ways) { const gc = Math.cos(g.a), gn = Math.sin(g.a), along = dx * gc + dy * gn; if (Math.abs(along) > q.r * 1.9) continue; const gw = g.w * (.45 + 1.35 * vnoise(u * 38, v * 38, 38, seed + 53)), t = Math.abs(dy * gc - dx * gn - g.off - g.bend * Math.sin(along / q.r * 2.2 + g.ph) + (vnoise(u * 20, v * 20, 20, seed + 54) - .5) * 190 + (vnoise(u * 50, v * 50, 50, seed + 55) - .5) * 80) + (vnoise(u * 90, v * 90, 90, seed + 51) - .5) * 26 + (vnoise(u * 180, v * 180, 180, seed + 56) - .5) * 20; if (t > gw * 2.6) continue;
      cut_ = Math.max(cut_, 1 - step(gw * .30, gw * 1.75, t)); let a = 0; for (const o of g.roofs) a = Math.max(a, 1 - step(o.l * .7, o.l * 1.1, Math.abs(along - o.s) + (vnoise(u * 110, v * 110, 110, seed + 52) - .5) * 14)); above = Math.max(above, a); roof = Math.max(roof, (1 - step(gw * 1.5, gw * 2.6, t)) * Math.max(a, .15)); }
    const e = d + (vnoise(u * 40, v * 40, 40, seed) - .5) * .8 + (vnoise(u * 90, v * 90, 90, seed + 11) - .5) * .35; reef = Math.max(reef, 1 - step(.86, 1.28, e)); foot = Math.max(foot, (1 - step(0, 1, (e - 1.0) * q.r / (46 + q.r * .20))) * step(.55, .95, e));      /* foot: the zone round the reef where low rock goes down into the sand */ if ((d - 1.3) * q.r < 150) beside_ = true; shade = Math.max(shade, (1 - step(.75, 1.15 + 50 / Math.max(60, q.r), d + (e - d) * .5)) * clamp(.25 + q.r / 300)); if (d < 1.3) firm = Math.max(firm, q.wall); deep_ = Math.max(deep_, step(90, 190, (1.07 - d) * q.r));   // deep_: far inside a large reef
    if (q.tall > 1 && far < 2.4) { const n = (vnoise(u * 44, v * 44, 44, seed + 57) - .5) * .55 + (vnoise(u * 105, v * 105, 105, seed + 58) - .5) * .30, at = k => { const X = lx / q.r - Math.cos(q.b[2]) * k, Y = ly / q.r - Math.sin(q.b[2]) * k, t = Math.atan2(Y, X); return Math.hypot(X, Y) / (1 + .22 * Math.sin(2 * t + q.b[1] + k * 9) + .15 * Math.sin(3 * t + q.b[0])) + n; };
      lay2 = Math.max(lay2, 1 - step(q.tall > 2 ? .74 : .52, q.tall > 2 ? 1.12 : .92, at(.16))); if (q.tall > 2) lay3 = Math.max(lay3, 1 - step(.38, .74, at(.30))); }
    for (const h of q.holes) { const hx = dx - h.x, hy = dy - h.y; if (Math.abs(hx) > h.r * 2.2 || Math.abs(hy) > h.r * 2.2) continue; const c = Math.cos(h.a), n = Math.sin(h.a), s = Math.hypot((hx * c + hy * n) / h.w, (hy * c - hx * n) * h.w) / h.r + (vnoise(u * 52, v * 52, 52, seed + 31) - .5) * .75 + (vnoise(u * 130, v * 130, 130, seed + 32) - .5) * .32, in_ = 1 - step(.80, 1.02, s); if (in_ > open_) { open_ = in_; floor_ = h.low ? clamp(.52 + (vnoise(u * 80, v * 80, 80, seed + 33) - .5) * .60, .06, .40) : 0; } } halo = Math.max(halo, 1 - step(1.2, 2.4, d + (e - d) * .3)); // the sand gets flat slowly near a reef
  }
  if (reef > 0) { const hw = [44, 45].map(k => (vnoise(u * 100, v * 100, 100, seed + k) - .5) * .012), hole = vnoise((u + hw[0]) * 62, (v + hw[1]) * 62, 62, seed + 21) * .7 + vnoise(u * 140, v * 140, 140, seed + 22) * .3; const cut = lerp(lerp(.70, .615, deep_), .76, firm * .8), u2 = u + (vnoise(u * 44, v * 44, 44, seed + 26) - .5) * .034 + (vnoise(u * 120, v * 120, 120, seed + 28) - .5) * .009, v2 = v + (vnoise(u * 44, v * 44, 44, seed + 27) - .5) * .034 + (vnoise(u * 120, v * 120, 120, seed + 29) - .5) * .009, way = Math.abs(vnoise(u2 * 26, v2 * 26, 26, seed + 23) * .7 + vnoise(u2 * 62, v2 * 62, 62, seed + 24) * .3 - .5); reef *= (1 - step(cut, cut + .07, hole)) * (1 - deep_ * (1 - firm * .6) * step(.42, .60, vnoise(u * 18, v * 18, 18, seed + 25)) * (1 - step(.010, .040, way))); }   // holes and gaps in the rock, down to the sand
  if (open_ > 0) reef = lerp(reef, Math.min(reef, floor_), open_);
  if (cut_ > 0) reef = lerp(reef, reef * above, cut_); if (above > 0 && cut_ > 0 && reef > .2) reef = Math.max(reef, above * cut_ * step(.2, .5, reef));
  { const cut = (1 - cut_ * .9) * (1 - open_ * .95); lay2 *= cut; lay3 *= cut; reef = Math.max(reef, foot * .20 * cut * (1 - step(.02, .35, Math.max(lay2, lay3)))); }
  const b = vnoise(u * 5, v * 5, 5, seed + 1) * .68 + vnoise(u * 13, v * 13, 13, seed + 2) * .32 + (vnoise(u * 37, v * 37, 37, seed + 9) - .5) * .09;
  map[o] = step(.40, .50, b) * (1 - halo) * (fl.gaps ? step(.30, .52, vnoise(u * 34, v * 34, 34, seed + 8)) : 1); map[o + 1] = bend0(u, v);
  // at a sand bar: waves on its high side, smooth sand in front of it. The waves turn slowly, from far away, until they run along the bar
  if (h) { const on = step(0, .8, h.k / h.q.s), far = Math.abs(h.d), q = h.q, tk = TAU / W; map[o] = lerp(map[o], step(-20, 60, h.d) * (1 - halo), on * (1 - step(120, 420, far)));
    const own = tk * (K[0] * near(x, q.x) + K[1] * near(y, q.y)) + map[o + 1], along = bend0(q.x / W, q.y / W) - tk * Math.hypot(...K) * h.d; map[o + 1] += (along - own) * on * .9 * (1 - step(30, 460, far)); }
  map[o] *= (1 - .56 * calm(x, y)) * (1 - .9 * between(x, y, near_)) * (1 - .92 * step(0, .5, bedOf(h, x, y)));
  map[o + 2] = reef; map[o + 3] = zone(x, y).deep;
}
const tile_ = memo((i, j) => { const g = makeTile(i, j); let o; do o = g.next(); while (!o.done); return o.value; }, 170), ready = new Map(); let nearI = NaN, nearJ = NaN, nearT = null; const tile = (i, j) => { if (i !== nearI || j !== nearJ) { nearT = tile_(i, j); nearI = i; nearJ = j; } return nearT; };
function* makeTile(ci, cj) {
  const key = ci + ',' + cj, have = ready.get(key); if (have) return have;
  const map = new Float32Array(NS * NS * 4), bar = new Float32Array(NS * NS * 4), lay = new Float32Array(NS * NS * 4), rs = reefsOf(ci, cj);
  for (let j = 0; j < NS; j++) { for (let i = 0; i < NS; i++) { const x = ci * SIZE + (i + .5) * T1, y = cj * SIZE + (j + .5) * T1, o = (j * NS + i) * 4, h = barNear(x, y); mapAt(x, y, rs, map, o, h); { const g = heights(x, y); lay[o] = lay2 > 0 ? lay2 : -bedOf(h, x, y) * (1 - step(.0, .05, map[o + 2])) * step(-2, 12, h ? h.d : 0);      // below 0: a bed of grass, see FS_FLOOR
      lay[o + 1] = lay3 > 0 ? lay3 : -between(x, y, rs) * (1 - step(.02, .2, map[o + 2]));      // below 0: broken coral covers the sand (rubble in FS_FLOOR)
      lay[o + 2] = g[0]; lay[o + 3] = g[1]; } shade = Math.max(shade, .34 * step(0, .10, map[o + 2])); const l = levels(x, y), k = h ? h.k * (1 - step(0, .14, shade)) : 0;      // a bar fades out before it comes to a reef
    // Below 0 the strength of the bar is the shade of a reef, and the distance goes on past the end of the bar, so all numbers stay correct when the graphics chip mixes two points
    bar[o] = h ? h.d : -999; if (k < .006) { bar[o + 1] = shade > 0 || beside_ ? -Math.max(.002, shade - .14) / .86 * Math.min(1, .55 + .4 * l) : 0; if (h && shade < .16) { bar[o + 2] = h.nx * l; bar[o + 3] = h.ny * l; } else { bar[o + 2] = roof; bar[o + 3] = l - 1; } } else { bar[o + 1] = k; bar[o + 2] = h.nx * l; bar[o + 3] = h.ny * l; } } if (j % 4 === 3) yield; }
  if (ready.size > 170) for (const k of [...ready.keys()].slice(0, 60)) ready.delete(k); const t = { map, bar, lay }; ready.set(key, t); return t;
}
let lastKey = null, lastTile = null;
function barK(x, y) { const u = x / T1 - .5, v = y / T1 - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (i, j) => { const a = Math.floor(i / NS), b = Math.floor(j / NS); return tile(a, b).bar[((j - b * NS) * NS + i - a * NS) * 4 + 1]; }; return lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g); }
function texel(i, j, c) { const a = Math.floor(i / NS), b = Math.floor(j / NS), key = a * 65537 + b; if (key !== lastKey) { lastTile = tile(a, b).map; lastKey = key; } return lastTile[((j - b * NS) * NS + i - a * NS) * 4 + c]; }
function floorAt(x, y) { const u = x / T1 - .5, v = y / T1 - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, out = [0, 0, 0, 0]; for (let c = 0; c < 4; c++) out[c] = lerp(lerp(texel(i, j, c), texel(i + 1, j, c), f), lerp(texel(i, j + 1, c), texel(i + 1, j + 1, c), f), g); return out; }

// The two upper layers at a place, and the height of the highest rock there (level)
function layAt(x, y) { const u = x / T1 - .5, v = y / T1 - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (i, j) => { const a = Math.floor(i / NS), b = Math.floor(j / NS); return [tile(a, b).lay, ((j - b * NS) * NS + i - a * NS) * 4]; }, p = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)], out = [0, 0, 0, 0]; for (let c = 0; c < 4; c++) { const [a, b, d, e] = p.map(([t, o]) => t[o + c]); out[c] = lerp(lerp(a, b, f), lerp(d, e, f), g); } return out; }
const solid = (x, y) => { const l = layAt(x, y); return Math.max(floorAt(x, y)[2], l[0], l[1]); }, tierOf = l => l[1] > .5 ? 2 : l[0] > .5 ? 1 : 0;

// ---------- the rock of the reefs, as a true 3D mesh ----------
// First a field: F(x, y, z) is above 0 inside the rock, and about the distance to the surface. Then the surface where it is 0 becomes triangles ("surface nets").
// So the rock can have round mounds, thick ledges that hang over, arches, and holes that go through.
const SIDE = 1.25, CELL = 6.25, DZ = 5.5, MC = SIZE / CELL, UNIT = ROCK * .9, wob = (x, y, len, s) => vnoise(x / len, y / len, 0, seed + s) - .5;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
// Round lobes, one in each square of the width n: 1 in the middle of a lobe, 0 far from all
const lobe = (x, y, n, s) => { x /= n; y /= n; const i = Math.floor(x), j = Math.floor(y); let d = 9; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const h = hash2(i + u, j + v, seed + s), a = (h * 4096) % 1, b = (h * 65536 * 7.13) % 1; d = Math.min(d, Math.hypot(i + u + .5 + (h - .5) * .8 - x, j + v + .5 + (a - .5) * .8 - y) / (.74 + b * .42)); } return d < 1 ? 1 - d : 0; };
const dome = l => Math.sqrt(l * (2 - l)), mound = (x, y, s) => { const a = x + wob(x, y, 150, s) * 40 + wob(x, y, 44, s + 1) * 12, b = y + wob(x, y, 150, s + 2) * 40 + wob(x, y, 44, s + 3) * 12; return .58 * dome(lobe(a, b, 88, s + 4)) + .42 * dome(lobe(a, b, 40, s + 5)); }, nub = (x, y, s) => dome(lobe(x + wob(x, y, 30, s) * 14, y + wob(x, y, 30, s + 1) * 14, 21, s + 2));      // nub: small lumps on the mounds
// The small forms on the top of the rock: low terraces with real steps, narrow cracks, round pits, and heads that stand up
const forms = (x, y, s) => { const w = wob(x, y, 21, s + 5) * .30; return 10 * step(-.03, .05, wob(x, y, 72, s) + w) + 7 * step(.0, .07, wob(x, y, 36, s + 1) + w * .6) - 15 * (1 - step(.010, .055, Math.abs(wob(x, y, 118, s + 2) + w * .35))) - 18 * step(.46, .62, lobe(x + w * 40, y, 74, s + 3)) + 13 * dome(Math.min(1, 1.5 * Math.max(0, lobe(x, y + w * 40, 58, s + 4) - .42))) - 7; };
// Everything about the rock above one point of the bottom
function column(x, y) {
  const wx = x + wob(x, y, 150, 201) * 34 + wob(x, y, 46, 202) * 14, wy = y + wob(x, y, 150, 203) * 34 + wob(x, y, 46, 204) * 14, b = floorAt(wx, wy)[2], L = layAt(wx, wy); if (Math.max(b, L[0], L[1]) < .03) return null;
  const c = { t: -99, e: -99, slope: 0, p: null, top: 0, rough: step(-.04, .10, wob(x, y, 380, 280)) };      // rough: some parts of the reefs are more lumpy, and darker
  if (b > .02) { const B = mound(x, y, 210), t = UNIT * levels(x, y); c.nom = t; c.B = B; c.t = t - (1 - B) * Math.min(21, t * .84) - (1 - nub(x, y, 290)) * Math.min(5, t * .24) + forms(x, y, 300) * Math.min(1, t / 24); if (c.t < 2.5) c.t = 2.5; c.e = (b - .46 + (B - .5) * .42 * step(0, .3, b)) * 62; c.slope = (1 - step(.60, .95, t / UNIT)) * step(.40, .55, wob(x, y, 420, 216) + .5); c.top = c.t; }
  // The foot of the reef: low rock that goes down slowly and disappears in the sand, lump by lump. It is at almost all edges where no ledge hangs over the sand
  if (b > .03) { const h = step(.18, .32, wob(x, y, 430, 330) + .5) * (1 - step(.06, .36, Math.max(L[0], L[1]))) * UNIT * (.60 * step(.015, .20, b)); if (h > 1) { const B = c.B ?? mound(x, y, 210); c.a = h * (.50 + .75 * B) - (1 - nub(x, y, 290)) * 6 - 3 + forms(x, y, 300) * Math.min(1, h / 22) * .5; if (c.a > 0) c.top = Math.max(c.top, c.a); else c.a = 0; } }
  for (const k of [0, 1]) { const m = L[k]; if (m < .03) continue; const s = 220 + k * 20, B = mound(x, y, s), nom = UNIT * L[k + 2]; let e = (m - .46 + (B - .5) * .46 * step(0, .3, m)) * 62 + (wob(x, y, 24, s + 14) * 13 + wob(x, y, 12.5, s + 15) * 8) * step(-.12, .10, wob(x, y, 210, s + 16)) * step(.02, .2, m);
    if (m > .5) { const hx = x + wob(x, y, 120, s + 8) * 44, hy = y + wob(x, y, 120, s + 9) * 44, some = step(k ? .34 : .46, k ? .48 : .60, wob(x, y, 260, s + 10) + .5), big = (.56 - .12 * k - lobe(hx, hy, 104, s + 11)) * 84, small = (.62 - .10 * k - lobe(hx, hy, 52, s + 12)) * 44; if (some > 0) e = smin(e, lerp(70, big, some * step(.52, .72, m)), 8); if (some > .5 && m < .93) e = smin(e, small, 6); }      // windows: large ones inside, smaller ones nearer to the edge. The highest layer has more
    e = smin(e, (k && c.p ? Math.max(c.e, c.p[0].e) : c.e) + 38, 10);      // a ledge goes only a short way out from the rock that holds it
    e += 6 * step(-9, 2, e) * (1 - step(10, 28, e)); const thin = 1 - step(3, 26, e);      // a narrow bridge is wider, lower and smoother: not a thin wall
    if (e < -20) continue; const foot = step(.60, .68, vnoise(x / 88, y / 88, 0, seed + s + 13)) * step(12, 36, e);      // foot: here and there a pillar holds the ledge
    c.B = B; (c.p ||= []).push({ e, t: nom - (1 - B) * 17 - (1 - nub(x, y, 290 + s)) * 9 + forms(x, y, 300 + s) * 1.15 * (1 - thin * .85) - thin * 7, b: nom - lerp(16, 30, step(0, 60, e)) - foot * 70, nom }); c.top = Math.max(c.top, nom + 16); }
  return c;
}
const h3 = (i, j, k) => hash2(i, j, seed + 260 + k * 7), n3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let f = x - i, g = y - j, h = z - k; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g); h *= h * (3 - 2 * h); const s = k => lerp(lerp(h3(i, j, k), h3(i + 1, j, k), f), lerp(h3(i, j + 1, k), h3(i + 1, j + 1, k), f), g); return lerp(s(k), s(k + 1), h); };
function field(c, x, y, z) {
  if (!c) return -40; let F = -60;
  if (c.e > -40) F = smin(c.e + (c.slope ? c.slope * (8 - 36 * z / c.nom) : z < 9 ? -3 : 0), c.t - z, 10);
  if (c.a) F = smax(F, (c.a - z) * .75, 12);
  if (c.p) for (const q of c.p) { const f = smin(smin(q.e, q.t - z, 9), z - q.b, 9); F = F > -20 && f > -20 ? smax(F, f, 7) : Math.max(F, f); }
  const up = c.p ? step(38, 66, z) : 0;      // the high parts are more ragged
  return Math.abs(F) < 13 + 6 * up ? F + (n3(x / 29, y / 29, z / 19) - .5) * (14 + 6 * up) + (n3(x / 14.5 + 9, y / 14.5, z / 12) - .5) * (6 + 8 * c.rough + 7 * up) : F;
}
// The height of the rock below a point, from 'from' down. 0 = only sand
function standAt(x, y, from) { const c = column(x, y); if (!c) return 0; let z = Math.min(from, c.top + 5), last = z; if (field(c, x, y, z) > 0) return z; for (; z > 0; z -= 2.5) { if (field(c, x, y, z) > 0) { let a = z, b = last; for (let i = 0; i < 4; i++) { const m = (a + b) / 2; if (field(c, x, y, m) > 0) a = m; else b = m; } return a; } last = z; } return 0; }
function* rockMesh(ci, cj) {
  const G = MC + 3, x0 = ci * SIZE, y0 = cj * SIZE, cols = new Array(G * G); let top = 0, any = false;
  for (let j = 0; j < G; j++) { for (let i = 0; i < G; i++) { const c = cols[j * G + i] = column(x0 + (i - 1) * CELL, y0 + (j - 1) * CELL); if (c) { any = any || c.e > -3 || !!c.p || !!c.a; top = Math.max(top, c.top); } } if (j % 3 === 2) yield; }
  if (!any) return null; const H = Math.ceil((top + 8) / DZ) + 2, A = G * G, F = new Float32Array(A * H).fill(-40), Z = k => (k - .5) * DZ;
  for (let j = 0; j < G; j++) { for (let i = 0; i < G; i++) { const c = cols[j * G + i]; if (!c) continue; const x = x0 + (i - 1) * CELL, y = y0 + (j - 1) * CELL; for (let k = 0; k < H; k++) { const z = Z(k); F[k * A + j * G + i] = z > c.top + 9 ? c.top - z : field(c, x, y, z); } } if (j % 3 === 2) yield; }
  // Take away each piece that touches neither the bottom nor the edge of this part of the sea: it would float
  { const held = new Uint8Array(A * H), stack = []; for (let o = 0; o < F.length; o++) { const k = o / A | 0, r = o % A, i = r % G, j = r / G | 0; if (F[o] > 0 && (k < 2 || !i || !j || i === G - 1 || j === G - 1)) { held[o] = 1; stack.push(o); } } while (stack.length) { const o = stack.pop(), r = o % A, i = r % G; for (const q of [i ? o - 1 : -1, i < G - 1 ? o + 1 : -1, r >= G ? o - G : -1, r < A - G ? o + G : -1, o - A, o + A]) if (q >= 0 && q < F.length && !held[q] && F[q] > 0) { held[q] = 1; stack.push(q); } }
    yield; for (let o = 0; o < F.length; o++) if (F[o] > 0 && !held[o]) F[o] = -8; }
  const at = new Int32Array(A * H).fill(-1), P = [], Q = [], M = [], look = (x, y, z) => { const i = Math.round(x / CELL) + 1, j = Math.round(y / CELL) + 1, k = Math.round(z / DZ + .5); return i < 0 || j < 0 || i >= G || j >= G || k >= H ? -40 : k < 0 ? 9 : F[k * A + j * G + i]; };
  const f = [0, 0, 0, 0, 0, 0, 0, 0], ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < H - 1; k++) { for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) { const o = k * A + j * G + i; let n = 0; for (let v = 0; v < 8; v++) if ((f[v] = F[o + (v & 1) + (v >> 1 & 1) * G + (v >> 2) * A]) > 0) n++; if (!n || n === 8) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [a, b] of ED) if (f[a] > 0 !== f[b] > 0) { const t = f[a] / (f[a] - f[b]); x += lerp(a & 1, b & 1, t); y += lerp(a >> 1 & 1, b >> 1 & 1, t); z += lerp(a >> 2, b >> 2, t); m++; } x /= m; y /= m; z /= m;
    let nx = 0, ny = 0, nz = 0; for (let v = 0; v < 4; v++) { const w1 = v & 1, w2 = v >> 1; nx += (f[1 | w1 << 1 | w2 << 2] - f[w1 << 1 | w2 << 2]) * (w1 ? y : 1 - y) * (w2 ? z : 1 - z); ny += (f[2 | w1 | w2 << 2] - f[w1 | w2 << 2]) * (w1 ? x : 1 - x) * (w2 ? z : 1 - z); nz += (f[4 | w1 | w2 << 1] - f[w1 | w2 << 1]) * (w1 ? x : 1 - x) * (w2 ? y : 1 - y); }
    nx /= -CELL; ny /= -CELL; nz /= -DZ; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const px = (i - 1 + x) * CELL, py = (j - 1 + y) * CELL, pz = Z(k + z), X = x0 + px, Y = y0 + py, shut = (dx, dy, dz, d) => clamp((d + look(px + dx * d, py + dy * d, pz + dz * d)) / d), up = nz * .5 + .5;
    const ao = clamp(1.06 - .34 * shut(nx, ny, nz, 10) - .42 * shut(nx * .8, ny * .8, nz * .5 + .5, 22) - .20 * shut(nx * .4, ny * .4, .9, 42) - .10 * (1 - up)), n1 = wob(X, Y, 130, 271) + .5, n2 = wob(X, Y, 45, 272) + .5;
    const C = cols[(Math.round(py / CELL) + 1) * G + Math.round(px / CELL) + 1] || { B: 1 }, B = C.B ?? 1, sand = step(.80, .95, nz) * step(.25, .6, ao) * step(.38, .60, wob(X, Y, 230, 273) * .6 + wob(X, Y, 60, 274) * .4 + .5) * lerp(.45, 1, step(.80, .40, B + wob(X, Y, 20, 277) * .25));
    at[o] = P.length / 3; P.push(px, py, pz); Q.push(nx, ny, nz); M.push(ao, n1 * .6 + n2 * .4 - .24 * (C.rough || 0), wob(X, Y, 88, 275) * .6 + wob(X, Y, 34, 276) * .4 + .5, sand); } yield; }
  // The triangles, in 4 x 4 blocks, so only the blocks on the screen are drawn
  const TURN = 1, S = MC / 4, blocks = Array.from({ length: 16 }, () => []);
  for (let k = 0; k < H - 1; k++) { for (let j = 1; j <= MC; j++) for (let i = 1; i <= MC; i++) { const o = k * A + j * G + i, a = F[o] > 0, B = blocks[((j - 1) / S | 0) * 4 + ((i - 1) / S | 0)];
    const quad = (p, q, r, s, turn) => { p = at[p]; q = at[q]; r = at[r]; s = at[s]; if (p < 0 || q < 0 || r < 0 || s < 0) return; if (turn) B.push(p, r, q, p, s, r); else B.push(p, q, r, p, r, s); };
    if (k && a !== F[o + 1] > 0) quad(o - G - A, o - A, o, o - G, !a); if (k && a !== F[o + G] > 0) quad(o - 1 - A, o - A, o, o - 1, a); if (a !== F[o + A] > 0) quad(o - G - 1, o - G, o, o - 1, !a); } yield; }
  const n = P.length / 3; if (!n) return null; const buf = new ArrayBuffer(n * 16), s16 = new Int16Array(buf), s8 = new Int8Array(buf), u8 = new Uint8Array(buf);
  for (let v = 0; v < n; v++) { s16[v * 8] = Math.round(P[v * 3] * 32); s16[v * 8 + 1] = Math.round(P[v * 3 + 1] * 32); s16[v * 8 + 2] = Math.round(P[v * 3 + 2] * 32); for (let c = 0; c < 3; c++) s8[v * 16 + 8 + c] = Math.round(Q[v * 3 + c] * 127); for (let c = 0; c < 4; c++) u8[v * 16 + 12 + c] = Math.round(clamp(M[v * 4 + c]) * 255); }
  yield;
  // Leave out the triangles that look down: you are always above them.
  const tri = (p, q, r) => { p *= 3; q *= 3; r *= 3; const ax = P[q] - P[p], ay = P[q + 1] - P[p + 1], az = P[q + 2] - P[p + 2], bx = P[r] - P[p], by = P[r + 1] - P[p + 1], bz = P[r + 2] - P[p + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; return z * TURN < -.6 * Math.hypot(x, y, z); };
  for (let v = 0; v < 16; v++) { const b = blocks[v], c = []; for (let t = 0; t < b.length; t += 3) if (!tri(b[t], b[t + 1], b[t + 2])) c.push(b[t], b[t + 1], b[t + 2]); blocks[v] = c; } yield;
  // Leave out the rock that no view can see, because higher rock always covers it. From each point below a ledge we look up in 25 directions, as far to the side as the edge of the screen can be
  const LOOKS = [[0, 0]]; for (const m of [.40, .82, SIDE]) for (let i = 0; i < 8; i++) LOOKS.push([Math.cos(i * .785 + m) * m, Math.sin(i * .785 + m) * m]);
  const hid = new Uint8Array(n); for (let v = 0; v < n; v++) { if (v % 3000 === 2999) yield; const x = P[v * 3] + Q[v * 3] * 4, y = P[v * 3 + 1] + Q[v * 3 + 1] * 4, z = P[v * 3 + 2] + Q[v * 3 + 2] * 4; hid[v] = LOOKS.every(([a, b]) => { for (let u = DZ * 1.5; z + u < top + 9; u += DZ) if (look(x + a * u, y + b * u, z + u) > 0) return true; return false; }) ? 1 : 0; }
  for (let v = 0; v < 16; v++) { const b = blocks[v], c = []; for (let t = 0; t < b.length; t += 3) if (!(hid[b[t]] && hid[b[t + 1]] && hid[b[t + 2]])) c.push(b[t], b[t + 1], b[t + 2]); blocks[v] = c; } yield;
  // A simple mesh of the same points, for the view from the surface and for the shadows: the points in a cube of 2 x 2 x 2 cells become one. The edge of the piece keeps its points, so there is no gap.
  const one = new Map(), to = new Int32Array(n), N2 = MC / 2; for (let v = 0; v < n; v++) { const i = Math.floor(P[v * 3] / CELL + 1e-4), j = Math.floor(P[v * 3 + 1] / CELL + 1e-4), k = Math.floor(P[v * 3 + 2] / DZ + .5); if (i < 1 || j < 1 || i >= MC - 1 || j >= MC - 1) { to[v] = v; continue; } const key = ((k >> 1) * N2 + (j >> 1)) * N2 + (i >> 1), a = one.get(key) || (one.set(key, [0, 0, 0, 0, 0, 0, 0, 0, 0, -1, 1e9]), one.get(key)); to[v] = -1 - key; for (let c = 0; c < 3; c++) { a[c] += Q[v * 3 + c]; a[c + 3] += P[v * 3 + c] / CELL; } a[6] += M[v * 4]; a[7] += M[v * 4 + 3]; a[8]++; }
  // the point that is most like the average of all of them stands for them. So the simple mesh has the same light and dark places as the fine one, and one dark point never makes a black square
  for (let v = 0; v < n; v++) if (to[v] < 0) { const a = one.get(-1 - to[v]), m = a[8]; let d = (M[v * 4] - a[6] / m) ** 2 * 3 + (M[v * 4 + 3] - a[7] / m) ** 2 * .6; for (let c = 0; c < 3; c++) d += (Q[v * 3 + c] - a[c] / m) ** 2 + (P[v * 3 + c] / CELL - a[c + 3] / m) ** 2 * .3; if (d < a[10]) { a[10] = d; a[9] = v; } }
  for (let v = 0; v < n; v++) if (to[v] < 0) to[v] = one.get(-1 - to[v])[9];
  const far = blocks.map(b => { const c = []; for (let t = 0; t < b.length; t += 3) { const p = to[b[t]], q = to[b[t + 1]], r = to[b[t + 2]]; if (p !== q && q !== r && p !== r) c.push(p, q, r); } return c; }); yield;
  // The detailed mesh, lighter: where the rock is almost flat, the points of one cube become one. Edges, holes and bumps keep all of their points. No gap can come, because only the numbers of the points change
  { const same = new Map(); for (let v = 0; v < n; v++) { if (v % 6000 === 5999) yield; const h = to[v]; let q = same.get(h); if (!q) same.set(h, q = [0, 0, 0, 0]); q[0] += Q[v * 3]; q[1] += Q[v * 3 + 1]; q[2] += Q[v * 3 + 2]; q[3]++; }
    const flat = v => { const q = same.get(to[v]); return Math.hypot(q[0], q[1], q[2]) / q[3] > .93; }, one_ = new Int32Array(n); for (let v = 0; v < n; v++) one_[v] = flat(v) ? to[v] : v; yield;
    for (let v = 0; v < 16; v++) { const b = blocks[v], c = []; for (let t = 0; t < b.length; t += 3) { const p = one_[b[t]], q = one_[b[t + 1]], r = one_[b[t + 2]]; if (p !== q && q !== r && p !== r) c.push(p, q, r); } blocks[v] = c; } yield; }
  const ranges = []; let at_ = 0; for (const b of [...blocks, ...far]) { ranges.push(at_, b.length); at_ += b.length; } const idx = new Uint32Array(at_); at_ = 0; for (const b of [...blocks, ...far]) { idx.set(b, at_); at_ += b.length; }
  // The same point in the simple mesh, for each point
  const buf2 = new ArrayBuffer(n * 16), u1 = new Uint32Array(buf), u2 = new Uint32Array(buf2); for (let v = 0; v < n; v++) { const a = v * 4, b = to[v] * 4; u2[a] = u1[b]; u2[a + 1] = u1[b + 1]; u2[a + 2] = u1[b + 2]; u2[a + 3] = u1[b + 3]; }
  // on: where there really is rock, on the grid of the layers. Sand has the shade of a ledge only there
  const NG = 512 / (W / SIZE), on = new Uint8Array(NG * NG); for (let v = 0; v < n; v++) { if (P[v * 3 + 2] < 8) continue; const i = Math.min(NG - 1, Math.max(0, P[v * 3] / SIZE * NG | 0)), j = Math.min(NG - 1, Math.max(0, P[v * 3 + 1] / SIZE * NG | 0)); on[j * NG + i] = 1; }
  // roof: for each cell the floor, and the ceiling of the open space above it (0: only water above)
  const roof = new Uint8Array(MC * MC * 2); for (let j = 0; j < MC; j++) for (let i = 0; i < MC; i++) { const o = (j + 1) * G + i + 1; let k = 0; while (k < H && F[k * A + o] > 0) k++; roof[(j * MC + i) * 2] = Math.max(0, Math.min(255, k ? Z(k - .5) : 0)); while (k < H && F[k * A + o] <= 0) k++; roof[(j * MC + i) * 2 + 1] = k < H ? Math.min(255, Z(k - .5)) : 0; }
  return { buf, buf2, idx, ranges, top, on, roof };
}

// ---------- what lies and grows there ----------
const CMS = 1.9, OTHER = { starfish: [27, 4], weed: [31, 5], loose: [28, 4], rubble: [8, 1], scrap: [15, 1.6], dead: [25, 7] }, COLONY = .69, SMALL = { elkhorn: .76, staghorn: .70, rod: .74, finger: .74, plume: .85, urchin: .85 };      // CMS: one centimetre in the sea, for corals and fish. COLONY: size of the corals
// Colour of each coral, and of its tips and edges (one or more choices), and how far the water bends it.
const LOOK = { grooved: [[1.02, .98, .9]], symbrain: [[1, 1, 1], [1.05, .95, .85]], boulder: [[1, 1, 1], [1.05, 1, .92]], knobby: [[1.02, .97, .82]], greatstar: [[1.05, 1, .95], [.86, .98, .80], [1.15, .86, .72]], mountstar: [[1.05, 1, .92], [.96, 1, .86], [1.1, .95, .85]], starlet: [[1.05, 1, .95], [.92, .95, .95]], mustard: [[1, 1, 1], [.92, 1, .85]],
  lobedstar: [[1.1, 1.02, .92], [1, 1, .9]], elkhorn: [[1.06, .98, .86]], staghorn: [[1.05, .97, .86], [1.1, .95, .75]], finger: [[.88, .82, .78], [.80, .74, .88]], pillar: [[.86, .76, .58]], tubes: [[.74, .66, .84], [.70, .66, .78]], barrel: [[.70, .43, .36], [.62, .46, .46]], vase: [[.86, .56, .74]], lettuce: [[.82, .78, .72], [.95, .82, .62]], fireblade: [[1.15, .95, .55]], flower: [[1, 1, .92], [1.08, .92, .78]],
  fan: [[.76, .62, .84], [.70, .56, .78], [1.02, .88, .54]], plume: [[.74, .64, .78], [.92, .82, .66]], rod: [[.78, .66, .58]], anemone: [[.84, .84, .62]], urchin: [[1, 1, 1]], whip: [[.58, .43, .28], [.46, .34, .23], [.66, .52, .32], [.48, .36, .34]], algae: [[.50, .37, .19], [.42, .33, .16], [.58, .43, .23]], tuft: [[.74, .53, .30], [.62, .44, .26], [.86, .64, .35], [.66, .54, .29]], grass: [[.74, .72, .36], [.62, .64, .32], [.84, .74, .38], [.78, .62, .33]], antler: [[1, 1, 1]], sarg: [[.74, .52, .20], [.62, .43, .17], [.50, .36, .17]] };
const SPREAD = new Set(['elkhorn', 'staghorn', 'fan', 'plume', 'rod', 'finger', 'anemone', 'urchin', 'whip', 'algae', 'tuft', 'grass', 'antler', 'sarg']);   // open corals: small fish swim between the branches
const TIP = { elkhorn: [.90, .80, .60], staghorn: [.95, .90, .80], finger: [.80, .76, .72], pillar: [.72, .64, .50], tubes: [.72, .64, .82], barrel: [.72, .50, .43], vase: [.45, .55, .85], lettuce: [.86, .78, .60], fireblade: [.97, .93, .80], plume: [.82, .72, .82], rod: [.76, .68, .60], anemone: [.72, .42, .66], urchin: [.42, .38, .50], whip: [.70, .56, .38], algae: [.52, .40, .20], tuft: [.86, .68, .40], grass: [.90, .76, .46], sarg: [.78, .62, .32] }, BEND = { sarg: 3, fan: 9, plume: 11, rod: 8, anemone: 4, whip: 25, algae: 4.500, tuft: 6, grass: 9 };
const BONE = [[1.10, 1.08, 1.05], [1.0, .97, .93], [1.06, 1.0, .97], [.88, .85, .80]], DEAD = [.50, .44, .56], FRESH = [1, 1, 1.04], pick_ = a => a[R() * a.length | 0];      // old seaweed is very dark, almost purple
const LOW = new Set(['boulder', 'grooved', 'symbrain']);      // brain corals are low domes
let props = [], R = Math.random;
const prop = (n, x, y, s = 1, q) => {
  if (OTHER[n]) { const [r, h] = OTHER[n]; props.push({ n, x, y, r: r * s, h: h * s, w: .45 + R() * .55, from: { scrap: 'loose', dead: R() < .55 ? 'weed' : 'loose' }[n] || n, ci: R(), rot: R() * TAU, c: n === 'dead' || n === 'scrap' && R() < .6 ? DEAD.map(c => c * (.8 + R() * .5)) : n === 'rubble' ? BONE[R() * 4 | 0] : FRESH, k: n === 'weed' || n === 'dead' ? 3 : n === 'starfish' ? 7 : 0, ph: R() * 9 }); const p = props[props.length - 1]; p.quiet = n === 'rubble' ? .62 : n === 'scrap' ? .74 : 0; p.slim = p.from === 'weed' ? .5 : 1; return p; }
  const mi = R() * shapes[n].length | 0, m = shapes[n][mi], tint = LOOK[n][R() * LOOK[n].length | 0], v = .66 + R() * .46, tall_ = R() < .5 ? .72 + R() * .28 : 1 + R() * .5, tall = LOW.has(n) ? .66 + tall_ * .22 : tall_; if (n === 'barrel') s *= R() < .15 ? .9 : .36 + R() * .30; if (n === 'vase') s *= .48 + R() * .30; if (n === 'tubes') s *= .66 + R() * .28; s *= CMS * COLONY * (SMALL[n] || 1); if (m.h * s > 92) s = 92 / m.h;
  const p = { n, own: q ? q.id : null, mi, s, x, y, r: m.r * s, tall: Math.min(tall, 92 / (m.h * s)), h: m.h * s * Math.min(tall, 92 / (m.h * s)), rot: BEND[n] > 5 ? .6 + (R() - .5) * .9 : R() * TAU, flip: R() < .5 ? -1 : 1, tint: tint.map(c => c * v), tip: TIP[n] || [0, 0, 0], bend: BEND[n] || 0, stand: n === 'fan' ? .60 + R() * .14 : 0, ph: R() * 9, old: LAYER[n] < 7 ? R() : 0 }; if (p.stand) { p.tall = Math.min(.9 + R() * .2, 68 / (m.h * s)); p.h = m.h * s * p.tall * 1.3; } props.push(p); return p; };   // stand: a sea fan stands up on its foot
function* growReef(q) {
  // Reefs that touch each other do not know the corals of the other one. So each reef has its own ground: a place belongs to the reef that it is nearest to (in sizes of that reef), and a coral stays away from the line between them
  const others = reefsBy(q.x, q.y, 1750).filter(o => o.id !== q.id && Math.hypot(o.x - q.x, o.y - q.y) < (o.r + q.r) * 2.2), mine_ = (x, y, rad) => { const d = Math.hypot(x - q.x, y - q.y) / q.r; for (const o of others) if (Math.hypot(x - o.x, y - o.y) / o.r - d < rad * .5 * (1 / o.r + 1 / q.r)) return false; return true; };
  // Only small corals stand on the overhangs of the tall rock (rad > 20 ...).
  // Corals stand on the rock, whatever its shape: first a few large ones, then medium and small ones in the places between them. Some types grow in groups.
  const at = [], place = (lo, hi, rad, beside) => { let best = null, bd = -1e9; for (let t = 0, ok = 0; t < 120 && ok < 9; t++) { const a = R() * TAU, d = beside ? beside.r + rad * (.8 + R() * .8) : Math.sqrt(R()) * q.r * 2, x = (beside || q).x + Math.cos(a) * d, y = (beside || q).y + Math.sin(a) * d, L = layAt(x, y), m = Math.max(floorAt(x, y)[2], L[0], L[1]); if (m < lo || m > hi || !mine_(x, y, rad)) continue; if (lo >= .7 && (L[1] > .12 && L[1] < .84 || L[1] <= .12 && L[0] > .12 && L[0] < .84)) continue; if (lo >= .7 && t < 80 && solid(x + 44, y) + solid(x - 44, y) + solid(x, y + 44) + solid(x, y - 44) < 3.05) continue; if (rad > 20 && t < 100) { const k = tierOf(L); if ([[60, 0], [-60, 0], [0, 60], [0, -60]].some(([a, b]) => tierOf(layAt(x + a, y + b)) !== k)) continue; } ok++; let g = 60; for (const o of at) g = Math.min(g, Math.hypot(near(o.x, x), near(o.y, y)) - (o.r + rad) * .80); g += R() * 14; if (g > bd) { bd = g; best = [x, y]; } } return bd > -4 ? best : null; };
  const grow = (n, lo, s, by) => { const o = place(lo, 1, Math.max(...shapes[n].map(m => m.r)) * CMS * COLONY * (SMALL[n] || 1) * s * .85, by); if (!o) return null; const p = prop(n, o[0], o[1], s, q); at.push(p); return p; }, area = q.r * q.r / 52900;
  const main = pick(R, [['elkhorn', 3], ['staghorn', 2], ['lobedstar', 2], ['boulder', 2]]);   // each reef has its own main coral
  for (let i = 0; i < 2 + 3 * area; i++) grow(R() < .45 ? main : pick(R, [['elkhorn', 3], ['boulder', 3], ['lobedstar', 3], ['mountstar', 3], ['staghorn', 2], ['barrel', .8]]), .92, .72 + R() * .42);
  yield; for (let i = 0; i < 7 + 10 * area; i++) { yield; const n = pick(R, [['grooved', 4], ['greatstar', 4], ['finger', 3], ['lettuce', 3], ['pillar', 1], ['tubes', 1.6], ['plume', 5], ['rod', 3], ['fan', 6], ['flower', 2]]), p = grow(n, .80, .7 + R() * .5); if (p && (n === 'fan' || n === 'plume') && R() < .6) grow(n, .74, .6 + R() * .4, p); }
  // Groups of tall brown sea whips on the tall reefs. They bend far in the swell. And on many reefs, patches of small brown seaweed
  if (q.tall > 1) for (let i = 0, n = q.tall > 2 ? 5 + 4 * area : 2 + 2 * area; i < n; i++) { yield; let p = null; for (let k = 2 + R() * 3 | 0; k--;) p = grow('whip', .72, .66 + R() * .55, p) || p; }
  if (R() < .62) for (let i = 0; i < 4 + 6 * area; i++) { yield; let p = null; for (let k = 2 + R() * 5 | 0; k--;) p = grow('algae', .45, (.55 + R() ** 2 * .85), p) || p; }
  yield; for (let i = 0; i < 24 + 38 * area; i++) { if (i % 3 === 0) yield; grow(pick(R, [['symbrain', 5], ['starlet', 5], ['mustard', 5], ['knobby', 4], ['fireblade', 2], ['flower', 2], ['vase', .7], ['anemone', 2], ['greatstar', 1], ['finger', 1]]), .70, .42 + R() ** 1.6 * .85); }
  // Corals with branches must not come out of a round coral. Each one that does moves to the nearest free place on the same layer of rock. When there is no place, it gets smaller, and a small one that still has no place goes away
  yield; { const REACH = { elkhorn: .92, staghorn: .92, finger: .85, lettuce: .85, fireblade: .85, tubes: .8, anemone: .8, plume: .6, rod: .7, whip: .5 }, gap = (p, x, y, k) => { let g = 1e9; for (const o of at) if (o !== p) { const d = Math.hypot(near(o.x, x), near(o.y, y)), hard = !SPREAD.has(o.n) && !REACH[o.n], own = hard ? REACH[p.n] : .62; g = Math.min(g, d - o.r * (hard ? .92 : .62) - p.r * k * own); } return g; };
    let work = 0; for (const p of at.slice()) { if (!REACH[p.n]) continue; const was = gap(p, p.x, p.y, 1); let bad = false; for (const o of at) if (o !== p && !SPREAD.has(o.n) && !REACH[o.n] && Math.hypot(near(o.x, p.x), near(o.y, p.y)) < o.r * .92 + p.r * REACH[p.n]) bad = true; if (!bad) continue; if (++work % 4 === 0) yield;
      const T = tierOf(layAt(p.x, p.y)), low = p.n === 'whip' ? .72 : .74; let done = false; for (const k of [1, .82, .66, .52]) { for (let ring = 0; ring < 9 && !done; ring++) for (let i = 0; i < (ring ? 14 : 1) && !done; i++) { const a = i / 14 * TAU + ring * .7, d = ring * 13, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (gap(p, x, y, k) < Math.min(0, was)  || gap(p, x, y, k) < -2) continue; const L = layAt(x, y); if (Math.max(floorAt(x, y)[2], L[0], L[1]) < low || tierOf(L) !== T || !mine_(x, y, p.r * k * .7)) continue; p.x = x; p.y = y; p.s *= k; p.r *= k; p.h *= k; done = true; } if (done) break; }
      if (!done) { at.splice(at.indexOf(p), 1); props.splice(props.indexOf(p), 1); } } }
  for (let i = 0; i < 5; i++) { const o = place(...(R() < .6 ? [.7, 1] : [.10, .28]), 20); if (o) at.push(prop('urchin', o[0], o[1], .75 + R() * .4, q)); }
  yield;
  // Small bits of reef and broken pieces on the sand round the rock. More of them lie on the side where the current brings sand (heap() in FS_FLOOR).
  for (let i = 0, made = 0, most = 16 + 26 * area; i < 260 && made < most; i++) { if (i % 30 === 29) yield; const a = R() * TAU, d = q.r * (.7 + R() * 1.2), x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d, b = floorAt(x, y)[2]; if (b < .02 || b > .38) continue;
    const gx = floorAt(x + 24, y)[2] - floorAt(x - 24, y)[2], gy = floorAt(x, y + 24)[2] - floorAt(x, y - 24)[2], met = (gx * .28 + gy * .96) / (Math.hypot(gx, gy) || 1) > .3; if (!met && R() < .5) continue; made++;
    for (let k = met ? 2 + R() * 4 | 0 : 1 + R() * 2 | 0; k--;) { const w = R(), px = x + (R() - .5) * 30, py = y + (R() - .5) * 22; prop(w < .72 ? 'rubble' : w < .90 ? 'scrap' : 'dead', px, py, w < .72 ? .22 + R() ** 2 * .75 : w < .90 ? .34 + R() * .4 : .25 + R() * .3); }
    if (R() < .30) at.push(prop(pick(R, [['starlet', 4], ['mustard', 3], ['symbrain', 3], ['knobby', 3], ['flower', 1], ['finger', 1]]), x, y, .38 + R() * .34, q)); }
  // Below the overhangs and in the channels there is a lower level: small corals on the sand. You see them through the holes and past the edges, and they move less than the rock above them.
  { const under = []; for (let t = 0, most = 12 + 34 * area; t < 420 && under.length < most; t++) { if (t % 30 === 29) yield; const a = R() * TAU, d = Math.sqrt(R()) * q.r * 2, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d, m = floorAt(x, y)[2], L = layAt(x, y), up = L[1] > .3 && L[0] > .85 && t % 2; if (L[1] < .25 && (L[0] < .25 || L[0] > .97 && t % 3) || m > .25 && m < .72 && !up) continue;
    const n = pick(R, [['tubes', 2], ['finger', 3], ['mustard', 3], ['flower', 2], ['plume', 2], ['fan', 2], ['anemone', 2], ['greatstar', 2], ['symbrain', 2], ['lettuce', 2]]), s = .42 + R() * .36, r = Math.max(...shapes[n].map(m => m.r)) * CMS * COLONY * (SMALL[n] || 1) * s;
    if (!mine_(x, y, r) || under.some(o => Math.hypot(near(o.x, x), near(o.y, y)) < (o.r + r) * .8)) continue; const p = prop(n, x, y, s, q), k = Math.min(1, 13 / p.h); p.low = 1; p.tier = up ? 1 : 0; if (k < 1) { p.tall *= k; p.h *= k; } under.push(p); } }
  yield; const ga = R() * TAU;                           // a bed of sargassum on one side, past a ring of clean sand
  for (let i = 0; i < 26; i++) { const a = ga + (R() + R() - 1) * 1.3, d = q.r * 1.5 + 30 + R() * 190, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d; if (floorAt(x, y)[2] < .03) { if (R() < .7) prop('sarg', x, y, .6 + R() * .5); else prop('weed', x, y, .5 + R() * .7); } }

}
const dip = (x, y) => { const m = floorAt(x, y), k = TAU / W, l = Math.hypot(...K), ph = (K[0] * x + K[1] * y) * k + m[1], d = Math.atan2(Math.sin(Math.PI - ph), Math.cos(Math.PI - ph)) * .8 / (k * l); return [x + K[0] / l * d, y + K[1] / l * d]; };
const inside = (p, i, j) => Math.floor(p.x / SIZE) === i && Math.floor(p.y / SIZE) === j;
// One whole piece of the sea. It stops for a moment many times (yield), so that the program can also make it in small parts between two pictures.
function* piece(ci, cj, bare) {      // bare: without the rock mesh, which comes later (stones)
  const x0 = ci * SIZE, y0 = cj * SIZE; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) yield* makeTile(ci + a, cj + b);
  const mine = makeTile(ci, cj).next().value, rs = reefsOf(ci, cj).filter(q => inside(q, ci, cj)), bs = barsOf(ci, cj).filter(q => inside(q, ci, cj)), all = [], C = cellRng(ci, cj, 3), rx = () => x0 + R() * SIZE, ry = () => y0 + R() * SIZE, area = (SIZE / W) ** 2, times = n => { n *= area; return Math.floor(n) + (R() < n % 1 ? 1 : 0); };      // times: n is the number for 6400 x 6400 units
  const weeds = weedy(x0 + SIZE / 2, y0 + SIZE / 2); props = [];
  for (const q of rs) { R = rngFrom(q.s); yield* growReef(q); } R = C;
  for (let i = times(60 + 130 * weeds); i--;) prop(R() < .6 ? 'sarg' : 'loose', rx(), ry(), .55 + R() * .6);
  for (let i = times(2); i--;) prop('starfish', rx(), ry(), .7 + R() * .6);
  yield;
  // Small tufts of wispy brown seaweed that grow in the wavy sand, often two or three together
  for (let i = times(900); i--;) { const x = rx(), y = ry(), m = floorAt(x, y); if (i % 8 === 7) yield; if (m[2] > .02 || m[0] < .28 || R() > .25 + step(.40, .62, vnoise(x / 700, y / 700, 0, seed + 126))) continue; for (let k = 1 + R() ** 2 * 4 | 0; k--;) prop('tuft', x + (R() - .5) * 50, y + (R() - .5) * 50, .85 + R() ** 1.6 * .95); }
  // Beds of seagrass with brown seaweed in them. They end at a small drop in the sand
  // Most of a bed is a thin carpet: wide mats of small sprouts. On it stand single plants, close together only at the edge
  if (barsOf(ci, cj).some(q => q.n % 100 <= 60)) { const n = 38, w = SIZE / n, N = 12, w2 = SIZE / N;
    for (let j = 0; j < N; j++) { yield; for (let i = 0; i < N; i++) { const x = x0 + (i + R()) * w2, y = y0 + (j + R()) * w2, b = barNear(x, y), k = bedOf(b, x, y); if (R() > k * 1.15 || !b || b.d < 24 || floorAt(x, y)[2] > .02) continue; const p = prop('grass', x, y, .8 + R() * .35); p.mat = 1; p.bed = 1; p.tall = .8 + R() * .4; p.r = 44 * p.s; p.h = 6; p.bend *= .5; } }
    for (let j = 0; j < n; j++) { yield; for (let i = 0; i < n; i++) { const x = x0 + (i + R()) * w, y = y0 + (j + R()) * w, b = barNear(x, y), k = bedOf(b, x, y), edge = b ? 1 - step(20, 75, b.d) : 0; if (R() > k * lerp(.17, 1, edge) || floorAt(x, y)[2] > .02) continue;
    for (let t = edge > .4 && R() < .75 ? 2 : 1; t--;) { const p = R() < .28 ? prop('algae', x + t * 9, y + t * 7, .7 + R() * .5) : prop('grass', x + t * 9, y + t * 7, .72 + R() * .42 + edge * .18); p.bed = 1; } } } }
  // Between the larger reefs: broken, bleached and olive balls and branches of old coral, half in the sand, with small pieces round them
  // Most are small pieces that lie close together. Only a few are larger. The finest pieces are part of the ground: rubble() in FS_FLOOR
  { const near_ = reefsOf(ci, cj); if (near_.filter(q => q.r >= 150).length > 1) for (let i = 0; i < 190; i++) { if (i % 6 === 5) yield; const X = rx(), Y = ry(), k = between(X, Y, near_); if (R() > k * (.25 + step(.40, .60, vnoise(X / 120, Y / 120, 0, seed + 127)))) continue;
    for (let t = 1 + R() * 1.7 | 0; t--;) { const x = X + (R() - .5) * 62, y = Y + (R() - .5) * 62; if (floorAt(x, y)[2] > .04) continue; const ball = R() < .22, n = ball ? pick(R, [['starlet', 4], ['mustard', 2], ['symbrain', 4]]) : R() < .15 ? 'antler' : R() < .55 ? 'tuft' : 'algae', v = .92 + R() * .16, p = prop(n, x, y, ball ? .20 + R() ** 2 * .24 : n === 'antler' ? .24 + R() ** 1.8 * .36 : .40 + R() ** 1.6 * .55); if (n === 'tuft' || n === 'algae') { p.tint = p.tint.map((c, i) => c * [.95, 1.25, 1][i]); continue; }
      p.tint = (n === 'antler' ? [.98, .96, .70] : R() < .7 ? [1.30, 1.20, .74] : [1.12, 1.11, .72]).map(c => c * v); p.tip = p.tint.map(c => c * .8); p.old = 1.05 + R() * .40;      /* yellow and olive from algae. Only the pieces that you can pick up are white */ if (ball) { p.h *= .62; p.tall *= .62; } } } }
  yield;
  // Fields of sargassum on the open sand: long, uneven patches, thick in the middle, with old dark pieces at the edges
  for (let i = times(4 + 34 * weeds); i--;) {
    const x = rx(), y = ry(), r = 170 + R() * 150, a = R() * TAU, long = 1.2 + R() * .8, ph = R() * 9; if (reefsBy(x, y, 1100).some(q => Math.hypot(q.x - x, q.y - y) < q.r * 1.6 + r + 90)) continue; const first = props.length;
    for (let k = 0, n = r * .2; k < n; k++) { const t = R() * TAU, d = Math.sqrt(R()) * r * (.75 + .3 * Math.sin(t * 2 + ph) + .2 * Math.sin(t * 3 + ph * 2)), u = Math.cos(t) * d * long, v = Math.sin(t) * d / long * 1.3, px = x + u * Math.cos(a) - v * Math.sin(a), py = y + u * Math.sin(a) + v * Math.cos(a), s = (.60 + R() * .70) * (1.15 - d / r * .4); if (floorAt(px, py)[2] < .02) { if (R() < .7) prop('sarg', px, py, s * 1.05); else prop('weed', px, py, s); } }
    for (const p of props.slice(first)) p.rot = a + (R() - .5) * .8 + (R() < .5 ? Math.PI : 0);   // the mats lie along the field
    for (let k = 0; k < 9; k++) { const t = R() * TAU, d = r * (.8 + R() * .7), px = x + Math.cos(t) * d * long, py = y + Math.sin(t) * d; if (floorAt(px, py)[2] < .02) prop('dead', px, py, .4 + R() * .6); }
    yield;
  }
  // Behind a hard bank of sand the water is quiet, so seaweed and broken coral collect there
  for (const q of bs) for (let i = 0, made = 0; i < 1500 && made < 17; i++) {
    if (i % 40 === 39) yield; R = C; const s0 = (R() * 2 - 1) * q.L * .7, c0 = barAt(q, s0) - 10 - R() * 100, x = q.x - q.ny * s0 + q.nx * c0, y = q.y + q.nx * s0 + q.ny * c0, m = floorAt(x, y); if (m[2] > .02) continue;
    const { k: hard, d, nx, ny, foot } = bankAt(x, y); if (hard < .35 || d > foot + 6 || d < foot - 26) continue; made++;
    const line = Math.atan2(nx, -ny); for (let k = 2 + R() * 4 | 0; k--;) { const a = (R() + R() - 1) * 46, b = (R() - .5) * 9, px = x + Math.cos(line) * a + nx * b, py = y + Math.sin(line) * a + ny * b, w = R(), p = prop(w < .56 ? 'rubble' : w < .84 ? 'scrap' : 'dead', px, py, w < .56 ? .24 + R() ** 3 * .62 : w < .84 ? .42 + R() * .5 : .3 + R() * .35); p.rot = line + (R() - .5) * 1.4; if (w >= .84) p.held = 1; }
  }
  yield;
  // Small things in the wavy sand. The water rolls them into the dips between the ridges, often some together
  for (let i = times(640); i--;) { let x = rx(), y = ry(); const m = floorAt(x, y); if (m[2] > .02 || m[0] < .4 && R() < .82) continue;
    if (m[0] > .4 && R() < .75) [x, y] = dip(x, y);
    for (let k = 2 + R() ** 2 * 9 | 0; k--;) { const a = R() * TAU, d = Math.sqrt(R()) * 34; prop('rubble', x + Math.cos(a) * d * 1.4, y + Math.sin(a) * d * .7, .20 + R() ** 3 * .62); }
    if (R() < .22) prop('scrap', x + R() * 30, y + R() * 30, .34 + R() * .42); }
  for (let i = times(46); i--;) { const x = rx(), y = ry(); if (floorAt(x, y)[2] < .02) { prop('dead', x, y, .35 + R() * .7); if (R() < .5) prop('dead', x + 40 * R(), y + 40 * R(), .3 + R() * .3); } }
  yield; props = props.filter(p => p.mi != null || solid(p.x, p.y) < .10 || layAt(p.x, p.y).every((v, i) => i > 1 || v < .06)).filter(p => p.mi != null || floorAt(p.x, p.y)[2] < .5);      // no loose things on the sand below a plate
  for (const [i, p] of props.entries()) { if (i % 60 === 59) yield; const L = layAt(p.x, p.y), h = ROCK * .9; if (p.tier == null) p.tier = p.mi == null ? 0 : tierOf(L); if (p.mi != null) { const from = p.low ? p.tier ? h * L[2] + 3 : UNIT + 3 : 200; p.b = Math.max(0, Math.min(standAt(p.x, p.y, from), ...[0, 1, 2].map(i => standAt(p.x + Math.cos(i * 2.1) * p.r * .3, p.y + Math.sin(i * 2.1) * p.r * .3, from) + 5)) - 1.2); if (p.r > 13 && !p.low) { const wide = p.r * shapes[p.n][p.mi].k; let up = 0; for (let i = 0, n = p.r > 20 ? 26 : 11; i < n; i++) up = Math.max(up, standAt(p.x + Math.cos(i * 2.4) * wide * .7 * Math.sqrt((i + .5) / n), p.y + Math.sin(i * 2.4) * wide * .7 * Math.sqrt((i + .5) / n), from) - p.b - p.h * (.9 - .4 * i / n) - 2); if (up > p.h * (LOW.has(p.n) ? 1.15 : .4) + 4) p.b = -99; else p.b += up; } if (p.b < 0) continue; } else p.b = 0; p.sand = p.b < 2;
    if (p.bed) p.b += Math.max(0, bankAt(p.x, p.y).h);
    if (p.mi != null) { if (p.b + p.h > 138) { const k = (138 - p.b) / p.h; p.tall *= k; p.h *= k; } }
    else p.b += bankAt(p.x, p.y).h; }   // height of the rock that it stands on
  props = props.filter(p => p.b >= 0);           // a rock would come through these corals
  // A coral below a ledge that you can never see: leave it out. We look up from its top, straight and to eight sides, as far as the edge of the screen can be
  { let i = 0; const keep = []; for (const p of props) { if (p.mi != null && p.low && solid(p.x, p.y) > .5) { if (++i % 3 === 0) yield; const z = p.b + p.h, open_ = [[0, 0], ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => [Math.cos(k * .785), Math.sin(k * .785)])].some(([a, b]) => { for (let u = 4; u < 112; u += 12) { const X = p.x + a * (p.r * .7 + u * (u % 24 > 8 ? 1.15 : .9)), Y = p.y + b * (p.r * .7 + u * (u % 24 > 8 ? 1.15 : .9)), c = column(X, Y); if (!c || z + u > c.top + 9) return true; if (field(c, X, Y, z + u) > 0) return false; } return true; }); if (!open_) continue; } keep.push(p); } props = keep; }
  const rock = bare ? null : yield* rockMesh(ci, cj);
  return { ci, cj, rock, bare, map: mine.map, bar: mine.bar, lay: mine.lay, reefs: rs, bars: bs, props };
}
// Only the rock mesh of a piece
function* stones(ci, cj) { return { ci, cj, only: true, rock: yield* rockMesh(ci, cj) }; }
// The first place of a new sea: on ridges, beside a reef, in a field of reefs
function begin() {
  let best = null, top = -1; const o = [0, 0, 0, 0];
  for (let ring = 0; ring < 6 && top < 6.5; ring++) for (const q of reefsBy(0, 0, 2600 + ring * 2600)) { if (Math.max(Math.abs(q.x), Math.abs(q.y)) < ring * 2600 || q.r < 150) continue;
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, d = q.r * 1.5 + 230, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d; let v = q.g; for (let s = 0; s < 9; s++) { const X = x + (s % 3 - 1) * 180, Y = y + ((s / 3 | 0) - 1) * 180; mapAt(X, Y, reefsOf(Math.floor(X / SIZE), Math.floor(Y / SIZE)), o, 0); v += o[0] - o[2]; } if (v > top) { top = v; best = [x, y, a + Math.PI]; } } }
  return best || [0, 0, 0];
}
return { calm, between, bedOf, barNear, piece, stones, rockMesh, standAt, layAt, solid, levels, floorAt, mapAt, reefsBy, barsBy, zone, weedy, begin, reefsOf };
};

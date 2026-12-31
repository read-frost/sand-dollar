// All pictures in the game are drawn here with code. Light always comes from the upper left.
const TAU = Math.PI * 2;

// ---------- random numbers and noise ----------
function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695040)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Smooth noise that repeats every `per` cells (so the sea has no edge).
function vnoise(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y), m = n => ((n % per) + per) % per;
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(m(xi), m(yi), s), b = hash2(m(xi + 1), m(yi), s);
  const c = hash2(m(xi), m(yi + 1), s), d = hash2(m(xi + 1), m(yi + 1), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// ---------- canvas helpers ----------
function mk(w, h = w) { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function centred(s) { const c = mk(s), x = c.getContext('2d'); x.translate(s / 2, s / 2); x.lineCap = x.lineJoin = 'round'; return x; }
function dot(x, px, py, r, fill) { x.fillStyle = fill; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }
function silhouette(src, colour) {
  const c = mk(src.width, src.height), x = c.getContext('2d');
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = colour; x.fillRect(0, 0, c.width, c.height);
  return c;
}
// Light edge on the upper left, dark edge on the lower right. Works for holes and breaks too.
function bevel(x, px, light = 0.6, dark = 0.4) {
  const src = x.canvas, sil = silhouette(src, '#000');
  const edge = (dx, dy, colour, alpha) => {
    const t = mk(src.width, src.height), g = t.getContext('2d');
    g.fillStyle = colour; g.fillRect(0, 0, t.width, t.height);
    g.globalCompositeOperation = 'destination-out';
    g.filter = `blur(${px * 0.45}px)`; g.drawImage(sil, dx, dy); g.filter = 'none';
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = alpha; x.drawImage(t, 0, 0); x.restore();
  };
  edge(px, px, '#fffdf2', light); edge(-px, -px, '#2b2440', dark);
}
function domeLight(x, R, light = 0.35, dark = 0.35) {
  x.save(); x.globalCompositeOperation = 'source-atop';
  const g = x.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.05, -R * 0.1, -R * 0.1, R * 1.25);
  g.addColorStop(0, `rgba(255,252,235,${light})`); g.addColorStop(0.45, 'rgba(255,250,230,0)'); g.addColorStop(1, `rgba(38,28,62,${dark})`);
  x.fillStyle = g; x.fillRect(-R * 2, -R * 2, R * 4, R * 4); x.restore();
}
// Puts a darker copy below the shape so that it looks thick.
function thicken(x, dx, dy, colour) {
  const s = silhouette(x.canvas, colour);
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-over';
  for (let i = 1; i <= 4; i++) x.drawImage(s, dx * i / 4, dy * i / 4);
  x.restore();
}

// ---------- finds ----------
const pick = (r, table) => { let n = r() * table.reduce((a, t) => a + t[1], 0); for (const t of table) if ((n -= t[1]) < 0) return t[0]; return table[0][0]; };
const SHELLS = {
  lucine: 'White clam', ark: 'White scallop', branch: 'Bleached branch coral', finger: 'Bleached finger coral', brain: 'Brain coral', star: 'Star coral', rose: 'Rose coral', fan: 'Piece of a sea fan',
  tellin: 'Sunrise tellin', sunset: 'Sunset tellin', sunsets: 'Pair of sunset tellins', coquina: 'Coquina', coquinas: 'Pair of coquinas', scallop: 'Zigzag scallop', cowrie: 'Measled cowrie', olive: 'Lettered olive', moon: 'Shark eye snail'
};
const SPECIES = { six: 'Six-hole sand dollar', five: 'Six-hole sand dollar, wide form' };
const TONES = { white: 'Bone white', brown: 'Brown stain', dots: 'Black dots', crust: 'Crusty white' };
const DAMAGE = { whole: 'whole', chips: 'small chips', chunk: 'missing chunk', half: 'broken in half' };

// One seed makes one find, always the same.
// mm: the size of a sand dollar. Old saved finds do not have it; their size comes from the seed.
// broken: a sand dollar that broke when you dropped it.
function describeFind(seed, shell, mm, broken) {
  const r = rngFrom(seed), f = { seed, shell };
  if (shell === 4) {                            // thin shells that light goes through: one half, or both halves like wings
    const form = f.form = pick(r, [['tellin', 60], ['coquina', 40]]); f.pair = r() < .5; f.hue = pick(r, [[0, 26], [1, 28], [2, 26], [3, 14], [4, 8]]); if (rngFrom(seed ^ 0x5e11)() < .20) f.hue = 5;
    f.kind = (form === 'tellin' ? 'sunset' : form) + (f.pair ? 's' : ''); f.name = SHELLS[f.kind]; f.group = 'shell'; f.mm = Math.round((form === 'coquina' ? 28 : 40) + 34 * r()); f.note = f.mm + '\u00a0mm';
  } else if (shell > 1) {                              // 2: plain white shell, 3: broken piece of bleached coral, 4: thin coloured shell
    f.kind = shell === 2 ? pick(r, [['lucine', 50], ['ark', 50]]) : pick(r, [['branch', 60], ['finger', 40]]);
    if (shell === 3) { const q = rngFrom(seed ^ 0x2c0d); if (q() < .30) f.kind = pick(q, [['brain', 38], ['star', 38], ['rose', 21], ['fan', 3]]); }      // the pretty ones are rare
    f.name = SHELLS[f.kind]; f.group = shell === 2 ? 'white shell' : 'coral'; f.mm = Math.round(20 + 34 * r()); f.note = f.mm + '\u00a0mm';
  } else if (shell) {
    f.kind = pick(r, [['tellin', 28], ['scallop', 26], ['cowrie', 14], ['olive', 18], ['moon', 14]]);
    f.name = SHELLS[f.kind]; f.group = 'shell'; f.mm = Math.round(22 + 45 * r() * r() + 12 * r());
    f.note = f.mm + '\u00a0mm';
  } else {
    f.kind = pick(r, [['six', 60], ['five', 40]]);
    f.tone = pick(r, [['white', 20], ['brown', 32], ['dots', 24], ['crust', 24]]);
    f.damage = pick(r, [['whole', 46], ['chips', 27], ['chunk', 15], ['half', 12]]); if (broken && f.damage !== 'half') f.damage = seed % 3 ? 'half' : 'chunk';
    f.name = SPECIES[f.kind]; f.group = f.tone;
    f.mm = Math.round(24 + 34 * r() + 60 * r() ** 3); if (mm) f.mm = mm;
    f.perfect = f.tone === 'white' && f.damage === 'whole';
    f.note = f.perfect ? `Perfect white, ${f.mm}\u00a0mm` : `${TONES[f.tone]}, ${DAMAGE[f.damage]}, ${f.mm}\u00a0mm`;
  }
  f.r = mm ? 4 + mm * 0.13 : 5.4 + f.mm * 0.12;                       // radius on the sea floor
  if (f.kind === 'brain' || f.kind === 'star') f.r *= .62; else if (f.kind === 'rose') f.r *= .74;      // the round corals are small pieces
  return f;
}

// Chalky grain: many small round bumps, made once and used by every sand dollar.
let GRAIN;
function grain() {
  if (GRAIN) return GRAIN; const S = 256, g = GRAIN = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = 3.4, n = Math.round(S / c), px = x / S * n, py = y / S * n, i = Math.floor(px), j = Math.floor(py), m = v => (v + n) % n; let d = 9;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = m(i + a), v = m(j + b); d = Math.min(d, Math.hypot(i + a + .15 + .7 * hash2(u, v, 3) - px, j + b + .15 + .7 * hash2(u, v, 4) - py)); }
    g[y * S + x] = Math.max(0, 1 - d * 1.5) + (hash2(x, y, 5) - .5) * .35;
  }
  return g;
}
// A sand dollar, point by point. The shape is measured from photos of real ones (R = 1 is the radius).
// These parts are the same for each one, so they are made once: the plates, the seams between them, and the flower with its rows of pores.
let MOLD, CLOUD; const MN = 560, MR = 1.08;
function cloud() { if (CLOUD) return CLOUD; CLOUD = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const x = i & 255, y = i >> 8; CLOUD[i] = vnoise(x / 16, y / 16, 16, 71) * .6 + vnoise(x / 6.4, y / 6.4, 40, 72) * .4; } return CLOUD; }
function mold() {
  if (MOLD) return MOLD; const r = rngFrom(4242), P = new Float32Array(MN * MN * 4), seeds = [];
  for (let k = 0; k < 20; k++) for (let i = 0; i < 9; i++) { const n = i + (k % 2) * .5, d = .125 + n * (.068 + n * .0135), a = (k + .5) * TAU / 20 + (r() - .5) * .06; seeds.push([Math.sin(a) * d, -Math.cos(a) * d, d]); }
  const G = 24, cell = Array.from({ length: G * G }, () => []), at = v => Math.max(0, Math.min(G - 1, ((v + 1.2) / 2.4 * G) | 0));
  for (const s of seeds) for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const u = at(s[0]) + a, v = at(s[1]) + b; if (u >= 0 && v >= 0 && u < G && v < G) cell[v * G + u].push(s); }
  for (let j = 0; j < MN; j++) for (let i = 0; i < MN; i++) {
    const x = (i / (MN - 1) * 2 - 1) * MR, y = (j / (MN - 1) * 2 - 1) * MR, q = Math.hypot(x, y), o = (j * MN + i) * 4; if (q > 1.06) continue;
    let d1 = 9, d2 = 9; for (const s of cell[at(y) * G + at(x)]) { const d = Math.hypot(s[0] - x, s[1] - y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    const seam = 1 - soft(0, .013, d2 - d1), dome = Math.sqrt(soft(0, .07 + .22 * q, d2 - d1)), out = soft(.10, .34, q);
    // Flower: five petals. In each: a smooth, round middle strip, a row of pores, a band of fine lines, and a second row of pores.
    let a = Math.atan2(x, -y), k = Math.round(a / (TAU / 5)); a -= k * TAU / 5; k = (k + 5) % 5; const len = .335 * (k === 2 || k === 3 ? 1.06 : 1), t = (q * Math.cos(a) - .095) / len, s = q * Math.sin(a);
    let zp = 0, band = 0, pore = 0, inside = 0;
    if (t > -.06 && t < 1.05) {
      const w = .076 * Math.sin(Math.PI * (.10 + .76 * Math.min(1, Math.max(0, t)))) ** .75 * soft(-.06, .05, t) * (1 - soft(.97, 1.05, t)), v = Math.abs(s) / Math.max(.004, w); inside = 1 - soft(.94, 1.12, v);
      const strip = 1 - soft(.28, .40, v), inb = soft(.36, .46, v) * (1 - soft(.93, 1.04, v)), lines = .5 + .5 * Math.cos((q - Math.abs(s) * .55) * TAU / .0165);
      zp = strip * (1 - (v / .4) ** 2) * .62 - inb * (.34 + .13 * lines) + inside * .30; band = inb * (.62 + .38 * lines);
      const dots = soft(.25, .9, .5 + .5 * Math.cos(q * TAU / .0165)); pore = (Math.exp(-(((v - .37) / .055) ** 2)) + .8 * Math.exp(-(((v - .97) / .06) ** 2))) * dots * soft(0, .06, t) * (1 - soft(.95, 1.02, t));
    }
    // Middle: a small smooth star with four pores beside it
    if (q < .10) { zp += .5 * (1 - soft(.02, .09, q)); for (let i = 0; i < 4; i++) { const b = (i + 1.5) * TAU / 5 + Math.PI; const d = Math.hypot(x - Math.sin(b) * .078, y + Math.cos(b) * .078); pore = Math.max(pore, 1.6 * (1 - soft(.006, .016, d))); } }
    P[o] = dome * out * (1 - inside); P[o + 1] = seam * out * (1 - inside); P[o + 2] = zp; P[o + 3] = pore + band * .30;
  }
  return MOLD = P;
}
// K: 1 for the sea floor, 2 for a large picture.
function drawDollar(f, K = 1) {
  const r = rngFrom(f.seed ^ 0x51ab), S = 256 * K, R = 98 * K, turn = r() * TAU, w1 = r() * 9, w2 = r() * 9, six = f.kind === 'six', P = mold(), g = grain(), fog = cloud(), go = f.seed & 65535, ns = f.seed % 9999, T = 720;
  const base = { white: [252, 249, 243], brown: [226, 207, 177], dots: [237, 231, 218], crust: [229, 224, 212] }[f.tone];
  // Stains, dots and crust are painted: A is colour, H is height
  const sheet = () => { const c = mk(S), x = c.getContext('2d', { willReadFrequently: true }); x.translate(S / 2, S / 2); x.scale(K, K); x.lineCap = x.lineJoin = 'round'; x.rotate(turn); return x; }, A = sheet(), crusty = f.tone === 'crust', H = crusty ? sheet() : null, Q = 98;
  const blots = (n, col, al, spread) => { for (let i = 0; i < n; i++) { const a = w1 + (r() - .5) * spread, d = Q * (.25 + .75 * r()), q = Q * (.12 + .42 * r()), cx = Math.cos(a) * d, cy = Math.sin(a) * d, g = A.createRadialGradient(cx, cy, 0, cx, cy, q); g.addColorStop(0, `rgba(${col},${al})`); g.addColorStop(.55, `rgba(${col},${al * .6})`); g.addColorStop(1, `rgba(${col},0)`); A.fillStyle = g; A.fillRect(-140, -140, 280, 280); } };
  if (f.tone === 'white') blots(2, '196,178,142', .09, 6);
  if (f.tone === 'brown') { blots(9, '139,94,50', .24, 3); blots(5, '104,66,34', .2, 2); }
  if (f.tone === 'dots') { blots(4, '120,112,98', .13, 6);
    for (let c = 0; c < 6; c++) { const a = r() * TAU, d = Q * Math.sqrt(r()) * .9, sp = Q * (.1 + .3 * r()); for (let i = 0, n = 8 + r() * 22; i < n; i++) { const px = Math.cos(a) * d + (r() + r() - 1) * sp, py = Math.sin(a) * d + (r() + r() - 1) * sp, q = .4 + r() ** 3 * 2.4; dot(A, px, py, q + .8, 'rgba(66,58,50,.20)'); dot(A, px, py, q, `rgba(34,30,32,${.55 + r() * .35})`); if (r() < .5) dot(A, px + q, py + q * .5, q * .6, 'rgba(40,34,34,.6)'); } } }
  if (crusty) { blots(5, '150,140,120', .16, 6);
    for (let c = 0; c < 11; c++) { const a = r() * TAU, d = Q * Math.sqrt(r()) * .95, cx = Math.cos(a) * d, cy = Math.sin(a) * d, sp = Q * (.07 + .2 * r()); for (let i = 0; i < 80; i++) { const px = cx + (r() + r() - 1) * sp * 1.5, py = cy + (r() + r() - 1) * sp, q = .7 + r() * r() * 3.4; dot(H, px, py, q, 'rgba(255,255,255,.30)'); dot(A, px, py, q + .4, r() < .75 ? 'rgba(255,253,246,.42)' : 'rgba(186,172,148,.36)'); } }
    for (let i = 0; i < 4; i++) { let a = r() * TAU, px = (r() - .5) * Q * 1.3, py = (r() - .5) * Q * 1.3; const p = [[px, py]]; for (let k = 0; k < 18; k++) { a += (r() - .5) * 1.3; px += Math.cos(a) * 3; py += Math.sin(a) * 3; p.push([px, py]); } for (const [x, c, w] of [[H, 'rgba(255,255,255,.45)', 3.8], [H, 'rgba(255,255,255,.5)', 1.8], [A, 'rgba(255,253,246,.75)', 3.2]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); p.forEach(q => x.lineTo(q[0], q[1])); x.stroke(); } } }
  const al = A.getImageData(0, 0, S, S).data, hi = H && H.getImageData(0, 0, S, S).data;

  // Outline: a very soft pentagon, with its corners at the holes and almost straight sides between them, and small dents beside the holes. a = 0 is the front petal.
  // The sides are fully straight at pent = .042.
  const edge = new Float32Array(T + 1), na = .003 + r() * .009, line = new Float32Array(T + 1).fill(9), slope = new Float32Array(T + 1), room = [], oval = .985 + r() * .03, pent = .018 + r() * .008, lean = (r() - .5) * .3;
  for (let i = 0; i <= T; i++) { const a = i / T * TAU; let n = 0; for (let k = 0; k < 5; k++) { const q = Math.atan2(Math.sin(a - k * TAU / 5), Math.cos(a - k * TAU / 5)); n += Math.exp(-((q / .07) ** 2)); } const five = Math.cos(5 * a); edge[i] = (six ? .955 : .935 + .028 * Math.sin(a) ** 2) * (1 + pent * (five + .10 * (five * five - .5)) - .022 * Math.cos(a - lean) * Math.abs(Math.cos(a))) * (oval + (1 - oval) * 2 * Math.sin(a) ** 2) * (1 + .007 * Math.sin(a * 2 + w1) + .005 * Math.sin(a * 7 + w2) + .003 * Math.sin(a * 23 + w1) - na * n - (six ? .022 : .035) * Math.max(0, -Math.cos(a)) ** 6); }
  // Holes: five outer ones, one at each petal (the wide form has a small dent at the front), and one inner one
  const slots = six ? [] : [[0, .618, .19, .031]]; for (let k = six ? 0 : 1; k < 5; k++) slots.push([k * TAU / 5, (six ? .583 : .61) + r() * .02, (six ? .20 : .17) + r() * .035, (six ? .026 : .029) + r() * .006]); slots.push([Math.PI, six ? .36 : .33, (six ? .17 : .24) + r() * .03, .030 + r() * .006]);
  for (const s of slots) { const b = s[0] + (r() - .5) * .05; s.x = Math.sin(s[0]) * s[1]; s.y = -Math.cos(s[0]) * s[1]; s.ux = Math.sin(b); s.uy = -Math.cos(b); s.bend = (r() - .5) * .008; s.far = (s[2] * .5 + .21) ** 2; s.fat = .20 + r() * .12; }

  // Breaks. The top wall breaks first; the lower wall sticks out a little farther, so you see the rooms and the pillars between them.
  let half = null; const rough = (n, amp) => { const o = new Float32Array(n + 1); let v = 0; for (let i = 0; i <= n; i++) o[i] = v = v * .72 + (r() - .5) * amp; return o; }, read = (t, v) => { v = Math.max(0, Math.min(.9999, v)) * (t.length - 1); const i = v | 0; return t[i] + (t[i + 1] - t[i]) * (v - i); };
  const bite = (a0, depth, wide) => { const w = rough(Math.max(6, wide * 26 | 0), .03 + depth * .13); for (let i = 0; i <= T; i++) { const a = i / T * TAU, q = Math.atan2(Math.sin(a - a0), Math.cos(a - a0)) / wide; if (Math.abs(q) < 1.15) line[i] = Math.min(line[i], edge[i] + .012 - (depth + .012) * (1 - Math.min(1, Math.abs(q)) ** 2.4) + read(w, q / 2.3 + .5) + (Math.abs(q) > 1 ? (Math.abs(q) - 1) * 3 : 0)); } };
  let ledge = 1; if (f.damage === 'chips') { ledge = .55; for (let i = 0, n = 1 + r() * 3; i < n; i++) bite(r() * TAU, .05 + r() * .12, .07 + r() * .12); }
  if (f.damage === 'chunk') { bite(r() * TAU, .42 + r() * .28, .42 + r() * .3); if (r() < .5) bite(r() * TAU, .08, .1); }
  if (f.damage === 'half') { const a = r() * TAU; half = { x: Math.cos(a), y: Math.sin(a), off: (r() - .35) * .2, w: rough(38, .052) }; }
  for (let i = 0; i <= T; i++) { const p = line[(i + T - 2) % T], q = line[(i + 2) % T]; slope[i] = p < 5 && q < 5 ? Math.min(2.5, Math.abs(q - p) / (4 / T * TAU)) : 0; }
  const arc = new Float32Array(T + 1); for (let i = 0; i < T; i++) arc[i + 1] = arc[i] + (line[i] < 5 && line[i + 1] < 5 ? Math.hypot(line[i] * TAU / T, line[i + 1] - line[i]) : 0);
  const wide = rough(40, .9), rooms = Array.from({ length: 64 }, () => r()), crack = r() < .16 ? { a: r() * TAU, w: rough(12, .05), d: .3 + r() * .35 } : null;

  const Z = new Float32Array(S * S), C = new Uint8ClampedArray(S * S * 4), c0 = Math.cos(turn), s0 = Math.sin(turn), dirt = six ? .5 : .8, grey = f.tone === 'white' && f.seed % 4 === 0 ? .16 : f.tone === 'dots' ? .14 : .03, puff = .55 + r() * .6, gz = { white: .10, brown: .17, dots: .15, crust: .38 }[f.tone] * K, bend1 = .012 * Math.sin(w1), bend2 = .012 * Math.cos(w2);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const X = (i + .5 - S / 2) / R, Y = (j + .5 - S / 2) / R, x = X * c0 + Y * s0, y = Y * c0 - X * s0, q2 = X * X + Y * Y, o = j * S + i, p = o * 4; if (q2 > 1.06) continue; const q = Math.sqrt(q2); let a = Math.atan2(x, -y); if (a < 0) a += TAU; const at = a / TAU * T, ai = Math.min(T - 1, at | 0), af = at - ai, er = edge[ai] + (edge[ai + 1] - edge[ai]) * af - q; if (er < -.012) continue;
    // Where is the break? D > 0: the top wall is gone here
    let D = -9, c = 0; if (line[ai] < 5) { const L = line[ai + 1] < 5 ? line[ai] + (line[ai + 1] - line[ai]) * af : line[ai]; D = (q - L) / Math.sqrt(1 + (slope[ai] / Math.max(.2, q)) ** 2); c = arc[ai] + (arc[ai + 1] - arc[ai]) * af; }
    if (half) { const u = x * half.x + y * half.y, v = y * half.x - x * half.y, e = u - half.off - read(half.w, v / 2.2 + .5); if (e > D) { D = e; c = v + 3; } }
    const full = soft(-.05, .72, er), W = ledge * (.040 + .028 * Math.min(1, Math.abs(read(wide, c / 5 % 1)))) * (.07 + .93 * full), aa = v => Math.max(0, Math.min(1, v * R * 1.3 + .5));
    let cover = aa(er); if (D > 0) cover *= aa(W - D); if (cover <= 0) continue;
    const nz = fog[((i / K | 0) + ns & 255) + ((j / K | 0) + (ns >> 4) & 255) * 256]; let R_ = base[0], G_ = base[1], B_ = base[2], z = 0, shade = 1;
    const t = al[p + 3] / 255; R_ += (al[p] - R_) * t; G_ += (al[p + 1] - G_) * t; B_ += (al[p + 2] - B_) * t; const tan = 1 - nz; R_ -= tan * 3; G_ -= tan * 6; B_ -= tan * 12;
    // Nearest hole
    let sd = 9, sx = 0, sy = 0; if (q > .28) for (const s of slots) { const u = x - s.x, v = y - s.y, m0 = u - s.ux * s[2] * .5, n0 = v - s.uy * s[2] * .5; if (m0 * m0 + n0 * n0 > s.far) continue; const h = Math.max(0, Math.min(s[2], u * s.ux + v * s.uy)), t = h / s[2], b = s.bend * Math.sin(Math.PI * t), m = u - s.ux * h + s.uy * b, n = v - s.uy * h - s.ux * b, d = Math.sqrt(m * m + n * n) - s[3] * (.74 + s.fat * Math.sin(Math.PI * t) + .10 * t); if (d < sd) { sd = d; sx = m; sy = n; } }
    if (D > 0) {                               // inside: the rooms between the two walls: pale, because light goes through
      const s = D / W, wob = (fog[((i / K * 2.6 | 0) + ns & 255) + ((j / K * 2.6 | 0) & 255) * 256] - .5), u0 = c / .115 + wob * .22, id = Math.floor(u0), h1 = rooms[id & 63], h2 = rooms[(id + 9) & 63], h3 = rooms[(id + 21) & 63], u = (u0 - id - .5 + (h1 - .5) * .34) * 2 / (.42 + .58 * h2), v = (s - .36 - .14 * h3 + wob * .3) / (.26 + .32 * h3), pit = soft(0, .75, 1 - u * u - v * v) * soft(.22, .60, full), crumb = g[(o * (K > 1 ? 1 : 3) + go) & 65535], lip = 1 - soft(.03, .16, s);
      // the cut wall is bright and grainy; in it are round, dark rooms, with their shadow at the upper side; the lower wall ends in a thin bright edge
      let k = .93 - .07 * soft(0, .3, s) * (1 - soft(.7, .95, s)) - pit * (.27 - .10 * soft(.25, .75, s) - .08 * h1) - lip * .07; k *= .94 + .08 * crumb + .04 * nz + .08 * wob; if (sd < 0) k *= .72;
      const warm = 1 - Math.min(1, k); R_ = Math.min(255, base[0] * k * (1 - .02 * warm)); G_ = Math.min(255, base[1] * k * (1 - .10 * warm)); B_ = Math.min(255, base[2] * k * (1 - .24 * warm)); z = -7 * K; shade = -1; cover *= .92;
    } else if (sd < 0) {                       // a hole: you see its thin inner wall, and then the sand below. Only its upper side throws a small shadow.
      const l = Math.hypot(sx, sy) || 1, wx = -(sx * c0 - sy * s0) / l, wy = -(sx * s0 + sy * c0) / l, face = -(wx * .55 + wy * .62) / .83, deep = soft(.003, .009 + .009 * Math.max(0, face), -sd), lit = .86 + .13 * Math.max(0, face) - .14 * Math.max(0, -face), far = .34;
      const k = lit + (far - lit) * deep, warm = deep; R_ *= k; G_ *= k * (1 - .13 * warm); B_ *= k * (1 - .25 * warm); shade = -1; z = -4 * K; cover *= 1 - deep * (1 - .20 * Math.max(0, -face) * soft(.030, .012, -sd));
    } else {
      const mx = ((x + bend1 * Math.sin(y * 4 + w2)) / MR + 1) * .5 * (MN - 1), my = ((y + bend2 * Math.sin(x * 4 + w1)) / MR + 1) * .5 * (MN - 1), iu = mx | 0, iv = my | 0, fu = mx - iu, fv = my - iv, m = (iv * MN + iu) * 4, tap = e => { const a = P[m + e], b = P[m + e + 4], c = P[m + e + MN * 4], d = P[m + e + MN * 4 + 4]; return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv; };
      const fade = 1 - soft(.46, .94, q), dome = tap(0) * fade, seam = tap(1) * fade,      // the plates are clear near the middle and fade to a smooth edge
         petal = q < .5 ? tap(2) : 0, pore = q < .5 ? tap(3) : 0, G = g[((j / K * 256 | 0) * 0 + (o * (K > 1 ? 1 : 1)) + go) & 65535];
      const rim = er < .1 ? Math.exp(-er / .017) : 0, lip = sd < .16 ? .80 * Math.exp(-sd / .007) + .30 * Math.exp(-sd / .035) : 0; z = K * (-6.5 * q2 - 2.6 * q2 * q2 + 2.6 * Math.exp(-(x * x + (y + .06) * (y + .06)) / .13) + dome * (.34 + .5 * q) * puff + petal * .9 - seam * .05 - pore * .42 - .30 * rim - .62 * lip) + (G - .3) * gz; if (hi) z += (hi[p] * hi[p + 3] / 65025) * 3.4 * K;
      if (D > -.05) z += K * (.6 * soft(-.05, -.008, D) - 1.1 * soft(-.010, 0, D));      // the edge of the break is sharp
      // small shadows and old dirt collect in the seams, in the flower and beside the holes
      const low = seam * (.006 + .022 * nz) * puff + pore * .17 + .015 * lip; { const thin = soft(.30, 0, er) * .5 + rim * .4; R_ += (255 - R_) * thin * .5; G_ += (251 - G_) * thin * .45; B_ += (243 - B_) * thin * .35; cover *= 1 - .05 - .13 * thin; } shade = 1 - low; const d = (pore * .55 + seam * .08) * dirt * (.4 + nz); R_ -= d * 34; G_ -= d * 46; B_ -= d * 62;
      const cloud = grey * dome * (.4 + 1.1 * nz) * (1 - .6 * q2); R_ -= cloud * 74; G_ -= cloud * 68; B_ -= cloud * 56;
      if (D > -.013) { const e = soft(-.013, -.003, D); R_ += (255 - R_) * .6 * e; G_ += (252 - G_) * .6 * e; B_ += (246 - B_) * .6 * e; }      // fresh white shell
      if (crack) { const b = Math.atan2(Math.sin(a - crack.a), Math.cos(a - crack.a)) * q - read(crack.w, q); if (Math.abs(b) < .009 && q > crack.d) { shade *= .55 + .45 * Math.abs(b) / .009; z -= K; } }
    }
    Z[o] = z; C[p] = R_; C[p + 1] = G_; C[p + 2] = B_; C[p + 3] = cover * 255; if (shade < 0) Z[o] += 1e4; else Z[o] = z; if (shade > 0 && shade < 1) { C[p] *= shade; C[p + 1] *= shade * (1 - (1 - shade) * .10); C[p + 2] *= shade * (1 - (1 - shade) * .22); }
  }
  if (RAW.on) {
    const H = new Float32Array(S * S), F = new Float32Array(S * S * 5);
    for (let o = 0; o < S * S; o++) { const p = o * 4, j = o * 5; if (!C[p + 3]) continue; const X = (o % S + .5 - S / 2) / R, Y = ((o / S | 0) + .5 - S / 2) / R, q2 = X * X + Y * Y, cut = Z[o] > 5e3; H[o] = 12 + (cut ? -6.5 * q2 - 2.6 * q2 * q2 - 1.6 : Z[o]); F[j] = C[p]; F[j + 1] = C[p + 1]; F[j + 2] = C[p + 2]; F[j + 3] = C[p + 3] / 255; F[j + 4] = cut ? -1 : 0; }
    RAW.last = { S, H, C: F, gloss: 0 }; return null;
  }
  // Light from the upper left. Chalk is soft: light goes a little way into it, so its shaded side stays warm and bright.
  const c = mk(S), out = c.getContext('2d'), im = out.createImageData(S, S), d = im.data;
  for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) {
    const o = j * S + i, p = o * 4, a = C[p + 3]; if (!a) continue; const z = Z[o]; d[p + 3] = a; if (z > 5e3) { d[p] = C[p]; d[p + 1] = C[p + 1]; d[p + 2] = C[p + 2]; continue; }
    const v = e => { const h = Z[e]; return h > 5e3 ? z - (h - 1e4 > -5 * K ? .15 : 1.2) * K : C[e * 4 + 3] ? h : z; }, dx = v(o + 1) - v(o - 1), dy = v(o + S) - v(o - S), wx = i > 2 && i < S - 3 ? v(o + 2) - v(o - 2) : dx, wy = j > 2 && j < S - 3 ? v(o + 2 * S) - v(o - 2 * S) : dy;
    const nx = dx * .40 + wx * .06, ny = dy * .40 + wy * .06, n = 1 / Math.sqrt(1 + nx * nx + ny * ny), lit = Math.max(0, (nx * .50 + ny * .57 + .65) * n) / .65, k = lit < 1 ? .64 + .33 * lit : .97 + (lit - 1) * .20, warm = Math.max(0, 1 - lit);
    d[p] = C[p] * k * (1 + warm * .035); d[p + 1] = C[p + 1] * k * (1 + warm * .01); d[p + 2] = C[p + 2] * k;
  }
  out.putImageData(im, 0, 0);
  return c;
}

// A picture file from its points (red, green, blue, cover), n x n, not packed
function png(d, n) {
  const T = png.t ||= Uint32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ i >>> 1 : i >>> 1; return i; }), w = n * 4 + 1, raw = new Uint8Array(w * n); for (let y = 0; y < n; y++) raw.set(d.subarray(y * n * 4, (y + 1) * n * 4), y * w + 1);
  let a = 1, b = 0; for (let i = 0; i < raw.length;) { for (const e = Math.min(raw.length, i + 3000); i < e; i++) { a += raw[i]; b += a; } a %= 65521; b %= 65521; }
  const blocks = Math.ceil(raw.length / 65535), size = 6 + blocks * 5 + raw.length, out = new Uint8Array(57 + size), V = new DataView(out.buffer); let at = 8;
  const part = (name, len, put) => { V.setUint32(at, len); for (let k = 0; k < 4; k++) out[at + 4 + k] = name.charCodeAt(k); put(at + 8); let c = -1; for (let k = at + 4; k < at + 8 + len; k++) c = T[(c ^ out[k]) & 255] ^ c >>> 8; V.setUint32(at + 8 + len, ~c >>> 0); at += 12 + len; };
  out.set([137, 80, 78, 71, 13, 10, 26, 10]); part('IHDR', 13, p => { V.setUint32(p, n); V.setUint32(p + 4, n); out[p + 8] = 8; out[p + 9] = 6; });
  part('IDAT', size, p => { out[p++] = 120; out[p++] = 1; for (let i = 0; i < raw.length; i += 65535) { const l = Math.min(65535, raw.length - i); out[p] = i + l >= raw.length ? 1 : 0; V.setUint16(p + 1, l, true); V.setUint16(p + 3, ~l & 65535, true); out.set(raw.subarray(i, i + l), p + 5); p += 5 + l; } V.setUint32(p, (b << 16 | a) >>> 0); });
  part('IEND', 0, () => {}); return out;
}
// One find for the pile in the bag: [0] its soft shadow, [1] with light from above, then only what the sun adds (light and shade) from the right, left, below, above. Each picture: 160, with the find as 128 in the middle
function litFind(f) {
  const { S, H, C, gloss } = rawFind(f), dollar = !f.shell, N = 160, D = [0, 1, 2, 3, 4].map(() => new Uint8ClampedArray(S * S * 4));
  for (let y = 2; y < S - 2; y++) for (let x = 2; x < S - 2; x++) { const i = y * S + x, j = i * 5, p = i * 4, al = C[j + 3], thin = Math.max(0, C[j + 4]); if (!al) continue; const cut = C[j + 4] < 0; let dx = 0, dy = 0;
    if (dollar) { if (!cut) { const z = H[i], v = e => C[e * 5 + 4] < 0 ? z - .7 : C[e * 5 + 3] ? H[e] : z; dx = -((v(i + 1) - v(i - 1)) * .40 + (v(i + 2) - v(i - 2)) * .06); dy = -((v(i + S) - v(i - S)) * .40 + (v(i + 2 * S) - v(i - 2 * S)) * .06); } } else { dx = (H[i - 1] - H[i + 1]) * .5; dy = (H[i - S] - H[i + S]) * .5; }
    const m = 1 / Math.sqrt(1 + dx * dx + dy * dy), k0 = cut ? 1 : dollar ? .69 + .29 * m : (.52 + .46 * m) * (1 - thin * .30) + thin * .32, a = al * (1 - thin * .40); for (let q = 0; q < 3; q++) D[0][p + q] = Math.min(255, C[j + q] * k0); D[0][p + 3] = 255 * a; if (cut) continue;
    [dx, -dx, dy, -dy].forEach((s, n) => { const e = s * m * (dollar ? .36 : .46 * (1 - thin * .5)), o = D[n + 1], h = Math.max(0, (s * .381 + .925) * m), h0 = m * .925, sp = Math.min(.55, Math.max(0, h ** 60 - h0 ** 60) * gloss * .5 + Math.max(0, h ** 12 - h0 ** 12) * gloss * .15);
      if (e > 0) { const w = 1 - Math.exp(-e / .20), t = w + sp * (1 - w), white = t ? sp * (1 - w) / t : 0; for (let q = 0; q < 3; q++) { const b = Math.min(255, C[j + q] * (k0 + .20)); o[p + q] = b + (255 - b) * white; } o[p + 3] = 255 * a * t; }
      else { o[p] = C[j] * .46; o[p + 1] = C[j + 1] * .43; o[p + 2] = C[j + 2] * .42; o[p + 3] = 255 * a * (1 - Math.exp(e / .42)) * .8; } }); }
  // to half the size, by hand: no canvas, so each browser gives exactly the same pictures
  const out = D.map(d => { const o = new Uint8Array(N * N * 4); for (let y = 0; y < S / 2; y++) for (let x = 0; x < S / 2; x++) { let r = 0, g = 0, b = 0, a = 0; for (const e of [0, 4, S * 4, S * 4 + 4]) { const p = (y * 2 * S + x * 2) * 4 + e, w = d[p + 3]; r += d[p] * w; g += d[p + 1] * w; b += d[p + 2] * w; a += w; } if (a) { const p = ((y + 16) * N + x + 16) * 4; o[p] = r / a; o[p + 1] = g / a; o[p + 2] = b / a; o[p + 3] = a / 4; } } return o; });
  let A = new Float32Array(N * N).map((_, i) => out[0][i * 4 + 3]); for (let n = 0; n < 3; n++) for (const s of [1, N]) { const B = new Float32Array(N * N); for (let i = 3 * N; i < N * N - 3 * N; i++) { let v = 0; for (let k = -3; k < 4; k++) v += A[i + k * s]; B[i] = v / 7; } A = B; }
  const fall = new Uint8Array(N * N * 4); A.forEach((a, i) => fall.set([5, 60, 78, a * .42], i * 4)); return [fall, ...out].map(d => png(d, N));
}
// ---------- pieces of coral ----------
// Broken pieces that the sea made smooth. Common: branch (staghorn) and finger. Rare: brain, star, rose and a piece of a sea fan.
const CORAL_COLOURS = {      // [light parts, low parts, how often]. All are bleached by the sun: almost white, some with a last faint trace of colour
  branch: [[[254, 252, 247], [218, 209, 193], 70], [[254, 249, 243], [222, 204, 190], 30]],
  finger: [[[254, 252, 247], [218, 209, 194], 72], [[251, 249, 252], [210, 203, 214], 28]],
  brain: [[[254, 252, 246], [208, 196, 175], 66], [[254, 248, 242], [216, 193, 178], 34]],
  star: [[[254, 252, 246], [204, 190, 168], 66], [[254, 248, 241], [214, 187, 169], 34]],
  rose: [[[255, 252, 248], [226, 208, 198], 60], [[255, 249, 247], [230, 200, 198], 40]],
  fan: [[[255, 253, 247], [236, 224, 203], 58], [[234, 198, 226], [168, 112, 160], 42]]
};
// Cells: the distance to the nearest cell centre, the second distance, and where that centre is
function cellAt(x, y, s, o) {
  const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let k = -1; k < 2; k++) for (let l = -1; l < 2; l++) { const u = i + k + (j + l & 1) * .5, w = j + l, px = u + (hash2(i + k + 90, w + 90, s) - .5) * .56, py = w + .5 + (hash2(i + k + 90, w + 90, s + 7) - .5) * .5, d = Math.hypot(px + .25 - x, py - y); if (d < a) { b = a; a = d; o[2] = px + .25 - x; o[3] = py - y; o[4] = (i + k) * 57 + w * 131; } else if (d < b) b = d; } o[0] = a; o[1] = b; return o;
}
// The same in three directions, so that a pattern lies on a round body without a seam
function cell3(x, y, z, s, o) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9; for (let n = -1; n < 2; n++) for (let l = -1; l < 2; l++) for (let m = -1; m < 2; m++) { const u = i + m, v = j + l, w = k + n, q = s + w * 31, px = u + .5 + (hash2(u, v, q) - .5) * .62 - x, py = v + .5 + (hash2(u, v, q + 7) - .5) * .62 - y, pz = w + .5 + (hash2(u, v, q + 13) - .5) * .62 - z, d = px * px + py * py + pz * pz; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  o[0] = Math.sqrt(a); o[1] = Math.sqrt(b); return o;
}
// Soft blur of a square field. wrap: the left side continues at the right side
function smear(F, S, R, wrap) {
  const T = smear.T && smear.T.length === S * S ? smear.T : (smear.T = new Float32Array(S * S)), n = 2 * R + 1, at = wrap ? i => (i + S) % S : i => i < 0 ? 0 : i >= S ? S - 1 : i;
  for (let y = 0; y < S; y++) { const o = y * S; let v = 0; for (let i = -R; i <= R; i++) v += F[o + at(i)]; for (let x = 0; x < S; x++) { T[o + x] = v / n; v += F[o + at(x + R + 1)] - F[o + at(x - R)]; } }
  for (let x = 0; x < S; x++) { let v = 0; for (let i = -R; i <= R; i++) v += T[at(i) * S + x]; for (let y = 0; y < S; y++) { F[y * S + x] = v / n; v += T[at(y + R + 1) * S + x] - T[at(y - R) * S + x]; } }
}
// The maze of a brain coral. It grows as in nature: near points help each other, points a little farther away hold each other back. Made one time; it repeats without an edge.
let MAZE = null; const MZ = 192;
function maze(x, y) {
  if (!MAZE) { const r = rngFrom(4177), N = MZ * MZ, A = new Float32Array(N), P = new Float32Array(N), Q = new Float32Array(N); for (let i = 0; i < N; i++) A[i] = r() - .5;
    for (let t = 0; t < 34; t++) { P.set(A); smear(P, MZ, 1, 1); smear(P, MZ, 1, 1); Q.set(P); smear(Q, MZ, 3, 1); smear(Q, MZ, 3, 1); for (let i = 0; i < N; i++) A[i] = Math.max(-1, Math.min(1, P[i] + (P[i] - Q[i]) * 2.6)); } smear(A, MZ, 1, 1); MAZE = A; }
  x = ((x % MZ) + MZ) % MZ; y = ((y % MZ) + MZ) % MZ; const i = x | 0, j = y | 0, u = x - i, v = y - j, i1 = (i + 1) % MZ, j1 = (j + 1) % MZ, M = MAZE; return (M[j * MZ + i] * (1 - u) + M[j * MZ + i1] * u) * (1 - v) + (M[j1 * MZ + i] * (1 - u) + M[j1 * MZ + i1] * u) * v;
}
function drawCoral(f) {
  const r = rngFrom(f.seed ^ 0x51a7), K = RAW.on ? RAW.K : 1, S = 256 * K, turn = r() * TAU, ct = Math.cos(turn), st = Math.sin(turn), ns = f.seed % 9973, kind = f.kind, [hi, lo] = pick(r, CORAL_COLOURS[kind].map(c => [c, c[2]])), q = [0, 0, 0, 0, 0];
  const paint = (o, k, shade = 1) => { k = Math.min(1, Math.max(0, k)); for (let i = 0; i < 3; i++) o[i] = Math.min(255, (lo[i] + (hi[i] - lo[i]) * k) * shade); };
  if (kind === 'branch' || kind === 'finger') {
    // Round arms: [x, y, radius] along each arm. The first end is broken off, the others are round.
    const arms = [], fat = kind === 'finger', arm = (x, y, a, len, w, deep, first) => {
      const P = [[x, y, w]], n = Math.max(4, len / 7 | 0), bend = (r() - .5) * (fat ? .10 : .07), kids = []; let next = first ? .24 + r() * .14 : .4 + r() * .2, side = r() < .5 ? 1 : -1;
      for (let i = 1; i <= n; i++) { const t = i / n; a += bend + (r() - .5) * .12; x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; P.push([x, y, fat ? w * (.90 + .16 * Math.sin(t * 2.7) + (r() - .5) * .05) : w * (1 - .48 * t) * (.96 + r() * .08)]); if (deep && t > next && t < .9) { next = t + .20 + r() * .16; side = -side; kids.push([x, y, a + side * (fat ? .55 + r() * .3 : .72 + r() * .35), len * (fat ? .55 + r() * .25 : .30 + r() * .34) * (1.1 - t * .4), w * (1 - .4 * t) * (fat ? .98 : .82), deep - 1]); } }
      arms.push({ P, cut: first || r() < .22, first }); for (const k of kids) arm(...k, false);
    };
    if (fat) arm(0, 0, 0, 118 + r() * 34, 15.5, 2, true); else arm(0, 0, 0, 170, 14.5, 2, true);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const { P } of arms) for (const p of P) { const u = p[0] * ct - p[1] * st, v = p[0] * st + p[1] * ct; p[0] = u; p[1] = v; x0 = Math.min(x0, u - p[2]); x1 = Math.max(x1, u + p[2]); y0 = Math.min(y0, v - p[2]); y1 = Math.max(y1, v + p[2]); }
    // F: how far inside the coral each point is. The arms melt together, so there is no seam where they meet.
    const k = Math.min(fat ? 1.7 : 1.45, 218 / Math.hypot(x1 - x0, y1 - y0)), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, F = new Float32Array(S * S).fill(-9), W = new Float32Array(S * S).fill(1), B = new Float32Array(S * S), BW = new Float32Array(S * S), melt = 7;
    for (const { P, cut, first } of arms) {
      P.forEach(p => { p[0] = (p[0] - mx) * k; p[1] = (p[1] - my) * k; p[2] *= k; }); let X0 = S, X1 = 0, Y0 = S, Y1 = 0;
      for (const [x, y, w] of P) { X0 = Math.min(X0, x - w - 9); X1 = Math.max(X1, x + w + 9); Y0 = Math.min(Y0, y - w - 9); Y1 = Math.max(Y1, y + w + 9); }
      X0 = Math.max(0, (X0 + 128) * K | 0); Y0 = Math.max(0, (Y0 + 128) * K | 0); X1 = Math.min(S, (X1 + 128) * K | 0); Y1 = Math.min(S, (Y1 + 128) * K | 0); for (let y = Y0; y < Y1; y++) B.fill(-9, y * S + X0, y * S + X1);
      for (let i = 0; i + 1 < P.length; i++) { const [ax, ay, ar] = P[i], [bx, by, br] = P[i + 1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, R = Math.max(ar, br) + 9, end = i + 2 === P.length;
        for (let y = Math.max(Y0, (Math.min(ay, by) - R + 128) * K | 0); y < Math.min(Y1, (Math.max(ay, by) + R + 128) * K); y++) for (let x = Math.max(X0, (Math.min(ax, bx) - R + 128) * K | 0); x < Math.min(X1, (Math.max(ax, bx) + R + 128) * K); x++) {
          const px = x / K - 128 - ax, py = y / K - 128 - ay, s = px * ux + py * uy, t = Math.min(1, Math.max(0, s / l)), rr = ar + (br - ar) * t; let f = rr - Math.hypot(px - ux * l * t, py - uy * l * t); if (f < -9) continue;
          if ((first && i === 0) || (cut && end)) { const v = px * -uy + py * ux, rough = (vnoise(v * .45 + 50, i + 3, 999, ns) - .5) * 4 + (vnoise(v * .16 + 50, i + 9, 999, ns) - .5) * 7; if (first && i === 0) f = Math.min(f, (s - rough - 1) * 1.6); if (cut && end) f = Math.min(f, (l + rough * .7 - 2 - s) * 1.6); }
          const j = y * S + x; if (f > B[j]) { B[j] = f; BW[j] = rr; } } }
      for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const j = y * S + x, f = B[j], o = F[j]; if (f <= -9) continue; const m = Math.min(1, Math.max(0, .5 + .5 * (f - o) / melt)); F[j] = o + (f - o) * m + melt * m * (1 - m); W[j] = W[j] + (BW[j] - W[j]) * m; }
    }
    smear(F, S, K * 1.2 | 0 || 1); const gap = fat ? 3.0 : 4.1, c3 = [0, 0, 0, 0, 0];
    return relief3((x, y, o) => {
      const i = Math.round((y + 128) * K) * S + Math.round((x + 128) * K), f = F[i]; if (f <= 0) return; const w = Math.max(2, W[i]), u = Math.min(w, f), h = Math.sqrt(u * (2 * w - u)), n = vnoise(x * .05 + 40, y * .05 + 40, 999, ns), n2 = vnoise(x * .75 + 190, y * .75 + 190, 999, ns + 3), n3 = vnoise(x * .27 + 90, y * .27 + 90, 999, ns + 4), rim = Math.min(1, h / w * 1.8); let z, k;
      cell3(x / gap + 60, y / gap + 60, h / gap + 9, ns, c3);
      if (fat) { const pit = 1 - soft(.16, .50, c3[0]), wall = 1 - soft(.0, .26, c3[1] - c3[0]); z = wall * .45 - pit * .95; k = .93 - pit * .40 + wall * .07; }      // fingers: very many small pits
      else { const d = c3[0], bump = 1 - soft(.26, .52, d), hole = 1 - soft(.06, .24, d); z = bump * 1.15 - hole * 1.25; k = .86 + bump * .13 - hole * .46; }        // staghorn: small, short cups stand out on all sides
      k += (n2 - .5) * .16 + (n3 - .5) * .12 - (1 - n) * .14; paint(o, k, .82 + .18 * rim); o[3] = h * .86 + (z + (n2 - .5) * .9 + (n3 - .5) * 1.3) * rim; o[4] = Math.min(1, f * K * .8); o[5] = 0;
    }, .05, .55, f.seed).canvas;
  }
  if (kind === 'fan') {                                                           // a net of thin threads, with a few thicker ones that divide
    const edge = wavy(r, [[4, .8], [9, 1], [26, .55]]), veins = []; const vein = (x, y, a, len, w, deep) => { const P = [[x, y, w]], n = 9; let turn2 = (r() - .5) * .10; for (let i = 1; i <= n; i++) { for (let q = 1; q < 3; q++) { turn2 = turn2 * .72 + (r() - .5) * .17 - (deep === 2 ? a * .05 : 0); a += turn2; x += Math.cos(a) * len / n / 2; y += Math.sin(a) * len / n / 2; P.push([x, y, w * (1 - .74 * (i - 1 + q / 2) / n)]); } if (deep && i > 1 && i < 7) vein(x, y, a + (i % 2 ? 1 : -1) * (.50 + r() * .22), len * (.74 - i * .06), w * .58, deep - 1); } veins.push(P); };
    vein(-88, 0, (r() - .5) * .14, 172, 4.4, 2); const flare = 1 + r() * 1.6; veins.push([[-112, (r() - .5) * 5, 4.6 + flare], [-102, (r() - .5) * 3, 4.5 + flare * .4], [-88, 0, 4.4]]); const slant = (r() - .5) * 1.1, slim = .32 + r() * .09, lean = (r() - .5) * .34, curl = (r() - .5) * .55, wide2 = 1 + (r() - .5) * .44, bite = r() < .7 ? [(r() < .5 ? -1 : 1) * (.7 + r() * 1.1), .16 + r() * .16] : null;      // a short stem that broke off; each fan leans, bends and is wider on one side
     const D = new Float32Array(S * S), G = new Float32Array(S * S);
    // D: how far inside a branch each point is. The branches melt together, so no seam shows where they meet.
    D.fill(-6); G.fill(1); const T = new Float32Array(S * S), TW = new Float32Array(S * S), melt = 1.7;
    for (const V of veins) { const P = V.map(([x, y, w]) => [x * ct - y * st, x * st + y * ct, w]); let X0 = S, X1 = 0, Y0 = S, Y1 = 0; for (const [x, y, w] of P) { X0 = Math.min(X0, x - w - 6); X1 = Math.max(X1, x + w + 6); Y0 = Math.min(Y0, y - w - 6); Y1 = Math.max(Y1, y + w + 6); }
      X0 = Math.max(0, (X0 + 128) * K | 0); Y0 = Math.max(0, (Y0 + 128) * K | 0); X1 = Math.min(S, (X1 + 128) * K | 0); Y1 = Math.min(S, (Y1 + 128) * K | 0); for (let y = Y0; y < Y1; y++) T.fill(-6, y * S + X0, y * S + X1);
      for (let i = 0; i + 1 < P.length; i++) { const [ax, ay, ar] = P[i], [bx, by, br] = P[i + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, R = Math.max(ar, br) + 6;
        for (let y = Math.max(Y0, (Math.min(ay, by) - R + 128) * K | 0); y < Math.min(Y1, (Math.max(ay, by) + R + 128) * K); y++) for (let x = Math.max(X0, (Math.min(ax, bx) - R + 128) * K | 0); x < Math.min(X1, (Math.max(ax, bx) + R + 128) * K); x++) { const px = x / K - 128 - ax, py = y / K - 128 - ay, t = Math.min(1, Math.max(0, (px * dx + py * dy) / l2)), rr = ar + (br - ar) * t, f = rr - Math.hypot(px - dx * t, py - dy * t), j = y * S + x; if (f > T[j]) { T[j] = f; TW[j] = rr; } } }
      for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const j = y * S + x, f = T[j], o = D[j]; if (f <= -6) continue; const m = Math.min(1, Math.max(0, .5 + .5 * (f - o) / melt)); D[j] = o + (f - o) * m + melt * m * (1 - m); G[j] += (TW[j] - G[j]) * m; } }
    if (K > 1) smear(D, S, 1);
    return relief3((px, py, o) => {
      const x = px * ct + py * st + 92, y = py * ct - px * st, a = Math.atan2(y, x) / .80, d = Math.hypot(x, y) / 186, X = x / 186 - .53, Y = y / 186 - lean * (X + .5) - curl * (X + .5) ** 2 * .6, grow = Math.min(1, Math.max(.02, (X + .49) / .62)) ** .95, round = Math.hypot(X / .47, Y / (grow * slim * (1.06 + .30 * X) * (Y > 0 ? wide2 : 2 - wide2))), e = along(edge, .5 + Math.atan2(Y, X) / TAU), lim = 1.04 - .34 * soft(.66, .22, e) * soft(-.5, .0, X) - (bite ? bite[1] * Math.max(0, 1 - Math.abs(Math.atan2(Y, X) - bite[0]) / .34) ** .7 : 0) - .07 * vnoise(px * .16 + 60, py * .16 + 60, 999, ns + 8), wob = vnoise(px * .05 + 40, py * .05 + 40, 999, ns), vi = Math.round((py + 128) * K) * S + Math.round((px + 128) * K), vf = D[vi], vw = Math.max(1, G[vi]), vu = Math.min(vw, Math.max(0, vf)), v = Math.sqrt(vu * (2 * vw - vu));
      const inside = Math.min(1, Math.max(0, (lim - round) * 40)); let net = 0; if (inside > 0) { cellAt(d * (12 + 9 * d) + wob * 1.2 + 9, a * (10 + d * 7) + 60, ns, q);      // near the stem the holes are long and narrow, along the branches
        net = 1 - soft(.13, .28, q[1] - q[0]); const worn = soft(.78, 1.0, round / lim) * soft(-.4, .1, X); if (vnoise(px * .17 + 80, py * .17 + 80, 999, ns + 4) < worn * .44) net = 0; }      // the tips are worn: threads are gone and some ends are loose
      if (x < 92 - 108 + slant * y + (vnoise(y * .5 + 50, 7, 999, ns) - .5) * 7) return; const c = Math.max(net * inside, round < lim + .03 || (X < -.40 && Math.abs(y) < 13) ? Math.min(1, Math.max(0, vf * K * .9 + .3)) : 0); if (c < .04) return; const n = vnoise(px * .7 + 90, py * .7 + 90, 999, ns + 2); const fade = soft(.34, .66, vnoise(px * .021 + 40, py * .021 + 40, 999, ns + 14) + .22 * (d - .5) + .16 * (n - .5)), arm = soft(-.6, .8, vf); paint(o, .60 + .52 * (wob - .5) + .44 * (n - .5) + .16 * d - .16 * arm, lo[1] < 150 ? 1 - .17 * arm : 1.07 - .11 * arm); if (lo[1] < 150) { mixc(o, [248, 230, 206], fade * .62 * (1 - arm)); const q = .82 + .36 * n; mixc(o, [150 * q, 120 * q, 82 * q], arm * (.97 - .30 * Math.min(1, d))); }      // the purple is faded: it is cream in some places. The branches are darker and brown
      o[3] = Math.max(net * 1.8 * soft(1.0, -.6, vf), v * 1.3) + n * .7;      // the net stops at the side of a branch
      o[4] = Math.min(1, c * 1.3); o[5] = v > 0 ? .1 : .45;
    }, .05, .35, f.seed).canvas;
  }
  // Lumps and cups: the outline, then the pattern
  const rim = wavy(r, [[4, 1], [9, .55], [22, .22], [70, .07]]), flat = kind === 'rose', long = flat ? .72 + r() * .14 : .74 + r() * .2, w0 = r() * TAU, lobes = 5 + (r() * 3 | 0), tall = flat ? 26 : 40 + r() * 10;
  const mox = r() * 190, moy = r() * 190, grooved = r() < .5, bit = r() < .6 ? { a: r() * TAU, d: .66 + r() * .16 } : null;      // bit: one side is broken off
  return relief3((px, py, o) => {
    const x = (px * ct + py * st) / 100, y = (py * ct - px * st) / 100 / long, a = Math.atan2(y, x), d = Math.hypot(x, y), u = (a / TAU + 1) % 1, seam = Math.min(1, Math.min(u, 1 - u) * 14), wav = along(rim, u) * seam + .5 * (1 - seam);
    let R = flat ? .90 + .075 * Math.cos(lobes * a + w0) + .05 * (wav - .5) : .80 + .30 * (wav - .5) + .12, cut = 0; const n = vnoise(px * .05 + 40, py * .05 + 40, 999, ns), n2 = vnoise(px * .5 + 90, py * .5 + 90, 999, ns + 3);
    if (bit && !flat) { const e = Math.cos(a - bit.a) * d - bit.d - (vnoise(px * .09 + 70, py * .09 + 70, 999, ns + 5) - .5) * .16; if (e > .07) return; cut = soft(-.015, .02, e); }
    const g = d / R; let cover = (1 - g) * R * 100 * long * K + .5; if (cover <= 0) return; cover = Math.min(1, cover);
    if (flat) {                                                                   // rose coral: thin petals stand round a long, low middle
      const L = .30, cx = Math.max(-L, Math.min(L, x)), qx = x - cx, m = Math.hypot(qx, y), dir = Math.atan2(y, qx), far = Math.max(.001, m / (m + Math.max(0, (1 - g) * R))), turnN = (qx === 0 ? (y > 0 ? cx : -cx) * 2.6 : 0) + (x > L ? L * 2.6 + (TAU / 4 - dir) * -1 * 0 : 0);
      const p = Math.abs(x) <= L ? (y > 0 ? x : -x + 4 * L) * 13 : (x > L ? (Math.PI / 2 - dir) * 5.2 + L * 13 + (0) : ((dir < 0 ? dir + TAU : dir) - Math.PI / 2) * -5.2 * -1 + 71.3), wv = p + (n - .5) * 1.2 + turnN * 0, s1 = Math.abs(Math.sin(wv * Math.PI / 2 * .62)) , s2 = Math.abs(Math.sin(wv * Math.PI * .62)), petal = Math.max((1 - s1) ** 1.5, .62 * (1 - s2) ** 1.3 * soft(.25, .5, far));
      const ridge = soft(.0, .72, far) * (1 - soft(.86, 1, far) * .75), tooth = .85 + .15 * Math.sin(far * 60 + Math.floor(wv) * 2); paint(o, .10 + petal * .95 * tooth + .20 * ridge - .30 * (1 - soft(.02, .20, m)) + .12 * soft(.8, 1, far), .90 + .10 * n); o[3] = ridge * tall * .62 + petal * 5.5 * soft(.04, .3, far) * tooth + n2 * 1.1 + vnoise(px * .62 + 190, py * .62 + 190, 999, ns + 9) * 1.2; o[4] = cover; o[5] = .30 * petal; return;
    }
    const top = tall * Math.max(0, 1 - g ** 2.7) ** .72, side = soft(1.0, .80, g); let z, k;
    const n3 = vnoise(px * .62 + 190, py * .62 + 190, 999, ns + 9);
    if (kind === 'brain') {                                                       // long, round ridges that wander, with many thin walls across them
      const B = (1 + .34 * g * g) * .47, bx = px * B + mox, by = py * B + moy, v = maze(bx, by), e = 1.1; let gx = maze(bx + e, by) - maze(bx - e, by), gy = maze(bx, by + e) - maze(bx, by - e); const l = Math.hypot(gx, gy), way = soft(.02, .20, l); gx /= l || 1; gy /= l || 1;
      let lic = 0; for (let i = -2; i < 3; i++) lic += vnoise((bx + gx * i * .8) * 1.6 + 400, (by + gy * i * .8) * 1.6 + 400, 9999, ns); lic = (soft(.34, .66, lic / 5) - .5) * way;
      const ridge = soft(-.78, .45, v), crest = grooved ? soft(.62, .98, v) : 0, floor = 1 - soft(-.95, -.55, v);
      z = ridge * 7.2 - crest * 2.3 + lic * 1.9 + (n3 - .5) * .9 + (n2 - .5) * .6; k = .26 + ridge * .80 - crest * .16 + lic * .30 - floor * .10 + (n3 - .5) * .14 - (1 - n) * .12;
    } else {                                                                      // round polyps: each is a small hill with a cup in its top, and thin walls go from the middle over the rim and down
      const B = (1 + .32 * g * g) / 29; const sx = (px * ct + py * st) * B + 20 + .55 * vnoise(px * .022 + 40, py * .022 + 40, 999, ns + 11), sy = (py * ct - px * st) * B + 60 + .55 * vnoise(px * .022 + 70, py * .022 + 70, 999, ns + 12); cellAt(sx, sy, ns, q); const id = Math.abs(q[4]) % 17 / 17, t = 2 * q[0] / (q[0] + q[1]), an = Math.atan2(q[3], q[2]) + id * 6, rimAt = .50 + .10 * id, c = t / rimAt, fine = K > 1 ? 1 : .85, s1 = Math.cos(an * 12), s2 = Math.cos(an * 24), septa = (soft(-.2, .7, s1) + .55 * soft(-.1, .8, -s1) * soft(-.2, .6, s2) * soft(.45, .7, c)) * fine;
      const hill = soft(1.0, rimAt, t), cup = 1 - soft(.50, 1.02, c), core = (1 - soft(.12, .30, c)) * (.6 + .8 * n3), walls = septa * soft(.18, .40, c) * (1 - .55 * soft(1.1, 1.9, c));
      z = hill * 4.8 - cup * 6.6 + walls * (1.3 + 2.0 * cup) + core * 3.2 + (n3 - .5) * 1.0 + (n2 - .5) * .6; k = .80 + hill * .20 - cup * .74 + walls * (.16 + .44 * cup) + core * .40 - soft(.86, 1, t) * .16 + (n3 - .5) * .15 - (1 - n) * .12;
    }
    if (cut) { k += (.86 + .3 * (n2 - .5) - k) * cut; z += (-9 + (n2 - .5) * 5 - z) * cut; }
    paint(o, k * (.75 + .25 * side) + .12 * (1 - side), .93 + .13 * side); o[3] = top + z * side; o[4] = cover; o[5] = 0;
  }, .05, .6, f.seed).canvas;
}
// ---------- shells ----------
// A valve (one half of a clam) grows from its beak: every older edge is a smaller copy of the outline.
// So each point has two numbers: g = its age (0 at the beak, 1 at the edge) and u = its place along the edge (0 to 1).
// A1, A2: length to each side of the beak; e: depth of the widest place; B: depth; p, q: shape of the shoulders.
const VALVES = {
  tellin: { A1: .98, A2: .74, e: .30, B: .74, p: 1.35, q: .85 }, coquina: { A1: 1, A2: .52, e: .30, B: .66, p: 1.4, q: .8 }, lucine: { A1: .86, A2: .76, e: .60, B: 1.24, p: 1.75, q: .60 },
  scallop: { A1: .90, A2: .90, e: .96, B: 1.66, p: 1.06, q: .74 }
};
const NA = 1024;
function valve(kind) {
  const v = VALVES[kind]; if (v.R) return v; const n = 1600, P = []; v.R = new Float32Array(NA + 1); v.U = new Float32Array(NA + 1);
  for (let i = 0; i <= n; i++) { const t = i / n * TAU - Math.PI / 2, c = Math.cos(t), s = Math.sin(t), rise = .05; P.push([c > 0 ? c * v.A2 : c * v.A1, s < 0 ? v.e - (v.e + rise) * Math.max(0, 1 - Math.abs(c) ** v.p) ** v.q : v.e + (v.B - v.e) * Math.max(0, s) ** .92]); }
  let len = 0; const L = P.map((p, i) => len += i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0);
  for (let i = 0; i < n; i++) { let a = Math.atan2(P[i][0], -P[i][1]) / TAU * NA, b = Math.atan2(P[i + 1][0], -P[i + 1][1]) / TAU * NA; if (a < 0) a += NA; if (b < 0) b += NA; if (b < a - NA / 2) b += NA; for (let k = Math.ceil(a); k <= b; k++) { const f = b > a ? (k - a) / (b - a) : 0, x = P[i][0] + (P[i + 1][0] - P[i][0]) * f, y = P[i][1] + (P[i + 1][1] - P[i][1]) * f; v.R[k % NA] = Math.hypot(x, y); v.U[k % NA] = (L[i] + (L[i + 1] - L[i]) * f) / len; } }
  v.R[NA] = v.R[0]; v.U[NA] = 1; return v;
}
// Soft random values along a line, 0 to 1. Several sizes together.
function wavy(r, sizes) { const N = 1024, o = new Float32Array(N + 2); let all = 0; for (const [n, w] of sizes) { const k = Array.from({ length: n + 2 }, r); all += w; for (let i = 0; i < N + 2; i++) { const t = i / N * n, j = Math.min(n, t | 0), f = t - j, s = f * f * (3 - 2 * f); o[i] += w * (k[j] + (k[j + 1] - k[j]) * s); } } for (let i = 0; i < N + 2; i++) o[i] /= all; return o; }
const along = (w, t) => { t = Math.min(1023, Math.max(0, t * 1023)); const i = t | 0; return w[i] + (w[i + 1] - w[i]) * (t - i); };
const soft = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const mixc = (o, c, k) => { o[0] += (c[0] - o[0]) * k; o[1] += (c[1] - o[1]) * k; o[2] += (c[2] - o[2]) * k; };

// at(x, y, o): colour o[0..2], height o[3] in pixels, cover o[4] (0 to 1) and how thin it is o[5] (0 = solid) of the point x, y.
// Then light falls on the heights. Light also goes through thin shell: its dark side glows in its own colour.
// RAW.on: do not draw the light, only give the colours, the heights and how thin it is. The deck makes its own light from them (deck.js).
const RAW = { on: false, last: null, K: 1 };
// K = 2: two times as fine, to look at it from near.
function rawFind(f, K = 1) { RAW.on = true; RAW.K = K; try { drawFind(f, K); return RAW.last; } finally { RAW.on = false; RAW.last = null; RAW.K = 1; } }
function relief3(at, gloss, rough, seed) {
  const K = RAW.on ? RAW.K : 1, S = 256 * K, H = new Float32Array(S * S), C = new Float32Array(S * S * 5), o = [0, 0, 0, 0, 0, 0], c = mk(S).getContext('2d'), im = c.createImageData(S, S), d = im.data, g = grain(), go = seed & 65535;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; o[3] = o[4] = o[5] = 0; at(x / K - 128, y / K - 128, o); H[i] = o[3] * K; if (o[4] > 0) { const j = i * 5; C[j] = o[0]; C[j + 1] = o[1]; C[j + 2] = o[2]; C[j + 3] = o[4]; C[j + 4] = o[5]; H[i] += g[(i + go) & 65535] * rough; } }
  if (RAW.on) { RAW.last = { S, H, C, gloss }; return c; }
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x, j = i * 5, a = C[j + 3]; if (!a) continue;
    const dx = (H[i - 1] - H[i + 1]) * .5, dy = (H[i - S] - H[i + S]) * .5, n = 1 / Math.sqrt(1 + dx * dx + dy * dy), thin = C[j + 4];
    const lit = Math.max(0, (-.44 * dx - .55 * dy + .71) * n) / .71, h = Math.max(0, (-.238 * dx - .297 * dy + .925) * n), s0 = h ** 120 * gloss * .95 + h ** 16 * gloss * .20, sp = gloss > 1.5 ? .34 * (1 - Math.exp(-(s0 - h ** 16 * gloss * .12) / .34)) : s0;      // a smooth shell shines softly: the bright place never becomes a white spot
    const k = (.42 + .58 * Math.min(1.35, lit)) * (1 - thin * .30) + thin * .32, glow = thin * Math.max(0, 1 - lit) * .30, p = i * 4;
    for (let q = 0; q < 3; q++) { const v = C[j + q] / 255; d[p + q] = 255 * Math.min(1, v * k + v * v * glow + sp * .8); }
    d[p + 3] = 255 * a * (1 - thin * .44 * (1 - Math.min(1, sp)));
  }
  c.putImageData(im, 0, 0); return c;
}
const SUNSETS = [   // colours from the beak to the edge, then the colour of the rays and how strong they are
  { c: [[255, 196, 44], [255, 222, 104], [255, 243, 190]], ray: [246, 158, 40], k: .45 },              // yellow
  { c: [[255, 190, 74], [255, 138, 84], [240, 104, 132], [188, 110, 176]], ray: [255, 214, 130], k: .55 },   // sunset: yellow, orange, pink, violet
  { c: [[255, 126, 88], [255, 158, 128], [255, 206, 188]], ray: [238, 88, 96], k: .55 },               // orange pink
  { c: [[255, 214, 120], [255, 236, 196], [255, 246, 228]], ray: [232, 92, 96], k: .95 },              // cream with red rays, like a sunrise
  { c: [[255, 170, 170], [255, 206, 200], [255, 240, 234]], ray: [255, 160, 150], k: .35 },            // pale pink
  { c: [[255, 178, 18], [255, 226, 128], [255, 248, 220], [255, 252, 238], [255, 253, 243]], ray: [255, 240, 190], k: .30 }      // almost white, pale yellow, with strong yellow at the root
];
function drawValves(f, r) {
  const kind = f.form || f.kind, ark = kind === 'ark', scal = ark || kind === 'scallop', v = valve(scal ? 'scallop' : kind), two = !!f.pair, turn = f.turn ?? r() * TAU, ct = Math.cos(turn), st = Math.sin(turn), flip = r() < .5 ? -1 : 1, plain = kind === 'lucine', thin = f.shell === 4 || kind === 'tellin' ? 1 : 0,
    glass = f.shell === 4 && rngFrom(f.seed ^ 0x61a5)() < .42 ? 1 : 0;      // some wing shells have no ridges: smooth, clear and shiny like glass
  const inside = !two && !scal && r() < .28, fold = two ? [.12 + r() * .30, .12 + r() * .30] : [0, 0], pal = SUNSETS[f.hue ?? 3], N = ark ? 23 + (r() * 4 | 0) : scal ? 18 + (r() * 4 | 0) : 0, big = r() < .5 ? 1 : -1, streak = r() < .35;
  // place: both valves together, or one valve, in the middle of the picture
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const cf = fold.map(Math.cos), sf = fold.map(Math.sin);
  for (let k = 0; k < NA; k += 8) { const a = k / NA * TAU, X = Math.sin(a) * v.R[k], Y = -Math.cos(a) * v.R[k]; for (let s = 0; s < (two ? 2 : 1); s++) { const m = two ? s * 2 - 1 : 1, u = two ? m * (Y * cf[s] - X * sf[s] + .03) : X, w = two ? -X * cf[s] - Y * sf[s] : Y; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, w); y1 = Math.max(y1, w); } }
  if (scal) { x0 = Math.min(x0, -.46); x1 = Math.max(x1, .46); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, K = 206 / Math.hypot(x1 - x0, y1 - y0) * (two ? 1.08 : scal || kind === 'lucine' ? 1.22 : 1.08), high = (scal ? .27 : kind === 'lucine' ? .21 : .19) * K * (inside ? -.8 : 1);
  const lines = wavy(r, [[9, 1], [26, .8], [70, .7]]), fine = wavy(r, [[44, 1], [84, .8]]), rays = wavy(r, [[11, .8], [24, 1], [60, .4]]), rim = wavy(r, [[8, 1], [30, .5], [90, .3]]), ns = f.seed % 9973, chip = r() < .2 ? .15 + r() * .7 : -9, ci = (r() * 3) | 0;
  // Chips: [place, width, depth]. Two wings never break in the same way: often only one has a chip, or both have them in other places.
  const chips = [[], []]; if (chip > 0) { if (!two) chips[0].push([chip, .022, .07]); else { const q = rngFrom(f.seed ^ 0xc41b), a = q() < .5 ? 0 : 1, one = () => [.007 + q() * .024, .035 + q() * .075]; chips[a].push([chip, ...one()]); if (q() < .35) chips[a].push([(chip + .12 + q() * .3 - .15) % .7 + .15, ...one()]); if (q() < .4) chips[1 - a].push([(chip + .20 + q() * .30 - .15) % .7 + .15, ...one()]); } }
  const zig = ark ? [[255, 252, 246], [226, 212, 192]] : pick(r, [[[[255, 238, 214], [212, 84, 44]], 3], [[[255, 244, 236], [150, 66, 112]], 2], [[[255, 212, 140], [206, 92, 34]], 2], [[[255, 232, 224], [214, 92, 96]], 3]]);
  return relief3((px, py, o) => {
    let X = (px * ct + py * st) * flip / K + cx, Y = (py * ct - px * st) / K + cy, side = 0;
    if (two) { side = X > 0 ? 1 : 0; const a = Math.abs(X) - .03, b = Y; Y = a * cf[side] - b * sf[side]; X = -(b * cf[side] + a * sf[side]);
      if (Math.abs(a + .03) < .045 && b > -.10 && b < .22) { const q = 1 - Math.abs(a + .03) / .045; o[0] = 120; o[1] = 78; o[2] = 40; o[3] = q * 4 + 4; o[4] = Math.min(1, q * 3) * soft(-.10, -.06, b) * soft(.22, .15, b); } }     // the dark band that holds them together
    let A = Math.atan2(X, -Y) / TAU * NA; if (A < 0) A += NA; const i = Math.min(NA - 1, A | 0), t = A - i, R = v.R[i] + (v.R[i + 1] - v.R[i]) * t, u = v.U[i] + (v.U[i + 1] - v.U[i]) * t, D = Math.hypot(X, Y);
    const fan = Math.atan2(X, Y), wave = N ? Math.cos(fan / 1.84 * N * TAU) * (1 - soft(.90, .98, Math.abs(fan))) : 0; let edge = 1 + (N ? wave * .020 : 0) - (along(rim, side ? 1 - u : u) ** 3) * (.022); let bite = 0; for (const [at, wide, deep] of chips[side]) bite = Math.max(bite, deep * Math.exp(-(((u - at) / wide) ** 2)) * (.7 + .6 * along(rim, (u * 5 + side * .37) % 1)));
    const g = D / R / edge, cover = Math.min(1, Math.max(0, (1 - bite - g) * R * K + .5));
    if (scal && g > 1 && Math.abs(X) < .52 && Y > -.05 && Y < Math.abs(X) * 1.25) {     // the two ears of a scallop; one is larger
      const q = Math.abs(X), end = X * big > 0 ? .50 : .38, y = Y + .05, e = Math.min(1, (end - (X * big > 0 ? .13 * Math.sin(Math.min(1, y / .42) * 2.6) : .16 * y) - q) * K, y * K); if (e > 0) {
        const w = Math.sin(Math.atan2(y, q) * 24), c = Math.sin(q * 95 + w * .4), t = .24 + .16 * w + .05 * c; o[0] = zig[0][0]; o[1] = zig[0][1]; o[2] = zig[0][2]; mixc(o, zig[1], ark ? t * .6 : t); const dark = 1 - .45 * (1 - soft(0, .07, (g - 1) * R)); o[0] *= dark; o[1] *= dark * .97; o[2] *= dark * .94;     // a groove between the ear and the shell
        o[3] = high * .10 * (1 - q) + w * .8 + c * .15; o[4] = e; o[5] = .3; } return; }
    if (!cover) return;
    const n1 = vnoise(X * 5 + 40, Y * 5 + 40, 999, ns), n2 = vnoise(X * 26 + 90, Y * 26 + 90, 999, ns + 1), gw = g + (n1 - .5) * .012, L = along(lines, gw), F = along(fine, gw), ray = along(rays, u + (n1 - .5) * .01), G = Math.min(1, g);
    let h = high * (1 - G ** 2.3), z = 0;
    if (plain) { o[0] = 226; o[1] = 221; o[2] = 212; mixc(o, [206, 194, 174], soft(.50, .85, L) * .45); mixc(o, [246, 178, 52], (1 - soft(.04, .56, g + (n1 - .5) * .14)) * .80); mixc(o, [240, 206, 120], (1 - soft(.3, .75, g + (L - .5) * .3)) * .30); }     // a smooth white clam, yellow at its root
    else if (ark) { o[0] = 304; o[1] = 299; o[2] = 290; mixc(o, zig[1], soft(.50, .8, L) * .40); mixc(o, [250, 222, 186], (1 - soft(.03, .32, g)) * .55); }
    else if (scal) { o[0] = zig[0][0]; o[1] = zig[0][1]; o[2] = zig[0][2]; const cell = vnoise(fan / 1.84 * N + 40.5, g * 9 + 3, 999, ns + 2), q = streak ? soft(.46, .56, along(rays, fan / 1.9 + .5)) * .9 + (L - .5) * .3 : L * .62 + cell * .52; mixc(o, zig[1], streak ? Math.min(1, Math.max(0, q)) : soft(.50, .68, q) * .88); mixc(o, zig[1], (1 - soft(.03, .34, g)) * .65); mixc(o, [255, 250, 240], soft(.62, .9, F) * .16); }
    else {                                                                        // yellow, sunset, orange pink
      const cs = pal.c, w = Math.min(cs.length - 1.001, Math.max(0, (g * .92 + (L - .5) * (glass ? .12 : .34) + (n1 - .5) * .16) * (cs.length - 1))), q = w | 0; for (let k = 0; k < 3; k++) o[k] = cs[q][k] + (cs[q + 1][k] - cs[q][k]) * (w - q);
      mixc(o, pal.ray, soft(.46, .66, ray) * pal.k * (.45 + .55 * soft(.1, .6, g)) * (.72 + .5 * L)); mixc(o, [255, 250, 240], soft(.60, .84, L) * (glass ? .10 : .42)); mixc(o, [255, 252, 246], soft(.93, 1, g) * .45); if (kind === 'coquina' && f.hue !== 5) mixc(o, [196, 120, 170], soft(.60, .80, ray) * .25);
    }
    if (scal) {                                                                   // round ribs, narrow grooves, and many fine edges that cross them
      const rib = Math.sqrt(.5 + .5 * wave), s = soft(.02, .30, g), gl = g * 46 + wave * .35 + (n1 - .5), lip = gl - Math.floor(gl), small = .5 + .5 * Math.cos(fan / 1.84 * N * TAU * 3);
      z = (rib * 3.1 * (.45 + .55 * g) + lip * .55 * rib + small * .35) * s + (L - .5) * 1.8; const low = (1 - soft(.05, .75, rib)) * s * (ark ? .24 : .36), k = 1 - (1 - lip) * .07; o[0] *= (1 - low * .8) * k; o[1] *= (1 - low) * k; o[2] *= (1 - low * 1.1) * k;
    }
    else { z = glass ? (L - .5) * .10 : (F - .5) * .42 + (L - .5) * 1.1; const k = 1 - (1 - F) * (glass ? .012 : plain ? .05 : .09); o[0] *= k; o[1] *= k; o[2] *= k; }
    if (inside) { z *= -.22; h += high * -.10 * soft(.80, .97, g); const k = soft(.10, .55, g) * (1 - soft(.62, .80, g)); mixc(o, [255, 252, 248], .30 + .15 * k); }   // you see the smooth inside
    o[3] = h + z + (two ? 5 : 0); o[4] = cover; o[5] = (ark ? .10 : 0) + thin * (.55 + .45 * soft(.1, .95, g)) * (1) + (scal ? .25 : 0);
  }, scal ? .30 : plain ? 1.0 : glass ? 1.9 : 1.25, scal ? .22 : glass ? .003 : .03, f.seed).canvas;
}
function drawSnail(f, r) {
  const kind = f.kind, turn = r() * TAU, ct = Math.cos(turn), st = Math.sin(turn), ns = f.seed % 9973, a = wavy(r, [[9, 1], [40, .7], [130, .6]]), b = wavy(r, [[12, 1], [50, 1]]);
  const spots = (x, y, s, q) => { const i = Math.floor(x), j = Math.floor(y); let d = 9; for (let k = -1; k < 2; k++) for (let l = -1; l < 2; l++) { const u = i + k, w = j + l; d = Math.min(d, Math.hypot(u + .2 + .6 * hash2(u + 50, w + 50, s) - x, w + .2 + .6 * hash2(u + 50, w + 50, s + 1) - y) / (q * (.5 + hash2(u + 50, w + 50, s + 2)))); } return 1 - soft(.75, 1.05, d); };
  return relief3((px, py, o) => {
    const X = (px * ct + py * st) / 98, Y = (py * ct - px * st) / 98, n = vnoise(X * 6 + 40, Y * 6 + 40, 999, ns);
    if (kind === 'cowrie') {
      const w = .62 * (1 + .10 * X), d = Math.hypot(X, Y / w), c = Math.min(1, (1 - d) * 60 + .5); if (c <= 0) return; const m = Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2.4));
      o[0] = 142; o[1] = 78; o[2] = 40; mixc(o, [92, 46, 30], soft(.55, .95, d) * .75); mixc(o, [196, 128, 76], (1 - soft(.10, .55, d)) * .45 * (.5 + n)); mixc(o, [250, 230, 196], spots(X * 6.2, Y * 6.2, ns, .29) * .85); mixc(o, [222, 176, 124], (1 - soft(.015, .05, Math.abs(Y + .10 + .03 * Math.sin(X * 5)))) * .55 * (1 - soft(.6, .9, Math.abs(X))));
      o[3] = m * 46; o[4] = c; return;
    }
    if (kind === 'olive') {
      const half = X > .42 ? .40 * Math.max(0, (1 - X) / .58) ** .82 * (1 + .03 * Math.sin(X * 95)) : .40 * Math.min(1, Math.sqrt(Math.max(0, (X + 1.02) * 2.3))) * (.97 + .03 * Math.cos((X - .42) * 3)), d = Math.abs(Y) / Math.max(.002, half), c = Math.min(1, (1 - d) * half * 98 + .5) * soft(-1, -.97, X) * (X < .985 ? 1 : 0); if (c <= 0) return;
      const t = Math.asin(Math.min(1, d)) * Math.sign(Y), zig = Math.abs(((t * 3.2 + n * .8) % 1 + 1) % 1 - .5) * 2, k = along(a, (X + 1) / 2 + zig * .035 + n * .02);
      o[0] = 240; o[1] = 222; o[2] = 186; mixc(o, [138, 80, 46], soft(.50, .62, k) * .78); mixc(o, [110, 62, 40], (1 - soft(.03, .12, Math.abs(X - .10 - .02 * n))) * .28 + (1 - soft(.03, .12, Math.abs(X + .42))) * .28); mixc(o, [250, 238, 214], soft(.44, .52, X) * .6); const line = X > .50 ? .5 + .5 * Math.sin(X * 95) : 1; o[0] *= .72 + .28 * line; o[1] *= .66 + .34 * line; o[2] *= .62 + .38 * line;
      o[3] = Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2)) * half * 92 + (X > .50 ? line * 2 : 0); o[4] = c; return;
    }
    // Moon snail: seen from above, the tube turns out from the small dark eye.
    const w = 1 + .06 * Math.cos(Math.atan2(Y, X) - .6), d = Math.hypot(X, Y / .88) / .94 / w, c = Math.min(1, (1 - d) * 80 + .5); if (c <= 0) return;
    const ex = X - .24, ey = Y + .12, q = Math.hypot(ex, ey), th = Math.atan2(ey, ex), turns = Math.log(Math.max(q, .012) / .46) / 1.05 - th / TAU, s = turns - Math.floor(turns), first = turns > .0, tube = first ? 1 : Math.sqrt(Math.max(0, 4 * s * (1 - s)));
    o[0] = 206; o[1] = 184; o[2] = 156; const ln = along(a, ((th / TAU + 1 + q * .10) % 1)); mixc(o, [156, 122, 98], soft(.45, .75, ln) * .45); mixc(o, [150, 142, 158], soft(.35, .8, n) * .35); const seam = (1 - soft(-.45, 0, turns)) * Math.max(1 - soft(0, .16, s), soft(.94, 1, s)); mixc(o, [96, 62, 50], seam * .62); mixc(o, [54, 66, 100], 1 - soft(.05, .15, q)); mixc(o, [238, 226, 204], soft(.86, 1, d) * .4);
    o[3] = Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2)) * 52 + (tube - 1) * q * 26 * (1 - soft(-.45, 0, turns)) + (ln - .5) * .8; o[4] = c;
  }, kind === 'olive' || kind === 'cowrie' ? .95 : .6, .10, f.seed).canvas;
}
function drawShell(f) {
  if (f.group === 'coral') { const c = drawCoral(f); if (!RAW.on) thicken(c.getContext('2d'), .8, 1.6, f.kind === 'fan' ? 'rgba(150,118,80,.5)' : '#968a78'); return c; }
  const r = rngFrom(f.seed ^ 0x77c1), c = ({ cowrie: 1, olive: 1, moon: 1 }[f.kind] ? drawSnail : drawValves)(f, r); if (RAW.on) return c; thicken(c.getContext('2d'), .8, 1.6, f.hue === 5 ? 'rgba(190,164,110,.42)' : f.shell === 4 ? 'rgba(176,96,70,.55)' : '#8d7a68'); return c;
}
// How far to turn the picture of a wing shell so that it stands upright: the two wings of a pair open to the top, and one wing is like half of a pair. It reads the same two random numbers as drawValves.
const upright = f => { const r = rngFrom(f.seed ^ 0x77c1), turn = f.turn ?? r() * TAU, flip = r() < .5 ? -1 : 1; return (f.pair ? TAU / 2 : flip * TAU / 4) - turn; };
const drawFind = (f, K) => f.shell ? drawShell(f) : drawDollar(f, K);

// ---------- reef life ----------
function blob(x, R, r, wob = 0.08, n = 5) {
  const p1 = r() * 9, p2 = r() * 9; x.beginPath();
  for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU, d = R * (1 - wob + wob * Math.sin(a * n + p1) * 0.6 + wob * Math.sin(a * 2 + p2)); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
  x.closePath();
}
const LIFE = {
  brain(x, r, v) {
    const S = 512, im = x.createImageData(S, S), s = (r() * 1e6) | 0, [lo, hi] = v ? [[92, 84, 40], [206, 190, 104]] : [[116, 72, 40], [226, 176, 112]];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const X = (i - 256) / 236, Y = (j - 256) / 236, d = Math.hypot(X, Y) * (1 + 0.05 * Math.sin(Math.atan2(Y, X) * 5 + s)); if (d > 0.98) continue;
      const z = 1 + d * d * 0.7, n = vnoise(X * z * 6 + 20, Y * z * 6 + 20, 999, s) * 0.62 + vnoise(X * z * 13 + 50, Y * z * 13 + 50, 999, s + 1) * 0.3;
      const q = 0.5 + 0.5 * Math.sin(n * 27), t = Math.min(1, Math.max(0, (q - 0.22) * 1.9)), o = (j * S + i) * 4;
      for (let c = 0; c < 3; c++) im.data[o + c] = lo[c] + (hi[c] - lo[c]) * t; im.data[o + 3] = 255 * Math.min(1, (0.98 - d) * 60);
    }
    x.putImageData(im, 0, 0); domeLight(x, 236, 0.4, 0.62); bevel(x, 5, 0.3, 0.5);
  },
  star(x, r, v) {
    const cols = v ? ['#6e8a3c', '#b9c85f', '#3d5526'] : ['#b9863a', '#f0c86e', '#74491f'];
    for (let k = 0; k < 8; k++) {
      const a = k * 2.4, d = k ? 60 + k * 12 : 0, cx = Math.cos(a) * d, cy = Math.sin(a) * d, q = 74 + r() * 34, g = x.createRadialGradient(cx - q * .35, cy - q * .4, 4, cx, cy, q);
      g.addColorStop(0, cols[1]); g.addColorStop(0.6, cols[0]); g.addColorStop(1, cols[2]); dot(x, cx, cy, q, g);
      for (let i = 0; i < 120; i++) { const b = i * 2.39996, e = Math.sqrt(i / 120) * q * 0.93; dot(x, cx + Math.cos(b) * e, cy + Math.sin(b) * e, 2.7, cols[2]); dot(x, cx + Math.cos(b) * e - .6, cy + Math.sin(b) * e - .8, 1.2, cols[1]); }
    }
    domeLight(x, 230, 0.2, 0.3); bevel(x, 5, 0.3, 0.4);
  },
  elkhorn(x, r) {
    const segs = []; const grow = (px, py, a, w, n) => { const L = 34 + r() * 26, qx = px + Math.cos(a) * L, qy = py + Math.sin(a) * L; segs.push([px, py, qx, qy, w, n]); if (n > 0 && Math.hypot(qx, qy) < 205) { grow(qx, qy, a - 0.18 - r() * 0.45, w * 0.86, n - 1); if (r() < 0.72) grow(qx, qy, a + 0.3 + r() * 0.45, w * 0.8, n - 1); } };
    for (let k = 0; k < 7; k++) grow(0, 0, k * TAU / 7 + r() * 0.5, 40, 4);
    for (const [c, g, o] of [['#5f3a1c', 8, 4], ['#c98d45', 0, 0], ['#e6b56c', -14, -4]]) { x.strokeStyle = c; for (const s of segs) { x.lineWidth = Math.max(3, s[4] + g); x.beginPath(); x.moveTo(s[0] + o, s[1] + o); x.lineTo(s[2] + o, s[3] + o); x.stroke(); } }
    for (const s of segs) { if (s[5] < 1) dot(x, s[2], s[3], s[4] * 0.4, '#fff0cf'); for (let i = 0; i < 9; i++) { const t = r(); dot(x, s[0] + (s[2] - s[0]) * t + (r() - .5) * s[4] * .8, s[1] + (s[3] - s[1]) * t + (r() - .5) * s[4] * .8, 1.7, 'rgba(92,52,24,.55)'); } }
    bevel(x, 5, 0.45, 0.5);
  },
  fan(x, r, v) {
    const cols = v ? ['#7a3f8f', '#c98be0'] : ['#8f7a2c', '#e8cf62']; x.translate(0, 190);
    x.fillStyle = cols[0] + '55'; x.beginPath(); x.moveTo(0, 20); x.bezierCurveTo(-260, -60, -230, -390, 0, -392); x.bezierCurveTo(230, -390, 260, -60, 0, 20); x.fill(); x.save(); x.clip();
    const grow = (px, py, a, w, n) => { const L = 60 - (7 - n) * 3, qx = px + Math.cos(a) * L, qy = py + Math.sin(a) * L; x.strokeStyle = w > 5 ? cols[0] : cols[1]; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); if (n) { grow(qx, qy, a - 0.12 - r() * 0.24, w * 0.76, n - 1); grow(qx, qy, a + 0.12 + r() * 0.24, w * 0.76, n - 1); } };
    for (const a of [-2.2, -1.85, -1.57, -1.3, -0.95]) grow(0, 0, a, 12, 7);
    x.lineWidth = 1.6; x.strokeStyle = cols[1] + 'aa'; for (let d = 70; d < 380; d += 15) { x.beginPath(); for (let a = -2.5; a < -0.64; a += 0.05) { const e = d + Math.sin(a * 60 + d) * 5; if (e < 385 - 130 * Math.abs(a + Math.PI / 2)) x.lineTo(Math.cos(a) * e * 0.93, Math.sin(a) * e); } x.stroke(); }
    x.restore(); x.translate(0, -190); bevel(x, 3, 0.35, 0.35);
  },
  plume(x, r, v) {
    const cols = v ? ['#5d3f7c', '#b892d8'] : ['#6e5a34', '#cdb67a'];
    for (let k = 0; k < 17; k++) {
      let a = k * 2.4, px = 0, py = 0, bend = (r() - 0.5) * 0.16; const n = 11 + r() * 5 | 0;
      for (let i = 0; i < n; i++) {
        const qx = px + Math.cos(a) * 15, qy = py + Math.sin(a) * 15; x.strokeStyle = cols[0]; x.lineWidth = 7 - i * 0.35; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke();
        x.strokeStyle = cols[1]; x.lineWidth = 2.2; for (const s of [-1, 1]) for (const o of [0, 0.5]) { const f = 25 * Math.sin((i + 2) / (n + 2) * Math.PI) + 5, mx = px + (qx - px) * o, my = py + (qy - py) * o; x.beginPath(); x.moveTo(mx, my); x.lineTo(mx + Math.cos(a + s * 0.85) * f, my + Math.sin(a + s * 0.85) * f); x.stroke(); }
        px = qx; py = qy; a += bend;
      }
    }
    domeLight(x, 220, 0.25, 0.3); bevel(x, 3, 0.25, 0.35);
  },
  barrel(x, r) {
    blob(x, 205, r, 0.07, 7); x.fillStyle = '#8f3f35'; x.fill(); x.save(); x.clip();
    for (let i = 0; i < 64; i++) { const a = i / 64 * TAU + r() * 0.05; x.strokeStyle = i % 2 ? 'rgba(222,132,100,.6)' : 'rgba(70,22,34,.5)'; x.lineWidth = 7; x.beginPath(); x.moveTo(Math.cos(a) * 100, Math.sin(a) * 100); x.lineTo(Math.cos(a + 0.06) * 215, Math.sin(a + 0.06) * 215); x.stroke(); }
    x.restore(); domeLight(x, 205, 0.35, 0.5); bevel(x, 6, 0.4, 0.5);
    blob(x, 122, r, 0.06, 6); x.fillStyle = '#e59b78'; x.fill(); blob(x, 108, r, 0.05, 6); const g = x.createRadialGradient(22, 26, 10, 0, 0, 112); g.addColorStop(0, '#5b2732'); g.addColorStop(1, '#2a1022'); x.fillStyle = g; x.fill();
  },
  tubes(x, r) {
    const t = []; for (let k = 0; k < 9; k++) t.push([Math.cos(k * 2.4) * (k ? 60 + k * 11 : 0), Math.sin(k * 2.4) * (k ? 60 + k * 11 : 0), 36 + r() * 24]);
    t.sort((a, b) => a[2] - b[2]);
    for (const [cx, cy, q] of t) { for (let i = 0; i < 9; i++) dot(x, cx * (0.72 + i * 0.031), cy * (0.72 + i * 0.031), q * (0.86 + i * 0.015), i % 2 ? '#c4920f' : '#b58209'); dot(x, cx, cy, q, '#f7cf3c'); dot(x, cx - 3, cy - 3, q * 0.8, '#ffe878'); dot(x, cx, cy, q * 0.6, '#6e4408'); dot(x, cx + 4, cy + 5, q * 0.46, '#8f5e10'); }
    bevel(x, 5, 0.4, 0.45);
  },
  leaf(x, r) {
    dot(x, 0, 0, 90, '#5c3a2e');
    for (let k = 0; k < 26; k++) {
      const a = k * 2.4, d = 172 * Math.sqrt(1 - k / 26), q = 72 - k * 0.6; x.save(); x.translate(Math.cos(a) * d, Math.sin(a) * d); x.rotate(a);
      x.beginPath(); for (let i = 0; i <= 30; i++) { const b = -1.7 + i / 30 * 3.4, e = q * (0.93 + 0.08 * Math.sin(b * 9 + k)); x.lineTo(Math.cos(b) * e - 16, Math.sin(b) * e); }
      x.closePath(); const g = x.createRadialGradient(-16, 0, 6, -16, 0, q); g.addColorStop(0, '#5c3a2e'); g.addColorStop(0.75, '#c07a52'); g.addColorStop(1, '#f6d3a4'); x.fillStyle = g; x.shadowColor = 'rgba(30,14,40,.6)'; x.shadowBlur = 9; x.shadowOffsetX = x.shadowOffsetY = 4; x.fill(); x.restore();
    }
    bevel(x, 4, 0.35, 0.4);
  },
  ray(x) {                                        // southern stingray, points right
    const g = x.createRadialGradient(-10, -20, 10, 0, 0, 190); g.addColorStop(0, '#a99a80'); g.addColorStop(0.7, '#7b6d59'); g.addColorStop(1, '#5a4f45'); x.fillStyle = g;
    x.strokeStyle = '#4f453d'; x.lineWidth = 8; x.beginPath(); x.moveTo(-70, 0); x.quadraticCurveTo(-160, 6, -245, -4); x.stroke();
    x.beginPath(); x.moveTo(150, 0); x.bezierCurveTo(110, -26, 74, -100, -10, -205); x.bezierCurveTo(-42, -190, -58, -90, -108, -26); x.quadraticCurveTo(-116, 0, -108, 26); x.bezierCurveTo(-58, 90, -42, 190, -10, 205); x.bezierCurveTo(74, 100, 110, 26, 150, 0); x.fill();
    x.strokeStyle = 'rgba(50,40,36,.4)'; x.lineWidth = 5; x.beginPath(); x.moveTo(110, 0); x.lineTo(-110, 0); x.stroke();
    x.fillStyle = '#6c5f4e'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(-102, s * 24, 26, 14, s * -0.5, 0, TAU); x.fill(); x.beginPath(); x.ellipse(78, s * 22, 15, 9, s * 0.3, 0, TAU); x.fill(); dot(x, 82, s * 23, 5, '#16121c'); }
    bevel(x, 6, 0.35, 0.4);
  },
  turtle(x) {                                     // green turtle shell and head, points right
    x.fillStyle = '#7d8a4c'; x.beginPath(); x.ellipse(170, 0, 48, 32, 0, 0, TAU); x.fill(); x.strokeStyle = 'rgba(240,232,180,.7)'; x.lineWidth = 3; for (const [a, b, q] of [[175, -14, 12], [175, 14, 12], [196, 0, 10], [152, 0, 11]]) { x.beginPath(); x.arc(a, b, q, 0, TAU); x.stroke(); } dot(x, 192, -23, 5, '#15151c'); dot(x, 192, 23, 5, '#15151c');
    x.beginPath(); x.moveTo(142, 0); x.bezierCurveTo(140, -80, 60, -122, -30, -112); x.bezierCurveTo(-110, -100, -160, -40, -172, 0); x.bezierCurveTo(-160, 40, -110, 100, -30, 112); x.bezierCurveTo(60, 122, 140, 80, 142, 0); x.fillStyle = '#5d4a24'; x.fill(); x.save(); x.clip();
    const plate = (px, py, q, sq) => { const g = x.createRadialGradient(px, py, 3, px, py, q); g.addColorStop(0, '#d2a24a'); g.addColorStop(0.6, '#8f7230'); g.addColorStop(1, '#5a5a2a'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q * sq); } x.closePath(); x.fill(); x.strokeStyle = '#ead9a0'; x.lineWidth = 3; x.stroke(); };
    for (const s of [-1, 1]) for (const px of [-96, -30, 36, 94]) plate(px, s * 66, 42, 1); for (const px of [-128, -64, 2, 68, 122]) plate(px, 0, 38, 0.95);
    x.restore(); domeLight(x, 170, 0.35, 0.5); bevel(x, 6, 0.4, 0.5);
  },
  flipper(x) { x.beginPath(); x.moveTo(0, -18); x.bezierCurveTo(50, -36, 96, -18, 112, 14); x.bezierCurveTo(80, 12, 40, 26, 0, 20); x.closePath(); x.fillStyle = '#7d8a4c'; x.fill(); x.save(); x.clip(); x.strokeStyle = 'rgba(238,230,176,.75)'; x.lineWidth = 2; for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(4 + (i % 9) * 13, -22 + (i / 9 | 0) * 14, 6.5, 0, TAU); x.stroke(); } x.restore(); bevel(x, 3, 0.4, 0.4); },
  urchin(x, r) { x.strokeStyle = '#1c1526'; for (let i = 0; i < 90; i++) { const a = i * 2.4, d = 62 + r() * 50; x.lineWidth = 2.6; x.strokeStyle = i % 5 ? '#1c1526' : '#56487a'; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); x.stroke(); } dot(x, 0, 0, 34, '#130e1c'); dot(x, -8, -10, 9, '#4a4070'); },
  starfish(x, r, v) {
    x.beginPath(); for (let i = 0; i <= 100; i++) { const a = i / 100 * TAU, d = 62 + 44 * Math.cos(a * 5) + 6 * Math.cos(a * 10); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); } x.fillStyle = v ? '#e8862e' : '#cf4f33'; x.fill();
    x.fillStyle = '#ffd99a'; for (let k = 0; k < 5; k++) for (let d = 16; d < 98; d += 13) for (const s of [-1, 0, 1]) { const a = k * TAU / 5 + s * (0.42 - d * 0.0032); dot(x, Math.cos(a) * d * (s ? .9 : 1), Math.sin(a) * d * (s ? .9 : 1), 3.6 - d * 0.015, '#ffdca4'); }
    domeLight(x, 105, 0.3, 0.35); bevel(x, 4, 0.5, 0.45);
  },
// Sargassum, drawn from photos: one thin, bare, rusty stem. Twigs come off it here and there; only they have the narrow leaves with small teeth and the round air balls.
  twig(x, r, px, py, a, len, lit, more = 1) {
    const tone = c => `rgb(${[1, 3, 5].map(i => Math.min(255, parseInt(c.slice(i, i + 2), 16) * lit) | 0)})`, LEAF = ['#b98d3c', '#cfa850', '#a27a32', '#c2ab58', '#ad7f38', '#d9b765'], pts = []; let turn = (r() - .5) * .16;
    for (let d = 0; d <= len; d += 7) { pts.push([px, py, a, d / len]); a += turn + (r() - .5) * .14; px += Math.cos(a) * 7; py += Math.sin(a) * 7; }
    const stem = (c, w, o) => { x.strokeStyle = tone(c); x.lineWidth = w; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0] + o, p[1] + o) : x.moveTo(p[0] + o, p[1] + o)); x.stroke(); }; stem('#7c431c', 3, 0); stem('#b9773a', 1, -.6);
    let side = r() < .5 ? 1 : -1;
    for (const [sx, sy, sa, t] of pts) {
      if (t < .12 || r() < .16) continue; side = -side; const end = t > .9, b = sa + (end ? (r() - .5) * .7 : side * (.5 + r() * .55)), l = (18 + r() * 17) * (1.05 - t * .25), w = l * (.075 + r() * .04), bow = (r() - .5) * 9;
      if (r() < .62) { const c = sa - side * (.6 + r() * .8), d = 7 + r() * 6, q = 3.2 + r() * 2.6, bx = sx + Math.cos(c) * d, by = sy + Math.sin(c) * d; x.strokeStyle = tone('#9a5a24'); x.lineWidth = 1.3; x.beginPath(); x.moveTo(sx, sy); x.lineTo(bx, by); x.stroke();
        const g = x.createRadialGradient(bx - q * .35, by - q * .4, q * .1, bx, by, q); g.addColorStop(0, tone('#fff2b8')); g.addColorStop(.45, tone('#dfbf68')); g.addColorStop(1, tone('#a26c28')); x.fillStyle = g; x.beginPath(); x.arc(bx, by, q, 0, TAU); x.fill(); }
      x.save(); x.translate(sx, sy); x.rotate(b); x.fillStyle = tone(LEAF[r() * 6 | 0]); x.beginPath(); x.moveTo(0, 0);
      for (const m of [1, -1]) for (let k = 1; k <= 9; k++) { const u = m > 0 ? k / 9 : 1 - k / 9, y = Math.sin(Math.PI * Math.pow(u, .75)) * w * m + bow * u * u; x.lineTo(l * u, y + m * (k % 2) * .9); }
      x.fill(); x.strokeStyle = tone('#8a5a22'); x.globalAlpha = .6; x.lineWidth = .8; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .5, bow * .2, l * .9, bow * .8); x.stroke(); x.restore();
      if (more && r() < .13 && t < .7) LIFE.twig(x, r, sx, sy, sa + side * (.6 + r() * .3), len * (.35 + r() * .2), lit * .95, 0);
    }
  },
  strand(x, r, len, gap) {                       // the stem winds slowly; some long parts of it have no twigs
    const pts = [], p1 = r() * TAU, p2 = r() * TAU; let px = -len / 2, py = 0, a = 0; for (let d = 0; d < len; d += 6) { a = .42 * Math.sin(d / len * 5.5 + p1) + .22 * Math.sin(d / len * 13 + p2); pts.push([px, py, a]); px += Math.cos(a) * 6; py += Math.sin(a) * 6; }
    const my = pts.reduce((v, p) => v + p[1], 0) / pts.length, mx = (pts[0][0] + px) / 2; for (const p of pts) { p[0] -= mx; p[1] -= my; }
    const stem = (c, w, o) => { x.strokeStyle = c; for (let i = 1; i < pts.length; i++) { x.lineWidth = w * (1 - .5 * i / pts.length); x.beginPath(); x.moveTo(pts[i - 1][0] + o, pts[i - 1][1] + o); x.lineTo(pts[i][0] + o, pts[i][1] + o); x.stroke(); } };
    let side = r() < .5 ? 1 : -1, bare = 0; const twigs = []; for (let i = 3; i < pts.length; i += 3 + r() * gap | 0) { if (bare-- > 0) continue; if (r() < .22) bare = 2; side = -side; const p = pts[i]; twigs.push([p[0], p[1], p[2] + side * (.55 + r() * .5), 32 + r() * 52]); }
    for (const [a, b, c, l] of twigs) LIFE.twig(x, r, a, b, c, l, .80 + r() * .22); stem('#6f3a18', 4.2, 0); stem('#b06c34', 1.3, -.9); const z = pts[pts.length - 1]; LIFE.twig(x, r, z[0], z[1], z[2], 34, 1);
  },
  weed(x, r) { LIFE.strand(x, r, 400, 8); bevel(x, 1, .16, .2); },
  rubble(x, r, i) {                              // small broken pieces of coral, worn by the water
    const tone = ['#d9cfbd', '#c9bba6', '#e2dccf', '#b9a994', '#d2bfae', '#cfc8ba'][i], pit = 'rgba(92,74,58,.42)', rod = (px, py, a, l, w) => { x.beginPath(); for (let k = 0; k <= 10; k++) { const t = k / 10; x.lineTo(px + Math.cos(a) * l * t - Math.sin(a) * (w * (1 - t * .35) + (r() - .5) * 2), py + Math.sin(a) * l * t + Math.cos(a) * (w * (1 - t * .35) + (r() - .5) * 2)); } for (let k = 10; k >= 0; k--) { const t = k / 10; x.lineTo(px + Math.cos(a) * l * t + Math.sin(a) * (w * (1 - t * .35) + (r() - .5) * 2), py + Math.sin(a) * l * t - Math.cos(a) * (w * (1 - t * .35) + (r() - .5) * 2)); } x.closePath(); x.fill(); };
    x.fillStyle = tone; x.lineJoin = 'round';
    if (i < 3) { rod(-48, 8, -.12 + i * .1, 92, 13 - i * 2); rod(-8, 4, i % 2 ? .9 : -.95, 40, 10 - i); if (i) rod(18, 0, i % 2 ? -.8 : .85, 27, 7); }
    else { for (let n = i === 5 ? 5 : 1; n--;) { const s = i === 5 ? 9 + r() * 10 : 40, px = i === 5 ? (r() - .5) * 78 : 0, py = i === 5 ? (r() - .5) * 78 : 0, ph = r() * 9; x.beginPath(); for (let k = 0; k < 22; k++) { const a = k / 22 * TAU, d = s * (.78 + .18 * Math.sin(a * 2 + ph) + .13 * Math.sin(a * 3 + ph * 2) + r() * .09); x.lineTo(px + Math.cos(a) * d * 1.2, py + Math.sin(a) * d * .85); } x.closePath(); x.fill(); } }
    x.globalCompositeOperation = 'source-atop'; for (let k = 0; k < 130; k++) dot(x, (r() - .5) * 110, (r() - .5) * 110, 1.2 + r() * 2.2, k % 3 ? pit : 'rgba(255,250,240,.5)'); for (let k = 0; k < 5; k++) dot(x, (r() - .5) * 90, (r() - .5) * 90, 9 + r() * 14, k % 2 ? 'rgba(150,98,92,.22)' : 'rgba(104,108,78,.24)');
    bevel(x, 5, .26, .30);
    x.globalCompositeOperation = 'destination-out'; const way = r() * TAU; for (let k = 0; k < 260; k++) { const d = 4 + r() * 62, a = way + (r() - .5) * 2.7; dot(x, Math.cos(a) * d, Math.sin(a) * d, 1.5 + r() * 5, 'rgba(0,0,0,.55)'); } x.globalCompositeOperation = 'source-over';   // sand covers one side of it
  },
  loose(x, r) { LIFE.strand(x, r, 150, 7); bevel(x, 1, .16, .2); },   // a short piece

};
// Barracuda from above: long and thin, silver sides, green-grey back with dark bars, pointed jaw, large eyes.
function drawBarracuda(x, r) {
  const L = 226, W = 23, side = t => { const u = (t + 1) / 2; return W * (u < .06 ? .26 + u : u < .72 ? .32 + .68 * Math.sin(Math.min(1, (u - .02) / .58) * Math.PI / 2) : 1 - .84 * ((u - .72) / .28) ** 1.25); };
  x.fillStyle = '#4b565a'; x.beginPath(); x.moveTo(-L + 26, 0); x.quadraticCurveTo(-L - 4, -7, -L - 24, -25); x.quadraticCurveTo(-L - 5, 0, -L - 24, 25); x.quadraticCurveTo(-L - 4, 7, -L + 26, 0); x.fill();
  x.fillStyle = 'rgba(120,136,138,.85)'; for (const q of [-1, 1]) { x.beginPath(); x.moveTo(92, q * 18); x.quadraticCurveTo(68, q * 42, 34, q * 40); x.quadraticCurveTo(56, q * 26, 62, q * 18); x.fill(); x.beginPath(); x.moveTo(-104, q * 12); x.quadraticCurveTo(-128, q * 30, -148, q * 27); x.quadraticCurveTo(-134, q * 16, -132, q * 8); x.fill(); }
  const line = q => { for (let i = 0; i <= 60; i++) { const t = 1 - i / 30; x.lineTo(t * L, q * side(t)); } };
  x.beginPath(); line(-1); for (let i = 60; i >= 0; i--) { const t = 1 - i / 30; x.lineTo(t * L, side(t)); } x.closePath();
  const g = x.createLinearGradient(0, -W, 0, W); for (const [o, c] of [[0, '#e9f0ef'], [.16, '#c3cfd0'], [.32, '#77868a'], [.5, '#4d5a5a'], [.68, '#77868a'], [.84, '#c3cfd0'], [1, '#e9f0ef']]) g.addColorStop(o, c); x.fillStyle = g; x.fill(); x.save(); x.clip();
  for (let i = 0; i < 21; i++) { const px = 112 - i * 14.6, w = 3 + r() * 2.6; for (const q of [-1, 1]) { x.strokeStyle = 'rgba(34,44,46,.40)'; x.lineWidth = w; x.beginPath(); x.moveTo(px + 3, 0); x.quadraticCurveTo(px, q * 9, px - 5, q * (15 + r() * 4)); x.stroke(); } }
  for (let i = 0; i < 9; i++) dot(x, -165 + r() * 190, (r() < .5 ? -1 : 1) * (14 + r() * 6), 2.4 + r() * 2.6, 'rgba(18,24,26,.75)');
  x.fillStyle = 'rgba(52,62,62,.55)'; x.beginPath(); x.moveTo(L, 0); x.lineTo(118, -12); x.lineTo(118, 12); x.fill();
  x.restore(); x.strokeStyle = 'rgba(24,32,34,.55)'; x.lineWidth = 1.6; for (const q of [-1, 1]) { x.beginPath(); x.moveTo(L - 5, q * 2.4); x.lineTo(152, q * 11.5); x.stroke(); }
  x.strokeStyle = 'rgba(40,50,52,.8)'; x.lineWidth = 3; x.beginPath(); x.moveTo(24, 0); x.lineTo(-8, 0); x.moveTo(-98, 0); x.lineTo(-128, 0); x.stroke();   // fins on the back, seen from above
  for (const q of [-1, 1]) { dot(x, 141, q * 13.2, 7.6, '#e8e2b8'); dot(x, 143.5, q * 13.8, 5, '#0b0e12'); dot(x, 145.4, q * 12.2, 1.5, '#fff'); }
  bevel(x, 3, .35, .35);
}
// Packs all reef life in one 4096 x 2048 picture.
// The ray, the turtle, the starfish and the weed.
function buildLife() {
  const atlas = mk(2048, 1024), g = atlas.getContext('2d'), cells = {}, r = rngFrom(4242);
  for (const [n, px, py, s, h = s] of [['ray', 0, 0, 512], ['turtle', 512, 0, 512], ['starfish', 1024, 0, 256], ['starfish', 1280, 0, 256], ['flipper', 1536, 0, 256], ...[0, 1, 2, 3].map(i => ['weed', i * 512, 768, 512, 256]), ['loose', 0, 512, 256], ['loose', 256, 512, 256], ['loose', 512, 512, 256], ...[0, 1, 2, 3, 4, 5].map(i => ['rubble', 768 + i % 3 * 128, 512 + (i / 3 | 0) * 128, 128])]) {
    const x = mk(s, h).getContext('2d'), c = cells[n] ||= []; x.translate(s / 2, h / 2); x.lineCap = x.lineJoin = 'round'; LIFE[n](x, r, c.length); g.drawImage(x.canvas, px, py); c.push([(px + 1) / 2048, (py + 1) / 1024, (px + s - 1) / 2048, (py + h - 1) / 1024]);
  }
  return { atlas, cells };
}

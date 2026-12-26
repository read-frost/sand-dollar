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
function mk(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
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
  lucine: 'White clam', ark: 'White scallop', branch: 'Bleached branch coral', finger: 'Bleached finger coral',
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
    const form = f.form = pick(r, [['tellin', 60], ['coquina', 40]]); f.pair = r() < .5; f.hue = pick(r, [[0, 26], [1, 28], [2, 26], [3, 14], [4, 8]]);
    f.kind = (form === 'tellin' ? 'sunset' : form) + (f.pair ? 's' : ''); f.name = SHELLS[f.kind]; f.group = 'shell'; f.mm = Math.round((form === 'coquina' ? 28 : 40) + 34 * r()); f.note = f.mm + '\u00a0mm';
  } else if (shell > 1) {                              // 2: plain white shell, 3: broken piece of bleached coral, 4: thin coloured shell
    f.kind = shell === 2 ? pick(r, [['lucine', 50], ['ark', 50]]) : pick(r, [['branch', 60], ['finger', 40]]);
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
// A sand dollar is three layers: H (height of the details), A (colour) and M (outline, holes, breaks).
// Light on the slopes of H and M gives the relief.
const layer = () => { const c = mk(256), x = c.getContext('2d', { willReadFrequently: true }); x.translate(128, 128); x.lineCap = x.lineJoin = 'round'; return x; };
function drawDollar(f) {
  const r = rngFrom(f.seed ^ 0x51ab), R = 98, H = layer(), A = layer(), M = layer(), S = layer(), turn = r() * TAU, w1 = r() * 9, w2 = r() * 9, six = f.kind === 'six';
  for (const x of [H, A, M, S]) x.rotate(turn);
  const base = { white: [253, 251, 247], brown: [229, 211, 182], dots: [236, 229, 214], crust: [226, 221, 209] }[f.tone];

  // Proportions are measured from photos of real ones.
  // Outline: almost round, thin edge, with small notches outside the holes
  const notch = a => { let n = 0; for (let k = 0; k < 5; k++) { const q = Math.atan2(Math.sin(a - k * TAU / 5 + Math.PI / 2), Math.cos(a - k * TAU / 5 + Math.PI / 2)); n += Math.exp(-((q / .07) ** 2)); } return n; }, na = .006 + r() * .014;
  const edge = a => R * (six ? 0.975 : 0.945 + 0.03 * Math.cos(a) ** 2) * (1 + .008 * Math.sin(a) + 0.006 * Math.sin(a * 2 + w1) + 0.004 * Math.sin(a * 7 + w2) + 0.0025 * Math.sin(a * 23 + w1) - na * notch(a) - (six ? .015 : .035) * Math.max(0, Math.sin(a)) ** 8);
  M.beginPath(); for (let i = 0; i <= 240; i++) { const a = i / 240 * TAU, e = edge(a); M.lineTo(Math.cos(a) * e, Math.sin(a) * e); } M.closePath(); M.fill();

  // Height: a very soft honeycomb of plates
  H.fillStyle = '#808080'; H.fillRect(-200, -200, 400, 400);
  const plates = .5 + r() * .7;
  for (let k = 0; k < 20; k++) for (let i = 0; i < 7; i++) {
    const a = (k + .5) * TAU / 20 - Math.PI / 2, d = .36 + (i + (k % 2) * .5) * .105, q = R * (.05 + d * .045);
    H.save(); H.rotate(a + (r() - .5) * .03); H.translate(d * R, 0); H.scale(.78, 1 + d * .35);
    const g = H.createRadialGradient(0, 0, q * .2, 0, 0, q * 1.15); g.addColorStop(0, `rgba(255,255,255,${.12 * plates})`); g.addColorStop(.7, `rgba(255,255,255,${.08 * plates})`); g.addColorStop(1, 'rgba(255,255,255,0)'); H.fillStyle = g; H.fillRect(-q * 1.2, -q * 1.2, q * 2.4, q * 2.4); H.restore();
  }
  // Flower: small, five pale petals. Each has two bands of fine lines and a smooth middle strip.
  const L = six ? 0.32 : 0.35, wide = six ? 0.070 : 0.074, C0 = 0.095, clear = .55 + r() * .6;
  for (let k = 0; k < 5; k++) {
    const len = L * R * (k === 2 || k === 3 ? 1.06 : 1), wid = t => Math.sin(Math.PI * (.11 + .73 * t)) ** .8 * wide * R, at = t => R * C0 + t * len;
    for (const x of [H, A]) { x.save(); x.rotate(k * TAU / 5 - Math.PI / 2); }
    H.fillStyle = 'rgba(0,0,0,.10)'; H.beginPath(); for (let t = 0; t <= 1.001; t += .05) H.lineTo(at(t), -wid(t)); for (let t = 1; t >= -.001; t -= .05) H.lineTo(at(t), wid(t)); H.fill();
    for (const s of [-1, 1]) {
      A.beginPath(); for (let t = 0; t <= 1.001; t += .05) A.lineTo(at(t), s * wid(t)); for (let t = 1; t >= -.001; t -= .05) A.lineTo(at(t), s * wid(t) * .34); A.closePath(); A.fillStyle = `rgba(158,142,116,${.24 * clear})`; A.fill();
      for (let t = .01; t < 1; t += .034) {
        const w = wid(t); A.strokeStyle = `rgba(112,94,70,${.30 * clear})`; A.lineWidth = .6; A.beginPath(); A.moveTo(at(t), s * w * .36); A.lineTo(at(t) + 1, s * w * .98); A.stroke();
        dot(A, at(t), s * w * .34, .5, `rgba(96,78,56,${.5 * clear})`); dot(A, at(t) + 1, s * w, .5, `rgba(96,78,56,${.38 * clear})`);
      }
      H.strokeStyle = 'rgba(0,0,0,.16)'; H.lineWidth = 1; H.beginPath(); for (let t = 0; t <= 1.001; t += .05) H.lineTo(at(t), s * wid(t)); H.stroke();
    }
    for (const x of [H, A]) x.restore();
  }
  // Centre: smooth, with four tiny pores between the petals
  for (let i = 0; i < 4; i++) { const a = i * TAU / 5 + Math.PI / 2 + TAU / 5, px = Math.cos(a) * R * .082, py = Math.sin(a) * R * .082; dot(A, px, py, .9, 'rgba(70,54,40,.7)'); }

  // Colour of the find
  const blots = (n, col, al, spread) => { for (let i = 0; i < n; i++) { const a = w1 + (r() - 0.5) * spread, d = R * (0.25 + 0.75 * r()), q = R * (0.12 + 0.42 * r()), cx = Math.cos(a) * d, cy = Math.sin(a) * d, g = A.createRadialGradient(cx, cy, 0, cx, cy, q); g.addColorStop(0, `rgba(${col},${al})`); g.addColorStop(.55, `rgba(${col},${al * .6})`); g.addColorStop(1, `rgba(${col},0)`); A.fillStyle = g; A.fillRect(-140, -140, 280, 280); } };
  if (f.tone === 'brown') { blots(9, '139,94,50', 0.24, 3); blots(5, '104,66,34', 0.2, 2); }
  if (f.tone === 'dots') {
    blots(4, '120,112,98', 0.13, 6);
    for (let c = 0; c < 6; c++) { const a = r() * TAU, d = R * Math.sqrt(r()) * 0.9, sp = R * (.1 + .3 * r()); for (let i = 0, n = 5 + r() * 15; i < n; i++) { const px = Math.cos(a) * d + (r() + r() - 1) * sp, py = Math.sin(a) * d + (r() + r() - 1) * sp, q = 0.6 + r() ** 3 * 2.7; dot(A, px, py, q + 0.8, 'rgba(66,58,50,.22)'); dot(A, px, py, q, `rgba(34,30,32,${.6 + r() * .35})`); if (r() < .4) dot(A, px + q, py + q * .5, q * .6, 'rgba(40,34,34,.6)'); } }
  }
  if (f.tone === 'crust') {
    blots(5, '150,140,120', 0.16, 6);
    for (let c = 0; c < 11; c++) {
      const a = r() * TAU, d = R * Math.sqrt(r()) * 0.95, cx = Math.cos(a) * d, cy = Math.sin(a) * d, sp = R * (0.07 + 0.2 * r());
      for (let i = 0; i < 70; i++) { const px = cx + (r() + r() - 1) * sp * 1.5, py = cy + (r() + r() - 1) * sp, q = 0.9 + r() * r() * 4; dot(H, px, py, q, 'rgba(255,255,255,.34)'); dot(A, px, py, q + .4, r() < 0.75 ? 'rgba(255,253,246,.5)' : 'rgba(186,172,148,.4)'); }
    }
    for (let i = 0; i < 4; i++) { let a = r() * TAU, px = (r() - 0.5) * R * 1.3, py = (r() - 0.5) * R * 1.3; const p = [[px, py]]; for (let k = 0; k < 18; k++) { a += (r() - 0.5) * 1.3; px += Math.cos(a) * 3; py += Math.sin(a) * 3; p.push([px, py]); } for (const [x, c, w] of [[H, 'rgba(255,255,255,.45)', 4.2], [H, 'rgba(255,255,255,.5)', 2.2], [A, 'rgba(255,253,246,.75)', 3.6]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); p.forEach(q => x.lineTo(q[0], q[1])); x.stroke(); } }
  }
  // Hairline crack on some
  if (r() < 0.2) { let a = r() * TAU, d = R; H.strokeStyle = 'rgba(0,0,0,.4)'; H.lineWidth = 0.8; H.beginPath(); for (; d > R * (.35 + .3 * r()); d -= 5) { a += (r() - .5) * .09; H.lineTo(Math.cos(a) * d, Math.sin(a) * d); } H.stroke(); }

  // Holes: narrow slots with a soft raised lip
  // Every sand dollar has five outer holes, one at each petal, and one inner hole.
  const slots = six ? [] : [[-Math.PI / 2, .65, .20, 6.9]]; for (let k = six ? 0 : 1; k < 5; k++) slots.push([k * TAU / 5 - Math.PI / 2, (six ? .61 : .64) + r() * .02, (six ? .23 : .18) + r() * .04, (six ? 5.6 : 6.4) + r()]); slots.push([Math.PI / 2, six ? .36 : .33, (six ? .17 : .25) + r() * .03, 6.4 + r()]);
  M.globalCompositeOperation = 'destination-out';
  for (const [a, d, len, w] of slots) for (const [x, c, q] of [[H, 'rgba(0,0,0,.10)', w + 5], [M, '#000', w], [S, 'rgb(74,62,54)', w + 1.5]]) { x.strokeStyle = c; x.lineWidth = q; x.beginPath(); x.moveTo(Math.cos(a) * d * R, Math.sin(a) * d * R); x.lineTo(Math.cos(a + .02) * (d + len) * R, Math.sin(a + .02) * (d + len) * R); x.stroke(); }
  // Damage: jagged cuts
  S.globalCompositeOperation = 'destination-out'; const slice = (p, turned = 0) => { for (const x of [M, S]) { x.save(); x.rotate(turned); x.fill(p); x.restore(); } };
  const bite = (a, depth, half) => {
    const p = new Path2D(); p.moveTo(Math.cos(a - half * 1.25) * R * 1.2, Math.sin(a - half * 1.25) * R * 1.2);
    for (let i = 0; i <= 18; i++) { const t = i / 18 * 2 - 1, d = R * (1 - depth * (1 - Math.abs(t) ** 2.2) + (r() - 0.5) * (depth * 0.16 + .012)), z = a + t * half; p.lineTo(Math.cos(z) * d, Math.sin(z) * d); }
    p.lineTo(Math.cos(a + half * 1.25) * R * 1.2, Math.sin(a + half * 1.25) * R * 1.2); p.lineTo(Math.cos(a) * R * 1.8, Math.sin(a) * R * 1.8); slice(p);
  };
  if (f.damage === 'chips') for (let i = 0, n = 1 + r() * 3; i < n; i++) bite(r() * TAU, 0.06 + r() * 0.12, 0.07 + r() * 0.12);
  if (f.damage === 'chunk') { bite(r() * TAU, 0.42 + r() * 0.3, 0.42 + r() * 0.3); if (r() < 0.5) bite(r() * TAU, 0.08, 0.1); }
  if (f.damage === 'half') {
    const a = r() * TAU, off = (r() - 0.35) * 0.2 * R; p = new Path2D(); p.moveTo(off, -R * 1.3);
    let b = 0; for (let y = -1.1; y <= 1.1; y += 0.045) { b = b * 0.82 + (r() - 0.5) * 7; p.lineTo(off + b, y * R); }
    p.lineTo(off, R * 1.3); p.lineTo(R * 1.6, R * 1.3); p.lineTo(R * 1.6, -R * 1.3); slice(p, a);
  }

  // Light every pixel
  const B = layer(); B.filter = 'blur(1.3px)'; B.drawImage(M.canvas, -128, -128);
  const px = x => x.getImageData(0, 0, 256, 256).data, h = px(H), al = px(A), m = px(M), b = px(B), out = mk(256).getContext('2d'), im = out.createImageData(256, 256), g = grain(), go = (r() * 65536) | 0, gs = { white: .10, brown: .16, dots: .15, crust: .3 }[f.tone], ns = (f.seed % 9999) | 0;
  for (let y = 1; y < 255; y++) for (let x = 1; x < 255; x++) {
    const o = y * 256 + x, p = o * 4; if (!m[p + 3]) continue;
    const G = (o + go) & 65535, dx = (h[p + 4] - h[p - 4]) / 95 + (b[p + 7] - b[p - 1]) / 420 + (g[(G + 1) & 65535] - g[(G - 1) & 65535]) * .34 * gs - (x - 128) / 1500;
    const dy = (h[p + 1024] - h[p - 1024]) / 95 + (b[p + 1027] - b[p - 1021]) / 420 + (g[(G + 256) & 65535] - g[(G - 256) & 65535]) * .34 * gs - (y - 128) / 1500;
    const lit = Math.max(0, (dx * .55 + dy * .62 + .62) / Math.sqrt(1 + dx * dx + dy * dy)) / .62;         // slope toward the upper left is bright
    const hollow = .84 + .16 * Math.min(1, h[p] / 128), n = vnoise(x / 19, y / 19, 999, ns) * .6 + vnoise(x / 6, y / 6, 999, ns + 1) * .4, k = (.36 + .60 * Math.min(1.5, lit)) * hollow * (.93 + .1 * n), t = al[p + 3] / 255, cool = Math.max(0, 1 - lit) * 9;
    for (let c = 0; c < 3; c++) im.data[p + c] = (base[c] * (1 - t) + al[p + c] * t - (1 - n) * [2, 4, 8][c]) * k + (c === 2 ? cool : 0);
    im.data[p + 3] = m[p + 3];
  }
  out.putImageData(im, 0, 0);
  thicken(out, 0.4, 0.8, f.tone === 'brown' ? '#94774f' : '#a89c88');
  out.globalCompositeOperation = 'destination-over'; out.drawImage(S.canvas, 0, 0);   // dark inside of the holes
  return out.canvas;
}

// Plain white shells and pieces of dead white coral.
function drawWhite(f) {
  const r = rngFrom(f.seed ^ 0x51a7), x = centred(256), turn = r() * TAU; x.rotate(turn); x.lineCap = x.lineJoin = 'round';
  {
    // Branches made of many small lumps: they bend, become thinner, and are rough all over.
    const lumps = [], arm = (px, py, a, len, w, deep) => {
      const n = len / 3 | 0; let bend = (r() - .5) * .05, next = .25 + r() * .2, side = r() < .5 ? 1 : -1;
      for (let i = 0; i < n; i++) { const t = i / n, q = w * (1 - .45 * t) * (.88 + r() * .24); a += bend + (r() - .5) * .10; px += Math.cos(a) * 3; py += Math.sin(a) * 3; lumps.push([px + (r() - .5) * 3, py + (r() - .5) * 3, q]);
        if (deep && t > next) { next = t + .16 + r() * .22; side = -side; arm(px, py, a + side * (.6 + r() * .5), len * (.28 + r() * .34), q * .82, deep - 1); } }
    };
    if (f.kind === 'branch') arm(-90, 0, (r() - .5) * .3, 175, 14, 2); else { const n = 3 + r() * 3 | 0; for (let i = 0; i < n; i++) arm((r() - .5) * 34, 40 + r() * 14, -Math.PI / 2 + (i - (n - 1) / 2) * .42 + (r() - .5) * .2, 62 + r() * 50, 21, r() < .4 ? 1 : 0); }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [a, b, w] of lumps) { x0 = Math.min(x0, a - w); x1 = Math.max(x1, a + w); y0 = Math.min(y0, b - w); y1 = Math.max(y1, b + w); }
    const k = Math.min(1.2, 206 / Math.hypot(x1 - x0, y1 - y0) * 1.08); x.scale(k, k); x.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    for (const [a, b, w] of lumps) dot(x, a, b, w, '#f6f1e7');
    x.save(); x.globalCompositeOperation = 'destination-out';                        // broken ends
    for (let i = 0; i < 26; i++) { const p = lumps[i % 2 ? 0 : lumps.length - 1], a = r() * TAU; dot(x, p[0] + Math.cos(a) * p[2] * 1.1, p[1] + Math.sin(a) * p[2] * 1.1, 1.5 + r() * 3.5, '#000'); }
    x.globalCompositeOperation = 'source-atop';
    for (const [a, b, w] of lumps) for (let i = 0; i < 4; i++) { const u = r() * TAU, d = Math.sqrt(r()) * w, px = a + Math.cos(u) * d, py = b + Math.sin(u) * d, q = .8 + r() * .8; dot(x, px + .7, py + .8, q + .7, 'rgba(255,255,255,.85)'); dot(x, px, py, q, 'rgba(128,116,98,.55)'); }   // the small cups of the coral animals
    for (let i = 0; i < 4; i++) dot(x, x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), 10 + r() * 14, 'rgba(176,160,128,.16)');
    x.restore(); x.scale(1 / k, 1 / k); x.rotate(-turn);  bevel(x, 7, .5, .42); bevel(x, 2.5, .4, .28); thicken(x, 2, 5, '#9a9080');
  }
  return x.canvas;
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
function relief3(at, gloss, rough, seed) {
  const S = 256, H = new Float32Array(S * S), C = new Float32Array(S * S * 5), o = [0, 0, 0, 0, 0, 0], c = mk(S).getContext('2d'), im = c.createImageData(S, S), d = im.data, g = grain(), go = seed & 65535;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; o[3] = o[4] = o[5] = 0; at(x - 128, y - 128, o); H[i] = o[3]; if (o[4] > 0) { const j = i * 5; C[j] = o[0]; C[j + 1] = o[1]; C[j + 2] = o[2]; C[j + 3] = o[4]; C[j + 4] = o[5]; H[i] += g[(i + go) & 65535] * rough; } }
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x, j = i * 5, a = C[j + 3]; if (!a) continue;
    const dx = (H[i - 1] - H[i + 1]) * .5, dy = (H[i - S] - H[i + S]) * .5, n = 1 / Math.sqrt(1 + dx * dx + dy * dy), thin = C[j + 4];
    const lit = Math.max(0, (-.44 * dx - .55 * dy + .71) * n) / .71, h = Math.max(0, (-.238 * dx - .297 * dy + .925) * n), sp = h ** 120 * gloss * .95 + h ** 16 * gloss * .20;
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
  { c: [[255, 170, 170], [255, 206, 200], [255, 240, 234]], ray: [255, 160, 150], k: .35 }             // pale pink
];
function drawValves(f, r) {
  const kind = f.form || f.kind, ark = kind === 'ark', scal = ark || kind === 'scallop', v = valve(scal ? 'scallop' : kind), two = !!f.pair, turn = f.turn ?? r() * TAU, ct = Math.cos(turn), st = Math.sin(turn), flip = r() < .5 ? -1 : 1, plain = kind === 'lucine', thin = f.shell === 4 || kind === 'tellin' ? 1 : 0;
  const inside = !two && !scal && r() < .28, fold = two ? [.12 + r() * .30, .12 + r() * .30] : [0, 0], pal = SUNSETS[f.hue ?? 3], N = ark ? 23 + (r() * 4 | 0) : scal ? 18 + (r() * 4 | 0) : 0, big = r() < .5 ? 1 : -1, streak = r() < .35;
  // place: both valves together, or one valve, in the middle of the picture
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const cf = fold.map(Math.cos), sf = fold.map(Math.sin);
  for (let k = 0; k < NA; k += 8) { const a = k / NA * TAU, X = Math.sin(a) * v.R[k], Y = -Math.cos(a) * v.R[k]; for (let s = 0; s < (two ? 2 : 1); s++) { const m = two ? s * 2 - 1 : 1, u = two ? m * (Y * cf[s] - X * sf[s] + .03) : X, w = two ? -X * cf[s] - Y * sf[s] : Y; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, w); y1 = Math.max(y1, w); } }
  if (scal) { x0 = Math.min(x0, -.46); x1 = Math.max(x1, .46); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, K = 206 / Math.hypot(x1 - x0, y1 - y0) * (two ? 1.08 : scal || kind === 'lucine' ? 1.22 : 1.08), high = (scal ? .27 : kind === 'lucine' ? .21 : .19) * K * (inside ? -.8 : 1);
  const lines = wavy(r, [[9, 1], [26, .8], [70, .7]]), fine = wavy(r, [[44, 1], [84, .8]]), rays = wavy(r, [[11, .8], [24, 1], [60, .4]]), rim = wavy(r, [[8, 1], [30, .5], [90, .3]]), ns = f.seed % 9973, chip = r() < .2 ? .15 + r() * .7 : -9, ci = (r() * 3) | 0;
  const zig = ark ? [[255, 252, 246], [226, 212, 192]] : pick(r, [[[[255, 238, 214], [212, 84, 44]], 3], [[[255, 244, 236], [150, 66, 112]], 2], [[[255, 212, 140], [206, 92, 34]], 2], [[[255, 232, 224], [214, 92, 96]], 3]]);
  return relief3((px, py, o) => {
    let X = (px * ct + py * st) * flip / K + cx, Y = (py * ct - px * st) / K + cy, side = 0;
    if (two) { side = X > 0 ? 1 : 0; const a = Math.abs(X) - .03, b = Y; Y = a * cf[side] - b * sf[side]; X = -(b * cf[side] + a * sf[side]);
      if (Math.abs(a + .03) < .045 && b > -.10 && b < .22) { const q = 1 - Math.abs(a + .03) / .045; o[0] = 120; o[1] = 78; o[2] = 40; o[3] = q * 4 + 4; o[4] = Math.min(1, q * 3) * soft(-.10, -.06, b) * soft(.22, .15, b); } }     // the dark band that holds them together
    let A = Math.atan2(X, -Y) / TAU * NA; if (A < 0) A += NA; const i = Math.min(NA - 1, A | 0), t = A - i, R = v.R[i] + (v.R[i + 1] - v.R[i]) * t, u = v.U[i] + (v.U[i + 1] - v.U[i]) * t, D = Math.hypot(X, Y);
    const fan = Math.atan2(X, Y), wave = N ? Math.cos(fan / 1.84 * N * TAU) * (1 - soft(.90, .98, Math.abs(fan))) : 0; let edge = 1 + (N ? wave * .020 : 0) - (along(rim, u) ** 3) * (.022); let bite = 0; if (chip > 0) bite = .07 * Math.exp(-(((u - chip) / .022) ** 2)) * (.7 + .6 * along(rim, (u * 5) % 1));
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
      const cs = pal.c, w = Math.min(cs.length - 1.001, Math.max(0, (g * .92 + (L - .5) * .34 + (n1 - .5) * .16) * (cs.length - 1))), q = w | 0; for (let k = 0; k < 3; k++) o[k] = cs[q][k] + (cs[q + 1][k] - cs[q][k]) * (w - q);
      mixc(o, pal.ray, soft(.46, .66, ray) * pal.k * (.45 + .55 * soft(.1, .6, g)) * (.72 + .5 * L)); mixc(o, [255, 250, 240], soft(.60, .84, L) * .42); mixc(o, [255, 252, 246], soft(.93, 1, g) * .45); if (kind === 'coquina') mixc(o, [196, 120, 170], soft(.60, .80, ray) * .25);
    }
    if (scal) {                                                                   // round ribs, narrow grooves, and many fine edges that cross them
      const rib = Math.sqrt(.5 + .5 * wave), s = soft(.02, .30, g), gl = g * 46 + wave * .35 + (n1 - .5), lip = gl - Math.floor(gl), small = .5 + .5 * Math.cos(fan / 1.84 * N * TAU * 3);
      z = (rib * 3.1 * (.45 + .55 * g) + lip * .55 * rib + small * .35) * s + (L - .5) * 1.8; const low = (1 - soft(.05, .75, rib)) * s * (ark ? .24 : .36), k = 1 - (1 - lip) * .07; o[0] *= (1 - low * .8) * k; o[1] *= (1 - low) * k; o[2] *= (1 - low * 1.1) * k;
    }
    else { z = (F - .5) * .42 + (L - .5) * 1.1; const k = 1 - (1 - F) * (plain ? .05 : .09); o[0] *= k; o[1] *= k; o[2] *= k; }
    if (inside) { z *= -.22; h += high * -.10 * soft(.80, .97, g); const k = soft(.10, .55, g) * (1 - soft(.62, .80, g)); mixc(o, [255, 252, 248], .30 + .15 * k); }   // you see the smooth inside
    o[3] = h + z + (two ? 5 : 0); o[4] = cover; o[5] = (ark ? .10 : 0) + thin * (.55 + .45 * soft(.1, .95, g)) * (1) + (scal ? .25 : 0);
  }, scal ? .30 : plain ? 1.0 : 1.25, scal ? .22 : .03, f.seed).canvas;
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
  if (f.shell > 1 && f.shell < 4 && f.group === 'coral') return drawWhite(f);
  const r = rngFrom(f.seed ^ 0x77c1), c = ({ cowrie: 1, olive: 1, moon: 1 }[f.kind] ? drawSnail : drawValves)(f, r); thicken(c.getContext('2d'), .8, 1.6, f.shell === 4 ? 'rgba(176,96,70,.55)' : '#8d7a68'); return c;
}
const drawFind = f => f.shell ? drawShell(f) : drawDollar(f);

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

(async () => {
const pic = {}; await Promise.all(Object.keys(PIX).map(async k => { const i = new Image(); i.src = PIX[k]; await i.decode(); pic[k] = i; }));   // coral and fish pictures
const $ = id => document.getElementById(id), canvas = $('sea'), dotEl = $('dot');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
if (!gl) { $('nogl').hidden = false; $('load').remove(); throw new Error('WebGL 2 is not available'); }
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (r, dt) => 1 - Math.exp(-r * dt);

// ---------- settings you can tune ----------
const W = 6400;                 // the sea repeats after this distance
const SUN = [0.62, 0.78], SUNDIR = [-.44, -.55, .71];       // shadows go this way; the sun is there. The time of day changes both, see sunMoves()
const DAYLONG = 300, light_ = { low: 0, len: 1, tint: [1, 1, 1], shade: [1, 1, 1], beam: [.75, .97, 1], scatter: [0, 0, 0], deep: [0, 0, 0] };   // DAYLONG: seconds from morning to evening
const BREATH = 19;              // seconds of air
const EYE = 560, RISE = 13, ROCK = 24;      // your height above the sand at the top, and the height of a ridge: more difference, more depth
// Swipe. All speeds are in screen pixels a second. SWIPE: how far you move for the finger's distance. DEEP: the same at the bottom, as a part of that.
// FLOW: how quickly the water lets you follow the finger (less = heavier). SOFT: how softly a push starts and turns round (less = softer). GLIDE: how fast the glide fades (less = longer). TOP: top speed. STREAK: how many swipes the same way can add 15% each to it.
const SWIPE = 0.38, DEEP = 0.66, FLOW = 5, SOFT = 18, GLIDE = 0.75, TOP = 400, STREAK = 4; let streak = 0;
// You swim forward better than sideways. SIDE: how far you go sideways, as a part of forward. HEAVY: how quickly a push to the side starts, as a part of forward.
const SIDE = 0.68, HEAVY = 0.58, aside = (x, y) => lerp(1, .74, x * x / (x * x + y * y || 1));
const REACH = 0.6;              // how deep you must be to uncover finds
const DOLLARS = 52, SHELLCOUNT = 22, PLAIN = 8, RUBBLE = 22;   // how many: sand dollars, coloured shells, plain white shells, pieces of white coral (128 at most)
const FINDS = DOLLARS + SHELLCOUNT + PLAIN + RUBBLE, sort = i => i < DOLLARS ? 0 : i < DOLLARS + SHELLCOUNT ? 1 : i < DOLLARS + SHELLCOUNT + PLAIN ? 2 : 3;   // 0 sand dollar, 1 shell, 2 white shell, 3 coral
const WHITE = 0.65;              // part of the sand dollars that are clean white
// Sea floor styles. k: ridge direction and spacing, warp: how wavy, look: amount of dark sand, light, where the dark sand starts. gaps: ridges break up.
const FLOOR = {
  long: { k: [14, 68], warp: 1, look: [.38, .17, .52], brown: [0.74, 0.63, 0.49] },
  soft: { k: [10, 42], warp: .7, look: [.32, .12, .46], brown: [0.78, 0.68, 0.54] },
  broken: { k: [14, 68], warp: 1.5, look: [.40, .19, .50], brown: [0.72, 0.61, 0.47], gaps: 1 },
  fine: { k: [22, 108], warp: 1.2, look: [.36, .20, .50], brown: [0.74, 0.63, 0.49] }
};
// Colours: at the surface, in the distance, pale sand, dot.
const PALE = [0.985, 0.94, 0.865], CORAL = 0.95;   // CORAL: below 1 is darker

// ---------- saved in this browser ----------
const KEY = 'sand-dollar-drift-1';
let save = { finds: [], floor: 'long', sound: true };
try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
if (!FLOOR[save.floor]) save.floor = 'long';
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };

// ---------- the map of the sea floor ----------
const N = 512, map = new Float32Array(N * N * 4), seed = (Math.random() * 1e6) | 0, R = rngFrom(seed);
const wrap = v => ((v % W) + W) % W, near = (v, c) => ((v - c + W * 1.5) % W + W) % W - W / 2;
const reefs = [];
for (let i = 0; i < 400 && reefs.length < 11; i++) {
  const q = { x: R() * W, y: R() * W, r: 130 + R() * 210, a: R() * TAU, long: 1 + R() * .55, b: [R() * TAU, R() * TAU, R() * TAU] };
  if (reefs.every(o => Math.hypot(near(o.x, q.x), near(o.y, q.y)) > o.r + q.r + 520)) reefs.push(q); else continue;
  // Large reefs have large holes. Some go down to the sand, and some to a lower floor of old rock and sand.
  q.holes = []; for (let t = 0, n = q.r < 185 ? 0 : q.r < 245 ? 1 : q.r < 295 ? 2 : 3; t < 60 && q.holes.length < n; t++) {
    const a = R() * TAU, d = Math.sqrt(R()) * q.r * .62, lx = Math.cos(a) * d * q.long, ly = Math.sin(a) * d / Math.sqrt(q.long), h = { x: lx * Math.cos(q.a) - ly * Math.sin(q.a), y: lx * Math.sin(q.a) + ly * Math.cos(q.a), r: 46 + R() * 34 + (q.r - 185) * .12, a: R() * TAU, w: 1 + R() * .45, low: q.holes.length ? !q.holes[0].low : R() < .5 };
    if (q.holes.every(o => Math.hypot(o.x - h.x, o.y - h.y) > (o.r + h.r) * 1.25)) q.holes.push(h); }
}
const step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
// The large sand bars. One current makes them all, so they are long, calm curves that lie almost parallel to each other and to the small ridges, far apart. A slow back on one side, a steeper front on the other.
// x, y: the middle, L: half of the length, (nx, ny): across, up to the high side, s: how high (1 = 15 units), bend: the curve
const bars = [], UP = Math.atan2(-68, -14), HIGH = 15;
const barAt = (q, s) => q.bend[0] * Math.sin(s / q.L * 1.7 + q.bend[1]) + q.bend[2] * Math.sin(s / q.L * 4.1 + q.bend[3]);      // where the line of the bar is, at s along it
for (let i = 0; i < 6000 && bars.length < 8; i++) {
  const a = UP + (R() + R() - 1) * .15, q = { x: R() * W, y: R() * W, L: 330 + R() * 420, nx: Math.cos(a), ny: Math.sin(a), s: .55 + R() * .45, bend: [40 + R() * 50, R() * TAU, 8 + R() * 12, R() * TAU], pts: [] };
  for (let k = -4; k <= 4; k++) { const s = q.L * k / 4, d = barAt(q, s); q.pts.push([q.x - q.ny * s + q.nx * d, q.y + q.nx * s + q.ny * d]); }
  if (q.pts.every(([x, y]) => reefs.every(o => Math.hypot(near(o.x, x), near(o.y, y)) > o.r * 1.9 + 190) && bars.every(o => o.pts.every(([u, v]) => Math.hypot(near(u, x), near(v, y)) > 880)))) bars.push(q);
}
// The nearest bar. d: distance from its line (above 0 on the high side), k: how strong (the ends run out slowly), nx, ny: the way up, wide: how wide the front is. bank() in FS_FLOOR has the same rule.
// The lines are 880 units apart, so each bar is gone at 436 units from its line, before the next one starts. Without that, the change from one to the other is a zigzag line in the sand.
function barNear(x, y) {
  let best = null; for (const q of bars) {
    const dx = near(x, q.x), dy = near(y, q.y), s = dy * q.nx - dx * q.ny, e = Math.abs(s) / q.L; if (e > 1.1) continue; const c = dx * q.nx + dy * q.ny; if (Math.abs(c) > 640) continue;
    const f = (barAt(q, s + 2) - barAt(q, s - 2)) / 4, l = Math.hypot(1, f), d = (c - barAt(q, s)) / l, k = q.s * (1 - step(.15, 1, e)) * (1 - step(330, 436, Math.abs(d)));
    if (!best || k > best.k || k === best.k && Math.abs(d) < Math.abs(best.d)) best = { q, s, d, k, nx: (q.nx + q.ny * f) / l, ny: (q.ny - q.nx * f) / l }; }
  return best;
}
let K, fl;
const bend0 = (u, v) => fl.warp * (vnoise(u * 5, v * 5, 5, seed + 3) * 15 + vnoise(u * 14, v * 14, 14, seed + 4) * 3.4 + vnoise(u * 40, v * 40, 40, seed + 5) * .9);
function buildMap() { fl = FLOOR[save.floor]; K = fl.k;
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const u = (i + .5) / N, v = (j + .5) / N, o = (j * N + i) * 4, x = u * W, y = v * W;
  let reef = 0, halo = 0, by = 0, deep_ = 0, floor_ = 0, open_ = 0;
  for (const q of reefs) {
    const dx = near(x, q.x), dy = near(y, q.y), far = Math.hypot(dx, dy) / q.r; if (far > 4.2) continue;
    // a long, bent shape with bays and points, and small rocks near it
    const c = Math.cos(q.a), n = Math.sin(q.a), lx = (dx * c + dy * n) / q.long, ly = (dy * c - dx * n) * Math.sqrt(q.long), th = Math.atan2(ly, lx), d = Math.hypot(lx, ly) / q.r / (1 + .24 * Math.sin(2 * th + q.b[0]) + .20 * Math.sin(3 * th + q.b[1]) + .10 * Math.sin(5 * th + q.b[2]));
    const e = d + (vnoise(u * 40, v * 40, 40, seed) - .5) * .8 + (vnoise(u * 90, v * 90, 90, seed + 11) - .5) * .35; reef = Math.max(reef, 1 - step(.86, 1.28, e)); deep_ = Math.max(deep_, step(90, 190, (1.07 - d) * q.r));   // deep_: far inside a large reef
    for (const h of q.holes) { const hx = dx - h.x, hy = dy - h.y; if (Math.abs(hx) > h.r * 2.2 || Math.abs(hy) > h.r * 2.2) continue; const c = Math.cos(h.a), n = Math.sin(h.a), s = Math.hypot((hx * c + hy * n) / h.w, (hy * c - hx * n) * h.w) / h.r + (vnoise(u * 52, v * 52, 52, seed + 31) - .5) * .75 + (vnoise(u * 130, v * 130, 130, seed + 32) - .5) * .32, in_ = 1 - step(.80, 1.02, s); if (in_ > open_) { open_ = in_; floor_ = h.low ? clamp(.52 + (vnoise(u * 80, v * 80, 80, seed + 33) - .5) * .60, .12, .58) : 0; } } halo = Math.max(halo, 1 - step(1.2, 2.4, d + (e - d) * .3)); by = Math.max(by, 1 - step(2.2, 2.8, d));   // the sand gets flat slowly near a reef. by: no bank stands there
  }
  if (reef > 0) { const hw = [44, 45].map(k => (vnoise(u * 100, v * 100, 100, seed + k) - .5) * .012), hole = vnoise((u + hw[0]) * 62, (v + hw[1]) * 62, 62, seed + 21) * .7 + vnoise(u * 140, v * 140, 140, seed + 22) * .3; const cut = lerp(.70, .615, deep_), u2 = u + (vnoise(u * 44, v * 44, 44, seed + 26) - .5) * .034 + (vnoise(u * 120, v * 120, 120, seed + 28) - .5) * .009, v2 = v + (vnoise(u * 44, v * 44, 44, seed + 27) - .5) * .034 + (vnoise(u * 120, v * 120, 120, seed + 29) - .5) * .009, way = Math.abs(vnoise(u2 * 26, v2 * 26, 26, seed + 23) * .7 + vnoise(u2 * 62, v2 * 62, 62, seed + 24) * .3 - .5); reef *= (1 - step(cut, cut + .07, hole)) * (1 - deep_ * step(.42, .60, vnoise(u * 18, v * 18, 18, seed + 25)) * (1 - step(.010, .040, way))); }   // holes and gaps in the rock, down to the sand
  if (open_ > 0) reef = lerp(reef, Math.min(reef, floor_), open_);
  const b = vnoise(u * 5, v * 5, 5, seed + 1) * .68 + vnoise(u * 13, v * 13, 13, seed + 2) * .32 + (vnoise(u * 37, v * 37, 37, seed + 9) - .5) * .09;
  map[o] = step(.40, .50, b) * (1 - halo) * (fl.gaps ? step(.30, .52, vnoise(u * 34, v * 34, 34, seed + 8)) : 1); map[o + 1] = bend0(u, v);
  // at a sand bar: waves on its high side, smooth sand in front of it. The waves turn slowly, from far away, until they run along the bar
  const h = barNear(x, y); if (h) { const on = step(0, .8, h.k / h.q.s), far = Math.abs(h.d), q = h.q, tk = TAU / W; map[o] = lerp(map[o], step(-20, 60, h.d) * (1 - halo), on * (1 - step(120, 420, far)));
    const own = tk * (K[0] * near(x, q.x) + K[1] * near(y, q.y)) + map[o + 1], along = bend0(wrap(q.x) / W, wrap(q.y) / W) - tk * Math.hypot(...K) * h.d; map[o + 1] += (along - own) * on * .9 * (1 - step(30, 460, far)); }
  map[o + 2] = reef; map[o + 3] = by;
} }
buildMap();
function floorAt(x, y) {
  const u = wrap(x) / W * N - .5, v = wrap(y) / W * N - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, m = n => (n + N) % N, out = [];
  for (let c = 0; c < 4; c++) { const at = (a, b) => map[(m(b) * N + m(a)) * 4 + c]; out.push(lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g)); }
  return out;
}

// ---------- WebGL ----------
const prog = (vs, fs) => {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const nme = gl.getActiveUniform(p, i).name; u[nme] = gl.getUniformLocation(p, nme); }
  return { p, u };
};
const pFloor = prog(VS_FAR, FS_FLOOR), pSpr = prog(VS_SPR, FS_SPR), pDust = prog(VS_SPR, FS_DUST), pLight = prog(VS_LIGHT, FS_LIGHT), pWater = prog(VS_FULL, FS_WATER), pBeam = prog(VS_FULL, FS_BEAM);
const tex = (unit, min, mode) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [['MIN_FILTER', min], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', mode], ['WRAP_T', mode]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v); return t; };
tex(0, gl.LINEAR, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.FLOAT, map);
{ const r = rngFrom(77), d = new Uint8Array(256 * 256 * 4); for (let i = 0; i < d.length; i++) d[i] = r() * 256; tex(4, gl.LINEAR, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); }   // random numbers for the floor
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
let gritMean = 0;
{ // sand grains: one picture that repeats every 160 units
  const G = 1024, c = document.createElement('canvas'), g = c.getContext('2d'), r = rngFrom(31); c.width = c.height = G; g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, G, G);
  for (let i = 0; i < 30000; i++) { const x = r() * G, y = r() * G, s = 2.4 + r() * r() * 3.4, v = r() < .035 ? 120 + r() * 40 : 190 + r() * 65; g.fillStyle = `rgb(${v},${v},${v})`; for (const a of x < 7 ? [x, x + G] : x > G - 7 ? [x, x - G] : [x]) for (const b of y < 7 ? [y, y + G] : y > G - 7 ? [y, y - G] : [y]) { g.beginPath(); g.ellipse(a, b, s, s * .8, x + y, 0, TAU); g.fill(); } }
  const d = g.getImageData(0, 0, 256, 256).data; for (let i = 0; i < d.length; i += 4) gritMean += d[i] / 255 / 65536;
  tex(6, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
}
{ // the rock, made one time
  const fine = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), p = prog(VS_FULL, FS_ROCK), t = tex(12, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT), fb = gl.createFramebuffer(); gl.texStorage2D(gl.TEXTURE_2D, 11, fine ? gl.RGBA16F : gl.RGBA8, 1024, 1024);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, 1024, 1024); gl.disable(gl.BLEND); gl.useProgram(p.p); gl.uniform1i(p.u.rnd, 4); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteFramebuffer(fb); gl.deleteProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
const life = buildLife(), C = life.cells;
tex(1, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, life.atlas); gl.generateMipmap(gl.TEXTURE_2D);
// Fish: skin (9), bump map and shine (10), body shapes (11). Corals: bump map (12). The parts of a bump map come as gray pictures; one small drawing puts them together.
tex(9, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic.fish); gl.generateMipmap(gl.TEXTURE_2D);
{ const p = prog(VS_FULL, FS_JOIN), fb = gl.createFramebuffer(), va = gl.createVertexArray(); gl.bindVertexArray(va); gl.useProgram(p.p); gl.disable(gl.BLEND);
  for (const [unit, w, h, ...from] of [[10, 4096, 2048, pic.fishX, pic.fishY, pic.fishS]]) {
    const t = from.map((im, i) => { const t = tex(13 + i, gl.NEAREST, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); gl.uniform1i(p.u['abc'[i]], 13 + i); return t; });
    const o = tex(unit, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texStorage2D(gl.TEXTURE_2D, 9, gl.RGBA8, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o, 0); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.generateMipmap(gl.TEXTURE_2D); t.forEach(x => gl.deleteTexture(x)); }
  gl.deleteFramebuffer(fb); gl.deleteProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
{ // skins of the corals: 16 layers. 14: colour and cut-out. 15: bump map
  const c = mk(512, 512), g = c.getContext('2d', { willReadFrequently: true }), read = (im, i) => { g.clearRect(0, 0, 512, 512); g.drawImage(im, -(i % 4) * 512, -(i >> 2) * 512); return g.getImageData(0, 0, 512, 512).data; };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); const any = gl.getExtension('EXT_texture_filter_anisotropic');
  for (const [unit, fmt, f] of [[14, gl.RGBA8, i => { const a = read(pic.skin, i), b = i === 12 || i === 13 ? read(pic.skinA, i) : null, o = new Uint8Array(a); for (let k = 3; k < o.length; k += 4) o[k] = b ? b[k - 3] : 255; return [gl.RGBA, o]; }], [15, gl.RG8, i => { const a = new Uint8Array(read(pic.skinX, i)), b = read(pic.skinY, i), o = new Uint8Array(a.length / 2); for (let k = 0; k < o.length; k += 2) { o[k] = a[k * 2]; o[k + 1] = b[k * 2]; } return [gl.RG, o]; }]]) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); for (const [k, v] of [['MIN_FILTER', gl.LINEAR_MIPMAP_LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.REPEAT], ['WRAP_T', gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl['TEXTURE_' + k], v);
    if (any) gl.texParameterf(gl.TEXTURE_2D_ARRAY, any.TEXTURE_MAX_ANISOTROPY_EXT, 2); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, fmt, 512, 512, 16); for (let i = 0; i < 16; i++) { const [k, o] = f(i); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 512, 512, 1, k, gl.UNSIGNED_BYTE, o); } gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); for (const k in pic) delete pic[k]; for (const k in PIX) delete PIX[k]; }
// models of the corals: all of them in one buffer
{ // the wide noise of the sea floor (FS_SLOW)
  const fine = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), p = prog(VS_FULL, FS_SLOW), t = gl.createTexture(), fb = gl.createFramebuffer(), A = gl.TEXTURE_2D_ARRAY; gl.activeTexture(gl.TEXTURE10); gl.bindTexture(A, t); gl.texStorage3D(A, 1, fine ? gl.RGBA16F : gl.RGBA8, 1024, 1024, 3);
  for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(A, gl['TEXTURE_' + k], gl.LINEAR); for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(A, gl['TEXTURE_' + k], gl.REPEAT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 1024, 1024); gl.useProgram(p.p); for (let i = 0; i < 3; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i); gl.uniform1i(p.u.part, i); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(p.p);
}
{ // the sand bars as a picture: distance, strength, the way up
  const M = 512, d = new Float32Array(M * M * 4); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const h = barNear((i + .5) / M * W, (j + .5) / M * W), o = (j * M + i) * 4; if (h) { d[o] = h.d; d[o + 1] = h.k; d[o + 2] = h.nx; d[o + 3] = h.ny; } }
  tex(16, gl.LINEAR, gl.REPEAT); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, M, M, 0, gl.RGBA, gl.FLOAT, d); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
}
const shapes = {}, SM = 640, smTex = gl.createTexture(), smFbo = gl.createFramebuffer(), pCoral = prog(VS_CORAL, FS_CORAL), pNet = prog(VS_CORAL, FS_CORAL.replace('#version 300 es', '#version 300 es\n#define NET 1'));
{ const d = Uint8Array.from(atob(SHAPES), c => c.charCodeAt(0)), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  let total = 0; for (const n in CORALS) for (const m of CORALS[n]) total += m[3] + m[5]; const all = new Uint16Array(total); let o = 0;
  for (const n in CORALS) shapes[n] = CORALS[n].map(([a, , b, c, b2, c2, m, h, r]) => { const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    [[3, gl.SHORT, 0], [2, gl.SHORT, 6], [2, gl.UNSIGNED_BYTE, 10], [3, gl.BYTE, 12]].forEach(([k, t, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, t, true, 16, a + at); }); gl.bindVertexArray(null); all.set(new Uint16Array(d.buffer, b, c), o); all.set(new Uint16Array(d.buffer, b2, c2), o + c); o += c + c2; return { va, first: (o - c - c2) * 2, n: c, first2: (o - c2) * 2, n2: c2, m, h, r }; });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW);
  gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, smTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM); for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE], ['COMPARE_FUNC', gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, smFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smTex, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
{ const d = new Float32Array(64 * 64 * 4); BODIES.forEach((b, i) => b.forEach((v, k) => d[i * 256 + k] = v / 10000)); tex(11, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 64, 64, 0, gl.RGBA, gl.FLOAT, d); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); }
tex(2, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texStorage2D(gl.TEXTURE_2D, 8, gl.RGBA8, 2048, 4096);
const sceneTex = tex(3, gl.LINEAR, gl.CLAMP_TO_EDGE), fbo = gl.createFramebuffer(), tallTex = tex(7, gl.LINEAR, gl.CLAMP_TO_EDGE), lightTex = tex(5, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT), lightFbo = gl.createFramebuffer(), beamTex = tex(8, gl.LINEAR, gl.CLAMP_TO_EDGE), beamFbo = gl.createFramebuffer(), dustTex = tex(17, gl.LINEAR, gl.CLAMP_TO_EDGE), dustFbo = gl.createFramebuffer();   // dust: the sand in the water, a very small picture
const F = 20, MAX = 3000, buf = new Float32Array(MAX * F), vbo = gl.createBuffer(), vao = gl.createVertexArray(), empty = gl.createVertexArray(); let count = 0;
gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW);
for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
let foot_ = 0, top_ = 0, round_ = 0, extra = 0; const tallness = (a, b, c) => { foot_ = a; top_ = b; round_ = c; };   // height of the next pictures, for the light
function quad(x, y, hw, hh, cell, r, g, b, a, rot, kind, p, atlas) {
  if (count >= MAX) return; const o = count++ * F, c = buf;
  c[o] = x; c[o + 1] = y; c[o + 2] = hw; c[o + 3] = hh; c[o + 4] = cell[0]; c[o + 5] = cell[1]; c[o + 6] = cell[2]; c[o + 7] = cell[3];
  c[o + 8] = r; c[o + 9] = g; c[o + 10] = b; c[o + 11] = a; c[o + 12] = rot; c[o + 13] = kind; c[o + 14] = p; c[o + 15] = atlas; c[o + 16] = foot_; c[o + 17] = top_; c[o + 18] = round_; c[o + 19] = extra;
}
const NOCELL = [0, 0, 1, 1];

const PHONE = matchMedia('(pointer: coarse)').matches, sun3 = { age: 9 };
const msFbo = gl.createFramebuffer(), msBuf = [0, 1, 2].map(() => gl.createRenderbuffer());
let cw = 1, ch = 1, unit = 1, resScale = clamp((save.sharp || 1) / .88, .68, 1),   // each start tries a sharper picture than the last one
  RW = 1, RH = 1, BW = 1, BH = 1, DW = 1, DH = 1;
function resize() {
  cw = canvas.clientWidth || innerWidth; ch = canvas.clientHeight || innerHeight; unit = clamp(Math.sqrt(cw * ch) / 900, 0.62, 1.5);
  const dpr = Math.min(devicePixelRatio || 1, PHONE ? 1.95 : 2) * resScale; RW = canvas.width = Math.max(2, cw * dpr | 0); RH = canvas.height = Math.max(2, ch * dpr | 0);
  gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, RW, RH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
  gl.activeTexture(gl.TEXTURE7); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, RW, RH, 0, gl.RG, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, tallTex, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  const smp = Math.min(PHONE ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES)); gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
  [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.RG8, gl.COLOR_ATTACHMENT1], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, at], i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, msBuf[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, f, RW, RH); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, msBuf[i]); }); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  BW = Math.max(2, cw / 3 | 0); BH = Math.max(2, ch / 3 | 0); gl.activeTexture(gl.TEXTURE8); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, BW, BH, 0, gl.RG, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, beamFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, beamTex, 0);
  DW = Math.max(2, cw / 4 | 0); DH = Math.max(2, ch / 4 | 0); gl.activeTexture(gl.TEXTURE17); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, DW, DH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, dustFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, dustTex, 0);
}
let stale = false; addEventListener('resize', () => stale = true); new ResizeObserver(() => { if (canvas.clientWidth !== cw || canvas.clientHeight !== ch) stale = true; }).observe(canvas); resize();   // a new size waits for the next frame, so the screen is never blank

// ---------- things in the sea ----------
const finds = [];
const byReef = (x, y) => { for (const d of [70, 150]) for (let k = 0; k < 8; k++) if (floorAt(x + Math.cos(k * TAU / 8) * d, y + Math.sin(k * TAU / 8) * d)[2] > .3) return true; return false; };
// Sand dollars and wing shells lie in the wavy sand. The other finds lie in the wavy sand or near a reef: one of four is near a reef, because that sand is about a quarter of the area. So you find them equally often in both.
// Coral: four of ten beside a reef, three in the smooth sand, three in the wavy sand.
function spot(i, away, { r, shell }) {
  let x, y, m;
  for (let t = 0; t < 400; t++) {
    x = Math.random() * W; y = Math.random() * W; m = floorAt(x, y);
    if (away && Math.hypot(near(x, me.x), near(y, me.y)) < 1500) continue;
    if (m[2] > .04 || (!shell ? m[0] < .85 : shell === 3 ? [m[0] < .6, m[0] > .3, !byReef(x, y)][[0, 2, 1, 2, 0, 2, 1, 2, 0, 1][i % 10]] : shell === 4 || i % 4 ? m[0] < .6 : !byReef(x, y))) continue;
    if (!shell) {                                 // slide on to the top of the nearest ridge
      const kx = K[0] * TAU / W, ky = K[1] * TAU / W, k2 = kx * kx + ky * ky;
      for (let s = 0; s < 6; s++) { m = floorAt(x, y); let p = (kx * x + ky * y + m[1]) % TAU; if (p > Math.PI) p -= TAU; if (p < -Math.PI) p += TAU; x = wrap(x - p * kx / k2); y = wrap(y - p * ky / k2); }
      y = wrap(y + (Math.random() + Math.random() - 1) * 34);
      if (floorAt(x, y)[0] < .8) continue;
    }
    if (finds.every((o, j) => j === i || !o || Math.hypot(near(o.x, x), near(o.y, y)) > o.r + r + 20)) return { x, y };
  }
  return { x, y };   // no free place found: use the last one
}
// Height of the sand at a place. The sea floor shader uses the same rule.
// The same noise as vn() in the shaders.
function floorHash(x, y, s) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) >>> 0; h = Math.imul(h ^ h >>> 13, 1274126177) >>> 0; h = Math.imul(h ^ h >>> 15, 2246822519) >>> 0; return ((h ^ h >>> 16) & 0xffff) / 65535; }
function floorNoise(x, y, per, s) { const i = Math.floor(x), j = Math.floor(y), m = n => (n % per + per) % per, e = t => t * t * (3 - 2 * t), f = e(x - i), g = e(y - j), h = (a, b) => floorHash(m(i + a), m(j + b), s); return lerp(lerp(h(0, 0), h(1, 0), f), lerp(h(0, 1), h(1, 1), f), g); }
// The height of a sand bar at a place, and what is near: the same rules as bank() and bankH() in FS_FLOOR. foot: where the front ends (below 0)
function bankAt(x, y) {
  const b = barNear(x, y); if (!b || b.k <= 0) return { k: 0, d: -999, nx: 0, ny: 0, h: 0, foot: 0 };
  const n1 = floorNoise(x / 640, y / 640, 10, 31), n2 = floorNoise(x / 160, y / 160, 40, 32), wide = lerp(74, 17, step(.25, .75, n1 * .45 + n2 * .55)), d = b.d + (n2 - .5) * 9, up = step(-wide, 9, d);
  return { k: b.k, d, nx: b.nx, ny: b.ny, foot: -wide, h: b.k * HIGH * (up * (1 - step(5, 270, d)) - .30 * (1 - up) * Math.exp(-Math.max(-d - wide, 0) / 90)) };
}
function ridge(x, y) { const m = floorAt(x, y); return bankAt(x, y).h + m[0] * (.5 + .5 * Math.cos((K[0] * x + K[1] * y) * TAU / W + m[1])) * RISE; }
// Choose the colour here, not in describeFind: saved finds are drawn again from their seed and must not change.
function newFind(shell) {
  const white = Math.random() < WHITE; let f;
  if (shell === 1 && Math.random() < .68) shell = 4;
  const mm = shell ? 0 : Math.round(clamp(54 + 13.5 * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random()), 22, 104));     // a bell curve: most are of medium size, very small and very large ones are rare
  const coral = shell === 3 && pick(Math.random, [['branch', 40], ['finger', 22], ['brain', 12], ['star', 11], ['rose', 9], ['fan', 6]]);
  do f = describeFind((Math.random() * 4294967295) >>> 0, shell, mm); while (shell ? coral && f.kind !== coral : (f.tone === 'white') !== white);
  return f;
}
const BIG = { branch: 1.28, finger: 1.18, fan: 1.55 };      // thin corals are a little larger in the sea, so you can see them
function placeFind(i, away) { const f = newFind(sort(i)); putFind(i, f, drawFind(f), spot(i, away, f)); }
function putFind(i, f, pic, { x, y }) {
  const px = (i % 8) * 256, py = (i / 8 | 0) * 256; f.pic = pic; f.r *= BIG[f.kind] || 1;
  gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, px, py, gl.RGBA, gl.UNSIGNED_BYTE, f.pic);
  return finds[i] = Object.assign(f, { i, x, y, h: ridge(x, y), up: 0, open: false, loose: false, fall: null, dust: .02 + .98 * Math.random() ** 1.7, cell: [(px + 1) / 2048, (py + 1) / 4096, (px + 255) / 2048, (py + 255) / 4096] });
}
// vx, vy: speed in the sea; px, py: speed on the screen; qx, qy: how fast that speed changes; cx, cy: the speed that you are going to
const me = { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0, qx: 0, qy: 0, cx: 0, cy: 0, d: 0, low: 0, head: -.6, air: 1, kick: 0 };
maze(0, 0);      // the pattern of the brain corals: make it while the game loads, not while you swim
for (let i = 0; i < FINDS; i++) placeFind(i, false);
gl.activeTexture(gl.TEXTURE2); gl.generateMipmap(gl.TEXTURE_2D);

const props = [];
const CMS = 1.9, OTHER = { starfish: [27, 4], weed: [74, 6], loose: [60, 5], rubble: [8, 1], scrap: [15, 1.6], dead: [38, 9] }, COLONY = .69, SMALL = { elkhorn: .76, staghorn: .70, rod: .74, finger: .74, plume: .85, urchin: .85 };      // CMS: one centimetre in the sea, for corals and fish. COLONY: size of the corals
// Colour of each coral, and of its tips and edges (one or more choices), and how far the water bends it.
const LOOK = { grooved: [[1.02, .98, .9]], symbrain: [[1, 1, 1], [1.05, .95, .85]], boulder: [[1, 1, 1], [1.05, 1, .92]], knobby: [[1.02, .97, .82]], greatstar: [[1.05, 1, .95], [.86, .98, .80], [1.15, .86, .72]], mountstar: [[1.05, 1, .92], [.96, 1, .86], [1.1, .95, .85]], starlet: [[1.05, 1, .95], [.92, .95, .95]], mustard: [[1, 1, 1], [.92, 1, .85]],
  lobedstar: [[1.1, 1.02, .92], [1, 1, .9]], elkhorn: [[1.06, .98, .86]], staghorn: [[1.05, .97, .86], [1.1, .95, .75]], finger: [[.88, .82, .78], [.80, .74, .88]], pillar: [[.86, .76, .58]], tubes: [[.74, .66, .84], [.70, .66, .78]], barrel: [[.70, .43, .36], [.62, .46, .46]], vase: [[.86, .56, .74]], lettuce: [[.82, .78, .72], [.95, .82, .62]], fireblade: [[1.15, .95, .55]], flower: [[1, 1, .92], [1.08, .92, .78]],
  fan: [[.76, .62, .84], [.70, .56, .78], [1.02, .88, .54]], plume: [[.74, .64, .78], [.92, .82, .66]], rod: [[.78, .66, .58]], anemone: [[.84, .84, .62]], urchin: [[1, 1, 1]] };
const SPREAD = new Set(['elkhorn', 'staghorn', 'fan', 'plume', 'rod', 'finger', 'anemone', 'urchin']);   // open corals: small fish swim between the branches
const TIP = { elkhorn: [.90, .80, .60], staghorn: [.95, .90, .80], finger: [.80, .76, .72], pillar: [.72, .64, .50], tubes: [.72, .64, .82], barrel: [.72, .50, .43], vase: [.45, .55, .85], lettuce: [.86, .78, .60], fireblade: [.97, .93, .80], plume: [.82, .72, .82], rod: [.76, .68, .60], anemone: [.72, .42, .66], urchin: [.42, .38, .50] }, BEND = { fan: 9, plume: 11, rod: 8, anemone: 4 };
const BONE = [[1.10, 1.08, 1.05], [1.0, .97, .93], [1.06, 1.0, .97], [.88, .85, .80]], DEAD = [.50, .44, .56], FRESH = [1, 1, 1.04], pick_ = a => a[R() * a.length | 0];      // old seaweed is very dark, almost purple
const prop = (n, x, y, s = 1, q) => {
  if (OTHER[n]) { const [r, h] = OTHER[n]; props.push({ n, q, x: wrap(x), y: wrap(y), r: r * s, h: h * s, w: .45 + R() * .55, cell: pick_(C[{ scrap: 'loose', dead: R() < .55 ? 'weed' : 'loose' }[n] || n]), rot: R() * TAU, c: n === 'dead' || n === 'scrap' && R() < .6 ? DEAD.map(c => c * (.8 + R() * .5)) : n === 'rubble' ? BONE[R() * 4 | 0] : FRESH, k: n === 'weed' || n === 'dead' ? 3 : n === 'starfish' ? 7 : 0, ph: R() * 9 }); const p = props[props.length - 1]; p.quiet = n === 'rubble' ? .62 : n === 'scrap' ? .74 : 0; p.slim = C.weed.includes(p.cell) ? .5 : 1; return; }
  const m = shapes[n][R() * shapes[n].length | 0], tint = LOOK[n][R() * LOOK[n].length | 0], v = .66 + R() * .46, tall = R() < .5 ? .72 + R() * .28 : 1 + R() * .5; s *= CMS * COLONY * (SMALL[n] || 1); if (m.h * s > 92) s = 92 / m.h;
  const p = { n, q, m, s, x: wrap(x), y: wrap(y), r: m.r * s, tall: Math.min(tall, 92 / (m.h * s)), h: m.h * s * Math.min(tall, 92 / (m.h * s)), rot: BEND[n] > 5 ? .6 + (R() - .5) * .9 : R() * TAU, flip: R() < .5 ? -1 : 1, tint: tint.map(c => c * v), tip: TIP[n] || [0, 0, 0], bend: BEND[n] || 0, stand: n === 'fan' ? .60 + R() * .14 : 0, ph: R() * 9, old: LAYER[n] < 7 ? R() : 0 }; if (p.stand) { p.tall = Math.min(.9 + R() * .2, 68 / (m.h * s)); p.h = m.h * s * p.tall * 1.3; } props.push(p); return p; };   // stand: a sea fan stands up on its foot
for (const q of reefs) {
  // Corals stand on the rock, whatever its shape: first a few large ones, then medium and small ones in the places between them. Some types grow in groups.
  const at = [], place = (lo, hi, rad, near_) => { let best = null, bd = -1e9; for (let t = 0, ok = 0; t < 120 && ok < 9; t++) { const a = R() * TAU, d = near_ ? near_.r + rad * (.8 + R() * .8) : Math.sqrt(R()) * q.r * 2, x = (near_ || q).x + Math.cos(a) * d, y = (near_ || q).y + Math.sin(a) * d, m = floorAt(x, y)[2]; if (m < lo || m > hi) continue; ok++; let g = 60; for (const o of at) g = Math.min(g, Math.hypot(near(o.x, x), near(o.y, y)) - (o.r + rad) * .80); g += R() * 14; if (g > bd) { bd = g; best = [x, y]; } } return bd > -4 ? best : null; };
  const grow = (n, lo, s, by) => { const o = place(lo, 1, Math.max(...shapes[n].map(m => m.r)) * CMS * COLONY * (SMALL[n] || 1) * s * .85, by); if (!o) return null; const p = prop(n, o[0], o[1], s, q); at.push(p); return p; }, area = q.r * q.r / 52900;
  const main = pick(R, [['elkhorn', 3], ['staghorn', 2], ['lobedstar', 2], ['boulder', 2]]);   // each reef has its own main coral
  for (let i = 0; i < 2 + 3 * area; i++) grow(R() < .45 ? main : pick(R, [['elkhorn', 3], ['boulder', 3], ['lobedstar', 3], ['mountstar', 3], ['staghorn', 2], ['barrel', 2]]), .55, .72 + R() * .42);
  for (let i = 0; i < 7 + 10 * area; i++) { const n = pick(R, [['grooved', 4], ['greatstar', 4], ['finger', 3], ['lettuce', 3], ['pillar', 1], ['tubes', 3], ['plume', 5], ['rod', 3], ['fan', 6], ['flower', 2]]), p = grow(n, .5, .7 + R() * .5); if (p && (n === 'fan' || n === 'plume') && R() < .6) grow(n, .45, .6 + R() * .4, p); }
  for (let i = 0; i < 14 + 19 * area; i++) grow(pick(R, [['symbrain', 5], ['starlet', 5], ['mustard', 5], ['knobby', 4], ['fireblade', 2], ['flower', 2], ['vase', 2], ['anemone', 2], ['greatstar', 1], ['finger', 1]]), .34, .7 + R() * .6);
  for (let i = 0; i < 5; i++) { const o = place(.15, .8, 20); if (o) at.push(prop('urchin', o[0], o[1], .75 + R() * .4, q)); }
  const ga = R() * TAU;                           // a bed of sargassum on one side, past a ring of clean sand
  for (let i = 0; i < 10; i++) { const a = ga + (R() + R() - 1) * 1.3, d = q.r * 1.5 + 30 + R() * 190, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d; if (floorAt(x, y)[2] < .03) prop('weed', x, y, .5 + R() * .7); }
}
for (let i = 0; i < 40; i++) prop('loose', R() * W, R() * W, .55 + R() * .6);   // loose pieces, anywhere
for (let i = 0; i < 34; i++) { prop('starfish', R() * W, R() * W, .7 + R() * .6); if (i > 13) props.pop(); }   // 14 stay; the others are only counted, so all other things keep their places
// Fields of sargassum on the open sand: long, uneven patches, thick in the middle, with old dark pieces at the edges.
const bare = (x, y, r) => floorAt(x, y)[2] < .02 && finds.every(f => Math.hypot(near(f.x, x), near(f.y, y)) > r + f.r);
for (let i = 0, made = 0; i < 200 && made < 6; i++) {
  const x = R() * W, y = R() * W, r = 170 + R() * 150, a = R() * TAU, long = 1.2 + R() * .8, ph = R() * 9; if (reefs.some(q => Math.hypot(near(q.x, x), near(q.y, y)) < q.r * 1.6 + r + 160)) continue; made++; const first = props.length;
  for (let k = 0, n = r * .075; k < n; k++) { const t = R() * TAU, d = Math.sqrt(R()) * r * (.75 + .3 * Math.sin(t * 2 + ph) + .2 * Math.sin(t * 3 + ph * 2)), u = Math.cos(t) * d * long, v = Math.sin(t) * d / long * 1.3, px = x + u * Math.cos(a) - v * Math.sin(a), py = y + u * Math.sin(a) + v * Math.cos(a), s = (.60 + R() * .70) * (1.15 - d / r * .4); if (bare(px, py, 30 * s)) prop('weed', px, py, s); }
  for (const p of props.slice(first)) p.rot = a + (R() - .5) * .8 + (R() < .5 ? Math.PI : 0);   // the mats lie along the field, like a carpet
  for (let k = 0; k < 9; k++) { const t = R() * TAU, d = r * (.8 + R() * .7), px = x + Math.cos(t) * d * long, py = y + Math.sin(t) * d; if (floorAt(px, py)[2] < .02) prop('dead', px, py, .4 + R() * .6); }
}
// Behind a hard bank of sand the water is quiet, so seaweed and broken coral collect there.
for (let i = 0, made = 0; i < 50000 && made < bars.length * 17; i++) {
  if (!bars.length) break; const q = bars[R() * bars.length | 0], s0 = (R() * 2 - 1) * q.L * .7, c0 = barAt(q, s0) - 10 - R() * 100, x = wrap(q.x - q.ny * s0 + q.nx * c0), y = wrap(q.y + q.nx * s0 + q.ny * c0), m = floorAt(x, y); if (m[2] > .02) continue;
  const { k: hard, d, nx, ny, foot } = bankAt(x, y); if (hard < .35 || d > foot + 6 || d < foot - 26) continue; made++;
  const line = Math.atan2(nx, -ny); for (let k = 2 + R() * 4 | 0; k--;) { const a = (R() + R() - 1) * 46, b = (R() - .5) * 9, px = x + Math.cos(line) * a + nx * b, py = y + Math.sin(line) * a + ny * b, w = R(); prop(w < .56 ? 'rubble' : w < .84 ? 'scrap' : 'dead', px, py, w < .56 ? .24 + R() ** 3 * .62 : w < .84 ? .42 + R() * .5 : .3 + R() * .35); props[props.length - 1].rot = line + (R() - .5) * 1.4; if (w >= .84) props[props.length - 1].held = 1; }
}
// Small things in the wavy sand. The water rolls them into the dips between the ridges, often some together.
const dip = (x, y) => { const m = floorAt(x, y), k = TAU / W, l = Math.hypot(...K), ph = (K[0] * x + K[1] * y) * k + m[1], d = Math.atan2(Math.sin(Math.PI - ph), Math.cos(Math.PI - ph)) * .8 / (k * l); return [x + K[0] / l * d, y + K[1] / l * d]; };
for (let i = 0; i < 640; i++) { let x = R() * W, y = R() * W; const m = floorAt(x, y); if (m[2] > .02 || m[0] < .4 && R() < .82) continue;
  if (m[0] > .4 && R() < .75) [x, y] = dip(x, y);
  for (let k = 2 + R() ** 2 * 9 | 0; k--;) { const a = R() * TAU, d = Math.sqrt(R()) * 34; prop('rubble', x + Math.cos(a) * d * 1.4, y + Math.sin(a) * d * .7, .20 + R() ** 3 * .62); }
  if (R() < .22) prop('scrap', x + R() * 30, y + R() * 30, .34 + R() * .42); }
for (let i = 0; i < 46; i++) { const x = R() * W, y = R() * W; if (floorAt(x, y)[2] < .02) { prop('dead', x, y, .35 + R() * .7); if (R() < .5) prop('dead', x + 40 * R(), y + 40 * R(), .3 + R() * .3); } }
for (const p of props) { p.b = ROCK * .9 * step(.25, .65, floorAt(p.x, p.y)[2]); p.sand = p.b < 2; if (!p.m) p.b += bankAt(p.x, p.y).h; }   // height of the rock that it stands on
const corals3 = props.filter(p => p.m).sort((a, b) => a.n < b.n ? -1 : 1), FLAT = ['rubble', 'scrap', 'loose', 'starfish', 'weed', 'dead'], flats = props.filter(p => !p.m).sort((a, b) => FLAT.indexOf(a.n) - FLAT.indexOf(b.n));   // small things lie below the seaweed

// Height of the corals, on a grid: 0 only the solid ones, 1 all of them. Swimmers use it to stay above.
const HG = 512, tops = [new Float32Array(HG * HG), new Float32Array(HG * HG)];
for (const p of corals3) { const c = W / HG, open_ = SPREAD.has(p.n), r = p.r * (open_ ? .95 : .8), n = Math.ceil(r / c) + 1, gx = Math.round(p.x / c), gy = Math.round(p.y / c); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) * c / r; if (d > 1) continue; const h = p.b + p.h * (open_ ? 1 : Math.sqrt(1 - d * d * .8)), o = (gy + j + HG) % HG * HG + (gx + i + HG) % HG; tops[1][o] = Math.max(tops[1][o], h); if (!open_) tops[0][o] = Math.max(tops[0][o], h); } }
const over = (x, y, kind) => tops[kind][Math.floor(wrap(y) / W * HG) % HG * HG + Math.floor(wrap(x) / W * HG) % HG];
const rise = (s, base, r, dt) => { let to = Math.max(base, ROCK * .9 * step(.25, .65, floorAt(s.x, s.y)[2]) + 14); for (const [a, d] of [[0, 0], [0, 1], [.7, 1], [-.7, 1], [1.57, .8], [-1.57, .8], [0, 1.8], [.4, 1.8], [-.4, 1.8], [3.1, .5]]) { const h = over(s.x + Math.cos(s.a + a) * r * d, s.y + Math.sin(s.a + a) * r * d, 1); if (h) to = Math.max(to, h + 12); } s.z += (to - s.z) * ease(to > s.z ? 2.6 : .7, dt); };   // large swimmers look in front of them and go up in time
const swimmers = [], bits = [], fishes = makeFish({ R, W, wrap, near, over, clamp, lerp, ease, step, floorAt, reefs, props, me, bits, ROCK, bitten: f => { const x = near(f.x, me.x), y = near(f.y, me.y); crunch(x * view.c + y * view.s, Math.hypot(x, y)); } }), schools = fishes.groups;
for (let i = 0; i < 5; i++) { const s = { n: 'ray', x: R() * W, y: R() * W, a: R() * TAU, v: 42, ph: R() * 9, z: 14, r: 74 }; if (!i) swimmers.push(s); }   // only one: it is rare
// Waves on the water, for the light on the sea floor: [turns across the tile in x and y, speed, start, strength].
const TILE = W / 8, LS = 384, GRID = 110, NW = 12, WAVES = Array.from({ length: NW }, (_, i) => {
  const n = 4.6 + 8 * i / (NW - 1), a = i * 2.39996 + .4, x = Math.round(Math.cos(a) * n), y = Math.round(Math.sin(a) * n), k = Math.hypot(x, y) * TAU / TILE;
  return [x * TAU, y * TAU, Math.sqrt(k) * 4.6 * (.93 + R() * .14), R() * TAU, .30];
}), waveData = new Float32Array(NW * 4), waveAt = gl.getUniformLocation(pLight.p, 'wave');
const waves = t => { WAVES.forEach((w, i) => waveData.set([w[0], w[1], (w[3] - w[2] * t) % TAU, w[4]], i * 4)); return waveData; };
const gridVao = gl.createVertexArray();
{ const d = new Uint16Array(GRID * GRID * 6); let o = 0; for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const a = y * (GRID + 1) + x, b = a + GRID + 1; d.set([a, a + 1, b, b, a + 1, b + 1], o); o += 6; }
  gl.bindVertexArray(gridVao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE5); gl.texStorage2D(gl.TEXTURE_2D, 9, gl.R8, LS, LS); gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lightTex, 0); }
const cuda = { x: 0, y: 0, a: 0, v: 0, ph: 0, wave: .16, z: 62, L: 90 * 1.27 * 1.15 * 1.28, slim: .7, r: 92, roll: 0, turn: 0, rest: 0, dart: 0, way: 0, up: 110, goal: 150, stay: 12, dull: 1 }, STARE = 270, CLOSE = 165;   // STARE: how far away it waits; CLOSE: how near you can come
for (let i = 0; i < 2; i++) swimmers.push({ n: 'turtle', x: R() * W, y: R() * W, a: R() * TAU, v: 38, ph: R() * 9, z: 80, r: 54 + R() });

function changeFloor() {
  buildMap(); gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.FLOAT, map); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  finds.forEach((f, i) => { Object.assign(f, spot(i, false, f), { open: false, up: 0 }); f.h = ridge(f.x, f.y); });
}
// Start on ridges, beside a reef.
{ let best = -1; for (const q of reefs) for (let k = 0; k < 40; k++) { const a = k / 40 * TAU, d = q.r * 1.5 + 230, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d; let v = 0; for (let s = 0; s < 9; s++) v += floorAt(x + (s % 3 - 1) * 180, y + ((s / 3 | 0) - 1) * 180)[0]; if (v > best) { best = v; me.x = wrap(x); me.y = wrap(y); me.head = a + Math.PI; } } }
{ const a = R() * TAU; cuda.x = wrap(me.x + Math.cos(a) * 900); cuda.y = wrap(me.y + Math.sin(a) * 900); }
// Small bits that float in the water, at all heights from the sand up to near your eyes: specks, thin fibres and flakes. h: 0 at the bottom, 1 near you.
const motes = Array.from({ length: 600 }, (_, i) => { const t = Math.random(), h = (i + Math.random()) / 600; return { x: Math.random() * 9e3, y: Math.random() * 9e3, h, r: .5 + Math.random() * .7, thin: t < .55 ? 1 : t < .82 ? .22 : .55, c: t < .55 ? [1, 1, .97] : t < .82 ? [.86, .84, .62] : [.93, .90, .80], a: Math.random() * TAU, w: (Math.random() - .5) * .5, p: Math.random() * 9 }; });
const place = { x: 40000, y: 40000 };   // where you are, without the jump at the end of the sea
const air = { x: Math.random() * 90000, y: Math.random() * 90000, px: null, py: 0 };   // your place below the clouds in the sky; the wind changes it too
const silt = []; let kicked = 0, fin = 1, loft = 20, plumes = 0, finX = null, finY = 0, finV = [0, 0];                    // clouds of sand that you kick up near the bottom
// The swell: each wave at the top pushes the water one way and then back. All that is loose or soft moves with it, a little later from place to place.
const swell = { on: !calm, x: .82, y: -.57, me: 0, period: 4.4 };
const swellAt = (x, y) => { if (!swell.on) return 0; const p = time * TAU / swell.period - (x * 2 + y) * TAU / W; return Math.sin(p + .35 * Math.sin(p)) * (.78 + .22 * Math.sin(time * .37)); };
const surge = (o, far) => { const w = swellAt(o.x, o.y) * far; o.sx += swell.x * w; o.sy += swell.y * w; return true; };
const bubbles = [];
// When you go down or stay there, only a few small ones come out. When you go up, you breathe out: larger ones, and more of them near the surface (up: 0 to 1).
// Small: round, they rise almost straight. Middle: a little flat, they go from side to side. Large: wide caps that shake, with small ones round them.
const putBubble = (x, y, r, wide, o) => { if (bubbles.length > 170) return; const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * wide; bubbles.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r, flat: .97 + Math.random() * .03, wob: 0, zig: 0, a: Math.random() * TAU, p: Math.random() * 9, v: .42 + Math.random() * .3, t: -Math.random() * .25, vx: (Math.random() - .5) * 26, vy: (Math.random() - .5) * 26, ...o }); };
const bubble = (x, y, up) => {
  if (!up) { for (let i = 2 + Math.random() * 5 | 0; i--;) putBubble(x, y, .38 + Math.random() ** 2.2 * .85, 9, { t: -i * .05 - Math.random() * .04 }); return; }
  if (Math.random() < .10 + .32 * up) putBubble(x, y, (6 + Math.random() ** 1.5 * 8) * (.55 + .55 * up), 14, { flat: .84 + Math.random() * .16, wob: 1 + Math.random(), zig: 8, t: 0, v: .60 + Math.random() * .24 });
  for (let i = 1 + Math.random() * 3 | 0; i--;) putBubble(x, y, 1 + Math.random() * 1.5, 20, { flat: .8 + Math.random() * .15, wob: .16 + Math.random() * .16, zig: 34 });
  for (let i = 6 + Math.random() * 9 | 0; i--;) putBubble(x, y, .36 + Math.random() ** 2 * .6, 30, { t: -Math.random() * .4, vx: (Math.random() - .5) * 60, vy: (Math.random() - .5) * 60 });
};
const puff = (f, n) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 14 + Math.random() * 46; bits.push({ x: f.x + Math.cos(a) * f.r * .7, y: f.y + Math.sin(a) * f.r * .7, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + Math.random() * 10, t: 0, T: .7 + Math.random() * .9 }); } };

// ---------- controls ----------
const keys = {}, mouse = { x: cw / 2, y: ch / 2, on: false, touch: false }; let playing = false, spaceDown = false, pad = null, swim = null, forcedUp = false, hover = null;
const ARROWS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' };
const dialogOpen = () => ['shelf', 'deck'].some(d => $(d).open && !$(d).classList.contains('away'));
addEventListener('keydown', e => {
  if (dialogOpen()) return;
  if (e.code === 'Space' || ARROWS[e.code]) {
    if (e.code === 'Space' && document.activeElement === $('bag')) $('bag').blur();
    e.preventDefault(); start(); if (e.code === 'Space') spaceDown = true; else keys[ARROWS[e.code]] = 1;
  }
});
addEventListener('keyup', e => { if (e.code === 'Space') { if (playing) e.preventDefault(); spaceDown = false; } if (ARROWS[e.code]) keys[ARROWS[e.code]] = 0; });
const letGo = () => { spaceDown = false; for (const k in keys) keys[k] = 0; pad = swim = null; mouse.on = false; $('dive').classList.remove('on'); };
addEventListener('blur', letGo); document.addEventListener('visibilitychange', letGo);
document.addEventListener('mouseleave', () => mouse.on = false);
canvas.addEventListener('contextmenu', e => e.preventDefault());

// The water is not equally deep everywhere. 0: shallow, 1: deep. The same rule as in FS_WATER. In deep water the bottom looks smaller, and you need more time to get there.
const slopes = [1, 2, 3, 4].map(() => R() * TAU), depthAt = (x, y) => { x *= TAU / W; y *= TAU / W; const v = clamp(.5 + 1.05 * (.21 * Math.sin(x + slopes[0]) + .21 * Math.sin(y + slopes[1]) + .13 * Math.sin(x - y + slopes[2]) + .07 * Math.sin(x * 2 + y + slopes[3]))); return v; };   // very long, soft slopes: from shallow to deep is about half of the sea
const FAR = .36, zoom = () => unit * Math.pow(2.35, me.d) * Math.exp(FAR * (.5 - (me.deep ?? .5)) * (1 - me.d)) * .97;
// A deep place is farther away, so it looks smaller and moves slower than a shallow place beside it. away: how much smaller the bottom is there than below you. FS_WATER does the same for the picture.
const relief = () => lerp(FAR, .14, me.d), away = (x, y) => Math.exp(relief() * (depthAt(x, y) - me.deep));
// Things above the sand look nearer: this is how much to push them out from the middle of the view.
const eye = () => EYE * unit / zoom(), lift = h => { const e = eye(); return e / (e - Math.min(h, e * .6)); };
// The camera turns slowly, so that the direction you swim becomes "up". view.a: its angle. toWorld and toScreen turn an arrow from one to the other.
// Side strokes, one after the other to the same side, add up to a faster turn. It needs many: nothing changes for the first two, and it is fastest after ten. It fades when you stop, and a stroke to the other side takes it away.
const whirl = { n: 0, t: -1e4, get k() { return step(2, 10, Math.abs(whirl.n)); }, add(v) { whirl.n = whirl.n * v < 0 ? whirl.n * Math.max(0, 1 - Math.abs(v)) : clamp(whirl.n + v, -11, 11); whirl.t = performance.now(); } };
const view = { a: 0, c: 1, s: 0, spin: 0, on: true }, TURN = 0.26, soften = a => Math.sign(a) * Math.max(0, Math.abs(a) - .12); // soften: a small angle does not turn the view
         // TURN: fastest turn, in radians each second
const toWorld = (x, y) => [x * view.c - y * view.s, x * view.s + y * view.c], toScreen = (x, y) => [x * view.c + y * view.s, y * view.c - x * view.s];
const toSea = (x, y) => { const [a, b] = toWorld((x - cw / 2) / zoom(), (y - ch / 2) / zoom()); let k = 1; for (let i = 0; i < 4; i++) k = away(me.x + a * k, me.y + b * k); return [me.x + a * k, me.y + b * k]; };
const move = (sx, sy) => { const [x, y] = toWorld(sx, sy); me.x = wrap(me.x + x / zoom()); me.y = wrap(me.y + y / zoom()); };   // screen pixels
function findAt(x, y, slack) {
  const [wx, wy] = toSea(x, y); let best = null, bd = 1e9;
  for (const f of finds) { if (f.fall) continue; const k = lift(f.h), d = Math.hypot(near(f.x, me.x) * k - near(wx, me.x), near(f.y, me.y) * k - near(wy, me.y)) - f.r; if (d < slack / zoom() && d < bd) { bd = d; best = f; } }
  return best;
}
const NEARBY = 2700; let nextMove = 0, mover = 0;   // finds farther away than this move nearer
const BARE = 14;                                  // seconds that a find stays uncovered after you leave it; then the sand covers it slowly
const open = f => { if (!f.open) { f.open = true; f.bare = BARE; puff(f, 16); sfx('sand'); } };
// Swipe: the sea floor moves with the finger (or the mouse with its button down), but slower, like in water. Let go, and you glide.
const pull = () => SWIPE * lerp(.91, DEEP, me.d), topSpeed = () => TOP * lerp(.89, .8, me.d);
// Two fingers: when they move in opposite directions, you turn on the spot. The sea floor follows the fingers, a little later, and the turn fades softly after you let go.
const fingers = new Map(), twist = { on: false, v: 0, left: 0, a: 0, two: null };
const trail = (path, e) => { path.push([e.timeStamp, e.clientX, e.clientY]); while (path.length > 2 && e.timeStamp - path[0][0] > 90) path.shift(); };
const went = path => { const a = path[0], b = path[path.length - 1]; return Math.hypot(b[1] - a[1], b[2] - a[2]); };
// The finger that swims is the one that moves. So a hand that rests on the glass, or the last finger that did not lift yet, never blocks a swipe.
const takeOver = e => {
  const f = fingers.get(e.pointerId); if (!f || f.used || twist.on || swim && swim.id === e.pointerId || Math.hypot(e.clientX - f.dx, e.clientY - f.dy) < 9 || went(f.path) < 6) return;
  if (swim && e.timeStamp - swim.path[swim.path.length - 1][0] < 70 && went(swim.path) > 5) return;      // the other finger still swims
  if (twist.two && twist.two.id === e.pointerId) twist.two = null; grab(e); Object.assign(swim, { f: null, moved: true, t: f.t, x0: f.dx, y0: f.dy, path: f.path.slice() });
};
const lineOf = () => { const [p, q] = [...fingers.values()]; return Math.atan2(q.y - p.y, q.x - p.x); };
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, dx: e.clientX, dy: e.clientY, t: performance.now(), path: [[e.timeStamp, e.clientX, e.clientY]] }); if (fingers.size === 2) { for (const f of fingers.values()) { f.x0 = f.x; f.y0 = f.y; } twist.a = lineOf(); twist.on = false; twist.left = 0; } }, true);
canvas.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; trail(f.path, e); }
}, true);
// One time for each frame, when both fingers have their new places
const twistNow = () => {
  if (fingers.size !== 2) return; let da = lineOf() - twist.a; da = Math.atan2(Math.sin(da), Math.cos(da));
  const [p, q] = [...fingers.values()], ax = p.x - p.x0, ay = p.y - p.y0, bx = q.x - q.x0, by = q.y - q.y0, same = ax * bx + ay * by > .3 * Math.hypot(ax, ay) * Math.hypot(bx, by) && Math.min(Math.hypot(ax, ay), Math.hypot(bx, by)) > 5, both = Math.min(Math.hypot(ax, ay), Math.hypot(bx, by)) > 7;
  if (!twist.on && !same && both && Math.abs(da) > .09) { twist.on = true; twist.a += da; swim = twist.two = null; streak = 0; } else if (twist.on) { twist.a += da; twist.left -= da; }
};
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => {
  const own = fingers.get(e.pointerId); if (own && t === 'pointerup' && Math.hypot(e.clientX - own.x, e.clientY - own.y) >= 1) { own.x = e.clientX; own.y = e.clientY; trail(own.path, e); follow(e); }      // a quick flick can end before its last movement was told
  const n = twist.two; if (n && n.id === e.pointerId) { twist.two = null; if (t === 'pointerup' && !twist.on && performance.now() - n.t < 450 && Math.hypot(e.clientX - n.x, e.clientY - n.y) < 12) tap(n.x, n.y, n.f || undefined); }
  if (!fingers.delete(e.pointerId)) return; if (twist.on && fingers.size < 2) { twist.on = false; twist.left = 0; for (const f of fingers.values()) f.used = true; }      // the finger that stays after a turn does not swim
}, true);
// No finger is on the glass: forget all of them, also one whose end was never told
for (const t of ['touchend', 'touchcancel']) addEventListener(t, e => { if (e.touches.length) return; fingers.clear(); swim = twist.two = null; twist.on = false; twist.left = 0; if (pad) { pad = null; dive.classList.remove('on'); } }, true);
// A push f on a glide v. Along the push you keep the faster of the two; the rest of the glide stays and only bends your way. So a new swipe never stops the old one.
const join = (v, x, y) => { const l = Math.hypot(x, y); if (l < .01) return [v[0], v[1]]; const more = Math.max(0, l - (v[0] * x + v[1] * y) / l) / l; return [v[0] + x * more, v[1] + y * more]; };
// A stroke, like with a paddle: the push (x, y) adds to the glide v and bends it your way. It never takes speed away, except when you push against the glide.
const stroke = (v, x, y) => {
  const l = Math.hypot(x, y), was = Math.hypot(v[0], v[1]); if (l < .01) return [v[0], v[1]]; const ux = x / l, uy = y / l, on = v[0] * ux + v[1] * uy, bend = 1 - .18 * Math.min(1, l / (was || 1)), go = Math.max(on, l);
  const nx = (v[0] - ux * on) * bend + ux * go, ny = (v[1] - uy * on) * bend + uy * go, now = Math.hypot(nx, ny), k = now < was && now > .01 ? lerp(1, was / now, step(-.55, -.05, on / was)) : 1; return [nx * k, ny * k];
};
const grab = e => { try { canvas.setPointerCapture(e.pointerId); } catch (_) { } swim = { f: e.pointerType === 'mouse' ? null : findAt(e.clientX, e.clientY, 22), v: [me.cx, me.cy], v0: [me.cx, me.cy], id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, t: performance.now(), moved: false, path: [[e.timeStamp, e.clientX, e.clientY]] }; };
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { if (!mouse.on && !e.clientX && !e.clientY) return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; mouse.touch = false; start(); }
  follow(e);
});
const follow = e => {
  if (e.pointerType !== 'mouse') takeOver(e);
  if (!swim || swim.id !== e.pointerId) return; const s = swim;
  if (s.moved) { s.dx += (e.clientX - s.x) * pull() * SIDE; s.dy += (e.clientY - s.y) * pull(); }
  else {                                         // a small movement is still a tap; after that, use only the part past the limit
    const x = e.clientX - s.x0, y = e.clientY - s.y0, l = Math.hypot(x, y), min = e.pointerType === 'mouse' ? 4 : 7;
    if (l > min) { s.moved = true; s.dx = x * (1 - min / l) * pull() * SIDE; s.dy = y * (1 - min / l) * pull(); }
  }
  s.x = e.clientX; s.y = e.clientY; s.path.push([e.timeStamp, s.x, s.y]); while (s.path.length > 2 && e.timeStamp - s.path[0][0] > 90) s.path.shift();
};
canvas.addEventListener('pointerdown', e => {
  start();
  if (e.pointerType === 'mouse') {
    if (e.button) return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; mouse.touch = false;
    const f = findAt(mouse.x, mouse.y, 8);
    if (f && me.d > REACH) { if (f.open && f.up > .5) return collect(f); open(f); } else if (f) showHint();
    grab(e);
  } else if (!swim) grab(e); else { try { canvas.setPointerCapture(e.pointerId); } catch (_) { } twist.two = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), f: findAt(e.clientX, e.clientY, 22) }; }
});
// A tap on empty sand: a small burst, and a cloud that grows, throws a shadow and settles again
const poke = (sx, sy) => {
  const [x, y] = toSea(sx, sy); if (floorAt(x, y)[2] > .25) return; plume(x, y, 1);
};
// Your finger lifts the sand: first a dense, small burst, then it rolls outwards, slows down, and the water carries it away to one side
const plume = (x, y, much) => {
  const way = Math.random() * TAU, far = 7 + Math.random() * 8, n = Math.round(4 * much);
  for (let i = 0; i < n && silt.length < 80; i++) { const a = way + (Math.random() - .5) * 5.2, go = (i ? 8 + Math.random() * 16 : 0) * much; silt.push({ x: wrap(x + Math.cos(a) * 3), y: wrap(y + Math.sin(a) * 3), vx: Math.cos(a) * go + Math.cos(way) * far, vy: Math.sin(a) * go + Math.sin(way) * far, r: 5 + Math.random() * 3, g: (30 + Math.random() * 22) * much, a: i ? .34 + Math.random() * .14 : .64, top: [.44, .08, .26, .12][i % 4], e: 3.6, q: 34, t: -Math.random() * .035 * Math.min(i, 3), T: 4.5 + Math.random() * 3 }); }
};
// Touch: the first tap uncovers a find, the next tap collects it.
function tap(x, y, f = findAt(x, y, 22)) {
  mouse.x = x; mouse.y = y; mouse.touch = true;
  if (!f) { if (me.d > REACH) poke(x, y); return; }
  if (me.d < REACH * .85) return showHint();
  if (f.open) collect(f); else open(f);
}
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => {
  if (!swim || swim.id !== e.pointerId) return; const s = swim; swim = null;
  if (s.moved) {                                 // speed of the last part of the swipe; it fades if the finger stopped first
    const a = s.path[0], b = s.path[s.path.length - 1], dt = Math.max(16, b[0] - a[0]) / 1000, k = pull() / dt * Math.exp(-Math.max(0, e.timeStamp - b[0] - 40) / 80) * lerp(.5, 1, clamp(Math.hypot(s.x - s.x0, s.y - s.y0) / 60));   // a very short swipe gives a small push
    let vx = (a[1] - b[1]) * k * SIDE - s.dx * GLIDE, vy = (a[2] - b[2]) * k - s.dy * GLIDE;                   // the part of the swipe that is left goes into the glide
    const l = Math.hypot(vx, vy) || 1, along = (s.v0[0] * vx + s.v0[1] * vy) / l, more = Math.max(0, along) * .7 * Math.min(1, l / 60);     // a second swipe the same way adds to the first
    streak = along > 40 && along > .8 * Math.hypot(...s.v0) ? Math.min(STREAK, streak + 1) : 0;         // more swipes the same way raise the top speed, up to a limit
    const top = topSpeed() * aside(vx, vy) * (1 + .15 * streak), v = top * Math.tanh((l + more) / top); [me.cx, me.cy] = stroke(s.v, vx / l * v, vy / l * v);
    if (l > 40) { if (Math.abs(vx) > Math.abs(vy) * .8) whirl.add(Math.sign(vx) * Math.min(1, l / 110)); else whirl.n *= .6; }
  } else if (e.pointerType !== 'mouse' && t === 'pointerup' && performance.now() - s.t < 450) tap(s.x, s.y, s.f || undefined);
  else if (e.pointerType === 'mouse' && t === 'pointerup' && me.d > REACH && !findAt(s.x, s.y, 8)) poke(s.x, s.y);
});
for (const t of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerType === 'mouse') mouse.down = t === 'pointerdown'; }, true);
// Scroll (two fingers on a trackpad, or the wheel) is a swipe on a computer: it pushes you, and then you glide. Near the top speed it adds less; against the glide it slows you first.
const roll = { t: -1e4 };
addEventListener('wheel', e => {
  if (dialogOpen()) return; e.preventDefault(); if (e.ctrlKey) return; start();
  const m = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1; let x = e.deltaX * m, y = e.deltaY * m; if (e.shiftKey && !x) { x = y; y = 0; }
  const l = Math.hypot(x, y); if (!l) return; const k = Math.min(l, 160) / l * (Math.abs(y) >= 90 && !x ? .75 : .55) * lerp(.86, .8, me.d); x *= k * SIDE; y *= k;      // a wheel makes few large steps, a trackpad many small ones
  const p = Math.hypot(x, y), along = (me.cx * x + me.cy * y) / p, top = topSpeed() * aside(x, y), more = along > 0 ? Math.max(0, 1 - (along / top) ** 2) : 1.8, side = Math.exp(-p / 260), was = Math.hypot(me.cx, me.cy);
  const ux = x / p, uy = y / p, sx = me.cx - ux * along, sy = me.cy - uy * along, go = along + p * more; me.cx = ux * go + sx * side; me.cy = uy * go + sy * side; { const now = Math.hypot(me.cx, me.cy), k = now < was && now > .01 ? lerp(1, was / now, step(-.55, -.05, along / was)) : 1; me.cx *= k; me.cy *= k; }
  if (Math.abs(x) > Math.abs(y)) whirl.add(x / 130);
  if (l > 6) roll.t = performance.now();
}, { passive: false });
// Dive button: hold it to dive. It does not move you: swipe with another finger.
const dive = $('dive');
dive.addEventListener('pointerdown', e => { start(); try { dive.setPointerCapture(e.pointerId); } catch (_) { } pad = { id: e.pointerId }; dive.classList.add('on'); e.preventDefault(); });
for (const t of ['pointerup', 'pointercancel']) dive.addEventListener(t, e => { if (pad && pad.id === e.pointerId) { pad = null; dive.classList.remove('on'); } });
dive.addEventListener('contextmenu', e => e.preventDefault());
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch'); }, true);

function start() { playing = true; }
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => audio(), true);   // sound may start only after an action
// A picture shows how to dive. It goes away after the first dive.
let hintT; function showHint() { document.body.classList.remove('dived'); clearTimeout(hintT); hintT = setTimeout(() => me.d > .5 && document.body.classList.add('dived'), 2500); }

// ---------- collect ----------
// What you collect in one dive is safe when you are back at the top. If your air runs out first, you drop it all.
const haul = [], BREAKS = .4; let dropping = [], nextDrop = 0;      // BREAKS: the chance that a dropped sand dollar breaks
function dropHaul() {
  if (!haul.length) return; dropping.push(...haul.splice(0)); const gone = new Set(dropping); save.finds = save.finds.filter(r => !gone.has(r)); store(); bag(); sfx('lost');
}
function dropOne(r) {
  const cracks = !r.h && !r.b && !gentle.has(r) && Math.random() < BREAKS, f = describeFind(r.s, r.h, r.m, r.b || cracks); f.broken = !!(r.b || cracks);
  // It takes the place of a find that is far away: a sand dollar for a sand dollar, a shell or coral for any shell or coral.
  let i = -1, far = -1; for (const o of finds) if (!sort(o.i) === !r.h && !o.fall) { const d = Math.hypot(near(o.x, me.x), near(o.y, me.y)) - (o.loose ? 1200 : 0); if (d > far) { far = d; i = o.i; } }
  if (i < 0 || far < 700) return;
  let at = null; for (let t = 0; t < 90 && !at; t++) { const a = Math.random() * TAU, d = 40 + Math.sqrt(Math.random()) * (150 + t * 6), x = wrap(me.x + Math.cos(a) * d), y = wrap(me.y + Math.sin(a) * d); if (floorAt(x, y)[2] < .04 && finds.every(o => o.i === i || Math.hypot(near(o.x, x), near(o.y, y)) > o.r + f.r + 6)) at = { x, y }; }
  if (!at) at = spot(i, false, f);
  putFind(i, f, drawFind(f), at); gl.generateMipmap(gl.TEXTURE_2D);
  f.dust = .05; f.loose = true; f.up = 1; f.fall = { t: 0, T: 3.4 + Math.random() * 2, dx: near(me.x, at.x), dy: near(me.y, at.y), top: 125, p: Math.random() * TAU, turn: (Math.random() - .5) * 5 };
  if (cracks) for (let n = 0; n < 7; n++) { const a = Math.random() * TAU; bits.push({ x: me.x, y: me.y, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50, r: 2 + Math.random() * 3, t: 0, T: 1.6 }); }
}
function collect(f) {
  if (hover === f) hover = null;
  const k = lift(f.h) * zoom() / away(f.x, f.y), at = toScreen(near(f.x, me.x) * k, near(f.y, me.y) * k), sx = cw / 2 + at[0], sy = ch / 2 + at[1], size = f.r * 1.06 * 256 / 98 * zoom() * 2 * .5;
  const r = f.shell ? { s: f.seed, h: f.shell } : { s: f.seed, h: 0, m: f.mm }; if (f.broken) r.b = 1;
  $('bag').hidden = false; save.finds.push(r); haul.push(r); store(); keepThumb(r, f.pic); puff(f, 8); sfx(f.perfect ? 'perfect' : 'collect');
  const c = f.pic, to = $('bag').getBoundingClientRect(); c.className = 'fly'; c.style.cssText = `width:${size}px;left:${sx - size / 2}px;top:${sy - size / 2}px`; document.body.append(c);
  const dx = to.left + 28 - sx, dy = to.top + to.height / 2 - sy, shrink = 44 / size;
  c.animate([{ transform: 'none' }, { transform: `translate(${dx * .25}px,${dy * .1 - 60}px) scale(1.15) rotate(12deg)`, offset: .35 }, { transform: `translate(${dx}px,${dy}px) scale(${shrink}) rotate(40deg)` }], { duration: calm ? 1 : 850, easing: 'ease-in-out' }).onfinish = () => { c.remove(); bag(true); };
  placeFind(f.i, true); gl.activeTexture(gl.TEXTURE2); gl.generateMipmap(gl.TEXTURE_2D);
}
// Small pictures of finds. Each one is drawn once and kept.
const thumbs = new Map(), thumbKey = r => r.s + ':' + r.h + (r.b ? 'b' : '');
function keepThumb(r, pic) {
  const t = mk(128), g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, 128, 128);
  thumbs.set(thumbKey(r), t); if (thumbs.size > 600) thumbs.delete(thumbs.keys().next().value); return t;
}
const thumb = r => thumbs.get(thumbKey(r)) || keepThumb(r, drawFind(describeFind(r.s, r.h, r.m, r.b)));
// The helper is a second thread. It makes the wood of the deck and the small pictures of saved finds while you play, so the bag and the deck open at once and the sea does not stop.
let loading = 1, helper = null, asked = 0; const waits = new Set();
try {
  if (typeof OffscreenCanvas !== 'undefined' && location.protocol !== 'file:') {
    helper = new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(document.querySelector('script[src^="art.js"]').src)});const M=(${DECK.maker})(mk);
onmessage=({data:q})=>{if(q.bh){const s=M.saw(q.bh);let o;do o=s.next();while(!o.done);const{bh,pics,sand}=o.value,bits=[...pics,sand,...[0,1,2,3,4].map(M.puddle)].map(c=>c.transferToImageBitmap());postMessage({bh,bits},bits);return}
const c=mk(128),g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(drawFind(describeFind(q.s,q.h,q.m,q.b)),0,0,128,128);const p=c.transferToImageBitmap();postMessage({key:q.key,p},[p])}`], { type: 'text/javascript' })));
    helper.onerror = helper.onmessageerror = () => { helper?.terminate(); helper = null; waits.clear(); };      // then the game does the work itself, in small parts
    helper.onmessage = ({ data: o }) => { if (o.bits) { if (DECK.wants(document.body.clientHeight) === o.bh) DECK.take({ bh: o.bh, pics: o.bits.slice(0, 4), sand: o.bits[4], wet: o.bits.slice(5) }); asked = 0; } else { waits.delete(o.key); if (!thumbs.has(o.key)) { thumbs.set(o.key, o.p); if (thumbs.size > 600) thumbs.delete(thumbs.keys().next().value); } } };
  }
} catch (_) { helper = null; }
(function warm() {
  const missing = () => save.finds.slice(-500).reverse().filter(r => !thumbs.has(thumbKey(r)) && !waits.has(thumbKey(r))), still = !document.hidden && !dialogOpen() && !swim && (!playing || Math.hypot(me.px, me.py) < 8);
  if (helper) {      // what is in the bag first, then the deck, then the rest; a few at a time, so new work does not wait long
    const need = missing(), high = document.body.clientHeight, first = need.filter(r => r.t == null);
    if (first.length || !DECK.wants(high)) for (const r of (first.length ? first : need).slice(0, 12 - waits.size)) { const key = thumbKey(r); if (waits.has(key)) continue; waits.add(key); helper.postMessage({ key, s: r.s, h: r.h, m: r.m, b: r.b }); }
    else if (!asked && !waits.size) helper.postMessage({ bh: asked = DECK.wants(high) });
  } else if (still) { const r = missing()[0]; if (r) thumb(r); else DECK.warm(5, document.body.clientHeight); }
  if (still && !loading) NET.warm($('net'));      // it does nothing when the net is ready
  setTimeout(warm, helper ? 120 : playing ? 300 : 90);
})();
// The button shows a small loose pile of the last finds, the newest on top.
const PILE = [[8, 8, 0], [1, 5, -24], [15, 3, 31], [4, 15, 48], [14, 14, -40], [8, 0, 12]];   // place and turn: the newest first
// A find that you put on the sand beside the deck (out) is gone when you come back.
function sweep() { if (save.finds.some(r => r.out)) { save.finds = save.finds.filter(r => !r.out); store(); } }
sweep();
// A find is in the bag until you put it on the deck. t: the minute when it came to the deck (0: long ago).
const inBag = () => save.finds.filter(r => r.t == null);
if (!save.deck) { save.deck = 1; for (const r of save.finds) r.t = 0; store(); }   // finds from before there was a deck are dry already
function bag(bump) {
  $('bag').hidden = !save.finds.length; const now = inBag(), few = now.slice(-PILE.length);
  $('last').replaceChildren(...few.map((r, i) => { const c = mk(128), [x, y, turn] = PILE[few.length - 1 - i]; c.getContext('2d').drawImage(thumb(r), 0, 0); c.style.left = x + 'px'; c.style.top = y + 'px'; c.style.transform = `rotate(${turn}deg)`; return c; }));
  if (!few.length) $('last').replaceChildren($('todeck').firstElementChild.cloneNode(true));   // the bag is empty: the button goes to the deck
  $('total').textContent = few.length ? now.length : '';
  $('bag').setAttribute('aria-label', few.length ? `Open your bag: ${now.length}` : 'Go to the deck');
  if (bump && !calm && few.length) $('last').lastChild.animate([{ scale: 1 }, { scale: 1.25 }, { scale: 1 }], 320);
}
bag();
// A blurred picture of the sea behind the collection. The blur is part of the picture, so nothing can change it while the collection is open.
function behind() {
  render(); const half = mk(cw / 2 | 0, ch / 2 | 0), w = Math.max(8, cw / 8 | 0), h = Math.max(8, ch / 8 | 0), small = mk(w, h), g = small.getContext('2d', { willReadFrequently: true });
  let q = half.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage($('sea'), 0, 0, half.width, half.height); g.imageSmoothingQuality = 'high'; g.drawImage(half, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h); let a = Float32Array.from(im.data), b = new Float32Array(a.length); const R0 = 2;
  for (let n = 0; n < 3; n++) for (const [len, rows, st, rowSt] of [[w, h, 4, w * 4], [h, w, w * 4, 4]]) {      // three soft passes, across and down
    for (let r = 0; r < rows; r++) for (let i = 0; i < len; i++) for (let c = 0; c < 3; c++) { let v = 0; for (let k = -R0; k <= R0; k++) v += a[r * rowSt + clamp(i + k, 0, len - 1) * st + c]; b[r * rowSt + i * st + c] = v / (R0 * 2 + 1); }
    [a, b] = [b, a];
  }
  for (let i = 0; i < a.length; i++) im.data[i] = i % 4 === 3 ? 255 : a[i] + Math.random(); g.putImageData(im, 0, 0);
  const c = $('behind'); c.width = half.width; c.height = half.height; q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(small, 0, 0, c.width, c.height);
}
// The collection is a net bag (net.js). You can drag a find out of it. Then it sinks to the sand when the sea moves again.
// The rows in the bag, from the top. A perfect sand dollar is white and whole.
// Tellins have the same form as one wing, so they lie with the wing shells.
const ROWS = ['Perfect sand dollars', 'White sand dollars', 'Coloured sand dollars', 'Wing shells', 'Coloured shells', 'White shells', 'Coral'], rowOf = f => ROWS[f.shell ? f.kind === 'tellin' ? 3 : [0, 4, 5, 6, 3][f.shell] : f.perfect ? 0 : f.tone === 'white' ? 1 : 2];
let filling = 0; const gentle = new WeakSet();   // gentle: finds that you let go yourself do not break
function letFall(r) { const drop = l => { const i = l.indexOf(r); if (i >= 0) l.splice(i, 1); }; drop(save.finds); drop(haul); gentle.add(r); dropping.push(r); store(); bag(); sfx('land'); }
// a soft light behind the pile while you press it
$('bag').onpointerdown = () => $('bag').classList.add('lit'); for (const e of ['pointerup', 'pointercancel', 'pointerleave']) $('bag').addEventListener(e, () => setTimeout(() => $('bag').classList.remove('lit'), 220));
$('bag').onclick = () => {
  if (!save.finds.length) return; if (!inBag().length) return toDeck(); const kindOf = r => { const f = describeFind(r.s, r.h, r.m, r.b); return { r, rad: f.r, kind: rowOf(f), sub: r.h ? f.kind : f.tone + f.damage }; }, all = inBag().map(kindOf).reverse(), count = new Map(), by = new Map();
  for (const o of all) { count.set(o.kind, (count.get(o.kind) || 0) + 1); by.has(o.kind) ? by.get(o.kind).push(o) : by.set(o.kind, [o]); }
  const groups = [...by].map(([kind, list]) => ({ kind, list })).sort((a, b) => ROWS.indexOf(a.kind) - ROWS.indexOf(b.kind)), id = ++filling, net = $('net'), need = groups.flatMap(r => r.list.slice(0, 22)).map(o => o.r).filter(r => !thumbs.has(thumbKey(r)));
  for (const o of all) o.pic = px => px > 170 ? drawFind(describeFind(o.r.s, o.r.h, o.r.m, o.r.b), 2) : thumb(o.r);
  net.setAttribute('aria-label', [...count].map(([k, n]) => `${k}: ${n}`).join(', ')); net.classList.remove('ready'); letGo(); behind(); clearTimeout(shutT); $('shelf').classList.remove('away', 'show'); if (!$('shelf').open) $('shelf').showModal();
  NET.open(net, all.length, { drop: letFall, close: shut, pull: pullBag }); $('shelf').offsetWidth; $('shelf').classList.add('show');
  // All the finds appear together, when every picture is ready.
  (function fill() { if (id !== filling || !dialogOpen()) return; const t = performance.now(); while (need.length && performance.now() - t < 24) thumb(need.shift()); if (need.length) return setTimeout(fill); NET.fill(groups, count); net.classList.add('ready'); })();
};
if (document.fonts) for (const f of ['300 46px Digits', '400 27px Digits']) document.fonts.load(f, '0').catch(() => { });      // the numbers on the deck are ready before it opens
let shutT = 0, deckT = 0;
// The deck (deck.js): here you keep all your finds. What was in the bag is put out now, and it is safe. It is dry and bleached after two hours, also when the game is closed.
const DRY = 120;
function toDeck() {
  const t = Math.round(Date.now() / 6e4), by = new Map(), d = $('deck'); for (const r of inBag()) r.t = t; haul.length = 0; store(); letGo();
  for (const r of [...save.finds].reverse()) { const f = describeFind(r.s, r.h, r.m, r.b), kind = rowOf(f), o = { r, f, rad: f.r, shell: !!r.h, pale: !r.h && f.tone === 'white', dry: clamp((t - r.t) / DRY), pic: sharp => sharp ? drawFind(f) : thumb(r) }; by.has(kind) ? by.get(kind).push(o) : by.set(kind, [o]); }
  const groups = ROWS.filter(k => by.has(k)).map(kind => ({ kind, list: by.get(kind).sort((a, b) => b.r.t - a.r.t) })); $('rail').setAttribute('aria-label', groups.map(q => `${q.kind}: ${q.list.length}`).join(', '));
  clearTimeout(deckT); d.classList.remove('away', 'show'); if (!d.open) d.showModal(); edgeColour(deckSand()); DECK.open($('rail'), groups, { sun: (([x, y], l) => { y = Math.max(y, l * .42); const k = l / Math.hypot(x, y); return [x * k, y * k]; })(SUN, light_.len), tint: (light_.s > 0 ? [1.045, .98, .915] : [1.03, .99, .95]).map(v => lerp(1, v, light_.low)) }, (q, out) => { if (out) q.out = 1; else delete q.out; store(); sfx('land'); }); d.offsetWidth; d.classList.add('show'); sfx('land'); if ($('shelf').open) shut(); bag();
}
function offDeck() { const d = $('deck'); if (!d.open || d.classList.contains('away')) return; sweep(); bag(); edgeColour(edge.sea || edge.now); d.classList.add('away'); d.classList.remove('show'); deckT = setTimeout(() => { DECK.shut(); d.close(); d.classList.remove('away'); }, calm ? 0 : 460); }
$('todeck').onclick = toDeck; $('deck').querySelector('.close').onclick = () => DECK.back() || offDeck(); $('deck').addEventListener('cancel', e => { e.preventDefault(); DECK.back() || offDeck(); });   // first the find goes back to the wood
function shut() { const d = $('shelf'); if (!d.open || d.classList.contains('away')) return; NET.leave(); pullBag(0, false); d.classList.add('away'); d.classList.remove('show'); shutT = setTimeout(() => { NET.shut(); d.close(); d.classList.remove('away'); }, calm ? 0 : 460); }   // the bag slides down and out of the screen
// Your finger pulls the bag down: it follows, and the blur behind it gets weaker. by: how far
function pullBag(by, held) { const d = $('shelf'), k = clamp(by / innerHeight * 1.25); d.classList.toggle('pull', held); $('net').style.transform = by > 0 ? `translateY(${by}px)` : ''; for (const e of [$('behind'), $('todeck'), d.querySelector('.close')]) e.style.opacity = by > 0 ? 1 - k : ''; }   // the sea moves again while the collection fades out
$('shelf').querySelector('.close').onclick = () => NET.back() || shut();   // first back to all groups, then out of the bag; a tap beside the finds also closes it (net.js)
$('shelf').addEventListener('cancel', e => { e.preventDefault(); NET.back() || shut(); });

// ---------- keys to compare styles (no menu) ----------
// 1 to 5: sea floor A to D. M: sound on or off.
addEventListener('keydown', e => {
  if (dialogOpen() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = Object.keys(FLOOR)[+e.key - 1];
  if (k) { save.floor = k; store(); changeFloor(); }
  if (e.code === 'KeyM') { save.sound = !save.sound; store(); audio(); }
});

// ---------- sound ----------
let ac, master, lapGain, crackGain, humGain, noise, loops = 0, bites = [], nextBite = 0, farBite = 2;
const toBuffer = d => { const b = ac.createBuffer(1, d.length, ac.sampleRate); b.getChannelData(0).set(d); return b; };
// You hear a parrotfish bite: louder when it is near and you are deep, from its side of the screen, duller when it is far away
function crunch(dx, dist) {
  if (!ac || !save.sound || !bites.length || ac.state !== 'running') return; const t = ac.currentTime, loud = .5 * me.d ** 1.5 * Math.exp(-dist / 330); if (loud < .012 || t < nextBite) return; nextBite = t + .7 + Math.random() * 1.8;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = bites[Math.random() * bites.length | 0]; s.playbackRate.value = .85 + Math.random() * .35; f.type = 'lowpass'; f.frequency.value = lerp(1500, 7500, Math.exp(-dist / 380)); g.gain.value = loud * (.7 + Math.random() * .5);
  s.connect(f).connect(g); if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(dx / 420, -.8, .8); g.connect(p).connect(master); } else g.connect(master); s.start();
}
function audio() {
  try {
    if (!ac) {
      if (!save.sound) return; ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const n = noise.getChannelData(0); let b = 0; for (let i = 0; i < n.length; i++) { b = b * .97 + (Math.random() * 2 - 1) * .1; n[i] = b * 1.6; } for (let i = 0; i < 4000; i++) n[i] = lerp(n[n.length - 4000 + i], n[i], i / 4000);
      // The surface and the bottom each have their own quiet sound; the depth moves you from one to the other. They are made one after the other, so the game does not stop for it.
      const loop = make => { const v = ac.createGain(); v.gain.value = 0; v.connect(master); setTimeout(() => { const s = ac.createBufferSource(); s.buffer = toBuffer(make(ac.sampleRate)); s.loop = true; s.connect(v); s.start(); }, 60 * ++loops); return v; };
      lapGain = loop(SOUND.lap); crackGain = loop(SOUND.crackle);
      { const s = ac.createBufferSource(), f = ac.createBiquadFilter(); humGain = ac.createGain(); humGain.gain.value = 0; s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 170; s.connect(f).connect(humGain).connect(master); s.start(); }
      for (let i = 0; i < 7; i++) setTimeout(() => bites.push(toBuffer(SOUND.crunch(ac.sampleRate))), 200 + i * 40);
    }
    ac.resume(); master.gain.setTargetAtTime(save.sound ? .5 : 0, ac.currentTime, .3);
  } catch (e) { }
}
const reefNear = () => { let d = 1e9; for (const q of reefs) d = Math.min(d, Math.hypot(near(q.x, me.x), near(q.y, me.y)) - (q.r || 0)); return d; };
let note = 0; function sfx(k) {
  if (!ac || !save.sound) return; const t = ac.currentTime;
  if (k === 'sand') { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 1400; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.7, t + .05); g.gain.exponentialRampToValueAtTime(.001, t + .45); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 3, .5); }
  else if (k === 'lost' || k === 'land') { const o = ac.createOscillator(), g = ac.createGain(), L = k === 'lost'; o.type = 'sine'; o.frequency.setValueAtTime(L ? 330 : 190, t); o.frequency.exponentialRampToValueAtTime(L ? 110 : 120, t + (L ? .9 : .12)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(L ? .10 : .05, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + (L ? 1 : .2)); o.connect(g).connect(master); o.start(t); o.stop(t + 1.1); }
  else { const sc = [523, 587, 659, 784, 880], b = sc[note++ % 5]; (k === 'perfect' ? [b, b * 1.25, b * 1.5, b * 2] : [b, b * 1.5]).forEach((fr, i) => { const o = ac.createOscillator(), g = ac.createGain(), a = t + i * .11; o.type = 'sine'; o.frequency.value = fr; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.22, a + .01); g.gain.exponentialRampToValueAtTime(.001, a + .9); o.connect(g).connect(master); o.start(a); o.stop(a + 1); }); }
}

// ---------- the dot ----------
const D = { x: cw / 2, y: ch / 2, vx: 0, vy: 0, s: 0, sv: 0, a: 0 };   // mouse only: touch devices have no dot

// ---------- each frame ----------
// The time of day. It goes from after sunrise to before sunset and back again, slower at both ends, so there is no night and no jump. save.day: 0 morning, 1 evening, 2 morning again
const HAZE = [[[.60, .84, .91], [.36, .80, .90], [.42, .76, .80]], [[.16, .54, .72], [.06, .50, .70], [.07, .36, .50]]];   // far water in the morning, at midday and in the evening: near the middle, and at the edge
// The phone draws a soft gradient at the top of the screen, in the colour of the page. So the page gets the average colour of the top strip of the picture: cloud shadows, reefs, sand and sun rays all count.
// The strip is made small on the graphics chip and comes back some frames later, so the game never waits for it.
const EW = 64, EH = 8, edge = { at: 0, now: [75, 188, 198], sea: null, to: null, sync: null, fbo: gl.createFramebuffer(), rb: gl.createRenderbuffer(), pbo: gl.createBuffer(), px: new Uint8Array(EW * EH * 4) };
gl.bindRenderbuffer(gl.RENDERBUFFER, edge.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, EW, EH); gl.bindFramebuffer(gl.FRAMEBUFFER, edge.fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, edge.rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
gl.bindBuffer(gl.PIXEL_PACK_BUFFER, edge.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, edge.px.length, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
function edgeRead() {   // directly after the picture is ready
  if (edge.sync) {
    const r = gl.clientWaitSync(edge.sync, 0, 0); if (r === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(edge.sync); edge.sync = null; if (r === gl.WAIT_FAILED) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, edge.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, edge.px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const c = [0, 0, 0], n = EW * EH; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += edge.px[i * 4 + k] / n; edge.to = c; if (!edge.sea) edge.sea = c;
  } else if (time > edge.at || edge.at > time + 1) {
    edge.at = time + .22; const high = Math.min(RH, Math.max(8, RH * 60 / innerHeight | 0));
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, edge.fbo); gl.blitFramebuffer(0, RH - high, RW, RH, 0, 0, EW, EH, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, edge.fbo); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, edge.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, edge.px.length, gl.STREAM_READ); gl.readPixels(0, 0, EW, EH, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); edge.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    if (edge.sea) { edge.sea = edge.sea.map((v, i) => lerp(v, edge.to[i], .7)); edgeColour(edge.sea); }   // small steps, so it does not flicker
  }
}
function edgeColour(to) {
  const c = to.map(v => Math.round(clamp(v, 0, 255))); if (Math.max(...c.map((v, i) => Math.abs(v - edge.now[i]))) < 2) return; edge.now = c; const css = `rgb(${c})`; document.body.style.backgroundColor = css;
  const old = document.querySelector('meta[name=theme-color]'); if (old) { const m = old.cloneNode(); m.content = css; old.replaceWith(m); }   // a new element: some phones look at the colour again only then
}
const deckSand = () => [235, 226, 209].map((v, i) => v * lerp(1, (light_.s > 0 ? [1.03, .97, .90] : [1.02, .99, .95])[i], light_.low));   // the dry sand of the deck
// The shafts of sunlight. Each one belongs to a place in the sea, and the waves above it move it: the water carries its top to and fro, the slope of a wave bends the light, so its foot swings, and a crest makes it bright.
// Fills shafts and swing (how far the foot of each shaft swings) and gives their number.
// RIPPLES: the swell, and two shorter waves. x, y: direction, long: length, T: seconds, carry: how far the top moves, bend: how far the foot swings, lens: how much a crest brightens.
const RIPPLES = [{ x: .82, y: -.57, long: 1500, T: 4.4, carry: 11, bend: 33, lens: .22 }, { x: .30, y: .95, long: 520, T: 2.9, carry: 7, bend: 20, lens: .24 }, { x: -.93, y: .37, long: 250, T: 1.9, carry: 3, bend: 8, lens: .20 }];
for (const r of RIPPLES) { const n = Math.hypot(r.x, r.y); r.kx = Math.round(r.x / n * W / r.long); r.ky = Math.round(r.y / n * W / r.long); }      // whole waves in the world, so there is no edge
const swing = new Float32Array(84 * 2), shafts = new Float32Array(84 * 4), chance = (x, y, k) => { let h = Math.imul(x * 73 + k * 911 + 5, 374761393) ^ Math.imul(y * 179 + 11, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function sunShafts(vw, vh, q) {
  const L = Math.hypot(vw, vh), base = Math.hypot(cw, ch) / unit, n = Math.round(W / (base * .074)), g = W / n, ox = -SUN[0] * q * .6, oy = -SUN[1] * q * .6, R = L * .56, x0 = Math.floor((me.x + ox - R) / g), x1 = Math.ceil((me.x + ox + R) / g), y0 = Math.floor((me.y + oy - R) / g), y1 = Math.ceil((me.y + oy + R) / g), now = calm ? 0 : time; let c = 0;
  for (let j = y0; j <= y1 && c < 84; j++) for (let i = x0; i <= x1 && c < 84; i++) {
    const a = (i % n + n) % n, b = (j % n + n) % n, on = chance(a, b, 1); if (on > .58) continue;
    const X = (i + chance(a, b, 2)) * g, Y = (j + chance(a, b, 3)) * g; let x = X - me.x, y = Y - me.y; const far = Math.hypot(x - ox, y - oy) / R, r = Math.hypot(x, y) / L; if (far > 1 || r < .02) continue;
    const wave = .5 + .5 * Math.sin(now * (.22 + .3 * chance(a, b, 4)) + chance(a, b, 5) * TAU), big = chance(a, b, 6), wide = clamp((big - .62) / .38), k = (.25 + .75 * chance(a, b, 7)) * (1.15 - .30 * big - .38 * wide) * wave * wave * Math.min(1, (1 - far) * 4) * Math.min(1, (r - .02) * 25); if (k < .03) continue;
    let sx = 0, sy = 0, lens = 1; if (!calm) for (const r of RIPPLES) { const p = now * TAU / r.T - (r.kx * X + r.ky * Y) * TAU / W + .5 * Math.sin(now * .31 + r.T), up = Math.sin(p), slope = Math.cos(p + .3 * up); x += r.x * r.carry * up; y += r.y * r.carry * up; sx += r.x * r.bend * slope; sy += r.y * r.bend * slope; lens += r.lens * up; }
    swing[c * 2] = sx / L; swing[c * 2 + 1] = sy / L;
    shafts.set([x / L, y / L, (.0055 + .0150 * big * big + .030 * wide) * base / L, k * lens], c++ * 4);
  }
  return c;
}
function sunMoves(dt) {
  save.day = ((save.day ?? .3) + dt / DAYLONG) % 2; const s = -.82 * Math.cos(Math.PI * save.day), low = Math.abs(s) ** 1.6, late = s > 0 ? 1 : 0, a = Math.atan2(.78, .62) + s * 1.8, len = lerp(.74, 1.7, low), z = lerp(.73, .56, low), side = Math.sqrt(1 - z * z);
  SUN[0] = Math.cos(a) * len; SUN[1] = Math.sin(a) * len; SUNDIR[0] = -Math.cos(a) * side; SUNDIR[1] = -Math.sin(a) * side; SUNDIR[2] = z; const L = light_, to = late ? [lerp(1.27, 1.20, me.d), lerp(.985, .985, me.d), lerp(.90, .87, me.d)] : [lerp(1.30, 1.16, me.d), .99, .94], cool = late ? [.80, .92, 1.05] : [.90, .98, 1.10], beam = late ? [1.10, .92, .66] : [1.0, .93, .80];
  L.low = low; L.len = len; L.s = s; for (let i = 0; i < 3; i++) { L.tint[i] = lerp(1, to[i], low); L.shade[i] = lerp(1, cool[i], low); L.beam[i] = lerp([.75, .97, 1][i], beam[i], low); L.scatter[i] = lerp(HAZE[0][1][i], HAZE[0][late * 2][i], low); L.deep[i] = lerp(HAZE[1][1][i], HAZE[1][late * 2][i], low); }
}
sunMoves(0); addEventListener('pagehide', () => store()); document.addEventListener('visibilitychange', () => document.hidden && store());
let last = performance.now(), time = 0, slow = 0, frames = 0, before = 0, settled = false, wish = 0;
function update(dt) {
  time += dt; sunMoves(dt);
  const wantDive = playing && !dialogOpen() && !forcedUp && (spaceDown || pad);
  { const to = depthAt(me.x, me.y); me.deep = me.deep == null ? to : me.deep + (to - me.deep) * ease(.7, dt); } const far_ = lerp(.72, 1.75, me.deep);   // far_: how far it is to the bottom, 1 = usual
  me.d += ((wantDive ? 1 : 0) - me.d) * ease((wantDive ? 1.1 : 1.25) / far_, dt); if (me.d < .002) me.d = 0;
  // Air
  const under = me.d > .18; me.air = clamp(me.air + (under ? -dt / BREATH : dt / 3.2));
  if (me.air <= 0 && !forcedUp) { forcedUp = true; dropHaul(); }
  if (!under && !forcedUp) haul.length = 0;              // back at the top: safe
  nextDrop -= dt; if (dropping.length && nextDrop <= 0) { dropOne(dropping.shift()); nextDrop = .13; }
  me.low += ((under ? clamp((.42 - me.air) / .42) : 0) - me.low) * ease(under ? 3 : 1.6, dt);     // the view gets dark at the edges
  if (forcedUp && me.air > .55) forcedUp = false;
  // Move
  let ax = (keys.r || 0) - (keys.l || 0), ay = (keys.d || 0) - (keys.u || 0); const kl = Math.hypot(ax, ay); if (kl > 1) { ax /= kl; ay /= kl; }
  // One continuous flow: the speed never jumps. It is worked out in small steps, so it is the same at each frame rate.
  const z = zoom(), sp = lerp(295, 175, me.d) / Math.sqrt(unit) * z, steps = Math.ceil(dt / .006), h = dt / steps; let gx = 0, gy = 0; const SX = SOFT * HEAVY;
  let fx = 0, fy = 0; const held = swim && swim.moved;
  if (held) { const a = swim.path[0], b = swim.path[swim.path.length - 1], n = Math.max(16, b[0] - a[0]) / 1000; if (performance.now() - b[0] < 60) { fx = (a[1] - b[1]) / n * pull() * .6 * SIDE; fy = (a[2] - b[2]) / n * pull() * .6; } }   // speed of the finger
  // While you swipe, swim.v is the glide that you already have. It fades slowly, also when you swipe to the side. Only the part that goes against the finger fades quickly.
  const ff = Math.hypot(fx, fy), rest = swim && performance.now() - swim.t > 260; if (held) swim.still = ff < 12 ? (swim.still || 0) + dt : 0;
  for (let i = 0; i < steps; i++) {
    if (held) {
      const v = swim.v, l = Math.hypot(v[0], v[1]), way = l > 1 && ff > 12 ? (fx * v[0] + fy * v[1]) / (l * ff) : 1, g = Math.exp(-(swim.still > .16 ? 2.4 : GLIDE) * h); v[0] *= g; v[1] *= g;
      if (way < 0) { const ux = fx / ff, uy = fy / ff, on = (v[0] * ux + v[1] * uy) * (1 - Math.exp(-5.2 * step(0, .35, -way) * h)); v[0] -= ux * on; v[1] -= uy * on; }      // only the part of the glide that goes against the finger is slowed
      { const x = fx - swim.dx * FLOW * .72, y = fy - swim.dy * FLOW, l = Math.hypot(x, y), T = topSpeed() * .72, k = l > 1 ? T * Math.tanh(l / T) / l : 1; [me.cx, me.cy] = join(v, x * k, y * k); }      // a very fast finger does not throw you: the water gives way
    }
    else if (ax || ay) { const fade = Math.exp(-GLIDE * 1.3 * h); if (ax) me.cx += (ax * sp * .72 - me.cx) * ease(1.7, h); else me.cx *= fade; if (ay) me.cy += (ay * sp - me.cy) * ease(2.6, h); else me.cy *= fade; }
    else { const g = Math.exp(-(rest ? 2.4 : GLIDE) * h); me.cx *= g; me.cy *= g; if (twist.on) { const g = Math.exp(-4 * h); me.cx *= g; me.cy *= g; } }      // glide; a finger that rests on the water slows you softly
    // The push itself starts and ends softly, so a turn in the opposite direction has no jolt.
    me.qx += ((me.cx - me.px) * SX * SX - 2 * SX * me.qx) * h; me.qy += ((me.cy - me.py) * SOFT * SOFT - 2 * SOFT * me.qy) * h; me.px += me.qx * h; me.py += me.qy * h;
    if (held) { const r = Math.hypot(swim.dx, swim.dy); if (r > .01) { const k = Math.max(0, 1 + (swim.dx * me.px + swim.dy * me.py) * h / (r * r)); swim.dx *= k; swim.dy *= k; }      // what is left of the stroke. A glide to the side of the stroke is not a mistake: nothing pulls it back
      const v = swim.v; if (Math.hypot(me.px, me.py) > Math.hypot(v[0], v[1])) { const e = ease(34, h); v[0] += (me.px - v[0]) * e; v[1] += (me.py - v[1]) * e; } } else if (swim) { swim.v[0] = me.cx; swim.v[1] = me.cy; }
    gx += me.px * h; gy += me.py * h;
  }
  { const w = swellAt(me.x, me.y) * lerp(9, 5, me.d), by = w - swell.me; swell.me = w; me.x = wrap(me.x + swell.x * by); me.y = wrap(me.y + swell.y * by); }   // the swell moves you too
  move(gx, gy); if (air.px != null) { const M = 435200; place.x += near(me.x, air.px); place.y += near(me.y, air.py); air.x = (air.x + near(me.x, air.px) - 52 * dt + M) % M; air.y = (air.y + near(me.y, air.py) - 28 * dt + M) % M; } air.px = me.x; air.py = me.y; [me.vx, me.vy] = toWorld(me.px / z, me.py / z);
  { // turn the camera; it waits while your finger is on the water. The direction in the sea does not change, only the view.
    if (ax && Math.abs(ax) > Math.abs(ay)) whirl.add(ax * dt * 1.6); if (performance.now() - whirl.t > 1100) whirl.n *= Math.exp(-1.1 * dt);
    const more = whirl.k, busy = swim || performance.now() - roll.t <= 160, quick = lerp(1, 1.7, me.d) * (1 + 1.7 * more);          // near the bottom you turn faster
    const go = Math.hypot(me.px, me.py), off = Math.atan2(me.px, -me.py), want = playing && (!busy || more > .02 && Math.sign(off) === Math.sign(whirl.n)) && !calm && view.on && !twist.on && Math.abs(twist.v) < .06 ? clamp(soften(off) * .65 * quick, -TURN * quick, TURN * quick) * step(30, lerp(170, 105, me.d), go) * (busy ? more : 1) : 0;      // with many side strokes the turn goes on while your finger swims
    view.spin += (want - view.spin) * ease((Math.abs(want) < Math.abs(view.spin) ? 3.6 : 2.2) * quick, dt); twistNow(); { const n = Math.ceil(dt / .006), h = dt / n; twist.by = 0; for (let i = 0; i < n; i++) { if (twist.on) twist.v += (clamp(twist.left * 6.5, -3.4, 3.4) - twist.v) * ease(24, h); else twist.v *= Math.exp(-5.2 * h); twist.by += twist.v * h; twist.left -= twist.on ? twist.v * h : 0; } if (Math.abs(twist.v) < .002) twist.v = 0; }
    const t = view.spin * dt + twist.by, c = Math.cos(t), n = Math.sin(t); view.a += t; view.c = Math.cos(view.a); view.s = Math.sin(view.a);
    if (swim) { const v = swim.v, x = v[0], y = v[1]; v[0] = x * c + y * n; v[1] = y * c - x * n; }
    for (const k of ['p', 'q', 'c']) { const x = me[k + 'x'], y = me[k + 'y']; me[k + 'x'] = x * c + y * n; me[k + 'y'] = y * c - x * n; } }
  const v = Math.hypot(me.vx, me.vy); if (v > 14) { let da = Math.atan2(me.vy, me.vx) - me.head; da = Math.atan2(Math.sin(da), Math.cos(da)); me.head += da * ease(1.8, dt); } me.kick += dt * (2 + Math.min(v, 330) * .03 + (wantDive && me.d < .9 ? 4 : 0));
  // Uncover with the mouse
  hover = null;
  if (playing && mouse.on && !mouse.touch && !dialogOpen()) { hover = findAt(mouse.x, mouse.y, 8); if (hover && me.d > REACH) open(hover); }
  // A hidden find that is very far away moves to a new place that is nearer, but out of view. So there is always something to find.
  if (playing && time > nextMove) { nextMove = time + .25; const f = finds[++mover % FINDS]; if (!f.fall && !f.open && !f.loose && Math.hypot(near(f.x, me.x), near(f.y, me.y)) > NEARBY) for (let t = 0; t < 5; t++) { const p = spot(f.i, false, f), d = Math.hypot(near(p.x, me.x), near(p.y, me.y)); if (d > 1100 && d < NEARBY) { f.x = p.x; f.y = p.y; f.h = ridge(p.x, p.y); break; } } }
  for (const f of finds) {
    if (f.fall) { f.fall.t += dt / f.fall.T; if (f.fall.t >= 1) { f.fall = null; puff(f, 9); if (me.d < .5 || Math.random() < .5) sfx('land'); } continue; }
    const dist = Math.hypot(near(f.x, me.x), near(f.y, me.y)); if (f.open) { f.bare = me.d < .35 || dist > 1100 ? f.bare - dt : BARE; if (f.bare <= 0) f.open = false; }
    f.up += ((f.open ? 1 : f.loose ? .6 : 0) - f.up) * ease(f.open ? 5 : .45, dt);
  }
  if (me.d > .75) document.body.classList.add('dived');
  // Fish
  fishes.update(dt, time);
  for (const s of swimmers) {   // the turtle and the ray are calm, but they swim away when you dive near them. They turn in a curve and get faster little by little.
    const dx = near(s.x, me.x), dy = near(s.y, me.y), far = Math.hypot(dx, dy), ray = s.n === 'ray'; if (me.d > .4 && far < (ray ? 230 : 270)) s.shy = 3.2 + Math.random(); s.shy = Math.max(0, (s.shy || 0) - dt);
    s.fear = (s.fear || 0) + ((s.shy > 0 ? 1 : 0) - (s.fear || 0)) * ease(s.shy > 0 ? 1.5 : .5, dt); if (s.shy > 0) { let da = Math.atan2(dy, dx) - s.a; da = Math.atan2(Math.sin(da), Math.cos(da)); s.a += clamp(da, -1, 1) * (ray ? 2.1 : 1.5) * s.fear * dt; } }
  for (const s of swimmers) { const go = 1 + s.fear * (s.n === 'ray' ? 4.4 : 3.6); s.a += Math.sin(time * .13 + s.r + s.x * .001) * .14 * dt; s.x = wrap(s.x + Math.cos(s.a) * s.v * go * dt); s.y = wrap(s.y + Math.sin(s.a) * s.v * go * dt); s.ph += dt * (s.n === 'ray' ? 2.6 : 1.7) * (1 + s.fear * 1.5); rise(s, s.n === 'ray' ? 30 : 80, s.n === 'ray' ? 66 : 55, dt); } { const b = cuda; if ((b.stay -= dt) < 0) { b.stay = 9 + Math.random() * 14; b.goal = Math.random() < .35 ? 50 + Math.random() * 25 : 95 + Math.random() * 125; } if (b.dart > 1.4) { b.goal = 80 + Math.random() * 140; b.stay = 10; } b.up += (b.goal - b.up) * ease(b.dart > 0 ? .9 : .28, dt); rise(b, b.up, 70, dt); }   // it goes slowly up and down, from near the bottom to near the surface
  cuda.tail = (cuda.tail || 0) + (clamp(cuda.turn * .3, -.5, .5) - (cuda.tail || 0)) * ease(2.6, dt);
  // The barracuda. It keeps its distance, does not move, and always looks at you. If you come too near, it shoots away.
  { const b = cuda, dx = near(me.x, b.x), dy = near(me.y, b.y), far = Math.hypot(dx, dy); b.rest -= dt;
    if (far < CLOSE && b.rest < 0) { b.rest = 9 + Math.random() * 9; b.dart = 1.5; b.way = Math.atan2(-dy, -dx) + (Math.random() - .5) * 1.1; }
    b.dart -= dt; let look = Math.atan2(dy, dx), want = 0;
    if (b.dart > 0) { look = b.way; want = 620; } else if (b.rest < 0 && far > STARE) want = clamp((far - STARE) * .5, 0, far > 1500 ? 260 : 75);      // later it comes back, slowly
    let da = look - b.a; da = Math.atan2(Math.sin(da), Math.cos(da)); { const most = b.dart > 0 ? 7 : .30 + b.v / 130; b.w = (b.w || 0) + (clamp(da * (b.dart > 0 ? 9 : 1.3), -most, most) - (b.w || 0)) * ease(b.dart > 0 ? 14 : 3, dt); const go = b.w * dt, h = b.L * .24; b.x += (Math.cos(b.a) - Math.cos(b.a + go)) * h; b.y += (Math.sin(b.a) - Math.sin(b.a + go)) * h; b.a += go; b.turn = b.w; b.roll += (clamp(b.turn * .16, -.45, .45) - b.roll) * ease(3, dt); } if (b.dart > 1.42) want = 0;
    b.v += (want - b.v) * ease(want > b.v && b.dart > 0 ? 9 : 1.3, dt); const go = b.dart > 0 || b.v > 90 ? b.a : look; b.x = wrap(b.x + Math.cos(go) * b.v * dt + Math.cos(time * .5) * 3 * dt); b.y = wrap(b.y + Math.sin(go) * b.v * dt + Math.sin(time * .37) * 3 * dt);
    b.ph += dt * (2.2 + b.v * .045 + Math.min(4, Math.abs(b.w) * 5)); b.wave += (clamp(.20 + b.v / 420 + Math.abs(b.w) * .5) - b.wave) * ease(5, dt); }
  // Your fins are at the bottom of the screen. They kick up sand there when you swim near the bottom. It spreads, hangs in the water for some seconds, and hides what is below.
  // The fins move when you swim and also when you turn on the spot. The faster they move, the more sand comes up.
  { const [fx, fy] = toWorld(0, ch * .27 / z), X = me.x + fx, Y = me.y + fy; if (finX != null) { const s = 1 - Math.exp(-dt * 14); finV[0] += (near(X, finX) / dt - finV[0]) * s; finV[1] += (near(Y, finY) / dt - finV[1]) * s; } finX = X; finY = Y; }
  const fv = Math.min(Math.hypot(...finV), 420), force = step(24, 250, fv); if (me.d > .7 && fv > 20) kicked += fv * dt; const gap = lerp(16, 8, force);
  if (kicked > gap) { kicked = Math.min(kicked - gap, gap); const c = finV[0] / fv, n = finV[1] / fv, side = fin = -fin, [bx, by] = toWorld(side * (2 + Math.random() * 6), ch * (.23 + Math.random() * .08) / z), x = wrap(me.x + bx), y = wrap(me.y + by), push = Math.min(fv, 260), tall = ++plumes % 3 === 0;   // every third puff grows into a tall, dense top; the others stay low and spread
    if (floorAt(x, y)[2] < .25 && silt.length < 110) silt.push({ x, y, vx: c * push * .72 - n * side * 9 + (Math.random() - .5) * 8, vy: n * push * .72 + c * side * 9 + (Math.random() - .5) * 8, r: 16 + Math.random() * 6, g: (tall ? 60 + Math.random() * 30 : 104 + Math.random() * 60) * (.75 + .5 * force), a: (tall ? .34 : .20) + .34 * force, q: 36, top: tall ? .44 + Math.random() * .16 : .05 + Math.random() * .13, t: 0, T: 7.5 + Math.random() * 4.5 }); }
  for (const b of silt) { b.t += dt / b.T; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - .9 * dt; b.vy *= 1 - .9 * dt; b.rot += b.w * dt; } for (let i = silt.length; i--;) if (silt[i].t > 1) silt.splice(i, 1);
  // Sand puffs and bubbles
  for (const b of bits) { b.t += dt / b.T; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 2.4 * dt; b.vy *= 1 - 2.4 * dt; } for (let i = bits.length; i--;) if (bits[i].t > 1) bits.splice(i, 1);
  if (under && Math.random() < dt * (wantDive ? 1.1 : 6.5)) bubble((Math.random() - .5) * (wantDive ? 24 : 56), 40 + Math.random() * 26, wantDive ? 0 : clamp(1.15 - me.d, .15, 1));
  // A clump pulls in small bubbles near it, and sometimes loses some
  for (const c of bubbles) if (c.wob >= 1 && c.t > 0) {
    if (!c.split && c.t > c.p % 1 * .4 + .3) { c.split = true; const a0 = Math.random() * TAU; for (let i = 2 + Math.random() * 4 | 0; i--;) { const a = a0 + (Math.random() - .5) * 2.4, go = 16 + Math.random() * 30; putBubble(c.x + Math.cos(a) * c.r * .5, c.y + Math.sin(a) * c.r * .5, .7 + Math.random() ** 1.6 * 2.2, 2, { t: c.t, v: c.v * (.9 + Math.random() * .15), flat: .78 + Math.random() * .18, wob: .2 + Math.random() * .3, zig: 26, vx: c.vx + Math.cos(a) * go, vy: c.vy + Math.sin(a) * go, fresh: .35 }); } }
    for (const b of bubbles) { if (b === c || b.wob >= 1 || b.t <= 0 || Math.abs(b.t - c.t) > .3) continue; if (b.fresh > 0) { b.fresh -= dt; continue; } const dx = c.x * (1 + c.t * 3) - b.x * (1 + b.t * 3), dy = c.y * (1 + c.t * 3) - b.y * (1 + b.t * 3), l = Math.hypot(dx, dy) || 1; if (l > 52) continue; if (l < c.r * 1.1) { c.r = Math.min(15, c.r + b.r * .18); b.t = 2; continue; } const f = 260 * (1 - l / 52) * dt; b.vx += dx / l * f; b.vy += dy / l * f; }
  }
  for (const b of bubbles) { b.t += dt * b.v * (.75 + 1.35 * Math.max(0, b.t));   // faster and faster, up to the surface
    b.x += (b.vx + Math.cos(b.t * 21 + b.p) * b.zig * 1.7) * dt; b.y += b.vy * dt; } for (let i = bubbles.length; i--;) if (bubbles[i].t > 1) bubbles.splice(i, 1);
  // Dot
  const ox = D.x, oy = D.y, e = calm ? 1 : ease(22, dt); D.x += (mouse.x - D.x) * e; D.y += (mouse.y - D.y) * e; D.vx = lerp(D.vx, (D.x - ox) / dt, .3); D.vy = lerp(D.vy, (D.y - oy) / dt, .3);
  const visible = mouse.on && !mouse.touch && !dialogOpen(), fast = Math.hypot(D.vx, D.vy), to = calm ? 0 : clamp(fast / 5200, 0, .2) - (mouse.down ? .12 : 0), ring = hover && hover.open;
  dotEl.style.opacity = visible ? 1 : 0; dotEl.style.transform = `translate(${D.x}px,${D.y}px)`; dotEl.classList.toggle('grab', !!ring);
  if (fast > 40) D.a = Math.atan2(D.vy, D.vx);
  for (let i = 0, n = Math.ceil(dt / .008), h = dt / n; i < n; i++) { D.sv += ((to - D.s) * 420 - D.sv * 30) * h; D.s += D.sv * h; }          // soft like jelly: it stretches, and wobbles when it stops
  { const st = clamp(D.s, -.35, .6), an = D.a; $('ball').style.transform = `rotate(${an}rad) scale(${1 + st},${1 - st * .7}) rotate(${-an}rad)`; }
  const showAir = playing && (under || me.air < .999); $('air').classList.toggle('on', showAir); if (!mouse.touch) { $('dotair').style.opacity = showAir ? 1 : 0; $('ring').style.strokeDashoffset = (100 - me.air * 100).toFixed(1); } document.body.classList.toggle('low', me.air < .36); $('airbar').style.setProperty('--air', me.air.toFixed(3));
  if (ac && humGain) {
    const t = ac.currentTime, reef = step(700, 150, reefNear()); lapGain.gain.setTargetAtTime(.55 * (1 - step(.05, .8, me.d)) ** 1.5, t, .15); crackGain.gain.setTargetAtTime(me.d * lerp(.14, .42, reef), t, .25); humGain.gain.setTargetAtTime(me.d * .10, t, .3);
    farBite -= dt * me.d; if (farBite < 0) { farBite = lerp(5, 1.8, reef) * (.5 + Math.random()); crunch((Math.random() - .5) * 700, lerp(900, 420, reef) * (.8 + Math.random() * .5)); }      // others eat farther away, where you do not see them
  }
}

const THIN = { branch: .46, finger: .80, fan: .32 };      // finds that are thin everywhere: how much of their edge the sand covers
function render() {
  // The picture must hold a little more than the screen, because a deep place at the edge is pulled in
  let more = 1; for (let i = 0; i < 24; i++) { const e = i % 6 / 3 - 1, s = i / 6 | 0, [a, b] = toSea(cw / 2 * (1 + (s < 2 ? e : s * 2 - 5)), ch / 2 * (1 + (s < 2 ? s * 2 - 1 : -e))), [x, y] = toScreen(a - me.x, b - me.y); more = Math.max(more, Math.abs(x) * 2 * zoom() / cw, Math.abs(y) * 2 * zoom() / ch); } more = more > 1.001 ? more * 1.012 : 1;
  const z = zoom(); let vw = cw / z * more, vh = ch / z * more; const d = me.d * me.d * (3 - 2 * me.d), S = 256 / 98 / 2;
  // 1. The corals from the direction of the sun, for the shadows
  const sd = Math.ceil((Math.hypot(vw, vh) + 220) / 160) * 160, st = sd / SM, shown = corals3.filter(p => { p.sx = near(p.x, me.x); p.sy = near(p.y, me.y); const g = p.r + 120; return Math.abs(p.sx * view.c + p.sy * view.s) < vw / 2 + g && Math.abs(p.sy * view.c - p.sx * view.s) < vh / 2 + g; });
  // The shadow picture stays for 5 frames. It is made for the place where you were, so 'sfix' moves it to the place where you are now.
  // It always points the same way and moves only in whole pixels of its own, so the edge of a shadow never jumps when you swim or turn.
  const fresh = !sun3.sv || ++sun3.age > 4 || Math.hypot(near(me.x, sun3.x), near(me.y, sun3.y)) > 70 || sd !== sun3.sv[0]; if (fresh) Object.assign(sun3, { age: 0, x: Math.round(me.x / st) * st, y: Math.round(me.y / st) * st, c: 1, s: 0, sv: [sd, sd], sc: [SUN[0] * .8, SUN[1] * .8] });
  const sdx = near(me.x, sun3.x), sdy = near(me.y, sun3.y), light = u => { gl.uniform1i(u.SM, 13); gl.uniform2f(u.sview, ...sun3.sv); gl.uniform2f(u.scast, ...sun3.sc); gl.uniform4f(u.sfix, view.c * sun3.c + view.s * sun3.s, view.s * sun3.c - view.c * sun3.s, sdx * sun3.c + sdy * sun3.s, sdy * sun3.c - sdx * sun3.s); };
  const drawSome = (cast, nets) => { const pr = nets ? pNet : pCoral, u = pr.u; gl.useProgram(pr.p); light(u); gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, cast ? 1 : view.c, cast ? 0 : view.s); gl.uniform1f(u.eye, eye()); gl.uniform1f(u.sunview, cast); gl.uniform1i(u.SKIN, 14); gl.uniform1i(u.BUMP, 15); gl.uniform3f(u.toSun, ...SUNDIR);
    for (const p of shown) { const L = LAYER[p.n]; if (cast && p.h < 7 || (L === 12 || L === 13) !== nets) continue; const sw = p.bend ? swellAt(p.x, p.y) * p.bend : 0;
      gl.uniform4f(u.place, cast ? near(p.x, sun3.x) : p.sx, cast ? near(p.y, sun3.y) : p.sy, p.b, p.s); gl.uniform3f(u.stand, Math.sin(p.stand), Math.cos(p.stand), p.stand ? -.42 * p.m.r : 0); gl.uniform3f(u.spin, Math.cos(p.rot), Math.sin(p.rot), p.flip); gl.uniform3f(u.scale, p.m.m, p.m.h, p.tall); gl.uniform4f(u.push, swell.x * sw, swell.y * sw, calm ? p.ph : time * .8 + p.ph, p.bend * .16); gl.uniform4f(u.what, L, TILE_CM[L], L === 12 || L === 13 ? 1 : 0, p.old); gl.uniform3fv(u.tint, p.tint); gl.uniform3fv(u.tip, p.tip); gl.uniform1f(u.cm, p.s / CMS * 1.2);
      gl.bindVertexArray(p.m.va); const few = cast || PHONE; gl.drawElements(gl.TRIANGLES, few ? p.m.n2 : p.m.n, gl.UNSIGNED_SHORT, few ? p.m.first2 : p.m.first); } gl.bindVertexArray(null); };
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); if (fresh) { gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, smFbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); drawSome(1, false); drawSome(1, true); gl.bindTexture(gl.TEXTURE_2D, smTex); }
  // 2. The corals, then the sea floor only where no coral covers it
  gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo); gl.viewport(0, 0, RW, RH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); shown.sort((a, b) => b.b + b.h - a.b - a.h);
  drawSome(0, false); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); drawSome(0, true); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.depthMask(false); gl.bindVertexArray(empty);
  gl.useProgram(pFloor.p); let u = pFloor.u; gl.uniform2f(u.cam, me.x, me.y); gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.W, W); gl.uniform1f(u.px, vw / RW); gl.uniform1f(u.eye, eye()); gl.uniform1f(u.rise, RISE); gl.uniform1f(u.rockh, ROCK); gl.uniform2f(u.sunv, SUN[0] / light_.len, SUN[1] / light_.len); gl.uniform1f(u.sunl, light_.len); gl.uniform3f(u.toSun, ...SUNDIR); gl.uniform1f(u.deep, step(.2, .85, me.d)); gl.uniform2f(u.K, K[0], K[1]); gl.uniform3fv(u.look, fl.look); gl.uniform1i(u.map, 0); gl.uniform1i(u.rnd, 4); gl.uniform1i(u.grit, 6); gl.uniform1f(u.mean, gritMean * .97); gl.uniform3fv(u.pale, PALE); gl.uniform3fv(u.coarse, fl.brown); light(u); gl.uniform1i(u.SKIN, 14); gl.uniform1i(u.BUMP, 15); gl.uniform1i(u.ROCKS, 12); gl.uniform1i(u.SLOW, 10); gl.uniform1i(u.BARS, 16); { const w = swellAt(me.x, me.y); gl.uniform3f(u.surge, swell.x * w, swell.y * w, w); } gl.drawArrays(gl.TRIANGLES, 0, 3);
  count = 0; const see = (o, r) => { o.sx = near(o.x, me.x); o.sy = near(o.y, me.y); return Math.abs(o.sx * view.c + o.sy * view.s) < vw / 2 + r && Math.abs(o.sy * view.c - o.sx * view.s) < vh / 2 + r; };
  const shadow = (x, y, w, h, cell, a, rot, k, p, t, lift, soft, dust = 0) => quad(x + SUN[0] * lift, y + SUN[1] * lift, w, h, cell, -soft, 0, dust, a, rot, k, p, t);
  // One fish: it leans when it turns, and you see more of its side when it is not straight below you.
  const drawFish = (f, n, z, roll, bend, wave, flap, sh) => { const c = FISH[n], late = 2 + (f.tail || 0) + (f.dull ? 4 : 0), hw = f.L * .54, hh = f.L * .34 * (f.slim || 1), nx = -Math.sin(f.a), ny = Math.cos(f.a), k = lift(z), lean = clamp(roll + Math.atan((f.sx * nx + f.sy * ny) / Math.max(60, eye() - z)) * .38, -.5, .5), ground = sh ? ROCK * .9 * step(.25, .65, floorAt(f.x + SUN[0] * z * .7, f.y + SUN[1] * z * .7)[2]) : 0, o = Math.max(0, z - ground) * .8, kg = lift(ground);   // over a reef the shadow falls on the rock, so it is nearer
    if (sh) { tallness(0, 1, bend); extra = Math.min(.42, (.4 + Math.max(0, z - ground) * .085) / f.L); quad((f.sx + SUN[0] * o) * kg, (f.sy + SUN[1] * o) * kg, hw, hh, c, -late, roll, c[4], sh, f.a, 9, f.ph, wave); } else { tallness(f.L, z, bend); extra = flap; quad(f.sx * k, f.sy * k, hw * k, hh * k, c, late, lean, c[4], 1, f.a, 9, f.ph, wave); } extra = 0; };
  const drawAll = list => { const on = list.filter(f => see(f, f.L * .6 + 40) && surge(f, 10)).sort((a, b) => a.z - b.z); for (const f of on) drawFish(f, f.n, f.z, f.roll, f.bend, f.wave, f.flap, .36); for (const f of on) drawFish(f, f.n, f.z, f.roll, f.bend, f.wave, f.flap); };
  const drawFinds = opened => { for (const f of finds) {
    if (f.fall || f.up > .04 !== opened || !see(f, 80)) continue; const kk = lift(f.h), up = f.up, out = THIN[f.kind] ? up * 1.02 - .32 : up;      // out: how far it is out of the sand; one end of a thin coral stays deeper
    f.sx *= kk; f.sy *= kk; tallness(0, f.h, 2); const s = f.r * S * (1 + up * .06), wig = (1 - up) * up * .35;   // it turns a little as it comes out, then lies still
    if (!THIN[f.kind]) quad(f.sx + 1.5, f.sy + 2, f.r * 1.22, f.r * 1.22, NOCELL, .32, .25, .2, .08 + .12 * up, 0, 5, .55, 0);
    shadow(f.sx, f.sy, s, s, f.cell, THIN[f.kind] ? .66 : .36, wig, 1, out, 1, THIN[f.kind] ? 1.5 : 1.1, THIN[f.kind] ? .5 : 1.5, f.dust);      // a thin coral has only the shadow of its own shape
    quad(f.sx, f.sy, s, s, f.cell, 1, THIN[f.kind] || 1, f.dust, 1, wig, 1, out, 1);
  } };
  drawFinds(false);
  for (const p of flats) { if (!see(p, p.r + 60)) continue; const old = p.n === 'dead'; if (old && !p.held && !calm) { p.sx += Math.sin(time * .16 + p.ph) * 13; p.sy += Math.cos(time * .13 + p.ph * 2) * 13; } const kb = lift(p.b), sw = p.n === 'starfish' ? 0 : swellAt(p.x, p.y) * (p.held ? 4 : old ? 15 : p.n === 'weed' ? 7 * p.w : p.n === 'loose' ? 4 : p.n === 'rubble' ? .4 : p.n === 'scrap' ? 6 : p.r * .11), rot = old && !p.held && !calm ? p.rot + Math.sin(time * .19 + p.ph * 3) * .5 : p.rot, bx = swell.x * sw, by = swell.y * sw, k = lift(p.b + p.h * 1.25), r = p.r * lerp(1, k, .5); tallness(p.b, p.b + p.h, 2);
    shadow(p.sx * kb + bx * .7, p.sy * kb + by * .7, p.r, p.r * p.slim, p.cell, p.quiet ? .20 : p.slim < 1 ? .9 : .5, rot, p.k, p.ph, p.n === 'starfish' && p.sand ? p.w : 0, p.h * .8, 2.4); quad(p.sx * k + bx, p.sy * k + by, r, r * p.slim, p.cell, ...p.c, p.quiet || 1, rot, p.k, p.ph, p.n === 'starfish' && p.sand ? p.w : 0); }
  drawFinds(true);   // an uncovered find is above the seaweed
  const flush = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf, 0, count * F);
    gl.useProgram(pSpr.p); u = pSpr.u; gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.eye, eye()); gl.uniform1i(u.A, 1); gl.uniform1i(u.B, 2); gl.uniform1i(u.R, 4); gl.uniform1i(u.FC, 9); gl.uniform1i(u.FN, 10); gl.uniform1i(u.FP, 11); gl.uniform3f(u.toSun, ...SUNDIR); gl.uniform1f(u.time, calm ? 0 : time); gl.uniform3fv(u.pale, PALE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); count = 0; };
  gl.depthRange(1, 1); flush(); gl.depthRange(0, 1);   // things on the floor are always below the corals
  // 3. What swims. It can be hidden below a branch.
  drawAll(fishes.low);
  for (const s of swimmers) if (s.n === 'ray' && see(s, 140) && surge(s, 5)) { const r = s.r * 1.12; tallness(0, 1, 8); extra = Math.min(.20, s.z * .16 / s.r); shadow(s.sx, s.sy, r, r, C.ray[0], .5, s.a, 4, s.ph, 0, s.z * .8, 3); extra = 0; tallness(0, s.z, 8); const k = lift(s.z); quad(s.sx * k, s.sy * k, r * k, r * k, C.ray[0], 1, 1, 1, 1, s.a, 4, s.ph, 0); }
  drawAll(fishes.high.filter(f => f.z < 84));
  const drawCuda = () => { if (!(see(cuda, 260) && surge(cuda, 6))) return; const z = Math.min(cuda.z, eye() * .5); for (const sh of [.38 - .16 * step(60, 200, z), 0]) drawFish(cuda, 'barracuda', z, cuda.roll, clamp(cuda.turn * .3, -.5, .5), cuda.wave, .2, sh); };
  if (cuda.z < 84) drawCuda();
  for (const s of swimmers) if (s.n === 'turtle' && see(s, 260) && surge(s, 8)) { const r = s.r * 1.30, k = lift(s.z); tallness(0, 1, 8); extra = Math.min(.20, s.z * .16 / s.r); shadow(s.sx, s.sy, r, r, C.ray[0], .5, s.a, 8, s.ph, s.r % 1, s.z * .8, 3); extra = 0; tallness(0, s.z, 8); quad(s.sx * k, s.sy * k, r * k, r * k, C.ray[0], 1, 1, 1, 1, s.a, 8, s.ph, .37 + (s.r % 1)); }
  drawAll(fishes.high.filter(f => f.z >= 84)); if (cuda.z >= 84) drawCuda();   // above the turtles
  for (const f of finds) if (f.fall && see(f, 400) && surge(f, 12 * (1 - f.fall.t))) {   // dropped finds float down: they swing from side to side and turn slowly
    const q = f.fall, t = q.t, left = 1 - t, high = q.top * left ** 1.25 + f.h, away = left ** 1.6, sw = Math.sin(q.p + t * 13) * 17 * Math.min(1, left * 3), x = f.sx + q.dx * away + Math.cos(q.p) * sw, y = f.sy + q.dy * away + Math.sin(q.p) * sw;
    const rot = q.turn * left, flat = 1 - .32 * Math.min(1, left * 3) * Math.abs(Math.cos(q.p + t * 13)), s = f.r * S * 1.06, k = lift(high); tallness(0, high, 2);
    shadow(x, y, s, s * flat, f.cell, .30 * (1 - left * .6), rot, 0, 0, 1, high, 1.5 + left * 3); quad(x * k, y * k, s * k, s * flat * k, f.cell, 1, 1, 1, 1, rot, 0, 0, 1);
  }
  { // your own shadow: only a soft, blurry shape that moves with you
    const o = lerp(150, 56, me.d), r = lerp(120, 92, me.d), c = view.s, n = -view.c, up = Math.atan2(n, c), ox = o * SUN[0], oy = o * SUN[1], sway = Math.sin(me.kick) * .05;   // your shadow lies on the side away from the sun, as all shadows do, but its shape always points to the top of the screen
    for (const [at, len, wide, al] of [[.1, 1, .55, .22], [-.75, .8 + sway, .4, .13]]) quad(ox + at * r * c, oy + at * r * n, r * len, r * wide, NOCELL, .05, .10, .20, al, up + sway, 5, 0, 0);
  }
  const drift = swellAt(me.x, me.y) * 10 - swell.me;   // grains near you move with the water
  // A bit near you moves faster across the view, is larger and softer than one near the sand. Bits near the sand have a small shadow.
  for (const m of motes) {
    const E = eye(), z = 6 + m.h * 300; if (z > E * .74) continue; const k = E / (E - z), fall = calm ? 0 : time * (1.6 + m.p * .3), cell = W / 5, to = v => ((v % cell) + cell) % cell - cell / 2;   // the water repeats 5 times across the sea
    const x = to(m.x + Math.sin(m.p) * fall * 2 - me.x), y = to(m.y + fall - me.y); if (Math.hypot(x, y) * k > Math.hypot(vw, vh) / 2 + 20) continue;
    const sw = swellAt(me.x + x, me.y + y) * lerp(6, 16, m.h), wob = calm ? 0 : Math.sin(time * .5 + m.p) * 3, px = x + swell.x * sw + wob, py = y + swell.y * sw;
    const r = m.r * lerp(2, 3, m.h), soft = lerp(.55, .05, m.h), turn = m.a + (calm ? 0 : time * m.w), edge = (1 - step(.55, .74, z / E)) * (1 - step(.44, .5, Math.max(Math.abs(x), Math.abs(y)) / cell)), al = lerp(.95, .6, m.h) * (.7 + .3 * Math.sin(time * .7 + m.p)) * lerp(m.p < 2.5 ? .75 : 0, 1, me.d) * edge;
    if (m.p > 5.6) { // a shiny flake: the swell rocks it, and it flashes when it catches the light
      const f = Math.max(0, Math.sin(m.a * 5 + (calm ? 0 : time * (.5 + Math.abs(m.w) * 2)) + swellAt(me.x + x, me.y + y) * 2.6)) ** 5, g = r * k * (.7 + .5 * f), b = (.16 + .84 * f) * lerp(.6, 1, me.d) * edge; if (f > .05) quad(px * k, py * k, g * 3.4, g * 3.4, NOCELL, .85, .97, 1, .30 * f * edge, 0, 5, 0, 0); quad(px * k, py * k, g, g * .6, NOCELL, 1, 1, .98, b, turn, 5, .3, 0); continue; }
    if (z < 45 && me.d > .5) quad(px + SUN[0] * z * .8, py + SUN[1] * z * .8, r * 1.5, r * 1.5 * Math.max(.4, m.thin), NOCELL, .1, .16, .24, .22 * edge, turn, 5, 0, 0);
    quad(px * k, py * k, r * k * (m.thin < 1 ? 2 : 1), r * k * (m.thin < 1 ? 2 * m.thin : 1), NOCELL, ...m.c, al, turn, 5, soft, 0);
  }
  flush(); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo); for (const i of [0, 1]) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.drawBuffers(i ? [gl.NONE, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0, gl.NONE]); gl.blitFramebuffer(0, 0, RW, RH, 0, 0, RW, RH, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
  gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.DEPTH_ATTACHMENT]); gl.enable(gl.BLEND);   // the phone does not have to keep these
  // A cloud rises while it gets thinner: it comes nearer to you, spreads, and its shadow moves away from it. loft: the mean height of the clouds
  let up = 0, mass = 0;
  for (const b of silt) b.high = b.t < 0 ? 0 : 6 + eye() * b.top * (1 - (1 - Math.min(1, b.t * 1.25)) ** 2);   // each puff rises to its own height, quickly at first
  silt.sort((a, b) => a.high - b.high);   // the high ones cover the low ones
  for (const b of silt) { if (b.t < 0) continue; b.sx = near(b.x, me.x); b.sy = near(b.y, me.y); surge(b, 12); const r0 = b.r + b.g * (1 - (1 - b.t) ** (b.e || 2.4)) + b.g * .55 * b.t, high = b.high, k = lift(high), al = b.a * Math.min(1, b.t * (b.q || 16)) * (1 - b.t) ** 1.45, r = r0 * k; up += high * al; mass += al; if (Math.abs(b.sx) < vw + r && Math.abs(b.sy) < vh + r) quad(b.sx * k, b.sy * k, r, r, NOCELL, clamp(high / (eye() * .6)), Math.max(0, 1 - b.t * b.T / 1.9) ** 1.4, 1, al, 0, 5, -1, 0); }
  if (mass > 0) loft += (up / mass - loft) * .08; else loft = 20;
  for (const b of bits) { b.sx = near(b.x, me.x); b.sy = near(b.y, me.y); quad(b.sx, b.sy, b.r * (1 + b.t), b.r * (1 + b.t), NOCELL, .1, .6, 1, .42 * (1 - b.t) ** 1.5, 0, 5, -1, 0); }
  if (count) { gl.bindFramebuffer(gl.FRAMEBUFFER, dustFbo); gl.viewport(0, 0, DW, DH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf, 0, count * F); gl.useProgram(pDust.p); u = pDust.u; gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.eye, eye()); gl.uniform3f(u.toSun, ...SUNDIR); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); }
  const dusty = count > 0; count = 0;
  gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo); gl.viewport(0, 0, LS, LS); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(gridVao); gl.useProgram(pLight.p); u = pLight.u;
  gl.uniform1f(u.grid, GRID); gl.uniform4fv(waveAt, waves(calm ? time * .25 : time)); gl.drawElements(gl.TRIANGLES, GRID * GRID * 6, gl.UNSIGNED_SHORT, 0);
  gl.disable(gl.BLEND); gl.bindVertexArray(empty); gl.activeTexture(gl.TEXTURE5); gl.generateMipmap(gl.TEXTURE_2D);
  vw /= more; vh /= more;   // from here on: only the screen
  gl.bindFramebuffer(gl.FRAMEBUFFER, beamFbo); gl.viewport(0, 0, BW, BH); gl.useProgram(pBeam.p); u = pBeam.u; { const q = Math.hypot(vw, vh) * lerp(.05, .62, light_.low) / light_.len; gl.uniform1i(u.many, sunShafts(vw, vh, q)); gl.uniform4fv(u['shafts[0]'], shafts); gl.uniform2fv(u['swing[0]'], swing); gl.uniform1f(u.time, calm ? 0 : time); gl.uniform3f(u.lean, SUN[0] * q, SUN[1] * q, light_.low); } gl.uniform1i(u.R, 4); gl.uniform2f(u.air, air.x, air.y); gl.uniform4fv(u.wave, slopes); gl.uniform4f(u.fall, more, relief(), me.deep, 0); gl.uniform1i(u.L, 5); gl.uniform2f(u.cam, me.x, me.y); gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.W, W); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, RW, RH); gl.useProgram(pWater.p); u = pWater.u;
  gl.uniform1i(u.R, 4); { const sw = swell.me * 1.2; gl.uniform2f(u.place, place.x - swell.x * sw, place.y - swell.y * sw); } gl.uniform4f(u.fall, more, relief(), me.deep, 0); gl.uniform4fv(u.slopes, slopes); gl.uniform1i(u.S, 3); gl.uniform1i(u.L, 5); gl.uniform1i(u.H, 7); gl.uniform1i(u.B, 8); gl.uniform1f(u.loft, loft); gl.uniform1f(u.smooth_, step(.05, .30, loft / eye())); gl.uniform1i(u.D, 17); gl.uniform1f(u.silty, dusty ? 1 : 0); gl.uniform1f(u.blur, .7); gl.uniform1f(u.sharp, PHONE ? .55 : 0); gl.uniform1f(u.eye, eye()); gl.uniform2f(u.sun, SUN[0], SUN[1]); gl.uniform2f(u.cam, me.x, me.y); gl.uniform2f(u.view, vw * more, vh * more); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.W, W); gl.uniform1f(u.d, d); gl.uniform1f(u.time, calm ? time * .25 : time); gl.uniform1f(u.low, clamp(me.low + (calm ? 0 : Math.sin(time * 5.5) * .02 * me.low))); gl.uniform1f(u.still, calm ? 0 : 1); gl.uniform3fv(u.scatter, light_.scatter); gl.uniform3fv(u.deep, light_.deep); gl.uniform4f(u.day, ...light_.tint, light_.low); gl.uniform3fv(u.beamc, light_.beam); gl.uniform3fv(u.shade, light_.shade); gl.drawArrays(gl.TRIANGLES, 0, 3);
  // Bubbles are close to you, so the haze of the water does not cover them.
  for (const b of bubbles) { const g = b.r * (1 + b.t * 1.6) / z * 2; const big = b.wob >= 1 ? 1.4 : 1; if (b.t > 0) quad(b.x / z * (1 + b.t * 3), b.y / z * (1 + b.t * 3), g * big, g * b.flat * big, NOCELL, Math.min(1, b.t), 1, 1, Math.min(1, b.t * 14) * (1 - step(.78, 1, b.t)) * (1 - me.low * .5), b.a + Math.sin(b.t * 12 + b.p) * .38, 6, b.p, b.wob); }
  if (count) flush(); gl.disable(gl.BLEND); edgeRead();
}
// The clock of the phone counts in whole milliseconds, so even frames look uneven (16, 17, 17 ...) and the sea would shake a little at speed. Use the usual time of a frame, and pay back the difference slowly.
const beat = { ms: 16.7, owe: 0, odd: 0 };
const pace = raw => {
  if (Math.abs(raw - beat.ms) > beat.ms * .3) { if (++beat.odd > 8 && raw > 4 && raw < 60) beat.ms += (raw - beat.ms) * .3; beat.owe = 0;      // one late frame changes nothing; many mean that the screen has another speed
    return clamp(raw / 1000, .001, .05); }
  beat.odd = 0; beat.ms += (raw - beat.ms) * .04; beat.owe += raw - beat.ms; const pay = clamp(beat.owe * .08, -.4, .4); beat.owe -= pay; return clamp((beat.ms + pay) / 1000, .001, .05);
};
function frame(now) {
  if (loading === 3) NET.warm($('net'));      // behind the loading screen
  if (loading && ++loading > 6) { loading = 0; const l = $('load'); l.classList.add('off'); setTimeout(() => l.remove(), 1300); }   // the sea is ready: the loading screen fades out
  const raw = now - last; last = now; const dt = pace(raw); if (stale) { stale = false; resize(); } if (!dialogOpen()) { update(dt); render(); }
  // Slow device: draw a smaller picture. The time is measured above a reef, where the work is hardest. The size changes only when no reef is on the screen
  // or when your finds cover it, because you would see the fine texture of the rock jump. The size is kept for the next time.
  const wide = Math.hypot(cw, ch) / zoom() / 2, reefNear = reefs.some(q => Math.hypot(near(q.x, me.x), near(q.y, me.y)) < q.r * 1.7 + wide);
  if (wish && (!reefNear || dialogOpen())) { resScale = save.sharp = wish; wish = 0; stale = true; slow = frames = 0; store(); }
  else if (raw < 250 && !settled && !wish && reefNear && !dialogOpen()) { slow += raw; if (++frames === 60) { const avg = slow / 60; slow = frames = 0;
    if (before && avg > before * .93) { wish = Math.min(1, resScale / .88); settled = true; }
    else if (avg > 20.5 && resScale > .69) { before = avg; wish = Math.max(.68, resScale * .88); } else before = 0; } }
  requestAnimationFrame(frame);
}
const put = s => { if (s && s.x != null) { Object.assign(me, s); start(); } requestAnimationFrame(t => { last = t; frame(t); }); };
window.claude?.hot?.snapshot(() => playing ? { x: me.x, y: me.y } : {});
if (window.claude?.hot?.ready) window.claude.hot.ready(put); else put(window.claude?.hot?.data);
window.sea = { toDeck, sunMoves, light_, bars, depthAt, bankAt, swell, swellAt, silt, air, toWorld, away, twist, bubbles, bubble, haul, dropHaul, view, cuda, props, me, finds, reefs, near, zoom, swimmers, schools, save, floorAt, changeFloor };   // for tests and tuning in the console
})();

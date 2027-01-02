(async () => {
// The start must not need much memory at one time, or a phone stops the page. So each large picture is opened alone, goes to the graphics chip, and is closed again (drop)
const START = window.START || { fails: 0, bad() { }, at() { }, done() { } }, pause = () => new Promise(ok => setTimeout(ok));      // START: see index.html. pause: the phone can draw the loading screen and clean up
const take = async k => { START.at('open ' + k); const i = new Image(); i.src = PIX[k]; delete PIX[k]; await i.decode(); return i; }, drop = i => { i.removeAttribute('src'); };
const $ = id => document.getElementById(id), canvas = $('sea'), dotEl = $('dot');
const HDR_ = matchMedia('(dynamic-range: high)'), wantHdr = () => !!window.HDR;      // HDR is off: the normal picture has the better balance. window.HDR = 1 turns it on
//      // a screen that can show light that is brighter than white
// Two engines draw the game: WebGPU, and WebGL 2 for a browser that does not have it. WebGL 2 is much slower on a phone, so after a problem it draws only for a short time, and then a new start tries WebGPU again.
// The time is longer when the problems come again within a week: 1, 8 and 48 times as long, at most 14 days. Ten good minutes with WebGPU clear the count. "?gl" in the address selects WebGL 2.
const ENGINE = 'sand-dollar-engine-3', MINUTE = 60000, kept_ = k => { try { return +localStorage[k] || 0; } catch (_) { return 0; } }, keep_ = (k, v) => { try { localStorage[k] = v; } catch (_) { } };
const note_ = (k, v) => { try { if (v !== undefined) localStorage[k] = JSON.stringify(v); return JSON.parse(localStorage[k]); } catch (_) { return null; } }, slow_ = () => note_(ENGINE) || { until: 0, n: 0, t: 0, why: '' };
const old_ = (why, minutes) => { const s = slow_(), n = Date.now() - s.t < 7 * 1440 * MINUTE ? s.n + 1 : 1; note_(ENGINE, { until: Date.now() + Math.min(14 * 1440, minutes * [1, 8, 48][Math.min(n, 3) - 1]) * MINUTE, n, t: Date.now(), why: String(why).slice(0, 160) }); };
try { for (const k of ['', '-why', '-2']) localStorage.removeItem('sand-dollar-engine' + k); } catch (_) { }      // the marks of older versions: they kept WebGL 2 too long
const useOld = (why, minutes) => { old_(why, minutes); location.reload(); };
let backAt = -1e9; document.addEventListener('visibilitychange', () => backAt = performance.now());      // the last time that you left the page or came back
if (START.fails > 1 && START.fails % 2 === 0) old_('stopped two times at the start: ' + START.info?.bad?.join(', '), 60);      // the page stopped two times while it started
let tool_ = null; if (navigator.gpu && !/[?&]gl\b/.test(location.search) && Date.now() > slow_().until) { START.at('WebGPU'); try { tool_ = await Promise.race([GPU.open(), new Promise(ok => setTimeout(ok, 6000))]) && GPU.on(canvas, { hdr: wantHdr() }); } catch (e) { console.warn(e); } }
if (!tool_) { START.at('WebGL 2'); GPU = GL2; tool_ = await GPU.open() && GPU.on(canvas); }
const gl = tool_; if (!gl) { $('nogl').hidden = false; $('load').remove(); throw new Error('No WebGPU and no WebGL 2'); }
HDR_.addEventListener?.('change', () => { gl.setup(wantHdr()); wake.go(); relight(); });
// Safari tells the screen that the sea needs only the light that the screen gives now. On an iPhone that is "no more than white" until something else asks for more.
// A video with HDR asks for it: a small one in the corner, 4 points wide, in the colour of the water. When the screen follows, the sea is set up again, to use the new light.
let relight = () => { };      // the buttons follow; they come later
const wake = { v: null, note: 'off', go() {
  if (!gl.look.hdr) return; let v = wake.v;
  if (!v) { v = wake.v = document.createElement('video'); for (const k of ['muted', 'loop', 'playsInline', 'autoplay', 'disableRemotePlayback', 'disablePictureInPicture']) v[k] = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
    v.style.cssText = 'position:absolute;left:0;top:0;width:4px;height:4px;pointer-events:none;z-index:99;dynamic-range-limit:no-limit'; v.src = 'hdr.mp4'; wake.note = 'waits';
    v.addEventListener('playing', () => { if (wake.note === 'plays') return; wake.note = 'plays'; for (const ms of [700, 2500]) setTimeout(() => { if (gl.look.hdr) { gl.setup(true); relight(); } }, ms); });
    v.addEventListener('error', () => { wake.note = 'error ' + (v.error?.code || ''); v.remove(); }); document.body.append(v); }
  v.play()?.catch(e => { if (wake.note === 'waits') wake.note = 'waits: ' + e.name; }); } };
wake.go();
// The phone can take the graphics chip away, for example after a long time in the background. Then the page starts again at the same place
// Three times in 10 minutes while you play is too much (or three times in one minute while the page opens: an iPhone can take the chip once when a new page follows an old one): then WebGL 2 draws for half an hour. A chip that goes away while you are in another app does not count
GPU.onlost = () => { const now = Date.now(), away = document.hidden || performance.now() - backAt < 15000, k = 'sand-dollar-losses', list = note_(k) || [], last_ = list[list.length - 1]; if (GPU.gl && last_ && now - last_.t < 20000) return;
  list.push({ t: now, s: performance.now() / 1000 | 0, why: String(GPU.errors.slice(-1)).slice(0, 90), away: away ? 1 : 0, gl: GPU.gl ? 1 : 0 }); note_(k, list.slice(-8)); try { store(); } catch (_) { }
  const many = list.filter(q => !q.away && !q.gl && now - q.t < (q.s < 15 ? 1 : 10) * MINUTE).length > 2, go = () => document.hidden ? addEventListener('visibilitychange', go, { once: true }) : many && !away && !GPU.gl ? useOld('lost three times in 10 minutes: ' + GPU.errors.slice(-1), 30) : location.reload(); go(); };
if (!GPU.gl) setTimeout(() => { const s = slow_(); if (s.n) note_(ENGINE, { ...s, n: 0, t: 0 }); }, 10 * MINUTE);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (r, dt) => 1 - Math.exp(-r * dt);

// ---------- settings you can tune ----------
const W = 6400;                 // width of the part of the sea that exists at one time. It moves with you: see "the moving window"
const SUN = [0.62, 0.78], SUNDIR = [-.44, -.55, .71];       // shadows go this way; the sun is there. The time of day changes both, see sunMoves()
const DAYLONG = 300, light_ = { low: 0, len: 1, tint: [1, 1, 1], shade: [1, 1, 1], beam: [.75, .97, 1], scatter: [0, 0, 0], deep: [0, 0, 0] };   // DAYLONG: seconds from morning to evening
const BREATH = 19;              // seconds of air
const EYE = 560, RISE = 11, ROCK = 24;      // your height above the sand at the top, and the height of a ridge: more difference, more depth
// Swipe. All speeds are in screen pixels a second. SWIPE: how far you move for the finger's distance. DEEP: the same at the bottom, as a part of that.
// FLOW: how quickly the water lets you follow the finger (less = heavier). SOFT: how softly a push starts and turns round (less = softer). GLIDE: how fast the glide fades (less = longer). TOP: top speed. STREAK: how many swipes the same way can add 15% each to it.
const SWIPE = 0.38, DEEP = 0.66, FLOW = 5, SOFT = 18, GLIDE = 0.75, TOP = 400, STREAK = 4; let streak = 0;
// You swim forward better than sideways. SIDE: how far you go sideways, as a part of forward. HEAVY: how quickly a push to the side starts, as a part of forward.
const SIDE = 0.68, HEAVY = 0.58, aside = (x, y) => lerp(1, .74, x * x / (x * x + y * y || 1));
// A push on a glide in the same direction always adds a little, less and less up to the limit. Without this, a gentle swipe in a fast glide did nothing.
const row = (top, deep) => lerp(top, deep, me.d);      // how much a row of pushes the same way adds: at the surface, below
const plus = (on, l, most) => on > 0 ? on + l * row(.8, .42) * Math.max(0, 1 - on / most) : l;
const REACH = 0.6;              // how deep you must be to uncover finds
const DOLLARS = 52, SHELLCOUNT = 22, PLAIN = 8, RUBBLE = 42;   // how many: sand dollars, coloured shells, plain white shells, pieces of white coral (128 at most)
const FINDS = DOLLARS + SHELLCOUNT + PLAIN + RUBBLE, sort = i => i < DOLLARS ? 0 : i < DOLLARS + SHELLCOUNT ? 1 : i < DOLLARS + SHELLCOUNT + PLAIN ? 2 : 3;   // 0 sand dollar, 1 shell, 2 white shell, 3 coral
const WHITE = 0.65;              // part of the sand dollars that are clean white
// Sea floor styles. k: ridge direction and spacing, warp: how wavy, look: amount of dark sand, light, where the dark sand starts. gaps: ridges break up.
const FLOOR = {
  long: { k: [17, 82], warp: 1, look: [.38, .17, .52], brown: [0.74, 0.63, 0.49] },
  soft: { k: [10, 42], warp: .7, look: [.32, .12, .46], brown: [0.78, 0.68, 0.54] },
  broken: { k: [14, 68], warp: 1.5, look: [.40, .19, .50], brown: [0.72, 0.61, 0.47], gaps: 1 },
  fine: { k: [22, 108], warp: 1.2, look: [.36, .20, .50], brown: [0.74, 0.63, 0.49] }
};
// Colours: at the surface, in the distance, pale sand, dot.
const PALE = [0.985, 0.94, 0.865], CORAL = 0.95;   // CORAL: below 1 is darker

// ---------- saved in this browser ----------
const KEY = 'sand-dollar-drift-dev';
let save = { finds: [], floor: 'long', sound: true };
try { save = Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
if (!FLOOR[save.floor]) save.floor = 'long';
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };

let blurs = false;
// ---------- the map of the sea floor ----------
const N = 512, map = new Float32Array(N * N * 4), R = Math.random; if (save.sea == null) save.sea = R() * 1e9 | 0;      // save.sea: the number that the whole sea is made from. It stays the same, so you can find a good reef again
const wrap = v => ((v % W) + W) % W, near = (v, c) => { const d = v - c; return d >= -W / 2 && d < W / 2 ? d : ((d + W * 1.5) % W + W) % W - W / 2; };
const reefs = [];
const step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
// The large sand bars. One current makes them all, so they are long, calm curves that lie almost parallel to each other and to the small ridges, far apart. A slow back on one side, a steeper front on the other.
// x, y: the middle, L: half of the length, (nx, ny): across, up to the high side, s: how high (1 = 15 units), bend: the curve. world.js makes them
const bars = [], HIGH = 15;
const barAt = (q, s) => q.bend[0] * Math.sin(s / q.L * 1.7 + q.bend[1]) + q.bend[2] * Math.sin(s / q.L * 4.1 + q.bend[3]);      // where the line of the bar is, at s along it
// The nearest bar. d: distance from its line (above 0 on the high side), k: how strong (the ends run out slowly), nx, ny: the way up, wide: how wide the front is. bank() in FS_FLOOR has the same rule.
// The lines are 880 units apart, so each bar is gone at 436 units from its line, before the next one starts. Without that, the change from one to the other is a zigzag line in the sand.
function barNear(x, y) {
  let best = null; for (const q of bars) {
    const dx = near(x, q.x), dy = near(y, q.y), s = dy * q.nx - dx * q.ny, e = Math.abs(s) / q.L; if (e > 1.1) continue; const c = dx * q.nx + dy * q.ny; if (Math.abs(c) > 640) continue;
    const f = (barAt(q, s + 2) - barAt(q, s - 2)) / 4, l = Math.hypot(1, f), d = (c - barAt(q, s)) / l, k = q.s * (1 - step(.15, 1, e)) * (1 - step(330, 436, Math.abs(d)));
    if (!best || k > best.k || k === best.k && Math.abs(d) < Math.abs(best.d)) best = { q, s, d, k, nx: (q.nx + q.ny * f) / l, ny: (q.ny - q.nx * f) / l }; }
  return best;
}
const fl = FLOOR[save.floor], K = fl.k;
function floorAt(x, y) {
  const u = wrap(x) / W * N - .5, v = wrap(y) / W * N - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, m = n => (n + N) % N, out = [];
  for (let c = 0; c < 4; c++) { const at = (a, b) => map[(m(b) * N + m(a)) * 4 + c]; out.push(lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g)); }
  return out;
}

// How high the rock is at a place (0 = sand). tiers: the level, from levels() in world.js; the shader has the same numbers in BARS
const tiers = new Float32Array(N * N).fill(1), barK = new Float32Array(N * N);      // barK: how strong a sand bar is; it fades out near a reef
const lays = new Float32Array(N * N * 4);      // the two upper layers: where they are, and their heights
function grid(x, y, get) { const u = wrap(x) / W * N - .5, v = wrap(y) / W * N - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a, b) => get((b + N) % N * N + (a + N) % N); return lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g); }
function baseAt(x, y) { const on = step(.44, .52, floorAt(x, y)[2]); return on && ROCK * .9 * on * grid(x, y, k => tiers[k]); }
const layAt = (x, y) => [0, 1, 2, 3].map(c => grid(x, y, k => lays[k * 4 + c]));
function rockAt(x, y) { const [a, b, h2, h3] = layAt(x, y), z = baseAt(x, y); return lerp(lerp(z, ROCK * .9 * h2, step(.42, .54, a)), ROCK * .9 * h3, step(.42, .54, b)); }

// ---------- programs ----------
// A program that the phone makes in the background. ok(program) comes when it is ready
const progLater = (vs, fs, ok, like) => setTimeout(() => { const p = gl.program(vs, fs); if (like) GPU.like(p, like.p).then(() => ok({ p, u: p.u })); else ok({ p, u: p.u }); }, 60);
let progs_ = 0;
const prog = (vs, fs) => {
  START.at('program ' + ++progs_);
  const p = gl.program(vs, fs); return { p, u: p.u };
};
const pFloor = prog(VS_FAR, FS_GROUND), pPaint = prog(VS_FULL, FS_PAINT), pSpr = prog(VS_SPR, FS_SPR), only = {},      // only: small programs for one kind of thing: fish, bits, bubbles. They are much faster than the one that can draw everything
  // They are made after the start, one at a time and in the background (see later). Until then the large program does the work
  pDust = prog(VS_SPR, FS_DUST), pLight = prog(VS_LIGHT, FS_LIGHT), pWater = prog(VS_WATER, FS_WATER), pWet = prog(VS_WATER, FS_WET), pWater2 = prog(VS_WATER, FS_WATER2), pBeam = prog(VS_FULL, FS_BEAM);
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
{ // the rough skin of the rock, made one time
  const p = prog(VS_FULL, FS_CRAG), fb = gl.createFramebuffer(), draw = (t, part) => { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.uniform1i(p.u.part, part); gl.drawArrays(gl.TRIANGLES, 0, 3); }; gl.disable(gl.BLEND); gl.viewport(0, 0, 1024, 1024); gl.useProgram(p.p); gl.uniform1i(p.u.from, 13);
  const a = tex(13, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); gl.texStorage2D(gl.TEXTURE_2D, 11, gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? gl.R16F : gl.R8, 1024, 1024); const b = tex(23, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, 1024, 1024);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, null); draw(a, 0); gl.bindTexture(gl.TEXTURE_2D, a); gl.generateMipmap(gl.TEXTURE_2D); draw(b, 1); gl.activeTexture(gl.TEXTURE23); gl.generateMipmap(gl.TEXTURE_2D); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, null); gl.deleteTexture(a); gl.deleteFramebuffer(fb); gl.deleteProgram(p.p);
}
const life = buildLife(), C = life.cells;
tex(1, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, life.atlas); gl.generateMipmap(gl.TEXTURE_2D);
// Fish: skin (9), bump map and shine (10), body shapes (11). Corals: bump map (12). The parts of a bump map come as gray pictures; one small drawing puts them together.
life.atlas.width = life.atlas.height = 1; await pause();
{ const im = await take('fish'); tex(9, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.flush(); drop(im); await pause(); }
{ const t = []; for (const [i, k] of ['fishX', 'fishY', 'fishS'].entries()) { const im = await take(k); t.push(tex(13 + i, gl.NEAREST, gl.CLAMP_TO_EDGE)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); gl.flush(); drop(im); await pause(); }
  const p = prog(VS_FULL, FS_JOIN), fb = gl.createFramebuffer(), va = gl.createVertexArray(), w = 2048, h = 1024; gl.bindVertexArray(va); gl.useProgram(p.p); gl.disable(gl.BLEND); [...'abc'].forEach((n, i) => gl.uniform1i(p.u[n], 13 + i));
  const o = tex(10, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texStorage2D(gl.TEXTURE_2D, 9, gl.RGBA8, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o, 0); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.generateMipmap(gl.TEXTURE_2D); t.forEach(x => gl.deleteTexture(x));
  gl.deleteFramebuffer(fb); gl.deleteProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.flush(); await pause(); }
{ // skins of the corals: 16 layers. 14: colour and cut-out. 15: bump map
  const c = mk(512, 512), g = c.getContext('2d', { willReadFrequently: true }), read = (im, i) => { g.clearRect(0, 0, 512, 512); g.drawImage(im, -(i % 4) * 512, -(i >> 2) * 512); return g.getImageData(0, 0, 512, 512).data; }, any = gl.getExtension('EXT_texture_filter_anisotropic');
  const layers = (unit, fmt, k, f) => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); for (const [k, v] of [['MIN_FILTER', gl.LINEAR_MIPMAP_LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.REPEAT], ['WRAP_T', gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl['TEXTURE_' + k], v);
    if (any) gl.texParameterf(gl.TEXTURE_2D_ARRAY, any.TEXTURE_MAX_ANISOTROPY_EXT, 2); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, fmt, 512, 512, 16); for (let i = 0; i < 16; i++) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 512, 512, 1, k, gl.UNSIGNED_BYTE, f(i)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.flush(); };
  let im = await take('skinA'); const cut = { 12: read(im, 12), 13: read(im, 13) }; drop(im); im = await take('skin');
  layers(14, gl.RGBA8, gl.RGBA, i => { const o = new Uint8Array(read(im, i)), b = cut[i]; for (let k = 3; k < o.length; k += 4) o[k] = b ? b[k - 3] : 255; return o; }); drop(im); await pause();
  im = await take('skinY'); const up = Array.from({ length: 16 }, (_, i) => { const b = read(im, i), o = new Uint8Array(b.length / 4); for (let k = 0; k < o.length; k++) o[k] = b[k * 4]; return o; }); drop(im); im = await take('skinX');
  layers(15, gl.RG8, gl.RG, i => { const a = read(im, i), b = up[i], o = new Uint8Array(a.length / 2); for (let k = 0; k < b.length; k++) { o[k * 2] = a[k * 4]; o[k * 2 + 1] = b[k]; } return o; }); drop(im); c.width = c.height = 1; await pause(); }
// models of the corals: all of them in one buffer
{ // the wide noise of the sea floor (FS_SLOW)
  const fine = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), p = prog(VS_FULL, FS_SLOW), t = gl.createTexture(), fb = gl.createFramebuffer(), A = gl.TEXTURE_2D_ARRAY; gl.activeTexture(gl.TEXTURE10); gl.bindTexture(A, t); gl.texStorage3D(A, 1, fine ? gl.RGBA16F : gl.RGBA8, 1024, 1024, 3);
  for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(A, gl['TEXTURE_' + k], gl.LINEAR); for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(A, gl['TEXTURE_' + k], gl.REPEAT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 1024, 1024); gl.useProgram(p.p); for (let i = 0; i < 3; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i); gl.uniform1i(p.u.part, i); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(p.p);
}
for (const unit of [16, 22]) { tex(unit, gl.LINEAR, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.FLOAT, null); }      // the sand bars as a picture: distance, strength, the way up
let sun3 = {}, sun4 = {}, sun5 = {}, sunMix = 1, sunFrom = 0, sunTook = .33, sunTex;      // sun3: the new shadow picture, sun5: the one before it, sun4: the one that is being made. sunMix: how much of the new one shows
const shapes = {}, SM = 640, ROWN = 2400, rows = new Float32Array(ROWN * 28), cBuf = [gl.createBuffer(), gl.createBuffer()], pFar = prog(VS_CORAL, FS_CORAL.replace('#version 300 es', '#version 300 es\n#define FAR 1')), pCoral = prog(VS_CORAL, FS_CORAL), pNet = prog(VS_CORAL, FS_CORAL.replace('#version 300 es', '#version 300 es\n#define NET 1'));
// Two plants that grow here, in the same form as the other models: sea whips (tall, thin, brown stems with a few forks) and tufts of small brown seaweed (flat, wavy leaves)
const grown = raw => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, parts = [raw]; let end = raw.length; const put = a => { const pad = (16 - end % 16) % 16; parts.push(new Uint8Array(pad), new Uint8Array(a.buffer)); const at = end + pad; end = at + a.byteLength; return at; };
  const tube = (P, I, path, wide, thin, side, sides, pale) => { const base = P.length, n = path.length; for (let i = 0; i < n; i++) { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], q = path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]; let u = [side[0] - d[0] * (side[0] * d[0] + side[1] * d[1]), side[1] - d[1] * (side[0] * d[0] + side[1] * d[1]), -d[2] * (side[0] * d[0] + side[1] * d[1])]; const ul = Math.hypot(...u) || 1; u = u.map(v => v / ul); const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], w = wide(i / (n - 1)), t = thin(i / (n - 1));
      for (let k = 0; k < sides; k++) { const e = k * TAU / sides, c = Math.cos(e), s = Math.sin(e), N = [0, 1, 2].map(j => u[j] * c / Math.max(w, .01) + v[j] * s / Math.max(t, .01)), nl = Math.hypot(...N) || 1; P.push([[0, 1, 2].map(j => q[j] + u[j] * c * w + v[j] * s * t), N.map(x => x / nl), pale(i / (n - 1)), .35 + .65 * Math.min(1, q[2] / 9 + i / n * .5)]); if (i) { const A = base + i * sides + k, B = base + i * sides + (k + 1) % sides; I.push(A - sides, B - sides, B, A - sides, B, A); } } } };
  const make = (n, f, count) => { CORALS[n] = []; for (let c = 0; c < count; c++) { const P = [], I = []; f(P, I); let m = 0, h = 0, r = 0; for (const [p] of P) { m = Math.max(m, ...p.map(Math.abs)); h = Math.max(h, p[2]); r = Math.max(r, Math.hypot(p[0], p[1])); } const buf = new ArrayBuffer(P.length * 16), v = new DataView(buf); P.forEach(([p, N, pale, ao, mark = 0], i) => { const o = i * 16; v.setInt16(o + 6, mark / 32 * 32767, true); for (let k = 0; k < 3; k++) { v.setInt16(o + k * 2, Math.round(p[k] / m * 32767), true); v.setInt8(o + 12 + k, Math.round(N[k] * 127)); } v.setUint8(o + 10, pale * 255); v.setUint8(o + 11, ao * 255); });
      const a = put(new Uint8Array(buf)), b = put(new Uint16Array(I)); CORALS[n].push([a, P.length, b, I.length, b, I.length, m, h, r]); } };
  make('whip', (P, I) => { const stems = 9 + rnd() * 5 | 0; for (let i = 0; i < stems; i++) { const a = i * 2.4 + rnd() * .8, x = Math.cos(a) * rnd() * 4, y = Math.sin(a) * rnd() * 4, H = 27 + rnd() * 17, out = 5 + rnd() * 13, w1 = (rnd() - .5) * 5, ph = rnd() * 6, at = t => [x + Math.cos(a) * out * t ** 1.5 + Math.cos(a + 1.57) * w1 * Math.sin(t * 4 + ph) * t, y + Math.sin(a) * out * t ** 1.5 + Math.sin(a + 1.57) * w1 * Math.sin(t * 4 + ph) * t, -2 + (H + 2) * t], thick = .62 + rnd() * .22, line = (f, n) => Array.from({ length: n }, (_, k) => f(k / (n - 1)));
      tube(P, I, line(at, 9), t => thick * (1.15 - .5 * t), t => thick * (1.15 - .5 * t), [Math.cos(a + 1.5), Math.sin(a + 1.5)], 5, t => t * t * .8); for (let k = rnd() * 2.6 | 0; k--;) { const t0 = .25 + rnd() * .4, q = at(t0), b = a + (rnd() < .5 ? -1 : 1) * (.7 + rnd() * .8), far = 4 + rnd() * 6, up = (H - q[2]) * (.65 + rnd() * .35); tube(P, I, line(t => [q[0] + Math.cos(b) * far * Math.sin(t * 1.57) + Math.cos(a) * out * .4 * t * t, q[1] + Math.sin(b) * far * Math.sin(t * 1.57) + Math.sin(a) * out * .4 * t * t, q[2] + up * t ** 1.3], 7), t => thick * (.9 - .35 * t), t => thick * (.9 - .35 * t), [Math.cos(b + 1.5), Math.sin(b + 1.5)], 5, t => .2 + t * t * .7); } } }, 3);
  make('algae', (P, I) => { const n = 17 + rnd() * 8 | 0; for (let i = 0; i < n; i++) { const a = i * 2.4 + rnd() * .9, x = Math.cos(a) * rnd() * 3, y = Math.sin(a) * rnd() * 3, L = 5 + rnd() * 6.5, up = .35 + rnd() * .9, w = .55 + rnd() * .55, cu = (rnd() - .5) * 1.6, ph = rnd() * 6; let px = x, py = y, pz = -.5; const path = []; for (let k = 0; k < 7; k++) { path.push([px, py, pz]); const t = k / 6, b = a + cu * t + .35 * Math.sin(t * 5 + ph), e = up * (1.2 - 1.1 * t); px += Math.cos(b) * Math.cos(e) * L / 6; py += Math.sin(b) * Math.cos(e) * L / 6; pz += Math.sin(e) * L / 6 + .16 * Math.sin(t * 9 + ph); }
      tube(P, I, path, t => w * (.35 + 1.1 * Math.sin(Math.min(1, t * 1.15) * 2.6)) * (1 + .25 * Math.sin(t * 19 + ph)), t => .13, [Math.cos(a + 1.57), Math.sin(a + 1.57)], 4, t => t * .75); } }, 3);
  // A tuft of thin, wispy brown seaweed that grows on the sand: fine strands with side strands, from one foot
  make('tuft', (P, I) => { const n = 24 + rnd() * 8 | 0; for (let i = 0; i < n; i++) { const a = i * 2.4 + rnd() * .9, L = 5.5 + rnd() * 6.5, up = .45 + rnd() * .95, cu = (rnd() - .5) * 2.2, ph = rnd() * 6, w = .20 + rnd() * .12; const run = (x, y, z, a, L, up, N, w) => { const path = []; for (let k = 0; k < N; k++) { path.push([x, y, z]); const t = k / (N - 1), b = a + cu * t + .5 * Math.sin(t * 5 + ph), e = up * (1.15 - 1.05 * t); x += Math.cos(b) * Math.cos(e) * L / (N - 1); y += Math.sin(b) * Math.cos(e) * L / (N - 1); z += Math.sin(e) * L / (N - 1); } tube(P, I, path, t => w * (1.2 - .8 * t), t => w * (1.2 - .8 * t), [Math.cos(a + 1.57), Math.sin(a + 1.57)], 3, t => .15 + t * .7); return path; };
      const path = run(Math.cos(a) * rnd() * .9, Math.sin(a) * rnd() * .9, -.4, a, L, up, 7, w); for (let k = 0; k < 3; k++) { const q = path[2 + k], s = k & 1 ? 1 : -1; run(...q, a + s * (.6 + rnd() * .5), L * (.42 - k * .07), up * .6, 4, w * .75); } } }, 3);
  // Seagrass: flat, narrow blades in bunches, some short, some long and bent over
  make('grass', (P, I) => { for (let i = 0; i < 25; i++) { const a = i * 2.4 + rnd(), d = Math.sqrt(rnd()) * 7, L = 7 + rnd() * 8, b = a + (rnd() - .5) * 1.8, out = .25 + rnd() * .75, w = .36 + rnd() * .16, path = Array.from({ length: 6 }, (_, k) => { const t = k / 5; return [Math.cos(a) * d + Math.cos(b) * L * out * t ** 1.7, Math.sin(a) * d + Math.sin(b) * L * out * t ** 1.7, -.4 + L * (t - .42 * out * t * t)]; }); tube(P, I, path, t => w * (1 - .55 * t ** 4), () => .09, [Math.cos(b + 1.57), Math.sin(b + 1.57)], 4, t => t ** 3 * .9); } }, 3);
  // A broken branch of an antler coral that lies on the sand
  make('antler', (P, I) => { const arm = (x, y, z, a, L, w, deep) => { const path = [], cu = (rnd() - .5) * .9, N = 5; for (let k = 0; k < N; k++) { path.push([x, y, z + .8 * Math.sin(k * 1.3 + a)]); if (deep < 3 && k > 0 && k < 4 && rnd() < .72 - deep * .12) arm(x, y, z, a + (rnd() < .5 ? -1 : 1) * (.55 + rnd() * .5), L * (.42 + rnd() * .22), w * .8, deep + 1); a += cu / N; x += Math.cos(a) * L / N; y += Math.sin(a) * L / N; z += (rnd() - .35) * .8; } tube(P, I, path, t => w * (1.08 - .42 * t ** 3), t => w * (1.08 - .42 * t ** 3), [Math.cos(a + 1.57), Math.sin(a + 1.57)], 6, t => t > .9 ? .8 : 0); }; const L = 17 + rnd() * 7; arm(-L / 2, 0, .5, (rnd() - .5) * .5, L, 1.25, 0); }, 4);
  // Light models of the same plants (name + '_'): each leaf is one flat strip with a round surface direction, so it looks like a thick leaf but has only a few triangles. The leaves stand in a mixed order and each one has the same number of triangles, so the game can draw only a part of them (see LEAF)
  const strip = (P, I, path, wide, side, pale, ao, round = .76) => { const base = P.length, n = path.length; for (let i = 0; i < n; i++) { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, d = [0, 1, 2].map(k => (b[k] - a[k]) / l), t = i / (n - 1), w = wide(t), e = side[0] * d[0] + side[1] * d[1], u = [side[0] - d[0] * e, side[1] - d[1] * e, -d[2] * e], v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], up = v[2] < 0 ? -1 : 1, q = path[i], shade = ao * (.35 + .65 * Math.min(1, q[2] / 8 + t * .55));
      for (const s of i === n - 1 ? [0] : [-1, 1]) P.push([[0, 1, 2].map(k => q[k] + u[k] * s * w), [0, 1, 2].map(k => u[k] * s * round + v[k] * up * Math.sqrt(1 - round * round)), pale(t), shade]); if (i) { const A = base + i * 2; if (i < n - 1) I.push(A - 2, A - 1, A + 1, A - 2, A + 1, A); else I.push(A - 2, A - 1, A); } } };
  const mixed = (n, f) => { const order = Array.from({ length: n }, (_, i) => i); for (let i = n; --i > 0;) { const j = rnd() * (i + 1) | 0; [order[i], order[j]] = [order[j], order[i]]; } order.forEach(f); };
  // one blade of grass: a flat ribbon with the same width all along and a round end. It stands up, then bends over softly, more to the side where the water goes (x). k: 0 = outside, 1 = in the middle, short and upright
  const blade = (P, I, x, y, size, k, wide, points) => { const r0 = Math.atan2(y, x) + (rnd() - .5) * 1.6, b = Math.atan2(Math.sin(r0) * .8, Math.cos(r0) * .8 + .28), L = (points > 5 ? 6 + rnd() * 7.5 : 7 + rnd() * 7) * size * (1 - .25 * k), over = (.72 + rnd() * .62) * (1 - .5 * k), cu = (rnd() - .5) * 1.5, ph = rnd() * TAU, wave = .18 + rnd() * .30, ts = points > 5 ? [0, .12, .24, .36, .48, .6, .71, .81, .9, .97, 1] : [0, .45, .88, 1], path = []; let X = x, Y = y, Z = -.4, was = 0;
    for (const t of ts) { const d = (t - was) * L, m = (t + was) / 2, up = 1.35 - over * 1.35 * m ** 1.3, c = b + cu * m * m + (points > 5 ? wave * Math.sin(m * 5.5 + ph) * Math.min(1, m * 2) : 0); X += Math.cos(c) * Math.cos(up) * d; Y += Math.sin(c) * Math.cos(up) * d; Z += Math.sin(up) * d; path.push([X, Y, Z]); was = t; }
    const n = ts.length - 1; strip(P, I, path, t => wide * (points > 5 ? [.9, 1, 1.05, 1.05, 1, .95, .87, .76, .62, .42, .15] : [.9, 1.05, .85, .2])[Math.round(t * n)], [Math.cos(b + 1.57), Math.sin(b + 1.57)], t => ts[Math.round(t * n)] ** 3 * .75, (.82 + rnd() * .36) * (1 - .22 * k), .30); };
  make('grass_', (P, I) => mixed(50, i => { const k = i < 28 ? 0 : (i - 28) / 22, a = i * 2.4 + rnd(), d = Math.sqrt(rnd()) * (6.5 - 4 * k); blade(P, I, Math.cos(a) * d - 1, Math.sin(a) * d, 1, k, .27 + rnd() * .09, 8); }), 4);
  make('grass', (P, I) => { for (let i = 0; i < 24; i++) { const a = i * 2.4 + rnd(), d = Math.sqrt(rnd()) * 6; blade(P, I, Math.cos(a) * d - 1, Math.sin(a) * d, 1, i > 15 ? .8 : 0, .33, 8); } }, 3);
  // The carpet: many small, low sprouts, close in the middle and open at the edge, so mats beside each other look like one carpet
  make('mat_', (P, I) => { const at = []; for (let i = 0; i < 900 && at.length < 34; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 42, x = Math.cos(a) * d, y = Math.sin(a) * d; if (rnd() < (d / 48) ** 2 || at.some(q => Math.hypot(q[0] - x, q[1] - y) < 5)) continue; at.push([x, y, .22 + rnd() ** 2 * .44]); } mixed(at.length * 7, i => { const [x, y, z] = at[i % at.length], a = i * 2.4 + rnd(), k = i % 7 > 4 ? .8 : 0, B = P.length; blade(P, I, Math.cos(a) * .7 * z, Math.sin(a) * .7 * z, z, k, .25, 4); for (let j = B; j < P.length; j++) { P[j][0][0] += x; P[j][0][1] += y; } }); }, 2);
  // Sea whips and sea rods: a few stems come from one foot, bend out and then grow up, and fork low, like a candle holder. The ends are round. The mark 3 says to FS_CORAL that small polyps cover them
  const candles = (P, I, { mains: M, forks: F, reach, high, thick, fork }) => { const mains = [], all = []; for (let i = 0; i < M; i++) { const a = i * TAU / M + rnd() * .7, out = reach[0] + rnd() * reach[1], H = high[0] + rnd() * high[1], w1 = (rnd() - .5) * 5, ph = rnd() * 6, f = t => { const e = 1 - (1 - t) ** 2.4; return [Math.cos(a) * (1 + out * e) + Math.cos(a + 1.57) * w1 * Math.sin(t * 3.6 + ph) * t, Math.sin(a) * (1 + out * e) + Math.sin(a + 1.57) * w1 * Math.sin(t * 3.6 + ph) * t, -2 + (H + 2) * t ** 1.12]; }; mains.push([f, a, H]); all.push([f, thick * (.84 + rnd() * .2)]); }
    for (let i = 0; i < F; i++) { const [f, a, H] = mains[i % M], t0 = .14 + rnd() * .38, q = f(t0), b = a + ((i / M | 0) & 1 ? -1 : 1) * (.6 + rnd() * .9), far = fork * (3.5 + rnd() * 6), up = (H - q[2]) * (.62 + rnd() * .42), w1 = (rnd() - .5) * 3, ph = rnd() * 6; all.push([t => { const e = 1 - (1 - t) ** 3, m = f(t0 + (1 - t0) * t * .35); return [q[0] + (m[0] - q[0]) * .8 + Math.cos(b) * far * e + Math.sin(b) * w1 * Math.sin(t * 4 + ph) * t, q[1] + (m[1] - q[1]) * .8 + Math.sin(b) * far * e - Math.cos(b) * w1 * Math.sin(t * 4 + ph) * t, q[2] + up * t ** 1.15]; }, thick * (.72 + rnd() * .18)]); }
    mixed(all.length, i => { const [f, w] = all[i], B = P.length, at = [0, .1, .22, .36, .5, .64, .78, .91, .975, 1], wide = t => w * (1.12 - .24 * t) * [1, 1, 1, 1, 1, 1, 1, 1.05, .8, .15][Math.round(t * 9)], e = f(.6), a = Math.atan2(e[1], e[0]); tube(P, I, at.map(f), wide, wide, [Math.cos(a + 1.5), Math.sin(a + 1.5)], 4, t => at[Math.round(t * 9)] ** 3 * .55); for (let j = B; j < P.length; j++) P[j][4] = 3; }); };
  make('whip_', (P, I) => candles(P, I, { mains: 6, forks: 12, reach: [6, 9], high: [27, 16], thick: 1, fork: 1 }), 3);
  make('rod_', (P, I) => candles(P, I, { mains: 6, forks: 14, reach: [11, 7], high: [17, 10], thick: 1.12, fork: .9 }), 3);
  // Feather corals (sea plumes): long soft feathers from one foot. They rise, then bend over and hang a little. Each one has a thin stem and two rows of fine side branches that point to its end
  make('plume_', (P, I) => { const N = 11; mixed(N, i => { const a = i * 2.4 + rnd() * .8, L = 24 + rnd() * 13, bow = .5 + rnd() * .75, cu = (rnd() - .5) * 1.1, steps = 40, line = []; let x = Math.cos(a), y = Math.sin(a), z = -1.5; for (let k = 0; k <= steps; k++) { const t = k / steps, b = a + cu * t, e = 1.42 - bow * 1.65 * t; line.push([x, y, z, b, e]); x += Math.cos(b) * Math.cos(e) * L / steps; y += Math.sin(b) * Math.cos(e) * L / steps; z += Math.sin(e) * L / steps; }
    const on = t => line[Math.round(t * steps)], B = P.length; tube(P, I, Array.from({ length: 9 }, (_, k) => on(k / 8).slice(0, 3)), t => .62 * (1 - .72 * t), t => .62 * (1 - .72 * t), [Math.cos(a + 1.57), Math.sin(a + 1.57)], 3, t => .1 + t * .3); for (let j = B; j < P.length; j++) P[j][4] = 3;
    for (let k = 0; k < 44; k++) { const t = .13 + .86 * (k >> 1) / 21.5 + rnd() * .012, s = k & 1 ? 1 : -1, [x, y, z, b, e] = on(Math.min(1, t)), l = (5.6 * Math.sin(Math.min(1, t * 1.02) * 2.75) ** .7 + .8) * (.85 + rnd() * .3), go = b + s * (.98 - .25 * t), c = Math.cos(e), path = [0, .4, .75, 1].map(v => { const g = go - s * .4 * v, fwd = Math.cos(g - b) * l * v, side = Math.sin(g - b) * l * v; return [x + Math.cos(b) * c * fwd - Math.sin(b) * side, y + Math.sin(b) * c * fwd + Math.cos(b) * side, z + Math.sin(e) * fwd + .5 * v - 1.5 * v * v]; });
      strip(P, I, path, v => .50 * (1 - .35 * v), [Math.cos(b), Math.sin(b)], v => .35 + v * .6, 1.25); } }); }, 3);
  // Sargassum: small, low bushes in a line, joined by a thin root that creeps over the sand and forks. Each bush has short sprigs with narrow leaves and small round floats, and it is wider than high
  const creeping = (P, I, { bushes, step: gap, size, sprigs }) => { const bush = (x, y, big) => { const n = Math.round(sprigs * (.7 + .5 * big)); for (let i = 0; i < n; i++) { const a = i * TAU / n + rnd() * .8, L = size * big * (.6 + rnd() * .6), cu = (rnd() - .5) * 1.3, N = 4, path = []; let X = x, Y = y, Z = .4 + rnd() * 1.6;
        for (let m = 0; m < N; m++) { const b = a + cu * m / (N - 1); path.push([X, Y, Z]); for (const s of [-1, 1]) { const q = b + s * (.55 + rnd() * .6), l = 2 + rnd() * 1.6, up = .4 + rnd() * 1.1; if (m) strip(P, I, [0, .35, .7, 1].map(v => [X + Math.cos(q + s * .3 * v) * l * v, Y + Math.sin(q + s * .3 * v) * l * v, Z + up * Math.sin(v * 2.4)]), v => .38 * Math.sin(.35 + v * 2.55), [Math.cos(q + 1.57), Math.sin(q + 1.57)], v => .12 + v * .25, .95);
            if (rnd() < .42) { const w = .40 + rnd() * .2, c = b + s * (.9 + rnd() * .8), X_ = X + Math.cos(c) * 1.2, Y_ = Y + Math.sin(c) * 1.2, Z_ = Z + .7; strip(P, I, [-1, -.6, 0, .6, 1].map(v => [X_ + v * w, Y_, Z_]), v => w * Math.sqrt(Math.max(.02, 1 - (v * 2 - 1) ** 2)), [0, 1], () => .95, 1.15); } }
          X += Math.cos(b) * L / N; Y += Math.sin(b) * L / N; Z = Math.max(.3, Z + (rnd() - .3) * .9); } strip(P, I, path, t => .2, [Math.cos(a + 1.57), Math.sin(a + 1.57)], () => .1, .9); } };
    const root = (x, y, a, n, main) => { const line = [], ph = rnd() * 6; let at = main ? 0 : gap * .9; const total = gap * n, M = Math.round(8 * n); for (let k = 0; k <= M; k++) { const go = k / M * total; line.push([x, y, .18 + .16 * Math.sin(k * .9 + ph)]); if (go >= at && at < total * .99) { bush(x + (rnd() - .5) * 1.2, y + (rnd() - .5) * 1.2, .62 + rnd() * .55); at += gap * (.7 + rnd() * .6); if (main && rnd() < .5) root(x, y, a + (rnd() < .5 ? -1 : 1) * (.8 + rnd() * .5), 1.5, false); } const b = a + .45 * Math.sin(go * .22 + ph); x += Math.cos(b) * total / M; y += Math.sin(b) * total / M; }
      strip(P, I, line, () => .24, [Math.cos(a + 1.57), Math.sin(a + 1.57)], () => .55, .9); };
    root(-gap * bushes / 2, (rnd() - .5) * 3, (rnd() - .5) * .3, bushes, true); };
  make('sarg', (P, I) => creeping(P, I, { bushes: 3.4, step: 10, size: 6, sprigs: 6 }), 3);
  make('algae_', (P, I) => mixed(32, i => { const k = i < 19 ? 0 : (i - 19) / 13, a = i * 2.4 + rnd() * .9, d = rnd() * 3 * (1 - k * .7), L = (5 + rnd() * 6.5) * (1 - .35 * k), up = .35 + rnd() * .8 + k * .55, w = (.60 + rnd() * .55) * (1 - .25 * k), cu = (rnd() - .5) * 1.6, ph = rnd() * 6; let x = Math.cos(a) * d, y = Math.sin(a) * d, z = -.5; const path = []; for (let j = 0; j < 6; j++) { path.push([x, y, z]); const t = j / 5, b = a + cu * t + .35 * Math.sin(t * 5 + ph), e = Math.min(1.45, up * (1.2 - 1.1 * t)); x += Math.cos(b) * Math.cos(e) * L / 5; y += Math.sin(b) * Math.cos(e) * L / 5; z += Math.sin(e) * L / 5 + .16 * Math.sin(t * 9 + ph); }
    strip(P, I, path, t => w * (.40 + 1.1 * Math.sin(Math.min(1, t * 1.05) * 2.5)) * (1 + .22 * Math.sin(t * 17 + ph)), [Math.cos(a + 1.57), Math.sin(a + 1.57)], t => t * .75, 1 - .15 * k); }), 3);
  make('tuft_', (P, I) => mixed(28, i => { const a = i * 2.4 + rnd() * .9, L = 5.5 + rnd() * 6, up = .45 + rnd() * .95, cu = (rnd() - .5) * 2.2, ph = rnd() * 6, w = .30 + rnd() * .14; const run = (x, y, z, a, L, up, N, w, ao) => { const path = []; for (let k = 0; k < N; k++) { path.push([x, y, z]); const t = k / (N - 1), b = a + cu * t + .5 * Math.sin(t * 5 + ph), e = up * (1.15 - 1.05 * t); x += Math.cos(b) * Math.cos(e) * L / (N - 1); y += Math.sin(b) * Math.cos(e) * L / (N - 1); z += Math.sin(e) * L / (N - 1); } strip(P, I, path, t => w * (1.2 - .7 * t), [Math.cos(a + 1.57), Math.sin(a + 1.57)], t => .15 + t * .7, ao); return path; };
    const path = run(Math.cos(a) * rnd() * .9, Math.sin(a) * rnd() * .9, -.4, a, L, up, 6, w, .9); for (let k = 0; k < 3; k++) { const q = path[1 + k], s = k & 1 ? 1 : -1; run(...q, a + s * (.6 + rnd() * .5), L * (.46 - k * .07), up * .6, 4, w * .8, 1); } }), 3);
  LAYER.sarg = LAYER.algae_ = LAYER.tuft_ = LAYER.rod; LAYER.antler = LAYER.staghorn; LAYER.whip_ = LAYER.rod_ = LAYER.plume_ = LAYER.mat_ = LAYER.grass_ = LAYER.whip = LAYER.algae = LAYER.tuft = LAYER.grass = LAYER.rod; const all = new Uint8Array(end + 16); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } return all; };
{ const d = grown(Uint8Array.from(atob(SHAPES), c => c.charCodeAt(0))), vb = gl.createBuffer(), ib = gl.createBuffer(); { const e = d.slice(); for (const n in CORALS) for (const [a, many_] of CORALS[n]) for (let i = a; i < a + many_ * 16; i += 16) { e[i + 6] = d[i + 10]; e[i + 7] = d[i + 11]; for (let k = 0; k < 4; k++) e[i + 8 + k] = d[i + 6 + k]; } gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, e, gl.STATIC_DRAW); } gl.bindVertexArray(null);
  let total = 0; for (const n in CORALS) for (const m of CORALS[n]) total += m[3] + m[5]; const all = new Uint16Array(total); let o = 0;
  for (const n in CORALS) shapes[n] = CORALS[n].map(([a, , b, c, b2, c2, m, h, r, r0 = r]) => { const va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    [[3, gl.SHORT, 0], [2, gl.SHORT, 8], [2, gl.UNSIGNED_BYTE, 6], [3, gl.BYTE, 12]].forEach(([k, t, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, t, true, 16, a + at); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bindVertexArray(null); all.set(new Uint16Array(d.buffer, b, c), o); all.set(new Uint16Array(d.buffer, b2, c2), o + c); o += c + c2; return { va, first: (o - c - c2) * 2, n: c, first2: (o - c2) * 2, n2: c2, m, h, r, r0 }; });      // r0: the room that it takes in the world
  // Simpler models for small pictures of a coral: all points in one small cell become one point, and triangles that fall together go away. cell: width of a cell in the units of the model
  const more = []; let at_ = total; const map_ = new Map(), had = new Set();
  for (const n in CORALS) shapes[n].forEach((q, i) => { const [a, bytes] = CORALS[n][i], P = new Int16Array(d.buffer, a), few = all.subarray(q.first2 / 2, q.first2 / 2 + q.n2), net = LAYER[n] === 12 || LAYER[n] === 13; q.lods = [{ first: q.first2, n: q.n2, cell: 0 }]; if (n.endsWith('_')) { q.each = { grass_: 57, algae_: 27, mat_: 15, whip_: 216 }[n]; return; } if (n === 'fan') { let lo = 9, hi = 0, A = 0, B = 0; const I = all.subarray(q.first / 2, q.first / 2 + q.n), f = q.m / 32767, U = 32 / 32767; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 8, I[t + 1] * 8, I[t + 2] * 8]; for (const v of [a, b, c]) { lo = Math.min(lo, P[v + 2] * f); hi = Math.max(hi, P[v + 2] * f); } if (P[a + 3] * U > 9) { A += Math.abs((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a])) * f * f; B += Math.abs((P[b + 3] - P[a + 3]) * (P[c + 4] - P[a + 4]) - (P[b + 4] - P[a + 4]) * (P[c + 3] - P[a + 3])) * U * U; } } q.up = [hi - lo, lo, Math.sqrt(B / A)]; }      // up: height of the bent sheet of a sea fan, its lowest point, and tiles of the net for each unit
    for (const f of net ? [90, 60, 42, 30, 20, 14, 10] : [26, 19, 13, 9, 6.5, 4.5]) { const cell = q.r / q.m / f; map_.clear(); had.clear(); const k = 1 / 32767 / cell, N8 = new Int8Array(d.buffer, a), to = v => { const o = v * 8, b = v * 16 + 12, nx = N8[b] >> 6, ny = N8[b + 1] >> 6, key = ((Math.round(P[o] * k) + 512) * 1024 + Math.round(P[o + 1] * k) + 512) * 1024 + Math.round(P[o + 2] * k) + 512 + (net || f < 14 ? 0 : ((nx + 2) * 4 + ny + 2) * 1073741824), h = map_.get(key); if (h != null) return h; map_.set(key, v); return v; };
      const out = [], last = q.lods.at(-1); for (let t = 0; t < few.length; t += 3) { const x = to(few[t]), y = to(few[t + 1]), z = to(few[t + 2]); if (x === y || y === z || x === z) continue; const a = Math.min(x, y, z), b = Math.max(x, y, z), key = (a * 65536 + b) * 65536 + x + y + z - a - b; if (had.has(key)) continue; had.add(key); out.push(x, y, z); }      // had: a triangle that is there already is not drawn again
      if (out.length < last.n * .75) { q.lods.push({ first: at_ * 2, n: out.length, cell }); at_ += out.length; more.push(out); } } });
  { const big = new Uint16Array(at_); big.set(all); let o = total; for (const m of more) { big.set(m, o); o += m.length; } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big, gl.STATIC_DRAW); }
  { const A = gl.TEXTURE_2D_ARRAY; sunTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(A, sunTex); gl.texStorage3D(A, 1, gl.DEPTH_COMPONENT24, SM, SM, 3); for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE], ['COMPARE_FUNC', gl.LEQUAL]]) gl.texParameteri(A, gl['TEXTURE_' + k], v);
    [sun3, sun4, sun5].forEach((o, i) => { o.layer = i; o.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, o.fbo); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, sunTex, 0, i); gl.drawBuffers([gl.NONE]); }); }
  // The numbers of the corals: cBuf[0] for the picture, cBuf[1] for the shadow picture. Each model reads its own part of them
  for (const n in shapes) for (const q of shapes[n]) { gl.bindVertexArray(q.va); for (let i = 4; i < 11; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } } gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
{ const d = new Float32Array(64 * 64 * 4); BODIES.forEach((b, i) => b.forEach((v, k) => d[i * 256 + k] = v / 10000)); tex(11, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 64, 64, 0, gl.RGBA, gl.FLOAT, d); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); }
tex(2, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); gl.texStorage2D(gl.TEXTURE_2D, 8, gl.RGBA8, 2048, 4096);
// The picture of the bottom: colour, and the height in its alpha. It is made complete in each frame
const sceneTex = tex(3, gl.LINEAR, gl.CLAMP_TO_EDGE), sceneFbo = gl.createFramebuffer();
const lightTex = tex(5, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT), lightFbo = gl.createFramebuffer(), beamTex = tex(8, gl.LINEAR, gl.CLAMP_TO_EDGE), beamFbo = gl.createFramebuffer(), wetTex = [tex(18, gl.LINEAR, gl.CLAMP_TO_EDGE), tex(19, gl.LINEAR, gl.CLAMP_TO_EDGE)], wetFbo = gl.createFramebuffer(), dustTex = tex(17, gl.LINEAR, gl.CLAMP_TO_EDGE), dustFbo = gl.createFramebuffer();   // dust: the sand in the water, a very small picture
const F = 20, MAX = 3000, buf = new Float32Array(MAX * F), ring = [], empty = gl.createVertexArray(); let count = 0;
// Twelve buffers in turn, so the program never writes in one that the phone still draws from. send: only the numbers that are in use
for (let k = 0; k < 12; k++) { const va = gl.createVertexArray(), vb = gl.createBuffer(); ring.push([va, vb]); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16); gl.vertexAttribDivisor(i, 1); } }
const send = () => { const [va, vb] = ring[ring.at_ = ((ring.at_ | 0) + 1) % ring.length]; gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf, 0, count * F); };
let foot_ = 0, top_ = 0, round_ = 0, extra = 0; const tallness = (a, b, c) => { foot_ = a; top_ = b; round_ = c; };   // height of the next pictures, for the light
function quad(x, y, hw, hh, cell, r, g, b, a, rot, kind, p, atlas) {
  if (count >= MAX) return; const o = count++ * F, c = buf;
  c[o] = x; c[o + 1] = y; c[o + 2] = hw; c[o + 3] = hh; c[o + 4] = cell[0]; c[o + 5] = cell[1]; c[o + 6] = cell[2]; c[o + 7] = cell[3];
  c[o + 8] = r; c[o + 9] = g; c[o + 10] = b; c[o + 11] = a; c[o + 12] = rot; c[o + 13] = kind; c[o + 14] = p; c[o + 15] = atlas; c[o + 16] = foot_; c[o + 17] = top_; c[o + 18] = round_; c[o + 19] = extra;
}
const NOCELL = [0, 0, 1, 1];

// The picture of the rubble between the reefs: old broken branches of coral that lie over each other, and small splinters. It repeats every 533 units. rgb: colour, a: height
{ const N = 1024, U = N / (6400 / 12), H = new Float32Array(N * N), T_ = new Uint8Array(N * N), px = new Uint8Array(N * N * 4); let s_ = 77; const r = () => (s_ = (s_ * 16807) % 2147483647) / 2147483647, INK = [[.64, .61, .45], [.58, .58, .42], [.68, .64, .47], [.50, .53, .35]], inks = [];
  const bone = (ax, ay, bx, by, ra, rb, z0, z1, ink) => { const m = Math.max(ra, rb) + 1, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1; for (let y = Math.floor(Math.min(ay, by) - m); y <= Math.max(ay, by) + m; y++) for (let x = Math.floor(Math.min(ax, bx) - m); x <= Math.max(ax, bx) + m; x++) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), ex = x - ax - dx * t, ey = y - ay - dy * t, R = ra + (rb - ra) * t, q = 1 - (ex * ex + ey * ey) / (R * R); if (q <= 0) continue; const h = z0 + (z1 - z0) * t + Math.sqrt(q) * R * .85, o = ((y % N + N) % N) * N + (x % N + N) % N; if (h > H[o]) { H[o] = h; T_[o] = ink; } } };
  const branch = (x, y, a, len, w, z, ink, deep) => { const n = 3 + r() * 2 | 0, cu = (r() - .5) * .7, lean = (r() - .5) * 3; let fork = deep ? 0 : r() < .62 ? 1 + (r() < .4) : 0; for (let i = 0; i < n; i++) { const X = x + Math.cos(a) * len / n, Y = y + Math.sin(a) * len / n, w2 = w * (.86 + r() * .12); bone(x, y, X, Y, w, w2, z + lean * i / n, z + lean * (i + 1) / n, ink); if (fork && i && r() < .6) { fork--; branch(X, Y, a + (r() < .5 ? -1 : 1) * (.6 + r() * .5), len * (.25 + r() * .3), w2 * .82, z + lean * i / n, ink, 1); } x = X; y = Y; w = w2; a += cu + (r() - .5) * .45; } };
  for (let i = 0; i < 235; i++) { const k = .92 + r() * .14; inks.push(INK[r() < .88 ? r() * 3 | 0 : 3].map(c => c * k)); }
  // A round, lumpy piece of old coral: some balls that have grown together
  const stone = (x, y, R, z, ink) => { const n = 2 + r() * 2 | 0, a = r() * TAU, e = R * (.06 + r() * .20); bone(x - Math.cos(a) * e, y - Math.sin(a) * e, x + Math.cos(a) * e, y + Math.sin(a) * e, R, R * (.94 + r() * .06), z, z, ink); for (let i = 0; i < n; i++) { const b = r() * TAU, d = R * (.22 + r() * .14), q = R * (.60 + r() * .14); bone(x + Math.cos(b) * d, y + Math.sin(b) * d, x + Math.cos(b) * d, y + Math.sin(b) * d, q, q, z + R * (.22 + r() * .10), z, ink); } };
  for (let i = 0; i < 9000; i++) { const x = r() * N, y = r() * N, R = (.35 + r() * .75) * U; bone(x, y, x + (r() - .5) * R, y + (r() - .5) * R, R, R * .8, 0, 0, r() * 235 | 0); }      // small grains and splinters
  for (let i = 0; i < 5600; i++) { const k = r(), R = (1.15 + 1.5 * k + 7.5 * k ** 16 + 2.6 * k ** 5) * U; if (r() < .02) branch(r() * N, r() * N, r() * TAU, (6 + 9 * r()) * U, (.8 + r() * .5) * U, r() * 2 * U, r() * 235 | 0, 0); else stone(r() * N, r() * N, R, r() * 1.8 * U, r() * 235 | 0); }
  let top = 0; for (const h of H) top = Math.max(top, h); const at = (x, y) => H[((y % N + N) % N) * N + (x % N + N) % N];
  const pits = new Float32Array(N * N); for (let y = 0; y < N; y += 3) for (let x = 0; x < N; x += 3) { const a = x + r() * 2.2 | 0, b = y + r() * 2.2 | 0, v = .5 + r() * .5; if (r() < .8) for (const [i, j, w] of [[0, 0, 1], [1, 0, .45], [0, 1, .45]]) pits[(b + j) % N * N + (a + i) % N] = v * w; }      // the small cups of the old polyps
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = y * N + x, h = H[o], c = inks[T_[o]]; let ao = 0; for (const [i, j] of [[5, 0], [-5, 0], [0, 5], [0, -5], [9, 9], [-9, 9], [9, -9], [-9, -9]]) ao += Math.max(0, Math.min(1, (at(x + i, y + j) - h) / (3.2 * U))); const pit = r(), dot_ = h > 1.2 * U ? pits[o] : 0, k = (1 - .62 * ao / 8 * 1.5) * (.92 + .12 * pit) * (1 - .30 * dot_); for (let i = 0; i < 3; i++) px[o * 4 + i] = Math.max(0, Math.min(255, c[i] * k * 255)); px[o * 4 + 3] = h / top * 255; }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); tex(24, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); }
const PHONE = matchMedia('(pointer: coarse)').matches;
const fishTex = [27, 28].map(u => tex(u, gl.LINEAR, gl.CLAMP_TO_EDGE)), fishFbo = gl.createFramebuffer();      // the animals: colour and height
const shadeTex = tex(29, gl.LINEAR, gl.CLAMP_TO_EDGE), shadeFbo = gl.createFramebuffer();      // a small picture: the shadows of the animals
const msFbo = gl.createFramebuffer(), msBuf = [0, 1].map(() => gl.createRenderbuffer());
START.at('programs ready');
const SIZE_ = GPU.gl ? 'crisp' : 'crisp2', CAP_ = GPU.gl ? 'cap' : 'cap2';      // the two engines are not equally fast, so each one has its own size
const LEAST = .5, STEP = .05, DAY_ = 864e5;      // the smallest picture that a slow phone may use, and the size of a step
let cw = 1, ch = 1, unit = 1, resScale = clamp(START.fails ? .8 : save[SIZE_] || (GPU.gl ? 1 : .9), LEAST, 1),   // the size that was good the last time
  RW = 1, RH = 1, BW = 1, BH = 1, DW = 1, DH = 1, QW = 1, QH = 1;
function resize() {
  cw = canvas.clientWidth || innerWidth; ch = canvas.clientHeight || innerHeight; unit = clamp(Math.sqrt(cw * ch) / 900, 0.62, 1.5);
  const dpr = Math.min(devicePixelRatio || 1, PHONE ? 2.15 : 2.2) * resScale; RW = canvas.width = Math.max(2, cw * dpr | 0); RH = canvas.height = Math.max(2, ch * dpr | 0);
  gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, RW, RH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fishFbo); fishTex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE27 + i); gl.texImage2D(gl.TEXTURE_2D, 0, i ? gl.R8 : gl.RGBA8, RW, RH, 0, i ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); }); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  const smp = window.SMP === 0 ? 1 : GPU.points || 4; msFbo.resolve = smp > 1 ? sceneTex : null; msFbo.samples = 1; gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
  [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, at], i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, msBuf[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, f, RW, RH); if (smp > 1 || i) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, msBuf[i]); else gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, sceneTex, 0); });
  gl.bindFramebuffer(gl.FRAMEBUFFER, wetFbo); wetTex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE18 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, RW + 1 >> 1, RH + 1 >> 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); }); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  BW = Math.max(2, cw / 4 | 0); BH = Math.max(2, ch / 4 | 0); gl.activeTexture(gl.TEXTURE8); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, BW, BH, 0, gl.RG, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, beamFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, beamTex, 0);
  QW = Math.max(2, cw / 3 | 0); QH = Math.max(2, ch / 3 | 0); for (const [n, t, f] of [[29, shadeTex, shadeFbo]]) { gl.activeTexture(gl.TEXTURE0 + n); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, QW, QH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); }
  DW = Math.max(2, cw / 4 | 0); DH = Math.max(2, ch / 4 | 0); gl.activeTexture(gl.TEXTURE17); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, DW, DH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, dustFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, dustTex, 0);
}
// The reef near you, kept in three pictures (FS_KEEP). They are 2048 points wide = a third of the sea, in 16 x 16 blocks. A block is drawn when it comes near the screen, one time only.
const KB = 16, KN = 2048, KS = W / 3 / KB, kept = new Int32Array(KB * KB).fill(-1), pKeep = prog(VS_FULL, FS_KEEP), keepFbo = gl.createFramebuffer();
{ const fine = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.bindFramebuffer(gl.FRAMEBUFFER, keepFbo); [20, 21].forEach((unit, i) => { const t = tex(unit, gl.LINEAR, gl.REPEAT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, KN, KN); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); }); gl.drawBuffers([0, 1].map(i => gl.COLOR_ATTACHMENT0 + i)); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
let keepOne = null, forget = (x, y, w) => { for (let i = 0; i < kept.length; i++) if (kept[i] >= 0) { const bx = (kept[i] % 48 + .5) * KS, by = ((kept[i] / 48 | 0) + .5) * KS, far = w / 2 + KS / 2 + 90; if (Math.abs(near(bx, x)) < far && Math.abs(near(by, y)) < far) kept[i] = -1; } };
function keepFloor(vw, vh) {
  const c = Math.abs(view.c), n = Math.abs(view.s), hx = (c * vw + n * vh) / 2 + 24, hy = (n * vw + c * vh) / 2 + 24, u = pKeep.u; let on = false, more = 2;
  const mod = (v, m) => (v % m + m) % m, one = (i, j) => { const bx = mod(i, 48), by = mod(j, 48), id = by * 48 + bx, k = by % KB * KB + bx % KB; if (kept[k] === id) return false;
    if (!on) { on = true; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, keepFbo); gl.bindVertexArray(empty); gl.useProgram(pKeep.p); gl.uniform2f(u.view, KS, KS); gl.uniform1f(u.W, W); gl.uniform1f(u.rockh, ROCK); for (const [name, t] of [['map', 0], ['rnd', 4], ['SKIN', 14], ['BUMP', 15], ['ROCKS', 12], ['SLOW', 10], ['BARS', 16]]) gl.uniform1i(u[name], t); }
    gl.viewport(bx % KB * KN / KB, by % KB * KN / KB, KN / KB, KN / KB); gl.uniform2f(u.cam, bx * KS, by * KS); gl.drawArrays(gl.TRIANGLES, 0, 3); kept[k] = id;
    return true; };
  keepOne = (i, j) => { on = false; return one(i, j); };
  const x0 = Math.floor((me.x - hx) / KS), x1 = Math.floor((me.x + hx) / KS), y0 = Math.floor((me.y - hy) / KS), y1 = Math.floor((me.y + hy) / KS);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) one(i, j);
  // one more row on each side, at most 2 blocks in each picture, so there is never much work at one time
  const wx = x1 - x0 + 3 <= KB, wy = y1 - y0 + 3 <= KB; for (let j = y0 - (wy ? 1 : 0); more && j <= y1 + (wy ? 1 : 0); j++) for (let i = x0 - (wx ? 1 : 0); more && i <= x1 + (wx ? 1 : 0); i++) if (one(i, j)) more--;
}
// The painted sand. Two square maps that go round with you, 16 x 16 tiles each: 0 (unit 25) is wide, for the surface; 1 (unit 26) is only near you, with all grains, for a dive. A tile is painted one time when it comes near, and again when the sun has moved.
const MAPS = [{ unit: 25, n: 2560, part: 3, deep: 0 }, { unit: 26, n: 2304, part: 9, deep: 1 }].map(m => { const t = tex(m.unit, gl.LINEAR, gl.REPEAT), fbo = gl.createFramebuffer(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, m.n, m.n); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { ...m, fbo, size: W / m.part / 16, all: m.part * 16, id: new Int32Array(256).fill(-1), sun: new Float32Array(256), has: new Int32Array(256).fill(-1), reach: 0 }; });
{ const was = forget; forget = (x, y, w) => { was(x, y, w); for (const m of MAPS) m.id.forEach((id, i) => { if (id < 0) return; const far = w / 2 + m.size / 2 + 90; if (Math.abs(near((id % m.all + .5) * m.size, x)) < far && Math.abs(near(((id / m.all | 0) + .5) * m.size, y)) < far) m.id[i] = -1; }); }; }
let painting = false;
function paint(m, i, j) {
  const mod = v => (v % m.all + m.all) % m.all, bx = mod(i), by = mod(j), u = pPaint.u, px = m.n / 16, k = by % 16 * 16 + bx % 16; if (keepOne(Math.floor((bx + .5) * m.size / KS), Math.floor((by + .5) * m.size / KS))) painting = false;      // the low rock of this place comes first
  if (!painting) { painting = true; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty); gl.useProgram(pPaint.p);
    for (const [n, t] of [['RUBB', 24], ['map', 0], ['rnd', 4], ['grit', 6], ['SKIN', 14], ['BUMP', 15], ['ROCKS', 12], ['SLOW', 10], ['BARS', 16], ['LAYS', 22], ['FACE', 20], ['LIES', 21]]) gl.uniform1i(u[n], t);
    gl.uniform1f(u.W, W); gl.uniform1f(u.rise, RISE); gl.uniform1f(u.rockh, ROCK); gl.uniform2f(u.sunv, SUN[0] / light_.len, SUN[1] / light_.len); gl.uniform1f(u.sunl, light_.len); gl.uniform3f(u.toSun, ...SUNDIR); gl.uniform2f(u.K, K[0], K[1]); gl.uniform3fv(u.look, fl.look); gl.uniform1f(u.mean, gritMean * .97); gl.uniform3fv(u.pale, PALE); gl.uniform3fv(u.coarse, fl.brown); gl.uniform3f(u.surge, 0, 0, 0); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo); gl.viewport(bx % 16 * px, by % 16 * px, px, px); gl.uniform1f(u.px, m.size / px); gl.uniform1f(u.deep, m.deep); gl.uniform2f(u.view, m.size, m.size); gl.uniform2f(u.cam, bx * m.size, by * m.size); gl.uniform2f(u.tile, Math.floor((bx + .5) * m.size / KS) * KS, Math.floor((by + .5) * m.size / KS) * KS);
  gl.drawArrays(gl.TRIANGLES, 0, 3); m.id[k] = by * m.all + bx; if (m.deep && (m.has[k] !== m.id[k] || Math.abs(m.sun[k] - light_.s) > .06)) shows[k] = 0; m.has[k] = m.id[k]; m.sun[k] = light_.s; rockTiles.push([m, bx, by]); }
// The painted rock: two maps of the same size and with the same tiles as the sand (units 30 and 31). A tile is drawn from above in a small picture (tile_), and then copied to its place in the map. FS_ROCK3 reads it.
const ROCKMAPS = [30, 31].map((unit, i) => { const t = tex(unit, gl.LINEAR, gl.REPEAT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, MAPS[i].n, MAPS[i].n); MAPS[i].rock = { unit, t, full: new Uint8Array(256).fill(1) }; return t; }), rockTiles = [];
const tile_ = (() => { const n = 160, fbo = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); for (const [b, f, a] of [[c, gl.RGBA8, gl.COLOR_ATTACHMENT0], [d, gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorage(gl.RENDERBUFFER, f, n, n); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); return fbo; })();
function paintRock() {
  if (!rockTiles.length) return; const u = pRockP.u, B = SIZE / 4; let on = false;
  for (const [m, bx, by] of rockTiles) {
    const px = m.n / 16, k = by % 16 * 16 + bx % 16, x0 = bx * m.size, y0 = by * m.size, list = [];
    for (let j = Math.floor((y0 - 1) / B); j * B < y0 + m.size + 1; j++) for (let i = Math.floor((x0 - 1) / B); i * B < x0 + m.size + 1; i++) { const a = (i + 4 * ACROSS) % (4 * ACROSS), b = (j + 4 * ACROSS) % (4 * ACROSS), q = (b >> 2) * ACROSS + (a >> 2), s = slots[q], r = ((b & 3) * 4 + (a & 3) + (m.deep ? 0 : 16)) * 2; if (s && s.stone && s.stone.ranges[r + 1]) list.push([s, q, r, (i - (a & 3)) * B - x0, (j - (b & 3)) * B - y0]); }
    if (!list.length && !m.rock.full[k]) continue; m.rock.full[k] = list.length ? 1 : 0;      // no rock here now, and none before
    if (!on) { on = true; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.useProgram(pRockP.p); gl.uniform1i(u.CRAG, 23); gl.uniform1i(u.SKIN, 14); gl.uniform1i(u.BUMP, 15); gl.uniform1i(u.ROCKS, 12); gl.uniform1f(u.sunview, 0); gl.uniform3f(u.toSun, ...SUNDIR); gl.uniform3fv(u.pale, PALE); gl.bindFramebuffer(gl.FRAMEBUFFER, tile_); }
    gl.viewport(0, 0, px, px); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform1f(u.size, m.size);
    for (const [s, q, r, x, y] of list) { gl.bindVertexArray(s.stone.va); gl.uniform2f(u.at, x, y); gl.uniform2f(u.org, q % 2 * SIZE, (q / ACROSS & 1) * SIZE); gl.drawElements(gl.TRIANGLES, s.stone.ranges[r + 1], gl.UNSIGNED_INT, s.stone.ranges[r] * 4); }
    gl.activeTexture(gl.TEXTURE0 + m.rock.unit); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, bx % 16 * px, by % 16 * px, 0, 0, px, px); }
  rockTiles.length = 0; gl.bindVertexArray(null); if (on) gl.disable(gl.DEPTH_TEST); }
// How much each tile of the near map shows, 0 to 1. A new tile comes softly in a third of a second. A tile beside a missing one waits, so the edge of the painted place is never a line
const shows = new Float32Array(256), showsPx = new Uint8Array(256); tex(7, gl.LINEAR, gl.REPEAT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, 16, 16); let showT = 0;
function readyTiles() {
  const m = MAPS[1], ci = Math.floor(me.x / m.size - .5), cj = Math.floor(me.y / m.size - .5), mod = v => (v % m.all + m.all) % m.all, dt = loading ? 1 : clamp(time - showT, 0, .1); showT = time; const ok = new Uint8Array(256);
  for (let j = -7; j <= 8; j++) for (let i = -7; i <= 8; i++) { const a = mod(ci + i), b = mod(cj + j), k = b % 16 * 16 + a % 16; if (m.has[k] === b * m.all + a) ok[k] = 1; else shows[k] = 0; }
  for (let j = -7; j <= 8; j++) for (let i = -7; i <= 8; i++) { const a = mod(ci + i), b = mod(cj + j), k = b % 16 * 16 + a % 16; let all = i > -7 && i < 8 && j > -7 && j < 8; for (let y = -1; all && y <= 1; y++) for (let x = -1; x <= 1; x++) if (!ok[mod(b + y) % 16 * 16 + mod(a + x) % 16]) { all = false; break; } shows[k] = clamp(shows[k] + (all ? dt * 3.2 : -dt * 5)); showsPx[k] = shows[k] * 255; }
  gl.activeTexture(gl.TEXTURE7); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, 16, gl.RED, gl.UNSIGNED_BYTE, showsPx); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
}
// What this frame must have is painted at once. Beside that only a few tiles in each frame, the nearest first
function paintGround(vw, vh) {
  painting = false; let left = loading ? 60 : me.d > .02 ? 6 : 2; const isNew = (m, i, j) => { const a = (i % m.all + m.all) % m.all, b = (j % m.all + m.all) % m.all, k = b % 16 * 16 + a % 16; return m.id[k] !== b * m.all + a || m.deep && me.d < .5 && Math.abs(m.sun[k] - light_.s) > .06; };
  { const m = MAPS[0], c = Math.abs(view.c), n = Math.abs(view.s), hx = (c * vw + n * vh) / 2 + 6, hy = (n * vw + c * vh) / 2 + 6, S_ = m.size, x0 = Math.floor((me.x - hx) / S_), x1 = Math.floor((me.x + hx) / S_), y0 = Math.floor((me.y - hy) / S_), y1 = Math.floor((me.y + hy) / S_); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (isNew(m, i, j)) { paint(m, i, j); left--; }
    const gx = x1 - x0 < 14 ? 1 : 0, gy = y1 - y0 < 14 ? 1 : 0; for (let j = y0 - gy; left > 1 && j <= y1 + gy; j++) for (let i = x0 - gx; left > 1 && i <= x1 + gx; i++) if (isNew(m, i, j)) { paint(m, i, j); left--; } }
  { const m = MAPS[1], S_ = m.size, ci = Math.floor(me.x / S_), cj = Math.floor(me.y / S_), fx = me.x / S_ - ci, fy = me.y / S_ - cj; let ready = 7; for (let q = 0; q <= 7; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i += Math.abs(j) === q ? 1 : 2 * q || 1) if (isNew(m, ci + i, cj + j)) { if (left > 0) { paint(m, ci + i, cj + j); left--; } else ready = Math.min(ready, q - 1); }
    const goal = Math.max(0, (ready + Math.min(fx, 1 - fx, fy, 1 - fy)) * S_); m.reach = goal < m.reach ? goal : m.reach + Math.min(goal - m.reach, 12); }      // reach: how far from you the near map is complete
  // The sun moves slowly, so all tiles get new light, one or two in each frame. Only tiles in view and one row round it, the oldest first: then each step is too small to see
  if (!loading) for (let n = left > 1 ? 2 : 1; n--;) { let best = null, most = .004; for (const m of MAPS) { if (m.deep ? me.d < .1 : me.d > .9) continue; const S_ = m.size, R = m.deep ? 7 : 8, ci = Math.floor(me.x / S_), cj = Math.floor(me.y / S_), mod = v => (v % m.all + m.all) % m.all;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = (ci + i + .5) * S_ - me.x, y = (cj + j + .5) * S_ - me.y, g = S_ * 1.3; if (Math.abs(x * view.c + y * view.s) > vw / 2 + g || Math.abs(y * view.c - x * view.s) > vh / 2 + g) continue; const a = mod(ci + i), b = mod(cj + j), k = b % 16 * 16 + a % 16; if (m.id[k] !== b * m.all + a) continue; const old = Math.abs(m.sun[k] - light_.s); if (old > most) { most = old; best = [m, a, b]; } } }
    if (!best) break; paint(...best); }
  paintRock(); readyTiles();
}
let stale = false; addEventListener('resize', () => stale = true); new ResizeObserver(() => { if (canvas.clientWidth !== cw || canvas.clientHeight !== ch) stale = true; }).observe(canvas); resize();   // a new size waits for the next frame, so the screen is never blank

// The flat corals of the test (DEV button). Made when they are used for the first time
const flat_ = { n: 0, p: null, va: null, ready() { if (this.p) return true; const all = Object.entries(shapes).filter(([n]) => n !== 'mat_' && ![11, 12, 13].includes(LAYER[n])).flatMap(([, a]) => a), n = this.n = Math.ceil(Math.sqrt(all.length)), S = 64, A = gl.TEXTURE_2D_ARRAY, t = gl.createTexture(), fbo = gl.createFramebuffer(), d = gl.createRenderbuffer(), k = prog(VS_BAKE, FS_BAKE);
  gl.activeTexture(gl.TEXTURE18); gl.bindTexture(A, t); gl.texStorage3D(A, 1, gl.RGBA8, n * S, n * S, 2); for (const [q, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(A, gl['TEXTURE_' + q], v);
  const was = gl.getParameter(gl.FRAMEBUFFER_BINDING), box = gl.getParameter(gl.VIEWPORT); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); for (const i of [0, 1]) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t, 0, i); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n * S, n * S); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.viewport(0, 0, n * S, n * S); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(k.p);
  all.forEach((m, i) => { m.cell = [i % n, i / n | 0]; gl.viewport(i % n * S, (i / n | 0) * S, S, S); gl.uniform4f(k.u.size, m.m, m.h, m.r * 1.04, 0); gl.bindVertexArray(m.va); for (let i = 4; i < 11; i++) gl.disableVertexAttribArray(i); gl.drawElements(gl.TRIANGLES, m.n2, gl.UNSIGNED_SHORT, m.first2); for (let i = 4; i < 11; i++) gl.enableVertexAttribArray(i); });
  gl.bindFramebuffer(gl.FRAMEBUFFER, was); gl.viewport(...box); gl.deleteRenderbuffer(d); gl.deleteFramebuffer(fbo); this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); for (let i = 4; i < 11; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); this.p = prog(VS_FLAT, FS_FLAT); return true; } };

// Plants as pictures (DEV button 'plant pictures'). ready(): makes all pictures at the first use, 512 points for each. Only for sea fans: they are thin sheets, so one picture of the front is enough
const PLANT = new Set(['grass', 'algae', 'tuft', 'sarg']);      // plants that are pictures. Corals can be pictures too (CPICS), but it did not make the game faster
const pics_ = { p: null, bound: {}, last: [-1.4, -.5, 0, .5, 1.4], all: {}, G: 10,      // last: the leans of the 25 pictures, as in LEANS in shaders.js
  // How each plant is put together from the models. [model, turn, how wide, how high, x, y, shade]. The small, high ones fill the middle
  mix: Object.fromEntries([['fan', 3], ['elkhorn', 3], ['staghorn', 2], ['finger', 2], ['lettuce', 2], ['fireblade', 1], ['anemone', 1], ['symbrain', 3], ['sarg', 3]].map(([n, k]) => [n, Array.from({ length: k }, (_, i) => [[i, 0, 1, 1]])]).concat([['grass', [[[0, 0, 1, 1], [1, 1.2, .74, .84]], [[2, 0, 1, 1], [3, -1, .78, .76]]]], ['algae', [[[0, 0, 1, 1]], [[1, 0, 1, 1]]]], ['tuft', [[[0, 0, 1, 1]], [[1, 0, 1, 1]]]]])),
  of(p) { const a = this.all[p.mat ? 'mat' : p.n]; return a && a[(p.mi + (PLANT.has(p.n) ? Math.abs(p.x * 3.1 + p.y * 1.7) | 0 : 0)) % a.length]; },
  ready() { return !!this.p; },
  async make() { await this.bake([[512, [16, 22], ['fan'], 1, gl.RGBA4], [256, [19, 17, 30], ['grass'], 5, gl.RGB565], [192, [19, 17, 30], ['sarg'], 5, gl.RGB565], [128, [19, 17, 30], ['algae', 'tuft'], 5, gl.RGB565]]);      // small on purpose: a phone stops a page that needs too much memory. Three units: these plants have a sharp outline (1 byte) and half the size for the rest
    if (window.CPICS === 1) await this.bake([[192, [19, 17], ['elkhorn', 'staghorn'], 5, 0], [128, [20, 21], ['finger', 'lettuce', 'fireblade', 'anemone', 'symbrain'], 5, 0]], this.corals = true); },
  async bake(sets) { const jobs = [], G = this.G, A = gl.TEXTURE_2D_ARRAY, k = prog(VS_SNAP, FS_SNAP), cells = this.cells ||= [], was = gl.getParameter(gl.FRAMEBUFFER_BINDING), box = gl.getParameter(gl.VIEWPORT), mask = gl.getParameter(gl.COLOR_WRITEMASK), fbo = gl.createFramebuffer(), had = (gl.activeTexture(gl.TEXTURE0 + 30), gl.getParameter(gl.TEXTURE_BINDING_2D)); gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0);
    for (const [S, units, kinds, V, second] of sets) { const viewsOf = () => V, split = units.length > 2, H = split ? S / 2 : S, tmp = [];
      const all = kinds.flatMap(n => this.mix[n].map(list => ({ kind: n, n: n !== 'sarg' && PLANT.has(n) ? n + '_' : n, list }))), L = all.reduce((n, q) => n + viewsOf(q.kind) ** 2, 0), d = gl.createRenderbuffer(); let lay = 0;
      const set = units.map((unit, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(A, t); this.bound[unit] = t; { const n = i === 2 ? S : H; gl.texStorage3D(A, (Math.log2(n) | 0) - 1, [gl.RGBA8, second || gl.RGBA8, gl.R8][i], n, n, L); } for (const [q, v] of [['MIN_FILTER', gl.LINEAR_MIPMAP_LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(A, gl['TEXTURE_' + q], v); return t; });
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, S, S); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.viewport(0, 0, S, S);
      if (split) { for (const q of [0, 1]) { const t = gl.createTexture(); tmp.push(t); gl.activeTexture(gl.TEXTURE0 + 30); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S); for (const k of ['MIN', 'MAG']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k + '_FILTER'], gl.NEAREST); } this.fb2 ||= gl.createFramebuffer(); this.pMask ||= prog(VS_FULL, FS_MASK); this.empty ||= gl.createVertexArray(); }
      for (const { kind, n, list } of all) { const fan = kind === 'fan', M = q => shapes[n][q[0]], m = M(list[0]), high = Math.max(...list.map(q => (fan ? M(q).up[0] : M(q).h) * q[3])), wide = Math.max(...list.map(q => M(q).r * q[2] + Math.hypot(q[4] || 0, q[5] || 0))) * 1.04, used = new Uint8Array(G * G), pic = { m, h: high, hs: fan ? m.h : high, low: fan ? m.up[1] : 0, netk: fan ? m.up[2] : 0, rough: kind === 'whip' ? 1 : 0, first: lay, wide, V, units, set, S, type: fan ? 0 : PLANT.has(kind) ? 2 : 1 }; (this.all[kind] ||= []).push(pic);
        for (let j = 0; j < V; j++) for (let i = 0; i < V; i++, lay++) { if (split) tmp.forEach((t, q) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + q, gl.TEXTURE_2D, t, 0)); else set.forEach((t, q) => gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + q, t, 0, lay)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(k.p); gl.uniform1i(k.u.SKIN, 14); gl.uniform1i(k.u.BUMP, 15); gl.uniform2f(k.u.skin, LAYER[n], !fan ? .83 / TILE_CM[LAYER[n]] : 0); gl.uniform1f(k.u.net, fan ? 1 : 0); const lx = V > 1 ? this.last[i] : 0, ly = V > 1 ? this.last[j] : 0, wide_ = wide + Math.max(Math.abs(lx), Math.abs(ly)) * high * .5; gl.uniform2f(k.u.lean, lx, ly);
          for (const [mi, turn, sx, sz, x = 0, y = 0, dark = 1] of list) { const q = shapes[n][mi]; gl.uniform4f(k.u.size, q.m, high, wide_, fan ? q.up[1] : 0); gl.uniform4f(k.u.turn, Math.cos(turn), Math.sin(turn), sx, sz); gl.uniform4f(k.u.put_, x, y, dark, 0); gl.bindVertexArray(q.va); for (let i = 4; i < 11; i++) gl.disableVertexAttribArray(i); gl.drawElements(gl.TRIANGLES, q.n, gl.UNSIGNED_SHORT, q.first); for (let i = 4; i < 11; i++) gl.enableVertexAttribArray(i); }
          if (split) {      // the outline at full size, colour and form at half size
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fb2); for (const q of [0, 1]) { gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, set[q], 0, lay); gl.readBuffer(gl.COLOR_ATTACHMENT0 + q); gl.blitFramebuffer(0, 0, S, S, 0, 0, H, H, gl.COLOR_BUFFER_BIT, gl.LINEAR); }
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb2); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, set[2], 0, lay); gl.disable(gl.DEPTH_TEST); gl.useProgram(this.pMask.p); gl.activeTexture(gl.TEXTURE0 + 30); gl.bindTexture(gl.TEXTURE_2D, tmp[0]); gl.uniform1i(this.pMask.u.from, 30); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); }
          if (V > 1 && (i % 2 || j % 2)) continue; gl.readBuffer(gl.COLOR_ATTACHMENT0); jobs.push(gl.readLater(0, 0, S, S).then(px => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (px[(y * S + x) * 4 + 3]) { for (const e of [-S * .05, S * .05]) used[Math.min(G - 1, Math.max(0, (y + e) * G / S | 0)) * G + Math.min(G - 1, Math.max(0, (x + e) * G / S | 0))] = 1; } })); }
        jobs.push(() => {
        pic.at = cells.length; const D = pic.type === 2 ? 2 : 1, row = D * (G + 1); for (let y = 0; y < G; y += D) for (let x = 0; x < G; x += D) if (used[y * G + x] || D > 1 && (used[y * G + x + 1] || used[(y + 1) * G + x] || used[(y + 1) * G + x + 1])) { const a = y * (G + 1) + x; cells.push(a, a + D, a + row, a + D, a + row + D, a + row); } pic.n = cells.length - pic.at; pic.quad = cells.length; cells.push(0, G, G * (G + 1), G, (G + 1) ** 2 - 1, G * (G + 1)); }); }      // only the squares of the net with a part of the plant in them
      units.forEach((unit, i) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.generateMipmap(A); }); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); gl.deleteRenderbuffer(d); tmp.forEach(t => gl.deleteTexture(t)); gl.activeTexture(gl.TEXTURE0 + 30); gl.bindTexture(gl.TEXTURE_2D, had); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, was); gl.viewport(...box); gl.colorMask(...mask); gl.deleteFramebuffer(fbo); gl.flush(); await Promise.all(jobs.filter(j => typeof j !== 'function')); for (const j of jobs) if (typeof j === 'function') j();
    this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); const pts = []; for (let y = 0; y <= G; y++) for (let x = 0; x <= G; x++) pts.push(x / G * 2 - 1, y / G * 2 - 1); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(cells), gl.STATIC_DRAW); for (let i = 4; i < 11; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); this.p ||= prog(VS_PIC, FS_PIC); this.pPlant ||= prog(VS_SOLID, FS_PLANT); if (this.corals) { this.p25 = prog(VS_SOLID, FS_SOLID); this.pHigh = prog(VS_SOLID, FS_HIGH); } } };

// ---------- the moving window ----------
// The sea has no end, but only 8 x 8 pieces of it exist at one time, round you. When you swim, the pieces far behind you go away and new ones come far in front, out of view.
// Places in the game (me.x, reefs ...) stay between 0 and W and go round. here: your real place in the endless sea.
const SIZE = 800, ACROSS = W / SIZE, slots = Array(ACROSS * ACROSS).fill(null), HG = 512, tops = [new Float32Array(HG * HG), new Float32Array(HG * HG)], FLAT = ['rubble', 'scrap', 'loose', 'starfish', 'weed', 'dead'];
const sea_ = { seed: save.sea, fl, W, SIZE, ROCK, LAYER, shapes: Object.fromEntries(Object.entries(shapes).map(([n, a]) => [n, a.map(m => ({ h: m.h, r: m.r0, k: m.r / m.r0 }))])) }, world = WORLD(sea_);
const here = { x: 0, y: 0 }; { const p = save.here || world.begin(); here.x = p[0]; here.y = p[1]; save.here = [...p]; }
let corals3 = [], flats = [], fishes = null;      // small things lie below the seaweed
const wanted = (i, v) => i + ACROSS * Math.round((v / SIZE - .5 - i) / ACROSS);      // the piece that belongs in row or column i, when you are at v
// Height of the corals, on a grid: 0 only the solid ones, 1 all of them. Swimmers use it to stay above.
const raise = p => { const c = W / HG, open_ = SPREAD.has(p.n), r = p.r * (open_ ? .95 : .8), n = Math.ceil(r / c) + 1, gx = Math.round(p.x / c), gy = Math.round(p.y / c); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) * c / r; if (d > 1) continue; const h = p.b + p.h * (open_ ? 1 : Math.sqrt(1 - d * d * .8)), o = (gy + j + HG) % HG * HG + (gx + i + HG) % HG; tops[1][o] = Math.max(tops[1][o], h); if (!open_) tops[0][o] = Math.max(tops[0][o], h); } };
const SPREAD = new Set(['elkhorn', 'staghorn', 'fan', 'plume', 'rod', 'finger', 'anemone', 'urchin', 'whip', 'algae', 'tuft', 'grass', 'antler']);   // open corals: small fish swim between the branches
const CMS = 1.9;                // one centimetre in the sea, for corals and fish
const cellOf = p => { const a = C[p.from]; return a[p.ci * a.length | 0]; };
// The rock of a piece: its mesh goes to the graphics chip one time
const pRock = prog(VS_ROCK, FS_ROCK3), pRockP = prog(VS_ROCKP, FS_ROCK3.replace('#version 300 es', '#version 300 es\n#define PAINT')); let pRockFade = null, rockIn = 0;      // pRockFade: for the time in a dive when the simple mesh fades into the fine one. rockIn: how much of the fine one shows
// The plan of a reef has ledges at some places where no rock came. There the sand must not be dark, and nothing can hide below them
function ledges(p, on) {
  const NS = N / ACROSS, a = (p.ci % ACROSS + ACROSS) % ACROSS, b = (p.cj % ACROSS + ACROSS) % ACROSS, d = new Float32Array(NS * NS * 4); let some = false;
  for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) { const o = ((b * NS + j) * N + a * NS + i) * 4; if (lays[o] > 0 || lays[o + 1] > 0) { let near_ = false; if (on) for (let y = Math.max(0, j - 1); y <= Math.min(NS - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(NS - 1, i + 1); x++) if (on[y * NS + x]) near_ = true; if (!near_) { some = true; lays[o] = Math.min(0, lays[o]); lays[o + 1] = Math.min(0, lays[o + 1]); } } for (let c = 0; c < 4; c++) d[(j * NS + i) * 4 + c] = lays[o + c]; }
  if (!some) return; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.activeTexture(gl.TEXTURE22); gl.texSubImage2D(gl.TEXTURE_2D, 0, a * NS, b * NS, NS, NS, gl.RGBA, gl.FLOAT, d); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
}
function bedrock(p, old) {
  if (old && old.stone) { gl.deleteVertexArray(old.stone.va); old.stone.bufs.forEach(b => gl.deleteBuffer(b)); old.stone = null; }
  const m = p.rock; p.rock = null; if (!p.bare) p.roof = m ? m.roof : 1; if (!p.bare) ledges(p, m && m.on); if (!m) return; const va = gl.createVertexArray(), bufs = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()]; gl.bindVertexArray(va);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufs[0]); gl.bufferData(gl.ARRAY_BUFFER, m.buf, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufs[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 8); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, 12); gl.bindBuffer(gl.ARRAY_BUFFER, bufs[2]); gl.bufferData(gl.ARRAY_BUFFER, m.buf2, gl.STATIC_DRAW); gl.vertexAttribPointer(3, 3, gl.SHORT, false, 16, 0); gl.vertexAttribPointer(4, 3, gl.BYTE, true, 16, 8); gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, true, 16, 12); for (const i of [0, 1, 2, 3, 4, 5]) gl.enableVertexAttribArray(i); gl.bindVertexArray(null); p.stone = { va, bufs, ranges: m.ranges, n: m.idx.length };
}
// The real rock at a place: [floor, ceiling] (ceiling 0: only water above). null: the rock is not made yet
const cave = (x, y) => { x = wrap(x); y = wrap(y); const a = Math.min(ACROSS - 1, x / SIZE | 0), b = Math.min(ACROSS - 1, y / SIZE | 0), s = slots[b * ACROSS + a]; if (!s || !s.roof) return null; if (s.roof === 1) return [0, 0]; const n = Math.sqrt(s.roof.length / 2), i = Math.min(n - 1, Math.round((x / SIZE - a) * n)), j = Math.min(n - 1, Math.round((y / SIZE - b) * n)), o = (j * n + i) * 2; return [s.roof[o], s.roof[o + 1]]; };
function adopt(p, first) {      // a new piece takes the place of an old one
  const mod = v => (v % ACROSS + ACROSS) % ACROSS, a = mod(p.ci), b = mod(p.cj), k = b * ACROSS + a, old = slots[k], NS = N / ACROSS;
  if (old) { for (const [list, gone] of [[reefs, old.reefs], [bars, old.bars]]) for (const q of gone) list.splice(list.indexOf(q), 1); for (const q of old.reefs) fishes.drop(q); }
  p.reefs = p.reefs.map(q => ({ ...q, x: wrap(q.x), y: wrap(q.y), corals: [] })); p.bars = p.bars.map(q => ({ ...q, x: wrap(q.x), y: wrap(q.y) })); reefs.push(...p.reefs); bars.push(...p.bars); slots[k] = p;
  for (const o of p.props) { o.x = wrap(o.x); o.y = wrap(o.y); o.slot = k; if (o.mi != null) { o.m = shapes[o.n][o.mi]; const q = p.reefs.find(q => q.id === o.own); if (q && o.h > 9 && o.low !== 1) q.corals.push(o); } else o.cell = cellOf(o); }
  for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) { const o = (j * NS + i) * 4, d = p.bar; barK[(b * NS + j) * N + a * NS + i] = Math.max(0, d[o + 1]); tiers[(b * NS + j) * N + a * NS + i] = d[o + 1] < .004 ? 1 + d[o + 3] : Math.hypot(d[o + 2], d[o + 3]); }
  for (let j = 0; j < NS; j++) lays.set(p.lay.subarray(j * NS * 4, (j + 1) * NS * 4), ((b * NS + j) * N + a * NS) * 4);
  const S = NS * 4; for (let j = 0; j < NS; j++) map.set(p.map.subarray(j * S, j * S + S), ((b * NS + j) * N + a * NS) * 4);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); for (const [unit, d] of [[0, p.map], [16, p.bar], [22, p.lay]]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.texSubImage2D(gl.TEXTURE_2D, 0, a * NS, b * NS, NS, NS, gl.RGBA, gl.FLOAT, d); } gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); p.map = p.bar = p.lay = null; bedrock(p, old); forget((a + .5) * SIZE, (b + .5) * SIZE, SIZE);
  p.corals = p.props.filter(o => o.m); p.flats = p.props.filter(o => !o.m); p.props = null; for (const o of p.flats) o.ord = FLAT.indexOf(o.n); p.flats.sort((a, b) => a.ord - b.ord);
  if (first) { p.corals.forEach(raise); return; }
  const G = HG / ACROSS; for (const t of tops) for (let j = 0; j < G; j++) t.fill(0, (b * G + j) * HG + a * G, (b * G + j) * HG + a * G + G);
  for (const s of slots) if (s && Math.abs(s.ci - p.ci) < 2 && Math.abs(s.cj - p.cj) < 2) toRaise.add(s);
  for (const f of finds) if (!f.fall && Math.floor(f.x / SIZE) === a && Math.floor(f.y / SIZE) === b) f.lost = true;      // the sand below this find is new: it needs another place
  corals3 = corals3.filter(o => o.slot !== k).concat(p.corals); const out = [], add = p.flats; let n = 0; for (const o of flats) { if (o.slot === k) continue; while (n < add.length && add[n].ord <= o.ord) out.push(add[n++]); out.push(o); } while (n < add.length) out.push(add[n++]); flats = out;      // both lists are in order already
}
const toRaise = new Set();      // pieces whose corals still have to go into 'tops'
{ let t = performance.now(); for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ACROSS; i++) { const a = wanted(i, here.x), b = wanted(j, here.y), g = world.piece(a, b, Math.max(Math.abs(a + .5 - here.x / SIZE), Math.abs(b + .5 - here.y / SIZE)) > 1.55); let o; do { o = g.next(); if (performance.now() - t > 24) { await new Promise(r => setTimeout(r)); t = performance.now(); } } while (!o.done); adopt(o.value, true); }
  corals3 = slots.flatMap(s => s.corals); flats = slots.flatMap(s => s.flats).sort((a, b) => a.ord - b.ord); }
// A second thread makes the new pieces, so the picture does not stop. Without it, the game makes them itself, in very small parts.
let maker = null, job = null; const sent = new Map(), come = [];
try { if (location.protocol !== 'file:') {
  maker = new Worker(URL.createObjectURL(new Blob([`const w=(${WORLD})(${JSON.stringify(sea_)});onmessage=({data:[a,b,c]})=>{const g=c?w.stones(a,b):w.piece(a,b);let o;do o=g.next();while(!o.done);const v=o.value;postMessage(v,v.rock?[v.rock.buf,v.rock.buf2,v.rock.idx.buffer]:[])}`], { type: 'text/javascript' })));
  maker.onmessage = ({ data }) => { sent.delete(data.ci + ',' + data.cj); come.push(data); }; maker.onerror = maker.onmessageerror = () => { maker?.terminate(); maker = null; sent.clear(); }; } } catch (_) { maker = null; }
const good = p => { const a = (p.ci % ACROSS + ACROSS) % ACROSS, b = (p.cj % ACROSS + ACROSS) % ACROSS, s = slots[b * ACROSS + a]; return wanted(a, here.x) === p.ci && wanted(b, here.y) === p.cj && (s.ci !== p.ci || s.cj !== p.cj); };
function scroll_() {
  here.x = me.x + W * Math.round((here.x + near(me.x, wrap(here.x)) - me.x) / W); here.y = me.y + W * Math.round((here.y + near(me.y, wrap(here.y)) - me.y) / W); save.here = [here.x, here.y, me.head];
  { let n = 0; for (const s of toRaise) { toRaise.delete(s); if (slots.includes(s)) s.corals.forEach(raise); if (++n > 1) break; } }
  if (come.length) { const p = come.shift(); if (p.only) { const s = slots.find(s => s.ci === p.ci && s.cj === p.cj); if (s && s.bare) { s.bare = false; s.rock = p.rock; bedrock(s); forget((k_ => k_ % ACROSS + .5)(slots.indexOf(s)) * SIZE, ((slots.indexOf(s) / ACROSS | 0) + .5) * SIZE, SIZE); } } else if (good(p)) adopt(p); }      // at most one new piece in each picture
  const cx = here.x / SIZE, cy = here.y / SIZE; let best = null, bd = 1e9;
  if (sent.size + come.length < 3 && !job) for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ACROSS; i++) { const s = slots[j * ACROSS + i], ox = Math.abs(s.ci + .5 - cx) > ACROSS / 2 + .3, oy = Math.abs(s.cj + .5 - cy) > ACROSS / 2 + .3; if (!ox && !oy) continue;      // .3: so a piece does not come and go when you swim to and fro
    const p = { ci: ox ? wanted(i, here.x) : s.ci, cj: oy ? wanted(j, here.y) : s.cj }, d = Math.hypot(p.ci + .5 - cx, p.cj + .5 - cy); if (d < bd && !sent.has(p.ci + ',' + p.cj) && !come.some(o => o.ci === p.ci && o.cj === p.cj)) { bd = d; best = p; } }
  if (!best && !job && sent.size + come.length < 2) { let s = null; for (const o of slots) { const d = Math.hypot(o.ci + .5 - cx, o.cj + .5 - cy); if (o.bare && d < bd && !sent.has(o.ci + ',' + o.cj) && !come.some(q => q.ci === o.ci && q.cj === o.cj)) { bd = d; s = o; } }      // the rock that was not made at the start
    if (s) { if (maker) { sent.set(s.ci + ',' + s.cj, performance.now()); maker.postMessage([s.ci, s.cj, 1]); } else job = world.stones(s.ci, s.cj); } }
  if (best) { if (maker) { const k = best.ci + ',' + best.cj; sent.set(k, performance.now()); maker.postMessage([best.ci, best.cj]); } else job = world.piece(best.ci, best.cj); }
  if (job) for (const t = performance.now(); performance.now() - t < 2.2;) { const o = job.next(); if (o.done) { come.push(o.value); job = null; break; } }
  for (const t of sent.values()) if (performance.now() - t > 9000) { maker?.terminate(); maker = null; sent.clear(); break; }      // the second thread does not answer
  fishes.tend();
}

// ---------- things in the sea ----------
const finds = [];
const clear_ = (x, y) => { const l = layAt(x, y); return l[0] > .05 || l[1] > .05; };      // below a plate you do not see a find
const byReef = (x, y) => { for (const d of [70, 150]) for (let k = 0; k < 8; k++) if (floorAt(x + Math.cos(k * TAU / 8) * d, y + Math.sin(k * TAU / 8) * d)[2] > .3) return true; return false; };
// Sand dollars and wing shells lie in the wavy sand. The other finds lie in the wavy sand or near a reef: one of four is near a reef, because that sand is about a quarter of the area. So you find them equally often in both.
// Coral: six of ten in the rubble between the reefs, two beside a reef, one in the smooth sand, one in the wavy sand.
function spot(i, away, { r, shell }, most = 400) {
  let x, y, m;
  for (let t = 0; t < most; t++) {
    x = Math.random() * W; y = Math.random() * W; const rubble = shell === 3 && i % 10 < 6 && t < most * .7;
    if (rubble) { for (let k = 0; k < 60 && layAt(x, y)[1] > -.35; k++) { x = Math.random() * W; y = Math.random() * W; } if (layAt(x, y)[1] > -.35) continue; }
    m = floorAt(x, y); if (clear_(x, y)) continue;
    if (away && Math.hypot(near(x, me.x), near(y, me.y)) < 1500) continue;
    if (m[2] > .04 || (!shell ? m[0] < .85 : shell === 3 ? !rubble && [m[0] < .6, m[0] > .3, !byReef(x, y)][[2, 2, 2, 2, 2, 2, 2, 2, 1, 0][i % 10]] : shell === 4 || i % 4 ? m[0] < .6 : !byReef(x, y))) continue;
    if (!shell) {                                 // slide on to the top of the nearest ridge
      const kx = K[0] * TAU / W, ky = K[1] * TAU / W, k2 = kx * kx + ky * ky;
      for (let s = 0; s < 6; s++) { m = floorAt(x, y); let p = (kx * x + ky * y + m[1]) % TAU; if (p > Math.PI) p -= TAU; if (p < -Math.PI) p += TAU; x = wrap(x - p * kx / k2); y = wrap(y - p * ky / k2); }
      y = wrap(y + (Math.random() + Math.random() - 1) * 34);
      if (floorAt(x, y)[0] < .8) continue;
    }
    if (finds.every((o, j) => j === i || !o || Math.hypot(near(o.x, x), near(o.y, y)) > o.r + r + 20)) return { x, y };
  }
  return most < 400 ? null : { x, y };   // no free place found: use the last one
}
// Height of the sand at a place. The sea floor shader uses the same rule.
// The same noise as vn() in the shaders.
function floorHash(x, y, s) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) >>> 0; h = Math.imul(h ^ h >>> 13, 1274126177) >>> 0; h = Math.imul(h ^ h >>> 15, 2246822519) >>> 0; return ((h ^ h >>> 16) & 0xffff) / 65535; }
function floorNoise(x, y, per, s) { const i = Math.floor(x), j = Math.floor(y), m = n => (n % per + per) % per, e = t => t * t * (3 - 2 * t), f = e(x - i), g = e(y - j), h = (a, b) => floorHash(m(i + a), m(j + b), s); return lerp(lerp(h(0, 0), h(1, 0), f), lerp(h(0, 1), h(1, 1), f), g); }
// The height of a sand bar at a place, and what is near: the same rules as bank() and bankH() in FS_FLOOR. foot: where the front ends (below 0)
function bankAt(x, y) {
  const b = barNear(x, y); if (b && b.k > 0) { const u = wrap(x) / W * N - .5, v = wrap(y) / W * N - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a, b) => barK[(b + N) % N * N + (a + N) % N]; b.k = Math.min(b.k, lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g)); } if (!b || b.k <= 0) return { k: 0, d: -999, nx: 0, ny: 0, h: 0, foot: 0 };
  const n1 = floorNoise(x / 640, y / 640, 10, 31), n2 = floorNoise(x / 160, y / 160, 40, 32), wide = lerp(50, 13, step(.25, .75, n1 * .45 + n2 * .55)), d = b.d + (n2 - .5) * 9, up = step(-wide, 9, d);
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
  const px = (i % 8) * 256, py = (i / 8 | 0) * 256; f.pic = pic; f.r *= (BIG[f.kind] || 1) * (f.shell ? .86 : .70);      // smaller in the sea than in the bag, to agree better with the fish and the corals
 
  gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, px, py, gl.RGBA, gl.UNSIGNED_BYTE, f.pic);
  return finds[i] = Object.assign(f, { i, x, y, h: ridge(x, y), up: 0, open: false, loose: false, fall: null, dust: (.02 + .98 * Math.random() ** 1.7) * (f.shell === 3 && layAt(x, y)[1] < -.2 ? .45 : 1), cell: [(px + 1) / 2048, (py + 1) / 4096, (px + 255) / 2048, (py + 255) / 4096] });
}
// vx, vy: speed in the sea; px, py: speed on the screen; qx, qy: how fast that speed changes; cx, cy: the speed that you are going to
const me = { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0, qx: 0, qy: 0, cx: 0, cy: 0, d: 0, low: 0, head: -.6, air: 1, kick: 0 };
maze(0, 0);      // the pattern of the brain corals: make it while the game loads, not while you swim
for (let i = 0; i < FINDS; i++) placeFind(i, false);
gl.activeTexture(gl.TEXTURE2); gl.generateMipmap(gl.TEXTURE_2D);

const over = (x, y, kind) => tops[kind][Math.floor(wrap(y) / W * HG) % HG * HG + Math.floor(wrap(x) / W * HG) % HG];
const rise = (s, base, r, dt) => { let to = Math.max(base, rockAt(s.x, s.y) + 14); for (const [a, d] of [[0, 0], [0, 1], [.7, 1], [-.7, 1], [1.57, .8], [-1.57, .8], [0, 1.8], [.4, 1.8], [-.4, 1.8], [3.1, .5]]) { const h = over(s.x + Math.cos(s.a + a) * r * d, s.y + Math.sin(s.a + a) * r * d, 1); if (h) to = Math.max(to, h + 12); } s.z += (to - s.z) * ease(to > s.z ? 2.6 : .7, dt); };   // large swimmers look in front of them and go up in time
const swimmers = [], bits = []; fishes = makeFish({ baseAt, R, W, wrap, near, over, clamp, lerp, ease, step, floorAt, rockAt, cave, reefs, me, bits, ROCK, cloud: (x, y, a, size) => {      // a fish takes a mouthful of sand: a small cloud comes up and drifts away behind it
  if (silt.length > 70 || Math.hypot(near(x, me.x), near(y, me.y)) > 800 || silt.reduce((n, b) => n + (b.fish || 0), 0) > 11) return;
  silt.push({ fish: 1, x: wrap(x), y: wrap(y), vx: Math.cos(a) * -9 + (Math.random() - .5) * 12, vy: Math.sin(a) * -9 + (Math.random() - .5) * 12, r: 5 + size * .08, g: 17 + size * .36 + Math.random() * 10, a: .62 + Math.random() * .22, top: .09 + Math.random() * .12, e: 3, q: 26, t: 0, T: 3.6 + Math.random() * 2.2 }); }, bitten: f => { const x = near(f.x, me.x), y = near(f.y, me.y); crunch(x * view.c + y * view.s, Math.hypot(x, y)); } }); const schools = fishes.groups;
for (let i = 0; i < 5; i++) { const s = { n: 'ray', x: R() * W, y: R() * W, a: R() * TAU, v: 42, ph: R() * 9, z: 14, r: 74 }; if (!i) swimmers.push(s); }   // only one: it is rare
// The spotted eagle ray is a really rare visitor. Most of the time it is not in the sea. After a long time of play (save.eagle: seconds that are left) it comes from far away, passes near you, and goes.
const eagle = { n: 'eagleray', on: false, x: 0, y: 0, a: 0, v: 66, ph: 0, z: 80, r: 88, fear: 0, shy: 0, met: false, side: 0, turn: 0,
  come() { const a = Math.random() * TAU; Object.assign(this, { on: true, met: false, shy: 0, fear: 0, turn: 0, z: 80, side: (Math.random() < .5 ? -1 : 1) * (50 + Math.random() * 90), x: wrap(me.x + Math.cos(a) * 1100), y: wrap(me.y + Math.sin(a) * 1100), a: a + Math.PI }); },
  step(dt) {
    if (!this.on) { if (!playing) return; if (!(save.eagle >= 0)) save.eagle = 600 + Math.random() * 900; if ((save.eagle -= dt) <= 0) { save.eagle = 1500 + Math.random() * 2100; this.come(); } return; }
    const dx = near(me.x, this.x), dy = near(me.y, this.y), far = Math.hypot(dx, dy); if (far < 230) this.met = true;
    if (far > 1500) { this.on = false; if (!this.met) save.eagle = 180; return; }      // you went another way: it tries again soon
    if (me.d > .4 && far < 210) this.shy = 3; this.shy = Math.max(0, this.shy - dt); this.fear += ((this.shy > 0 ? 1 : 0) - this.fear) * ease(this.shy > 0 ? 1.4 : .5, dt);
    let to = Math.sin(time * .17) * .05; if (this.shy > 0) { const d = Math.atan2(-dy, -dx) - this.a; to = clamp(Math.atan2(Math.sin(d), Math.cos(d)), -1, 1) * 1.3 * this.fear; }
    else if (!this.met) { const d = Math.atan2(dy + dx / far * this.side, dx - dy / far * this.side) - this.a; to = clamp(Math.atan2(Math.sin(d), Math.cos(d)), -.5, .5) * .7; }
    this.turn += (to - this.turn) * ease(1.6, dt); this.a += this.turn * dt; const go = this.v * (1 + this.fear * 2.8) * dt; this.x = wrap(this.x + Math.cos(this.a) * go); this.y = wrap(this.y + Math.sin(this.a) * go);
    this.ph += dt * 2.1 * (1 + this.fear * 1.5) * (.8 + .35 * Math.sin(time * .31)); rise(this, 80, 90, dt);
  } };
// Waves on the water, for the light on the sea floor: [turns across the tile in x and y, speed, start, strength].
const TILE = W / 8, LS = 384, GRID = matchMedia('(pointer: coarse)').matches ? 86 : 110, NW = 12, WAVES = Array.from({ length: NW }, (_, i) => {
  const n = 4.6 + 8 * i / (NW - 1), a = i * 2.39996 + .4, x = Math.round(Math.cos(a) * n), y = Math.round(Math.sin(a) * n), k = Math.hypot(x, y) * TAU / TILE;
  return [x * TAU, y * TAU, Math.sqrt(k) * 4.6 * (.93 + R() * .14), R() * TAU, .30];
}), waveData = new Float32Array(NW * 4), waveAt = pLight.u['wave[0]'];
const waves = t => { WAVES.forEach((w, i) => waveData.set([w[0], w[1], (w[3] - w[2] * t) % TAU, w[4]], i * 4)); return waveData; };
SHINE.waves = waves;      // the bag and the cards use the same waves for their light
const gridVao = gl.createVertexArray();
{ const d = new Uint16Array(GRID * GRID * 6); let o = 0; for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const a = y * (GRID + 1) + x, b = a + GRID + 1; d.set([a, a + 1, b, b, a + 1, b + 1], o); o += 6; }
  gl.bindVertexArray(gridVao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE5); gl.texStorage2D(gl.TEXTURE_2D, 9, gl.R8, LS, LS); gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lightTex, 0); }
const cuda = { x: 0, y: 0, a: 0, v: 0, ph: 0, wave: .16, z: 62, L: 90 * 1.27 * 1.15 * 1.28, slim: .7, r: 92, roll: 0, turn: 0, rest: 0, dart: 0, way: 0, up: 110, goal: 150, stay: 12, dull: 1 }, STARE = 270, CLOSE = 165;   // STARE: how far away it waits; CLOSE: how near you can come
swimmers.push({ n: 'turtle', x: R() * W, y: R() * W, a: R() * TAU, v: 34, ph: R() * 9, z: 80, r: 39 + R() });      // only one, and small: it is rare

const changeFloor = () => location.reload();
me.x = wrap(here.x); me.y = wrap(here.y); me.head = save.here[2]; fishes.tend(true);
{ const a = R() * TAU; cuda.x = wrap(me.x + Math.cos(a) * 900); cuda.y = wrap(me.y + Math.sin(a) * 900); }
// Small bits that float in the water, at all heights from the sand up to near your eyes: specks, thin fibres and flakes. h: 0 at the bottom, 1 near you.
const motes = Array.from({ length: 600 }, (_, i) => { const t = Math.random(), h = (i + Math.random()) / 600; return { x: Math.random() * 9e3, y: Math.random() * 9e3, h, r: .5 + Math.random() * .7, thin: t < .55 ? 1 : t < .82 ? .22 : .55, c: t < .55 ? [1, 1, .97] : t < .82 ? [.86, .84, .62] : [.93, .90, .80], a: Math.random() * TAU, w: (Math.random() - .5) * .5, p: Math.random() * 9 }; });
for (const [i, m] of motes.entries()) if (i % 4 === 1) { m.ball = 1; m.thin = 1; m.c = [[.165, .13, .09], [.12, .11, .085], [.20, .15, .10]][(i >> 2) % 3]; m.p %= 5.5; m.r = .55 + Math.random() * .35; }      // one of four is a small, hard, round ball of dead seaweed
const place = { x: 40000, y: 40000 };   // where you are, without the jump at the end of the sea
const air = { x: Math.random() * 90000, y: Math.random() * 90000, px: null, py: 0 };   // your place below the clouds in the sky; the wind changes it too
const silt = []; let kicked = 0, fin = 1, loft = 20, plumes = 0, finX = null, finY = 0, finV = [0, 0];                    // clouds of sand that you kick up near the bottom
// The swell: each wave at the top pushes the water one way and then back. All that is loose or soft moves with it, a little later from place to place.
const swell = { on: !calm, x: .82, y: -.57, me: 0, period: 4.4 };
const swellAt = (x, y) => { if (!swell.on) return 0; const p = time * TAU / swell.period - (x * 2 + y) * TAU / W; return Math.sin(p + .35 * Math.sin(p)) * (.78 + .22 * Math.sin(time * .37)); };
const surge = (o, far) => { const w = swellAt(o.x, o.y) * far; o.sx += swell.x * w; o.sy += swell.y * w; return true; };
const LUNG = 24, lungs = { full: 0, next: .4, big: .5 };
const bubbles = [], flow_ = [0, 0];      // flow_: how fast you swim, in screen pixels each second, along the axes of the sea
// When you go down or stay there, only a few small ones come out. When you go up, you breathe out: larger ones, and more of them near the surface (up: 0 to 1).
// Small: round, they rise almost straight. Middle: a little flat, they go from side to side. Large: wide caps that shake, with small ones round them.
const putBubble = (x, y, r, wide, o) => { if (bubbles.length > 170) return; const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * wide; bubbles.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r, flat: .97 + Math.random() * .03, wob: 0, zig: 0, a: Math.random() * TAU, p: Math.random() * 9, v: .42 + Math.random() * .3, t: -Math.random() * .25, vx: (Math.random() - .5) * 26, vy: (Math.random() - .5) * 26, mx: flow_[0] * .55, my: flow_[1] * .55, ...o }); if (Math.hypot(...flow_) > 60) bubbles.at(-1).a = Math.atan2(flow_[1], flow_[0]) + (Math.random() < .5 ? Math.PI : 0) + (Math.random() - .5) * .5; };
const bubble = (x, y, up) => {
  if (!up) { for (let i = 2 + Math.random() * 5 | 0; i--;) putBubble(x, y, .38 + Math.random() ** 2.2 * .85, 9, { t: -i * .05 - Math.random() * .04 }); return; }
  lungs.big += .10 + .32 * up; if (lungs.big >= 1) lungs.big--, putBubble(x, y, (6 + Math.random() ** 1.5 * 8) * (.55 + .55 * up), 14, { flat: .94 + Math.random() * .06, wob: 1 + Math.random(), zig: 8, t: 0, v: .60 + Math.random() * .24 });
  for (let i = 1 + Math.random() * 3 | 0; i--;) putBubble(x, y, 1 + Math.random() * 1.5, 20, { flat: .92 + Math.random() * .08, wob: .16 + Math.random() * .16, zig: 34 });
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
const depthAt = (x, y) => { const u = wrap(x) / W * N - .5, v = wrap(y) / W * N - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a, b) => map[((b + N) % N * N + (a + N) % N) * 4 + 3]; return lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g); };   // very long, soft slopes: zone() in world.js makes them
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
function findAt(x, y, slack) {      // slack: how far from its edge your finger can be
  slack += 7;
  const [wx, wy] = toSea(x, y); let best = null, bd = 1e9;
  for (const f of finds) { if (f.fall) continue; const k = lift(f.h), d = Math.hypot(near(f.x, me.x) * k - near(wx, me.x), near(f.y, me.y) * k - near(wy, me.y)) - f.r; if (d < slack / zoom() && d < bd) { bd = d; best = f; } }
  return best;
}
const NEARBY = 2700; let nextMove = 0, mover = 0, seek = null;   // finds farther away than this move nearer
const BARE = 14;                                  // seconds that a find stays uncovered after you leave it; then the sand covers it slowly
const open = f => { if (!f.open) { f.open = true; f.bare = BARE; puff(f, 16); sfx('sand'); } };
// Swipe: the sea floor moves with the finger (or the mouse with its button down), but slower, like in water. Let go, and you glide.
const pull = () => SWIPE * lerp(.91, DEEP, me.d), topSpeed = () => TOP * lerp(.89, .8, me.d);
// Two fingers: when they move in opposite directions, you turn on the spot. The sea floor follows the fingers, a little later, and the turn fades softly after you let go.
let lastDown = 0; addEventListener('pointerdown', () => lastDown = performance.now(), true);
const fingers = new Map(), twist = { on: false, v: 0, left: 0, a: 0, two: null };
// When a picture is late, the browser tells several movements at once, or only the last one with a list of the others. parts: all of them, with their own times
const parts = (path, e) => { const from = path.length ? path[path.length - 1][0] : -1, l = e.getCoalescedEvents ? e.getCoalescedEvents() : [], out = []; let t = from; for (const c of l) if (c.timeStamp > t && c.timeStamp < e.timeStamp) out.push([t = c.timeStamp, c.clientX, c.clientY]); out.push([e.timeStamp, e.clientX, e.clientY]); return out; };
const trail = (path, e) => { path.push(...parts(path, e)); while (path.length > 2 && e.timeStamp - path[1][0] > 74) path.shift(); };      // the first point is always old enough, so a group of late points never looks like a very fast finger
// Points that all came at the same moment after a late picture get their true distance in time back: a finger gives about one point in 16 ms
const even = log => { const q = log.map(a => a.slice()); for (let i = 1; i < q.length; i++) { const first = log[i][0] - log[i - 1][0] < 4 ? i - 1 : i; let j = i; while (j + 1 < q.length && log[j + 1][0] - log[j][0] < 4) j++; const gap = first ? log[first][0] - log[first - 1][0] : 1e9, n = j - first + 1; if (n > 1 && gap > 28) { const d = Math.min(16, gap / n); for (let k = first; k <= j; k++) q[k][0] = log[j][0] - (j - k) * d; } i = j; } return q; };
const went = path => { const a = path[0], b = path[path.length - 1]; return Math.hypot(b[1] - a[1], b[2] - a[2]); };
// The finger that swims is the one that moves. So a hand that rests on the glass, or the last finger that did not lift yet, never blocks a swipe.
const takeOver = e => {
  const f = fingers.get(e.pointerId); if (!f || twist.on || swim && swim.id === e.pointerId || Math.hypot(e.clientX - f.dx, e.clientY - f.dy) < (f.slack || 9) || went(f.path) < 6) return;
  if (swim && e.timeStamp - swim.path[swim.path.length - 1][0] < 70 && went(swim.path) > Math.max(5, went(f.path) * .6)) return;      // the other finger still swims
  if (twist.two && twist.two.id === e.pointerId) twist.two = null; grab(e); Object.assign(swim, { f: null, moved: true, t: f.t, x0: f.dx, y0: f.dy, path: f.path.slice(), log: f.path.slice() });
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
  if (!fingers.delete(e.pointerId)) return; if (twist.on && fingers.size < 2) { twist.on = false; twist.left = 0; for (const f of fingers.values()) { f.dx = f.x; f.dy = f.y; f.slack = 24; f.path = f.path.slice(-1); } }      // the finger that stays after a turn swims only when it really moves
}, true);
// No finger is on the glass: forget all of them, also one whose end was never told
for (const t of ['touchend', 'touchcancel']) addEventListener(t, e => { if (e.touches.length) { const n = e.touches.length, at = performance.now(); setTimeout(() => { if (lastDown > at) return; for (const [id] of fingers) { if (fingers.size + (pad ? 1 : 0) <= n) break; fingers.delete(id); if (swim && swim.id === id) swim = null; if (twist.two && twist.two.id === id) twist.two = null; } }, 30); return; } fingers.clear(); swim = twist.two = null; twist.on = false; twist.left = 0; if (pad) { pad = null; dive.classList.remove('on'); } }, true);
// A push f on a glide v. Along the push you keep the faster of the two; the rest of the glide stays and only bends your way. So a new swipe never stops the old one.
const join = (v, x, y, g, most) => { const l = Math.hypot(x, y); if (l < .01) return [v[0], v[1]]; const more = Math.max(0, Math.max(l, plus((g[0] * x + g[1] * y) / l, l, most)) - (v[0] * x + v[1] * y) / l) / l; return [v[0] + x * more, v[1] + y * more]; };
// A stroke, like with a paddle: the push (x, y) adds to the glide v and bends it your way. It never takes speed away, except when you push against the glide.
const stroke = (v, x, y) => {
  const l = Math.hypot(x, y), was = Math.hypot(v[0], v[1]); if (l < .01) return [v[0], v[1]]; const ux = x / l, uy = y / l, on = v[0] * ux + v[1] * uy, bend = 1 - .18 * Math.min(1, l / (was || 1)), go = Math.max(on, l);
  const nx = (v[0] - ux * on) * bend + ux * go, ny = (v[1] - uy * on) * bend + uy * go, now = Math.hypot(nx, ny), k = now < was && now > .01 ? lerp(1, was / now, step(-.55, -.05, on / was)) : 1; return [nx * k, ny * k];
};
// How fast was the swipe? Not only its last moment counts: a thumb often rests before the flick, gets slower at the end, or turns a little to the side. Then a strong swipe looked weak.
// So this takes the average speed of the part where the finger really moved: slow parts before and after do not count. If the finger turned back, only the last way counts.
// If it stopped before it left the glass, less and less stays. Gives: the speed of the finger in x and y.
const readSwipe = (log, up) => {
  log = even(log); const s = []; let a = log[0]; for (const b of log.slice(1)) if (b[0] - a[0] >= 12 || !s.length && b === log.at(-1)) { s.push([Math.max(12, b[0] - a[0]), b[1] - a[1], b[2] - a[2], b[0]]); a = b; } if (a !== log.at(-1) && s.length) { const b = log.at(-1), q = s.at(-1); q[0] += b[0] - a[0]; q[1] += b[1] - a[1]; q[2] += b[2] - a[2]; q[3] = b[0]; }
  const fast = q => Math.hypot(q[1], q[2]) / q[0], most = Math.max(0, ...s.map(fast)) * .38; let t = 0, x = 0, y = 0, end = 0; if (!most) return [0, 0];
  for (let i = s.length; i--;) { const q = s[i]; if (fast(q) < most) continue; if (t && q[1] * x + q[2] * y < 0) break; t += q[0]; x += q[1]; y += q[2]; end ||= q[3]; }
  const k = 1000 / Math.max(16, t) * Math.exp(-Math.max(0, up - end - 90) / 80); return [x * k, y * k];
};
const grab = e => { try { canvas.setPointerCapture(e.pointerId); } catch (_) { } swim = { f: e.pointerType === 'mouse' ? null : findAt(e.clientX, e.clientY, 22), v: [me.cx, me.cy], v0: [me.cx, me.cy], g: [me.cx, me.cy], id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, t: performance.now(), moved: false, path: [[e.timeStamp, e.clientX, e.clientY]], log: [[e.timeStamp, e.clientX, e.clientY]] }; };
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
  s.x = e.clientX; s.y = e.clientY; s.log.push(...parts(s.log, e)); while (s.log.length > 2 && e.timeStamp - s.log[0][0] > 330) s.log.shift(); trail(s.path, e);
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
// The fish at a place on the screen: its name, or null
let lobHit = null;      // the lobster at that place, if it is one
const fishAt = (x, y) => { lobHit = null;
  const [a, b] = toWorld((x - cw / 2) / zoom(), (y - ch / 2) / zoom()), m = 12 / zoom(); let best = null, bd = 1;
  for (const f of [...schools.flatMap(g => g.fish), cuda]) { const n = f === cuda ? 'barracuda' : f.n; if (!GUIDE.has(n)) continue; const k = lift(Math.min(f.z || 0, eye() * .5)), dx = a - near(f.x, me.x) * k, dy = b - near(f.y, me.y) * k, u = dx * Math.cos(f.a) + dy * Math.sin(f.a), v = dy * Math.cos(f.a) - dx * Math.sin(f.a), d = Math.hypot(u / (f.L * k * .5 + m), v / (f.L * k * .17 + m)); if (d < bd) { bd = d; best = n; } }
  for (const f of fishes.lobs) { if (f.left !== undefined) continue; const k = lift(f.z), s = (.98 - f.in_) * f.L, d = Math.hypot(a - near(f.x + Math.cos(f.a) * s, me.x) * k, b - near(f.y + Math.sin(f.a) * s, me.y) * k) / (f.L * k * .42 + m); if (d < bd) { bd = d; best = f.n; lobHit = f; } }
  for (const f of eagle.on ? [...swimmers, eagle] : swimmers) { const k = lift(Math.min(f.z || 0, eye() * .5)), d = Math.hypot(a - near(f.x, me.x) * k, b - near(f.y, me.y) * k) / (f.r * k * .9 + m); if (d < bd) { bd = d; best = f.n; lobHit = null; } }
  return best;
};
// You tap a fish: its picture pops up, and at the same time the finds on the button fade into a fish card. The picture shoots into the card. Then the card fades back to the finds, or to the bag.
// A fish that you already met only pops up, small and grey, and pops away. The bag does not change.
let metT = 0;
// How many lobsters you found, of each kind. Each animal counts one time. When you come back to a reef, new ones can live there: they count only after a full day of the sea
const LOBS = ['spinylobster', 'spottedlobster']; if (typeof save.lobs !== 'object' || !save.lobs) save.lobs = {}; for (const n of LOBS) { if (!save.lobs[n] && (save.fish || []).includes(n)) save.lobs[n] = 1; if (save.lobs[n]) GUIDE.counts[n] = save.lobs[n]; }
const countLob = f => {
  if (!f || f.told) return 0; f.told = true; f.left = .45; const now = Date.now(), day = DAYLONG * 2000, at = save.lobAt ||= {}, key = [save.sea, Math.round(f.q.x), Math.round(f.q.y)].join(); for (const k in at) if (!(now - at[k] < day && now >= at[k])) delete at[k];
  if (at[key] && !f.q.told) return 0; f.q.told = true; at[key] = now; f.scared = 5; save.lobs[f.n] = GUIDE.counts[f.n] = (save.lobs[f.n] || 0) + 1; store(); return save.lobs[f.n];
};
const meet = (n, x, y) => {
  const num = lobHit && lobHit.n === n ? countLob(lobHit) : 0;
  const met = (save.fish || []).includes(n), known = met && !num; if (!met) { (save.fish ||= []).push(n); newFish.push(n); store(); }
  const b = $('bag'), wide = known ? Math.min(92, cw * .22) : met ? Math.min(92, cw * .22) : Math.min(148, cw * .35); rest = t => { clearTimeout(metT); metT = setTimeout(() => b.classList.remove('met_'), t); }; if (!known) { b.classList.add('met_'); clearTimeout(metT); if (calm) return rest(1300); }
  for (const o of document.querySelectorAll('.met')) o.remove(); const c = GUIDE.picture(n, Math.round(wide * Math.min(devicePixelRatio || 1, 3))), r = $('mini').getBoundingClientRect(); x = clamp(x, wide / 2 + 12, cw - wide / 2 - 12); y = clamp(y - 34, 120, ch - 120);
  c.className = 'met'; c.style.cssText = `left:${x}px;top:${y}px;width:${wide}px` + (known ? ';filter:grayscale(1) opacity(.62) drop-shadow(0 2px 4px #02303f80)' : ''); document.body.append(c); const dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y, at = (a, b, k, t = 0) => `translate(-50%,-50%) translate(${dx * a}px,${dy * b}px) rotate(${t}deg) scale(${k})`;
  if (known) return void (c.animate(calm ? [{ transform: at(0, 0, 1), opacity: 0 }, { transform: at(0, 0, 1), opacity: 1, offset: .2 }, { transform: at(0, 0, 1), opacity: 1, offset: .75 }, { transform: at(0, 0, 1), opacity: 0 }] : [{ transform: at(0, 0, .3), opacity: 0, easing: 'cubic-bezier(.2,.9,.3,1)' }, { transform: at(0, 0, 1.08), opacity: 1, offset: .18, easing: 'ease-in-out' }, { transform: at(0, 0, 1), opacity: 1, offset: .30 }, { transform: at(0, 0, 1), opacity: 1, offset: .74, easing: 'ease-in' }, { transform: at(0, 0, 1.08), opacity: 1, offset: .82, easing: 'cubic-bezier(.6,0,.9,.6)' }, { transform: at(0, 0, .3), opacity: 0 }], 850).onfinish = () => c.remove());
  c.animate([{ transform: at(0, 0, .3), opacity: 0, easing: 'cubic-bezier(.2,.9,.3,1)' }, { transform: at(0, 0, 1.07), opacity: 1, offset: .13, easing: 'ease-in-out' }, { transform: at(0, 0, 1), opacity: 1, offset: .22, easing: 'ease-in-out' }, { transform: at(-.03, -.03, 1.02, -2), opacity: 1, offset: .62, easing: 'cubic-bezier(.6,0,.9,.6)' }, { transform: at(.55, .72, .52, 5), opacity: 1, offset: .86, easing: 'linear' }, { transform: at(1, 1, .13, 0), opacity: .5 }], 1000).onfinish = () => { c.remove(); rest(480); $('mini').animate([{ scale: 1 }, { scale: 1.2 }, { scale: 1 }], { duration: 260, easing: 'ease-out' }); };
};
const newFish = [];      // the fish that you met since you last opened the bag
// Touch: the first tap uncovers a find, the next tap collects it.
function tap(x, y, f = findAt(x, y, 22)) {
  mouse.x = x; mouse.y = y; mouse.touch = true;
  if (!f) { const n = fishAt(x, y); if (n) return me.d < REACH * .85 ? showHint() : meet(n, x, y); if (me.d > REACH) poke(x, y); return; }
  if (me.d < REACH * .85) return showHint();
  if (f.open) collect(f); else open(f);
}
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => {
  if (!swim || swim.id !== e.pointerId) return; const s = swim; swim = null;
  if (s.moved) {                                 // speed of the last part of the swipe; it fades if the finger stopped first
    const f = readSwipe(s.log, e.timeStamp), k = pull() * lerp(.5, 1, clamp(Math.max(Math.hypot(s.x - s.x0, s.y - s.y0) / 60, Math.hypot(...f) / 900)));   // a very short swipe gives a small push, but not a quick flick
    let vx = -f[0] * k * SIDE - s.dx * GLIDE, vy = -f[1] * k - s.dy * GLIDE;                   // the part of the swipe that is left goes into the glide
    const l = Math.hypot(vx, vy) || 1, along = (s.v0[0] * vx + s.v0[1] * vy) / l, more = Math.max(0, along) * row(.7, .38) * Math.min(1, l / 60);     // a second swipe the same way adds to the first
    streak = along > 40 && along > .8 * Math.hypot(...s.v0) ? Math.min(STREAK, streak + 1) : 0;         // more swipes the same way raise the top speed, up to a limit
    const top = topSpeed() * aside(vx, vy) * (1 + row(.15, .05) * streak), v = Math.max(top * Math.tanh((l + more) / top), plus((s.g[0] * vx + s.g[1] * vy) / l, top * Math.tanh(l / top), top)); [me.cx, me.cy] = stroke(s.v, vx / l * v, vy / l * v);
    if (l > 40) { if (Math.abs(vx) > Math.abs(vy) * .8) whirl.add(Math.sign(vx) * Math.min(1, l / 110)); else whirl.n *= .6; }
  } else if (e.pointerType !== 'mouse' && t === 'pointerup' && performance.now() - s.t < 450) tap(s.x, s.y, s.f || undefined);
  else if (e.pointerType === 'mouse' && t === 'pointerup' && !findAt(s.x, s.y, 8)) { const n = performance.now() - s.t < 450 && fishAt(s.x, s.y); if (n) { if (me.d < REACH * .85) showHint(); else meet(n, s.x, s.y); } else if (me.d > REACH) poke(s.x, s.y); }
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
dive.addEventListener('pointerdown', e => { start(); if (pad && pad.id !== e.pointerId) { e.preventDefault(); canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: e.pointerId, pointerType: e.pointerType, clientX: e.clientX, clientY: e.clientY, bubbles: true })); return; }      // one finger holds the button: the next one on it swims
  try { dive.setPointerCapture(e.pointerId); } catch (_) { } pad = { id: e.pointerId }; dive.classList.add('on'); e.preventDefault(); });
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
  let at = null; for (let t = 0; t < 90 && !at; t++) { const a = Math.random() * TAU, d = 40 + Math.sqrt(Math.random()) * (150 + t * 6), x = wrap(me.x + Math.cos(a) * d), y = wrap(me.y + Math.sin(a) * d); if (floorAt(x, y)[2] < .04 && !clear_(x, y) && finds.every(o => o.i === i || Math.hypot(near(o.x, x), near(o.y, y)) > o.r + f.r + 6)) at = { x, y }; }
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
let loading = 1, helper = null, asked = 0; const waits = new Set(), bigs = new Map(); let bigNo = 0;
// a sharp picture of a find from the second thread; nothing if there is no such thread
const bigPic = r => helper ? new Promise(ok => { const id = ++bigNo; bigs.set(id, ok); helper.postMessage({ big: id, s: r.s, h: r.h, m: r.m, b: r.b }); setTimeout(() => { if (bigs.delete(id)) ok(null); }, 6000); }) : null;
try {
  if (typeof OffscreenCanvas !== 'undefined' && location.protocol !== 'file:') {
    helper = new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(document.querySelector('script[src^="art.js"]').src)});const M=(${DECK.maker})(mk);
onmessage=({data:q})=>{if(q.bh){const s=M.saw(q.bh);let o;do o=s.next();while(!o.done);const{bh,pics,sand}=o.value,bits=[...pics,sand,...[0,1,2,3,4].map(M.puddle)].map(c=>c.transferToImageBitmap());postMessage({bh,bits},bits);return}
if(q.pile){postMessage({pile:q.pile,p:litFind(describeFind(q.s,q.h,q.m,q.b))});return}
if(q.big){const p=drawFind(describeFind(q.s,q.h,q.m,q.b),2).transferToImageBitmap();postMessage({big:q.big,p},[p]);return}
const c=mk(128),g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(drawFind(describeFind(q.s,q.h,q.m,q.b)),0,0,128,128);const p=c.transferToImageBitmap();postMessage({key:q.key,p},[p])}`], { type: 'text/javascript' })));
    helper.onerror = helper.onmessageerror = () => { helper?.terminate(); helper = null; waits.clear(); };      // then the game does the work itself, in small parts
    helper.onmessage = ({ data: o }) => { if (o.pile) { const f = pile.all.find(f => f.key === o.pile); if (f) pile.dress(f, o.p.map(b => new Blob([b], { type: 'image/png' }))); } else if (o.big) { bigs.get(o.big)?.(o.p); bigs.delete(o.big); } else if (o.bits) { if (DECK.wants(document.body.clientHeight) === o.bh) DECK.take({ bh: o.bh, pics: o.bits.slice(0, 4), sand: o.bits[4], wet: o.bits.slice(5) }); asked = 0; } else { waits.delete(o.key); if (!thumbs.has(o.key)) { thumbs.set(o.key, o.p); if (thumbs.size > 600) thumbs.delete(thumbs.keys().next().value); } } };
  }
} catch (_) { helper = null; }
(function warm() {
  const missing = () => save.finds.slice(-500).reverse().filter(r => !thumbs.has(thumbKey(r)) && !waits.has(thumbKey(r))), still = !document.hidden && !dialogOpen() && !swim && (!playing || Math.hypot(me.px, me.py) < 8);
  if (helper) {      // what is in the bag first, then the deck, then the rest; a few at a time, so new work does not wait long
    const need = missing(), high = document.body.clientHeight, first = need.filter(r => r.t == null);
    if (loading) ; else if (first.length || !DECK.wants(high)) for (const r of (first.length ? first : need).slice(0, 12 - waits.size)) { const key = thumbKey(r); if (waits.has(key)) continue; waits.add(key); helper.postMessage({ key, s: r.s, h: r.h, m: r.m, b: r.b }); }
    else if (!asked && !waits.size) helper.postMessage({ bh: asked = DECK.wants(high) });
  } else if (still) { const r = missing()[0]; if (r) thumb(r); else DECK.warm(5, document.body.clientHeight); }
  if (still && later.bag) try { NET.warm($('net')); } catch (e) { console.error(e); later.bag = false; }      // it does nothing when the net is ready
  setTimeout(warm, helper ? 120 : playing ? 300 : 90);
})();
// The button shows a small loose pile of the last finds, the newest on top.
const PILE = [[8, 8, 0], [1, 5, -24], [15, 3, 31], [4, 15, 48], [14, 14, -40], [8, 0, 12]];   // place and turn: the newest first
// A find that you put on the sand beside the deck (out) is gone when you come back.
function sweep() { if (save.finds.some(r => r.out)) { save.finds = save.finds.filter(r => !r.out); store(); } }
sweep();
// A find is in the bag until you put it on the deck. t: the minute when it came to the deck (0: long ago).
// The white of a page is never brighter than normal white, so on a sea with HDR light the buttons look dim. So with HDR, a bright copy lies exactly on top of the dive button, the bag, the number and the air.
// The copy is a small canvas, and the points go into it directly. If a browser can not do that, the normal button is still there.
// The air bubble at the top. FS_WATER2 draws it and bends the sea behind it. Here: where it is and how long. #air in index.html gives only the place.
// When you breathe in, small bubbles appear at its left and right side and join its two ends. The meter grows when they join, not before.
const lens = { on: 0, low: 0, wave: 0, roll: 0, glint: [-.6, .75], at: [0, 0, 0, 1], list: new Float32Array(32), drops: [], next: 0, got: 1, air: 1, grow: 0, hit: 0, hitV: 0, box: null, t: 0, set(show, dt, under) {
  const l = lens, touch = document.body.classList.contains('touch'), drops = l.drops, more = !under && !calm && touch; if (!more) { l.got = me.air; if (!under) drops.length = 0; }
  if (more && me.air > .999 && !drops.length) l.got = 1; const want = Math.min(l.got, me.air); if (want < l.air) { l.air = want; l.grow = 0; } else { const n = Math.ceil(dt / .008), h = dt / n; for (let i = 0; i < n; i++) { l.grow += ((want - l.air) * 220 - l.grow * 26) * h; l.air += l.grow * h; } if (calm) l.air = want; } l.air = clamp(l.air);
  { const n = Math.ceil(dt / .008), h = dt / n; for (let i = 0; i < n; i++) { l.hitV += (-l.hit * 620 - l.hitV * 13) * h; l.hit += l.hitV * h; } }      // it shakes a little when a bubble joins
  if (more && (drops.length || l.air < .99)) show = true; l.on = touch ? clamp(l.on + (show ? dt : -dt) / .4) : 0; l.list.fill(0); if (!l.on) { if (l.box) TILT.stop(); l.box = null; drops.length = 0; l.air = l.got = me.air; return; }
  if (!l.box || (l.t -= dt) < 0) { const a = $('air').getBoundingClientRect(), b = canvas.getBoundingClientRect(); l.box = [a.left + a.width / 2 - b.left, a.top + a.height / 2 - b.top, a.width]; l.t = 1; }
  // The light on it comes from the sun, and it goes from side to side as you tilt the phone
  { if (!calm) { TILT.start(); TILT.step(dt); } const n = Math.hypot(...SUN) || 1, [a, b] = toScreen(-SUN[0] / n, -SUN[1] / n), z = zoom(), sx = me.px * z, sy = me.py * z, X = a * .8 - TILT.x * .18 - (calm ? 0 : clamp(sx / 1400, -.28, .28)), Y = -b * .8 + TILT.y * .18 + (calm ? 0 : clamp(sy / 1400, -.28, .28)), k = 1 / Math.max(.45, Math.hypot(X, Y)), e = l.on < .1 ? 1 : ease(5, dt); l.glint[0] += (X * k - l.glint[0]) * e; l.glint[1] += (Y * k - l.glint[1]) * e;
    // roll: how far the points of light went round its edge; wave: how much its thickness changes along its length
    if (!calm) { l.roll = (l.roll + (3 - sy * .34 / (1 + Math.abs(sy) / 600)) * dt + 1472) % 1472; l.wave += ((under ? 1 : .7) + Math.min(.6, Math.hypot(sx, sy) / 900) - l.wave) * ease(3, dt); } }
  const [x, y, w] = l.box, s = .62 + .38 * Math.min(1, l.air * 4), L = (w - 20) * l.air * s / 2, wob = calm ? 0 : Math.sin(time * 3.3) * .018, R = 10 * s * (.93 + .07 * l.air) * (1 + wob + clamp(l.hit, -.12, .12)); l.at = [x / cw, 1 - y / ch, Math.max(0, L * (1 - wob * .5)), R]; l.low += ((me.air < .36 ? 1 : 0) - l.low) * ease(5, dt);
  if (more && me.air < .99 && (l.next -= dt) < 0 && drops.length < 8) { l.next = .07 + Math.random() * .11; l.side = -(l.side || 1);      // from the left and from the right, in turn
    drops.push({ side: Math.random() < .8 ? l.side : -l.side, x: 15 + Math.random() * 23, y: (Math.random() - .55) * 34, r: 1.4 + Math.random() ** 1.8 * 3.2, t: 0, T: .62 + Math.random() * .4, p: Math.random() * 6 }); }
  for (let i = drops.length; i--;) { const b = drops[i]; b.t += dt / b.T; const e = Math.max(0, (b.t - .12) / .88) ** 2, px = b.side * (L + (R + b.x) * (1 - e)), py = b.y * (1 - e) + Math.sin(b.t * 9 + b.p) * 2 * (1 - e), r = Math.min(b.r, R * .62) * step(0, .22, b.t), gap = Math.hypot(px - clamp(px, -L, L), py) - R - r;
    if (!b.in && gap < 0) { b.in = true; b.air = me.air; l.got = Math.max(l.got, me.air); l.hitV += .5 + b.r * .28; } if (b.t >= 1) { drops.splice(i, 1); continue; } l.list.set([px, py, r, 1 - step(0, 1, -gap / (r * 2 + .01))], i * 4); } } };
// The glow of the dive button. It is a part of the sea picture, not of the page: an animation of the page above the sea makes each second picture late on an iPhone.
// The ring and the arrow are a picture of the page that never changes. T: the lit button, made to lie below it, its shadow, and in the last rows the light around it from the middle to the edge
const shine = { k: [0, .55, 0], go: [], on: false, at: null, p: null, ready: false, halt() { this.k = [0, .55, 0]; this.go = []; this.on = false; },
  async make() { const im = await take('shine'), c = mk(620, 440), g = c.getContext('2d'), q = g.createLinearGradient(1, 0, 255, 0); g.drawImage(im, 0, 0, 620, 400); for (const [r, G, b, a, at] of [[234, 239, 240, 0.926, 0], [224, 232, 234, 0.88, 5], [214, 225, 228, 0.826, 10], [204, 219, 222, 0.766, 15], [194, 214, 217, 0.699, 20], [187, 209, 212, 0.635, 25], [180, 205, 209, 0.573, 30], [173, 201, 205, 0.508, 35], [165, 197, 201, 0.438, 40], [156, 193, 198, 0.365, 45], [152, 190, 196, 0.317, 50], [150, 189, 194, 0.275, 55], [147, 187, 193, 0.232, 60], [143, 185, 191, 0.188, 65], [139, 183, 189, 0.143, 70], [137, 182, 188, 0.111, 75], [136, 181, 188, 0.089, 80], [135, 181, 187, 0.067, 85], [135, 180, 187, 0.045, 90], [134, 179, 186, 0.023, 95], [150, 190, 196, 0, 100]]) q.addColorStop(at / 100, `rgba(${r},${G},${b},${a})`); g.fillStyle = q; g.fillRect(0, 401, 256, 39);
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); drop(im); this.p = prog(VS_SHINE, FS_SHINE); },
  // each of the three goes softly to its aim, fast at first: [aim, seconds]
  step(dt) { const on = !!pad; if (on !== this.on || !this.go.length || this.w !== cw + ch) { this.on = on; if (on || !this.at || this.w !== cw + ch) { const b = $('hint').getBoundingClientRect(); this.at = b.width ? [b.left + b.width / 2, b.top + b.height / 2] : null; this.w = b.width ? cw + ch : 0; } this.go = (on ? [[.9, .35], [1, .6], [1, .3]] : [[0, .7], [.55, .9], [0, .3]]).map(([to, T], i) => ({ from: this.k[i], to, T, t: 0 })); }
    this.go.forEach((g, i) => { g.t = Math.min(1, g.t + dt / g.T); this.k[i] = lerp(g.from, g.to, calm ? 1 : Math.sin(g.t * Math.PI / 2)); }); },
  // the first time it draws nothing, behind the loading screen: so the chip has the program before the first dive
  draw() { const k = this.k, first = this.p && !this.ready; if (!this.p || !first && (!this.at || !document.body.classList.contains('touch'))) return; this.ready = true; const at = this.at || [0, 0], far = k[0] < .004 && k[2] < .004 ? 54 : 135, u = this.p.u; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(empty); gl.useProgram(this.p.p); gl.uniform1i(u.T, 15); gl.uniform4f(u.box, at[0] / cw * 2 - 1, 1 - at[1] / ch * 2, 2 / cw, 2 / ch); gl.uniform1f(u.half_, far); gl.uniform3f(u.k, ...k); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } };
const UI = (() => {
  const half = new Uint16Array(4096), f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer); for (let i = 1; i < 4096; i++) { f32[0] = i / 2047; half[i] = Math.max(0, (u32[0] >> 13) - 0x1c000); }      // 0 to 2, as numbers with 16 bits
  const D = Math.min(3, devicePixelRatio || 1), list = {}; let ok = null;
  const put = o => { const W = o.c.width, H = o.c.height; if (!o.bits) return; dev_().queue.writeTexture({ texture: o.cx.getCurrentTexture() }, o.bits, { bytesPerRow: W * 8 }, [W, H]); };
  const dev_ = () => GPU.dev, set = o => o.cx.configure({ device: dev_(), format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST, colorSpace: 'srgb', alphaMode: 'premultiplied', toneMapping: { mode: 'extended' } });
  // css: the place. paint(g): draws the thing in normal colours; gain: how much brighter it becomes
  const show = (name, css, w, h, gain, paint) => {
    if (!gl.look.hdr || ok === false) return; let o = list[name]; const W = Math.round(w * D), H = Math.round(h * D);
    try {
      if (!o) { const c = document.createElement('canvas'); c.className = 'glow'; c.id = 'glow-' + name; c.setAttribute('aria-hidden', 'true'); c.style.cssText = css; $({ dive: 'hint', bag: 'bag', air: 'air' }[name]).after(c); o = list[name] = { c, cx: c.getContext('webgpu'), t: mk(1) }; }
      if (o.c.width !== W || o.c.height !== H || !o.on) { o.c.width = o.t.width = W; o.c.height = o.t.height = H; o.c.style.width = w + 'px'; o.c.style.height = h + 'px'; set(o); o.on = true; }
      const g = o.g ||= o.t.getContext('2d', { willReadFrequently: true }); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.save(); paint(g); g.restore();
      const s = g.getImageData(0, 0, W, H).data, b = o.bits?.length === s.length ? o.bits : o.bits = new Uint16Array(s.length); for (let i = 0; i < s.length; i += 4) { const a = s[i + 3], k = a / 65025 * gain * 2047; b[i] = half[s[i] * k | 0]; b[i + 1] = half[s[i + 1] * k | 0]; b[i + 2] = half[s[i + 2] * k | 0]; b[i + 3] = half[a / 255 * 2047 | 0]; }
      if (ok === null) { ok = true; dev_().pushErrorScope('validation'); put(o); dev_().popErrorScope().then(e => { if (e) { ok = false; console.warn(e.message); for (const k in list) list[k].c.remove(); } document.body.classList.toggle('bright', !e); }); } else put(o);
    } catch (e) { ok = false; console.warn(e); for (const k in list) list[k].c.remove(); document.body.classList.remove('bright'); }
  };
  const pic = svg => new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = no; i.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')); });
  let arrow = null, sack = null, was = '';
  const dive_ = async () => { if (!TOUCH_()) return; arrow ||= await pic(document.querySelector('#hint .finger').outerHTML.replace('class="finger"', 'fill="none" stroke="#f6fffb" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"')); show('dive', '', 84, 84, 1.5, g => { g.globalAlpha = .95; g.drawImage(arrow, 0, 0, 84, 84); }); };
  const TOUCH_ = () => document.documentElement.classList.contains('touch') || document.body.classList.contains('touch');
  const bag_ = async () => { if ($('bag').hidden) return; const few = pile.all, n = $('total'); if (!few.length) sack ||= await pic(BAG.replace('<svg ', '<svg width="56" height="56" ')); const box = $('bag').getBoundingClientRect(), at = $('last').getBoundingClientRect(), to = n.getBoundingClientRect(), st = getComputedStyle(n);
    show('bag', '', 130, 60, 1.45, g => { const x = at.left - box.left, y = at.top - box.top; if (!few.length) g.drawImage(sack, x, y, 56, 56);
      for (const c of few) { g.save(); g.translate(x + c.at[0], y + c.at[1]); g.rotate(c.at[2]); g.drawImage(c.img, -20, -20, 40, 40); g.restore(); }
      if (n.textContent) { g.font = `400 ${st.fontSize} ${st.fontFamily}`; g.textBaseline = 'middle'; g.fillStyle = '#ffffffd8'; g.shadowColor = '#00000050'; g.shadowBlur = 4 * D; g.fillText(n.textContent, to.left - box.left, to.top - box.top + to.height / 2 + .5); } }); };
  const air_ = (v, on) => { const o = list.air; if (o) o.c.style.opacity = on ? 1 : 0; if (!on || !TOUCH_()) return; const w = Math.min(cw * .32, 190), key = `${v.toFixed(2)} ${w} ${v < .36}`; if (key === was && o?.on) return; was = key;
    show('air', '', w, 24, 1.5, g => { const k = .62 + .38 * Math.min(1, v * 4), L = (20 + (w - 20) * v) * k, h = 20 * k, x = (w - L) / 2, y = 12 - h / 2, low = v < .36; g.beginPath(); g.roundRect(x + .5, y + .5, L - 1, h - 1, h / 2); g.strokeStyle = low ? '#fff0b8d8' : '#ffffffc8'; g.lineWidth = 1.2; g.stroke(); g.fillStyle = low ? '#fff0c0' : '#fff'; g.beginPath(); g.ellipse(x + 13 * k, y + 5.4 * k, 5 * k, 1.7 * k, 0, 0, 7); g.fill(); if (L > 60) { const q = g.createLinearGradient(x + 24, 0, x + L - 18, 0); q.addColorStop(0, low ? '#fff0c0d0' : '#ffffffd0'); q.addColorStop(1, '#ffffff00'); g.fillStyle = q; g.fillRect(x + 24, y + 3.6, L - 42, 1.8); } }); };
  const all = again => { if (!gl.look.hdr) { document.body.classList.remove('bright'); for (const k in list) { list[k].c.style.display = 'none'; list[k].on = false; } was = ''; return; } if (ok) document.body.classList.add('bright'); for (const k in list) { list[k].c.style.display = ''; if (again) list[k].on = false; } was = ''; dive_().catch(() => 0); bag_().catch(() => 0); };
  setInterval(() => { if (document.hidden || !gl.look.hdr || !ok) return; try { for (const k of ['dive', 'bag']) if (list[k]?.on) put(list[k]); } catch (_) { } }, 3000);      // so a change of the light of the screen reaches them too
  document.fonts?.ready.then(() => all()); addEventListener('resize', () => setTimeout(all, 300));
  relight = () => all(true);
  return { all, bag: () => bag_().catch(() => 0), air: air_, list };
})();
const inBag = () => save.finds.filter(r => r.t == null);
if (!save.deck) { save.deck = 1; for (const r of save.finds) r.t = 0; store(); }   // finds from before there was a deck are dry already
// The button when there are no finds: a small dive bag, only a white outline
const BAG = '<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><clipPath id="sack"><path d="M9.500 12C9.200 21 8.800 29 8.500 37Q8.200 44 14 44.300Q22.500 45 31 44.300Q36.800 44 36.500 37C36.200 29 35.800 21 35.500 12Z"/></clipPath><path clip-path="url(#sack)" stroke-width=".95" opacity=".85" d="M-40 12L-7 45M-33 12L0 45M-26 12L7 45M-19 12L14 45M-12 12L21 45M-5 12L28 45M2 12L35 45M9 12L42 45M16 12L49 45M23 12L56 45M30 12L63 45M37 12L70 45M-3 12L-36 45M4 12L-29 45M11 12L-22 45M18 12L-15 45M25 12L-8 45M32 12L-1 45M39 12L6 45M46 12L13 45M53 12L20 45M60 12L27 45M67 12L34 45M74 12L41 45"/><path d="M9.500 12C9.200 21 8.800 29 8.500 37Q8.200 44 14 44.300Q22.500 45 31 44.300Q36.800 44 36.500 37C36.200 29 35.800 21 35.500 12"/><path stroke-width="4.600" d="M10.500 10.500H34.500"/><path stroke-width="1.500" d="M35.500 10.500C39.500 10.500 40.200 16 39.800 25M35.500 10.500C42.500 8.500 44.300 13 43.700 20"/><circle cx="39.700" cy="26" r="1.400" fill="#fff" stroke="none"/><circle cx="43.600" cy="21" r="1.400" fill="#fff" stroke="none"/></svg>';
// The finds on the button. Each one hangs on a soft spring, so it stays behind when you swim and swings back.
// Its light is true: the second thread draws the find one time with light from above, and four thin pictures of only the light and the shade that the sun adds from the right, left, below and above. The find itself never changes. When it turns, only the strength of two of these thin pictures changes, as cos and sin of the angle, so the sum of the light stays the same and nothing pulses
// Each layer is a plain image, not a canvas: the browser shows it at all times and never loses it
const pile = { all: [], ran: false, show(o, blobs) {
  const pics = blobs.map(b => { const i = new Image(); i.alt = ''; i.draggable = false; i.src = URL.createObjectURL(b); return i; });
  return Promise.all(pics.map(i => i.decode())).then(() => { if (o.gone || o.pics.length > pics.length || pics[1] && this.empty(pics[1])) { this.free(pics); return null; } const was = o.pics; o.pics = pics; o.box.replaceChildren(...pics); this.free(was); return pics; }, () => { this.free(pics); return null; });
}, empty(i) { const c = mk(16), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, 16, 16); let n = 0; g.getImageData(0, 0, 16, 16).data.forEach((v, k) => { if (k % 4 === 3) n += v; }); return n < 900; },      // without a good base picture the simple picture stays
free(pics) { for (const i of pics) URL.revokeObjectURL(i.src); }, dress(o, blobs) { this.show(o, blobs).then(ok => { if (ok) o.lit = true; }); }, set(few) {
  const old = this.all; this.all = few.map((r, i) => { const key = thumbKey(r), [x, y, turn] = PILE[few.length - 1 - i]; let o = old.find(o => o.key === key);
    if (!o) { o = { key, x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, s: Math.random(), k: -1, img: thumb(r), box: document.createElement('i'), pics: [] }; const c = mk(160), g = c.getContext('2d'); g.shadowColor = '#053c4e60'; g.shadowBlur = 7; g.shadowOffsetY = 4; g.drawImage(o.img, 16, 16); c.toBlob(b => { if (b && !o.lit && !o.gone) this.show(o, [b]); }); helper?.postMessage({ pile: key, s: r.s, h: r.h, m: r.m, b: r.b }); }
    o.at = [x + 20, y + 20, turn * Math.PI / 180]; o.pop = 0; this.put(o); return o; });
  for (const o of old) if (!this.all.includes(o)) { o.gone = true; this.free(o.pics); }
  if (few.length) $('last').replaceChildren(...this.all.map(o => o.box));
}, put(o) { o.box.style.transform = `translate(${(o.at[0] + o.x - 25).toFixed(2)}px,${(o.at[1] + o.y - 25).toFixed(2)}px) rotate(${(o.at[2] + o.a).toFixed(4)}rad)${o.pop > 0 ? ` scale(${1 + .25 * Math.sin(Math.PI * o.pop)})` : ''}`; },
step(dt) {
  if (!this.moves && (this.odd = !this.odd)) { this.rest = dt; return; } dt += this.rest || 0; this.rest = 0; this.moves = Math.hypot(me.vx, me.vy) > 25 || this.all.some(o => o.pop > 0 || Math.abs(o.vx) + Math.abs(o.vy) > 3);      // when it is almost still, each second picture is enough
  if (!this.all.length || $('bag').hidden || dialogOpen()) return; const [x, y] = toScreen(me.vx, me.vy), [sx, sy] = toScreen(SUN[0], SUN[1]), sun = Math.atan2(-sy, -sx), h = Math.min(dt, .04), n = this.all.length;
  this.all.forEach((o, i) => {
    if (!calm) { const more = .55 + .45 * (i + 1) / n + o.s * .25, k = 46 + 40 * o.s, w = time * (.9 + o.s * .5) + o.s * 20;      // the ones on top move more
      const tx = clamp(-x / 100, -4.5, 4.5) * more + Math.sin(w) * .45, ty = clamp(-y / 100, -4.5, 4.5) * more + Math.cos(w * .8) * .45, ta = clamp(x / 1300, -.32, .32) * (o.s < .5 ? 1 : -.7) + clamp(y / 2400, -.16, .16) + Math.sin(w * .7) * .04;
      o.vx += ((tx - o.x) * k - o.vx * 6.5) * h; o.vy += ((ty - o.y) * k - o.vy * 6.5) * h; o.va += ((ta - o.a) * k - o.va * 6) * h; o.x += o.vx * h; o.y += o.vy * h; o.a += o.va * h; o.pop = Math.max(0, o.pop - h * 3); this.put(o); }
    if (!o.lit) return; const a = sun - o.at[2] - o.a + (calm ? 0 : .20 * Math.sin(time * .7 + o.s * 9) + .12 * Math.sin(time * 1.3 + i)), X = Math.cos(a), Y = Math.sin(a); [X, -X, Y, -Y].forEach((v, k) => { o.pics[2 + k].style.opacity = Math.max(0, v).toFixed(3); }); o.pics[0].style.transform = `translate(${(-X * 1.6).toFixed(2)}px,${(-Y * 1.6).toFixed(2)}px)`; });
} };
function bag(bump) {
  $('bag').hidden = false; const now = inBag(), few = now.slice(-PILE.length);
  pile.set(few);
  if (!few.length) $('last').innerHTML = BAG;
  $('total').textContent = few.length ? now.length : '';
  $('bag').setAttribute('aria-label', few.length ? `Open your bag: ${now.length}` : 'Open your bag'); UI.bag();
  if (bump && !calm && few.length) pile.all[pile.all.length - 1].pop = 1;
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
$('bag').onclick = () => { if (!calm) TILT.ask(); openBag(); };
function openBag() {
  const fish = !inBag().length && save.fish && save.fish.at(-1);      // no finds, but fish: open it at the card of the last fish
   const kindOf = r => { const f = describeFind(r.s, r.h, r.m, r.b); return { r, rad: f.r, kind: rowOf(f), sub: r.h ? f.kind : f.tone + f.damage }; }, all = inBag().map(kindOf).reverse(), count = new Map(), by = new Map();
  for (const o of all) { count.set(o.kind, (count.get(o.kind) || 0) + 1); by.has(o.kind) ? by.get(o.kind).push(o) : by.set(o.kind, [o]); }
  const groups = [...by].map(([kind, list]) => ({ kind, list })).sort((a, b) => ROWS.indexOf(a.kind) - ROWS.indexOf(b.kind)), id = ++filling, net = $('net'), need = groups.flatMap(r => r.list.slice(0, 22)).map(o => o.r).filter(r => !thumbs.has(thumbKey(r)));
  for (const o of all) o.far = () => bigPic(o.r), o.pic = px => px > 170 ? drawFind(describeFind(o.r.s, o.r.h, o.r.m, o.r.b), 2) : thumb(o.r);
  net.setAttribute('aria-label', [...count].map(([k, n]) => `${k}: ${n}`).join(', ')); net.classList.remove('ready'); letGo(); shine.halt(); behind(); clearTimeout(shutT); slid(); $('shelf').classList.remove('away', 'show'); if (!$('shelf').open) $('shelf').showModal();
  $('todeck').hidden = !save.finds.length; GUIDE.open(save.fish || [], newFish.splice(0), fish, { slide: NET.slide, close: shut, pull: pullBag }); NET.open(net, all.length, { drop: letFall, close: shut, pull: pullBag, side: GUIDE.side, wheel: GUIDE.wheel, tick: GUIDE.tick }); TILT.start(); $('shelf').offsetWidth; $('shelf').classList.add('show');
  // All the finds appear together, when every picture is ready.
  (function fill() { if (id !== filling || !dialogOpen()) return; const t = performance.now(); while (need.length && performance.now() - t < 24) thumb(need.shift()); if (need.length) return setTimeout(fill); NET.fill(groups, count); net.classList.add('ready'); })();
}
$('cards').addEventListener('wheel', e => { e.preventDefault(); GUIDE.wheel(e); }, { passive: false });
$('shelf').addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && !NET.state.grid) { e.preventDefault(); GUIDE.go(GUIDE.page + d); } });
addEventListener('resize', () => { if ($('shelf').open) GUIDE.resize(); });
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
// The bag and the cards slide down and out of the screen, together. v: the speed of the finger when it lets go: the bag goes on with this speed, it does not stop first.
// The sea waits until they are gone (seaFrom): its first pictures are heavy.
let seaFrom = 0, slides = [], pulledBy = 0;
function shut(v) { const d = $('shelf'); if (!d.open || d.classList.contains('away')) return; const from = pulledBy, all = d.clientHeight * 1.04, far = Math.max(1, all - from), V = clamp(+v || 0, 0, 4500), T = calm ? 0 : clamp(1500 * far / Math.max(V, 1700), 180, 430);
  NET.leave(); pullBag(0, false); if (T) slides = [$('net'), $('cards')].map(e => e.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${all}px)` }], { duration: T, fill: 'forwards', easing: `cubic-bezier(.3,${Math.min(.7, .3 * V * T / 1000 / far).toFixed(3)},.7,.8)` }));
  d.classList.add('away'); d.classList.remove('show'); seaFrom = performance.now() + T; shutT = setTimeout(() => { TILT.stop(); NET.shut(); d.close(); d.classList.remove('away'); slid(); }, calm ? 0 : Math.max(T, 400) + 20); }
const slid = () => { for (const a of slides) a.cancel(); slides = []; };
// Your finger pulls the bag down: it follows, and the blur behind it gets weaker. by: how far
function pullBag(by, held, x, v) { pulledBy = by; NET.hold(held && by > 0, by, x, v); const d = $('shelf'), k = clamp(by / innerHeight * 1.25); d.classList.toggle('pull', held); for (const e of [$('net'), $('cards')]) e.style.transform = by > 0 ? `translateY(${by}px)` : ''; for (const e of [$('behind'), $('dots'), $('todeck'), d.querySelector('.close')]) e.style.opacity = by > 0 ? 1 - k : ''; }   // the sea moves again while the collection fades out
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
const toBuffer = d => { const b = ac.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); return b; };
// You hear a parrotfish bite: louder when it is near and you are deep, from its side of the screen, duller when it is far away
function crunch(dx, dist) {
  if (!ac || !save.sound || !bites.length || ac.state !== 'running') return; const t = ac.currentTime, loud = .5 * me.d ** 1.5 * Math.exp(-dist / 330); if (loud < .012 || t < nextBite) return; nextBite = t + .7 + Math.random() * 1.8;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = bites[Math.random() * bites.length | 0]; s.playbackRate.value = .85 + Math.random() * .35; f.type = 'lowpass'; f.frequency.value = lerp(1500, 7500, Math.exp(-dist / 380)); g.gain.value = loud * (.7 + Math.random() * .5);
  s.connect(f).connect(g); if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(dx / 420, -.8, .8); g.connect(p).connect(master); } else g.connect(master); s.start();
}
let glow = 0;      // 1 to 2, more when you are deep: the bubbles and bits in front of the water get HDR light, the same as the water
const RATE = 48000, early = {}, tone = k => { const d = early[k]; if (k === 'crunch') return d?.pop() || SOUND[k](RATE); delete early[k]; return d || SOUND[k](RATE); };      // the sounds that are ready before the start
function audio() {
  try {
    if (!ac) {
      if (!save.sound) return; ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const n = noise.getChannelData(0); let b = 0; for (let i = 0; i < n.length; i++) { b = b * .97 + (Math.random() * 2 - 1) * .1; n[i] = b * 1.6; } for (let i = 0; i < 4000; i++) n[i] = lerp(n[n.length - 4000 + i], n[i], i / 4000);
      // The surface and the bottom each have their own quiet sound; the depth moves you from one to the other. They are made one after the other, so the game does not stop for it.
      const loop = make => { const v = ac.createGain(); v.gain.value = 0; v.connect(master); setTimeout(() => { const s = ac.createBufferSource(); s.buffer = toBuffer(tone(make)); s.loop = true; s.connect(v); s.start(); }, 60 * ++loops); return v; };
      lapGain = loop('lap'); crackGain = loop('crackle');
      { const s = ac.createBufferSource(), f = ac.createBiquadFilter(); humGain = ac.createGain(); humGain.gain.value = 0; s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 170; s.connect(f).connect(humGain).connect(master); s.start(); }
      for (let i = 0; i < 7; i++) setTimeout(() => bites.push(toBuffer(tone('crunch'))), 200 + i * 40);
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
const EW = 64, EH = 8, edge = { at: 0, now: [75, 188, 198], sea: null, to: null, sync: null, fbo: gl.createFramebuffer(), rb: gl.createRenderbuffer(), px: null, gone: false };
gl.bindRenderbuffer(gl.RENDERBUFFER, edge.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, EW, EH); gl.bindFramebuffer(gl.FRAMEBUFFER, edge.fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, edge.rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
function edgeRead() {   // directly after the picture is ready
  if (edge.sync) { if (edge.gone) edge.sync = null; if (!edge.px) return; edge.sync = null;
    const c = [0, 0, 0], n = EW * EH; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += edge.px[i * 4 + k] / n; edge.to = c; if (!edge.sea) edge.sea = c; edge.px = null;
  } else if (time > edge.at || edge.at > time + 1) {
    edge.at = time + .22; const high = Math.min(RH, Math.max(8, RH * 60 / innerHeight | 0));
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, edge.fbo); gl.blitFramebuffer(0, RH - high, RW, RH, 0, 0, EW, EH, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, edge.fbo); edge.gone = false; edge.px = null; edge.sync = gl.readLater(0, 0, EW, EH).then(px => { edge.px = px; }, () => { edge.gone = true; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
const swing = new Float32Array(84 * 4), shafts = new Float32Array(84 * 4), chance = (x, y, k) => { let h = Math.imul(x * 73 + k * 911 + 5, 374761393) ^ Math.imul(y * 179 + 11, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function sunShafts(vw, vh, q) {
  const L = Math.hypot(vw, vh), base = Math.hypot(cw, ch) / unit, n = Math.round(W / (base * .074)), g = W / n, ox = -SUN[0] * q * .6, oy = -SUN[1] * q * .6, R = L * .56, x0 = Math.floor((me.x + ox - R) / g), x1 = Math.ceil((me.x + ox + R) / g), y0 = Math.floor((me.y + oy - R) / g), y1 = Math.ceil((me.y + oy + R) / g), now = calm ? 0 : time, all = [];
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const a = (i % n + n) % n, b = (j % n + n) % n, on = chance(a, b, 1); if (on > .58) continue;
    const X = (i + chance(a, b, 2)) * g, Y = (j + chance(a, b, 3)) * g; let x = X - me.x, y = Y - me.y; const far = Math.hypot(x - ox, y - oy) / R, r = Math.hypot(x, y) / L; if (far > 1 || r < .02) continue;
    const wave = .5 + .5 * Math.sin(now * (.22 + .3 * chance(a, b, 4)) + chance(a, b, 5) * TAU), big = chance(a, b, 6), wide = clamp((big - .62) / .38), k = (.25 + .75 * chance(a, b, 7)) * (1.15 - .30 * big - .38 * wide) * wave * wave * Math.min(1, (1 - far) * 4) * Math.min(1, (r - .02) * 25); if (k < .001) continue;
    let sx = 0, sy = 0, lens = 1; if (!calm) for (const r of RIPPLES) { const p = now * TAU / r.T - (r.kx * X + r.ky * Y) * TAU / W + .5 * Math.sin(now * .31 + r.T), up = Math.sin(p), slope = Math.cos(p + .3 * up); x += r.x * r.carry * up; y += r.y * r.carry * up; sx += r.x * r.bend * slope; sy += r.y * r.bend * slope; lens += r.lens * up; }
    all.push([k, lens, x / L, y / L, (.0055 + .0150 * big * big + .030 * wide) * base / L, sx / L, sy / L, chance(a, b, 8)]);      // the last number is the texture of this shaft. It must not depend on its place in the list, because that changes while you swim
  }
  // There is room for the 84 strongest. The first one without a place says how much all of them lose, so each shaft comes and goes softly
  all.sort((a, b) => b[0] - a[0]); const least = all[84]?.[0] || 0, c = Math.min(84, all.length); for (let i = 0; i < c; i++) { const [k, lens, x, y, w, sx, sy, look] = all[i]; shafts.set([x, y, w, (k - least) * lens], i * 4); swing.set([sx, sy, look, 0], i * 4); }
  return c;
}
function sunMoves(dt) {
  save.day = ((save.day ?? .3) + dt / DAYLONG) % 2; const s = -.82 * Math.cos(Math.PI * save.day), low = Math.abs(s) ** 1.6, late = s > 0 ? 1 : 0, a = Math.atan2(.78, .62) + s * 1.8, len = lerp(.74, 1.7, low), z = lerp(.73, .56, low), side = Math.sqrt(1 - z * z);
  SUN[0] = Math.cos(a) * len; SUN[1] = Math.sin(a) * len; SUNDIR[0] = -Math.cos(a) * side; SUNDIR[1] = -Math.sin(a) * side; SUNDIR[2] = z; const L = light_, to = late ? [lerp(1.27, 1.20, me.d), lerp(.985, .985, me.d), lerp(.90, .87, me.d)] : [lerp(1.30, 1.16, me.d), .99, .94], cool = late ? [.80, .92, 1.05] : [.90, .98, 1.10], beam = late ? [1.10, .92, .66] : [1.0, .93, .80];
  L.low = low; L.len = len; L.s = s; for (let i = 0; i < 3; i++) { L.tint[i] = lerp(1, to[i], low); L.shade[i] = lerp(1, cool[i], low); L.beam[i] = lerp([.75, .97, 1][i], beam[i], low); L.scatter[i] = lerp(HAZE[0][1][i], HAZE[0][late * 2][i], low); L.deep[i] = lerp(HAZE[1][1][i], HAZE[1][late * 2][i], low); }
}
sunMoves(0); const fresh_ = () => { if (GPU.ended && !document.hidden) location.reload(); };
// A page that you left, or an old copy in another tab, must not keep its memory on the chip: a phone then takes the chip away from all copies. So it gives the memory back, and starts again if you return to it
addEventListener('pagehide', () => { store(); GPU.end?.(); }); addEventListener('pageshow', fresh_); document.addEventListener('visibilitychange', () => { if (document.hidden) store(); else fresh_(); });
try { const c = new BroadcastChannel('sand-dollar'); c.onmessage = () => { if (document.hidden && !GPU.ended) { store(); GPU.end?.(); } }; if (!document.hidden) c.postMessage('open'); } catch (_) { }
const pFade = [];      // the two programs for a coral that dissolves: near and far. They are made after the start (later)
const dive_ = { no: 0, on: false, top: true };
let fadeNow = 0, fadeZ = 0, fadeT = 0, last = performance.now(), time = 0, slow = 0, frames = 0, lates = 0, bads = 0, goods = 0, before = null, settled = false, wish = 0;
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
  if (held) { const a = swim.path[0], b = swim.path[swim.path.length - 1], n = Math.max(16, b[0] - a[0]) / 1000; if (performance.now() - b[0] < 60 + lateBy) { fx = (a[1] - b[1]) / n * pull() * .6 * SIDE; fy = (a[2] - b[2]) / n * pull() * .6; } }   // speed of the finger
  // While you swipe, swim.v is the glide that you already have. It fades slowly, also when you swipe to the side. Only the part that goes against the finger fades quickly.
  const ff = Math.hypot(fx, fy), rest = swim && performance.now() - swim.t > 260; if (held) swim.still = ff < 12 ? (swim.still || 0) + dt : 0;
  for (let i = 0; i < steps; i++) {
    if (held) {
      const v = swim.v, l = Math.hypot(v[0], v[1]), way = l > 1 && ff > 12 ? (fx * v[0] + fy * v[1]) / (l * ff) : 1, g = Math.exp(-(swim.still > .16 ? 2.4 : GLIDE) * h); v[0] *= g; v[1] *= g; swim.g[0] *= g; swim.g[1] *= g;
      if (way < 0) { const ux = fx / ff, uy = fy / ff, on = (v[0] * ux + v[1] * uy) * (1 - Math.exp(-5.2 * step(0, .35, -way) * h)); v[0] -= ux * on; v[1] -= uy * on; }      // only the part of the glide that goes against the finger is slowed
      { const x = fx - swim.dx * FLOW * .72, y = fy - swim.dy * FLOW, l = Math.hypot(x, y), T = topSpeed() * .72, k = l > 1 ? T * Math.tanh(l / T) / l : 1; [me.cx, me.cy] = join(v, x * k, y * k, swim.g, topSpeed() * aside(x, y) * (1 + row(.15, .05) * streak)); }      // a very fast finger does not throw you: the water gives way
    }
    else if (ax || ay) { const fade = Math.exp(-GLIDE * 1.3 * h); if (ax) me.cx += (ax * sp * .72 - me.cx) * ease(1.7, h); else me.cx *= fade; if (ay) me.cy += (ay * sp - me.cy) * ease(2.6, h); else me.cy *= fade; }
    else { const g = Math.exp(-(rest ? 2.4 : GLIDE) * h); me.cx *= g; me.cy *= g; if (twist.on) { const g = Math.exp(-4 * h); me.cx *= g; me.cy *= g; } }      // glide; a finger that rests on the water slows you softly
    // The push itself starts and ends softly, so a turn in the opposite direction has no jolt.
    me.qx += ((me.cx - me.px) * SX * SX - 2 * SX * me.qx) * h; me.qy += ((me.cy - me.py) * SOFT * SOFT - 2 * SOFT * me.qy) * h; me.px += me.qx * h; me.py += me.qy * h;
    if (held) { const r = Math.hypot(swim.dx, swim.dy); if (r > .01) { const k = Math.max(0, 1 + (swim.dx * me.px + swim.dy * me.py) * h / (r * r)); swim.dx *= k; swim.dy *= k; }      // what is left of the stroke. A glide to the side of the stroke is not a mistake: nothing pulls it back
      const v = swim.v; if (Math.hypot(me.px, me.py) > Math.hypot(v[0], v[1])) { const e = ease(34, h); v[0] += (me.px - v[0]) * e; v[1] += (me.py - v[1]) * e; } } else if (swim) { swim.g[0] = swim.v[0] = me.cx; swim.g[1] = swim.v[1] = me.cy; }
    gx += me.px * h; gy += me.py * h;
  }
  { const w = swellAt(me.x, me.y) * lerp(9, 5, me.d), by = w - swell.me; swell.me = w; me.x = wrap(me.x + swell.x * by); me.y = wrap(me.y + swell.y * by); }   // the swell moves you too
  move(gx, gy); if (air.px != null) { const M = 435200; place.x += near(me.x, air.px); place.y += near(me.y, air.py); air.x = (air.x + near(me.x, air.px) - 52 * dt + M) % M; air.y = (air.y + near(me.y, air.py) - 28 * dt + M) % M; } air.px = me.x; air.py = me.y; scroll_(); [me.vx, me.vy] = toWorld(me.px / z, me.py / z);
  { // turn the camera; it waits while your finger is on the water. The direction in the sea does not change, only the view.
    if (ax && Math.abs(ax) > Math.abs(ay)) whirl.add(ax * dt * 1.6); if (performance.now() - whirl.t > 1100) whirl.n *= Math.exp(-1.1 * dt);
    const more = whirl.k, busy = swim || performance.now() - roll.t <= 160, quick = lerp(1, 1.7, me.d) * (1 + 1.7 * more);          // near the bottom you turn faster
    const go = Math.hypot(me.px, me.py), off = Math.atan2(me.px, -me.py), want = playing && (!busy || more > .02 && Math.sign(off) === Math.sign(whirl.n)) && !calm && view.on && !twist.on && Math.abs(twist.v) < .06 ? clamp(soften(off) * .65 * quick, -TURN * quick, TURN * quick) * step(30, lerp(170, 105, me.d), go) * (busy ? more : 1) : 0;      // with many side strokes the turn goes on while your finger swims
    view.spin += (want - view.spin) * ease((Math.abs(want) < Math.abs(view.spin) ? 3.6 : 2.2) * quick, dt); twistNow(); { const n = Math.ceil(dt / .006), h = dt / n; twist.by = 0; for (let i = 0; i < n; i++) { if (twist.on) twist.v += (clamp(twist.left * 6.5, -3.4, 3.4) - twist.v) * ease(24, h); else twist.v *= Math.exp(-5.2 * h); twist.by += twist.v * h; twist.left -= twist.on ? twist.v * h : 0; } if (Math.abs(twist.v) < .002) twist.v = 0; }
    const t = view.spin * dt + twist.by, c = Math.cos(t), n = Math.sin(t); view.a += t; view.c = Math.cos(view.a); view.s = Math.sin(view.a);
    if (swim) for (const v of [swim.v, swim.g, swim.v0]) { const x = v[0], y = v[1]; v[0] = x * c + y * n; v[1] = y * c - x * n; }
    for (const k of ['p', 'q', 'c']) { const x = me[k + 'x'], y = me[k + 'y']; me[k + 'x'] = x * c + y * n; me[k + 'y'] = y * c - x * n; } }
  const v = Math.hypot(me.vx, me.vy); if (v > 14) { let da = Math.atan2(me.vy, me.vx) - me.head; da = Math.atan2(Math.sin(da), Math.cos(da)); me.head += da * ease(1.8, dt); } me.kick += dt * (2 + Math.min(v, 330) * .03 + (wantDive && me.d < .9 ? 4 : 0));
  // Uncover with the mouse
  hover = null;
  if (playing && mouse.on && !mouse.touch && !dialogOpen()) { hover = findAt(mouse.x, mouse.y, 8); if (hover && me.d > REACH) open(hover); }
  // A hidden find that is very far away moves to a new place that is nearer, but out of view. So there is always something to find.
  // The search is spread over many pictures: only some tries in each one, so it never stops the sea.
  if (!seek) { seek = finds.find(f => f.lost) || null; if (!seek && playing && time > nextMove) { nextMove = time + .25; const f = finds[++mover % FINDS]; if (!f.fall && Math.hypot(near(f.x, me.x), near(f.y, me.y)) > NEARBY) seek = f; } }
  if (seek) { const f = finds[seek.i]; if (f !== seek || f.fall) { seek.lost = false; seek = null; } else { const p = spot(f.i, false, f, 14), d = p && Math.hypot(near(p.x, me.x), near(p.y, me.y)); if (p && d > 1100 && d < NEARBY) { f.x = p.x; f.y = p.y; f.h = ridge(p.x, p.y); f.lost = f.open = f.loose = false; f.up = 0; seek = null; } } }
  for (const f of finds) {
    if (f.fall) { f.fall.t += dt / f.fall.T; if (f.fall.t >= 1) { f.fall = null; puff(f, 9); if (me.d < .5 || Math.random() < .5) sfx('land'); } continue; }
    const dist = Math.hypot(near(f.x, me.x), near(f.y, me.y)); if (f.open) { f.bare = me.d < .35 || dist > 1100 ? f.bare - dt : BARE; if (f.bare <= 0) f.open = false; }
    f.up += ((f.open ? 1 : f.loose ? .6 : 0) - f.up) * ease(f.open ? 5 : .45, dt);
  }
  if (me.d > .75) document.body.classList.add('dived');
  // Fish
  fishes.update(dt, time);
  eagle.step(dt);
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
  // lungs.full: the air that you used and did not breathe out yet, in puffs (LUNG: a full breath). Down there a few small bubbles take a little of it. On the way up all the rest comes out, spread over the time to the surface.
  // So a short dive gives a few bubbles and a long dive many. If you turn back before the surface, what came out is gone, and only the air that you use after that comes out later.
  if (under) lungs.full += dt / BREATH * LUNG;
  if (wantDive) { if (under && Math.random() < dt * 1.1) { lungs.full = Math.max(0, lungs.full - .12); bubble(...toWorld((Math.random() - .5) * 24, 40 + Math.random() * 26), 0); } }
  else if (lungs.full > 0) { const left = Math.max(.25, far_ / 1.25 * Math.log(Math.max(me.d, .01) / .16)); lungs.next -= dt * Math.max(lungs.full, .6) / left; if (lungs.next <= 0) { lungs.next += .6 + Math.random() * .8; if (lungs.full > .35) bubble(...toWorld((Math.random() - .5) * 56, 40 + Math.random() * 26), clamp(1.15 - me.d, .15, 1)); lungs.full = Math.max(0, lungs.full - 1); } }
  // A clump pulls in small bubbles near it, and sometimes loses some
  for (const c of bubbles) if (c.wob >= 1 && c.t > 0) {
    if (!c.split && c.t > c.p % 1 * .4 + .3) { c.split = true; const a0 = Math.random() * TAU; for (let i = 2 + Math.random() * 4 | 0; i--;) { const a = a0 + (Math.random() - .5) * 2.4, go = 16 + Math.random() * 30; putBubble(c.x + Math.cos(a) * c.r * .5, c.y + Math.sin(a) * c.r * .5, .7 + Math.random() ** 1.6 * 2.2, 2, { t: c.t, v: c.v * (.9 + Math.random() * .15), flat: .92 + Math.random() * .08, wob: .2 + Math.random() * .3, zig: 26, vx: c.vx + Math.cos(a) * go, vy: c.vy + Math.sin(a) * go, fresh: .35, mx: c.mx, my: c.my }); } }
    for (const b of bubbles) { if (b === c || b.wob >= 1 || b.t <= 0 || Math.abs(b.t - c.t) > .3) continue; if (b.fresh > 0) { b.fresh -= dt; continue; } const dx = c.x * (1 + c.t * 3) - b.x * (1 + b.t * 3), dy = c.y * (1 + c.t * 3) - b.y * (1 + b.t * 3), l = Math.hypot(dx, dy) || 1; if (l > 52) continue; if (l < c.r * 1.1) { c.r = Math.min(15, c.r + b.r * .18); b.t = 2; continue; } const f = 260 * (1 - l / 52) * dt; b.vx += dx / l * f; b.vy += dy / l * f; }
  }
  // A bubble is in the water, not on you: it starts with a part of your speed, the water stops it, and you swim away from it. A high bubble is near your eyes, so it passes faster (see 1 + t * 3)
  [flow_[0], flow_[1]] = toWorld(gx / Math.max(dt, .001), gy / Math.max(dt, .001)); { const slow_ = Math.exp(-3.2 * dt); for (const b of bubbles) { b.mx *= slow_; b.my *= slow_; const x = b.mx - flow_[0], y = b.my - flow_[1]; b.x += x * dt; b.y += y * dt; const l = Math.hypot(x, y), k = l < 1 ? 0 : .20 * step(50, 520, l) * Math.cos(2 * (Math.atan2(y, x) - b.a)); b.long = (b.long || 0) + (k - (b.long || 0)) * ease(8, dt); } }      // long: the water pulls it a little longer along its way
  for (const b of bubbles) { b.t += dt * b.v * (.75 + 1.35 * Math.max(0, b.t));   // faster and faster, up to the surface
    b.x += (b.vx + Math.cos(b.t * 21 + b.p) * b.zig * 1.7) * dt; b.y += b.vy * dt; } for (let i = bubbles.length; i--;) if (bubbles[i].t > 1) bubbles.splice(i, 1);
  // Dot
  const ox = D.x, oy = D.y, e = calm ? 1 : ease(22, dt); D.x += (mouse.x - D.x) * e; D.y += (mouse.y - D.y) * e; D.vx = lerp(D.vx, (D.x - ox) / dt, .3); D.vy = lerp(D.vy, (D.y - oy) / dt, .3);
  const visible = mouse.on && !mouse.touch && !dialogOpen(), fast = Math.hypot(D.vx, D.vy), to = calm ? 0 : clamp(fast / 5200, 0, .2) - (mouse.down ? .12 : 0), ring = hover && hover.open;
  dotEl.style.opacity = visible ? 1 : 0; dotEl.style.transform = `translate(${D.x}px,${D.y}px)`; dotEl.classList.toggle('grab', !!ring);
  if (fast > 40) D.a = Math.atan2(D.vy, D.vx);
  for (let i = 0, n = Math.ceil(dt / .008), h = dt / n; i < n; i++) { D.sv += ((to - D.s) * 420 - D.sv * 30) * h; D.s += D.sv * h; }          // soft like jelly: it stretches, and wobbles when it stops
  { const st = clamp(D.s, -.35, .6), an = D.a; $('ball').style.transform = `rotate(${an}rad) scale(${1 + st},${1 - st * .7}) rotate(${-an}rad)`; }
  pile.step(dt); const showAir = playing && (under || me.air < .999); $('air').classList.toggle('on', showAir); if (!mouse.touch) { $('dotair').style.opacity = showAir ? 1 : 0; $('ring').style.strokeDashoffset = (100 - me.air * 100).toFixed(1); } document.body.classList.toggle('low', me.air < .36); lens.set(showAir, dt, under); shine.step(dt);
  if (ac && humGain) {
    const t = ac.currentTime, reef = step(700, 150, reefNear()); lapGain.gain.setTargetAtTime(.55 * (1 - step(.05, .8, me.d)) ** 1.5, t, .15); crackGain.gain.setTargetAtTime(me.d * lerp(.14, .42, reef), t, .25); humGain.gain.setTargetAtTime(me.d * .10, t, .3);
    farBite -= dt * me.d; if (farBite < 0) { farBite = lerp(5, 1.8, reef) * (.5 + Math.random()); crunch((Math.random() - .5) * 700, lerp(900, 420, reef) * (.8 + Math.random() * .5)); }      // others eat farther away, where you do not see them
  }
}

const THIN = { branch: .46, finger: .80, fan: .32 };      // finds that are thin everywhere: how much of their edge the sand covers
// Each frame draws one complete, real picture: the sand from its painted maps, then nothing is ever moved or mended from an old picture.
let frameNo = 0, lit_ = false, resting = false, before_ = null, rocks_ = 0, frames_ = 0;
const camera = () => ({ x: me.x, y: me.y, d: me.d, deep: me.deep, c: view.c, s: view.s, time, sw: [swell.x, swell.y, swell.me] }), lookFrom = o => { time = o.time; [swell.x, swell.y, swell.me] = o.sw; me.x = o.x; me.y = o.y; me.d = o.d; me.deep = o.deep; view.c = o.c; view.s = o.s; };
// What lies near you, in the same order. The list is made again only when you have moved a part of the screen, so the game does not look at the full sea for each picture
const nearBy = () => { let from = null, x = 0, y = 0, reach = 0, out = []; return (list, R) => { if (list !== from || R > reach || Math.hypot(near(me.x, x), near(me.y, y)) > 150) { from = list; x = me.x; y = me.y; reach = R * 1.15; out = list.filter(p => Math.hypot(near(p.x, x), near(p.y, y)) < reach + (p.r + 120) * 1.42 + 170); } return out; }; }, nearCorals = nearBy(), nearFlats = nearBy();
function render() {
  // The picture must hold a little more than the screen, because a deep place at the edge is pulled in
  let more = 1; for (let i = 0; i < 24; i++) { const e = i % 6 / 3 - 1, s = i / 6 | 0, [a, b] = toSea(cw / 2 * (1 + (s < 2 ? e : s * 2 - 5)), ch / 2 * (1 + (s < 2 ? s * 2 - 1 : -e))), [x, y] = toScreen(a - me.x, b - me.y); more = Math.max(more, Math.abs(x) * 2 * zoom() / cw, Math.abs(y) * 2 * zoom() / ch); } more = more > 1.001 ? more * 1.012 : 1;
  let z = zoom(), d; const now_ = camera(), S = 256 / 98 / 2;
  before_ = { d: me.d, x: me.x, y: me.y, c: view.c, s: view.s, z, was: before_ && { d: before_.d, x: before_.x, y: before_.y, c: before_.c, s: before_.s, z: before_.z } };      // for the motion blur
  let vw = cw / z * more, vh = ch / z * more; const depth_ = () => { d = me.d * me.d * (3 - 2 * me.d); };
  { const l = Math.log(z); fadeNow += Math.min(.5, Math.abs(l - fadeZ) / .30 + clamp(time - fadeT, 0, .2) / .9); fadeZ = l; fadeT = time; }      // the change between two models goes on with the distance to the bottom. When you stop in the middle, it comes to its end slowly
  depth_();
  // 1. The corals from the direction of the sun, for the shadows
  const need = Math.ceil((Math.hypot(vw, vh) + 260) / 160) * 160, sd = now_.d < (frame.d || 0) - .002 ? Math.ceil(need * 1.35 / 160) * 160 : need,      // on the way up the view grows, so the next shadow picture is larger. Then it does not have to be made at once
    st = sd / SM, shown = nearCorals(corals3, Math.hypot(vw, vh) / 2).filter(p => { p.sx = near(p.x, me.x); p.sy = near(p.y, me.y); const g = p.r + 120; return Math.abs(p.sx * view.c + p.sy * view.s) < vw / 2 + g && Math.abs(p.sy * view.c - p.sx * view.s) < vh / 2 + g; });
  // There are two shadow pictures: one is in use (sun3), and the next one (sun4) is made in 8 parts, one in each picture of the game. So no picture has more work than the others.
  // A shadow picture is made for one place, so 'sfix' moves it to the place where you are now. It moves only in whole pixels of its own, so the edge of a shadow never jumps when you swim or turn.
  const plan = o => Object.assign(o, { x: Math.round(me.x / st) * st, y: Math.round(me.y / st) * st, c: 1, s: 0, sv: [sd, sd], sc: [SUN[0] * .8, SUN[1] * .8], part: 0 });
  const fixOf = o => { const x = near(me.x, o.x), y = near(me.y, o.y); return [view.c * o.c + view.s * o.s, view.s * o.c - view.c * o.s, x * o.c + y * o.s, y * o.c - x * o.s]; };
  const light = u => { const o = sun3.sv ? sun3 : sun4, b = sunMix < 1 && sun5.sv ? sun5 : o; gl.uniform1i(u.SM, 13); gl.uniform2f(u.sview, ...o.sv); gl.uniform2f(u.scast, ...o.sc); gl.uniform4f(u.sfix, ...fixOf(o)); gl.uniform4f(u.sfixB, ...fixOf(b)); gl.uniform4f(u.smB, ...b.sv, ...b.sc); gl.uniform3f(u.smix, o.layer, b.layer, b === o ? 1 : sunMix); };
  // Corals of the same model are drawn together. fill: writes the numbers of all of them in a buffer, in buffer 'from', and gives the groups. o: the place that they are seen from
  // LEAF: how many leaves of a light model are drawn: the same number at each depth, so a bed never gets thin or full while you dive
  const LEAF = m => m.each === 15 ? Math.round(m.n / 15 * .55) * 15 : m.n;
  // While the flat pictures fade in, the full models fade out on the other pixels (melt). Before, they stayed until the end and then went away at once
  const goneNow = window.FLAT !== 0 && flat_.ready() ? step(.02, .14, me.d) : 1, flatOf = g => LAYER[g[0].n] !== 11 && !(g[0].bend > 3) && !g.some(p => p.stand);
  const fill = (from, list, o, cast) => {
    const groups = new Map(), goal = me.d > .015 ? Math.min(1, Math.pow(2.35, me.d - 1)) : 1, dot = cast ? 3.6 * st : (PHONE ? 4.8 : 2.5) * vw * goal / RW, big = RW / vw / goal; let left = me.d > .015 ? 40 : 14;      // goal: in a dive each coral gets the model for the bottom at once, while it still looks small. left: how many may change in one picture
    if (!cast && me.d > .015 && me.d < .9) list = list.slice().sort((a, b) => Math.hypot(a.sx, a.sy) - Math.hypot(b.sx, b.sy));
    // dot: a cell of a simpler model can be this wide in the sea. Then you do not see the difference
    // In a dive each coral has two models: the one for the surface and the one for the bottom. Both are drawn, each on its own part of the pixels, and only the depth says how many pixels each one gets (part_). So nothing changes at one moment. Each coral starts at its own depth (p.wait)
    const inDive = !cast && me.d > .015 && me.d < .985; if (!cast) { if (inDive && !dive_.on) { dive_.no++; dive_.top = me.d < .5; } dive_.on = inDive; } const up_ = Math.pow(2.35, me.d), bigs = [RW / vw / up_, RW / vw / up_ * 2.35], pick = (p, dot, was) => { const l = p.m.lods, wide = LAYER[p.n] === 12 || LAYER[p.n] === 13 ? 1.2 : p.n === 'whip' ? .45 : p.n === 'tuft' || p.n === 'grass' ? .6 : 1; let k = l.length - 1; while (k && l[k].cell * p.m.m * p.s > dot * wide * (k === was ? 1.12 : 1)) k--; return k; };
    const asPic = !cast && window.PICS !== 0 && pics_.ready(); for (const p of list) { if (cast && (p.h < 7 || p.mat)) continue; if (p.mat && !asPic) continue; const plant = asPic && window.PLANTS !== 0 && PLANT.has(p.n) && !p.mat, leaf = asPic && !plant && shapes[p.mat ? 'mat_' : p.n + '_']; if (leaf) { const m = p.leaf ||= leaf[(p.mi * 7 + (Math.abs(p.x * 3.1 + p.y * 1.7) | 0)) % leaf.length], far = p.mat || me.d < .3, key = far ? m.far_ ||= {} : m, g = groups.get(key); p.from = null; p.lod = undefined; if (g) { g.push(p); g.ages.push(0); } else { const n = [p]; n.ages = [0]; n.leaf = m; n.far = far; groups.set(key, n); } continue; }
      if (asPic && (plant || p.n === 'fan' || window.CPICS === 1 && pics_.all[p.n]?.[p.mi])) { const key = p.pic_ ||= pics_.of(p), g = groups.get(key); p.from = null; p.lod = undefined; if (g) { g.push(p); g.ages.push(0); } else { const n = [p]; n.ages = [0]; n.pic = key; groups.set(key, n); } continue; } const l = p.m.lods, wide = LAYER[p.n] === 12 || LAYER[p.n] === 13 ? 1.2 : p.n === 'whip' ? .45 : p.n === 'tuft' || p.n === 'grass' ? .6 : 1; let k = l.length - 1; while (k && l[k].cell * p.m.m * p.s > dot * wide * (k === p.lod ? 1.12 : 1)) k--;
      if (!cast && !inDive && p.shown_ === frameNo) k = Math.min(p.lod, l.length - 1);      // it is in both halves of this picture: the same model
      else if (!cast && !inDive) { const far = p.r * big < (p.far ? 46 : 41) && LAYER[p.n] !== 12 && LAYER[p.n] !== 13, seen_ = p.shown_ > frameNo - 4; if (seen_ && p.lod !== undefined && (k !== p.lod || far !== p.far)) { if (left > 0 && p.from == null) { left--; if (pFade[1]) { p.from = p.lod; p.fromFar = p.far; p.since = fadeNow; } p.lod = k; p.far = far; } else k = Math.min(p.lod, l.length - 1); } else { p.lod = k; p.far = far; p.from = null; } p.shown_ = frameNo; } const put = (k, far, age, big_ = big) => { if (far && !cast) k = Math.max(k, l.length - (p.r * big_ < 15 ? 1 : 2)); const o = l[k], key = age ? (far ? o.farFade ||= { ...o } : o.fade ||= { ...o }) : far && !cast ? o.far ||= { ...o } : o, g = groups.get(key); if (g) { g.push(p); g.ages.push(age); } else { const n = [p]; n.ages = [age]; n.far = far; n.fade = age > 0; groups.set(key, n); } };      // wide: thin stems need more points than round corals. age: see FADE in shaders.js
      if (inDive) { const plain = LAYER[p.n] !== 12 && LAYER[p.n] !== 13; if (p.dive !== dive_.no) { const seen_ = p.shown_ > frameNo - 4 && p.lod !== undefined; p.dive = dive_.no; p.wait = Math.abs(p.x * 12.9898 + p.y * 78.233) % 1 * .62 + .08; p.ends = bigs.map((b, i) => seen_ && (i === 0) === dive_.top ? [Math.min(p.lod, l.length - 1), p.far] : [pick(p, (PHONE ? 4.8 : 2.5) / b), plain && p.r * b < (i ? 29 : 43)]); p.from = null; }
        const w = step(p.wait, p.wait + .18, me.d), [A, B] = p.ends; [p.lod, p.far] = w < .5 ? A : B; p.shown_ = frameNo; if (w <= .002 || A[0] === B[0] && A[1] === B[1] && !A[1]) put(...A, 0, bigs[0]); else if (w >= .998) put(...B, 0, bigs[1]); else if (!(pFade[0] && pFade[1])) put(...(w < .5 ? A : B), 0, bigs[w < .5 ? 0 : 1]); else { put(...A, 1 + w, bigs[0]); put(...B, w, bigs[1]); } continue; }
      const f = cast || p.from == null ? 1 : fadeNow - p.since; if (f >= 1) { if (!cast) p.from = null; put(k, p.far, 0); } else { put(p.from, p.fromFar, 1.001 + f); if (f > 0) put(k, p.far, Math.max(.001, f)); } }   // under: corals below an overhang need a test for each pixel, as the nets do
    let n = 0; const out = []; for (const [lod, g] of groups) { const m = g.leaf || (g.pic ? { ...g.pic.m, h: g.pic.hs } : g[0].m), L = LAYER[g[0].n + (g.leaf ? '_' : '')] ?? LAYER[g[0].n], net = L === 12 || L === 13; if (n + g.length > ROWN) break; out.push({ m, flat: flatOf(g), lod: g.leaf ? { first: m.first, n: LEAF(m) } : lod, pic: g.pic, fade: g.fade, far: !cast && g.far, melt: !cast && goneNow < 1 && pFade[1] && !!g.far && !net && !g.fade && !!m.cell && flatOf(g), near_: !g.leaf && (net || g.some(p => p.r * RW / vw > 46)), net, first: n, n: g.length });
      for (const [j_, p] of g.entries()) { const age = g.ages[j_], k = n++ * 28, sw = p.bend ? swellAt(p.x, p.y) * p.bend : 0, d = rows; d[k] = cast ? near(p.x, o.x) : p.sx; d[k + 1] = cast ? near(p.y, o.y) : p.sy; d[k + 2] = p.b; d[k + 3] = p.s; d[k + 4] = swell.x * sw; d[k + 5] = swell.y * sw; d[k + 6] = calm ? p.ph : (time * .8 + p.ph) % (TAU * 100); d[k + 7] = p.bend * .16; if (g.leaf) { const f = (m.h / p.m.h) ** 2; d[k + 4] *= f; d[k + 5] *= f; d[k + 7] *= f; }
        d[k + 8] = Math.cos(p.rot); d[k + 9] = Math.sin(p.rot); d[k + 10] = p.flip; d[k + 11] = p.s / CMS * 1.2; d[k + 12] = m.m; d[k + 13] = m.h; d[k + 14] = p.tall; d[k + 15] = p.old; d[k + 16] = Math.sin(p.stand); d[k + 17] = Math.cos(p.stand); d[k + 18] = p.stand ? -.42 * m.r : 0; d[k + 19] = L;
        d[k + 20] = p.tint[0]; d[k + 21] = p.tint[1]; d[k + 22] = p.tint[2]; d[k + 23] = TILE_CM[L]; d[k + 24] = p.tip[0]; d[k + 25] = p.tip[1]; d[k + 26] = p.tip[2]; d[k + 27] = age ? (net ? 10 : 20) + age : out[out.length - 1].melt ? 20 + Math.max(.001, goneNow) : net ? 1 : 0; } }
    if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, cBuf[from]); gl.bufferData(gl.ARRAY_BUFFER, rows, gl.DYNAMIC_DRAW, 0, n * 28); } return out; };
  const kindOf = g => g.pic ? 'pic' : g.net ? 'net' : g.melt ? 'melt' : g.fade ? g.far ? 'farfade' : 'fade' : g.far ? 'far' : 'plain';
  const flatNow = window.FLAT !== 0 && flat_.ready() && me.d < .16, flats_ = g => flatNow && g.far && !g.net && !g.fade && g.m.cell && g.flat;
  const drawSome = (o, kind, groups) => { const pr = { net: pNet, far: pFar, plain: pCoral, fade: pFade[0], farfade: pFade[1], melt: pFade[1] }[kind], cast = o ? 1 : 0; if (!pr) return; const u = pr.u; let on = false;
    for (const g of groups) { if (kindOf(g) !== kind) continue; if (!o && me.d < .02 && flats_(g)) continue; if (!on) { on = true; gl.useProgram(pr.p); light(u); if (o) { gl.uniform2f(u.sview, ...o.sv); gl.uniform2f(u.scast, ...o.sc); } gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, cast ? 1 : view.c, cast ? 0 : view.s); gl.uniform1f(u.eye, eye()); gl.uniform1f(u.sunview, cast); gl.uniform1i(u.SKIN, 14); gl.uniform1i(u.BUMP, 15); gl.uniform3f(u.toSun, ...SUNDIR); gl.uniform2f(u.spot, me.x, me.y); }
      const few = cast || PHONE || g.lod.cell || !g.near_; gl.bindVertexArray(g.m.va); gl.bindBuffer(gl.ARRAY_BUFFER, cBuf[cast]); for (let i = 0; i < 7; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 112, g.first * 112 + i * 16); gl.drawElementsInstanced(gl.TRIANGLES, few ? g.lod.n : g.m.n, gl.UNSIGNED_SHORT, few ? g.lod.first : g.m.first, g.n); } gl.bindVertexArray(null); };
  const drawPics = groups => { for (const pass of [0, 3, 1, 2]) { const type = [0, 1, 1, 2][pass], pr = [pics_.p, pics_.p25, pics_.pHigh, pics_.pPlant][pass], u = pr?.u; let on = false; for (const g of groups) { if (!g.pic || g.pic.type !== type) continue; if (!on) { on = true; if (pass === 2) { gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(false, false, false, true); } gl.useProgram(pr.p); light(u); gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.eye, eye()); gl.uniform1i(u.SKIN, 14);  gl.uniform3f(u.toSun, ...SUNDIR); const bend_ = step(.0, .15, me.d); drawPics.flat = bend_ < .001; drawPics.bend = bend_; gl.bindVertexArray(pics_.va); gl.bindBuffer(gl.ARRAY_BUFFER, cBuf[0]); }
      g.pic.units.forEach((unit, i) => { if (pics_.bound[unit] !== g.pic.set[i]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, pics_.bound[unit] = g.pic.set[i]); } }); gl.uniform1i(u.BUMP, 15); gl.uniform1f(u.low, g.pic.low); gl.uniform1f(u.rough, g.pic.rough); gl.uniform1f(u.netk, g.pic.netk); gl.uniform3f(u.lay_, g.pic.low, g.pic.h, g.pic.wide); gl.uniform3f(u.st_, Math.sin(.67), Math.cos(.67), -.42 * g.pic.m.r); gl.uniform1i(u.PICS, g.pic.units[0]); gl.uniform1i(u.PICK, g.pic.units[1]); if (g.pic.units.length > 2) gl.uniform1i(u.MASK, g.pic.units[2]); gl.uniform1f(u.pts, g.pic.S); gl.uniform3f(u.many, g.pic.V, 1, drawPics.bend); gl.uniform4f(u.pic, g.pic.first, g.pic.wide, g.pic.h, Math.log2(g.pic.S) - (g.pic.units.length > 2 ? 4.3 : 3.3)); for (let i = 0; i < 7; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 112, g.first * 112 + i * 16); gl.drawElementsInstanced(gl.TRIANGLES, drawPics.flat ? 6 : g.pic.n, gl.UNSIGNED_SHORT, (drawPics.flat ? g.pic.quad : g.pic.at) * 2, g.n); } if (on) gl.bindVertexArray(null); if (on && pass === 2) { gl.colorMask(true, true, true, false); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); } } };
  const drawFlat = groups => { if (!groups.length) return; const u = flat_.p.u; gl.useProgram(flat_.p.p); light(u); gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.eye, eye()); gl.uniform1i(u.SKIN, 14); gl.uniform1i(u.ATLAS, 18); gl.uniform3f(u.toSun, ...SUNDIR); gl.uniform2f(u.spot, me.x, me.y); gl.uniform1f(u.gone, step(.02, .14, me.d)); gl.bindVertexArray(flat_.va); gl.bindBuffer(gl.ARRAY_BUFFER, cBuf[0]);
    for (const g of groups) { gl.uniform4f(u.cell, g.m.cell[0], g.m.cell[1], 1 / flat_.n, g.m.r * 1.04); for (let i = 0; i < 7; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 112, g.first * 112 + i * 16); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, g.n); } gl.bindVertexArray(null); };
  // o: seen from the sun, for the shadow picture
  const drawRock = (o, part) => { const pr = part === undefined ? pRock : pRockFade, u = pr.u, cast = o ? 1 : 0, far = o || (part !== undefined ? part > 1 : pRockFade ? rockIn < .5 : me.d < .3) ? 16 : 0, c = o || me, reach = cast ? sd * .71 + 60 : 0; gl.useProgram(pr.p); light(u); if (part !== undefined) { gl.uniform1f(u.part_, part); gl.uniform2f(u.spot, me.x, me.y); } if (o) { gl.uniform2f(u.sview, ...o.sv); gl.uniform2f(u.scast, ...o.sc); } gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, cast ? 1 : view.c, cast ? 0 : view.s); gl.uniform1f(u.eye, eye()); gl.uniform1f(u.sunview, cast); gl.uniform1f(u.morph, far || pRockFade ? 0 : 1 - step(.3, .85, me.d)); gl.uniform1i(u.RA, 30); gl.uniform1i(u.RB, 31); gl.uniform1i(u.READY, 7); gl.uniform2f(u.near_, step(.2, .85, me.d), window.ROCKMAP === 0 ? 0 : window.WALLS === 0 ? 1 : 2); gl.uniform1i(u.CRAG, 23); gl.uniform1i(u.SKIN, 14); gl.uniform1i(u.BUMP, 15); gl.uniform1i(u.ROCKS, 12); gl.uniform3f(u.toSun, ...SUNDIR); gl.uniform3fv(u.pale, PALE);
    slots.forEach((s, k) => { if (!s || !s.stone) return; const x = near((k % ACROSS + .5) * SIZE, c.x) - SIZE / 2, y = near(((k / ACROSS | 0) + .5) * SIZE, c.y) - SIZE / 2, B = SIZE / 4; let from = -1, n = 0, on = false; const go = () => { if (!n) return; if (!on) { on = true; gl.bindVertexArray(s.stone.va); gl.uniform2f(u.at, Math.round(x * 1024) / 1024, Math.round(y * 1024) / 1024); /* so two pieces of the reef meet exactly */ gl.uniform2f(u.sea, k % ACROSS * SIZE, (k / ACROSS | 0) * SIZE); gl.uniform2f(u.org, k % 2 * SIZE, (k / ACROSS & 1) * SIZE); } gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, from * 4); n = 0; };
      for (let i = 0; i < 16; i++) { const a = x + (i % 4 + .5) * B, b = y + ((i >> 2) + .5) * B, g = cast ? 0 : B / 2 * (Math.abs(view.c) + Math.abs(view.s)) + 8, see = cast ? Math.abs(a) < reach && Math.abs(b) < reach : Math.abs(a * view.c + b * view.s) < vw / 2 + g && Math.abs(b * view.c - a * view.s) < vh / 2 + g; if (see) { if (!n) from = s.stone.ranges[(i + far) * 2]; n += s.stone.ranges[(i + far) * 2 + 1]; if (!cast) rocks_++; } else go(); } go(); }); gl.bindVertexArray(null); };
  keepFloor(vw, vh); paintGround(vw, vh); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  const dawn = !sun3.sv || (Math.hypot(near(me.x, sun3.x), near(me.y, sun3.y)) > 118 || need > sun3.sv[0]), PARTS = 8;      // dawn: the picture in use does not fit any more, so make a new one at once
  { const b = sun5; sunMix = b.sv && Math.hypot(near(me.x, b.x), near(me.y, b.y)) < 150 && need <= b.sv[0] ? clamp((time - sunFrom) / sunTook) : 1; }
  if (dawn || !sun4.groups) { plan(sun4); const t = time; sun4.t0 = t; if (!calm) time += sunTook * 2; sun4.groups = fill(1, shown, sun4, true); time = t; }      // the new picture shows the corals as they will be when only this picture is in use
  { const all = sun4.groups.reduce((a, g) => a + g.n * g.lod.n, 0), a = sun4.part, b = dawn ? PARTS : a + 1, mine = []; let t = 0; for (const g of sun4.groups) { const k = Math.min(PARTS - 1, t / all * PARTS | 0); if (k >= a && k < b) mine.push(g); t += g.n * g.lod.n; }
    gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.bindFramebuffer(gl.FRAMEBUFFER, sun4.fbo); gl.viewport(0, 0, SM, SM); if (!a) { gl.clear(gl.DEPTH_BUFFER_BIT); drawRock(sun4); } drawSome(sun4, 'plain', mine); drawSome(sun4, 'net', mine); sun4.part = b;
    if (b === PARTS) { [sun3, sun4, sun5] = [sun4, sun5, sun3]; sun4.groups = null; sunFrom = time; if (dawn) { sun5.sv = null; sunMix = 1; } else { sunTook += (clamp(time - sun3.t0, .03, .8) - sunTook) * .5; sunMix = 0; } } gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY, sunTex); }
  const swayOf = p => p.n === 'starfish' ? 0 : p.held ? 4 : p.n === 'dead' ? 15 : p.n === 'weed' ? 7 * p.w : p.n === 'loose' ? 4 : p.n === 'rubble' ? .4 : p.n === 'scrap' ? 6 : p.r * .11;      // how far the swell moves a thing that lies on the sand
  let low_ = 0; const flush = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (!count) return; send();
    let runs = []; for (let i = 0; i < count; i++) { const k = only[buf[i * F + 13]] || pSpr, e = runs[runs.length - 1]; if (e && e.k === k) e.n++; else runs.push({ k, first: i, n: 1 }); } if (runs.length > 24) runs = [{ k: pSpr, first: 0, n: count }];      // things of one kind that lie together
    const from = i => { for (let j = 0; j < 5; j++) gl.vertexAttribPointer(j, 4, gl.FLOAT, false, F * 4, (i * F + j * 4) * 4); };
    for (const q of runs) { gl.useProgram(q.k.p); u = q.k.u; gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.eye, eye()); gl.uniform1i(u.A, 1); gl.uniform1i(u.B, 2); gl.uniform1i(u.R, 4); gl.uniform1i(u.FC, 9); gl.uniform1i(u.FN, 10); gl.uniform1i(u.FP, 11); gl.uniform1f(u.below, low_); gl.uniform1f(u.hdr, glow); gl.uniform3f(u.toSun, ...SUNDIR); gl.uniform1f(u.time, calm ? 0 : time); gl.uniform3fv(u.pale, PALE);
      if (q.first) from(q.first); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q.n); } if (runs.length > 1) from(0); count = 0; };
  const see = (o, r) => { o.sx = near(o.x, me.x); o.sy = near(o.y, me.y); return Math.abs(o.sx * view.c + o.sy * view.s) < vw / 2 + r && Math.abs(o.sy * view.c - o.sx * view.s) < vh / 2 + r; };
  const shadow = (x, y, w, h, cell, a, rot, k, p, t, lift, soft, dust = 0) => quad(x + SUN[0] * lift, y + SUN[1] * lift, w, h, cell, -soft, 0, dust, a, rot, k, p, t);
  // One fish: it leans when it turns, and you see more of its side when it is not straight below you.
  const drawFish = (f, n, z, roll, bend, wave, flap, sh) => { const c = FISH[n], late = 2 + (f.tail || 0) + (f.dull ? 4 : 0), hw = f.L * .54, hh = f.L * .34 * (f.slim || 1), nx = -Math.sin(f.a), ny = Math.cos(f.a), k = lift(z), lean = clamp(roll + Math.atan((f.sx * nx + f.sy * ny) / Math.max(60, eye() - z)) * .38, -.5, .5), ground = sh ? rockAt(f.x + SUN[0] * z * .7, f.y + SUN[1] * z * .7) : 0, o = Math.max(0, z - ground) * .8, kg = lift(ground);   // over a reef the shadow falls on the rock, so it is nearer
    if (sh) { tallness(0, ground ? ground + 9 : 1, bend); extra = Math.min(.55, .13 + (.8 + Math.max(0, z - ground) * .13) / f.L); quad((f.sx + SUN[0] * o) * kg, (f.sy + SUN[1] * o) * kg, hw, hh, c, -late, roll, c[4], sh, f.a, 9, f.ph, wave); } else { tallness(f.L, z, bend); extra = clamp(flap, .02, .9) + Math.round((f.brake || 0) * 60) + 64 * Math.round((f.sharp || 0) * 15); quad(f.sx * k, f.sy * k, hw * k, hh * k, c, late, lean, c[4], 1, f.a, 9, f.ph, wave); } extra = 0; };
  // What swims. The shadows belong to the picture of the bottom. The animals themselves are drawn new in each picture of the game, in a picture of their own (fishTex), so they move as smoothly as you do. The water puts them in, and hides what is below a branch
  const drawFishes = sh => {
    const all = list => { for (const f of list.filter(f => see(f, f.L * .6 + 40) && surge(f, 10)).sort((a, b) => a.z - b.z)) if (!sh) drawFish(f, f.n, f.z, f.roll, f.bend, f.wave, f.flap); else if (!f.under || !rockAt(f.x, f.y)) drawFish(f, f.n, f.z, f.roll, f.bend, f.wave, f.flap, .36); };
    const barracuda = () => { if (!(see(cuda, 260) && surge(cuda, 6))) return; const z = Math.min(cuda.z, eye() * .5); drawFish(cuda, 'barracuda', z, cuda.roll, clamp(cuda.turn * .3, -.5, .5), cuda.wave, .2, sh ? .38 - .16 * step(60, 200, z) : 0); };
    if (!sh) for (const f of fishes.lobs) if (see(f, f.L * 2)) { const k = lift(f.z), q = f.L * 1.25 * k, at = (.5 - f.in_) * f.L; tallness(0, f.z, 2); extra = f.fear; const c = Math.cos(f.a), s = Math.sin(f.a), x = f.sx + c * at, y = f.sy + s * at, e = 2.1 / eye(), vx = x * e, vy = y * e; quad(x * k, y * k, q, q, C.ray[0], 1 + clamp(vx * c + vy * s, -.95, .95), 0, 1 + clamp(vy * c - vx * s, -.95, .95), f.left === undefined ? 1 : clamp(f.left / .4, 0, 1), f.a, 11, f.ph, f.look); extra = 0; }      // red and blue: from which side you see it, so its parts move against each other
    all(fishes.low);
    for (const s of swimmers) if (s.n === 'ray' && see(s, 140) && surge(s, 5)) { const r = s.r * 1.12; if (sh) { tallness(0, 1, 8); extra = Math.min(.20, s.z * .16 / s.r); shadow(s.sx, s.sy, r, r, C.ray[0], .5, s.a, 4, s.ph, 0, s.z * .8, 3); extra = 0; } else { tallness(0, s.z, 8); const k = lift(s.z); quad(s.sx * k, s.sy * k, r * k, r * k, C.ray[0], 1, 1, 1, 1, s.a, 4, s.ph, 0); } }
    all(fishes.high.filter(f => f.z < 84)); if (cuda.z < 84) barracuda();
    for (const s of swimmers) if (s.n === 'turtle' && see(s, 260) && surge(s, 8)) { const r = s.r * 1.30, k = lift(s.z); if (sh) { tallness(0, 1, 8); extra = Math.min(.20, s.z * .16 / s.r); shadow(s.sx, s.sy, r, r, C.ray[0], .5, s.a, 8, s.ph, s.r % 1, s.z * .8, 3); extra = 0; } else { tallness(0, s.z, 8); quad(s.sx * k, s.sy * k, r * k, r * k, C.ray[0], 1, 1, 1, 1, s.a, 8, s.ph, .37 + (s.r % 1)); } }
    if (eagle.on && see(eagle, 310) && surge(eagle, 7)) { const s = eagle, z = Math.min(s.z, eye() * .5), k = lift(z), q = s.r * 2, x = s.sx - Math.cos(s.a) * s.r * 1.35, y = s.sy - Math.sin(s.a) * s.r * 1.35; if (sh) { tallness(0, 1, 8); extra = Math.min(.20, z * .16 / s.r); shadow(x, y, q, q, C.ray[0], .5, s.a, 10, s.ph, 0, z * .8, 3); extra = 0; } else { tallness(0, z, 8); quad(x * k, y * k, q * k, q * k, C.ray[0], 1, 1, 1, 1, s.a, 10, s.ph, 0); } }
    all(fishes.high.filter(f => f.z >= 84)); if (cuda.z >= 84) barracuda();      // above the turtles
  };
  let u, left = 0; const inView = p => { const g = p.r * 1.2 + p.bend * 1.4 + 8; return Math.abs(p.sx * view.c + p.sy * view.s) < vw / 2 + g && Math.abs(p.sy * view.c - p.sx * view.s) < vh / 2 + g; };      // a high thing at the edge leans out of the picture, so its foot decides
  frameNo++; rocks_ = 0;
  // 2. The complete bottom in one go: the solid corals and the rock, the sand only where nothing covers it, the small things on it, and last the nets. They have holes, and after them a phone cannot skip hidden pixels any more
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo); gl.viewport(0, 0, RW, RH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); const seen = fill(0, shown.filter(inView), me, false);
  drawSome(null, 'plain', seen); drawSome(null, 'far', seen); drawFlat(seen.filter(flats_)); drawSome(null, 'melt', seen); rockIn = step(.18, .74, me.d); if (pRockFade && rockIn > 0 && rockIn < 1) { drawRock(null, rockIn); drawRock(null, 1 + rockIn); } else drawRock(null);
  drawSome(null, 'fade', seen); drawSome(null, 'farfade', seen);
  gl.depthMask(false); gl.bindVertexArray(empty); gl.useProgram(pFloor.p); u = pFloor.u; gl.uniform1i(u.GA, 25); gl.uniform1i(u.GB, 26); gl.uniform1i(u.READY, 7); gl.uniform2f(u.cam, me.x, me.y); gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.W, W); gl.uniform1f(u.eye, eye()); gl.uniform1f(u.deep, step(.2, .85, me.d)); light(u); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.colorMask(true, true, true, false);      // from here on the height of the bottom stays as it is
  count = 0;
  const drawFinds = opened => { for (const f of finds) {
    if (f.fall || f.up > .04 !== opened || !see(f, 80)) continue; const kk = lift(f.h), up = f.up, out = THIN[f.kind] ? up * 1.02 - .32 : up;      // out: how far it is out of the sand; one end of a thin coral stays deeper
    f.sx *= kk; f.sy *= kk; tallness(0, f.h, 2); const s = f.r * S * (1 + up * .06), wig = (1 - up) * up * .35;   // it turns a little as it comes out, then lies still
    if (!THIN[f.kind]) quad(f.sx + 1.5, f.sy + 2, f.r * 1.22, f.r * 1.22, NOCELL, .32, .25, .2, .08 + .12 * up, 0, 5, .55, 0);
    shadow(f.sx, f.sy, s, s, f.cell, THIN[f.kind] ? .66 : .36, wig, 1, out, 1, THIN[f.kind] ? 1.5 : 1.1, THIN[f.kind] ? .5 : 1.5, f.dust);      // a thin coral has only the shadow of its own shape
    quad(f.sx, f.sy, s, s, f.cell, f.shell === 3 ? 2 : 1, THIN[f.kind] || 1, f.dust, 1, wig, 1, out, 1);
  } };
  drawFinds(false);
  for (const p of nearFlats(flats, Math.hypot(vw, vh) / 2)) { if (!see(p, p.r + 60)) continue; const old = p.n === 'dead'; if (old && !p.held && !calm) { p.sx += Math.sin(time * .16 + p.ph) * 13; p.sy += Math.cos(time * .13 + p.ph * 2) * 13; } const kb = lift(p.b), sw = swellAt(p.x, p.y) * swayOf(p), rot = old && !p.held && !calm ? p.rot + Math.sin(time * .19 + p.ph * 3) * .5 : p.rot, bx = swell.x * sw, by = swell.y * sw, k = lift(p.b + p.h * 1.25), r = p.r * lerp(1, k, .5); tallness(p.b, p.b + p.h, 2);
    shadow(p.sx * kb + bx * .7, p.sy * kb + by * .7, p.r, p.r * p.slim, p.cell, p.quiet ? .20 : p.slim < 1 ? .9 : .5, rot, p.k, p.ph, p.n === 'starfish' && p.sand ? p.w : 0, p.h * .8, 2.4); quad(p.sx * k + bx, p.sy * k + by, r, r * p.slim, p.cell, ...p.c, p.quiet || 1, rot, p.k, p.ph, p.n === 'starfish' && p.sand ? p.w : 0); }
  drawFinds(true);   // an uncovered find is above the seaweed
  low_ = 1; flush(); low_ = 0;   // things on the floor are always below the corals
  gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); drawPics(seen); drawSome(null, 'net', seen); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, true); gl.disable(gl.DEPTH_TEST);
  // Smooth edges; then the large buffer is free, so the phone never has to keep it
  gl.endPass();      // the 4 points of each pixel become one, in sceneTex
  // What moves by itself in the water is new in each picture, at the place where it is now: finds that fall, the animals, the clouds of sand, the floating bits and your own shadow
  count = 0;
  for (const f of finds) if (f.fall && see(f, 400) && surge(f, 12 * (1 - f.fall.t))) {   // dropped finds float down: they swing from side to side and turn slowly
    const q = f.fall, t = q.t, left = 1 - t, high = q.top * left ** 1.25 + f.h, away = left ** 1.6, sw = Math.sin(q.p + t * 13) * 17 * Math.min(1, left * 3), x = f.sx + q.dx * away + Math.cos(q.p) * sw, y = f.sy + q.dy * away + Math.sin(q.p) * sw;
    const rot = q.turn * left, flat = 1 - .32 * Math.min(1, left * 3) * Math.abs(Math.cos(q.p + t * 13)), s = f.r * S * 1.06, k = lift(high); tallness(0, high, 2);
    shadow(x, y, s, s * flat, f.cell, .30 * (1 - left * .6), rot, 0, 0, 1, high, 1.5 + left * 3); quad(x * k, y * k, s * k, s * flat * k, f.cell, 1, 1, 1, 1, rot, 0, 0, 1);
  }
  drawFishes(false); const shoal = count > 0; if (shoal) { gl.bindFramebuffer(gl.FRAMEBUFFER, fishFbo); gl.viewport(0, 0, RW, RH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); low_ = -1; flush(); low_ = 0; }
  // A cloud rises while it gets thinner: it comes nearer to you, spreads, and its shadow moves away from it. loft: the mean height of the clouds
  // The shadows of the animals: small and soft, and also new in each picture
  count = 0; drawFishes(true); const shady = count > 0; if (shady) { gl.bindFramebuffer(gl.FRAMEBUFFER, shadeFbo); gl.viewport(0, 0, QW, QH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); low_ = -1; flush(); low_ = 0; }
  gl.enable(gl.BLEND); count = 0; let up = 0, mass = 0;
  for (const b of silt) b.high = b.t < 0 ? 0 : 6 + eye() * b.top * (1 - (1 - Math.min(1, b.t * 1.25)) ** 2);   // each puff rises to its own height, quickly at first
  silt.sort((a, b) => a.high - b.high);   // the high ones cover the low ones
  for (const b of silt) { if (b.t < 0) continue; b.sx = near(b.x, me.x); b.sy = near(b.y, me.y); surge(b, 12); const r0 = b.r + b.g * (1 - (1 - b.t) ** (b.e || 2.4)) + b.g * .55 * b.t, high = b.high, k = lift(high), al = b.a * Math.min(1, b.t * (b.q || 16)) * (1 - b.t) ** 1.45, r = r0 * k; up += high * al; mass += al; if (Math.abs(b.sx) < vw + r && Math.abs(b.sy) < vh + r) quad(b.sx * k, b.sy * k, r, r, NOCELL, clamp(high / (eye() * .6)), Math.max(0, 1 - b.t * b.T / 1.9) ** 1.4, 1, al, 0, 5, -1, 0); }
  if (mass > 0) loft += (up / mass - loft) * .08; else loft = 20;
  for (const b of bits) { b.sx = near(b.x, me.x); b.sy = near(b.y, me.y); quad(b.sx, b.sy, b.r * (1 + b.t), b.r * (1 + b.t), NOCELL, .1, .6, 1, .42 * (1 - b.t) ** 1.5, 0, 5, -1, 0); }
  if (count) { gl.bindFramebuffer(gl.FRAMEBUFFER, dustFbo); gl.viewport(0, 0, DW, DH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); send(); gl.useProgram(pDust.p); u = pDust.u; gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.eye, eye()); gl.uniform3f(u.toSun, ...SUNDIR); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); }
  const dusty = count > 0; count = 0;
  { lit_ = true;
  gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo); gl.viewport(0, 0, LS, LS); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(gridVao); gl.useProgram(pLight.p); u = pLight.u;
  gl.uniform1f(u.grid, GRID); gl.uniform4fv(waveAt, waves(calm ? time * .25 : time)); gl.drawElements(gl.TRIANGLES, GRID * GRID * 6, gl.UNSIGNED_SHORT, 0);
  gl.disable(gl.BLEND); gl.bindVertexArray(empty); gl.activeTexture(gl.TEXTURE5); gl.generateMipmap(gl.TEXTURE_2D); }
  gl.disable(gl.BLEND); gl.bindVertexArray(empty);
  vw /= more; vh /= more;   // from here on: only the screen
  gl.bindFramebuffer(gl.FRAMEBUFFER, beamFbo); gl.invalidateFramebuffer(gl.FRAMEBUFFER, []); gl.viewport(0, 0, BW, BH); gl.useProgram(pBeam.p); u = pBeam.u; { const q = Math.hypot(vw, vh) * lerp(.05, .62, light_.low) / light_.len; gl.uniform1i(u.many, sunShafts(vw, vh, q)); gl.uniform4fv(u['shafts[0]'], shafts); gl.uniform4fv(u['swing[0]'], swing); gl.uniform1f(u.time, calm ? 0 : time); gl.uniform3f(u.lean, SUN[0] * q, SUN[1] * q, light_.low); } gl.uniform1i(u.R, 4); gl.uniform2f(u.air, air.x, air.y); gl.uniform1i(u.map, 0); gl.uniform4f(u.fall, more, relief(), me.deep, 0); gl.uniform1i(u.L, 5); gl.uniform2f(u.cam, me.x, me.y); gl.uniform2f(u.view, vw, vh); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.W, W); gl.drawArrays(gl.TRIANGLES, 0, 3);
  const cheap = window.WET !== 0, long_ = blurs; for (const step_ of cheap ? [0, 1] : [2]) { const pr = [pWet, pWater2, pWater][step_]; blurs = long_; gl.bindFramebuffer(gl.FRAMEBUFFER, step_ ? null : wetFbo); gl.invalidateFramebuffer(gl.FRAMEBUFFER, []); if (step_) gl.viewport(0, 0, RW, RH); else gl.viewport(0, 0, RW + 1 >> 1, RH + 1 >> 1); gl.useProgram(pr.p); u = pr.u; gl.uniform1i(u.W0, 18); gl.uniform1i(u.W1, 19);
  gl.uniform1i(u.R, 4); gl.uniform2f(u.place, place.x - swell.x * swell.me * 1.2, place.y - swell.y * swell.me * 1.2); gl.uniform4f(u.fall, more, relief(), me.deep, 0); gl.uniform1i(u.map, 0); gl.uniform1i(u.S, 3); gl.uniform1i(u.L, 5);  gl.uniform1i(u.B, 8); gl.uniform1f(u.loft, loft); gl.uniform1f(u.smooth_, step(.05, .30, loft / eye())); gl.uniform1i(u.D, 17); gl.uniform1i(u.F, 27); gl.uniform1i(u.FH, 28); gl.uniform1f(u.shoal, shoal ? 1 : 0); gl.uniform1f(u.silty, dusty ? 1 : 0); gl.uniform1i(u.SH, 29); gl.uniform1f(u.shady, shady ? 1 : 0); { const o = lerp(150, 56, me.d); gl.uniform4f(u.you, o * SUN[0], o * SUN[1], lerp(120, 92, me.d), Math.sin(me.kick) * .05); }; gl.uniform1f(u.blur, .7); { const b = before_, w = b && b.was, on = w ? window.BLUR ?? 1.2 : 0;      // motion blur. 1: as long as the way between two pictures. More: each picture also reaches into the one before and the one after
    const gx = on ? near(me.x, w.x) : 0, gy = on ? near(me.y, w.y) : 0; const mx = (gx * view.c + gy * view.s) / vw * more * on, my = -(gy * view.c - gx * view.s) / vh * more * on, mt = on ? (view.s * w.c - view.c * w.s) * on : 0, mz = on ? (1 - w.z / z) * on : 0;
    const long = Math.hypot(mx * RW, my * RH) + (Math.abs(mt) + Math.abs(mz)) * RH * .3; blurs = blurs ? long > 2.2 : long > 3;      // the length of the blur in points. Slow or still: a sharp picture. Fast: motion blur
    gl.uniform4f(u.mb, mx, my, mt, mz); } gl.uniform1f(u.sharp, blurs ? 0 : Math.max(.011, window.CRISP ?? (PHONE ? .55 : .011) + (1 - resScale) * .6)); gl.uniform1f(u.eye, eye()); gl.uniform2f(u.sun, SUN[0], SUN[1]); gl.uniform2f(u.cam1, me.x, me.y); gl.uniform2f(u.view1, vw * more, vh * more); gl.uniform2f(u.rot1, view.c, view.s); gl.uniform2f(u.cam, me.x, me.y); gl.uniform2f(u.view, vw * more, vh * more); gl.uniform2f(u.rot, view.c, view.s); gl.uniform1f(u.W, W); gl.uniform1f(u.d, d); gl.uniform4f(u.lens, ...lens.at); gl.uniform4f(u.pane, cw, ch, lens.on, lens.low); gl.uniform4fv(u['drops[0]'], lens.list); gl.uniform4f(u.glint_, ...lens.glint, lens.wave, lens.roll); gl.uniform1f(u.hdr, gl.look.hdr); gl.uniform1f(u.time, calm ? time * .25 : time); gl.uniform1f(u.low, clamp(me.low + (calm ? 0 : Math.sin(time * 5.5) * .02 * me.low))); gl.uniform1f(u.still, calm ? 0 : 1); gl.uniform3fv(u.scatter, light_.scatter); gl.uniform3fv(u.deep, light_.deep); gl.uniform4f(u.day, ...light_.tint, light_.low); gl.uniform3fv(u.beamc, light_.beam); gl.uniform3fv(u.shade, light_.shade); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 800); }
  const wet = c => [c[0] * lerp(.70, .88, me.d), c[1] * lerp(.90, .93, me.d), c[2] * lerp(.98, .96, me.d)];      // the water takes some red
  const drift = swellAt(me.x, me.y) * 10 - swell.me;   // grains near you move with the water
  // A bit near you moves faster across the view, is larger and softer than one near the sand. Bits near the sand have a small shadow.
  for (const m of motes) {
    const E = eye(), z = 6 + m.h * 300; if (z > E * .74) continue; const k = E / (E - z), fall = calm ? 0 : time * (1.6 + m.p * .3), cell = W / 5, to = v => ((v % cell) + cell) % cell - cell / 2;   // the water repeats 5 times across the sea
    const x = to(m.x + Math.sin(m.p) * fall * 2 - me.x), y = to(m.y + fall - me.y); if (Math.hypot(x, y) * k > Math.hypot(vw, vh) / 2 + 20) continue;
    const sw = swellAt(me.x + x, me.y + y) * lerp(6, 16, m.h), wob = calm ? 0 : Math.sin(time * .5 + m.p) * 3, px = x + swell.x * sw + wob, py = y + swell.y * sw;
    const r = m.r * lerp(2, 3, m.h), soft = lerp(.55, .05, m.h), turn = m.a + (calm ? 0 : time * m.w), edge = (1 - step(.55, .74, z / E)) * (1 - step(.44, .5, Math.max(Math.abs(x), Math.abs(y)) / cell)), al = lerp(.95, .6, m.h) * (.7 + .3 * Math.sin(time * .7 + m.p)) * lerp(m.p < 2.5 ? .75 : 0, 1, me.d) * edge;
    if (m.p > 5.6) { // a shiny flake: the swell rocks it, and it flashes when it catches the light
      const f = Math.max(0, Math.sin(m.a * 5 + (calm ? 0 : time * (.5 + Math.abs(m.w) * 2)) + swellAt(me.x + x, me.y + y) * 2.6)) ** 5, g = r * k * (.7 + .5 * f), b = (.16 + .84 * f) * lerp(.6, 1, me.d) * edge; const hot = gl.look.hdr ? 1 + f * .3 : 1; if (f > .05) quad(px * k, py * k, g * 3.4, g * 3.4, NOCELL, .85, .97, 1, .30 * f * edge, 0, 5, 0, 0); quad(px * k, py * k, g, g * .6, NOCELL, ...wet([hot, hot, .98 * hot]), b, turn, 5, .3, 0); continue; }
    if (z < 45 && me.d > .5) quad(px + SUN[0] * z * .8, py + SUN[1] * z * .8, r * 1.5, r * 1.5 * Math.max(.4, m.thin), NOCELL, .1, .16, .24, .22 * edge, turn, 5, 0, 0);
    if (m.ball) { // a hard ball: dark, with a rough rim, and lighter on the side of the sun
      const g = r * k, c = wet(m.c), q = Math.min(1, al * 1.15), at = (o, w, h, f, b, e) => quad(px * k - SUN[0] * g * o, py * k - SUN[1] * g * o, g * w, g * h, NOCELL, c[0] * f, c[1] * f, c[2] * f, q * b, turn, 5, e, 0);
      at(0, 1.06, .94, .55, 1, .12); at(0, .92, 1.05, .62, .9, .12); at(.22, .72, .70, 1.3, .7, .6); at(.40, .34, .30, 2.1, .5, .8); continue; }
    quad(px * k, py * k, r * k * (m.thin < 1 ? 2 : 1), r * k * (m.thin < 1 ? 2 * m.thin : 1), NOCELL, ...wet(m.c), al * lerp(.72, .95, me.d), turn, 5, soft, 0);
  }
  // Bubbles are close to you, so the haze of the water does not cover them.
  for (const b of bubbles) { const g = b.r * (1 + b.t * 1.6) / z * 2; const big = b.wob >= 1 ? 1.4 : 1, on = calm ? 0 : 1, w = time * (b.wob >= 1 ? 19 : 25) + b.p * 7, side = (Math.sin(w) + .5 * Math.sin(w * 1.63 + b.p)) * on, far = b.wob >= 1 ? g * .07 : .5 / z + g * .22, sq = (1 + (b.long || 0)) * (1 + .03 * Math.sin(w * 1.27 + 1) * on * (b.wob ? 1 : .5));      // the quick shimmy: it shakes from side to side, and gets wide and narrow
    if (b.t > 0) quad(b.x / z * (1 + b.t * 3) + Math.cos(b.p * 5) * side * far, b.y / z * (1 + b.t * 3) + Math.sin(b.p * 5) * side * far, g * big * sq, g * b.flat * big / sq, NOCELL, Math.min(1, b.t), 1, 1, Math.min(1, b.t * 14) * (1 - step(.78, 1, b.t)) * (1 - me.low * .5), b.a + Math.sin(b.t * 12 + b.p) * .38 + side * .16, 6, b.p, b.wob); }
  if (count) { glow = gl.look.hdr ? 1 + me.d : 0; flush(); glow = 0; } shine.draw(); gl.disable(gl.BLEND); edgeRead(); gl.flush();
}
// The time between two frames, as the sea uses it. The clock of a phone is not even (16, 17, 17 ...), and it often says that a frame is late when the screen still shows it in time. If the sea then makes a double step, you see a stutter.
// So the sea moves with the usual time of a frame (ms, the middle one of the last frames), and a difference (owe) is paid back softly in the next frames
let lateBy = 0;      // how late this picture is (ms). The last movement of the finger can be that much older
const beat = { ms: 16.7, owe: 0, last: [] };
const pace = raw => {
  lateBy = clamp(raw - beat.ms, 0, 250);
  if (raw > 120) { beat.owe = 0; return .05; }
  beat.last.push(raw); if (beat.last.length > 15) beat.last.shift(); const mid = [...beat.last].sort((a, b) => a - b)[beat.last.length >> 1]; beat.ms += (clamp(mid, 7, 50) - beat.ms) * .1;
  beat.owe += raw - beat.ms; const pay = clamp(beat.owe * .12, -beat.ms * .4, beat.ms * .5); beat.owe -= pay; return clamp((beat.ms + pay) / 1000, .001, .05);
};
// Heat: a phone gets hot from the work of each second. So there are never more than 60 pictures a second, and only 30 when you rest for a long time: no finger on the glass, almost no movement
let signal_ = 0, quick_ = 0, touched = 0; for (const e of ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'keydown']) addEventListener(e, () => touched = performance.now(), { passive: true, capture: true });
// What can wait until after the start, one thing at a time, while nothing moves fast: the phone must not do it all behind the loading screen, that needs too much memory at one time
// All of this is ready before the start button comes, so nothing stops the sea after the start. If one of the parts stopped the page the last time, it is left out.
let ready_ = 0;
async function later() {
  const breath = () => new Promise(ok => setTimeout(ok, 30)), part = async (name, f) => { if (START.bad(name)) return; START.at(name); try { await f(); } catch (e) { console.error(e); } await breath(); };
  await part('late programs', () => Promise.all([
    ...[0, 7, 11, 9, 5, 6, 4, 8, 10].map(k => new Promise(ok => progLater(VS_SPR, sprOnly(k), o => { for (const i of k ? [k] : [0, 1, 2, 3]) only[i] = o; later.made?.(k, o.p); ok(); }, pSpr))),
    new Promise(ok => progLater(VS_ROCK, FS_ROCK3.replace('#version 300 es', '#version 300 es\n#define FADE'), o => { pRockFade = o; later.made?.('rock', o.p); ok(); }, pRock)),
    ...['', '#define FAR 1\n'].map((def, i) => new Promise(ok => progLater(VS_CORAL, FS_CORAL.replace('#version 300 es\n', '#version 300 es\n#define FADE 1\n' + def), o => { pFade[i] = o; later.made?.('fade' + i, o.p); ok(); }, i ? pFar : pCoral)))]));
  await part('program forms', () => GPU.warm?.(window.PIPES_));
  if (save.sound) await part('sounds', async () => { for (const k of ['lap', 'crackle']) { early[k] = SOUND[k](RATE); await breath(); } early.crunch = []; for (let i = 0; i < 7; i++) early.crunch.push(SOUND.crunch(RATE)); });
  await part('bag', () => { later.bag = true; NET.warm($('net')); });
  await part('cards', async () => { await Promise.race([GUIDE.load(), new Promise(ok => setTimeout(ok, 4000))]); GUIDE.warm(save.fish || []); });
  ready_ = 2;
}
let begun = false; const begin = async () => { const b = $('go'); if (b.disabled || !b.classList.contains('on')) return; b.disabled = true; b.classList.add('hit'); wake.go(); audio(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await Promise.race([TILT.ask(), new Promise(ok => setTimeout(ok, 2500))]); b.classList.remove('on'); begun = true;      // the phone does not always answer: the game starts then too
  setTimeout(() => b.remove(), 700); };
for (const n of ['go', 'load']) $(n).addEventListener('click', begin);      // a tap at any place on the loading screen starts the game
 addEventListener('keydown', e => { if (!begun && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) begin(); } }, true);
// A guard after the start: when no picture comes for 10 seconds, or the graphics chip does not end its work in 20 seconds, the game starts again. While the game loads, a slow chip can need long, so its work is not timed then. Only seconds in which the page is open and runs are counted
let drawn = 0, bad_ = 0; const guard = () => { let was = -1, still = 0, busy = 0, dead = 0, asked = false; const again = why => { clearInterval(id); if (!GPU.gl && GPU.gone) { setTimeout(() => location.reload(), 4000); return GPU.gone(why); } try { localStorage['sand-dollar-why'] = why; if (Date.now() - (+sessionStorage.again_ || 0) < 60000) return; sessionStorage.again_ = Date.now(); store(); } catch (_) { } location.reload(); };
  const id = setInterval(() => { if (document.hidden) { still = busy = 0; return; } still = drawn === was ? still + 1 : 0; was = drawn; if (still >= 10) return again('no new picture for 10 seconds, ' + (loading ? 'loading ' + loading : 'open'));
    if (GPU.dead?.() && ++dead >= 4) { clearInterval(id); return location.reload(); }      // the chip is gone, and the new start did not come
    if (!GPU.alive || GPU.gl || loading) return; if (asked) { if (++busy >= 20) again('the chip did not answer for 20 seconds'); return; } asked = true; busy = 0; GPU.alive().then(() => { asked = false; }, () => { asked = false; }); }, 1000); };
function frame(now) {
  drawn++;
  const rest_ = PHONE && !loading && now - touched > 25000 && Math.hypot(me.px, me.py) < 14 && Math.abs(me.d - (frame.d || 0)) < .002;
  resting = rest_; quick_ += ((now - signal_ < 12 ? 1 : 0) - quick_) * .05; signal_ = now;      // quick_: the screen gives more than 60 signals a second (0 to 1). Only then the game leaves signals out. At 60 a late signal and the next one can come close together, and both are needed
  if (now - last < (rest_ ? 28 : quick_ > .6 ? 12.5 : 4) && !loading) return requestAnimationFrame(frame);
  if (loading && (loading < 6 || begun)) START.at('picture ' + loading);
  // The sea is ready: the start button comes. Until the tap the game rests, so the phone stays cool. The tap also lets the sound start, and a phone asks about motion only after a tap
  if (loading === 6 && ready_ < 2) { if (!ready_) { ready_ = 1; later(); } last = now; return requestAnimationFrame(frame); }
  if (GPU.dead?.()) return;      // the chip is gone: GPU.onlost starts the page again
  if (loading === 6 && !begun && !GPU.gl && GPU.errors.length) return useOld('errors at the start: ' + GPU.errors[0], 60);      // WebGPU has errors here
  if (loading === 6 && !begun) { if (!$('go').classList.contains('on')) { START.rest?.(); $('go').hidden = false; $('go').offsetWidth; $('go').classList.add('on'); if (window.GO_NOW) begin(); } last = now; return requestAnimationFrame(frame); }
  if (loading && ++loading > 6) { loading = 0; START.at('open'); setTimeout(() => { START.at('end'); START.done(); }, 5000); const l = $('load'); if (l) l.classList.add('off'); setTimeout(() => l && l.remove(), 1300); }   // the sea is ready: the loading screen fades out
  const raw = now - last; last = now; const dt = pace(raw);  if (stale) { stale = false; resize(); } if (!dialogOpen() && performance.now() >= seaFrom) try { update(dt); render(); } catch (e) { if (!GPU.gl) { console.error(e); return GPU.gone(e); } if (bad_++ < 3) setTimeout(() => { throw e; }); if (bad_ > 120) return; }      // WebGL 2: one bad picture does not stop the sea; after many the guard starts again
 
  // Slow device: draw a smaller picture. The time is measured above a reef, where the work is hardest. The size changes only when no reef is on the screen,
  // in the middle of a dive, or when your finds cover it, because you would see the fine texture of the rock jump. The size is kept for the next time.
  const wide = Math.hypot(cw, ch) / zoom() / 2, reefNear = reefs.some(q => Math.hypot(near(q.x, me.x), near(q.y, me.y)) < q.r * 1.7 + wide);
  const dv = me.d - (frame.d || 0); frame.d = me.d;
  if (wish && (!reefNear || dialogOpen() || Math.abs(dv) > .004 && me.d > .2 && me.d < .8)) { resScale = save[SIZE_] = wish; wish = 0; stale = true; slow = frames = lates = bads = goods = 0; store(); }
  else if (rest_) slow = frames = lates = bads = 0; else if (raw < 250 && !settled && !wish && reefNear && !dialogOpen()) { slow += raw; if (raw > 22) lates++; if (++frames === 90) { const avg = slow / 90, share = lates / 90; slow = frames = lates = 0;      // share: how many pictures came late. You feel some late ones in each second, also when the average is good
    if (avg > 18.4 || share > .06) { bads++; goods = 0; } else { bads = 0; goods = share < .03 ? goods + 1 : 0; }
    // Too slow for some seconds: a smaller picture. Much too slow: a larger step. before: where it began, to see if a smaller picture helps at all
    if (bads > 2) { bads = 0; const helps = before && (share < before.share * .8 || avg < before.avg * .94);
      if (before && !helps && resScale < before.s * (before.avg > 24 ? .62 : .88)) { wish = before.s; settled = true; delete save[CAP_]; }      // it does not, so the cause is another one
      else { if (!before || helps) before = { s: resScale, share, avg }; if (resScale > LEAST + .01) { save[CAP_] = { s: resScale, t: Date.now() }; wish = Math.max(LEAST, resScale - STEP * (avg > 24 ? 3 : avg > 19.5 || share > .2 ? 2 : 1)); } } }
    // Good for half a minute above reefs: one step sharper, but not to a size that was too much in the last day
    else if (goods > 19 && resScale < .99) { goods = 0; const more = Math.min(1, resScale + STEP), c = save[CAP_]; if (!(c && Date.now() - c.t < DAY_ && more > c.s - .02)) { before = null; wish = more; } } } }
  requestAnimationFrame(frame);
}
START.at('button'); await shine.make(); START.at('plants'); await pics_.make(); flat_.ready();
const put = s => { guard(); if (s && s.on) start(); requestAnimationFrame(t => { last = t; frame(t); }); };
window.claude?.hot?.snapshot(() => playing ? { on: 1 } : {});
if (window.claude?.hot?.ready) window.claude.hot.ready(put); else put(window.claude?.hot?.data);
// The debug screen of the dev page. Only the dev page loads this file; the game does not know it.
// It only watches normal play. It never draws more than the game does: a test that did, stopped a phone.
{
  const PARTS = [[pCoral, 'near models'], [pFar, 'far models'], [pNet, 'fans'], [pRock, 'rock'], [pFloor, 'sand'], [pPaint, 'paint sand'], [pSpr, 'things'], [{}, 'fish'], [{}, 'bits'], [{}, 'bubbles'], [pDust, 'sand clouds'], [pLight, 'light net'], [pBeam, 'rays'], [pWater, 'water']];
  const names = new Map(PARTS.map(([p, n]) => [p.p, n])), off = new Set(), _k = later.made = (k, p) => names.set(p, { 0: 'things', 7: 'things', 11: 'things', 4: 'fish', 8: 'fish', 10: 'fish', 9: 'fish', 5: 'bits', 6: 'bubbles', rock: 'rock', fade0: 'near models', fade1: 'far models' }[k]), KEY_ = 'sea-debug', el = (t, css, txt = '') => { const e = document.createElement(t); e.style.cssText = css; e.textContent = txt; return e; };
  let cur = null, cast = false, tris = 0, calls = 0, seen = [0, 0], js = 0, gaps = [], lastT = 0, open_ = false, lost = 0, err = '', report = '', auto = null;
  // Count, and leave out the parts that are off
  // TIME: the true time of each part. Before and after each part it waits until the graphics chip is ready. It draws exactly what the game draws
  let clock = null; const waitFor = () => performance.now(), bind_ = 0;
  for (const [p, n] of [[pWet, 'water, soft'], [pWater2, 'water, sharp']]) if (p?.p) names.set(p.p, n);
  const mark = n => { if (!clock || clock.now === n) return; const t = waitFor(); clock.sum[clock.now] = (clock.sum[clock.now] || 0) + t - clock.t; clock.hits[clock.now] = (clock.hits[clock.now] || 0) + 1; clock.now = n; clock.t = performance.now(); };
  // CHIP: what limits this phone? The time of the game code, and the true time of the graphics chip with its own clock. Without that clock: the time until the chip says that it is ready
  const chip = { open: null, list: [], run: null, free: [], code: 0 }; if (GPU.dev && !GPU.gl) {
    const dev = GPU.dev, has = dev.features.has('timestamp-query'), MAX = 48; chip.clock = has; const set = has && dev.createQuerySet({ type: 'timestamp', count: MAX * 2 }), sum = has && dev.createBuffer({ size: MAX * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }); if (has) for (let i = 0; i < 4; i++) chip.free.push(dev.createBuffer({ size: MAX * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }));
    const f = GPUCommandEncoder.prototype.beginRenderPass; GPUCommandEncoder.prototype.beginRenderPass = function (d) { chip.open = null; if (chip.run && has && chip.list.length < MAX) { const i = chip.list.length; chip.list.push(chip.open = { n: d.colorAttachments[0]?.resolveTarget ? 'reef and sand' : '' }); d.timestampWrites = { querySet: set, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 }; } return f.call(this, d); };
    chip.after = () => { const run = chip.run, tag = run?.tag, list = chip.list; chip.list = []; chip.open = null; if (!run) return; const t0 = chip.busy = performance.now(), free = () => chip.busy = 0;
      queueMicrotask(() => { if (!has) { dev.queue.onSubmittedWorkDone().then(() => { free(); run.take(performance.now() - t0, null, tag); }, free); return; } const b = chip.free.pop(); if (!b || !list.length) { if (b) chip.free.push(b); free(); return; }
        const e = dev.createCommandEncoder(), n = list.length * 16; e.resolveQuerySet(set, 0, list.length * 2, sum, 0); e.copyBufferToBuffer(sum, 0, b, 0, n); dev.queue.submit([e.finish()]); b.mapAsync(GPUMapMode.READ, 0, n).then(() => { const T = new BigUint64Array(b.getMappedRange(0, n).slice(0)); b.unmap(); chip.free.push(b); free(); const by = {}; let lo = null, hi = null; list.forEach((q, i) => { const a = T[i * 2], z = T[i * 2 + 1]; if (z < a || !a) return; by[q.n || 'small parts'] = (by[q.n || 'small parts'] || 0) + Number(z - a) / 1e6; lo = lo === null || a < lo ? a : lo; hi = hi === null || z > hi ? z : hi; }); run.take(lo === null ? 0 : Number(hi - lo) / 1e6, by, tag); }, free); }); }; }
  { const f = frame; frame = now => { const t = performance.now(), n = chip.drew; f(now); if (chip.drew === n) { chip.idle = (chip.idle || 0) + 1; return; } chip.code = performance.now() - t; if (chip.run) chip.run.code.push(chip.code); }; }
  const runChip = () => { if (chip.run || auto || clock || dialogOpen()) return; const keep = { d: me.d, res: resScale, set: settled, smp: window.SMP }, plan = [[0, 'SURFACE', 0], [0, '  70% size', 1], [0, '  smooth 0', 2], [.8, 'DIVE', 0], [.8, '  70% size', 1], [.8, '  smooth 0', 2]], out = [`v122 CHIP  ${GPU.gl ? 'WebGL 2' : 'WebGPU ' + GPU.info}`, chip.clock ? 'clock of the chip' : GPU.gl ? 'no chip time in WebGL 2' : 'time until the chip is ready', '            code  chip frame']; let i = -1;
    const mid = l => l.length ? l.sort((a, b) => a - b)[l.length >> 1] : 0, end = () => { chip.run = null; me.d = keep.d; resScale = keep.res; settled = keep.set; window.SMP = keep.smp; stale = true; gaps = []; report = out.join('\n'); open_ = true; show(); };
    const next = () => { i++; if (i >= plan.length) return end(); const [d, , how] = plan[i], res = how === 1 ? .7 * keep.res : keep.res, smp = how === 2 ? 0 : keep.smp; if (res !== resScale || smp !== window.SMP) { resScale = res; window.SMP = smp; stale = true; } settled = true; wish = 0; const r = chip.run; r.d = d; r.skip = window.FEW ? 4 : 50; r.code = []; r.chip = []; r.gap = []; r.by = {}; r.hits = 0; report = out.join('\n') + '\n> ' + plan[i][1]; show(); };
    chip.run = { d: 0, skip: 0, code: [], chip: [], gap: [], by: {}, hits: 0, take(ms, by) { if (this.skip > 0) return; this.chip.push(ms); if (by) { this.hits++; for (const k in by) this.by[k] = (this.by[k] || 0) + by[k]; } },
      beat(gap) { if (this.skip > 0) { if (--this.skip === 0) this.code = []; return; } this.gap.push(gap); if (this.gap.length < (window.FEW || 90)) return; const f = v => v.toFixed(1).padStart(6); out.push(plan[i][1].padEnd(11) + f(mid(this.code)) + f(mid(this.chip)) + f(mid(this.gap))); if (!plan[i][2]) { out.push(`  ${RW}x${RH}`); } next(); } };
    next(); }; window.runChip = runChip;
  // PARTS: what does each part cost? Each second picture leaves one part out, and the total time of the chip is compared. So the speed of the chip (it changes with the work) is the same for both. A plate covers the sea, because it would flicker
  // DIVES: you dive, and it writes down each picture of a dive: the time, the code, the chip, and programs that had to start. At the end it shows the slowest ones
  const runDives = () => { if (chip.run || auto || clock || dialogOpen()) return; const L = [], t0 = performance.now(); let was = me.d, pipes = GPU.count?.pipes || 0, last = null, dives = 0, deep = false; open_ = false;
    const end = () => { chip.run = null; const f = (v, n = 4) => (isNaN(v) ? '-' : v.toFixed(0)).padStart(n), mid = l => l.length ? l.sort((a, b) => a - b)[l.length >> 1] : NaN, out = [`v122 DIVES ${dives}  ${RW}x${RH}`, 'depth     frame late  chip'];
      for (const up of [0, 1]) for (let i = 0; i < 4; i++) { const q = L.filter(x => x.up === up && Math.min(3, x.d * 4 | 0) === i); out.push(`${up ? 'up  ' : 'down'} .${['00', '25', '50', '75'][i]}` + f(mid(q.map(x => x.gap)), 6) + f(q.filter(x => x.gap > 21).length, 4) + '/' + String(q.length).padEnd(4) + f(mid(q.filter(x => x.chip).map(x => x.chip)), 3)); }
      out.push('slowest:      code chip new'); for (const x of L.slice().sort((a, b) => b.gap - a.gap).slice(0, 7)) out.push(`${x.up ? 'up  ' : 'down'} ${x.d.toFixed(2)}${f(x.gap)}ms${f(x.code)}${f(x.chip || NaN, 5)}${f(x.made, 4)}`); report = out.join('\n'); open_ = true; gaps = []; show(); };
    chip.run = { free: true, code: [], tag: null, take(ms, by, tag) { if (tag) tag.chip = ms; }, beat(gap) { const d = me.d, n = GPU.count?.pipes || 0; if (last && gap < 1000) Object.assign(last, { gap, code: chip.code, made: n - pipes }); pipes = n; last = null;      // the time up to this picture belongs to the picture before it
        if (Math.abs(d - was) > .0015 && d > .002 && d < .998) L.push(last = { d, up: d < was ? 1 : 0, gap: 0, code: 0, made: 0, chip: 0 }); was = d; if (d > .8) deep = true; if (deep && d < .03) { deep = false; dives++; } this.tag = last; if (dives >= 4 || performance.now() - t0 > 60000) { L.splice(0, L.length, ...L.filter(x => x.gap)); end(); } } }; report = ''; show(); }; window.runDives = runDives;
  // WATCH: one minute of normal play. For each late picture it finds the cause: the game code, a new piece of the sea, a program, the chip, the browser (something else blocked the page), or the phone (nothing of this was slow)
  let sentKB = 0; for (const k of ['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texSubImage3D']) if (gl[k]) { const f = gl[k].bind(gl); gl[k] = (...a) => { if (chip.run?.watch) for (const v of a) if (v && v.byteLength) { sentKB += (k.startsWith('buffer') && a[4] ? a[4] * (v.BYTES_PER_ELEMENT || 1) : v.byteLength) / 1024; break; } return f(...a); }; }
  const runWatch = () => { if (chip.run || auto || clock || dialogOpen()) return; const L = [], t0 = performance.now(), long = window.WATCH_MS || 60000; let last = null, pipes = GPU.count?.pipes || 0, tick = t0, block = 0, kb = 0, on = true, idle = chip.idle || 0, wasD = me.d; open_ = false; gaps = []; const size0 = resScale;
    const beat_ = () => { const t = performance.now(); block = Math.max(block, t - tick); tick = t; if (on) setTimeout(beat_, 0); }; beat_();
    const end = () => { on = false; chip.run = null; const q = L.filter(x => x.gap), late = q.filter(x => x.gap > 22), n = {}, mid = (l, k) => { const v = l.map(x => x[k]).filter(x => x > 0).sort((a, b) => a - b); return v.length ? v[v.length >> 1].toFixed(1) : '-'; };
      for (const x of late) { x.why = x.made ? 'new program' : x.code > 11 ? x.kb > 300 ? 'new sea' : 'game code' : x.block > 14 + x.code ? 'browser' : x.chip > 14.5 ? 'chip' : x.chip ? 'phone' : 'chip or phone'; n[x.why] = (n[x.why] || 0) + 1; }
      const part = f => late.filter(f).length + '/' + q.filter(f).length, a = q.slice(0, q.length / 4 | 0), b = q.slice(-(q.length / 4 | 0)), out = [`v122 WATCH  ${GPU.gl ? 'WebGL 2' : 'WebGPU'}`, `${q.length} pictures, ${late.length} late (${(late.length / Math.max(1, q.length) * 100).toFixed(1)}%)`, `size ${size0.toFixed(2)} to ${resScale.toFixed(2)}`, `chip  start ${mid(a, 'chip')}  end ${mid(b, 'chip')}`, `code  start ${mid(a, 'code')}  end ${mid(b, 'code')}`, 'cause of the late ones:', ...Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => '  ' + k.padEnd(13) + v), `late: top ${part(x => x.way === ' ' && x.d < .05)} down<.3 ${part(x => x.way === '+' && x.d < .3)}`, `  down ${part(x => x.way === '+' && x.d >= .3)} deep ${part(x => x.way === ' ' && x.d >= .05)}`, `  up ${part(x => x.way === '-')}`, 'worst:  ms code chip depth'];
      for (const x of late.slice().sort((a, b) => b.gap - a.gap).slice(0, 7)) out.push(`${x.why.slice(0, 7).padEnd(7)}${x.gap.toFixed(0).padStart(4)}${x.code.toFixed(0).padStart(4)}${(x.chip ? x.chip.toFixed(0) : '-').padStart(5)}${(x.way + x.d.toFixed(2)).padStart(6)}${x.skip > 0 ? ' s' + x.skip : ''}`); report = out.join('\n'); open_ = true; gaps = []; show(); };
    chip.run = { free: true, watch: true, code: [], tag: null, take(ms, by, tag) { if (tag) tag.chip = ms; }, beat(gap) { const n = GPU.count?.pipes || 0; if (last && gap < 1000 && !resting) Object.assign(last, { gap, code: chip.code, made: n - pipes, block, kb: sentKB - kb, skip: (chip.idle || 0) - idle }); pipes = n; block = 0; kb = sentKB; idle = chip.idle || 0; const way = me.d > wasD + .0015 ? '+' : me.d < wasD - .0015 ? '-' : ' '; wasD = me.d; L.push(last = { d: me.d, way, skip: 0, gap: 0, code: 0, chip: 0, made: 0, block: 0, kb: 0 }); this.tag = last; if (performance.now() - t0 > long) end(); } }; report = ''; show(); }; window.runWatch = runWatch;
  // PRESS: what makes the start of a dive late? It presses the dive button itself, again and again, each time with one thing left out, and looks at the first half second
  { const f = lens.set; lens.set = (s, ...a) => f.call(lens, chip.run?.now === 'no air bubble' ? false : s, ...a); }
  { const f = shine.draw; shine.draw = () => { if (chip.run?.now !== 'no glow') f.call(shine); }; }
  const runPress = () => { if (chip.run || auto || clock || dialogOpen()) return; const V = ['as now', 'no glow', 'no air bubble', 'no sound', 'no near coral', 'no shadows', 'no blur', 'small picture'], REPS = window.FEW ? 2 : 5, SEE = 30, HOLD = window.FEW ? 34 : 60, REST = window.FEW ? 12 : 50, size_ = `${RW}x${RH}`, keep = { res: resScale, set: settled, blur: window.BLUR, off: [...off] }, R = V.map(() => ({ late: 0, n: 0, worst: 0, chip: [], code: [] })), when = Array(SEE).fill(0); let n = -REST, v = 0, rep = 0, last = null, deep = 0; start(); open_ = false; gaps = [];
    const set = k => { run.now = k;  if (ac) k === 'no sound' ? ac.suspend() : ac.state === 'suspended' && ac.resume(); off.clear(); keep.off.forEach(x => off.add(x)); if (k === 'no near coral') off.add('near models'); if (k === 'no shadows') off.add('shadows'); window.BLUR = k === 'no blur' ? 0 : keep.blur; const s = k === 'small picture' ? keep.res * .6 : keep.res; if (s !== resScale) { resScale = s; stale = true; } settled = true; wish = 0; };
    const end = () => { set(''); letGo(); settled = keep.set; chip.run = null; const mid = l => l.length ? l.sort((a, b) => a - b)[l.length >> 1].toFixed(0) : '-'; report = [`v122 PRESS  ${GPU.gl ? 'SLOW ENGINE' : 'WebGPU'}`, `${size_}, went down to ${deep.toFixed(2)}`, '            late  max chip', ...V.map((k, i) => { const q = R[i]; return k.replace('picture', 'pict.').padEnd(13) + `${(q.late / Math.max(1, q.n) * 100).toFixed(0)}%`.padStart(4) + q.worst.toFixed(0).padStart(5) + mid(q.chip).padStart(5); }), 'as now, late at picture:', ...[0, 10, 20].map(a => '  ' + String(a + 1).padEnd(3) + when.slice(a, a + 10).map(c => c || '.').join(' '))].join('\n'); open_ = true; gaps = []; show(); };
    const run = chip.run = { free: true, press: true, now: '', code: [], tag: null, take(ms, by, tag) { if (tag && tag.rep) R[tag.v].chip.push(ms); }, beat(gap) { touched = performance.now(); wish = 0;
      if (last && last.rep) { const q = R[last.v]; q.n++; q.code.push(chip.code); q.worst = Math.max(q.worst, gap); if (gap > 22) { q.late++; if (!last.v) when[last.i]++; } } last = this.tag = null;      // the first round only warms up
      if (n === 0) { $('dive').classList.add('on'); pad = { id: -9 }; } if (n >= 0 && n < SEE) last = this.tag = { v, rep, i: n };
      deep = Math.max(deep, me.d); if (++n > HOLD) { letGo(); me.d = 0; me.air = 1; lungs.full = 0; n = -REST; if (++v >= V.length) { v = 0; if (++rep >= REPS) return end(); } set(V[v]); } } }; set(V[0]); report = ''; show(); }; window.runPress = runPress;
  const NET = 'net copies', OLD = 'SAVED by v112', small = {}, swap = old => { if (old) { if (Object.keys(only).length) Object.assign(small, only); for (const k in only) delete only[k]; } else Object.assign(only, small); };
  { const f = gl.generateMipmap.bind(gl); gl.generateMipmap = (...a) => { if (chip.run?.tag === NET) return; f(...a); }; }
  const runParts = () => { if (chip.run || auto || clock || dialogOpen() || !GPU.dev || GPU.gl) return; const REEF = ['near models', 'far models', 'fans', 'rock', 'things', 'reef floor'], keep = { d: me.d, off: [...off] }, L = ['water, sharp', 'water, soft', 'light net', NET, 'rays', 'shadows', 'sand', 'paint sand', 'rock', 'near models', 'far models', 'fans', 'things', 'fish', 'sand clouds', 'whole reef', OLD], N = window.FEW || 24, out = [`v122 PARTS  ${RW}x${RH}`, chip.clock ? 'ms of the chip for each part' : 'no chip clock: less exact'];
    const plate = el('div', 'position:fixed;inset:0;z-index:58;background:#0f4a5c'); document.body.append(plate); const mid = l => l.length ? l.sort((a, b) => a - b)[l.length >> 1] : NaN; let n = -60, got = {}, base = {}, wait = 0; if (window.FEW) n = -4;
    const end = () => { chip.run = null; swap(false); me.d = keep.d; off.clear(); keep.off.forEach(k => off.add(k)); plate.remove(); gaps = []; report = out.join('\n'); open_ = true; show(); };
    off.clear(); const run = chip.run = { d: 0, tag: null, code: [], take(ms, by, tag) { if (!tag || !ms) return; const [k, q] = tag.split('|'); ((q ? base : got)[k] ||= []).push(ms); },
      pick() { off.clear(); swap(false); this.tag = null; if (n < 0 || n >= L.length * N * 2) return; const k = L[(n >> 1) % L.length]; if (n & 1) { this.tag = k; if (k === OLD) swap(true); else (k === 'whole reef' ? REEF : [k]).forEach(x => off.add(x)); } else this.tag = k + '|base'; },
      beat() { if (++n < L.length * N * 2) { if (n % 64 === 0) { report = out.join('\n') + `\n> ${this.d ? 'dive' : 'surface'} ${Math.max(0, n / (L.length * N * 2) * 100 | 0)}%`; show(); } return; } if (++wait < 12) return; wait = 0;
        out.push(`${this.d ? 'DIVE' : 'SURFACE'}  all ${mid(Object.values(base).flat()).toFixed(1)}`); for (const [k, v] of L.map(k => [k, (mid(base[k] || []) - mid(got[k] || [])) * (k === OLD ? -1 : 1)]).sort((a, b) => b[1] - a[1])) out.push('  ' + k.padEnd(14) + (isNaN(v) ? '-' : v.toFixed(1)).padStart(5)); got = {}; base = {}; if (this.d) return end(); this.d = .8; n = window.FEW ? -4 : -60; } }; report = out.join('\n') + '\n> starts'; show(); }; window.runParts = runParts; window.chipText = () => chip.run ? null : report;
  const use = gl.useProgram.bind(gl); gl.useProgram = p => { cur = names.get(p); mark(cast ? 'shadows' : cur || 'reef floor'); use(p); };
  const bind = gl.bindFramebuffer.bind(gl); gl.bindFramebuffer = (t, f) => { cast = !!f && (f === sun3.fbo || f === sun4.fbo); bind(t, f); };
  { const f = gl.clear.bind(gl); gl.clear = m => { if (clock && gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) === msFbo) { mark('clear+save'); f(m); mark('between'); } else f(m); }; }      // the cost of the empty large picture
  { const f = gl.blitFramebuffer.bind(gl); gl.blitFramebuffer = (...a) => { mark('join'); f(...a); }; }
  for (const k of ['drawElements', 'drawArrays', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = gl[k].bind(gl); gl[k] = (...a) => { if (cast ? off.has('shadows') : off.has(cur)) return; calls++; tris += (k === 'drawArrays' || k === 'drawArraysInstanced' ? a[2] : a[1]) / 3 * (k === 'drawArraysInstanced' ? a[3] : k === 'drawElementsInstanced' ? a[4] : 1); f(...a); if (chip.open && !chip.open.n) chip.open.n = cast ? 'shadows' : cur || 'small parts'; }; }
  const real = render; render = () => { if (chip.run?.pick && chip.busy && performance.now() - chip.busy < 2000) return;
    if (auto) { me.px = me.py = 0; me.d = auto.d; touched = performance.now(); wish = 0; } if (chip.run && !chip.run.free) { chip.run.pick?.(); me.px = me.py = 0; me.d = chip.run.d; me.air = 1; touched = performance.now(); wish = 0; }
    tris = calls = 0; if (clock) { touched = performance.now(); clock.now = 'start'; clock.t = waitFor(); clock.t0 = clock.t; } const t = performance.now(); chip.drew = (chip.drew || 0) + 1; real(); chip.after?.(); if (clock) { mark('end'); mark('empty'); const st = (clock.steps ||= {})[0] ||= [0, 0]; st[0] += performance.now() - clock.t0; st[1]++; if (++clock.n >= (window.FEW || 80)) { const o = clock, cost = o.sum.end / o.hits.end; clock = null; const L = Object.entries(o.sum).filter(([k]) => k !== 'end' && k !== 'empty').map(([k, v]) => [k, Math.max(0, v - o.hits[k] * cost) / o.n]).sort((a, b) => b[1] - a[1]); report = `v122 TIME, ms in each picture\nat ${me.x | 0} ${me.y | 0} d ${me.d.toFixed(1)}  ${RW}x${RH}\n` + L.map(([k, v]) => `  ${k.padEnd(12)}${v.toFixed(1)}`).join('\n') + `\n  sum+waits   ${L.reduce((a, q) => a + q[1], 0).toFixed(1)}\nonly to compare the parts:\nreal time is "frame" above\neach step (with waiting)\n  ${Object.entries(o.steps).sort().map(([, v]) => (v[0] / v[1]).toFixed(0)).join(' ')}`; open_ = true; gaps = []; show(); } return; } const ms = performance.now() - t; js += (ms - js) * .05; seen = [calls, tris];
    const gap = t - lastT; lastT = t; if (auto) return auto.beat(gap); if (chip.run) return chip.run.beat(gap); if (gap < 400 && !resting) { gaps.push(gap); if (gaps.length > 240) gaps.shift(); }
  };
  canvas.addEventListener('webglcontextlost', () => { lost++; show(); }); const tell = (m, at, e) => { err = (String(m) + '\n' + at + '\n' + String(e?.stack || '').split('\n').slice(0, 4).join('\n')).replace(/https?:\/\/[^\s]*\//g, '').slice(0, 420); show(); };
  addEventListener('error', e => tell(e.message, `${e.filename || ''}:${e.lineno}:${e.colno}`, e.error)); addEventListener('unhandledrejection', e => tell('promise: ' + (e.reason?.message || e.reason), '', e.reason));
  for (const [n, w] of [['sea maker', maker], ['find maker', helper]]) w?.addEventListener('error', e => tell(n + ': ' + e.message, `${e.filename || ''}:${e.lineno}:${e.colno}`, e.error));
  // AUTO, the gentle one: exactly the work of normal play, one picture in each frame, never a new size. It leaves out one part at a time, rests between the steps, and stops by itself when a picture is very late
  const runAuto = () => { if (auto || dialogOpen()) return; const keep = { d: me.d, off: [...off] }, out = [`v122  ${RW}x${RH} scale ${resScale.toFixed(2)}`], steps = ['base', 'shadows', ...PARTS.map(p => p[1]), 'base again']; let i = -1, sum = [], skip = 0, base = 0, late = 0; off.clear();
    const end = why => { auto = null; off.clear(); keep.off.forEach(n => off.add(n)); me.d = keep.d; report = out.join('\n') + '\n' + why; gaps = []; show(); };
    const note = s => { try { localStorage.setItem(KEY_, JSON.stringify({ auto: out.concat('> ' + s) })); } catch (_) { } report = out.concat('> ' + s).join('\n'); show(); };
    const step = () => { i++; sum = []; skip = window.FEW ? 5 : 20; off.clear(); if (i >= steps.length) { if (auto.d) return end('done'); auto.d = .7; i = 0; skip = window.FEW ? 8 : 60; } if (PARTS.some(p => p[1] === steps[i]) || steps[i] === 'shadows') off.add(steps[i]); note((auto.d ? 'dive ' : 'top ') + steps[i]); };
    auto = { d: 0, beat(gap) { if (gap > 250 && ++late > 2) return end('stopped: too slow'); if (skip-- > 0) return; sum.push(gap); if (sum.length < (window.FEW || 50)) return;
      const s = sum.sort((a, b) => a - b), avg = s.slice(3, -3).reduce((a, b) => a + b, 0) / (s.length - 6), n = steps[i]; if (n === 'base') { base = avg; out.push(`${auto.d ? 'DIVE' : 'TOP'} ${avg.toFixed(1)} ms  90% ${s[s.length * .9 | 0].toFixed(0)}`, `  ${seen[0]} draws ${(seen[1] / 1000).toFixed(0)}k`); } else out.push(n === 'base again' ? `  again      ${avg.toFixed(1)}` : `  ${n.padEnd(11)}${(base - avg).toFixed(1)}`); step(); } };
    step(); };
  // The screen
  const ago = t => { const m = (Date.now() - t) / 6e4; return m < 90 ? m.toFixed(0) + ' min' : m < 2880 ? (m / 60).toFixed(0) + ' h' : (m / 1440).toFixed(0) + ' d'; };
  const why_ = () => { const s = slow_(), L = (note_('sand-dollar-losses') || []).slice(-3); return (!GPU.gl ? '' : '\nwhy: ' + (/[?&]gl\b/.test(location.search) ? '?gl is in the address' : !navigator.gpu ? 'this browser has no WebGPU' : s.until > Date.now() ? `${s.why} (${ago(s.t)} ago, ${ago(2 * Date.now() - s.until)} more)` : 'WebGPU did not open')) + (L.length ? '\nchip lost:' + L.map(q => `\n ${ago(q.t)} ago, after ${q.s} s${q.away ? ', away' : ''}${q.gl ? ', gl' : ''}: ${q.why}`).join('') : ''); };
  const mono = 'font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#fff;', top = 'calc(12px + var(--tp, env(safe-area-inset-top, 0px)))';
  const b = el('button', `position:fixed;z-index:60;right:12px;top:${top};width:44px;height:36px;border:1px solid #fff9;border-radius:9px;background:#04212b88;${mono}font-weight:700;padding:0;touch-action:manipulation`, 'DEV'); b.id = 'debug';
  const box = el('div', `position:fixed;z-index:59;right:12px;top:calc(${top} + 44px);width:246px;max-height:calc(100% - 210px);overflow:hidden auto;border-radius:10px;background:#04212bcc;${mono}padding:8px;display:none;-webkit-user-select:none;user-select:none`), text = el('div', 'white-space:pre-wrap;overflow-wrap:anywhere'), keys = el('div', 'display:flex;flex-wrap:wrap;gap:5px;margin-top:7px'), list = el('div', 'white-space:pre;margin-top:7px'); box.append(text, list, keys);
  // three squares on a dark plate: 1 the white of the page, 2 the same way as the sea but 4 times brighter than white, 3 a white HDR video
  let tst = null; const hdrTest = () => { if (tst) { tst.stop = 1; tst.box.remove(); tst.g.free(); tst = null; return; }
    const box = el('div', 'position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);display:flex;gap:14px;padding:18px;background:#234;border-radius:12px;z-index:98;color:#fff;font:600 18px system-ui;text-align:center'), put = (n, e) => { e.style.cssText = 'display:block;width:76px;height:76px;background:#fff'; const b = el('div', ''); b.append(e, String(n)); box.append(b); };
    const c = el('canvas', ''); c.width = c.height = 76; const v = el('video', ''); for (const k of ['muted', 'loop', 'playsInline', 'autoplay']) v[k] = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.src = 'white.mp4';
    put(1, el('div', '')); put(2, c); put(3, v); v.style.objectFit = 'cover'; document.body.append(box); v.play()?.catch(() => 0); const g = GPU.on(c, { hdr: true }); tst = { box, g }; const me_ = tst;
    const go = () => { if (me_.stop) return; g.clearColor(1.8, 1.8, 1.8, 1); g.clear(g.COLOR_BUFFER_BIT); g.flush(); requestAnimationFrame(go); }; setTimeout(() => me_.stop || g.setup(true), 1500); go(); };
  const all = []; const key = (n, on, act) => { const k = el('button', `border:1px solid #fff7;border-radius:7px;padding:6px 7px;${mono}touch-action:manipulation`, n); k.onclick = e => { e.stopPropagation(); act(); show(); }; all.push([k, on]); keys.append(k); };
  const runTime = () => { if (clock || auto || dialogOpen()) return; report = ''; clock = { sum: {}, hits: {}, n: 0, now: 'start', t: 0 }; }; window.runTime = runTime; window.timeText = () => clock ? null : report;
  key('PRESS', () => !!chip.run?.press, runPress); key('WATCH', () => !!chip.run?.watch, runWatch); key('DIVES', () => !!chip.run?.free && !chip.run.watch && !chip.run.press, runDives); key('PARTS', () => !!chip.run?.pick, runParts); key('CHIP', () => !!chip.run, runChip);
  key('eagle ray', () => eagle.on, () => { eagle.come(); });      // it is really rare, so this button calls it
  key('sharpen', () => window.CRISP !== 0, () => { const L = [undefined, 0, .8, 1.3]; window.CRISP = L[(L.indexOf(window.CRISP) + 1) % 4]; });
  key('HDR', () => gl.look.hdr === 1, () => { window.HDR = gl.look.hdr ? 0 : 1; gl.setup(window.HDR); wake.go(); UI.all(true); }); key('WebGL 2', () => !!GPU.gl, () => { if (GPU.gl) note_(ENGINE, { until: 0, n: 0, t: 0, why: '' }); else old_('the DEV button', 1440); store(); const to = location.href.replace(/([?&])gl\b/, '$1'); if (to === location.href) location.reload(); else location.href = to; }); key('HDR test', () => !!tst, hdrTest); key('AUTO', () => !!auto, runAuto); key('smoothing', () => window.SMP !== 0, () => { window.SMP = window.SMP === 0 ? undefined : 0; stale = true; }); key('motion blur', () => window.BLUR !== 0, () => { window.BLUR = window.BLUR === 0 ? undefined : 0; }); key('painted rock', () => window.ROCKMAP !== 0, () => { window.ROCKMAP = window.ROCKMAP === 0 ? 1 : 0; }); key('cheap walls', () => window.WALLS !== 0, () => { window.WALLS = window.WALLS === 0 ? 1 : 0; }); key('cheap water', () => window.WET !== 0, () => { window.WET = window.WET === 0 ? 1 : 0; }); key('coral pictures', () => window.CPICS === 1, () => { window.CPICS = window.CPICS === 1 ? 0 : 1; }); key('plant pictures', () => window.PLANTS !== 0, () => { window.PLANTS = window.PLANTS === 0 ? 1 : 0; }); key('light plants', () => window.PICS !== 0, () => { window.PICS = window.PICS === 0 ? 1 : 0; }); key('flat corals', () => window.FLAT !== 0, () => { window.FLAT = window.FLAT === 0 ? 1 : 0; }); key('size -', () => false, () => { resScale = Math.max(LEAST, resScale - STEP); wish = 0; settled = true; stale = true; gaps = []; }); key('size +', () => false, () => { resScale = Math.min(1, resScale + STEP); wish = 0; settled = true; stale = true; gaps = []; }); key('size auto', () => !settled, () => { settled = !settled; if (!settled) { delete save[CAP_]; before = null; } });
  for (const n of ['shadows', ...PARTS.map(p => p[1])]) key(n, () => !off.has(n), () => { off.has(n) ? off.delete(n) : off.add(n); gaps = []; });
  function show() { b.style.background = open_ ? '#1d7f97' : '#04212b88'; box.style.display = open_ ? 'block' : 'none'; if (!open_) return; keys.style.display = auto ? 'none' : 'flex'; for (const [k, on] of all) k.style.background = on() ? '#1d7f97' : '#0000';
    const g = gaps.slice().sort((a, c) => a - c), at = q => g.length ? g[Math.min(g.length - 1, g.length * q | 0)].toFixed(0) : '-', avg = g.length ? g.reduce((a, c) => a + c, 0) / g.length : 0;
    text.textContent = `VERSION 122\n${avg ? (1000 / avg).toFixed(0) : '-'} fps   js ${js.toFixed(1)} ms\nframe ${avg.toFixed(1)}  90% ${at(.9)}  max ${at(1)}\n${seen[0]} draws  ${(seen[1] / 1000).toFixed(0)}k tris\n${RW}x${RH} scale ${resScale.toFixed(2)}${save[CAP_] ? ` (${save[CAP_].s.toFixed(2)} was late)` : ''}\n${resting ? 'rest, ' : ''}sharpen ${(window.CRISP ?? .55 + (1 - resScale) * .6).toFixed(2)}\nlate ${gaps.length ? Math.round(gaps.filter(g => g > 21).length / gaps.length * 100) : 0}%\nat ${me.x | 0} ${me.y | 0}  d ${me.d.toFixed(1)}\nhelpers: sea ${maker ? 'ok' : 'OFF'}, finds ${helper ? 'ok' : 'OFF'}${lost ? '\nCONTEXT LOST ' + lost : ''}${START.info.bad.length ? '\nstopped before in: ' + START.info.bad.join(', ') : ''}${err ? '\n' + err : ''}\n${GPU.gl ? 'WebGL 2' : 'WebGPU ' + GPU.info}${why_()}\nHDR ${gl.look.hdr ? 'on' : 'off'} (screen ${HDR_.matches ? 'can' : 'can not'}, starter ${wake.note}${wake.v ? ' ' + wake.v.currentTime.toFixed(1) : ''})${GPU.errors.length ? '\nGPU: ' + GPU.errors.slice(-2).join('\n').slice(0, 400) : ''}`; list.textContent = report + (report ? '\n\nTAP HERE TO CLOSE THE LIST' : ''); }
  list.onclick = () => { { report = ''; show(); } };
  b.onclick = () => { open_ = !open_; show(); }; for (const e of ['pointerdown', 'touchstart', 'wheel']) for (const x of [b, box]) x.addEventListener(e, v => v.stopPropagation(), { passive: true });
  document.body.append(b, box);
  // If the page stops, the next start shows what it did last
  let was = null; try { was = JSON.parse(localStorage.getItem(KEY_) || 'null'); } catch (_) { }
  if (was) { report = 'LAST TIME IT STOPPED\n' + (was.auto ? was.auto.join('\n') : was.text); open_ = true; }
  const t0 = performance.now(); setInterval(() => { { show(); if (!document.hidden && !auto) try { localStorage.setItem(KEY_, JSON.stringify({ text: `after ${(performance.now() - t0) / 1000 | 0} s, at ${me.x | 0} ${me.y | 0} d ${me.d.toFixed(1)}\n${1000 / (gaps.reduce((a, c) => a + c, 0) / (gaps.length || 1)) | 0} fps, bag ${dialogOpen() ? 'open' : 'closed'}` })); } catch (_) { } } }, 500);
  const bye = () => { try { localStorage.removeItem(KEY_); } catch (_) { } }; addEventListener('pagehide', bye); document.addEventListener('visibilitychange', () => document.hidden && bye());
  show();
  // The phone can keep an old page for some minutes. So ask for the newest one, past its memory, and change to it
  fetch('version.txt?' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => { const v = t.trim(); if (/^\d+$/.test(v) && v !== '122' && !location.search.includes('v=' + v)) { bye(); location.replace(location.pathname + '?v=' + v); } }).catch(() => { });
}

window.sea = { shine, pile, cave, eagle, MAPS, lungs, wake, UI, layAt, corals_: () => corals3, draw_: () => render(), shapes_: shapes, RWs: () => [RW, cw / zoom()], fishAt, meet, findAt, save_: () => save, shut, bag, keepFbo, kept, scroll_, toDeck, sunMoves, light_, bars, depthAt, bankAt, swell, swellAt, silt, air, toWorld, away, twist, bubbles, bubble, haul, dropHaul, view, cuda, get props() { return [...corals3, ...flats]; }, here, world, slots, get maker() { return maker; }, get come() { return come.length + sent.size; }, fishes, me, finds, reefs, near, zoom, swimmers, schools, save, floorAt, changeFloor };   // for tests and tuning in the console
})().catch(e => { if (GPU.gl || !GPU.dev) throw e; console.error(e); GPU.gone(e); });      // an error of the engine during the start: start again

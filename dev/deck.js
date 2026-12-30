// The deck: a grey, sun-bleached wooden railing over dry sand, seen from above. All your finds lie on it to dry, in groups, and you swipe along it.
// open(canvas, groups, light, close) shows it. groups: [{ kind, list: [{ r, rad, pic, dry, shell }] }], dry: 0 = wet, 1 = dry and bleached. warm(ms) prepares the wood while nothing else happens.
const DECK = (() => {
  // This part makes the wood, the sand and the wet spots. It takes nothing from outside, so it can also run beside the game, on another thread (see helper in game.js).
  const MAKER = mk => {
  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  // smooth noise from a table; it repeats after 256 steps
  const T = new Float32Array(65536); { let s = 7; for (let i = 0; i < 65536; i++) T[i] = (s = s * 16807 % 2147483647) / 2147483647; }
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), p = (j & 255) << 8, q = (j + 1 & 255) << 8, m = i & 255, n = i + 1 & 255; return (T[p | m] * (1 - u) + T[p | n] * u) * (1 - v) + (T[q | m] * (1 - u) + T[q | n] * u) * v; };
  const LONG = 1180, FINE = 1.6, GAP = 5, THICK = 13;   // length of one board, picture points for each pixel, gap between the boards, and how much you see of the side of a board
  const PW = 260, PH = 170, PR = 32;
  // ---------- old wood ----------
  // Rain takes away the soft part of the wood, so the hard lines of the grain stand up, pale grey, with dark cracks between them.
  function* saw(bh) {
    const W = LONG * FINE | 0, H = bh * FINE | 0, out = [];
    for (let n = 0; n < 4; n++) {
      const c = mk(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data, s = n * 41 + 3, knots = Array.from({ length: 2 + n % 2 }, (_, i) => [LONG * (.14 + .72 * hash(s + i * 3.1)), bh * (.18 + .64 * hash(s + i * 5.7)), 5 + 7 * hash(s + i * 9.3)]);
      let up = new Float32Array(W), now = new Float32Array(W); const warm = (hash(s) - .5) * 8, cup = [.27, -.05, -.20, .13][n];
      for (let j = 0; j < H; j++) {
        const y = j / FINE, BEND = 3.2;
        for (let i = 0; i < W; i++) {
          const x = i / FINE, o = (j * W + i) * 4, ex = Math.min(x, LONG - x) - 1.1 * vn(y / 9 + s, x < 99 ? 7 : 70) - .5 * vn(y / 2.4, 12), warp = 2.6 * vn(x / 240 + s, 44), foot = bh - THICK - warp * .5 - 2.0 * soft(.5, .9, vn(x / 17 + s, 90)) - .5 * vn(x / 3 + s, 33), head = warp * .7 + 1.8 * soft(.5, .9, vn(x / 19 + s, 5)) + .6 * vn(x / 3 + s, 37);
          if (y > foot) {      // the side of the board: rough from the saw, darker, and darkest at the bottom
            const t = (y - foot) / (bh - foot), g1 = vn(x / 260 + s, y / 1.15 + 30), g2 = vn(x / 2.6 + s, y / 5 + 9), g3 = vn(x / 24 + s, y / .8 + 70), slit = soft(.60, .78, vn(x / 90 + s, 210)) * (1 - soft(.5, 1.5, Math.abs(y - foot - 4.5 - 2 * vn(x / 60, 9)))), k = (.37 + .18 * g1 + .07 * g2 + .11 * g3) * (1.10 - .42 * t) * (1 - .55 * slit) + .20 * (1 - soft(0, .9, y - foot));
            d[o] = 208 * k; d[o + 1] = 200 * k; d[o + 2] = 192 * k; d[o + 3] = 255 * clamp((bh - y - .8 * vn(x / 5, s)) * 1.3) * clamp(ex * 1.3); continue; }
          const rim = Math.min(y - head, foot - y + BEND * .55); let v = y + (vn(x / 260 + s, y / 90) - .5) * 17 + (vn(x / 120, y / 30 + s) - .5) * 2.2, eye = 0, ring = 0;
          for (const [kx, ky, kr] of knots) { const a = (x - kx) / 2.1, b = y - ky, q = (a * a + b * b) / (kr * kr); if (q < 14) { v += (b < 0 ? -1 : 1) * kr * 1.5 * Math.exp(-q * .42) * Math.min(1, Math.abs(b) / 2); const e = Math.exp(-q * 2.2); if (e > eye) { eye = e; ring = Math.sqrt(q) * kr; } } }
          const lines = vn(x / 420 + s, v / 2.7), wide = vn(x / 600, v / 11 + s), fibre = vn(x / 38, v / .55 + s), fuzz = vn(x / 9 + s, y / .7), chip = vn(x / 3.1 + s, y / 1.25 + 60), torn = vn(x / 26 + s, v / 1.5 + 120), pit = soft(.80, .93, vn(x / 7 + 11, v / 1.9 + s)), cr2 = Math.abs(vn(x / 120 + s, v / 2.6 + 200) - .5), split = soft(.52, .74, vn(x / 60 + 70, v / 9 + s)) * (1 - soft(.004, .040, cr2)), cr = Math.abs(vn(x / 330 + 90, v / 6.2 + s) - .5), where = soft(.58, .80, vn(x / 150 + 30, v / 14 + s));
          let h = lines * .42 + fibre * .22 + fuzz * .20 + wide * .30 + (chip - .5) * .22 + Math.max(0, torn - .55) * .55 - pit * .13 - split * .40; const crack = where * (1 - soft(.004, .034, cr)); h -= crack * .62;
          if (eye > .02) h = h * (1 - eye * .7) + eye * (.24 + .22 * Math.sin(ring * 2.1 + fuzz * 2));
          const cx = Math.max(0, BEND - ex), cy = Math.max(0, BEND - rim), out_ = Math.min(1.3, Math.hypot(cx, cy) / BEND), roll = out_ * out_; now[i] = h;   // out_: 0 on the flat top, 1 where the round edge ends
          const light = j ? clamp((h - up[i]) * 1.02 + (i ? (h - now[i - 1]) * .85 : 0), -.52, .42) : 0, stain = vn(x / 95 + s, y / 42 + 9), k = clamp(.46 + h * .50) * (1 + light) * (.78 + .42 * stain) * (1 - crack * .46) * (1 - split * .34) * (1 - pit * .07) * (1 - eye * .30) * (1 - roll * (y - head < BEND || x < 9 ? .10 : .30)) * (1 + (y - head < BEND || y > foot - 2 ? .13 : 0) * soft(.1, .6, out_))
            // Cupping: the sun has bent the board across its width. Hollow: the near half looks to the sun. Round: the far half does.
            * (1 + cup * (.55 + .9 * (vn(x / 420 + s, 61) - .2)) * (2 * (y - head) / (foot - head) - 1)) * (cup > 0 ? 1 - .20 * cup * 3 * (1 - soft(0, 15, y - head)) : 1);
          d[o] = 208 * k + warm + (stain - .5) * 7 + eye * 9; d[o + 1] = 205 * k + warm * .7 + eye * 2; d[o + 2] = 199 * k - 1; d[o + 3] = 255 * clamp((1 - out_) * BEND * .75 + .15 + (fuzz - .5) * .5);
        }
        [up, now] = [now, up]; if (!(j % 6)) yield;
      }
      g.putImageData(im, 0, 0); g.scale(FINE, FINE);
      // screws, a little rusty, with a dark run of water beside them
      for (const x of [17, LONG / 2, LONG - 17]) for (const y of [(bh - THICK) * .22, (bh - THICK) * .78]) { const a = x + (hash(x + y + n) - .5) * 4, b = y + (hash(x - y + n) - .5) * 4;
        const f = g.createRadialGradient(a, b, 1, a, b, 15); f.addColorStop(0, 'rgba(66,48,36,.55)'); f.addColorStop(.35, 'rgba(84,66,52,.24)'); f.addColorStop(1, 'rgba(84,66,52,0)'); g.save(); g.translate(a, b); g.scale(1.7, .62); g.translate(-a, -b); g.fillStyle = f; g.fillRect(a - 16, b - 16, 32, 32); g.restore();
        g.fillStyle = 'rgba(28,24,22,.75)'; g.beginPath(); g.arc(a, b, 4.1, 0, TAU); g.fill(); const m = g.createLinearGradient(a - 3, b - 3, a + 3, b + 3); m.addColorStop(0, '#a79a8e'); m.addColorStop(.5, '#7d6f64'); m.addColorStop(1, '#574a42'); g.fillStyle = m; g.beginPath(); g.arc(a, b, 3.2, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(30,24,20,.85)'; g.lineWidth = .9; const t = hash(a) * 3; g.beginPath(); for (const e of [t, t + TAU / 4]) { g.moveTo(a - Math.cos(e) * 1.8, b - Math.sin(e) * 1.8); g.lineTo(a + Math.cos(e) * 1.8, b + Math.sin(e) * 1.8); } g.stroke(); }
      out.push(c); yield;
    }
    // Dry sand far below, nearly white. The wind makes fine ripples in it, which bend, come together and fade out; between them the sand is smooth.
    const S = 1024, c = mk(S), g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data, vp = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), t = (m, n) => T[(((n % p) + p) % p + s & 255) << 8 | ((m % p) + p) % p]; return (t(i, j) * (1 - u) + t(i + 1, j) * u) * (1 - v) + (t(i, j + 1) * (1 - u) + t(i + 1, j + 1) * u) * v; };
    const wave = (x, y) => { const wide = vp(x * 3, y * 3, 3, 9), mid = vp(x * 7, y * 7, 7, 40), small = vp(x * 22, y * 22, 22, 77), ph = TAU * (3 * x + 11 * y) + (wide - .5) * 9 + (mid - .5) * 4.4 + (small - .5) * .7; return [.5 + .5 * Math.sin(ph + .75 * Math.sin(ph)), wide, mid, small]; };
    let before = new Float32Array(S), line = new Float32Array(S);
    for (let j = -1; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const x = i / S, y = j / S, [w, wide, mid, small] = wave(x, y), much = soft(.34, .66, vp(x * 4 + .5, y * 4, 4, 130) * .65 + mid * .35);
        const h = w * w * (.30 + .70 * much) * 12.5 + wide * 34 + mid * 9 + small * 1.1; line[i] = h; if (j < 0) continue;
        const l = (h - before[i]) * .62 + (i ? (h - line[i - 1]) * .38 : 0), n = (j * 131 + i * 7 + (i * j & 1023)) & 65535, a = T[n], b = T[(j * 257 + i * 91) & 65535], k = 1 + clamp(l * .26, -.12, .055) + (a - .5) * .10 + (vp(x * 170, y * 170, 170, 5) - .5) * .05 - (1 - w) * much * .035, o = (j * S + i) * 4, dark = b > .9972 ? .70 : 1, pink = b < .0035;
        d[o] = 240 * k * dark; d[o + 1] = (pink ? 190 : 233) * k * dark; d[o + 2] = (pink ? 182 : 219) * k * dark; d[o + 3] = 255;
      }
      [before, line] = [line, before]; if (!(j % 8)) yield;
    }
    g.putImageData(im, 0, 0);
    // What the wind and the tide leave: pine needles, small bits of dead seaweed and a little grass. Most of it lies in the low places between the ripples.
    g.lineCap = 'round'; const rnd = (() => { let q = 91; return () => (q = q * 16807 % 2147483647) / 2147483647; })(), low = () => { for (let t = 0; ; t++) { const x = rnd() * S, y = rnd() * S; if (t > 30 || wave(x / S, y / S)[0] < .16 && vp(x / S * 5, y / S * 5, 5, 160) > .42) return [x, y]; } };
    const put = (x, y, r, a, fn) => { for (const X of [x, x - S, x + S]) for (const Y of [y, y - S, y + S]) if (X > -r && X < S + r && Y > -r && Y < S + r) for (const dark of [1, 0]) { g.save(); g.translate(X + dark * 1.6, Y + dark * 2.4); g.rotate(a); fn(dark); g.restore(); } }, SHADE = 'rgba(84,72,66,.28)', pick = l => l[rnd() * l.length | 0];
    for (let n = 0; n < 640; n++) { const [x, y] = low(), r = .9 + 3.4 * rnd() ** 3, col = pick(['#3b2c22', '#4a3626', '#2f2622', '#6b5030', '#7d6238', '#574238']), p = Array.from({ length: 6 }, (_, k) => [Math.cos(k * TAU / 6) * r * (.5 + rnd()), Math.sin(k * TAU / 6) * r * (.25 + .5 * rnd())]); put(x, y, 12, .5 - rnd() * 1.4 + (rnd() < .3 ? 1.5 : 0), d => { g.fillStyle = d ? SHADE : col; g.beginPath(); p.forEach((q, k) => k ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fill(); }); }      // flecks
    for (let n = 0; n < 12; n++) { const [x, y] = low(), l = 6 + 10 * rnd(), col = pick(['#5a4028', '#45321f', '#7a5c34']), q = [rnd() - .5, rnd() - .5, rnd() - .5].map(v => v * 9), tw = Array.from({ length: 4 }, () => [rnd() * 2 - 1, rnd() < .5 ? -1 : 1, 2.5 + 4 * rnd()]); put(x, y, 40, rnd() * TAU, d => { g.strokeStyle = g.fillStyle = d ? SHADE : col; g.lineWidth = 1.1; g.beginPath(); g.moveTo(-l, q[0]); g.quadraticCurveTo(0, q[1], l, q[2]); for (const [u, v, w] of tw) { g.moveTo(u * l, q[1] * .4); g.lineTo(u * l + w * .7, q[1] * .4 + v * w); } g.stroke(); }); }      // small shreds of seaweed
    for (let n = 0; n < 88; n++) { const [x, y] = rnd() < .75 ? low() : [rnd() * S, rnd() * S], l = 11 + 13 * rnd(), b = (rnd() - .5) * 7, two = rnd() < .55 ? .10 + rnd() * .22 : 0, col = pick(['#8a5a34', '#9c6d42', '#7a4c2c', '#a98055', '#6b4530']); put(x, y, 30, rnd() * TAU, d => { g.strokeStyle = d ? SHADE : col; g.lineWidth = d ? 1.7 : 1.25; g.beginPath(); for (const e of two ? [-two / 2, two / 2] : [0]) { g.moveTo(-l, 0); g.quadraticCurveTo(0, b + e * l, l * Math.cos(e), l * Math.sin(e) * 2); } g.stroke(); if (!d) { g.strokeStyle = 'rgba(255,226,180,.28)'; g.lineWidth = .5; g.stroke(); } if (two) { g.lineWidth = 2.2; g.strokeStyle = d ? SHADE : '#4e3222'; g.beginPath(); g.moveTo(-l, 0); g.lineTo(-l + 2.4, 0); g.stroke(); } }); }      // pine needles, often two together
    for (let n = 0; n < 5; n++) { const x = rnd() * S, y = rnd() * S, l = 18 + 26 * rnd(), b = (rnd() - .5) * 26, col = pick(['#a08c6c', '#b5a585', '#94855f']); put(x, y, 60, rnd() * TAU, d => { g.strokeStyle = d ? SHADE : col; g.lineWidth = d ? 2.6 : 1.9; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, b, l, 0); g.stroke(); }); }      // grass
    return { bh, pics: out, sand: c };
  }
  function puddle(n) {
    const c = mk(PW, PH), k = c.getContext('2d'), im = k.createImageData(PW, PH), d = im.data, s = n * 37 + 5, drops = [], rnd = i => hash(s * 3.3 + i * 1.7);
    for (let i = 0, m = 13 + rnd(0) * 9; i < m; i++) { const a = rnd(i + 20) * TAU, q = PR * (1.35 + 1.5 * rnd(i + 50) ** 1.6), r = 1 + 4.2 * rnd(i + 80) ** 2.4; drops.push([Math.cos(a) * q * 1.35, Math.sin(a) * q * .92, r, .55 + .45 * rnd(i + 110)]); }
    { const a = rnd(3) * TAU; for (let i = 0; i < 6; i++) drops.push([Math.cos(a) * PR * (1.5 + i * .30) * 1.2 + 4 * rnd(i + 140), Math.sin(a) * PR * (1.5 + i * .30) * .8 + 4 * rnd(i + 150), 3.4 - i * .45, .9 - i * .08]); }      // a line of drops, from the hand that put it there
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const X = x - PW / 2, Y = y - PH / 2, grain = vn(x / 46 + s, y / 1.7 + s) - .5, lobe = vn(x / 26 + s, y / 17 + 60) - .5, fine = vn(x / 7 + s, y / 2.6 + 120) - .5, q = Math.hypot(X / 1.16, Y) / PR;
      let a = soft(1.34, 1.02, q + lobe * .62 + grain * .55 + fine * .12) * (.80 + .20 * soft(.5, 1.05, q)) * (.86 + .28 * (grain + .5));
      for (const [u, v, r, z] of drops) { const e = Math.abs(X - u), f = Math.abs(Y - v); if (e > r * 3.4 + 3 || f > r * 1.8 + 2) continue; a = Math.max(a, z * soft(1.25, .72, Math.hypot(e / 1.45, f) / r + grain * .75 + fine * .3)); }
      const p = (y * PW + x) * 4; d[p] = 142; d[p + 1] = 131; d[p + 2] = 119; d[p + 3] = 255 * clamp(a);
    }
    k.putImageData(im, 0, 0); return c;
  }
  return { TAU, clamp, soft, hash, vn, LONG, FINE, GAP, THICK, PW, PH, PR, saw, puddle };
  };
  const { TAU, clamp, soft, hash, vn, LONG, FINE, GAP, THICK, PW, PH, PR, saw, puddle } = MAKER(mk);
  let wood = null, sand = null;
  let work = null, forH = 0;
  const layout = h => { const rail = Math.round(clamp(h * (h > 600 ? .50 : .60), 170, 470)); return { rail, bh: (rail - GAP) / 2, rows: h > 600 ? 4 : 2 }; };
const wants = h => { const { bh } = layout(h); return wood && wood.bh === bh ? 0 : bh; };      // the height of the boards that are missing, or 0
  function finished(o) { wood = o; sand = o.sand; if (o.wet) puddles = o.wet; work = null; tiles.clear(); }      // finished work from the helper
  function warm(ms, h = innerHeight) {
    const bh = wants(h), t = performance.now(); if (!bh) { if (ms < 1e3) { puddles = puddles || []; if (puddles.length < 5) puddles.push(puddle(puddles.length)); } return true; } if (!work || forH !== bh) { work = saw(bh); forH = bh; }
    while (performance.now() - t < ms) { const o = work.next(); if (o.done) { finished(o.value); return true; } } return false;
  }

  // ---------- the picture ----------
  let cv, g, on = false, w, h, dpr, L, light, groups = [], cells = [], at = 0, v = 0, end = 0, press = null, last = 0, shown = 0, calm = false, close_, inset = 0, keys = 0, still = 0, bar = 0;
  // One find with its shadow and, when it is wet, the dark place on the wood below it. It dries from its thin edge to the middle.
  // ---------- the light on a find ----------
  // Each find has colours and heights. The sun, the open sky and the pale wood light it, in linear light. It throws a shadow on the wood and on itself; thin shells let some light through.
  const LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), OUT = Uint8ClampedArray.from({ length: 4097 }, (_, i) => 255 * (i / 4096) ** (1 / 2.2) + .5);
  function lit(o, turn, sun, raw) {
    const { S, H, C, gloss } = raw, hs = S >> 1, len = Math.hypot(sun[0], sun[1]), te = 1 / len, ca = Math.cos(turn), sa = Math.sin(turn), wx = -sun[0] / len, wy = -sun[1] / len, lx = wx * ca + wy * sa, ly = wy * ca - wx * sa;      // lx, ly: to the sun, in the picture of the find
    const lz = 1 / Math.sqrt(1 + len * len), lh = lz * len, hz = Math.sqrt((1 + lz) / 2), hh = lh / (2 * hz), dry = o.dry, wet = 1 - soft(0, .72, dry), bleach = soft(.35, 1, dry), shell = o.shell, chalk = shell ? .04 : .22, FULL = shell ? .74 : .70, OPEN = shell ? .27 : .36;
    let low = 0, top = 0; for (let i = 0; i < H.length; i++) if (C[i * 5 + 3] > .5) { if (H[i] < low) low = H[i]; if (H[i] > top) top = H[i]; } top -= low; const lift = shell && gloss > .06 ? low < 0 ? 1.25 : 1.75 - .55 * soft(38, 50, top) : 1; top *= lift; if (low < 0 || lift > 1) for (let i = 0; i < H.length; i++) if (C[i * 5 + 3] > 0) H[i] = (H[i] - low) * lift;
    // half-size heights for the shadows; -9: nothing here
    const B = new Float32Array(hs * hs).fill(-9), mean = [0, 0, 0]; let area = 0, thinA = 0;
    for (let y = 0; y < hs; y++) for (let x = 0; x < hs; x++) { const i = (y * 2) * S + x * 2; if (C[i * 5 + 3] > .5) { B[y * hs + x] = Math.max(H[i], H[i + 1], H[i + S], H[i + S + 1]); area++; thinA += Math.max(0, C[i * 5 + 4]); for (let k = 0; k < 3; k++) mean[k] += Math.min(255, C[i * 5 + k]); } }
    area = area || 1; thinA /= area; const reach = Math.min(110, top * len + 6), ray = (x, y, h, near) => { let v = 0; for (let s = near; s < reach; s += 1.6 + s * .10) { const X = (x + lx * s) * .5, Y = (y + ly * s) * .5; if (X < 0 || Y < 0 || X >= hs - 1 || Y >= hs - 1) { if ((X < 0 && lx <= 0) || (Y < 0 && ly <= 0) || (X >= hs - 1 && lx >= 0) || (Y >= hs - 1 && ly >= 0)) break; continue; } const b = B[(Y | 0) * hs + (X | 0)]; if (b < 0) continue; const q = (b - h - s * te) / (1.4 + s * .20) + .5; if (q > v) { v = q; if (v >= 1) return 1; } } return v; };
    // shade in low places: how far a point is below the mean height around it
    const soften = (a, w, h, r) => { const t = new Float32Array(a.length); for (let n = 0; n < 2; n++) { for (let y = 0; y < h; y++) { let v = 0; for (let x = -r; x < w; x++) { if (x + r < w) v += a[y * w + x + r]; if (x - r - 1 >= 0) v -= a[y * w + x - r - 1]; if (x >= 0) t[y * w + x] = v / (2 * r + 1); } } for (let x = 0; x < w; x++) { let v = 0; for (let y = -r; y < h; y++) { if (y + r < h) v += t[(y + r) * w + x]; if (y - r - 1 >= 0) v -= t[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = v / (2 * r + 1); } } } return a; };
    const near = soften(B.map(v => Math.max(0, v)), hs, hs, 3), own = new Float32Array(hs * hs); for (let y = 0; y < hs; y++) for (let x = 0; x < hs; x++) { const b = B[y * hs + x]; if (b >= 0) own[y * hs + x] = ray(x * 2 + 1, y * 2 + 1, b + .5, 3); }
    soften(own, hs, hs, 1);
    const c = mk(S), k = c.getContext('2d'), im = k.createImageData(S, S), d = im.data, ox = (hash(o.r.s) - .5) * .14, oy = (hash(o.r.s + 1) - .5) * .14, wr = .66 * wet, wk = soft(0, .3, wet), SUNC = [1.06, 1, .92], SKY = [.90, .98, 1.10], pale = shell ? .13 : o.pale ? .12 : .40, wetc = shell ? [.72, .70, .68] : [.62, .58, .515], mix = bleach * pale;
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
      const i = y * S + x, j = i * 5, a = C[j + 3]; if (!a) continue; const p = i * 4, z = H[i], T = C[j + 4], cut = T < 0, thin = cut ? 0 : T, at_ = q => C[q * 5 + 3] > .3 && C[q * 5 + 4] >= 0 ? H[q] : z;
      const dx = cut ? 0 : (at_(i - 1) - at_(i + 1)) * .5, dy = cut ? 0 : (at_(i - S) - at_(i + S)) * .5, nz = 1 / Math.sqrt(1 + dx * dx + dy * dy), nx = dx * nz, ny = dy * nz, m = (y >> 1) * hs + (x >> 1), sh = 1 - own[m], ao = 1 - .42 * soft(0, 9, near[m] - z) , side = nx * lx + ny * ly;
      const wd = Math.hypot((x / S) - .5 - ox, (y / S) - .5 - oy), W = wk * (1 - soft(wr - .15, wr + .06, wd)), wrap = chalk + thin * .22, raw = side * lh + nz * lz, sunny = Math.max(0, (raw + wrap) / (lz + wrap)) * sh;
      const sky = OPEN * (.62 + .38 * nz) * ao, wood = .10 * (1 - nz) * (1 - .5 * W), through = thin * .34 * (.35 + .65 * sh) * Math.max(0, 1.1 - Math.max(0, raw / lz)), G = gloss * (1 - (gloss > 1.5 ? .1 : .6) * bleach) * (1 - W) + W * (shell ? 1.25 : .55), h = Math.max(0, side * hh + nz * hz);
      const fr = (1 - nz) ** 2.5 * .16 * G, s0 = G > 0 && h > .8 ? (h ** 22 * .075 + h ** (90 + 260 * W) * (.42 + .55 * W)) * G * sh : 0, sp = gloss > 1.5 ? .26 * (1 - Math.exp(-s0 / .26)) : s0;
      for (let q = 0; q < 3; q++) { let v = Math.min(255, C[j + q]); v += ([250, 246, 238][q] - v) * mix; let A = LIN[v | 0]; A *= 1 - W * (1 - wetc[q]); let L = A * (SUNC[q] * FULL * Math.min(1.45, sunny) + SKY[q] * sky + wood) + A * A * through + SUNC[q] * sp + SKY[q] * fr; if (L > .74) L = .74 + .26 * (1 - Math.exp((.74 - L) / .26)); d[p + q] = OUT[Math.min(4096, L * 4096) | 0]; }
      d[p + 3] = 255 * a * (1 - Math.max(0, thin) * .16);
    }
    k.putImageData(im, 0, 0);
    // The shadow on the wood: dark and sharp where the find touches the wood, soft and pale far away. A thin shell gives it some of its own colour.
    const M = 80, n = (S + M * 2) >> 1, sum = new Float32Array(n * n), touch = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * 2 + 1 - M, Y = y * 2 + 1 - M, bx = X >> 1, by = Y >> 1, on = bx >= 0 && by >= 0 && bx < hs && by < hs && B[by * hs + bx] >= 0; touch[y * n + x] = on ? 1 : 0; sum[y * n + x] = on ? 1 : ray(X, Y, 0, 1); }
    soften(touch, n, n, 2); soften(sum, n, n, 1); const e = mk(n), g2 = e.getContext('2d'), si = g2.createImageData(n, n), t = thinA * .55, col = [34, 30, 36].map((v, q) => v + (mean[q] / area * .62 - v) * t), sd = si.data;
    for (let i = 0; i < n * n; i++) { const v = 1 - (1 - .47 * (1 - .25 * t) * Math.min(1, sum[i])) * (1 - .50 * soft(.05, .9, touch[i])); if (v < .004) continue; sd[i * 4] = col[0]; sd[i * 4 + 1] = col[1]; sd[i * 4 + 2] = col[2]; sd[i * 4 + 3] = 255 * v; }
    g2.putImageData(si, 0, 0); return { pic: c, dark: e, part: (S + M * 2) / S };
  }
  function stamp(c, sharp) {
    if (sharp) {
      const l = lit(c.o, c.a, light.sun, c.raw || rawFind(c.o.f)), d = c.R * 256 / 98, size = d * l.part, q = mk(Math.ceil(size * dpr)), k = q.getContext('2d'), D = q.width, wet = 1 - soft(0, .72, c.o.dry); k.imageSmoothingQuality = 'high'; k.translate(D / 2, D / 2); k.rotate(c.a);
      if (wet > .01) { const away = 4e3; k.shadowColor = `rgba(38,34,30,${.10 * wet})`; k.shadowBlur = 9 * dpr; k.shadowOffsetX = away; k.setTransform(1, 0, 0, 1, D / 2 - away, D / 2 + dpr); k.rotate(c.a); k.drawImage(l.pic, -d * dpr / 2, -d * dpr / 2, d * dpr, d * dpr); k.shadowColor = 'transparent'; k.shadowOffsetX = 0; k.setTransform(1, 0, 0, 1, D / 2, D / 2); k.rotate(c.a); }   // the damp wood
      k.drawImage(l.dark, -D / 2, -D / 2, D, D); k.drawImage(l.pic, -d * dpr / 2, -d * dpr / 2, d * dpr, d * dpr);
      if (c.img) { c.old = c.img; c.oldSize = c.size; c.mix = 0; } c.img = q; c.size = size; c.sharp = true; c.raw = null; return;
    }
    const d = c.R * 256 / 98, m = 16, q = mk(Math.ceil((d + m * 2) * dpr)), k = q.getContext('2d'), a = mk(Math.ceil(d * dpr)), p = a.getContext('2d'), D = a.width, dry = c.o.dry, wet = 1 - soft(.0, .72, dry), bleach = soft(.35, 1, dry), pic = c.o.pic(sharp), shell = c.o.shell;
    p.imageSmoothingQuality = 'high'; p.translate(D / 2, D / 2); p.rotate(c.a); p.drawImage(pic, -D / 2, -D / 2, D, D); p.setTransform(1, 0, 0, 1, 0, 0);
    p.globalCompositeOperation = 'source-atop'; p.fillStyle = shell ? `rgba(250,244,234,${.13 * bleach})` : `rgba(250,246,238,${(c.o.pale ? .12 : .40) * bleach})`; p.fillRect(0, 0, D, D);
    if (wet > .01) {
      const b = mk(D), e = b.getContext('2d'); e.drawImage(a, 0, 0); e.globalCompositeOperation = 'saturation'; e.fillStyle = shell ? 'hsla(20,40%,50%,.01)' : 'hsla(0,0%,50%,.20)'; e.fillRect(0, 0, D, D); e.globalCompositeOperation = 'multiply'; e.fillStyle = shell ? '#c9c4be' : '#cdc8bc'; e.fillRect(0, 0, D, D);
      // a film of water: a soft shine on the side of the sun
      e.globalCompositeOperation = 'screen'; const f = e.createRadialGradient(D * .37, D * .34, 0, D * .37, D * .34, D * .30); f.addColorStop(0, `rgba(235,245,250,${.20 * wet})`); f.addColorStop(.5, `rgba(225,238,245,${.08 * wet})`); f.addColorStop(1, 'rgba(225,238,245,0)'); e.fillStyle = f; e.fillRect(0, 0, D, D);
      e.globalCompositeOperation = 'destination-in'; e.save(); e.translate(D / 2, D / 2); e.rotate(c.a); e.drawImage(pic, -D / 2, -D / 2, D, D); e.restore();
      const r = D * .66 * wet, x = D * (.5 + (hash(c.o.r.s) - .5) * .14), y = D * (.5 + (hash(c.o.r.s + 1) - .5) * .14), n = e.createRadialGradient(x, y, Math.max(0, r - D * .15), x, y, r + D * .06); n.addColorStop(0, '#000'); n.addColorStop(.55, 'rgba(0,0,0,.62)'); n.addColorStop(1, 'rgba(0,0,0,0)'); if (wet < .985) { e.fillStyle = n; e.fillRect(0, 0, D, D); }
      p.globalAlpha = soft(0, .3, wet); p.drawImage(b, 0, 0); p.globalAlpha = 1;
      const s = m * dpr, away = 4e3; k.shadowColor = `rgba(38,34,30,${.10 * wet})`; k.shadowBlur = 9 * dpr; k.shadowOffsetX = away; k.drawImage(a, s - away, s + dpr); k.shadowOffsetX = 0;   // the damp wood
    }
    const s = m * dpr, [sx, sy] = light.sun; k.shadowColor = 'rgba(40,35,36,.40)'; k.shadowBlur = 2.6 * dpr; k.shadowOffsetX = sx * 1.5 * dpr; k.shadowOffsetY = sy * 1.5 * dpr; k.drawImage(a, s, s); k.shadowColor = 'transparent'; k.drawImage(a, s, s);
    c.img = q; c.size = d + m * 2; c.sharp = sharp;
  }
  // In a group, the newest session is first, and each session goes from large to small. Finds that came to the deck less than SESSION minutes apart are one session.
  // Each find goes to the free place that is nearest to the start, on one of the two boards, so the small ones fill the space beside the large ones.
  const SESSION = 45, AIR = 2.5;
  function arrange() {
    const { rail, rows } = L, cell = (rail - GAP - THICK * 2) / rows, room = L.bh - THICK; let x = Math.max(24, w * .06); cells = []; tiles.clear();
    for (const G of groups) {
      const big = Math.max(...G.list.map(o => o.rad)), list = [...G.list].sort((a, b) => (b.r.t || 0) - (a.r.t || 0)); let n = 0; list.forEach((o, i) => { if (i && (list[i - 1].r.t || 0) - (o.r.t || 0) > SESSION) n++; o.part = n; }); list.sort((a, b) => a.part - b.part || b.rad - a.rad || a.r.s - b.r.s);
      const lie = [[], []]; let x1 = x; G.x0 = x; G.less = 0;
      // Wing shells stand in straight lines, all upright. In each session, the pairs are on the upper board and the single wings are on the lower board.
      if (G.kind === 'Wing shells') {
        const per = Math.max(1, rows >> 1), size = o => Math.max(cell * .24, o.rad / big * cell * .45);
        for (let n = 0, m = list[list.length - 1].part; n <= m; n++) {
          if (n) x1 += cell * .22; const from = x1;
          for (const b of [0, 1]) { const row = list.filter(o => o.part === n && !o.f.pair === !!b); let q = from; for (let i = 0; i < row.length; i += per) { const col = row.slice(i, i + per), R = Math.max(...col.map(size)); if (i) q += AIR; col.forEach((o, k) => cells.push({ o, G, R: size(o), a: upright(o.f) + (hash(o.r.s + 5) - .5) * .12, x: q + R, y: L.y + b * (L.bh + GAP) + 3 + (room - 3) * (k + .5) / per, img: null, al: 0 })); q += R * 2; } x1 = Math.max(x1, q); }
        }
      } else for (const o of list) {
        const R = Math.max(cell * .24, o.rad / big * cell * .45), lo = R + 3, hi = room - R - 2; let best = null;
        for (let b = 0; b < 2; b++) for (let k = 0; k <= 16; k++) { const y = lo + (hi - lo) * k / 16; let px = x + R; for (let q = lie[b].length - 1, m = 0; q >= 0 && m < 30; q--, m++) { const c = lie[b][q], d = R + c.R + AIR, v = Math.abs(y - c.y); if (v < d) px = Math.max(px, c.x + Math.sqrt(d * d - v * v)); } if (!best || px < best.x - .01) best = { x: px, y, b }; }
        lie[best.b].push({ x: best.x, y: best.y, R }); x1 = Math.max(x1, best.x + R);
        cells.push({ o, G, R, a: (hash(o.r.s + 5) - .5) * 1.1, x: best.x, y: L.y + best.b * (L.bh + GAP) + best.y, img: null, al: 0 });
      }
      G.x1 = x1; x = x1 + 46;
    }
    end = Math.max(0, x - 46 + 24 - w);
  }
  let rest = 0;
  function step(dt) {
    if (!press) { if (keys) v += (keys * 1500 - v) * Math.min(1, dt * 6); at += v * dt; v *= Math.exp(-dt * (keys ? 0 : 1.25)); if (Math.abs(v) < 4 && !keys) v = 0; const over = at < 0 ? at : at > end ? at - end : 0; if (over) { v *= Math.exp(-dt * 14); at -= over * Math.min(1, dt * 11); } }
    const lo = at - 150, hi = at + w + 150, t = performance.now(), slow = Math.abs(v) < 520; let next = null, best = 1e9; still = Math.abs(v) < 20 && !press ? still + 1 : 0;
    glide(dt); for (const c of cells) { if (c.free) { if (!c.img) stamp(c, false); c.al = 1; if (c.old && (c.mix += dt * 3.5) >= 1) c.old = null; continue; } if (c.old && (c.mix += dt * 3.5) >= 1) c.old = null; if (c.x < lo - w * 2 || c.x > hi + w * 2) { c.img = c.old = c.raw = null; c.sharp = false; c.al = 0; continue; } if (c.x < lo || c.x > hi) { if (!c.sharp && c.x > lo - w && c.x < hi + w) { const far = 1e4 + Math.abs(c.x - at - w / 2); if (still > 14 && far < best) { best = far; next = c; } } continue; } if (!c.img && performance.now() - t < 9) stamp(c, false); if (c.img) { c.al = Math.min(1, c.al + dt * 6); if (!c.sharp && slow) { const far = Math.abs(c.x + v * .35 - at - w / 2) * (c.raw ? 0 : 1); if (far < best) { best = far; next = c; } } } }
    // One find gets its real light at a time, in two steps with frames between them, so the deck glides on
    if (next && ++rest > (still > 5 ? 1 : 2)) { rest = 0; if (next.raw) { stamp(next, true); if (best > 9e3) next.old = null; } else next.raw = rawFind(next.o.f); }
  }
  // ---------- water in the wood ----------
  // A wet find leaves a damp patch that goes along the grain, and drops around it. All of it is one dark layer, so patches that meet do not become darker. It dries with the finds.
  const TILE = 480, FIN = 1.25; let puddles = null, tiles = new Map();
  // Water that goes over the front edge and down the side of the board
  function drip(k, x, y0, y1, s, a) {
    for (let i = 0, n = 1 + hash(s) * 1.7 | 0; i < n; i++) {
      const X = x + (hash(s + i * 5 + 1) - .5) * 30, wide = 2.2 + 3.4 * hash(s + i * 5 + 2), end = y1 - THICK * .7 * hash(s + i * 5 + 3), edge = y1 - THICK;
      for (const [grow, z] of [[2.1, .22], [1.45, .34], [1, .5]]) { const q = wide * grow, f = k.createLinearGradient(0, y0, 0, end + 2); f.addColorStop(0, 'rgba(142,131,119,0)'); f.addColorStop(.45, `rgba(142,131,119,${z * a})`); f.addColorStop(1, `rgba(142,131,119,${z * a * .8})`); k.fillStyle = f; k.beginPath(); k.moveTo(X - q * 1.5, y0); k.bezierCurveTo(X - q * .9, edge - 2, X - q * .45, edge, X - q * .5, end - q * .4); k.quadraticCurveTo(X, end + q * .7, X + q * .5, end - q * .4); k.bezierCurveTo(X + q * .45, edge, X + q * .9, edge - 2, X + q * 1.5, y0); k.fill(); }   // wide where it leaves the wood, thin on the side
    }
  }
  function damp(n) {
    if (tiles.has(n)) return tiles.get(n); const x0 = n * TILE, near = cells.filter(c => c.o.dry < .8 && c.x > x0 - 150 && c.x < x0 + TILE + 150); let t = null;
    if (near.length) {
      puddles = puddles || []; while (puddles.length < 5) puddles.push(puddle(puddles.length)); t = mk(TILE * FIN, L.rail * FIN); const k = t.getContext('2d'); k.scale(FIN, FIN);
      for (const b of [0, 1]) {
        const top = b * (L.bh + GAP); k.save(); k.beginPath(); k.rect(0, top + 2, TILE, L.bh - 3); k.clip();
        for (const c of near) { const y = c.y - L.y; if ((y > L.bh + GAP / 2 ? 1 : 0) !== b) continue; const s = c.o.r.s % 9973, wet = soft(.80, .10, c.o.dry), q = c.R / PR * (.78 + .22 * wet) * (.92 + .22 * hash(s + 4)), x = c.x - x0, foot = top + L.bh - THICK;
          k.save(); k.beginPath(); k.rect(0, top, TILE, L.bh - THICK - .5); k.clip(); k.globalAlpha = wet; k.translate(x, y); k.scale(hash(s) > .5 ? q : -q, hash(s + 1) > .5 ? q : -q); k.drawImage(puddles[hash(s + 2) * 5 | 0], -PW / 2, -PH / 2); k.restore(); k.globalAlpha = 1;
          if (foot - y < c.R + 12 && wet > .25) drip(k, x, y + c.R * .6, top + L.bh - 1, s, soft(.25, .8, wet)); }
        k.restore();
      }
    }
    if (tiles.size > 24) tiles.clear(); tiles.set(n, t); return t;
  }
  function draw() {
    const { rail, bh, y } = L, [sx, sy] = light.sun; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    { const S = 720, far = at * .80; for (let a = -(((far % S) + S) % S); a < w; a += S) for (let b = -60; b < h; b += S) g.drawImage(sand, a, b, S + .5, S + .5); }   // the sand is farther away, so it moves slower
    loose(true);
    // the shadow of the railing on the sand
    { const o = 34 + 44 * (sy - .5), e = 26, a = y + o, b = y + rail + o, f = g.createLinearGradient(0, a - e, 0, b + e), n = (b - a + 2 * e), c = 'rgba(62,58,74,', q = e * 2 / n; f.addColorStop(0, c + '0)'); f.addColorStop(q * .5, c + '.24)'); f.addColorStop(q, c + '.47)'); f.addColorStop(1 - q, c + '.47)'); f.addColorStop(1 - q * .5, c + '.24)'); f.addColorStop(1, c + '0)'); g.fillStyle = f; g.fillRect(0, a - e, w, n); }
    g.fillStyle = 'rgba(28,24,23,.74)'; g.fillRect(0, y + 7, w, rail - 8.5);   // it is dark between the boards
    for (const b of [0, 1]) { const off = b * LONG * .43 + 200, first = Math.floor((at + off) / LONG), yy = y + b * (bh + GAP); for (let i = first; i * LONG - off - at < w; i++) { const p = wood.pics[((i + b * 2) % 4 + 4) % 4], x = i * LONG - off - at, flip = hash(i + b * 7) > .5; g.save(); g.translate(x, yy + (hash(i * 3 + b) - .5) * 1.6); if (flip) { g.translate(LONG, 0); g.scale(-1, 1); } g.drawImage(p, 1, 0, LONG - 2, bh); g.restore(); } }
    g.globalCompositeOperation = 'multiply'; for (let n = Math.floor(at / TILE); n * TILE < at + w; n++) { const t = damp(n); if (t) g.drawImage(t, n * TILE - at, y, TILE, rail); } g.globalCompositeOperation = 'source-over';
    for (const c of cells) if (c.img && !c.up && !c.free) { const x = c.x - at; if (x < -90 || x > w + 90) continue; if (c.old) { g.globalAlpha = c.al; g.drawImage(c.old, x - c.oldSize / 2, c.y - c.oldSize / 2, c.oldSize, c.oldSize); } g.globalAlpha = c.old ? c.al * clamp(c.mix) : c.al; g.drawImage(c.img, x - c.size / 2, c.y - c.size / 2, c.size, c.size); } g.globalAlpha = 1;
    loose(false);
    // the time of day colours all of it
    const [a, b, c] = light.tint, m = Math.max(a, b, c); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${255 * a / m | 0},${255 * b / m | 0},${255 * c / m | 0})`; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    // how many: above each group. The number stays on the screen while you see its group.
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 27px ui-rounded,Digits,system-ui,sans-serif'; g.fillStyle = '#5a3d28'; g.shadowColor = 'rgba(255,250,238,.42)'; g.shadowBlur = 6 * dpr;
    for (const G of groups) { const x0 = G.x0 - at, x1 = G.x1 - at; if (x1 < -30 || x0 > w + 30) continue; const half = Math.min(30, (x1 - x0) / 2), x = clamp((Math.max(x0, 0) + Math.min(x1, w)) / 2, x0 + half, x1 - half); { const n = G.list.length - G.less; if (n) { g.fillText(n, x, y - 27); g.fillText(n, x, y - 27); } } } { const n = groups.reduce((q, G) => q + G.list.length - G.less, 0), ty = Math.max(inset + 34, y - 92); g.font = '300 46px ui-rounded,Digits,system-ui,sans-serif'; g.fillText(n, w / 2, ty); g.fillText(n, w / 2, ty); }   // all of them
    g.shadowBlur = 0; g.shadowColor = 'transparent';
    if (long()) { const [x, y1, len, k] = track(); g.lineCap = 'round'; for (const [col, wide, a, b] of [['rgba(90,61,40,.24)', 3, x, x + len], ['#5a3d28', bar ? 8 : 5, x + (len - k) * clamp(at / end), x + (len - k) * clamp(at / end) + k]]) { g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); g.moveTo(a, y1); g.lineTo(b, y1); g.stroke(); } }
  }
  // a line below the railing to move very fast; only when there is much to see
  const long = () => end > w * 1.5, track = () => { const len = Math.min(w - 80, 420), x = (w - len) / 2; return [x, L.y + L.rail + (h - L.y - L.rail) * .58, len, Math.max(34, len * w / (end + w))]; };
  function frame(now) { if (!on) return; const dt = Math.min(.034, Math.max(.001, (now - last) / 1000)); last = now; if (!LOOK.on || fresh > 0) { fresh -= dt; step(dt); draw(); } requestAnimationFrame(frame); }
  // ---------- take a find off the deck ----------
  // Pull a find up or down (or hold it for a moment), and it comes with your finger. On the sand it stays until you leave the deck; then the sea has it. You can also put it back on the wood.
  // c.free: { to: 'hand', 'sand' or 'home', x, y, s (size) }. x is on the screen; on the sand it is a place on the sand, which moves slower.
  const FAR = .80, SMALL = .84; let away_ = () => { };
  const where = c => c.free ? [c.free.x - (c.free.to === 'sand' ? at * FAR : 0), c.free.y, c.free.s] : [c.x - at, c.y, 1];
  function hit(x, y) { let c = null, best = 1e9; for (const q of cells) { if (!q.img || (q.free && q.free.to !== 'sand')) continue; const [X, Y, k] = where(q), d = Math.hypot(X - x, Y - y) - q.R * k; if (d < 7 && d < best) { best = d; c = q; } } return c; }
  function take(p) { const c = p.hit, [x, y, s] = where(c); c.free = { to: 'hand', x, y, s, dx: x - p.x0, dy: y - p.y0 }; p.held = c; v = 0; }
  function let_(p) {
    const c = p.held, f = c.free, a = L.y - c.R * .55, b = L.y + L.rail + c.R * .35, wood = f.y > a && f.y < b;
    if (wood) f.to = 'home'; else { f.x += at * FAR; f.to = 'sand'; f.x = clamp(f.x, at * FAR + c.R, at * FAR + w - c.R); const top = L.y - c.R * .95, low = L.y + L.rail + c.R * .95; f.go = f.y < L.y + L.rail / 2 ? clamp(f.y, inset + c.R, Math.max(inset + c.R, top)) : clamp(f.y, low, Math.max(low, h - c.R - 8)); }
    if (!!c.gone !== !wood) { c.gone = !wood; c.G.less = (c.G.less || 0) + (wood ? -1 : 1); away_(c.o.r, !wood); }
  }
  function glide(dt) {
    if (press && press.hit && !press.held && press.far < 8 && performance.now() - press.at > 380) take(press);
    for (const c of cells) { const f = c.free; if (!f) continue; const k = 1 - Math.exp(-dt * 13); f.s += ((f.to === 'hand' ? 1.16 : f.to === 'sand' ? SMALL : 1) - f.s) * k; if (f.to === 'sand') f.y += (f.go - f.y) * k; if (f.to === 'home') { f.x += (c.x - at - f.x) * k; f.y += (c.y - f.y) * k; if (Math.hypot(c.x - at - f.x, c.y - f.y) < .6) c.free = null; } }
  }
  function loose(to) {
    for (const c of cells) if (c.free && c.img && !c.up && (c.free.to === 'sand') === to) { const [x, y, s] = where(c), z = c.size * s, up = clamp((s - (to ? SMALL : 1)) / .16); if (up > .03) { const [a, b] = light.sun, f = g.createRadialGradient(x + a * 26 * up, y + b * 26 * up, c.R * .35, x + a * 26 * up, y + b * 26 * up, c.R * 1.25); f.addColorStop(0, `rgba(44,36,36,${.34 * up})`); f.addColorStop(1, 'rgba(44,36,36,0)'); g.fillStyle = f; g.fillRect(x - 200, y - 200, 400, 400); } g.drawImage(c.img, x - z / 2, y - z / 2, z, z); }
  }
  // ---------- look at one find ----------
  // A tap lifts a find from the wood (look.js). The deck behind it is not sharp, and it does not move until the find is back.
  let fresh = 0;
  function look(x, y) {
    const c = hit(x, y); if (!c || LOOK.on) return false; const [X, Y, k] = where(c);
    const o = c.o, d = cv.parentNode, f = { raw: rawFind(o.f, 2), size: c.R * k, x: X, y: Y, a: c.a, sun: light.sun, tint: light.tint, dry: o.dry, shell: o.shell, pale: o.pale, oil: [(hash(o.r.s) - .5) * .14, (hash(o.r.s + 1) - .5) * .14], leave: () => d.classList.remove('look'), done: () => { c.up = false; fresh = .3; } }; f.gloss = f.raw.gloss;
    if (!LOOK.open(d.querySelector('#look'), f)) return false; c.up = true; fresh = .05; v = 0; d.classList.add('look'); return true;
  }
  // ---------- touch ----------
  function seek(x) { const [a, , len, k] = track(); at = clamp((x - a - k / 2) / (len - k)) * end; v = 0; }
  function down(e) { if (press) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } press = { id: e.pointerId, x: e.clientX, t: e.timeStamp, v: 0, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, far: 0, calm: Math.abs(v) < 90, at: performance.now() }; press.hit = press.calm ? hit(e.clientX, e.clientY) : null; if (long() && Math.abs(e.clientY - track()[1]) < 24) { press.bar = true; bar = 1; seek(e.clientX); } else press.old = v; v = 0; }
  function move(e) { if (!press || e.pointerId !== press.id) return; press.far = Math.max(press.far, Math.hypot(e.clientX - press.x0, e.clientY - press.y0)); if (press.bar) return seek(e.clientX);
    if (press.hit && !press.held && !press.way && press.far >= 8) { const a = Math.abs(e.clientX - press.x0), b = Math.abs(e.clientY - press.y0); if (b > a * 1.1 || press.hit.free) take(press); else press.way = 1; }   // up or down: you take the find; to the side: the deck glides
    if (press.held) { const f = press.held.free; f.x = e.clientX + f.dx; f.y = e.clientY + f.dy; press.x = e.clientX; press.t = e.timeStamp; return; } const d = press.x - e.clientX, dt = Math.max(1, e.timeStamp - press.t); press.v = .45 * press.v + .55 * d / dt * 1000; press.x = e.clientX; press.t = e.timeStamp; at += d * (at < 0 || at > end ? .35 : 1); }
  function up(e) { if (!press || e.pointerId !== press.id) return; const p = press; press = null; bar = 0; if (p.bar) return; if (p.held) { if (p.far >= 8) return let_(p); const f = p.held.free; if (p.held.gone) { f.x += at * FAR; f.to = 'sand'; f.go = f.go || f.y; } else f.to = 'home'; return; } if (e.type === 'pointerup' && p.calm && p.far < 8 && e.timeStamp - p.t0 < 400 && look(e.clientX, e.clientY)) return; v = e.timeStamp - p.t < 90 ? p.v : 0; if (v * p.old > 0) v += p.old * .7; v = clamp(v, -9000, 9000); }   // swipes in the same direction add up
  function wheel(e) { e.preventDefault(); const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 24 : 1); v = clamp(v + d * 7, -9000, 9000); }
  function key(e) { if (!on || LOOK.on) return; const k = e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : 0; if (e.type === 'keyup') { if (k === keys) keys = 0; return; } if (k) { keys = k; e.preventDefault(); } if (e.code === 'Home') { at = v = 0; } if (e.code === 'End') { at = end; v = 0; } }
  addEventListener('keydown', key); addEventListener('keyup', key);
  function size() { inset = Math.max(0, parseFloat(getComputedStyle(cv.parentNode.querySelector('.close')).top) - 16) || 0; w = cv.clientWidth || innerWidth; h = cv.clientHeight || innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = w * dpr | 0; cv.height = h * dpr | 0; warm(1e9, h); L = layout(h); L.y = Math.round((h - L.rail) * .52); }
  addEventListener('resize', () => { if (on) { LOOK.stop(); cv.parentNode.classList.remove('look'); const k = at / (end || 1); const off = cells.filter(c => c.gone).map(c => c.o.r); size(); arrange(); at = k * end; press = null; for (const c of cells) if (off.includes(c.o.r)) { c.gone = true; c.G.less++; const y = L.y + L.rail + c.R; c.free = { to: 'sand', x: at * FAR + c.R + hash(c.o.r.s) * (w - 2 * c.R), y, go: y, s: SMALL }; } } });
  return {
    warm, wants, take: finished, maker: MAKER, get state() { return { at, v, end, cells, groups, L, on }; },
    // It opens at the group with the newest find.
    // away(r, true): the find is on the sand; false: it is on the wood again
    open(canvas, list, sun, away) {
      away_ = away; fresh = 0;
      cv = canvas; g = cv.getContext('2d'); groups = list; light = sun; press = null; keys = v = still = 0; size(); arrange(); let best = null, t = 0; for (const G of groups) for (const o of G.list) if ((o.r.t || 0) > t) { t = o.r.t; best = G; } at = best ? clamp(best.x0 - w * .12, 0, end) : 0;
      cv.onpointerdown = down; cv.onpointermove = move; cv.onpointerup = cv.onpointercancel = up; cv.onwheel = wheel; on = true; last = performance.now(); step(.016); draw(); requestAnimationFrame(frame);
    },
    back: () => LOOK.back(),
    shut() { LOOK.stop(); cv.parentNode.classList.remove('look'); on = false; press = null; cells = []; groups = []; tiles.clear(); }
  };
})();

// The deck: a grey, sun-bleached wooden railing over dry sand, seen from above. All your finds lie on it to dry, in groups, and you swipe along it.
// open(canvas, groups, light, close) shows it. groups: [{ kind, list: [{ r, rad, pic, dry, shell }] }], dry: 0 = wet, 1 = dry and bleached. warm(ms) prepares the wood while nothing else happens.
const DECK = (() => {
  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, mk = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  // smooth noise from a table; it repeats after 256 steps
  const T = new Float32Array(65536); { let s = 7; for (let i = 0; i < 65536; i++) T[i] = (s = s * 16807 % 2147483647) / 2147483647; }
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), p = (j & 255) << 8, q = (j + 1 & 255) << 8, m = i & 255, n = i + 1 & 255; return (T[p | m] * (1 - u) + T[p | n] * u) * (1 - v) + (T[q | m] * (1 - u) + T[q | n] * u) * v; };
  const LONG = 1180, FINE = 1.6, GAP = 5;   // length of one board, picture points for each pixel, gap between the boards
  let wood = null, sand = null;

  // ---------- old wood ----------
  // Rain takes away the soft part of the wood, so the hard lines of the grain stand up, pale grey, with dark cracks between them.
  function* saw(bh) {
    const W = LONG * FINE | 0, H = bh * FINE | 0, out = [];
    for (let n = 0; n < 3; n++) {
      const c = mk(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data, s = n * 41 + 3, knots = Array.from({ length: 2 + n % 2 }, (_, i) => [LONG * (.14 + .72 * hash(s + i * 3.1)), bh * (.18 + .64 * hash(s + i * 5.7)), 5 + 7 * hash(s + i * 9.3)]);
      let up = new Float32Array(W), now = new Float32Array(W); const warm = (hash(s) - .5) * 8;
      for (let j = 0; j < H; j++) {
        const y = j / FINE, rim0 = Math.min(y, bh - y);
        for (let i = 0; i < W; i++) {
          const x = i / FINE, rim = rim0 - 2.6 * soft(.45, .9, vn(x / 17 + s, y < 30 ? 5 : 90)) - .9 * vn(x / 3 + s, 33); let v = y + (vn(x / 260 + s, y / 90) - .5) * 17 + (vn(x / 120, y / 30 + s) - .5) * 2.2, eye = 0, ring = 0;
          for (const [kx, ky, kr] of knots) { const a = (x - kx) / 2.1, b = y - ky, q = (a * a + b * b) / (kr * kr); if (q < 14) { v += (b < 0 ? -1 : 1) * kr * 1.5 * Math.exp(-q * .42) * Math.min(1, Math.abs(b) / 2); const e = Math.exp(-q * 2.2); if (e > eye) { eye = e; ring = Math.sqrt(q) * kr; } } }
          const lines = vn(x / 420 + s, v / 2.7), wide = vn(x / 600, v / 11 + s), fibre = vn(x / 38, v / .55 + s), fuzz = vn(x / 9 + s, y / .7), chip = vn(x / 3.1 + s, y / 1.25 + 60), torn = vn(x / 26 + s, v / 1.5 + 120), pit = soft(.80, .93, vn(x / 7 + 11, v / 1.9 + s)), cr2 = Math.abs(vn(x / 120 + s, v / 2.6 + 200) - .5), split = soft(.52, .74, vn(x / 60 + 70, v / 9 + s)) * (1 - soft(.004, .040, cr2)), cr = Math.abs(vn(x / 330 + 90, v / 6.2 + s) - .5), where = soft(.58, .80, vn(x / 150 + 30, v / 14 + s));
          let h = lines * .42 + fibre * .22 + fuzz * .20 + wide * .30 + (chip - .5) * .22 + Math.max(0, torn - .55) * .55 - pit * .13 - split * .40; const crack = where * (1 - soft(.004, .034, cr)); h -= crack * .62;
          if (eye > .02) h = h * (1 - eye * .7) + eye * (.24 + .22 * Math.sin(ring * 2.1 + fuzz * 2));
          h += (Math.min(0, rim - 3)) * .10 + Math.min(0, Math.min(x, LONG - x) - 2.5) * .12; now[i] = h;
          const light = j ? clamp((h - up[i]) * 1.02 + (i ? (h - now[i - 1]) * .85 : 0), -.52, .42) : 0, stain = vn(x / 95 + s, y / 42 + 9), k = clamp(.46 + h * .50) * (1 + light) * (.78 + .42 * stain) * (1 - crack * .46) * (1 - split * .34) * (1 - pit * .07) * (1 - eye * .30), o = (j * W + i) * 4;
          d[o] = 208 * k + warm + (stain - .5) * 7 + eye * 9; d[o + 1] = 205 * k + warm * .7 + eye * 2; d[o + 2] = 199 * k - 1; d[o + 3] = 255 * clamp(rim * 1.4 + 1.2 + (fuzz - .5)) * clamp(Math.min(x, LONG - x) * 1.6);
        }
        [up, now] = [now, up]; if (!(j % 6)) yield;
      }
      g.putImageData(im, 0, 0); g.scale(FINE, FINE);
      // screws, a little rusty, with a dark run of water beside them
      for (const x of [17, LONG / 2, LONG - 17]) for (const y of [bh * .22, bh * .78]) { const a = x + (hash(x + y + n) - .5) * 4, b = y + (hash(x - y + n) - .5) * 4;
        const f = g.createRadialGradient(a, b, 1, a, b, 15); f.addColorStop(0, 'rgba(66,48,36,.55)'); f.addColorStop(.35, 'rgba(84,66,52,.24)'); f.addColorStop(1, 'rgba(84,66,52,0)'); g.save(); g.translate(a, b); g.scale(1.7, .62); g.translate(-a, -b); g.fillStyle = f; g.fillRect(a - 16, b - 16, 32, 32); g.restore();
        g.fillStyle = 'rgba(28,24,22,.75)'; g.beginPath(); g.arc(a, b, 4.1, 0, TAU); g.fill(); const m = g.createLinearGradient(a - 3, b - 3, a + 3, b + 3); m.addColorStop(0, '#a79a8e'); m.addColorStop(.5, '#7d6f64'); m.addColorStop(1, '#574a42'); g.fillStyle = m; g.beginPath(); g.arc(a, b, 3.2, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(30,24,20,.85)'; g.lineWidth = .9; const t = hash(a) * 3; g.beginPath(); for (const e of [t, t + TAU / 4]) { g.moveTo(a - Math.cos(e) * 1.8, b - Math.sin(e) * 1.8); g.lineTo(a + Math.cos(e) * 1.8, b + Math.sin(e) * 1.8); } g.stroke(); }
      out.push(c); yield;
    }
    // Dry sand far below, nearly white. The wind makes fine ripples in it, which bend, come together and fade out; between them the sand is smooth.
    const S = 1024, c = mk(S), g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data, vp = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), t = (m, n) => T[(((n % p) + p) % p + s & 255) << 8 | ((m % p) + p) % p]; return (t(i, j) * (1 - u) + t(i + 1, j) * u) * (1 - v) + (t(i, j + 1) * (1 - u) + t(i + 1, j + 1) * u) * v; };
    let before = new Float32Array(S), line = new Float32Array(S);
    for (let j = -1; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const x = i / S, y = j / S, wide = vp(x * 3, y * 3, 3, 9), mid = vp(x * 7, y * 7, 7, 40), small = vp(x * 22, y * 22, 22, 77), ph = TAU * (6 * x + 27 * y) + (wide - .5) * 15 + (mid - .5) * 7 + (small - .5) * 1.5, w = .5 + .5 * Math.sin(ph + .55 * Math.sin(ph)), much = soft(.34, .66, vp(x * 4 + .5, y * 4, 4, 130) * .65 + mid * .35);
        const h = w * w * (.10 + .90 * much) * 5.2 + wide * 34 + mid * 9 + small * 1.1; line[i] = h; if (j < 0) continue;
        const l = (h - before[i]) * .62 + (i ? (h - line[i - 1]) * .38 : 0), n = (j * 131 + i * 7 + (i * j & 1023)) & 65535, a = T[n], b = T[(j * 257 + i * 91) & 65535], k = 1 + clamp(l * .26, -.12, .055) + (a - .5) * .10 + (vp(x * 170, y * 170, 170, 5) - .5) * .05 - (1 - w) * much * .018, o = (j * S + i) * 4, dark = b > .9972 ? .70 : 1, pink = b < .0035;
        d[o] = 240 * k * dark; d[o + 1] = (pink ? 190 : 233) * k * dark; d[o + 2] = (pink ? 182 : 219) * k * dark; d[o + 3] = 255;
      }
      [before, line] = [line, before]; if (!(j % 8)) yield;
    }
    g.putImageData(im, 0, 0);
    // a few dry blades of sea grass, blown there by the wind
    g.lineCap = 'round'; for (let n = 0; n < 15; n++) { const x = 60 + hash(n * 3.3) * (S - 120), y = 60 + hash(n * 7.1) * (S - 120), a = hash(n * 1.7) * TAU, l = 16 + 30 * hash(n * 9.9), b = (hash(n * 4.4) - .5) * 22, X = Math.cos(a), Y = Math.sin(a), blade = (dx, dy, col, wide) => { g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); g.moveTo(x + dx - X * l, y + dy - Y * l); g.quadraticCurveTo(x + dx - Y * b, y + dy + X * b, x + dx + X * l, y + dy + Y * l); g.stroke(); }; blade(2, 3, 'rgba(96,84,76,.26)', 3.2); blade(0, 0, ['#a08c6c', '#8a7a60', '#b5a585'][n % 3], 2.1); blade(-.5, -.6, 'rgba(255,246,224,.30)', .7); }
    sand = c; wood = { bh, pics: out };
  }
  let work = null, forH = 0;
  const layout = h => { const rail = Math.round(clamp(h * (h > 600 ? .50 : .60), 170, 470)); return { rail, bh: (rail - GAP) / 2, rows: h > 600 ? 4 : 2 }; };
  function warm(ms, h = innerHeight) { const { bh } = layout(h); if (wood && wood.bh === bh) return true; if (!work || forH !== bh) { work = saw(bh); forH = bh; } const t = performance.now(); while (performance.now() - t < ms) if (work.next().done) { work = null; return true; } return false; }

  // ---------- the picture ----------
  let cv, g, on = false, w, h, dpr, L, light, groups = [], cells = [], at = 0, v = 0, end = 0, press = null, last = 0, shown = 0, calm = false, close_, inset = 0, keys = 0, still = 0, bar = 0;
  // One find with its shadow and, when it is wet, the dark place on the wood below it. It dries from its thin edge to the middle.
  function stamp(c, sharp) {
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
      const s = m * dpr, away = 4e3; k.shadowColor = `rgba(38,34,30,${.30 * wet})`; k.shadowBlur = 9 * dpr; k.shadowOffsetX = away; k.drawImage(a, s - away, s + dpr); k.shadowOffsetX = 0;   // the damp wood
    }
    const s = m * dpr, [sx, sy] = light.sun; k.shadowColor = 'rgba(40,35,36,.40)'; k.shadowBlur = 2.6 * dpr; k.shadowOffsetX = sx * 1.5 * dpr; k.shadowOffsetY = sy * 1.5 * dpr; k.drawImage(a, s, s); k.shadowColor = 'transparent'; k.drawImage(a, s, s);
    c.img = q; c.size = d + m * 2; c.sharp = sharp;
  }
  function arrange() {
    const { rail, rows } = L, cell = rail / rows, top = L.y; let x = Math.max(26, w * .07); cells = [];
    for (const G of groups) { const n = G.list.length, cols = Math.ceil(n / rows), big = Math.max(...G.list.map(o => o.rad)); G.x0 = x; G.x1 = x + cols * cell;
      G.list.forEach((o, i) => { const j = hash(o.r.s + 5) - .5, R = Math.max(cell * .24, o.rad / big * cell * .43), slack = cell * .46 - R; cells.push({ o, R, a: j * 1.1, x: x + cell * ((i / rows | 0) + .5) + j * slack * 1.2, y: top + cell * (i % rows + .5) + (hash(o.r.s + 8) - .5) * slack, img: null, al: 0 }); }); x = G.x1 + 54; }
    end = Math.max(0, x - 54 + 26 - w);
  }
  function step(dt) {
    if (!press) { if (keys) v += (keys * 1500 - v) * Math.min(1, dt * 6); at += v * dt; v *= Math.exp(-dt * (keys ? 0 : 1.25)); if (Math.abs(v) < 4 && !keys) v = 0; const over = at < 0 ? at : at > end ? at - end : 0; if (over) { v *= Math.exp(-dt * 14); at -= over * Math.min(1, dt * 11); } }
    const lo = at - 150, hi = at + w + 150, t = performance.now(), slow = Math.abs(v) < 260; let one = false; still = Math.abs(v) < 20 && !press ? still + 1 : 0;
    for (const c of cells) { if (c.x < lo - w * 2 || c.x > hi + w * 2) { c.img = null; c.al = 0; continue; } if (c.x < lo || c.x > hi) continue; if (!c.img && performance.now() - t < 9) stamp(c, false); if (c.img) { c.al = Math.min(1, c.al + dt * 6); if (!c.sharp && !one && slow && still > 5) { one = true; still = 2; stamp(c, true); } } }
  }
  function draw() {
    const { rail, bh, y } = L, [sx, sy] = light.sun; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    { const S = 720, far = at * .80; for (let a = -(((far % S) + S) % S); a < w; a += S) for (let b = -60; b < h; b += S) g.drawImage(sand, a, b, S + .5, S + .5); }   // the sand is farther away, so it moves slower
    // the shadow of the railing on the sand
    { const o = 34 + 44 * (sy - .5), e = 26, a = y + o, b = y + rail + o, f = g.createLinearGradient(0, a - e, 0, b + e), n = (b - a + 2 * e), c = 'rgba(62,58,74,', q = e * 2 / n; f.addColorStop(0, c + '0)'); f.addColorStop(q * .5, c + '.24)'); f.addColorStop(q, c + '.47)'); f.addColorStop(1 - q, c + '.47)'); f.addColorStop(1 - q * .5, c + '.24)'); f.addColorStop(1, c + '0)'); g.fillStyle = f; g.fillRect(0, a - e, w, n); }
    for (const b of [0, 1]) { const off = b * LONG * .43 + 200, first = Math.floor((at + off) / LONG), yy = y + b * (bh + GAP); for (let i = first; i * LONG - off - at < w; i++) { const p = wood.pics[((i * 2 + b) % 3 + 3) % 3], x = i * LONG - off - at, flip = hash(i + b * 7) > .5; g.save(); g.translate(x, yy + (hash(i * 3 + b) - .5) * 1.6); if (flip) { g.translate(LONG, 0); g.scale(-1, 1); } g.drawImage(p, 1, 0, LONG - 2, bh); g.restore(); } }
    { const f = g.createLinearGradient(0, y + rail - 7, 0, y + rail); f.addColorStop(0, 'rgba(30,26,24,0)'); f.addColorStop(1, 'rgba(30,26,24,.34)'); g.fillStyle = f; g.fillRect(0, y + rail - 7, w, 7); g.fillStyle = 'rgba(255,252,244,.22)'; g.fillRect(0, y + 1, w, 1.3); }
    for (const c of cells) if (c.img) { const x = c.x - at; if (x < -90 || x > w + 90) continue; g.globalAlpha = c.al; g.drawImage(c.img, x - c.size / 2, c.y - c.size / 2, c.size, c.size); } g.globalAlpha = 1;
    // the time of day colours all of it
    const [a, b, c] = light.tint, m = Math.max(a, b, c); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${255 * a / m | 0},${255 * b / m | 0},${255 * c / m | 0})`; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    // how many: above each group. The number stays on the screen while you see its group.
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '300 27px ui-rounded,system-ui,sans-serif'; g.fillStyle = '#fffdf8'; g.shadowColor = 'rgba(58,44,30,.85)'; g.shadowBlur = 7 * dpr;
    for (const G of groups) { const x0 = G.x0 - at, x1 = G.x1 - at; if (x1 < -30 || x0 > w + 30) continue; const half = Math.min(30, (x1 - x0) / 2), x = clamp((Math.max(x0, 0) + Math.min(x1, w)) / 2, x0 + half, x1 - half); g.fillText(G.list.length, x, y - 27); g.fillText(G.list.length, x, y - 27); } g.shadowBlur = 0; g.shadowColor = 'transparent';
    if (long()) { const [x, y1, len, k] = track(); g.lineCap = 'round'; for (const [col, wide, a, b] of [['rgba(70,54,38,.28)', 3, x, x + len], ['rgba(255,253,248,.96)', bar ? 8 : 5, x + (len - k) * clamp(at / end), x + (len - k) * clamp(at / end) + k]]) { g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); g.moveTo(a, y1); g.lineTo(b, y1); g.stroke(); } }
  }
  // a line below the railing to move very fast; only when there is much to see
  const long = () => end > w * 1.5, track = () => { const len = Math.min(w - 80, 420), x = (w - len) / 2; return [x, L.y + L.rail + (h - L.y - L.rail) * .58, len, Math.max(34, len * w / (end + w))]; };
  function frame(now) { if (!on) return; const dt = Math.min(.034, (now - last) / 1000 || .016); last = now; step(dt); draw(); requestAnimationFrame(frame); }
  // ---------- touch ----------
  function seek(x) { const [a, , len, k] = track(); at = clamp((x - a - k / 2) / (len - k)) * end; v = 0; }
  function down(e) { if (press) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } press = { id: e.pointerId, x: e.clientX, t: e.timeStamp, v: 0 }; if (long() && Math.abs(e.clientY - track()[1]) < 24) { press.bar = true; bar = 1; seek(e.clientX); } else press.old = v; v = 0; }
  function move(e) { if (!press || e.pointerId !== press.id) return; if (press.bar) return seek(e.clientX); const d = press.x - e.clientX, dt = Math.max(1, e.timeStamp - press.t); press.v = .45 * press.v + .55 * d / dt * 1000; press.x = e.clientX; press.t = e.timeStamp; at += d * (at < 0 || at > end ? .35 : 1); }
  function up(e) { if (!press || e.pointerId !== press.id) return; const p = press; press = null; bar = 0; if (p.bar) return; v = e.timeStamp - p.t < 90 ? p.v : 0; if (v * p.old > 0) v += p.old * .7; v = clamp(v, -9000, 9000); }   // swipes in the same direction add up
  function wheel(e) { e.preventDefault(); const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 24 : 1); v = clamp(v + d * 7, -9000, 9000); }
  function key(e) { if (!on) return; const k = e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : 0; if (e.type === 'keyup') { if (k === keys) keys = 0; return; } if (k) { keys = k; e.preventDefault(); } if (e.code === 'Home') { at = v = 0; } if (e.code === 'End') { at = end; v = 0; } }
  addEventListener('keydown', key); addEventListener('keyup', key);
  function size() { w = cv.clientWidth || innerWidth; h = cv.clientHeight || innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = w * dpr | 0; cv.height = h * dpr | 0; warm(1e9, h); L = layout(h); L.y = Math.round((h - L.rail) * .52); }
  addEventListener('resize', () => { if (on) { const k = at / (end || 1); size(); arrange(); at = k * end; } });
  return {
    warm, get state() { return { at, v, end, cells, groups, L, on }; },
    // It opens at the group with the newest find.
    open(canvas, list, sun) {
      cv = canvas; g = cv.getContext('2d'); groups = list; light = sun; press = null; keys = v = still = 0; size(); arrange(); let best = null, t = 0; for (const G of groups) for (const o of G.list) if ((o.r.t || 0) > t) { t = o.r.t; best = G; } at = best ? clamp(best.x0 - w * .12, 0, end) : 0;
      cv.onpointerdown = down; cv.onpointermove = move; cv.onpointerup = cv.onpointercancel = up; cv.onwheel = wheel; on = true; last = performance.now(); step(.016); draw(); requestAnimationFrame(frame);
    },
    shut() { on = false; press = null; cells = []; groups = []; }
  };
})();

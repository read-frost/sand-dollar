// The sounds of the sea, made in code: no recordings. Each function gives one piece of sound as numbers, for one speaker.
window.SOUND = (() => {
  const { sin, exp, random, PI } = Math, rnd = (a, b) => a + random() * (b - a);
  // Adds one short, damped tone at time t. f1: the pitch at the end. Goes round the end of the piece, so a loop has no gap.
  const ping = (d, sr, t, f, tau, amp, f1 = f, rough = 0) => { const n = Math.min(d.length, Math.ceil(tau * 7 * sr)), i0 = t * sr | 0; let ph = random() * 6; for (let i = 0; i < n; i++) { const s = i / sr, k = exp(-s / tau); ph += 2 * PI * (f + (f1 - f) * (1 - k)) / sr; d[(i0 + i) % d.length] += (sin(ph) * (1 - rough) + (random() * 2 - 1) * rough) * k * Math.min(1, s / (tau * .25)) * amp; } };
  const level = (d, top) => { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= top / m; return d; };
  // Just below the surface: small waves lap softly over you, with a few round water drops. T seconds, a loop.
  function lap(sr, T = 11) {
    const N = sr * T | 0, d = new Float32Array(N), over = sr * .5 | 0, waves = [0, 2.3, 4.1, 6.6, 8.8].map(t => [t + rnd(-.3, .3), rnd(.7, 1.2), rnd(.5, 1)]); let a = 0, b = 0, c = 0;
    for (let i = 0; i < N + over; i++) { const t = i / sr % T; let e = .10; if (i % 32 === 0) { for (const [w, l, g] of waves) { let u = (t - w + T) % T / l; if (u < 3) e += g * (u < .45 ? u / .45 * (u / .45) : exp(-(u - .45) * 2.4)); } c = e; } const x = random() * 2 - 1; a += (x - a) * .055; b += (a - b) * .055; const s = (a - b * .75) * c, j = i % N; d[j] = i < N ? s : d[j] * ((i - N) / over) + s * (1 - (i - N) / over); }
    level(d, .5);
    for (let k = 0; k < 9; k++) { let t = rnd(0, T); for (let i = 0, n = 1 + random() * 4 | 0; i < n; i++, t += rnd(.05, .16)) { const f = rnd(380, 950); ping(d, sr, t % T, f, rnd(.018, .04), rnd(.05, .16), f * rnd(1.3, 1.8)); } }
    return d;
  }
  // Down at the bottom: the reef crackles all the time, from thousands of small shrimps far away. Quiet, and never regular.
  function crackle(sr, T = 7) { const d = new Float32Array(sr * T | 0); for (let i = 0; i < T * 34; i++) ping(d, sr, rnd(0, T), rnd(2200, 6200), rnd(.0004, .0011), .05 + .5 * random() ** 5, undefined, .35); return level(d, .5); }
  // A parrotfish bites the coral: a hard crack, and then the beak scrapes. One to three bites.
  function crunch(sr) {
    const d = new Float32Array(sr * .95 | 0), body = rnd(.85, 1.2); let t = .005;
    for (let k = 1 + random() * 2.6 | 0; k--; t += rnd(.17, .27)) { ping(d, sr, t, 1500 * body, .0035, 1, undefined, .4); ping(d, sr, t, 560 * body, .007, .5, 430 * body); let u = t + rnd(.012, .02); for (let n = 5 + random() * 6 | 0, i = 0; i < n; i++, u += rnd(.007, .019)) ping(d, sr, u, rnd(1700, 3900) * body, rnd(.0009, .0024), rnd(.22, .7) * (1 - i / n * .6), undefined, .45); }
    return level(d, .8);
  }
  return { lap, crackle, crunch, ping };
})();

// ---------- WebGL 2 ----------
// The second engine, for browsers without WebGPU. It has the same functions as the engine in gpu.js, so the game does not know which one draws.
// The drawing tool is the WebGL 2 context itself, with the few functions more that the game uses. The shaders are the texts of shaders.js.
const GL2 = (() => {
  const G = { gl: true, ok: false, errors: [], onlost: null, info: 'none: WebGL 2', count: { draws: 0, passes: 0, pipes: 0, groups: 0 }, dev: null };
  const fail = m => { if (G.errors.length < 20) G.errors.push(String(m)); console.error('GL ' + m); }, phone = matchMedia('(pointer: coarse)').matches;
  G.open = async () => G.ok = typeof WebGL2RenderingContext !== 'undefined';
  G.points = phone ? 2 : 4;      // how many points for each pixel of the large picture
  let first = true;
  G.on = (canvas, { alpha = false } = {}) => {
    const main = first; first = false; const x = canvas.getContext('webgl2', main ? { antialias: false, alpha, powerPreference: 'high-performance' } : { alpha, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: true }); if (!x) return null;
    const P = WebGL2RenderingContext.prototype, par = x.getExtension('KHR_parallel_shader_compile'); for (const e of ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear']) x.getExtension(e);
    if (main) canvas.addEventListener('webglcontextlost', () => { fail('context lost'); G.onlost?.(); });
    let target = null, unit = 0; const flat = Array(32).fill(null), size = (w, h) => { const t = flat[unit]; if (t) { t.w = w; t.h = h; } };
    // programs: p.p is the program, p.u gives the place of a number by its name. The chip works on several at the same time, and nothing asks for the result before it is necessary
    const check = p => { if (p.seen) return; p.seen = true; if (!x.isContextLost() && !P.getProgramParameter.call(x, p.p, x.LINK_STATUS)) fail('program ' + (p.hs.map(h => x.getShaderInfoLog(h)).filter(Boolean).join(' ') || x.getProgramInfoLog(p.p)).slice(0, 300)); p.hs.forEach(h => x.deleteShader(h)); p.hs = []; };
    const done = p => !par || x.isContextLost() || P.getProgramParameter.call(x, p.p, par.COMPLETION_STATUS_KHR);
    // reads: the numbers come some frames later, so the game never waits
    const reads = [], look_ = () => { for (let i = reads.length - 1; i >= 0; i--) { const r = reads[i]; if (x.isContextLost()) { reads.splice(i, 1); r.no(new Error('lost')); continue; } const s = x.clientWaitSync(r.sync, 0, 0); if (s === x.TIMEOUT_EXPIRED) continue; reads.splice(i, 1); x.deleteSync(r.sync); const o = new Uint8Array(r.n); x.bindBuffer(x.PIXEL_PACK_BUFFER, r.b); x.getBufferSubData(x.PIXEL_PACK_BUFFER, 0, o); x.bindBuffer(x.PIXEL_PACK_BUFFER, null); x.deleteBuffer(r.b); r.ok(o); } if (reads.length) setTimeout(look_, 12); };
    const join = x.createFramebuffer();
    Object.assign(x, {
      look: { format: 'webgl2', hdr: 0 }, setup: () => 0, done: async () => { }, free: () => { P.getExtension.call(x, 'WEBGL_lose_context')?.loseContext(); },
      program: (vs, fs) => { const p = { p: x.createProgram(), hs: [], seen: false }, at = new Map(); for (const [t, s] of [[x.VERTEX_SHADER, vs], [x.FRAGMENT_SHADER, fs]]) { const h = x.createShader(t); x.shaderSource(h, s); x.compileShader(h); x.attachShader(p.p, h); p.hs.push(h); } x.linkProgram(p.p); G.count.pipes++;
        p.u = new Proxy({}, { get: (_, n) => { if (typeof n !== 'string') return undefined; let l = at.get(n); if (l === undefined) { check(p); l = P.getUniformLocation.call(x, p.p, n); at.set(n, l); } return l; } }); p.done = () => done(p); p.check = () => check(p); return p; },
      useProgram: p => { if (p) check(p); P.useProgram.call(x, p ? p.p : null); }, deleteProgram: p => { if (p) P.deleteProgram.call(x, p.p); },
      activeTexture: n => { unit = n - x.TEXTURE0; P.activeTexture.call(x, n); }, bindTexture: (t, v) => { if (t === x.TEXTURE_2D) flat[unit] = v; P.bindTexture.call(x, t, v); },
      texStorage2D: (t, l, f, w, h) => { size(w, h); P.texStorage2D.call(x, t, l, f, w, h); }, texImage2D: (...a) => { if (a.length > 6) size(a[3], a[4]); P.texImage2D.apply(x, a); },
      bindFramebuffer: (t, f) => { if (t !== x.READ_FRAMEBUFFER) target = f; P.bindFramebuffer.call(x, t, f); },
      invalidateFramebuffer: (t, l) => { if (l.length) P.invalidateFramebuffer.call(x, t, l); },
      renderbufferStorageMultisample: (t, n, f, w, h) => n > 1 ? P.renderbufferStorageMultisample.call(x, t, n, f, w, h) : x.renderbufferStorage(t, f, w, h),
      // The large picture: its points become one in the texture 'resolve'. After that nothing of it is needed
      endPass: () => { const t = target && target.resolve; if (!t) return; const from = target; P.bindFramebuffer.call(x, x.FRAMEBUFFER, join); if (join.t !== t) { join.t = t; x.framebufferTexture2D(x.FRAMEBUFFER, x.COLOR_ATTACHMENT0, x.TEXTURE_2D, t, 0); }
        P.bindFramebuffer.call(x, x.READ_FRAMEBUFFER, from); P.invalidateFramebuffer.call(x, x.READ_FRAMEBUFFER, [x.DEPTH_ATTACHMENT]); x.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, x.COLOR_BUFFER_BIT, x.NEAREST); P.invalidateFramebuffer.call(x, x.READ_FRAMEBUFFER, [x.COLOR_ATTACHMENT0]); P.bindFramebuffer.call(x, x.FRAMEBUFFER, from); },
      readLater: (X, Y, w, h) => new Promise((ok, no) => { const b = x.createBuffer(), n = w * h * 4; x.bindBuffer(x.PIXEL_PACK_BUFFER, b); x.bufferData(x.PIXEL_PACK_BUFFER, n, x.STREAM_READ); x.readPixels(X, Y, w, h, x.RGBA, x.UNSIGNED_BYTE, 0); x.bindBuffer(x.PIXEL_PACK_BUFFER, null); const sync = x.fenceSync(x.SYNC_GPU_COMMANDS_COMPLETE, 0); x.flush(); reads.push({ b, n, sync, ok, no }); if (reads.length === 1) setTimeout(look_, 12); }),
    });
    return x;
  };
  // ready when the chip has finished the program
  G.like = p => new Promise(ok => { const t = performance.now(), go = () => { if (p.done() || performance.now() - t > 20000) { p.check(); ok(); } else setTimeout(go, 40); }; go(); });
  return G;
})();

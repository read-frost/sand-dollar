// ---------- WebGPU ----------
// All drawing of the game goes through this file. The game says what to draw in short steps (bind a texture, set a number, draw), and this file makes from them
// what WebGPU wants: pipelines, bind groups, render passes and one list of commands for each picture.
// GPU.open() gets the graphics chip. GPU.on(canvas) gives the drawing tool of one canvas; all of them use the same device.
// The shaders are written in shaders.js, and tools/wgsl changes them to the language of WebGPU before the page goes out (wgsl.js). A shader is found by the hash of its text.
let GPU = (() => {
  // the numbers of the names that the game uses
  const C = { TRIANGLES: 4, TRIANGLE_STRIP: 5, ONE: 1, ONE_MINUS_SRC_ALPHA: 771, NONE: 0, LEQUAL: 515, BLEND: 3042, DEPTH_TEST: 2929, SAMPLE_ALPHA_TO_COVERAGE: 32926,
    BYTE: 5120, UNSIGNED_BYTE: 5121, SHORT: 5122, UNSIGNED_SHORT: 5123, UNSIGNED_INT: 5125, FLOAT: 5126, ARRAY_BUFFER: 34962, ELEMENT_ARRAY_BUFFER: 34963, STATIC_DRAW: 35044, DYNAMIC_DRAW: 35048, STREAM_DRAW: 35040,
    TEXTURE_2D: 3553, TEXTURE_2D_ARRAY: 35866, TEXTURE_MIN_FILTER: 10241, TEXTURE_MAG_FILTER: 10240, TEXTURE_WRAP_S: 10242, TEXTURE_WRAP_T: 10243, TEXTURE_COMPARE_MODE: 34892, TEXTURE_COMPARE_FUNC: 34893, COMPARE_REF_TO_TEXTURE: 34894,
    NEAREST: 9728, LINEAR: 9729, LINEAR_MIPMAP_LINEAR: 9987, REPEAT: 10497, CLAMP_TO_EDGE: 33071, TEXTURE_BINDING_2D: 32873,
    RED: 6403, RG: 33319, RGBA: 6408, R8: 33321, RG8: 33323, RGBA8: 32856, R16F: 33325, RGBA16F: 34842, DEPTH_COMPONENT16: 33189, DEPTH_COMPONENT24: 33190,
    FRAMEBUFFER: 36160, READ_FRAMEBUFFER: 36008, DRAW_FRAMEBUFFER: 36009, RENDERBUFFER: 36161, COLOR_ATTACHMENT0: 36064, COLOR_ATTACHMENT1: 36065, DEPTH_ATTACHMENT: 36096,
    FRAMEBUFFER_BINDING: 36006, READ_FRAMEBUFFER_BINDING: 36010, DRAW_FRAMEBUFFER_BINDING: 36006, VIEWPORT: 2978, COLOR_WRITEMASK: 3107,
    COLOR_BUFFER_BIT: 16384, DEPTH_BUFFER_BIT: 256, UNPACK_PREMULTIPLY_ALPHA_WEBGL: 37441, UNPACK_ALIGNMENT: 3317, NO_ERROR: 0, TEXTURE0: 33984 };
  for (let i = 1; i < 32; i++) C['TEXTURE' + i] = 33984 + i;
  const FMT = { [C.RGBA]: 'rgba8unorm', [C.RGBA8]: 'rgba8unorm', [C.R8]: 'r8unorm', [C.RG8]: 'rg8unorm', [C.R16F]: 'r16float', [C.RGBA16F]: 'rgba16float', [C.DEPTH_COMPONENT24]: 'depth24plus', [C.DEPTH_COMPONENT16]: 'depth16unorm' };
  const BYTES = { rgba8unorm: 4, r8unorm: 1, rg8unorm: 2, r16float: 2, rgba16float: 8 };
  const hash = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = a * 33 ^ c; b = b * 31 + c | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  const RULE = 'diagnostic(off,derivative_uniformity);'; let rule_ = true;
  let dev = null, q = null, lost = false, ids = 0, samplers = new Map(), blitter = null, blank = null, fast16 = null, passKind = 0;
  const G = { ok: false, errors: [], onlost: null, info: '', count: { draws: 0, passes: 0, pipes: 0, groups: 0 } };
  const fail = m => { if (G.errors.length < 20) G.errors.push(String(m)); console.error('GPU ' + m); };
  const F32 = new Float32Array(1), I32 = new Int32Array(F32.buffer);
  const half = v => { F32[0] = v; const x = I32[0], s = x >>> 16 & 0x8000, e = x >>> 23 & 255; let m = x & 0x7fffff; if (e === 255) return s | (m ? 0x7e00 : 0x7c00); const E = e - 112; if (E >= 31) return s | 0x7c00;
    if (E <= 0) { if (E < -10) return s; m |= 0x800000; const sh = 14 - E, r = m >> sh, rest = m & (1 << sh) - 1, mid = 1 << sh - 1; return s | r + (rest > mid || rest === mid && r & 1 ? 1 : 0); }
    const r = E << 10 | m >> 13, rest = m & 0x1fff; return s | r + (rest > 0x1000 || rest === 0x1000 && r & 1 ? 1 : 0); };
  const toHalf = d => { if (fast16) return new Uint8Array(new fast16(d).buffer); const o = new Uint16Array(d.length); for (let i = 0; i < o.length; i++) o[i] = half(d[i]); return new Uint8Array(o.buffer); };

  // The chip is gone. Some browsers do not say it (dev.lost), but nothing works any more: finish() throws, and new memory has no bytes
  G.gone = why => { if (lost) return; lost = true; why = String(why?.message || why); fail(why); try { localStorage['sand-dollar-why'] = why; } catch (_) { } G.onlost?.(); };
  G.alive = () => q.onSubmittedWorkDone();      // the chip did all its work
  G.dead = () => lost;
  G.end = () => { if (!lost && dev) { lost = G.ended = true; dev.destroy(); } };      // the page goes away: its memory must be free at once, not some time later
  const mapped = (b, n) => { const m = b.getMappedRange(); if (m.byteLength >= n) return m; G.gone('no memory from the chip'); return new ArrayBuffer(n); };
  G.open = async () => {
    if (!navigator.gpu) return false; const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!a) return false;
    dev = await a.requestDevice(); q = dev.queue; fast16 = globalThis.Float16Array || null; G.dev = dev; G.info = [a.info?.vendor, a.info?.architecture].filter(Boolean).join(' ');
    dev.lost.then(i => { G.gone(`lost (${i.reason || 'no reason'}) ${i.message || ''}`); }); dev.addEventListener('uncapturederror', e => fail(e.error.message));
    // one line in the shaders tells the browser not to be strict about a rule. If a browser does not know the line, it goes away
    try { dev.pushErrorScope('validation'); dev.createShaderModule({ code: RULE + '@fragment fn f()->@location(0) vec4f{return vec4f(1.);}' }); if (await dev.popErrorScope()) rule_ = false; } catch (_) { rule_ = false; }
    // textures that stand in where the game has none
    const T = (dimension, format) => { const t = dev.createTexture({ size: [1, 1, 1], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }); return t.createView({ dimension }); };
    blank = { flat: T('2d', 'rgba8unorm'), many: T('2d-array', 'rgba8unorm'), depth: T('2d-array', 'depth24plus') };
    const m = dev.createShaderModule({ code: `struct V{@builtin(position) p:vec4f,@location(0) u:vec2f};@group(0) @binding(0) var<uniform> r:vec4f;@group(0) @binding(1) var t:texture_2d<f32>;@group(0) @binding(2) var s:sampler;
@vertex fn v(@builtin(vertex_index) i:u32)->V{let c=vec2f(f32(i&1u),f32(i>>1u))*2.;return V(vec4f(c.x*2.-1.,1.-c.y*2.,0.,1.),r.xy+c*r.zw);}
@fragment fn f(a:V)->@location(0) vec4f{return textureSampleLevel(t,s,a.u,0.);}` });
    const layout = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: 1, buffer: {} }, { binding: 1, visibility: 2, texture: {} }, { binding: 2, visibility: 2, sampler: {} }] }), pl = dev.createPipelineLayout({ bindGroupLayouts: [layout] }), by = {};
    const full = dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); q.writeBuffer(full, 0, new Float32Array([0, 0, 1, 1])); const lin = dev.createSampler({ minFilter: 'linear', magFilter: 'linear' });
    blitter = { pipe: f => by[f] ||= dev.createRenderPipeline({ layout: pl, vertex: { module: m }, fragment: { module: m, targets: [{ format: f }] } }), group: (view, buffer = full) => dev.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: view }, { binding: 2, resource: lin }] }) };
    return G.ok = true;
  };

  // ---------- programs ----------
  const store = new Map(), made = new Map(); let read_ = 0;
  const find = key => { if (!read_ && window.WGSL) { read_ = 1; const { parts, list } = window.WGSL; for (const r of list) store.set(r.key, { ...r, v: parts[r.v], f: parts[r.f] }); } return store.get(key); };
  const modules = new Map(), moduleOf = code => { if (!rule_) code = code.replace(RULE, ''); let m = modules.get(code); if (!m) { m = dev.createShaderModule({ code }); modules.set(code, m); m.getCompilationInfo?.().then(i => { for (const e of i.messages) if (e.type === 'error') fail('shader ' + e.lineNum + ' ' + e.message); }); } return m; };
  const program = (vs, fs) => {
    const key = hash(vs + '\0' + fs); let b = made.get(key); if (!b) {
      const r = find(key); if (!r) throw new Error('No WGSL for ' + key + ' ' + vs.slice(0, 60)); const entries = [{ binding: 0, visibility: 3, buffer: { hasDynamicOffset: true, minBindingSize: r.size } }];
      r.t.forEach(([, many, shade, see], i) => { if (!see) return; entries.push({ binding: 1 + 2 * i, visibility: see, texture: { sampleType: shade ? 'depth' : 'float', viewDimension: many ? '2d-array' : '2d' } }, { binding: 2 + 2 * i, visibility: see, sampler: { type: shade ? 'comparison' : 'filtering' } }); });
      const group = dev.createBindGroupLayout({ entries }); b = { r, key, group, layout: dev.createPipelineLayout({ bindGroupLayouts: [group] }), vm: moduleOf(r.v), fm: moduleOf(r.f), pipes: new Map(), descs: new Map() }; made.set(key, b); }
    const p = { b, id: ++ids, data: new ArrayBuffer(b.r.size), units: b.r.t.map(() => 0), groups: new Map(), dirty: true, at: 0, buf: null, turn: 0 }; p.f = new Float32Array(p.data); p.i = new Int32Array(p.data); p.u = {};
    for (const n in b.r.u) { const [at, t] = b.r.u[n]; p.u[n] = { p, at: at / 4, whole: t === 'int' || t === 'uint' || t === 'bool' || t[0] === 'i' }; } b.r.t.forEach(([n], i) => p.u[n] = { p, tex: i }); return p;
  };
  // Makes the pipelines of a program in the background, in all the ways in which another program of the same kind is in use. So its first picture does not wait
  G.like = (p, other) => Promise.all([...other.b.descs].filter(([key]) => !p.b.pipes.has(key)).map(([key, d]) => { const mine = { ...d, layout: p.b.layout, vertex: { ...d.vertex, module: p.b.vm }, fragment: { ...d.fragment, module: p.b.fm } }; return dev.createRenderPipelineAsync(mine).then(pipe => { if (!p.b.pipes.has(key)) { p.b.pipes.set(key, pipe); p.b.descs.set(key, mine); G.count.pipes++; } }, () => { }); }));
  // PIPES_ (pipes in wgsl.js): the ways in which the game uses each program, found in a long test swim. Makes those that are not there yet, a few at a time, in the background
  G.forms = () => [...made.values()].map(b => [b.key, [...b.descs].map(([key, d]) => [key, { ...d, layout: 0, vertex: { buffers: d.vertex.buffers }, fragment: { targets: d.fragment.targets } }])]);
  G.warm = async list => { const todo = []; for (const [h, forms] of list || []) { const b = made.get(h); if (b) for (const [key, d] of forms) if (!b.pipes.has(key)) todo.push([b, key, d]); }
    await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length && !lost) { const [b, key, d] = todo.shift(), mine = { ...d, layout: b.layout, vertex: { ...d.vertex, module: b.vm }, fragment: { ...d.fragment, module: b.fm } }; try { const pipe = await dev.createRenderPipelineAsync(mine); if (!b.pipes.has(key)) { b.pipes.set(key, pipe); b.descs.set(key, mine); G.count.pipes++; } } catch (_) { } } })); };
  G.program = program; G.has = (vs, fs) => !!find(hash(vs + '\0' + fs));
  const samplerOf = s => { const k = `${s.min} ${s.mag} ${s.u} ${s.v} ${s.cmp} ${s.any}`; let o = samplers.get(k); if (!o) { const w = v => v === C.REPEAT ? 'repeat' : 'clamp-to-edge', mip = s.min === C.LINEAR_MIPMAP_LINEAR; o = dev.createSampler({ minFilter: s.min === C.NEAREST ? 'nearest' : 'linear', magFilter: s.mag === C.NEAREST ? 'nearest' : 'linear', mipmapFilter: mip ? 'linear' : 'nearest', lodMaxClamp: mip ? 32 : 0, addressModeU: w(s.u), addressModeV: w(s.v), ...(s.cmp ? { compare: 'less-equal' } : {}), ...(s.any > 1 && mip ? { maxAnisotropy: s.any } : {}) }); o.id_ = ++ids; samplers.set(k, o); } return o; };

  // ---------- one canvas ----------
  G.on = (canvas, { alpha = false, hdr = false } = {}) => {
    if (!dev || lost) return null; const cx = canvas.getContext('webgpu'); if (!cx) return null;
    const usual = navigator.gpu.getPreferredCanvasFormat(), look = { format: usual, hdr: 0 };
    const setup = on => { const base = { device: dev, alphaMode: alpha ? 'premultiplied' : 'opaque', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC }; look.format = usual; look.hdr = 0; let ok = false;
      if (on) try { cx.configure({ ...base, format: 'rgba16float', colorSpace: 'srgb', toneMapping: { mode: 'extended' } }); const c = cx.getConfiguration?.(); if (!c || c.toneMapping?.mode === 'extended') { look.format = 'rgba16float'; look.hdr = 1; ok = true; } } catch (_) { }
      if (!ok) cx.configure({ ...base, format: usual }); return look.hdr; };
    setup(hdr);
    const flat = Array(32).fill(null), many = Array(32).fill(null), attr = () => Array.from({ length: 12 }, () => ({ on: false, b: null, k: 0, t: 0, norm: false, step: 0, at: 0, each: 0 })), own = { a: attr(), ib: null, id: 0 };
    let unit = 0, prog = null, vao = own, ab = null, fbR = null, fbD = null, rb = null, blend = false, add = false, depth = false, dmask = true, a2c = false, cm = [true, true, true, true], cc = [0, 0, 0, 0], vp = [0, 0, canvas.width, canvas.height], premul = false;
    let enc = null, pass = null, passFb, passVer = 0, turn = 1, trash = [], after = [], lastPipe = null, lastGroup = null, lastOff = -1, lastVp = '', lastIb = null, lastVb = [];
    // numbers for the shaders: one large buffer for each batch of commands
    const CH = 65536 * 4, chunks = []; let ci = 0, cat = 0; const cpu = [];
    const slice = p => { const n = Math.ceil(p.data.byteLength / 256) * 256; if (cat + n > CH) { ci++; cat = 0; } let c = chunks[ci]; if (!c) { c = chunks[ci] = dev.createBuffer({ size: CH, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); c.id_ = ++ids; cpu[ci] = new Uint8Array(CH); } cpu[ci].set(new Uint8Array(p.data), cat); p.buf = c; p.at = cat; p.turn = turn; p.dirty = false; cat += n; };
    const encoder = () => { if (!enc) { enc = dev.createCommandEncoder(); queueMicrotask(flush); } return enc; };
    const endPass = () => { if (pass) { pass.end(); pass = null; } };
    const flush = () => { if (!enc || lost) { enc = pass = null; return; } endPass(); for (let i = 0; i <= ci; i++) { const n = i < ci ? CH : cat; if (n) q.writeBuffer(chunks[i], 0, cpu[i], 0, n); } ci = cat = 0; const e = enc; enc = null; try { q.submit([e.finish()]); } catch (x) { G.gone(x); return; } turn++; for (const f of trash) f(); trash = []; const w = after; after = []; for (const f of w) f(); };
    const drop = f => { if (enc) trash.push(f); else f(); };

    // ----- textures -----
    const list = t => t === C.TEXTURE_2D_ARRAY ? many : flat, U = GPUTextureUsage;
    const newTex = () => ({ id: ++ids, gpu: null, w: 0, h: 0, n: 1, levels: 1, f: '', view: null, layers: [], s: { min: C.LINEAR_MIPMAP_LINEAR, mag: C.LINEAR, u: C.REPEAT, v: C.REPEAT, cmp: 0, any: 1 }, smp: null });
    const alloc = (t, f, w, h, n, levels, arr) => { if (t.gpu && t.w === w && t.h === h && t.n === n && t.f === f && t.levels === levels) return; const old = t.gpu; if (old) drop(() => old.destroy()); t.mb = w * h * n * (BYTES[f] || 4) * (levels > 1 ? 4 / 3 : 1) / 1048576; t.gpu = dev.createTexture({ size: [w, h, n], format: f, mipLevelCount: levels, usage: f.startsWith('depth') ? U.TEXTURE_BINDING | U.RENDER_ATTACHMENT : U.TEXTURE_BINDING | U.RENDER_ATTACHMENT | U.COPY_DST | U.COPY_SRC }); Object.assign(t, { w, h, n, levels, f, arr, id: ++ids, layers: [] }); t.view = t.gpu.createView({ dimension: arr ? '2d-array' : '2d' }); };
    const all = (w, h) => (Math.log2(Math.max(w, h)) | 0) + 1, one = (t, layer = 0, level = 0) => t.layers[layer * 16 + level] ||= t.gpu.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: level, mipLevelCount: 1 });
    const before = () => { if (enc) flush(); };      // data goes to the chip at once, so what is already in the list must go first
    const fill = (t, x, y, z, w, h, d) => { before(); if (t.f === 'rgba16float' && d instanceof Float32Array) d = toHalf(d); const row = w * BYTES[t.f]; q.writeTexture({ texture: t.gpu, origin: [x, y, z] }, d instanceof Uint8Array || d instanceof Uint8ClampedArray ? d : new Uint8Array(d.buffer, d.byteOffset, d.byteLength), { bytesPerRow: row, rowsPerImage: h }, [w, h, 1]); };
    const sizeOf = s => [s.naturalWidth || s.videoWidth || s.width, s.naturalHeight || s.videoHeight || s.height];
    const paste = (t, x, y, s) => { before(); const [w, h] = sizeOf(s), go = source => q.copyExternalImageToTexture({ source }, { texture: t.gpu, origin: [x, y, 0], premultipliedAlpha: premul }, [w, h]); try { go(s); } catch (_) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(s, 0, 0); go(c); } };      // some browsers do not take each kind of picture

    // ----- the target of the drawing -----
    const viewOf = a => a.rb ? a.rb.view : one(a.t, a.layer);
    const begin = clear => {
      const e = encoder(); endPass(); const fb = fbD; passFb = fb; passVer = fb ? fb.ver : 0; const d = { colorAttachments: [] }, junk = fb ? fb.junk : canvas.junk_, kind = [];
      const col = i => clear & C.COLOR_BUFFER_BIT || junk & 1 ? 'clear' : 'load', value = clear & C.COLOR_BUFFER_BIT ? { r: cc[0], g: cc[1], b: cc[2], a: cc[3] } : undefined;
      if (!fb) { d.colorAttachments.push({ view: cx.getCurrentTexture().createView(), loadOp: col(0), storeOp: 'store', clearValue: value }); kind.push(look.format); passKind = 1; }
      else {
        passKind = fb.samples || 1; for (const i of fb.draw) { const a = fb.color[i]; if (!a) continue; const c = { view: viewOf(a), loadOp: col(i), storeOp: fb.resolve ? 'discard' : 'store', clearValue: value }; if (fb.resolve) c.resolveTarget = one(fb.resolve); if (fb.resolve && c.loadOp === 'load') fail('the large picture was cut in two'); d.colorAttachments.push(c); kind.push((a.rb || a.t).f); }
        if (fb.depth) { const a = fb.depth, short = !!a.rb, load = clear & C.DEPTH_BUFFER_BIT || junk & 2 || short && a.rb.junk ? 'clear' : 'load'; d.depthStencilAttachment = { view: viewOf(a), depthLoadOp: load, depthStoreOp: short ? 'discard' : 'store', depthClearValue: 1 }; if (short) a.rb.junk = true; }
      }
      if (fb) fb.junk = 0; else canvas.junk_ = 0; pass = e.beginRenderPass(d); G.count.passes++; pass.kind = kind.join() + (fb && fb.depth ? '|' + (fb.depth.rb || fb.depth.t).f : '') + '|' + passKind; pass.colors = kind; pass.deep = fb && fb.depth ? (fb.depth.rb || fb.depth.t).f : ''; pass.n = passKind; pass.fb = fb; lastPipe = lastGroup = lastIb = null; lastOff = -1; lastVp = ''; lastVb = [];
    };
    const target = () => { if (!pass || passFb !== fbD || passFb && passVer !== passFb.ver) begin(0); };

    // ----- draw -----
    const VF = (k, t, norm) => t === C.FLOAT ? k === 1 ? 'float32' : 'float32x' + k : t === C.SHORT ? norm ? k === 2 ? 'snorm16x2' : 'snorm16x4' : 'sint16x4' : t === C.BYTE ? 'snorm8x4' : k === 2 ? 'unorm8x2' : 'unorm8x4';
    const ready = strip => {
      target(); const p = prog, b = p.b, r = b.r;
      // the buffers with the points
      const sets = []; let vkey = ''; for (const i of r.a) { const a = vao.a[i]; if (!a.on || !a.b) { fail('no data for place ' + i + ' ' + b.key); return false; } let s = sets.find(s => s.b === a.b && s.step === a.step && s.each === a.each && Math.abs(s.lo - a.at) < s.step); if (!s) sets.push(s = { b: a.b, step: a.step || a.k * 4, each: a.each, lo: a.at, list: [] }); if (a.at < s.lo) s.lo = a.at; s.list.push(i); }
      for (const s of sets) { vkey += s.step + (s.each ? 'i' : 'v'); for (const i of s.list) { const a = vao.a[i]; vkey += i + '.' + (a.at - s.lo) + VF(a.k, a.t, a.norm); } vkey += ';'; }
      const o = r.o, key = pass.kind + (strip ? 's' : 't') + (blend ? add ? 'A' : 'B' : '-') + (depth ? dmask ? 'W' : 'R' : '-') + (a2c && pass.n > 1 ? 'c' : '-') + (cm[0] ? cm[3] ? 'x' : 'c' : cm[3] ? 'a' : 'n') + vkey;
      let pipe = b.pipes.get(key); if (!pipe) { const f = add ? 'one' : 'one-minus-src-alpha', bl = blend ? { color: { srcFactor: 'one', dstFactor: f }, alpha: { srcFactor: 'one', dstFactor: f } } : undefined, mask = (cm[0] ? 7 : 0) | (cm[3] ? 8 : 0);
        const desc = { layout: b.layout, vertex: { module: b.vm, buffers: sets.map(s => ({ arrayStride: s.step, stepMode: s.each ? 'instance' : 'vertex', attributes: s.list.map(i => ({ shaderLocation: i, offset: vao.a[i].at - s.lo, format: VF(vao.a[i].k, vao.a[i].t, vao.a[i].norm) })) })) }, primitive: { topology: strip ? 'triangle-strip' : 'triangle-list' }, multisample: { count: pass.n, alphaToCoverageEnabled: a2c && pass.n > 1 },
          fragment: { module: b.fm, targets: pass.colors.map((format, i) => ({ format, writeMask: i < o ? mask : 0, ...(bl && i < o ? { blend: bl } : {}) })) } };
        if (pass.deep) desc.depthStencil = { format: pass.deep, depthWriteEnabled: depth && dmask, depthCompare: depth ? 'less-equal' : 'always' }; pipe = dev.createRenderPipeline(desc); b.pipes.set(key, pipe); b.descs.set(key, desc); G.count.pipes++; if (G.watch) G.watch(b.key + ' ' + key); }
      if (pipe !== lastPipe) pass.setPipeline(lastPipe = pipe);
      // its numbers and textures
      const fs = pass.fb ? 1 : -1, H = pass.fb ? 0 : canvas.height; if (p.f[0] !== fs || p.f[1] !== H || p.f[2] !== look.hdr) { p.f[0] = fs; p.f[1] = H; p.f[2] = look.hdr; p.dirty = true; } if (p.dirty || p.turn !== turn) slice(p);
      let gk = p.buf.id_ + ''; for (let i = 0; i < r.t.length; i++) { const d = r.t[i]; if (!d[3]) continue; const t = (d[1] ? many : flat)[p.units[i]], ok = t && t.gpu && !(pass.fb && pass.fb.has.has(t)); gk += ok ? ',' + t.id + '.' + (t.smp ||= samplerOf(t.s)).id_ : ',0'; }
      let g = p.groups.get(gk); if (!g) { const entries = [{ binding: 0, resource: { buffer: p.buf, size: r.size } }]; for (let i = 0; i < r.t.length; i++) { const d = r.t[i]; if (!d[3]) continue; const t = (d[1] ? many : flat)[p.units[i]], ok = t && t.gpu && !(pass.fb && pass.fb.has.has(t)); entries.push({ binding: 1 + 2 * i, resource: ok ? t.view : d[2] ? blank.depth : d[1] ? blank.many : blank.flat }, { binding: 2 + 2 * i, resource: ok ? t.smp : samplerOf({ min: C.LINEAR, mag: C.LINEAR, u: C.REPEAT, v: C.REPEAT, cmp: d[2], any: 1 }) }); }
        if (p.groups.size > 60) p.groups.clear(); p.groups.set(gk, g = dev.createBindGroup({ layout: b.group, entries })); G.count.groups++; }
      if (g !== lastGroup || p.at !== lastOff) { pass.setBindGroup(0, lastGroup = g, [lastOff = p.at]); }
      sets.forEach((s, i) => { const k = s.b.gpu, w = lastVb[i]; if (w && w[0] === k && w[1] === s.lo) return; pass.setVertexBuffer(i, k, s.lo); lastVb[i] = [k, s.lo]; if (s.b.cur) s.b.cur.used = turn; });
      const v = pass.fb ? vp[1] : canvas.height - vp[1] - vp[3], vk = vp[0] + ',' + v + ',' + vp[2] + ',' + vp[3]; if (vk !== lastVp) { pass.setViewport(vp[0], v, vp[2], vp[3], 0, 1); lastVp = vk; } G.count.draws++; return true;
    };
    const drawA = (mode, first, n, m) => { if (lost || !n || !m || !ready(mode === C.TRIANGLE_STRIP)) return; pass.draw(n, m, first, 0); };
    const drawE = (mode, n, type, at, m) => { if (lost || !n || !m || !ready(false)) return; const wide = type === C.UNSIGNED_INT, b = vao.ib; if (lastIb !== b.gpu) { pass.setIndexBuffer(b.gpu, wide ? 'uint32' : 'uint16'); lastIb = b.gpu; } pass.drawIndexed(n, m, at / (wide ? 4 : 2), 0, 0); };

    // ----- buffers -----
    const slot = t => t === C.ELEMENT_ARRAY_BUFFER ? vao.ib : ab;
    const load = (b, d, index) => { const n = Math.ceil(d.byteLength / 4) * 4; if (!b.live) { if (b.gpu) { const old = b.gpu; drop(() => old.destroy()); } b.gpu = dev.createBuffer({ size: Math.max(4, n), usage: index ? GPUBufferUsage.INDEX : GPUBufferUsage.VERTEX, mappedAtCreation: true }); new Uint8Array(mapped(b.gpu, Math.max(4, n))).set(new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); b.gpu.unmap(); return; }
      // data that changes all the time: a buffer that is in the list of commands must not change, so take the next one
      b.pool ||= []; let c = b.pool.find(c => c.size >= n && c.used !== turn); if (!c) { b.pool = b.pool.filter(c => { if (c.used === turn || c.size >= n) return true; drop(() => c.gpu.destroy()); return false; }); const size = Math.max(4, Math.ceil(n * 1.25 / 256) * 256); b.pool.push(c = { size, used: 0, gpu: dev.createBuffer({ size, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }) }); }
      c.used = turn; encoder(); q.writeBuffer(c.gpu, 0, d.buffer, d.byteOffset, n); b.gpu = c.gpu; b.cur = c; };
    const set = (l, v) => { const p = l.p; if (l.tex !== undefined) { p.units[l.tex] = v[0]; return; } const a = l.whole ? p.i : p.f; for (let i = 0; i < v.length; i++) if (a[l.at + i] !== v[i]) { a[l.at + i] = v[i]; p.dirty = true; } };

    const gl = { ...C, canvas, look, setup, flush, endPass, free: () => { flush(); for (const c of chunks) c.destroy(); chunks.length = 0; cx.unconfigure(); },
      isContextLost: () => lost, getError: () => 0, getExtension: n => n === 'EXT_texture_filter_anisotropic' ? { TEXTURE_MAX_ANISOTROPY_EXT: 34046 } : n === 'EXT_color_buffer_float' ? {} : null,
      getParameter: n => n === C.FRAMEBUFFER_BINDING ? fbD : n === C.READ_FRAMEBUFFER_BINDING ? fbR : n === C.VIEWPORT ? [...vp] : n === C.COLOR_WRITEMASK ? [...cm] : n === C.TEXTURE_BINDING_2D ? flat[unit] : fail('getParameter ' + n),
      enable: n => { if (n === C.BLEND) blend = true; else if (n === C.DEPTH_TEST) depth = true; else a2c = true; }, disable: n => { if (n === C.BLEND) blend = false; else if (n === C.DEPTH_TEST) depth = false; else a2c = false; },
      depthMask: v => { dmask = v; }, depthFunc() { }, colorMask: (...v) => { cm = v; }, blendFunc: (a, b) => { add = b === C.ONE; }, clearColor: (...v) => { cc = v; }, viewport: (...v) => { vp = v; }, pixelStorei: (n, v) => { if (n === C.UNPACK_PREMULTIPLY_ALPHA_WEBGL) premul = v; },
      clear: m => { if (!lost) begin(m); },
      // programs
      program, useProgram: p => { prog = p; }, deleteProgram() { },
      uniform1i: (l, a) => { if (l) set(l, [a]); }, uniform1f: (l, a) => { if (l) set(l, [a]); }, uniform2f: (l, a, b) => { if (l) set(l, [a, b]); }, uniform3f: (l, a, b, c) => { if (l) set(l, [a, b, c]); }, uniform4f: (l, a, b, c, d) => { if (l) set(l, [a, b, c, d]); }, uniform3fv: (l, v) => { if (l) set(l, v); }, uniform4fv: (l, v) => { if (l) set(l, v); },
      uniformMatrix3fv: (l, t, v) => { if (!l) return; for (let c = 0; c < 3; c++) set({ p: l.p, at: l.at + c * 4 }, [v[c * 3], v[c * 3 + 1], v[c * 3 + 2]]); },
      // buffers
      createBuffer: () => ({ id: ++ids, gpu: null, live: false }), deleteBuffer: b => { if (b && b.gpu) { const g = b.gpu; b.gpu = null; drop(() => g.destroy()); } }, bindBuffer: (t, b) => { if (t === C.ELEMENT_ARRAY_BUFFER) vao.ib = b; else ab = b; },
      bufferData: (t, d, use, at = 0, n = 0) => { const b = slot(t); b.live = use !== C.STATIC_DRAW; if (typeof d === 'number') { b.room = d; return; } if (d instanceof ArrayBuffer) d = new Uint8Array(d); if (at || n) d = new Uint8Array(d.buffer, d.byteOffset + at * d.BYTES_PER_ELEMENT, (n || d.length - at) * d.BYTES_PER_ELEMENT); load(b, d, t === C.ELEMENT_ARRAY_BUFFER); },
      bufferSubData: (t, off, d, at = 0, n = 0) => { const b = slot(t); b.live = true; load(b, new Uint8Array(d.buffer, d.byteOffset + at * d.BYTES_PER_ELEMENT, (n || d.length - at) * d.BYTES_PER_ELEMENT), false); },
      createVertexArray: () => ({ id: ++ids, a: attr(), ib: null }), deleteVertexArray() { }, bindVertexArray: v => { vao = v || own; },
      enableVertexAttribArray: i => { vao.a[i].on = true; }, disableVertexAttribArray: i => { vao.a[i].on = false; }, vertexAttribDivisor: (i, n) => { vao.a[i].each = n; }, vertexAttribPointer: (i, k, t, norm, step, at) => { const a = vao.a[i]; a.b = ab; a.k = k; a.t = t; a.norm = norm; a.step = step; a.at = at; },
      drawArrays: (m, f, n) => drawA(m, f, n, 1), drawArraysInstanced: drawA, drawElements: (m, n, t, at) => drawE(m, n, t, at, 1), drawElementsInstanced: drawE,
      // textures
      createTexture: newTex, deleteTexture: t => { if (!t || !t.gpu) return; const g = t.gpu; t.gpu = null; for (const l of [flat, many]) for (let i = 0; i < 32; i++) if (l[i] === t) l[i] = null; drop(() => g.destroy()); }, activeTexture: n => { unit = n - C.TEXTURE0; }, bindTexture: (t, x) => { list(t)[unit] = x; },
      texParameteri: (t, k, v) => { const x = list(t)[unit], s = x.s; if (k === C.TEXTURE_MIN_FILTER) s.min = v; else if (k === C.TEXTURE_MAG_FILTER) s.mag = v; else if (k === C.TEXTURE_WRAP_S) s.u = v; else if (k === C.TEXTURE_WRAP_T) s.v = v; else if (k === C.TEXTURE_COMPARE_MODE) s.cmp = 1; x.smp = null; }, texParameterf: (t, k, v) => { const x = list(t)[unit]; x.s.any = v; x.smp = null; },
      texStorage2D: (t, levels, f, w, h) => alloc(flat[unit], FMT[f], w, h, 1, levels, false), texStorage3D: (t, levels, f, w, h, n) => alloc(many[unit], FMT[f] || 'rgba8unorm', w, h, n, levels, true),
      texImage2D: (...a) => { const t = flat[unit], f = FMT[a[2]], lv = (w, h) => t.s.min === C.LINEAR_MIPMAP_LINEAR ? all(w, h) : 1; if (a.length === 6) { const [w, h] = sizeOf(a[5]); alloc(t, f, w, h, 1, lv(w, h), false); paste(t, 0, 0, a[5]); return; } const w = a[3], h = a[4]; alloc(t, f, w, h, 1, lv(w, h), false); if (a[8]) fill(t, 0, 0, 0, w, h, a[8]); },
      texSubImage2D: (...a) => { const t = flat[unit]; if (a.length === 7) paste(t, a[2], a[3], a[6]); else fill(t, a[2], a[3], 0, a[4], a[5], a[8]); }, texSubImage3D: (t, l, x, y, z, w, h, n, f, k, d) => fill(many[unit], x, y, z, w, h, d),
      generateMipmap: target_ => { const t = list(target_)[unit]; if (lost || !t.gpu || t.levels < 2) return; const e = encoder(); endPass(); const pipe = blitter.pipe(t.f); t.mip ||= {}; for (let z = 0; z < t.n; z++) for (let l = 1; l < t.levels; l++) { const p = e.beginRenderPass({ colorAttachments: [{ view: one(t, z, l), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(pipe); const v = one(t, z, l - 1); p.setBindGroup(0, v.g_ ||= blitter.group(v)); p.draw(3); p.end(); G.count.passes++; } },
      copyTexSubImage2D: (t, l, x, y, sx, sy, w, h) => { const e = encoder(); endPass(); const a = fbR.color[0]; e.copyTextureToTexture({ texture: a.rb ? a.rb.gpu : a.t.gpu, origin: [sx, sy, 0] }, { texture: flat[unit].gpu, origin: [x, y, 0] }, [w, h, 1]); },
      // targets
      createFramebuffer: () => ({ id: ++ids, color: [], depth: null, draw: [0], read: 0, ver: 0, junk: 0, has: new Set(), samples: 1, resolve: null }), deleteFramebuffer() { }, bindFramebuffer: (t, f) => { if (t !== C.READ_FRAMEBUFFER) fbD = f; if (t !== C.DRAW_FRAMEBUFFER) fbR = f; },
      framebufferTexture2D: (t, at, k, x, l) => join(t, at, x ? { t: x, layer: 0 } : null), framebufferTextureLayer: (t, at, x, l, z) => join(t, at, { t: x, layer: z }), framebufferRenderbuffer: (t, at, k, x) => join(t, at, x ? { rb: x } : null),
      drawBuffers: l => { if (fbD) { fbD.draw = l.map((v, i) => v ? i : -1).filter(i => i >= 0); fbD.ver++; } }, readBuffer: n => { if (fbR) fbR.read = n - C.COLOR_ATTACHMENT0; }, invalidateFramebuffer: (t, l) => { const f = t === C.READ_FRAMEBUFFER ? fbR : fbD; if (f) f.junk = 3; else canvas.junk_ = 1; },
      createRenderbuffer: () => ({ id: ++ids, gpu: null, view: null, f: '', n: 1, junk: true }), deleteRenderbuffer: r => { if (r && r.gpu) { const g = r.gpu; r.gpu = null; drop(() => g.destroy()); } }, bindRenderbuffer: (t, r) => { rb = r; }, renderbufferStorage: (t, f, w, h) => room(1, f, w, h), renderbufferStorageMultisample: (t, n, f, w, h) => room(n > 1 ? 4 : 1, f, w, h),
      // The large picture has 4 points for each pixel. The pass itself joins them (resolve), so here it only ends. Other copies: a small picture of a large one
      blitFramebuffer: (x0, y0, x1, y1, X0, Y0, X1, Y1) => { if (lost) return; if (fbR && fbR.resolve) { endPass(); return; } const e = encoder(); endPass(); const s = fbR ? fbR.color[fbR.read] : null, d = fbD.color[0], w = s ? s.rb ? s.rb.w : s.t.w : canvas.width, h = s ? s.rb ? s.rb.h : s.t.h : canvas.height, view = s ? viewOf(s) : cx.getCurrentTexture().createView();
        const r = s ? [x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h] : [x0 / w, 1 - y0 / h, (x1 - x0) / w, -(y1 - y0) / h], b = dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM, mappedAtCreation: true }); new Float32Array(mapped(b, 16)).set(r); b.unmap(); trash.push(() => b.destroy());
        const p = e.beginRenderPass({ colorAttachments: [{ view: viewOf(d), loadOp: 'load', storeOp: 'store' }] }); p.setPipeline(blitter.pipe((d.rb || d.t).f)); p.setBindGroup(0, blitter.group(view, b)); p.setViewport(X0, Y0, X1 - X0, Y1 - Y0, 0, 1); p.draw(3); p.end(); G.count.passes++; },
      // reads a part of the target. The game never waits for it: the numbers come some frames later
      readLater: (x, y, w, h) => { const e = encoder(); endPass(); const a = fbR.color[fbR.read], row = Math.ceil(w * 4 / 256) * 256, b = dev.createBuffer({ size: row * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); e.copyTextureToBuffer({ texture: a.rb ? a.rb.gpu : a.t.gpu, origin: [x, y, a.rb ? 0 : a.layer] }, { buffer: b, bytesPerRow: row }, [w, h, 1]);
        return new Promise((ok, no) => after.push(() => b.mapAsync(GPUMapMode.READ).then(() => { const s = new Uint8Array(b.getMappedRange()), o = new Uint8Array(w * h * 4); for (let i = 0; i < h; i++) o.set(s.subarray(i * row, i * row + w * 4), i * w * 4); b.destroy(); ok(o); }, no))); },
      done: () => q.onSubmittedWorkDone(),
    };
    const join = (t, at, a) => { const f = t === C.READ_FRAMEBUFFER ? fbR : fbD; if (at === C.DEPTH_ATTACHMENT) f.depth = a; else f.color[at - C.COLOR_ATTACHMENT0] = a; if (a && a.rb && a.rb.n > 1) f.samples = a.rb.n; f.has = new Set([...f.color, f.depth].filter(a => a && a.t).map(a => a.t)); f.ver++; };
    const room = (n, f, w, h) => { if (rb.gpu) { const g = rb.gpu; drop(() => g.destroy()); } const deep = f === C.DEPTH_COMPONENT16 || f === C.DEPTH_COMPONENT24, fast = n > 1 && U.TRANSIENT_ATTACHMENT, base = { size: [w, h], format: FMT[f], sampleCount: n };      // fast: the picture stays inside the chip and needs no memory
      let g; try { g = dev.createTexture({ ...base, usage: fast ? U.RENDER_ATTACHMENT | U.TRANSIENT_ATTACHMENT : n > 1 || deep ? U.RENDER_ATTACHMENT : U.RENDER_ATTACHMENT | U.COPY_SRC | U.TEXTURE_BINDING }); } catch (_) { g = dev.createTexture({ ...base, usage: U.RENDER_ATTACHMENT }); } Object.assign(rb, { gpu: g, view: g.createView(), f: FMT[f], n, w, h, junk: true }); };
    return gl;
  };
  return G;
})();

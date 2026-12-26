// To look at one find from the deck: it comes up to you, and your finger tilts and turns it. The deck gives the find, its place and the sun.
// The find is a thin solid body: its picture has a height at each point, and a flat back. For each point of the screen, a ray looks for the body, so the holes and the edges are true.
const LOOK = (() => {
  'use strict';
  const VS = `#version 300 es
  uniform vec2 screen,mid; uniform float size,far; out vec2 p; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; p=q*(1.5+far); vec2 s=(mid+p*size)/screen*2.-1.; gl_Position=vec4(s.x,-s.y,0,1); }`;
  const FS = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform sampler2D col,rel,thn; uniform mat3 M; uniform vec3 sun,tint; uniform vec2 drop,oil; uniform float thick,zb,zt,wide,size,lift,wet,bleach,gloss,shell,pale,seen; in vec2 p; out vec4 o;
  float hash(vec2 q){ q=fract(q*vec2(.1031,.1130)); q+=dot(q,q.yx+33.33); return fract((q.x+q.y)*q.x*43.7); }
  float noise(vec2 q){ q+=60.; vec2 i=floor(q), f=q-i; f*=f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
  vec2 uv(vec2 q){ return q/wide*.5+.5; }
  bool body(vec3 q){ vec2 t=uv(q.xy); vec4 r=textureLod(rel,t,0.); return q.z<r.r && q.z>r.r-thick/sqrt(max(.02,1.-dot(r.gb,r.gb))) && textureLod(col,t,0.).a>.5; }
  vec4 one(vec2 p){
    vec3 eye=vec3(0,0,6.5)*M, d=normalize(vec3(p,0)-vec3(0,0,6.5))*M; if(d.z>-.02) return vec4(0);      // from the screen to the find
    float a=(zt-eye.z)/d.z, b=(zb-eye.z)/d.z, n=min(84.,ceil(5.+(zt-zb)/(thick*.45)+64.*min(1.,length(d.xy)/-d.z*(zt-zb)*2.2))), s=(b-a)/n, t=a, was=a; bool hit=false;
    for(int i=0;i<=84;i++){ if(float(i)>n) break; t=a+s*float(i); if(body(eye+d*t)){ hit=true; break; } was=t; } if(!hit) return vec4(0);
    if(t>was) for(int i=0;i<6;i++){ float m=(t+was)*.5; if(body(eye+d*m)) t=m; else was=m; }
    vec3 q=eye+d*t; vec2 u=uv(q.xy); vec4 c=textureLod(col,u,0.), r=textureLod(rel,u,0.); float thin=textureLod(thn,u,0.).r; c.rgb/=max(.3,c.a);
    float deep=r.r-q.z, under=step(thick*.7/sqrt(max(.02,1.-dot(r.gb,r.gb))),deep)*shell, side=smoothstep(.012,.03,deep)*(1.-under); vec3 N=normalize(vec3(r.g,r.b,sqrt(max(.02,1.-dot(r.gb,r.gb)))));
    if(side>0.){ float e=2.5/512.; vec2 g=vec2(textureLod(col,u+vec2(e,0),0.).a-textureLod(col,u-vec2(e,0),0.).a,textureLod(col,u+vec2(0,e),0.).a-textureLod(col,u-vec2(0,e),0.).a); N=normalize(mix(N,normalize(vec3(-g*2.,.12)),side)); c.rgb=mix(c.rgb,vec3(.97,.94,.89),side*.35*(1.-shell)); thin=max(thin,side*.5); }
    if(under>0.) N=-N; 
    vec3 L=normalize(sun*M), V=-d, up=vec3(0,0,1)*M; float lz=sun.z, nz=max(0.,dot(N,up)), raw=dot(N,L), sh=0.;
    if(raw>-.1&&L.z>.02){ float far=min(.9,(zt-q.z)/L.z); for(int i=1;i<=18;i++){ float s=.012+far*pow(float(i)/18.,1.5); vec3 k=q+N*.006+L*s; vec2 w=uv(k.xy); if(k.z<zt) sh=max(sh,clamp((textureLod(rel,w,0.).r-k.z)/(.014+s*.16),0.,1.)*smoothstep(.3,.7,textureLod(col,w,0.).a)); } } sh=1.-sh;
    float W=smoothstep(0.,.3,wet)*(1.-smoothstep(.66*wet-.15,.66*wet+.06,length(u-.5-oil))), chalk=mix(mix(.22,.05,lift),.04,shell), full=mix(mix(.70,.60,lift),mix(.74,.62,lift),shell), open=mix(mix(.36,.23,lift),.27,shell), ao=r.a;
    vec3 A=mix(min(c.rgb,1.),vec3(.98,.965,.933),bleach*mix(mix(.40,.12,pale),.13,shell)); A=pow(A,vec3(2.2))*(1.-W*(1.-mix(vec3(.62,.58,.515),vec3(.72,.70,.68),shell)));
    // The sun goes through the find. 'away': how far the find turns its face from the sun. Then the face is in shade, and the sun is on its back.
    float away=(1.-smoothstep(.40,1.02,L.z/lz))*lift, rad=length(q.xy); vec2 toSun=normalize(L.xy+vec2(1e-4)); vec3 tr;
    // A sand dollar has two thin walls. In the middle they are thinnest; near the edge there are more and more pillars between them, and you see them as dark grains. The pores of the petals are small holes.
    { float grain_=noise(q.xy*34.)*.5+noise(q.xy*71.)*.5, more=smoothstep(.30,.92,rad), net=1.-(.04+.09*more)*(1.-grain_)*2., T=(mix(1.,.74,smoothstep(.10,.88,rad))+.34*(1.-smoothstep(.0,.065,r.r)))*net*(1.-.50*min(1.,length(r.gb)*2.2))*(.90+.10*noise(q.xy*4.+9.))+(1.-r.a)*.5*(1.-more);
      T*=.80+.20*smoothstep(-.95,.75,dot(q.xy,toSun)); tr=mix(vec3(1.,.90,.78),vec3(1.,.97,.92),smoothstep(.15,.85,T))*T; }
    tr=mix(tr,vec3(thin)*(1.-.50*smoothstep(.16,.42,r.r))*(.60+.40*smoothstep(-.8,.7,dot(q.xy,toSun))),shell)*lift; raw-=mix(.24,.20,shell)*away;
    vec3 wrap=chalk+thin*.22*(1.-lift)+tr*mix(vec3(.10,.08,.06),vec3(.14,.09,.06),shell), sunny=max(vec3(0),(raw+wrap)/(lz+wrap))*mix(vec3(sh),vec3(1),tr*mix(vec3(.40,.34,.28),vec3(.42,.28,.22),shell)); float clear=smoothstep(1.4,1.8,gloss), G=gloss*(1.-mix(.6,.1,clear)*bleach)*(1.-W)+W*mix(.55,1.25,shell), h=max(0.,dot(N,normalize(L+V)));
    vec3 SUNC=vec3(1.06,1.,.92), SKY=vec3(.90,.98,1.10); float sp=G*sh*step(0.,raw)*(pow(h,22.)*.075+pow(h,90.+260.*W)*(.42+.55*W)), fr=pow(1.-max(0.,dot(N,V)),2.5)*.16*G; { vec3 n=M*N; float a=pow(max(0.,dot(n,normalize(vec3(-.10,-.52,1.)))),70.), b=pow(max(0.,dot(n,normalize(vec3(.42,.30,1.)))),26.); fr+=clear*(1.-under)*(a*.16+b*.06); sp=mix(sp,.24*(1.-exp(-sp/.24)),clear); }      // a glassy shell also shows the bright sky
    vec3 l=A*(SUNC*full*min(vec3(1.4),sunny)+SKY*open*(.62+.38*nz)*ao+.10*(1.-nz)*(1.-.5*W))+A*A*thin*.34*(1.-lift)*(.35+.65*sh)*max(0.,1.1-max(0.,raw/lz))+pow(A,mix(vec3(1.),vec3(1.35),shell))*tr*(mix(.04,.05,shell)+mix(1.18,.74,shell)*away)*(1.-.35*W)+SUNC*sp+SKY*fr;
    l=mix(l,.74+.26*(1.-exp((.74-l)/.26)),step(.74,l)); return vec4(pow(l,vec3(1./2.2))*tint,1.-max(0.,thin)*.10*(1.-side));
  }
  void main(){
    vec4 c=vec4(0); vec2 e=vec2(.25/size); 
    vec4 m=length(p)<1.55?one(p):vec4(0); float rough=fwidth(m.a)+fwidth(dot(m.rgb,vec3(.33)))*1.6;
    if(length(p)<1.55){
      // four looks at the edges, one is enough in the middle
      float near=textureLod(col,uv(inverse(mat2(M))*p),2.5).a; if(near<.985||m.a<.5||rough>.12){ if(near>.001||m.a>0.){ c=vec4(0); for(int i=0;i<4;i++){ vec4 k=one(p+e*(vec2(i&1,i>>1)*2.-1.)*vec2(1.,.6)+e*vec2((i>>1)*2-1,(i&1)*2-1)*.3); c+=vec4(k.rgb*k.a,k.a)*.25; } } } else c=vec4(m.rgb*m.a,m.a); }
    // its shadow on the wood, far below it
    float s=0.; vec2 b=p-drop; mat2 I=inverse(mat2(M)); for(int i=0;i<12;i++){ float a=float(i)*2.4, r=sqrt((float(i)+.5)/12.)*(.05+.26*lift); s+=textureLod(col,uv(I*(b+r*vec2(cos(a),sin(a)))),2.+2.6*lift).a; } s*=mix(.45,.42,lift)/12.;
    // a coloured shell also colours its shadow, because light goes through it; and its thin edge shines a little into the air
    vec4 k=textureLod(col,uv(I*b),6.); vec3 dark=mix(vec3(.13,.115,.14),pow(k.rgb/max(.05,k.a),vec3(1.4))*.62,shell*.55*lift*step(.05,k.a)); float air=0.; for(int i=0;i<6;i++){ float a=float(i)*1.0472; air+=textureLod(col,uv(I*(p+.035*vec2(cos(a),sin(a)))),4.).a; }
    o=c+vec4(dark*s,s)*(1.-c.a)+vec4(vec3(1.,.93,.82)*pow(air/6.,2.)*(1.-c.a)*lift*(1.-wet)*mix(.0,.04,shell),0.); o*=seen;
  }`;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t), LIFT = .55;
  let cv, gl, U, tex = [], on = false, now = null, w, h, dpr, last = 0, press = new Map(), spin = 0, tx = 0, ty = 0, vs = 0, vx = 0, vy = 0, t = 0, way = 1, rest = 0, clock = 0, seen = 1;
  function start(canvas) {
    if (gl && cv === canvas && !gl.isContextLost()) return true; cv = canvas; gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return false;
    const P = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const q = gl.createShader(k); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(q)); gl = null; return false; } gl.attachShader(P, q); }
    gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { gl = null; return false; } gl.useProgram(P); gl.bindVertexArray(gl.createVertexArray()); U = {}; for (let i = 0, n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(P, i).name; U[k] = gl.getUniformLocation(P, k); }
    tex = [0, 1, 2].map(i => { const q = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, q); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, i ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return q; });
    gl.uniform1i(U.col, 0); gl.uniform1i(U.rel, 1); gl.uniform1i(U.thn, 2); gl.disable(gl.BLEND); return true;
  }
  // Colours, heights, slopes and shade of the find, as pictures for the ray
  function load(raw, shell) {
    const { S, H, C } = raw, n = S * S, R = 98 * S / 256, col = new Uint8Array(n * 4), rel = new Float32Array(n * 4), thn = new Uint8Array(n), Z = new Float32Array(n); let low = 1e9, top = -1e9;
    for (let i = 0; i < n; i++) if (C[i * 5 + 3] > .5) { if (H[i] < low) low = H[i]; if (H[i] > top) top = H[i]; }
    const grow = shell && raw.gloss > .06 ? low < 0 ? 1.1 : 1.35 : 1; for (let i = 0; i < n; i++) Z[i] = C[i * 5 + 3] > 0 ? Math.max(0, H[i] - low) * grow / R : -1;
    // the height at the very edge goes one step out, so the edge does not fall
    const from = new Int32Array(n); for (let k = 0; k < 2; k++) { const old = Z.slice(); for (let i = S + 1; i < n - S - 1; i++) if (old[i] < 0) for (const j of [i - 1, i + 1, i - S, i + S]) if (old[j] > Z[i]) { Z[i] = old[j]; from[i] = from[j] || j; } }
    const q = S >> 2, m = new Float32Array(q * q); for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) m[y * q + x] = Math.max(0, Z[(y * 4 + 2) * S + x * 4 + 2]);
    const soft = new Float32Array(q * q); for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) { let v = 0, k = 0; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < q && Y < q) { v += m[Y * q + X]; k++; } } soft[y * q + x] = v / k; }
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
      const i = y * S + x, j = i * 5, a = clamp(C[j + 3]), T = C[j + 4], p = i * 4; thn[i] = 255 * clamp(T); rel[p] = Z[i]; rel[p + 3] = 1; if (!a) continue;
      for (let k = 0; k < 3; k++) col[p + k] = Math.min(255, C[j + k]) * a; col[p + 3] = 255 * a; const at = q => C[q * 5 + 3] > .3 && C[q * 5 + 4] >= 0 ? Z[q] : Z[i];
      const dx = T < 0 ? 0 : (at(i - 1) - at(i + 1)) * .5 * R, dy = T < 0 ? 0 : (at(i - S) - at(i + S)) * .5 * R, l = 1 / Math.sqrt(1 + dx * dx + dy * dy); rel[p + 1] = dx * l; rel[p + 2] = dy * l;
      const u = clamp(x / 4 - .5, 0, q - 1.001), v = clamp(y / 4 - .5, 0, q - 1.001), X = u | 0, Y = v | 0, f = u - X, g = v - Y, s = (soft[Y * q + X] * (1 - f) + soft[Y * q + X + 1] * f) * (1 - g) + (soft[Y * q + q + X] * (1 - f) + soft[Y * q + q + X + 1] * f) * g; rel[p + 3] = 1 - .42 * ease(clamp((s - Z[i]) / .092));
    }
    for (let i = 0; i < n; i++) if (from[i]) for (let k = 1; k < 4; k++) rel[i * 4 + k] = rel[from[i] * 4 + k];
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, col); gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[1]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, S, S, 0, gl.RGBA, gl.FLOAT, rel); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex[2]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, S, S, 0, gl.RED, gl.UNSIGNED_BYTE, thn);
    gl.uniform1f(U.zb, -.016); gl.uniform1f(U.thick, shell && raw.gloss > .06 ? .05 : 9); gl.uniform1f(U.zt, (top - low) * grow / R + .004); gl.uniform1f(U.wide, 128 / 98);
  }
  // Only a little: enough to see its edge and to let the light go over it and through it.
  function step(dt) {
    clock += dt; t = clamp(t + way * dt / LIFT); rest = press.size ? 0 : rest + dt;
    if (!press.size) { const k = Math.exp(-dt * 2.2); spin += vs * dt; tx += vx * dt; ty += vy * dt; vs *= k; vx *= k; vy *= k; const q = Math.min(1, dt * 1.1 * clamp((rest - .7) / 1.2)); spin -= spin * q; tx += (.13 * Math.sin(clock * .8) - tx) * q; ty += (.16 + .09 * Math.cos(clock * .63) - ty) * q; }   // it goes back slowly and moves a little in your hand
    const l = Math.hypot(tx, ty), max = .62; if (l > max) { const k = max / l; tx *= k; ty *= k; vx *= .5; vy *= .5; }
  }
  function draw() {
    const e = ease(t), big = near(), s = now.size + (big - now.size) * e, X = now.x + (w / 2 - now.x) * e, Y = now.y + (h * .5 - now.y) * e, a = now.a + spin * e, ax = tx * e, ay = ty * e, th = Math.hypot(ax, ay), ux = th ? ax / th : 1, uy = th ? ay / th : 0, c = Math.cos(th), n = Math.sin(th);
    const tilt = (x, y, z) => { const u = x * ux + y * uy, r = u * c + z * n; return [x + (r - u) * ux, y + (r - u) * uy, z * c - u * n]; }, ca = Math.cos(a), sa = Math.sin(a);
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniformMatrix3fv(U.M, false, [...tilt(ca, sa, 0), ...tilt(-sa, ca, 0), ...tilt(0, 0, 1)]);
    const [sx, sy] = now.sun, l = 1 / Math.hypot(sx, sy, 1); gl.uniform3f(U.sun, -sx * l, -sy * l, l); gl.uniform2f(U.screen, w, h); gl.uniform2f(U.mid, X, Y); gl.uniform1f(U.size, s); gl.uniform1f(U.lift, e); gl.uniform1f(U.far, .15 + .55 * e); gl.uniform2f(U.drop, sx * .34 * e, sy * .34 * e); gl.uniform1f(U.seen, seen); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function frame(m) {
    if (!on) return; const dt = Math.min(.034, (m - last) / 1000 || .016); last = m; step(dt);
    if (way < 0 && t <= 0) { if (now.done) { now.done(); now.done = null; } seen -= dt * 7; if (seen <= 0) return stop(); }       // it lies on the wood again
    draw(); requestAnimationFrame(frame);
  }
  function stop() { on = false; press.clear(); cv.style.display = 'none'; if (now && now.done) now.done(); now = null; }
  // ---------- touch ----------
  // A finger near the middle tilts the find; a finger at its edge that goes round turns it. Two fingers turn it too.
  const near = () => Math.min(w * .27, h * .19, 170), mid = () => [w / 2, h * .5, near() * 1.25];
  function turn(p, x, y, dt) {
    const [X, Y, R] = mid(), dx = x - p.x, dy = y - p.y, rx = p.x - X, ry = p.y - Y, r = Math.hypot(rx, ry) || 1; let da, k;
    if (press.size > 1) { const o = [...press.values()].find(q => q !== p), a0 = Math.atan2(p.y - o.y, p.x - o.x), a1 = Math.atan2(y - o.y, x - o.x); da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)); k = .5; }
    else { const m = ease(clamp((r / R - .55) / .4)); da = (rx * dy - ry * dx) / (r * Math.max(r, R * .6)) * m; k = 1; const out = (rx * dx + ry * dy) / r; tilt((dx * (1 - m) + rx / r * out * m) / R, (dy * (1 - m) + ry / r * out * m) / R, dt); }
    da *= Math.max(.1, 1 - Math.abs(spin) / .8); spin += da; vs = .6 * vs + .4 * da / dt * k; if (press.size > 1) tilt(dx * .3 / R, dy * .3 / R, dt); p.x = x; p.y = y;
  }
  function tilt(a, b, dt) { const l = Math.hypot(tx, ty), more = tx * a + ty * b > 0 ? 1 - .85 * ease(clamp(l / .62)) : 1; a *= more * 1.15; b *= more * 1.15; tx += a; ty += b; vx = .6 * vx + .4 * a / dt; vy = .6 * vy + .4 * b / dt; }
  function down(e) { e.preventDefault(); if (way < 0 || press.size > 1) return; try { cv.setPointerCapture(e.pointerId); } catch (_) { } press.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, t0: e.timeStamp, far: 0 }); vs = vx = vy = 0; }
  function move(e) { const p = press.get(e.pointerId); if (!p || way < 0) return; const dt = Math.max(.004, (e.timeStamp - p.t) / 1000); p.t = e.timeStamp; p.far = Math.max(p.far, Math.hypot(e.clientX - p.x0, e.clientY - p.y0)); turn(p, e.clientX, e.clientY, dt); }
  function up(e) { const p = press.get(e.pointerId); if (!p) return; press.delete(e.pointerId); if (e.timeStamp - p.t > 90) vs = vx = vy = 0; const [X, Y, R] = mid(); if (e.type === 'pointerup' && p.far < 8 && e.timeStamp - p.t0 < 400 && Math.hypot(p.x - X, p.y - Y) > R * 1.1) back(); }     // a tap beside it puts it back
  function back() { if (!on || way < 0) return false; way = -1; press.clear(); vs = vx = vy = 0; const T = Math.PI * 2; spin -= Math.round(spin / T) * T; if (now.leave) now.leave(); return true; }
  return {
    get on() { return on; }, get state() { return { t, way, tx, ty, spin, seen }; }, back,
    // f: { raw, size, x, y, a, sun, tint, dry, shell, pale, seed }, leave: it starts to go back, done: it is back
    open(canvas, f) {
      if (on || !start(canvas)) return false; w = cv.parentNode.clientWidth; h = cv.parentNode.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = w * dpr | 0; cv.height = h * dpr | 0; now = f; load(f.raw, f.shell); f.raw = null;
      const wet = 1 - ease(clamp(f.dry / .72)), q = Math.max(...f.tint); gl.uniform1f(U.wet, wet); gl.uniform1f(U.bleach, ease(clamp((f.dry - .35) / .65))); gl.uniform1f(U.gloss, f.gloss); gl.uniform1f(U.shell, f.shell ? 1 : 0); gl.uniform1f(U.pale, f.pale ? 1 : 0); gl.uniform2f(U.oil, f.oil[0], f.oil[1]); gl.uniform3f(U.tint, f.tint[0] / q, f.tint[1] / q, f.tint[2] / q);
      press.clear(); spin = vs = vx = vy = t = clock = rest = 0; tx = .1; ty = .24; way = 1; seen = 1; on = true; cv.style.display = 'block'; cv.onpointerdown = down; cv.onpointermove = move; cv.onpointerup = cv.onpointercancel = up; cv.onwheel = e => { e.preventDefault(); ty = clamp(ty + e.deltaY * .001, -.6, .6); rest = 0; }; last = performance.now(); draw(); requestAnimationFrame(frame); return true;
    },
    pose(a, b) { t = 1; tx = a; ty = b; draw(); },
    stop() { if (on) stop(); }
  };
})();

// The collection: a diver's bag of blue nylon mesh, open at the top. It is wider and longer than the screen, so only its top edge shows. The finds lie in it in groups. Drag one out over the black band and let go to drop it.
// open(canvas, how many, {drop, close}) shows the bag, fill(groups, count) puts the finds in: { r, pic, rad, kind }.
const NET = (() => {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const MOST = 150, BAND = 38, HOP = .09, M = 80;   // M: cloth past each side of the screen, for when the bag swings
                           // BAND: height of the black webbing at the top
  let cv, g, dpr = 1, w = 0, h = 0, on = false, items = [], rows = [], gone = [], total = 0, inset = 0, kinds, held = null, press = null, cb = {}, B, wall, layers, sway = 0, swayV = 0, still = 0, last = 0, clock = 0, calm = false, shown = 0, filled = false;
  const half = t => B.R * (t < .16 ? .93 + .07 * Math.sin(Math.max(0, t) / .16 * Math.PI / 2) : t < B.t0 ? 1 : 1 - B.cr * (1 - Math.sqrt(Math.max(0, 1 - ((t - B.t0) / (1 - B.t0)) ** 2))));
  const skew = y => (y + 30) * sway;                             // the bag swings a little, from a point above the screen
  function size(canvas) {
    w = canvas.clientWidth || document.body.clientWidth || innerWidth; h = canvas.clientHeight || document.body.clientHeight || innerHeight; inset = Math.max(0, parseFloat(getComputedStyle(canvas.parentNode.querySelector('.close')).top) - 16) || 0;
    dpr = Math.min(devicePixelRatio || 1, 2); calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function shape() {
    const top = Math.max(136 + inset, h * .20), H = h - top + 110, R = (w / 2 + 130) / .93, c = 60;
    B = { x: w / 2, y: top, H, R, wide: Math.min(w / 2 - 14, 380), low: h - 50, t0: 1 - c / H, cr: c / R }; wall = [];
    for (let i = 0; i <= 44; i++) { const t = i < 18 ? i / 18 * .16 : i < 24 ? .16 + (i - 18) / 6 * (B.t0 - .16) : B.t0 + (1 - B.t0) * Math.sin((i - 24) / 20 * Math.PI / 2); wall.push([half(t), B.y + H * t]); } wall.push([0, B.y + H]);
  }
  // Distance from the net: above 0 inside. nx, ny: the way in
  function inside(x, y) {
    const sx = x < B.x ? -1 : 1, dx = Math.abs(x - B.x); if (y < B.y) return { d: half(0) - dx, nx: -sx, ny: 0 };
    let best = 1e9, nx = 0, ny = 0, sign = 1;
    for (let i = 1; i < wall.length; i++) { const [ax, ay] = wall[i - 1], ex = wall[i][0] - ax, ey = wall[i][1] - ay, l2 = ex * ex + ey * ey, t = Math.max(0, Math.min(1, ((dx - ax) * ex + (y - ay) * ey) / l2)), qx = dx - ax - ex * t, qy = y - ay - ey * t, d = qx * qx + qy * qy; if (d < best) { best = d; const l = Math.sqrt(l2); nx = -ey / l; ny = ex / l; sign = qx * nx + qy * ny >= 0 ? 1 : -1; } }
    if (nx > 0 || ny > 0 && dx < 1e-6) { nx = -Math.abs(nx); } return { d: Math.sqrt(best) * sign, nx: nx * sx, ny };
  }
  // ---------- the cloth ----------
  // A small WebGL program draws the cloth one time for each screen size. part 0: the back of the band and the mesh, part 1: the band in front of the finds.
  const CLOTH = `#version 300 es
precision highp float;precision highp int;out vec4 o;uniform vec2 size,at;uniform float dpr,H,R,t0,cr,band;uniform int part;
uint hs(uvec2 p){uint h=p.x*374761393u+p.y*668265263u;h=(h^(h>>13))*1274126177u;h=(h^(h>>15))*2246822519u;return h^(h>>16);}
float h1(vec2 c){return float(hs(uvec2(ivec2(c+1000.)))&0xffffu)/65535.;}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float ridge(float v){v=(v-.5)*3.2;return exp(-v*v);}   // a soft, round fold
// distance inside the edge of the bag. The cloth is soft, so the edge is a little uneven.
float edge(vec2 p){float t=p.y/H,w=R*(.93+.07*sin(clamp(t/.16,0.,1.)*1.5708)),un=(vn(p/52.+40.)-.5)*8.+(vn(p/15.+90.)-.5)*1.6;float c=R*cr;vec2 q=vec2(abs(p.x)-w+c,max(p.y,H*.5)-H+c);return c-length(max(q,0.))-min(max(q.x,q.y),0.)+un-3.;}
// the shape of the cloth: gathers that start at the band, long soft creases, and the pull to the lower corners
float cloth(vec2 p){float t=p.y/H,x=p.x+(vn(p/90.)-.5)*34.*t,down=exp(-t*3.2);
 float g=vn(vec2(x/26.,p.y/210.))*8.*down+vn(vec2(x/11.+40.,p.y/80.))*2.6*exp(-t*9.);
 vec2 d=vec2(p.x*.80+p.y*.60,p.y*.80-p.x*.60),e=vec2(p.x*.78-p.y*.62,p.y*.78+p.x*.62);float side=smoothstep(-.7,.7,p.x/R);
 float s=pow(ridge(vn(vec2(d.x/62.,d.y/230.)+7.)),2.)*8.*side+pow(ridge(vn(vec2(e.x/58.,e.y/210.)+21.)),2.)*8.*(1.-side)+pow(ridge(vn(vec2(p.x/130.,p.y/46.)+60.)),2.)*4.5*smoothstep(.5,1.,t);
 return g+s*smoothstep(.02,.3,t)+vn(p/120.+33.)*34.+vn(p/58.+3.)*15.+vn(p/21.+9.)*2.2;}
// knitted mesh: six-sided holes with soft corners, longer than wide. x: how much thread, y: roundness of the thread
vec2 mesh(vec2 q,float pitch,float aa){q/=pitch;q.y*=.88;vec2 s=vec2(1.,1.732),a=mod(q,s)-s*.5,b=mod(q-s*.5,s)-s*.5,g=dot(a,a)<dot(b,b)?a:b;vec2 v=abs(g);float hx=max(v.x,dot(v,vec2(.5,.866))),rd=length(g);float d=mix(hx,rd*.95,.82);d=.5-d;float th=.205;
 return vec2(1.-smoothstep(th-aa,th+aa,d),clamp(1.-d/th,0.,1.));}
void main(){vec2 p=vec2(gl_FragCoord.x,size.y*dpr-gl_FragCoord.y)/dpr-at;float aa1=1./dpr;vec3 L=normalize(vec3(-.55,-.62,.66));vec4 c=vec4(0);   // c: colour that is already multiplied by its opacity
 if(part==0){
  float e=edge(p),shade=smoothstep(-22.,0.,edge(p-vec2(3.,10.)))*.34*smoothstep(0.,20.,p.y);c=vec4(vec3(.01,.08,.15)*shade,shade);
  float inb=smoothstep(-aa1,aa1,e)*step(0.,p.y);
  if(inb>0.){
   float h=cloth(p),E=1.5;vec2 gr=vec2(cloth(p+vec2(E,0))-h,cloth(p+vec2(0,E))-h)/E;vec3 n=normalize(vec3(-gr*1.2,1.));
   vec2 q=p-gr*7.+vec2(vn(p/130.+2.),vn(p/130.+31.))*20.;q=vec2(q.x*.995-q.y*.06,q.y*.995+q.x*.06);   // the threads follow the folds
   float tilt=length(gr),P=7.6,aa=.55*aa1/P*(1.+tilt);
   // the other side of the bag, seen through the holes: darker, blue from the water, and out of step
   vec2 q2=p*mat2(.995,.075,-.075,.995)+vec2(vn(p/110.+80.),vn(p/110.+55.))*46.;vec2 b=mesh(q2,P*.95,aa*1.7);float dark=.5+.5*vn(p/70.+77.);
   vec3 under=mix(vec3(.016,.090,.145),vec3(.020,.085,.200)*(.65+.6*dark),b.x);float ua=mix(.34,.90,b.x);
   q+=(vec2(vn(p/2.3),vn(p/2.3+70.))-.5)*1.5+(vec2(vn(p/9.+15.),vn(p/9.+50.))-.5)*2.6;   // no two holes are the same
   vec2 m=mesh(q,P,aa);float hair=pow(1.-min(abs(vn(vec2(p.x*.9+p.y*.5,p.y*.35-p.x*.2)+20.)-.5)*7.,1.),2.)*smoothstep(.45,.8,vn(p/5.+66.));hair=max(hair,pow(1.-min(abs(vn(vec2(p.x*.3-p.y*.25,p.y*.95+p.x*.4)+90.)-.5)*7.,1.),2.)*smoothstep(.5,.85,vn(p/6.+12.)));m.x=max(m.x,hair*.55);   // loose fibres across the holes
   // light on one thread: it is round and has two twisted yarns
   vec2 g2=vec2(mesh(q+vec2(.5,0),P,aa).y-mesh(q-vec2(.5,0),P,aa).y,mesh(q+vec2(0,.5),P,aa).y-mesh(q-vec2(0,.5),P,aa).y);
   vec3 tn=normalize(vec3(n.xy*1.2-g2*.85,1.));float dif=max(dot(tn,L),0.),fold=max(dot(n,L),0.),yarn=.72+.34*vn(vec2(q.x+q.y,q.x-q.y)*1.9)+.26*vn(p*3.1);
   vec3 v=vec3(0,0,1),hv=normalize(L+v);float gl=pow(max(dot(tn,hv),0.),26.)*.40*smoothstep(.45,.85,fold);
   vec3 dye=mix(vec3(.024,.120,.300),vec3(.036,.165,.385),vn(p/64.+5.));dye=mix(dye,vec3(.13,.22,.33),.22*vn(p/14.)+.10*vn(p/2.3));   // a little worn and faded
   vec3 th=dye*yarn*(.26+1.05*dif*dif+.75*fold*fold)+vec3(.50,.70,.92)*gl;
   float cav=smoothstep(-7.,7.,h-(cloth(p+vec2(9,0))+cloth(p-vec2(9,0))+cloth(p+vec2(0,9))+cloth(p-vec2(0,9)))*.25+2.5);th*=mix(.55,1.08,cav);under*=mix(.6,1.05,cav);
   under*=1.-.45*mesh(q+vec2(1.1,1.7),P,aa*2.).x;   // the shadow of the front threads on what is behind them
   float worn=smoothstep(.48,.80,vn(p/41.+120.)*.65+vn(p/13.+81.)*.35);th=mix(th,vec3(dot(th,vec3(.3,.5,.2)))*vec3(1.05,1.22,1.38),.20+.38*worn);th*=.80+.40*h1(floor(p*dpr*.7))+.22*(vn(p*1.3+5.)-.5);   // faded yarn and fine grain
   vec3 col=mix(under*ua,th,m.x);float al=mix(ua,.985,m.x);
   // sand and salt that stick to the bag, more in some places
   for(int i=0;i<2;i++){float f=float(i),N=3.4+f*3.;vec2 gq=p/N+f*37.,id=floor(gq);float a=h1(id+3.),b=h1(id+vec2(61.,17.)),c_=h1(id+vec2(19.,83.)),much=smoothstep(.45,.85,vn(p/47.+200.))*.085+.004,rr=(.55+.65*c_)/N,dd=length((fract(gq)-.5-(vec2(b,c_)-.5)*.5)*vec2(1.,.8+.5*a*9.))/rr,on=step(a,much)*(1.-smoothstep(1.-aa1/N/rr,1.+aa1/N/rr,dd))*(.35+.65*m.x);
    col=mix(col,mix(vec3(.62,.55,.46),vec3(.86,.85,.82),b)*(.55+.6*max(dif,.3)),on);al=mix(al,1.,on);}
   // round body: the sides turn away. Dark below the band.
   float body=mix(.40,1.,smoothstep(0.,R*.42,e))*mix(1.08,.74,smoothstep(.2,1.,p.y/H))*mix(1.10,.86,smoothstep(-R,R,p.x))*mix(.38,1.,smoothstep(8.,56.,p.y));col*=body;
   // binding tape round the edge, sewn over the mesh, with small puckers
   float tw=8.5,tp=smoothstep(tw+aa1,tw-aa1,e+(vn(p/9.)-.5)*1.2);if(tp>0.){float along=p.y+p.x*.9*smoothstep(H-R*cr,H,p.y)*-sign(p.x),k=clamp(e/tw,0.,1.),rnd=sin(k*3.1416),pk=vn(vec2(along/7.,3.))*.6+vn(vec2(along/3.1,8.))*.4,rib=.5+.5*sin(along*3.1+k*2.);
     vec2 out_=normalize(vec2(edge(p-vec2(1,0))-edge(p+vec2(1,0)),edge(p-vec2(0,1))-edge(p+vec2(0,1)))+1e-4);float li=dot(normalize(vec3(out_*(1.-2.*k)*1.1,.8)),L);
     vec3 tape=vec3(.030,.036,.044)*(.45+.9*max(li,0.)+.5*rib*rnd+.7*(pk-.4))+vec3(.16,.20,.25)*pow(max(li,0.),6.)*(.25+.5*pk);float st=smoothstep(.55,.25,abs(e-tw*.74))*smoothstep(.30,.42,abs(fract(along/3.6)-.5));tape=mix(tape,vec3(.11,.14,.18)*(.6+.8*max(li,0.)),st);
     col=mix(col,tape,tp);al=mix(al,1.,tp);}else col*=mix(.45,1.,smoothstep(tw-1.,tw+7.,e));
   c=mix(c,vec4(col,al),inb);}
 }
 // the band: a sleeve of black webbing that the string pulls together
 float back=part==0?1.:0.;vec2 q=p;float W=R*.93+7.,wx=q.x/W;q.y-=(back>.5?-1.:1.)*7.*(1.-wx*wx)-13.*back;float gath=vn(vec2(q.x/9.+back*30.,1.5)),g2=vn(vec2(q.x/4.2+11.,4.+q.y/50.));
 float top=-band*.5+(gath-.5)*.5+(vn(vec2(q.x/80.,8.+back*5.))-.5)*3.2,bot=band*.5+(vn(vec2(q.x/60.+70.,6.))-.5)*1.6,in_=min(min(q.y-top,bot-q.y),W-abs(q.x)+(vn(vec2(q.y/12.,2.+sign(q.x)))-.5)*3.);
 float drop=smoothstep(-13.,2.,min(q.y-6.-top,bot+5.-q.y))*smoothstep(-3.,1.,W-7.-abs(q.x))*.62*(1.-back);c=vec4(c.rgb*(1.-drop),c.a+(1.-c.a)*drop);
 float ib=smoothstep(-aa1*.6,aa1*.6,in_);
 if(ib>0.){float k=clamp((q.y-top)/(bot-top),0.,1.),f=1.8;
  #define BH(X) (pow(ridge(vn(vec2((X)/58.+back*30.,1.5+q.y/300.))),1.4)*2.2+vn(vec2((X)/95.,3.))*9.+vn(vec2((X)/26.,6.+q.y/200.))*.8)   // stiff, flat webbing: only wide, soft waves
  float hh=BH(q.x),dx=(BH(q.x+f)-BH(q.x-f))/(2.*f),puff=(k-.5)*1.5;vec3 n=normalize(vec3(-dx*1.15,-(-puff)*.9,1.));
  // tight nylon weave: small, long, round stitches in columns, each column half a stitch lower than the one beside it. Nylon is smooth, so each stitch has its own small shine.
  vec2 w=vec2(q.x+dx*2.5,q.y)+(vec2(vn(q/5.+9.),vn(q/5.+44.))-.5)*.55;float CW=1.75,CH=3.3,col_=floor(w.x/CW);vec2 z=vec2(fract(w.x/CW)-.5,fract(w.y/CH+mod(col_,2.)*.5)-.5);float row_=floor(w.y/CH+mod(col_,2.)*.5),own=h1(vec2(col_,row_)+300.);
  z.x+=z.y*.34*(mod(col_,2.)*2.-1.);float body_=clamp(1.-dot(z*vec2(1.75,1.55),z*vec2(1.75,1.55)),0.,1.),wn=sqrt(body_),fibre=.90+.20*vn(vec2(w.x*5.,w.y*.8));
  vec3 nn=normalize(n+vec3(z.x*1.15,z.y*.75,0.));float dif=max(dot(nn,L),0.);vec3 hv=normalize(L+vec3(0,0,1));float sp=pow(max(dot(nn,hv),0.),30.),satin=pow(max(1.-abs(dot(n.xy-hv.xy*.55,vec2(.25,1.)))*1.5,0.),3.);   // satin: the wide, soft shine along the band
  float wave_=.55+.9*smoothstep(.25,.8,vn(vec2(q.x/70.+back*9.,2.)));
  vec3 b=vec3(.040,.046,.056)*(.16+.95*wn)*(.45+1.15*dif*dif)*fibre*(.88+.24*own)+vec3(.40,.46,.54)*wn*(sp*.44+satin*.30*wave_)*(.7+.6*own);b*=mix(.40,1.,smoothstep(0.,W*.28,W-abs(q.x)));
  float hem=min(abs(q.y-top-5.),abs(bot-5.-q.y)),run=q.x+dx*3.;b*=1.-.55*exp(-hem*hem/2.6);float st=smoothstep(.75,.35,hem)*smoothstep(.28,.40,abs(fract(run/4.6)-.5));b=mix(b,vec3(.17,.20,.24)*(.4+1.1*dif),st);   // two seams: the thread pulls the cloth in
  b*=.84+.32*h1(floor(p*dpr*.7)+500.);b+=vec3(.026,.030,.034)*smoothstep(.45,.85,vn(p/vec2(38.,9.)+140.))*wn;b*=1.-.5*smoothstep(3.,0.,bot-q.y);b+=vec3(.09,.11,.14)*smoothstep(2.2,.4,q.y-top)*(.4+gath);if(back>.5)b*=.42;c=mix(c,vec4(b,1.),ib);}
 vec3 rgb=c.a>0.?c.rgb/c.a:vec3(0);rgb=pow(max(rgb,0.),vec3(.80))*1.04;o=vec4(rgb*c.a,c.a);}`;
  // Without a drawing surface from the phone: a simple blue cloth with its black band. After 20 seconds the game tries again
  const saved = {}; function plain(key, W, H) {
    const cloth = band => { const k = mk(W, H), q = k.getContext('2d'); q.scale(dpr, dpr); if (!band) { q.fillStyle = '#1b3f78'; q.fillRect(0, B.y + 8, W, H); } q.fillStyle = '#0c1118'; q.fillRect(0, B.y, W, BAND); return k; };
    if (saved.plain !== key) { saved.back = cloth(false); saved.front = strings(cloth(true)); if (!calm) weave(saved.back); } saved.plain = key; saved.next = performance.now() + 20000;
  }
  function paint() {
    const key = `${w} ${h} ${dpr} ${inset}`; if (saved.key === key || saved.plain === key && performance.now() < saved.next) return; const c = mk((w + M * 2) * dpr | 0, h * dpr | 0), G2 = GPU.on(c, { alpha: true }); if (!G2) return plain(key, c.width, c.height); const p = G2.program('#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}', CLOTH);
    G2.useProgram(p); const f = (n, ...v) => G2['uniform' + v.length + 'f'](p.u[n], ...v); f('size', w + M * 2, c.height / dpr); f('at', B.x + M, B.y); f('dpr', dpr); f('H', B.H); f('R', B.R); f('t0', B.t0); f('cr', B.cr); f('band', BAND); G2.viewport(0, 0, c.width, c.height);
    const shot = i => { G2.uniform1i(p.u.part, i); G2.clearColor(0, 0, 0, 0); G2.clear(G2.COLOR_BUFFER_BIT); G2.drawArrays(G2.TRIANGLES, 0, 3); G2.flush(); const k = mk(c.width, c.height), q = k.getContext('2d'); q.drawImage(c, 0, 0); return k; };
    saved.back = shot(0); saved.front = strings(shot(1)); if (!calm) weave(saved.back); saved.key = key; G2.free();
  }
  // ---------- the swell ----------
  // It moves the cloth from side to side, more at the bottom than at the band, and the folds catch the light as they pass. pushed(): how far the cloth is moved at a place. The program does the same.
  let str = null, wind = null, ang = 0, angV = 0, tail = 0; const SWELL = 1.43;
  let slip = 0, slipTo = 0, sliding = false;   // the finds move to the side when a fish card comes, in screens
  const pushed = (x, y) => { if (calm) return [0, 0]; let k = clamp((y - B.y - 16) / (h - B.y)); k *= 2 - k; const t = clock * SWELL; return [k * (5.5 * Math.sin(t - y * .0052 - x * .0021) + 1.8 * Math.sin(clock * 2.3 + x * .011 - y * .008)), k * 2.2 * Math.cos(t - y * .006 + x * .004)]; };
  function weave(c) {   // give the cloth picture to the program that moves it
    if (!wind) { const wc = mk(2, 2), G = GPU.on(wc, { alpha: true }); if (!G) return; const p = G.program('#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}', `#version 300 es
precision highp float;out vec4 o;uniform sampler2D T;uniform vec2 size,off;uniform float dpr,clock,y0,m;
${SHINE.NET}float deep(float y){float k=clamp((y-y0-16.)/(size.y-y0),0.,1.);return k*(2.-k);}
float fold(vec2 p){float t=clock*${SWELL};return deep(p.y)*15.*(sin(t-p.y*.0125-p.x*.0062)+.5*sin(clock*1.9+p.x*.017-p.y*.009+1.)+.3*sin(clock*2.7-p.x*.024-p.y*.021));}
void main(){vec2 p=vec2(gl_FragCoord.x/dpr-m,size.y-gl_FragCoord.y/dpr);float k=deep(p.y),t=clock*${SWELL};vec2 d=k*vec2(5.5*sin(t-p.y*.0052-p.x*.0021)+1.8*sin(clock*2.3+p.x*.011-p.y*.008),2.2*cos(t-p.y*.006+p.x*.004));
vec2 a=p-d;vec4 c=texture(T,vec2((a.x+m)/size.x,a.y/size.y));float s=(fold(p+vec2(2.6,3.))-fold(p-vec2(2.6,3.)))/8.;c.rgb*=1.+clamp(s*1.15,-.24,.30);
// the light net of the sea. Sunlight is almost white: it shows the mesh, but does not make its blue stronger
k=net_(p+off);float l=dot(c.rgb,vec3(.3,.59,.11));c.rgb=c.rgb*(1.-clamp(-k*.26,0.,.24))+mix(c.rgb,vec3(l)*vec3(.96,1.02,1.08),.74)*clamp((k+.10)*1.05,0.,1.1);o=vec4(min(c.rgb,c.a),c.a);}`);
      const lamp = SHINE.lampFor(G); G.useProgram(p); G.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); G.bindTexture(G.TEXTURE_2D, G.createTexture()); for (const [a, b] of [[G.TEXTURE_MIN_FILTER, G.LINEAR], [G.TEXTURE_MAG_FILTER, G.LINEAR], [G.TEXTURE_WRAP_S, G.CLAMP_TO_EDGE], [G.TEXTURE_WRAP_T, G.CLAMP_TO_EDGE]]) G.texParameteri(G.TEXTURE_2D, a, b); wind = { c: wc, G, u: n => p.u[n] }; wind.clock = wind.u('clock'); wind.off = wind.u('off'); wind.p = p; wind.lamp = lamp; G.uniform1i(wind.u('L'), 1); }
    const { G, u } = wind; wind.c.width = c.width; wind.c.height = c.height; G.viewport(0, 0, c.width, c.height); G.texImage2D(G.TEXTURE_2D, 0, G.RGBA, G.RGBA, G.UNSIGNED_BYTE, c); G.uniform2f(u('size'), c.width / dpr, c.height / dpr); G.uniform1f(u('dpr'), dpr); G.uniform1f(u('y0'), B.y); G.uniform1f(u('m'), M);
  }
  const blown = () => { if (!wind || calm || wind.G.isContextLost()) return layers.back; const G = wind.G; if (wind.odd = !wind.odd) wind.lamp(performance.now() / 1000 * .8, wind.p); G.viewport(0, 0, wind.c.width, wind.c.height); G.uniform2f(wind.off, -TILT.x * 16, -TILT.y * 16); G.uniform1f(wind.clock, clock); G.invalidateFramebuffer(0, []); G.drawArrays(G.TRIANGLES, 0, 3); G.flush(); return wind.c; };
  // The string hangs from its eyelets. Its end follows a little later than its top.
  function hang() { const { c, x, y, top, len } = str, n = 3, s0 = skew(y); g.setTransform(1, 0, 0, 1, 0, 0); for (let r_ = 0; r_ < c.height; r_ += n) { const v = clamp((r_ / dpr - top) / len), off = len * (ang * v + (tail - ang) * v * v); g.drawImage(c, 0, r_, c.width, n, (x + s0 + off) * dpr, Math.round(y * dpr) + r_, c.width, n); } if (!curve) lock(0, 0); }
  // The lock is hard plastic: it moves and turns with the string, but its form never changes. dy, lean: from the bend of the bag
  let curve = false; function lock(dy, lean) { const { c, x, y } = str.lock, v = clamp((y - str.y - str.top) / str.len), off = str.len * (ang * v + (tail - ang) * v * v), a = lean - Math.atan(ang + 2 * (tail - ang) * v) - sway, C = Math.cos(a), S = Math.sin(a); g.setTransform(C, S, -S, C, (x + skew(str.y) + off) * dpr, y * dpr + dy); g.drawImage(c, -26 * dpr, -20 * dpr); }
  // The string: it comes out of two steel eyelets, goes through a cord lock, and ends in a knot
  function strings(c) {
    let q = c.getContext('2d'); q.scale(dpr, dpr); q.translate(M, 0); q.lineCap = q.lineJoin = 'round'; const arc = x => 7 * (1 - ((x - B.x) / (half(0) + 7)) ** 2);
    const mid = B.x + (w / 2 - B.wide > 90 ? B.wide + 34 : w * .235), e1 = [mid - 19, B.y + arc(mid - 19) + 1], e2 = [mid + 19, B.y + arc(mid + 19) + 1], lx = mid + 3, ly = B.y + 70;
    const shade = (x, y, blur, al, f) => { q.save(); q.shadowColor = `rgba(1,9,22,${al})`; q.shadowBlur = blur * dpr; q.shadowOffsetX = x * dpr; q.shadowOffsetY = y * dpr; f(); q.restore(); };
    // Braided cord: a round body, small yarns that cross each other, light from the upper left. pts: a smooth line through points
    const cord = (pts, lw = 7, lifted = 4) => {
      const P = [], at = k => pts[clamp(k, 0, pts.length - 1)]; for (let k = 0; k < pts.length - 1; k++) for (let m = 0; m < 24; m++) { const t = m / 24, f = d => .5 * (2 * at(k)[d] + (at(k + 1)[d] - at(k - 1)[d]) * t + (2 * at(k - 1)[d] - 5 * at(k)[d] + 4 * at(k + 1)[d] - at(k + 2)[d]) * t * t + (3 * at(k)[d] - at(k - 1)[d] - 3 * at(k + 1)[d] + at(k + 2)[d]) * t ** 3); P.push([f(0), f(1)]); } P.push(pts[pts.length - 1]);
      const line = (o = 0) => { q.beginPath(); P.forEach((p, k) => k ? q.lineTo(p[0] - o, p[1] - o) : q.moveTo(p[0] - o, p[1] - o)); q.stroke(); };
      shade(lifted * .7, lifted, lifted, .6, () => { q.strokeStyle = '#05070a'; q.lineWidth = lw - .4; line(); });
      // each pixel: how far along the rope (S) and across it (t, -1 to 1). Strands turn to the left and to the right round a dark core, and go over and under each other.
      const k = dpr * 2, r = lw / 2, x0 = Math.min(...P.map(p => p[0])) - r - 1, y0 = Math.min(...P.map(p => p[1])) - r - 1, bw = Math.ceil((Math.max(...P.map(p => p[0])) + r + 1 - x0) * k), bh = Math.ceil((Math.max(...P.map(p => p[1])) + r + 1 - y0) * k), im = new ImageData(bw, bh), D = im.data, st = .7 / k; let S = 0;
      const L = [-.50, -.57, .65], hx = L[0], hy = L[1], hz = L[2] + 1, hl = Math.hypot(hx, hy, hz);
      for (let m = 1; m < P.length; m++) { const [ax, ay] = P[m - 1], [bx, by] = P[m], len = Math.hypot(bx - ax, by - ay); if (len < 1e-4) continue; const ux = (bx - ax) / len, uy = (by - ay) / len, nx = -uy, ny = ux;
        for (let d = 0; d < len; d += st) for (let e = -r; e <= r; e += st) {
          const t = e / r, ph = Math.asin(t) / Math.PI * 4.4, along = (S + d) / (lw * .47), A = ph + along + 100, C = ph - along + 1000, ia = Math.floor(A), ic = Math.floor(C), over = (ia + ic) & 1, f = over ? A - ia : C - ic, g_ = over ? C - ic : A - ia, own = hash((over ? ia : ic + 400) % 16 + 3), v = 2 * f - 1, dip = 2 * g_ - 1;
          const round = Math.sqrt(1 - v * v * .96), across = v * .62, side = over ? 1 : -1; let Nn = t * .85 + across * .78, Nu = side * across * .62 + side * -dip * .20, Nz = Math.sqrt(1 - t * t * .8) * round + .12; const X = nx * Nn + ux * Nu, Y = ny * Nn + uy * Nu, l = Math.hypot(X, Y, Nz), dif = Math.max(0, (X * L[0] + Y * L[1] + Nz * L[2]) / l), hh = Math.max(0, (X * hx + Y * hy + Nz * hz) / l / hl);
          const fil = .86 + .28 * hash(Math.floor(f * 7) + (over ? ia : ic) * 9.7), occ = (.18 + .82 * round) * (1 - .45 * dip * dip * dip * dip) * (.45 + .55 * Math.sqrt(1 - t * t)), sheen = (hh ** 9 * .16 + hh ** 42 * .42) * fil * (.75 + .5 * own), lum = (.022 + .085 * dif) * occ * (.82 + .36 * own) * fil + sheen * occ;
          const px = Math.round((ax + ux * d + nx * e - x0) * k), py = Math.round((ay + uy * d + ny * e - y0) * k), o = (py * bw + px) * 4, c8 = u => 255 * Math.min(1, u) ** .60; D[o] = c8(lum * .90); D[o + 1] = c8(lum * .98); D[o + 2] = c8(lum * 1.10); D[o + 3] = 255;
        } S += len; }
      const b = mk(bw, bh); b.getContext('2d').putImageData(im, 0, 0); q.imageSmoothingQuality = 'high'; q.drawImage(b, x0, y0, bw / k, bh / k);
    };
    const eyelet = ([x, y]) => { shade(1, 1.6, 2.5, .7, () => { q.fillStyle = '#4b555c'; q.beginPath(); q.arc(x, y, 9, 0, TAU); q.fill(); }); const m = q.createConicGradient ? q.createConicGradient(-2.36, x, y) : q.createLinearGradient(x - 9, y - 9, x + 9, y + 9); for (const [o, k] of [[0, '#f2f7f9'], [.14, '#aab5bc'], [.34, '#5f6a72'], [.5, '#aeb9c0'], [.62, '#6a757d'], [.86, '#a7b2b9'], [1, '#f2f7f9']]) m.addColorStop(o, k); q.fillStyle = m; q.beginPath(); q.arc(x, y, 8.6, 0, TAU); q.fill();
      q.strokeStyle = 'rgba(255,255,255,.35)'; q.lineWidth = .7; q.beginPath(); q.arc(x, y, 8.1, 2.6, 5.2); q.stroke(); const d = q.createRadialGradient(x + .6, y + 1, 1, x, y, 5.6); d.addColorStop(0, '#020304'); d.addColorStop(.8, '#06080a'); d.addColorStop(1, '#39434a'); q.fillStyle = d; q.beginPath(); q.arc(x, y, 5.4, 0, TAU); q.fill(); };
    eyelet(e1); eyelet(e2);
    // The rope and the lock are a picture of their own, because they swing. str: that picture and its place
    const bx = mid - 62, by = e1[1] - 14, sc = mk(136 * dpr, 178 * dpr); q = sc.getContext('2d'); q.scale(dpr, dpr); q.translate(-bx, -by); q.lineCap = q.lineJoin = 'round'; str = { c: sc, x: bx, y: by, top: 14, len: 150 };
    // Each rope is one line: out of its eyelet, through the lock, through the knot, to its end. Two turns of the knot go round both.
    const kx = lx - 3, ky = ly + 54, turn = (y, back) => { const p = []; for (let k = 0; k <= 8; k++) { const a = (back ? Math.PI : 0) + k / 8 * Math.PI; p.push([kx + Math.cos(a) * 7.4, y + Math.sin(a) * 3.2 - Math.cos(a) * 1.6]); } q.lineCap = 'butt'; cord(p, 6.4, back ? 3 : 1.2); q.lineCap = 'round'; };
    turn(ky - 2.6, true); turn(ky + 3.2, true);
    cord([e2, [e2[0] + 2.5, e2[1] + 15], [e2[0] - 2, e2[1] + 36], [lx + 6, ly - 12], [lx + 4.6, ly + 3], [lx + 9, ly + 20], [lx + 8, ly + 38], [kx + 2, ky - 2], [kx - 3, ky + 9], [kx - 6.5, ky + 22]]);
    cord([e1, [e1[0] - 2.5, e1[1] + 14], [e1[0] + 3, e1[1] + 35], [lx - 6, ly - 12], [lx - 4.6, ly + 3], [lx - 10, ly + 19], [lx - 11.5, ly + 37], [kx - 2, ky - 2], [kx + 3.5, ky + 8], [kx + 9, ky + 19]]);
    turn(ky - 2.6, false); turn(ky + 3.2, false);
    for (const [x, y, a] of [[kx - 6.7, ky + 22.6, .3], [kx + 9.4, ky + 19.6, -.5]]) { q.save(); q.translate(x, y); q.rotate(a); q.fillStyle = '#0a0c0f'; q.beginPath(); q.roundRect(-3.1, -1.6, 6.2, 3.6, 1.5); q.fill(); q.fillStyle = 'rgba(210,225,238,.35)'; q.fillRect(-1.9, -.9, 1.8, .9); q.restore(); }   // ends that were melted, so they do not fray
    // cord lock: a plastic barrel that lies across the cord, with a ribbed button at its end that you push
    const barrel = (x, y, a, b, rr, hi) => { const f = q.createLinearGradient(0, y - b, 0, y + b); for (const [o, k] of [[0, '#1d2328'], [.16, hi], [.34, '#262d33'], [.7, '#0e1114'], [.92, '#07090b'], [1, '#1b2228']]) f.addColorStop(o, k); q.fillStyle = f; q.beginPath(); q.roundRect(x - a, y - b, a * 2, b * 2, rr); q.fill(); };
    const lc = mk(56 * dpr, 40 * dpr); q = lc.getContext('2d'); q.scale(dpr, dpr); q.translate(26, 20); str.lock = { c: lc, x: lx, y: ly + 2 }; q.save(); q.rotate(-.07); shade(3, 5, 6, .65, () => { barrel(14.5, 0, 6, 6.6, 2.5, '#4d5861'); barrel(-1, 0, 13.5, 9, 4.5, '#66727c'); });
    q.lineWidth = .9; for (let k = 0; k < 4; k++) { q.strokeStyle = 'rgba(0,0,0,.55)'; q.beginPath(); q.moveTo(14.4 + k * 1.7, -5.6); q.lineTo(14.4 + k * 1.7, 5.6); q.stroke(); q.strokeStyle = 'rgba(190,208,222,.16)'; q.beginPath(); q.moveTo(15.2 + k * 1.7, -5.2); q.lineTo(15.2 + k * 1.7, 1); q.stroke(); }
    for (const x of [-12, 10.4]) { q.strokeStyle = 'rgba(0,0,0,.5)'; q.beginPath(); q.moveTo(x, -8.2); q.quadraticCurveTo(x + 1.5, 0, x, 8.2); q.stroke(); q.strokeStyle = 'rgba(200,216,230,.16)'; q.beginPath(); q.moveTo(x + 1, -8); q.quadraticCurveTo(x + 2.4, 0, x + 1, 5); q.stroke(); }
    q.restore();
    return c;
  }
  // ---------- one group, opened: a tap on a group spreads all its finds in rows. Swipe up and down to see more; a tap puts them back. ----------
  // cells: one for each find, the newest first. k: 0 = closed, 1 = open. at: how far you scrolled.
  let grid = null;
  const soft = v => v * v * (3 - 2 * v), room = () => h - grid.top - 18, most = () => Math.max(0, Math.ceil(grid.cells.length / grid.cols) * grid.cell - room());
  function spread(row) {
    const list = [...row.items].reverse().map(p => ({ o: p, from: p })).concat(row.rest.map(o => ({ o }))).sort((a, b) => (a.o.sub || '').localeCompare(b.o.sub || '')), n = list.length, base = Math.max(4, Math.floor(B.wide * 2 / 100)), cols = Math.min(base, Math.max(3, Math.ceil(Math.sqrt(n)))), cell = Math.min(132, B.wide * 2 / cols), big = Math.max(...list.map(c => c.o.rad));
    grid = { row, cells: list, cols, cell, k: 0, to: 1, at: 0, v: 0, top: B.y + BAND / 2 + 14, rest: 0 }; for (const c of list) { c.R = Math.max(cell * .22, c.o.rad / big * cell * .455); c.a = (hash(c.o.r.s + 7) - .5) * .5; } spots(true);
  }
  function spots(now) { const { cells, cols, cell, top } = grid, wide = Math.min(cols, cells.length) * cell; cells.forEach((c, i) => { c.tx = B.x - wide / 2 + cell * (i % cols + .5); c.ty = top + cell * ((i / cols | 0) + .5); if (now) { c.x = c.tx; c.y = c.ty; } }); }
  function fold() { if (!grid || !grid.to) return false; grid.to = 0; grid.v = 0; still = 0; return true; }
  function picture(c, sharp) { const p = { R: c.R, pic: () => c.o.pic(sharp ? 999 : 1) }; stamp(p); c.img = p.img; c.size = p.size; c.sharp = sharp; if (c.al == null) c.al = 0; }
  function stepGrid(dt) {
    const G = grid, end = most(); G.k += Math.sign(G.to - G.k) * Math.min(Math.abs(G.to - G.k), dt / (calm ? .01 : .42)); if (!G.to && G.k <= 0) { grid = null; return; }
    if (!(press && press.scroll)) { G.at += G.v * dt; G.v *= Math.exp(-dt * 2.4); const over = G.at < 0 ? G.at : G.at > end ? G.at - end : 0; if (over) { G.v *= Math.exp(-dt * 14); G.at -= over * Math.min(1, dt * 11); } }
    // Draw the pictures that you see (and soon will see). First from the small ones; when nothing moves, sharp ones, one at a time.
    const lo = G.at - G.cell, hi = G.at + h + G.cell * 2, t = performance.now(), calmNow = G.k === 1 && Math.abs(G.v) < 20 && !press; let near = 0; G.rest = calmNow ? G.rest + 1 : 0;
    for (const c of G.cells) {
      c.x += (c.tx - c.x) * Math.min(1, dt * 11); c.y += (c.ty - c.y) * Math.min(1, dt * 11); const y = c.ty; if (y < lo - h * 2 || y > hi + h * 2) { c.img = null; c.al = null; continue; } if (y < lo || y > hi) continue;
      if (!c.img && performance.now() - t < 7) picture(c, false); if (c.img) { c.al = Math.min(1, c.al + dt * 5); if (!c.sharp && !near && G.rest > 6 && c.R * 256 / 98 * dpr > 140) { near = 1; G.rest = 3; picture(c, true); } }
    }
  }
  function drawGrid() {
    const G = grid, k = soft(G.k); g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.beginPath(); g.rect(0, B.y + BAND / 2 - 4, w, h); g.clip();
    for (let i = G.cells.length; i--;) { const c = G.cells[i], f = c.from, y = c.y - G.at; if (c === (held && held.cell) || !c.img || !f && (y < G.top - G.cell || y > h + G.cell)) continue;
      const [a, b] = pushed(c.x, y); if (f) { const far = y < G.top - G.cell * 2 || y > h + G.cell * 2 ? 1 - k : 1; spin(c, f.x + (c.x - f.x) * k + skew(y) + a, f.y + (y - f.y) * k + b, (f.R + (c.R - f.R) * k) / c.R, far, f.a + (c.a - f.a) * k); } else spin(c, c.x + skew(y) + a, y + b + (1 - k) * 26, .6 + .4 * k, k * k * c.al, c.a); }
    g.restore();
  }
  const spin = (c, x, y, s, al, a) => place(c, x, y, s, al, a);
  const cellAt = (x, y) => { if (y < B.y) return null; let best = null, bd = 6; for (const c of grid.cells) { const d = Math.hypot(c.x + skew(y) - x, c.y - grid.at - y) - c.R; if (d < bd) { bd = d; best = c; } } return best; };
  // Hold a find for a moment to take it out of its place.
  function lift(c) { const y = c.y - grid.at; if (!c.img) return; held = { cell: c, r: c.o.r, kind: grid.row.kind, x: c.x, y, vx: 0, vy: 0, a: c.a, R: c.R, img: c.img, size: c.size }; press.gx = press.x - c.x - skew(y); press.gy = press.y - y; }
  function wheel(e) { if (!grid) cb.wheel(e); if (!grid || !grid.to) return; e.preventDefault(); grid.at = clamp(grid.at + e.deltaY * (e.deltaMode ? 24 : 1), 0, most()); grid.v = 0; }

  // One picture for each find, with its soft shadow already in it
  function stamp(p, quick) { const d = p.R * 256 / 98, m = 10, c = mk(Math.ceil((d + m * 2) * dpr)), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.shadowColor = 'rgba(8,38,52,.55)'; q.shadowBlur = 5 * dpr; q.shadowOffsetY = 2.4 * dpr; q.drawImage(!quick && p.sharp || p.pic(quick ? 1 : d * dpr), m * dpr, m * dpr, d * dpr, d * dpr); p.img = c; p.size = d + m * 2; if (!calm) p.hi = [[.30, .26], [.72, .70]].map(([x, y]) => { const n = Math.ceil(c.width / 2), k = mk(n), z = k.getContext('2d'), e = m * dpr / 2; z.drawImage(p.pic(1), e, e, n - e * 2, n - e * 2); z.globalCompositeOperation = 'source-in'; const l = z.createRadialGradient(n * x, n * y, 0, n * x, n * y, n * .46); l.addColorStop(0, '#fffdf4'); l.addColorStop(.35, '#fffdf499'); l.addColorStop(1, '#fffdf400'); z.fillStyle = l; z.fillRect(0, 0, n, n); return k; }); p.rough = quick && d * dpr > 170; }
  const body = o => { const p = Object.assign({ x: 0, y: 0, vx: 0, vy: 0, a: 0, R: o.rad * B.k }, o); stamp(p, true); return p; };      // first the small picture; large finds become sharp one at a time when the bag is open
  // ---------- groups: one row for each type, the finds lie over each other like a hand of cards, with the number of that type beside them ----------
  const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  function sortOut(now) {
    const on_ = rows.filter(r => r.items.length || kinds.get(r.kind) > 0); const y0 = B.y + BAND / 2 + 20, room = B.low - y0, rh = Math.min(82, room / Math.max(1, on_.length)), low = B.low - rh * on_.length;
    on_.forEach((r, i) => {
      const y = low + rh * (i + .5), wide = B.wide, big = Math.max(...r.items.map(p => p.R), 8), x0 = B.x - wide + big, x1 = B.x + wide - 40 - big, n = r.items.length, gap = n > 1 ? Math.min(big * 1.12, (x1 - x0) / (n - 1)) : 0;
      r.nx = B.x + wide - 5; r.ny = y; r.items.forEach((p, k) => { const v = hash(p.r.s), m = n > 1 ? k / (n - 1) - .5 : 0; p.tx = x0 + gap * k + (v - .5) * Math.min(5, gap * .5); p.ty = y + (hash(p.r.s + 3) - .5) * rh * .16 + m * m * rh * .20; p.ta = m * .7 + (v - .5) * .8; if (now) { p.x = p.tx; p.y = p.ty; p.a = p.ta; } });
      if (now || r.sx == null) { r.sx = r.nx; r.sy = r.ny; }
    }); items = on_.flatMap(r => r.items); still = 0;
  }
  function step(dt) {
    let most = 0; for (const p of items) { if (p === held) continue; const lag = 55 + 25 * hash(p.r.s), slide = calm ? 0 : 230 + 380 * hash(p.r.s + 7); p.vx += ((p.tx - p.x) * lag - p.vx * 12 - 900 * sway + TILT.x * slide) * dt; p.vy += ((p.ty - p.y) * lag - p.vy * 12 + TILT.y * slide * .6) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += (p.ta + (calm ? 0 : TILT.x * .16 * (hash(p.r.s + 9) - .2)) - p.a) * Math.min(1, dt * 7); most = Math.max(most, Math.hypot(p.vx, p.vy), Math.abs(p.vx) * .5); }
    for (const r of rows) { r.sx += (r.nx - r.sx) * Math.min(1, dt * 8); r.sy += (r.ny - r.sy) * Math.min(1, dt * 8); } return most;
  }
  function place(p, x, y, s = 1, al = 1, a = p.a) { const c = Math.cos(a) * s * dpr, n = Math.sin(a) * s * dpr; g.globalAlpha = al; g.setTransform(c, n, -n, c, x * dpr, y * dpr); g.drawImage(p.img, -p.size / 2, -p.size / 2, p.size, p.size);
    if (p.hi) { const x_ = TILT.x * Math.cos(a) + TILT.y * Math.sin(a), y_ = TILT.y * Math.cos(a) - TILT.x * Math.sin(a), v = x_ * .6 + y_ * .8; for (const i of [0, 1]) { const k = Math.min(.62, Math.max(0, (i ? v : -v) * 1.15 + (i ? -.03 : .07))); if (k > .015) { g.globalAlpha = al * k; g.drawImage(p.hi[i], -p.size / 2, -p.size / 2, p.size, p.size); } } } g.globalAlpha = 1; }      // hi: the light on it. It goes from side to side as you tilt the phone
  function number(v, x, y, px, al = 1, side = 'center') { if (!(al > .01)) return; g.globalAlpha = Math.min(1, al); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.font = `400 ${px}px ui-rounded,Digits,system-ui,sans-serif`; g.textAlign = side; g.textBaseline = 'middle'; g.shadowColor = 'rgba(8,38,92,.60)'; g.shadowBlur = 6 * dpr; g.fillStyle = px > 20 ? '#e8f6ff' : '#c4e6ff'; g.fillText(v, x, y); g.shadowBlur = 0; g.shadowColor = 'transparent'; g.globalAlpha = 1; }
  // The cloth gives way when the bag moves: it goes first where your finger pulls it, and the rest comes after. Then it swings back.
  let off = null, bend = 0, bendV = 0, grip = 0, by = 0, speed = 0, leaving = false, nr = 1;
  // While you pull the bag away, it is one still picture (off): only its bend changes. So the phone has almost nothing to do, and the movement is smooth. A card in front stays stiff, and the bag bends below it.
  let froze = false, thaw = false, snap = false, shot_ = '';
  function draw() {
    if (!froze && Math.abs(bend) < .4) return drawBag(); if (froze && snap) { const k = bend.toFixed(1) + nr.toFixed(2); if (k === shot_) return; shot_ = k; }
    const main = g, H = cv.height; if (!off) off = document.createElement('canvas'); if (off.width !== cv.width || off.height !== H) { off.width = cv.width; off.height = H; snap = false; }
    if (!froze || !snap) { const n = nr; if (froze) nr = 0; g = off.getContext('2d'); curve = true; drawBag(); curve = false; nr = n; snap = froze; g = main; } g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, H); g.globalAlpha = 1;
    if (Math.abs(bend) < .05) g.drawImage(off, 0, 0); else bent(H); if (str && Math.abs(bend) < .05) lock(0, 0);
    if (froze && nr > .01) { const v = grid && grid.to ? kinds.get(grid.row.kind) : total; if (v && Math.abs(slip) < .5) number(v, B.x, inset + Math.max(34, (B.y - BAND - inset) * .42), 26, nr * (1 - Math.abs(slip) * 2)); }
  }
  // Pulled away: the speed of the bend has no swing, so the cloth does not wobble
  function pulled(dt) {
    nr += ((leaving || !thaw ? 0 : 1) - nr) * Math.min(1, dt * (thaw ? 7 : 22)); speed *= 1 - Math.min(1, dt * 9);
    if (!calm && !leaving) for (let i = 0; i < 2; i++) { const to = thaw ? 0 : clamp(by * .10 + speed * .02, 0, 50); bendV += ((to - bend) * 240 - bendV * 31) * dt / 2; bend += bendV * dt / 2; }
    if (thaw && Math.abs(bend) < .4) { bend = bendV = 0; froze = thaw = snap = false; still = 0; } draw();
  }
  function bent(H) {
    const wide = w * .42, at = x => { const u = (x - grip) / wide; return bend * (Math.exp(-u * u) - .42) * dpr; }, n = 8;
    for (let x = 0; x < w; x += n) { const a = at(x), b = at(x + n), px = x * dpr, pw = Math.min(n * dpr + 1, cv.width - px); if (pw <= 0) break; g.setTransform(1, (b - a) / (n * dpr), 0, 1 - a / H, px, a); g.drawImage(off, px, 0, pw, H, 0, 0, pw, H); }   // the lower end stays below the screen, so the cloth gets longer or shorter
    if (str) { const x = str.lock.x, a = at(x); lock(a * (1 - str.lock.y * dpr / H), Math.atan((at(x + 6) - at(x - 6)) / (12 * dpr))); }
  }
  function drawBag() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); const cloth = c => { g.setTransform(1, 0, sway, 1, 30 * sway * dpr, 0); g.drawImage(c, -M * dpr, 0); };
    // What you let go floats down behind the bag: over the edge first, then from side to side, smaller as it gets deeper. You see it through the mesh.
    const fall = (p, al = 1) => { const over = Math.min(1, p.t / HOP), t = Math.max(0, (p.t - HOP) / (1 - HOP)), y0 = p.y - p.hop * (1 - (1 - over) ** 2), s = Math.sin(t * 15 + p.sw), in_ = Math.min(1, t * 5); place(p, p.x + (s - Math.sin(p.sw)) * 24 * in_ + p.away * t, y0 + (h - y0 + 60) * (t * .8 + t * t * .2) - Math.abs(s) * 9 * in_, 1.12 - .5 * t, al * Math.min(1, (1 - t) * 3.2), p.a + s * .45 * in_ + p.turn * t); };
    for (const p of gone) if (p.t >= HOP) fall(p);
    cloth(blown()); if (gone.length) { g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.beginPath(); g.rect(0, B.y + 6, w, h); g.clip(); for (const p of gone) if (p.t >= HOP) fall(p, .30); g.restore(); }   // through the mesh, not through the webbing
    const shut = grid ? clamp(1 - soft(grid.k), 0, 1) : 1, counts = grid ? clamp(1 - grid.k * 3, 0, 1) : 1; for (const p of items) if (p !== held && !(grid && p.kind === grid.row.kind) && shut > 0 && Math.abs(slip) < .99) { const [a, b] = pushed(p.x, p.y); place(p, p.x + skew(p.y) + a - slip * w, p.y + b, 1, (p.in == null ? 1 : p.in) * shut, p.a + a * .004); } if (grid) drawGrid(); cloth(layers.front); hang();
    if (shown * counts > .01) for (const r of rows) if (kinds.get(r.kind) > 0) { const [a, b] = pushed(r.sx, r.sy); number(kinds.get(r.kind), r.sx + skew(r.sy) + a - slip * w, r.sy + b, 19, shown * counts, 'right'); }
    for (const p of gone) if (p.t < HOP) fall(p);
    for (const [v, al] of [[total, nr * shut * clamp(1 - Math.abs(slip) * 2)], [grid && kinds.get(grid.row.kind), nr * (1 - shut)]]) if (al > .01 && v) number(v, B.x, inset + Math.max(34, (B.y - BAND - inset) * .42), 26, al);
    if (held) { place(held, held.x + skew(held.y), held.y, 1.14); }
  }
  let rest = 0;
  function frame(now) {
    if (!on) return; const dt = Math.min(.034, Math.max(.001, (now - last) / 1000)); last = now; if (froze) { pulled(dt); return requestAnimationFrame(frame); } clock += dt; if (!calm) { TILT.step(dt); if (TILT.moved > .0015) still = 0; } if (Math.abs(slip) > .001 || slipTo) SHINE.light(calm ? 3 : performance.now() / 1000 * .8); if (cb.tick) cb.tick(calm ? 0 : dt); slip = Math.abs(slipTo - slip) < .001 || sliding || calm ? slipTo : slip + (slipTo - slip) * Math.min(1, dt * 11);
    if (grid) { if (press && press.cell && !press.moved && !held && grid.to && now - press.at > 280) lift(press.cell); stepGrid(dt); }
    if (held) { const kx = press.x - skew(press.y) - press.gx, ky = press.y - press.gy, px = held.x; held.x += (kx - held.x) * Math.min(1, dt * 26); held.y += (ky - held.y) * Math.min(1, dt * 26); held.vx = held.vx * .7 + (held.x - px) / dt * .3; if (!calm && held.y > B.y) swayV += (held.x - px) * .00022; still = 0; }
    if (!calm) { swayV += (-(sway - Math.sin(clock * 1.1) * .0022 - TILT.x * .020) * 15 - swayV * 1.7) * dt; sway = clamp(sway + swayV * dt, -.03, .03); if (Math.abs(swayV) > .02) still = 0; }
    { nr += (1 - nr) * Math.min(1, dt * 7); if (!calm) for (let i = 0; i < 2; i++) { bendV += (-bend * 190 - bendV * 13) * dt / 2; bend += bendV * dt / 2; } }
    if (!calm) { const f = Math.cos(clock * SWELL - .6) * .085 + Math.sin(clock * 2.3) * .025 - swayV * .9 - TILT.x * .30; angV += ((f - ang) * 9 - angV * 1.5) * dt; ang = clamp(ang + angV * dt, -.3, .3); tail += (ang * 1.35 - tail) * Math.min(1, dt * 3.2); }
    shown = filled ? Math.min(1, shown + dt * 3) : 0; if (still < 24) { const m = Math.max(step(dt / 2), step(dt / 2)); still = m < 1 ? still + 1 : 0; }
    if (shown >= 1 && !leaving && !press && !slipTo && Math.abs(slip) < .001 && Math.abs(bend) < 1.5 && ++rest > 5) { const p = items.findLast(p => p.rough && !(p.wait && !p.sharp)); if (p) { rest = 0; const o = !p.sharp && p.far && p.far(); if (o) { p.wait = true; o.then(c => { p.sharp = c; p.wait = false; if (!c) p.far = null; }); } else { stamp(p); p.sharp = null; } } }      // far: the second thread makes the sharp picture
    for (const p of items) if (p.in != null) { p.in += dt * 3; if (p.in >= 1) p.in = null; }
    for (const p of gone) p.t += dt / 4.2; gone = gone.filter(p => p.t < 1); draw(); requestAnimationFrame(frame);
  }
  // ---------- touch ----------
  const hit = (x, y) => { let best = null, bd = 9; for (let i = items.length; i--;) { const p = items[i], [a, b] = pushed(p.x, p.y), d = Math.hypot(p.x + skew(p.y) + a - x, p.y + b - y) - p.R; if (d < (best ? Math.min(bd, 0) - 3 : bd)) { bd = d; best = p; } } return best; };
  function down(e) { if (press || !on) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } const x = e.clientX, y = e.clientY; if (grid && !grid.to) grid = null; if (grid) { press = { id: e.pointerId, x, y, x0: x, y0: y, moved: false, gx: 0, gy: 0, t0: e.timeStamp, at: performance.now(), v: 0, ly: y, lt: e.timeStamp, cell: cellAt(x, y), ran: Math.abs(grid.v) > 60 }; grid.v = 0; return; } const p = hit(x, y); press = { id: e.pointerId, x, y, x0: x, y0: y, moved: false, gx: 0, gy: 0, t0: e.timeStamp, v: 0, ly: y, lt: e.timeStamp }; if (p) { const [a, b] = pushed(p.x, p.y); p.x += a; p.y += b; press.gx = x - p.x - skew(p.y); press.gy = y - p.y; held = p; p.in = null; still = 0; } }
  // A swipe down pulls the whole bag down and away. On a find, a swipe that starts at once and goes down does this too; hold the find for a moment first to move it.
  function pulling(e) { const dy = Math.max(0, e.clientY - press.y0), t = e.timeStamp; press.v = .6 * press.v + .4 * (e.clientY - press.ly) / Math.max(1, t - press.lt) * 1000; press.ly = e.clientY; press.lt = t; by = dy; grip = e.clientX; speed = clamp(press.v, -900, 1400); cb.pull(dy, true); }
  function letBack(p) { const [a, b] = pushed(p.x, p.y); p.x -= a; p.y -= b; p.vx = p.vy = 0; still = 0; }
  function move(e) { if (!press || e.pointerId !== press.id) { if (e.pointerType === 'mouse') cv.style.cursor = (grid ? cellAt(e.clientX, e.clientY) : hit(e.clientX, e.clientY)) ? 'grab' : 'default'; return; } press.x = e.clientX; press.y = e.clientY; if (!press.moved && Math.hypot(press.x - press.x0, press.y - press.y0) > 8) { press.moved = true; const dx = Math.abs(press.x - press.x0), dy = press.y - press.y0; if (grid && !held && !(dy > dx * 1.3 && grid.at <= 0)) press.scroll = true; else if (dy > dx * 1.3 && (!held || !grid && e.timeStamp - press.t0 < 260)) { press.pull = true; if (held) { letBack(held); held = null; } } else if (!grid && dx > Math.abs(dy) * 1.3 && (!held || e.timeStamp - press.t0 < 260)) { press.side = true; if (held) { letBack(held); held = null; } } if (held) cv.style.cursor = 'grabbing'; } if (press.side) return cb.side(press.x - press.x0); if (press.pull) pulling(e); if (press.scroll) { const d = press.ly - e.clientY, dt = Math.max(1, e.timeStamp - press.lt), end = most(); press.v = .5 * press.v + .5 * d / dt * 1000; press.ly = e.clientY; press.lt = e.timeStamp; grid.at += d * (grid.at < 0 || grid.at > end ? .35 : 1); } }
  function up(e) {
    if (!press || e.pointerId !== press.id) return; const s = press, p = held; press = held = null; cv.style.cursor = 'default'; still = 0;
    if (s.side) { const dx = e.clientX - s.x0; cb.side(dx, e.type === 'pointerup' ? dx / Math.max(1, e.timeStamp - s.t0) * 1000 : 0, true); return; }
    if (s.pull) { by = 0; const dy = e.clientY - s.y0; if (e.type === 'pointerup' && e.timeStamp - s.lt < 120 && Math.max(s.v, dy / Math.max(1, e.timeStamp - s.t0) * 1000) > 380 && dy > 24 || dy > Math.min(h * .22, 170)) cb.close(e.type === 'pointerup' && e.timeStamp - s.lt < 120 ? s.v : 0); else cb.pull(0, false); return; }
    if (grid) {
      if (s.scroll) { grid.v = e.timeStamp - s.lt < 90 ? clamp(s.v, -3600, 3600) : 0; return; }
      if (!p) { if (!s.moved && !s.ran && e.type === 'pointerup') fold(); return; }
      p.x = s.x - skew(s.y) - s.gx; p.y = s.y - s.gy; const c = p.cell; if (!s.moved || e.type !== 'pointerup' || p.y >= B.y - 4) { c.x = p.x; c.y = p.y + grid.at; return; }      // back to its place
      const { row, cells } = grid; if (c.from) row.items.splice(row.items.indexOf(c.from), 1); else row.rest.splice(row.rest.indexOf(c.o), 1);
      cells.splice(cells.indexOf(c), 1); letGo(p); sortOut(); if (cells.length) { spots(); if (!row.items.length) { const o = row.rest.shift(), q = body(o); row.items.push(q); cells[0].o = cells[0].from = q; sortOut(true); } } else grid = null; done(p); return;
    }
    if (!p) { if (!s.moved && e.type === 'pointerup') cb.close(); return; }
    p.x = s.x - skew(s.y) - s.gx; p.y = s.y - s.gy; const out = p.y < B.y - 4;   // out of the bag: over the band
    if (!s.moved || e.type !== 'pointerup' || !out) { const [a, b] = pushed(p.x, p.y); p.x -= a; p.y -= b; p.vx = clamp(p.vx, -300, 300); p.vy = 0; if (!s.moved && e.type === 'pointerup') spread(rows.find(r => r.kind === p.kind)); return; }
    const row = rows.find(r => r.kind === p.kind); row.items.splice(row.items.indexOf(p), 1); letGo(p);
    const next = row.rest.shift(); if (next) { const q = body(next); q.in = 0; row.items.unshift(q); sortOut(); q.x = q.tx; q.y = q.ty; q.a = q.ta; } else sortOut(); done(p);
  }
  // It leaves the bag over the edge and sinks.
  function letGo(p) { p.x += skew(p.y); p.t = 0; p.hop = Math.max(0, p.y + p.R * 1.1 + BAND + 6 - B.y); p.turn = (Math.random() - .5) * 3; p.sw = Math.random() * TAU; p.away = (Math.random() - .5) * 50; gone.push(p); total--; kinds.set(p.kind, kinds.get(p.kind) - 1); }
  function done(p) { cb.drop(p.r); if (!total) setTimeout(() => on && !total && cb.close(), 3200); }
  return {
    back: fold,   // closes the opened group; false when no group is open
    get state() { return { grid, bend, nr, items, total, on, B, held, gone, pool: rows.reduce((n, r) => n + r.rest.length, 0), rows, inside, skew, wall }; },
    // The net is made before you open the bag for the first time, and again when the screen has another size
    warm(canvas) { if (on) return; size(canvas); shape(); paint(); },
    // First the empty bag, then the finds when their pictures are ready
    open(canvas, n, back) {
      cv = canvas; g = cv.getContext('2d'); cb = back; size(canvas); cv.width = w * dpr | 0; cv.height = h * dpr | 0; 
      items = []; rows = []; gone = []; filled = false; shown = 0; held = press = grid = null; total = n; kinds = new Map(); still = 0; grip = w / 2; bend = calm ? 0 : 30; slip = slipTo; sliding = false; bendV = by = speed = 0; leaving = froze = thaw = snap = false; nr = 1; sway = calm ? 0 : .014; swayV = 0; shape(); paint(); layers = saved;
      cv.onpointerdown = down; cv.onpointermove = move; cv.onpointerup = cv.onpointercancel = up; cv.onwheel = wheel; on = true; last = performance.now(); draw(); requestAnimationFrame(frame);
    },
    // groups: [{ kind, list }], newest find first
    fill(groups, count) {
      kinds = count; let each = 22; while (each > 6 && groups.reduce((n, r) => n + Math.min(each, r.list.length), 0) > MOST) each--; const room = (B.low - B.y - BAND / 2 - 20) / groups.length, rads = groups.flatMap(r => r.list.map(o => o.rad)); B.k = Math.min(50, Math.max(27, room * .92)) / Math.max(...rads);
      rows = groups.map(r => ({ kind: r.kind, items: r.list.slice(0, each).reverse().map(body), rest: r.list.slice(each) })); sortOut(true); filled = true;
    },
    slide(p, now) { slipTo = Math.max(-.3, Math.min(1.1, p)); sliding = !!now; },   // the page beside the finds comes
    leave() { this.hold(true); leaving = true; },   // the bag slides away
    // true: the bag is a still picture while it is pulled. false: it comes back, and then it lives again
    // x, dy, v: the finger is on a card: its place, how far it pulled, and its speed
    hold(k, dy, x, v) { if (!on || leaving) return; if (k && x != null) { by = dy; grip = x; speed = clamp(v, -900, 1400); } if (!k) by = 0; if (!k) { thaw = froze; return; } thaw = false; if (!froze) { froze = true; snap = false; shot_ = ''; slip = slipTo; } },
    shut() { on = false; held = press = grid = null; }
  };
})();

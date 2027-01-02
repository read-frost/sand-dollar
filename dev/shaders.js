// The sea floor, the pictures on it, and the water above it.
const SHADOW = `
// Real shadows. The sea is drawn once from the direction of the sun; the picture keeps the height of the first thing that the light meets.
// shadow(place on the screen in sea units, height): 1 = full sun.
uniform highp sampler2DArrayShadow SM;uniform vec2 sview,scast;uniform vec4 sfix,sfixB,smB;uniform vec3 smix;   // sfix: from this view to the view of the shadow picture, which can be a few frames old
// There are two shadow pictures: A is the new one and B the one before it. smix: layer of A, layer of B, how much of A. So the shadow of a coral that swings moves on in each picture. sfixB, smB (its size, its slope): the same as sfix, sview, scast for B
vec2 suv(vec2 s,float z,vec4 f,vec2 v,vec2 k){s=vec2(s.x*f.x-s.y*f.y,s.x*f.y+s.y*f.x)+f.zw;vec2 c=(s+k*z)/v+.5;c.y=1.-c.y;return c;}
#define SA(O,R_) texture(SM,vec4(c+e*vec2 O,smix.x,R_))
#define SB(O,R_) texture(SM,vec4(d+e2*vec2 O,smix.y,R_))
#define SAB(O) mix(SB(O,ref),SA(O,ref),smix.z)
float lift=1.4;   // how much higher a thing must be to give shade. More for sea fans: a thin sloped sheet would shade itself in stripes
float sunAt(vec2 s,float z){vec2 c=suv(s,z,sfix,sview,scast),d=suv(s,z,sfixB,smB.xy,smB.zw),e=2.7/sview,e2=2.7/smB.xy;float ref=1.-(z+lift)/150.;   // 2.7: how soft the edge is
 return (SAB((-0.62,-0.42))+SAB((0.62,0.42)))*.5;}
// The same for the sea floor, with a soft edge that grows with the height of the thing above: sharp at its foot, wide below a high branch.
float sunSoft(vec2 s,float z){vec2 c=suv(s,z,sfix,sview,scast),d=suv(s,z,sfixB,smB.xy,smB.zw),e=6./sview,e2=6./smB.xy;float ref=1.-(z+1.4)/150.,hi=ref-.115,r=0.;
 float h=1.-(SA((-.9,-.5),hi)+SA((.9,.5),hi))*.5;float w=mix(2.6,7.,h);e=w/sview;e2=w/smB.xy;
 return (SAB((-0.86,-0.32))+SAB((0.32,-0.86))+SAB((0.86,0.32))+SAB((-0.32,0.86)))*.25;}
`;
const NOISE = `
uint hs(uvec2 p,uint s){uint h=p.x*374761393u+p.y*668265263u+s*1442695041u;h=(h^(h>>13))*1274126177u;h=(h^(h>>15))*2246822519u;return h^(h>>16);}
float h1(vec2 c,float per,uint s){return float(hs(uvec2(ivec2(mod(c,per))),s)&0xffffu)/65535.;}
float vn(vec2 p,float per,uint s){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h1(i,per,s),h1(i+vec2(1,0),per,s),f.x),mix(h1(i+vec2(0,1),per,s),h1(i+vec2(1,1),per,s),f.x),f.y);}
`;
const VS_FULL = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*.5+.5;gl_Position=vec4(p,0,1);}`;

const FS_ROCK = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D rnd;
float vt(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture(rnd,(i+f+.5)/256.).r;}
float rock(vec2 p){float a=vt(vec2(p.x+p.y,p.x-p.y)/50.),b=1.-abs(vt(p/12.5+vec2(31,7))*2.-1.),d=1.-abs(vt(vec2(p.x+p.y,p.x-p.y)/12.5+vec2(5,60))*2.-1.);float cr=abs(vt(p/29.+vec2(190,44))+vt(p/11.+vec2(20,90))*.28-.64);
 return a*.42+b*.34+d*.18+vt(p/3.125+vec2(3,9))*.09-.46*smoothstep(.07,.0,cr);}   // the last part: deep cracks and caves
vec4 every(vec2 p){return vec4((rock(p)+.5)/1.6,vt(p/52.+vec2(77,12))*.72+vt(p/15.+vec2(9,140))*.28,vt(p/40.+vec2(66,120))*.65+vt(p/14.+vec2(21,5))*.35,vt(p/17.+vec2(33,190)));}
void main(){vec2 p=uv*1600.,k=smoothstep(.8,1.,uv);vec4 a=every(p);   // near the right and the lower edge it changes softly into the other side, so there is no seam
 if(k.x>0.)a=mix(a,every(p-vec2(1600,0)),k.x);if(k.y>0.){vec4 b=every(p-vec2(0,1600));if(k.x>0.)b=mix(b,every(p-1600.),k.x);a=mix(a,b,k.y);}o=a;}`;
// The slow, wide noise of the sea floor. It is calculated one time at the start for the whole sea and kept in three pictures, so each point of the floor needs only a read.
const FS_SLOW = `#version 300 es
precision highp float;precision highp int;in vec2 uv;out vec4 o;uniform int part;const float W=6400.;
${NOISE}
void main(){vec2 p=uv*W;
 if(part==0)o=vec4(vn(p/50.,W/50.,41u),vn(p/100.,W/100.,42u),vn(p/50.,W/50.,43u),vn(p/100.,W/100.,44u));
 else if(part==1)o=vec4(vn(p/100.,W/100.,1u),vn(p/W*9.,9.,33u),vn(p/320.+vec2(.4),W/320.,9u),.5+.5*(vn(p/50.+vec2(.25),W/50.,7u)-vn(p/50.,W/50.,7u)));
 else o=vec4(vn(p/640.,W/640.,31u),vn(p/160.,W/160.,32u),0,1);}`;
const VS_FAR = VS_FULL.replace('vec4(p,0,1)', 'vec4(p,1,1)');   // behind all corals
const FS_FLOOR = `#version 300 es
precision highp float;precision highp int;
in vec2 uv;layout(location=0)out vec4 o;layout(location=1)out vec4 tall;uniform vec2 sunv;uniform vec3 toSun;uniform float sunl;uniform vec2 cam,view,rot;uniform float W,px,eye,rise,deep,mean,rockh;uniform vec2 K;uniform vec3 look;uniform highp sampler2D map;uniform sampler2D rnd,grit;uniform vec3 pale,coarse;uniform highp sampler2DArray SKIN,BUMP;
${NOISE}
${SHADOW}
// The same soft noise, but from a small picture of random numbers (256 x 256): one read, not 16 calculations.
float vt(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture(rnd,(i+f+.5)/256.).r;}
// The rock is calculated one time at the start (FS_ROCK) and kept in a picture that repeats every 1600 units.
// x: height, y: where sand lies, z: dark and light areas, w: crust and algae
uniform sampler2D ROCKS;uniform highp sampler2DArray SLOW;   // SLOW: see FS_SLOW
vec4 slow(vec2 p,float part){return textureLod(SLOW,vec3(p/W,part),0.);}
vec4 rocks(vec2 p,float lod){vec4 v=textureLod(ROCKS,p/1600.,lod);v.x=v.x*1.6-.5;return v;}
vec4 cell(vec2 c){return texelFetch(rnd,ivec2(mod(c,256.)),0);}
const float T=6.2831853;
// A sand bar (see barNear in game.js): how strong it is here. d: distance from its line (above 0 on the high side), wide: the width of its front (small = steep), gr: the way up
uniform highp sampler2D BARS;
// Where the current meets a reef, sand piles up against it. xy: the way to the rock, z: how much sand (0 to 1)
vec2 down(vec2 p){const vec2 e=vec2(17.,0.);vec2 d=vec2(textureLod(map,(p-e)/W,0.).b-textureLod(map,(p+e)/W,0.).b,textureLod(map,(p-e.yx)/W,0.).b-textureLod(map,(p+e.yx)/W,0.).b);return d/max(length(d),.22);}
float knobs(vec2 p,float b){return vt(p*.04+vec2(70,22))*.34+vt(vec2(p.x+p.y,p.x-p.y)*.08+vec2(11,47))*.36+vt(p*.2+vec2(33,8))*.20+vt(p*.6+vec2(3,88))*.10-mix(.71,.435,smoothstep(.02,.40,b));}   /* above 0: a low bit of reef on the sand, beside the rock */
vec3 heap(vec2 p){const vec2 e=vec2(24.,0.);vec2 g=vec2(textureLod(map,(p+e)/W,0.).b-textureLod(map,(p-e)/W,0.).b,textureLod(map,(p+e.yx)/W,0.).b-textureLod(map,(p-e.yx)/W,0.).b);float l=length(g);if(l<.02)return vec3(0);g/=l;
 return vec3(g,smoothstep(.05,.75,dot(g,vec2(.28,.96)))*smoothstep(.02,.16,l)*smoothstep(.22,.58,slow(p,0.).w*.6+slow(p,0.).y*.4));}
float lv(vec2 p){vec4 b=textureLod(BARS,p/W,0.);return b.g<.004?1.+b.a:length(b.ba);}   /* the level of the rock here: levels() in world.js */
/* round lobes, n units wide: 1 in the middle of a lobe, 0 far from all of them */
float lobes(vec2 p,float n,float s_){vec2 q=p*n/W,i=floor(q),f=fract(q);float d=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec4 a=cell(mod(i+g,n)+s_);d=min(d,length(g+.5+(a.xy-.5)*.8-f)/mix(.72,1.18,a.z));}return clamp(1.-d,0.,1.);}
uniform sampler2D FACE,LIES;   /* the low rock on the sand, kept in two pictures: see FS_KEEP */
uniform highp sampler2D LAYS;   /* where the upper layers of the reef are */
float bank(vec2 p,out float d,out float wide,out vec2 gr){vec4 b=textureLod(BARS,p/W,0.);d=-999.;wide=40.;gr=vec2(0);if(b.g<.004)return 0.;
 vec2 sn=slow(p,2.).rg;d=b.r+(sn.y-.5)*9.;wide=mix(50.,13.,smoothstep(.25,.75,sn.x*.45+sn.y*.55));if(d>275.||d<-wide-380.)return 0.;gr=normalize(b.ba);return b.g;}
// Its height: a front that is steep in some places and slow in others, a round crest, a long back, and slightly lower sand in front
const float HIGH=15.;
float bankH(float d,float w){float up=smoothstep(-w,9.,d);return up*(1.-smoothstep(5.,270.,d))-.30*(1.-up)*exp(-max(-d-w,0.)/90.);}
// The large shapes in old rock: long ridges, narrow cracks and round pits. These repeat in whole numbers across the sea. x: height, y: how deep in a crack or a pit
vec2 crags(vec2 p){vec4 v=slow(p,0.);float n=v.r,a=v.g*.7+n*.3,b=v.b,c=abs(v.a+(n-.5)*.45-.5);
 float crack=1.-smoothstep(.012,.055,c),pit=smoothstep(.77,.88,b);return vec2(smoothstep(.45,1.,1.-abs(2.*a-1.))-crack*.8-pit*1.1,max(crack*.8,pit));}
// Small things that the swell leaves in the dips between the ridges, as at the water line on a beach.
// kind 0: dark brown and black balls (dry floats and seeds), and some little triangles with a cup in the middle, like suckers. 1: torn shreds of seaweed. 2: tiny flecks of sargassum in many colours.
// Each cell holds one. n: size of a cell (6400 / n is a multiple of 256, so nothing jumps where the sea repeats), much: how full the dip is here. Result: colour, and how much it covers
uniform vec3 surge;   // xy: where the swell pushes things now, z: how strong, -1 to 1
// at: the point on the sand, go: how far the swell has moved this kind, off: where 'at' lies across the trough. A bit is there or not by its own place at rest, so the edge of the line never cuts it.
vec4 bitsAt(vec2 at,vec2 go,float n,float much,float off,float s_,int kind){vec2 q=(at-go)/n,i=floor(q),f=fract(q)-.5;vec4 a=cell(i+s_);if(a.x>much)return vec4(0);
 vec2 d=(f-(a.yz-.5)*(kind==1?.34:.50))*n;if(a.x>much*smoothstep(.36,.10,abs(off-T*dot(K,go+d)/W)))return vec4(0);
 vec4 b=cell(i+s_*2.+91.);
 float soft=max(px*.75,.12),an=b.x*T*3.+(kind>0?surge.z*(b.y-.5)*.9:0.);vec2 t=vec2(d.x*cos(an)+d.y*sin(an),d.y*cos(an)-d.x*sin(an));
 if(kind==1){float l=n*mix(.09,.36,b.y),w=mix(.20,.62,b.z*b.z);d=t;
  d.y+=(d.x*d.x/l-l*.3)*(fract(b.w*7.)-.5)*.9+sin(d.x*3.1+b.x*9.)*.16;if(b.w>.55&&d.x>0.)d.y=abs(d.y)-d.x*mix(.25,.6,b.z);   // a bent shred, thinner at its ends; some have a fork
  float k=clamp(1.-d.x*d.x/(l*l),0.,1.),in_=smoothstep(soft,-soft,abs(d.y)-w*sqrt(k))*step(.001,k);vec3 c=mix(vec3(.20,.125,.075),vec3(.56,.38,.15),fract(a.w*7.))*(1.05-.4*d.y/w);return vec4(c,in_*.94);}
 if(kind==2){float l=n*mix(.15,.36,b.y),w=l*mix(.28,.70,b.z);t.y+=t.x*t.x/l*(b.w-.5)*1.2;float in_=smoothstep(soft,-soft,(length(t/vec2(l,w))-1.)*w);   // dead and living sargassum: gold, olive, rust, dark brown, straw
  float h=a.w*5.;vec3 c=h<1.4?vec3(.80,.56,.17):h<2.2?vec3(.44,.40,.19):h<3.1?vec3(.70,.33,.15):h<4.2?vec3(.26,.16,.10):vec3(.86,.72,.44);return vec4(c*(1.08-.35*t.y/w)*mix(.85,1.15,b.w),in_*.95);}
 vec3 dye=b.w<.38?vec3(.075,.062,.055):b.w<.76?vec3(.25,.145,.085):vec3(.40,.235,.12);float rr=n*mix(.085,.22,b.y*b.y);
 if(b.z>.70){rr=max(rr,n*.15)*1.45;dye=dye*1.15+vec3(.05,.03,.015);float tri=max(abs(t.x)*.866+t.y*.5,-t.y)*mix(.82,1.1,fract(b.w*9.)),e_=mix(tri,length(t)*.62,.28)-rr*.52,in_=smoothstep(soft,-soft,e_),cup=length(t*vec2(1.,1.15))/rr;   // a triangle with soft corners
  vec3 c=dye*1.5*(1.+.7*clamp(dot(d/rr,vec2(-.62,-.78)),-.7,1.));c=mix(c,c*.42,smoothstep(.36,.22,cup));c+=vec3(.20,.16,.11)*smoothstep(.12,.0,abs(cup-.38))*smoothstep(.6,.25,px/rr);return vec4(c,in_);}
 float l=length(t*vec2(1.,1.+.55*fract(b.w*5.)*fract(b.w*5.))),in_=smoothstep(soft,-soft,l-rr);vec2 e=d/rr;   // most balls are round, some are longer
 vec3 c=dye*(1.+1.1*clamp(dot(e,vec2(-.62,-.78)),-.6,1.));c+=.30*smoothstep(.42,.08,length(e+vec2(.34,.40)))*smoothstep(.9,.35,px/rr);return vec4(c,in_);}
// Broken coral that covers the ground: a picture of many old branches that lie over each other (rubblePicture in game.js). rgb: colour, a: height. It is used at two angles, so you do not see that it repeats.
uniform sampler2D RUBB;
const float NETS=.695;   // how rare the net is: only where a wide noise is higher than this. It is never near a reef
// The confused sand where the long waves end: a net of thin, low, round ridges that never stops. Each dip is a random point, and a ridge lies on the line between the two nearest points, so it has the same height all along. The net has no direction, and it repeats with the sea. Height, 0 to 1
float net_(vec2 p){vec2 q=p*218./W+(vec2(vt(p/25.+vec2(7,31)),vt(p/25.+vec2(83,59)))-.5)*1.3+(vec2(vt(p/12.5+vec2(21,5)),vt(p/12.5+vec2(9,90)))-.5)*.5,i=floor(q),f=q-i,r1=vec2(9),r2=vec2(9);float a=99.,b=99.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),d=g+.5+(cell(mod(i+g,218.)+31.).xy-.5)*.84-f;float l=dot(d,d);if(l<a){b=a;r2=r1;a=l;r1=d;}else if(l<b){b=l;r2=d;}}
 float e=dot(r1+r2,normalize(r2-r1))*.5;return exp(-e*e/.022);}
float rubH(vec2 p,bool two,float l){return textureLod(RUBB,two?vec2(p.x+p.y,p.x-p.y)*9./W+.37:p*12./W,l).a;}
uniform highp sampler2DArray CC,CH;ivec3 half_(){ivec2 p=ivec2(gl_FragCoord.xy);int h=textureSize(CH,0).y;return ivec3(p.x,p.y%h,p.y/h);}   // the finished picture of the corals and the rock, in two halves: CC its colour, CH.r its height, CH.g how much of this point it covers
void main(){ivec3 here_=half_();vec4 reef_=texelFetch(CH,here_,0);if(reef_.g>.996){o=vec4(texelFetch(CC,here_,0).rgb,1);tall=vec4(reef_.r,0,0,1);return;}
 vec2 rel=vec2(uv.x-.5,.5-uv.y)*view;rel=vec2(rel.x*rot.x-rel.y*rot.y,rel.x*rot.y+rel.y*rot.x);vec2 p=cam+rel;vec4 m=vec4(0);
 const float rock=0.,high=0.;
 // Ridges have height: high points look nearer to you, so they shift when you swim over them.
 m=texture(map,p/W);
 for(int i=0;i<2;i++){float hh=m.r*(.5+.5*cos(T*dot(K,p)/W+m.g))*rise;p=cam+rel*(1.-hh/eye);m=texture(map,p/W);}
 {float a0,a1;vec2 g;float k=bank(p,a1,a0,g)*HIGH/eye;if(k>0.){float t=0.,q=dot(rel,g);for(int i=0;i<6;i++)t=mix(t,k*bankH(a1-q*t,a0),.7);p-=rel*t;m=texture(map,p/W);}}   // the bank stands above the low sand, so it moves when you swim over it
 vec4 lies=vec4(0);if(m.b>.004)lies=textureLod(LIES,p*3./W,0.);
 vec4 rs=vec4(0);if(rock>.5||lies.a>.01)rs=rocks(p,max(0.,log2(px/1.56)));
 tall=vec4((m.r*(.5+.5*cos(T*dot(K,p)/W+m.g))*rise+high)/110.,0,0,1); // the height of this point, for the light
 vec4 sl1=slow(p,1.);float rip=m.r,reef=m.b,tone=sl1.g;
 float ph=T*dot(K,p)/W+m.g, s=.5+.5*cos(ph);
 float n1=sl1.r,lipD=-999.,wide=40.;
 // Sand bars: waves on the high side, smooth sand on the front and before it
 vec2 upw;float hard=rock>.5?0.:bank(p,lipD,wide,upw);if(hard>0.)rip=mix(rip,smoothstep(0.,60.,lipD)*mix(rip,max(rip,.85),smoothstep(.10,.5,rip)),smoothstep(0.,.35,hard)*(1.-smoothstep(60.,200.,abs(lipD))));
 float n2=vt(p/12.5), n3=vt(p/3.125+vec2(91,37)), n4=vt(p/1.5625+vec2(17,143));
 float g3=smoothstep(.5,2.6,3.2/px), g4=smoothstep(.6,2.4,1.6/px);
 /* where the ridges are low, they are also narrow: one becomes two, and little dark sand lies on them */
 float fine_=smoothstep(.72,.46,rip),ph2=ph*2.+1.2;s=mix(s,.5+.5*cos(ph2),fine_);
 float bar_=smoothstep(.0,.3,hard),many=slow(p,2.).r+(sl1.r-.5)*.16,room=smoothstep(NETS-.17,NETS-.06,many),calm=smoothstep(.0,.10,rip)*(1.-smoothstep(mix(.16,.58,room),mix(.40,.82,room),rip))*(1.-bar_*(1.-smoothstep(60.,150.,abs(lipD)))),sq=0.;
 if(calm>.01){sq=(1.-bar_*(1.-smoothstep(170.,250.,abs(lipD))))*mix(.6,1.,smoothstep(.25,.6,n1))*smoothstep(NETS,NETS+.07,many);if(sq>.01)for(int i=0;i<8;i++){float a=float(i)*.7854;vec4 q=texture(map,(p+vec2(cos(a),sin(a))*62.)/W);sq=min(sq,smoothstep(.07,.17,q.r)*(1.-smoothstep(.52,.66,q.r))*(1.-smoothstep(.0,.05,q.b)));
  vec2 e=vec2(cos(a+.4),sin(a+.4));sq*=1.-smoothstep(.0,.04,max(texture(map,(p+vec2(cos(a),sin(a))*400.)/W).b,max(texture(map,(p+e*130.)/W).b,texture(map,(p+e*260.)/W).b)));}}   // sq: how much of the sand is the net. calm: a wider place round it with no waves and no ripples, at least 62 units wide, because the net is only where a full circle round the point is calm
 float amp=rip*mix(.72,1.05,n1)*(1.-.97*calm);
 // coarse, darker sand collects on the ridge tops
 float cs=s+(n2-.5)*.24+(n3-.5)*.16*g3;
 // the dark sand is thin at the ridge top and fades grain by grain into the white sand
 float cr=smoothstep(look.z,look.z+.62,cs+(n4-.5)*.22*g4);cr=cr*mix(.8,1.,cr)*amp*mix(1.,.45,fine_);
 // Sand that the current pushes against a reef is one more ridge: it goes up to the rock, and the higher it is, the more coarse, dark sand lies on it
 float hill=0.,climb=0.;if(rock<.5){hill=lies.g;if(hill>.004){climb=smoothstep(.0,.46,reef+(n1-.5)*.14);float ch=smoothstep(look.z-.05,look.z+.60,climb*1.06+(n2-.5)*.24+(n3-.5)*.16*g3+(n4-.5)*.22*g4);cr=max(cr,ch*mix(.8,1.,ch)*hill);}}
 vec3 c=pale*mix(.95,1.04,tone)*mix(.97,1.03,n2);
 c=mix(c,coarse*mix(.92,1.08,n2),cr*look.x);
 // light: the ridge has a bright side and a shaded side
 // side: how the wave lies to the sun here. 1: its near side looks to the sun, -1: the other side does (where the waves bend), 0: the light runs along it
 vec2 sunway=sunv;float side=amp<.01?0.:clamp((dot(K,sunway)*T/W+(texture(map,(p+sunway*16.)/W).g-texture(map,(p-sunway*16.)/W).g)/32.)/(length(K)*T/W)*1.25,-1.,1.),sl=-mix(sin(ph),sin(ph2),fine_)*(.6+.4*s)*side;
 // The sun is at the upper left: the near side is bright, the far side is in shadow, and the ridge top throws a shadow into the dip.
 float away=mod(ph*(side<0.?-1.:1.)+(n2-.5)*.55+(n1-.5)*.5,T);
 float shadow=smoothstep(.10,.95,away)*(1.-smoothstep(1.25,2.9,away))*amp*smoothstep(.0,.75,abs(side));
 if(fine_>.01){float a2=mod(ph2*(side<0.?-1.:1.)+(n2-.5)*.55+(n1-.5)*.5,T);shadow=mix(shadow,smoothstep(.10,.95,a2)*(1.-smoothstep(1.25,2.9,a2))*amp*smoothstep(.0,.75,abs(side)),fine_);}
 c*=1.+max(sl,0.)*amp*look.y*.55;
 c*=mix(vec3(1),vec3(.69,.72,.77),min(shadow*look.y*4.2*mix(1.,sunl,.35),1.));
 c*=mix(1.,.95,(1.-s)*amp*.6);
 if(hard>0.){ // The light on a bar comes from its real slope and the place of the sun, so a steep front is dark and a slow one is only a little darker
  float hh=bankH(lipD,wide),sl0=(bankH(lipD+2.,wide)-bankH(lipD-2.,wide))/4.*hard*HIGH;vec3 nb=normalize(vec3(-upw*sl0*1.45,1.));float sunny=dot(nb,toSun)/toSun.z;
  // its shadow: is there higher sand on the way to the sun? The edge gets softer with the distance
  float dn=-dot(upw,sunv),cast_=0.;for(int i=1;i<=3;i++){float t=float(i*i)*4.+3.;cast_=max(cast_,smoothstep(0.,.5+t*.09,(bankH(lipD+dn*t,wide)-hh)*hard*HIGH-t*.27/sunl));}
  // the plants of a bed at the edge stand in the light too: clumps of different height, with single leaves at the end of the shadow
  if(lipD<14.&&lipD>-wide-34.&&min(textureLod(LAYS,(p-sunv*4.)/W,0.).r,min(textureLod(LAYS,(p-sunv*22.)/W,0.).r,textureLod(LAYS,(p-sunv*42.)/W,0.).r))<-.03){float along=dot(p,vec2(-sunv.y,sunv.x)),leaf=smoothstep(.15,.85,vt(vec2(along*.075,7.3))*.65+vt(vec2(along*.17,41.7))*.35),sh_=0.,any_=0.;for(int i=0;i<9;i++){float t=1.5+float(i)*5.4;vec2 q=p-sunv*t;float bed=max(0.,-textureLod(LAYS,q/W,0.).r);if(bed<.05||lipD+dn*t<-5.)continue;any_=max(any_,bed);
    float clump=smoothstep(.34,.62,vt(q*.055+vec2(5,63))),reach=6.+42.*clump*(.45+.55*leaf);sh_=max(sh_,smoothstep(.03,.55,bed)*(1.-smoothstep(reach*.35-3.,reach*1.12+5.,t)));}   /* clumps with soft ends, no strings */
   cast_=mix(cast_,max(cast_*.45,sh_*1.3),smoothstep(.1,.5,any_)*(1.-smoothstep(-2.,14.,lipD)));}
  float front=smoothstep(-wide-4.,-wide*.6,lipD)*(1.-smoothstep(-6.,12.,lipD))*hard,run=vt(vec2(dot(p,vec2(1,.5)),dot(p,vec2(-.5,1)))/6.25)*.5+n3*.5;   // small slides of sand on the front
  float dark=1.-exp(-(max(1.-sunny,0.)*1.35+cast_*.75)*mix(.85,1.15,vt(p/50.+vec2(3,44))));dark*=mix(1.,.72,smoothstep(-wide*.35,-wide,lipD));c*=mix(vec3(1),vec3(.44,.49,.565),dark);   // light from the sand in front comes back to the foot
  c*=1.+max(sunny-1.,0.)*.40+front*(run-.5)*.12;
  c*=mix(vec3(1),vec3(.84,.90,.95),clamp(-hh*3.3,0.,1.)*hard*.75);   // a little deeper in front of the bar
  tall.r=max(0.,tall.r+hard*hh*HIGH/110.);}
 // small ripples and soft lumps on the smooth sand
 float sm=rock>.5?0.:1.-rip; float fp=T*dot(vec2(66,203),p)/W+m.g*2.5+sl1.b*2.5+n1*2.;   // they run as the large waves do, turned only a little
 if(sm>.01&&reef<.99)c*=1.+sm*(1.-reef)*(.035*sin(fp)*0.+.09*(sl1.a*2.-1.)*2.);
 {float a_=sm*(1.-reef)*(1.-calm)*mix(.45,1.,smoothstep(.2,.75,n1))*look.y,lit_=-sin(fp+.5*sin(fp))*clamp(dot(K,sunv)/length(K)*1.25,-1.,1.);if(a_>.003){c*=1.+max(lit_,0.)*a_*.30;c*=mix(vec3(1),vec3(.72,.77,.82),max(-lit_,0.)*a_*2.2);}}   // the small ripples have a bright and a shaded side, as the large waves do
 if(sq>.01){vec2 o1=sunv*2.4,o2=vec2(-sunv.y,sunv.x)*2.2;float h0=net_(p+o1+o2)+net_(p+o1-o2),h1=net_(p-o1+o2)+net_(p-o1-o2),d=(h0-h1)*.6,hm=(h0+h1)*.25-.22,k=sq*(1.-smoothstep(.02,.3,reef))*mix(.8,1.,n1)*look.y;   // four points: this makes the ridges soft. hm: ridges are lighter and dips darker on all sides, so the sun gives the net no direction
  c*=1.+(max(d,0.)*.33+max(hm,0.)*.46)*k;c*=mix(vec3(1),vec3(.72,.76,.81),min(1.,(max(-d,0.)*2.7+max(-hm,0.)*1.8)*k));}
 // grains
 // grain shows only when you dive
 c*=1.+(n3-.5)*g3*mix(.05,mix(.14,.05,cr),deep)+(n4-.5)*g4*mix(.05,mix(.16,.04,cr),deep);
 // round grains, from a ready-made picture; darker grains are also warmer
 if(deep>0.){ // the ridges have the larger grain; the light sand between them has finer grain with darker grains in it
  float lightSand=1.-clamp(cr*1.6+shadow*.9,0.,1.),gr=1.;
  if(lightSand>.01)gr=pow(textureLod(grit,p/64.+.37,log2(px*16.)-1.1).r/mean,2.9)*.96;
  if(lightSand<.99){gr=mix(pow(textureLod(grit,p/160.,log2(px*6.4)-1.5).r/mean,2.2)*1.02,gr,lightSand);
   // sharp, dark, coarse grains on the ridges
   float dk=textureLod(grit,p.yx/128.+.61,log2(px*8.)-1.5).r/mean;c=mix(c,c*vec3(.42,.34,.27),smoothstep(.80,.72,dk)*deep*clamp(cr*1.9,0.,.85));}
  gr=mix(1.,gr,deep);c*=vec3(gr,gr,mix(gr,gr*gr,.18));}
 vec2 q=p/5.,ci=floor(q),f=fract(q)-.5;vec4 h=cell(ci);float a=h.x,b=h.y,e=h.z;
 float rad=.05+.17*e*e*e,fl=smoothstep(rad,rad*.55,length(f-(vec2(a,h.w)-.5)*.72))*step(b,mix(.24,.42,cr))*smoothstep(1.,3.,5./px);
 vec3 pink=mix(vec3(.96,.56,.58),vec3(.90,.42,.46),e),fc=cell(ci+77.).x<mix(.88,.62,cr)?pink:a<.5?vec3(1.,.98,.94):vec3(.50,.36,.27);
 c=mix(c,fc,fl*.8*deep);
 // what the swell leaves in the dips. It lies in a narrow line that follows the lowest place, bends a little, and breaks off here and there
 float off=mod(ph,T)-T*.5+(n1-.5)*.8,dip=amp*step(abs(off),.8)*(1.-smoothstep(.05,.3,reef));
 if(dip>.05){float full=smoothstep(.40,.66,slow(p.yx+900.,1.).r*.55+slow(p+2300.,2.).g*.45),run=smoothstep(.40,.64,vt(vec2(p.x+p.y,p.x-p.y)/25.+vec2(60,14))),much=dip*mix(.10,1.,full)*mix(.03,1.,run)*mix(.8,1.,deep);   // full: some dips hold much, others little. run: the gaps in a line
  if(much>.01){vec2 way=sunv,s0=surge.xy*3.4,s1=surge.xy*1.5,s2=surge.xy*2.6,s3=surge.xy*.7;   // the swell rocks them: light flecks and shreds go far, heavy balls only a little
  float sh=max(bitsAt(p,s3+way*.9,6.25,much*.8,off,37.,0).a,max(bitsAt(p,s1+way*.6,3.125,much*.85,off,11.,0).a,bitsAt(p,s2+way*.9,12.5,much,off,53.,1).a));
  c*=1.-much*.13*smoothstep(.34,.08,abs(off));c*=mix(vec3(1),vec3(.56,.60,.68),sh);   // fine dark dust, and the small shadows
  vec4 b0=bitsAt(p,s0,3.125,much*.75,off,71.,2),b1=bitsAt(p,s1,3.125,much*.85,off,11.,0),b2=bitsAt(p,s2,12.5,much,off,53.,1),b3=bitsAt(p,s3,6.25,much*.8,off,37.,0);
  c=mix(c,b0.rgb,b0.a);c=mix(c,b2.rgb,b2.a);c=mix(c,b1.rgb,b1.a);c=mix(c,b3.rgb,b3.a);}}
 {float rub=-textureLod(LAYS,p/W,0.).g;if(rub>.01){   // between the reefs: rubble. The sand covers the low pieces, and in some places all of them
  float open_=vt(p*.04+vec2(31,77))*.5+vt(p*.08+vec2(9,120))*.3+slow(p,0.).w*.35,much=smoothstep(.0,.42,rub)*smoothstep(.24,.62,open_+(n2-.5)*.12),l=max(0.,log2(px*1.92)-.35);float which=vt(vec2(p.x+p.y,p.y-p.x)*.04+vec2(71,3))-.5;bool two=which>0.;
  if(much>.02){vec4 b=textureLod(RUBB,two?vec2(p.x+p.y,p.x-p.y)*9./W+.37:p*12./W,l);
   if(abs(which)<.12){vec4 o=textureLod(RUBB,two?p*12./W:vec2(p.x+p.y,p.x-p.y)*9./W+.37,l);o.a-=abs(which)*9.;if(o.a>b.a){b=o;two=!two;}}   /* where the two copies meet, the higher stone lies on top: no stone is cut */
   float sand=mix(1.02,.17,sqrt(much))+(n3-.5)*.10*g3,up=b.a-sand,on=smoothstep(-.03,.24,up+(n4-.5)*.26*g4+(n3-.5)*.10*g3);b.rgb=mix(c,b.rgb,smoothstep(-.02,.34,up+(n4-.5)*.20*g4)*.75+.25);   /* the sand goes up on a stone little by little, grain by grain */
   float lit=(rubH(p+sunv*.9,two,l)-(deep>0.?rubH(p-sunv*.9,two,l):b.a))*(deep>0.?1.:1.7),hs=rubH(p-sunv*2.6,two,l);if(deep>0.)hs=max(hs,rubH(p-sunv*4.6,two,l)-.12);float sh=smoothstep(.05,.40,hs-max(b.a,sand))*smoothstep(-.02,.14,hs-sand);lit*=smoothstep(.0,.25,up);
   c*=mix(vec3(1),vec3(.93,.92,.86),much*.6);c=mix(c,mix(b.rgb*1.34,c,.16)*clamp(1.+lit*1.7,.5,1.4)*(1.+(n4-.5)*.18*g4),on);c*=mix(vec3(1),vec3(.60,.65,.71),sh*.65);}}}
 // below the plants of a bed: straight runners (the thin stems that join the plants of a seagrass, with short leaves in a row on them) and flat, painted sprouts
 {float bed=max(0.,-textureLod(LAYS,p/W,0.).r);if(bed>.02&&reef<.05){const float cz=6.25;vec2 g=p/cz,f0=floor(g-.5);float d=9.,tip_=0.,dk=0.;
  {float rt=0.,lf=9.,up_=0.,e_=max(px*.7,.12);const float R_=24.;vec2 e0=floor(p/R_);for(int i=0;i<18;i++){int o_=i%9;vec2 e=e0+vec2(o_%3-1,o_/3-1);vec4 q=cell(e+vec2(19,57)+(i>8?vec2(311,87):vec2(0)));if(q.z>.15+bed*.85)continue;float a=q.x*T,L=9.+14.*q.y;vec2 u=vec2(cos(a),sin(a)),v=p-(e+vec2(fract(q.w*7.),fract(q.x*9.)))*R_;float x=dot(v,u),y=dot(v,vec2(-u.y,u.x))+x*x*.006*(q.w-.5);if(abs(x)>L||abs(y)>5.)continue;
    float show=smoothstep(1.,.75,abs(x)/L)*smoothstep(.25,.6,vt(vec2(x*.16+q.w*50.,q.x*90.)));rt=max(rt,(1.-smoothstep(-e_,e_,abs(y)-.15-.10*q.y))*show);   /* a straight root: in some places the sand covers it */
    float n_=floor(x/3.4),h=fract(sin(n_*12.9+q.x*78.)*437.5),h2=fract(h*17.3);if(h<.45){float s_=h2>.5?1.:-1.,l=1.8+3.2*fract(h*41.),t=y*s_/l;if(t>0.&&t<1.){float w=abs(x-(n_+.2+.4*h2)*3.4-t*t*(1.2*h2+.5))-.20*(1.-.6*t*t*t);if(w<lf){lf=w;up_=t;}}}}
   float bl=1.-smoothstep(-e_,e_,lf);c*=1.-.22*bed*(1.-smoothstep(0.,1.,lf));c=mix(c,vec3(.40,.32,.21)*(.85+(n3-.5)*.5*g3),rt*.95);c=mix(c,mix(vec3(.17,.19,.08),vec3(.44,.43,.21),up_),bl*.85);}
  for(int i=0;i<4;i++){vec2 e=f0+vec2(i&1,i>>1);vec4 q=cell(e),q2=cell(e+vec2(71,133));float cl=smoothstep(.34,.66,vt(e*.23+vec2(9,77))),sz=.45+1.15*q2.x*q2.x;if(q.y>(.10+.85*cl)*bed)continue;vec2 v=(g-e-.05-.9*fract(q2.xy*vec2(5.3,3.7)+q.x))*cz/sz;dk=max(dk,(1.-smoothstep(.2,3.4,length(v+sunv*1.1)))*sz);
   for(int k=0;k<5;k++){float rk_=fract(q2.y*7.+float(k)*.618+q.x*3.),a=(q.x*3.+float(k)*.19+rk_*.22)*T,l=.8+3.2*rk_;vec2 u=vec2(cos(a),sin(a)),n=vec2(-u.y,u.x);float t=clamp(dot(v,u)/l,0.,1.),w=length(v-u*l*t-n*t*t*(rk_-.5)*4.2)-.21*(1.-.2*t);w*=sz;if(w<d){d=w;tip_=t;}}}
  float e_=max(px*.7,.13),k=1.-smoothstep(-e_,e_,d);c*=mix(vec3(1),vec3(.62,.68,.72),dk*.6*(1.-k));c=mix(c,mix(vec3(.13,.14,.06),vec3(.46,.42,.22),tip_)*(.85+(n3-.5)*.5*g3),k*.9);}}
 // little sand volcanoes from ghost shrimp
 if(sm>.01){vec2 mq=p/160.,mi=floor(mq);if(h1(mi,W/160.,21u)<.4){
  vec2 mf=(fract(mq)-.5-(vec2(h1(mi,W/160.,22u),h1(mi,W/160.,23u))-.5)*.6)*160.;float md=length(mf)+n3*2.,ms=sm*(1.-smoothstep(.0,.2,reef));
  c*=1.+ms*(smoothstep(20.,4.,md)*dot(normalize(mf+.01),-sunv)*.3-smoothstep(4.,2.,md)*.45);}}
 float near_r=0.;
 if(rock<.5){
  near_r=textureLod(BARS,p/W,0.).g;bool maybe=reef>.01||near_r!=0.;near_r=max(0.,-near_r);   /* a reef is near: world.js makes this number (shade) */
  if(maybe){
   // the pile has a bright side and a shaded side, as the ridges do
   if(hill>.004){vec2 g=-down(p);float lit=dot(g,sunv)*hill*smoothstep(.0,.10,reef)*(1.-smoothstep(.30,.50,reef));c*=1.+max(lit,0.)*look.y*.55;c*=mix(vec3(1),vec3(.69,.72,.77),clamp(-lit*look.y*1.6,0.,.85));}
   // the rock stands above the sand, so it throws a soft shadow on it
   float dark=smoothstep(.16,.52,reef);
   c*=mix(vec3(1),vec3(.62,.68,.75),near_r*.55)*mix(vec3(1),vec3(.42,.48,.56),dark*(1.-.6*hill));
   c*=1.-.16*smoothstep(.26,.46,reef)*(1.-hill);}}
 // The rock itself: FACE has its slopes, how light and how dark it is; the finest grain is added here
 float rk=rock>.5?1.:lies.a;
 if(rk>.004){vec4 fc=textureLod(FACE,p*3./W,0.);vec2 sd=-sunv,s2=vec2(sd.x*.8-sd.y*.6,sd.x*.6+sd.y*.8);
  vec2 q1=p*250./W,q2=vec2(p.x*75.-p.y*56.,p.x*56.+p.y*75.)/W;float l1=log2(px*512./27.)-.6,l2=log2(px*512./68.)-.6;
  float fine=dot(textureLod(BUMP,vec3(q1,15.),l1).xy*2.-1.,sd)*1.25+dot(textureLod(BUMP,vec3(q2,15.),l2).xy*2.-1.,s2)*1.8,pits=textureLod(SKIN,vec3(q1,15.),l1).g/.453;
  // The form comes from the height itself: its slope at two sizes, and how much rock stands round this point
  vec3 rc;float cover=lies.b;
  {   // low rock has the light of the sand round it
   rc=mix(vec3(.20,.19,.15),vec3(.44,.40,.32),clamp(.35+fc.b*.4+(n3-.5)*.16*g3,0.,1.))*clamp(1.+dot(fc.rg*6.-3.,sunv)*.7+fine+(n4-.5)*.3*g4,.35,1.8)*clamp(mix(1.,pits,.7),.5,1.3)*1.35;}
  // sand that lies on it; fine noise makes its edge from single grains
  cover=clamp(cover+cover*(1.-cover)*((n3-.5)*2.4*g3+(n4-.5)*2.*g4),0.,1.);
  c=mix(c,mix(rc,c*clamp(.88+dot(fc.rg*6.-3.,sunv)*.22,.5,1.12),cover),smoothstep(.0,.55,rk+(n3-.5)*.25*step(rock,.5)));}

 {vec4 l=textureLod(LAYS,p/W,0.);c*=mix(vec3(1),vec3(.50,.56,.64),smoothstep(.25,.75,max(l.r,l.g)));}   // below a ledge less light comes from the water
 {vec2 sr=p-cam;sr=vec2(sr.x*rot.x+sr.y*rot.y,sr.y*rot.x-sr.x*rot.y);c*=mix(vec3(.52,.56,.60),vec3(1.),sunSoft(sr,tall.r*110.));}
 o=vec4(texelFetch(CC,here_,0).rgb+c*(1.-reef_.g),1);tall=vec4(reef_.r+tall.r*(1.-reef_.g),0,0,1);}`;

// The reef does not change, so each part of it is calculated one time, in blocks, and kept (keepFloor in game.js). Three pictures:
// o SHAPE: above 0 = rock, how far it hangs over, how much lace, level. o1 FACE: slope x, y, light areas, dark areas. o2 LIES: how closed in, pile of sand, sand on the rock, low rock
// The sand is painted one time into map tiles (FS_PAINT), and each picture only reads them (FS_GROUND). rgb: colour in the sunlight, a: height, 1 = 28 units
const FS_PAINT = (() => { let t = FS_FLOOR; const put = (a, b, c) => { const i = t.indexOf(a), j = t.indexOf(b, i); if (i < 0 || j < 0) throw Error('paint: ' + a); t = t.slice(0, i) + c + t.slice(j); };
  t = t.replace('layout(location=0)out vec4 o;layout(location=1)out vec4 tall;', 'layout(location=0)out vec4 o;vec4 tall;uniform vec2 tile;').replace(SHADOW, 'vec2 kept(vec2 p,float m){float e=.5*W/m;return clamp(p,tile+e,tile+vec2(W/48.)-e)*3./W;}');
  put('uniform highp sampler2DArray CC,CH;', 'void main(){', ''); put('ivec3 here_=', ' const float rock=0.', 'vec2 p=cam+uv*view;vec4 m=texture(map,p/W);'); put('// Ridges have height', 'vec4 lies=', ''); t = t.split('textureLod(LIES,p*3./W,0.)').join('textureLod(LIES,kept(p,6144.),0.)').split('textureLod(FACE,p*3./W,0.)').join('textureLod(FACE,kept(p,6144.),0.)');
  put('{vec2 sr=p-cam;', ' o=vec4(texelFetch', ''); return t.slice(0, t.indexOf(' o=vec4(texelFetch(CC,here_,0).rgb+c')) + ' o=vec4(c,clamp(tall.r*110./28.,0.,1.));}'; })();
// The sand of one picture: two maps, wide (GA) and near you with all grains (GB), and the shadows of the reef
const FS_GROUND = `#version 300 es
precision highp float;precision highp int;in vec2 uv;out vec4 o;uniform vec2 cam,view,rot;uniform float W,eye,deep;uniform sampler2D GA,GB,READY;   /* READY: how much each tile of GB shows. A new tile comes softly, so there is no line */
${SHADOW}
void main(){vec2 s=vec2(uv.x-.5,.5-uv.y)*view,rel=vec2(s.x*rot.x-s.y*rot.y,s.x*rot.y+s.y*rot.x);
 float h=0.;for(int i=0;i<2;i++)h=textureLod(GA,(cam+rel*(1.-h/eye))*3./W,0.).a*28.;   /* high sand is nearer to you, so it moves when you swim over it */
 float k=1.-h/eye;vec2 p=cam+rel*k;vec3 c=textureLod(GA,p*3./W,0.).rgb;float n=deep*smoothstep(0.,1.,textureLod(READY,p*9./W,0.).r);
 c*=mix(vec3(1.),mix(vec3(1.06,1.06,1.085),vec3(.93,.94,.97),smoothstep(.2,.95,dot(c,vec3(.33)))),deep);   /* in a dive the wide map has the mean colour of the grains, as the near map */
 if(n>0.)c=mix(c,textureLod(GB,p*9./W,0.).rgb,n);
 o=vec4(c*mix(vec3(.52,.56,.60),vec3(1.),sunSoft(s*k,h)),h/110.);}`;
const FS_KEEP = FS_FLOOR.slice(0, FS_FLOOR.indexOf('void main(){')).replace('layout(location=0)out vec4 o;layout(location=1)out vec4 tall;', 'layout(location=0)out vec4 o1;layout(location=1)out vec4 o2;') + `
float dome(float l){return sqrt(l*(2.-l));}
// Round mounds of three sizes that have grown together, 0 (in a crack) to 1 (on a top)
float mounds(vec2 p,float s_){vec2 q=p+(vec2(vt(p*.04+vec2(4.+s_,40)),vt(p*.04+vec2(50,8.+s_)))-.5)*34.+(vec2(vt(p*.16+vec2(14.+s_,4)),vt(p*.16+vec2(5,88.+s_)))-.5)*9.;
 return .58*dome(lobes(q,72.,s_))+.29*dome(lobes(q,164.,s_+31.))+.13*dome(lobes(q,390.,s_+77.));}
// The side of the rock: e is 0 at the edge. round and full, as a living coral
float round_(float e,float w){e=clamp(e/w,0.,1.);return mix(sqrt(1.-(1.-e)*(1.-e)),e*(2.-e),.6);}
void main(){vec2 p=cam+uv*view;vec2 bent=p+(vec2(vt(p*.04+vec2(19,6)),vt(p*.04+vec2(2,53)))-.5)*22.+(vec2(vt(p*.12+vec2(70,31)),vt(p*.12+vec2(45,9)))-.5)*22.+(vec2(vt(p*.36+vec2(7,13)),vt(p*.36+vec2(54,29)))-.5)*8.;float b=textureLod(map,bent/W,0.).b,l0=lv(p);   /* bent: so no edge is a straight line */
 float B=b>0.?mounds(p,11.):0.;const vec4 ml=vec4(0);
 if(b<.002){o1=vec4(.5);float shut=0.;for(int i=0;i<8;i++){float an=float(i)*.785+.3,r_=i%2==0?27.:13.;vec2 q=p+vec2(cos(an),sin(an))*r_;float k=smoothstep(.34,.56,textureLod(map,q/W,0.).b);if(k>0.)shut+=k*min(lv(q),1.5)*(i%2==0?.10:.15);}o2=vec4(smoothstep(.10,.98,shut),0,0,0);return;}
 float calm=mix(.25,1.,smoothstep(.50,.72,vt(p*.02+vec2(47,29))*.7+vt(p*.06+vec2(3,61))*.3));vec4 s0=slow(p,0.),s1=slow(p,1.),rs=rocks(p,0.);float n2=vt(p/12.5),n3=vt(p/3.125+vec2(91,37)),n4=vt(p/1.5625+vec2(17,143));
 vec3 hp=heap(p);float hill=hp.z*smoothstep(.20,.55,vt(p*.04+vec2(12,71))*.7+n2*.3);
 // How high the surface is. The mounds also make the outline, so an edge is a row of round shapes. Low reef has gentle slopes in some places, and walls with a round top elsewhere
 float L=l0+(s0.y-.5)*.5,slope=max((1.-smoothstep(.62,.95,L))*smoothstep(.36,.50,s0.x),hill),top_=rockh*.9*l0,ov=0.,rim=0.,under=0.;
 float en=((B-.55)*.50+(vt(p*.08+vec2(3,18))-.5)*.16)*smoothstep(.0,.3,b),e_=b+en-mix(.46,.22,slope);
 float side=mix(round_(e_,.40),smoothstep(0.,.62,e_),slope),H=e_<=0.?max(-20.,e_*46.):max(.0,side*(top_-(1.-B)*min(17.,top_*.74)));
 float E=e_;
 // the skin of the old rock. The slopes are sums of differences, so the light can come from any side
 const vec2 x=vec2(1.,0.);const vec2 y=vec2(0.,1.);vec2 G=4.*.5*vec2(rocks(p+x*2.4,0.).x-rocks(p-x*2.4,0.).x,rocks(p+y*2.4,0.).x-rocks(p-y*2.4,0.).x)+1.4*vec2(rocks(p+x*7.,0.).x-rocks(p-x*7.,0.).x,rocks(p+y*7.,0.).x-rocks(p-y*7.,0.).x);
 vec2 cg=crags(p);G+=.6*vec2(crags(p+x*8.).x-crags(p-x*8.).x,crags(p+y*8.).x-crags(p-y*8.).x)+1.5*(1.-ov)*vec2(textureLod(map,(p+x*12.)/W,0.).b-textureLod(map,(p-x*12.)/W,0.).b,textureLod(map,(p+y*12.)/W,0.).b-textureLod(map,(p-y*12.)/W,0.).b);
 vec2 fall=vec2(lv(p-x*8.)-lv(p+x*8.),lv(p-y*8.)-lv(p+y*8.));G-=clamp(fall*1.9,-.7,.7);
 vec2 q2=vec2(p.x*75.-p.y*56.,p.x*56.+p.y*75.)/W,q3=vec2(p.x*11.+p.y*37.,p.y*11.-p.x*37.)/W;float l2=log2(1.04*512./68.),l3=log2(1.04*512./167.);
 {vec2 k=textureLod(BUMP,vec3(q3,15.),l3).xy*2.-1.;G-=1.5*vec2(k.x*.28-k.y*.96,k.x*.96+k.y*.28);}
 float pits=(textureLod(SKIN,vec3(q2,15.),l2).g*1.1+textureLod(SKIN,vec3(q3,15.),l3).g)/2.1/.453,pit=smoothstep(.62,.92,vt(vec2(p.x+p.y,p.x-p.y)/6.25+vec2(9,77))*.7+vt(p*.48+vec2(50,3))*.3);
 o1=vec4(G/6.+.5,smoothstep(.18,.86,rs.x+(n3-.5)*.16)*mix(.75,1.1,s1.r),.5*mix(.72,1.,max(ov,smoothstep(.46,.62,max(b,max(ml.r,ml.g)))))*mix(1.,.30,cg.y)*(.86+.26*max(cg.x,0.))*clamp(mix(1.,pits,1.4),.3,1.45)*mix(.58,1.12,smoothstep(.28,.72,rs.z))*(1.-.45*pit)*mix(.72,1.22,smoothstep(.4,1.6,l0)));
 // sand on the rock. Puddles of all sizes in the low places far from the edge, and thin sand and single bits round them. It falls off the high edges
 float pool=0.,inner=0.,bits=0.,dusty=0.;
 if(b>.6){vec2 e=vec2(78.,0.);inner=smoothstep(2.3,3.7,dot(smoothstep(vec4(.3),vec4(.7),vec4(textureLod(map,(p+e)/W,0.).b,textureLod(map,(p-e)/W,0.).b,textureLod(map,(p+e.yx)/W,0.).b,textureLod(map,(p-e.yx)/W,0.).b)),vec4(1)));
  float g1=vt(p*.04+(bent-p)*.05+vec2(31,7)),g2=vt(vec2(p.x+p.y,p.x-p.y)*.08+vec2(5,90)),g3=vt(p*.28+vec2(77,12)),g4=vt(p*.72+vec2(21,43)),low=.55-rs.x;
  float f=s0.x*.34+g1*.32+g2*.20+(s0.y-.5)*.26+.14;   /* where the reef has sand at all; it lies in the cracks between the mounds */
  pool=smoothstep(.50,.36,B+(g3-.5)*.12+(.62-f)*1.1)*inner*smoothstep(.50,.60,f);dusty=inner*smoothstep(.70,.44,B+(g3-.5)*.2)*smoothstep(.48,.62,f)*.45;
  bits=0.*max(smoothstep(.505,.615,f)*smoothstep(.40,.66,g3*.5+g4*.5+low*.35),smoothstep(.72,.82,g3*.45+g4*.55+low*.25)*.7);}
 float bare=max(smoothstep(.02,.12,rim),(1.-smoothstep(.10,.40,E))*(under>0.?1.:.6)),cover=max(pool,max(bits*.62,dusty*.72))*(1.-bare)*(1.-smoothstep(.10,.34,length(fall)));
 // low bits of reef at the level of the sand, half below it: sand lies on all of them, most on their edges
 float kn=knobs(p,b)*(1.-hill*.7)-hill*.06,low_=smoothstep(.0,.07,kn)*(1.-smoothstep(.0,.08,rim));if(E<0.)cover=max(cover,low_*clamp(1.05-kn*3.4+(n2-.5)*.9+(n3-.5)*.5,.30,.95));
 float shut=0.;for(int i=0;i<8;i++){float an=float(i)*.785+.3,r_=i%2==0?27.:13.;vec2 q=p+vec2(cos(an),sin(an))*r_;float k=smoothstep(.34,.56,textureLod(map,q/W,0.).b);if(k>0.)shut+=k*min(lv(q),1.5)*(i%2==0?.10:.15);}
 o2=vec4(smoothstep(.10,.98,shut),hill,cover,low_);}`;

// Picture quads. kind: 0 plain, 1 buried find, 2 fish, 3 sways, 4 ray wings, 5 soft dot, 6 bubble, 9 fish as a 3D body, 10 spotted eagle ray, 11 lobsters
const VS_SPR = `#version 300 es
layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec4 c;layout(location=3)in vec4 d;layout(location=4)in vec4 e_;
uniform vec2 view,rot;uniform float eye,below;out vec2 q,t;   /* below: 1 = these things lie on the sand, below all of the reef */
// The same depth as the 3D corals have, so a fish can swim below a branch.
float kind_(float k,float z){if(k>4.5&&k<6.5)return -.999;float w=(eye-z)/eye,m=1.-150./eye;m=max(m,.3);float B=-2./(1./m-1.);return clamp(1.-B+B/w-.0005,-1.,1.);}
out vec4 col;out vec2 spot;flat out vec3 k;flat out vec4 box;flat out vec4 hi;flat out vec3 sunIn;uniform vec3 toSun;
void main(){vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1);q=v*2.-1.;
t=mix(b.xy,b.zw,v);box=b;col=c;k=d.yzw;hi=e_;if(d.y>8.5&&c.r<0.)q*=1.+e_.w*2.2/vec2(.54,.34);   // a soft shadow needs more room
 float s=sin(d.x),e=cos(d.x);sunIn=vec3(toSun.x*e+toSun.y*s,toSun.y*e-toSun.x*s,toSun.z);vec2 l=q*a.zw;l=vec2(l.x*e-l.y*s,l.x*s+l.y*e)+a.xy;spot=l;l=vec2(l.x*rot.x+l.y*rot.y,l.y*rot.x-l.x*rot.y);gl_Position=vec4(l.x/view.x*2.,-l.y/view.y*2.,below>.5?kind_(0.,.8):kind_(d.y,e_.y),1);}`;
const FS_SPR = `#version 300 es
precision highp float;precision highp int;
in vec2 q,t,spot;in vec4 col;flat in vec3 k;flat in vec4 box;flat in vec4 hi;flat in vec3 sunIn;layout(location=0)out vec4 o;layout(location=1)out vec4 tall;uniform sampler2D A,B,R,FC,FN,FP;uniform float time,hdr;uniform vec3 pale;
float glow_(vec3 c,float dive){float y=mix(dot(c,vec3(.3,.59,.11)),max(c.r,c.g),.35),k=clamp((y-mix(.36,.22,dive))/mix(.64,.58,dive),0.,1.05);return .60*k*k;}
${NOISE}
// hi: height of the foot, height of the top, how round the top is. Shadows, dots and bubbles have no height.
float lum(vec3 c){return dot(c,vec3(.4,.5,.1));}
// A fish. Each cross section of the body is an oval; seen from above, one place in it is found directly, so the body is round at every pixel.
// FP: shape of each fish (middle height, half height, half width, slope). FC: skin (upper half of the picture) and thin fins (lower half). FN: bump map, and in blue how much it shines.
// col.g: how far it leans to one side, col.b: its line in FP, col.r < 0: shadow, and its size - 2 (- 6 for a dull fish) is the bend of the tail, which follows the bend of the body a little later. The wave runs from the head to the tail. k.y: swim phase, k.z: size of the body wave. hi: height, top, bend of the body in a turn, beat of the side fins.
const float PI=3.14159265,FR=.42;
vec4 fishLight(vec3 c,vec3 n,float sh){vec3 h=normalize(sunIn+vec3(0,0,1));float d=max(dot(n,sunIn),0.),s=max(dot(n,h),0.);return vec4(c*(.40+.80*d+.14*n.z)+vec3(.95,1.,1.)*sh*(pow(s,70.)*.55+pow(s,14.)*.13),1.);}
void fish(){
 float u=.5-q.x*.54,f=clamp((u-.12)/.88,0.,1.),wv=k.z*(.005+.026*f*f+.080*f*f*f*f)*sin(k.y-u*5.0-1.0*f*f*f)+mix(hi.z,abs(col.r)-2.-4.*step(4.,abs(col.r)),smoothstep(.25,.95,u))*(u-.25)*(u-.25),s=q.y*.34-wv,row=(col.b+.5)/64.;
 bool dark=col.r<0.;vec4 P=textureLod(FP,vec2((clamp(u,0.,1.)*62.+.5)/64.,row),0.),Q=textureLod(FP,vec2(63.5/64.,row),0.);   // Q: side fin length, its two angles, start of the tail
 vec2 half_=box.zw-box.xy;float fw=fwidth(q.x)*.54,lod=max(0.,log2(fw*half_.x*4096.)-.35),C=cos(col.g),S=sin(col.g),blur=dark?.05:fw*1.2;vec4 sum=vec4(0);float H=0.;
 // The shadow: the higher the fish swims, the softer it is. hi.w: the blur, in fish lengths
 float w=dark?hi.w:0.,soft_=0.;if(dark){for(int i=-2;i<3;i++){float a=float(i),at=u+a*w*.75,g=exp(-.5*a*a);vec4 Pi=textureLod(FP,vec2((clamp(at,0.,1.)*62.+.5)/64.,row),0.);float Ri=length(vec2(Pi.z*C,Pi.y*S))*smoothstep(1.,Q.w-.04,at),e=1.5*w+.01;soft_+=g*step(0.,at)*step(at,1.)*(smoothstep(-e,e,s+Ri)-smoothstep(-e,e,s-Ri));}soft_/=2.484;
  if(w>.09){soft_*=col.a;if(soft_<.003)discard;o=vec4(vec3(.05,.085,.13)*soft_,soft_);return;}}
 float x0=P.z*C,y0=P.y*S,R=sqrt(x0*x0+y0*y0)+1e-5,kk=(s-P.x*S)/R,D=-9.;bool in_=u>0.&&u<Q.w+.02&&abs(kk)<1.;
 float code=dark?0.:floor(hi.w),sharp=floor(code/64.),brk=(code-sharp*64.)/60.,flap_=dark?hi.w:fract(hi.w),lie=S+.46*tanh(col.g*4.5+.6),lean=S+.15*tanh(col.g*9.+.6);   // brk: how hard it stops. The fin on the back lies over to one side, so you see it from above
           // the thin fins never stand exactly on edge, so you can always see them a little
 float tl=S*.8+.11*tanh(col.g*9.+.6)+.03,tail=smoothstep(Q.w-.07,Q.w+.03,u),fs=mix(lean,tl,tail)*mix(1.,.58,step(4.,abs(col.r))*smoothstep(Q.w-.12,Q.w-.02,u));   // the barracuda has a small tail
 vec4 body=vec4(0);
 if(in_){
  float t=atan(y0,x0),ac=acos(kk),t1=t+ac,t2=t-ac,d1=(P.x+P.y*sin(t1))*C-P.z*cos(t1)*S,d2=(P.x+P.y*sin(t2))*C-P.z*cos(t2)*S,th=d1>d2?t1:t2;D=max(d1,d2);
  float sn=sin(th),cs=cos(th),sd=cs<0.?-1.:1.,al=(1.-smoothstep(1.-min(blur*2./R,.9),1.,abs(kk)))*(1.-smoothstep(Q.w-.05,Q.w+.02,u));
  if(dark)body=vec4(0,0,0,al);else{
   vec2 uv=box.xy+half_*vec2(u,clamp(.5-asin(clamp(sn,-1.,1.))/PI,.01,.985)*.5);vec3 c=pow(textureLod(FC,uv,lod).rgb,vec3(.71))*1.0,b=textureLod(FN,uv,lod-1.).rgb;vec2 bp=(b.xy-.5)*2.5;
   vec2 n2=normalize(vec2(cs/P.z,sn/P.y)),up=normalize(vec2(-sd*abs(sn)*sign(sn)*P.z,abs(cs)*P.y));
   vec3 n=normalize(vec3(P.w*.8,n2.x*C+n2.y*S,n2.y*C-n2.x*S)),v=vec3(0,up.x*C+up.y*S,up.y*C-up.x*S);n=normalize(n+vec3(1,0,0)*bp.x*1.3+v*bp.y*1.3);
   float dull=step(4.,abs(col.r));c=mix(c,vec3(.99,1.,.985)*lum(c),dull*.72)*(1.+.75*dull);   // dull: plain silver, not many colours (barracuda)
   if(dull>.5){float jag=sin(u*47.)*.5+sin(u*23.+1.)*.6,bars=smoothstep(.50,.86,.5+.5*sin(u*150.+jag+abs(cs)*2.4))*(.72+.28*sin(u*61.))*smoothstep(.17,.25,u)*(1.-smoothstep(.86,.95,u))*smoothstep(-.85,-.25,sn);c*=mix(vec3(1.),vec3(.24,.28,.33),bars*.86);b.z*=1.-.75*bars;}   // the dark bars go over the back and down to the middle of each side
   vec3 l=fishLight(c,n,b.z*b.z*(1.3-.6*dull)).rgb*mix(.62,1.,smoothstep(-.6,.7,n.z));
   // Shimmer. Bands of light run along the body as it bends, single scales flash like small mirrors, and thin layers in the skin give pearl colours.
   float way=th*(cs<0.?-1.:1.),run=sin(u*8.5-k.y*1.1+way*1.3+time*.9),band=pow(.5+.5*run,3.),band2=pow(.5+.5*sin(u*15.+k.y*.8-way*2.+time*1.4+col.b),5.);float many=clamp(hi.x*.55,13.,64.);vec2 sc=vec2(u*many,way*many*.17);sc.x+=.5*mod(floor(sc.y),2.);float hh=fract(sin(dot(floor(sc),vec2(12.99,78.23)))*4375.5),flash=pow(max(0.,sin(hh*6.283+time*(2.2+2.*hh)+k.y*.7+u*6.)),14.)*step(.35,hh)*clamp(1.1/(many*fw),0.,1.)*smoothstep(.16,.24,u);
   vec3 pearl=.60+.40*cos(6.283*(u*1.7+way*.30+run*.16+hh*.10+vec3(0.,.33,.67)));float gl=smoothstep(.36,.60,b.z)*.86+.14,up_=smoothstep(-.1,.7,n.z);
   l+=mix(vec3(.88+.10*dull,1.,1.),pearl,.62-.58*dull)*(1.-.68*dull)*gl*up_*(band*.20+band2*.10+flash*(.30+.85*band)+pow(max(dot(n,normalize(sunIn+vec3(0,0,1))),0.),9.)*(.10+.22*band))*(.55+.9*lum(c)+.25);body=vec4(l*al,al);}
  H=D;}
 // side fins, below the body
 // They stand almost upright, so from above each one is a narrow blade. While the fish swims it lies flat at the body, and you do not see it. It swings out to 60 degrees, with the thin end a little later, in short pulses while the fish slows down.
 // In a turn the inner one goes out, and when the fish stops both go out
 {float up=.255,tn=dark?0.:sign(hi.z)*sharp/15.;vec4 A0=textureLod(FP,vec2((up*62.+.5)/64.,row),0.);float dx=u-up;if(dx>-.03&&dx<Q.x*1.05)for(int i=0;i<2;i++){float side=i==0?1.:-1.;float in2=max(0.,tn*side),m=max(brk,.50*in2);if(m<.03)continue;   // stowed: it is part of the smooth body
  float dy=(s-side*A0.z*mix(.55,.86,smoothstep(.03,.35,m))*C-(A0.x-A0.y*.13)*S)*side,r=length(vec2(dx,dy))/Q.x;if(r>=1.||dy<-.03)continue;
  float an=-.06+1.11*m,wd=max(.15+.31*m,fw*4./(max(r,.1)*Q.x))+.03*m/(r+.12),g=(atan(dy,dx)-an)/wd+.5,ed=fw*1.3/(max(r,.1)*Q.x*wd);
  float in3=smoothstep(-ed,ed,g)*smoothstep(-ed,ed,1.-g);if(in3>.004){vec2 uv=box.xy+half_*vec2(mix(.880,.990,clamp(g,0.,1.)),r*.5);vec4 c=textureLod(FC,uv,min(lod,2.));float a=min(1.,c.a*2.6)*in3*smoothstep(.03,.16,m);if(dark){sum+=vec4(0,0,0,a*.55)*(1.-sum.a);continue;}if(a<.01)continue;
   vec2 bp=(textureLod(FN,uv,lod-1.).rg-.5)*2.5;float wpx=max(.0095,fw*1.3)/(max(r,.15)*Q.x*wd),rim=smoothstep(1.-wpx*1.5-ed*.5,1.-wpx*.7,g),line=max(1.-smoothstep(wpx*.35,wpx*.9,g),smoothstep(.90,.97,r)*(1.-rim)),ca=cos(an),sa=sin(an);vec3 ac_=vec3(sa,side*ca,0.),n=normalize(ac_*(.55+bp.x*1.8+rim*.5)+vec3(-ca,side*sa,0.)*bp.y+vec3(0,0,.85));   // the rays, and the thick front edge
   vec3 q=c.rgb/max(c.a,.02);q=mix(q*(1.-.6*max(0.,-bp.x)),q*1.30+vec3(.16),rim)*(1.-.58*line)*mix(.80,1.,max(rim,r*.8));sum=vec4(fishLight(q,n,.45).rgb*a,a)*(1.-sum.a)+sum;}}}
 sum=body+sum*(1.-body.a);
 // fins on the back, below, and the tail: one thin sheet in the middle of the fish
 {float h=s/fs;{float sg=fs<0.?-1.:1.,s_=s*sg,up_=s_-P.x*S*sg>0.?1.:-1.,hb=P.x+up_*P.y*.90,edge=P.x*S*sg+up_*R*.86,at=hb*abs(fs);if(at*up_>edge*up_&&edge*up_>.001){float h2=s_*up_<edge*up_?s_*hb/edge:hb+(s_-edge)/abs(fs);h=mix(h2,h,tail);}}   /* the fins start at the edge of the body, never outside it */
  bool back_=u<Q.w-.055;if(back_&&s*sign(fs)>P.x*S*sign(fs))h=9.;
  if(abs(h)<FR&&u>0.&&u<1.){float Df=h*C;{bool below=in_&&Df<=D-.004&&tail<=.6;vec2 uv=box.xy+half_*vec2(u,.75-h/FR*.25);uv.y=clamp(uv.y,box.y+half_.y*.52,box.w);vec4 c=textureLod(FC,uv,min(lod,2.5));if(h<0.&&in_&&tail<.6)c*=0.;if(!dark&&c.a>.01){float a=1.-pow(1.-min(c.a,1.),1.9);c*=a/c.a;}
  if(dark)c=vec4(0,0,0,c.a*.7);else if(c.a>.01){vec3 b=textureLod(FN,uv,min(lod,2.5)-1.).rgb;vec2 bp=(b.xy-.5)*2.5;bp*=2.2;vec3 n=normalize(vec3(bp.x,bp.y*sign(fs),1.));c.rgb=fishLight(c.rgb/c.a*(1.-.35*max(0.,-bp.x-bp.y)),n,.45).rgb*c.a;}
  sum=below?sum+c*(1.-sum.a):c+sum*(1.-c.a);}}
  if(back_&&u>.1){ // the fin on the back: it stands on the middle line, higher when the fish stops or turns
   float up2=1.2+.5*max(brk*.4,min(1.,abs(hi.z)*7.))+(dark?0.:.20*sin(k.y*.17+col.b*2.)),sl=abs(lie)*up2*(dark?1.:1.+.20*sin(k.y*.9-u*11.))+.02,base=P.x+P.y*.93,e=(s-base*S)*sign(lie)/sl,aa=fw*1.5,th_=max(.0075,fw*.9)/sl;   // th_: how thick the fin is
   if(e>-.05&&e<.26){float us_=max(u-max(e,0.)*1.25*(1.-smoothstep(Q.w-.30,Q.w-.08,u)),.1),fx_=us_*half_.x+box.x,y0_=box.y+half_.y*.52;
    {vec4 P2=textureLod(FP,vec2((us_*62.+.5)/64.,row),0.);base=P2.x+P2.y*.93;}
    #define FINA(E) textureLod(FC,vec2(fx_,max(y0_,box.y+half_.y*(.75-(base+(E))/FR*.25))),min(lod,2.))
    vec4 c0=FINA(max(e,.004)),c1=FINA(max(e-th_,.004));float root=smoothstep(-aa/sl-.012/sl,-.004/sl,e),a0=min(1.,c0.a*1.8)*root,a1=min(1.,c1.a*1.8)*root,a=max(a0,a1),rim=clamp(a-min(1.,FINA(e+th_*.35).a*1.8),0.,1.);vec4 c=c0.a>c1.a?c0:c1;
    if(dark)sum=sum+vec4(0,0,0,a*.7)*(1.-sum.a);
    else{float sh_=min(1.,FINA(max(e-th_*2.6,.004)).a*1.8)*step(0.,e);sum.rgb*=1.-.42*sh_*(1.-a);   // its shadow on the back
     if(a>.01){vec3 q=c.rgb/max(c.a,.02);float foot=1.-smoothstep(0.,.05,e);vec2 bp=(textureLod(FN,vec2(fx_,max(y0_,box.y+half_.y*(.75-(base+max(e,.004))/FR*.25))),lod-1.).rg-.5)*2.5;vec3 n=normalize(vec3(bp.x*1.3,bp.y*.9*sign(lie)+.55*sign(lie)*(rim*1.2-.8),1.));q*=1.-.42*max(0.,-bp.x)*(1.-rim);q=mix(q*(1.-.30*foot),q*1.24+vec3(.13),rim);q=fishLight(q,n,.3+.3*rim).rgb;a*=mix(.88,1.,rim);sum=vec4(q*a,a)+sum*(1.-a);}}}}}
 if(dark)sum.a=mix(sum.a,soft_,smoothstep(.02,.09,w));if(sum.a<.004)discard;
 if(dark){o=vec4(vec3(.05,.085,.13)*sum.a*col.a,sum.a*col.a);return;}
 o=sum*col.a;tall=vec4((hi.y+H*hi.x)/110.,0,0,1)*o.a;}
// Southern stingray, seen from above. p.x points forward. The back is a real shape: its height gives the light.
float rn(vec2 p){return texture(R,p/256.).r;}
vec2 rayEdge(float a){return vec2(.64-.60*pow(a,1.22)-.05*a*a*a,-.44+.36*pow(a,2.1)+.02*a);}   // front and rear edge of the disc at the distance a (0 middle, 1 tip) from the middle
float rayH(vec2 p,float ph){float a=abs(p.y)/.72;if(a>=1.)return 0.;vec2 e=rayEdge(a);float m=clamp((p.x-e.y)/(e.x-e.y),0.,1.),w=sqrt(max(m*(1.-m),0.))*2.;
 float h=.085*w*(1.-a*a*.75)+.075*exp(-p.y*p.y/.022)*smoothstep(-.46,-.05,p.x)*smoothstep(.60,.22,p.x);
 float ey=length(vec2(p.x-.335,(abs(p.y)-.098)*1.15));h+=.040*smoothstep(.062,.012,ey);                       // raised eyes
 float sp=length(vec2(p.x-.262,(abs(p.y)-.112)*1.3));h-=.045*smoothstep(.046,.010,sp);                         // breathing holes behind them
 h+=.010*exp(-p.y*p.y/.00016)*smoothstep(-.44,-.3,p.x)*smoothstep(.26,.1,p.x)*(.5+.5*sin(p.x*170.));            // thorns along the back
 return h+.075*a*a*sin(ph-a*2.1-p.x*2.6);}
void stingray(){bool dark=col.r<0.;vec2 p=q*vec2(1.32,1.32);p.x-=.34;float ph=k.y,s0=p.y;p.y*=1.+.07*sin(ph-1.7)*abs(p.y);p.x+=.05*sin(ph-2.4)*p.y*p.y;
 float px=fwidth(p.x)+fwidth(p.y),soft=dark?.03+hi.w:px*.9,a=min(abs(p.y)/.72,1.);vec2 e=rayEdge(a);float disc=smoothstep(-soft*.6,soft*.6,min(min(e.x-p.x,p.x-e.y)*.72,(.72-abs(p.y))*1.));
 float sway=.035*sin(ph*.5+p.x*3.)*smoothstep(-.4,-1.6,p.x)*2.,tw=mix(.026,.004,smoothstep(-.4,-1.6,p.x)),ty=abs(p.y-sway),tail=smoothstep(tw+soft*.6,tw-soft*.6,ty)*step(p.x,-.36);
 vec2 pv=vec2(p.x+.475,abs(p.y)-.088);pv=vec2(pv.x*.88+pv.y*.47,pv.y*.88-pv.x*.47);float pel=smoothstep(1.+soft*9.,1.-soft*9.,length(pv/vec2(.100,.058)));   // pelvic fins
 float al=max(max(disc,tail),pel);if(al<.004)discard;
 if(dark){al*=.9;o=vec4(vec3(.05,.085,.13)*al*col.a,al*col.a);return;}
 float d=max(px*.8,.006),h=rayH(p,ph);vec2 g=vec2(rayH(p+vec2(d,0),ph)-h,rayH(p+vec2(0,d),ph)-h)/d;
 vec2 t2=p*62.;float f1=rn(t2+9.),f2=rn(t2*2.7+40.),f3=rn(t2*.32+77.),fine=clamp(.02/px,0.,1.);
 g+=(vec2(rn(t2*2.7+vec2(40.7,40.))-f2,rn(t2*2.7+vec2(40.,40.7))-f2)*.55+vec2(rn(t2+vec2(9.7,9.))-f1,rn(t2+vec2(9.,9.7))-f1)*.35)*fine;
 if(disc<.5)g=tail>pel?vec2(0,(p.y-sway)/tw*1.1):pv*vec2(2.,6.)*sign(p.y);
 vec3 n=normalize(vec3(-g*1.9,1.));
 vec3 c=mix(vec3(.35,.315,.245),vec3(.56,.505,.395),clamp(f3*.75+f1*.25+.10-.25*exp(-p.y*p.y/.03),0.,1.))*(.90+.2*f2);
 c=mix(c,vec3(.52,.47,.38),smoothstep(.72,1.,a)*.35);c=mix(c,vec3(.50,.46,.38),smoothstep(.09,.0,length(p-vec2(.545,0.)))*.55);   // paler tips, and the pale mark at the nose
 c*=mix(1.,.72,exp(-p.y*p.y/.0007)*step(p.x,.25));if(disc<.5&&tail>pel)c*=.62;
 float sp=length(vec2(p.x-.262,(abs(p.y)-.112)*1.3)),ey=length(vec2(p.x-.338,(abs(p.y)-.122)*1.5));
 if(disc>.5){c*=mix(.10,1.,smoothstep(.014,.034,sp));c=mix(vec3(.60,.50,.28),c,smoothstep(.024,.030,ey));c=mix(vec3(.02),c,smoothstep(.013,.018,ey));}
 vec3 l=fishLight(c,n,.12).rgb;o=vec4(l*al,al)*col.a;tall=vec4((hi.y+h*60.)/110.,0,0,1)*o.a;}
// Green turtle, seen from above. p.x points forward; the shell is 1 long. The parts: 1 shell, 2 head and neck, 3 flippers.
float solid;   // how far inside the animal, all parts together
float shellW(float x){float t=clamp(x+.5,0.,1.);return .80*pow(t,.53)*pow(1.-t,.41);}
// Cells of different sizes for the scales of the skin. x: distance to the border between two cells, y: number of the cell, z: how far from its middle
vec3 plates(vec2 p){vec2 i=floor(p),f=p-i;float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=i+g,h=vec2(fract(sin(dot(c,vec2(127.1,311.7)))*4375.85),fract(sin(dot(c,vec2(269.5,183.3)))*4375.85)),r=g+.5+(h-.5)*.62-f;float d=length(r);if(d<a){b=a;a=d;id=h.x;}else b=min(b,d);}return vec3(b-a,id,a);}
// distance from a flipper, that is a bent line with a changing width. x: inside when > 0, y: place along it, z: place across it
vec3 blade(vec2 p,vec2 A,vec2 B,vec2 C,float w0,float w1,float w2){float bd=9.,bt=0.,bs=0.;vec2 a=A;for(int i=1;i<=9;i++){float t=float(i)/9.;vec2 c=mix(mix(A,B,t),mix(B,C,t),t),d=c-a;float u=clamp(dot(p-a,d)/dot(d,d),0.,1.);vec2 r=p-a-d*u;float l=length(r);if(l<bd){bd=l;bt=t-(1.-u)/9.;bs=l*sign(r.x*d.y-r.y*d.x);}a=c;}
 float w=bt<.4?mix(w0,w1,smoothstep(0.,.4,bt)):mix(w2,w1,sqrt(max(1.-pow((bt-.4)/.6,1.7),0.)));return vec3(w-bd,bt,bs/w);}
// height of the animal at p; part and place for the skin
float turtleH(vec2 p,float ph,out vec4 s){float ay=abs(p.y),x=p.x,h=0.;s=vec4(0,-9.,0,0);
 float beat=sin(ph),late=sin(ph-.9);
 vec3 f=blade(vec2(x,ay),vec2(.27,.20),vec2(.47+.05*late,.56),vec2(.07+.25*beat,.99+.05*cos(ph)),.115,.125,.018),r=blade(vec2(x,ay),vec2(-.33,.14),vec2(-.50,.27+.03*late),vec2(-.70-.03*beat,.36-.05*late),.075,.095,.045);
 bool hind=r.x>f.x;vec3 l=hind?r:f;if(l.x>-.03){vec2 A=hind?vec2(-.33,.14):vec2(.27,.20),D=(hind?vec2(-.70-.03*beat,.36-.05*late):vec2(.07+.25*beat,.99+.05*cos(ph)))-A,v=vec2(x,ay)-A;float dl=length(D);D/=dl;s=vec4(3.,l.x,clamp(dot(v,D)/dl,-.5,1.4)+(hind?3.:0.),dot(v,vec2(D.y,-D.x))/.12);h=.055*sqrt(clamp(l.x/.06,0.,1.))*(1.-.5*l.y);}
 float hx=x-.665,hw=.098*sqrt(max(1.-pow(abs(hx)/.170,hx>0.?2.0:2.8),0.))*(1.-.30*smoothstep(-.02,.17,hx)),neck=.078*step(x,.60)*step(.3,x),hd=max(hw,neck)-ay;
 if(hd>s.y&&x<.835&&x>.3){s=vec4(2.,hd,hx,ay);h=.115*sqrt(clamp(hd/.10,0.,1.))*(hx>-.12?1.:.82);float e=length(vec2((x-.722)*.8,ay-.079));h+=.012*smoothstep(.026,.012,e)+.010*smoothstep(.014,.0,abs(e-.027));}
 float tl=min(.034-abs(p.y)-max(0.,-.46-x)*.20,(x+.60)*.5);if(tl>s.y&&x<-.4)s=vec4(3.,tl,.5,0.),h=.03*sqrt(clamp(tl/.03,0.,1.));
 solid=s.y;float w=shellW(x)+.0035*sin(x*52.+1.),sd=(w-ay)*.78;sd=min(sd,min((x+.5)*.9,(.5-x)*1.1));solid=max(solid,sd);if(sd>0.){float t=x+.5,m=clamp(1.-ay*ay/(w*w+1e-4),0.,1.);s=vec4(1.,sd,0,0);h=.10+.21*sqrt(m)*pow(4.*t*(1.-t),.42)+.012*exp(-ay*ay/.0009);h-=.025*smoothstep(.075,.05,sd)*smoothstep(0.,.045,sd);}   // the rim turns up a little
 return h;}
void turtle(){bool dark=col.r<0.;vec2 p=q*1.16;p.x+=.02;float ph=k.y;vec4 s,t_;float h=turtleH(p,ph,s),in_=solid,px=fwidth(p.x)+fwidth(p.y),soft=dark?.02+hi.w:px*.8,al=smoothstep(-soft*.5,soft*.5,in_);if(al<.004)discard;
 if(dark){o=vec4(vec3(.05,.085,.13)*al*col.a,al*col.a);return;}
 float e=max(px*.7,.004),ay=abs(p.y);vec2 g=vec2(turtleH(p+vec2(e,0),ph,t_)-h,0);if(abs(g.x)>.05)g.x=0.;g.y=turtleH(p+vec2(0,e),ph,t_)-h;if(abs(g.y)>.05)g.y=0.;g/=e;
 float fine=clamp(.012/px,0.,1.),n1=rn(p*60.+k.z*50.),n2=rn(p*170.+9.),n3=rn(p*14.+k.z*90.);vec3 c;float sh=.10;
 if(s.x<1.5){ // the shell: 5 plates in the middle, 4 on each side, small ones along the rim
  float x=p.x+.008*(n3-.5),sg=p.y<0.?17.:0.;float V[6]=float[6](.41,.245,.065,-.125,-.295,-.47),M[5]=float[5](.33,.155,-.03,-.21,-.375),SL[5]=float[5](.34,.10,-.14,-.40,-.80);
  int i=x>V[1]?0:x>V[2]?1:x>V[3]?2:x>V[4]?3:4;float z=clamp((V[i]-x)/(V[i]-V[i+1]),0.,1.),vw=(.088+.062*(1.-abs(z*2.-1.)))*(i==4?.95-.35*z:1.),seam;vec2 mid;float id;
  if(s.y<.062){float an=atan(ay,p.x+.02)*11./3.1416+.35;id=floor(an)+40.+sg;float fr=fract(an);seam=min(min(fr,1.-fr)*.085,abs(.062-s.y));mid=p+vec2(cos(an*.2856),sin(an*.2856)*sign(p.y))*-.05;}
  else if(ay<vw){seam=min(vw-ay,min(V[i]-x,x-V[i+1])+(i==0||i==4?.0:0.));seam=abs(seam);mid=vec2(mix(V[i],V[i+1],.62),0);id=float(i);}
  else{int j=0;float a=ay-.15;for(int n=1;n<4;n++)if(x<M[n]+SL[n]*a)j=n;if(x>M[0]+SL[0]*a)j=0;float d0=j==0?9.:M[j]+SL[j]*a-x,d1=x-M[j+1]-SL[j+1]*a;if(j==3)d1=9.;seam=min(ay-vw,min(abs(d0),abs(d1)));seam=min(seam,s.y-.062);mid=vec2(mix(M[j],M[j+1],.62)+(SL[j]+SL[j+1])*.045,.225*sign(p.y));id=10.+float(j)+sg;}
  vec2 v=p-mid;v+=(vec2(rn(p*22.+id*3.),rn(p*22.+vec2(40.,id*3.)))-.5)*.045;float r=length(v),an=atan(v.y,v.x),mid_=smoothstep(.015,.075,r);
  // streaks of brown, amber and black that grow out from the middle of each plate
  float st=rn(vec2(an*7.+id*13.,r*9.+id*3.+k.z*40.)),s2=rn(vec2(an*19.+id*7.,r*16.+id)),mo=rn(p*26.+id*5.);float pat=mix(mo,st*.50+s2*.22+mo*.28,mid_)+(rn(p*9.+id)-.5)*.35;
  c=mix(vec3(.105,.082,.055),vec3(.265,.200,.115),smoothstep(.26,.56,pat));c=mix(c,vec3(.50,.40,.23),smoothstep(.52,.82,pat)*.80);c*=.84+.32*fract(sin(id*12.7)*43.7);
  c=mix(c,vec3(.30,.30,.17),smoothstep(.5,.8,n3)*.42);                                          // a thin film of algae
  float ring=sin(seam*330.+n3*5.);c*=1.+.07*ring*fine*smoothstep(.09,.0,seam);                  // growth lines near the borders
  c=mix(c,vec3(.50,.44,.29),smoothstep(.018,.006,seam)*.34);c*=mix(.42,1.,smoothstep(.0005,.0036+px*.4,seam));
  c*=1.+.10*sin(r*150.+n3*9.)*fine*mid_*smoothstep(.02,.05,seam);
  c=mix(c,vec3(.70,.60,.36),smoothstep(.013,.004,s.y)*.6);
  c*=.90+.22*n1;c=mix(c,vec3(.55,.52,.40),smoothstep(.80,.97,n1*.5+rn(p*31.+61.)*.6)*.30);   // small old marks
  float se=smoothstep(.013,.0,seam);g+=normalize(p-mid+1e-4)*se*.34;g-=v*1.1*smoothstep(.0,.03,seam);g+=vec2(rn(p*170.+vec2(9.8,9.))-n2,rn(p*170.+vec2(9.,9.8))-n2)*.30*fine;sh=.42;
  // rough, worn horn: pits and grooves in three sizes
  {vec2 a1=p*46.+k.z*30.,a2=vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8)*92.,ax=vec2(.8,0),ay2=vec2(0,.8);float r1=rn(a1),r2=rn(a2);g+=vec2(rn(a1+ax)-r1,rn(a1+ay2)-r1)*.62+vec2(rn(a2+ax)-r2,rn(a2+ay2)-r2)*.42*clamp(.02/px,0.,1.);c*=.74+.34*r1+.20*r2;c*=1.-.35*smoothstep(.36,.16,r1);sh*=.55;}
 }else{ // scaled skin: dark plates with cream borders
  vec2 u;float big=1.;if(s.x<2.5){u=vec2(s.z*19.+3.3,ay*25.+.5);if(s.z<-.10){u=vec2(s.z*44.,p.y*52.);big=.30;}}else{float hind=step(2.2,s.z),t=s.z-hind*3.;float back=smoothstep(.18,-.10,s.w+(n3-.5)*.25+(t-.5)*(1.-hind)*.5)*step(.03,1.),k2=back>.5||t<.10?2.1:1.;u=vec2(t*mix(16.,9.,hind)+hind*20.,s.w*mix(2.6,2.2,hind)+40.)*k2;big=k2>1.5?.55:1.;}
  vec3 a=plates(u+(p.y<0.&&s.x>2.5?vec2(31.,7.):vec2(0)));float edge=smoothstep(.0,.11,a.x);c=mix(vec3(.085,.078,.055),vec3(.235,.195,.115),a.y);c*=.82+.36*n1;c=mix(c,c*1.35,smoothstep(.5,.0,a.z)*.5);
  vec3 cream=vec3(.46,.42,.30)*(.75+.5*n3);c=mix(cream,c,edge*mix(.70,1.,big));if(s.x>2.5)c=mix(c,cream*1.1,smoothstep(.013,.003,s.y)*.6);
  g+=normalize(vec2(dFdx(a.x),-dFdy(a.x))+1e-5)*smoothstep(.16,.02,a.x)*.30*fine;g+=vec2(rn(p*170.+vec2(9.8,9.))-n2,rn(p*170.+vec2(9.,9.8))-n2)*.35*fine;{vec2 a1=p*64.;float r1=rn(a1);g+=vec2(rn(a1+vec2(.8,0))-r1,rn(a1+vec2(0,.8))-r1)*.55;c*=.80+.40*r1;}
  if(s.x<2.5){float ey=length(vec2((p.x-.722)*.8,ay-.079));c=mix(vec3(.33,.29,.19),c,smoothstep(.022,.034,ey));c=mix(vec3(.022,.020,.018),c,smoothstep(.0135,.0175,ey));sh=mix(1.,.18,smoothstep(.013,.018,ey));float nose=length(vec2(p.x-.805,ay-.016));c*=mix(.3,1.,smoothstep(.004,.009,nose));if(s.z<-.10)c*=.86+.14*sin(p.x*170.+n1*3.);}
  float under=(shellW(clamp(p.x,-.49,.49))-ay)+.075;c*=1.-.45*smoothstep(0.,.075,under)*step(abs(p.x),.55);   // the shell keeps the light away from the skin beside it
 }
 vec3 n=normalize(vec3(-g*.95,1.));vec3 l=fishLight(c*1.38,n,sh).rgb;l+=vec3(.10,.15,.15)*pow(1.-clamp(n.z,0.,1.),2.)*.8;o=vec4(l*al,al)*col.a;tall=vec4((hi.y+h*52.)/110.,0,0,1)*o.a;}
// Cushion star: thick, soft arms, a net of raised lines, and a pale knob where the lines meet. Each arm is the same, so one arm is calculated.
vec4 starAt(vec2 p){float A=PI*.4,an=atan(p.y,p.x),id=floor(an/A+.5),t=an-id*A;float r=length(p);vec2 a=vec2(cos(t),sin(t))*r;a.y+=.10*a.x*a.x*sin(k.y*3.+id*2.3);   // x along the arm, y across it; each arm bends a little
 float w=mix(.40,.135,smoothstep(.05,.90,a.x))*sqrt(clamp((.965-a.x)/.17,0.,1.)),v=abs(a.y),d=min(w-v,(.965-a.x)*1.2);
d=max(d,(.40-r)*.9);                                       // the soft middle
 float h=sqrt(clamp(d/.30,0.,1.))*mix(.30,.11,smoothstep(.1,.95,r));
 vec2 g=vec2(a.x*8.6,a.y*8.6),c=vec2(g.x-g.y*.57735,g.y*1.1547),i=floor(c),f=c-i;float knob=9.;for(int n=0;n<4;n++){vec2 o=vec2(n&1,n>>1),q2=o-f;knob=min(knob,length(vec2(q2.x+q2.y*.5,q2.y*.866)));}   // knobs on a triangle grid
 vec3 l=abs(fract(vec3(c.x,c.y,c.x+c.y)+.5)-.5);float line=smoothstep(.13,.03,min(l.x,min(l.y,l.z))),kb=smoothstep(.30,.08,knob);
 return vec4(h+line*.008+kb*.022,d,line,kb);}
vec3 pale_sand(){return pale*.82;}
void seastar(){vec2 p=q*1.04;bool dark=col.r<0.;vec4 s=starAt(p);float px=fwidth(p.x)+fwidth(p.y),soft=dark?.10:px*.8,al=smoothstep(-soft*.6,soft*.6,s.y);if(al<.004)discard;
 // sand covers the ends of the arms, each arm by another amount
 float bury=0.;if(k.z>0.){float an=atan(p.y,p.x),id=floor(an/(PI*.4)+.5),far=length(p)+(rn(p*9.+k.y*31.)-.5)*.26+(rn(p*30.+k.y*17.)-.5)*.16;bury=smoothstep(-.03,.05,far-mix(.92,.52,k.z*fract(sin(id*12.9+k.y*7.)*43.7)));al*=1.-bury*(dark?.9:1.);if(al<.004)discard;}
 if(dark){o=vec4(vec3(.05,.085,.13)*al*col.a,al*col.a);return;}
 float e=max(px*.7,.006);vec2 g=vec2(starAt(p+vec2(e,0)).x-s.x,starAt(p+vec2(0,e)).x-s.x)/e;vec2 u=p*46.+k.y*9.;float f1=rn(u),f2=rn(u*2.9+30.),fine=clamp(.03/px,0.,1.);
 g+=vec2(rn(u*2.9+vec2(30.7,30.))-f2,rn(u*2.9+vec2(30.,30.7))-f2)*.7*fine;vec3 n=normalize(vec3(-g*.75,1.));
 float ty=fract(k.y*1.37);vec3 skin=ty<.4?vec3(.72,.29,.09):ty<.75?vec3(.62,.36,.13):vec3(.58,.16,.09),pale=ty<.4?vec3(.88,.62,.30):ty<.75?vec3(.80,.66,.36):vec3(.84,.50,.30);
 vec3 c=skin*(.62+.5*f1+.25*f2);c=mix(c,skin*.62,(1.-s.z)*(1.-s.w)*.4);c=mix(c,mix(skin,pale,.55),s.z*.5);c=mix(c,pale,s.w*.8);c=mix(c,pale*.85,smoothstep(.05,.015,s.y)*.55);   // pale row of plates along the edge
 if(k.z>0.)c=mix(c,pale_sand(),smoothstep(.30,.75,rn(p*70.+3.)+.35*smoothstep(.25,.75,length(p))-.45*s.x*3.)*.55);   // a thin layer of grains
 vec3 l=fishLight(c,n,.06).rgb*mix(.62,1.,smoothstep(.0,.10,s.y));o=vec4(l*al,al)*col.a;tall=vec4(mix(hi.x,hi.y,min(s.x*3.4,1.))/110.,0,0,1)*o.a;}
// Spotted eagle ray, seen from above, made after photos of wild animals. p.x points forward; each wing is 1 long. The body is a diamond with its tips near the front; the head is short and wide with a small pale snout.
const float WHIP=2.80;   // length of the tail
float smax_(float a,float b,float k){return .5*(a+b+sqrt((a-b)*(a-b)+k));}
vec2 eagleEdge(float a){float b=a*a;return vec2(.36-.31*b-.06*b*b*b,-.53+.515*smoothstep(.08,1.,a));}   // front and rear edge of the wing
float eagleLift(float a,float ph){return sin(ph-a*1.35)*a*(.35+.65*a);}   // how high the wing is at the distance a: the tip follows later than the root
float eagleHead(vec2 p){float t=clamp((p.x-.38)/.150,0.,1.);return smax_(.150-length((p-vec2(.375,0.))*vec2(1.10,1.)),.074-.016*t-length(vec2(p.x-.38-t*.150,p.y*(1.-.12*t))),.0006)-.004;}
float eagleWing(vec2 p){float a=min(abs(p.y),1.);vec2 e=eagleEdge(a);return min(min((e.x-p.x)*.85,(p.x-e.y)*.72),(1.-abs(p.y))*.9);}
float eagleBody(float w,float h){return smax_(w,h,.0030)-.012;}   // wings and head as one soft form
float eagleH(vec2 p,float ph){float a=min(abs(p.y),1.),k=eagleHead(p),b=eagleBody(eagleWing(p),k),h=.05*sqrt(clamp(b/.12,0.,1.))*(1.-.6*a);
 h+=.135*exp(-p.y*p.y/.030)*smoothstep(-.62,-.05,p.x)*smoothstep(.56,.16,p.x)+.012*exp(-p.y*p.y/.0012)*smoothstep(-.55,-.3,p.x)*smoothstep(.30,.1,p.x);
 h+=.055*smoothstep(-.03,.10,k)*smoothstep(.16,.34,p.x);
 h+=.030*smoothstep(.055,.015,length(vec2(p.x-.430,(abs(p.y)-.120)*1.2)));
 return h+.40*eagleLift(a,ph);}
void eagleray(){bool dark=col.r<0.;vec2 p=q*2.;p.x-=1.35;float ph=k.y,a0=min(abs(p.y),1.1),li=eagleLift(a0,ph);
 p.y*=1.+.14*a0*li*li-.08-.11*li;p.x+=(.05+.085*cos(ph-a0*1.35))*a0*a0;   // a wing that goes up or down looks shorter, and its tip swings forward and back
 float px=fwidth(p.x)+fwidth(p.y),soft=dark?.04+hi.w:px*.9,wing=eagleWing(p),head=eagleHead(p),body=eagleBody(wing,head),disc=smoothstep(-soft*.6,soft*.6,body);
 float back=clamp((-.55-p.x)/WHIP,0.,1.),sway=(.13*sin(ph*.5-back*4.2)+.03*sin(ph-back*7.))*back,tw=mix(.019,.0045,sqrt(back))+.010*smoothstep(.05,.0,abs(p.x+.66)),ty=abs(p.y-sway),tail=smoothstep(tw+soft*.6,tw-soft*.6,ty)*step(p.x,-.50)*smoothstep(1.,.985,back)*min(1.,tw*2./px+.25);
 vec2 pv=vec2(p.x+.565,abs(p.y)-.088);pv=vec2(pv.x*.97+pv.y*.24,pv.y*.97-pv.x*.24)/vec2(.120,.072);vec2 p4=pv*pv;float pl=sqrt(sqrt(dot(p4,p4))),pel=smoothstep(1.+soft*8.,1.-soft*8.,pl);   // rear fins: blunt
 float al=max(max(disc,tail),pel);if(al<.004)discard;
 if(dark){al*=.85;o=vec4(vec3(.05,.085,.13)*al*col.a,al*col.a);return;}
 float d=max(px*.8,.006),h=eagleH(p,ph);vec2 g=vec2(eagleH(p+vec2(d,0),ph)-h,eagleH(p+vec2(0,d),ph)-h)/d;g=clamp(g,-1.2,1.2);
 vec2 t2=p*46.;float f1=rn(t2+9.),f2=rn(t2*2.7+40.),f3=rn(t2*.22+77.),fine=clamp(.02/px,0.,1.);
 g+=vec2(rn(t2+vec2(9.7,9.))-f1,rn(t2+vec2(9.,9.7))-f1)*.22*fine;
 bool whip=disc<.5&&tail>=pel,fin=disc<.5&&!whip;if(whip)g=vec2(0,(p.y-sway)/tw*.9);if(fin)g=vec2(.10,pv.y*.35*sign(p.y));
 vec3 n=normalize(vec3(-g*1.7,1.));
 vec3 c=mix(vec3(.056,.070,.098),vec3(.125,.150,.192),clamp(f3*.8+f1*.3-.05,0.,1.))*(.88+.24*f2);
 float snout=smoothstep(.47,.54,p.x);c=mix(c,vec3(.33,.36,.39),snout*.80);
 if(!whip){
  // white spots in rows that are not exact: small at the front, larger at the rear and on the rear fins. The largest are rings
  float rear=smoothstep(.25,-.45,p.x);vec2 w=mat2(.883,.469,-.469,.883)*p*17.;w.x+=.5*mod(floor(w.y),2.);w+=(vec2(rn(p*9.+3.),rn(p*9.+51.))-.5)*.40;vec2 i=floor(w);float m=0.,e=max(px*11.,.05);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c_=i+vec2(x,y);float odd=.5*(mod(c_.y,2.)-mod(i.y,2.));vec2 r=vec2(fract(sin(dot(c_,vec2(127.1,311.7)))*4375.85),fract(sin(dot(c_,vec2(269.5,183.3)))*4375.85));float z=fract(r.x*7.3+r.y*3.1);if(z<.05)continue;
   vec2 v=w-c_-.5-(r-.5)*.40;v.x-=odd;v.x*=mix(.80,1.10,r.y);float big=mix(.150,.225,fract(z*5.7))*mix(.85,1.30,rear),l=length(v)+(f1-.5)*.05,s=smoothstep(big+e,big-e,l);
   if(z>.62)s*=1.-.65*rear*smoothstep(big*.50+e,big*.50-e,l);m=max(m,s*mix(.78,1.,r.x));}
  m*=(fin?smoothstep(1.,.86,pl):smoothstep(.006,.028,body))*(1.-snout);c=mix(c,vec3(.82,.86,.85),m*.90);
  if(!fin){c=mix(c,vec3(.40,.44,.47),smoothstep(.012,.0,body)*.40);     // a thin pale edge
   float ay=abs(p.y);c*=mix(.25,1.,smoothstep(.010,.026,length(vec2(p.x-.345,(ay-.122)*1.4))));      // breathing holes
   float ey=length(vec2(p.x-.435,(ay-.126)*1.4));c=mix(vec3(.34,.36,.36),c,smoothstep(.019,.025,ey));c=mix(vec3(.01),c,smoothstep(.011,.016,ey));}
  else c*=.80+.20*disc;}
 else c*=.75;
 vec3 l=fishLight(c,n,.16).rgb;o=vec4(l*al,al)*col.a;tall=vec4(max(0.,hi.y+h*42.)/110.,0,0,1)*o.a;}
// Spiny lobsters, seen from above, made after photos of wild animals. p.x points forward, the body is 1 long (tail fan -.6, head .4), the antennae reach far in front.
// k.y: time of its movements, k.z: below 1 the Caribbean spiny lobster, from 1 the spotted one (the rest is its own colour), hi.w: how much it is afraid (the antennae lie together), col.g: 0 in a hole, 1 in full light
// Each joint has a height above the sand. lobV: how far a point moves on the screen for its height (you look at it from the side; col.r and col.b, 1: from straight above), lobU: how far its shadow falls
vec3 limb(vec2 p,vec2 a,vec2 b,float ra,float rb){vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);vec2 r=p-a-d*t;float w=mix(ra,rb,t);return vec3(w-length(r),t,(r.x*d.y-r.y*d.x)/(length(d)*w));}
vec2 rnd2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
// Round dots with their own place and size, never in rows. many: how many of the places have one
float dots(vec2 p,float many,float soft){p+=.55*vec2(rn(p*.9+3.)-.5,rn(p*.9+31.)-.5);vec2 i=floor(p),f=p-i;float o=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),h=rnd2(i+g),e=rnd2(i+g+77.);float r=mix(.17,.40,e.x)*step(e.y,many);vec2 d=f-g-h;d.x*=.88+.24*h.y;o=max(o,smoothstep(r+soft,r-soft,length(d))*step(.01,r));}return o;}
vec2 lobV,lobU;vec3 lobC,lobN;float lobA,lobH,lobS,lobG;   // the picture so far: colour, slope, how much, height, the nearest edge, width of one pixel, shadow on the sand
vec2 up_(vec2 a,float h){return a+lobV*h;}
void dark_(vec2 p,vec2 a,float ha,vec2 b,float hb,float ra,float rb){vec3 l=limb(p,a+lobU*ha,b+lobU*hb,ra,rb);float s=.006+.16*mix(ha,hb,l.y);lobG=max(lobG,smoothstep(-s,s,l.x)*(1.-1.1*mix(ha,hb,l.y)));}
float wide_(float x){float t=clamp((x+.01)/.42,0.,1.);return x<0.?.109+.112*x:.104+.030*sin(3.14159*min(1.,t*1.12+.06))-.052*t*t*t-.012*t;}
float back_(vec2 p){float z=clamp(abs(p.y)/wide_(p.x),0.,1.);return mix(.018,.060,smoothstep(-.42,-.10,p.x))+(p.x<0.?.075:.105)*sqrt(1.-z*z);}      // height of its back
// One more part on top. It is dark at its own edge, and it throws a soft shadow on what is below it
void lay_(vec3 c,vec2 g,float in_,float h){float a=smoothstep(-lobS*.5,lobS*.5,in_);lobC*=1.-.62*smoothstep(-.030,.002,in_)*(1.-a);lobC=mix(lobC,c*mix(.55,1.,smoothstep(0.,.010+lobS,in_)),a);lobN=mix(lobN,normalize(vec3(-g,1.)),a);lobH=mix(lobH,h,a);lobA=max(lobA,a);}
// a round limb: the slope over its width
vec2 round_(float z,vec2 d){z=clamp(z,-.96,.96);return vec2(d.y,-d.x)/length(d)*z/sqrt(1.-z*z)*.95;}
vec2 mir(vec2 g,float s){return vec2(g.x,g.y*s);}
void lobster(){if(col.r<0.)discard;vec2 p=q*1.25;p.x+=.50;float ph=k.y,own=fract(k.z),px=fwidth(p.x)+fwidth(p.y);bool spot=k.z>=1.;vec2 P=p+own*vec2(37.,91.),O=own*vec2(53.,17.);
 lobV=clamp(col.rb-1.,-.95,.95);lobU=-sunIn.xy/max(sunIn.z,.45);lobG=0.;
 lobC=vec3(0);lobN=vec3(0,0,1);lobA=0.;lobH=0.;lobS=px*.9;float fine=clamp(.012/px,0.,1.),soft=.07+px*14.,n1=rn(P*70.),n2=rn(P*170.),n3=rn(P*13.),n4=rn(P*32.),fear=hi.w,mott=n3*.5+n4*.3+n1*.2;
 vec3 dark=spot?vec3(.095,.058,.050):mix(vec3(.210,.062,.050),vec3(.200,.110,.050),own),red=spot?mix(dark,vec3(.290,.155,.090),mott):mix(dark,mix(vec3(.620,.215,.105),vec3(.500,.300,.130),own),smoothstep(.18,.80,mott)),pale=spot?vec3(.92,.91,.84):vec3(.88,.70,.46),orange=vec3(.86,.43,.12),plum=vec3(.27,.17,.40);
 // the legs: five on each side. A strong part goes up to the knee, a thin part goes down, and a dark foot stands on the sand. Now and then one foot goes up and down again
 if(p.x>-.55&&p.x<1.&&abs(p.y)<.66)for(int n=0;n<10;n++){float sd=n<5?-1.:1.,f=float(n<5?n:n-5);if(sd*p.y<-.16)continue;float step_=max(0.,sin(ph*.62+f*2.3+sd*1.3)-.72)*(.40+fear),w=mix(1.02,-.86,f/4.)+.07*sin(ph*.55+f*2.1+sd*1.7)*(1.-.5*fear)+.05*sin(f*5.+sd*2.+own*20.)+step_*.8,s=1.02-.055*f+.05*sin(f*3.7+sd+own*9.),w2=w+.34*(w>0.?1.:-.8)+.10*sin(ph*.4+f*1.3+sd),w3=w2+(w>0.?.42:-.36);
  vec2 a=vec2(.300-.060*f,.065),b=a+vec2(sin(w),cos(w))*.165*s,c1=b+vec2(sin(w2),cos(w2))*.150*s,e=c1+vec2(sin(w3),cos(w3))*.070*s;a.y*=sd;b.y*=sd;c1.y*=sd;e.y*=sd;float hb=.185-.012*f,hc=.055+step_*.5,he=step_*.45;
  dark_(p,a,.05,b,hb,.017,.011);dark_(p,b,hb,c1,hc,.011,.006);dark_(p,c1,hc,e,he,.006,.002);
  for(int j=2;j>=0;j--){float hA=j==0?.055:j==1?hb:hc,hB=j==0?hb:j==1?hc:he;vec2 A=up_(j==0?a:j==1?b:c1,hA),B=up_(j==0?b:j==1?c1:e,hB);vec3 l=j==0?limb(p,A,B,.0215,.0150):j==1?limb(p,A,B,.0155,.0078):limb(p,A,B,.0085,.0020);if(l.x<-.05)continue;l.x+=j==0?.0035*smoothstep(.80,1.,l.y):0.;float u=float(j)+l.y,h=mix(hA,hB,l.y);vec3 c;
   if(spot){float d=dots(vec2(u*4.6+f*7.3,l.z*.75+sd*5.+f*3.),.92,soft*1.6);c=mix(vec3(.10,.06,.05),pale,d);c=mix(c,orange*(.8+.3*n1),smoothstep(1.45,2.05,u));}
   else{float str=smoothstep(.30,.55,abs(l.z+.12+.12*sin(u*3.)));c=mix(mix(plum,vec3(.36,.20,.24),own)*(.75+.5*n1),mix(orange,vec3(.84,.60,.26),n4),str);c=mix(c,vec3(.92,.70,.38),smoothstep(.13,.02,abs(u-1.))*.8+smoothstep(.10,.02,abs(u-2.))*.5);c=mix(c,vec3(.30,.13,.06),smoothstep(2.1,2.7,u)*.85);}
   lay_(c*(.62+2.9*h),round_(l.z,B-A)+(vec2(n1,n2)-.5)*.25*fine,l.x,h);}}
 // the shadow of the body, and where the eye meets its round back
 dark_(p,vec2(-.40,0),.04,vec2(.02,0),.09,.075,.105);dark_(p,vec2(.02,0),.09,vec2(.36,0),.11,.112,.066);dark_(p,vec2(-.40,0),.01,vec2(-.50,0),.01,.09,.125);
 vec2 p0=p;p-=lobV*.10;for(int i=0;i<4;i++)p=p0-lobV*back_(p);float sd=p.y<0.?-1.:1.,ay=abs(p.y);vec2 m=vec2(p.x,ay),M=m+O;P=p+own*vec2(37.,91.);n1=rn(P*70.);n2=rn(P*170.);n3=rn(P*13.);n4=rn(P*32.);mott=n3*.5+n4*.3+n1*.2;red=spot?mix(dark,vec3(.290,.155,.090),mott):mix(dark,mix(vec3(.620,.215,.105),vec3(.500,.300,.130),own),smoothstep(.18,.80,mott));
 // the fan at the end of the tail: hard at its root, then thin and soft with ribs, a dark band and a pale rim
 if(p.x<-.33)for(int j=0;j<3;j++){vec2 a=j==0?vec2(-.385,.050):j==1?vec2(-.385,.026):vec2(-.38,0.),b=j==0?vec2(-.490,.128):j==1?vec2(-.535,.066):vec2(-.560,0.);vec3 l=j==0?limb(m,a,b,.026,.050):j==1?limb(m,a,b,.022,.047):limb(m,a,b,.036,.040);vec2 r=m-a;float along=dot(r,normalize(b-a))/length(b-a),ray=.5+.5*sin(atan(r.y*(b.x-a.x)-r.x*(b.y-a.y),dot(r,b-a))*58.),end_=smoothstep(.75,1.05,along);
   vec3 c=mix(red*1.15,mix(orange,vec3(.62,.24,.09),n3)*(.72+.38*ray),smoothstep(.34,.52,along+.08*(n4-.5)));float band=smoothstep(.030,.022,l.x)*end_;c=mix(c,vec3(.045,.035,.050),band*(spot?.75:.95));c=mix(c,spot?vec3(.80,.62,.40):vec3(.95,.76,.32),smoothstep(.0095,.0065,l.x)*end_);c=mix(c,pale,dots(M*58.,.5,soft)*smoothstep(.45,.30,along)*(spot?1.:.6));
   lay_(c,mir(round_(l.z*.55,b-a),sd)+vec2(.25,0)*step(.36,along)*smoothstep(.55,.36,along)+mir(vec2(-r.y,r.x)/(length(r)+.01)*(ray-.5)*.55*fine*smoothstep(.36,.5,along),sd),l.x,.028+.004*float(j));}
 // the points at the sides of the tail, one for each ring
 if(p.x<.02&&p.x>-.44&&ay>.05)for(int i=5;i>=0;i--){float f=float(i),x=-.010-.064*f,w=.106-.0070*f;vec3 l=limb(m,vec2(x-.004,w-.012),vec2(x-.043,w+.014),.024,.0030);if(l.x<-.04)continue;vec3 c=spot?mix(red,pale,dots(M*56.,.7,soft)):mix(orange,vec3(.95,.76,.34),smoothstep(.2,.8,l.y));c=mix(c,vec3(.07,.045,.045),smoothstep(.25,.0,l.y)*(spot?.3:.7));lay_(c,vec2(-.2,.5*sd),l.x,.040);}
 // the tail: six round rings, each one goes below the ring in front of it
 for(int i=5;i>=0;i--){float s=float(i),x0=.012-.064*s,w=.109-.0072*s;if(p.x>x0+.03||p.x<x0-.11)continue;float curve=.030*ay*ay/(w*w),u=(x0-p.x-curve)/.070,z=clamp(ay/w,0.,.985),in_=min(w-ay,min((1.06-u)*.070,x0+.02-p.x));
  vec3 c=red*mix(.55,1.15,smoothstep(-.05,.45,u));float groove=smoothstep(.07,.0,abs(u-.40-.05*(n4-.5)));vec2 g=vec2(-.75*smoothstep(.62,1.04,u)+.9*groove*sign(u-.40)*.6,z/sqrt(1.-z*z)*.72*sd);
  if(spot){c=mix(c,pale,max(dots((P+s*3.1)*42.,.78,soft),dots((P+s*1.7)*84.+9.,.35,soft)*.8)*smoothstep(1.02,.94,u));}
  else{c*=1.-.45*groove;c=mix(c,pale,smoothstep(.10,.04,abs(u-.90+.04*(n4-.5)))*(.45+.5*n1)*.85);c=mix(c,orange*(.7+.5*n1),smoothstep(.55,1.,z)*.55);c=mix(c,pale,dots((P+s*2.3)*76.,.30,soft)*.6);
   float r=length(vec2((u-.60)*.070,ay-(i==1?.060:.064-.004*s))),big=i==1?.0150:i==5?.0100:.0048;c=mix(c,vec3(.07,.03,.035),smoothstep(big+.0065,big+.002,r)*.85);c=mix(c,vec3(.98,.92,.74),smoothstep(big+.0012,big-.0012-px*.3,r));}
  lay_(c,g+(vec2(n2,n1)-.5)*.45*fine,in_,back_(p));}
 // the shell of the back: wide in the middle, narrow at the head, with a deep groove across it, a net of pale lines that is the same on both sides, and rows of thorns that point forward
 if(p.x>-.05&&p.x<.46){float t=clamp((p.x+.01)/.42,0.,1.),w=.104+.030*sin(3.14159*min(1.,t*1.12+.06))-.052*t*t*t-.012*t,z=clamp(ay/w,0.,.985),front=.412-.30*max(0.,ay-.030),in_=min(w-ay,min(p.x+.018-.35*ay*ay,front-p.x)),gro=p.x-.205+1.5*ay*ay-.010*smoothstep(.03,.0,ay);vec2 W=M+.030*vec2(rn(M*17.)-.5,rn(M*17.+40.)-.5);
  vec3 v=plates(W*vec2(14.,17.)),c=red*mix(1.12,.80,smoothstep(.05,.0,ay));vec2 g=vec2(-.45*smoothstep(.80,1.,t),z/sqrt(1.-z*z)*.78*sd);float peb=dots(P*92.,.55,soft),gv=smoothstep(.020,.0,abs(gro)),mid=smoothstep(.95,.45,z);
  if(spot){float worm=smoothstep(.085,.03,abs(rn(W*44.)-.5))*smoothstep(.25,.6,n3+.25*mid);c=mix(c,vec3(.80,.78,.70),worm*.70*mid);c=mix(c,pale,max(dots(P*46.,.85,soft)*(1.-.45*mid),peb*.45));c=mix(c,orange*.8,smoothstep(.25,.36,p.x)*.35);}
  else{float web=smoothstep(.115,.03,v.x+.05*(n1-.5))*smoothstep(.25,.55,n4*.6+n3*.5);c=mix(c,vec3(.10,.035,.035),smoothstep(.45,.15,v.z)*.40*mid);c=mix(c,pale,web*mid*.85);c=mix(c,vec3(.74,.36,.16),(1.-mid)*.35);c=mix(c,pale,peb*(.30+.35*(1.-mid)));c=mix(c,pale,smoothstep(.030,.012,abs(gro+.022))*smoothstep(.35,.65,n4)*.6);}
  g+=vec2(rn(P*48.)-rn(P*48.+vec2(.6,0)),rn(P*48.)-rn(P*48.+vec2(0,.6)))*2.2*fine;c*=1.-.60*gv;g.x+=gv*1.3*sign(gro);c=mix(c,pale*.8,smoothstep(.016,.008,in_)*step(p.x,.06)*.45);
  lay_(c,g+(vec2(n2,n1)-.5)*.5*fine,in_,back_(p));}
 p=p0;
 if(p.x>-.10&&p.x<1.9)for(int n=0;n<2;n++){float sd=n==0?-1.:1.;vec2 F=vec2(1.,sd);vec3 l;vec3 c;
  // rows of thorns on its back, they point forward and up
  if(p.x<.60&&abs(p.y)<.30)for(int i=0;i<9;i++){float f=float(i);vec2 a=(i<5?vec2(.318-.062*f-.012*step(1.5,f),.036+.006*sin(f*2.+1.)):vec2(.300-.055*(f-5.),.074+.012*sin(f*1.7)))*F;float h=back_(a);l=limb(p,up_(a,h-.004),up_(a+vec2(.026,-.002*sd)*(1.-.05*f),h+.028),.0085-.0004*f,.0008);if(l.x>-.02)lay_(mix(spot?vec3(.30,.16,.08):red*1.1,spot?pale:vec3(.98,.78,.48),smoothstep(.15,.7,l.y)),round_(l.z,vec2(1,0)),l.x,h+.02);}
  // the two thin pairs in the middle: they go up and feel the water
  float w1=.03*sin(ph*.9+sd),w2=.03*sin(ph*1.3+sd*2.);vec2 e=vec2(.615,.046+w1*.5)*F,x0=vec2(.38,.016)*F,a=vec2(.76,.035+w1)*F,b=vec2(.93,.050+w1*2.)*F;
  dark_(p,x0,.12,e,.20,.007,.005);dark_(p,e,.20,b,.29,.004,.002);
  if(abs(p.y)<.55){l=limb(p,up_(x0,.12),up_(e,.20),.0095,.0055);lay_(mix(red*1.4,pale,smoothstep(.10,.03,abs(l.y-.5))*.6),round_(l.z,e-x0),l.x,.16);l=blade(p,up_(e,.20),up_(a,.26),up_(b,.29),.0042,.0030,.0010);lay_(mix(red*1.3,pale,step(.55,fract(l.y*11.))*.7),vec2(0),l.x,.2);l=blade(p,up_(e,.20),up_(vec2(.74,.090+w2)*F,.24),up_(vec2(.86,.165+w2*2.)*F,.25),.0042,.0030,.0010);lay_(mix(red*1.3,pale,step(.55,fract(l.y*11.))*.7),vec2(0),l.x,.2);}
  // the two strong antennae: a long whip with small thorns, on an arm of three thick parts
  vec2 A=vec2(.555,.172),C=mix(vec2(1.42+.12*sin(ph*.37+sd*1.3),.60+.34*sin(ph*.29+sd*2.)),vec2(1.62,.24+.05*sin(ph*2.+sd)),fear),B=vec2(.84,.22+.10*sin(ph*.27+sd*.7)-.05*fear);A*=F;B*=F;C*=F;float hB=.33+.05*sin(ph*.21+sd),hC=.30+.12*sin(ph*.19+sd*2.);
  {vec2 g=(A+2.*B+C)*.25;float hg=(.17+2.*hB+hC)*.25;dark_(p,A,.17,g,hg,.018,.012);dark_(p,g,hg,C,hC,.012,.003);}
  l=blade(p,up_(A,.17),up_(B,hB),up_(C,hC),max(.0215,min(lobS,.05)*.50),max(.0135,min(lobS,.05)*.42),max(.0016,min(lobS,.05)*.24));float saw=1.-2.*abs(fract(l.y*44.)-.5),ring=smoothstep(.55,.95,sin(l.y*l.y*30.+l.y*9.+own*6.));l.x+=(saw-.4)*.0075*fine*(1.-l.y)*(1.-l.y*.5);c=mix(spot?vec3(.17,.20,.17):vec3(.24,.10,.13),spot?vec3(.52,.60,.50):vec3(.66,.42,.34),ring*.55+.25*(saw-.5)*fine);c=mix(c,spot?vec3(.20,.22,.16):vec3(.36,.13,.10),.60*smoothstep(.010,.030,lobS));lay_(c*mix(.90,1.15,smoothstep(.0,.6,l.y)),round_(l.z,mix(B-A,C-B,l.y))+vec2((saw-.5)*.5*fine,0),l.x,.2);
  if(p.x<.85)for(int j=2;j>=0;j--){vec2 a=(j==0?vec2(.355,.050):j==1?vec2(.425,.098):vec2(.500,.140))*F,b=j==0?vec2(.425,.098)*F:j==1?vec2(.500,.140)*F:A;float ha=j==0?.095:j==1?.135:.165,hb=j==0?.135:j==1?.165:.17;dark_(p,a,ha,b,hb,.034,.030);l=j==0?limb(p,up_(a,ha),up_(b,hb),.0400,.0400):j==1?limb(p,up_(a,ha),up_(b,hb),.0370,.0345):limb(p,up_(a,ha),up_(b,hb),.0310,.0265);if(l.x<-.05)continue;
   float th=max(0.,1.-3.2*abs(fract(l.y*2.4+float(j)*.37)-.5));l.x+=th*.0125*smoothstep(.2,.9,abs(l.z));vec2 G=p+O;float d=dots(G*62.,.75,soft),lace=smoothstep(.16,.03,abs(rn(G*80.)-.5));
   c=spot?mix(red*1.2,pale,d*.95):mix(mix(plum*(.6+.8*n4),red*1.1,smoothstep(.45,.75,n3)),pale,lace*.45+.6*d*step(.5,n4));c=mix(c,orange*1.1,th*smoothstep(.35,.95,abs(l.z))*.9);c=mix(c,pale,smoothstep(.12,.0,l.y)*float(j>0)*.55);
   lay_(c,round_(l.z*.93,b-a)+(vec2(n1,n2)-.5)*.8*fine,l.x,mix(ha,hb,l.y));}
  // the eyes on their stalks, and the two horns that curve up and forward over them
  if(p.x>.18&&p.x<.75){vec2 a=vec2(.392,.066)*F,s0=vec2(.368,.050)*F,E=up_(a,.165),b=p-E;l=limb(p,up_(s0,.12),E,.0150,.0150);lay_(mix(orange,pale,.4),round_(l.z,a-s0),l.x,.15);float r=length(b)/.0215,z=min(r,.97);lay_(mix(vec3(.020,.016,.022),vec3(.34,.22,.13),smoothstep(.55,.95,r)*.5)+vec3(.95)*smoothstep(.22,.08,length(b/.0215-sunIn.xy*.5)),b/.0215/sqrt(1.-z*z)*.8,(1.-r)*.0215,.17);
   l=blade(p,up_(vec2(.345,.036)*F,.13),up_(vec2(.415,.024)*F,.18),up_(vec2(.478,.052)*F,.235),.0175,.0125,.0010);c=mix(red*1.2,vec3(.98,.84,.60),smoothstep(.40,.52,l.y));c=mix(c,dark,smoothstep(.09,.04,abs(l.y-.36))*.8+smoothstep(.07,.03,abs(l.y-.72))*.75);lay_(c,round_(l.z,vec2(1,.12*sd)),l.x,.2);}}
 float shade_=.74*lobG*(1.-lobA)*smoothstep(1.,.9,max(abs(q.x),abs(q.y)));if(lobA+shade_<.004)discard;
 vec3 l=fishLight(lobC,lobN,.10).rgb*mix(mix(.50,1.85,smoothstep(-.05,.36,p.x)),1.,col.g);o=vec4(l*lobA+vec3(.02,.05,.08)*shade_,lobA+shade_)*col.a;tall=vec4((hi.y+lobH*30.)/110.,0,0,1)*o.a;}
void draw_(){int kind=int(k.x+.5);float r=length(q);tall=vec4(0);
 if(kind==11){lobster();return;}
 if(kind==10){eagleray();return;}
 if(kind==4){stingray();return;}
 if(kind==7){seastar();return;}
 if(kind==8){turtle();return;}
 if(kind==9){fish();return;}
 if(kind==5){float al=smoothstep(1.,k.y,r)*col.a;o=vec4(col.rgb*al,al);return;}
 if(kind==6){ // An air bubble, seen from above. The light really bends in it: the middle shows a small, wide picture of the bottom; from 3/4 of its radius outwards the edge is a mirror.
  // Small ones are round and smooth. Large ones (k.z) are wide, soft caps with an uneven edge, and the water shakes them. k.y: its own number
  if(k.z>.9){ // A breath, like in photos from above: 2 to 4 soft caps that press together. Each has a wide, smooth, dark rim, where it mirrors the water, and a middle that is wrinkled like foil. Behind them hangs a skirt of fine foam.
   // col.r: its age, 0 to 1. By its number, a clump joins (caps come together and become one), breaks up (caps pull apart), or does the one and then the other.
   vec2 q=q*1.4;float age=col.r,type=fract(k.y*.73),t1=time*1.3,aa=fwidth(q.x)*1.2;vec2 sd=normalize(sunIn.xy),up_=normalize(vec2(cos(k.y*5.),sin(k.y*5.)));vec2 w=q+(vec2(rn(q*2.1+k.y*9.+time*5.2),rn(q*2.1+k.y*9.+vec2(40.,-time*5.8)))-.5)*.08;
   float d1=9.,d2=9.;vec2 lq=vec2(0);float R1=1.,ap1=1.,ap2=1.;for(int i=0;i<4;i++){float f=float(i),a=k.y*2.3+f*1.9+.25*sin(t1*2.+f*2.)+(age-.3)*(1.1+.5*f)*sign(type-.45),on=i<2?1.:step(.35+.3*(f-2.),fract(k.y*3.7+f*.31));if(on<.5)continue;
     float when=.16*f,join=smoothstep(.02+when,.34+when,age),part=smoothstep(.22+when*.7,.95,age),go=type<.38?mix(1.45,.12,join):type<.72?mix(.80,2.0-.1*f,part):mix(1.35,.62,join)+1.25*smoothstep(.55,1.,age);
     float dc=i==0?0.:(.36+.04*f)*go*(1.+.10*sin(t1*2.7+f*3.+k.y)),ap=i==0?1.:smoothstep(.07,.24,dc);if(ap<.05)continue;
     float R_=(i==0?.42:.36-.05*f)*(1.+.07*sin(t1*4.1+f*2.4+k.y))*(.25+.75*ap);vec2 c=vec2(cos(a),sin(a))*dc-(i==0?up_*.02:vec2(0));if(i==0)R_*=1.+.14*smoothstep(.25,.75,age)*step(type,.38);
     vec2 v=(w-c)/R_;float sq=1.+.035*sin(time*21.+f*2.1+k.y*3.)+.015*sin(time*33.-f*1.7+k.y),va=atan(v.y,v.x);v*=vec2(sq,1./sq);float dd=length(v)*(1.+.018*sin(va*3.+time*24.+f)+.012*sin(va*4.-time*29.+k.y));if(dd<d1){d2=d1;ap2=ap1;d1=dd;lq=v;R1=R_;ap1=ap;}else if(dd<d2){d2=dd;ap2=ap;}}
   float in_=1.-smoothstep(1.-aa/R1,1.+aa/R1,d1),seam=d2-d1,fin=.03/(.03+aa);/* fin: a line that is thinner than a pixel must be weaker, not wider */vec2 n=lq/max(d1,.001);
   // the rim: wider on one side, because the caps lean
   float win=length(lq+up_*.13)/(.86+.08*(rn(lq*1.7+k.y*7.+t1*.3)-.5)),edge_=aa/R1*1.6,rim=smoothstep(1.-edge_,1.+edge_,win)*in_,band=clamp((d1-.62)/.38,0.,1.);
   float light=0.,dark=0.,sunny=dot(n,sd);
   dark+=rim*(.46-.16*band)*(.85-.25*sunny);light+=rim*smoothstep(.18,.0,abs(band-.62))*(.10+.13*max(sunny,0.));                       // smooth mirror with one soft light band
   light+=in_*smoothstep(1.-3.2*aa/R1,1.-.6*aa/R1,d1)*(.22+.60*max(sunny,0.))*fin*1.2;   // thin bright outside line
   // shimmer: the skin of the bubble trembles, so soft reflections of the sun run over it and flash
   vec2 tr=vec2(sin(lq.y*9.5+time*26.+k.y)+.7*sin(lq.x*13.-lq.y*6.-time*34.),sin(lq.x*8.7-time*29.+k.y*2.)+.7*sin(lq.y*14.+lq.x*5.+time*38.));
   float mid_=in_*(1.-rim);vec3 hv=normalize(sunIn+vec3(0,0,1)),m1=normalize(vec3(lq*.80+tr*.22,.75)),m2=normalize(vec3(-lq*.70+tr.yx*.25,.80));
   float s1=max(dot(m1,hv),0.),s2=max(dot(m2,hv),0.),fl=.60+.40*sin(time*36.+k.y*7.+lq.x*7.);
   // flat like a drop of mercury: bright and dark patches of the sky and the water, with soft folds that run over it
   float nz=sqrt(1.-.92*min(d1*d1,1.));vec2 fo=lq*vec2(2.3,2.8)/(.30+.70*nz)+tr*.20*nz+k.y*5.;float e1=rn(fo+vec2(t1*6.5,-t1*4.8)),e2=rn(fo*2.1+vec2(e1*1.6,-t1*9.)),sil=smoothstep(.30,.72,e1*.62+e2*.38+.10*dot(lq,sd));
   light+=mid_*(sil*.62+.07+smoothstep(.60,.80,e2)*sil*.30*fl+pow(s2,160.)*.35*(1.4-fl));dark+=mid_*(.62-.20*sil);   /* the sky and the surface above, not a shadow */

   light+=in_*smoothstep(2.2*edge_,0.,abs(win-1.))*fin*1.2*(.10+.38*smoothstep(.35,.8,rn(n*2.+k.y+t1*.4)));                                        // bright line where the mirror stops
   // where two caps touch: two or three bright lines beside each other, with a dark line between them
   if(d2<1.6){float j=seam*R1,l1=exp(-pow(j/(.020+aa),2.)),l2=exp(-pow((j-.075)/(.012+aa*.8),2.)),l3=exp(-pow((j-.12)/(.010+aa*.7),2.)),kk=in_*smoothstep(1.35,1.02,d2)*min(ap1,ap2);light+=kk*(l1*.62+l2*.36+l3*.20)*fin;dark+=kk*exp(-pow((j-.045)/(.016+aa*.6),2.))*.25;}
   // foam
   float back=dot(normalize(q+1e-4),-up_),out_=d1-1.,zone=(1.-in_*.75)*smoothstep(.95,.05,out_)*smoothstep(-.75,.45,back)*smoothstep(1.,.86,r);
   zone*=.35+1.3*smoothstep(.25,.75,rn(q*3.1+k.y*5.+vec2(t1*.4,0.)));   // foam collects in groups
   vec2 bend=(vec2(rn(q*2.2+k.y*3.),rn(q*2.2+vec2(60.,k.y)))-.5)*.9+(vec2(rn(q*5.3+20.),rn(q*5.3+vec2(9.,77.)))-.5)*.35;
   for(int i=0;i<5;i++){float f=float(i),N=7.5*pow(1.43,f),an=f*2.4+k.y,ca=cos(an),sa=sin(an);vec2 g=mat2(ca,sa,-sa,ca)*(q+bend*(.6+.2*f))*N+f*17.3+k.y*13.+vec2(sin(t1*1.7+f),cos(t1*1.3+f*2.))*.35,id=floor(g),z=fract(g)-.5;   // 5 sizes, each turned and bent in its own way, so no rows show
     float a=rn(id*3.3+.5),b=rn(id*3.3+vec2(71.5,20.5)),c=rn(id*3.3+vec2(9.5,133.5)),rr=.10+.24*c*c;vec2 at=(fract(vec2(a,b)*7.31)-.5)*(1.-2.*rr);float dd=length(z-at)/rr,A=aa*N/rr;
     float on=step(fract(c*5.7+a*3.1),zone*(.34+.05*f)),bd=(1.-smoothstep(1.-A,1.+A,dd))*on/(1.+.5*A);dark+=bd*smoothstep(.45,.9,dd)*.20;light+=bd*(smoothstep(.62,.98,dd)*.34+smoothstep(.45,.05,length((z-at)/rr-sd*.42))*.85+.05);}
   light=min(light,1.);dark=min(dark,.75);float al=clamp(light+dark*(1.-light),0.,1.);light+=in_*exp(-dot(lq-sd*.40,lq-sd*.40)*17.)*.75;light=min(light*mix(1.,clamp(.72+.52*dot(lq,sd)+.22*nz,.4,1.2),in_),1.);al=clamp(light+dark*(1.-light),0.,1.);float sky_=mid_*(.80+.12*dot(lq,sd));   /* a dome: one bright spot to the sun, the other side falls away from the light */
vec3 sky=mix(vec3(.16,.40,.47),vec3(.60,.86,.93)*clamp(.80+.26*nz+.34*dot(lq,sd),.45,1.12),clamp(sky_+rim*.45,0.,1.));o=vec4(vec3(.97,1.,1.)*light+sky*dark*(1.-light),al)*col.a;return;}
  float th=atan(q.y,q.x),big=clamp(k.z*1.25,0.,1.),R1=.86*(1.+k.z*(.07*sin(th*2.+k.y+time*20.)+.03*sin(th*3.-k.y*2.+time*26.)+.0*sin(th*5.+k.y*4.-time*31.))),x=r/R1,aa=fwidth(x);if(x>1.+aa)discard;
  vec2 u=q/R1,dir=u/max(x,.001),rp=u*2.3+k.y*3.7;float t1=time*3.2;
  vec2 rip=vec2(rn(rp+vec2(t1,0.))-.5,rn(rp+vec2(31.,-t1))-.5)*big*.62+vec2(rn(rp*2.3+vec2(0.,t1*1.6))-.5,rn(rp*2.3+vec2(-t1*1.4,17.))-.5)*big*.26;
  vec2 m=dir*x*(1.-(.42+big*.22)*(1.-x*x*x))+rip*(1.-x*x*x*x);float sn=clamp(length(m),.0001,.9995),nz=sqrt(1.-sn*sn);vec2 md=m/sn;
  // The middle is clear: you see the bottom through it. Near the edge the light turns away, so there is a thin dark ring, and outside it a bright line where the edge is a mirror.
  vec2 sd=normalize(sunIn.xy);float small=smoothstep(.03,.22,aa),face=dot(md,sd),ring=smoothstep(.60,.86,sn)*(1.-smoothstep(.90,.99,sn)),line=smoothstep(.90,.965,sn)*(1.-.5*smoothstep(.985,1.,sn));
  vec3 h=normalize(sunIn+vec3(0,0,1));float g1=pow(max(dot(vec3(m,nz),h),0.),mix(520.,60.,small)),g3=pow(max(dot(vec3(m,nz),h),0.),30.);
  // the sun shines through and collects in a bright curve on the far side
  float cres=smoothstep(.55,.80,sn)*(1.-smoothstep(.84,.93,sn))*smoothstep(.30,.95,-face)*(.75+.5*rn(vec2(th*4.+k.y,t1*1.4)));
  float fl=.58+.42*sin(time*28.+k.y*9.);vec2 tr=vec2(sin(u.y*8.+time*28.+k.y),sin(u.x*8.6-time*33.+k.y))*.16*(.35+big);float g4=pow(max(dot(normalize(vec3(m*.8+tr,nz)),h),0.),mix(150.,40.,small));   // a reflection that dances
  float light=g1*(.7+.9*fl)+g4*1.0*fl+cres*.16+line*(.34+.62*max(face,0.)),dark=ring*(.34-.12*max(-face,0.))*(1.-.6*small);
  float e1=rn(u*2.6/(.30+.70*nz)+tr*2.*nz+k.y*5.+vec2(t1*3.4,-t1*2.6)),sil=smoothstep(.30,.68,e1+.10*dot(u,sd)),flat_=1.-smoothstep(.72,.90,sn);light+=flat_*(sil*.52*clamp(.72+.55*dot(u,sd)+.2*nz,.3,1.2)+.06)+exp(-dot(u-sd*.38,u-sd*.38)*15.)*.55;dark+=flat_*(.56-.20*sil)*(1.-.4*small);   // the same silver skin
  float cover=1.-smoothstep(1.-aa,1.+aa*.2,x);light=min(light,1.);float al=clamp(light+dark*(1.-light),0.,1.);
  o=vec4(vec3(.97,1.,1.)*light+mix(vec3(.16,.38,.45),vec3(.60,.86,.93)*clamp(.78+.26*nz+.34*dot(u,sd),.45,1.12),flat_)*dark*(1.-light),al)*cover*col.a;return;}

 vec2 w=q;
 if(kind==2){float f=smoothstep(.5,-1.,q.x);w.y+=sin(q.x*3.4+k.y)*(.03+.15*f*f)*(1.-2.*k.z);}
 if(kind==3){w+=vec2(sin(time*.9+k.y+q.y*2.),cos(time*.7+k.y*1.3+q.x*2.))*.05*r;}
 if(kind==4){float z=1.+.09*sin(k.y-abs(q.y)*2.2)*abs(q.y);w.y*=z;w.x+=.10*sin(k.y-1.-abs(q.y)*2.)*q.y*q.y;w.y+=step(q.x,-.4)*sin(q.x*5.+k.y*.6)*.03;}
 if(abs(w.x)>1.||abs(w.y)>1.)discard;
 vec2 uv=mix(box.xy,box.zw,w*.5+.5);
 float bias=col.r<0.?-col.r:-.5;
 vec4 s=k.z<.5?texture(A,uv,bias):texture(B,uv,bias);
 float dust=abs(col.b);
 if(kind==1){{float g=1.-s.a;s.rgb*=1.+1.15*g;s.rgb=max(s.rgb+(s.rgb-dot(s.rgb,vec3(.33)))*g*.7,0.);} // sunlight goes through thin shells
  // sand covers the find; k.y = how far it is out of the sand
  vec2 sun=vec2(-.62,-.78),sh=vec2(dust*917.,dust*533.),px=(box.zw-box.xy)*.5;
  float n=vn(q*2.1+sh,64.,5u)*.72+vn(q*5.+sh.yx,64.,6u)*.28,g=vn(q*46.+sh,512.,8u);
  float an=box.x*91.+box.y*57.;vec2 dir=vec2(cos(an),sin(an));
  // Sand lies over one side with a ragged edge. A find that is uncovered still keeps some of it (more dust, more sand).
  float hide=mix(mix(.26,.62,fract(dust*37.)),mix(.07,.29,dust),k.y);
  float bury=dot(q,dir)*.5+.5+(n-.5)*.42-hide,vis=smoothstep(-.05,.07,bury+(g-.5)*.07);
  if(col.r>=0.){
   // loose sand, and a thin soft line of sand along parts of the edge
   float in0=textureLod(B,uv,3.4).a,drift=vn(q*2.6+sh,64.,9u)*.75+vn(q*7.+sh.yx,64.,10u)*.25,edge=mix(.95,.72,dust);
   float lap=(mix(.40,.66,vn(q*2.3+sh.yx,64.,12u))+(g-.5)*.16)*col.g;   // col.g: less than 1 for thin branches and fans, or the sand would hide all of them
   float sand=max(max(smoothstep(edge,edge+.25,drift+(g-.5)*.22)*.75,1.-smoothstep(lap-.09,lap+.05,in0)),step(mix(.99,.93,dust),g)*.45);
   // soft shadow only next to the sand that covers it, stronger when that sand is on the sunny side
   s.rgb*=mix(vec3(1),vec3(.66,.65,.67),(1.-smoothstep(.02,.20,bury))*clamp(.62+dot(-dir,sun)*.38,.2,1.)*.62);
   vec3 sc=pale*(.84+.18*g);sc=mix(sc,vec3(.93,.52,.54),step(.93,vn(q*38.+7.,512.,11u))*.8);
   s.rgb=mix(s.rgb,sc*s.a,min(sand,.97));
  }
  if(col.r>=0.)s*=mix(.84,.93,smoothstep(.35,1.,textureLod(B,uv,3.).a));   // very thin: a little of the sand shows through, more at the edge
  if(col.r>=0.)s.rgb=min(s.rgb*mix(1.24,1.,col.g),s.a);   // thin white corals: a little brighter, or they look like the sand
  if(col.r>1.5)s.rgb=min(s.rgb*vec3(1.30,1.20,1.06),s.a);   // broken coral that you can take: clean white, so you see it between the olive stones
  s*=vis;}
 if(col.r<0.)o=vec4((vec3(.05,.085,.13)*s.a+(kind==1?s.rgb*(1.-s.a)*1.3:vec3(0)))*col.a,s.a*col.a);   /* the shadow of a thin shell has some of its colour */ else{o=vec4(s.rgb*(kind==1?vec3(1):col.rgb),s.a)*col.a;
  float z=hi.y+hi.z*(kind==2?max(0.,1.-w.y*w.y*18.):max(0.,1.-dot(w,w)));tall=vec4(z/110.,0,0,1)*s.a*col.a;}}
void main(){draw_();if(hdr>.5&&o.a>.003)o.rgb*=1.+glow_(o.rgb/o.a,hdr-1.);}`;

// Light on the sea floor. A flat sheet of sunlight (a grid) goes through moving waves and is bent; where the sheet folds over itself, the light adds up.
// This is how the light net in real water is made. The picture is one tile that repeats over the sea.
// wave: direction x, y (radians across the tile), phase, strength.
const VS_LIGHT = `#version 300 es
uniform vec4 wave[12];uniform float grid;out vec3 v;
void main(){vec2 p=(vec2(gl_VertexID%int(grid+1.),gl_VertexID/int(grid+1.))/grid-.5)*1.24+.5,D=vec2(0.);float a=1.,b=0.,c=1.;
 for(int i=0;i<12;i++){vec4 w=wave[i];float l=dot(w.xy,w.xy),f=dot(p,w.xy)+w.z,s=w.w*cos(f)/l;D+=w.xy*(w.w/l)*sin(f);a+=s*w.x*w.x;b+=s*w.x*w.y;c+=s*w.y*w.y;}
 v=vec3(a,b,c);gl_Position=vec4((p+D)*2.-1.,0,1);}`;
const FS_LIGHT = `#version 300 es
precision highp float;in vec3 v;out vec4 o;void main(){o=vec4(.2*min(1./(abs(v.x*v.z-v.y*v.y)+.07),9.));}`; // 0.2 = normal sunlight

// Sun rays: columns of light that stand in the water. You look down along them, so they point to the middle of the screen,
// and they pass by when you swim. The view goes through the water from near you (small t) to the sand (t = 1).
// They are soft, so this picture is very small.
const FS_BEAM = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform sampler2D L,R,map;uniform vec2 cam,view,rot,air;uniform float W;uniform vec4 fall;uniform vec3 lean;uniform vec4 shafts[84];uniform vec4 swing[84];uniform int many;uniform float time;   /* shafts: place, width, strength. at: how far you swam across and along the rays. lean: where the rays come from when the sun is low, and how low it is */
// Clouds in the sky: soft shadows that the wind moves over the bottom, in loose groups with clear sky between them. air: your place below the clouds. 0: sun, 1: below a cloud
float puffs(vec2 p){vec2 i=floor(p),f=fract(p);return texture(R,(i+f*f*(3.-2.*f)+.5)/256.).r;}
float sky(vec2 p){vec2 c=(p+air)/1700.;c+=(vec2(puffs(c*5.+7.),puffs(c*5.+50.))-.5)*.153;float n=puffs(c*3.)*.57+puffs(c*7.+20.)*.31+puffs(c*17.+90.)*.12,many=puffs(c+170.);return smoothstep(-.12,.30,n-mix(.66,.46,smoothstep(.2,.8,many)));}   /* whole numbers: all layers repeat after the same distance (M in game.js), so the clouds never jump */
float depthAt(vec2 p){return textureLod(map,p/W,0.).a;}
void main(){vec2 r=vec2(uv.x-.5,.5-uv.y)*view,w=vec2(r.x*rot.x-r.y*rot.y,r.x*rot.y+r.y*rot.x);float L=length(view);vec2 p=(w-lean.xy)/L;float rl=length(p),ray=0.;
 // One model for the whole day. The rays are parallel, and you look down along them. So all of them come together at lean: the place where your own shadow falls.
 // A shaft comes through the surface at its own place in the sea (xy, from you). At the part t of the way to the sand you see it at xy/t from lean: a straight line that is wide near you and thin far away.
 for(int i=0;i<many;i++){vec4 s=shafts[i];vec2 q=p-swing[i].xy;float r=length(s.xy),a=dot(q,s.xy)/r;if(a<r*.9||a>r*4.)continue;float t=r/a,c=(q.x*s.y-q.y*s.x)/a/s.z;if(abs(c)>2.4)continue;
  float body=exp(-c*c*1.4),line=mix(.62+.76*puffs(vec2(c*2.2+swing[i].z*613.+time*.12,time*.10+swing[i].z*260.)),1.,smoothstep(.012,.034,s.z)*.65);   /* wide shafts are smoother */
  ray+=s.w*body*line*smoothstep(.27,.60,t)*smoothstep(1.02,.60,t);}
 // Looking along a ray you see no ray, so it is calm around that point. Toward the sun the water is brighter.
 ray=(1.-exp(-ray))*smoothstep(.03,.20,rl);
 o=vec4(min(ray,1.),sky(w*exp(fall.y*(depthAt(cam+w)-fall.z))),0.,1.);}`;

// Puts gray pictures together as the red, green and blue part of one picture.
// Corals: 3D models. place: x, y (from the middle of the view), height of the ground, size of one cm. spin: cosine, sine, mirror. push: how far the water pushes the top.
const VS_CORAL = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec2 u;layout(location=2)in vec2 t;layout(location=3)in vec3 n;
layout(location=4)in vec4 w0;layout(location=5)in vec4 w1;layout(location=6)in vec4 w2;layout(location=7)in vec4 w3;layout(location=8)in vec4 w4;layout(location=9)in vec4 w5;layout(location=10)in vec4 w6;   /* w0-w6: the numbers of one coral, see fill() in game.js */
uniform vec2 view,rot,sview,scast;uniform float eye,sunview;vec4 place,push;vec3 spin,scale,stand;
flat out float foot;flat out vec4 a_,b_,c_;flat out vec3 d_,e_;out vec3 at,nor;out vec2 uv,pale_;out vec3 world;
vec2 tw(vec2 v){return vec2(v.x*spin.x-v.y*spin.y,v.x*spin.y+v.y*spin.x);}
void main(){place=w0;foot=place.z;push=w1;vec4 r2=w2,r3=w3,r4=w4;spin=r2.xyz;scale=r3.xyz;stand=r4.xyz;b_=vec4(w5.xyz,r2.w);c_=w6;a_=vec4(r4.w,w5.w,c_.w,r3.w);d_=spin;e_=scale;
vec3 c=p*scale.x,m=n;if(stand.x>0.){c.x-=stand.z;c.xz=vec2(c.x*stand.y-c.z*stand.x,c.x*stand.x+c.z*stand.y);c.x+=stand.z*.35;m.xz=vec2(m.x*stand.y-m.z*stand.x,m.x*stand.x+m.z*stand.y);}c.y*=spin.z;uv=u*32.;pale_=t;m.y*=spin.z;nor=vec3(tw(m.xy),m.z/scale.z);
 at=vec3(c.xy,c.z*scale.z);float z=max(c.z,-6.)*scale.z*place.w,k=clamp(c.z/scale.y,0.,1.);vec2 g=place.xy+tw(c.xy)*place.w+push.xy*k*k*(1.+.35*sin(push.z+c.x*.13+c.y*.09))+push.w*k*k*vec2(sin(push.z*1.3+c.y*.2),cos(push.z*1.1+c.x*.2));z+=place.z;
 vec2 s=vec2(g.x*rot.x+g.y*rot.y,g.y*rot.x-g.x*rot.y);world=vec3(s,z);
 if(sunview>.5){vec2 q=(s+scast*z)/sview*2.;gl_Position=vec4(q.x,-q.y,1.-2.*z/150.,1);return;}
 float w=(eye-z)/eye,mm=max(1.-150./eye,.3),B=-2./(1./mm-1.);gl_Position=vec4(s.x/view.x*2.,-s.y/view.y*2.,(1.-B)*w+B,w);}`;
// The noise of a dissolve: soft spots of two sizes, fixed to the sea floor. world: a point of the reef. Both models use the spot of the floor that lies behind the point, so what one of them loses the other one fills, without a gap
const MELT = `uniform float eye;uniform vec2 spot;
float mh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float mv(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mh(i),mh(i+vec2(1,0)),f.x),mix(mh(i+vec2(0,1)),mh(i+vec2(1,1)),f.x),f.y);}
float melt(vec3 w){vec2 g=w.xy*eye/(eye-w.z);g=mod(vec2(g.x*rot.x-g.y*rot.y,g.x*rot.y+g.y*rot.x)+spot,6400.);float n=mv(g/5.2)*.55+mv(g/1.9+40.)*.30+mh(floor(g/.55))*.15;return clamp((n-.5)*1.55+.5,.004,.996);}`;
const FS_CORAL = `#version 300 es
precision highp float;precision highp sampler2DArray;in vec3 at,nor;in vec2 uv,pale_;in vec3 world;layout(location=0)out vec4 o;
uniform sampler2DArray SKIN,BUMP;uniform vec3 toSun;uniform vec2 rot;uniform float sunview;flat in vec4 a_,b_,c_;flat in vec3 d_,e_;vec4 what;vec3 tint,tip,spin,scale;float cm;
${SHADOW}
flat in float foot;
${MELT}
#ifndef NET
#define NET 0
#endif
#ifndef FAR
#define FAR 0
#endif
// A coral that changes to another model: both are drawn for a short time with a program with FADE, each on its own part of the pixels, so together they fill the form. a_.z: 1 = cut out, 10 + v = the same in a change, 20 + v = a solid coral in a change. v: 0 to 1 = the new one grows, 1 to 2 = the old one goes
void fade(){if(sunview>.5||a_.z<=1.5)return;float v=a_.z>15.?a_.z-20.:a_.z-10.,n=melt(world);if(v<=1.?n>=v:n<v-1.)discard;}
// FAR 1: for corals that are small on the screen: one side of the skin, no bumps, one read of the shadow
// Broken old coral has what.w from 1 to 2: its own colour is gone (the tint gives bleached or olive), and sand lies on its top. d: how much sand
vec3 ruin(vec3 c,float d){return vec3(.20+dot(c,vec3(.45,.45,.25))*.62);}
float dust(vec2 q,float d,float up,sampler2DArray S){float k=textureLod(S,vec3(q*.21+.3,15.),1.).g+textureLod(S,vec3(q*.9,15.),1.).r*.5;return smoothstep(.0,.16,k-1.02+d*.46)*smoothstep(.35,.85,up)*.92;}
const vec3 SAND=vec3(.80,.77,.70);
float sun1(vec2 s,float z){vec2 c=suv(s,z,sfix,sview,scast),d=suv(s,z,sfixB,smB.xy,smB.zw),e=vec2(0),e2=e;float ref=1.-(z+1.4)/150.;return SAB((0.,0.));}
// NET 1: only the corals with cut-out parts. The others have no 'discard', so a phone can skip all pixels that another coral hides.
// what: layer, size of the tile in cm, 1 = cut out, old dead parts. The skin comes from three sides, so it does not stretch.
#if FAR
void main(){
#ifdef FADE
 fade();
#endif
if(sunview>.5)return;what=a_;tint=b_.xyz;cm=b_.w;tip=c_.xyz;spin=d_;scale=e_;vec3 n=normalize(nor),q=at*cm/what.y,m=abs(vec3(nor.x*spin.x+nor.y*spin.y,nor.y*spin.x-nor.x*spin.y,nor.z));bool cap=what.x>10.5&&what.x<11.5;vec3 c;
 if(cap){c=texture(SKIN,vec3(uv,11.)).rgb;c=mix(vec3(.30,.29,.17),c,smoothstep(.0,.2,pale_.x));}
 else{float l=max(0.,log2(length(fwidth(q))*.7*512.));c=textureLod(SKIN,vec3(m.z>max(m.x,m.y)*.8?q.xy:m.x>m.y?q.yz:q.xz,what.x),l).rgb;
  if(what.w>=.999)c=ruin(c,0.);else if(what.w>.42){vec2 z=q.xy*what.y/14.;float k=textureLod(SKIN,vec3(z*.16+what.xw,15.),2.).g+textureLod(SKIN,vec3(z*.05+.3,15.),2.).r*.8;k=smoothstep(.0,.10,k-1.02+what.w*.20)*smoothstep(.2,.7,n.z);c=mix(c,textureLod(SKIN,vec3(z,15.),4.).rgb/max(tint,.3)*.8,k);}}
 float patch_=(textureLod(SKIN,vec3(at.xy*cm/110.+tint.xy*7.,15.),4.5).g-.453)*1.6;
 vec3 col=c*tint*clamp(1.+patch_*2.6,.62,1.28)*mix(.80,1.08,clamp(at.z/max(scale.y*scale.z,1.),0.,1.));col=mix(col,tip*(.55+.9*dot(c,vec3(.4,.4,.2))),pale_.x*.85*(cap?0.:1.));if(what.w>=.999)col=mix(col,SAND,dust(q.xy,what.w-1.,n.z,SKIN));float ao=pale_.y,sun=max(dot(n,toSun),0.),sh=sun1(world.xy,world.z)*smoothstep(.02,.28,ao);
 o=vec4(col*(vec3(.72,.76,.80)*(.62+.38*ao)*(.86+.14*n.z)+vec3(1.10,1.04,.95)*sun*sh*1.02+vec3(.16,.14,.11)*(1.-ao)*ao),clamp(world.z/110.,0.,1.));}
#else
void main(){
#if NET || defined(FADE)
 fade();
#endif
 what=a_;if(NET==0||a_.z>15.)what.z=0.;tint=b_.xyz;cm=b_.w;tip=c_.xyz;spin=d_;scale=e_;int L=int(what.x+.5);float edge=1.;float cut=what.z;vec4 c;vec2 b=vec2(0);vec3 N=normalize(nor),n=N;
 const bool some=NET==1;bool net=some&&cut>.5&&(L==12?uv.x>9.:abs(uv.x)+abs(uv.y)>.001),cap=L==11;
#if NET
 if(net&&sunview>.5&&L==12){if(textureLod(SKIN,vec3(uv,what.x),4.5).a<.20)discard;return;}   // the shadow of a sea fan: only its outline, as if it had no holes
 if(net){c=texture(SKIN,vec3(uv,what.x));float cutA=L==12?.42:.5;edge=clamp((c.a-cutA)/max(fwidth(c.a),.02)+.5,0.,1.);if(edge<.02||sunview>.5&&edge<.5)discard;if(sunview>.5)return;b=texture(BUMP,vec3(uv,what.x)).xy*2.-1.;if(!gl_FrontFacing&&false)N=-N;n=normalize(N+vec3(b*.8,0.));}
 else
#endif
 {if(sunview>.5)return;
  vec3 q=at*cm/what.y,mn=nor;mn=vec3(nor.x*spin.x+nor.y*spin.y,nor.y*spin.x-nor.x*spin.y,nor.z);vec3 a=pow(abs(normalize(mn)),vec3(5.));a/=a.x+a.y+a.z;
  float l=cut>.5?8.:what.x;vec3 d=vec3(0);vec3 qx=dFdx(q),qy=dFdy(q);float far_=dot(qx,qx)+dot(qy,qy),lod_=max(0.,.5*log2(far_*.5*262144.)-.35),bump_=1.-smoothstep(.0022,.0050,far_);bool fine=bump_>0.;   /* from far away the small bumps are flat, so do not read them */a=max(a-.20,0.);a/=a.x+a.y+a.z;
  if(cap){c=texture(SKIN,vec3(uv,11.));b=texture(BUMP,vec3(uv,11.)).xy*2.-1.;d=vec3(b*.8,0.);c.rgb=mix(vec3(.30,.29,.17),c.rgb,smoothstep(.0,.2,pale_.x));}
  else{c=vec4(0);
   if(a.x>0.){vec3 t=vec3(q.yz,l);c+=textureLod(SKIN,t,lod_)*a.x;if(fine)d+=vec3(0,textureLod(BUMP,t,lod_).xy*2.-1.)*a.x;}
   if(a.y>0.){vec3 t=vec3(q.xz,l);c+=textureLod(SKIN,t,lod_)*a.y;if(fine){vec2 k=textureLod(BUMP,t,lod_).xy*2.-1.;d+=vec3(k.x,0,k.y)*a.y;}}
   if(a.z>0.){vec3 t=vec3(q.xy,l);c+=textureLod(SKIN,t,lod_)*a.z;if(fine)d+=vec3(textureLod(BUMP,t,lod_).xy*2.-1.,0)*a.z;}}
  n=normalize(N+vec3(d.x*spin.x-d.y*spin.y,d.x*spin.y+d.y*spin.x,d.z)*1.35*(cap?1.:bump_));
  if(what.w>=.999)c.rgb=ruin(c.rgb,0.);else if(what.w>0.){vec2 z=q.xy*what.y/14.;vec4 k=texture(SKIN,vec3(z,15.));float m=texture(SKIN,vec3(z*.16+what.xw,15.)).g+texture(SKIN,vec3(z*.05+.3,15.)).r*.8;m=smoothstep(.0,.10,m-1.02+what.w*.20)*smoothstep(.2,.7,N.z);c.rgb=mix(c.rgb,k.rgb/max(tint,.3)*.8,m);}}   // old dead parts, with short algae
 float bud=0.;if(NET==0&&L<11&&uv.x>2.5&&sunview<.5){   /* small polyps on a sea whip: the nearest of 8 points in space */
  vec3 z=at*1.55,f=floor(z-.5);float w=max(length(dFdx(z)),length(dFdy(z))),near=1.-smoothstep(.35,.75,w),d1=9.;if(near>0.){vec3 o1=vec3(0);for(int i=0;i<8;i++){vec3 e=f+vec3(i&1,(i>>1)&1,i>>2),v=z-e-.2-.6*fract(sin(vec3(dot(e,vec3(12.99,78.23,37.7)),dot(e,vec3(39.35,11.14,83.2)),dot(e,vec3(73.16,52.23,9.15))))*vec3(4375.85,2347.61,3571.3));float d=dot(v,v);if(d<d1){d1=d;o1=v;}}
  float k=1.-smoothstep(.02,.34,d1),rim=1.-abs(N.z);n=normalize(n+vec3(o1.x*spin.x-o1.y*spin.y,o1.x*spin.y+o1.y*spin.x,o1.z)*k*1.7*near);bud=(k-.40)*.8*near+rim*rim*.55;}else bud=.12;}
 vec2 pq=at.xy*cm/110.+tint.xy*7.;float patch_=textureLod(SKIN,vec3(pq,15.),4.5).g+textureLod(SKIN,vec3(pq*.37+.4,15.),4.).g-.906;   // darker and lighter areas on one coral
 vec3 col=c.rgb*tint*clamp(1.+patch_*2.6,.62,1.28)*mix(.80,1.08,clamp(at.z/max(scale.y*scale.z,1.),0.,1.));col=mix(col,tip*(.55+.9*dot(c.rgb,vec3(.4,.4,.2))),pale_.x*.85*(cap?0.:1.));if(what.w>=.999)col=mix(col,SAND,dust(at.xy*cm/what.y,what.w-1.,N.z,SKIN));float ao=pale_.y;
 float sun=max(dot(n,toSun),0.),sh=sunAt(world.xy,world.z)*smoothstep(.02,.28,ao);
 if(net){sun=mix(sun,.75,.45);}   // light goes through a thin net
 vec3 lit=vec3(.72,.76,.80)*(.62+.38*ao)*(.86+.14*n.z)+vec3(1.10,1.04,.95)*sun*sh*1.02+vec3(.16,.14,.11)*(1.-ao)*ao;
 vec3 out_=col*lit*(1.+bud*.95);
 o=vec4(out_,NET==1?edge:clamp(world.z/110.,0.,1.));}   /* a: the height, for the light in the water. A net has its cover there */
#endif
`;

// Flat corals, a test: a small coral that is far away is one square with a picture of its model from above (atlas, two layers: normal and height; colour of the tips, shade, cover), 10 numbers instead of hundreds of triangles
const VS_BAKE = `#version 300 es
layout(location=0)in vec3 p;layout(location=2)in vec2 t;layout(location=3)in vec3 n;uniform vec4 size;out vec3 n_;out vec3 t_;
void main(){n_=n;t_=vec3(t,clamp(p.z*size.x/size.y,0.,1.));gl_Position=vec4(p.xy*size.x/size.z,1.-2.*t_.z*.98-.01,1.);}`;
const FS_BAKE = `#version 300 es
precision highp float;in vec3 n_,t_;layout(location=0)out vec4 o;layout(location=1)out vec4 o1;void main(){o=vec4(normalize(n_)*.5+.5,t_.z);o1=vec4(t_.xy,1.,1.);}`;
const VS_FLAT = `#version 300 es
layout(location=4)in vec4 w0;layout(location=5)in vec4 w1;layout(location=6)in vec4 w2;layout(location=7)in vec4 w3;layout(location=8)in vec4 w4;layout(location=9)in vec4 w5;layout(location=10)in vec4 w6;
uniform vec2 view,rot;uniform float eye;uniform vec4 cell;   /* cell: place in the atlas, how wide, radius of the model */
flat out float foot,size_;flat out vec4 a_,b_,c_;flat out vec3 d_,e_;out vec2 at2,uv2;out vec2 s2;
void main(){vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;uv2=(cell.xy+(q*.5+.5))*cell.z;vec2 c=q*cell.w;c.y*=w2.z;at2=c;foot=w0.z;size_=w0.w;d_=w2.xyz;e_=w3.xyz;b_=vec4(w5.xyz,w2.w);c_=w6;a_=vec4(w4.w,w5.w,c_.w,w3.w);
 vec2 g=w0.xy+vec2(c.x*w2.x-c.y*w2.y,c.x*w2.y+c.y*w2.x)*w0.w+w1.xy*.3;float z=foot+w3.y*w3.z*w0.w*.6;s2=vec2(g.x*rot.x+g.y*rot.y,g.y*rot.x-g.x*rot.y);
 float w=(eye-z)/eye,mm=max(1.-150./eye,.3),B=-2./(1./mm-1.);gl_Position=vec4(s2.x/view.x*2.,-s2.y/view.y*2.,(1.-B)*w+B,w);}`;
const FS_FLAT = FS_CORAL.replace('in vec3 at,nor;in vec2 uv,pale_;in vec3 world;', 'in vec2 at2,uv2,s2;flat in float size_;uniform sampler2DArray ATLAS;uniform float gone;vec3 at,nor,world;vec2 uv,pale_;').replace('#version 300 es', '#version 300 es\n#define FAR 1')
 .replace('if(sunview>.5)return;what=a_;', 'if(sunview>.5)return;{vec4 g1=texture(ATLAS,vec3(uv2,0.)),g2=texture(ATLAS,vec3(uv2,1.));if(g2.b<.5)discard;g1/=g2.b;vec3 m=g1.xyz*2.-1.;m.y*=d_.z;nor=vec3(m.x*d_.x-m.y*d_.y,m.x*d_.y+m.y*d_.x,m.z/e_.z);at=vec3(at2,g1.a*e_.y*e_.z);pale_=g2.xy/g2.b;uv=vec2(0);world=vec3(s2,foot+at.z*size_);if(gone>0.&&melt(world)<gone)discard;}what=a_;');

// Plants as pictures (impostors). Each model of grass and seaweed has pictures of itself from above and leaning to all sides, with the surface direction, height, tip colour, shade and cover of each point.
// In the game it is a small net of squares with the picture that fits best. The height moves each corner of the net, so the plant leans as you swim past and bends in the swell. Two layers for each picture: normal and height; tip, shade, cover
const VS_SNAP = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec2 u;layout(location=2)in vec2 t;layout(location=3)in vec3 n;uniform vec4 size,turn,put_;uniform vec2 lean;out vec3 n_,t_,on_;out vec2 u_;
void main(){vec3 q=p*size.x,m=n;u_=u*32.;
 q=vec3(q.x*turn.x-q.y*turn.y,q.x*turn.y+q.y*turn.x,q.z)*turn.zzw+vec3(put_.xy,0.);n_=normalize(vec3(m.x*turn.x-m.y*turn.y,m.x*turn.y+m.y*turn.x,m.z)/turn.zzw);t_=vec3(t.x,t.y*put_.z,clamp((q.z-size.w)/size.y,0.,1.));on_=q;gl_Position=vec4((q.xy+lean*(max(q.z,0.)-size.y*.5))/size.z,1.-2.*t_.z*.98-.01,1.);}`;
// o: direction x and y, height, cover. o1: tip, shade, 1 = net (the game adds its holes)
const FS_SNAP = `#version 300 es
precision highp float;precision highp sampler2DArray;in vec3 n_,t_,on_;in vec2 u_;uniform sampler2DArray SKIN,BUMP;uniform float net;uniform vec2 skin;layout(location=0)out vec4 o;layout(location=1)out vec4 o1;
void main(){float l=0.;if(net>.5&&u_.x>9.){if(textureLod(SKIN,vec3(u_,12.),4.5).a<.20)discard;l=1.;}vec3 n=normalize(n_);if(n.z<0.)n=-n;o1=vec4(t_.xy,l,1.);
 if(skin.y>0.){vec3 q=on_*skin.y,m=pow(abs(n),vec3(5.));m/=m.x+m.y+m.z;float L=skin.x,c=texture(SKIN,vec3(q.yz,L)).g*m.x+texture(SKIN,vec3(q.xz,L)).g*m.y+texture(SKIN,vec3(q.xy,L)).g*m.z;vec2 a=texture(BUMP,vec3(q.yz,L)).xy*2.-1.,b=texture(BUMP,vec3(q.xz,L)).xy*2.-1.,d=texture(BUMP,vec3(q.xy,L)).xy*2.-1.;
  n=normalize(n+(vec3(0,a)*m.x+vec3(b.x,0,b.y)*m.y+vec3(d,0)*m.z)*1.5);if(n.z<.05)n.z=.05;n=normalize(n);o1=vec4(t_.x,clamp(c/max(textureLod(SKIN,vec3(.5,.5,L),9.).g,.05)*.5,0.,1.),t_.y,1.);}   /* a solid coral: tip, light and dark of its skin, shade. The bumps go in the direction of the surface */
 o=vec4(n.xy*.5+.5,t_.z,1.);}`;
const VS_PIC = `#version 300 es
precision highp float;precision highp sampler2DArray;
layout(location=0)in vec2 q0;layout(location=4)in vec4 w0;layout(location=5)in vec4 w1;layout(location=6)in vec4 w2;layout(location=7)in vec4 w3;layout(location=8)in vec4 w4;layout(location=9)in vec4 w5;layout(location=10)in vec4 w6;
uniform vec2 view,rot;uniform float eye;uniform vec4 pic;uniform vec3 many;uniform float low;uniform sampler2DArray PICS;   /* pic: layer of its first picture, half of its width, height of the model, blur for the height. many: views in one direction, how far the last one leans */
flat out float foot,size_;flat out vec4 a_,b_,c_;flat out vec3 d_,e_;out vec2 at2,uv2,uv3,flat_;out vec2 s2;flat out float lay,lay2,mix2;flat out vec2 ln1,ln2;
vec2 back(vec2 v){return vec2(v.x*w2.x+v.y*w2.y,(v.y*w2.x-v.x*w2.y)*w2.z);}
void main(){foot=w0.z;size_=w0.w;d_=w2.xyz;e_=w3.xyz;b_=vec4(w5.xyz,w2.w);c_=w6;a_=vec4(w4.w,w5.w,c_.w,w3.w);float tall=w3.z,h=pic.z,half_=(many.x-1.)*.5;
 vec2 lean=back(w0.xy)/(eye-foot)*tall,v=many.x>1.5?clamp(floor(lean/many.y+.5),-half_,half_):vec2(0),lean0=v*many.y;lay=pic.x+(v.y+half_)*many.x+v.x+half_;
 /* near the middle between two pictures, both show, so the change is soft */
 vec2 f=lean/many.y-v,o=abs(f.x)>abs(f.y)?vec2(sign(f.x),0.):vec2(0.,sign(f.y)),v2=clamp(v+o,-half_,half_);mix2=many.x>1.5&&v2!=v?.5*smoothstep(.36,.5,max(abs(f.x),abs(f.y))):0.;lay2=pic.x+(v2.y+half_)*many.x+v2.x+half_;ln1=lean0;ln2=v2*many.y;
 uv2=q0*.5+.5;vec4 g=textureLod(PICS,vec3(uv2,lay),pic.w);float cov=g.a,k=mix(.45,cov>.004?clamp(g.b/cov,0.,1.):.4,many.z);   /* many.z: 0 at the surface. Then the plant is flat, and one square is enough */
 vec2 c=q0*pic.y+lean0*h*.5;flat_=q0*pic.y;   /* the point on the ground plane that this corner shows in the picture */
 /* a sea fan: the picture shows its flat front, and here it stands up on its foot, like in VS_CORAL */
 vec2 c0=c;float kz=k*h+low;if(w4.x>0.){vec3 a=vec3(c.x-w4.z,c.y,kz);c=vec2(a.x*w4.y-a.z*w4.x+w4.z*.35,c.y);kz=a.x*w4.x+a.z*w4.y;k=clamp(kz/w3.y,0.,1.);lean0=vec2(0);}
 vec2 sway=back(w1.xy)*k*k*(1.+.35*sin(w1.z+c.x*.13+c.y*.09))/size_+w1.w*k*k*vec2(sin(w1.z*1.3+c.y*.2),cos(w1.z*1.1+c.x*.2))/size_;
 float z=max(kz,-6.)*tall*size_;vec2 base=c-lean0*h*k+sway;at2=base;   /* base: where this point really stands, seen from straight above */
 uv3=(c0-lean0*h*k+v2*many.y*h*(k-.5))/pic.y*.5+.5;   /* the same point of the plant in the other picture */
 base.y*=w2.z;vec2 q=w0.xy+vec2(base.x*w2.x-base.y*w2.y,base.x*w2.y+base.y*w2.x)*size_;s2=vec2(q.x*rot.x+q.y*rot.y,q.y*rot.x-q.x*rot.y);
 float zz=foot+z,w=(eye-zz)/eye,mm=max(1.-150./eye,.3),B=-2./(1./mm-1.);gl_Position=vec4(s2.x/view.x*2.,-s2.y/view.y*2.,(1.-B)*w+B,w);}`;
const FS_PIC = FS_CORAL.replace('in vec3 at,nor;in vec2 uv,pale_;in vec3 world;', 'in vec2 at2,uv2,uv3,s2,flat_;uniform float rough,netk;uniform vec3 lay_,st_;flat in float size_,lay,lay2,mix2;uniform sampler2DArray PICS,PICK;vec3 at,nor,world;vec2 uv,pale_;vec3 net_;float cover,lum,ga_;').replace('#version 300 es', '#version 300 es\n#define FAR 1')
 .replace('if(sunview>.5)return;what=a_;', '{vec4 g=texture(PICS,vec3(uv2,lay));vec2 at_=uv2;float l_=lay,w_=1.;if(mix2>.004){vec4 h=texture(PICS,vec3(uv3,lay2));if(h.a*2.*mix2>g.a){g=h;at_=uv3;l_=lay2;w_=2.*mix2;}}cover=g.a*w_;ga_=cover;cover=clamp((cover-.5)/max(fwidth(cover),.06)+.5,0.,1.);if(cover<.03)discard;g/=max(g.a,.05);vec4 g0=texture(PICK,vec3(at_,l_));vec3 g1=g0.rgb/max(g0.a,.05),m=vec3(g.xy*2.-1.,0.);m.z=sqrt(max(.02,1.-dot(m.xy,m.xy)));m.y*=d_.z;pale_=min(g1.xy,1.);uv=vec2(0);at=vec3(at2.x,at2.y*d_.z,g.b*lay_.y*e_.z);float up=foot+at.z*size_;lum=-1.;\n if(a_.x>11.5){lift=13.;if(g1.z>.5){vec2 ux=dFdx(flat_)*netk,uy=dFdy(flat_)*netk;float far_=smoothstep(.2,1.9,.5*log2(max(max(dot(ux,ux),dot(uy,uy))*262144.,1e-6)));vec4 k=texture(SKIN,vec3(flat_*netk,12.),far_*1.2);lum=1.;net_=k.rgb;cover*=clamp((k.a-.42)/max(fwidth(k.a),mix(.02,1.1,far_))+.5,0.,1.);if(cover<.03)discard;vec2 b=texture(BUMP,vec3(flat_*netk,12.)).xy*2.-1.;m=normalize(m+vec3(b*1.3*(1.-far_*.8),0.));}\n  else{vec2 b=texture(BUMP,vec3(flat_*.11,8.)).xy*2.-1.;m=normalize(m+vec3(b*1.5,0.));}\n  float zz=g.b*lay_.y+lay_.x,x=flat_.x-st_.z;at.z=(x*st_.x+zz*st_.y)*e_.z;up=foot+at.z*size_;m.xz=vec2(m.x*st_.y-m.z*st_.x,m.x*st_.x+m.z*st_.y);if(m.z<0.)m=-m;}\n else{vec2 b=vec2(0);if(rough>.5){vec2 z=(l_==lay?uv2:uv3)*lay_.z*2./.62,f=floor(z);float d1=9.;vec2 o1=vec2(0);for(int i=0;i<9;i++){vec2 e=f+vec2(i%3-1,i/3-1),r_=fract(sin(vec2(dot(e,vec2(12.99,78.23)),dot(e,vec2(39.35,11.14))))*vec2(4375.85,2347.61)),v=z-e-.15-.7*r_;float d=dot(v,v);if(d<d1){d1=d;o1=v;}}\n   float p=1.-smoothstep(.02,.42,d1),near=1.-smoothstep(.35,.8,max(fwidth(z.x),fwidth(z.y)));m=normalize(m+vec3(o1*p*2.6*near,0.));pale_.y*=mix(1.,.45+.75*p,near);pale_.x=min(1.,pale_.x+.30*p*p*near);cover*=mix(1.,smoothstep(-.30,.10,p-(1.-smoothstep(.45,.75,ga_))*.62),near);if(cover<.03)discard;}\n  else{b=texture(BUMP,vec3(flat_*.13,a_.x)).xy*2.-1.;m=normalize(m+vec3(b*.8,0.));}}\n m.y*=d_.z;nor=vec3(m.x*d_.x-m.y*d_.y,m.x*d_.y+m.y*d_.x,m.z/e_.z);world=vec3(s2,up);}what=a_;')
 .replace('clamp(world.z/110.,0.,1.));}\n#else', 'cover);}\n#else')
 .replace('if(what.w>=.999)c=ruin(c,0.);else', 'if(what.x>11.5)c=lum>0.?net_:texture(SKIN,vec3(flat_*.11,8.)).rgb;else if(what.w>=.999)c=ruin(c,0.);else')
 .replace('sun=max(dot(n,toSun),0.),sh=', 'sun=lum>0.?mix(max(dot(n,toSun),0.),.75,.45):max(dot(n,toSun),0.),sh=').replace('sh=sun1(world.xy,world.z)', 'sh=(what.x>11.5?sunAt(world.xy,world.z):sun1(world.xy,world.z))');
// Solid corals as pictures from 25 directions.
// Everything goes on without a step when you swim: the net, the bend in the swell and the height come from all pictures near your direction together, with the same weights. So a change of the picture does not move anything.
// Each point takes one of the pictures (fine noise), so nothing is there twice and only one picture is read. The height gives the true place of each point on the coral
// The 5 directions on each side: straight down, a small lean and a large lean (0, .5, 1.4: about 27 degrees between them). Each picture is only as wide as its lean needs
const LEANS = `uniform vec3 lay_,many;vec2 lean_(vec2 V){vec2 v=V-(many.x-1.)*.5,a=abs(v);return sign(v)*mix(a*.5,a*.9-.4,step(1.,a));}
float wide_(vec2 L){return lay_.z+max(abs(L.x),abs(L.y))*lay_.y*.5;}
vec2 spot_(vec2 L){vec2 a=abs(L);return sign(L)*mix(a*2.,(a+.4)/.9,step(.5,a))+(many.x-1.)*.5;}`;
const VS_SOLID = `#version 300 es
precision highp float;precision highp sampler2DArray;${LEANS}
layout(location=0)in vec2 q0;layout(location=4)in vec4 w0;layout(location=5)in vec4 w1;layout(location=6)in vec4 w2;layout(location=7)in vec4 w3;layout(location=8)in vec4 w4;layout(location=9)in vec4 w5;layout(location=10)in vec4 w6;
uniform vec2 view,rot;uniform float eye;uniform vec4 pic;uniform sampler2DArray PICS;
flat out float foot,size_,first;flat out vec4 a_,b_,c_;flat out vec3 d_,e_;flat out vec2 from_,part,now_;out vec3 at3;out vec2 s2;
vec2 back(vec2 v){return vec2(v.x*w2.x+v.y*w2.y,(v.y*w2.x-v.x*w2.y)*w2.z);}
void main(){foot=w0.z;size_=w0.w;first=pic.x;d_=w2.xyz;e_=w3.xyz;b_=vec4(w5.xyz,w2.w);c_=w6;a_=vec4(w4.w,w5.w,c_.w,w3.w);float tall=w3.z,h=pic.z,n=many.x-1.;
 vec2 lean=back(w0.xy)/(eye-foot)*tall,f=clamp(spot_(lean),vec2(0),vec2(max(n-.001,0.)));now_=lean;from_=floor(f);part=smoothstep(.43,.57,f-from_);
 float W_=wide_(lean),k=.5;for(int j=0;j<2;j++){float a=0.,b=0.;for(int i=0;i<4;i++){vec2 e=vec2(i&1,i>>1),t=mix(1.-part,part,e);float w=t.x*t.y;if(w<.004)continue;vec2 V=from_+e,L=lean_(V);vec4 g=textureLod(PICS,vec3((q0*W_+(L-lean)*h*(k-.5))/wide_(L)*.5+.5,pic.x+V.y*many.x+V.x),pic.w);a+=g.b*w;b+=g.a*w;}k=b>.004?clamp(a/b,0.,1.):.4;}
 k=mix(.45,k,many.z);vec2 p=q0*W_-lean*h*(k-.5);at3=vec3(p,k);   /* the place on the coral, before the swell bends it */
 vec2 sway=back(w1.xy)*k*k*(1.+.35*sin(w1.z+p.x*.13+p.y*.09))/size_+w1.w*k*k*vec2(sin(w1.z*1.3+p.y*.2),cos(w1.z*1.1+p.x*.2))/size_;
 float zz=foot+k*h*tall*size_;vec2 base=p+sway;base.y*=w2.z;vec2 q=w0.xy+vec2(base.x*w2.x-base.y*w2.y,base.x*w2.y+base.y*w2.x)*size_;s2=vec2(q.x*rot.x+q.y*rot.y,q.y*rot.x-q.x*rot.y);
 float w=(eye-zz)/eye,mm=max(1.-150./eye,.3),B=-2./(1./mm-1.);gl_Position=vec4(s2.x/view.x*2.,-s2.y/view.y*2.,(1.-B)*w+B,w);}`;
const PICKED = `float deep_(float z){float w=(eye-z)/eye,mm=max(1.-150./eye,.3),B=-2./(1./mm-1.);return clamp(((1.-B)+B/w)*.5+.5,0.,1.);}
vec3 picked(out vec2 ln,out float wd){vec2 z=floor(at3.xy/lay_.z*pts*1.3),r=fract(sin(vec2(dot(z,vec2(12.9898,78.233)),dot(z,vec2(39.346,11.135))))*vec2(43758.5453,24634.6345)),V=from_+step(r,part);ln=lean_(V);wd=wide_(ln);
 /* the net is only near the true surface. The height in the picture itself says where this line of sight meets the coral, so all pictures lie on each other */
 vec2 e=at3.xy+now_*lay_.y*(at3.z-.5),d=(ln-now_)*lay_.y;float k=at3.z,l=first+V.y*many.x+V.x;for(int i=0;i<2;i++){vec4 g=textureLod(PICS,vec3((e+d*(k-.5))/wd*.5+.5,l),1.);if(g.a<.2)break;k=mix(k,g.b/g.a,.8);}
 return vec3((e+d*(k-.5))/wd*.5+.5,l);}`;
const FS_SOLID = FS_CORAL.replace('in vec3 at,nor;in vec2 uv,pale_;in vec3 world;', 'in vec3 at3;in vec2 s2;uniform float pts;flat in vec2 from_,part,now_;flat in float size_,first;uniform sampler2DArray PICS,PICK;vec3 at,nor,world;vec2 uv,pale_;float cover,skin_;').replace('#version 300 es', '#version 300 es\n#define FAR 1')
 .replace('#if FAR\n', '#if FAR\n' + LEANS + '\n' + PICKED + '\n')
 .replace('if(sunview>.5)return;what=a_;', `{vec2 ln;float wd;vec3 w=picked(ln,wd);float fw=length(fwidth(at3.xy))/wd*.5*pts,sh_=max(0.,log2(fw*.75));
 vec4 g=textureLod(PICS,w,sh_);cover=clamp((g.a-.5)/max(fw*.55,.24)+.5,0.,1.);if(cover<.04)discard;float one=max(g.a,.05);g/=one;vec3 t=min(textureLod(PICK,w,sh_).rgb/one,1.);pale_=t.rb;skin_=t.g;
 vec3 m=vec3(g.xy*2.-1.,0.);m.z=sqrt(max(.02,1.-dot(m.xy,m.xy)));m.y*=d_.z;vec2 pl=(w.xy*2.-1.)*wd-ln*lay_.y*(g.b-.5);uv=vec2(0);at=vec3(pl.x,pl.y*d_.z,g.b*lay_.y*e_.z);
 nor=vec3(m.x*d_.x-m.y*d_.y,m.x*d_.y+m.y*d_.x,m.z/e_.z);world=vec3(s2,foot+at.z*size_);gl_FragDepth=deep_(world.z);}what=a_;`)
 .replace('float l=max(0.,log2(length(fwidth(q))*.7*512.));', 'float l=max(0.,log2(length(fwidth(at3.xy))*cm/what.y*.7*512.)),near=1.-smoothstep(2.,3.7,l);')
 .replace(/c=textureLod\(SKIN,vec3\(m\.z>max\(m\.x,m\.y\)\*\.8\?q\.xy:m\.x>m\.y\?q\.yz:q\.xz,what\.x\),l\)\.rgb;/, x => `vec3 mid=textureLod(SKIN,vec3(.5,.5,what.x),9.).rgb;c=mid*pow(skin_*2.,1.3);   /* the skin from the picture. Very near you the fine skin comes to it */
 if(near>.01){vec2 z=m.z>max(m.x,m.y)*.8?q.xy:m.x>m.y?q.yz:q.xz;vec3 e=textureLod(SKIN,vec3(z,what.x),l).rgb;vec2 b=textureLod(BUMP,vec3(z,what.x),l).xy*2.-1.;c=mix(c,e,near*.9);vec3 b3=m.z>max(m.x,m.y)*.8?vec3(b,0.):m.x>m.y?vec3(0.,b):vec3(b.x,0.,b.y);n=normalize(n+vec3(b3.x*spin.x-b3.y*spin.y,b3.x*spin.y+b3.y*spin.x,b3.z)*1.1*near);}`)
 .replace('clamp(world.z/110.,0.,1.));}\n#else', 'cover);}\n#else');
// Grass and seaweed as pictures: the same, but lighter. The net gives the depth, the fine skin is only in the picture, and thin leaves far away get a softer edge in place of going away
const FS_PLANT = FS_SOLID.replace('gl_FragDepth=deep_(world.z);', '').replace('near=1.-smoothstep(2.,3.7,l);', 'near=0.;').replace('for(int i=0;i<2;i++){vec4 g=textureLod(PICS', 'for(int i=0;i<1;i++){vec4 g=textureLod(PICS').replace('(g.a-.5)/max(fw*.55,.24)', '(g.a-.60)/max(fw*.55,.24)').replace('if(cover<.04)discard;', 'cover=mix(cover,min(1.,g.a*1.3),smoothstep(.1,1.4,sh_));if(cover<.04)discard;')
 .replace('sampler2DArray PICS,PICK;', 'sampler2DArray PICS,PICK,MASK;').replace('*.5+.5,l),1.);if(g.a<.2)', '*.5+.5,l),0.);if(g.a<.2)').replace('vec4 g=textureLod(PICS,w,sh_);', 'float ma=textureLod(MASK,w,sh_).r,sl=max(0.,sh_-1.);vec4 g=textureLod(PICS,w,sl);').replace('clamp((g.a-.60)', 'clamp((ma-.60)').replace('min(1.,g.a*1.3)', 'min(1.,ma*1.3)').replace('textureLod(PICK,w,sh_)', 'textureLod(PICK,w,sl)');
// Copies the outline of a picture into its own fine picture
const FS_MASK = `#version 300 es
precision highp float;uniform sampler2D from;out vec4 o;void main(){o=vec4(texelFetch(from,ivec2(gl_FragCoord.xy),0).a,0.,0.,1.);}`;
// Only the height of these corals, for the light and the colour of the water. A second, very short drawing, because the first one needs the alpha for soft edges
const FS_HIGH = `#version 300 es
precision highp float;precision highp sampler2DArray;in vec3 at3;uniform float pts,eye;flat in vec2 from_,part,now_;flat in float foot,size_,first;flat in vec3 e_;uniform sampler2DArray PICS;out vec4 o;
${LEANS}
${PICKED}
void main(){vec2 ln;float wd;vec4 g=texture(PICS,picked(ln,wd));if(g.a<.5)discard;float z=foot+g.b/g.a*lay_.y*e_.z*size_;gl_FragDepth=deep_(z+.25);o=vec4(0,0,0,clamp(z/110.,0.,1.));}`;

// The rock of the reefs: one mesh for each piece of the sea (rockMesh in world.js)
const VS_ROCK = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec4 m;layout(location=3)in vec3 p2;layout(location=4)in vec3 n2;layout(location=5)in vec4 m2;uniform vec2 at,view,rot,sview,scast;uniform float eye,sunview,morph;centroid out vec3 here,nor,world;centroid out vec4 mat;
void main(){here=mix(p,p2,morph)/32.;nor=mix(n,n2,morph);mat=mix(m,m2,morph);float z=here.z;vec2 g=at+here.xy,s=vec2(g.x*rot.x+g.y*rot.y,g.y*rot.x-g.x*rot.y);world=vec3(s,z);   /* p2: the same point in the simple mesh. So the shape changes slowly while you dive */
 if(sunview>.5){vec2 q=(s+scast*z)/sview*2.;gl_Position=vec4(q.x,-q.y,1.-2.*z/150.,1);return;}
 float w=(eye-z)/eye,mm=max(1.-150./eye,.3),B=-2./(1./mm-1.);gl_Position=vec4(s.x/view.x*2.,-s.y/view.y*2.,(1.-B)*w+B,w);}`;
// The rough skin of the rock, made one time at the start: a square that repeats. First its height, then slope (rg), height (b) and how deep it lies (a)
const FS_CRAG = `#version 300 es
precision highp float;precision highp int;in vec2 uv;out vec4 o;uniform int part;uniform sampler2D from;
vec2 hh(ivec2 c,int n,int s){c=((c%n)+n)%n;uint h=uint(c.x)*374761393u+uint(c.y)*668265263u+uint(s)*2654435761u;h=(h^(h>>13))*1274126177u;h^=h>>16;return vec2(h&65535u,(h>>16)^(h&255u)*257u&65535u)/65535.;}
float vn(vec2 u,int n,int s){vec2 p=u*float(n),i=floor(p),f=p-i;f=f*f*(3.-2.*f);ivec2 c=ivec2(i);return mix(mix(hh(c,n,s).x,hh(c+ivec2(1,0),n,s).x,f.x),mix(hh(c+ivec2(0,1),n,s).x,hh(c+ivec2(1,1),n,s).x,f.x),f.y);}
float ridge(vec2 u,int n,int s){return 1.-abs(vn(u,n,s)*2.-1.);}
vec2 cell(vec2 u,int n,int s){vec2 p=u*float(n),i=floor(p),f=p-i;float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 c=ivec2(i)+ivec2(x,y);vec2 h=hh(c,n,s);float r=.7+.6*hh(c,n,s+9).x,d=length(vec2(x,y)+.15+h*.7-f)/r;if(d<a){b=a;a=d;}else b=min(b,d);}return vec2(a,b);}
float high(vec2 u){vec2 w=u+(vec2(vn(u,23,3),vn(u,23,4))-.5)*.022;
 float v=vn(u,6,5)*.22+vn(w,13,6)*.20+vn(w,29,7)*.17+vn(w,61,8)*.15+vn(w,127,10)*.13+vn(u,251,11)*.10;   /* rough at all sizes, as broken stone */
 vec2 k=cell(w,19,12),k2=cell(w,47,21);v+=.17*sqrt(max(0.,1.-k.x*k.x*2.6))*step(.42,vn(w,7,13))+.09*sqrt(max(0.,1.-k2.x*k2.x*3.));   /* knobs, large and small */
 vec2 a=cell(w,15,14),b=cell(w,37,15),e=cell(w,79,22);v-=.34*smoothstep(.40,.22,a.x)*smoothstep(.45,.58,vn(w,8,16))+.24*smoothstep(.44,.24,b.x)*smoothstep(.38,.55,vn(w,13,17))+.13*smoothstep(.46,.26,e.x);   /* pits that sponges and worms made */
 v-=.16*smoothstep(.10,.0,a.y-a.x);                                                                                    /* seams between the lumps */
 return clamp(v*.95+.06,0.,1.);}
void main(){if(part==0){o=vec4(high(uv));return;}ivec2 c=ivec2(gl_FragCoord.xy);
 #define T(X,Y) texelFetch(from,(c+ivec2(X,Y))&1023,0).r
 float h=T(0,0);vec2 g=vec2(T(1,0)-T(-1,0),T(0,1)-T(0,-1))*.75+vec2(T(2,1)+T(2,-1)-T(-2,1)-T(-2,-1),T(1,2)+T(-1,2)-T(1,-2)-T(-1,-2))*.125;g*=17.;   /* slope */
 float deep=(h-textureLod(from,uv,4.).r)*1.7+(h-textureLod(from,uv,6.).r)*1.1;o=vec4(clamp(g/5.+.5,0.,1.),h,clamp(.5+deep,0.,1.));}`;
// mat: x how open to the water, y and z patches of colour, w sand that lies there. The skin comes from three sides, so it never stretches. Its squares are 200 and 800 units, so they meet at the edge of a piece
const FS_ROCK3 = `#version 300 es
precision highp float;precision highp sampler2DArray;centroid in vec3 here,nor,world;centroid in vec4 mat;layout(location=0)out vec4 o;uniform sampler2DArray SKIN,BUMP;uniform sampler2D ROCKS,CRAG;uniform vec2 org;uniform vec3 toSun,pale;uniform float sunview;
#ifdef PAINT
uniform float size;
#define SOFTER (size>90.?1.05:.7)   /* the wide map is for the surface: no single grains there */
#else
#define SOFTER .7
uniform vec2 at,sea,near_;uniform sampler2D RA,RB,READY;   /* near_: how much the detailed map shows at this depth, and 1 = the painted rock is in use, 2 = and walls are simpler */   /* the painted rock: RA wide, RB near you with all detail. a: how high the painted rock is, 1 = 150 units, from 40 below the sand. sea: the corner of this piece in the sea */
#endif
#ifdef FADE
uniform vec2 rot;
${MELT}
uniform float part_;   // the two meshes in a dive: 0 to 1 = the fine one grows, 1 to 2 = the simple one goes. Each has its own part of the pixels
#endif
${SHADOW}
void main(){if(sunview>.5)return;
#ifdef FADE
 {float g=melt(world);if(part_<=1.?g>=part_:g<part_-1.)discard;}
#endif
 vec3 n=normalize(nor+vec3(0.,0.,.02));
 // how much light is left in the shade
 float ma=mix(mat.x,1.,(1.-smoothstep(1.,9.,here.z))*.30*smoothstep(.45,.85,n.z));   /* only the thin edge in the sand is open: a wall has its shade down to its foot */
 vec3 dim=vec3(.62,.72,.82)*(.27+.68*ma*ma)*(.62+.38*n.z);dim/=dim+vec3(1.24,1.14,1.00)*max(dot(n,toSun),.12)*(.30+.70*ma);
 vec3 dx=dFdx(here),dy=dFdy(here);
#ifndef PAINT
 // The skin of the rock is painted before, seen from above (see paintRock). It is only read here, if the painted rock is this rock and not a ledge above it, and if it is not a wall
 if(near_.y>.5&&n.z>(near_.y>1.5?.34:.42)){vec2 q=sea+here.xy;float k=near_.x>0.?near_.x*smoothstep(0.,1.,textureLod(READY,q*9./6400.,0.).r):0.,z=(here.z+40.)/150.,most=(near_.y>1.5?4.5+8.*(1.-n.z):3.5+5.*(1.-n.z))/150.;vec4 A=textureLod(RA,q*3./6400.,0.),B=k>0.?textureLod(RB,q*9./6400.,0.):A;
  if((k>=1.||abs(A.a-z)<most)&&(k<=0.||abs(B.a-z)<most)){A.rgb*=mix(1.,mix(1.05,.92,smoothstep(.12,.7,A.g)),near_.x);o=vec4(mix(A.rgb,B.rgb,k)*mix(dim,vec3(1.),sunAt(world.xy,world.z)),clamp(world.z/110.,0.,1.));return;}}
#endif
 vec3 a=pow(abs(n),vec3(7.));a/=a.x+a.y+a.z;a=max(a-.32,0.);a/=a.x+a.y+a.z;
#ifdef PAINT
 const bool wall=false;
#else
 bool wall=near_.y>1.5;if(wall)a=a.z>=max(a.x,a.y)?vec3(0.,0.,1.):a.x>a.y?vec3(1.,0.,0.):vec3(0.,1.,0.);   /* what is left is steep or lies in the dark: the skin comes from one side only */
#endif
 float toe=1.-smoothstep(3.,17.,here.z);   /* the last bit of rock before the sand */
 float px=max(length(abs(dx)+abs(dy))*SOFTER,.04),l1=max(0.,log2(px*1024./200.)-.6),l2=max(0.,log2(px*1024./800.)-.6),l3=max(0.,log2(px/1.5));
 vec3 w3=here+vec3(org,0.),f=vec3(0);vec4 R_=textureLod(ROCKS,(w3.xy+w3.z*vec2(.7,.5))/1600.,l3);vec2 hi=vec2(0),lo=vec2(0);   /* hi: height, lo: 0 deep in a pit, 1 on a crest. x fine, y large */
 float raw=smoothstep(.50,.28,mat.y),k1=mix(.52,.75,raw),k2=mix(.42,.62,raw);
 #define CRAGS(K_,A,B_,Q) if(K_>0.){vec4 v=textureLod(CRAG,w3.A/200.,l1),z=textureLod(CRAG,w3.B_/800.+.37,l2);vec2 g=(v.xy-.5)*5.*k1,g2=(z.xy-.5)*5.*k2;g+=g2.yx;Q;hi+=vec2(v.z,z.z)*K_;lo+=vec2(v.w,z.w)*K_;}
 CRAGS(a.x,yz,zy,f.yz+=g*a.x)CRAGS(a.y,xz,zx,f.xz+=g*a.y)CRAGS(a.z,xy,yx,f.xy+=g*a.z)
 vec3 b=normalize(n-f);float ao=mat.x,h=hi.x*.45+hi.y*.55,pit=smoothstep(.16,.52,lo.x)*smoothstep(.10,.50,lo.y),p1=mat.y+(R_.z-.5)*.35,p2=mat.z+(h-.5)*.25+(R_.w-.5)*.30;
 // old rock: dark grey and brown, lighter only on its crests, with patches of pink crust, brown growth, and only here and there olive
 vec3 c=mix(vec3(.15,.135,.12),vec3(.45,.395,.33),smoothstep(.25,.72,h+(p1-.5)*.40));
 float up=smoothstep(36.,58.,here.z),down_=1.-smoothstep(26.,48.,here.z);c=mix(c,mix(vec3(.085,.092,.055),vec3(.30,.315,.185),smoothstep(.22,.74,h+(p1-.5)*.4)),down_*.82);   /* low parts: more sand and more olive. High parts: more red */
 c=mix(c,vec3(.30,.185,.195),smoothstep(.60,.72,p2)*(.62-.42*down_));c=mix(c,vec3(.165,.112,.082),smoothstep(.40,.30,p2)*(.62-.40*down_));c=mix(c,vec3(.165,.17,.10),min(1.,smoothstep(.66,.76,mat.y)*smoothstep(.62,.48,p2)*(.55-.35*up)));c=mix(c,mix(vec3(.17,.175,.085),vec3(.36,.36,.17),h),down_*smoothstep(.38,.58,mat.y+(R_.z-.5)*.5)*.60);
 c*=mix(1.12,.80,raw)*mix(.40,1.08,pit)*mix(.80,1.22,smoothstep(.45,.75,lo.x));
 // living skins that grow flat over the rock: star coral, brain coral and others, in small round patches with an edge
 if(!wall||n.z>.5){float g=(R_.z-.5)*.06+(h-.5)*.16,w1=smoothstep(.72,.78,mat.z+g)*step(.25,n.z),w2=smoothstep(.25,.19,mat.z+g)*step(.25,n.z);float k=w1+w2;
  if(k>.01){float L=w1>w2?3.:1.;vec3 x=vec3(here.xy/(w1>w2?16.:20.),L);float lx=max(0.,log2(px*512./(w1>w2?16.:20.)));vec4 s1=textureLod(SKIN,x,lx);vec2 b1=textureLod(BUMP,x,lx).xy*2.-1.;vec3 v=s1.rgb*(w1>w2?mix(vec3(.50,.37,.26),vec3(.48,.34,.32),step(.5,mat.y)):mix(vec3(.48,.38,.24),vec3(.37,.37,.26),step(.62,mat.y)));c=mix(c,v,k*.9);b=normalize(mix(b,normalize(n-f*.35+vec3(b1*1.1,0.)),k));}}
 // sand: small puddles in the low places, a thin dust round them, and single grains
 float lie=smoothstep(.72,.92,n.z)*smoothstep(.25,.6,ao),low_=.52-h,foot=1.-smoothstep(5.,27.,here.z),f0=mat.w*.42+(R_.y-.5)*.5+low_*.95+.20+foot*.20+down_*(.02+(R_.x-.5)*.9)-up*.10,s=lie*max(smoothstep(.36,.44,f0)*.95,smoothstep(.10+.14*down_,.42+.08*down_,f0+(.5-lo.x)*.9)*(.66-.22*down_));
 vec2 gq=floor(w3.xy*1.7);float gr=fract(sin(dot(mod(gq,1360.),vec2(12.9898,78.233)))*43758.547),gk=smoothstep(.9,.35,px);
 s=max(s,smoothstep(.0,.30,.62-here.z*.082+(R_.x-.5)*1.5+low_*1.5+(.5-hi.x)*.9+(gr-.5)*.35*gk)*.94*mix(smoothstep(.40,.75,n.z),1.,1.-smoothstep(2.,9.,here.z)));ao=ma;   /* the foot goes into the sand grain by grain */
 c=mix(c,mix(vec3(.21,.215,.115),vec3(.40,.40,.235),h),toe*.75);   /* olive at the foot */
 c=mix(c,pale*vec3(.62,.605,.58)*mix(.82,1.10,hi.x)*(1.+((gr-.5)*.55-step(.93,gr)*.5)*gk),s);b=normalize(mix(b,mix(n,vec3(0.,0.,1.),toe*.8*smoothstep(.55,.90,n.z)),s*.75));pit=mix(pit,1.,s*.8);
 float sun=max(dot(b,toSun),0.)*mix(1.,smoothstep(-.05,.45,dot(n,toSun)),.75);   /* the whole side that looks away from the sun is in shade, not only its small bumps */
 vec3 lit=vec3(.62,.72,.82)*(.27+.68*ao*ao)*(.62+.38*b.z)*mix(.70,1.,pit)+vec3(1.24,1.14,1.00)*sun*(.30+.70*ao)*mix(.62,1.15,pit);

#ifdef PAINT
 o=vec4(c*lit*1.12,clamp((here.z+40.)/150.,0.,1.));}
#else
 o=vec4(min(c*lit*1.12,1.)*mix(dim,vec3(1.),sunAt(world.xy,world.z)),clamp(world.z/110.,0.,1.));}
#endif
`;
// The same rock, painted from straight above on one tile. size: how wide the tile is in the sea
const VS_ROCKP = VS_ROCK.slice(0, VS_ROCK.indexOf('void main()')) + 'uniform float size;void main(){here=p/32.;nor=n;mat=m;world=here;vec2 g=at+here.xy;gl_Position=vec4(g/size*2.-1.,1.-(here.z+40.)/75.,1.);}';

const FS_JOIN = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D a,b,c;void main(){ivec2 p=ivec2(gl_FragCoord.xy);o=vec4(texelFetch(a,p,0).r,texelFetch(b,p,0).r,texelFetch(c,p,0).r,1);}`;

// The sand in the water: r = its height, g = how much, b = how new it is
const FS_DUST = `#version 300 es
precision highp float;in vec2 q;in vec4 col;out vec4 o;void main(){float al=max(0.,1.-dot(q,q));al*=al*al*col.a;o=vec4(col.r*al,al,col.g*al,al);}`;
// The water: a grid of 20 x 40 squares over the screen. Its points find the place on the bottom that they show (perspective), because that changes slowly from pixel to pixel.
// fall: x how much more the picture holds than the screen, y strength, z depth below you
const VS_WATER = `#version 300 es
precision highp float;out vec2 uv,sc_,wob,fu;out vec3 sl_;out float side_;uniform sampler2D map;uniform vec2 cam1,view1,rot1,sun;uniform float W,d,time,still;uniform vec4 fall;const float T=6.2831853;
// How deep the water is at a place: 0 shallow, 1 deep. The same rule as depthAt() in game.js. slopeAt: x: depth, yz: how fast it gets deeper to the right and down
float depthAt(vec2 p){return textureLod(map,p/W,0.).a;}
vec3 slopeAt(vec2 p){const vec2 e=vec2(110.,0.);vec4 a=vec4(depthAt(p+e),depthAt(p-e),depthAt(p+e.yx),depthAt(p-e.yx));return vec3(depthAt(p),(a.xz-a.yw)/220.);}
float swellIn(float a,float t){float q=t*T/4.4-a;return sin(q+.35*sin(q))*(.78+.22*sin(t*.37));}   // the same as swellAt() in game.js
void main(){uv=vec2(float(gl_VertexID&1)+float(gl_InstanceID%20),float(gl_VertexID>>1)+float(gl_InstanceID/20))/vec2(20.,40.);gl_Position=vec4(uv*2.-1.,0.,1.);
 vec2 e=uv-.5,v=vec2(e.x,-e.y)*view1/fall.x,s0=vec2(v.x*rot1.x-v.y*rot1.y,v.x*rot1.y+v.y*rot1.x),p=cam1+s0;p=cam1+s0*exp(fall.y*(depthAt(p)-fall.z));sl_=slopeAt(p);sc_=s0*exp(fall.y*(sl_.x-fall.z));p=cam1+sc_;fu=vec2(sc_.x*rot1.x+sc_.y*rot1.y,sc_.y*rot1.x-sc_.x*rot1.y)/view1;fu=vec2(.5+fu.x,.5-fu.y);
 wob=vec2(sin(p.y*T*30./W+time*1.1)+sin((p.x+p.y)*T*17./W-time*.8),cos(p.x*T*26./W-time)+sin((p.x-p.y)*T*21./W+time*.7))*mix(.0011,.0006,d)*still;   // the water bends the picture a little
 // the slope itself: a side that looks to the sun is lighter, a side that looks away is darker
 vec3 n=normalize(vec3(sl_.yz*mix(290.,190.,d),1.));side_=clamp(1.+(dot(n,normalize(vec3(-normalize(sun)*.71,.71)))/.7071-1.)*mix(1.,.7,d),.62,mix(1.22,1.05,d));}`;
const FS_WATER = `#version 300 es
precision highp float;in vec2 uv,sc_,wob,fu;in vec3 sl_;in float side_;out vec4 o;uniform sampler2D S,L,B,R,D,F,FH,SH;uniform float shady,shoal,eye,blur,sharp;uniform vec4 mb;uniform vec4 you;uniform vec2 rot1;uniform float loft,smooth_;uniform vec2 sun,place;uniform vec2 cam,view,rot;   /* S: the picture of the bottom, rgb: colour, a: height. It is made for this same frame */
uniform float W,d,time,low,still,silty,hdr;uniform vec3 scatter,deep;uniform vec4 fall;uniform vec4 day;uniform vec3 beamc,shade;   /* day: colour of the sunlight, and how low the sun is */
float glow_(vec3 c,float dive){float y=mix(dot(c,vec3(.3,.59,.11)),max(c.r,c.g),.35),k=clamp((y-mix(.36,.22,dive))/mix(.64,.58,dive),0.,1.05);return .60*k*k;}
const float T=6.2831853;
// Clouds of sand: the sand in the water (H.g) is smooth. One pattern of swirls, which goes through all of it, gives it folds and torn edges.
float vn(vec2 p){vec2 i=floor(p),f=fract(p);return texture(R,(i+f*f*(3.-2.*f)+.5)/256.).r;}
float folds(vec2 p){return vn(p/36.+time*.03)*.68+vn(p.yx/13.+20.)*.32;}
float torn(float a,float n){float t=clamp(a*1.05+(n-.5)*1.9*a*(1.25-a),0.,1.);return t*(1.+t-t*t);}
// The camera turns: rot = cosine and sine of its angle.
vec2 turned(vec2 v){return vec2(v.x*rot.x-v.y*rot.y,v.x*rot.y+v.y*rot.x);}
// The animals (F: colour, FH: height) are new in each picture. What is higher than they are hides them.
void fish_(inout vec3 c,inout float h,inout float slope,vec2 w,vec2 b){if(shoal<.5)return;bool on=sharp<.01&&dot(b,b)>4e-7;if(on)w+=b*(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.33;vec4 f=texture(F,w);if(on)f=(f+texture(F,w+b*.33)+texture(F,w-b*.33))/3.;if(f.a<.004)return;
 float z=texture(FH,w).r;if(on)z=(z+texture(FH,w+b*.33).r+texture(FH,w-b*.33).r)/3.;if(sharp>.01){vec2 t=1./vec2(textureSize(F,0));f.rgb=clamp(f.rgb+(f.rgb-(texture(F,w+vec2(t.x,0)).rgb+texture(F,w-vec2(t.x,0)).rgb+texture(F,w+vec2(0,t.y)).rgb+texture(F,w-vec2(0,t.y)).rgb)*.25)*sharp*.7,0.,f.a);}
 z*=110./f.a;f*=1.-smoothstep(z+.3,z+2.,h);c=c*(1.-f.a)+f.rgb;h=mix(h,z,f.a);slope*=1.-f.a;}
void main(){vec2 e=uv-.5;float r2=dot(e,e);
 vec2 sc=sc_,p=cam+sc;vec3 sl=sl_;vec2 u=clamp(fu+wob,.001,.999);
 vec4 S1=texture(S,u);vec3 c=S1.rgb;
 if(sharp>.01){vec2 t=1./vec2(textureSize(S,0));vec3 a1=texture(S,u+vec2(t.x,0)).rgb,a2=texture(S,u-vec2(t.x,0)).rgb,a3=texture(S,u+vec2(0,t.y)).rgb,a4=texture(S,u-vec2(0,t.y)).rgb;   // small details get more contrast, but never brighter or darker than the points beside them
  vec3 lo=min(min(a1,a2),min(a3,a4)),hi=max(max(a1,a2),max(a3,a4)),room=(hi-lo)*.35;c=clamp(c+(c-(a1+a2+a3+a4)*.25)*sharp,min(c,lo-room),max(c,hi+room));}
 vec2 q_=(u-.5)*view,b_=mb.xy-(vec2(-q_.y,q_.x)*mb.z+q_*mb.w)/view;{if(sharp<.01&&dot(b_,b_)>4e-7){float j=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.2;c=(texture(S,u+b_*j).rgb+texture(S,u+b_*(j+.2)).rgb+texture(S,u+b_*(j-.2)).rgb+texture(S,u+b_*(j+.4)).rgb+texture(S,u+b_*(j-.4)).rgb)*.2;}}   /* sharp is 0 while the blur is on: one of the two is enough. Motion blur: the way that this point moves over the screen: xy: you swim, z: you turn, w: you dive */
 // The light falls on the shape below: a high point catches it earlier, and a side that faces the sun gets more of it.
 vec2 sv=vec2(sun.x*rot.x+sun.y*rot.y,sun.x*rot.y-sun.y*rot.x)/view;vec2 hs=vec2(0);float h=S1.a*110.,slope=(texture(S,u+sv*7.).a*110.-h)/7.;
 if(shady>.5)c=mix(c,vec3(.05,.085,.13),texture(SH,clamp(fu+wob,.001,.999)).a);
 {vec2 v=sc_-you.xy,a=vec2(rot1.y,-rot1.x),n=vec2(rot1.x,rot1.y);v=vec2(dot(v,a),dot(v,n))/you.z;float a1=smoothstep(1.,0.,length((v-vec2(.1,0.))/vec2(1.,.55)))*.22,a2=smoothstep(1.,0.,length((v+vec2(.75,0.))/vec2(.8+you.w,.4)))*.13;c=mix(c,vec3(.05,.10,.20),a1+a2-a1*a2);}   /* your own shadow: soft, always with its head to the top of the screen */
 fish_(c,h,slope,clamp(fu+wob,.001,.999),b_);
 vec2 du=clamp(fu+wob,.001,.999);float cl=0.,face=0.,dust=0.,young=0.;if(silty>.5){vec3 a=texture(D,du).rgb;hs=a.rg;dust=a.g;young=min(a.b/max(a.g,.02),1.);}
 if(dust>.004){vec2 side=texture(D,du-sv*26.).rg;float top=clamp(hs.r/max(dust,.16),0.,1.);float n=.5+(folds(place+sc_)-.5)*mix(.62,.10,smooth_)*smoothstep(.08,.75,dust);
  if(young>.02){vec2 q=place+sc_;q+=(vec2(vn(q/19.+time*.55),vn(q/19.+vec2(40.,9.)-time*.5))-.5)*21.;float f=vn(q/12.)*.50+vn(q.yx/5.6+30.)*.31+vn(q/2.7+60.)*.19;n=mix(n,.5+(f-.5)*3.6,young);}   /* new sand boils up in rough folds; in two seconds they are gone */
  /* high and thin: the folds are gone, one even haze */
  cl=torn(dust,n);{float hide=1.-smoothstep(0.,.45,cl);h*=hide;slope*=hide;}   /* the shape below goes away softly with the thickness of the cloud, so there is no edge in the light */
face=(dust-side.g)*.55+(top-side.r/max(side.g,.16))*1.0*smoothstep(.05,.3,min(dust,side.g));   // face: more sand here than on the side of the sun, so this side gets the light
  c=mix(c,vec3(.885,.872,.845)*(1.+(n-.5)*mix(.20,.46,young))*mix(vec3(.78,.815,.85),vec3(1.13,1.12,1.10),smoothstep(.04,.62,top)),cl*mix(.72,.95,top));   /* the top is near the light, the lower part is darker */}
 vec2 q=(cam+turned(vec2(u.x-.5,.5-u.y)*view)*(1.-h/eye)+sun*h*.9)*8./W;
 float dp=sl.x,soft=blur-.5+1.9*dp+1.3*(1.-clamp(h/78.,0.,1.));   /* the farther below the surface, the softer the net of light: sharp on a high reef, wide and faint in a deep place */

 float k=textureLod(L,q,soft).r*5.*.78+textureLod(L,vec2(q.y,-q.x)*2.+.37,soft+1.3).r*5.*.22; // the main net, and a finer and fainter one. 1 = normal sunlight
 k=1.+(min(k,1.)-1.)*.75+2.1*(1.-exp(-max(k-1.,0.)/2.1));
 vec2 beam=texture(B,uv).rg;float over=beam.g;   // sun rays and the shadows of the clouds, see FS_BEAM
 k=mix(k,.80,over*.80);float rays=k;k=mix(k,1.,cl*.85);   // a sand cloud hides the light on the bottom
 float lit=(k-1.)*(1.-.28*day.a)*clamp(1.+slope*1.1*(1.-smoothstep(0.,.08,cl)),.3,1.6);
 c*=1.+lit*mix(.25,.11,d);c+=lit*mix(.05,.02,d)*(1.-smoothstep(.2,.7,dot(c,vec3(.33))));   // dark coral shows the light too
 c*=mix(vec3(.68,.93,1.04),vec3(.852,.888,.912),d);
 if(silty>.5){float a=texture(D,du-sv*(16.+loft*.62)).g*.55+texture(D,du-sv*(20.+loft*1.05)).g*.45;c*=1.-vec3(.40,.36,.31)*torn(a,.5)*(1.-cl);}   // the shadow of a sand cloud on what is below
 if(cl>.02){ // Sand cloud: light at its thin edges and on the side of the sun, darker inside. Grains flash where the sunlight goes through.
  c*=mix(vec3(1.),mix(vec3(.955,.985,.97),vec3(.82,.853,.84),smoothstep(.25,1.,cl)),smoothstep(.02,.3,cl))*(1.+clamp(face*.55,-.20,.12)*smoothstep(.04,.6,cl));   // the thin edge has the colour of the sand, so no light border shows
  c+=.05*max(rays-1.,0.)*cl*smoothstep(.1,.5,cl)*(1.-cl*.5);
  vec2 g=(p+vec2(time*3.,time*1.7))/2.3,id=floor(g),f=fract(g)-.5;vec3 hh=fract(id.xyx*vec3(.1031,.1030,.0973));hh+=dot(hh,hh.yzx+33.33);hh=fract((hh.xxy+hh.yzz)*hh.zyx);float a=hh.x,b=hh.y;
  float flash=pow(max(0.,sin(time*(1.2+2.2*b)+a*40.)),10.)*step(.72,b)*(.3+.7*hh.z*hh.z)*smoothstep(.12+.2*hh.z,.0,length(f-(hh.zx-.5)*.5));
  c+=vec3(1.,.98,.92)*flash*smoothstep(.05,.4,cl)*mix(.55,1.6,clamp(rays-.6,0.,1.));}
 c*=side_;
 c*=mix(mix(vec3(1.07,1.03,1.),vec3(.60,.80,.90),dp),mix(vec3(1.05,1.03,1.01),vec3(.80,.89,.95),dp),d);
 // water takes out the red light first: strong reds and oranges lose some of their colour
 c*=mix(vec3(1.),mix(vec3(.56,.66,.74),vec3(.60,.66,.71),d),over);
 /* the less water above a thing, the less red the water takes: high reefs keep their warm colours, deep parts become cooler */
 float high=clamp(h/78.+(.5-dp)*.55,0.,1.);{float red=max(c.r-max(c.g,c.b),0.);c+=vec3(-.36,.07,.09)*red*(1.-high*.95);c*=mix(vec3(1.),mix(vec3(.83,.985,1.04),vec3(1.19,1.02,.90),high),mix(.55,1.,d)*(1.-cl));}
 {float lime=max(0.,min(c.g-c.b,(c.g-c.r*.90)*2.2));c+=vec3(.10,-.30,.12)*lime;}   /* no lime: where the water took the red from a yellow thing, it stays olive */
 c*=mix(mix(shade,day.rgb,smoothstep(.12,.72,dot(c,vec3(.3,.59,.11)))),vec3(1.),d*.38);   // low sun: what the sun touches becomes warm, what lies in the shade becomes cooler and bluer
 float fog=mix(.24+.28*dp,.030+.035*dp,smoothstep(0.,1.,d))+r2*mix(.30,.20,d);fog*=1.+day.a*mix(.50,.35,d);
 c=mix(c,mix(scatter,deep,r2*1.1),clamp(fog,0.,1.));
 c=mix(vec3(.5),c,mix(1.05,1.13,d));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,mix(1.05,1.14,d));
 // soft shafts of sunlight in the water
 float shaft=beam.r;
 c+=beamc*shaft*mix(mix(.50,.36,day.a),mix(.040,.055,day.a),mix(d,1.-pow(1.-min(d,1.),2.6),day.a))*(1.-.9*over);
 c*=1.-r2*mix(.12,.42,d);
 c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),low*.38);c*=1.-min(low*1.15,1.)*.92*smoothstep(mix(.40,.16,low),mix(.92,.68,low),length(e));   // little air left: colours get weaker, and black closes in softly from the edges
 float top=mix(.72,.80,d);vec3 hi=max(c-top,0.);c=min(c,top)+(.98-top)*(1.-exp(-hi/(.98-top))); // soft highlights
 if(hdr>.5){float y=dot(c,vec3(.3,.59,.11));c+=c*(glow_(c,d)+.30*clamp(lit,0.,1.)*smoothstep(.12,.45,y)+.50*min(shaft,1.)*smoothstep(.45,.8,y)*(1.-.75*d))*(1.-low);c=max(c+hi*.7*(1.-low),0.);}   // HDR: all that is bright gets real light, more than the white of a page: sand, corals and fish in the sun, light lines, sun rays. Shadows and dark colours stay as they are
 {vec3 g_=fract(vec3(gl_FragCoord.xyx+floor(fract(time*.5)*30.)*vec3(17.,31.,17.))*.1031);g_+=dot(g_,g_.yzx+33.33);float y_=dot(c,vec3(.3,.59,.11));c+=(fract((g_.x+g_.y)*g_.z)-.5)*mix(.040,.020,d)*(1.-low)*smoothstep(.02,.35,y_)*smoothstep(1.02,.70,y_);}   // a very fine grain, as in a photo
 o=vec4(c,1);}`;
// The cheaper water in two steps. FS_WET, half as wide and high: all that is soft (light on the bottom, shadows, rays, clouds of sand). o: light, cloud shadow, rays, how much the shadows leave. o1: the sand in the water
const FS_WET = `#version 300 es
precision highp float;in vec2 uv,sc_,wob,fu;in vec3 sl_;in float side_;layout(location=0)out vec4 o;layout(location=1)out vec4 o1;uniform sampler2D S,L,B,R,D,F,FH,SH;uniform float shady,shoal,eye,blur,sharp;uniform vec4 mb;uniform vec4 you;uniform vec2 rot1;uniform float loft,smooth_;uniform vec2 sun,place;uniform vec2 cam,view,rot;   /* S: the picture of the bottom, rgb: colour, a: height. It is made for this same frame */
uniform float W,d,time,low,still,silty,hdr;uniform vec3 scatter,deep;uniform vec4 fall;uniform vec4 day;uniform vec3 beamc,shade;   /* day: colour of the sunlight, and how low the sun is */
float glow_(vec3 c,float dive){float y=mix(dot(c,vec3(.3,.59,.11)),max(c.r,c.g),.35),k=clamp((y-mix(.36,.22,dive))/mix(.64,.58,dive),0.,1.05);return .60*k*k;}
const float T=6.2831853;
// Clouds of sand: the sand in the water (H.g) is smooth. One pattern of swirls, which goes through all of it, gives it folds and torn edges.
float vn(vec2 p){vec2 i=floor(p),f=fract(p);return texture(R,(i+f*f*(3.-2.*f)+.5)/256.).r;}
float folds(vec2 p){return vn(p/36.+time*.03)*.68+vn(p.yx/13.+20.)*.32;}
float torn(float a,float n){float t=clamp(a*1.05+(n-.5)*1.9*a*(1.25-a),0.,1.);return t*(1.+t-t*t);}
// The camera turns: rot = cosine and sine of its angle.
vec2 turned(vec2 v){return vec2(v.x*rot.x-v.y*rot.y,v.x*rot.y+v.y*rot.x);}
// The animals (F: colour, FH: height) are new in each picture. What is higher than they are hides them.
void fish_(inout vec3 c,inout float h,inout float slope,vec2 w,vec2 b){if(shoal<.5)return;bool on=sharp<.01&&dot(b,b)>4e-7;if(on)w+=b*(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.33;vec4 f=texture(F,w);if(on)f=(f+texture(F,w+b*.33)+texture(F,w-b*.33))/3.;if(f.a<.004)return;
 float z=texture(FH,w).r;if(on)z=(z+texture(FH,w+b*.33).r+texture(FH,w-b*.33).r)/3.;if(sharp>.01){vec2 t=1./vec2(textureSize(F,0));f.rgb=clamp(f.rgb+(f.rgb-(texture(F,w+vec2(t.x,0)).rgb+texture(F,w-vec2(t.x,0)).rgb+texture(F,w+vec2(0,t.y)).rgb+texture(F,w-vec2(0,t.y)).rgb)*.25)*sharp*.7,0.,f.a);}
 z*=110./f.a;f*=1.-smoothstep(z+.3,z+2.,h);c=c*(1.-f.a)+f.rgb;h=mix(h,z,f.a);slope*=1.-f.a;}
void main(){vec2 sc=sc_,p=cam+sc;vec3 sl=sl_;vec2 u=clamp(fu+wob,.001,.999);
 vec2 sv=vec2(sun.x*rot.x+sun.y*rot.y,sun.x*rot.y-sun.y*rot.x)/view;vec2 hs=vec2(0);float h=texture(S,u).a*110.,slope=(texture(S,u+sv*7.).a*110.-h)/7.,dim=1.,thick=0.;vec3 sand=vec3(0);
 if(shady>.5)dim=1.-texture(SH,u).a;
 vec2 du=clamp(fu+wob,.001,.999);float cl=0.,face=0.,dust=0.,young=0.;if(silty>.5){vec3 a=texture(D,du).rgb;hs=a.rg;dust=a.g;young=min(a.b/max(a.g,.02),1.);}
 if(dust>.004){vec2 side=texture(D,du-sv*26.).rg;float top=clamp(hs.r/max(dust,.16),0.,1.);float n=.5+(folds(place+sc_)-.5)*mix(.62,.10,smooth_)*smoothstep(.08,.75,dust);
  if(young>.02){vec2 q=place+sc_;q+=(vec2(vn(q/19.+time*.55),vn(q/19.+vec2(40.,9.)-time*.5))-.5)*21.;float f=vn(q/12.)*.50+vn(q.yx/5.6+30.)*.31+vn(q/2.7+60.)*.19;n=mix(n,.5+(f-.5)*3.6,young);}   /* new sand boils up in rough folds; in two seconds they are gone */
  /* high and thin: the folds are gone, one even haze */
  cl=torn(dust,n);{float hide=1.-smoothstep(0.,.45,cl);h*=hide;slope*=hide;}   /* the shape below goes away softly with the thickness of the cloud, so there is no edge in the light */
face=(dust-side.g)*.55+(top-side.r/max(side.g,.16))*1.0*smoothstep(.05,.3,min(dust,side.g));   // face: more sand here than on the side of the sun, so this side gets the light
  sand=vec3(.885,.872,.845)*(1.+(n-.5)*mix(.20,.46,young))*mix(vec3(.78,.815,.85),vec3(1.13,1.12,1.10),smoothstep(.04,.62,top));thick=cl*mix(.72,.95,top);   /* the top is near the light, the lower part is darker */}
 vec2 q=(cam+turned(vec2(u.x-.5,.5-u.y)*view)*(1.-h/eye)+sun*h*.9)*8./W;
 float dp=sl.x,soft=blur-.5+1.9*dp+1.3*(1.-clamp(h/78.,0.,1.));   /* the farther below the surface, the softer the net of light: sharp on a high reef, wide and faint in a deep place */

 float k=textureLod(L,q,soft).r*5.*.78+textureLod(L,vec2(q.y,-q.x)*2.+.37,soft+1.3).r*5.*.22; // the main net, and a finer and fainter one. 1 = normal sunlight
 k=1.+(min(k,1.)-1.)*.75+2.1*(1.-exp(-max(k-1.,0.)/2.1));
 vec2 beam=texture(B,uv).rg;float over=beam.g;   // sun rays and the shadows of the clouds, see FS_BEAM
 k=mix(k,.80,over*.80);float rays=k;k=mix(k,1.,cl*.85);   // a sand cloud hides the light on the bottom
 float lit=(k-1.)*(1.-.28*day.a)*clamp(1.+slope*1.1*(1.-smoothstep(0.,.08,cl)),.3,1.6);

 if(silty>.5){float a=texture(D,du-sv*(16.+loft*.62)).g*.55+texture(D,du-sv*(20.+loft*1.05)).g*.45;dim*=1.-.42*torn(a,.5)*(1.-cl);}
 if(cl>.02){sand*=mix(vec3(1.),mix(vec3(.955,.985,.97),vec3(.82,.853,.84),smoothstep(.25,1.,cl)),smoothstep(.02,.3,cl))*(1.+clamp(face*.55,-.20,.12)*smoothstep(.04,.6,cl));sand+=.05*max(rays-1.,0.)*smoothstep(.1,.5,cl)*(1.-cl*.5);
  vec2 g=(p+vec2(time*3.,time*1.7))/2.3,id=floor(g),f=fract(g)-.5;vec3 hh=fract(id.xyx*vec3(.1031,.1030,.0973));hh+=dot(hh,hh.yzx+33.33);hh=fract((hh.xxy+hh.yzz)*hh.zyx);float a=hh.x,b=hh.y;
  float flash=pow(max(0.,sin(time*(1.2+2.2*b)+a*40.)),10.)*step(.72,b)*(.3+.7*hh.z*hh.z)*smoothstep(.12+.2*hh.z,.0,length(f-(hh.zx-.5)*.5));
  sand+=vec3(1.,.98,.92)*flash*smoothstep(.05,.4,cl)*mix(.55,1.6,clamp(rays-.6,0.,1.));}
 o=vec4(clamp((lit+1.)/4.,0.,1.),over,beam.r,dim);o1=vec4(clamp(sand*.8,0.,1.)*thick,thick);}`;
// FS_WATER2, full size: the picture of the bottom and the animals, with the light from FS_WET, then the colour of the water
const FS_WATER2 = `#version 300 es
precision highp float;in vec2 uv,sc_,wob,fu;in vec3 sl_;in float side_;out vec4 o;uniform sampler2D S,L,B,R,D,F,FH,SH;uniform sampler2D W0,W1;uniform float shady,shoal,eye,blur,sharp;uniform vec4 mb;uniform vec4 you;uniform vec2 rot1;uniform float loft,smooth_;uniform vec2 sun,place;uniform vec2 cam,view,rot;   /* S: the picture of the bottom, rgb: colour, a: height. It is made for this same frame */
uniform float W,d,time,low,still,silty,hdr;uniform vec3 scatter,deep;uniform vec4 fall;uniform vec4 day;uniform vec3 beamc,shade;uniform vec4 lens,pane,drops[8];uniform vec4 glint_;   /* day: colour of the sunlight, and how low the sun is */
float glow_(vec3 c,float dive){float y=mix(dot(c,vec3(.3,.59,.11)),max(c.r,c.g),.35),k=clamp((y-mix(.36,.22,dive))/mix(.64,.58,dive),0.,1.05);return .60*k*k;}
const float T=6.2831853;
// Clouds of sand: the sand in the water (H.g) is smooth. One pattern of swirls, which goes through all of it, gives it folds and torn edges.
float vn(vec2 p){vec2 i=floor(p),f=fract(p);return texture(R,(i+f*f*(3.-2.*f)+.5)/256.).r;}
float folds(vec2 p){return vn(p/36.+time*.03)*.68+vn(p.yx/13.+20.)*.32;}
float torn(float a,float n){float t=clamp(a*1.05+(n-.5)*1.9*a*(1.25-a),0.,1.);return t*(1.+t-t*t);}
// The camera turns: rot = cosine and sine of its angle.
vec2 turned(vec2 v){return vec2(v.x*rot.x-v.y*rot.y,v.x*rot.y+v.y*rot.x);}
// The animals (F: colour, FH: height) are new in each picture. What is higher than they are hides them.
void fish_(inout vec3 c,inout float h,inout float slope,vec2 w,vec2 b){if(shoal<.5)return;bool on=sharp<.01&&dot(b,b)>4e-7;if(on)w+=b*(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.33;vec4 f=texture(F,w);if(on)f=(f+texture(F,w+b*.33)+texture(F,w-b*.33))/3.;if(f.a<.004)return;
 float z=texture(FH,w).r;if(on)z=(z+texture(FH,w+b*.33).r+texture(FH,w-b*.33).r)/3.;if(sharp>.01){vec2 t=1./vec2(textureSize(F,0));f.rgb=clamp(f.rgb+(f.rgb-(texture(F,w+vec2(t.x,0)).rgb+texture(F,w-vec2(t.x,0)).rgb+texture(F,w+vec2(0,t.y)).rgb+texture(F,w-vec2(0,t.y)).rgb)*.25)*sharp*.7,0.,f.a);}
 z*=110./f.a;f*=1.-smoothstep(z+.3,z+2.,h);c=c*(1.-f.a)+f.rgb;h=mix(h,z,f.a);slope*=1.-f.a;}
void main(){vec2 e=uv-.5;float r2=dot(e,e);
 vec2 sc=sc_,p=cam+sc;vec3 sl=sl_;vec2 bend=vec2(0.),in_n=vec2(0.),q=(uv-lens.xy)*pane.xy;vec2 glint=glint_.xy;vec3 env_=vec3(1.);float girth=1.,rim=0.,far=9.,big=1.,old=1.,point_=fwidth(uv.x)*pane.x;
 bool air_=pane.z>.004&&abs(q.x)<lens.z+75.&&abs(q.y)<60.;if(air_){vec2 k=vec2(q.x-clamp(q.x,-lens.z,lens.z),q.y);girth=1.+glint_.z*(.026*sin(q.x/(lens.w*2.8)+time*.9)+.012*sin(q.x/(lens.w*1.6)-time*1.4));big=lens.w*girth;far=length(k)-big;   // the air bubble at the top. far: the distance to its edge, below 0 is inside. in_n: from the middle to here
  for(int i=0;i<8;i++){vec3 b=drops[i].xyz;if(b.z<.1)continue;vec2 v=q-b.xy;float e=length(v)-b.z,K=min(5.,b.z*1.7),h=clamp(.5+.5*(far-e)/K,0.,1.);far=mix(far,e,h)-K*h*(1.-h);k=mix(k,v,h);big=mix(big,b.z,h);old*=1.-h;}   // small bubbles: near the large one the two edges pull together and become one
  in_n=k/big;float t=max(0.,1.+far/big);if(t<1.06){float in_=smoothstep(1.06,.98,t)*pane.z,ends=clamp(q.x/(lens.z+lens.w),-1.,1.);   // a true capsule: the straight part bends the view only up and down, and the two ends bend it like a ball. So straight things never become an S
   float deep_=1.-sqrt(max(0.,1.-t*t));bend=(k*(-.56+5.2*pow(deep_,1.25))+vec2(-q.x*.22*(1.-ends*ends),0.))*in_/pane.xy;rim=smoothstep(.45,.96,t)*(1.-smoothstep(.94,.99,t))*pane.z;}}
 vec2 at_=uv+bend,look_=fu+wob+bend/fall.x,u=clamp(look_,.001,.999);
 vec4 S1=texture(S,u);vec3 c=S1.rgb;
 if(air_&&far<0.){float t=clamp(1.+far/big,0.,1.),t3=t*t*t;vec2 px=1./(pane.xy*fall.x),n=in_n*min(1.,1./max(length(in_n),.001));   // glass at its edge: green and magenta (red with blue) bend by a different amount, and the surroundings show as a reflection, pressed together, with strong colours
  vec2 split=vec2(t3*1.8*px.x,0.);c.g=texture(S,clamp(u+split,.001,.999)).g;c.rb=texture(S,clamp(u-split,.001,.999)).rb;
  vec2 to=fu+n*(lens.w+8.+85.*pow(t,5.))*px,side=vec2(-n.y,n.x)*5.*px;vec3 e=(texture(S,clamp(to,.001,.999)).rgb*2.+texture(S,clamp(to+side,.001,.999)).rgb+texture(S,clamp(to-side,.001,.999)).rgb)*.25;
  float y=dot(e,vec3(.3,.59,.11));e=max(vec3(0.),mix(vec3(y),e,1.7));env_=e/max(max(e.r,max(e.g,e.b)),.05);c=mix(c,e*1.12,smoothstep(.50,.92,t)*.82*pane.z);}
 if(sharp>.01&&!(air_&&far<0.)){vec2 t=1./vec2(textureSize(S,0));vec3 a1=texture(S,u+vec2(t.x,0)).rgb,a2=texture(S,u-vec2(t.x,0)).rgb,a3=texture(S,u+vec2(0,t.y)).rgb,a4=texture(S,u-vec2(0,t.y)).rgb;   // small details get more contrast, but never brighter or darker than the points beside them
  vec3 lo=min(min(a1,a2),min(a3,a4)),hi=max(max(a1,a2),max(a3,a4)),room=(hi-lo)*.35;c=clamp(c+(c-(a1+a2+a3+a4)*.25)*sharp,min(c,lo-room),max(c,hi+room));}
 vec2 q_=(u-.5)*view,b_=mb.xy-(vec2(-q_.y,q_.x)*mb.z+q_*mb.w)/view;{if(sharp<.01&&dot(b_,b_)>4e-7){float j=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.2;c=(texture(S,u+b_*j).rgb+texture(S,u+b_*(j+.2)).rgb+texture(S,u+b_*(j-.2)).rgb+texture(S,u+b_*(j+.4)).rgb+texture(S,u+b_*(j-.4)).rgb)*.2;}}   /* sharp is 0 while the blur is on: one of the two is enough. Motion blur: the way that this point moves over the screen: xy: you swim, z: you turn, w: you dive */
 // The light falls on the shape below: a high point catches it earlier, and a side that faces the sun gets more of it.
 float h=S1.a*110.,slope=0.,cl=0.;vec4 w0=texture(W0,at_);c=mix(vec3(.05,.09,.15),c,w0.a);
 {vec2 v=sc_-you.xy,a=vec2(rot1.y,-rot1.x),n=vec2(rot1.x,rot1.y);v=vec2(dot(v,a),dot(v,n))/you.z;float a1=smoothstep(1.,0.,length((v-vec2(.1,0.))/vec2(1.,.55)))*.22,a2=smoothstep(1.,0.,length((v+vec2(.75,0.))/vec2(.8+you.w,.4)))*.13;c=mix(c,vec3(.05,.10,.20),a1+a2-a1*a2);}   /* your own shadow: soft, always with its head to the top of the screen */
 fish_(c,h,slope,clamp(look_,.001,.999),b_);
 float dp=sl.x,over=w0.g,lit=w0.r*4.-1.;if(silty>.5){vec4 w1=texture(W1,at_);cl=min(w1.a*1.1,1.);h*=1.-smoothstep(0.,.45,cl);c=c*(1.-w1.a)+w1.rgb*1.25;}
 c*=1.+lit*mix(.25,.11,d);c+=lit*mix(.05,.02,d)*(1.-smoothstep(.2,.7,dot(c,vec3(.33))));   // dark coral shows the light too
 c*=mix(vec3(.68,.93,1.04),vec3(.852,.888,.912),d);
 c*=side_;
 c*=mix(mix(vec3(1.07,1.03,1.),vec3(.60,.80,.90),dp),mix(vec3(1.05,1.03,1.01),vec3(.80,.89,.95),dp),d);
 // water takes out the red light first: strong reds and oranges lose some of their colour
 c*=mix(vec3(1.),mix(vec3(.56,.66,.74),vec3(.60,.66,.71),d),over);
 /* the less water above a thing, the less red the water takes: high reefs keep their warm colours, deep parts become cooler */
 float high=clamp(h/78.+(.5-dp)*.55,0.,1.);{float red=max(c.r-max(c.g,c.b),0.);c+=vec3(-.36,.07,.09)*red*(1.-high*.95);c*=mix(vec3(1.),mix(vec3(.83,.985,1.04),vec3(1.19,1.02,.90),high),mix(.55,1.,d)*(1.-cl));}
 {float lime=max(0.,min(c.g-c.b,(c.g-c.r*.90)*2.2));c+=vec3(.10,-.30,.12)*lime;}   /* no lime: where the water took the red from a yellow thing, it stays olive */
 c*=mix(mix(shade,day.rgb,smoothstep(.12,.72,dot(c,vec3(.3,.59,.11)))),vec3(1.),d*.38);   // low sun: what the sun touches becomes warm, what lies in the shade becomes cooler and bluer
 float fog=mix(.24+.28*dp,.030+.035*dp,smoothstep(0.,1.,d))+r2*mix(.30,.20,d);fog*=1.+day.a*mix(.50,.35,d);
 c=mix(c,mix(scatter,deep,r2*1.1),clamp(fog,0.,1.));
 c=mix(vec3(.5),c,mix(1.05,1.13,d));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,mix(1.05,1.14,d));
 // soft shafts of sunlight in the water
 float shaft=w0.b;
 c+=beamc*shaft*mix(mix(.50,.36,day.a),mix(.040,.055,day.a),mix(d,1.-pow(1.-min(d,1.),2.6),day.a))*(1.-.9*over);
 c*=1.-r2*mix(.12,.42,d);
 c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),low*.38);c*=1.-min(low*1.15,1.)*.92*smoothstep(mix(.40,.16,low),mix(.92,.68,low),length(e));   // little air left: colours get weaker, and black closes in softly from the edges
 float top=mix(.72,.80,d);vec3 hi=max(c-top,0.);c=min(c,top)+(.98-top)*(1.-exp(-hi/(.98-top))); // soft highlights
 if(hdr>.5){float y=dot(c,vec3(.3,.59,.11));c+=c*(glow_(c,d)+.30*clamp(lit,0.,1.)*smoothstep(.12,.45,y)+.50*min(shaft,1.)*smoothstep(.45,.8,y)*(1.-.75*d))*(1.-low);c=max(c+hi*.7*(1.-low),0.);}   // HDR: all that is bright gets real light, more than the white of a page: sand, corals and fish in the sun, light lines, sun rays. Shadows and dark colours stay as they are
 {vec3 g_=fract(vec3(gl_FragCoord.xyx+floor(fract(time*.5)*30.)*vec3(17.,31.,17.))*.1031);g_+=dot(g_,g_.yzx+33.33);float y_=dot(c,vec3(.3,.59,.11));c+=(fract((g_.x+g_.y)*g_.z)-.5)*mix(.040,.020,d)*(1.-low)*smoothstep(.02,.35,y_)*smoothstep(1.02,.70,y_);}   // a very fine grain, as in a photo
 c*=mix(vec3(1.),vec3(.93,.97,.985),rim*rim);   // its own edge is a little darker, as with a real bubble. There is no shadow behind it
 if(air_&&far<2.){vec3 w=mix(vec3(1.),vec3(1.,.94,.70),pane.w*old)*(hdr>.5?1.5:1.);float s=lens.w/10.,in2=smoothstep(point_*.7,-point_*.7,far)*pane.z,t=clamp(1.+far/big,0.,1.),hot=0.;vec2 Lt=glint/max(length(glint),.2);
  // A real bubble has no drawn edge. Its rim is a mirror: near the edge it shows the bright surface on the side of the light, the dark water on the other sides, and a soft bright arc where the light comes out again
  float up=dot(in_n,Lt),l=lens.z+lens.w,far_=q.x/l*sign(Lt.x),wave=vn(vec2(q.x*.16+time*.5,q.y*.10+7.))*.6+vn(vec2(q.x*.37-time*.7,q.y*.2+31.))*.4,wide=mix(.42,.74,wave);
  float mirror=smoothstep(wide,1.,t),day_=smoothstep(.10,.95,up)*mix(.45,1.,smoothstep(-.9,.7,far_))*mix(.55,1.15,wave),out_=pow(clamp(-up,0.,1.),1.7)*mix(.45,1.,smoothstep(.9,-.7,far_))*mix(.5,1.1,wave);
  c=mix(c,c*vec3(.56,.72,.80),mirror*mirror*.14*in2);                                             // the dark water
  c=mix(c,mix(w,vec3(1.,.87,.45),.75),pane.w*old*mix(.12,.36,t*t)*in2);                              // little air: yellow
  c+=w*vec3(.80,.93,1.)*(.15*smoothstep(-.2,1.,up)*t*t)*in2;                                      // a veil of light in the upper half
  float b3_=t*t*t*t;c=mix(c,w*mix(vec3(.93,.99,1.),env_,.55*t*t),.32*b3_*mix(.75,1.15,clamp(up*.5+.5,0.,1.))*in2);      // a soft glow from the whole edge to the middle
  c=mix(c,w,clamp(mirror*sqrt(mirror)*day_*.62*(1.-.35*smoothstep(.94,1.,t))+mirror*(1.-smoothstep(.91,1.,t))*out_*1.05,0.,1.)*in2);
  c=mix(c,w,(1.-smoothstep(.10,.10+max(point_,.3),abs(far+.25)))*mix(.46,.92,clamp(day_+.6*out_,0.,1.))*pane.z);      // a very thin white edge, brighter on the side of the light
  {vec3 ball=vec3(in_n*min(1.,1./max(length(in_n),.001)),sqrt(max(0.,1.-t*t)));float lit_=max(0.,dot(ball,normalize(vec3(Lt*.95,.62)))),dim=max(0.,dot(ball,normalize(vec3(-Lt,.25))));c=c*(1.-.13*dim*dim*in2)+w*vec3(.86,.96,1.)*.20*pow(lit_,4.)*in2;}      // soft light on a round body
  // The reflections. The bubble is a ball that is pulled long: at the two ends a reflection is a spot or an arc, and the straight sides stay free for the points of light
  vec2 ball_=vec2(q.x-clamp(q.x,-lens.z,lens.z),q.y);ball_.y+=ball_.y<0.?-.001:.001;float net_=0.;for(int i=0;i<4;i++)net_+=texture(W0,clamp(lens.xy+(uv-lens.xy)*1.7+vec2(float(i)*8.-12.,(i==1||i==2)?5.:-5.)/pane.xy,.001,.999)).r;net_=clamp(net_-1.,-.6,1.4);float deep=length(ball_)/girth+net_*.22*s,flat_=1.-smoothstep(0.,lens.w*.42,abs(ball_.x));   // flat_: 1 on the straight sides
  {float r1=lens.w-4.4*s,k=1.-flat_,u1=atan(Lt.x*ball_.y-Lt.y*ball_.x,dot(Lt,ball_))*r1,u2=atan(-Lt.x*ball_.y+Lt.y*ball_.x,-dot(Lt,ball_))*r1;
  float a1=length(vec2(u1/(6.6+1.6*wave),(deep-r1)/mix(1.05,2.7,k))/s),a2=length(vec2(u2/4.5,(deep-r1)/mix(1.,1.7,k))/s);
  hot=max((1.-smoothstep(.54,.90,a1))*k,.20*exp(-a1*a1*.9)*k);hot=max(hot,max(.40*(1.-smoothstep(.25,.95,a2)),.14*exp(-a2*a2*1.2))*k);}
  // Points of light that go round the outside as you swim: from the middle of the top, along the edge and round the two ends, to the middle of the bottom. Nothing crosses the clear middle. in_from: a far light is right on the edge and short, a close one is further inside, longer and a little fainter. way_: how far along the edge, in pixels; lean_: how much the glass leans here. The points lie on this round glass, so the edge presses them flat and they follow its outline
  {float R_=lens.w*girth,ax=min(abs(q.x),lens.z),an=atan(abs(ball_.x),ball_.y),lean_=asin(clamp(deep/lens.w,0.,1.)),way_=an<1.571?ax+an*R_:2.*lens.z-ax+an*R_,all_=2.*lens.z+3.1416*R_,v=(way_-glint_.w)/23.+(q.x<0.?31.:0.);
   for(int i=-1;i<2;i++){float id=mod(floor(v)+float(i),64.),h1=fract(sin(id*12.9898+4.1)*43758.5453),h2=fract(sin(id*78.233+1.7)*24634.6345),h3=fract(sin(id*39.425+7.3)*31415.927),in_from=h3*h3;if(h2<.42)continue;
    float u=(v-floor(v)-float(i)-.2-.6*h1)*23.,big_=mix(.7,1.25,h1),a=length(vec2(u/(mix(mix(3.4,7.5,flat_),mix(5.5,17.,flat_),sqrt(in_from))*big_),(lean_-mix(1.24,.80,in_from))/(.27*big_)));
    hot=max(hot,((1.-smoothstep(mix(.55,.66,in_from),mix(.95,.90,in_from),a))*mix(1.,.72,in_from)+.22*exp(-a*a*.8))*mix(.35,1.,h2)*(.80+.35*net_)*smoothstep(0.,14.,way_)*smoothstep(0.,14.,all_-way_));}}
  for(int i=0;i<8;i++){vec4 b=drops[i];if(b.z<.1)continue;float a=length(q-b.xy-b.z*.56*glint)/b.z;a=min(a,.10+1.3*length(q-b.xy+b.z*.5*glint)/b.z+.06);hot=max(hot,(1.-smoothstep(.19,.29,a))*b.w);}
  hot=min(hot,1.);float tint=clamp(dFdx(hot)/point_*2.5,-1.,1.);      // a trace of green on the left side of each reflection, and of magenta on its right side
  c=mix(c,vec3(hdr>.5?1.5:1.),hot*in2);c+=(tint>0.?vec3(-.20,.10,-.10):vec3(.10,-.17,.09))*abs(tint)*hot*(1.-hot)*.65*in2;
  {float lr=clamp(in_n.x,-1.,1.);c+=(lr<0.?vec3(-.017,.019,-.007):vec3(.021,-.017,.018))*lr*lr*smoothstep(.55,.95,t)*in2*mix(4.2,1.,smoothstep(.45,.9,big/lens.w));}}   // each bubble has its own green left side and magenta right side; the small ones need more, because their edge is thin
 o=vec4(c,1);}`;
// The program of the things can draw each kind of thing, so it is very large, and a phone needs much time for each small leaf. This makes a small program for one kind: only the functions that it uses.
// kind: 0 = all flat things (plants, shells, weed and their shadows), else one animal, a shadow spot (5) or a bubble (6)
const sprOnly = (kind, src = FS_SPR) => {
  const s = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ''), name = { 11: 'lobster', 10: 'eagleray', 4: 'stingray', 7: 'seastar', 8: 'turtle', 9: 'fish' }[kind], at = k => { const i = s.indexOf(k, from); if (i < 0) throw new Error('no ' + k); return i; };
  let from = 0; from = at('void draw_()'); const a = at('if(kind==11)'), b = at('if(kind==5)'), c = at('if(kind==6)'), d = at('\n vec2 w=q;'), e = at('void main()'), head = s.slice(0, from), start = s.slice(from, a), end = s.slice(e);
  const draw = name ? `void draw_(){tall=vec4(0);${name}();}\n` : kind === 5 ? start + s.slice(b, c) + '}\n' : kind === 6 ? start + s.slice(c, d) + '}\n' : start + s.slice(d, e);
  // the functions at the top level, and which of them are in use
  const list = [], text = head + draw + end; let depth = 0, old = 0; for (let i = 0; i < text.length; i++) { const q = text[i]; if (q === '{') depth++; else if (q === '}' && !--depth) { const piece = text.slice(old, i + 1), cut = Math.max(piece.slice(0, piece.indexOf('{')).lastIndexOf(';'), piece.slice(0, piece.indexOf('{')).lastIndexOf('\n')) + 1; list.push([null, piece.slice(0, cut)], [/(\w+)\s*\([^()]*\)\s*\{/.exec(piece.slice(cut))[1], piece.slice(cut)]); old = i + 1; } }
  const used = new Set(['main']); for (let n = 0; n !== used.size;) { n = used.size; for (const [f, body] of list) if (f && used.has(f)) for (const m of body.matchAll(/(\w+)\s*\(/g)) used.add(m[1]); }
  return list.filter(([f]) => !f || used.has(f)).map(q => q[1]).join('').replace(/\n\s*\n+/g, '\n');
};
// The glow of the dive button
const VS_SHINE = `#version 300 es
uniform vec4 box;uniform float half_;out vec2 p;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;p=q*half_;gl_Position=vec4(box.xy+q*box.zw*half_,0,1);}`;
const FS_SHINE = `#version 300 es
precision highp float;in vec2 p;out vec4 o;uniform sampler2D T;uniform vec3 k;   /* the glow of the dive button, and its soft shadow. k: strength and size of the light around it, strength of the lit button */
void main(){float r=length(p)/(135.*k.y);vec2 q=vec2(p.x,-p.y)*2.;vec4 h=textureLod(T,vec2(clamp(r,0.,1.)*254.+1.,420.)/vec2(620,440),0.)*k.x*step(r,1.),l=vec4(0),s=l;if(max(abs(p.x),abs(p.y))<99.5)l=textureLod(T,(q+200.)/vec2(620,440),0.)*k.z;if(max(abs(p.x),abs(p.y))<53.5)s=textureLod(T,(q+vec2(510,110))/vec2(620,440),0.);o=s+h*(1.-s.a);o=l+o*(1.-l.a);}`;

// GLSL ES 3.00 (shaders.js) -> WGSL. node conv.js pairs.json out.json
const fs=require('fs'),os=require('os'),path=require('path'),{execFile}=require('child_process');
const run=(c,a)=>new Promise(ok=>execFile(c,a,{maxBuffer:1<<28},(e,so,se)=>ok({e,so,se})));
const NAGA=path.join(__dirname,'../cargo/bin/naga'),T=path.join(__dirname,'tmp');
const hash=s=>{let a=5381,b=52711;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=a*33^c;b=b*31+c|0}return (a>>>0).toString(36)+(b>>>0).toString(36)};
const strip=s=>s.replace(/\/\*[\s\S]*?\*\//g,' ').replace(/\/\/[^\n]*/g,'');
// splits the text in top-level pieces: declarations (…;) and functions (…{})
function top(s){const out=[];let d=0,p=0,at=0;for(let i=0;i<s.length;i++){const c=s[i];if(c==='(')p++;else if(c===')')p--;else if(c==='{')d++;else if(c==='}'){d--;if(!d&&!p){let j=i+1;while(/\s/.test(s[j]||''))j++;if(s[j]!==';'&&!/^\s*(const|struct|uniform)/.test(s.slice(at,i))){out.push(s.slice(at,i+1));at=i+1}}}else if(c===';'&&!d&&!p){out.push(s.slice(at,i+1));at=i+1}}if(s.slice(at).trim())throw Error('rest '+s.slice(at,at+80));return out}
const SIZE={float:[4,4],int:[4,4],uint:[4,4],bool:[4,4],vec2:[8,8],vec3:[16,12],vec4:[16,16],ivec2:[8,8],ivec3:[16,12],ivec4:[16,16],mat3:[16,48]};
async function parse(src,ext,id){const f=path.join(T,id+'.'+ext);fs.writeFileSync(f,src);const r=await run('glslangValidator',['-E',f]);if(r.e)throw Error(r.so+r.se);
 let s=strip(r.so).replace(/^\s*#(version|line|extension).*$/gm,'').replace(/\b(highp|mediump|lowp)\b/g,'');if(/^\s*#/m.test(s))throw Error('directive '+s.match(/^\s*#.*$/m));
 const uni=[],ins=[],outs=[],body=[];for(let q of top(s)){const t=q.trim();if(/^precision\b/.test(t))continue;let m;
  if(m=t.match(/^uniform\s+(\w+)\s+([\s\S]*);$/)){for(const n of m[2].split(',')){const k=n.trim().match(/^(\w+)(?:\[\s*(\d+)\s*\])?$/);if(!k)throw Error('uniform '+t);uni.push({t:m[1],n:k[1],a:+k[2]||0})}continue}
  if(m=t.match(/^(?:layout\s*\(\s*location\s*=\s*(\d+)\s*\)\s*)?(flat\s+|centroid\s+)?(in|out)\s+(\w+)\s+([\s\S]*);$/)){for(const n of m[5].split(','))(m[3]==='in'?ins:outs).push({l:m[1]===undefined?-1:+m[1],q:(m[2]||'').trim(),t:m[4],n:n.trim()});continue}
  body.push(q)}return{uni,ins,outs,body:body.join('')}}
async function conv(vs,fs_,id,opt={}){const [V,F]=await Promise.all([parse(vs,'vert',id),parse(fs_,'frag',id)]);
 F.body=F.body.replace(/(float dust\([^{]*),\s*sampler2DArray S\)\s*\{([^}]*)\}/,(m,a,b)=>a+'){'+b.replace(/\(\s*S\s*,/g,'(SKIN,')+'}').replace(/,\s*SKIN\s*\)/g,')');
 F.body=F.body.replace(/c\s*=\s*\(\s*\(c\s*%\s*n\)\s*\+\s*n\)\s*%\s*n\s*;/g,'c=c-n*ivec2(floor(vec2(c)/float(n)));');
 // uniforms of both
 const U=[],seen={};for(const u of [...V.uni,...F.uni]){if(seen[u.n]){if(seen[u.n].t!==u.t||seen[u.n].a!==u.a)throw Error('uniform type '+u.n);continue}seen[u.n]=u;U.push(u)}
 const tex=U.filter(u=>/sampler/.test(u.t)),val=U.filter(u=>!/sampler/.test(u.t));let off=16;const lay=val.map(u=>{let[al,sz]=SIZE[u.t];if(u.a){al=16;sz=16*u.a;if(SIZE[u.t][1]>16)throw Error('array')}off=Math.ceil(off/al)*al;const at=off;off+=sz;return{...u,at}});const size=Math.ceil(off/16)*16;
 // only what each stage really uses gets a binding there
 const uses=(b,n)=>new RegExp('\\b'+n+'(_t)?\\b').test(b);
 const head=(P,frag)=>'#version 450\n#extension GL_EXT_samplerless_texture_functions:enable\n'+`layout(std140,set=0,binding=0) uniform U_{vec4 gpu_;\n${lay.map(u=>`${u.t} ${u.n}${u.a?`[${u.a}]`:''};`).join('\n')}\n};\n`+tex.map((u,i)=>uses(P.body,u.n)?`layout(set=0,binding=${1+2*i}) uniform ${u.t.replace('sampler','texture').replace('Shadow','')} ${u.n}_t;layout(set=0,binding=${2+2*i}) uniform ${/Shadow/.test(u.t)?'samplerShadow':'sampler'} ${u.n}_s;\n`:'').join('');
 const pics=b=>{for(const u of tex)b=b.replace(new RegExp('\\b(texture|textureLod|texelFetch|textureSize)\\s*\\(\\s*'+u.n+'\\s*,','g'),`$1(${u.t}(${u.n}_t,${u.n}_s),`);return b};
 // between the stages
 const need=new Set(F.ins.filter(q=>uses(F.body,q.n)).map(q=>q.n));for(const n of need)if(!V.outs.find(o=>o.n===n))throw Error('no output '+n);
 const list=V.outs.filter(o=>need.has(o.n)),loc=new Map(list.map((o,i)=>[o.n,i]));
 const vary=(q,dir)=>{if(!loc.has(q.n))return`${q.t} ${q.n};\n`;const o=V.outs.find(o=>o.n===q.n),flat=o.q==='flat'||/^[iu]/.test(q.t);return`layout(location=${loc.get(q.n)}) ${flat?'flat ':o.q==='centroid'?'centroid ':''}${dir} ${q.t} ${q.n};\n`};
 const ints=opt.ints||[],att=V.ins.filter(q=>uses(V.body,q.n));if(att.some(a=>a.l<0)){if(att.length>1)throw Error('attribute without place');att[0].l=0}
 const attr=att.map(q=>ints.includes(q.l)?`layout(location=${q.l}) in ivec4 ${q.n}_i;\n#define ${q.n} ${q.t}(${q.n}_i${q.t==='vec4'?'':'.'+'xyzw'.slice(0,+q.t.slice(-1))})\n`:`layout(location=${q.l}) in ${q.t} ${q.n};\n`).join('');
 let vb=pics(V.body).replace(/\bvoid\s+main\s*\(\s*(void)?\s*\)/,'void main_()').replace(/\bgl_VertexID\b/g,'gl_VertexIndex').replace(/\bgl_InstanceID\b/g,'gl_InstanceIndex');
 const vsrc=head({body:vb})+attr+V.outs.map(q=>vary(q,'out')).join('')+vb+'\nvoid main(){main_();gl_Position.y*=-gpu_.x;gl_Position.z=(gl_Position.z+gl_Position.w)*.5;}\n';
 let fb=pics(F.body).replace(/\bgl_FragCoord\b/g,'vec4(gl_FragCoord.x,gpu_.x*gl_FragCoord.y+gpu_.y,gl_FragCoord.z,gl_FragCoord.w)').replace(/\bdFdy\s*\(/g,'dFdyG(');
 const dy=/dFdyG\(/.test(fb)?['float','vec2','vec3','vec4'].map(t=>`${t} dFdyG(${t} v){return dFdy(v)*gpu_.x;}\n`).join(''):'';
 let n=0;const o_=F.outs.map(q=>`layout(location=${q.l<0?n++:q.l}) out ${q.t} ${q.n};\n`).join('');
 const fsrc=head({body:fb})+F.ins.map(q=>vary(q,'in')).join('')+o_+dy+fb;
 const code={};for(const [k,s,e] of [['v',vsrc,'vert'],['f',fsrc,'frag']]){const f=path.join(T,`${id}_.${e}`),spv=path.join(T,`${id}_${k}.spv`),o=path.join(T,`${id}_${k}.wgsl`);fs.writeFileSync(f,s);let r=await run('glslangValidator',['-V','--target-env','vulkan1.0','-g0',f,'-o',spv].filter(x=>x!=='-g0'));if(r.e)throw Error(k+' glslang '+r.so.slice(0,900));if(opt.spvopt!==false){r=await run('spirv-opt',['--eliminate-dead-functions','--eliminate-dead-variables','--eliminate-dead-const',spv,'-o',spv]);if(r.e)throw Error(r.se)}
  r=await run(NAGA,['--keep-coordinate-space',spv,o]);if(r.e)throw Error(k+' naga '+(r.se+r.so).slice(0,1500));code[k]=fs.readFileSync(o,'utf8')}
 return{key:hash(vs+'\0'+fs_),size,u:Object.fromEntries(lay.map(u=>[u.n+(u.a?'[0]':''),[u.at,u.t,u.a]])),t:tex.map((u,i)=>[u.n,/Array/.test(u.t)?1:0,/Shadow/.test(u.t)?1:0,(uses(code.v,'global')?0:0)|(uses(V.body,u.n)?1:0)|(uses(F.body,u.n)?2:0)]),a:att.map(q=>q.l),o:F.outs.length,n:loc.size,...code}}
module.exports={conv,hash};
if(require.main===module)(async()=>{const list=new Map();for(const f of process.argv.slice(3))for(const [v,s] of JSON.parse(fs.readFileSync(f)))list.set(hash(v+'\0'+s),[v,s]);const res=[],all=[...list];let bad=0;await Promise.all(Array.from({length:4},async()=>{while(all.length){const [h,[v,s]]=all.shift();const ints=/RISE_ROCKVS_/.test(v)?[]:[];const name=(v.match(/out [^;]*;/)||[''])[0].slice(0,30);try{const r=await conv(v,s,h,{ints:opt_(v)});res.push(r);console.log('ok',h,'vary',r.n,'tex',r.t.length,'att',r.a.join(),'ubo',r.size,'wgsl',r.v.length,r.f.length)}catch(e){bad++;console.log('BAD',h,name,'\n   ',e.message.slice(0,260))}}}));fs.writeFileSync(process.argv[2],JSON.stringify(res));console.log(res.length,'ok',bad,'bad')})();
function opt_(v){return /in vec3 p2;/.test(v)?[0,3]:[]}

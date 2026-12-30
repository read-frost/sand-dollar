// out.json -> wgsl.js : each text only once
const fs=require('fs'),L=JSON.parse(fs.readFileSync(process.argv[2])),parts=[],at=new Map();const put=s=>{s='diagnostic(off,derivative_uniformity);\n'+s.split('\n').map(l=>l.trim()).filter(Boolean).join('\n');if(!at.has(s)){at.set(s,parts.length);parts.push(s)}return at.get(s)};
const list=L.sort((a,b)=>a.key<b.key?-1:1).map(r=>({key:r.key,size:r.size,u:r.u,t:r.t,a:r.a,o:r.o,v:put(r.v),f:put(r.f)}));
fs.writeFileSync(process.argv[3],'// The shaders of shaders.js in the language of WebGPU. This file is made by a program; do not change it by hand\nwindow.WGSL='+JSON.stringify({parts,list}).replace(/<\/script/g,'<\\/script')+';\n');console.log(list.length,'programs',parts.length,'texts',fs.statSync(process.argv[3]).size);

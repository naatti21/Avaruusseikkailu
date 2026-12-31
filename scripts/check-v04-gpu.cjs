// Compares GPU (GLSL) and CPU (JS) terrain heights at 4096 points. Needs Playwright and a local server at the repo root:
// python3 -m http.server 8767 & NODE_PATH=$(npm root -g) node scripts/check-v04-gpu.cjs
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
const p=await b.newPage();await p.goto(process.argv[2]||'http://localhost:8767/v04/index.html');await p.waitForTimeout(1500);
for(const planet of [0,1,2]){const r=await p.evaluate(async planet=>{const T=window.__v04.T,THREE=window.THREE;const R=window.__v04.renderer;T.setPlanet(planet);
 const W=64,pts=[];for(let j=0;j<W;j++)for(let i=0;i<W;i++){const t=(j*W+i);pts.push([Math.sin(t*12.9898)*60000,Math.cos(t*78.233)*60000]);}
 for(const v of Object.values(T.BIOME))pts[pts.length-1-Object.values(T.BIOME).indexOf(v)]=v;
 const data=new Float32Array(W*W*4);pts.forEach((q,k)=>{data[k*4]=q[0];data[k*4+1]=q[1];});
 const tex=new THREE.DataTexture(data,W,W,THREE.RGBAFormat,THREE.FloatType);tex.needsUpdate=true;
 const rt=new THREE.WebGLRenderTarget(W,W,{type:THREE.FloatType});
 const m=new THREE.ShaderMaterial({uniforms:{...T.UNI,t:{value:tex}},vertexShader:'varying vec2 vu;void main(){vu=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'precision highp float;uniform sampler2D t;varying vec2 vu;'+T.GLSL+'void main(){vec2 p=texture2D(t,vu).xy;gl_FragColor=vec4(terrainH(p),0.,0.,1.);}'});
 const sc=new THREE.Scene();const q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);q.frustumCulled=false;sc.add(q);
 R.setRenderTarget(rt);R.render(sc,new THREE.Camera());const out=new Float32Array(W*W*4);R.readRenderTargetPixels(rt,0,0,W,W,out);R.setRenderTarget(null);
 let worst=0,sum=0,wp=null;pts.forEach((q,k)=>{const e=Math.abs(out[k*4]-T.height(q[0],q[1]));sum+=e;if(e>worst){worst=e;wp=[q,out[k*4],T.height(q[0],q[1])];}});
 const bi=Object.values(T.BIOME).map((v,k)=>[out[(pts.length-1-k)*4].toFixed(2),T.height(v[0],v[1]).toFixed(2)]);
 return {planet,worst,mean:sum/pts.length,wp,bi};},planet);
console.log(JSON.stringify(r));}await b.close();})();

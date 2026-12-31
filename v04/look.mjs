// Avaruusseikkailu 0.4: picture quality. A tiling detail texture painted by code, and the passes after drawing
// (bloom, sun shafts, colour grade, speed blur). Neither loads anything from the network.

// 512 x 512, repeats seamlessly. Channels, all centred on .5: r grass blades, g cracked rock, b gravel and leaves, a soft clouds.
export function detail(S = 512) {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, N = S * S, out = new Uint8Array(N * 4);
  const noise = (cells) => { const g = new Float32Array(cells * cells).map(rnd), o = new Float32Array(N); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * cells, v = y / S * cells, i = u | 0, j = v | 0, a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), i1 = (i + 1) % cells, j1 = (j + 1) % cells * cells, j0 = j * cells; o[y * S + x] = (g[j0 + i] * (1 - p) + g[j0 + i1] * p) * (1 - q) + (g[j1 + i] * (1 - p) + g[j1 + i1] * p) * q; } return o; };
  // Distances to the nearest and second nearest of scattered points.
  const cells = c => { const px = new Float32Array(c * c).map(rnd), py = new Float32Array(c * c).map(rnd), a = new Float32Array(N), b = new Float32Array(N), h = new Float32Array(N), id = new Float32Array(c * c).map(rnd); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * c, v = y / S * c, i = u | 0, j = v | 0; let d1 = 9, d2 = 9, w = 0; for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) { const k = (j + n + c) % c * c + (i + m + c) % c, dx = i + m + px[k] - u, dy = j + n + py[k] - v, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; w = k; } else if (d < d2) d2 = d; } const o = y * S + x; a[o] = d1; b[o] = d2; h[o] = id[w]; } return {a, b, h}; };
  const n8 = noise(8), n16 = noise(16), n32 = noise(32), n64 = noise(64), n128 = noise(128), big = cells(9), mid = cells(22), small = cells(46);
  const grass = new Float32Array(N).fill(.12); for (let i = 0; i < 15000; i++) { const len = 9 + rnd() * 17, x0 = rnd() * S, y0 = rnd() * S, a = rnd() * 6.283, c = Math.cos(a), s = Math.sin(a), l = .25 + rnd() * .75, bend = (rnd() - .5) * .08; for (let t = 0; t < len; t++) { const x = (x0 + c * t - s * t * t * bend + S * 2 | 0) % S, y = (y0 + s * t + c * t * t * bend + S * 2 | 0) % S, v = l * (.35 + .65 * t / len), o = y * S + x, o2 = y * S + (x + 1) % S; if (rnd() < .94) { grass[o] = v; if (t < len * .7) grass[o2] = Math.max(grass[o2] * .8, v * .8); } } }
  const put = (k, f, gain) => { let m = 0, q = 0; const v = new Float32Array(N); for (let i = 0; i < N; i++) { v[i] = f(i); m += v[i]; } m /= N; for (let i = 0; i < N; i++) q += (v[i] - m) ** 2; q = Math.sqrt(q / N) || 1; for (let i = 0; i < N; i++) out[i * 4 + k] = Math.max(0, Math.min(255, 127.5 + (v[i] - m) / q * gain * 127.5)); };
  put(0, i => grass[i] * .8 + n16[i] * .3, .42);
  put(1, i => { const e = Math.min(1, (big.b[i] - big.a[i]) * 9), f = Math.min(1, (mid.b[i] - mid.a[i]) * 5); return e * .9 + f * .45 + big.h[i] * .5 + n32[i] * .5 + n128[i] * .35; }, .40);
  put(2, i => (1 - small.a[i]) * .8 + small.h[i] * .5 + (1 - mid.a[i]) * .5 * (mid.h[i] > .6 ? 1 : 0) + n64[i] * .3, .40);
  put(3, i => n8[i] + n16[i] * .5 + n32[i] * .25 + n64[i] * .12, .42);
  return out;
}
export function detailTexture(THREE, aniso) { const t = new THREE.DataTexture(detail(), 512, 512, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }

// ---------- After drawing ----------
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function post(THREE, renderer, low) {
  if (!renderer.capabilities.isWebGL2) return null;       // needs an antialiased render target
  const opt = {minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, stencilBuffer: true}, small = {minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false};
  const main = new THREE.WebGLMultisampleRenderTarget(4, 4, opt); main.samples = low ? 2 : 4;
  const T = []; for (let i = 0; i < 5; i++) T.push(new THREE.WebGLRenderTarget(4, 4, small));
  const scene = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const mat = (fs, u) => new THREE.ShaderMaterial({uniforms: {t: {value: null}, ...u}, vertexShader: VS, fragmentShader: 'precision highp float;varying vec2 v;uniform sampler2D t;' + fs, depthTest: false, depthWrite: false});
  const px = {value: new THREE.Vector2()}, sun = {value: new THREE.Vector3()}, warm = {value: new THREE.Vector3(1, .9, .7)};
  // Bright parts at a quarter size; the 13 taps keep small lights from flickering.
  const bright = mat('uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*.25;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?1.:-1.,i<2?1.:-1.);c+=texture2D(t,v+o*px*1.5).rgb*.1875;}float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.80,1.04,l),1.);}', {px});
  const dir = {value: new THREE.Vector2()}, blur = mat('uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.231).rgb+texture2D(t,v-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}', {d: dir});
  // Sun shafts: the bright sky smeared away from the sun.
  const rays = mat('uniform vec3 s;void main(){vec2 d=(s.xy-v)*.075;vec3 c=vec3(0.);vec2 p=v;float w=1.;for(int i=0;i<12;i++){p+=d;c+=texture2D(t,clamp(p,.002,.998)).rgb*w;w*=.88;}gl_FragColor=vec4(c*.12*s.z,1.);}', {s: sun});
  const boost = {value: 0}, day = {value: 1}, out = mat(`uniform sampler2D b1,b2,ry;uniform float bo,day;uniform vec3 warm;
void main(){vec2 q=v-.5;float r2=dot(q,q);vec3 c=texture2D(t,v).rgb;
 if(bo>.01){float k=bo*r2*.11;for(int i=1;i<5;i++)c+=texture2D(t,v-q*k*float(i)).rgb;c*=.2;}
 vec3 g=texture2D(b1,v).rgb*.42+texture2D(b2,v).rgb*.62;c=1.-(1.-c)*(1.-min(g,1.)*mix(1.15,.75,day));c+=texture2D(ry,v).rgb*warm;
 float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.05);c=mix(c,c*c*(3.-2.*c),.26);c+=(vec3(-.006,.004,.016)*(1.-l)+vec3(.018,.006,-.012)*l)*day;
 c*=1.-r2*.42;gl_FragColor=vec4(c,1.);}`, {b1: {value: T[1].texture}, b2: {value: T[3].texture}, ry: {value: T[4].texture}, bo: boost, day, warm});
  const pass = (m, from, to) => { m.uniforms.t.value = from; quad.material = m; renderer.setRenderTarget(to); renderer.render(scene, cam); };
  let W = 0, H = 0;
  return {
    size(w, h) { w = Math.max(8, w | 0); h = Math.max(8, h | 0); if (w === W && h === H) return; W = w; H = h; main.setSize(w, h); const a = Math.ceil(w / 4), b = Math.ceil(h / 4); T[0].setSize(a, b); T[1].setSize(a, b); T[2].setSize(Math.ceil(a / 4), Math.ceil(b / 4)); T[3].setSize(Math.ceil(a / 4), Math.ceil(b / 4)); T[4].setSize(Math.ceil(a / 2), Math.ceil(b / 2)); },
    // sx, sy: the sun on the screen (0..1), sz: how strong the shafts are.
    render(world, camera, sx, sy, sz, bo, dayV) {
      renderer.setRenderTarget(main); renderer.render(world, camera);
      px.value.set(1 / W, 1 / H); pass(bright, main.texture, T[0]); sun.value.set(sx, sy, sz); if (sz > .01) pass(rays, T[0].texture, T[4]); else { renderer.setRenderTarget(T[4]); renderer.clear(); }
      dir.value.set(1 / T[0].width, 0); pass(blur, T[0].texture, T[1]); dir.value.set(0, 1 / T[0].height); pass(blur, T[1].texture, T[0]);
      dir.value.set(1 / T[2].width, 0); pass(blur, T[0].texture, T[2]); dir.value.set(0, 1 / T[2].height); pass(blur, T[2].texture, T[3]); dir.value.set(2 / T[2].width, 0); pass(blur, T[3].texture, T[2]); dir.value.set(0, 2 / T[2].height); pass(blur, T[2].texture, T[3]);
      out.uniforms.b1.value = T[0].texture; boost.value = bo; day.value = dayV; pass(out, main.texture, null);
    },
  };
}

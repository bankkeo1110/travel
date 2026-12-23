import * as THREE from 'three';
import { U, W, material, rt } from './world.js';

let s = 5; const rnd = () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, (s >>> 0) / 4294967296);
const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);

// one Norway spruce, 1 unit tall: drooping branch cards around a trunk
function spruce(seed, slim) {
  s = seed; const p = [], n = [], uv = [], ao = [], ix = [];
  const add = (v, nn, u, a) => { p.push(...v); n.push(...nn); uv.push(...u); ao.push(a); return p.length / 3 - 1; };
  for (let k = 0; k < 2; k++) for (let i = 0; i <= 5; i++) { const a = i / 5 * 6.283, r = k ? .001 : .013, i0 = add([Math.cos(a) * r, k * .97 - (k ? 0 : .04), Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], [-1, i / 5], .7); if (k && i) ix.push(i0 - 7, i0 - 6, i0, i0 - 7, i0, i0 - 1); }
  const N = 27;
  for (let w = 0; w < N; w++) {
    const t = w / (N - 1), y = .07 + .89 * t ** .92, len = (slim * (1 - y) ** .82 + .022) * (.86 + rnd() * .28), m = w > N - 5 ? 5 : 7, ph = rnd() * 6.28;
    for (let i = 0; i < m; i++) {
      const a = ph + i / m * 6.283 + (rnd() - .5) * .45, L = len * (.78 + rnd() * .4), c = Math.cos(a), d = Math.sin(a), up = .10 + .5 * t, dr = (.42 - .5 * t) * L, wd = L * .56 + .014, roll = (rnd() - .5) * 1.1, yy = y + (rnd() - .5) * .025; let q = -1;
      for (let j = 0; j <= 2; j++) { const e = j / 2, R = L * e, Y = yy + R * up * .4 - dr * e * e + (j === 2 ? L * .05 : 0);
        for (let k = -1; k <= 1; k += 2) { const sx = k * wd * (.9 - .1 * e), h = Y + k * roll * wd * .5; const id = add([c * R - d * sx, h, d * R + c * sx], new THREE.Vector3(c * .75, .55 + t * .3, d * .75).normalize().toArray(), [k * .5 + .5, 1 - e * .98], (.42 + .58 * e) * (.72 + .28 * y)); if (k > 0) { if (q >= 0) ix.push(q - 1, q, id, q - 1, id, id - 1); q = id; } } }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', f32(p, 3)); g.setAttribute('normal', f32(n, 3)); g.setAttribute('uv', f32(uv, 2)); g.setAttribute('ao', f32(ao, 1)); g.setIndex(ix); return g;
}
// a lowland broadleaf (lime, maple, beech): leaf sprays on a lumpy crown
function broadleaf(seed) {
  s = seed; const p = [], n = [], uv = [], ao = [], ix = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  const add = (P, N, u, w, o) => { p.push(...P); n.push(...N); uv.push(u, w); ao.push(o); return p.length / 3 - 1; };
  for (let k = 0; k < 2; k++) for (let i = 0; i <= 6; i++) { const t = i / 6 * 6.283, r = k ? .012 : .024, i0 = add([Math.cos(t) * r, k * .5 - (k ? 0 : .04), Math.sin(t) * r], [Math.cos(t), 0, Math.sin(t)], -1, i / 6, .6); if (k && i) ix.push(i0 - 8, i0 - 7, i0, i0 - 8, i0, i0 - 1); }
  const lobes = [[0, .62, 0, .20]]; for (let i = 0; i < 9; i++) { const t = i * 2.4, y = .36 + .055 * i; lobes.push([Math.cos(t) * .115, y, Math.sin(t) * .115, .115 + rnd() * .035]); } lobes.push([.01, .86, .02, .115]);
  for (const [cx, cy, cz, R] of lobes) for (let i = 0; i < 20; i++) { const z = 1 - 2 * (i + .5) / 20, t = i * 2.39996 + rnd(), q = Math.sqrt(1 - z * z); v.set(Math.cos(t) * q, z, Math.sin(t) * q); d.set(rnd() - .5, rnd() - .5, rnd() - .5).normalize(); a.crossVectors(v, d).normalize(); b.crossVectors(v, a).addScaledVector(v, (rnd() - .5) * .9).normalize(); const w = R * (.62 + rnd() * .3), c = [cx + v.x * R * .82, cy + v.y * R * .82, cz + v.z * R * .82], o = Math.min(1, .42 + .75 * Math.hypot(c[0], (c[1] - .6) * .8, c[2]) / .25) * (.72 + .28 * c[1]), N = v.clone().multiplyScalar(.6).add(new THREE.Vector3(c[0] * 2, .35 + (c[1] - .6), c[2] * 2)).normalize().toArray(); const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([e, g]) => add([c[0] + (a.x * e + b.x * g) * w, c[1] + (a.y * e + b.y * g) * w, c[2] + (a.z * e + b.z * g) * w], N, e * .5 + .5, g * .5 + .5, o)); ix.push(f[0], f[1], f[2], f[0], f[2], f[3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', f32(p, 3)); g.setAttribute('normal', f32(n, 3)); g.setAttribute('uv', f32(uv, 2)); g.setAttribute('ao', f32(ao, 1)); g.setIndex(ix); return g;
}
function leafSpray() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d'); s = 21;
  for (let i = 0; i < 240; i++) { const t = rnd() * 6.283, r = Math.sqrt(rnd()) * 104, k = rnd(); x.save(); x.translate(128 + Math.cos(t) * r, 128 + Math.sin(t) * r); x.rotate(rnd() * 6.283); x.fillStyle = `rgb(${70 + k * 62 | 0},${96 + k * 66 | 0},${38 + k * 30 | 0})`; x.beginPath(); x.ellipse(0, 0, 13 + rnd() * 5, 6.5 + rnd() * 3, 0, 0, 6.283); x.fill(); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
const PLACE = /* glsl */`
float kindOf(vec3 h, float y){ return fract(h.x*7.31+h.y*3.7) < max(.82*smoothstep(1150.,700.,alp(y)), uLeafy) ? 2. : step(.6, h.y); }
bool place(vec2 cell, out vec3 P, out float S, out vec3 h){
  h = hash3(cell + 17.3); vec2 p = (cell + .1 + .8*h.xy)*6.5; P = vec3(p.x, 0., p.y);
  if (h.z >= .94 || unseen(p, 40.) || inside(uW1, p, 100.) < 1.) return false;
  bool nr = inside(uW0, p, 250.) > .5; vec4 m = nr ? textureLod(uMa,vec3((p-uW0.xy)/uW0.z,0.), 0.) : textureLod(uMa,vec3((p-uW1.xy)/uW1.z,1.), 0.);
  if (m.b > .2 || uWild > .5 && nr && textureLod(uMb, vec3((p-uW0.xy)/uW0.z,0.),0.).a > .93) return false; float f = smoothstep(.25, .7, m.r); if (uWild > .5) { vec4 q = photo(p, vec2(12.,0.), vec2(0.,12.)); f = mix(f, smoothstep(.085,.045,dot(q.rgb,vec3(.3,.6,.1))) * smoothstep(.95,1.15,q.g/max(q.b,.001)) * smoothstep(.98,1.12,q.g/max(q.r,.001)), q.a); if (uWild < .9) f = max(smoothstep(.25,.7,m.r), f*.3); } float k = hash(cell*1.7+3.1);
  float y = nr ? hCub(uH0, uW0, p) : hLin(uH1, uW1, p); P.y = y - dot(p,p)*6.7e-8 - .15; if (uWild > .9 && y < 1.5) return false;
  float lone = .010*(1.-m.g)*smoothstep(1980.,1700.,alp(y)); if (h.z >= max(f*.94*smoothstep(2060.,1880.,alp(y)), lone)) return false;
  if (nr) { vec2 u = (p-uW0.xy)/uW0.z; if (m.a*25.5 < 3.2 || textureLod(uP0,u,0.).r*12.75 < 1.9 || textureLod(uMb,vec3(u,0.),0.).r > .06) return false; }
  S = mix(12., 27., k*k*.6+h.x*.4) * mix(1., .42, smoothstep(1500., 1980., alp(y))); return true;
}
vec3 leafLight(vec3 alb, vec3 n, vec3 P, float ao, float sm){
  vec3 V = normalize(P-uCam); float nl = clamp(dot(n,uSun)*.72+.28,0.,1.), sh = shadeAt(P)*cloudShadow(P)*sm;
  return alb*(uSunC*nl*sh*mix(.45,1.,ao) + ambient(n)*ao + uSunC*sh*pow(max(dot(V,uSun),0.),5.)*.55*ao);
}`;
const TINT = `vec3 tint(vec3 h, float k){ return mix(vec3(.50,.68,.62), vec3(.80,.84,.62), h.y*.6+h.z*.4) * mix(.72,1.12,k); }`;
const cells = n => { const a = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { a[i * 2] = i % n - (n >> 1); a[i * 2 + 1] = (i / n | 0) - (n >> 1); } return new THREE.InstancedBufferAttribute(a, 2); };
const inst = (g, n) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setAttribute('aC', cells(n)); q.instanceCount = n * n; return q; };
const mesh = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; return o; };
const NEAR = 92;

export class Flora {
  constructor(r, scene, shadowScene) {
    W.needles.generateMipmaps = true; W.needles.minFilter = THREE.LinearMipmapLinearFilter; W.needles.needsUpdate = true;
    const kinds = [spruce(11, .225), spruce(77, .18), broadleaf(5)], spray = leafSpray(), leaves = kinds.map((_, i) => ({ uLeaf: { value: i === 2 ? spray : W.needles } }));
    // bake both spruces into an impostor atlas (albedo+alpha, normal+occlusion)
    const A = [0, 1].map(() => new THREE.WebGLRenderTarget(1536, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 })), cam = new THREE.Camera();
    [0, 1].forEach(pass => {
      const sc = new THREE.Scene(); kinds.forEach((g, i) => { const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...leaves[i], uX: { value: i } }, vertexShader: 'attribute float ao; varying vec2 vU; varying vec3 vN; varying float vA; uniform float uX; void main(){ vU=uv; vN=normal; vA=ao; vec3 p=position; gl_Position=vec4(p.x/.25*.32+(uX-1.)*2./3., (p.y+.03)/1.05*2.-1., -p.z, 1.); }',
        fragmentShader: `uniform sampler2D uLeaf; varying vec2 vU; varying vec3 vN; varying float vA; void main(){ vec4 c = vU.x < -.5 ? vec4(.16,.11,.08,1.) : texture2D(uLeaf,vU); if(c.a<.35) discard; ${pass ? 'gl_FragColor=vec4(normalize(vN)*.5+.5,vA);' : 'gl_FragColor=vec4(c.rgb,1.);'} }` }); sc.add(mesh(g, m)); });
      r.setClearColor(pass ? 0x80c080 : 0x2c3a17, 0); r.setRenderTarget(A[pass]); r.clear(); r.render(sc, cam);
    });
    r.setClearColor(0, 1);
     const uB = { value: new THREE.Vector2() }; this.uB = uB;
    kinds.forEach((g, i) => {
      const vs = /* glsl */`attribute vec2 aC; attribute float ao; uniform vec2 uB; varying vec2 vU; varying vec3 vN,vW,vH,vP; varying float vA,vK;` + PLACE + /* glsl */`void main(){
        vec2 cell = uB+aC; vec3 P,h; float S; gl_Position = vec4(2.,2.,2.,1.); if (!place(cell,P,S,h) || kindOf(h,P.y) != ${i}. || distance(P,uCam) > ${NEAR}.) return;
        float a = h.x*40., c = cos(a), s = sin(a); mat2 R = mat2(c,s,-s,c); ${i === 2 ? 'S *= .82;' : ''} vec3 p = position*S; p.xz = R*p.xz; vN = normal; vN.xz = R*vN.xz;
        float w = position.y*position.y; p.xz += vec2(sin(uT*1.1+h.x*9.), cos(uT*.9+h.y*9.))*w*S*.006*uWind; p.y += sin(uT*2.3+h.z*20.+position.x*30.)*.02*uWind*ao;
        vU = uv; vA = ao; vW = P+p; vH = h; vK = position.y; vec4 q = photo(P.xz, vec2(30.,0.), vec2(0.,30.)); vP = mix(vec3(1.), q.rgb/max(dot(q.rgb,vec3(.3,.6,.1)),.004), q.a*.6); gl_Position = project(vW); }`;
      const col = 'uniform sampler2D uLeaf; varying vec2 vU; varying vec3 vN,vW,vH,vP; varying float vA,vK;';
      const o = { side: THREE.DoubleSide, surf: true, uniforms: { ...leaves[i], uB } };
      const m = material(vs, col + PLACE + TINT + /* glsl */`void main(){
        vec4 lf = texture(uLeaf,vU); float fw = max(fwidth(lf.a),.001); vec4 c = vU.x < -.5 ? vec4(.17,.12,.09,1.) : lf; if (vU.x > -.5) { ${i === 2 ? 'fw *= 1.; c.a -= .33*uSnow;' : ''} c.a = (c.a-.42)/fw+.5; if (c.a < .4) discard; c.rgb = pow(c.rgb,vec3(2.15))*.80*tint(vH,vK); c.rgb = mix(c.rgb, vec3(dot(c.rgb,vec3(.3,.6,.1))), .28); c.rgb = mix(c.rgb, dot(c.rgb,vec3(.3,.6,.1))*vP, step(.001,abs(vP.g-1.))*.75); ${i === 2 ? 'c.rgb = mix(c.rgb*vec3(.42,.44,.40), vec3(.075,.058,.045), uSnow);' : ''} }
        vec3 n = normalize(vN); float sm = shadowMap(vW+n*.15, .5); float sn = snowAt(vW, vec3(0.,1.,0.))*smoothstep(.25,.95,n.y*.55+vA*.5+hash(floor(vU*22.)+floor(vW.xz))*.35)*step(-.5,vU.x);
        gl_FragColor = vec4(aerial(leafLight(mix(c.rgb, vec3(.80,.83,.88), sn*.58), n, vW, vA*mix(1.,1.15,sn), sm), vW), clamp(c.a,0.,1.)); }`, { ...o, alphaToCoverage: true });
      const geo = inst(g, 30); scene.add(mesh(geo, m, 1));
      shadowScene.add(mesh(geo, material(vs, col + PLACE + 'void main(){ float a = texture(uLeaf,vU).a; if (vU.x > -.5 && a < .45) discard; gl_FragColor = vec4(1.); }', { ...o, defines: { SHADOW: '' } })));
    });
    // impostors on nested lattices of 8, 16 and 32 m, so a tree never jumps when the ring changes
    const quad = new THREE.PlaneGeometry(1, 1); this.rings = [[1, 190, 610], [2, 206, 1330], [4, 230, 2950]].map(([k, n, R]) => {
      const u = { value: new THREE.Vector2() }, m = material(/* glsl */`attribute vec2 aC; uniform vec2 uB; varying vec2 vU; varying vec3 vW,vH,vX,vZ,vP; varying float vK,vB;` + PLACE + /* glsl */`void main(){
        vec2 cell = (uB+aC)*${k}.; gl_Position = vec4(2.,2.,2.,1.); { float q = distance((cell+.5)*6.5, uCam.xz); if (q > ${R}. + 9.) return; } ${k < 4 ? `if (mod(cell.x,${k * 2}.) + mod(cell.y,${k * 2}.) < .5) return;` : ''}
        vec3 P,h; float S; if (!place(cell,P,S,h)) return; float d = distance(P,uCam); float kd = kindOf(h,P.y); if (kd > 1.5) S *= .82; vB = kd > 1.5 ? 1. : 0.; if (d < ${NEAR}. || d > ${R}.) return; S *= smoothstep(${R}.,${Math.round(R * .72)}.,d) * (1.+smoothstep(500.,3000.,d)*.45);
        vec3 v = normalize(uCam-P), x = normalize(vec3(v.z,0.,-v.x)), up = normalize(mix(vec3(0.,1.,0.), cross(v,x), .75*smoothstep(.35,.95,v.y))); vX = x; vZ = cross(x,vec3(0.,1.,0.));
        vK = uv.y; vec3 p = x*position.x*S*.52 + up*((position.y+.5)*1.05-.03)*S; vU = vec2((uv.x+kindOf(h,P.y))/3., uv.y); vW = P+p; vH = h; vec4 q = photo(P.xz, vec2(30.,0.), vec2(0.,30.)); vP = mix(vec3(1.), q.rgb/max(dot(q.rgb,vec3(.3,.6,.1)),.004), q.a*.6); gl_Position = project(vW); }`,
        'uniform sampler2D uA,uN; varying vec2 vU; varying vec3 vW,vH,vX,vZ,vP; varying float vK,vB;' + PLACE + TINT + /* glsl */`void main(){
        vec4 c = texture(uA,vU); c.a -= .25*uSnow*vB; vec4 q = texture(uN,vU); float a = (c.a-.38)/max(fwidth(c.a),.02)+.5; if (a < .35) discard; vec3 l = q.rgb*2.-1., n = normalize(vX*l.x+vec3(0.,l.y,0.)+vZ*l.z*-1.);
        vec3 alb = pow(c.rgb/max(c.a,.3),vec3(2.15))*.80*tint(vH,vK); alb = mix(alb, vec3(dot(alb,vec3(.3,.6,.1))), .28); alb = mix(alb, mix(alb*vec3(.42,.44,.40), vec3(.075,.058,.045), uSnow), vB); alb = mix(alb, dot(alb,vec3(.3,.6,.1))*vP, step(.001,abs(vP.g-1.))*.75); float sn = snowAt(vW,vec3(0.,1.,0.))*smoothstep(.35,.95,q.a+hash(floor(vU*90.))*.3);
        gl_FragColor = vec4(aerial(leafLight(mix(alb,vec3(.80,.83,.88),sn*.82), n, vW, q.a, 1.), vW), clamp(a,0.,1.)); }`,
        { surf: true, side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { uB: u, uA: { value: A[0].texture }, uN: { value: A[1].texture } } });
      const o = mesh(inst(quad, n), m, 2); scene.add(o); return { u, k, o };
    });
    this.grass(scene); this.boulders(scene, shadowScene);
  }
  grass(scene) {
    s = 3; const p = [], q = [], ix = [];                // a tuft of five bent blades
    for (let b = 0; b < 6; b++) { const a = rnd() * 6.28, r = rnd() * .17, h = .55 + rnd() * .6, x = Math.cos(a * 3) * r, z = Math.sin(a * 3) * r, w = .0055 + rnd() * .004; for (let j = 0; j < 4; j++) { const t = j / 3, l = t * t * h * .55; for (let k = j < 3 ? -1 : 0; k <= (j < 3 ? 1 : 0); k += 2) { p.push(x - Math.sin(a) * w * k * (1 - t * .6), t * h * (1 - .22 * t), z + Math.cos(a) * w * k * (1 - t * .6)); q.push(t, a, l); } }
      const o = b * 7; ix.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 5, o + 2, o + 5, o + 4, o + 4, o + 5, o + 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', f32(p, 3)); g.setAttribute('aB', f32(q, 3)); g.setIndex(ix);
    const common = sp => /* glsl */`attribute vec2 aC; uniform vec2 uB; uniform float uR;
      bool spot(out vec3 P, out vec3 h, out float k){ vec2 cell = uB+aC; h = hash3(cell+5.7); vec2 p = (cell+h.xy)*${sp}; P = vec3(p.x,0.,p.y); k = 0.; float d = distance(p,uCam.xz); if (d > uR || unseen(p, 3.) || inside(uW0,p,60.) < 1.) return false;
        vec2 u = (p-uW0.xy)/uW0.z; vec4 m = textureLod(uMa,vec3(u,0.),0.); float tr = textureLod(uP0,u,0.).r*12.75; vec2 sl = textureLod(uN0,u,0.).rg;
        if (m.b > .2 || m.a*25.5 < 3.4) return false; vec4 bt = textureLod(uMb,vec3(u,0.),0.); if (bt.r > .10 || bt.a > .3 || bt.b > .045 && bt.b < .065) return false;
        k = (1.-smoothstep(uR*.55,uR,d))*smoothstep(.75,1.7,tr+(h.z-.5)*.7)*(1.-.75*smoothstep(.45,.8,m.g))*(1.-.65*smoothstep(.4,.8,m.r))*(1.-smoothstep(.75,1.3,length(sl)));
        P.y = groundNear(p); k *= 1.-snowAt(P,vec3(0.,1.,0.)); return k > .04; }`;
    this.gu = { uB: { value: new THREE.Vector2() }, uR: { value: 24 } };
    this.gmat = material(common('.22') + /* glsl */`attribute vec3 aB; varying vec3 vW,vC,vN; varying float vT; void main(){
      gl_Position = vec4(2.,2.,2.,1.); vec3 P,h; float k; if (!spot(P,h,k)) return; float a = h.z*6.28, c = cos(a), s = sin(a), pt = texture(uNz,P.xz/23.).a;
      float H = mix(.16,.42,h.y*h.y)*(.55+.95*pt)*k; vec3 p = vec3(position.x, position.y*H, position.z); p.xz += vec2(cos(aB.y),sin(aB.y))*aB.z*H; p.xz = mat2(c,s,-s,c)*p.xz*vec2(mix(.7,1.2,pt));
      float t = aB.x, wv = texture(uNz,P.xz/70.-vec2(uT*.045*uWind,uT*.02)).g; p.xz += normalize(vec2(1.,.4))*(wv-.35)*t*t*H*(.55+.6*uWind); 
      vec3 g = grassTint(P.xz,P.y); vC = mix(g*.62, g*mix(vec3(1.35,1.42,1.1),vec3(1.9,1.65,1.0),step(.72,fract(aB.y*.37+h.x))*.8), t); vT = t; vN = normalize(vec3(-s*.35,1.,c*.35)+vec3(cos(aB.y),0.,sin(aB.y))*.35); vW = P+p; gl_Position = project(vW); }`,
      /* glsl */`varying vec3 vW,vC,vN; varying float vT; void main(){ vec3 V = normalize(vW-uCam); float sh = shadeAt(vW)*cloudShadow(vW)*shadowMap(vW,.7);
        vec3 c = vC*(uSunC*(max(dot(normalize(vN),uSun),0.)*.85+.15)*sh + ambient(vec3(0,1,0))*(.35+.65*vT) + uSunC*sh*pow(max(dot(V,uSun),0.),4.)*.8*vT) * (1.-uWet*.25);
        gl_FragColor = vec4(aerial(c,vW),1.); }`, { surf: true, side: THREE.DoubleSide, uniforms: this.gu });
    this.gbase = g; this.gmesh = mesh(inst(g, 170), this.gmat, 1); scene.add(this.gmesh);
    // alpine flowers
    this.fu = { uB: { value: new THREE.Vector2() }, uR: { value: 30 } };
    const fq = new THREE.PlaneGeometry(1, 1); this.fmesh = mesh(inst(fq, 70), material(common('.8') + /* glsl */`varying vec2 vU; varying vec3 vW,vC; varying float vK; void main(){
      gl_Position = vec4(2.,2.,2.,1.); vec3 P,h; float k; if (!spot(P,h,k) || k < .3) return; float pt = texture(uNz,P.xz/33.+.4).r; if (h.x > smoothstep(.35,.75,pt)*.9) return;
      float r = mix(.011,.021,h.y), sp = floor(fract(pt*7.+h.z*1.6)*4.); vC = sp < 1. ? vec3(.86,.60,.03) : sp < 2. ? vec3(.85,.85,.82) : sp < 3. ? vec3(.13,.12,.62) : vec3(.62,.12,.42); vK = sp;
      vec3 v = normalize(uCam-P), n = normalize(vec3(0.,1.,0.)*.8+v*.6), x = normalize(cross(vec3(0.,0.,1.),n)), y = cross(n,x); vec3 q = P+vec3(0.,mix(.10,.26,h.y)*k,0.); q.xz += vec2(.02)*sin(uT*2.+h.x*9.)*uWind; r *= 1.+distance(P,uCam)*.05;
      vU = uv*2.-1.; vW = q+(x*position.x+y*position.y)*2.*r; gl_Position = project(vW); }`,
      /* glsl */`varying vec2 vU; varying vec3 vW,vC; varying float vK; void main(){ float r = length(vU), a = atan(vU.y,vU.x), p = .62+.36*abs(cos(a*(vK<1.?4.:2.5))); if (r > p) discard; vec3 c = mix(vK>2.5?vec3(.5,.1,.3):vec3(.8,.5,.04), vC, smoothstep(.18,.26,r))*(.6+.4*r);
        gl_FragColor = vec4(aerial(c*(uSunC*.8*shadeAt(vW)*cloudShadow(vW)*shadowMap(vW,.7)+ambient(vec3(0,1,0))),vW),1.); }`, { surf: true, side: THREE.DoubleSide, uniforms: this.fu }), 1); scene.add(this.fmesh);
  }
  // limestone boulders lying about the alp
  boulders(scene, shadowScene) {
    const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position, v = new THREE.Vector3(), n3 = (x, y, z) => Math.sin(x * 2.1 + y * 1.3) * Math.cos(z * 1.9 - x * .7) + .5 * Math.sin(y * 4.3 + z * 3.1 + 1) + .3 * Math.sin(x * 7.7 - z * 6.1);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); const f = Math.max(Math.abs(v.x + .2 * v.y), Math.abs(v.y * 1.1), Math.abs(v.z - .3 * v.x)); v.multiplyScalar((.72 / f * .55 + .45) * (1 + .13 * n3(v.x, v.y, v.z))); P.setXYZ(i, v.x, v.y * .72, v.z); }
    g.deleteAttribute('normal'); g.deleteAttribute('uv'); const q = new Map(); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(a => a.toFixed(3)).join(), t = q.get(k) || new THREE.Vector3(); t.add(v.fromBufferAttribute(N, i)); q.set(k, t); } for (let i = 0; i < P.count; i++) { const t = q.get([P.getX(i), P.getY(i), P.getZ(i)].map(a => a.toFixed(3)).join()); v.copy(t).normalize(); N.setXYZ(i, v.x, v.y, v.z); }
    const u = this.bu = { uB: { value: new THREE.Vector2() } }, vs = /* glsl */`attribute vec2 aC; uniform vec2 uB; varying vec3 vW,vN,vO; varying float vS; void main(){ gl_Position = vec4(2.,2.,2.,1.); vec2 cell = uB+aC; vec3 h = hash3(cell+91.); vec2 p = (cell+h.xy)*7.; float d = distance(p,uCam.xz); if (d > 130. || unseen(p, 4.) || inside(uW0,p,60.) < 1.) return;
      vec2 t = (p-uW0.xy)/uW0.z; vec4 m = textureLod(uMa,vec3(t,0.),0.); if (m.b > .2 || m.a*25.5 < 4. || textureLod(uP0,t,0.).r*12.75 < 1.6+h.x || textureLod(uMb,vec3(t,0.),0.).r > .06) return; float k = texture(uNz,p/140.).g; if (h.z > (.02+.32*m.g+.22*smoothstep(.55,.8,k))*smoothstep(900.,1500.,alp(hLin(uH0,uW0,p)))) return;
      float r = hash(cell+4.), S = mix(.10,.95,r*r*r)*smoothstep(130.,95.,d), a = h.x*50., c = cos(a), s = sin(a); mat2 R = mat2(c,s,-s,c); vec3 q = position*vec3(1.+h.y*.6,.75+.5*h.x,1.)*S; q.xz = R*q.xz; vN = normal; vN.xz = R*vN.xz; vW = vec3(p.x, groundNear(p)+S*.16, p.y)+q; vO = q+h*9.; vS = S; gl_Position = project(vW); }`;
    const ge = inst(g, 38); this.bmesh = mesh(ge, material(vs, /* glsl */`uniform sampler2DArray uCol,uNor; varying vec3 vW,vN,vO; varying float vS; void main(){ vec3 n = normalize(vN), w = pow(abs(n),vec3(4.)); w /= w.x+w.y+w.z; vec3 p = vO/1.7;
      vec3 c = (texture(uCol,vec3(p.zy,3.)).rgb*w.x+texture(uCol,vec3(p.xz,3.)).rgb*w.y+texture(uCol,vec3(p.xy,3.)).rgb*w.z)*vec3(1.5,1.46,1.42), b = (texture(uNor,vec3(p.zy,2.)).rgb*w.x+texture(uNor,vec3(p.xz,2.)).rgb*w.y+texture(uNor,vec3(p.xy,2.)).rgb*w.z)*2.-1.; n = normalize(n+vec3(b.x,b.y*.3,b.y)*.8);
      c = mix(c, grassTint(vW.xz,vW.y)*.8, smoothstep(.6,.95,n.y)*smoothstep(.45,.7,texture(uNz,vO.xz/3.).r)*.7); c = mix(c, vec3(.84,.87,.91), snowAt(vW,vec3(0,1,0))*smoothstep(.25,.6,n.y)); c *= 1.-uWet*.4; float nl = max(dot(n,uSun),0.);
      gl_FragColor = vec4(aerial(c*(uSunC*nl*shadeAt(vW)*cloudShadow(vW)*shadowMap(vW+n*.04,nl)+ambient(n)*.85),vW),1.); }`, { surf: true, uniforms: u }), 1); scene.add(this.bmesh); this.bsh = mesh(ge, material(vs, 'varying vec3 vW,vN,vO; varying float vS; void main(){ gl_FragColor = vec4(1.); }', { surf: true, uniforms: u, defines: { SHADOW: '' } })); shadowScene.add(this.bsh);
  }
  quality(q) { const n = [100, 185, 260][q]; this.gmesh.geometry = inst(this.gbase, n); this.gu.uR.value = n * .22 * .62; this.gn = n; }
  update(cam, fwd, agl) {
    this.uB.value.set(Math.floor(cam.x / 6.5), Math.floor(cam.z / 6.5));
    for (const r of this.rings) r.u.value.set(Math.floor(cam.x / 6.5 / r.k), Math.floor(cam.z / 6.5 / r.k));
    this.bu.uB.value.set(Math.floor(cam.x / 7), Math.floor(cam.z / 7)); this.bmesh.visible = this.bsh.visible = agl < 120;
    const f = Math.hypot(fwd.x, fwd.z) || 1, R = this.gu.uR.value, o = R * .55; this.gu.uB.value.set(Math.round((cam.x + fwd.x / f * o) / .22), Math.round((cam.z + fwd.z / f * o) / .22));
    this.fu.uB.value.set(Math.round((cam.x + fwd.x / f * 14) / .8), Math.round((cam.z + fwd.z / f * 14) / .8));
    this.gmesh.visible = this.fmesh.visible = agl < 14 && U.uSnow.value < .97;
  }
}

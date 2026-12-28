import * as THREE from 'three';
import { U, W, material, heightAt, floorAt } from './world.js';
import { Kit, solo } from './kit.js';
import { hands, pilot } from './people.js';
const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const plain = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };

/* ---------- buildings: real footprints, chalet architecture in the shader ---------- */
export function buildings(scene, shadowScene) {
  const p = [], k = [], ix = []; const q = (a, part) => { const o = p.length / 3; a.forEach(v => { p.push(...v); k.push(part); }); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  // y: 0 ground, 1 eaves, 2 ridge
  q([[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], 0); q([[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], 0); q([[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], 1); q([[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], 1);
  for (const x of [1, -1]) { const o = p.length / 3; p.push(x, 1, 1, x, 1, -1, x, 2, 0); k.push(1, 1, 1); ix.push(o, o + 1, o + 2); }
  for (const z of [1, -1]) { q([[-1, 1, z], [1, 1, z], [1, 2, 0], [-1, 2, 0]], 2); q([[-1, 1, z], [1, 1, z], [1, 1, z], [-1, 1, z]], 3); for (const x of [1, -1]) q([[x, 1, z], [x, 2, 0], [x, 2, 0], [x, 1, z]], 4); }
  const b = W.meta.buildings, bs = W.meta.bs || 6, n = b.length / bs, cell = new Map(), pos = f32(p, 3), aK = f32(k, 1);
  for (let i = 0; i < n; i++) {
    let [x, z, w, d, a, t, sty = 0, H = 0] = b.slice(i * bs, i * bs + bs); if (bs === 8) { x /= 10; z /= 10; } w /= 10; d /= 10; H /= 10; if (sty === 1 && d < 16 && w > d * 1.15) { [w, d] = [d, w]; a += 90; }   // Bernese terraces: ridge along the street
    if (W.kit && Kit.claim(x, z, w, d, a)) continue; const an = a * Math.PI / 180, c = Math.cos(an), s = Math.sin(an), ar = w * d, r = (i * .61803) % 1; let y = 1e9; for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]]) y = Math.min(y, heightAt(x + c * u * w / 2 - s * v * d / 2, z + s * u * w / 2 + c * v * d / 2));
    const flat = sty === 4 ? r > .42 || H > 13 : y < 1300 && ar > (sty === 1 ? 1600 : 420) && (sty === 2 || r > .35);
    if (!H) H = sty === 1 ? (ar < 60 ? 8 : 13.5 + r * 3.5) : sty === 2 ? (ar < 60 ? 3 : ar < 200 ? 7 + 3 * r : 9.5 + 6 * r) : ar < 45 ? 2.6 : Math.min(y > 1300 ? 5.6 : 99, Math.min(11, Math.max(2.7, 2.6 + Math.sqrt(ar) * .27)) * (.92 + .33 * r));
    const key = Math.floor(x / 768) + ',' + Math.floor(z / 768); let g = cell.get(key); if (!g) cell.set(key, g = { A: [], S: [], x: 0, y: 0, z: 0 }); g.A.push(x, y, z, an); g.S.push(w, d, H, r * .999 + sty + (flat ? 8 : 0)); g.x += x; g.y += y; g.z += z;
  }
  const vs = /* glsl */`attribute float aK; attribute vec4 aA,aS; varying vec3 vW,vL; varying float vK; varying vec4 vS; varying vec2 vG; varying float vB,vT; void main(){
    vec3 c0 = aA.xyz; float dd = distance(c0,uCam); gl_Position = vec4(2.,2.,2.,1.); if (dd > 9000.) return;
    float code = floor(aS.w), flat_ = step(8.,code), H = aS.z; vT = mod(code,8.); vB = flat_; float old = step(.5,vT)*step(vT,1.5), urb = step(1.5,vT)*step(vT,2.5)+step(3.5,vT); float pit = min(mix(mix(.44,.95,old)+urb*.14,.03,flat_), 9./(aS.y*.5)), ov = mix(min(mix(mix(1.3,.7,old),.5,urb),aS.y*.16),.15,flat_);
    vec2 h = aS.xy*.5; vec3 q = vec3(position.x*h.x, 0., position.z*h.y); float rid = H + h.y*pit;
    q.y = position.y < .5 ? -4. : position.y < 1.5 ? H : rid; vL = vec3(q.x, q.y, q.z);
    if (aK > 1.5) { q.x = position.x*(h.x+ov); q.z = position.z*(h.y+ov); q.y = (position.y < 1.5 ? H-ov*pit : rid)+.28; if (aK > 2.5) { int v = gl_VertexID % 4; if (aK < 3.5 ? v < 2 : v < 2) q.y -= .3; } }
    float c = cos(aA.w), s = sin(aA.w); vW = c0 + vec3(c*q.x-s*q.z, q.y, s*q.x+c*q.z); vK = aK; vS = vec4(aS.xyz,fract(aS.w)); vG = vec2(H,rid); gl_Position = project(vW); }`;
  const va = 'varying vec3 vW,vL; varying float vK; varying vec4 vS; varying vec2 vG; varying float vB,vT;';
  bMat ||= material(vs, va + /* glsl */`void main(){
    vec3 n = normalize(cross(dFdx(vW),dFdy(vW))); if (dot(n,uCam-vW) < 0.) n = -n; float r = vS.w, big = vB, D = distance(vW,uCam); vec3 c; float glow = 0.;
    bool old = vT > .5 && vT < 1.5, vn = vT > 3.5, urb = vT > 1.5 && vT < 2.5 || vn, vil = vT > 2.5 && !vn; float near = 1.-smoothstep(250.,1100.,D);
    vec3 wood = mix(vec3(.105,.052,.024), vec3(.26,.145,.070), fract(r*7.3)), white = mix(vec3(.62,.59,.53), vec3(.70,.64,.50), fract(r*3.1));
    if (urb || vil) { float k = fract(r*17.3); white = k < .3 ? vec3(.62,.60,.55) : k < .5 ? vec3(.62,.52,.35) : k < .64 ? vec3(.50,.36,.24) : k < .8 ? vec3(.47,.47,.44) : vec3(.56,.44,.37); if (big > .5) white = mix(vec3(.42), vec3(.55,.53,.49), fract(r*5.1)); }
    if (vn) { float k = fract(r*17.3); white = k < .34 ? vec3(.66,.64,.58) : k < .5 ? vec3(.68,.56,.30) : k < .62 ? vec3(.34,.52,.50) : k < .74 ? vec3(.62,.40,.30) : k < .86 ? vec3(.42,.50,.60) : vec3(.50,.49,.46); white *= .82+.3*fract(r*41.); }
    if (old) white = mix(vec3(.285,.295,.215), vec3(.40,.375,.275), fract(r*3.1));                  // Bernese sandstone
    if (vK < 1.5) {
      float u = vK < .5 ? vL.x+vS.x*.5 : vL.z+vS.y*.5, w = vK < .5 ? vS.x : vS.y, y = vL.y; float barn = step(vS.x*vS.y,70.)*step(.4,r)*(urb||old?0.:1.);
      float st = old||urb ? 99. : mix(2.5, 99., max(step(vil?.35:.72,fract(r*5.7)),big)); c = y < st ? white : wood*(.72+.28*smoothstep(.0,.25,abs(fract(y*5.2)-.5)))*(.85+.3*hash(floor(vec2(y*5.2,r*99.)))); if (barn > .5) c = wood*.8*(.7+.3*smoothstep(0.,.2,abs(fract(u*3.4)-.5)));
      float fh = old ? 3.15 : urb ? 2.9 : 2.65, sp = old ? 2.15 : urb ? 2.9 : 2.7, nw = max(1.,floor(w/sp)); vec2 q = vec2(fract(u/w*nw)-.5, fract(y/fh)-.52)*vec2(w/nw,fh); vec2 id = vec2(floor(u/w*nw),floor(y/fh));
      vec2 hw = old ? vec2(.50,.92) : urb ? vec2(.62,.70) : vec2(.48,.62); float on = step(old ? 3.9 : 0.,y)*step(y,vG.x-.3)*(1.-barn); vec2 e = abs(q)-hw; float win = on*step(max(e.x,e.y),0.), fr = on*step(max(e.x,e.y),old?.13:.09)-win, sh_ = on*step(abs(abs(q.x)-hw.x-.30),.22)*step(abs(q.y),hw.y+.04)*step(big,.5)*(vn?0.:urb?step(.45,fract(r*23.)):1.);
      vec3 shc = old ? mix(vec3(.10,.15,.11), vec3(.16,.17,.15), step(.5,fract(r*11.))) : mix(vec3(.05,.13,.06), vec3(.28,.04,.03), step(.6,fract(r*11.))), wall = c;
      c = mix(c, shc, sh_); c = mix(c, old ? white*1.25 : vec3(.75), fr);
      if (win > .5) { vec3 V = normalize(vW-uCam); c = vec3(.02); float lit = step(.45,hash(id+r*50.)); glow = lit*(uNight+uOver*.12); c += .25*sky(reflect(V,n))/max(uAmbT+uSunC*.3,vec3(.02))*.35; }
      c = mix(mix(wall, vec3(.09,.10,.11), on*(old?.24:.20)), c, near); glow = mix(on*(uNight+uOver*.12)*.12, glow, near);
      if (old && y < 3.9 && vK < .5) { float aw = 3.7, x = (fract(u/aw)-.5)*aw, arch = step(abs(x),1.35)*step(y, 2.0+sqrt(max(0.,1.82-x*x))); c = mix(c, vec3(.022,.020,.018), arch*.93); glow = max(glow, arch*uNight*.55*smoothstep(3.4,.4,y)); }        // the Lauben arcades
      if (old) c *= .93+.07*step(.06,fract(y/fh+.02));
      c *= mix(.55,1.,smoothstep(0.,1.4,vG.x+.4-y)*.5+.5);
    } else { float k = fract(r*13.7); vec3 tile = old ? mix(vec3(.235,.100,.055), vec3(.165,.080,.052), k) : urb||vil ? (k < .55 ? mix(vec3(.24,.095,.055), vec3(.17,.082,.055), k*1.8) : vec3(.10,.085,.078)) : mix(vec3(.13,.065,.045), vec3(.085,.08,.08), step(.45,k));
      c = tile*(.75+.4*mix(.5,hash(floor(vec2(vL.x*3.,(vW.y)*7.))+r),near))*(.85+.15*mix(.85,step(.15,fract(vW.y*7.)),near)); if (big > .5) c = mix(vec3(.24), vec3(.12,.15,.08), step(.7,k)); if (vn) c = (big > .5 ? mix(vec3(.30,.29,.27), vec3(.40,.17,.10), step(.72,k)) : k < .4 ? vec3(.30,.125,.075) : k < .62 ? vec3(.15,.21,.27) : k < .8 ? vec3(.33,.34,.34) : vec3(.13,.21,.18))*(.8+.35*mix(.5,hash(floor(vec2(vL.x*1.6,vL.z*2.))+r),near)); if (vK > 2.5) c = old||urb ? white*.8 : wood*1.1; }
    if (vK < 2.5) { float sn = snowAt(vW, vec3(0.,1.,0.))*smoothstep(.35,.7,n.y); c = mix(c, vec3(.84,.87,.91), sn); }
    c *= 1.-uWet*.3; float nl = max(dot(n,uSun),0.), sm = D < 400. ? shadowMap(vW+n*.12,nl) : 1.;
    vec3 col = c*(uSunC*nl*shadeAt(vW)*cloudShadow(vW)*sm + ambient(n)*.85) + glow*vec3(1.,.56,.22)*.055;
    gl_FragColor = vec4(aerial(col,vW),1.); }`, { surf: true, side: THREE.DoubleSide });
  bSh ||= material(vs, va + 'void main(){ gl_FragColor = vec4(1.); }', { defines: { SHADOW: '' }, side: THREE.DoubleSide });
  const out = [];
  for (const c of cell.values()) {                      // 768 m chunks so that a city can be culled
    const m = c.A.length / 4, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pos); g.setAttribute('aK', aK); g.setIndex(ix); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(c.A), 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(c.S), 4)); g.instanceCount = m;
    const o = new THREE.Vector3(c.x / m, c.y / m, c.z / m); g.boundingSphere = new THREE.Sphere(o, 760); const a = new THREE.Mesh(g, bMat), h = plain(g, bSh); scene.add(a); shadowScene.add(h); out.push({ a, h, o });
  }
  return { update(cam, far) { for (const c of out) { const d = c.o.distanceTo(cam); c.a.visible = d < far; c.h.visible = d < 900; } } };
}
let bMat, bSh;

/* ---------- painted solids for cableway, bicycle and aeroplane ---------- */
export const paint = (g, hex, gloss = .15) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, gloss], i * 4); g.setAttribute('aCol', new THREE.BufferAttribute(a, 4)); return g; };
export function merge(list) { const o = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['aCol', 4]]) { const t = list.reduce((s, g) => s + g.attributes[k].array.length, 0), a = new Float32Array(t); let i = 0; for (const g of list) { a.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, n)); } return o; }
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
export const rod = (a, b, r, s = 10) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), s); return g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
let solidM, solidS; const VS = 'attribute vec4 aCol; varying vec4 vC; varying vec3 vN,vW; void main(){ vC = aCol; vN = mat3(modelMatrix)*normal; vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = project(vW); }';
export const solid = () => solidM ||= material(VS, /* glsl */`varying vec4 vC; varying vec3 vN,vW; void main(){ vec3 n = normalize(vN), V = normalize(vW-uCam); if (dot(n,V) > 0.) n = -n; float nl = max(dot(n,uSun),0.), sh = shadeAt(vW)*cloudShadow(vW)*shadowMap(vW+n*.02,nl), F = .04+.96*pow(1.-max(dot(-V,n),0.),5.);
  vec3 c = vC.rgb*(uSunC*nl*sh+ambient(n)); vec3 H = normalize(uSun-V); c += vC.a*(F*2.2*sky(reflect(V,n)) + uSunC*sh*pow(max(dot(n,H),0.),mix(20.,300.,vC.a))*vC.a*3.); gl_FragColor = vec4(aerial(c,vW),1.); }`, { side: THREE.DoubleSide });
const solidShadow = () => solidS ||= material(VS, 'varying vec4 vC; varying vec3 vN,vW; void main(){ gl_FragColor = vec4(1.); }', { defines: { SHADOW: '' }, side: THREE.DoubleSide });
export const put = (g, scene, sh) => { const m = plain(g, solid()); scene.add(m); if (sh) { m.sh = plain(g, solidShadow()); m.sh.matrixAutoUpdate = false; m.sh.onBeforeRender = () => {}; sh.add(m.sh); } return m; };

/* ---------- Beatenberg–Niederhorn cableway on its surveyed line ---------- */
export class Cableway {
  constructor(scene, sh, L, kind) {                    // kind: group (Niederhorn), jig (two big cabins), loop (circulating gondolas)
    this.kind = kind; const pts = L.map(([x, z], i) => new THREE.Vector3(x, heightAt(x, z) + (i === 0 || i === L.length - 1 ? 7 : kind === 'jig' ? 30 : 15), z)), solids = [], cab = [];
    this.pts = pts; this.len = [0]; for (let i = 1; i < pts.length; i++) this.len.push(this.len[i - 1] + pts[i].distanceTo(pts[i - 1]));
    pts.forEach((p, i) => { if (!i || i === pts.length - 1) return; if (W.kit) { const m = solo('pylon', scene, sh), d = pts[i + 1].clone().sub(pts[i - 1]); m.position.set(p.x, p.y - .1, p.z); m.rotation.y = Math.atan2(d.x, d.z); m.updateMatrixWorld(); m.sh.matrix.copy(m.matrixWorld); return; } const d = pts[i + 1].clone().sub(pts[i - 1]).setY(0).normalize(), a = Math.atan2(d.x, d.z), y = heightAt(p.x, p.z); solids.push(paint(at(new THREE.CylinderGeometry(.35, .6, p.y - y + 3, 12), p.x, (p.y + y - 3) / 2 + .3, p.z), 0x8d9593), paint(at(new THREE.BoxGeometry(7, .5, .6), p.x, p.y + .45, p.z, 0, a, 0), 0x7d8583)); });
    const lines = []; this.side = pts.map((p, i) => { const d = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(0, i - 1)]).setY(0).normalize(); return new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(3); });
    for (const s of [1, -1]) for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 12; j++) for (const t of [j / 12, (j + 1) / 12]) lines.push(...this.cable(i, t, s).toArray());
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', f32(lines, 3)); const l = new THREE.LineSegments(lg, material('varying vec3 vW; void main(){ vW = position; gl_Position = project(vW); }', 'varying vec3 vW; void main(){ gl_FragColor = vec4(aerial(vec3(.03)*(uSunC+uAmbT),vW), smoothstep(2500.,150.,distance(vW,uCam))*.85); }', { transparent: true, depthWrite: false })); l.frustumCulled = false; l.renderOrder = 5; scene.add(l);
    if (solids.length) put(merge(solids), scene, sh);
    const B = (w, h, d, x, y, z, c, g) => paint(at(new THREE.BoxGeometry(w, h, d), x, y, z), c, g); cab.push(B(1.9, .75, 2.1, 0, -4.1, 0, 0xb3121a, .5), B(1.8, 1.05, 2.0, 0, -3.2, 0, 0x10181c, .95), B(1.95, .16, 2.15, 0, -2.62, 0, 0xc9ced0, .4), B(.12, 2.6, .12, 0, -1.3, 0, 0x555b5d, .3), B(.35, .3, .9, 0, 0, 0, 0x444a4c, .3)); for (const x of [-.93, .93]) for (const z of [-1.02, 1.02]) cab.push(B(.09, 1.1, .09, x, -3.2, z, 0xb3121a, .4));
    const g = merge(cab); if (kind === 'jig') g.scale(1.9, 1.35, 2.3); this.cabs = [...Array(kind === 'group' ? 8 : kind === 'jig' ? 2 : Math.min(40, Math.round(this.len.at(-1) / 110)))].map(() => W.kit ? solo('cabin', scene, sh) : put(g, scene, sh));
  }
  cable(i, t, s) { const a = this.pts[i], b = this.pts[i + 1], v = a.clone().lerp(b, t), d = a.distanceTo(b); v.y -= 4 * t * (1 - t) * d * .022; return v.add(this.side[i].clone().lerp(this.side[i + 1], t).multiplyScalar(s)); }
  update(t) {
    const place = (m, d, s) => { d = THREE.MathUtils.clamp(d, 0, T - 1); let i = 0; while (this.len[i + 1] < d) i++; m.position.copy(this.cable(i, (d - this.len[i]) / (this.len[i + 1] - this.len[i]), s)); m.rotation.y = Math.atan2(this.pts[i + 1].x - this.pts[i].x, this.pts[i + 1].z - this.pts[i].z); m.updateMatrixWorld(); m.sh.matrix.copy(m.matrixWorld); };
    const T = this.len.at(-1), P = this.kind === 'jig' ? T / 4 + 60 : 520, u = (t + 120) % P / P, k = u < .5 ? u * 2 : 2 - u * 2, e = THREE.MathUtils.smootherstep(k, .02, .98);
    this.cabs.forEach((m, j) => { if (this.kind === 'loop') { const d = (t * 5 + j * 2 * T / this.cabs.length) % (2 * T); return place(m, d < T ? d : 2 * T - d, d < T ? 1 : -1); } const n = this.cabs.length / 2, s = j < n ? 1 : -1; place(m, (s > 0 ? e : 1 - e) * (T - 60) + 15 + (j % n) * 11, s); });
  }
}

/* ---------- bridges, trains, waterfalls and landmarks ---------- */
const stone = 0xa9a68c, tileC = 0x8a4a32, copper = 0x6fa08a;
const box = (w, h, d, x, y, z, a, c, g = .05) => paint(at(new THREE.BoxGeometry(w, h, d), x, y, z, 0, a, 0), c, g);
const spire = (r, h, n, x, y, z, a, c, g = .1) => paint(at(new THREE.ConeGeometry(r, h, n), x, y + h / 2, z, 0, a + (n === 4 ? Math.PI / 4 : 0), 0), c, g);
function gable(w, d, h, x, y, z, a, c) { const u = w / 2, v = d / 2, P = [[-u, 0, -v], [u, 0, -v], [u, 0, v], [-u, 0, v], [-u, h, 0], [u, h, 0]], f = [3, 2, 5, 3, 5, 4, 1, 0, 4, 1, 4, 5, 0, 3, 4, 2, 1, 5], g = new THREE.BufferGeometry(); g.setAttribute('position', f32(f.flatMap(i => P[i]), 3)); g.computeVertexNormals(); return paint(at(g, x, y, z, 0, a, 0), c, .08); }
export function bridges(scene, sh) {
  const L = W.meta.bridges || [], s = [];
  for (const [w, kind, y0, y1, ...q] of L) {
    const P = []; for (let i = 0; i < q.length; i += 2) P.push([q[i], q[i + 1]]); let T = 0; const S = [0]; for (let i = 1; i < P.length; i++) S.push(T += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); if (T < 1) continue;
    const e0 = y0 ?? heightAt(...P[0]) + .3, e1 = y1 ?? heightAt(...P.at(-1)) + .3, hump = y0 === null ? Math.min(9, T * .02) * 4 : 0, Y = d => e0 + (e1 - e0) * d / T + hump * d / T * (1 - d / T) + .25, col = kind === 8 ? 0x77756e : 0x5b5b5a; let next = 14;
    for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], l = S[i] - S[i - 1]; if (l < .3) continue; const dx = bx - ax, dz = bz - az, ya = Y(S[i - 1]) - (ax * ax + az * az) * 6.7e-8, yb = Y(S[i]) - (bx * bx + bz * bz) * 6.7e-8, a = Math.atan2(dx, dz), m = Math.atan2(yb - ya, l), cx = (ax + bx) / 2, cz = (az + bz) / 2, cy = (ya + yb) / 2; W.decks.push({ ax, az, dx, dz, l, ya, yb, w: w / 2 });
      const slab = (ww, h, off, up, c) => paint(new THREE.BoxGeometry(ww, h, Math.hypot(l, yb - ya) + .4).applyMatrix4(new THREE.Matrix4().makeTranslation(off, up, 0)).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-m, a, 0, 'YXZ'))).translate(cx, cy, cz), c, .05);
      s.push(slab(w, .2, 0, -.1, col), slab(w + .5, 1.1, 0, -.75, stone)); for (const k of [1, -1]) s.push(slab(.22, 1, k * (w / 2 + .1), .4, stone));
      while (next < S[i] - 6) { const t = (next - S[i - 1]) / l, x = ax + dx * t, z = az + dz * t, y = ya + (yb - ya) * t, g = heightAt(x, z); if (y - g > 3.5) s.push(box(w * .8, y - g + 2, Math.min(3.2, 1 + (y - g) * .06), x, (y + g) / 2 - 1.6, z, a, stone)); next += 28; } }
  }
  if (s.length) put(merge(s), scene, sh);
}
export class Train {
  constructor(scene, sh, t) {
    this.t = t; const q = t.pts, P = []; let r = 0; for (let i = 1; i < q.length; i++) { const l = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); while (r < l) { const k = r / l; P.push([q[i - 1][0] + (q[i][0] - q[i - 1][0]) * k, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * k]); r += 6; } r -= l; }
    const h = P.map(([x, z]) => floorAt(x, z, 1e9)), n = 4; this.p = P.map(([x, z], i) => { let s = 0, c = 0; for (let j = Math.max(0, i - n); j <= Math.min(P.length - 1, i + n); j++) { s += h[j]; c++; } return new THREE.Vector3(x, Math.max(s / c, h[i] - .2) + .35, z); });
    const L = this.L = t.kind === 'tram' ? 11 : t.kind === 'funi' ? 13 : 17, w = t.kind === 'tram' ? 2.3 : 2.75, g = [box(w, 1.25, L - .7, 0, 1.0, 0, 0, t.col, .5), box(w - .06, 1.05, L - .9, 0, 2.15, 0, 0, 0x10181c, .9), box(w, .45, L - .7, 0, 2.9, 0, 0, t.kind === 'train' ? 0xe9e6da : t.col, .4), box(w - .5, .25, L - 1.5, 0, 3.2, 0, 0, 0x6d7274, .2), box(w - .5, .5, L - 3, 0, .2, 0, 0, 0x1b1c1d, .1)]; for (let i = 0; i <= 5; i++) for (const k of [1, -1]) g.push(box(.08, 1.06, .5, k * (w / 2 - .01), 2.15, (i / 5 - .5) * (L - 1.4), 0, t.kind === 'train' ? 0xe9e6da : t.col, .4));
    const G = merge(g); this.sets = t.kind === 'funi' ? 2 : 1; this.cars = [...Array(t.n * this.sets)].map(() => put(G, scene, sh)); this.X = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
  }
  at(d, o) { const u = THREE.MathUtils.clamp(d / 6, 0, this.p.length - 1.001), i = Math.floor(u); return o.copy(this.p[i]).lerp(this.p[i + 1], u - i); }
  update(t) {
    const n = this.t.n, T = (this.p.length - 1) * 6, run = Math.max(1, T - n * this.L), P = run / (this.t.kind === 'train' ? 11 : 7) + 14, u = (t / P + .22) % 2, k = u < 1 ? u : 2 - u, e = THREE.MathUtils.smoothstep(k, .04, .96) * run, a = new THREE.Vector3(), b = new THREE.Vector3();
    this.cars.forEach((m, j) => { const d = (j >= n ? run - e : e) + (j % n) * this.L; this.at(d + 1.5, a); this.at(d + this.L - 1.5, b); m.position.copy(a).add(b).multiplyScalar(.5); m.matrix.lookAt(b, a, this.up); m.quaternion.setFromRotationMatrix(m.matrix); m.updateMatrixWorld(); m.sh.matrix.copy(m.matrixWorld); });
  }
}
let fallM;
export function falls(scene) {
  for (const [w, ...q] of W.meta.falls || []) {
    const n = q.length / 2, v = [], uv = [], ix = [], T = new THREE.Vector3(); let l = 0, py; for (let i = 0; i < n; i++) { const x = q[i * 2], z = q[i * 2 + 1], j = Math.min(n - 2, i), dx = q[j * 2 + 2] - q[j * 2], dz = q[j * 2 + 3] - q[j * 2 + 1], m = Math.hypot(dx, dz) || 1, y = heightAt(x, z); if (i) l += Math.hypot(m, py - y); py = y; const t = i / (n - 1), ww = w * (.35 + 1.1 * t); for (const k of [-1, 1]) { v.push(x + dx / m * 3 - dz / m * ww * k, y + 2.2, z + dz / m * 3 + dx / m * ww * k); uv.push(k, l, t); } if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', f32(v, 3)); g.setAttribute('aU', f32(uv, 3)); g.setIndex(ix);
    fallM ||= material('attribute vec3 aU; varying vec3 vU,vW; void main(){ vU = aU; vW = position; gl_Position = project(vW); }', `varying vec3 vU,vW; void main(){ float a = textureLod(uNz, vec2(vU.x*.09+.3, vU.y/90.-uT*.16), 0.).g*.6 + textureLod(uNz, vec2(vU.x*.31, vU.y/34.-uT*.42), 0.).r*.5, e = 1.-smoothstep(.35,1.,abs(vU.x)+(.5-a)*.5); vec3 c = vec3(.86,.90,.93)*(uSunC*(.35+.4*max(uSun.y,0.))*shadeAt(vW)+uAmbT*.9); gl_FragColor = vec4(aerial(c,vW), e*smoothstep(.28,.62,a+.12)*.9*smoothstep(0.,.03,vU.z)*(1.-.75*vU.z*vU.z)); }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const m = plain(g, fallM); m.renderOrder = 4; scene.add(m);
  }
}
export function landmarks(scene, sh) {
  const s = [], rad = Math.PI / 180;
  for (const [k, x, z, deg = 0, ...o] of W.meta.marks || []) {
    const a = -deg * rad, y = heightAt(x, z), c = Math.cos(a), n = Math.sin(a), off = (u, v) => [x + c * u + n * v, z - n * u + c * v];
    if (k === 'tower') { const [w, h, sp] = o; s.push(box(w, h + 4, w, x, y + h / 2 - 2, z, a, stone), box(w + .7, .6, w + .7, x, y + h, z, a, 0x8f8d78), spire(w * .76, sp, 4, x, y + h, z, a, sp > 15 ? 0x6b4a3a : tileC)); for (const t of [0, 1, 2, 3]) { const b = a + t * Math.PI / 2; s.push(paint(at(new THREE.BoxGeometry(w * .22, h * .13, .2), x + Math.sin(b) * w / 2, y + h * .82, z + Math.cos(b) * w / 2, 0, b, 0), 0x15171a), paint(at(new THREE.CylinderGeometry(w * .19, w * .19, .25, 24), x + Math.sin(b) * w / 2, y + h * .64, z + Math.cos(b) * w / 2, Math.PI / 2, 0, 0).applyMatrix4(new THREE.Matrix4()), 0xd8b45a, .4)); } }
    else if (k === 'nave') { const [w, d, h] = o; s.push(box(w, h + 4, d, x, y + h / 2 - 2, z, a, stone), gable(w + .8, d + 1, d * .55, x, y + h, z, a, tileC)); for (let i = 0; i < 5; i++) for (const q of [1, -1]) { const [u, v] = off((i / 4 - .5) * w * .8, q * d / 2); s.push(box(1.5, h * .55, .2, u, y + h * .55, v, a, 0x14181c, .7)); } }
    else if (k === 'munster') { const L = 58; s.push(box(L, 24, 14, x, y + 9, z, a, stone), gable(L + 1, 15, 14, x, y + 21, z, a, tileC), box(L - 2, 14, 27, x, y + 4, z, a, 0x9c9a80)); 
      for (let i = 0; i < 9; i++) for (const q of [1, -1]) { const u0 = (i / 8 - .5) * (L - 4), [u, v] = off(u0, q * 14), [e, f] = off(u0, q * 7.1), [g, h] = off(u0 + 3.2, q * 13.6), [g2, h2] = off(u0 + 3.2, q * 7.05); s.push(box(1, 17, 1.6, u, y + 6.5, v, a, stone), spire(.9, 5, 4, u, y + 15, v, a, stone), spire(.7, 4, 4, e, y + 21, f, a, stone)); if (i < 8) s.push(box(2.6, 8, .25, g, y + 5, h, a, 0x141a20, .8), box(2.4, 7, .25, g2, y + 15.5, h2, a, 0x141a20, .8)); }
      const [tx, tz] = off(-L / 2 - 5, 0); s.push(box(15, 58, 15, tx, y + 25, tz, a, stone)); for (const [e, f] of [[7, 7], [7, -7], [-7, 7], [-7, -7]]) { const [u, v] = [tx + c * e + n * f, tz - n * e + c * f]; s.push(box(2.6, 58, 2.6, u, y + 26, v, a, 0x9c9a80), spire(2, 9, 4, u, y + 55, v, a, stone)); }
      for (let t = 0; t < 4; t++) { const b = a + t * Math.PI / 2; for (const h of [18, 40]) s.push(box(4, 13, .3, tx + Math.sin(b) * 7.6, y + h, tz + Math.cos(b) * 7.6, b, 0x15181a)); }
      s.push(paint(at(new THREE.CylinderGeometry(5.6, 6.6, 22, 8), tx, y + 65, tz, 0, a, 0), stone)); for (let t = 0; t < 8; t++) { const b = a + (t + .5) * Math.PI / 4; s.push(box(1.9, 15, .3, tx + Math.sin(b) * 5.75, y + 65, tz + Math.cos(b) * 5.75, b, 0x1b1e1e), spire(.6, 7, 4, tx + Math.sin(b + .39) * 6, y + 74, tz + Math.cos(b + .39) * 6, b, stone)); } s.push(spire(5.4, 25, 8, tx, y + 76, tz, a, 0x8b9384)); }
    else if (k === 'zytglogge') { s.push(box(11, 30, 11, x, y + 11, z, a, 0xb9b294), box(12.4, .8, 12.4, x, y + 26, z, a, 0x8f8d78), spire(9.4, 17, 4, x, y + 26, z, a, tileC), box(2.6, 4, 2.6, x, y + 42, z, a, 0xb9b294), spire(2.2, 7, 4, x, y + 44, z, a, copper)); for (const q of [1, -1]) { const [u, v] = off(q * 5.6, 0), g = (r, d, c, gl) => paint(new THREE.CylinderGeometry(r, r, .3, 40).rotateZ(Math.PI / 2).applyMatrix4(new THREE.Matrix4().makeRotationY(a)).translate(u + c0 * q * d, y + 17.5, v - n0 * q * d), c, gl), c0 = c, n0 = n; s.push(g(3.9, 0, 0xcaa24a, .6), g(3.5, .1, 0x1d2430, .3), g(2.3, .2, 0xe7e0c8, .2)); const [e, f] = off(q * 5.55, 0); s.push(box(.3, 6, 4.2, e, y + 3, f, a, 0x0d0d0c)); } }
    else if (k === 'bundeshaus') { s.push(box(44, 30, 32, x, y + 9, z, a, 0xa6a78f), box(46, 1, 34, x, y + 24.3, z, a, 0x8d8e79), paint(at(new THREE.CylinderGeometry(11.5, 12.5, 10, 32), x, y + 29, z), 0xa6a78f), paint(at(new THREE.SphereGeometry(11.8, 36, 14, 0, 6.2832, 0, Math.PI / 2).scale(1, 1.25, 1), x, y + 34, z), copper, .25), paint(at(new THREE.CylinderGeometry(1.8, 2.2, 6, 12), x, y + 51, z), 0xc9b56a, .4), spire(1.9, 7, 12, x, y + 54, z, 0, copper));
      for (const [e, f] of [[-18, -12], [18, -12], [-18, 12], [18, 12]]) { const [u, v] = off(e, f); s.push(box(7, 6, 7, u, y + 27, v, a, 0xa6a78f), spire(5.2, 6, 4, u, y + 30, v, a, copper)); } for (let i = 0; i < 9; i++) for (const q of [1, -1]) for (const h of [4, 11, 18]) { const [u, v] = off((i / 8 - .5) * 38, q * 16.05); s.push(box(2, 4.2, .25, u, y + h, v, a, 0x14191e, .8)); } }
    else if (k === 'lattice') { for (const [e, f] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) s.push(paint(rod([x + e * 1.25, y - 1, z + f * 1.25], [x + e, y + 25, z + f], .16), 0x9aa1a4, .4)); for (let i = 1; i < 9; i++) s.push(box(4.6, .14, 4.6, x, y + i * 2.8, z, 0, 0x868d90, .3), paint(rod([x - 2.2, y + i * 2.8 - 2.8, z + (i % 2 ? -2 : 2)], [x + 2.2, y + i * 2.8, z + (i % 2 ? -2 : 2)], .08), 0x9aa1a4, .4)); s.push(box(7, .3, 7, x, y + 22.6, z, 0, 0x7d8588, .3), box(7, .08, .08, x, y + 23.9, z + 3.5, 0, 0x9aa1a4), box(7, .08, .08, x, y + 23.9, z - 3.5, 0, 0x9aa1a4), box(.08, .08, 7, x + 3.5, y + 23.9, z, 0, 0x9aa1a4), box(.08, .08, 7, x - 3.5, y + 23.9, z, 0, 0x9aa1a4), box(5, .2, 5, x, y + 25.4, z, 0, 0x7d8588, .3)); }
  }
  vietnam(s, box); if (s.length) put(merge(s), scene, sh);
}
const gold = 0xe0a020, roofV = 0xb8842a, deckAt = (x, z) => floorAt(x, z, 1e9);
function vietnam(s, box) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), tube = (p, r, c, g = .5) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), p.length * 5, r, 10), c, g);
  // a hipped roof with lifted corners
  const roof = (w, d, h, x, y, z, a, c) => { const g = new THREE.CylinderGeometry(.34, Math.SQRT1_2, 1, 4, 4).rotateY(Math.PI / 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5, X = p.getX(i), Z = p.getZ(i), e = Math.min(1, Math.abs(X * Z) * 4), k = 1 - .22 * Math.sin(Math.PI * t) ; p.setXYZ(i, X * w * k, (t + .16 * e * e * (1 - t) ** 3) * h, Z * d * k); } g.computeVertexNormals(); return paint(at(g, x, y, z, 0, a, 0), c, .12); };
  for (const [k, x, z, deg = 0, ...o] of W.meta.marks || []) {
    const a = -deg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), y = heightAt(x, z), off = (u, v) => [x + c * u + n * v, z - n * u + c * v], B = (w, h, d, u, up, v, col, g) => { const [e, f] = off(u, v); s.push(box(w, h, d, e, y + up, f, a, col, g)); };
    if (k === 'dragon' || k === 'truongtien') {
      const [x1, z1] = o, L = Math.hypot(x1 - x, z1 - z), dx = (x1 - x) / L, dz = (z1 - z) / L, P = (t, h, side = 0) => { const X = x + dx * L * t, Z = z + dz * L * t; return V(X - dz * side, Math.max(...[-9, 0, 9].map(q => deckAt(X - dz * q, Z + dx * q))) + h, Z + dx * side); };
      if (k === 'dragon') {                            // five spans; the body rises over the long ones and dives between them
        const cut = [.06, .16, .36, .66, .86, .95], H = [6, 14, 25, 14, 6], path = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) { const u = j / 8; path.push([cut[i] + (cut[i + 1] - cut[i]) * u, 1.2 + H[i] * 4 * u * (1 - u)]); } path.push([.95, 4], [.965, 10], [.98, 15], [1, 17.5]);
        for (const [q, up, r] of [[0, 1.2, 1.15], [-1.5, 0, 1.0], [1.5, 0, 1.0], [-.8, -1, .8], [.8, -1, .8]]) s.push(tube(path.map(([t, h]) => P(t, h + up, q)), r, gold, .55));
        path.forEach(([t, h], i) => { const p = P(t, h + 2.4); s.push(paint(at(new THREE.ConeGeometry(.55, 2.2, 4), p.x, p.y + .6, p.z), 0xf0c040, .5)); if (h > 5 && t < .95) for (const q of [-1.2, 1.2]) s.push(paint(rod(P(t, 0, q).toArray(), P(t, h, q).toArray(), .13, 6), 0xd8dcdc, .5)); });
        const h = P(1, 18), yaw = Math.atan2(dx, dz), G = (g, u, up, f, col, gl = .5) => s.push(paint(g.applyMatrix4(M4d.compose(h, qd.setFromAxisAngle(Yd, yaw), oned)).translate(0, 0, 0), col, gl)); const sh_ = (g, u, up, f) => g.translate(u, up, f);
        G(sh_(new THREE.SphereGeometry(2.6, 20, 14).scale(.85, .85, 1.25), 0, 0, 1), 0, 0, 0, gold); G(sh_(new THREE.BoxGeometry(2.6, 1.0, 4.4), 0, .2, 5), 0, 0, 0, gold); G(sh_(new THREE.BoxGeometry(2.2, .6, 3.6), 0, -1.7, 4.4), 0, 0, 0, gold); G(sh_(new THREE.BoxGeometry(1.4, .4, 3), 0, -1.1, 4.4), 0, 0, 0, 0xa01c14);
        for (const q of [-1, 1]) { G(sh_(new THREE.SphereGeometry(.55, 14, 10), q * 1.35, 1.4, 2.8), 0, 0, 0, 0xf6f2e4, .8); G(sh_(new THREE.SphereGeometry(.26, 10, 8), q * 1.6, 1.45, 3.2), 0, 0, 0, 0x111111, .8); G(new THREE.ConeGeometry(.42, 5, 8).rotateX(-1.05).translate(q * 1.2, 3.2, -1.6), 0, 0, 0, 0xf0c040); G(new THREE.ConeGeometry(.9, 3.4, 5).rotateX(-1.5).translate(q * 2.1, .2, -1.8), 0, 0, 0, 0xf0c040); G(sh_(new THREE.SphereGeometry(.5, 10, 8), q * .8, .9, 7), 0, 0, 0, gold); }
      } else for (let i = 0; i < 6; i++) for (const q of [-3.4, 3.4]) { const A = [], m = 10, t0 = (i + .04) / 6, t1 = (i + .96) / 6; for (let j = 0; j <= m; j++) { const u = j / m, h = 1 + 9 * 4 * u * (1 - u); A.push(P(t0 + (t1 - t0) * u, h, q)); if (j && j < m) { s.push(paint(rod(P(t0 + (t1 - t0) * u, .3, q).toArray(), A[j].toArray(), .10, 6), 0xb9c0c4, .5)); if (q < 0 && h > 6) s.push(paint(rod(A[j].toArray(), P(t0 + (t1 - t0) * u, h, 3.4).toArray(), .09, 6), 0xb9c0c4, .5)); } } s.push(tube(A, .24, 0xc4cbcf, .5), paint(rod(P(t0, 1, q).toArray(), P(t1, 1, q).toArray(), .16, 8), 0xb9c0c4, .5)); }
    } else if (k === 'quanam') {                      // 67 m Lady Buddha on her lotus
      const w = 0xf2f0ea, T = (p, r = 28) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), r); s.push(paint(at(new THREE.CylinderGeometry(17, 18.5, 5, 40), x, y + 1, z), 0xb9b4a6), paint(at(new THREE.CylinderGeometry(12.5, 14, 6, 32), x, y + 6, z), 0xd8d2c2)); for (let i = 0; i < 32; i++) { const b = i / 16 * Math.PI, t = i % 2; s.push(paint(at(new THREE.SphereGeometry(2.4, 12, 9).scale(1, 1.35, .38), x + Math.sin(b) * (10.6 + t * 1.6), y + 10.6 - t * 1.2, z + Math.cos(b) * (10.6 + t * 1.6), 0, b, 0), w, .15)); }
      s.push(paint(at(T([[0, 0], [9.6, 0], [8.7, 5], [7.4, 15], [6.6, 25], [6.8, 31], [7.1, 36], [6.3, 40], [3.6, 43], [2.3, 44.4], [0, 44.6]]).scale(1, 1, .78), x, y + 10, z), w, .2), paint(at(new THREE.SphereGeometry(3.1, 24, 18).scale(.88, 1.2, .95), x, y + 57.4, z), w, .2), paint(at(T([[4.6, 0], [4.3, 4], [3.8, 9], [2.6, 13.2], [1.3, 15.6], [0, 16.2]]).scale(1, 1, .86), x, y + 50.4, z - .9), w, .2), paint(at(new THREE.ConeGeometry(1.5, 3.4, 16), x, y + 65.3, z - .5), w, .2)); for (let i = 0; i < 14; i++) { const b = i / 14 * 6.283; s.push(paint(rod([x + Math.sin(b) * 9, y + 11, z + Math.cos(b) * 7], [x + Math.sin(b) * 6.5, y + 38, z + Math.cos(b) * 5.05], .3, 6), 0xe2dfd6, .1)); }
      for (const q of [-1, 1]) s.push(paint(rod([x + q * 5.6, y + 47, z], [x + q * 4.9, y + 37, z + 4.2], 1.7, 12), w, .2), paint(rod([x + q * 4.9, y + 37, z + 4.2], [x + (q > 0 ? 2 : -1.5), y + (q > 0 ? 46 : 38.5), z + 6.2], 1.25, 12), w, .2)); s.push(paint(at(new THREE.CylinderGeometry(.5, .8, 3.4, 12), x - 1.5, y + 40.6, z + 6.4), w, .3), paint(at(new THREE.TorusGeometry(5, .35, 10, 40), x, y + 58.5, z - 2.6), 0xe6c878, .5));
    } else if (k === 'thienmu') {                     // seven octagonal storeys, 21 m
      let h = y; s.push(paint(at(new THREE.CylinderGeometry(7.2, 7.6, 1.4, 8), x, h + .4, z), 0x8f8a7c)); h += 1.1; for (let i = 0; i < 7; i++) { const r = 3.7 - i * .3, H = 2.75 - i * .1; s.push(paint(at(new THREE.CylinderGeometry(r * .97, r, H, 8), x, h + H / 2, z), 0xb9785a), paint(at(new THREE.CylinderGeometry(r * .9, r * 1.24, .55, 8), x, h + H, z), 0x7a4a34), paint(at(new THREE.CylinderGeometry(r * 1.02, r * 1.02, .2, 8), x, h + .3, z), 0xe0d6bc)); for (let j = 0; j < 4; j++) { const b = j * Math.PI / 2 + Math.PI / 8; s.push(paint(at(new THREE.BoxGeometry(.95, H * .55, .16), x + Math.sin(b) * r * .925, h + H * .42, z + Math.cos(b) * r * .925, 0, b, 0), 0x2a1a14)); } h += H; } s.push(paint(at(new THREE.ConeGeometry(1.7, 1.3, 8), x, h + .7, z), 0x7a4a34), paint(at(new THREE.SphereGeometry(.45, 14, 10).scale(1, 1.7, 1), x, h + 1.9, z), 0xd8b050, .6));
    } else if (k === 'ngomon') {                      // the U-shaped gate and its Five Phoenix pavilion
      const st_ = 0x8d8168; B(58, 8, 20, 0, 3, 0, st_); for (const q of [-1, 1]) { B(12, 8, 26, q * 23, 3, 20, st_); B(12.6, .9, 27, q * 23, 7.2, 20, 0xc9bb93); } B(58.6, .9, 20.6, 0, 7.2, 0, 0xc9bb93); for (const [u, w, h] of [[0, 4.4, 5.6], [-7, 3.2, 4.8], [7, 3.2, 4.8], [-13, 2.6, 4.2], [13, 2.6, 4.2]]) B(w, h, .5, u, h / 2, 10.1, 0x120d0a);
      const R = (w, d, u, v, base, col) => { const [e, f] = off(u, v); for (let i = 0; i <= 6; i++) for (const q of [-1, 1]) B(.5, 4, .5, u + (i / 6 - .5) * w * .84, base + 2, v + q * d * .36, 0x8a2318, .3); B(w * .7, 3.8, d * .5, u, base + 1.9, v, 0x6d2016); s.push(roof(w, d, 2.8, e, y + base + 3.9, f, a, col)); B(w * .5, 2.2, d * .36, u, base + 7.2, v, 0x8a2318); s.push(roof(w * .64, d * .62, 2.8, e, y + base + 8.1, f, a, col)); }; R(24, 14, 0, 0, 7.6, 0xd9a22c); for (const q of [-1, 1]) { R(14, 12, q * 20, 2, 7.6, 0x5f7a4a); R(12, 12, q * 23, 27, 7.6, 0x5f7a4a); }
    } else if (k === 'kydai') {                       // three terraces and the 37 m flagpole
      [[62, 5.6], [50, 5.8], [36, 6]].reduce((h, [w, t]) => { B(w, t + 2, w, 0, h + t / 2 - 1, 0, 0x857a64); B(w + .6, .7, w + .6, 0, h + t, 0, 0xb3a582); return h + t; }, 0); s.push(paint(rod([x, y + 17, z], [x, y + 54, z], .42, 12), 0xd6d2c4, .4)); const g = new THREE.PlaneGeometry(12, 8, 16, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 6) * .8) * .5); g.computeVertexNormals(); s.push(paint(g.translate(x + 6.4, y + 49.5, z), 0xc8102e, .05)); const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .92 : 2.4, b = i * Math.PI / 5; return new THREE.Vector2(Math.sin(b) * r, Math.cos(b) * r); })); for (const q of [-.62, .62]) s.push(paint(new THREE.ShapeGeometry(star).translate(x + 6.4, y + 49.5, z + q), 0xffd400, .05));
    } else if (k === 'basalt') {                      // hexagonal columns stepping down into the sea
      const E = 25; let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, down = (() => { let best = 0, m = 1e9; for (let b = 0; b < 6.28; b += .2) { const h = heightAt(x + Math.sin(b) * 45, z + Math.cos(b) * 45); if (h < m) { m = h; best = b; } } return best; })(), S = Math.sin(down), C = Math.cos(down);
      for (let i = -48; i < 48; i++) for (let j = -26; j < 30; j++) { const u = (i + (j % 2 ? .5 : 0)) * 1.06, v = j * .92, X = x + C * u + S * v, Z = z - S * u + C * v, edge = 1 - Math.max(Math.abs(u) / 51, Math.abs(v) / 28); if (edge < .16 + .13 * Math.sin(u * .21 + 1) * Math.cos(v * .3) + rnd() * .08) continue; const g = Math.max(heightAt(X, Z), 0), step = Math.floor(rnd() * 5) * .34, top = Math.max(-.6 + step, (1 - (v + 24) / 52) * 7 * Math.min(1, edge * 4) + step - .5 + Math.sin(u * .16) * 1.1, g + .15 + step * .7), gr = .045 + rnd() * .045; s.push(paint(new THREE.CylinderGeometry(.6, .6, 6, 6).translate(X, top - 3, Z), new THREE.Color(gr * 1.1, gr, gr * .92), .12)); }
    }
  }
}
const M4d = new THREE.Matrix4(), qd = new THREE.Quaternion(), Yd = new THREE.Vector3(0, 1, 0), oned = new THREE.Vector3(1, 1, 1);

/* ---------- the rider's view of a mountain bike (camera space: -z forward) ---------- */
export class Bike {
  constructor(scene, sh) {
    const s = [], k = 0x15171a, al = 0x9ba3a8, bar = [[-.36, -.02, .05], [-.2, -.035, .0], [-.07, -.06, -.02], [.07, -.06, -.02], [.2, -.035, .0], [.36, -.02, .05]];
    for (let i = 0; i < 5; i++) s.push(paint(rod(bar[i], bar[i + 1], .0145, 14), k, .45)); 
    for (const q of [-1, 1]) { s.push(paint(rod([q * .25, -.029, .018], [q * .375, -.02, .053], .0185, 16), 0x2a2d30, .05), paint(new THREE.SphereGeometry(.0205, 14, 10).translate(q * .376, -.0195, .0535), 0xffc400, .3), paint(rod([q * .215, -.045, -.01], [q * .245, -.055, -.045], .007), al, .7), paint(rod([q * .235, -.056, -.045], [q * .335, -.06, -.035], .0052), al, .8), paint(at(new THREE.BoxGeometry(.045, .03, .03), q * .19, -.05, -.012), k, .4)); const c = new THREE.CatmullRomCurve3([[q * .2, -.05, -.03], [q * .14, -.06, -.13], [q * .05, -.17, -.16], [q * .06, -.45, -.12]].map(v => new THREE.Vector3(...v))); s.push(paint(new THREE.TubeGeometry(c, 20, .0032, 6), 0x111111, .3)); }
    s.push(paint(rod([0, -.066, -.02], [0, -.085, .05], .02, 14), k, .5), paint(new THREE.CylinderGeometry(.021, .021, .05, 18).translate(0, -.09, .055), k, .5), paint(at(new THREE.BoxGeometry(.05, .012, .078), 0, -.043, -.012, .35), 0x0b0d0e, .8), paint(at(new THREE.BoxGeometry(.04, .002, .062), 0, -.0365, -.0105, .35), 0x9fb7a8, .3));
    for (const q of [-1, 1]) s.push(paint(rod([q * .062, -.14, .035], [q * .062, -.42, -.10], .017, 14), 0xc9ced0, .8), paint(rod([q * .062, -.38, -.08], [q * .062, -.72, -.24], .024, 14), 0xd8a900, .5)); s.push(paint(rod([-.07, -.145, .03], [.07, -.145, .03], .02, 12), 0xd8a900, .5), paint(rod([-.066, -.40, -.09], [.066, -.40, -.09], .018), 0xd8a900, .5));
    this.fork = put(merge([...s, ...hands()]), scene, null); this.fork.matrixAutoUpdate = false;
    const w = [paint(new THREE.TorusGeometry(.335, .029, 14, 64), 0x141414, .04), paint(new THREE.TorusGeometry(.302, .012, 8, 64), 0x202326, .5), paint(new THREE.CylinderGeometry(.02, .02, .1, 14).rotateX(Math.PI / 2), al, .6)]; for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283, c = Math.cos(a), d = Math.sin(a); w.push(paint(at(new THREE.BoxGeometry(.02, .011, .024), c * .362, d * .362, (i % 2 - .5) * .03, 0, 0, a), 0x101010, .03)); } for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; w.push(paint(rod([Math.cos(a) * .02, Math.sin(a) * .02, (i % 2 - .5) * .05], [Math.cos(a + .25) * .3, Math.sin(a + .25) * .3, 0], .0011, 4), 0xcfd4d6, .8)); }
    this.wheel = put(merge(w), scene, null); this.wheel.matrixAutoUpdate = false; this.rot = 0;
  }
  show(v) { this.fork.visible = this.wheel.visible = v; }
  // M: bike body frame in the world (at the stem), steer: rad
  update(M, steer, dist) { this.rot -= dist / .36; const S = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0, .93, .37), -steer); this.fork.matrix.copy(M).multiply(S); this.fork.matrixWorld.copy(this.fork.matrix); this.wheel.matrix.copy(this.fork.matrix).multiply(new THREE.Matrix4().makeTranslation(0, -.72, -.24)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(-this.rot)); this.wheel.matrixWorld.copy(this.wheel.matrix); }
}

/* ---------- open-cockpit biplane with its pilot (nose towards -z) ---------- */
export class Plane {
  constructor(scene, sh) {
    const s = [], blue = 0x1d4a86, yellow = 0xf0ac18, cream = 0xf3ead2, dark = 0x17191b;
    const sec = [[-2.72, .40, .40, -.02], [-2.62, .50, .50, -.02], [-2.05, .52, .52, -.02], [-2.0, .46, .47, -.02], [-1.0, .47, .52, .0], [0, .46, .55, .02], [.55, .45, .55, .03], [1.1, .42, .52, .04], [2.3, .29, .40, .08], [3.7, .13, .25, .14], [4.4, .04, .16, .17]], R = 28, v = [], c = [];
    const pt = (q, a) => { const [z, w, h, y] = q, x = Math.cos(a), t = Math.sin(a), e = .8; return [Math.sign(x) * Math.abs(x) ** e * w, y + Math.sign(t) * Math.abs(t) ** e * h, z]; };
    const cw = new THREE.Color(blue), cr = new THREE.Color(cream), cn = new THREE.Color(yellow);
    for (let i = 0; i < sec.length - 1; i++) for (let sub = 0; sub < 4; sub++) for (let j = 0; j < R; j++) { const mix = t => sec[i].map((q, k) => q + (sec[i + 1][k] - q) * t), A = mix(sub / 4), B = mix((sub + 1) / 4), a = j / R * 6.283, b = (j + 1) / R * 6.283, am = (a + b) / 2, y = Math.sin(am), z = (A[0] + B[0]) / 2; if (z > .12 && z < .98 && y > .80) continue; const stripe = y > -.12 && y < .10, col = z < -2.0 ? cn : stripe ? cr : cw; for (const [q, g] of [[A, a], [B, b], [B, a], [A, a], [A, b], [B, b]]) { v.push(...pt(q, g)); c.push(col.r, col.g, col.b, .5); } }
    const f = new THREE.BufferGeometry(); f.setAttribute('position', f32(v, 3)); { const g = new THREE.BufferGeometry(); g.setAttribute('position', f32(v, 3)); f.computeVertexNormals(); const N = f.attributes.normal, P = f.attributes.position, m = new Map(); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(q => q.toFixed(3)).join(); const t = m.get(k) || [0, 0, 0]; t[0] += N.getX(i); t[1] += N.getY(i); t[2] += N.getZ(i); m.set(k, t); } for (let i = 0; i < P.count; i++) { const t = m.get([P.getX(i), P.getY(i), P.getZ(i)].map(q => q.toFixed(3)).join()), l = Math.hypot(...t) || 1; N.setXYZ(i, t[0] / l, t[1] / l, t[2] / l); } } f.setAttribute('aCol', f32(c, 4)); s.push(f);
    const foil = (span, c0, c1, th, col, tip) => { const g = []; const prof = [[0, 0], [.06, .55], [.25, 1], [.55, .8], [1, .03], [.55, -.25], [.2, -.35], [.05, -.25]]; for (let q = -1; q <= 1; q += 2) for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) { const P = (t, k) => { const ch = c0 + (c1 - c0) * Math.max(0, t - .45) / .55, [a, b] = prof[k % 8]; return [q * t * span / 2, b * th * ch / c0 + t * span * .012, (a - .3) * ch]; }; const a = i / 6, b = (i + 1) / 6, t = [P(a, j), P(b, j), P(b, j + 1), P(a, j), P(b, j + 1), P(a, j + 1)]; t.forEach(x => g.push(...x)); } const G = new THREE.BufferGeometry(); G.setAttribute('position', f32(g, 3)); G.computeVertexNormals(); const o = paint(G, col, .5), k = new THREE.Color(tip), C = o.attributes.aCol; for (let i = 0; i < C.count; i += 6) if (Math.abs(g[i * 3 + 3]) > span * .40) for (let j = 0; j < 6; j++) C.setXYZ(i + j, k.r, k.g, k.b); return o; };
    s.push(foil(9.8, 1.5, 1.25, .16, yellow, yellow).translate(0, 1.42, -1.0), foil(9.0, 1.4, 1.2, .15, yellow, yellow).translate(0, -.42, -.55), foil(3.2, .95, .7, .07, yellow, yellow).translate(0, .26, 3.95));
    const fin = new THREE.Shape([[3.15, .3], [3.75, 1.28], [4.2, 1.42], [4.65, 1.2], [4.72, .25], [4.4, -.02]].map(p => new THREE.Vector2(...p))); s.push(paint(new THREE.ExtrudeGeometry(fin, { depth: .06, bevelEnabled: true, bevelSize: .03, bevelThickness: .02, bevelSegments: 2 }).rotateY(-Math.PI / 2).translate(.03, 0, 0), yellow, .5));
    for (const q of [-1, 1]) {                         // struts, wires, undercarriage
      for (const [x, y] of [[3.35, 0]]) { s.push(paint(rod([q * x, -.33, -.85], [q * x, 1.5, -1.3], .034), blue, .5), paint(rod([q * x, -.33, .05], [q * x, 1.5, -.4], .034), blue, .5), paint(rod([q * x, -.33, .05], [q * x, 1.5, -1.3], .024), blue, .5)); for (const z of [-.95, -.75]) s.push(paint(rod([q * .45, -.3, z + .4], [q * x, 1.46, z], .007, 5), 0x9aa0a4, .7), paint(rod([q * .5, 1.42, z], [q * x, -.32, z + .35], .007, 5), 0x9aa0a4, .7)); }
      s.push(paint(rod([q * .38, .42, -1.35], [q * .62, 1.46, -1.35], .028), blue, .5), paint(rod([q * .38, .45, -.35], [q * .62, 1.44, -.6], .028), blue, .5), paint(rod([q * .38, .42, -1.35], [q * .62, 1.44, -.6], .02), blue, .5));
      s.push(paint(rod([q * .34, -.4, -1.75], [q * .95, -1.22, -1.55], .04), blue, .5), paint(rod([q * .34, -.45, -.9], [q * .95, -1.22, -1.55], .034), blue, .5), paint(at(new THREE.TorusGeometry(.25, .085, 14, 32), q * .98, -1.27, -1.55, 0, Math.PI / 2, 0), 0x121314, .05), paint(at(new THREE.CylinderGeometry(.21, .21, .09, 28), q * .98, -1.27, -1.55, 0, 0, Math.PI / 2), cream, .5));
      s.push(paint(rod([q * .1, .55, 3.6], [q * 1.1, .3, 4.1], .012, 6), 0x9aa0a4, .6)); }
    s.push(paint(rod([-.95, -1.24, -1.55], [.95, -1.24, -1.55], .026), dark, .3), paint(at(new THREE.CylinderGeometry(.09, .09, .06, 16), 0, -.3, 4.35, 0, 0, Math.PI / 2), 0x121314, .05), paint(rod([0, .02, 4.2], [0, -.28, 4.35], .02), dark, .3));
    s.push(paint(new THREE.CylinderGeometry(.41, .41, .06, 32).rotateX(Math.PI / 2).translate(0, -.02, -2.62), 0x0d0e0f, .2), paint(new THREE.SphereGeometry(.17, 20, 14).scale(1, 1, 1.1).translate(0, -.02, -2.74), 0x6e7478, .8), paint(new THREE.SphereGeometry(.13, 18, 12).scale(1, 1, 1.5).translate(0, -.02, -3.02), cream, .7)); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + Math.PI / 2, x = Math.cos(a), y = Math.sin(a); s.push(paint(rod([x * .12, y * .12 - .02, -2.7], [x * .37, y * .37 - .02, -2.7], .058, 12), 0x3d4144, .6)); for (let j = 0; j < 4; j++) s.push(paint(rod([x * (.2 + j * .045), y * (.2 + j * .045) - .02, -2.7], [x * (.212 + j * .045), y * (.212 + j * .045) - .02, -2.7], .072, 12), 0x83898d, .6)); }
    s.push(paint(new THREE.CylinderGeometry(.33, .28, .62, 24, 1, true).scale(1, 1, 1.25).translate(0, .22, .55), 0x2a1c12, .05), paint(new THREE.CircleGeometry(.36, 24).rotateX(-Math.PI / 2).scale(1, 1, 1.25).translate(0, -.02, .55), 0x120d0a, .03), paint(new THREE.TorusGeometry(.345, .035, 10, 40).rotateX(Math.PI / 2).scale(1, 1, 1.24).translate(0, .53, .55), 0x4a2c1a, .15), paint(at(new THREE.BoxGeometry(.4, .42, .07), 0, .36, .9, .12), 0x4a2c1a, .1));
    this.body = put(merge(s), scene, sh);
    const sit = new THREE.Vector3(0, .42, .64); this.man = put(merge(pilot().map(g => g.scale(1.14, 1.14, 1.14).translate(sit.x, sit.y, sit.z))), scene, sh);
    this.scarf = put(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [.05, .03, .2], [.0, .02, .45], [.06, -.03, .7]].map(p => new THREE.Vector3(...p))), 18, .045, 8).scale(1, .45, 1), 0xf4f1e8, .05), scene, sh); this.scarf.off = new THREE.Vector3(.03, .72, .72); this.t = 0;
    this.glass = plain(new THREE.CylinderGeometry(.34, .40, .24, 20, 1, true, Math.PI * .72, Math.PI * .56).translate(0, .66, .52), material('varying vec3 vN,vW; void main(){ vN = mat3(modelMatrix)*normal; vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = project(vW); }', 'varying vec3 vN,vW; void main(){ vec3 n = normalize(vN), V = normalize(vW-uCam); if (dot(n,V) > 0.) n = -n; float F = .05+.95*pow(1.-max(dot(-V,n),0.),5.); gl_FragColor = vec4(sky(reflect(V,n))+vec3(.02), .12+F*.6); }', { transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.glass.renderOrder = 6; this.body.add(this.glass);
    this.prop = plain(new THREE.CircleGeometry(.98, 48), material('varying vec2 vU; varying vec3 vW; void main(){ vU = uv*2.-1.; vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = project(vW); }', 'varying vec2 vU; varying vec3 vW; void main(){ float r = length(vU), a = atan(vU.y,vU.x); if (r>1.) discard; float b = .10+.16*pow(abs(cos(a+uT*3.1)),18.); gl_FragColor = vec4(mix(vec3(.05),vec3(.9,.7,.05),step(.92,r))*(uSunC+uAmbT), b*smoothstep(.1,.2,r)); }', { transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.prop.position.set(0, -.02, -3.02); this.prop.renderOrder = 6; this.body.add(this.prop);
  }
  show(v, man = v) { for (const m of [this.body, this.man, this.scarf]) m.visible = m.sh.visible = m === this.body ? v : man; }
  update(p, q) {
    this.t += .016; for (const m of [this.body, this.man, this.scarf]) { m.position.copy(p); m.quaternion.copy(q); } this.scarf.position.add(this.scarf.off.clone().applyQuaternion(q)); this.scarf.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(this.t * 11) * .16 + .05, Math.sin(this.t * 7.3) * .22, Math.sin(this.t * 9) * .3)));
    for (const m of [this.body, this.man, this.scarf]) { m.updateMatrixWorld(true); m.sh.matrix.copy(m.matrixWorld); }
  }
}

/* ---------- rain and snow ---------- */
export class Precip {
  constructor(scene) {
    const N = 14000, a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', f32([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); this.g = g; this.N = N;
    this.u = { uK: { value: 0 }, uV: { value: new THREE.Vector3() }, uFall: { value: 0 }, uA: { value: 0 }, uPx: { value: .001 } };
    this.m = plain(g, material(/* glsl */`attribute vec4 aR; uniform float uK,uA,uPx; uniform vec3 uV; varying vec2 vU; varying vec3 vW; varying float vA; void main(){
      float B = mix(26.,30.,uK); vec3 w = vec3(3.2*uWind,0.,1.4*uWind), vel = mix(vec3(0.,-8.5-2.*aR.w,0.)+w, vec3(0.,-1.05-.6*aR.w,0.)+w*.45, uK);
      vec3 p = aR.xyz*B + vel*uT; p += uK*vec3(sin(uT*1.3+aR.w*40.),0.,cos(uT*1.1+aR.x*40.))*.35; p = mod(p-uCam+B*.5, B)-B*.5; float d = length(p); vec3 c = uCam+p, v = p/max(d,.01);
      vec3 rel = vel-uV; float sp = length(rel); vec3 ax = rel/sp, sx = normalize(cross(ax,v)); float wd, ln;
      wd = mix(max(.0022,d*uPx*.55), mix(.013,.032,aR.w), uK); ln = mix(clamp(sp*.022,.06,1.2), max(wd,min(sp*.010,.5)), uK); 
      vW = c + sx*position.x*wd + ax*position.y*ln; vU = position.xy; vA = uA*smoothstep(B*.5,B*.32,d)*smoothstep(.4,1.4,d); gl_Position = project(vW); }`,
      /* glsl */`uniform float uK; varying vec2 vU; varying vec3 vW; varying float vA; void main(){ float a = uK > .5 ? smoothstep(1.,.25,length(vU)) : (1.-abs(vU.x))*smoothstep(1.,.3,abs(vU.y))*.42; vec3 c = mix(uAmbH*1.25+uSunC*.25, uAmbT*.95+uSunC*.6, uK); gl_FragColor = vec4(c, a*vA); }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u })); this.m.renderOrder = 9; scene.add(this.m);
  }
  update(w, vel, px) { const u = this.u; u.uK.value = w.flake; u.uA.value = w.fall; u.uV.value.copy(vel); u.uPx.value = px; this.m.visible = w.fall > .01; this.g.instanceCount = Math.round(this.N * Math.min(1, .25 + w.fall * .75)); }
}

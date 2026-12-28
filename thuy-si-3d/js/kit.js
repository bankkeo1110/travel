import * as THREE from 'three';
import { U, W, material, heightAt, arrayTex } from './world.js';

/* ---------- models made in Blender (src/blender): summit buildings, herd, signs, cabins ---------- */
const DIP = 6.7e-8, ALL = ['berghaus', 'chalet', 'farm', 'link', 'station', 'tower', 'solar', 'hut', 'signpost', 'fence', 'bench', 'cow0', 'cow1', 'cow2', 'cow3', 'cabin', 'pylon', 'glider'];
let K;                                               // buffers and materials, once per visit
export async function loadKit() {
  if (K) return K; const get = (u, as) => fetch('data/kit/' + u).then(r => { if (!r.ok) throw Error(u); return r[as](); });
  const [head, gz, col, nor] = await Promise.all([get('summit.json', 'json'), get('summit.gz', 'arrayBuffer'), get('mat.jpg', 'blob'), get('mat_n.jpg', 'blob')]);
  const u8 = new Uint8Array(gz), buf = u8[0] === 31 && u8[1] === 139 ? await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : gz;   // some hosts unpack .gz on the way
  const layers = async b => { const i = await createImageBitmap(b), S = 512, c = Object.assign(document.createElement('canvas'), { width: S, height: i.height }).getContext('2d', { willReadFrequently: true }); c.drawImage(i, 0, 0); return Array.from({ length: i.height / S }, (_, k) => c.getImageData(0, k * S, S, S).data); };
  const geo = {}; for (const k of ALL) {
    const [o, n, io, m, r] = head[k], v = new THREE.InterleavedBuffer(new Float32Array(buf, o, n * 7), 7), b = new THREE.InterleavedBuffer(new Int8Array(buf, o, n * 28), 28), c = new THREE.InterleavedBuffer(new Uint8Array(buf, o, n * 28), 28), g = geo[k] = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(v, 3, 0)); g.setAttribute('aT', new THREE.InterleavedBufferAttribute(v, 2, 4)); g.setAttribute('aN', new THREE.InterleavedBufferAttribute(b, 4, 12, true)); g.setAttribute('aC', new THREE.InterleavedBufferAttribute(c, 4, 24)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, io, m), 1)); g.r = r;
  }
  const uniforms = { uKc: { value: arrayTex(await layers(col), 512, 4, { repeat: true, srgb: true }) }, uKn: { value: arrayTex(await layers(nor), 512, 4, { repeat: true }) } };
  const vs = /* glsl */`attribute vec4 aN,aC; attribute vec2 aT; varying vec3 vW,vN,vC; varying vec2 vT; varying float vA; flat varying float vL;
#ifndef SOLO
    attribute vec4 aI,aJ;                            // place and heading; width, depth, slope along x, seed (grazing when above 1)
#endif
    void main(){ vec3 p = position, n = aN.xyz; vC = pow(aC.rgb/255., vec3(2.2)); vL = aC.a; vT = aT; vA = aN.w;
#ifdef SOLO
      vW = (modelMatrix*vec4(p,1.)).xyz; vN = mat3(modelMatrix)*n;
#else
      if (aJ.w > 1.) { float k = smoothstep(.72,1.2,p.x), t = uT*.55+aJ.w*7.; p.y += k*.07*sin(t)*sin(t*.37); p.z += k*.05*sin(t*.61) + smoothstep(-.88,-.98,p.x)*(1.1-p.y)*.22*sin(uT*1.9+aJ.w*3.); }
      p *= vec3(aJ.x, 1., aJ.y); p.y += p.x*aJ.z; n = normalize(n/vec3(aJ.x,1.,aJ.y)); float c = cos(aI.w), s = sin(aI.w); vW = aI.xyz + vec3(c*p.x-s*p.z, p.y, s*p.x+c*p.z); vN = vec3(c*n.x-s*n.z, n.y, s*n.x+c*n.z);
#endif
      gl_Position = project(vW); }`, va = 'varying vec3 vW,vN,vC; varying vec2 vT; varying float vA; flat varying float vL;';
  const fs = va + /* glsl */`uniform sampler2DArray uKc,uKn; void main(){ vec3 n = normalize(vN), V = normalize(vW-uCam); if (dot(n,V) > 0.) n = -n; float D = distance(vW,uCam), L = floor(vL+.5); vec3 c = vC; float glow = 0., gl = 0.;
      if (L > 9.5) {                                 // window glass: the sky in front of a dim room
        float F = .06+.94*pow(1.-max(dot(-V,n),0.),4.); vec3 R = reflect(V,n); c = mix(vec3(.018,.016,.014), vec3(.05,.045,.04), hash(floor(vW.xz*.6)+floor(vW.y*.5))); gl = 1.;
        vec3 col = c*(uSunC*max(dot(n,uSun),0.)*shadeAt(vW)*.4+ambient(n)) + sky(vec3(R.x,abs(R.y)+.02,R.z))*mix(.32,1.,F)*vA + uSunC*shadeAt(vW)*pow(max(dot(R,uSun),0.),900.)*9. + step(.35,hash(floor(vW.xz*.4)))*(uNight+uOver*.12)*vec3(1.,.56,.22)*.055;
        gl_FragColor = vec4(aerial(col,vW),1.); return; }
      c *= texture(uKc,vec3(vT,L)).rgb * (L < .5 ? 1.12 : 1.);
      if (D < 90.) { vec3 dx = dFdx(vW), dy = dFdy(vW); vec2 ux = dFdx(vT), uy = dFdy(vT); float k = ux.x*uy.y-ux.y*uy.x; if (abs(k) > 1e-12) { vec3 T = normalize((dx*uy.y-dy*ux.y)*sign(k)), B = normalize((dy*ux.x-dx*uy.x)*sign(k)), m = texture(uKn,vec3(vT,L)).rgb*2.-1.; n = normalize(n + (T*m.x+B*m.y)*(L < .5 ? .15 : .9)*(1.-smoothstep(45.,90.,D))); } }
      float sn = snowAt(vW,vec3(0.,1.,0.))*smoothstep(.45,.75,n.y)*smoothstep(.35,.7,vA); c = mix(c, vec3(.84,.87,.91), sn); c *= 1.-uWet*.3; float nl = max(dot(n,uSun),0.), sm = D < 400. ? shadowMap(vW+normalize(vN)*.05,nl) : 1., sh = shadeAt(vW)*cloudShadow(vW)*sm, ao = vA*vA*.35+vA*.65;
      vec3 col = c*(uSunC*nl*sh*mix(.6,1.,ao) + ambient(n)*ao + uAmbG*.35*ao*(.5-.5*n.y)); if (L > 3.5 && L < 4.5 || L > 7.5 && L < 8.5) { float F = .04+.96*pow(1.-max(dot(-V,n),0.),5.); col += (F*.55+.02)*sky(reflect(V,n))*ao*(L > 7.5 ? 1. : .45) + uSunC*sh*pow(max(dot(n,normalize(uSun-V)),0.),90.)*.25; }
      gl_FragColor = vec4(aerial(col,vW),1.); }`;
  const dark = va + 'void main(){ gl_FragColor = vec4(1.); }', M = (f, d, side) => material(vs, f, { surf: true, uniforms, defines: d, side });
  return K = { geo, inst: M(fs, {}, THREE.FrontSide), solo: M(fs, { SOLO: '' }, THREE.DoubleSide), instS: M(dark, { SHADOW: '' }, THREE.DoubleSide), soloS: M(dark, { SHADOW: '', SOLO: '' }, THREE.DoubleSide) };
}
const plain = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };
// a single moving model with its own matrix
export function solo(name, scene, sh) { const m = plain(K.geo[name], K.solo); scene.add(m); m.sh = plain(K.geo[name], K.soloS); m.sh.matrixAutoUpdate = false; sh.add(m.sh); return m; }

/* ---------- the Niederhorn: footprints from OSM, mast, solar field and two farm buildings from the swisstopo photograph ---------- */
const SITE = [['berghaus', -28, 28, -28], ['chalet', -77, 39, -12], ['link', -62.5, 36, 78], ['station', 30, -1, 24], ['tower', -97.8, 16.8, 35], ['solar', -79, 21, -9], ['farm', 89.4, -42, -8], ['hut', 142.5, 31.7, -15, 1.6, 1.3]];
const REACH = { signpost: 420, fence: 420, bench: 260, cow0: 750, cow1: 750, cow2: 750, cow3: 750, hut: 4000, solar: 1600, link: 4000, farm: 6000 };
export class Kit {
  static huts = [];
  // footprints that a model stands in for; called for every mapped building
  static claim(x, z, w, d, a) { if (!K || W.set !== 'niederhorn') return false; const r = Math.hypot(x, z); if (r < 100) return true; if (r < 1500 && w * d < 160) { Kit.huts.push([x, z, a, w, d]); return true; } return false; }
  constructor(scene, sh) {
    const L = this.L = {}, add = (k, x, y, z, a, sx = 1, sz = 1, sl = 0, seed = 0) => (L[k] ||= []).push([x, y - (x * x + z * z) * DIP, z, a, sx, sz, sl, seed]), rad = Math.PI / 180;
    let s = 77; const rnd = () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, (s >>> 0) / 4294967296);
    for (const [k, x, z, a, sx, sz] of SITE) add(k, x, heightAt(x, z) + (k === 'hut' ? -.7 : k === 'solar' || k === 'tower' ? 0 : .35), z, a * rad, sx, sz);
    for (const [x, z, a, w, d] of Kit.huts.splice(0)) { const c = Math.cos(a * rad), n = Math.sin(a * rad); let y = -1e9; for (const u of [-1, 1]) for (const v of [-1, 1]) y = Math.max(y, heightAt(x + c * u * w / 2 - n * v * d / 2, z + n * u * w / 2 + c * v * d / 2)); const long = w >= d; add('hut', x, y - 1.1, z, a * rad + (long ? 0 : Math.PI / 2), Math.max(.5, (long ? w : d) / 10), Math.max(.5, (long ? d : w) / 7)); }
    // along the ridge path
    const P = W.meta.walk, S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const at = (d, off) => { let i = S.findIndex(v => v > d); if (i < 1) i = P.length - 1; const a = P[Math.max(0, i - 3)], b = P[Math.min(P.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, t = (d - S[i - 1]) / (S[i] - S[i - 1] || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t - dz * off, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t + dx * off, Math.atan2(dz, dx)]; };
    const all = [...P, ...W.meta.bike], off = (x, z) => { let m = 1e9; for (const q of all) m = Math.min(m, Math.hypot(q[0] - x, q[1] - z)); return m; };
    const T = S.at(-1), steep = (x, z, r = 1.5) => Math.hypot(heightAt(x + r, z) - heightAt(x - r, z), heightAt(x, z + r) - heightAt(x, z - r)) / 2 / r;
    for (const d of [34, 420, 1290, 1900, 2700, T - 12]) { const [x, z, a] = at(d, -1.9); add('signpost', x, heightAt(x, z), z, a); }
    for (const d of [62, 250, 610, 1010, 1420, 2110, 2900, 3600]) { const [x, z] = at(d, 3.1); if (steep(x, z) < .3) add('bench', x, heightAt(x, z) - .03, z, -35 * rad); }   // facing the Eiger
    for (const [d0, d1, o] of [[70, 390, 6.5], [500, 860, -6], [1080, 1420, 7], [1700, 2050, 6]]) for (let d = d0; d < d1; d += 3) {
      const [x, z] = at(d, o), [u, v] = at(d + 3, o), l = Math.hypot(u - x, v - z), X = (x + u) / 2, Z = (z + v) / 2; if (l > 4.4 || l < 1.8 || steep(X, Z) > .55 || off(X, Z) < 2.2) continue; const h0 = heightAt(x, z), h1 = heightAt(u, v); add('fence', X, (h0 + h1) / 2, Z, Math.atan2(v - z, u - x), l / 3, 1, (h1 - h0) / l); }
    // the herd: open, gentle grass near the path, a few beasts together
    const wet = (x, z) => { const [a, b, w] = W.win[0], n = W.wet.w, i = Math.floor((x - a) / w * n), j = Math.floor((z - b) / w * n), o = (j * n + i) * 4, m = W.wet.data; return m[o] > 40 || m[o + 1] > 90 || m[o + 2] > 20; };
    for (const [d, o, n] of [[150, 26, 9], [330, 34, 7], [640, -24, 6], [980, 30, 8], [1500, 28, 7], [2300, 26, 7], [3100, 30, 6]]) { const [cx, cz] = at(d, o); for (let i = 0, k = 0; i < 60 && k < n; i++) { const x = cx + (rnd() - .5) * 52, z = cz + (rnd() - .5) * 40; if (wet(x, z) || steep(x, z, 1) > .38 || off(x, z) < 5 || Math.hypot(x, z) < 45) continue; if ((this.herd ||= []).some(q => Math.hypot(q[0] - x, q[1] - z) < 3.2)) continue; this.herd.push([x, z]); const a = rnd() * 6.283, c = Math.cos(a), t = Math.sin(a), q = rnd() < .5 ? 0 : 1 + Math.floor(rnd() * 3), e = .96 + rnd() * .12; add('cow' + q, x, heightAt(x, z) - .03, z, a, e, e, Math.max(-.3, Math.min(.3, (heightAt(x + c * .6, z + t * .6) - heightAt(x - c * .6, z - t * .6)) / 1.2)), q === 2 ? 0 : 1.01 + rnd()); k++; } }
    this.m = Object.entries(L).map(([k, l]) => {
      const g = new THREE.InstancedBufferGeometry(), src = K.geo[k]; g.index = src.index; for (const a in src.attributes) g.setAttribute(a, src.attributes[a]);
      const I = new THREE.InstancedBufferAttribute(new Float32Array(l.length * 4), 4), J = new THREE.InstancedBufferAttribute(new Float32Array(l.length * 4), 4); g.setAttribute('aI', I); g.setAttribute('aJ', J); const o = { k, l, g, I, J, a: plain(g, K.inst), h: plain(g, K.instS), r: src.r, far: REACH[k] || 9000 }; scene.add(o.a); sh.add(o.h); return o;
    });
    this.fly = [0, 1, 2].map(i => ({ m: solo('glider', scene, sh), i }));
  }
  update(t, cam, fwd) {
    for (const o of this.m) {                        // only what is near enough and not behind the camera
      let n = 0, d0 = 1e9; if (!(o.k.startsWith('cow') && U.uSnow.value > .4)) for (const q of o.l) {   // the herd goes down before the snow
        const x = q[0] - cam.x, y = q[1] - cam.y, z = q[2] - cam.z, d = Math.hypot(x, y, z), r = o.r * Math.max(q[4], q[5]); if (d > o.far || x * fwd.x + y * fwd.y + z * fwd.z < -r - 25) continue; o.I.array.set(q.slice(0, 4), n * 4); o.J.array.set(q.slice(4), n * 4); d0 = Math.min(d0, d - r); n++; }
      o.a.visible = n > 0; o.h.visible = n > 0 && d0 < 220; o.g.instanceCount = n; o.I.needsUpdate = o.J.needsUpdate = true;
    }
    for (const { m, i } of this.fly) { const a = t * .045 * (i % 2 ? -1 : 1) + i * 2.1, R = 130 + i * 60, cx = [60, -190, 420][i], cz = [230, 170, 160][i], s = i % 2 ? -1 : 1; m.position.set(cx + Math.cos(a) * R, 1990 + i * 28 + Math.sin(t * .05 + i) * 22, cz + Math.sin(a) * R); m.rotation.set(0, -a + (s > 0 ? 0 : Math.PI), .30 * s, 'YXZ'); m.updateMatrixWorld(); m.sh.matrix.copy(m.matrixWorld); }
  }
}
// spruces and boulders for every place: plain float attributes so that they mix with the generated trees
export async function loadNature() {
  const [h, b] = await Promise.all([fetch('data/kit/nature.json').then(r => r.json()), fetch('data/kit/nature.bin').then(r => r.arrayBuffer())]), out = {}, d = new DataView(b);
  for (const [k, [o, n, io, m]] of Object.entries(h)) { const p = new Float32Array(n * 3), N = new Float32Array(n * 3), a = new Float32Array(n), t = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = o + i * 20; for (let j = 0; j < 3; j++) { p[i * 3 + j] = d.getFloat32(q + j * 4, true); N[i * 3 + j] = d.getInt8(q + 12 + j) / 127; } a[i] = d.getInt8(q + 15) / 127; t[i * 2] = d.getUint16(q + 16, true) / 65535; t[i * 2 + 1] = d.getUint16(q + 18, true) / 65535; }
    const g = out[k] = new THREE.BufferGeometry(); for (const [e, v, s] of [['position', p, 3], ['normal', N, 3], ['uv', t, 2], ['ao', a, 1]]) g.setAttribute(e, new THREE.BufferAttribute(v, s)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.slice(io, io + m * 4)), 1)); }
  return out;
}

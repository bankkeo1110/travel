import * as THREE from 'three';
import { loadKit, loadNature } from './kit.js';
import { COMMON, LIGHT, SURF } from './glsl.js';
import { heights } from './photo.js';

export const U = {};                                 // every shared uniform lives here
const v3 = (...a) => ({ value: new THREE.Vector3(...a) }), num = v => ({ value: v }), nul = () => ({ value: null });
for (const k of ['uH0','uH1','uH2','uNz','uSky','uS0','uS1','uSMt','uMa','uMb','uP0','uM2','uN0','uN1','uN2','uCol','uNor','uN3','uPh']) U[k] = nul();
Object.assign(U, { uPw: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 1, 0)) }, uPg: v3(1, 1, 1), uWild: num(0), uPV: { value: new THREE.Matrix4() }, uSM: { value: new THREE.Matrix4() }, uCam: v3(), uSMc: v3(), uW0: v3(), uW1: v3(), uW2: v3(),
  uSun: v3(0, 1, 0), uSunC: v3(), uAmbT: v3(), uAmbH: v3(), uAmbG: v3(), uCl: { value: new THREE.Vector4(3000, 3900, .4, 1) },
  uFc: num(2 / Math.log2(260001)), uT: num(0), uSnow: num(0), uWet: num(0), uHaze: num(4e-6), uFog: num(0), uNight: num(0), uOver: num(0), uWind: num(1), uSMon: num(0), uLake: num(558), uLeafy: num(0), uBio: v3(1, 0, 4300), uTint: v3(1, 1, 1) });

export function material(vs, fs, o = {}) {
  const { uniforms = {}, light = true, surf = false, ...rest } = o;
  const head = COMMON + (light ? LIGHT : '') + (surf ? SURF : '');
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: head + vs, fragmentShader: head + fs, ...rest });
}

/* ---------- data files ---------- */
// PNGs are decoded by hand: 16-bit heights would lose precision in a canvas.
async function png(buf) {
  const d = new DataView(buf); let p = 8, w, h, bits, type; const idat = [];
  while (p < buf.byteLength) {
    const n = d.getUint32(p), t = d.getUint32(p + 4);
    if (t === 0x49484452) { w = d.getUint32(p + 8); h = d.getUint32(p + 12); bits = d.getUint8(p + 16); type = d.getUint8(p + 17); }
    else if (t === 0x49444154) idat.push(new Uint8Array(buf, p + 8, n));
    p += n + 12;
  }
  const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type], bpp = ch * bits / 8, row = w * bpp, out = new Uint8Array(row * h);
  for (let y = 0, s = 0; y < h; y++) {
    const f = raw[s++], o = y * row, u = o - row;
    for (let x = 0; x < row; x++) {
      const a = x >= bpp ? out[o + x - bpp] : 0, b = y ? out[u + x] : 0; let q = 0;
      if (f === 1) q = a; else if (f === 2) q = b; else if (f === 3) q = (a + b) >> 1;
      else if (f === 4) { const c = x >= bpp && y ? out[u + x - bpp] : 0, e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c); q = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = raw[s++] + q;
    }
  }
  return { w, h, ch, bits, data: out };
}
function dataTex(data, w, h, format, type, o = {}) {
  const t = new THREE.DataTexture(data, w, h, format, type); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1;
  if (o.mips) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; }
  if (o.nearest) t.magFilter = t.minFilter = THREE.NearestFilter;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true; return t;
}
export function arrayTex(layers, n, ch, o = {}) {
  const d = new Uint8Array(n * n * ch * layers.length); layers.forEach((l, i) => d.set(l, i * n * n * ch));
  const t = new THREE.DataArrayTexture(d, n, n, layers.length); t.format = FMT[ch]; t.type = THREE.UnsignedByteType; t.unpackAlignment = 1; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
const FMT = { 1: THREE.RedFormat, 2: THREE.RGFormat, 4: THREE.RGBAFormat };
export const W = { meta: null, H: [], n: [], win: [], lake: 558, wet: null, decks: [] };

function normals(h, n, cell) {                        // half-float so that soft snow slopes show no banding
  const o = new Uint16Array(n * n * 2), hf = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, dx = (h[y * n + Math.min(n - 1, x + 1)] - h[y * n + Math.max(0, x - 1)]) / (2 * cell), dz = (h[Math.min(n - 1, y + 1) * n + x] - h[Math.max(0, y - 1) * n + x]) / (2 * cell);
    o[i * 2] = hf(-dx); o[i * 2 + 1] = hf(-dz);       // slopes, not unit normals: they filter better
  }
  return dataTex(o, n, n, THREE.RGFormat, THREE.HalfFloatType, { mips: true });
}

async function fetchAll(jobs, progress) {
  let done = 0; return Promise.all(jobs.map(async ([u, as]) => { const r = await fetch(u); if (!r.ok) throw new Error(`Không tải được ${u} (${r.status})`); const b = await r[as](); progress(++done / jobs.length); return b; }));
}
export async function loadSurfaces() {
  const tex = { uCol: ['turf', 'meadow', 'trail', 'rock', 'snow'], uNor: ['turf_n', 'trail_n', 'rock_n', 'snow_n'] }, names = Object.values(tex).flat(), blobs = await fetchAll([...names.map(k => [`data/tex/${k}.jpg`, 'blob']), ['data/kit/spruce.webp', 'blob'], ['data/kit/plants.webp', 'blob']], () => {});
  const pics = Object.fromEntries(await Promise.all(names.map(async (k, i) => [k, await createImageBitmap(blobs[i])]))), [leaf, herb] = await Promise.all(blobs.slice(-2).map(b => createImageBitmap(b, { premultiplyAlpha: 'none' }))), tx = i => { const t = new THREE.Texture(i); t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
  W.needles = tx(leaf); W.plants = tx(herb); W.nature = await loadNature();
  const S = 1024, c2 = Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d', { willReadFrequently: true });
  for (const [u, l] of Object.entries(tex)) U[u].value = arrayTex(l.map(k => { c2.drawImage(pics[k], 0, 0, S, S); return c2.getImageData(0, 0, S, S).data; }), S, 4, { repeat: true, srgb: u === 'uCol' });
}
// terrain, masks and objects of one region; replaces whatever region was loaded before
// the 30 m heights of Vietnam include the roofs: under dense building, use the lowest ground around instead
function street(h, b) {
  const n = 2048, m = 256, lo = new Float32Array(m * m).fill(1e9), w = new Float32Array(m * m); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j >> 3) * m + (i >> 3), o = j * n + i; if (h[o] < lo[k]) lo[k] = h[o]; w[k] += b[o * 4] / 16320; }
  const pass = (a, r, f) => { for (const [s, t] of [[1, m], [m, 1]]) { const c = a.slice(); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let v = f === 'min' ? 1e9 : 0; for (let d = -r; d <= r; d++) { const q = c[Math.max(0, Math.min(m - 1, x + d)) * s + y * t]; v = f === 'min' ? Math.min(v, q) : v + q / (2 * r + 1); } a[x * s + y * t] = v; } } };
  pass(lo, 2, 'min'); pass(lo, 2); pass(lo, 1); pass(w, 2);
  const at = (a, x, y) => { const u = Math.max(0, Math.min(m - 1.001, x / 8 - .44)), v = Math.max(0, Math.min(m - 1.001, y / 8 - .44)), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * m + i; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + m] * (1 - f) + a[k + m + 1] * f) * g; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = Math.min(1, at(w, i, j) * 7); if (k > .01) { const o = j * n + i, g = at(lo, i, j) + .6; if (g < h[o]) h[o] += (g - h[o]) * k * Math.max(0, Math.min(1, (34 - h[o] + g) / 14)); } }
}
export async function loadRegion(loc, progress) {
  const names = ['near_h','mid_h','far_h','near_a','near_b','near_p','mid_a','mid_b','far_a'].map(n => `data/${loc}/${n}.png`);
  const kit = loc === 'niederhorn' ? loadKit().catch(e => console.error(e)) : 0;   // the summit still stands without its models
  const [meta, ...bufs] = await fetchAll([[`data/${loc}/meta.json`, 'json'], ...names.map(n => [n, 'arrayBuffer'])], progress);
  const px = []; for (const b of bufs) px.push(await png(b));
  for (const k of ['uH0', 'uH1', 'uH2', 'uN0', 'uN1', 'uN2', 'uMa', 'uMb', 'uP0', 'uM2']) U[k].value?.dispose();
  W.meta = meta; W.set = loc; W.lake = U.uLake.value = meta.lake ?? 558; W.decks = []; U.uBio.value.set(...meta.bio || [1, 0, 4300]); U.uTint.value.set(...meta.tint || [1, 1, 1]); U.uLeafy.value = meta.leafy || 0; U.uWild.value = meta.town === 1 ? .75 : +!!meta.bio;   /* 1: nothing mapped, .75: mapped, but trees follow the photograph */ const hs = meta.hs || 10;
  const fine = await Promise.all([heights(meta, meta.win.near, 2048, 13), heights(meta, meta.win.mid, 2048, 11)].map(q => q.catch(() => null)));   // real detail where the network allows it
  if (meta.town && fine[0]) street(fine[0], px[4].data);
  W.kit = !!await kit;
  ['near', 'mid', 'far'].forEach((k, i) => {
    const { data, w } = px[i], n = fine[i] ? 2048 : w, h = fine[i] || new Float32Array(n * n); W.n[i] = n; if (!fine[i]) for (let j = 0; j < h.length; j++) h[j] = (data[j * 2] << 8 | data[j * 2 + 1]) / hs;
    W.H[i] = h; W.win[i] = meta.win[k]; U['uW' + i].value.set(...meta.win[k]);
    U['uH' + i].value = dataTex(h, n, n, THREE.RedFormat, THREE.FloatType, { nearest: true }); U['uN' + i].value = normals(h, n, meta.win[k][2] / n);
  });
  const [m0a, m0b, p0, m1a, m1b, m2] = px.slice(3), four = p => { if (p.ch === 4) return p.data; const o = new Uint8Array(p.w * p.h * 4); for (let i = 0; i < p.w * p.h; i++) { o[i * 4] = p.data[i * 2]; o[i * 4 + 1] = p.data[i * 2 + 1]; } return o; }; W.wet = m0a; U.uMa.value = arrayTex([m0a.data, m1a.data], m0a.w, 4); U.uMb.value = arrayTex([four(m0b), four(m1b)], m0b.w, 4);
  for (const [k, p] of [['uP0', p0], ['uM2', m2]]) U[k].value = dataTex(p.data, p.w, p.h, FMT[p.ch], THREE.UnsignedByteType, { mips: true });
}

/* ---------- noise ---------- */
export function makeNoise() {
  const n = 256, o = new Uint8Array(n * n * 4); let s = 9; const rnd = () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, (s >>> 0) / 4294967296);
  const lat = [...Array(4)].map(() => [...Array(8)].map((_, k) => Float32Array.from({ length: 4 ** (k + 1) }, rnd)));
  const val = (g, m, x, y) => { let i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = (p, q) => g[(q & m - 1) * m + (p & m - 1)]; return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v; };
  for (let c = 0; c < 4; c++) {
    const f = new Float32Array(n * n); let lo = 9, hi = -9;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = 1; for (let k = c === 2 ? 5 : 1; k < 7; k++) { const m = 2 ** (k + 1); v += a * val(lat[c][k], m, x / n * m, y / n * m); a *= c === 1 ? .72 : .52; } f[y * n + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < f.length; i++) o[i * 4 + c] = Math.max(0, Math.min(255, ((f[i] - lo) / (hi - lo)) * 255));
  }
  W.nz = o; U.uNz.value = dataTex(o, n, n, THREE.RGBAFormat, THREE.UnsignedByteType, { mips: true, repeat: true });
  // tiling Worley/value volume for the clouds
  const N = 48, g = new Uint8Array(N ** 3), pts = [4, 8, 16].map(m => Float32Array.from({ length: m ** 3 * 3 }, rnd)), f = new Float32Array(N ** 3);
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    let v = 0;
    [4, 8, 16].forEach((m, k) => {
      const X = x / N * m, Y = y / N * m, Z = z / N * m, a = Math.floor(X), b = Math.floor(Y), c = Math.floor(Z); let d = 9;
      for (let dz = -1; dz < 2; dz++) for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const j = (((c + dz + m) % m * m + (b + dy + m) % m) * m + (a + dx + m) % m) * 3, p = pts[k], q = (a + dx + p[j] - X) ** 2 + (b + dy + p[j + 1] - Y) ** 2 + (c + dz + p[j + 2] - Z) ** 2; if (q < d) d = q;
      }
      v += (1 - Math.min(1, Math.sqrt(d))) * [.6, .27, .13][k];
    });
    g[i] = Math.max(0, Math.min(255, (v - .12) * 340));
  }
  const t = new THREE.Data3DTexture(g, N, N, N); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; U.uN3.value = t;
}

/* ---------- heights on the CPU, the same maths as the shader ---------- */
const bs = t => { const a = 1 - t; return [a * a * a / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6]; };
const cl = (i, n) => i < 0 ? 0 : i >= n ? n - 1 : i;
function cub(k, x, z) { const [x0, z0, s] = W.win[k], h = W.H[k], n = W.n[k], u = (x - x0) / s * n - .5, v = (z - z0) / s * n - .5, i = Math.floor(u), j = Math.floor(v), a = bs(u - i), b = bs(v - j); let r = 0; for (let y = 0; y < 4; y++) for (let q = 0; q < 4; q++) r += a[q] * b[y] * h[cl(j - 1 + y, n) * n + cl(i - 1 + q, n)]; return r; }
function lin(k, x, z) { const [x0, z0, s] = W.win[k], h = W.H[k], n = W.n[k], u = (x - x0) / s * n - .5, v = (z - z0) / s * n - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, t = (a, b) => h[cl(b, n) * n + cl(a, n)]; return (t(i, j) * (1 - f) + t(i + 1, j) * f) * (1 - g) + (t(i, j + 1) * (1 - f) + t(i + 1, j + 1) * f) * g; }
const ins = (k, x, z, b) => { const [x0, z0, s] = W.win[k]; return Math.max(0, Math.min(1, Math.min(x - x0, z - z0, x0 + s - x, z0 + s - z) / b)); };
export function heightAt(x, z) {
  const e0 = ins(0, x, z, 500), e1 = ins(1, x, z, 2500); let h = 0;
  if (e0 < 1) { h = e1 > 0 ? cub(1, x, z) : 0; if (e1 < 1) h = lin(2, x, z) * (1 - e1) + h * e1; }
  if (e0 > 0) h = h * (1 - e0) + cub(0, x, z) * e0;
  if (e0 === 1 && h > W.lake + .2) {
    const u = x / 90 * 256 - .5, v = z / 90 * 256 - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, t = (a, b) => W.nz[((b & 255) * 256 + (a & 255)) * 4] / 255, s = Math.min(1, (h - W.lake - .2) / 3.8);
    h += (((t(i, j) * (1 - f) + t(i + 1, j) * f) * (1 - g) + (t(i, j + 1) * (1 - f) + t(i + 1, j + 1) * f) * g) - .5) * 1.1 * s * s * (3 - 2 * s);
  }
  return h - (x * x + z * z) * 6.7e-8;
}

export function isWater(x, z) { const [x0, z0, s] = W.win[0], m = W.wet, i = Math.floor((x - x0) / s * m.w), j = Math.floor((z - z0) / s * m.h); return i >= 0 && j >= 0 && i < m.w && j < m.h && m.data[(j * m.w + i) * 4 + 2] > 127; }
// ground or bridge deck under someone standing at height y
export function floorAt(x, z, y = -1e9) {
  let h = heightAt(x, z);
  for (const d of W.decks) { const t = ((x - d.ax) * d.dx + (z - d.az) * d.dz) / d.l; if (t < -.6 || t > d.l + .6 || Math.abs((x - d.ax) * d.dz - (z - d.az) * d.dx) / d.l > d.w + 1) continue; const q = d.ya + (d.yb - d.ya) * Math.max(0, Math.min(1, t / d.l)); if (y > q - 3 && q > h) h = q; }
  return h;
}

/* ---------- terrain: continuous-LOD quadtree drawn as one instanced patch ---------- */
const P = 32, RANGE = [48, 180, 480, 1200, 3600, 9000, 24000, 52000, 120000, 1e9];
const FACE = /* glsl */`
uniform sampler2DArray uCol, uNor;    // uCol: grass, meadow, gravel, rock, snow; uNor: grass, gravel, rock, snow
varying vec3 vW;
vec3 gX, gY;                                         // screen-space derivatives of P, taken outside any branch
vec3 tri(sampler2DArray t, float l, vec3 p, float s, vec3 w){ vec3 q = p/s, a = gX/s, b = gY/s; const vec2 f = vec2(1.,-1.); return textureGrad(t,vec3(q.zy,l),a.zy,b.zy).rgb*w.x + textureGrad(t,vec3(q.xz,l),a.xz,b.xz).rgb*w.y + textureGrad(t,vec3(q.xy*f,l),a.xy*f,b.xy*f).rgb*w.z; }
vec3 gDeep;
vec3 waterLook(vec3 P, vec3 V, float d, float shade){
  float w1 = uT * .6, amp = mix(.055, .012, smoothstep(200., 6000., d)) * (1. + uWet * 1.2);
  float lo_ = max(0., log2(d*.0016*20.)); vec2 g = (textureLod(uNz, P.xz/13. + w1*.02, lo_).ra - textureLod(uNz, P.zx/11. - w1*.017, lo_).ar) + .7*(textureLod(uNz, P.xz/47. - w1*.006, max(0.,lo_-1.8)).ga - .5) + .6*(textureLod(uNz, P.xz/900. + w1*.0004, max(0.,lo_-6.)).ra - .5);
  vec3 n = normalize(vec3(g.x*amp, 1., g.y*amp)), R = reflect(V, n); R.y = max(R.y, .004); R = normalize(R);
  float F = .02 + .98 * pow(1. - max(dot(-V, n), 0.), 5.);
  vec3 refl = sky(R); float t = 60.;
  for (int i = 0; i < 18; i++) {                       // mirror the mountains by walking the height map
    vec3 q = P + R * t; float h = hLin(uH1, uW1, q.xz) - dot(q.xz,q.xz)*6.7e-8;
    if (q.y < h) { float lo = t/1.38, hi = t; for (int k = 0; k < 5; k++) { float md = (lo+hi)*.5; q = P+R*md; h = hLin(uH1, uW1, q.xz) - dot(q.xz,q.xz)*6.7e-8; if (q.y < h) hi = md; else lo = md; } vec4 m = textureLod(uMa,vec3((q.xz - uW1.xy) / uW1.z,1.), 2.); float sn = smoothstep(-90., 200., alp(h) - mix(2950., 420., uSnow));
      vec3 c = mix(mix(vec3(.10,.12,.035), vec3(.02,.035,.012), m.r), vec3(.2,.19,.17), m.g); c = mix(c, vec3(.75), sn * (1. - m.r*.5));
      vec2 sl = textureLod(uN1, (q.xz - uW1.xy) / uW1.z, 1.).rg; vec3 nn = normalize(vec3(sl.x, 1., sl.y));
      refl = aerial(c * (uSunC * max(dot(nn, uSun), 0.) * shadeAt(vec3(q.x,h,q.z)) + ambient(nn)), vec3(q.x, h, q.z)); break; }
    t *= 1.38;
  }
  vec3 body = gDeep * (uSunC * max(uSun.y, 0.) * shade + ambient(vec3(0,1,0)));
  vec3 H = normalize(uSun - V); float gl = pow(max(dot(n, H), 0.), mix(900., 260., smoothstep(100., 4000., d)));
  return mix(body, refl, F) + uSunC * gl * shade * F * 14.;
}
void main(){
  vec3 P = vW, V = P - uCam; gX = dFdx(P); gY = dFdy(P); float d = length(V); V /= d; vec2 p = P.xz;
  float e0 = inside(uW0, p, 500.), e1 = inside(uW1, p, 2500.);
  vec2 sl = mix(mix(texture(uN2, (p-uW2.xy)/uW2.z).rg, texture(uN1, (p-uW1.xy)/uW1.z).rg, e1), texture(uN0, (p-uW0.xy)/uW0.z).rg, e0);
  Mask m = masks(p, e0, e1); vec3 n = normalize(vec3(sl.x, 1., sl.y)), n0 = n;
  vec4 a = texture(uNz, p/2300.), b = texture(uNz, p/310.), c = mix(texture(uNz, p/47.), texture(uNz, mat2(.83,.56,-.56,.83)*p/83.7), .5), f = texture(uNz, p/6.1);
  if (e1 < 1.) { float z = 1.-e1; float s = 1.-n.y;   // beyond the mapped area cover follows height and slope
    m.forest = mix(m.forest, smoothstep(.35,.6, a.r*.6+b.g*.4+s*.8) * smoothstep(1850.,1650.,alp(P.y)) * smoothstep(.01,.05,s), z);
    m.rock = mix(m.rock, max(smoothstep(.28,.42,s+(b.r-.5)*.2), smoothstep(2250.,2700.,alp(P.y)+(b.r-.5)*600.)), z); }
  vec4 ph = photo(p, gX.xz, gY.xz); if (uPg.x > 1.) ph.a *= 1. - .92*smoothstep(2350.,2900.,alp(P.y)); vec3 rkD = vec3(1.); gDeep = mix(vec3(.006,.052,.062), ph.rgb*.55, ph.a*.7);
  m.water *= smoothstep(.45,.2,length(sl)); if (uWild > .9 && P.y + dot(p,p)*6.7e-8 < .5 && length(sl) < .12) m.water = 1.;
  c = mix(vec4(.5), (c-.5)*1.45+.5, 1.-.75*smoothstep(3000.,14000.,d));
  float near = 1. - smoothstep(60., 260., d), mid_ = 1. - smoothstep(400., 2600., d);

  // --- meadow
  vec3 gt = grassPlain(p, P.y), det = texture(uCol,vec3(p/2.3,0.)).rgb / vec3(.101,.143,.029);
  vec3 mead = texture(uCol,vec3(p/5.7 + b.xy*.3,1.)).rgb / vec3(.30,.31,.11);
  vec3 alb = gt * mix(vec3(1.), mix(det, mead, smoothstep(.35,.7,c.g)*.45*(1.-near*.6)), mid_*.8*mix(.35,1.,1.-smoothstep(18.,90.,d)));
  alb *= .82 + .36*b.g; alb = mix(alb, vec3(.040,.066,.017)*(.7+.6*f.g), smoothstep(.60,.76,b.a*.5+c.g*.5)*.5);   // dwarf shrubs
  alb = mix(alb, vec3(.21,.16,.085)*(.6+.8*f.g), smoothstep(.80,.95,c.a*.5+f.r*.5)*.5);
  if (m.field > .045 && m.field < .065) { alb = vec3(.50,.425,.31)*(.82+.32*c.g); }            // sand
  else if (m.field > .05) {                                 // every field its own crop: hay, maize, stubble, ploughed earth
    float k = floor(m.field*250.+.5), r1 = fract(k*.6180), r2 = fract(k*.3819); vec3 crop = r1 < .42 ? vec3(.10,.17,.028) : r1 < .62 ? vec3(.052,.105,.018) : r1 < .84 ? vec3(.30,.225,.085) : vec3(.125,.080,.047);
    float row = .5+.5*sin(dot(p, vec2(cos(r2*6.28),sin(r2*6.28)))*2.1); alb = mix(alb, crop*(.78+.44*c.g)*(1.-.16*row*mid_), smoothstep(.05,.16,m.field)*.88); }
  float rough = 1.; vec2 dn = (texture(uNor,vec3(p/2.3,0.)).rg - .5) * 1.1 * near;
  // --- forest floor and canopy
  float can = smoothstep(.25,.75, m.forest + (c.g-.5)*.5);
  vec3 floor_ = vec3(.044,.052,.020) * (.6+.8*f.g), crown = mix(vec3(.019,.042,.011), vec3(.050,.082,.022), c.g*.6+f.g*.4) * (.75+.5*b.r);
  float far_ = smoothstep(120., 900., d);
  alb = mix(alb, mix(floor_, crown, far_), can);
  n = normalize(n + vec3(c.r-.5, 0., c.a-.5) * can * far_ * 1.5 * (1.-.6*ph.a));
  // --- rock, triplanar with strata
  float rk = clamp(m.rock * 1.25 + (c.r-.5)*.7*m.rock, 0., 1.) * (1. - can*.55); rk = smoothstep(.3,.62, rk + (f.g-.5)*.22);
  float steep = smoothstep(.74,.50,n0.y) * ph.a * (1. - m.water);   // a photo from above says little about a wall
  if (rk > .003 || steep > .003) {
    vec3 w = pow(abs(n0), vec3(4.)); w /= w.x+w.y+w.z;
    vec3 r1 = tri(uCol, 3., P, 7.3, w), r2 = tri(uCol, 3., P, 61., w), r3 = tri(uCol, 3., P, 530., w), r = r1 * mix(vec3(1.), r2/vec3(.19,.18,.137), .75); rkD = mix(r2*r3/vec3(.0361,.0324,.0188), r1/vec3(.19,.18,.137)*mix(vec3(1.), r2/vec3(.19,.18,.137), .75), mid_); r = mix(r2 * mix(vec3(1.), r3/vec3(.19,.18,.137), .8), r, mid_); r = mix(r, mix(vec3(.19,.18,.145), r3, .75), smoothstep(5000., 16000., d));
    float band = textureLod(uNz, vec2(P.y/140. + b.r*.22, a.g*2.), clamp(log2(d*.0022),0.,6.)).g; vec3 tint = mix(vec3(1.25,1.18,1.10), vec3(1.55,1.55,1.62), a.r);
    vec3 rc = r * tint * (.62 + .75*band);
    float gr = smoothstep(.62,.86,n0.y + (c.g-.5)*.5) * smoothstep(2650.,2100.,alp(P.y)); rc = mix(rc, gt*1.05, gr*.8);
    float hi_ = smoothstep(1900.,2800.,alp(P.y)+(b.r-.5)*500.); rc = mix(rc, vec3(dot(rc,vec3(.3,.6,.1)))*vec3(.80,.82,.86), hi_*.85);
    alb = mix(alb, rc, rk);
    vec3 rn = tri(uNor, 2., P, 7.3, w)*2.-1., rn2 = tri(uNor, 2., P, 61., w)*2.-1.;
    n = normalize(n + (vec3(rn.x, rn.y*.4, rn.y) * mix(.25,.75,mid_) + vec3(rn2.x, 0., rn2.y)*1.1*(1.-.7*ph.a)) * max(rk, steep*.8) * (1.-gr*.7*(1.-steep))); dn *= 1.-max(rk,steep);
  }
  // --- settlement seen from far, trails, roads
  alb = mix(alb, mix(vec3(.16,.10,.075), vec3(.36,.34,.31), step(.5,f.g)), m.built * smoothstep(3500.,9000.,d) * .55);
  float edge = (c.b-.5)*1.3 + (f.g-.5)*.9, tw = 1. - smoothstep(.72, 1.22, m.trail + edge*.38);
  float pathFade = 1.-smoothstep(1500.,5000.,d);
  vec3 grav = texture(uCol,vec3(p/1.9,2.)).rgb * vec3(1.05,1.08,1.16) * (.72+.5*c.g);
  alb = mix(alb, grav, tw*.92*pathFade); dn = mix(dn, (texture(uNor,vec3(p/1.9,1.)).rg-.5)*.9*near, tw);
  float rw = 1. - smoothstep(2.1, 3.3, m.road + edge*.25); alb = mix(alb, vec3(.115,.113,.11)*(.8+.4*f.g), rw*pathFade);
  if (m.paved > .01) { vec3 st = vec3(dot(texture(uCol,vec3(p/1.1,2.)).rgb,vec3(.4,.4,.2)))*vec3(1.32,1.27,1.19) * (.75+.35*c.g); alb = mix(alb, st, m.paved*(1.-can)); dn = mix(dn, vec2(0.), m.paved*.6); }
  alb = mix(alb, vec3(.17,.17,.155)*(.7+.6*f.g), smoothstep(.02,.35,m.built)*(1.-can)*.55*(1.-m.paved)*(1.-smoothstep(2500.,6000.,d)));   // yards
  can *= 1.-max(tw,rw);
  // --- the photograph, sharpened close by with the texture of whatever grows or lies there
  if (ph.a > .003) {
    float kn = 1. - smoothstep(25., mix(150., 420., rk), d); vec3 D = mix(mix(det, mead, smoothstep(.35,.7,c.g)*.45*(1.-near*.6)), rkD, rk); D = clamp(mix(vec3(dot(D,vec3(.3,.6,.1))), D, .35), .25, 2.4);
    vec3 q = ph.rgb * mix(vec3(1.), D, kn*.85); q = mix(q, alb, .5*(1.-smoothstep(12.,110.,d)));
    if (uPg.x > 1.) q *= mix(1., (.6+.8*c.g)*(.8+.4*f.g), .8*(1.-smoothstep(1500.,6000.,d)));      // 10 m pixels need some grain
    if (steep > .003) { vec3 w = photo(p, vec2(90.,0.), vec2(0.,90.)).rgb; w = mix(w, vec3(.19,.175,.15), .5*smoothstep(.13,.05,dot(w,vec3(.3,.6,.1))) + .2);
      float band = textureLod(uNz, vec2(P.y/140. + b.r*.22, a.g*2.), clamp(log2(d*.0022),0.,6.)).g; vec3 g_ = mix(vec3(dot(rkD,vec3(.3,.6,.1))), rkD, .5); q = mix(q, w * clamp(g_,.2,2.2) * (.62+.75*band), steep*.85*(1.-smoothstep(9000.,20000.,d))); } q = mix(q, alb, max(tw,rw)*.7*(1.-smoothstep(50.,260.,d))); alb = mix(alb, q, ph.a);
  }
  // --- wet
  alb *= 1. - uWet*.42*(1.-m.water); rough -= uWet*.6;
  // --- snow and ice
  float sn = snowAt(P, n0), ic = m.ice * smoothstep(.45,.62,n0.y+(c.g-.5)*.2);
  sn = max(sn, ic) * (1. - can*far_*.42) * (1.-smoothstep(.0,.6,m.water)); sn = max(sn, smoothstep(3000.,3500.,alp(P.y)+(b.a-.5)*700.)*smoothstep(.40,.60,n0.y+(c.g-.5)*.35)); sn *= 1. - rk*smoothstep(.72,.42,n0.y)*.7; sn *= mix(1., smoothstep(0.,.3,uSnow), ph.a);
  vec3 sc = vec3(.86,.88,.91) * mix(vec3(1.), texture(uCol,vec3(p/6.,4.)).rgb/.59, .5*near) * (.93+.14*c.g);
  sc = mix(sc, vec3(.50,.64,.72), ic*(1.-uSnow)*smoothstep(.52,.78,b.g)*.6);
  sc = mix(sc, sc*vec3(.80,.79,.78), max(tw,rw)*.8);
  alb = mix(alb, sc, sn); n = normalize(mix(n, n0 + vec3(b.r-.5,0.,b.a-.5)*.22 + vec3(c.r-.5,0.,c.a-.5)*.30*mid_ + (texture(uNz, p*vec2(.021,.055)+c.xy*.03).rga-.5).xzy*vec3(.2,0.,.2)*near, sn)); dn = mix(dn, (texture(uNor,vec3(p/3.7,3.)).rg-.5)*.55*near, sn);
  n = normalize(n + vec3(dn.x, 0., dn.y));

  float nl = max(dot(n, uSun), 0.), sh = shadeAt(P) * cloudShadow(P);
  float sm = d < 400. ? shadowMap(P, nl) : 1.;
  sh *= sm * (1. - can*(1.-far_)*.45);
  float ao = mix(m.ao, 1., .35*ph.a) * (1. - can*(1.-far_)*.35);
  vec3 col = alb * (uSunC * nl * sh + ambient(n) * ao + uAmbG*.25*(1.-ao));
  vec3 H = normalize(uSun - V);
  col += uSunC * sh * pow(max(dot(n,H),0.), 60.) * (.02 + .5*uWet*(rw+tw*.5+rk*.4)) * (1.-sn);
  col += uSunC * sh * sn * near * step(.9985, hash(floor(p*55.))) * pow(max(dot(n,H),0.), 9.) * 5.;       // glitter
  if (m.water > .01) col = mix(col, waterLook(P, V, d, sh), smoothstep(.35,.65,m.water));
  // lit windows of the valley at night
  col += uNight * m.built * vec3(1.,.62,.28) * step(.86, hash(floor(p/14.))) * smoothstep(2500.,6000.,d) * .35;
  gl_FragColor = vec4(aerial(col, P), 1.);
}`;
export class Terrain {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = [];
    for (let z = 0; z <= P; z++) for (let x = 0; x <= P; x++) v.push(x, 0, z);
    for (let z = 0; z < P; z++) for (let x = 0; x < P; x++) { const i = z * (P + 1) + x; ix.push(i, i + P + 1, i + P + 2, i, i + P + 2, i + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.max = 1600; this.a = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aN', this.a); this.geo = g;
    this.mesh = new THREE.Mesh(g, material(/* glsl */`
      attribute vec4 aN; varying vec3 vW;
      void main(){
        float c = aN.z; vec2 q = aN.xy + position.xz * c;
        float h = ground(q), dd = length(vec3(q.x, h, q.y) - uCam);
        float m = clamp((dd / aN.w - .8) / .18, 0., 1.);
        q -= mod(position.xz, 2.) * c * m;                       // slide odd vertices onto the coarser grid
        h = ground(q);
        if (c < 9.) h += micro(q) * smoothstep(uLake + .2, uLake + 4., h) * inside(uW0, q, 60.) * (1. - smoothstep(600., 1100., dd));
        vW = vec3(q.x, h, q.y); gl_Position = project(vW);
      }`, FACE, { surf: true }));
    this.mesh.frustumCulled = false; this.box = new Map(); this.fr = new THREE.Frustum(); this.b3 = new THREE.Box3();
  }
  span(x, z, s) {                                     // height range of a node, remembered
    const k = x + ',' + z + ',' + s; let r = this.box.get(k);
    if (!r) { let lo = 1e9, hi = -1e9; for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const h = heightAt(x + s * i / 8, z + s * j / 8); lo = Math.min(lo, h); hi = Math.max(hi, h); } const m = Math.min(400, s * .12); this.box.set(k, r = [lo - m, hi + m]); }
    return r;
  }
  update(cam, frustum, q = 1) {
    let n = 0; const a = this.a.array, C = cam, b = this.b3;
    const visit = (x, z, l) => {
      const c = 2 ** l, s = c * P, [lo, hi] = this.span(x, z, s);
      b.min.set(x, lo, z); b.max.set(x + s, hi, z + s); if (!frustum.intersectsBox(b)) return;
      if (l && b.distanceToPoint(C) < RANGE[l - 1] * q) { const h = s / 2; visit(x, z, l - 1); visit(x + h, z, l - 1); visit(x, z + h, l - 1); visit(x + h, z + h, l - 1); return; }
      if (n < this.max) { a[n * 4] = x; a[n * 4 + 1] = z; a[n * 4 + 2] = c; a[n * 4 + 3] = RANGE[l] * q; n++; }
    };
    const R = 16384; for (let z = -5; z < 5; z++) for (let x = -5; x < 6; x++) visit(x * R, z * R, 9);
    this.geo.instanceCount = n; this.a.clearUpdateRanges(); this.a.addUpdateRange(0, n * 4); this.a.needsUpdate = true; return n;
  }
}

/* ---------- full-screen helpers + baked terrain shadows ---------- */
const fsG = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), fsC = new THREE.Camera();
// compile in the driver's background threads so the page never freezes (Direct3D can take seconds)
export async function warm(r, jobs, progress) {
  let i = 0; await Promise.all(jobs.map(async ([scene, cam, target]) => { r.setRenderTarget(target); await r.compileAsync(scene, cam); progress(++i / jobs.length); }));
}
export class Pass {
  constructor(fs, o = {}) { this.m = material('varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 1., 1.); }', 'varying vec2 vUv;' + fs, { depthTest: false, depthWrite: false, ...o }); this.q = new THREE.Mesh(fsG, this.m); this.q.frustumCulled = false; this.s = new THREE.Scene().add(this.q); }
  render(r, t) { r.setRenderTarget(t); r.render(this.s, fsC); }
  job(t) { return [this.s, fsC, t]; }
}
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
export class SunShadow {
  constructor() {
    const fs = k => /* glsl */`void main(){
      vec2 p = uW${k}.xy + vUv*uW${k}.z; float y = hLin(uH${k}, uW${k}, p) + ${k ? '30.' : '2.5'}, s = 1., t = ${k ? '90.' : '14.'};
      for (int i = 0; i < ${k ? 60 : 72}; i++) { vec3 q = vec3(p.x, y, p.y) + uSun*t; if (q.y > uBio.z) break;
        float h = ${k ? 'inside(uW1,q.xz,1.) > 0. ? hLin(uH1,uW1,q.xz) : hLin(uH2,uW2,q.xz)' : 'inside(uW0,q.xz,1.) > 0. ? hLin(uH0,uW0,q.xz) : hLin(uH1,uW1,q.xz)'};
        s = min(s, .5 + (q.y - h) / (t*.018)); if (s <= 0.) break; t = t*1.06 + ${k ? '30.' : '7.'}; }
      gl_FragColor = vec4(smoothstep(0.,1.,s)); }`;
    this.p = [0, 1].map(k => new Pass(fs(k), { light: false })); this.t = [0, 1].map(() => rt(1024, 1024, { type: THREE.UnsignedByteType })); U.uS0.value = this.t[0].texture; U.uS1.value = this.t[1].texture; this.last = new THREE.Vector3();
  }
  reset() { this.last.set(0, 0, 0); }
  update(r) { if (this.last.distanceTo(U.uSun.value) < .004) return; this.last.copy(U.uSun.value); this.p.forEach((p, i) => p.render(r, this.t[i])); }
}

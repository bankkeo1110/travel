import * as THREE from 'three';
import { U, W } from './world.js';

/* Real photographs and real heights, streamed from open map servers while the page runs.
   Every failure falls back to what is baked into data/, so the page still works without them. */
const wmts = (layer, z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&FORMAT=image/jpeg`;
const EOX = { max: 14, gain: [1.1, 1.07, 1.02], url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/${z}/${y}/${x}.jpg`, by: '<a href="https://cloudless.eox.at">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)' };
const SRC = {
  ch: { max: 18, gain: [.80, .77, .72], url: (z, x, y) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg`, by: '© <a href="https://www.swisstopo.admin.ch">swisstopo</a>' },
  fr: { max: 18, gain: [.80, .77, .72], url: (z, x, y) => wmts('ORTHOIMAGERY.ORTHOPHOTOS', z, x, y), by: '© <a href="https://geoservices.ign.fr">IGN</a>' },
  at: { max: 18, gain: [.80, .77, .72], url: (z, x, y) => `https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${y}/${x}.jpeg`, by: '© <a href="https://basemap.at">basemap.at</a>' },
  jp: { max: 17, gain: [.82, .79, .73], url: (z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`, by: '© <a href="https://maps.gsi.go.jp/development/ichiran.html">GSI Japan</a>' },
  us: { max: 16, gain: [.82, .79, .73], url: (z, x, y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`, by: 'USGS' },
};
const OF = { niederhorn: 'ch', bern: 'ch', spiez: 'ch', lauterbrunnen: 'ch', matterhorn: 'ch', chamonix: 'fr', hallstatt: 'at', fuji: 'jp', haleakala: 'us' };
export const credit = set => [SRC[OF[set]]?.by, EOX.by].filter(Boolean).join(', ');

const cache = new Map(), white = Object.assign(document.createElement('canvas'), { width: 4, height: 4 }).getContext('2d', { willReadFrequently: true });
function tile(url, check) {                           // resolves to an image, or null where the server has none
  let t = cache.get(url); if (t) { cache.delete(url); cache.set(url, t); return t; }
  t = fetch(url, { signal: AbortSignal.timeout(15000) }).then(async r => {
    if (!r.ok || r.status === 204) return null; const i = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); if (!check) return i;
    white.drawImage(i, 0, 0, 4, 4); const d = white.getImageData(0, 0, 4, 4).data; let lo = 255, hi = 0; for (let k = 0; k < 64; k++) if (k % 4 < 3) { lo = Math.min(lo, d[k]); hi = Math.max(hi, d[k]); }
    return lo > 252 || hi < 3 ? null : i;             // blank paper beyond the border
  }).catch(() => { cache.delete(url); return null; });
  cache.set(url, t); if (cache.size > 900) { const [k, old] = cache.entries().next().value; cache.delete(k); old.then(i => i?.close?.()); } return t;
}
const mx = (lon, n) => (lon + 180) / 360 * n, my = (lat, n) => { const r = lat * Math.PI / 180; return (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n; };
const lonOf = (x, n) => x / n * 360 - 180, latOf = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
const box = (m, x0, z0, s, n) => [mx(m.lon + x0 / m.kx, n), my(m.lat - z0 / m.kz, n), mx(m.lon + (x0 + s) / m.kx, n), my(m.lat - (z0 + s) / m.kz, n)];

/* ---------- photographs: nested windows that follow the viewer ---------- */
const SIZE = [1536, 5120, 16384, 52000, 170000];
export class Photo {
  constructor(r) { this.r = r; this.c = SIZE.map(() => null); this.run = 0; this.S = 0; this.size(1024); }
  size(S) {
    if (S <= this.S) return; this.S = S;              // never shrink: it would throw away what has been loaded
    U.uPh.value?.dispose(); const t = this.t = new THREE.DataArrayTexture(null, S, S, SIZE.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    this.r.initTexture(t); U.uPh.value = t; this.x = Object.assign(document.createElement('canvas'), { width: S, height: S }).getContext('2d'); this.reset();
  }
  reset() { this.run++; this.busy = false; this.c.fill(null); U.uPw.value.forEach(v => v.set(0, 0, 1, 0)); this.src = SRC[OF[this.set]]; U.uPg.value.set(...(this.src || EOX).gain); }
  region(set) { this.set = set; this.reset(); }
  // coarse windows first, then whichever the viewer has moved away from
  update(p, agl) {
    if (this.busy || !this.set) return; const top = (this.src || EOX).max;
    for (let i = SIZE.length - 1; i >= 0; i--) {
      const s = SIZE[i], c = this.c[i]; if (i < 2 && (top < 16 || agl > s * .9)) continue;
      if (c && Math.max(Math.abs(p.x - c[0]), Math.abs(p.z - c[1])) < s * .13) continue;
      this.busy = true; const run = this.run; this.fill(i, p.x, p.z).finally(() => { if (run === this.run) this.busy = false; }); return;
    }
  }
  async fill(i, cx, cz) {
    const run = this.run, S = this.S, s = SIZE[i], px = s / S, x0 = cx - s / 2, z0 = cz - s / 2, m = W.meta, jobs = [];
    const lay = (src, check) => {
      const z = Math.min(src.max, Math.max(5, Math.round(Math.log2(156543 * Math.cos(m.lat * Math.PI / 180) / px) + .15))), n = 2 ** z, [a, b, c, d] = box(m, x0, z0, s, n), l = [];
      for (let y = Math.floor(b); y <= Math.floor(d); y++) for (let x = Math.floor(a); x <= Math.floor(c); x++) l.push(tile(src.url(z, x, y), check).then(im => im && [im, (((lonOf(x, n) - m.lon) * m.kx) - x0) / px, ((-(latOf(y, n) - m.lat) * m.kz) - z0) / px, (lonOf(x + 1, n) - lonOf(x, n)) * m.kx / px, (latOf(y, n) - latOf(y + 1, n)) * m.kz / px]));
      jobs.push(Promise.all(l));
    };
    if (!this.src || i > 1) lay(EOX); if (this.src) lay(this.src, true);
    const all = await Promise.all(jobs); if (run !== this.run) return;
    const g = this.x; g.clearRect(0, 0, S, S); let k = 0; for (const l of all) for (const q of l) if (q) { g.drawImage(q[0], q[1] - .5, q[2] - .5, q[3] + 1, q[4] + 1); k++; }
    this.c[i] = [cx, cz]; if (!k) return;
    const gl = this.r.getContext(), st = this.r.state, T = gl.TEXTURE_2D_ARRAY; st.activeTexture(gl.TEXTURE0); st.bindTexture(T, this.r.properties.get(this.t).__webglTexture);
    for (const [a, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE]]) gl.pixelStorei(a, v);
    gl.texSubImage3D(T, 0, 0, 0, i, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, g.canvas); gl.generateMipmap(T); st.unbindTexture();
    U.uPw.value[i].set(x0, z0, s, 1);
  }
}

/* ---------- heights: Mapterhorn, 0.5 to 30 m sources in 512-pixel terrarium tiles ---------- */
const px5 = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }).getContext('2d', { willReadFrequently: true });
async function dem(z, x, y) {                         // finest tile covering x,y: only some countries go beyond zoom 12
  for (let k = 0; k < 3; k++) {
    const im = await tile(`https://tiles.mapterhorn.com/${z - k}/${x >> k}/${y >> k}.webp`); if (!im) continue;
    if (!im.h) { px5.drawImage(im, 0, 0); const d = px5.getImageData(0, 0, 512, 512).data, h = im.h = new Float32Array(512 * 512); for (let i = 0; i < h.length; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768; }
    return { h: im.h, k };
  }
  return null;
}
// heights of one window on an n x n grid, or null if any part is missing
export async function heights(m, [x0, z0, s], n, z) {
  const N = 2 ** z, [a, b, c, d] = box(m, x0, z0, s, N), X0 = Math.floor(a - .01), Y0 = Math.floor(b - .01), X1 = Math.floor(c + .01), Y1 = Math.floor(d + .01), w = X1 - X0 + 1, jobs = [];
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) jobs.push(dem(z, x, y));
  const T = await Promise.all(jobs); if (T.some(t => !t)) return null;
  const at = (i, j) => { const tx = i >> 9, ty = j >> 9, t = T[(ty - Y0) * w + tx - X0]; if (!t) return 0; const k = t.k, q = 512 >> k; return k ? soft(t, (tx & (1 << k) - 1) * q + ((i & 511) + .5) / (1 << k) - .5, (ty & (1 << k) - 1) * q + ((j & 511) + .5) / (1 << k) - .5) : t.h[(j & 511) * 512 + (i & 511)]; };
  const soft = (t, u, v) => { const i = Math.max(0, Math.min(510, Math.floor(u))), j = Math.max(0, Math.min(510, Math.floor(v))), f = u - i, g = v - j, o = j * 512 + i, h = t.h; return (h[o] * (1 - f) + h[o + 1] * f) * (1 - g) + (h[o + 512] * (1 - f) + h[o + 513] * f) * g; };
  const out = new Float32Array(n * n), U_ = new Float64Array(n), e = s / n; for (let i = 0; i < n; i++) U_[i] = mx(m.lon + (x0 + (i + .5) * e) / m.kx, N) * 512 - .5;
  for (let j = 0; j < n; j++) {
    const v = my(m.lat - (z0 + (j + .5) * e) / m.kz, N) * 512 - .5, y = Math.floor(v), g = v - y;
    for (let i = 0; i < n; i++) { const u = U_[i], x = Math.floor(u), f = u - x; out[j * n + i] = Math.max(0, (at(x, y) * (1 - f) + at(x + 1, y) * f) * (1 - g) + (at(x, y + 1) * (1 - f) + at(x + 1, y + 1) * f) * g); }
  }
  return out;
}

import * as THREE from 'three';
import { U, W, loadSurfaces, loadRegion, makeNoise, heightAt, Terrain, SunShadow, warm } from './world.js';
import { Sky, Clouds, Post } from './sky.js';
import { Flora } from './flora.js';
import { buildings, bridges, landmarks, falls, Train, Cableway, Bike, Plane, Precip } from './things.js';
import { Walk, Ride, Fly } from './modes.js';
import { Sound } from './sound.js';
import { t, lang, setLang, paintText } from './i18n.js';

// To add a place: bake its region into data/<set>/ (src/build2.py) and add an entry. Points are [lat, lon, metres above sea].
// sea: cloud base and top of the "sea of fog" weather; menu: camera and what it looks at.
const EIGER = [46.5775, 8.0053], JUNG = [46.5367, 7.9626];
const PLACES = [
  { id: 'niederhorn', set: 'niederhorn', name: 'Niederhorn', sub: '1.963 m · Beatenberg, Thụy Sĩ', sea: [820, 1500], menu: null,
    walk: { to: 'Dọc sống núi tới Gemmenalphorn', yaw: 128 }, ride: { to: 'Đổ dốc xuống làng Beatenberg', auto: 'Tự lái xuống Beatenberg', d0: 300 },
    fly: { to: 'Tới Eiger, Mönch, Jungfrau', km: 23, start: [46.7277, 7.7472, 2520, 128], wp: [[46.7025, 7.7944, 2450], [46.6154, 7.9634, 3350], [46.6045, 8.0132, 3600], [46.5691, 7.9194, 3900], [46.5592, 7.8644, 3300], [46.5357, 7.8060, 3500], [46.6296, 7.6961, 2300], [46.6638, 7.7184, 1150], [46.7034, 7.7275, 1900], [46.7358, 7.7996, 2350]] } },
  { id: 'gurten', set: 'bern', name: 'Gurten', sub: '858 m · ngọn núi nhà của Bern', sea: [600, 790], menu: [[46.9128, 7.4330, 985], [46.9440, 7.4480, 560]],
    walk: { to: 'Dạo trên đỉnh, ngắm Bern và dãy Alps', d0: 70 }, ride: { to: 'Đổ dốc xuống Wabern', auto: 'Tự lái xuống Wabern' },
    fly: { to: 'Vòng quanh Bern và sông Aare', km: 14, start: [46.9010, 7.4200, 1250, 25], wp: [[46.9330, 7.4450, 950], [46.9520, 7.4520, 800], [46.9600, 7.4300, 850], [46.9420, 7.4000, 900], [46.9150, 7.4150, 1050], [46.9050, 7.4600, 1050], [46.9300, 7.4900, 850]] } },
  { id: 'bern', set: 'bern', name: 'Phố cổ Bern', sub: '540 m · di sản UNESCO trong khúc uốn sông Aare', sea: [640, 780], menu: [[46.9507, 7.4592, 612], [46.9474, 7.4475, 548]],
    walk: { to: 'Qua Zytglogge tới Vườn Hồng' }, ride: { to: 'Từ Bundeshaus dọc sông Aare', auto: 'Tự lái dọc sông Aare' },
    fly: { to: 'Lượn trên tháp Münster', km: 9, start: [46.9560, 7.4720, 800, 250], wp: [[46.9483, 7.4510, 690], [46.9450, 7.4350, 720], [46.9560, 7.4300, 760], [46.9620, 7.4520, 740], [46.9500, 7.4700, 700], [46.9380, 7.4560, 700]] } },
  { id: 'spiez', set: 'spiez', name: 'Spiez', sub: '628 m · lâu đài và vịnh bên hồ Thun', sea: [900, 1400], menu: [[46.6922, 7.6938, 596], [46.6880, 7.6855, 592]],
    walk: { to: 'Lâu đài, bến thuyền rồi tới Faulensee' }, ride: { to: 'Ven hồ tới Einigen', auto: 'Tự lái ven hồ' },
    fly: { to: 'Vòng hồ Thun và núi Niesen', km: 20, start: [46.7150, 7.7100, 1100, 215], wp: [[46.6920, 7.6900, 850], [46.6600, 7.6800, 1500], [46.6350, 7.6500, 2600], [46.6500, 7.6200, 2300], [46.6950, 7.6300, 1200], [46.7250, 7.6700, 900], [46.7050, 7.7150, 850]] } },
  { id: 'gimmelwald', set: 'lauterbrunnen', name: 'Gimmelwald', sub: '1.363 m · làng gỗ không ô tô trên vách đá', sea: [840, 1230], menu: [[46.5500, 7.8885, 1490], [46.5440, 7.8960, 1370]],
    walk: { to: 'Lên dốc tới Mürren' }, ride: { to: 'Đổ dốc xuống Stechelberg', auto: 'Tự lái xuống Stechelberg' },
    fly: { to: 'Dọc thung lũng 72 thác nước', km: 16, start: [46.5350, 7.8800, 1900, 40], wp: [[46.5600, 7.9010, 1750], [46.5850, 7.9070, 1250], [46.6080, 7.9040, 1300], [46.6250, 7.9150, 1900], [46.6000, 7.9500, 2500], [46.5700, 7.9200, 2100], [46.5450, 7.9150, 1900], [46.5350, 7.8850, 2000]] } },
  { id: 'murren', set: 'lauterbrunnen', name: 'Mürren', sub: '1.638 m · ban công nhìn Eiger, Mönch, Jungfrau', sea: [840, 1230], menu: [[46.5562, 7.8890, 1700], [46.5612, 7.9000, 1655]],
    walk: { to: 'Đường ngắm núi tới Grütschalp' }, ride: { to: 'Xuống làng Gimmelwald', auto: 'Tự lái xuống Gimmelwald' },
    fly: { to: 'Sát vách Jungfrau và Schilthorn', km: 18, start: [46.5720, 7.8800, 2150, 150], wp: [[46.5550, 7.9050, 2100], [46.5500, 7.9350, 2900], [46.5700, 7.9500, 3000], [46.5950, 7.9200, 2000], [46.5800, 7.8800, 2300], [46.5650, 7.8400, 3150], [46.5450, 7.8700, 2500]] } },
  { id: 'wengen', set: 'lauterbrunnen', name: 'Wengen', sub: '1.274 m · hiên nắng trên thung lũng Lauterbrunnen', sea: [840, 1180], menu: [[46.6115, 7.9205, 1480], [46.5930, 7.9170, 1240]],
    walk: { to: 'Đi về phía Wengwald ngắm Jungfrau' }, ride: { to: 'Đổ dốc xuống Lauterbrunnen', auto: 'Tự lái xuống Lauterbrunnen' },
    fly: { to: 'Lauberhorn, Eiger và thác Staubbach', km: 17, start: [46.6200, 7.9080, 1750, 160], wp: [[46.6000, 7.9150, 1550], [46.5870, 7.9080, 1250], [46.5700, 7.9150, 1900], [46.5850, 7.9500, 2700], [46.5950, 7.9750, 2900], [46.6150, 7.9500, 2700], [46.6200, 7.9150, 1800]] } },
];
const WEATHER = {
  sun:   { name: 'Nắng đẹp',   base: 3050, top: 4000, cov: .46, den: 1,   over: 0,   haze: 3.5e-6, fog: 0,      snow: 0, wet: 0, fall: 0, flake: 0, wind: 1 },
  cloud: { name: 'Có mây',     base: 2550, top: 3900, cov: .62, den: 1,   over: .25, haze: 9e-6,   fog: 0,      snow: 0, wet: 0, fall: 0, flake: 0, wind: 1.3 },
  rain:  { name: 'Mưa',        base: 2760, top: 3900, cov: .92, den: 1,   over: .94, haze: 2.6e-5, fog: 9e-5,   snow: 0, wet: 1, fall: 1, flake: 0, wind: 1.9 },
  snow:  { name: 'Tuyết rơi',  base: 2800, top: 3900, cov: .90, den: 1,   over: .88, haze: 2e-5,   fog: 8e-5,   snow: 1, wet: 0, fall: 1, flake: 1, wind: 1.1 },
  crisp: { name: 'Tuyết nắng', base: 3300, top: 4000, cov: .30, den: .8,  over: 0,   haze: 3e-6,   fog: 0,      snow: 1, wet: 0, fall: 0, flake: 1, wind: .7 },
  sea:   { name: 'Biển mây',   base: 820,  top: 1500, cov: .99, den: 1.5, over: 0,   haze: 5e-6,   fog: 0,      snow: 0, wet: 0, fall: 0, flake: 0, wind: .45 },
};
const Q = [{ px: .62, s: 0, cl: .22, st: 20, lod: .62, sh: 1024 }, { px: .85, s: 2, cl: .30, st: 30, lod: .82, sh: 2048 }, { px: 1, s: 4, cl: .42, st: 44, lod: 1, sh: 2048 }];
const $ = s => document.querySelector(s), { clamp, damp } = THREE.MathUtils;
const canvas = $('#view'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const st = { place: null, mode: 'menu', weather: 'sun', hour: 17.4, q: 1, auto: false, labels: true };
const s = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, v: 0, look: 0, vel: new THREE.Vector3(), auto: false, calm };
let R, world, scale = 1, w = { ...WEATHER.sun };

async function boot() {
  try { R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { return fail(t('Trình duyệt này chưa bật WebGL 2 nên không dựng được cảnh 3D. Hãy bật tăng tốc phần cứng hoặc thử Chrome, Edge.')); }
  R.autoClear = true; R.info.autoReset = true; if (!R.extensions.get('EXT_color_buffer_float') && !R.extensions.get('EXT_color_buffer_half_float')) return fail(t('Card đồ họa này không hỗ trợ khung hình HDR cần cho cảnh.'));
  const bar = p => $('#bar').style.setProperty('--p', p), place = PLACES.find(p => p.id === parse()[0]) || PLACES[0]; $('#load p').textContent = `${t('Đang dựng địa hình')} ${t(place.name)}`;
  await Promise.all([loadSurfaces(), loadRegion(place.set, p => bar(p * .6))]); await tick(); makeNoise(); bar(.66); await tick();
  const scene = new THREE.Scene(), shadow = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .1, 1e5), sky = new Sky(R), terrain = new Terrain(); scene.add(terrain.mesh);
  sky.dome.q.renderOrder = 99; scene.add(sky.dome.q);
  const flora = new Flora(R, scene, shadow); bar(.7); await tick();
  const bike = new Bike(scene), plane = new Plane(scene, shadow);
  world = { scene, shadow, cam, sky, terrain, flora, bike, plane, rain: new Precip(scene), clouds: new Clouds(), post: new Post(), sunShadow: new SunShadow(), sound: new Sound(), ortho: new THREE.OrthographicCamera(-90, 90, 90, -90, 1, 700), frustum: new THREE.Frustum(), t: 0 };
  bike.show(false); plane.show(false); ui(); furnish(); setPlace(place); quality(guess()); addEventListener('resize', resize); 
  $('#load p').textContent = t('Đang chuẩn bị ánh sáng và chất liệu cho card đồ họa');
  const one = (src, target) => src.children.flatMap(m => m.isGroup ? m.children.filter((c, i, l) => l.findIndex(q => q.material === c.material) === i) : [m]).map(m => [m, cam, target]), o = world, tot = p => $('#bar').style.setProperty('--p', .7 + p * .28);
  await warm(R, [...one(scene, o.rt), ...one(shadow, o.smap), sky.table.job(sky.lut), ...o.sunShadow.p.map((p, i) => p.job(o.sunShadow.t[i])), o.clouds.pass.job(o.clouds.t), o.post.down.job(o.post.b[0]), o.post.blur.job(o.post.b[1]), o.post.out.job(null)], tot);
  frame(.016, true); await tick(); $('#bar').style.setProperty('--p', 1); document.body.classList.add('ready');
  await follow();
  const keep = globalThis.claude?.hot; keep?.snapshot?.(() => ({ place: st.place.id, mode: st.mode, weather: st.weather, hour: st.hour, p: s.pos.toArray(), yaw: s.yaw }));
  const back = async d => { const p = PLACES.find(q => q.id === d?.place); if (p) await choose(p.id); if (d?.weather) { setWeather(d.weather, true); setHour(d.hour); } if (d?.mode && d.mode !== 'menu') { play(d.mode); s.pos.fromArray(d.p); s.yaw = d.yaw; } }; keep?.ready ? keep.ready(back) : back(keep?.data);
  if (!globalThis.HOLD) R.setAnimationLoop(loop);
}
// everything that belongs to one region: houses, bridges, trains, cables, falls, landmarks
function furnish() {
  const o = world; for (const g of [o.pg, o.ps]) if (g) { g.removeFromParent(); g.traverse(m => m.geometry?.dispose()); }
  const a = o.pg = new THREE.Group(), b = o.ps = new THREE.Group(), m = W.meta; o.scene.add(a); o.shadow.add(b);
  o.houses = buildings(a, b); bridges(a, b); landmarks(a, b); falls(a); o.movers = (m.trains || []).filter(t => t.pts.length > 9).map(t => new Train(a, b, t));
  const pairs = q => Array.from({ length: q.length / 2 }, (_, i) => [q[i * 2], q[i * 2 + 1]]);
  if (m.gondola) o.movers.push(new Cableway(a, b, m.gondola[0], 'group')); for (const [k, ...q] of m.cables || []) o.movers.push(new Cableway(a, b, pairs(q), k === 1 ? 'jig' : 'loop'));
  o.terrain.box.clear(); o.sunShadow.reset(); $('#peaks').textContent = '';
  o.tags = m.peaks.map(([n, e, x, z, up]) => { const d = document.createElement('div'); d.innerHTML = '<b></b><i></i>'; $('#peaks').append(d); return { e: d, n, h: e, x, z, y: heightAt(x, z) + (up || 30), near: up }; }); tagText();
}
const num = v => v.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB');
function tagText() { for (const g of world.tags) { g.e.firstChild.textContent = t(g.n); g.e.lastChild.textContent = g.h ? `${num(g.h)} m` : ''; } }
const nice = m => `${num(+(m / 1000).toFixed(1))} km`;
function setPlace(p) {
  const m = W.meta, xz = ([la, lo]) => [(lo - m.lon) * m.kx, -(la - m.lat) * m.kz], P3 = q => { const [x, z] = xz(q); return [x, q[2], z]; }, c = { ...p, routes: m.routes?.[p.id] || { walk: m.walk, bike: m.bike }, fly: { ...p.fly, start: [...P3(p.fly.start), p.fly.start[3]], wp: p.fly.wp.map(P3) } };
  st.place = p; world.modes = { walk: new Walk(c), ride: new Ride(world.bike, c), fly: new Fly(world.plane, c) }; world.view = p.menu && p.menu.map(q => new THREE.Vector3(...P3(q)));
  placeText(); paintUi();
}
function placeText() {
  const p = st.place; $('#title').textContent = $('#where').textContent = t(p.name); $('#sub').textContent = t(p.sub); const T = { walk: [p.walk.to, nice(world.modes.walk.route.len)], ride: [p.ride.to, nice(world.modes.ride.route.len)], fly: [p.fly.to, `${p.fly.km} km`] };
  for (const k in T) { const b = $(`.board[data-mode-btn=${k}]`); b.querySelector('small').textContent = t(T[k][0]); b.querySelector('em').textContent = T[k][1]; } document.title = `${t(p.name)} 3D`;
}
function speak(l) { setLang(l); paintText(); placeText(); tagText(); paintUi(); }
// the address holds what is on screen, for sharing: #spiez/fly/sun
function parse() { const [id, ...k] = location.hash.slice(1).split('/'); return [id, k.find(x => ['walk', 'ride', 'fly'].includes(x)), k.find(x => Object.hasOwn(WEATHER, x))]; }
function link() { if (!world) return; try { history.replaceState(null, '', '#' + [st.place.id, st.mode, st.weather].filter(k => k !== 'menu').join('/')); } catch { /* sandboxed */ } }
async function follow() { const [id, mode, weather] = parse(); await choose(id); if (weather) setWeather(weather, true); if (mode && st.place.id === id) play(mode); }
let busy = false;
async function choose(id) {
  const p = PLACES.find(q => q.id === id); if (!p || busy || p === st.place) return; if (st.mode !== 'menu') menu();
  if (p.set !== st.place.set) {
    busy = true; const bar = $('#bar'); $('#load p').textContent = `${t('Đang tới')} ${t(p.name)}`; bar.style.setProperty('--p', 0); document.body.classList.add('moving');
    try { R.setAnimationLoop(null); await loadRegion(p.set, v => bar.style.setProperty('--p', v * .9)); await tick(); furnish(); setPlace(p); const o = world; await warm(R, [...new Set(o.pg.children.map(m => m.material))].map(t => [o.pg.children.find(m => m.material === t), o.cam, o.rt]), () => {}); await tick(); }
    catch (e) { console.error(e); $('#err').textContent = `${t('Chưa tải được')} ${t(p.name)}. ${t('Kiểm tra mạng rồi chọn lại.')}`; $('#err').hidden = false; setTimeout(() => { $('#err').hidden = true; }, 6000); }
    busy = false; document.body.classList.remove('moving'); if (!globalThis.HOLD) R.setAnimationLoop(loop);
  } else setPlace(p);
  link();
}
const tick = () => new Promise(r => setTimeout(r));
function fail(t) { $('#load').hidden = true; $('#err').textContent = t; $('#err').hidden = false; }
function guess() { if (matchMedia('(pointer:coarse)').matches) return 0; const g = R.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; return /RTX|RX [5-9]|Apple M|Arc/i.test(n) ? 2 : /SwiftShader|Microsoft Basic|HD Graphics/i.test(n) ? 0 : 1; }
function quality(q) { st.q = q; scale = 1; const o = Q[q], W_ = world; W_.flora.quality(q); W_.clouds.u.uSteps.value = o.st; W_.smap?.dispose(); W_.smap = new THREE.WebGLRenderTarget(o.sh, o.sh, { depthTexture: new THREE.DepthTexture(o.sh, o.sh, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.uSMt.value = W_.smap.depthTexture; resize(); }
function resize() {
  const o = Q[st.q], pr = Math.min(devicePixelRatio || 1, 1.5) * o.px * scale, a = innerWidth, b = innerHeight; R.setPixelRatio(1); R.setSize(Math.round(a * pr), Math.round(b * pr), false); const w_ = canvas.width, h = canvas.height; world.rt?.dispose();
  world.rt = new THREE.WebGLRenderTarget(w_, h, { type: THREE.HalfFloatType, samples: o.s, depthTexture: new THREE.DepthTexture(w_, h, THREE.FloatType) }); world.clouds.u.uDepth.value = world.rt.depthTexture; world.post.size(w_, h, Math.max(2, Math.round(w_ * o.cl)), Math.max(2, Math.round(h * o.cl)), world.clouds); world.post.o.uFx.value = o.s ? 0 : 1; world.cam.aspect = a / b;
}

/* ---------- one frame ---------- */
const X = new THREE.Vector3(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), last = new THREE.Vector3();
function frame(dt, snap) {
  const o = world, T = st.weather === 'sea' ? { ...WEATHER.sea, base: st.place.sea[0], top: st.place.sea[1] } : WEATHER[st.weather]; o.t += dt; U.uT.value = o.t;
  for (const k in T) if (k !== 'name') { const r = snap ? 1e3 : k === 'snow' ? .28 : k === 'wet' ? .5 : .75; w[k] = damp(w[k], T[k], r, dt); if (Math.abs(w[k] - T[k]) < 1e-3 * (Math.abs(T[k]) || 1)) w[k] = T[k]; }
  if (T.fall || w.fall < .05) w.flake = T.flake;                       // no half-rain, half-snow
  U.uSnow.value = w.snow; U.uWet.value = w.wet; U.uHaze.value = w.haze; U.uFog.value = w.fog; U.uOver.value = w.over; U.uWind.value = w.wind; U.uCl.value.set(w.base, w.top, w.cov, w.den);
  o.sky.update(st.hour, w);
  let c; if (st.mode === 'menu' && o.view) { const [f, l] = o.view, d = X.copy(l).sub(f).setY(0).normalize(), k = calm ? 0 : Math.sin(o.t * .05) * 45; c = { pos: new THREE.Vector3(f.x - d.z * k, 0, f.z + d.x * k) }; c.pos.y = Math.max(heightAt(c.pos.x, c.pos.z) + 28, f.y); M4.lookAt(c.pos, l, new THREE.Vector3(0, 1, 0)); c.q = new THREE.Quaternion().setFromRotationMatrix(M4); o.cam.fov = 52; }
  else if (st.mode === 'menu') { const a = calm ? .35 : .35 + Math.sin(o.t * .035) * .28, r = 640; c = { pos: X.clone().set(-Math.sin(a + .55) * r, 0, -Math.cos(a + .55) * r * .72) }; c.pos.y = Math.max(heightAt(c.pos.x, c.pos.z) + 90, 2060); M4.lookAt(c.pos, new THREE.Vector3(2600, 1700, 2500), new THREE.Vector3(0, 1, 0)); c.q = new THREE.Quaternion().setFromRotationMatrix(M4); o.cam.fov = 50; }
  else { c = o.modes[st.mode].update(s, input(), dt); o.cam.fov = damp(o.cam.fov, o.modes[st.mode].fov + (st.mode === 'walk' ? 0 : clamp((s.v - (st.mode === 'fly' ? 55 : 5)) * .28, 0, 9)), 4, dt); if (s.auto !== st.auto) { st.auto = s.auto; paintUi(); } }
  if (globalThis.CAM) { c = { pos: new THREE.Vector3(...CAM.p), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(CAM.pitch, -CAM.yaw * Math.PI / 180, 0, 'YXZ')) }; o.cam.fov = CAM.fov || 60; }
  const cam = o.cam; cam.position.copy(c.pos); cam.quaternion.copy(c.q); if (innerHeight > innerWidth) cam.fov = Math.min(78, cam.fov + 14); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const vel = X.copy(c.pos).sub(last).divideScalar(Math.max(dt, .001)); if (vel.length() > 200) vel.set(0, 0, 0); o.vel = (o.vel || new THREE.Vector3()).lerp(vel, .3); last.copy(c.pos);
  U.uCam.value.copy(c.pos); M4.makeRotationFromQuaternion(c.q).invert(); U.uPV.value.multiplyMatrices(cam.projectionMatrix, M4); M5.copy(U.uPV.value).invert(); o.clouds.u.uIPV.value.copy(M5); o.sky.dome.m.uniforms.uIPV.value.copy(M5); const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(c.q); o.clouds.u.uFwd.value.copy(fwd);
  o.frustum.setFromProjectionMatrix(M5.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); o.frustum.planes[4].constant = 1e9; o.frustum.planes[5].constant = 1e9;
  const agl = c.pos.y - heightAt(c.pos.x, c.pos.z);
  o.n = o.terrain.update(c.pos, o.frustum, Q[st.q].lod); o.flora.update(c.pos, fwd, agl); o.houses.update(c.pos, [5500, 9000, 12000][st.q]); for (const m of o.movers) m.update(o.t); o.rain.update({ ...w, fall: w.fall * THREE.MathUtils.smoothstep(w.base + 500 - c.pos.y, 0, 400) }, o.vel, 2 * Math.tan(cam.fov * Math.PI / 360) / canvas.height);
  o.sunShadow.update(R);
  const lit = U.uSunC.value.y > .02 && agl < 500; U.uSMon.value = +lit;
  if (lit) { const f = 60, sz = 180 / Q[st.q].sh, C = U.uSMc.value.copy(c.pos).addScaledVector(X.set(fwd.x, 0, fwd.z).normalize(), f), L = U.uSun.value, or = o.ortho; or.position.set(0, 0, 0); or.up.set(0, 1, 0); M4.lookAt(L, X.set(0, 0, 0), or.up); const inv = M4.clone().invert(), q = C.clone().applyMatrix4(inv); q.x = Math.round(q.x / sz) * sz; q.y = Math.round(q.y / sz) * sz; C.copy(q.applyMatrix4(M4)); or.position.copy(L).multiplyScalar(350); or.quaternion.setFromRotationMatrix(M4); or.updateMatrixWorld(); or.updateProjectionMatrix(); U.uSM.value.multiplyMatrices(or.projectionMatrix, or.matrixWorldInverse); R.setRenderTarget(o.smap); R.clear(); R.render(o.shadow, or); }
  R.setRenderTarget(o.rt); R.render(o.scene, cam); o.clouds.pass.render(R, o.clouds.t); o.post.render(R, o.rt, o.clouds, o.sky.exposure); 
  o.agl = agl; o.c = c; o.fwd = fwd;
}
let t0 = 0, slow = 0, n = 0, hud = 0;
function loop(t) {
  const raw = Math.min(.25, (t - t0) / 1000 || .016), dt = Math.min(.05, raw); t0 = t;
  slow = slow * .95 + raw * .05; if (++n > 90) { n = 0; const k = slow > .030 ? .85 : slow < .0145 ? 1.12 : 1, v = clamp(scale * k, .45, 1); if (document.visibilityState === 'visible') { if (scale <= .5 && slow > .045 && st.q) { quality(st.q - 1); paintUi(); } else if (Math.abs(v - scale) > .04) { scale = v; resize(); } } }
  frame(dt); world.sound.update(s, st.mode, w, world.agl, 1 - U.uNight.value, dt);      // after any resize, which empties the canvas
  if ((hud -= dt) < 0) { hud = .12; readout(); }
}

/* ---------- input ---------- */
const K = new Set(), look = { x: 0, y: 0 }, stick = { x: 0, y: 0 }; let drag = null;
function input() { const k = (...a) => a.some(c => K.has(c)) ? 1 : 0, o = { x: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x, y: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + stick.y, fast: K.has('ShiftLeft') || K.has('ShiftRight') || stick.fast, slow: K.has('Space'), lx: look.x, ly: look.y, drag: drag !== null || document.pointerLockElement === canvas }; look.x = look.y = 0; return o; }
canvas.addEventListener('pointerdown', e => { if (st.mode === 'menu') return; drag = e.pointerId; canvas.setPointerCapture(e.pointerId); canvas.focus(); });
canvas.addEventListener('pointermove', e => { if (drag !== e.pointerId) return; const k = e.pointerType === 'touch' ? .0052 : .0036; look.x -= e.movementX * k * -1; look.y += e.movementY * k; });
for (const v of ['pointerup', 'pointercancel']) canvas.addEventListener(v, e => { if (drag === e.pointerId) drag = null; });
addEventListener('keydown', e => { if (e.target.matches('input') && /Arrow/.test(e.code)) return; if (st.mode === 'menu' || e.ctrlKey || e.metaKey || e.altKey) return; if (/^Arrow|Space/.test(e.code) && !e.target.closest('button')) e.preventDefault(); K.add(e.code); if (e.repeat) return; ({ Digit1: () => play('walk'), Digit2: () => play('ride'), Digit3: () => play('fly'), KeyT: auto, KeyC: () => { s.cockpit = !s.cockpit; }, KeyH: hide, KeyM: mute })[e.code]?.(); });
addEventListener('keyup', e => K.delete(e.code)); addEventListener('blur', () => K.clear());

/* ---------- interface ---------- */
function play(m) { if (busy) return; const first = st.mode === 'menu'; st.mode = m; s.auto = first || st.auto && m !== 'menu'; st.auto = s.auto; s.vel.set(0, 0, 0); world.modes[m].start(s); world.bike.show(m === 'ride'); world.plane.show(m === 'fly'); world.sound.start(); document.body.classList.add('play'); document.body.dataset.mode = m; hintShow(); paintUi(); canvas.focus(); link(); }
function menu() { st.mode = 'menu'; world.bike.show(false); world.plane.show(false); document.body.classList.remove('play'); paintUi(); link(); }
function auto() { s.auto = !s.auto; st.auto = s.auto; paintUi(); canvas.focus(); }
function hide() { document.body.classList.toggle('bare'); }
function mute() { const on = world.sound.toggle(); $('#mute').setAttribute('aria-pressed', !on); }
function setWeather(k, snap) { st.weather = k; if (snap) w = { ...WEATHER[k] }; paintUi(); link(); }
function setHour(h) { st.hour = +h; $('#hour').value = h; $('#clock').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60) % 60).padStart(2, '0')}`; $('#hour').setAttribute('aria-valuetext', $('#clock').textContent); }
let ht; function hintShow() { const h = world.modes[st.mode].hint, e = $('#hint'); e.textContent = matchMedia('(pointer:coarse)').matches ? t(h.touch) : t(h.keys); e.classList.add('on'); clearTimeout(ht); ht = setTimeout(() => e.classList.remove('on'), 9000); }
function paintUi() { document.querySelectorAll('[data-place]').forEach(b => b.setAttribute('aria-pressed', b.dataset.place === st.place?.id)); document.querySelectorAll('[data-mode-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modeBtn === st.mode)); document.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === st.weather)); const a = $('#auto'); a.setAttribute('aria-pressed', st.auto); if (st.mode !== 'menu') a.querySelector('span').textContent = t(world.modes[st.mode].autoName); $('#cam').hidden = st.mode !== 'fly'; document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.q === st.q)); $('#labels').setAttribute('aria-pressed', st.labels); document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang)); }
const DIR = { vi: ['B', 'ĐB', 'Đ', 'ĐN', 'N', 'TN', 'T', 'TB'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };
function readout() {
  if (st.mode !== 'menu') { const f = world.fwd, d = (Math.atan2(f.x, -f.z) * 180 / Math.PI + 360) % 360; $('#alt').textContent = num(Math.round(s.pos.y + (s.pos.x ** 2 + s.pos.z ** 2) * 6.7e-8)); $('#spd').textContent = Math.round(s.v * 3.6); $('#dir').textContent = `${DIR[lang][Math.round(d / 45) % 8]} ${Math.round(d) % 360}°`; }
  const c = world.c.pos, box = $('#peaks'); box.hidden = !st.labels || w.over > .6 || st.mode === 'menu'; if (box.hidden) return; const used = [];
  world.tags.forEach(g => { const p = X.set(g.x, g.y, g.z).sub(c), dist = p.length(); let on = g.near ? dist > 60 && dist < 7000 : dist > 700; if (on) for (let i = 1; i < 40; i++) { const k = (i / 40) ** 1.6; if (heightAt(c.x + p.x * k, c.z + p.z * k) > c.y + p.y * k + 25 + dist * .001) { on = false; break; } }
    const v = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(U.uPV.value), x = (v.x / v.w * .5 + .5) * innerWidth, y = (.5 - v.y / v.w * .5) * innerHeight; on &&= v.w > 0 && x > 30 && x < innerWidth - 30 && y > 90 && y < innerHeight - 150 && !used.some(u => Math.abs(u - x) < 74); if (on) used.push(x); g.e.classList.toggle('on', on); if (on) g.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; });
}
function ui() {
  document.querySelectorAll('.places').forEach(e => { e.innerHTML = PLACES.map(p => `<button type="button" data-place="${p.id}">${p.name}</button>`).join(''); });
  const wh = Object.entries(WEATHER).map(([k, v]) => `<button type="button" data-w="${k}" title="${v.name}"><svg aria-hidden="true"><use href="#i-${k}"/></svg><span>${v.name}</span></button>`).join(''); document.querySelectorAll('.weather').forEach(e => { e.innerHTML = wh; });
  paintText();
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) { if (!e.target.closest('#more')) $('#more').open = false; return; } if (b.dataset.place) choose(b.dataset.place); else if (busy) return; else if (b.dataset.modeBtn) play(b.dataset.modeBtn); else if (b.dataset.w) setWeather(b.dataset.w); else if (b.dataset.lang) speak(b.dataset.lang); else if (b.dataset.q) { quality(+b.dataset.q); paintUi(); } else ({ auto, hide, mute, menu, cam: () => { s.cockpit = !s.cockpit; }, labels: () => { st.labels = !st.labels; paintUi(); }, show: hide })[b.id]?.(); });
  $('#hour').addEventListener('input', e => setHour(e.target.value)); setHour(st.hour);
  const pad = $('#stick'), nub = pad.firstElementChild; const mv = e => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const m = Math.hypot(x, y); stick.fast = m > 1.25; if (m > 1) { x /= m; y /= m; } stick.x = x; stick.y = -y; nub.style.transform = `translate(${x * 34}px,${y * 34}px)`; }, up = () => { stick.x = stick.y = 0; stick.fast = false; nub.style.transform = ''; };
  pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); mv(e); }); pad.addEventListener('pointermove', e => { if (e.buttons) mv(e); }); pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up); paintUi();
}
addEventListener('hashchange', follow);
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => world?.sound.c?.resume());      // a shared link starts without a click, so sound waits for the first one
globalThis.app = { st, choose, s, frame, play, setWeather, setHour, quality, resize, U, get world() { return world; }, get R() { return R; }, W, heightAt };
boot().catch(e => { console.error(e); fail(`${t('Không dựng được cảnh')}: ${e.message.replace('Không tải được', t('Không tải được'))}`); });

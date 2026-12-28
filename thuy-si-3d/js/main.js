import * as THREE from 'three';
import { U, W, loadSurfaces, loadRegion, makeNoise, heightAt, Terrain, SunShadow, warm } from './world.js';
import { Sky, Clouds, Post } from './sky.js';
import { Flora } from './flora.js';
import { buildings, bridges, landmarks, falls, Train, Cableway, Bike, Plane, Precip } from './things.js';
import { Walk, Ride, Fly } from './modes.js';
import { Sound } from './sound.js';
import { Person, Rider } from './people.js';
import { Photo, credit } from './photo.js';
import { Kit } from './kit.js';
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
  // Vietnam: src/vnbake.py; heights come only while the page runs
  { id: 'danang', set: 'danang', area: 'vietnam', name: 'Đà Nẵng', sub: '7 m · thành phố bên sông Hàn và biển Mỹ Khê', walk: { to: 'Qua Cầu Rồng ra biển Mỹ Khê' }, ride: { to: 'Ven biển Sơn Trà tới chùa Linh Ứng', auto: 'Tự lái tới chùa Linh Ứng' },
    fly: { to: 'Sông Hàn, Sơn Trà và Mỹ Khê', km: 24, start: [16.0350, 108.2290, 420, 0], wp: [[16.0600, 108.2285, 260], [16.0950, 108.2230, 380], [16.1150, 108.2500, 560], [16.1040, 108.2830, 330], [16.0750, 108.2600, 240], [16.0350, 108.2560, 280], [16.0150, 108.2400, 380], [16.0380, 108.2260, 330]] } },
  { id: 'hue', set: 'hue', area: 'vietnam', name: 'Huế', sub: '5 m · kinh thành cổ bên sông Hương', walk: { to: 'Từ Đại Nội tới cầu Trường Tiền' }, ride: { to: 'Dọc sông Hương tới chùa Thiên Mụ', auto: 'Tự lái tới chùa Thiên Mụ' },
    fly: { to: 'Kinh thành, sông Hương và Thiên Mụ', km: 18, start: [16.4500, 107.5500, 350, 60], wp: [[16.4660, 107.5760, 240], [16.4760, 107.5900, 280], [16.4900, 107.5720, 350], [16.4700, 107.5600, 300], [16.4540, 107.5470, 230], [16.4380, 107.5650, 320], [16.4480, 107.5950, 330], [16.4640, 107.5930, 260]] } },
  { id: 'phongnha', set: 'phongnha', area: 'vietnam', name: 'Phong Nha', sub: '10 m · núi đá vôi và sông Son, Quảng Bình', walk: { to: 'Men sông Son dưới núi đá vôi' }, ride: { to: 'Qua làng Phong Nha', auto: 'Tự lái qua làng' },
    fly: { to: 'Dọc sông Son và rừng Kẻ Bàng', km: 22, start: [17.6300, 106.3300, 420, 230], wp: [[17.6080, 106.3050, 300], [17.5920, 106.2860, 330], [17.5750, 106.2800, 520], [17.5500, 106.2600, 750], [17.5450, 106.3000, 800], [17.5800, 106.3120, 520], [17.6150, 106.3300, 380]] } },
  { id: 'phuyen', set: 'phuyen', area: 'vietnam', name: 'Phú Yên', sub: '0 m · Gành Đá Đĩa và đầm Ô Loan', walk: { to: 'Ra Gành Đá Đĩa' }, ride: { to: 'Ven biển An Hải', auto: 'Tự lái ven biển' },
    fly: { to: 'Gành Đá Đĩa, An Hải và Ô Loan', km: 21, start: [13.3350, 109.3100, 320, 300], wp: [[13.3530, 109.2960, 170], [13.3700, 109.2700, 300], [13.3450, 109.2500, 330], [13.3100, 109.2600, 300], [13.2850, 109.2800, 280], [13.3100, 109.3000, 220], [13.3400, 109.3020, 190]] } },
  // wild places: heights are real, cover and routes are modelled (src/wild.py, src/build3.py); flight and opening view follow from the terrain
  ...[['dolomites', 'europe', 'Dolomites', '1.850 m · đồng cỏ Alpe di Siusi dưới núi Sassolungo, Ý', 'Băng đồng cỏ tới chân Sassolungo', 'Vòng qua cao nguyên', 'Quanh Sassolungo và Sciliar'],
    ['geiranger', 'europe', 'Geirangerfjord', '0 m · vịnh hẹp UNESCO của Na Uy', 'Leo lên vách nhìn xuống vịnh', 'Đổ dốc xuống vịnh', 'Dọc vịnh giữa hai vách đá'],
    ['chamonix', 'europe', 'Chamonix', '4.806 m · thung lũng dưới Mont Blanc, Pháp', 'Planpraz lên phía Brévent', 'Dọc thung lũng Chamonix', 'Quanh Mont Blanc và Aiguille du Midi'],
    ['matterhorn', 'europe', 'Matterhorn', '4.478 m · nhìn từ Gornergrat, Thụy Sĩ', 'Riffelsee lên Gornergrat', 'Đổ dốc từ Schwarzsee', 'Quanh Matterhorn và Monte Rosa'],
    ['glencoe', 'europe', 'Glencoe', '1.150 m · thung lũng cao nguyên Scotland', 'Vào thung lũng dưới Bidean nam Bian', 'Dọc thung lũng Glencoe', 'Qua Three Sisters và Aonach Eagach'],
    ['hallstatt', 'europe', 'Hallstättersee', '508 m · hồ Hallstatt dưới núi Dachstein, Áo', 'Xuyên rừng lên Krippenstein', 'Ven hồ Hallstatt', 'Từ mặt hồ lên Dachstein'],
    ['mtkenya', 'africa', 'Mount Kenya', '5.199 m · ngọn núi cao thứ hai châu Phi', 'Dưới vách đá Batian', 'Đổ dốc thung lũng Mackinder', 'Quanh Batian và Lenana'],
    ['meru', 'africa', 'Mount Meru', '4.562 m · miệng núi lửa hình móng ngựa, Tanzania', 'Theo sống núi lên Little Meru', 'Lên rừng trên sườn núi lửa', 'Quanh miệng núi lửa Meru'],
    ['annapurna', 'asia', 'Annapurna', '8.091 m · lòng chảo Annapurna Sanctuary, Nepal', 'Tới trại nền Annapurna', 'Dọc thung lũng Modi Khola', 'Quanh Annapurna và Machapuchare'],
    ['k2', 'asia', 'K2', '8.611 m · sông băng Godwin-Austen, Pakistan', 'Trên sông băng tới trại nền K2', 'Dọc sông băng Godwin-Austen', 'Quanh K2 và Broad Peak'],
    ['huascaran', 'america', 'Huascarán', '6.768 m · hồ Llanganuco, Peru', 'Lên thung lũng dưới Huascarán', 'Ven hồ Llanganuco', 'Giữa Huascarán và Huandoy'],
    ['haleakala', 'america', 'Haleakalā', '3.055 m · lòng chảo núi lửa đảo Maui, Hawaii', 'Xuống lòng chảo núi lửa', 'Đổ dốc từ đỉnh núi', 'Quanh lòng chảo Haleakalā'],
    ['queenstown', 'oceania', 'Queenstown', '310 m · hồ Wakatipu và dãy Remarkables, New Zealand', 'Lên sườn núi Ben Lomond', 'Ven hồ Wakatipu', 'Qua hồ tới dãy Remarkables'],
    ['lofoten', 'europe', 'Lofoten', '0 m · đảo núi giữa biển Bắc Cực, Na Uy', 'Lên sườn núi phía trên Reine', 'Ven biển về phía Å', 'Lượn trên các đảo núi'],
    ['skye', 'europe', 'Isle of Skye', '992 m · dãy Cuillin đen của Scotland', 'Tới Fairy Pools và chân Cuillin', 'Dọc thung lũng Glen Brittle', 'Qua sống núi Cuillin ra biển'],
    ['tatra', 'europe', 'Tatra', '1.395 m · hồ Morskie Oko, Ba Lan', 'Quanh hồ Morskie Oko', 'Dọc thung lũng tới hồ', 'Quanh Rysy và Gerlach'],
    ['kazbegi', 'europe', 'Kazbegi', '2.170 m · nhà thờ Gergeti dưới núi Kazbek, Gruzia', 'Lên nhà thờ Gergeti', 'Đổ dốc xuống thung lũng', 'Vòng quanh Kazbek'],
    ['kilimanjaro', 'africa', 'Kilimanjaro', '5.895 m · nóc nhà châu Phi, Tanzania', 'Qua hoang mạc núi cao về phía Mawenzi', 'Đổ dốc khỏi yên ngựa', 'Quanh miệng núi Kibo'],
    ['drakensberg', 'africa', 'Drakensberg', '3.165 m · vách đá Amphitheatre, Nam Phi', 'Dọc mép vực Amphitheatre', 'Vào thung lũng Tugela', 'Dọc bức tường Amphitheatre'],
    ['toubkal', 'africa', 'Toubkal', '4.167 m · dãy Atlas, Ma-rốc', 'Dọc thung lũng lên trại Toubkal', 'Đổ dốc xuống Imlil', 'Qua các đỉnh Atlas'],
    ['fuji', 'asia', 'Fuji', '3.776 m · nhìn từ hồ Motosu, Nhật Bản', 'Ngắm Fuji trên hồ Motosu', 'Xuyên rừng ven hồ', 'Bay quanh các hồ dưới chân Fuji'],
    ['everest', 'asia', 'Everest', '8.848 m · nhìn từ Kala Patthar, Nepal', 'Gorak Shep lên Kala Patthar', 'Dọc sông băng Khumbu', 'Quanh Everest, Lhotse, Nuptse'],
    ['pangong', 'asia', 'Pangong', '4.225 m · hồ xanh trên cao nguyên Ladakh', 'Men theo hồ Pangong', 'Dọc bờ hồ', 'Lượn trên hồ và núi trọc'],
    ['fitzroy', 'america', 'Fitz Roy', '3.405 m · tháp đá granite Patagonia, Argentina', 'Lên Laguna de los Tres', 'Qua thung lũng El Chaltén', 'Quanh Fitz Roy và Cerro Torre'],
    ['paine', 'america', 'Torres del Paine', '2.884 m · núi Cuernos và hồ băng, Chile', 'Tới chân núi Cuernos', 'Ven hồ dưới dãy Paine', 'Quanh khối núi Paine'],
    ['napali', 'america', 'Nā Pali', '1.200 m · vách núi xanh đảo Kauai, Hawaii', 'Dọc mép thung lũng Kalalau', 'Qua rừng Kōkeʻe tới Kalalau', 'Dọc bờ biển Nā Pali'],
    ['milford', 'oceania', 'Milford Sound', '1.692 m · Mitre Peak và vịnh hẹp, New Zealand', 'Men theo bờ vịnh', 'Dọc thung lũng Cleddau', 'Dọc vịnh ra biển Tasman'],
    ['aoraki', 'oceania', 'Aoraki / Mount Cook', '3.724 m · đỉnh cao nhất New Zealand', 'Thung lũng Hooker', 'Dọc thung lũng Tasman', 'Quanh Aoraki và sông băng Tasman'],
  ].map(([id, area, name, sub, walk, ride, fly]) => ({ id, set: id, area, name, sub, walk: { to: walk }, ride: { to: ride, auto: 'Tự lái theo lộ trình' }, fly: { to: fly } })),
];
const AREAS = { vietnam: 'Việt Nam', swiss: 'Thụy Sĩ', europe: 'Châu Âu', africa: 'Châu Phi', asia: 'Châu Á', america: 'Châu Mỹ', oceania: 'Châu Đại Dương' };
const WEATHER = {
  sun:   { name: 'Nắng đẹp',   base: 3050, top: 4000, cov: .46, den: 1,   over: 0,   haze: 3.5e-6, fog: 0,      snow: 0, wet: 0, fall: 0, flake: 0, wind: 1 },
  cloud: { name: 'Có mây',     base: 2550, top: 3900, cov: .62, den: 1,   over: .25, haze: 9e-6,   fog: 0,      snow: 0, wet: 0, fall: 0, flake: 0, wind: 1.3 },
  rain:  { name: 'Mưa',        base: 2760, top: 3900, cov: .92, den: 1,   over: .94, haze: 2.6e-5, fog: 9e-5,   snow: 0, wet: 1, fall: 1, flake: 0, wind: 1.9 },
  snow:  { name: 'Tuyết rơi',  base: 2800, top: 3900, cov: .90, den: 1,   over: .88, haze: 2e-5,   fog: 8e-5,   snow: 1, wet: 0, fall: 1, flake: 1, wind: 1.1 },
  crisp: { name: 'Tuyết nắng', base: 3300, top: 4000, cov: .30, den: .8,  over: 0,   haze: 3e-6,   fog: 0,      snow: 1, wet: 0, fall: 0, flake: 1, wind: .7 },
  sea:   { name: 'Biển mây',   base: 820,  top: 1500, cov: .99, den: 1.5, over: 0,   haze: 5e-6,   fog: 0,      snow: 0, wet: 0, fall: 0, flake: 0, wind: .45 },
};
const Q = [{ px: .62, s: 0, cl: .22, st: 20, lod: .62, sh: 1024, max: 9e5 }, { px: .85, s: 2, cl: .30, st: 30, lod: .7, sh: 2048, max: 14e5 }, { px: 1, s: 4, cl: .42, st: 44, lod: 1, sh: 2048, max: 37e5 }];
const $ = s => document.querySelector(s), { clamp, damp } = THREE.MathUtils;
const canvas = $('#view'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const st = { place: null, area: 'swiss', lift: 0, mode: 'menu', weather: 'sun', hour: 17.4, q: 2, auto: false, labels: true };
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
  const photo = new Photo(R), bike = new Bike(scene), rider = new Rider(scene), man = new Person(scene, shadow), plane = new Plane(scene, shadow);
  world = { photo, rider, man, scene, shadow, cam, sky, terrain, flora, bike, plane, rain: new Precip(scene), clouds: new Clouds(), post: new Post(), sunShadow: new SunShadow(), sound: new Sound(), ortho: new THREE.OrthographicCamera(-90, 90, 90, -90, 1, 700), frustum: new THREE.Frustum(), t: 0 };
  bike.show(false); rider.show(false); man.show(false); plane.show(false); ui(); furnish(); setPlace(place); quality(guess(gpu(), matchMedia('(pointer:coarse)').matches, navigator.deviceMemory, navigator.hardwareConcurrency)); paintUi(); addEventListener('resize', resize); 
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
  const o = world; o.photo.region(W.set); $('#photo').innerHTML = credit(W.set); for (const g of [o.pg, o.ps]) if (g) { g.removeFromParent(); g.traverse(m => m.geometry?.dispose()); }
  const a = o.pg = new THREE.Group(), b = o.ps = new THREE.Group(), m = W.meta; o.scene.add(a); o.shadow.add(b);
  o.houses = buildings(a, b); bridges(a, b); landmarks(a, b); falls(a); o.movers = (m.trains || []).filter(t => t.pts.length > 9).map(t => new Train(a, b, t));
  const pairs = q => Array.from({ length: q.length / 2 }, (_, i) => [q[i * 2], q[i * 2 + 1]]);
  if (m.gondola) o.movers.push(new Cableway(a, b, m.gondola[0], 'group')); for (const [k, ...q] of m.cables || []) o.movers.push(new Cableway(a, b, pairs(q), k === 1 ? 'jig' : 'loop'));
  o.kit = W.kit ? new Kit(a, b) : null; o.terrain.box.clear(); o.sunShadow.reset(); $('#peaks').textContent = '';
  o.tags = m.peaks.map(([n, e, x, z, up]) => { const d = document.createElement('div'); d.innerHTML = '<b></b><i></i>'; $('#peaks').append(d); return { e: d, n, h: e, x, z, y: heightAt(x, z) + (up || 30), near: up }; }); tagText();
}
const num = v => v.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB');
function tagText() { for (const g of world.tags) { g.e.firstChild.textContent = t(g.n); g.e.lastChild.textContent = g.h ? `${num(g.h)} m` : ''; } }
const nice = m => `${num(+(m / 1000).toFixed(1))} km`;
function setPlace(p) {
  const m = W.meta, xz = ([la, lo]) => [(lo - m.lon) * m.kx, -(la - m.lat) * m.kz], P3 = q => { const [x, z] = xz(q); return [x, q[2], z]; }, c = { ...p, routes: m.routes?.[p.id] || { walk: m.walk, bike: m.bike }, fly: p.fly.wp ? { ...p.fly, start: [...P3(p.fly.start), p.fly.start[3]], wp: p.fly.wp.map(P3) } : tour() };
  const h = Float32Array.from({ length: 4096 }, (_, i) => W.H[0][i * (W.H[0].length >> 12) + 7]).sort(), q = k => h[k * 4095 | 0]; st.sea = p.sea || [q(.02) + 60, Math.max(q(.02) + 300, q(.35))]; st.lift = p.area ? clamp(q(.5) + 2200 - 3050, -400, 4600) : 0;
  st.place = p; world.modes = { walk: new Walk(world.man, c), ride: new Ride(world.bike, world.rider, c), fly: new Fly(world.plane, c) }; world.view = p.menu ? p.menu.map(q => new THREE.Vector3(...P3(q))) : p.area && overlook(c.routes.walk); st.km = p.fly.km || Math.round(c.fly.km); st.area = p.area || 'swiss';
  placeText(); paintUi();
}
// a round trip over the terrain for places without a planned flight
function tour() { // a loop that keeps to the low ground of each direction, then climbs over whatever its legs still cross
  const at = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r], top = (p, q) => { let m = 0; for (let k = 0; k <= 20; k++) m = Math.max(m, heightAt(p[0] + (q[0] - p[0]) * k / 20, p[1] + (q[1] - p[1]) * k / 20)); return m; };
  const n = 10, g = [...Array(n).keys()].map(i => at(i * 2 * Math.PI / n, [3600, 4400, 5200, 6000, 6800].reduce((b, r) => { const h = heightAt(...at(i * 2 * Math.PI / n, r)); return h < b[0] ? [h, r] : b; }, [1e9, 5000])[1]));
  const leg = g.map((p, i) => top(p, g[(i + 1) % n])), wp = g.map((p, i) => [p[0], Math.min(9500, Math.max(heightAt(...p) + 420, leg[i] + 160, leg.at(i - 1) + 160)), p[1]]), [x, y, z] = wp[n - 1];
  return { wp, start: [x, y, z, Math.atan2(wp[0][0] - x, z - wp[0][2]) * 180 / Math.PI], km: wp.reduce((s, p, i) => s + Math.hypot(p[0] - wp.at(i - 1)[0], p[2] - wp.at(i - 1)[2]), 0) / 1000 };
}
// opening view: from the end of the walk to the highest named peak in front of it
function overlook(r) { // look at the first named peak in plain sight, else down the longest open view
  const v = W.meta.view; if (v) return [new THREE.Vector3(v[0], Math.max(heightAt(v[0], v[2]), W.lake) + v[1], v[2]), new THREE.Vector3(...v.slice(3))];
  const [x, z] = r.at(-1), y = heightAt(x, z) + 60, sees = (a, b, h) => { const D = Math.hypot(a - x, b - z); for (let d = 60; d < D - 500; d += 60) if (heightAt(x + (a - x) * d / D, z + (b - z) * d / D) > y + (h - y) * d / D - 15) return false; return true; };
  const run = (w, p) => { for (let d = 60; d < 7000; d += 60) if (heightAt(x + Math.sin(w) * d, z - Math.cos(w) * d) > y + p * d) return d; return 7000; };
  const k = W.meta.peaks.find(q => q[1] && Math.hypot(q[2] - x, q[3] - z) > 1200 && sees(q[2], q[3], heightAt(q[2], q[3])));
  if (k) return [new THREE.Vector3(x, y, z), new THREE.Vector3(k[2], heightAt(k[2], k[3]) - 200, k[3])];
  let best = -1, yaw = 0; for (let w = 0; w < 6.28; w += .1) { let s = 0; for (const o of [-.45, -.2, 0, .2, .45]) s += Math.min(run(w + o, -.12), 4000) + run(w + o, .02) * .2; if (s > best) best = s, yaw = w; }
  return [new THREE.Vector3(x, y, z), new THREE.Vector3(x + Math.sin(yaw) * 3000, y - 420, z - Math.cos(yaw) * 3000)];
}
function placeText() {
  const p = st.place; $('#title').textContent = $('#where').textContent = t(p.name); $('#sub').textContent = t(p.sub); const T = { walk: [p.walk.to, nice(world.modes.walk.route.len)], ride: [p.ride.to, nice(world.modes.ride.route.len)], fly: [p.fly.to, `${st.km} km`] };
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
    busy = false; document.body.classList.remove('moving'); t0 = performance.now(); slow = 0; n = -20;  /* loading is not slowness */ if (!globalThis.HOLD) R.setAnimationLoop(loop);
  } else setPlace(p);
  link();
}
const tick = () => new Promise(r => setTimeout(r));
function fail(t) { $('#load').hidden = true; $('#err').textContent = t; $('#err').hidden = false; }
function gpu() { const g = R.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''; }
// 0 low, 1 medium, 2 high; mem (GB, Chrome reports 8 at most) and cores may be missing
function guess(gpu, touch, mem, cores = 8) {
  if (/SwiftShader|llvmpipe|Basic Render|HD Graphics/i.test(gpu) || mem <= 4 || cores < 4) return 0;
  if (touch) return mem >= 8 && cores >= 8 ? 1 : 0; // iPhones hide their memory, and running out of it closes the page
  return /RTX|RX \d{4}|Apple M\d|Arc.* [AB]\d{3}/i.test(gpu) || /Apple GPU/.test(gpu) && cores >= 8 ? 2 : 1;
}
function quality(q) { st.q = q; scale = 1; const o = Q[q], W_ = world; W_.flora.quality(q); W_.photo.size([1024, 2048, 2048][q]); W_.clouds.u.uSteps.value = o.st; W_.smap?.dispose(); W_.smap = new THREE.WebGLRenderTarget(o.sh, o.sh, { depthTexture: new THREE.DepthTexture(o.sh, o.sh, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.uSMt.value = W_.smap.depthTexture; resize(); }
function resize() {
  const o = Q[st.q], a = innerWidth, b = innerHeight, pr = Math.min(Math.min(devicePixelRatio || 1, 1.5) * o.px, Math.sqrt(o.max / (a * b))) * scale; R.setPixelRatio(1); R.setSize(Math.round(a * pr), Math.round(b * pr), false); const w_ = canvas.width, h = canvas.height; world.rt?.dispose();
  world.rt = new THREE.WebGLRenderTarget(w_, h, { type: THREE.HalfFloatType, samples: o.s, depthTexture: new THREE.DepthTexture(w_, h, THREE.FloatType) }); world.clouds.u.uDepth.value = world.rt.depthTexture; world.post.size(w_, h, Math.max(2, Math.round(w_ * o.cl)), Math.max(2, Math.round(h * o.cl)), world.clouds); world.post.o.uFx.value = o.s ? 0 : 1; world.cam.aspect = a / b;
}

/* ---------- one frame ---------- */
const X = new THREE.Vector3(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), last = new THREE.Vector3();
function frame(dt, snap) {
  const o = world, B = WEATHER[st.weather], [b0, b1] = st.weather === 'sea' ? st.sea : [B.base + st.lift, B.top + st.lift], T = { ...B, base: b0, top: b1 }; o.t += dt; U.uT.value = o.t;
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
  const agl = c.pos.y - heightAt(c.pos.x, c.pos.z); o.photo.update(c.pos, agl);
  o.n = o.terrain.update(c.pos, o.frustum, Q[st.q].lod); o.flora.update(c.pos, fwd, agl); o.houses.update(c.pos, [5500, 9000, 12000][st.q]); for (const m of o.movers) m.update(o.t); o.kit?.update(o.t, c.pos, fwd); o.rain.update({ ...w, fall: w.fall * THREE.MathUtils.smoothstep(w.base + 500 - c.pos.y, 0, 400) }, o.vel, 2 * Math.tan(cam.fov * Math.PI / 360) / canvas.height);
  o.sunShadow.update(R);
  const lit = U.uSunC.value.y > .02 && agl < 500; U.uSMon.value = +lit;
  if (lit) { const f = 60, sz = 180 / Q[st.q].sh, C = U.uSMc.value.copy(c.pos).addScaledVector(X.set(fwd.x, 0, fwd.z).normalize(), f), L = U.uSun.value, or = o.ortho; or.position.set(0, 0, 0); or.up.set(0, 1, 0); M4.lookAt(L, X.set(0, 0, 0), or.up); const inv = M4.clone().invert(), q = C.clone().applyMatrix4(inv); q.x = Math.round(q.x / sz) * sz; q.y = Math.round(q.y / sz) * sz; C.copy(q.applyMatrix4(M4)); or.position.copy(L).multiplyScalar(350); or.quaternion.setFromRotationMatrix(M4); or.updateMatrixWorld(); or.updateProjectionMatrix(); U.uSM.value.multiplyMatrices(or.projectionMatrix, or.matrixWorldInverse); R.setRenderTarget(o.smap); R.clear(); R.render(o.shadow, or); }
  R.setRenderTarget(o.rt); R.render(o.scene, cam); o.clouds.pass.render(R, o.clouds.t); o.post.render(R, o.rt, o.clouds, o.sky.exposure); 
  o.agl = agl; o.c = c; o.fwd = fwd;
}
let t0 = 0, slow = 0, n = -20, hud = 0;
function loop(t) {
  const hid = t - t0 > 800 || world.photo.busy, raw = Math.min(.25, (t - t0) / 1000 || .016),   // browsers tick covered windows once a second, and arriving pictures cost time too
     dt = Math.min(.05, raw); t0 = t;
  if (!hid) slow += (Math.min(raw, slow * 2 || raw) - slow) * .05;                 // one hitch while a picture arrives is not a slow machine
  if (!hid && ++n > 40) { n = 0; const k = slow > .031 || slow < .024 ? clamp(Math.sqrt(.027 / slow), .7, 1.15) : 1, v = clamp(scale * k, .6, 1); if (document.visibilityState === 'visible') { if (scale <= .6 && slow > .05 && st.q) { quality(st.q - 1); paintUi(); } else if (Math.abs(v - scale) > .04) { scale = v; resize(); } } }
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
function play(m) { if (busy) return; const first = st.mode === 'menu'; st.mode = m; s.auto = first || st.auto && m !== 'menu'; st.auto = s.auto; s.vel.set(0, 0, 0); world.modes[m].start(s); world.bike.show(m === 'ride'); world.rider.show(m === 'ride'); world.man.show(m === 'walk' && !s.cockpit); world.plane.show(m === 'fly'); world.sound.start(); document.body.classList.add('play'); document.body.dataset.mode = m; hintShow(); paintUi(); canvas.focus(); link(); }
function menu() { st.mode = 'menu'; world.bike.show(false); world.rider.show(false); world.man.show(false); world.plane.show(false); document.body.classList.remove('play'); paintUi(); link(); }
function auto() { s.auto = !s.auto; st.auto = s.auto; paintUi(); canvas.focus(); }
function hide() { document.body.classList.toggle('bare'); }
function mute() { const on = world.sound.toggle(); $('#mute').setAttribute('aria-pressed', !on); }
function setWeather(k, snap) { st.weather = k; if (snap) w = { ...WEATHER[k] }; paintUi(); link(); }
function setHour(h) { st.hour = +h; $('#hour').value = h; $('#clock').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60) % 60).padStart(2, '0')}`; $('#hour').setAttribute('aria-valuetext', $('#clock').textContent); }
let ht; function hintShow() { const h = world.modes[st.mode].hint, e = $('#hint'); e.textContent = matchMedia('(pointer:coarse)').matches ? t(h.touch) : t(h.keys); e.classList.add('on'); clearTimeout(ht); ht = setTimeout(() => e.classList.remove('on'), 9000); }
function paintUi() { document.querySelectorAll('[data-place]').forEach(b => b.setAttribute('aria-pressed', b.dataset.place === st.place?.id)); document.querySelectorAll('.places [data-place]').forEach(b => { b.hidden = b.dataset.area !== st.area; }); document.querySelectorAll('[data-area]:not([data-place])').forEach(b => b.setAttribute('aria-pressed', b.dataset.area === st.area)); document.querySelectorAll('[data-mode-btn]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modeBtn === st.mode)); document.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === st.weather)); const a = $('#auto'); a.setAttribute('aria-pressed', st.auto); if (st.mode !== 'menu') a.querySelector('span').textContent = t(world.modes[st.mode].autoName); $('#cam').hidden = st.mode === 'ride'; document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.q === st.q)); $('#labels').setAttribute('aria-pressed', st.labels); document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang)); }
const DIR = { vi: ['B', 'ĐB', 'Đ', 'ĐN', 'N', 'TN', 'T', 'TB'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };
function readout() {
  if (st.mode !== 'menu') { const f = world.fwd, d = (Math.atan2(f.x, -f.z) * 180 / Math.PI + 360) % 360; $('#alt').textContent = num(Math.round(s.pos.y + (s.pos.x ** 2 + s.pos.z ** 2) * 6.7e-8)); $('#spd').textContent = Math.round(s.v * 3.6); $('#dir').textContent = `${DIR[lang][Math.round(d / 45) % 8]} ${Math.round(d) % 360}°`; }
  const c = world.c.pos, box = $('#peaks'); box.hidden = !st.labels || w.over > .6 || st.mode === 'menu'; if (box.hidden) return; const used = [];
  world.tags.forEach(g => { const p = X.set(g.x, g.y, g.z).sub(c), dist = p.length(); let on = g.near ? dist > 60 && dist < 7000 : dist > 700; if (on) for (let i = 1; i < 40; i++) { const k = (i / 40) ** 1.6; if (heightAt(c.x + p.x * k, c.z + p.z * k) > c.y + p.y * k + 25 + dist * .001) { on = false; break; } }
    const v = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(U.uPV.value), x = (v.x / v.w * .5 + .5) * innerWidth, y = (.5 - v.y / v.w * .5) * innerHeight; on &&= v.w > 0 && x > 30 && x < innerWidth - 30 && y > 90 && y < innerHeight - 150 && !used.some(u => Math.abs(u - x) < 74); if (on) used.push(x); g.e.classList.toggle('on', on); if (on) g.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; });
}
function ui() {
  document.querySelectorAll('.places').forEach(e => { e.innerHTML = PLACES.map(p => `<button type="button" data-place="${p.id}" data-area="${p.area || 'swiss'}">${p.name}</button>`).join(''); }); $('#areas').innerHTML = Object.entries(AREAS).map(([k, v]) => `<button type="button" data-area="${k}">${v}</button>`).join('');
  const wh = Object.entries(WEATHER).map(([k, v]) => `<button type="button" data-w="${k}" title="${v.name}"><svg aria-hidden="true"><use href="#i-${k}"/></svg><span>${v.name}</span></button>`).join(''); document.querySelectorAll('.weather').forEach(e => { e.innerHTML = wh; });
  paintText();
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) { if (!e.target.closest('#more')) $('#more').open = false; return; } if (b.dataset.place) choose(b.dataset.place); else if (b.dataset.area) { st.area = b.dataset.area; paintUi(); } else if (busy) return; else if (b.dataset.modeBtn) play(b.dataset.modeBtn); else if (b.dataset.w) setWeather(b.dataset.w); else if (b.dataset.lang) speak(b.dataset.lang); else if (b.dataset.q) { quality(+b.dataset.q); paintUi(); } else ({ auto, hide, mute, menu, cam: () => { s.cockpit = !s.cockpit; }, labels: () => { st.labels = !st.labels; paintUi(); }, show: hide })[b.id]?.(); });
  $('#hour').addEventListener('input', e => setHour(e.target.value)); setHour(st.hour);
  const pad = $('#stick'), nub = pad.firstElementChild; const mv = e => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const m = Math.hypot(x, y); stick.fast = m > 1.25; if (m > 1) { x /= m; y /= m; } stick.x = x; stick.y = -y; nub.style.transform = `translate(${x * 34}px,${y * 34}px)`; }, up = () => { stick.x = stick.y = 0; stick.fast = false; nub.style.transform = ''; };
  pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); mv(e); }); pad.addEventListener('pointermove', e => { if (e.buttons) mv(e); }); pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up); paintUi();
}
addEventListener('hashchange', follow);
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => world?.sound.c?.resume());      // a shared link starts without a click, so sound waits for the first one
globalThis.app = { st, choose, s, frame, play, setWeather, setHour, quality, resize, U, get world() { return world; }, get R() { return R; }, W, heightAt };
boot().catch(e => { console.error(e); fail(`${t('Không dựng được cảnh')}: ${e.message.replace('Không tải được', t('Không tải được'))}`); });

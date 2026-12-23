import * as THREE from 'three';
import { paint, merge, put, rod } from './things.js';

/* The walker, the rider's arms and legs, and the pilot. Limbs hang along -y from their joint; everyone faces -z. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M = () => new THREE.Matrix4();
export const SKIN = 0xb97d56, HAIR = 0x17110d;
const turn = (pts, n = 18) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
const ball = (r, x, y, z, c, sx = 1, sy = 1, sz = 1, g = .04) => paint(new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz).translate(x, y, z), c, g);
// tapered limb with round ends; bulge gives it a muscle
export function limb(l, r0, r1, c, bulge = .012) { const p = [[0, -l - r1]]; for (let i = 1; i <= 4; i++) p.push([r1 * Math.sin(i * Math.PI / 8), -l - r1 * Math.cos(i * Math.PI / 8)]); for (let i = 1; i < 8; i++) { const t = 1 - i / 8; p.push([r0 + (r1 - r0) * t + bulge * Math.sin(Math.PI * Math.min(1, t * 1.35)), -l * t]); } for (let i = 4; i >= 0; i--) p.push([r0 * Math.sin(i * Math.PI / 8), r0 * Math.cos(i * Math.PI / 8)]); return paint(turn(p), c, .03); }
const part = (list, scene, sh) => { const m = put(merge(list), scene, sh); m.matrixAutoUpdate = false; return m; };
const set = (m, X) => { m.matrix.copy(X); m.matrixWorld.copy(X); if (m.sh) m.sh.matrix.copy(X); };
export function head(y, z, cap) {                     // face, ears, hair and what is on it, around (0, y, z)
  const h = [ball(.098, 0, y, z, SKIN, .84, 1.16, .98), ball(.06, 0, y - .065, z - .03, SKIN, .9, .85, .95), ball(.016, 0, y - .012, z - .098, SKIN, .8, 1.3, 1), paint(rod([0, y - .17, z + .012], [0, y - .06, z + .012], .052, 14), SKIN, .03)];
  for (const q of [-1, 1]) h.push(ball(.022, q * .083, y - .012, z + .008, SKIN, .4, 1.1, .8), ball(.0095, q * .032, y + .010, z - .0835, 0xd9d3c8, 1.15, .62, .8), ball(.0056, q * .032, y + .010, z - .0895, 0x1a120c, 1, 1, 1, .5), ball(.017, q * .034, y + .034, z - .088, HAIR, 1.1, .22, .3));
  h.push(ball(.018, 0, y - .058, z - .083, 0x8a4a3c, 1.1, .25, .4)); if (cap !== 'helmet') h.push(ball(.103, 0, y + .018, z + .016, HAIR, .9, 1.1, 1)); return h;
}

export class Person {
  constructor(scene, sh) {
    const shirt = 0x2f6f73, trousers = 0x3a3d42, shoe = 0x5a4030, bag = 0xc4622d, P = l => part(l, scene, sh);
    this.body = P([paint(turn([[0, -.10], [.09, -.10], [.150, -.05], [.158, .04], [.142, .13], [.146, .22], [.172, .34], [.182, .43], [.165, .50], [.105, .545], [.058, .565], [0, .57]], 24).scale(1, 1, .64), shirt), paint(turn([[0, -.115], [.10, -.115], [.153, -.05], [.160, .015], [.150, .03], [0, .03]], 24).scale(1.01, 1, .67), trousers), paint(new THREE.TorusGeometry(.152, .012, 8, 28).rotateX(Math.PI / 2).scale(1, 1, .67).translate(0, .035, 0), 0x1c1512, .3),
      ...head(.735, -.012), ball(.113, 0, .782, .006, 0xe6dfcc, .90, .82, 1.04), paint(new THREE.CylinderGeometry(.098, .1, .012, 24, 1, false).scale(.85, 1, .8).translate(0, .778, -.10), 0xe6dfcc, .05),
      paint(new THREE.CapsuleGeometry(.125, .20, 8, 18).scale(1.05, 1, .62).translate(0, .29, .175), bag, .08), paint(new THREE.CapsuleGeometry(.075, .07, 6, 14).scale(1.2, 1, .55).translate(0, .22, .255), 0x9c4a20, .08), ...[-1, 1].flatMap(q => [paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(q * .085, .47, .12), V(q * .095, .535, .02), V(q * .098, .46, -.105), V(q * .115, .25, -.105), V(q * .13, .14, .06)]), 20, .015, 7), 0x33261f, .08)])]);
    this.L = [-1, 1].map(q => ({ q, thigh: P([limb(.43, .088, .058, trousers, .014)]), shin: P([limb(.40, .06, .042, trousers, .014), ball(.052, 0, -.435, -.055, shoe, .85, .72, 2.35, .15), paint(new THREE.BoxGeometry(.088, .022, .25).translate(0, -.468, -.055), 0xe3ddd0, .05)]), arm: P([limb(.28, .050, .042, shirt, .004)]), fore: P([limb(.24, .038, .028, SKIN), ball(.036, 0, -.29, -.006, SKIN, .62, 1.45, .95), paint(new THREE.CapsuleGeometry(.011, .035, 4, 8).rotateZ(.5).translate(-q * .022, -.275, -.028), SKIN, .03)]) }));
    this.all = [this.body, ...this.L.flatMap(l => [l.thigh, l.shin, l.arm, l.fore])]; this.phase = 0;
  }
  show(v) { for (const m of this.all) m.visible = m.sh.visible = v; }
  // stride: metres per step grows with speed; the lower foot always rests on the ground
  update(p, yaw, v, dt) {
    const L = .45 + .24 * v, on = Math.min(1, v / 1.2), run = THREE.MathUtils.smoothstep(v, 3.2, 6), A = Math.min(.75, Math.asin(Math.min(.8, L / 1.7))) * on; this.phase += v * dt * Math.PI / L;
    const pose = this.L.map(({ q }) => { const f = this.phase + (q > 0 ? Math.PI : 0), th = A * Math.sin(f) + .05 * on + run * .15, k = (.06 + (.75 + run * .7) * Math.max(0, Math.cos(f + .25)) + run * .2) * on; return { th, k, y: .43 * Math.cos(th) + .47 * Math.cos(th - k) }; });
    const hip = Math.max(pose[0].y, pose[1].y) + .008, lean = .03 + .05 * on + run * .12, B = M().makeTranslation(p.x, p.y + hip, p.z).multiply(M().makeRotationY(-yaw)), T = B.clone().multiply(M().makeRotationY(Math.sin(this.phase) * -.10 * on)).multiply(M().makeRotationX(-lean)); set(this.body, T);
    this.L.forEach((l, i) => { const { th, k } = pose[i], H = B.clone().multiply(M().makeTranslation(l.q * .088, 0, 0)).multiply(M().makeRotationX(th)); set(l.thigh, H); set(l.shin, H.clone().multiply(M().makeTranslation(0, -.43, 0)).multiply(M().makeRotationX(-k)));
      const sw = -(A * .85) * Math.sin(this.phase + (l.q > 0 ? Math.PI : 0)), S = T.clone().multiply(M().makeTranslation(l.q * .172, .468, 0)).multiply(M().makeRotationZ(l.q * .13)).multiply(M().makeRotationX(sw)); set(l.arm, S); set(l.fore, S.clone().multiply(M().makeTranslation(0, -.28, 0)).multiply(M().makeRotationX(.18 + .22 * on + run * 1.1 + Math.max(0, sw) * .5))); });
    return Math.floor(this.phase / Math.PI);
  }
}

/* two-bone reach: puts limb a (length la) and b (length lb) between two points, bending towards the pole */
function reach(a, b, from, to, la, lb, pole) {
  const d = to.clone().sub(from), l = Math.min(d.length(), (la + lb) * .999), n = d.normalize(), c = (la * la + l * l - lb * lb) / (2 * l), h = Math.sqrt(Math.max(0, la * la - c * c)), side = pole.clone().addScaledVector(n, -pole.dot(n)).normalize(), k = from.clone().addScaledVector(n, c).addScaledVector(side, h);
  const aim = (m, p, q) => { const y = p.clone().sub(q).normalize(), x = V().crossVectors(y, side).normalize(), z = V().crossVectors(x, y); set(m, M().makeBasis(x, y, z).setPosition(p)); }; aim(a, from, k); aim(b, k, to);
}
/* what a rider sees of himself: arms to the grips, thighs and shins turning the pedals */
export class Rider {
  constructor(scene) {
    const P = l => part(l, scene, null), jersey = 0xb5231f, shorts = 0x1b1d21; this.turn = 0;
    this.S = [-1, 1].map(q => ({ q, arm: P([limb(.29, .058, .043, jersey), paint(new THREE.TorusGeometry(.046, .007, 8, 20).rotateX(Math.PI / 2).translate(0, -.275, 0), 0xf2efe6, .05)]), fore: P([limb(.25, .042, .028, SKIN, .010), paint(new THREE.TorusGeometry(.0315, .006, 8, 20).rotateX(Math.PI / 2).translate(0, -.215, 0), 0x111315, .5)]), thigh: P([limb(.43, .092, .062, shorts, .016)]), shin: P([limb(.42, .057, .036, SKIN, .016), ball(.05, 0, -.45, -.055, 0xe9e6de, .8, .7, 2.3, .2), paint(new THREE.BoxGeometry(.1, .025, .1).translate(0, -.495, -.09), 0x16181a, .3)]) }));
    this.all = this.S.flatMap(s => [s.arm, s.fore, s.thigh, s.shin]);
  }
  show(v) { for (const m of this.all) m.visible = v; }
  update(B, grips, dist, pedal) {                     // B: the bicycle on the ground; grips: its steered handlebar
    this.turn += dist * .95 * pedal; const at = (x, y, z, m = B) => V(x, y, z).applyMatrix4(m), dir = (x, y, z) => V(x, y, z).transformDirection(B);
    for (const s of this.S) { const a = this.turn + (s.q > 0 ? Math.PI : 0); reach(s.arm, s.fore, at(s.q * .20, 1.40, -.13), at(s.q * .312, .004, .098, grips), .29, .25, dir(s.q * 1.1, -.8, .2)); reach(s.thigh, s.shin, at(s.q * .095, .93, .16), at(s.q * .13, .45 + Math.sin(a) * .16, -.14 - Math.cos(a) * .16), .43, .42, dir(s.q * .12, .5, -1)); }
  }
}
export function hands() {                             // gloves closed around the grips, in the handlebar's own space
  const o = [], g = 0x202327; for (const q of [-1, 1]) { const x = q * .312, y = -.0245, z = .036; o.push(ball(.04, x, y + .024, z + .032, g, 1.12, .55, 1.05, .1), ball(.03, x, y + .012, z + .066, g, 1, .8, 1.1, .1)); for (let i = 0; i < 4; i++) o.push(paint(new THREE.TorusGeometry(.0285, .0105, 9, 16, 4.1).rotateZ(-1.2).rotateY(Math.PI / 2).translate(x + (i - 1.5) * .0205, y, z), i % 2 ? 0x24282c : g, .1), ball(.0112, x + (i - 1.5) * .0205, y + .024, z - .017, 0x3b4045, 1, .8, 1.1, .2)); o.push(paint(new THREE.CapsuleGeometry(.0115, .042, 5, 10).rotateZ(q * 1.15).rotateY(q * -.5).translate(x - q * .05, y - .008, z + .03), g, .1)); }
  return o;
}
/* the pilot from the chest up, in leather helmet, goggles and scarf; the origin is the seat */
export function pilot() {
  const l = 0x4a2c1a, h = .47;
  return [paint(turn([[0, -.2], [.17, -.2], [.185, .02], [.20, .12], [.178, .20], [.10, .25], [.06, .27], [0, .27]], 22).scale(1.08, 1, .72), l, .12), ...[-1, 1].flatMap(q => [ball(.078, q * .2, .145, 0, l, 1, 1, 1, .12), paint(rod([q * .215, .13, 0], [q * .24, -.12, -.12], .055, 12), l, .12)]), ...head(h, -.01, 'helmet'), ball(.108, 0, h + .022, .008, 0x3b2214, .92, 1.12, 1.02, .18), ...[-1, 1].flatMap(q => [ball(.034, q * .084, h - .03, .004, 0x3b2214, .5, 1.25, .95, .18), ball(.033, q * .038, h + .022, -.098, 0x9fb4bb, 1, .85, .42, .9), paint(new THREE.TorusGeometry(.032, .007, 8, 20).translate(q * .038, h + .022, -.106), 0xb78a3c, .6)]), paint(new THREE.TorusGeometry(.1, .008, 6, 28).rotateX(Math.PI / 2).scale(.95, 1, 1.03).translate(0, h + .026, .004), 0x15100c, .1), paint(new THREE.TorusGeometry(.066, .026, 10, 22).rotateX(Math.PI / 2).translate(0, h - .175, .006), 0xf4f1e8, .05)];
}

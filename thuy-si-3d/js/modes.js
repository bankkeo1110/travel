import * as THREE from 'three';
import { U, W, heightAt, floorAt, isWater } from './world.js';
const { clamp, lerp, damp, degToRad: rad } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const E = new THREE.Euler(0, 0, 0, 'YXZ');
const quat = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(E.set(pitch, -yaw, -roll, 'YXZ'));   // yaw: compass, 0 = north
const slopeAt = (x, z, yaw, d, y) => { const s = Math.sin(yaw) * d, c = -Math.cos(yaw) * d; return (floorAt(x + s, z + c, y) - floorAt(x - s, z - c, y)) / (2 * d); };
const dry = (x, z, y) => !isWater(x, z) || floorAt(x, z, y) > heightAt(x, z) + .3;      // bridges carry you over

export class Route {                                  // a real path from the map, walked by distance
  constructor(p) { this.p = p; this.s = [0]; for (let i = 1; i < p.length; i++) this.s.push(this.s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); this.len = this.s.at(-1); }
  at(d) { d = clamp(d, 0, this.len); let a = 0, b = this.s.length - 1; while (b - a > 1) { const m = a + b >> 1; if (this.s[m] <= d) a = m; else b = m; } const t = (d - this.s[a]) / (this.s[b] - this.s[a] || 1); return [lerp(this.p[a][0], this.p[b][0], t), lerp(this.p[a][1], this.p[b][1], t)]; }
  // progress along the route only ever grows, so a road that crosses itself is not ridden in circles
  follow(d, x, z) { let b = d, m = 1e18; for (let e = d; e <= Math.min(this.len, d + 40); e += 1) { const [a, c] = this.at(e), q = (a - x) ** 2 + (c - z) ** 2; if (q < m) { m = q; b = e; } } return b; }
  nearest(x, z) { let k = 0, m = 1e18; this.p.forEach(([a, b], i) => { const d = (a - x) ** 2 + (b - z) ** 2; if (d < m) { m = d; k = i; } }); return this.s[k]; }
}

// each mode moves `s` (pos, yaw, pitch, speed) and returns where the camera is
export class Walk {
  constructor(man, c) { this.man = man; this.c = c; this.route = new Route(c.routes.walk); this.d0 = c.walk.d0 ?? 4;
    if (c.walk.yaw) { let m = 9; for (let d = 60; d < 1100; d += 20) { const [x, z] = this.route.at(d), y = heightAt(x, z) + 1.7; let t = -9; for (const a of [115, 130, 145]) for (let r = 8; r < 900; r *= 1.25) t = Math.max(t, (heightAt(x + Math.sin(rad(a)) * r, z - Math.cos(rad(a)) * r) - y) / r); if (t < m - .01) { m = t; this.d0 = d; } } }
    this.fov = 60; this.hint = { keys: 'W A S D để đi · Shift chạy · kéo chuột để nhìn · C đổi góc nhìn', touch: 'Cần trái để đi · vuốt để nhìn' }; this.autoName = 'Tự đi theo lộ trình'; }
  start(s) { const [x, z] = this.route.at(this.d0); const [a, b] = this.route.at(this.d0 + 14); s.pos.set(x, floorAt(x, z), z); s.yaw = this.c.walk.yaw ? rad(this.c.walk.yaw) : Math.atan2(a - x, -(b - z)); s.pitch = -.03; s.v = 0; s.look = 0; this.y = s.pos.y; this.d = 0; this.bob = 0; this.face = s.yaw; this.far = 0; }
  update(s, i, dt) {
    s.yaw += i.lx; s.pitch = clamp(s.pitch - i.ly, -1.45, 1.4);
    let f = i.y, r = i.x, m = Math.hypot(f, r), top = i.fast ? 7.5 : 3; 
    if (s.auto) { if (m > .15) s.auto = false; else { this.d = this.d || this.route.nearest(s.pos.x, s.pos.z); this.d += dt * 1.9; if (this.d >= this.route.len) { this.d = this.route.len; s.auto = false; } const [x, z] = this.route.at(this.d), [a, b] = this.route.at(this.d + 14); const k = 1 - Math.exp(-dt * 2.2); s.pos.x += (x - s.pos.x) * k; s.pos.z += (z - s.pos.z) * k; const want = Math.atan2(a - x, -(b - z)); this.off = i.lx ? wrap(s.yaw - want) : (this.off ?? wrap(s.yaw - want)) * Math.exp(-dt * .25); s.yaw = want + this.off * 1; this.yw = this.yw === undefined ? s.yaw : this.yw + wrap(s.yaw - this.yw) * (1 - Math.exp(-dt * 1.4)); if (i.lx) this.yw = s.yaw; s.yaw = this.yw; s.v = damp(s.v, 1.9, 4, dt); } }
    if (!s.auto) { this.d = 0; this.off = this.yw = undefined; if (m > 1) { f /= m; r /= m; m = 1; } const a = s.yaw + Math.atan2(r, f), g = m > .05 ? slopeAt(s.pos.x, s.pos.z, a, 1.5, this.y) : 0; s.v = damp(s.v, m > .05 ? top * m * (g > 1.35 ? 0 : clamp(1 - g * .55, .25, 1.15)) : 0, 7, dt); const x = s.pos.x + Math.sin(a) * s.v * dt * (m > .05), z = s.pos.z - Math.cos(a) * s.v * dt * (m > .05); if (dry(x, z, this.y)) { s.pos.x = x; s.pos.z = z; } }
    const h = floorAt(s.pos.x, s.pos.z, this.y); this.y = h < this.y - .4 ? Math.max(h, this.y - 14 * dt) : damp(this.y, h, 14, dt); s.pos.y = this.y; const L = .45 + .24 * s.v, b = s.calm ? 0 : Math.min(1, s.v / 3); this.bob += s.v * dt * Math.PI / L;
    const go = !s.auto && m > .05 ? s.yaw + Math.atan2(r, f) : s.auto ? s.yaw - (this.off || 0) : this.face; this.face += wrap(go - this.face) * (1 - Math.exp(-dt * 7)); s.step = this.man.update(s.pos, this.face, s.v, dt); this.man.show(!s.cockpit);
    if (s.cockpit) return { pos: V(s.pos.x + Math.cos(s.yaw) * Math.cos(this.bob) * .018 * b, this.y + 1.7 + Math.abs(Math.sin(this.bob)) * .045 * b, s.pos.z + Math.sin(s.yaw) * Math.cos(this.bob) * .018 * b), q: quat(s.yaw, s.pitch, Math.cos(this.bob) * .0025 * b) };
    const q = quat(s.yaw, s.pitch - .06, 0), eye = V(s.pos.x, this.y + 1.5, s.pos.z), back = V(.42, .28, 3.3).applyQuaternion(q), cam = eye.clone().add(back); let up = 0; for (const t of [.4, .7, 1]) up = Math.max(up, heightAt(eye.x + back.x * t, eye.z + back.z * t) + .45 - eye.y - back.y * t); this.far = damp(this.far, Math.max(0, up), 9, dt); cam.y += Math.max(this.far, up); return { pos: cam, q };
  }
}

export class Ride {
  constructor(bike, rider, c) { this.bike = bike; this.rider = rider; this.c = c; this.route = new Route(c.routes.bike); this.fov = 68; this.hint = { keys: 'W đạp · S phanh · A D lái · Shift nước rút · kéo chuột để nhìn', touch: 'Cần trái: đạp, phanh, lái · vuốt để nhìn' }; this.autoName = c.ride.auto; }
  start(s) { const [x, z] = this.route.at(this.c.ride.d0 ?? 4), [a, b] = this.route.at((this.c.ride.d0 ?? 4) + 16); s.pos.set(x, floorAt(x, z), z); s.yaw = Math.atan2(a - x, -(b - z)); s.pitch = 0; s.v = 0; s.look = 0; this.st = 0; this.y = s.pos.y; this.sl = 0; this.roll = 0; this.n = 0; this.d = this.c.ride.d0 ?? 4; }
  update(s, i, dt) {
    s.look = clamp(s.look + i.lx, -2.4, 2.4); s.pitch = clamp(s.pitch - i.ly, -.9, .9); if (!i.drag) { s.look *= Math.exp(-dt * .9); s.pitch *= Math.exp(-dt * .7); }
    let steer = i.x, go = i.y; const g = slopeAt(s.pos.x, s.pos.z, s.yaw, 1.2, this.y);
    if (s.auto) {
      if (Math.abs(i.x) + Math.abs(i.y) > .15) s.auto = false;
      else { const d = this.d = this.route.follow(this.d ?? this.route.nearest(s.pos.x, s.pos.z), s.pos.x, s.pos.z); if (d > this.route.len - 8) { s.auto = false; } const [a, b] = this.route.at(d + 5 + s.v * .9), [p, q] = this.route.at(d + 14 + s.v * 2.4), w = Math.atan2(a - s.pos.x, -(b - s.pos.z)), w2 = Math.atan2(p - a, -(q - b)), e = wrap(w - s.yaw); steer = clamp(e * 2.4, -1, 1); const want = clamp(11 - Math.abs(wrap(w2 - w)) * 9 - Math.abs(e) * 5, 2.4, 11); go = clamp((want - s.v) * .8, -1, 1); }
    }
    if (!s.auto) this.d = null;
    const pw = go > 0 ? go * (i.fast ? 3.6 : 2.3) / (1 + s.v * .14) : 0, br = go < 0 ? -go * 6.5 : 0;
    s.v = clamp(s.v + (pw - 9.8 * g / Math.hypot(1, g) * .8 - .12 - .0085 * s.v * s.v) * dt, -0, 21); s.v = Math.max(s.auto ? 2 : 0, s.v - br * dt);                 // on its own it never stalls on a steep ramp
    this.st = damp(this.st, steer, 6, dt); const turn = this.st * clamp(s.v, 0, 5) * .42 / (1 + s.v * .055); s.yaw += turn * dt;
    const x = s.pos.x + Math.sin(s.yaw) * s.v * dt, z = s.pos.z - Math.cos(s.yaw) * s.v * dt; if (s.auto || dry(x, z, this.y)) { s.pos.x = x; s.pos.z = z; } else s.v = 0;
    const h = floorAt(s.pos.x, s.pos.z, this.y); this.y = damp(this.y, h, 16, dt); s.pos.y = this.y; this.sl = damp(this.sl, Math.atan(g), 7, dt); this.roll = damp(this.roll, clamp(turn * s.v * .075, -.42, .42), 5, dt); this.n += s.v * dt;
    const j = s.calm ? 0 : Math.min(1, s.v / 9) * .009, sh = Math.sin(this.n * 5.1) * j + Math.sin(this.n * 8.7) * j * .6, p = V(s.pos.x, this.y, s.pos.z), B = quat(s.yaw, this.sl * .85, this.roll), M = new THREE.Matrix4().compose(p, B, V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, 1.17 + sh * .6, -.60));
    this.bike.update(M, this.st * .5 / (1 + s.v * .16), s.v * dt); this.rider.update(new THREE.Matrix4().compose(p, B, V(1, 1, 1)), this.bike.fork.matrix, s.v * dt, go > -.1 && g > -.09 ? 1 : 0); s.step = 0;
    return { pos: p.add(V(0, 1.62 + sh, 0.0).applyQuaternion(quat(s.yaw, this.sl * .8, this.roll * .7))), q: quat(s.yaw + s.look, this.sl * .8 + s.pitch - .21, this.roll * .55) };
  }
}

export class Fly {
  constructor(plane, c) {
    this.plane = plane; this.c = c.fly; this.fov = 58; this.hint = { keys: 'W lên · S xuống · A D nghiêng cánh · Shift tăng tốc · Space chậm lại · C đổi góc nhìn', touch: 'Cần trái để lái · vuốt để nhìn quanh' }; this.autoName = 'Tự bay ngắm cảnh'; this.wp = c.fly.wp;
  }
  start(s) { const [x, y, z, yaw] = this.c.start, b = U.uCl.value.x; s.pos.set(x, Math.max(heightAt(x, z) + 120, b > 2200 ? Math.min(y, b - 260) : y), z); s.yaw = rad(yaw); s.pitch = 0; s.v = 52; s.look = 0; s.lookP = 0; this.roll = 0; this.p = 0; this.k = 0; this.cq = null; }
  update(s, i, dt) {
    if (i.drag) { s.look = wrap(s.look + i.lx * 1.2); s.lookP = clamp((s.lookP || 0) - i.ly, -1.1, .9); } else { s.look *= Math.exp(-dt * .8); s.lookP = (s.lookP || 0) * Math.exp(-dt * .8); }
    let bank = i.x * .95, climb = i.y * .42;
    if (s.auto) { if (Math.abs(i.x) + Math.abs(i.y) > .15) s.auto = false; else { const t = this.wp[this.k], dx = t[0] - s.pos.x, dz = t[2] - s.pos.z, d = Math.hypot(dx, dz); if (d < 900) this.k = (this.k + 1) % this.wp.length; bank = clamp(wrap(Math.atan2(dx, -dz) - s.yaw) * 1.1, -.62, .62); let y = t[1]; for (const q of [600, 1400, 2600]) y = Math.max(y, heightAt(s.pos.x + Math.sin(s.yaw) * q, s.pos.z - Math.cos(s.yaw) * q) + 260 - q * .06); climb = clamp((y - s.pos.y) / 700, -.2, .3); } }
    const g = heightAt(s.pos.x, s.pos.z), ahead = Math.max(g, ...(s.auto ? [2, 5, 9, 14] : [2]).map(k => heightAt(s.pos.x + Math.sin(s.yaw) * s.v * k, s.pos.z - Math.cos(s.yaw) * s.v * k))); if (s.pos.y < ahead + 25) climb = Math.max(climb, clamp((ahead + 45 - s.pos.y) / 70, 0, .75));
    this.roll = damp(this.roll, bank, 2.2, dt); this.p = damp(this.p, climb, 2, dt);
    const want = i.fast ? 95 : i.slow ? 34 : 55; s.v = damp(s.v, want - Math.sin(this.p) * 26, .55, dt); s.yaw += Math.tan(this.roll) * 9.8 / s.v * 1.35 * dt;
    const c = Math.cos(this.p); s.vel = V(Math.sin(s.yaw) * c, Math.sin(this.p), -Math.cos(s.yaw) * c).multiplyScalar(s.v); s.pos.addScaledVector(s.vel, dt); s.pos.x = clamp(s.pos.x, -60000, 90000); s.pos.z = clamp(s.pos.z, -70000, 80000); s.pos.y = clamp(s.pos.y, heightAt(s.pos.x, s.pos.z) + 5, 9800);
    const t = performance.now() / 1000, bump = s.calm ? 0 : .006, q = quat(s.yaw, this.p + Math.sin(t * .9) * bump, this.roll + Math.sin(t * .63) * bump * 2); this.plane.update(s.pos, q); s.step = 0;
    if (s.cockpit) { this.plane.show(true, false); return { pos: s.pos.clone().add(V(0, .93, .60).applyQuaternion(q)), q: q.multiply(quat(s.look, s.lookP, 0)) }; }
    this.plane.show(true); const tq = quat(s.yaw + s.look, this.p * .55 + s.lookP - .15, this.roll * .28); this.cq = this.cq ? this.cq.slerp(tq, 1 - Math.exp(-dt * (i.drag ? 14 : 3.2))) : tq;
    const cam = s.pos.clone().add(V(0, 2.5, 9.6 + (s.v - 55) * .045).applyQuaternion(this.cq)); cam.y = Math.max(cam.y, heightAt(cam.x, cam.z) + 1.5); return { pos: cam, q: this.cq.clone() };
  }
}

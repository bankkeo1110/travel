import * as THREE from 'three';
import { U, W, Pass, rt } from './world.js';

/* ---------- atmosphere: the same single-scattering model in GLSL (table) and JS (ambient light) ---------- */
const BR = [5.8e-6, 13.5e-6, 33.1e-6], RE = 6371e3, RA = 6431e3;
const SCAT = /* glsl */`
const float RE = 6371e3, RA = 6431e3; const vec3 BR = vec3(5.8,13.5,33.1)*1e-6;
float shell(vec3 o, vec3 d, float r){ float b = dot(o,d), c = dot(o,o)-r*r, q = b*b-c; return q < 0. ? -1. : -b+sqrt(q); }
vec2 depthTo(vec3 o, vec3 d){ float b = dot(o,d), l = shell(o,d,RA)/6.; vec2 s = vec2(0.); for(int i=0;i<6;i++){ float h = length(o+d*l*(float(i)+.5))-RE; s += exp(-max(h,-3e4)/vec2(8500.,1300.))*l; } return (b < 0. && dot(o,o)-b*b < RE*RE) ? vec2(1e9) : s; }
vec3 scatter(vec3 d, vec3 sun, float E){
  vec3 o = vec3(0., RE + 1500., 0.); float l = shell(o,d,RA), mu = dot(d,sun), hz = uHaze*.55 + 2.5e-6;
  float b = dot(o,d); if (b < 0. && dot(o,o)-b*b < RE*RE) l = -b - sqrt(max(0.,b*b-(dot(o,o)-RE*RE)));
  float pr = .0597*(1.+mu*mu), g = .77, pm = .1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)); vec2 od = vec2(0.); vec3 L = vec3(0.);
  for (int i=0;i<28;i++){ float a = float(i)/28., c = float(i+1)/28.; float t0 = a*a*l, t1 = c*c*l; vec3 p = o+d*(t0+t1)*.5; vec2 r = exp(-(length(p)-RE)/vec2(8500.,1300.))*(t1-t0); od += r;
    vec2 ds = depthTo(p,sun); vec3 T = exp(-(BR*od.x+hz*1.1*od.y)), Ts = exp(-(BR*ds.x + hz*1.1*ds.y));
    L += T*Ts*(BR*r.x*pr + hz*r.y*pm) + T*(BR*r.x+hz*r.y)*.0796*.55*exp(-BR*8500.*exp(-(length(p)-RE)/8500.)/(max(sun.y,.02)+.25)*.6)*smoothstep(-.2,.12,sun.y); }
  return L*E;
}`;
const sh = (o, d, r) => { const b = o.dot(d), c = o.lengthSq() - r * r, q = b * b - c; return q < 0 ? -1 : -b + Math.sqrt(q); };
function depthTo(o, d) { const b = o.dot(d); if (b < 0 && o.lengthSq() - b * b < RE * RE) return [1e9, 1e9]; const l = sh(o, d, RA) / 8, s = [0, 0], p = new THREE.Vector3(); for (let i = 0; i < 8; i++) { const h = p.copy(o).addScaledVector(d, l * (i + .5)).length() - RE; s[0] += Math.exp(-h / 8500) * l; s[1] += Math.exp(-h / 1300) * l; } return s; }
export function sunColour(sun, haze) { const [r, m] = depthTo(new THREE.Vector3(0, RE + 1500, 0), sun); return BR.map(b => Math.exp(-(b * r + (haze * .55 + 2.5e-6) * 1.1 * m))); }
function scatterJS(d, sun, E, haze) {
  const o = new THREE.Vector3(0, RE + 1500, 0), l = sh(o, d, RA), mu = d.dot(sun), hz = haze * .55 + 2.5e-6, pr = .0597 * (1 + mu * mu), g = .77, pm = .1194 * (1 - g * g) * (1 + mu * mu) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5), L = [0, 0, 0], p = new THREE.Vector3(); let a0 = 0, a1 = 0;
  const k = THREE.MathUtils.smoothstep(sun.y, -.2, .12);
  for (let i = 0; i < 14; i++) { const t0 = (i / 14) ** 2 * l, t1 = ((i + 1) / 14) ** 2 * l; p.copy(o).addScaledVector(d, (t0 + t1) / 2); const h = p.length() - RE, r = Math.exp(-h / 8500) * (t1 - t0), m = Math.exp(-h / 1300) * (t1 - t0); a0 += r; a1 += m; const s = depthTo(p, sun), q = 8500 * Math.exp(-h / 8500) / (Math.max(sun.y, .02) + .25);
    for (let c = 0; c < 3; c++) { const T = Math.exp(-(BR[c] * a0 + hz * 1.1 * a1)); L[c] += T * Math.exp(-(BR[c] * s[0] + hz * 1.1 * s[1])) * (BR[c] * r * pr + hz * m * pm) + T * (BR[c] * r + hz * m) * .0796 * .55 * Math.exp(-BR[c] * q * .6) * k; } }
  return L.map(v => v * E);
}
export const SUN_E = 20;

export class Sky {
  constructor(r) {
    this.r = r; this.lut = rt(256, 128, { wrapS: THREE.RepeatWrapping }); U.uSky.value = this.lut.texture; this.key = '';
    this.u = { uSd: { value: new THREE.Vector3() }, uMd: { value: new THREE.Vector3() }, uOc: { value: new THREE.Vector3() } };
    this.table = new Pass(`uniform vec3 uSd,uMd,uOc;` + SCAT + /* glsl */`void main(){
      float e = (vUv.y-.5)*2.; e = sign(e)*e*e*PI*.5; float a = (vUv.x-.5)*2.*PI; vec3 d = vec3(cos(a)*cos(e), sin(e), sin(a)*cos(e));
      vec3 c = scatter(d, uSd, ${SUN_E}.) + scatter(d, uMd, .012)*uNight + vec3(.0006,.0009,.0018)*uNight;
      vec3 g = uOc*(.62+.38*smoothstep(-.1,.9,d.y)); gl_FragColor = vec4(mix(c, g, uOver), 1.); }`, { uniforms: this.u, light: false });
    // sky behind everything: table + sun, moon, stars, thin cirrus
    this.dome = new Pass(`uniform vec3 uSd,uMd; uniform mat4 uIPV;` + /* glsl */`void main(){
      vec4 q = uIPV*vec4(vUv*2.-1., 1., 1.); vec3 d = normalize(q.xyz); vec3 c = sky(d);
      float clear = 1.-uOver; vec3 T = uSunC/${SUN_E}.*PI;
      float m = dot(d,uSd); if (d.y > -.03) c += T*clear*(smoothstep(.99996,.999975,m)*900. + pow(max(m,0.),1800.)*9. + pow(max(m,0.),140.)*.35)*(1.-uNight);
      if (d.y > .01) { vec2 u = d.xz/(d.y+.12); float ci = textureLod(uNz,u*vec2(.06,.022)+uT*.00006,0.).r*.6 + textureLod(uNz,u*vec2(.31,.09)+.3,0.).g*.4; ci = smoothstep(.5,.85,ci)*smoothstep(.02,.35,d.y)*.42*clear;
        c = mix(c, (uSunC*(.22+.5*pow(max(m,0.),6.)) + uAmbT*1.1), ci); 
        if (uNight > .01) { vec3 s = d*260.; vec3 i = floor(s); vec3 h = hash3(i.xy+i.z*37.1); float st = step(.985,h.x)*smoothstep(.30,.02,length(fract(s)-.5-(h-.5)*.4)); c += st*(.02+.22*h.y*h.y*h.y)*mix(vec3(1.,.8,.6),vec3(.7,.85,1.),h.z)*uNight*clear*(1.-ci); } }
      if (uNight > .01) { float mm = dot(d,uMd); c += uNight*clear*vec3(1.,.96,.88)*(smoothstep(.99990,.99992,mm)*2.2*(.7+.5*textureLod(uNz,d.xy*9.,0.).r) + pow(max(mm,0.),900.)*.05); }
      gl_FragColor = vec4(c, 1.); }`, { uniforms: { ...this.u, uIPV: { value: new THREE.Matrix4() } }, depthTest: true, depthFunc: THREE.LessEqualDepth });
  }
  // hour (local summer time) -> sun, moon, ambient, exposure
  update(hour, w) {
    const la = W.meta.bio ? W.meta.lat : 46.71, lat = la * Math.PI / 180, dec = (la < 0 ? -16 : 16) * Math.PI / 180,      // always the local summer
      H = (hour - 13.5) * 15 * Math.PI / 180;
    const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H));
    const s = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)), moon = new THREE.Vector3(.42, .55, .72).normalize();
    const night = THREE.MathUtils.smoothstep(-s.y, .06, .2); U.uNight.value = night; this.u.uSd.value.copy(s); this.u.uMd.value.copy(moon);
    const day = sunColour(s.y > -.035 ? new THREE.Vector3(s.x, Math.max(s.y, .004), s.z).normalize() : new THREE.Vector3(s.x, .004, s.z).normalize(), w.haze), k = THREE.MathUtils.smoothstep(s.y, -.035, .02), dim = 1 - w.over * .97;
    if (night > .5) { U.uSun.value.copy(moon); U.uSunC.value.set(.0042, .0052, .0075).multiplyScalar(dim * (night - .5) * 2 * 3); }
    else { U.uSun.value.copy(s).setY(Math.max(s.y, .012)).normalize(); U.uSunC.value.fromArray(day).multiplyScalar(SUN_E / Math.PI * k * dim); }
    const key = [hour.toFixed(3), w.haze.toExponential(2), w.over.toFixed(2), la].join();
    if (key === this.key) return; this.key = key;
    const f = (x, y, z) => { const d = new THREE.Vector3(x, y, z).normalize(), a = scatterJS(d, s, SUN_E, w.haze), b = night ? scatterJS(d, moon, .012, w.haze) : [0, 0, 0]; return a.map((v, i) => v + (b[i] + [.0006, .0009, .0018][i]) * night); };
    const top = f(0, 1, 0), hs = [[1, .12, 0], [-1, .12, 0], [0, .12, 1], [0, .12, -1]].map(a => f(...a)), hor = [0, 1, 2].map(i => hs.reduce((t, v) => t + v[i], 0) / 4);
    const lum = SUN_E / Math.PI * day[1] * k * Math.max(s.y, .02) * .42 + top[1] * .9 + .0012 * night, oc = [.90, .96, 1.04].map(v => v * lum * .62); this.u.uOc.value.fromArray(oc);
    const mx = (a, b) => a.map((v, i) => v * (1 - w.over) + b[i] * w.over);
    U.uAmbT.value.fromArray(mx(top.map((v, i) => v * .75 + hor[i] * .25), oc)).multiplyScalar(1.12); U.uAmbH.value.fromArray(mx(hor.map((v, i) => v * .6 + top[i] * .2), oc.map(v => v * .72)));
    const E = U.uSunC.value.y * Math.max(U.uSun.value.y, 0) + U.uAmbT.value.y; const gb = w.snow * .75 + .11; U.uAmbG.value.set(1, .97, .86).multiplyScalar(gb * E * .7);
    // the eye adapts, but not completely: evenings stay dusky and nights stay dark
    const L = U.uSunC.value.y * Math.max(U.uSun.value.y, .22) * .75 + U.uAmbT.value.y; this.exposure = 1.5 / (Math.max(L, .024) ** .86) * (1 - w.snow * .10);
    this.table.render(this.r, this.lut);
  }
}

/* ---------- volumetric clouds, drawn small and up-sampled against depth ---------- */
const DENS = /* glsl */`
uniform sampler3D uN3;
float dens(vec3 p, bool fine){
  float h = (p.y - uCl.x) / (uCl.y - uCl.x); if (h < 0. || h > 1.) return 0.;
  float cv = cloudCover(p.xz); if (cv < .01) return 0.;
  vec3 q = p + vec3(uT*.9*uWind, 0., uT*.35*uWind);
  float prof = smoothstep(0., .07, h) * (1. - smoothstep(.05 + .35*cv, .30 + .80*cv, h)*.92);
  float n = textureLod(uN3, q / 2500., 0.).r*.62 + textureLod(uN3, q / 830. + .3, 0.).r*.38; if (fine) n = n*.66 + textureLod(uN3, q / 410. + .6, 0.).r*.21 + textureLod(uN3, q / 137. + .2, 0.).r*.13;
  return clamp((cv*1.32*prof - (1.-n)*1.02) * 4.5, 0., 1.) * uCl.w;
}`;
const LD = `float dist(float d){ return exp2(d*2./uFc)-1.; }`;
export class Clouds {
  constructor() {
    this.u = { uDepth: { value: null }, uIPV: { value: new THREE.Matrix4() }, uSteps: { value: 32 }, uFr: { value: 0 }, uFwd: { value: new THREE.Vector3() } };
    this.pass = new Pass('uniform highp sampler2D uDepth; uniform mat4 uIPV; uniform float uSteps,uFr; uniform vec3 uFwd;' + LD + DENS + /* glsl */`
      float hg(float m, float g){ return (1.-g*g)/pow(1.+g*g-2.*g*m,1.5)*.0796; }
      void main(){
        vec4 q = uIPV*vec4(vUv*2.-1.,1.,1.); vec3 v = normalize(q.xyz); gl_FragColor = vec4(0.,0.,0.,1.);
        if (uCl.w < .001) return;
        float z = textureLod(uDepth, vUv, 0.).r, far = z >= .99999 ? 1e9 : dist(z)/max(dot(v,uFwd),.05);
        float a = (uCl.x-uCam.y)/v.y, b = (uCl.y-uCam.y)/v.y, t0 = max(0.,min(a,b)), t1 = max(a,b); if (abs(v.y) < 1e-4) { t0 = 0.; t1 = (uCam.y>uCl.x&&uCam.y<uCl.y) ? 1e6 : -1.; }
        if (uCam.y > uCl.x && uCam.y < uCl.y) t0 = 0.;
        t1 = min(min(t1, far), 65000.); if (t1 <= t0) return;
        float N = uSteps, span = t1-t0; if (t0 < 1. && span > 14000.) { t1 = 14000.; span = t1-t0; }
        float ig = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)) + uFr*.0));
        vec3 L = vec3(0.); float T = 1., mu = dot(v,uSun), ph = mix(hg(mu,.72), hg(mu,-.18), .42)*2.6+.045, dm = 0., wm = 0.;
        float pw = t0 < 1. ? 1.8 : 1.;
        for (float i = 0.; i < N; i++) {
          float s0 = pow(i/N,pw), s1 = pow((i+1.)/N,pw), t = t0+span*mix(s0,s1,ig), dt = span*(s1-s0); vec3 p = uCam+v*t; float d = dens(p, dt < 1500.);
          if (d > .004) {
            float od = 0., st = (uCl.y-uCl.x)*.12; for (float k = 0.; k < 4.; k++) { p += uSun*st; od += dens(p,false)*st; st *= 1.6; }
            float h = clamp((uCam.y+v.y*t-uCl.x)/(uCl.y-uCl.x),0.,1.), e = d*.0125;
            vec3 Ls = uSunC*PI*ph*(exp(-od*.0065)+.32*exp(-od*.0014)) + mix(uAmbH, uAmbT, h)*(.45+.55*h);
            float Ti = exp(-e*min(dt,900.)); L += T*(1.-Ti)*Ls; dm += T*(1.-Ti)*t; wm += T*(1.-Ti); T *= Ti; if (T < .015) { T = 0.; break; }
          }
        }
        if (wm > .001) { vec3 P = uCam+v*(dm/wm); L = aerial(L/wm, P)*wm; }
        gl_FragColor = vec4(L, T);
      }`, { uniforms: this.u });
    this.t = rt(4, 4);
  }
}

/* ---------- bloom + tone mapping ---------- */
export class Post {
  constructor() {
    this.b = [rt(4, 4), rt(4, 4)]; this.u = { uC: { value: null }, uD: { value: new THREE.Vector2() }, uE: { value: 1 } };
    this.down = new Pass('uniform sampler2D uC; uniform vec2 uD; uniform float uE; void main(){ vec3 s = vec3(0.); for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2){ vec3 c = min(texture(uC,vUv+vec2(x,y)*uD).rgb*uE, vec3(24.)); s += c*smoothstep(1.1,3.5,max(c.r,max(c.g,c.b))); } gl_FragColor = vec4(s*.25,1.); }', { uniforms: this.u, light: false });
    this.blur = new Pass('uniform sampler2D uC; uniform vec2 uD; void main(){ vec3 s = vec3(0.); float w = 0.; for(int i=-8;i<=8;i++){ float g = exp(-float(i*i)/22.); s += texture(uC,vUv+uD*float(i)).rgb*g; w += g; } gl_FragColor = vec4(s/w,1.); }', { uniforms: this.u, light: false });
    this.o = { uC: { value: null }, uCd: { value: null }, uB: { value: null }, uDepth: { value: null }, uE: { value: 1 }, uCs: { value: new THREE.Vector2() }, uRs: { value: new THREE.Vector2() }, uSs: { value: new THREE.Vector3() }, uFx: { value: 0 } };
    this.out = new Pass('uniform sampler2D uC,uCd,uB; uniform highp sampler2D uDepth; uniform vec2 uCs,uRs; uniform vec3 uSs; uniform float uE,uFx;' + LD + /* glsl */`
      vec3 agx(vec3 c){                                   // AgX-style film curve
        const mat3 A = mat3(.842479,.0423282,.0423757,.0784336,.878468,.0784336,.0792237,.0791661,.879143), B = mat3(1.19687,-.0528968,-.0529716,-.0980208,1.1519,-.0980434,-.0990297,-.0989611,1.15107);
        c = clamp((log2(max(A*c,1e-10))+12.47393)/16.5,0.,1.); vec3 x2 = c*c, x4 = x2*x2;
        c = 15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232; float l = dot(c,vec3(.2126,.7152,.0722));
        c = pow(max(c,0.),vec3(1.22)); c = mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.38); return clamp(B*c,0.,1.); }
      vec3 scene(vec2 u){ vec3 c = texture(uC,u).rgb; return c; }
      void main(){
        vec3 c = scene(vUv);
        if (uFx > .5) { vec2 e = 1./uRs; vec3 n = scene(vUv+vec2(0,e.y)), s = scene(vUv-vec2(0,e.y)), a = scene(vUv+vec2(e.x,0)), b = scene(vUv-vec2(e.x,0)); const vec3 k = vec3(.3,.6,.1);
          float lc = dot(c,k), g = abs(dot(n,k)-lc)+abs(dot(s,k)-lc)+abs(dot(a,k)-lc)+abs(dot(b,k)-lc); c = mix(c,(c*2.+n+s+a+b)/6., clamp(g/(lc+.05)*1.2-.2,0.,.85)); }
        float z = dist(texture(uDepth,vUv).r); vec4 cl = vec4(0.); float w = 0.; vec2 u = vUv*uCs-.5, f = floor(u);
        for (int y=-1;y<=2;y++) for (int x=-1;x<=2;x++) { vec2 q = (f+vec2(x,y)+.5)/uCs, r = u-(f+vec2(x,y)); float zz = dist(textureLod(uDepth,q,0.).r); float k = exp(-dot(r,r)*.75)*(1e-4+exp(-abs(log(zz+1.)-log(z+1.))*9.)); cl += textureLod(uCd,q,0.)*k; w += k; }
        cl /= w; c = c*cl.a + cl.rgb;
        c = c*uE + texture(uB,vUv).rgb*.16;
        c = mix(c, dot(c,vec3(.25,.55,.2))*vec3(.72,.88,1.22), uNight*.72*(1.-smoothstep(.25,.9,max(c.r,c.g)))); vec2 p = (vUv-.5); c *= 1.-dot(p,p)*.38; c = agx(c);
        c += (fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))-.5)/255.;
        gl_FragColor = vec4(c,1.);
      }`, { uniforms: this.o, light: false });
  }
  size(w, h, cw, ch, clouds) { const a = Math.max(2, w >> 3), b = Math.max(2, h >> 3); this.b.forEach(t => t.setSize(a, b)); clouds.t.setSize(cw, ch); this.o.uCs.value.set(cw, ch); this.o.uRs.value.set(w, h); this.w = [a, b, w, h]; }
  render(r, src, clouds, exposure, target = null) {
    const [a, b, w, h] = this.w, u = this.u; u.uE.value = exposure; u.uC.value = src.texture; u.uD.value.set(2 / w, 2 / h); this.down.render(r, this.b[0]);
    u.uC.value = this.b[0].texture; u.uD.value.set(1.3 / a, 0); this.blur.render(r, this.b[1]); u.uC.value = this.b[1].texture; u.uD.value.set(0, 1.3 / b); this.blur.render(r, this.b[0]);
    const o = this.o; o.uC.value = src.texture; o.uCd.value = clouds.t.texture; o.uB.value = this.b[0].texture; o.uDepth.value = src.depthTexture; o.uE.value = exposure; this.out.render(r, target);
  }
}

// GLSL shared by every material. World units are metres: +x east, +y up, +z south, origin at the place's summit.
export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DArray;
uniform mat4 uPV, uSM; uniform vec3 uCam, uSMc; uniform float uFc, uT;
uniform highp sampler2D uH0, uH1, uH2; uniform sampler2D uNz;
uniform vec3 uW0, uW1, uW2;                       // window: x0, z0, size
uniform vec3 uSun, uSunC, uAmbT, uAmbH, uAmbG;    // light
uniform vec3 uBio, uTint; uniform float uLeafy;                          // altitude to the Alpine scale: factor, offset; highest point
float alp(float y){ return y*uBio.x + uBio.y; }   // 1850 is the tree line and 2950 the snow line everywhere
uniform float uLake, uSnow, uWet, uHaze, uFog, uNight, uOver, uWind;
uniform sampler2D uSky; uniform vec4 uCl;         // cloud base, top, coverage, density
const float PI = 3.14159265;

// logarithmic depth keeps 0.3 m and 150 km in one buffer
vec4 project(vec3 w){
#ifdef SHADOW
  return uSM * vec4(w - uSMc, 1.);
#else
  vec4 p = uPV * vec4(w - uCam, 1.); p.z = (log2(max(1e-6, 1. + p.w)) * uFc - 1.) * p.w; return p;
#endif
}
float texel(highp sampler2D t, ivec2 i){ return texelFetch(t, clamp(i, ivec2(0), textureSize(t, 0) - 1), 0).r; }
float hLin(highp sampler2D t, vec3 w, vec2 p){
  vec2 u = (p - w.xy) / w.z * vec2(textureSize(t, 0)) - .5, f = floor(u); ivec2 i = ivec2(f); f = u - f;
  return mix(mix(texel(t,i), texel(t,i+ivec2(1,0)), f.x), mix(texel(t,i+ivec2(0,1)), texel(t,i+ivec2(1,1)), f.x), f.y);
}
vec4 bsp(float t){ float a = 1.-t, t2 = t*t, t3 = t2*t; return vec4(a*a*a, 3.*t3-6.*t2+4., -3.*t3+3.*t2+3.*t+1., t3) / 6.; }
float hCub(highp sampler2D t, vec3 w, vec2 p){
  vec2 u = (p - w.xy) / w.z * vec2(textureSize(t, 0)) - .5, f = floor(u); ivec2 i = ivec2(f) - 1; f = u - f;
  vec4 a = bsp(f.x), b = bsp(f.y); float s = 0.;
  for (int y = 0; y < 4; y++) s += b[y] * dot(a, vec4(texel(t,i+ivec2(0,y)), texel(t,i+ivec2(1,y)), texel(t,i+ivec2(2,y)), texel(t,i+ivec2(3,y))));
  return s;
}
// cheap early test for scattered things: out of view sideways or behind (slack in metres)
bool unseen(vec2 p, float slack){
#ifdef SHADOW
  return false;
#else
  vec4 c = uPV * vec4(p.x - uCam.x, 0., p.y - uCam.z, 1.); slack += 900.*abs(uPV[1][3])*step(20., slack); return abs(c.x) > max(c.w, 0.)*1.05 + slack;
#endif
}
float inside(vec3 w, vec2 p, float b){ vec2 q = p - w.xy, e = min(q, w.z - q); return clamp(min(e.x, e.y) / b, 0., 1.); }
float micro(vec2 p){
  vec2 u = p / 90. * 256. - .5, f = floor(u); ivec2 i = ivec2(f); f = u - f; const ivec2 m = ivec2(255);
  float a = texelFetch(uNz, i & m, 0).r, b = texelFetch(uNz, (i+ivec2(1,0)) & m, 0).r, c = texelFetch(uNz, (i+ivec2(0,1)) & m, 0).r, d = texelFetch(uNz, (i+ivec2(1,1)) & m, 0).r;
  return (mix(mix(a,b,f.x), mix(c,d,f.x), f.y) - .5) * 1.1;
}
float ground(vec2 p){
  float e0 = inside(uW0, p, 500.), e1 = inside(uW1, p, 2500.), h = 0.;
  if (e0 < 1.) { if (e1 > 0.) h = hCub(uH1, uW1, p); if (e1 < 1.) h = mix(hLin(uH2, uW2, p), h, e1); }
  if (e0 > 0.) h = mix(h, hCub(uH0, uW0, p), e0);
  return h - dot(p, p) * 6.7e-8;                  // earth curvature, less refraction
}
float groundNear(vec2 p){ float h = hCub(uH0, uW0, p); return h + micro(p) * smoothstep(uLake + .2, uLake + 4., h) - dot(p,p) * 6.7e-8; }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hash3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
`;

export const LIGHT = /* glsl */`
uniform sampler2D uS0, uS1; uniform highp sampler2D uSMt; uniform float uSMon;
vec2 skyUV(vec3 d){ float e = asin(clamp(d.y, -1., 1.)) / (PI*.5); return vec2(atan(d.z, d.x) / (2.*PI) + .5, .5 + .5 * sign(e) * sqrt(abs(e))); }
vec3 sky(vec3 d){ return textureLod(uSky, skyUV(d), 0.).rgb; }
float cloudCover(vec2 p){
  vec2 w = vec2(uT * .9 * uWind, uT * .35 * uWind);
  float a = textureLod(uNz, (p + w) / 23000., 0.).r * .62 + textureLod(uNz, (p + w * 1.3) / 7100. + .37, 0.).a * .38;
  return smoothstep(1. - uCl.z, 1.18 - uCl.z * .55, a + .02);
}
float cloudShadow(vec3 P){
  float t = max(0., (uCl.x + (uCl.y - uCl.x) * .25 - P.y) / max(uSun.y, .12));
  return 1. - cloudCover(P.xz + uSun.xz * t) * .82 * step(P.y, uCl.y) * smoothstep(0., .02, uCl.w) * (1. - uOver);
}
float shadeAt(vec3 P){                             // terrain self-shadow, baked per sun position
  float e0 = inside(uW0, P.xz, 400.), e1 = inside(uW1, P.xz, 1500.);
  float s = mix(1., textureLod(uS1, (P.xz - uW1.xy) / uW1.z, 0.).r, e1);
  return mix(s, textureLod(uS0, (P.xz - uW0.xy) / uW0.z, 0.).r, e0);
}
float shadowMap(vec3 P, float nl){
  if (uSMon < .5) return 1.;
  vec3 q = (uSM * vec4(P - uSMc, 1.)).xyz * .5 + .5; vec2 e = min(q.xy, 1. - q.xy); float k = smoothstep(0., .08, min(e.x, e.y));
  if (k <= 0. || q.z > 1.) return 1.;
  float s = 0., b = .0009 + .0012 * (1. - nl); vec2 sz = vec2(textureSize(uSMt, 0)), u = q.xy * sz - .5, f = fract(u); ivec2 i = ivec2(floor(u));
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec2 g = clamp(1.5 - abs(vec2(x, y) - f) , 0., 1.); s += g.x * g.y * step(q.z - b, texelFetch(uSMt, i + ivec2(x, y), 0).r); }
  return mix(1., s / 9., k);
}
vec3 ambient(vec3 n){ vec3 a = n.y > 0. ? mix(uAmbH, uAmbT, n.y) : mix(uAmbH, uAmbG, -n.y); return mix(a, vec3(dot(a, vec3(.25,.6,.15))), .42) + uSunC * uSun.y * .035; }   // light bounced off surroundings
vec3 aerial(vec3 c, vec3 P){
  vec3 v = P - uCam; float d = length(v); v /= d;
  float dy = P.y - uCam.y, y0 = max(uCam.y, 0.);
  float kr = dy / 8500., km = dy / 1300.;
  float or_ = exp(-y0/8500.) * (abs(kr) < 1e-3 ? 1. : (1.-exp(-kr))/kr) * d, om = exp(-y0/1300.) * (abs(km) < 1e-3 ? 1. : (1.-exp(-km))/km) * d;
  vec3 T = exp(-(vec3(5.8,13.5,33.1)*1e-6*or_ + uHaze*om + uFog*d));
  vec3 s = sky(normalize(vec3(v.x, max(v.y, .015), v.z)));
  return c * T + s * (1. - T);
}
`;

// textures of the place: masks + surface detail
export const SURF = /* glsl */`
// arrays, because Direct3D allows only 16 textures per shader: uMa/uMb = near, mid masks
uniform sampler2DArray uMa, uMb; uniform sampler2D uP0, uM2, uN0, uN1, uN2;
struct Mask { float forest, rock, water, ice, road, trail, built, ao, field, paved; };
Mask masks(vec2 p, float e0, float e1){
  vec2 u0 = (p - uW0.xy) / uW0.z, u1 = (p - uW1.xy) / uW1.z, u2 = (p - uW2.xy) / uW2.z;
  vec4 a0 = texture(uMa,vec3(u0,0.)), a1 = texture(uMa,vec3(u1,1.)); vec4 b0 = texture(uMb,vec3(u0,0.)), b1 = texture(uMb,vec3(u1,1.)); vec2 f = texture(uM2, u2).rg;
  float tr = texture(uP0, u0).r; Mask m;
  float z = 1. - e1;
  m.forest = mix(a1.r * e1, a0.r, e0); m.rock = mix(a1.g * e1, a0.g, e0); m.water = mix(mix(f.r, a1.b, e1), a0.b, e0);
  m.ice = a1.a * e1 * (1. - e0); m.road = mix(1., a0.a, step(.5, e0)) * 25.5; m.trail = mix(1., tr, step(.5, e0)) * 12.75;
  m.built = mix(b1.r * e1, b0.r, e0); m.ao = mix(mix(f.g, b1.g, e1), b0.g, e0); vec2 fj = (texture(uNz, p/23.).ra - .5) * 7.; m.field = e0 > .5 ? textureLod(uMb, vec3((floor((u0 + fj/uW0.z)*2048.)+.5)/2048., 0.), 0.).b : textureLod(uMb, vec3((floor((u1 + fj*4./uW1.z)*2048.)+.5)/2048., 1.), 0.).b * step(.5, e1); m.paved = b0.a * e0; return m;
}
// real photographs in five nested windows (uPw: x0, z0, size, loaded); alpha tells where there is one
uniform sampler2DArray uPh; uniform vec4 uPw[5]; uniform vec3 uPg; uniform float uWild;
vec4 photo(vec2 p, vec2 gx, vec2 gy){
  vec4 s = vec4(0.);
  for (int i = 0; i < 5; i++) { vec4 w = uPw[i]; if (w.w < .5) continue; vec2 q = (p - w.xy) / w.z, e = min(q, 1. - q); float k = smoothstep(0., .05, min(e.x, e.y)) * (1. - s.a); if (k <= 0.) continue;
    vec4 t = textureGrad(uPh, vec3(q, float(i)), gx / w.z, gy / w.z); k *= t.a; s += vec4(t.rgb, 1.) * k; if (s.a > .995) break; }
  if (s.a < .001) return vec4(0.); vec3 c = s.rgb / s.a;
  if (uPg.x > 1.) { float l = dot(c, vec3(.3,.6,.1)); s.a *= mix(.25, 1., smoothstep(.006, .045, l)) * (1. - .88*smoothstep(.34, .62, l)); c = mix(vec3(l), c, .72); }   // satellite pictures lose snow and deep shade
  return vec4(c * mix(uPg, vec3(.95), smoothstep(.45, .85, dot(c, vec3(.3,.6,.1)))), s.a);
}
vec3 grassPlain(vec2 p, float h){
  float a = texture(uNz, p / 900.).r, b = texture(uNz, p / 97.).a, c = texture(uNz, p / 19.).g;
  vec3 low = mix(vec3(.066,.122,.020), vec3(.098,.152,.028), a), high = mix(vec3(.084,.122,.028), vec3(.136,.146,.046), b);
  vec3 g = mix(low, high, smoothstep(1150., 2050., alp(h) + (a - .5) * 500.)) * uTint * (.84 + .54 * c); return mix(vec3(dot(g, vec3(.3,.6,.1))), g, .80);
}
vec3 grassTint(vec2 p, float h){                    // shared by terrain and grass blades so they blend
  vec4 q = photo(p, vec2(5.,0.), vec2(0.,5.)); return mix(grassPlain(p, h), q.rgb, q.a*.5);
}
float snowAt(vec3 P, vec3 n){
  float a = texture(uNz, P.xz / 700.).r, b = texture(uNz, P.xz / 41.).g;
  float line = mix(2950., 420., uSnow) + (a - .5) * 700. + (1. - n.y) * 500.;
  return smoothstep(-90., 200., alp(P.y) - line) * smoothstep(.42, .68, n.y + (b - .5) * .3);
}
`;

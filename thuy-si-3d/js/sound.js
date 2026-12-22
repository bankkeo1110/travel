// wind, rain, engine, footsteps, birds and cowbells, all synthesised
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(), out = this.out = c.createGain(); out.gain.value = this.on ? .8 : 0; out.connect(c.destination);
    const b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * .97 + w * .03; d[i] = w * .35 + l * 3; } this.noise = b;
    const band = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const k = c.createBiquadFilter(); k.type = type; k.frequency.value = f; k.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(k).connect(g).connect(out); s.start(0, Math.random() * 3); return { g: g.gain, f: k.frequency }; };
    this.wind = band('bandpass', 380, .6); this.rain = band('highpass', 2600, .3); this.tyre = band('bandpass', 900, .7);
    const g = c.createGain(), lp = c.createBiquadFilter(); g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 420; this.osc = [1, 2.01, 3.02].map((m, i) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 42 * m; const a = c.createGain(); a.gain.value = [.5, .3, .12][i]; o.connect(a).connect(lp); o.start(); return [o, m]; }); lp.connect(g).connect(out); this.eng = g.gain; this.t = 0; this.st = 0;
  }
  toggle() { this.on = !this.on; if (this.c) this.out.gain.setTargetAtTime(this.on ? .8 : 0, this.c.currentTime, .1); return this.on; }
  ping(f, g, len, type = 'sine', slide = 1, pan = 0) { const c = this.c, o = c.createOscillator(), a = c.createGain(), p = c.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, c.currentTime); o.frequency.exponentialRampToValueAtTime(f * slide, c.currentTime + len); a.gain.setValueAtTime(0, c.currentTime); a.gain.linearRampToValueAtTime(g, c.currentTime + .008); a.gain.exponentialRampToValueAtTime(1e-4, c.currentTime + len); p.pan.value = pan; o.connect(a).connect(p).connect(this.out); o.start(); o.stop(c.currentTime + len + .05); }
  update(s, mode, w, agl, day, dt) {
    if (!this.c || !this.on) return; const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .25), fly = mode === 'fly'; const gust = .7 + .3 * Math.sin(t * .37) * Math.sin(t * .23 + 1);
    set(this.wind.g, (.05 + .05 * w.wind + (fly ? .10 : s.v * .010)) * gust); set(this.wind.f, 260 + 160 * gust * w.wind + s.v * (fly ? 5 : 28)); set(this.rain.g, w.fall * (1 - w.flake) * .085); set(this.tyre.g, mode === 'ride' ? Math.min(.13, s.v * .012) : 0); set(this.eng, fly ? .16 : 0); if (fly) for (const [o, m] of this.osc) o.frequency.setTargetAtTime((30 + s.v * .42) * m, t, .3);
    if (mode === 'walk' && s.step !== this.st && s.v > .4) { this.st = s.step; const n = this.c.createBufferSource(), f = this.c.createBiquadFilter(), a = this.c.createGain(); n.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = w.snow > .6 ? 620 : 1500 + Math.random() * 500; a.gain.setValueAtTime(.11, t); a.gain.exponentialRampToValueAtTime(1e-3, t + (w.snow > .6 ? .2 : .11)); n.connect(f).connect(a).connect(this.out); n.start(t, Math.random() * 3, .25); }
    if ((this.t -= dt) < 0) { this.t = .5 + Math.random() * 2.2; if (fly || w.fall > .3 || day < .2) return; const p = Math.random() * 1.6 - .8;
      if (w.snow < .4 && Math.random() < .55 && s.pos.y > 1000) { const f = 520 + Math.random() * 380; for (const [m, g] of [[1, .016], [1.51, .009], [2.63, .005]]) this.ping(f * m, g, .9, 'triangle', 1, p); }
      else if (s.pos.y < 2100) { const f = 3100 + Math.random() * 1700; for (let i = 0; i < 2 + Math.random() * 4; i++) setTimeout(() => this.ping(f * (1 + Math.random() * .1), .008, .09, 'sine', .8 + Math.random() * .5, p), i * 115); } }
  }
}

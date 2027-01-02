/** Everything you hear is synthesised, so there are no audio files to load. */
export class Audio {
  private ctx?: AudioContext;
  private out!: GainNode;
  private music!: GainNode;
  private mix!: DynamicsCompressorNode; private speaker!: GainNode; private filming = false;
  private noise!: AudioBuffer;
  private wind!: { g: GainNode; f: BiquadFilterNode };
  private carve!: GainNode;
  private next = 0;
  private stepN = 0;
  private tension = 0;
  private playing = false;
  muted = false;

  /** Must be called from a tap. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    const comp = c.createDynamicsCompressor();
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.7;
    this.mix = comp; this.speaker = c.createGain();
    this.out.connect(comp).connect(this.speaker).connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = 0.34; this.music.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type: BiquadFilterType, freq: number, q: number) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
      s.connect(f).connect(g).connect(this.out); s.start();
      return { f, g };
    };
    this.wind = loop('bandpass', 400, 0.7);
    this.carve = loop('highpass', 2600, 0.5).g;
    setInterval(() => this.schedule(), 60);
  }

  setMuted(m: boolean) { this.muted = m; this.level(); }
  /** A clip has sound even if the player has switched it off, and is played back to them softly. */
  private level() {
    if (!this.ctx) return;
    this.out.gain.setTargetAtTime(this.muted && !this.filming ? 0 : 0.7, this.ctx.currentTime, 0.02); this.speaker.gain.setTargetAtTime(!this.filming ? 1 : this.muted ? 0 : 0.35, this.ctx.currentTime, 0.02);
  }
  /** The game's sound as a track for a recording. */
  tap() {
    if (!this.ctx) return null;
    const d = this.ctx.createMediaStreamDestination(); this.mix.connect(d); this.filming = true; this.level();
    return { stream: d.stream, stop: () => { this.mix.disconnect(d); this.filming = false; this.level(); } };
  }
  setMusic(on: boolean) { this.playing = on; if (this.ctx) this.next = this.ctx.currentTime + 0.05; this.stepN = 0; }

  ride(speed: number, carve: number, tension: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.g.gain.setTargetAtTime(Math.min(0.24, speed * 0.008), t, 0.2);
    this.wind.f.frequency.setTargetAtTime(280 + speed * 26, t, 0.2);
    this.carve.gain.setTargetAtTime(Math.min(0.13, carve * 0.13), t, 0.06);
    this.tension = tension;
  }

  private tone(type: OscillatorType, f0: number, f1: number, len: number, vol: number, at = 0, dest?: AudioNode) {
    const c = this.ctx; if (!c) return;
    const t = Math.max(c.currentTime, at || c.currentTime);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(dest ?? this.out); o.start(t); o.stop(t + len + 0.02);
  }

  private hiss(freq: number, len: number, vol: number, at = 0, dest?: AudioNode, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx; if (!c) return;
    const t = Math.max(c.currentTime, at || c.currentTime);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(dest ?? this.out); s.start(t, Math.random()); s.stop(t + len);
  }

  cheese(n: number) { const f = 660 * 2 ** ([0, 2, 4, 6, 7, 9, 11, 12][n % 8] / 12); this.tone('triangle', f, f, 0.16, 0.22); this.tone('sine', f * 2, f * 2, 0.25, 0.09); }
  jump() { this.tone('sine', 220, 520, 0.22, 0.2); this.hiss(1500, 0.2, 0.18); }
  land() { this.tone('sine', 120, 45, 0.18, 0.4); this.hiss(900, 0.25, 0.3); }
  crash() { this.tone('square', 150, 40, 0.3, 0.25); this.hiss(500, 0.55, 0.6); }
  /** The Yeti goes through a tree, or through ice. */
  smash(vol: number, ice: boolean) { this.tone('square', ice ? 260 : 130, 38, 0.22, 0.28 * vol); this.hiss(ice ? 3800 : 900, 0.3, 0.6 * vol); this.hiss(ice ? 5200 : 2100, 0.1, 0.5 * vol); this.hiss(400, 0.6, 0.35 * vol, (this.ctx?.currentTime ?? 0) + 0.08); }
  near() { this.hiss(2200, 0.22, 0.25); }
  trick() { [0, 4, 7, 12].forEach((s, i) => this.tone('triangle', 520 * 2 ** (s / 12), 520 * 2 ** (s / 12), 0.2, 0.18, (this.ctx?.currentTime ?? 0) + i * 0.06)); }
  throwIt() { this.hiss(1200, 0.18, 0.25); this.tone('sine', 700, 260, 0.3, 0.15); }
  tick(last = false) { this.tone('square', last ? 880 : 440, last ? 880 : 440, last ? 0.4 : 0.12, 0.12); }
  select() { this.tone('triangle', 520, 780, 0.16, 0.14, 0, this.ctx && !this.muted ? this.speaker : undefined); }
  sheep() { for (let i = 0; i < 6; i++) this.tone('sawtooth', 430 - i * 8, 390 - i * 8, 0.07, 0.1, (this.ctx?.currentTime ?? 0) + i * 0.065); }
  beep(f: number, at = 0) { this.tone('square', f, f, 0.1, 0.09, (this.ctx?.currentTime ?? 0) + at); }
  kick() { this.tone('sine', 170, 55, 0.14, 0.5); this.hiss(1400, 0.07, 0.35); }
  slap() { this.tone('sine', 230, 90, 0.1, 0.4); this.hiss(1900, 0.09, 0.55); }
  net() { this.hiss(3200, 0.35, 0.3); this.tone('triangle', 330, 150, 0.6, 0.18); }
  /** A pea whistle: a trembling high note. */
  referee() { for (let i = 0; i < 9; i++) this.tone('square', 2150 + (i % 2) * 170, 2150 + (i % 2) * 170, 0.045, 0.045, (this.ctx?.currentTime ?? 0) + i * 0.034); }
  whistle() { this.tone('sine', 1100, 130, 1.4, 0.2); }
  crowd(k: number) { for (let i = 0; i < 5; i++) this.hiss(700 + i * 260, 1.4 + k, 0.1 + 0.16 * k, (this.ctx?.currentTime ?? 0) + i * 0.09); this.tone('triangle', 520, 780, 0.5, 0.06 * k); }
  /** The whole stand draws breath: "ooouuu". */
  gasp() {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 2.2;
    f.frequency.setValueAtTime(950, t); f.frequency.exponentialRampToValueAtTime(330, t + 1.5); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.14); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9); f.connect(g).connect(this.out);
    for (let i = 0; i < 9; i++) { const o = c.createOscillator(), b = 150 + i * 31 + Math.random() * 20; o.type = 'sawtooth'; o.frequency.setValueAtTime(b * 1.25, t); o.frequency.exponentialRampToValueAtTime(b * 0.72, t + 1.6); const v = c.createGain(); v.gain.value = 0.1; o.connect(v).connect(f); o.start(t + Math.random() * 0.12); o.stop(t + 1.95); }
    this.hiss(650, 1.3, 0.16);
  }
  /** Cowbells from the stand. */
  bells(k: number) { const c = this.ctx?.currentTime ?? 0; for (let i = 0; i < 6 + 10 * k; i++) { const f = [620, 740, 560][i % 3] * (1 + Math.random() * 0.02); this.tone('square', f, f * 0.98, 0.16, 0.022 * (0.5 + k), c + i * 0.11 + Math.random() * 0.05); this.tone('triangle', f * 2.7, f * 2.6, 0.09, 0.03, c + i * 0.11); } }
  /** A heavy foot in the snow. */
  stomp(vol: number) { if (vol < 0.02) return; this.tone('sine', 85, 34, 0.2, 0.55 * vol); this.hiss(420, 0.14, 0.4 * vol); }
  /** Drawing back for a blow: a rising growl, higher for one over the top. */
  growl(high: boolean) { const f = high ? 120 : 75; this.tone('sawtooth', f, f * 2.1, 0.7, 0.2); this.tone('square', f * 1.01, f * 2, 0.7, 0.08); this.hiss(500, 0.6, 0.16); }
  /** The Yeti says something, in Yeti. */
  mumble(soft: boolean) { const n = soft ? 7 : 4, c = this.ctx?.currentTime ?? 0; for (let i = 0; i < n; i++) { const f = (soft ? 130 : 105) * (1 + 0.35 * Math.sin(i * 2.3)); this.tone('sawtooth', f, f * 0.85, 0.12, 0.13, c + i * 0.15); this.tone('triangle', f * 3, f * 2.2, 0.1, 0.07, c + i * 0.15); } }
  whoosh() { this.hiss(700, 0.3, 0.6); this.hiss(1600, 0.2, 0.3); }
  roar() {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(850, t + 0.35); f.frequency.linearRampToValueAtTime(260, t + 1.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.9, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    f.connect(g).connect(this.out);
    for (const [base, det] of [[78, 0], [82, 9], [117, -7]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = det;
      o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * 1.5, t + 0.3); o.frequency.linearRampToValueAtTime(base * 0.7, t + 1.3);
      o.connect(f); o.start(t); o.stop(t + 1.35);
    }
    this.hiss(600, 1.0, 0.35);
  }

  /** Highland-flavoured (Lydian) loop that gets busier as the Yeti closes in. */
  private schedule() {
    const c = this.ctx;
    if (!c || !this.playing || c.state !== 'running') return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    const step = 60 / 132 / 4;
    const scale = [0, 2, 4, 6, 7, 9, 11, 12, 14];
    const tune = [0, -1, 2, 3, 4, -1, 3, 2, 4, -1, 5, 4, 3, -1, 2, -1, 0, -1, 2, 3, 4, -1, 7, 6, 5, 4, 3, 2, 0, -1, -1, -1];
    while (this.next < c.currentTime + 0.2) {
      const i = this.stepN % 64, t = this.next, bar = i >> 4;
      if (i % 4 === 0) this.tone('sine', 130, 42, 0.16, 0.7, t, this.music);
      if (i % 8 === 4) this.hiss(1800, 0.13, 0.45, t, this.music);
      if (i % 2 === 0 || this.tension > 0.5) this.hiss(7000, 0.04, i % 4 === 2 ? 0.26 : 0.12, t, this.music, 'highpass');
      const root = 55 * 2 ** ([0, 0, 2, 7][bar] / 12);
      if (i % 4 === 2 || i % 16 === 0) this.tone('sawtooth', root, root, 0.17, 0.32, t, this.music);
      const n = tune[i % 32];
      if (n >= 0) { const f = 440 * 2 ** (scale[n] / 12); this.tone('triangle', f, f, 0.2, 0.26, t, this.music); this.tone('sawtooth', f * 1.004, f * 1.004, 0.13, 0.06, t, this.music); }
      if (this.tension > 0.35 && i % 4 === 0) this.tone('square', root * 4, root * 4.2, 0.1, 0.12 * this.tension, t, this.music);
      this.next += step; this.stepN++;
    }
  }
}

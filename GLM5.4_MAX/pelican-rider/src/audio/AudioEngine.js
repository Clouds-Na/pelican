/**
 * AudioEngine.js —— 音频
 *
 * 全部声音都用 WebAudio 实时合成，没有任何外部资源：
 *   - 环境：海浪（棕色噪声 + 慢速 LFO）、风（带通噪声，随车速变响）、夜里的虫鸣
 *   - 车：滑行时飞轮的嗒嗒声（频率随轮速）、链条的嗡嗡声
 *   - 鹈鹕：嘎叫、吹口哨（五声音阶）、吞咽、打哈欠、啄羽
 *   - 事件：车铃（双层泛音）、水花、颠簸、咬鱼、接鱼
 *
 * 浏览器要求用户交互后才能出声，所以第一次点击 / 按键时调用 unlock()。
 */

import { clamp, lerp } from '../core/math.js';

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16];

export class AudioEngine {
  constructor(events) {
    this.events = events;
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.nodes = {};
    this.tickTimer = 0;
    this.cricketTimer = 0;
    this.noiseBuffer = null;
    this.brownBuffer = null;
    this.volume = 0.7;
    this.lastSquawk = 0;
    this.unlocked = false;
  }

  // ---------------------------------------------------------------------------
  // 初始化
  // ---------------------------------------------------------------------------

  async unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      await this.ctx.resume();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.unlocked = true;
    this.enabled = true;

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.noiseBuffer = this.makeNoise(2, false);
    this.brownBuffer = this.makeNoise(4, true);
    this.buildAmbience();
  }

  makeNoise(seconds, brown) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.5;
      } else {
        d[i] = white;
      }
    }
    return buf;
  }

  buildAmbience() {
    const ctx = this.ctx;
    const n = this.nodes;

    // 海浪
    const ocean = ctx.createBufferSource();
    ocean.buffer = this.brownBuffer;
    ocean.loop = true;
    const oceanLp = ctx.createBiquadFilter();
    oceanLp.type = 'lowpass';
    oceanLp.frequency.value = 420;
    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.12;
    lfo.connect(lfoGain);
    lfoGain.connect(oceanGain.gain);
    ocean.connect(oceanLp);
    oceanLp.connect(oceanGain);
    oceanGain.connect(this.master);
    ocean.start();
    lfo.start();
    oceanGain.gain.setTargetAtTime(0.16, ctx.currentTime, 2);
    n.ocean = oceanGain;
    n.oceanLp = oceanLp;

    // 风
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windBp = ctx.createBiquadFilter();
    windBp.type = 'bandpass';
    windBp.frequency.value = 700;
    windBp.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windBp);
    windBp.connect(windGain);
    windGain.connect(this.master);
    wind.start();
    n.wind = windGain;
    n.windBp = windBp;

    // 链条 / 传动
    const chain = ctx.createBufferSource();
    chain.buffer = this.noiseBuffer;
    chain.loop = true;
    const chainBp = ctx.createBiquadFilter();
    chainBp.type = 'bandpass';
    chainBp.frequency.value = 2400;
    chainBp.Q.value = 2.5;
    const chainGain = ctx.createGain();
    chainGain.gain.value = 0;
    chain.connect(chainBp);
    chainBp.connect(chainGain);
    chainGain.connect(this.master);
    chain.start();
    n.chain = chainGain;

    // 虫鸣
    const cricket = ctx.createOscillator();
    cricket.type = 'sine';
    cricket.frequency.value = 4300;
    const cricketAm = ctx.createGain();
    cricketAm.gain.value = 0;
    const cricketPulse = ctx.createOscillator();
    cricketPulse.frequency.value = 28;
    const cricketPulseGain = ctx.createGain();
    cricketPulseGain.gain.value = 0.5;
    cricketPulse.connect(cricketPulseGain);
    cricketPulseGain.connect(cricketAm.gain);
    const cricketGain = ctx.createGain();
    cricketGain.gain.value = 0;
    cricket.connect(cricketAm);
    cricketAm.connect(cricketGain);
    cricketGain.connect(this.master);
    cricket.start();
    cricketPulse.start();
    n.cricket = cricketGain;
  }

  // ---------------------------------------------------------------------------
  // 每帧
  // ---------------------------------------------------------------------------

  update(dt, scene) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = this.nodes;
    const bike = scene.bike;
    const tod = scene.world.tod;

    // 风随车速
    const speed = bike.speed;
    const wind = clamp((speed * speed) / 90, 0, 0.5) + clamp(Math.abs(scene.world.weather.windX) / 12, 0, 0.15);
    n.wind.gain.setTargetAtTime(wind, t, 0.2);
    n.windBp.frequency.setTargetAtTime(500 + speed * 90, t, 0.2);
    // 海浪随时间：傍晚更响一点
    n.ocean.gain.setTargetAtTime(0.14 + Math.sin(scene.time * 0.09) * 0.05, t, 0.5);
    // 链条
    const chainGain = bike.coasting ? 0 : clamp(bike.crankOmega / 14, 0, 1) * 0.025;
    n.chain.gain.setTargetAtTime(chainGain, t, 0.1);
    // 虫鸣
    n.cricket.gain.setTargetAtTime(tod.night * 0.012, t, 1.5);

    // 飞轮的嗒嗒声
    if (bike.coasting && speed > 0.6) {
      const rate = bike.wheelOmega * 16;
      this.tickTimer -= dt;
      if (this.tickTimer <= 0) {
        this.tickTimer = 1 / rate;
        this.click(0.06, 3800, 0.004);
      }
    } else {
      this.tickTimer = 0;
    }
    // 虫鸣的节奏
    this.cricketTimer -= dt;
    if (this.cricketTimer <= 0 && tod.night > 0.3) {
      this.cricketTimer = 0.55 + Math.random() * 0.4;
      this.chirpCricket();
    }
    // 轮胎压过路面的细微噪声在加速时更明显
    if (bike.accel > 1.2 && Math.random() < dt * 6) this.click(0.05, 900, 0.01);
  }

  // ---------------------------------------------------------------------------
  // 合成原语
  // ---------------------------------------------------------------------------

  /** 一段噪声 */
  noise(duration, { type = 'bandpass', freq = 1000, freqEnd = null, q = 1, gain = 0.3, attack = 0.005, delay = 0 } = {}) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd != null) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  /** 一个带滑音的振荡器 */
  tone(freq, duration, { type = 'sine', gain = 0.2, slideTo = null, attack = 0.005, delay = 0, vibrato = null, filter = null } = {}) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    let node = osc;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type || 'bandpass';
      f.frequency.setValueAtTime(filter.freq || 1000, t);
      if (filter.freqEnd) f.frequency.exponentialRampToValueAtTime(filter.freqEnd, t + duration);
      f.Q.value = filter.q ?? 1;
      osc.connect(f);
      node = f;
    }
    if (vibrato) {
      const v = ctx.createOscillator();
      v.frequency.value = vibrato.rate;
      const vg = ctx.createGain();
      vg.gain.value = vibrato.depth;
      v.connect(vg);
      vg.connect(osc.frequency);
      v.start(t);
      v.stop(t + duration + 0.05);
    }
    node.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  click(duration, freq, gain, delay = 0) {
    this.noise(duration, { type: 'highpass', freq, q: 0.7, gain, attack: 0.001, delay });
  }

  // ---------------------------------------------------------------------------
  // 具体的声音
  // ---------------------------------------------------------------------------

  bell() {
    if (!this.enabled) return;
    for (const d of [0, 0.14]) {
      this.tone(2350, 0.9, { gain: 0.18, delay: d });
      this.tone(3520, 0.6, { gain: 0.08, delay: d });
      this.tone(1180, 0.5, { gain: 0.06, delay: d });
      this.tone(5100, 0.25, { gain: 0.03, delay: d });
    }
  }

  squawk(kind = 'loud') {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastSquawk < 150) return;
    this.lastSquawk = now;
    if (kind === 'loud') {
      this.tone(240, 0.42, { type: 'sawtooth', gain: 0.22, slideTo: 160, filter: { freq: 900, freqEnd: 1500, q: 4 } });
      this.tone(120, 0.42, { type: 'square', gain: 0.08, slideTo: 90, filter: { type: 'lowpass', freq: 600 } });
      this.noise(0.3, { freq: 1800, freqEnd: 900, q: 3, gain: 0.12 });
      this.tone(480, 0.1, { type: 'sawtooth', gain: 0.08, delay: 0.02, slideTo: 700, filter: { freq: 1500, q: 3 } });
    } else {
      this.tone(520, 0.12, { type: 'sawtooth', gain: 0.14, slideTo: 380, filter: { freq: 1600, freqEnd: 1100, q: 4 } });
      this.noise(0.08, { freq: 2500, q: 2, gain: 0.06 });
    }
  }

  whistle(step = 0) {
    const f = 880 * Math.pow(2, PENTATONIC[clamp(Math.round(step), 0, PENTATONIC.length - 1)] / 12);
    this.tone(f, 0.38, { type: 'triangle', gain: 0.1, attack: 0.04, vibrato: { rate: 7, depth: 9 }, slideTo: f * 1.02 });
    this.tone(f * 2, 0.3, { type: 'sine', gain: 0.03, attack: 0.05 });
  }

  gulp() {
    this.tone(320, 0.2, { gain: 0.18, slideTo: 110 });
    this.tone(160, 0.25, { type: 'triangle', gain: 0.1, slideTo: 70, delay: 0.05 });
    this.noise(0.08, { type: 'lowpass', freq: 500, gain: 0.08 });
  }

  splash() {
    this.noise(0.5, { type: 'lowpass', freq: 3200, freqEnd: 400, gain: 0.35, attack: 0.01 });
    this.noise(0.25, { freq: 2400, q: 1.5, gain: 0.12, delay: 0.05 });
    for (let i = 0; i < 6; i++) this.click(0.03, 3000 + Math.random() * 2000, 0.03, 0.1 + Math.random() * 0.3);
  }

  bite() {
    this.click(0.03, 2500, 0.15);
    this.tone(180, 0.08, { gain: 0.12, slideTo: 120 });
  }

  catchFish() {
    this.tone(560, 0.16, { gain: 0.16, slideTo: 220 });
    this.noise(0.2, { type: 'lowpass', freq: 1800, freqEnd: 300, gain: 0.15 });
  }

  chirp() {
    this.tone(1900, 0.07, { gain: 0.08, slideTo: 2700 });
    this.tone(2100, 0.07, { gain: 0.08, slideTo: 2900, delay: 0.1 });
  }

  boing() {
    this.tone(380, 0.32, { type: 'triangle', gain: 0.14, slideTo: 240, vibrato: { rate: 22, depth: 60 } });
  }

  yawn() {
    this.tone(200, 1.1, { type: 'triangle', gain: 0.07, attack: 0.3, slideTo: 340, filter: { type: 'lowpass', freq: 900 } });
    this.tone(200, 1.2, { gain: 0.05, attack: 0.4, slideTo: 150, delay: 0.2 });
    this.noise(1.0, { type: 'lowpass', freq: 1200, gain: 0.03, attack: 0.3 });
  }

  peck() {
    this.tone(1300, 0.03, { gain: 0.1, slideTo: 900 });
    this.click(0.02, 2000, 0.08);
  }

  /** 抖毛：一连串轻柔的扑扑声 */
  ruffle() {
    for (let i = 0; i < 5; i++) {
      this.noise(0.07, { freq: 700 + Math.random() * 500, q: 1.2, gain: 0.06, attack: 0.01, delay: i * 0.075 });
    }
  }

  chew() {
    this.tone(170, 0.07, { gain: 0.1, slideTo: 120 });
    this.tone(160, 0.07, { gain: 0.08, slideTo: 110, delay: 0.14 });
  }

  thud(strength = 1) {
    this.tone(95, 0.28, { gain: 0.3 * strength, slideTo: 45 });
    this.noise(0.12, { type: 'lowpass', freq: 300, gain: 0.2 * strength });
    this.click(0.04, 1200, 0.08 * strength, 0.03);
  }

  sprint() {
    this.noise(0.9, { freq: 300, freqEnd: 1600, q: 1.2, gain: 0.12, attack: 0.2 });
  }

  gasp() {
    this.noise(0.25, { type: 'highpass', freq: 1500, gain: 0.08, attack: 0.05 });
  }

  chirpCricket() {
    const base = 4200 + Math.random() * 400;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.tone(base, 0.03, { gain: 0.012, delay: i * 0.06 });
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.1);
  }

  dispose() {
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {
        /* ignore */
      }
    }
    this.ctx = null;
    this.enabled = false;
    this.unlocked = false;
  }
}

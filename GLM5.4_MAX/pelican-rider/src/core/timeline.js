/**
 * timeline.js —— 时间轴
 *
 * 行为（比如「从车篮里叼一条鱼」）本质上是一串按时间排好的动作，
 * 用 Timeline 来描述比在 update 里手写 if (t > 0.3 && !didStep1) 清晰得多。
 */

import {
  clamp01,
  easeInOutSine,
  easeOutCubic,
  easeInCubic,
  easeOutBack,
  easeOutElastic,
  easeOutBounce,
  smootherstep,
} from './math.js';

export const Ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: easeInCubic,
  outCubic: easeOutCubic,
  inOutSine: easeInOutSine,
  outBack: easeOutBack,
  outElastic: easeOutElastic,
  outBounce: easeOutBounce,
  smoother: smootherstep,
  /** 先快后慢再停：适合「头部转向」 */
  settle: (t) => 1 - Math.pow(1 - clamp01(t), 4),
};

export class Timeline {
  constructor(duration = 1) {
    this.duration = duration;
    this.time = 0;
    this.steps = [];
    this.tracks = [];
    this.done = false;
    this.onComplete = null;
  }

  /** 在 t 时刻执行一次 fn */
  at(t, fn) {
    this.steps.push({ t, fn, fired: false });
    return this;
  }

  /** 在 [t0, t1] 区间内每帧调用 fn(k)，k 已经过缓动，范围 0~1 */
  during(t0, t1, fn, ease = Ease.linear) {
    this.tracks.push({ t0, t1, fn, ease, finished: false });
    return this;
  }

  /** 到达结尾时调用 */
  end(fn) {
    this.onComplete = fn;
    return this;
  }

  update(dt) {
    if (this.done) return true;
    this.time += dt;
    for (const s of this.steps) {
      if (!s.fired && this.time >= s.t) {
        s.fired = true;
        s.fn(this);
      }
    }
    for (const tr of this.tracks) {
      if (this.time >= tr.t0 && !tr.finished) {
        if (this.time > tr.t1) {
          tr.fn(tr.ease(1), tr);
          tr.finished = true;
        } else {
          tr.fn(tr.ease((this.time - tr.t0) / (tr.t1 - tr.t0)), tr);
        }
      }
    }
    if (this.time >= this.duration) {
      this.done = true;
      if (this.onComplete) this.onComplete(this);
    }
    return this.done;
  }

  /** 已过进度 0~1 */
  get progress() {
    return clamp01(this.time / this.duration);
  }

  reset() {
    this.time = 0;
    this.done = false;
    for (const s of this.steps) s.fired = false;
    for (const t of this.tracks) t.finished = false;
    return this;
  }
}

/**
 * 一个简单的「重复行为」调度器：比如每 2~5 秒眨一次眼。
 * next() 返回 true 表示这一帧触发了。
 */
export class Repeater {
  constructor(min, max, immediate = false) {
    this.min = min;
    this.max = max;
    this.timer = immediate ? 0 : min + Math.random() * (max - min);
  }

  update(dt) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = this.min + Math.random() * (this.max - this.min);
      return true;
    }
    return false;
  }

  /** 立刻触发一次（不打断当前计时） */
  poke() {
    this.timer = Math.min(this.timer, 0);
  }
}

/** 包络：attack / hold / release 三段式，用于表情强度、声音音量 */
export function envelope(t, attack, hold, release) {
  if (t < 0) return 0;
  if (t < attack) return t / attack;
  if (t < attack + hold) return 1;
  if (t < attack + hold + release) return 1 - (t - attack - hold) / release;
  return 0;
}

/** 淡入淡出的脉冲：在 duration 内从 0 → 1 → 0 */
export function pulse(t, duration, sharpness = 1) {
  if (t < 0 || t > duration) return 0;
  const k = t / duration;
  return Math.sin(k * Math.PI) ** sharpness;
}

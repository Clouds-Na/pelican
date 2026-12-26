/**
 * spring.js —— 让一切都「活」起来
 *
 * 这个文件是鹈鹕动感的来源。所有运动都不是直接赋值，而是经过弹簧：
 * 身体的起伏、脖子的甩动、喉囊的晃动、冠羽的滞后……全部在这里。
 */

import { Vec2, clamp, springStep, dampingFor } from './math.js';

// ---------------------------------------------------------------------------
// Spring —— 标量弹簧
// ---------------------------------------------------------------------------

export class Spring {
  constructor(value = 0, stiffness = 120, dampingRatio = 1) {
    this.v = value;
    this.vel = 0;
    this.target = value;
    this.stiffness = stiffness;
    this.dampingRatio = dampingRatio;
    this.min = -Infinity;
    this.max = Infinity;
  }

  update(dt) {
    springStep(this, this.target, this.stiffness, dampingFor(this.stiffness, this.dampingRatio), dt);
    this.v = clamp(this.v, this.min, this.max);
    return this.v;
  }

  /** 直接给一个冲量（颠簸、戳一下） */
  impulse(v) {
    this.vel += v;
    return this;
  }

  set(target) {
    this.target = target;
    return this;
  }

  /** 不经过过渡，直接跳到目标 */
  snap(value) {
    this.v = value;
    this.target = value;
    this.vel = 0;
    return this;
  }
}

// ---------------------------------------------------------------------------
// SpringVec2 —— 二维弹簧
// ---------------------------------------------------------------------------

export class SpringVec2 {
  constructor(x = 0, y = 0, stiffness = 120, dampingRatio = 1) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.tx = x;
    this.ty = y;
    this.stiffness = stiffness;
    this.dampingRatio = dampingRatio;
  }

  set(x, y) {
    this.tx = x;
    this.ty = y;
    return this;
  }

  snap(x, y) {
    this.x = this.tx = x;
    this.y = this.ty = y;
    this.vx = this.vy = 0;
    return this;
  }

  impulse(x, y) {
    this.vx += x;
    this.vy += y;
    return this;
  }

  update(dt) {
    const d = dampingFor(this.stiffness, this.dampingRatio);
    const ax = -this.stiffness * (this.x - this.tx) - d * this.vx;
    const ay = -this.stiffness * (this.y - this.ty) - d * this.vy;
    this.vx += ax * dt;
    this.vy += ay * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    return this;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }
}

// ---------------------------------------------------------------------------
// ChannelMixer —— 姿态通道混合器
//
// 行为系统只管「我希望 lean = 0.14」，至于多快到达、要不要回弹，
// 由这里按每个通道自己的刚度来处理。
// ---------------------------------------------------------------------------

export class ChannelMixer {
  constructor() {
    this.channels = new Map();
  }

  /**
   * @param name 通道名
   * @param initial 初始值
   * @param stiffness 刚度（越大越快到位）
   * @param dampingRatio 阻尼比（<1 回弹，=1 临界，>1 过阻尼）
   */
  define(name, initial = 0, stiffness = 60, dampingRatio = 1) {
    this.channels.set(name, new Spring(initial, stiffness, dampingRatio));
    return this;
  }

  set(name, value) {
    const c = this.channels.get(name);
    if (c) c.target = value;
    return this;
  }

  get(name) {
    const c = this.channels.get(name);
    return c ? c.v : 0;
  }

  target(name) {
    const c = this.channels.get(name);
    return c ? c.target : 0;
  }

  impulse(name, v) {
    const c = this.channels.get(name);
    if (c) c.impulse(v);
    return this;
  }

  snap(name, value) {
    const c = this.channels.get(name);
    if (c) c.snap(value);
    return this;
  }

  /** 把所有通道拉回默认值（行为退出时用） */
  relax(defaults, names = null) {
    const keys = names || Object.keys(defaults);
    for (const k of keys) {
      const c = this.channels.get(k);
      if (c) c.target = defaults[k];
    }
  }

  update(dt) {
    for (const c of this.channels.values()) c.update(dt);
  }
}

// ---------------------------------------------------------------------------
// SagChain —— 可下垂的「皮」
//
// 喉囊是挂在下颌上的一层皮。把它建模成一条链：每个点有一个下垂量 s_i，
// 受重力、邻居耦合（波动）和头部加速度（惯性）驱动。
// 头往上加速时皮往下坠，头往下一顿皮会荡起来 —— 这就是「果冻感」。
// ---------------------------------------------------------------------------

export class SagChain {
  /**
   * @param n 链上点的数量
   * @param stiffness 恢复到静止形态的速度
   * @param coupling 邻居之间的耦合强度（波速）
   */
  constructor(n = 7, stiffness = 90, coupling = 140) {
    this.n = n;
    this.s = new Float32Array(n);
    this.v = new Float32Array(n);
    this.rest = new Float32Array(n);
    this.min = new Float32Array(n);
    this.max = new Float32Array(n).fill(Infinity);
    this.stiffness = stiffness;
    this.coupling = coupling;
    this.damping = 6;
    this.inertial = 0; // 头部加速度在「下垂方向」上的分量
    this.gain = 0.02;
  }

  /** 设置静止形态：sagFn(t) 返回该点的静止下垂量 */
  setRest(sagFn, minFn = null, maxFn = null) {
    for (let i = 0; i < this.n; i++) {
      const t = this.n > 1 ? i / (this.n - 1) : 0;
      this.rest[i] = sagFn(t);
      if (minFn) this.min[i] = minFn(t);
      if (maxFn) this.max[i] = maxFn(t);
    }
  }

  reset() {
    this.s.set(this.rest);
    this.v.fill(0);
  }

  /** 给某一段一个冲量（戳喉囊） */
  kick(center = 0.5, strength = 1, width = 0.3) {
    for (let i = 0; i < this.n; i++) {
      const t = this.n > 1 ? i / (this.n - 1) : 0;
      const w = Math.exp(-((t - center) * (t - center)) / (width * width));
      this.v[i] += strength * w;
    }
  }

  update(dt) {
    const { n, s, v, rest } = this;
    const sub = Math.ceil(dt / (1 / 240));
    const h = dt / sub;
    for (let step = 0; step < sub; step++) {
      for (let i = 0; i < n; i++) {
        const l = s[Math.max(0, i - 1)];
        const r = s[Math.min(n - 1, i + 1)];
        const lap = l + r - 2 * s[i];
        const a =
          -this.stiffness * (s[i] - rest[i]) -
          this.damping * v[i] +
          this.coupling * lap +
          this.inertial * this.gain * this.stiffness;
        v[i] += a * h;
      }
      for (let i = 0; i < n; i++) {
        s[i] += v[i] * h;
        if (s[i] < this.min[i]) {
          s[i] = this.min[i];
          if (v[i] < 0) v[i] *= -0.3;
        }
        const mx = this.max[i];
        if (s[i] > mx) {
          s[i] = mx;
          if (v[i] > 0) v[i] *= -0.3;
        }
      }
    }
  }

  at(t) {
    const f = clamp(t, 0, 1) * (this.n - 1);
    const i = Math.floor(f);
    const k = f - i;
    if (i >= this.n - 1) return this.s[this.n - 1];
    return this.s[i] * (1 - k) + this.s[i + 1] * k;
  }
}

// ---------------------------------------------------------------------------
// LagChain —— 角度滞后链（冠羽、尾羽、鬃毛的「甩动」）
//
// 每一节的角度都追踪前一节的角度，但总是慢半拍：根节点一转，
// 末梢要过一会儿才跟上，于是产生 whip 式的跟随运动。
// 用角度而不是位置来建模，永远不会被拉断，也不需要距离约束。
// ---------------------------------------------------------------------------

export class LagChain {
  /**
   * @param segments 节数
   * @param length 每节长度（米）
   * @param stiffness 追踪刚度
   * @param dampingRatio 阻尼比，0.5 左右会有一点回弹
   */
  constructor(segments = 4, length = 0.05, stiffness = 90, dampingRatio = 0.55) {
    this.segments = segments;
    this.length = length;
    this.angles = new Float32Array(segments);
    this.vels = new Float32Array(segments);
    this.bend = new Float32Array(segments);
    this.stiffness = stiffness;
    this.dampingRatio = dampingRatio;
    this.rootAngle = 0;
  }

  /** 根部角度（由父级驱动） */
  setRoot(angle) {
    this.rootAngle = angle;
    return this;
  }

  /** 额外的弯曲目标：风、摇摆、抖动都从这里加进去 */
  setBend(i, angle) {
    this.bend[i] = angle;
    return this;
  }

  snapAll(angle) {
    this.angles.fill(angle);
    this.vels.fill(0);
    return this;
  }

  impulse(v) {
    for (let i = 0; i < this.segments; i++) this.vels[i] += v * (0.5 + i * 0.25);
    return this;
  }

  update(dt) {
    const d = dampingFor(this.stiffness, this.dampingRatio);
    let prev = this.rootAngle;
    for (let i = 0; i < this.segments; i++) {
      const target = prev + this.bend[i];
      const a = -this.stiffness * (this.angles[i] - target) - d * this.vels[i];
      this.vels[i] += a * dt;
      this.angles[i] += this.vels[i] * dt;
      prev = this.angles[i];
    }
  }

  /** 前向运动学：由根位置算出每一节的端点。out 是一个 Vec2 数组（会被复用） */
  computePoints(root, out) {
    let x = root.x;
    let y = root.y;
    out[0].set(x, y);
    for (let i = 0; i < this.segments; i++) {
      x += Math.cos(this.angles[i]) * this.length;
      y += Math.sin(this.angles[i]) * this.length;
      out[i + 1].set(x, y);
    }
    return out;
  }

  tipAngle() {
    return this.angles[this.segments - 1];
  }
}

// ---------------------------------------------------------------------------
// AccelerationTracker —— 追踪某个点的加速度（喂给 SagChain）
// ---------------------------------------------------------------------------

export class AccelerationTracker {
  constructor(smooth = 0.2) {
    this.px = 0;
    this.py = 0;
    this.vx = 0;
    this.vy = 0;
    this.ax = 0;
    this.ay = 0;
    this.smooth = smooth;
    this.initialized = false;
  }

  reset(x, y) {
    this.px = x;
    this.py = y;
    this.vx = this.vy = this.ax = this.ay = 0;
    this.initialized = true;
  }

  update(x, y, dt) {
    if (!this.initialized || dt <= 0) {
      this.reset(x, y);
      return;
    }
    const nvx = (x - this.px) / dt;
    const nvy = (y - this.py) / dt;
    const nax = (nvx - this.vx) / dt;
    const nay = (nvy - this.vy) / dt;
    const k = 1 - Math.exp(-this.smooth * 60 * dt);
    this.ax += (nax - this.ax) * k;
    this.ay += (nay - this.ay) * k;
    this.vx = nvx;
    this.vy = nvy;
    this.px = x;
    this.py = y;
  }
}

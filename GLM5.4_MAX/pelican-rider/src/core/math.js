/**
 * math.js —— 整个动画共用的数学工具
 *
 * 坐标约定：所有几何都以「米」为单位，x 向右、y 向下（与 Canvas 一致）。
 * 角度使用弧度，正值表示在屏幕上顺时针旋转。
 */

export const TAU = Math.PI * 2;
export const HALF_PI = Math.PI / 2;
export const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// 标量工具
// ---------------------------------------------------------------------------

export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
export const remap = (v, a, b, c, d) => c + (d - c) * clamp01(invLerp(a, b, v));
export const mod = (a, n) => ((a % n) + n) % n;
export const fract = (v) => v - Math.floor(v);
export const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const sq = (v) => v * v;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const avg = (a, b, t) => a + (b - a) * t;

export const smoothstep = (t) => {
  t = clamp01(t);
  return t * t * (3 - 2 * t);
};

export const smootherstep = (t) => {
  t = clamp01(t);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/** 带区间版本的 smoothstep：x 从 e0 到 e1 时返回 0 → 1（GLSL 语义） */
export const smoothstepEdge = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  return smoothstep((x - e0) / (e1 - e0));
};

export const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInCubic = (t) => Math.pow(clamp01(t), 3);
export const easeOutBack = (t, s = 1.70158) => {
  t = clamp01(t) - 1;
  return t * t * ((s + 1) * t + s) + 1;
};
export const easeOutElastic = (t) => {
  t = clamp01(t);
  if (t === 0 || t === 1) return t;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};
export const easeOutBounce = (t) => {
  t = clamp01(t);
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

/**
 * 帧率无关的指数阻尼：以 lambda（1/秒）的速率把 current 拉向 target。
 * 相比 lerp(current, target, 0.1) 这种写法，在任何帧率下手感都一致。
 */
export const damp = (current, target, lambda, dt) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt));

export const wrapAngle = (a) => mod(a + Math.PI, TAU) - Math.PI;

export const angleLerp = (a, b, t) => a + wrapAngle(b - a) * t;

export const angleDamp = (a, b, lambda, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-lambda * dt));

export const approach = (current, target, maxDelta) => {
  const d = target - current;
  if (Math.abs(d) <= maxDelta) return target;
  return current + Math.sign(d) * maxDelta;
};

// ---------------------------------------------------------------------------
// 角度与三角
// ---------------------------------------------------------------------------

export const polarX = (angle, len = 1) => Math.cos(angle) * len;
export const polarY = (angle, len = 1) => Math.sin(angle) * len;

export const angleOf = (dx, dy) => Math.atan2(dy, dx);

/** 一个不会爆的 atan2 包装，用于近似均匀的角度分布 */
export const angleDiff = (a, b) => wrapAngle(a - b);

// ---------------------------------------------------------------------------
// 随机 & 噪声
// ---------------------------------------------------------------------------

export const rand = (min = 0, max = 1) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;

/** 指数分布的随机间隔：平均值为 mean（用于「随机眨眼间隔」这类事件） */
export const randExp = (mean) => -Math.log(1 - Math.random()) * mean;

/**
 * 确定性哈希：整数 → [0, 1)。
 * 场景里所有「按位置固定不变」的东西（路灯在哪、椰子树多高）都靠它。
 */
export function hash1(n) {
  n = Math.floor(n) | 0;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

export function hash2(x, y) {
  return hash1(Math.imul(Math.floor(x) | 0, 73856093) ^ Math.imul(Math.floor(y) | 0, 19349663));
}

export function hash3(x, y, z) {
  return hash1(
    Math.imul(Math.floor(x) | 0, 73856093) ^
      Math.imul(Math.floor(y) | 0, 19349663) ^
      Math.imul(Math.floor(z) | 0, 83492791),
  );
}

/** 一维平滑值噪声，返回 [-1, 1] */
export function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const a = hash2(i, seed);
  const b = hash2(i + 1, seed);
  const u = f * f * (3 - 2 * f);
  return lerp(a, b, u) * 2 - 1;
}

/** 一维分形噪声：多个倍频叠加，返回约 [-1, 1] */
export function fbm1(x, seed = 0, octaves = 3) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise1(x * freq, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

/** 二维平滑值噪声，返回 [-1, 1] */
export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash3(ix, iy, seed);
  const b = hash3(ix + 1, iy, seed);
  const c = hash3(ix, iy + 1, seed);
  const d = hash3(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
}

// ---------------------------------------------------------------------------
// Vec2
// ---------------------------------------------------------------------------

export class Vec2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  set(x, y) {
    this.x = x;
    this.y = y;
    return this;
  }

  setPolar(angle, len = 1) {
    this.x = Math.cos(angle) * len;
    this.y = Math.sin(angle) * len;
    return this;
  }

  copy(v) {
    this.x = v.x;
    this.y = v.y;
    return this;
  }

  clone() {
    return new Vec2(this.x, this.y);
  }

  add(v) {
    this.x += v.x;
    this.y += v.y;
    return this;
  }

  sub(v) {
    this.x -= v.x;
    this.y -= v.y;
    return this;
  }

  scale(s) {
    this.x *= s;
    this.y *= s;
    return this;
  }

  addScaled(v, s) {
    this.x += v.x * s;
    this.y += v.y * s;
    return this;
  }

  lerp(v, t) {
    this.x += (v.x - this.x) * t;
    this.y += (v.y - this.y) * t;
    return this;
  }

  length() {
    return Math.hypot(this.x, this.y);
  }

  lengthSq() {
    return this.x * this.x + this.y * this.y;
  }

  normalize() {
    const l = this.length();
    if (l > 1e-9) {
      this.x /= l;
      this.y /= l;
    }
    return this;
  }

  setLength(l) {
    return this.normalize().scale(l);
  }

  /** 旋转 90°（屏幕上顺时针） */
  perp() {
    const x = this.x;
    this.x = -this.y;
    this.y = x;
    return this;
  }

  /** 屏幕上逆时针旋转 90° */
  perpCCW() {
    const x = this.x;
    this.x = this.y;
    this.y = -x;
    return this;
  }

  rotate(a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x = this.x;
    const y = this.y;
    this.x = x * c - y * s;
    this.y = x * s + y * c;
    return this;
  }

  rotateAround(p, a) {
    this.sub(p).rotate(a).add(p);
    return this;
  }

  dot(v) {
    return this.x * v.x + this.y * v.y;
  }

  cross(v) {
    return this.x * v.y - this.y * v.x;
  }

  dist(v) {
    return Math.hypot(this.x - v.x, this.y - v.y);
  }

  angle() {
    return Math.atan2(this.y, this.x);
  }

  toArray() {
    return [this.x, this.y];
  }

  static polar(angle, len = 1) {
    return new Vec2(Math.cos(angle) * len, Math.sin(angle) * len);
  }

  static fromArray(a) {
    return new Vec2(a[0], a[1]);
  }

  static add(a, b) {
    return new Vec2(a.x + b.x, a.y + b.y);
  }

  static sub(a, b) {
    return new Vec2(a.x - b.x, a.y - b.y);
  }

  static lerp(a, b, t) {
    return new Vec2(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
  }

  static dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}

// ---------------------------------------------------------------------------
// Transform —— 一个轻量的 2D 仿射变换（平移 / 旋转 / 缩放 / 枢轴）
// ---------------------------------------------------------------------------

export class Transform {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.rotation = 0;
    this.sx = 1;
    this.sy = 1;
    this.px = 0;
    this.py = 0;
    this._c = 1;
    this._s = 0;
  }

  /** 把 sin/cos 缓存下来，一帧内多次 apply 不必重复计算 */
  freeze() {
    this._c = Math.cos(this.rotation);
    this._s = Math.sin(this.rotation);
    return this;
  }

  /** 局部坐标 → 父级坐标 */
  apply(x, y, out = new Vec2()) {
    let dx = (x - this.px) * this.sx;
    let dy = (y - this.py) * this.sy;
    if (this.rotation !== 0) {
      const rx = dx * this._c - dy * this._s;
      const ry = dx * this._s + dy * this._c;
      dx = rx;
      dy = ry;
    }
    out.x = dx + this.px + this.x;
    out.y = dy + this.py + this.y;
    return out;
  }

  applyVec(x, y, out = new Vec2()) {
    let dx = x * this.sx;
    let dy = y * this.sy;
    if (this.rotation !== 0) {
      const rx = dx * this._c - dy * this._s;
      const ry = dx * this._s + dy * this._c;
      dx = rx;
      dy = ry;
    }
    out.x = dx;
    out.y = dy;
    return out;
  }

  /** 父级坐标 → 局部坐标（用于把自行车上的踏板 / 车把位置换算到鹈鹕坐标系） */
  invert(x, y, out = new Vec2()) {
    let dx = x - this.px - this.x;
    let dy = y - this.py - this.y;
    if (this.rotation !== 0) {
      const rx = dx * this._c + dy * this._s;
      const ry = -dx * this._s + dy * this._c;
      dx = rx;
      dy = ry;
    }
    out.x = dx / this.sx + this.px;
    out.y = dy / this.sy + this.py;
    return out;
  }
}

// ---------------------------------------------------------------------------
// 两骨 IK
// ---------------------------------------------------------------------------

/**
 * 解析法两骨 IK。
 *
 * @param root   根节点（肩 / 髋）
 * @param target 末端目标（把手 / 踏板）
 * @param lenA   第一段骨骼长度
 * @param lenB   第二段骨骼长度
 * @param bendSign 中间关节偏向哪一侧：+1 表示从 root→target 方向顺时针偏转，-1 为逆时针
 * @returns {{ mid: Vec2, end: Vec2, stretch: number }}
 */
export function solveTwoBone(root, target, lenA, lenB, bendSign = 1) {
  let dx = target.x - root.x;
  let dy = target.y - root.y;
  let d = Math.hypot(dx, dy);
  const maxD = lenA + lenB;
  const minD = Math.abs(lenA - lenB);
  const dc = clamp(d, minD + 1e-4, maxD - 1e-4);
  const stretch = d > maxD ? d / maxD : 1;
  if (d < 1e-6) {
    dx = 0;
    dy = 1;
    d = 1;
  }
  const ux = dx / d;
  const uy = dy / d;
  const baseAngle = Math.atan2(uy, ux);
  const cosA = clamp((lenA * lenA + dc * dc - lenB * lenB) / (2 * lenA * dc), -1, 1);
  const a = Math.acos(cosA);
  const midAngle = baseAngle + a * bendSign;
  const mid = new Vec2(root.x + Math.cos(midAngle) * lenA, root.y + Math.sin(midAngle) * lenA);
  const end = new Vec2(root.x + ux * dc, root.y + uy * dc);
  return { mid, end, stretch };
}

// ---------------------------------------------------------------------------
// 弹簧
// ---------------------------------------------------------------------------

/**
 * 半隐式欧拉弹簧步进。state = { v: 当前值, vel: 速度 }
 * stiffness 单位 1/s²，damping 单位 1/s。
 */
export function springStep(state, target, stiffness, damping, dt) {
  const acc = -stiffness * (state.v - target) - damping * state.vel;
  state.vel += acc * dt;
  state.v += state.vel * dt;
  return state.v;
}

/** 给定刚度，返回临界阻尼系数（ratio=1 临界，<1 会回弹，>1 过阻尼） */
export const dampingFor = (stiffness, ratio = 1) => 2 * Math.sqrt(stiffness) * ratio;

// ---------------------------------------------------------------------------
// 几何小工具
// ---------------------------------------------------------------------------

/** 点是否在多边形内（射线法） */
export function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** 点到线段的距离平方 */
export function distToSegmentSq(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const l2 = abx * abx + aby * aby;
  let t = l2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / l2 : 0;
  t = clamp01(t);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

/** 圆润的多边形顶点数组（给需要 [x,y] 而不是 Vec2 的 API 用） */
export const toArrays = (pts) => pts.map((p) => [p.x, p.y]);

export const fromArrays = (arr) => arr.map((a) => new Vec2(a[0], a[1]));

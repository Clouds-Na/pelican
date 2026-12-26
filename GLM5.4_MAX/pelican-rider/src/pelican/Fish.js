/**
 * Fish.js —— 鱼
 *
 * 鹈鹕的零食。鱼会出现在四个地方：
 *   - 车篮里（只露出尾巴，一跳一跳）
 *   - 被海鸥叼着飞过 / 从空中掉下来（抛体运动）
 *   - 被鹈鹕叼在喙里
 *   - 在喉囊里（只能看到一团影子）
 */

import { Vec2, TAU, clamp } from '../core/math.js';
import { smoothPath, ellipse, circle, linearGradient } from '../core/draw.js';
import { css, shade } from '../core/color.js';

const BODY = [
  [0.1, 0.0],
  [0.062, -0.03],
  [0.0, -0.04],
  [-0.06, -0.032],
  [-0.1, -0.012],
  [-0.1, 0.012],
  [-0.06, 0.032],
  [0.0, 0.04],
  [0.062, 0.03],
];

const VARIANTS = [
  { back: '#5b7d99', belly: '#dfe8ee', fin: '#44647f', stripe: '#9fb8c8' },
  { back: '#7a8fa3', belly: '#eef1f3', fin: '#5c6f82', stripe: '#c7d2da' },
  { back: '#4f8a86', belly: '#e2efea', fin: '#3b6d69', stripe: '#93bcb7' },
  { back: '#c9805a', belly: '#f2d9c8', fin: '#a5613f', stripe: '#e0a98a' },
];

export class Fish {
  constructor(size = 1, variant = null) {
    this.size = size;
    this.variant = variant ?? Math.floor(Math.random() * VARIANTS.length);
    this.state = 'idle';
    this.phase = Math.random() * TAU;
    this.pos = new Vec2();
    this.vel = new Vec2();
    this.angle = 0;
    this.spin = 0;
    this.alive = true;
    this.wiggle = 1;
    this.pts = BODY.map(() => new Vec2());
  }

  /** 当作抛体运动（被丢下来） */
  toss(x, y, vx, vy, spin) {
    this.state = 'tossed';
    this.pos.set(x, y);
    this.vel.set(vx, vy);
    this.spin = spin;
    this.alive = true;
  }

  updateTossed(dt, gravity = 9.8) {
    this.vel.y += gravity * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.angle += this.spin * dt;
    this.wiggle = 1.6;
  }

  /**
   * 在当前变换下画这条鱼。(x, y) 是鱼的身体中心，angle 是朝向。
   * 鱼头朝 angle 方向。
   */
  render(ctx, x, y, angle, scale = 1, time = 0) {
    drawFish(ctx, x, y, angle, 0.2 * this.size * scale, {
      variant: VARIANTS[this.variant],
      time: time + this.phase,
      wiggle: this.wiggle,
    });
  }
}

/**
 * 画一条鱼。
 * opts: { variant, time, wiggle (0~2), outline, alpha }
 */
export function drawFish(ctx, x, y, angle, length, opts = {}) {
  const { variant = VARIANTS[0], time = 0, wiggle = 1, outline = 'rgba(30, 40, 55, 0.55)', alpha = 1 } = opts;
  const L = length;
  const k = L / 0.2;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const wave = Math.sin(time * 7) * 0.3 * wiggle;
  const pts = [];
  for (const [bx, by] of BODY) {
    // 身体后段随波动左右摆
    const bend = bx < 0.08 ? wave * (0.1 - bx) * 0.9 : 0;
    const lx = bx * k;
    const ly = (by + bend) * k;
    pts.push(new Vec2(x + lx * c - ly * s, y + lx * s + ly * c));
  }
  ctx.save();
  ctx.globalAlpha = alpha;

  // 尾鳍（分叉）
  const tailBase = new Vec2(x - 0.1 * k * c - wave * 0.02 * k * s, y - 0.1 * k * s + wave * 0.02 * k * c);
  const tailSwing = wave * 0.35;
  ctx.beginPath();
  ctx.moveTo(tailBase.x, tailBase.y - 0.012 * k);
  ctx.quadraticCurveTo(
    tailBase.x - 0.03 * k * c + 0.04 * k * s + tailSwing * 0.02,
    tailBase.y - 0.03 * k * s - 0.04 * k * c,
    tailBase.x - 0.06 * k * c + 0.045 * k * s,
    tailBase.y - 0.06 * k * s - 0.045 * k * c,
  );
  ctx.lineTo(tailBase.x - 0.04 * k * c, tailBase.y - 0.04 * k * s);
  ctx.lineTo(tailBase.x - 0.06 * k * c - 0.045 * k * s, tailBase.y - 0.06 * k * s + 0.045 * k * c);
  ctx.closePath();
  ctx.fillStyle = css(variant.fin);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 0.003;
  ctx.stroke();

  // 背鳍
  ctx.beginPath();
  ctx.moveTo(x - 0.01 * k * c + 0.038 * k * s, y - 0.01 * k * s - 0.038 * k * c);
  ctx.lineTo(x - 0.035 * k * c + 0.07 * k * s, y - 0.035 * k * s - 0.07 * k * c);
  ctx.lineTo(x - 0.06 * k * c + 0.03 * k * s, y - 0.06 * k * s - 0.03 * k * c);
  ctx.closePath();
  ctx.fillStyle = css(variant.fin);
  ctx.fill();

  // 身体
  smoothPath(ctx, pts, true, 1);
  const g = linearGradient(
    ctx,
    x - 0.04 * k * s,
    y + 0.04 * k * c,
    x + 0.04 * k * s,
    y - 0.04 * k * c,
    [
      [0, css(variant.belly)],
      [0.45, css(variant.stripe)],
      [1, css(variant.back)],
    ],
  );
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 0.0035;
  ctx.stroke();

  // 鳃盖
  ctx.beginPath();
  ctx.moveTo(x + 0.045 * k * c + 0.028 * k * s, y + 0.045 * k * s - 0.028 * k * c);
  ctx.quadraticCurveTo(
    x + 0.03 * k * c,
    y + 0.03 * k * s,
    x + 0.045 * k * c - 0.028 * k * s,
    y + 0.045 * k * s + 0.028 * k * c,
  );
  ctx.strokeStyle = css(variant.fin, 0.6);
  ctx.lineWidth = 0.0025;
  ctx.stroke();

  // 侧线
  ctx.beginPath();
  ctx.moveTo(x - 0.09 * k * c, y - 0.09 * k * s);
  ctx.quadraticCurveTo(x, y, x + 0.08 * k * c, y + 0.08 * k * s);
  ctx.strokeStyle = css(variant.fin, 0.35);
  ctx.lineWidth = 0.002;
  ctx.stroke();

  // 鳞片
  ctx.strokeStyle = css('#ffffff', 0.25);
  ctx.lineWidth = 0.0018;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const lx = (-0.02 + i * 0.022) * k;
      const ly = (-0.012 + j * 0.022) * k;
      const px = x + lx * c - ly * s;
      const py = y + lx * s + ly * c;
      ctx.moveTo(px + 0.008 * k, py);
      ctx.arc(px, py, 0.008 * k, 0, Math.PI, false);
    }
  }
  ctx.stroke();

  // 胸鳍
  ctx.beginPath();
  ctx.moveTo(x + 0.02 * k * c + 0.012 * k * s, y + 0.02 * k * s - 0.012 * k * c);
  ctx.lineTo(x - 0.02 * k * c + 0.045 * k * s, y - 0.02 * k * s - 0.045 * k * c);
  ctx.lineTo(x - 0.015 * k * c + 0.005 * k * s, y - 0.015 * k * s - 0.005 * k * c);
  ctx.closePath();
  ctx.fillStyle = css(variant.fin, 0.85);
  ctx.fill();

  // 眼睛
  const ex = x + 0.07 * k * c + 0.012 * k * s;
  const ey = y + 0.07 * k * s - 0.012 * k * c;
  circle(ctx, ex, ey, 0.0095 * k);
  ctx.fillStyle = '#f6f1e4';
  ctx.fill();
  circle(ctx, ex + 0.001 * k, ey, 0.0065 * k);
  ctx.fillStyle = '#141418';
  ctx.fill();
  circle(ctx, ex - 0.002 * k, ey - 0.002 * k, 0.0022 * k);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.restore();
}

/** 喉囊里那条鱼的影子 */
export function drawFishSilhouette(ctx, x, y, angle, length, color, time = 0) {
  drawFish(ctx, x, y, angle, length, {
    variant: { back: color, belly: color, fin: color, stripe: color },
    time,
    wiggle: 1.2,
    outline: null,
  });
}

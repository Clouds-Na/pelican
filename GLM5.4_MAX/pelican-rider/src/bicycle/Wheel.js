/**
 * Wheel.js —— 车轮
 *
 * 一只轮胎 + 奶油色侧壁 + 镀铬轮圈 + 28 根交叉编法的辐条 + 花鼓 + 气门嘴。
 * 转得快的时候辐条会「糊」成一个半透明的圆盘，只留下几根影子 —— 这就是视觉上的运动模糊。
 */

import { TAU, lerp, clamp } from '../core/math.js';
import { circle, linearGradient, roundRect } from '../core/draw.js';
import { G } from './geometry.js';
import { css, shade } from '../core/color.js';

export class Wheel {
  constructor(center, isRear = false) {
    this.c = center;
    this.isRear = isRear;
    this.angle = 0;
    this.omega = 0;
  }

  update(angle, omega) {
    this.angle = angle;
    this.omega = omega;
  }

  render(ctx, env) {
    const { x: cx, y: cy } = this.c;
    const C = G.colors;
    const R = G.wheelRadius;

    // 1. 轮胎（画成一个粗圆环）
    circle(ctx, cx, cy, R - G.tireWidth / 2);
    ctx.strokeStyle = C.tire;
    ctx.lineWidth = G.tireWidth;
    ctx.stroke();
    // 胎面的高光：左上方一道弧
    ctx.beginPath();
    ctx.arc(cx, cy, R - 0.004, Math.PI * 1.05, Math.PI * 1.6);
    ctx.strokeStyle = css(C.tireHi, 0.8);
    ctx.lineWidth = 0.006;
    ctx.stroke();
    // 胎纹：一圈细小的斜线（只在低速时画，省性能）
    if (Math.abs(this.omega) < 7) {
      ctx.strokeStyle = css('#000000', 0.35);
      ctx.lineWidth = 0.0025;
      ctx.beginPath();
      for (let i = 0; i < 40; i++) {
        const a = this.angle + (i / 40) * TAU;
        const r0 = R - 0.002;
        const r1 = R - 0.012;
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a + 0.05) * r1, cy + Math.sin(a + 0.05) * r1);
      }
      ctx.stroke();
    }

    // 2. 奶油色侧壁
    circle(ctx, cx, cy, G.sidewallRadius);
    ctx.strokeStyle = C.sidewall;
    ctx.lineWidth = 0.012;
    ctx.stroke();
    circle(ctx, cx, cy, G.sidewallRadius + 0.004);
    ctx.strokeStyle = css(shade(C.sidewall, -0.25), 0.5);
    ctx.lineWidth = 0.002;
    ctx.stroke();
    // 侧壁上的品牌字（一个小的彩色标记）
    ctx.beginPath();
    ctx.arc(cx, cy, G.sidewallRadius, this.angle + 2.2, this.angle + 2.5);
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 0.008;
    ctx.stroke();

    // 3. 辐条 / 运动模糊
    const blur = clamp((Math.abs(this.omega) - 5) / 6, 0, 1);
    if (blur > 0.01) {
      const g = linearGradient(ctx, cx - R, cy, cx + R, cy, [
        [0, css('#9aa0aa', 0.05 * blur)],
        [0.5, css('#d8dde4', 0.22 * blur)],
        [1, css('#9aa0aa', 0.05 * blur)],
      ]);
      circle(ctx, cx, cy, G.spokeRadius);
      ctx.fillStyle = g;
      ctx.fill();
    }
    const n = G.spokeCount;
    const visible = Math.round(lerp(n, 7, blur));
    ctx.strokeStyle = css('#d4d9e0', lerp(0.9, 0.3, blur));
    ctx.lineWidth = 0.0024;
    ctx.beginPath();
    for (let i = 0; i < visible; i++) {
      const a = this.angle + (i / visible) * TAU;
      const side = i % 2 === 0 ? 0.32 : -0.32;
      const hubA = a + side;
      ctx.moveTo(cx + Math.cos(hubA) * G.hubRadius, cy + Math.sin(hubA) * G.hubRadius);
      ctx.lineTo(cx + Math.cos(a) * G.spokeRadius, cy + Math.sin(a) * G.spokeRadius);
    }
    ctx.stroke();

    // 4. 轮圈
    circle(ctx, cx, cy, G.rimRadius);
    const rg = linearGradient(ctx, cx - R, cy - R, cx + R, cy + R, [
      [0, C.chromeLight],
      [0.45, C.chrome],
      [0.6, C.chromeDark],
      [1, C.chromeLight],
    ]);
    ctx.strokeStyle = rg;
    ctx.lineWidth = G.rimWidth;
    ctx.stroke();
    circle(ctx, cx, cy, G.rimRadius + G.rimWidth / 2);
    ctx.strokeStyle = css('#4a5058', 0.5);
    ctx.lineWidth = 0.0018;
    ctx.stroke();

    // 5. 气门嘴
    const va = this.angle + 0.8;
    ctx.save();
    ctx.translate(cx + Math.cos(va) * (G.rimRadius - 0.012), cy + Math.sin(va) * (G.rimRadius - 0.012));
    ctx.rotate(va);
    roundRect(ctx, -0.003, -0.003, 0.014, 0.006, 0.002);
    ctx.fillStyle = C.chromeDark;
    ctx.fill();
    ctx.restore();

    // 6. 花鼓
    circle(ctx, cx, cy, G.hubRadius);
    const hg = linearGradient(ctx, cx - 0.03, cy - 0.03, cx + 0.03, cy + 0.03, [
      [0, C.chromeLight],
      [0.5, C.chrome],
      [1, C.chromeDark],
    ]);
    ctx.fillStyle = hg;
    ctx.fill();
    circle(ctx, cx, cy, 0.012);
    ctx.fillStyle = '#3a3f47';
    ctx.fill();
    circle(ctx, cx - 0.004, cy - 0.004, 0.004);
    ctx.fillStyle = css('#ffffff', 0.6);
    ctx.fill();
  }
}

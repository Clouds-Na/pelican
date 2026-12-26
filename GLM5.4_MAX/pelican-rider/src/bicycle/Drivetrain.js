/**
 * Drivetrain.js —— 传动系统
 *
 * 牙盘、后飞轮、链条、曲柄、脚踏。
 * 链条用一条闭合路径（上段 → 绕过牙盘前方 → 下段 → 绕过飞轮后方）+ 虚线偏移来表现链节的移动，
 * 这是 Canvas 里画链条最省力又最像的办法。
 */

import { TAU, Vec2, clamp } from '../core/math.js';
import { circle, roundRect, line, linearGradient } from '../core/draw.js';
import { G } from './geometry.js';
import { css, shade } from '../core/color.js';

export class Drivetrain {
  constructor() {
    this.crankAngle = 0;
    this.chainTravel = 0;
    this.cogAngle = 0;
    this.pedalNear = new Vec2();
    this.pedalFar = new Vec2();
    this.tangent = null;
  }

  update(crankAngle, cogAngle, chainTravel) {
    this.crankAngle = crankAngle;
    this.cogAngle = cogAngle;
    this.chainTravel = chainTravel;
    const L = G.crankLen;
    this.pedalNear.set(G.bb.x + Math.cos(crankAngle) * L, G.bb.y + Math.sin(crankAngle) * L);
    this.pedalFar.set(G.bb.x + Math.cos(crankAngle + Math.PI) * L, G.bb.y + Math.sin(crankAngle + Math.PI) * L);
    this.computeTangents();
  }

  /** 两个轮子的外公切线（链条的上下两段） */
  computeTangents() {
    const c1 = G.bb;
    const c2 = G.rearAxle;
    const r1 = G.chainringR;
    const r2 = G.cogR;
    const dx = c1.x - c2.x;
    const dy = c1.y - c2.y;
    const d = Math.hypot(dx, dy);
    const theta = Math.atan2(dy, dx);
    const beta = Math.acos(clamp(-(r1 - r2) / d, -1, 1));
    const mk = (sign) => {
      const psi = theta + sign * beta;
      const nx = Math.cos(psi);
      const ny = Math.sin(psi);
      return {
        ring: new Vec2(c1.x + nx * r1, c1.y + ny * r1),
        cog: new Vec2(c2.x + nx * r2, c2.y + ny * r2),
        angle: psi,
      };
    };
    // sign = -1 → 法线朝上（y 为负）的那条
    const a = mk(-1);
    const b = mk(1);
    this.tangent = a.ring.y < b.ring.y ? { up: a, down: b } : { up: b, down: a };
  }

  /** 链条的闭合路径 */
  chainPath(ctx) {
    const t = this.tangent;
    if (!t) return;
    const upAngle = t.up.angle;
    const downAngle = t.down.angle;
    ctx.beginPath();
    ctx.moveTo(t.up.cog.x, t.up.cog.y);
    ctx.lineTo(t.up.ring.x, t.up.ring.y);
    // 绕过牙盘：从上切点顺时针经过前方到下切点
    let a0 = upAngle;
    let a1 = downAngle;
    while (a1 < a0) a1 += TAU;
    ctx.arc(G.bb.x, G.bb.y, G.chainringR, a0, a1, false);
    ctx.lineTo(t.down.cog.x, t.down.cog.y);
    // 绕过飞轮：从下切点顺时针经过后方回到上切点
    let b0 = downAngle;
    let b1 = upAngle;
    while (b1 < b0) b1 += TAU;
    ctx.arc(G.rearAxle.x, G.rearAxle.y, G.cogR, b0, b1, false);
    ctx.closePath();
  }

  renderFar(ctx, env) {
    const C = G.colors;
    // 远侧曲柄与脚踏（在车架后面，压暗）
    const p = this.pedalFar;
    this.crank(ctx, p, css(shade(C.chrome, -0.35)));
    this.pedal(ctx, p, true);
  }

  render(ctx, env) {
    const C = G.colors;

    // 1. 飞轮
    this.cog(ctx);

    // 2. 链条
    this.chainPath(ctx);
    ctx.strokeStyle = C.chain;
    ctx.lineWidth = 0.013;
    ctx.lineJoin = 'round';
    ctx.setLineDash([0.0125, 0.0062]);
    ctx.lineDashOffset = -this.chainTravel;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = css(C.chainLight, 0.5);
    ctx.lineWidth = 0.004;
    ctx.stroke();

    // 3. 牙盘
    this.chainring(ctx);

    // 4. 近侧曲柄与脚踏
    this.crank(ctx, this.pedalNear, C.chrome);
    this.pedal(ctx, this.pedalNear, false);
  }

  cog(ctx) {
    const C = G.colors;
    const { x, y } = G.rearAxle;
    circle(ctx, x, y, G.cogR);
    ctx.fillStyle = C.chromeDark;
    ctx.fill();
    ctx.strokeStyle = C.chainLight;
    ctx.lineWidth = 0.006;
    ctx.stroke();
    ctx.strokeStyle = '#2a2a2e';
    ctx.lineWidth = 0.003;
    ctx.beginPath();
    for (let i = 0; i < G.cogTeeth; i++) {
      const a = this.cogAngle + (i / G.cogTeeth) * TAU;
      ctx.moveTo(x + Math.cos(a) * (G.cogR - 0.004), y + Math.sin(a) * (G.cogR - 0.004));
      ctx.lineTo(x + Math.cos(a) * (G.cogR + 0.005), y + Math.sin(a) * (G.cogR + 0.005));
    }
    ctx.stroke();
  }

  chainring(ctx) {
    const C = G.colors;
    const { x, y } = G.bb;
    const R = G.chainringR;
    // 齿
    ctx.strokeStyle = '#2a2a2e';
    ctx.lineWidth = 0.0035;
    ctx.beginPath();
    for (let i = 0; i < G.chainringTeeth; i++) {
      const a = this.crankAngle + (i / G.chainringTeeth) * TAU;
      ctx.moveTo(x + Math.cos(a) * (R - 0.006), y + Math.sin(a) * (R - 0.006));
      ctx.lineTo(x + Math.cos(a) * (R + 0.006), y + Math.sin(a) * (R + 0.006));
    }
    ctx.stroke();
    // 盘片
    circle(ctx, x, y, R - 0.002);
    const g = linearGradient(ctx, x - R, y - R, x + R, y + R, [
      [0, C.chromeLight],
      [0.5, C.chrome],
      [1, C.chromeDark],
    ]);
    ctx.strokeStyle = g;
    ctx.lineWidth = 0.012;
    ctx.stroke();
    circle(ctx, x, y, R - 0.014);
    ctx.strokeStyle = css(C.chromeDark, 0.6);
    ctx.lineWidth = 0.002;
    ctx.stroke();
    // 五爪
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.crankAngle);
    ctx.fillStyle = C.chrome;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i / 5) * TAU);
      roundRect(ctx, 0, -0.009, R - 0.012, 0.018, 0.008);
      ctx.fill();
      // 减重孔
      ctx.restore();
    }
    ctx.restore();
    // 中心
    circle(ctx, x, y, 0.024);
    ctx.fillStyle = C.chromeDark;
    ctx.fill();
    circle(ctx, x, y, 0.014);
    ctx.fillStyle = C.chrome;
    ctx.fill();
    circle(ctx, x - 0.004, y - 0.004, 0.005);
    ctx.fillStyle = css('#ffffff', 0.6);
    ctx.fill();
  }

  crank(ctx, pedal, color) {
    const { x, y } = G.bb;
    line(ctx, x, y, pedal.x, pedal.y);
    ctx.strokeStyle = '#2a2a2e';
    ctx.lineWidth = 0.026;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.02;
    ctx.stroke();
    ctx.strokeStyle = css('#ffffff', 0.45);
    ctx.lineWidth = 0.005;
    ctx.stroke();
  }

  pedal(ctx, p, far) {
    const C = G.colors;
    // 踏板轴
    circle(ctx, p.x, p.y, 0.009);
    ctx.fillStyle = C.chromeDark;
    ctx.fill();
    // 踏板体
    roundRect(ctx, p.x - G.pedalW / 2, p.y - G.pedalH / 2, G.pedalW, G.pedalH, 0.005);
    ctx.fillStyle = far ? '#2a2a2e' : '#3a3a40';
    ctx.fill();
    ctx.strokeStyle = '#1a1a1e';
    ctx.lineWidth = 0.002;
    ctx.stroke();
    // 反光片
    roundRect(ctx, p.x - G.pedalW / 2 + 0.012, p.y - 0.006, 0.016, 0.012, 0.003);
    ctx.fillStyle = far ? shade(C.orange, -0.4) : C.orange;
    ctx.fill();
    roundRect(ctx, p.x + G.pedalW / 2 - 0.028, p.y - 0.006, 0.016, 0.012, 0.003);
    ctx.fillStyle = far ? shade(C.orange, -0.4) : C.orange;
    ctx.fill();
    // 防滑纹
    ctx.strokeStyle = css('#000000', 0.35);
    ctx.lineWidth = 0.0018;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const xx = p.x - 0.028 + i * 0.019;
      ctx.moveTo(xx, p.y - G.pedalH / 2);
      ctx.lineTo(xx, p.y + G.pedalH / 2);
    }
    ctx.stroke();
  }
}

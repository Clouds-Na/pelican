/**
 * Saddle.js —— 座垫
 *
 * 一张棕色的皮革巡游座垫：宽大的后部、细长的鼻子、后缘三颗铆钉、
 * 下面两根螺旋弹簧（巡游车的标志）、一道缝线。
 */

import { TAU } from '../core/math.js';
import { smoothPath, linearGradient, circle, line, ellipse } from '../core/draw.js';
import { G, SADDLE } from './geometry.js';
import { css } from '../core/color.js';

export class Saddle {
  constructor() {
    this.compression = 0;
  }

  update(dt, load) {
    this.compression += (load - this.compression) * (1 - Math.exp(-20 * dt));
  }

  render(ctx, env) {
    const C = G.colors;
    const comp = this.compression * 0.006;

    ctx.save();
    ctx.translate(0, comp);

    // 弹簧（座垫下面）
    for (const sx of [-0.31, -0.25]) {
      ctx.beginPath();
      ctx.moveTo(sx, -0.635);
      const coils = 4;
      for (let i = 0; i < coils; i++) {
        const y0 = -0.635 + (i / coils) * 0.045;
        const y1 = -0.635 + ((i + 0.5) / coils) * 0.045;
        ctx.lineTo(sx + (i % 2 === 0 ? 0.012 : -0.012), y1);
        ctx.lineTo(sx + (i % 2 === 0 ? -0.012 : 0.012), y0 + 0.045 / coils);
      }
      ctx.lineTo(sx, -0.59);
      ctx.strokeStyle = C.chromeDark;
      ctx.lineWidth = 0.005;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    // 座管夹
    circle(ctx, -0.2, -0.62, 0.016);
    ctx.fillStyle = C.chromeDark;
    ctx.fill();

    // 皮面
    smoothPath(ctx, SADDLE, true, 1);
    const g = linearGradient(ctx, 0, -0.69, 0, -0.62, [
      [0, C.leatherLight],
      [0.4, C.leather],
      [1, C.leatherDark],
    ]);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = css('#2a1608', 0.75);
    ctx.lineWidth = 0.0035;
    ctx.stroke();

    // 高光
    ctx.save();
    smoothPath(ctx, SADDLE, true, 1);
    ctx.clip();
    ellipse(ctx, -0.2, -0.674, 0.1, 0.007, -0.03);
    ctx.fillStyle = css('#ffffff', 0.28);
    ctx.fill();
    // 缝线
    ctx.setLineDash([0.008, 0.006]);
    ctx.beginPath();
    ctx.moveTo(-0.11, -0.657);
    ctx.quadraticCurveTo(-0.22, -0.672, -0.33, -0.668);
    ctx.strokeStyle = css('#f1d9b0', 0.7);
    ctx.lineWidth = 0.0025;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 后缘铆钉
    for (const [rx, ry] of [
      [-0.335, -0.672],
      [-0.33, -0.658],
      [-0.315, -0.648],
    ]) {
      circle(ctx, rx, ry, 0.0045);
      ctx.fillStyle = C.brass;
      ctx.fill();
      circle(ctx, rx - 0.001, ry - 0.001, 0.0018);
      ctx.fillStyle = css('#ffffff', 0.8);
      ctx.fill();
    }

    ctx.restore();
  }
}

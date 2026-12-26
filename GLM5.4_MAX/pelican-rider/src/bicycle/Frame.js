/**
 * Frame.js —— 车架、前叉、挡泥板、货架
 *
 * 每根管子都用「阴影 / 主体 / 高光」三层描边画成有圆柱感的样子，
 * 接头处加上镀铬的接头环（lug），头管上贴一枚小徽章，下管上一道奶油色条纹。
 */

import { TAU, lerp } from '../core/math.js';
import { sampleSpline, smoothPath, strip, cylinder, arcBand, line, circle, roundRect, linearGradient, ellipse } from '../core/draw.js';
import { G, TUBES, FORK_NEAR, FORK_FAR, BRAKE_CABLE, RACK, FENDERS } from './geometry.js';
import { css, shade } from '../core/color.js';

const TUBE_KEYS = ['down', 'top', 'seat', 'headTube', 'seatStay', 'chainStay'];

export class Frame {
  constructor() {
    this.samples = {};
    for (const k of TUBE_KEYS) {
      const [a, b] = TUBES[k];
      this.samples[k] = sampleSpline([a, b], false, 4, 1);
    }
    this.forkNear = sampleSpline(FORK_NEAR, false, 5, 1);
    this.forkFar = sampleSpline(FORK_FAR, false, 5, 1);
    this.cable = sampleSpline(BRAKE_CABLE, false, 5, 1);
    this.fenderPts = {};
  }

  /** 一根有圆柱感的管子 */
  tube(ctx, sampled, width, color, { outline = true, highlight = 0.45 } = {}) {
    const poly = (() => {
      // 手动构造两侧
      const { points, normals } = sampled;
      const left = [];
      const right = [];
      for (let i = 0; i < points.length; i++) {
        const w = width / 2;
        left.push({ x: points[i].x + normals[i].x * w, y: points[i].y + normals[i].y * w });
        right.push({ x: points[i].x - normals[i].x * w, y: points[i].y - normals[i].y * w });
      }
      return left.concat(right.reverse());
    })();
    smoothPath(ctx, poly, true, 0.8);
    ctx.fillStyle = color;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = css('#1d3b36', 0.6);
      ctx.lineWidth = 0.003;
      ctx.stroke();
    }
    ctx.save();
    smoothPath(ctx, poly, true, 0.8);
    ctx.clip();
    const wfn = () => width;
    const hi = strip(sampled, wfn, -0.85, -0.35);
    smoothPath(ctx, hi, true, 0.8);
    ctx.fillStyle = css('#ffffff', highlight);
    ctx.fill();
    const sh = strip(sampled, wfn, 0.45, 0.95);
    smoothPath(ctx, sh, true, 0.8);
    ctx.fillStyle = css('#000000', 0.22);
    ctx.fill();
    ctx.restore();
    return poly;
  }

  /** 镀铬接头环 */
  lug(ctx, p, r, angle = 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    roundRect(ctx, -r, -r * 0.8, r * 2, r * 1.6, r * 0.35);
    const g = linearGradient(ctx, 0, -r, 0, r, [
      [0, G.colors.chromeLight],
      [0.5, G.colors.chrome],
      [1, G.colors.chromeDark],
    ]);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = css('#3a4048', 0.6);
    ctx.lineWidth = 0.002;
    ctx.stroke();
    ctx.restore();
  }

  /** 挡泥板：一段有宽度的弧 + 支撑杆 */
  fender(ctx, axle, f, color) {
    // 支撑杆（细线）
    ctx.strokeStyle = G.colors.chromeDark;
    ctx.lineWidth = 0.004;
    for (const s of [-0.6, 0.55]) {
      const a = f.a0 + (f.a1 - f.a0) * (s < 0 ? 0.18 : 0.82);
      line(ctx, axle.x, axle.y, axle.x + Math.cos(a) * f.r, axle.y + Math.sin(a) * f.r);
      ctx.stroke();
    }
    arcBand(ctx, axle.x, axle.y, f.r, f.a0, f.a1, f.w);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = css('#1d3b36', 0.6);
    ctx.lineWidth = 0.003;
    ctx.stroke();
    // 高光弧
    ctx.beginPath();
    ctx.arc(axle.x, axle.y, f.r + f.w * 0.25, f.a0 + 0.25, f.a1 - 0.25);
    ctx.strokeStyle = css('#ffffff', 0.4);
    ctx.lineWidth = 0.006;
    ctx.stroke();
    // 挡泥板末端的镀铬小圆球
    for (const a of [f.a0, f.a1]) {
      circle(ctx, axle.x + Math.cos(a) * f.r, axle.y + Math.sin(a) * f.r, 0.012);
      ctx.fillStyle = G.colors.chrome;
      ctx.fill();
    }
  }

  renderFar(ctx, env) {
    const C = G.colors;
    // 远侧前叉
    this.tube(ctx, this.forkFar, G.tubes.fork * 0.9, css(shade(C.chrome, -0.3)), { highlight: 0.2 });
  }

  render(ctx, env) {
    const C = G.colors;

    // 挡泥板（在车架后面）
    this.fender(ctx, G.rearAxle, FENDERS.rear, C.frame);
    this.fender(ctx, G.frontAxle, FENDERS.front, C.frame);

    // 后货架 + 毯子
    this.renderRack(ctx);

    // 后三角
    this.tube(ctx, this.samples.chainStay, G.tubes.stays, C.frameDark);
    this.tube(ctx, this.samples.seatStay, G.tubes.stays, C.frameDark);

    // 主三角
    this.tube(ctx, this.samples.seat, G.tubes.seat, C.frame);
    this.tube(ctx, this.samples.down, G.tubes.down, C.frame);
    this.tube(ctx, this.samples.top, G.tubes.top, C.frame);

    // 头管
    this.tube(ctx, this.samples.headTube, G.tubes.headTube, C.frame);

    // 奶油色条纹（下管 & 上管）
    this.stripe(ctx, this.samples.down, 0.3);
    this.stripe(ctx, this.samples.top, 0.55);

    // 前叉（近侧）
    this.tube(ctx, this.forkNear, G.tubes.fork, C.chrome, { highlight: 0.6 });
    // 前叉冠
    roundRect(ctx, 0.445, -0.43, 0.07, 0.026, 0.008);
    ctx.fillStyle = C.chromeDark;
    ctx.fill();

    // 接头
    const ang = (k) => {
      const [a, b] = TUBES[k];
      return Math.atan2(b.y - a.y, b.x - a.x);
    };
    this.lug(ctx, G.seatCluster, 0.024, ang('seat'));
    this.lug(ctx, G.headTop, 0.026, ang('headTube'));
    this.lug(ctx, G.headBottom, 0.026, ang('headTube'));
    // 中轴壳
    circle(ctx, G.bb.x, G.bb.y, 0.03);
    ctx.fillStyle = C.chromeDark;
    ctx.fill();
    circle(ctx, G.bb.x, G.bb.y, 0.018);
    ctx.fillStyle = C.chrome;
    ctx.fill();

    // 头管徽章
    ellipse(ctx, 0.468, -0.5, 0.009, 0.02, ang('headTube') + Math.PI / 2);
    ctx.fillStyle = C.brass;
    ctx.fill();
    ctx.strokeStyle = C.brassDark;
    ctx.lineWidth = 0.0015;
    ctx.stroke();
    ellipse(ctx, 0.466, -0.505, 0.003, 0.008, ang('headTube') + Math.PI / 2);
    ctx.fillStyle = css('#ffffff', 0.5);
    ctx.fill();

    // 刹车线
    smoothPath(ctx, this.cable.points.filter((_, i) => i % 3 === 0 || i === this.cable.points.length - 1), false, 1);
    ctx.strokeStyle = '#2a2a2e';
    ctx.lineWidth = 0.004;
    ctx.stroke();
  }

  /** 管子上的奶油色条纹 */
  stripe(ctx, sampled, t) {
    const { points, normals } = sampled;
    const a = [];
    const b = [];
    for (let i = 0; i < points.length; i++) {
      const k = i / (points.length - 1);
      const fade = Math.sin(Math.PI * k) ** 0.3;
      const w = G.tubes.down * 0.5;
      a.push({ x: points[i].x + normals[i].x * (w * 0.1 - 0.004 * fade), y: points[i].y + normals[i].y * (w * 0.1 - 0.004 * fade) });
      b.push({ x: points[i].x + normals[i].x * (w * 0.1 + 0.004 * fade), y: points[i].y + normals[i].y * (w * 0.1 + 0.004 * fade) });
    }
    const poly = a.concat(b.reverse());
    smoothPath(ctx, poly, true, 0.8);
    ctx.fillStyle = G.colors.cream;
    ctx.fill();
  }

  renderRack(ctx) {
    const C = G.colors;
    ctx.strokeStyle = C.chromeDark;
    ctx.lineWidth = 0.006;
    ctx.lineCap = 'round';
    for (const s of RACK.struts) {
      line(ctx, s[0].x, s[0].y, s[1].x, s[1].y);
      ctx.stroke();
    }
    line(ctx, RACK.deck[0].x, RACK.deck[0].y, RACK.deck[1].x, RACK.deck[1].y);
    ctx.lineWidth = 0.008;
    ctx.stroke();
    // 毯子：一卷红黄条纹的布
    const b = RACK.blanket;
    roundRect(ctx, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h / 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = b.stripe;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(b.x - b.w / 2 + i * 0.06 - 0.01, b.y - b.h / 2, 0.022, b.h);
    }
    ctx.restore();
    ctx.strokeStyle = css('#6a2a1a', 0.5);
    ctx.lineWidth = 0.0025;
    roundRect(ctx, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h / 2);
    ctx.stroke();
    // 两根绑带
    ctx.strokeStyle = C.leatherDark;
    ctx.lineWidth = 0.006;
    for (const dx of [-0.06, 0.06]) {
      line(ctx, b.x + dx, b.y - b.h / 2 - 0.002, b.x + dx, b.y + b.h / 2 + 0.002);
      ctx.stroke();
    }
    // 侧面看到的卷起来的布头
    circle(ctx, b.x - b.w / 2, b.y, b.h / 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x - b.w / 2, b.y, b.h * 0.3, 0, TAU * 0.75);
    ctx.strokeStyle = b.stripe;
    ctx.lineWidth = 0.006;
    ctx.stroke();
  }
}

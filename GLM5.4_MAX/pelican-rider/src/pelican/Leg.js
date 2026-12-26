/**
 * Leg.js —— 腿
 *
 * 鸟类的腿其实没有膝盖朝前，但卡通鹈鹕骑车要好看，这里按「大腿 + 小腿 + 脚蹼」来画：
 *   - 大腿：一根毛茸茸的「鸡腿」，从髋部到膝（IK 解出来的）
 *   - 小腿：橙色的细管，带几道鳞片纹和膝盖骨
 *   - 脚蹼：三根脚趾由蹼连在一起，平贴在踏板上；蹬到发力段时脚尖会往下压
 *
 * 脚永远踩在踏板上：踏板位置由自行车给出，腿部用两骨 IK 反解膝盖位置。
 */

import { ANATOMY as A, PLUMAGE, FAR_TINT } from './anatomy.js';
import { Vec2, lerp, solveTwoBone } from '../core/math.js';
import { smoothPath, sampleSpline, tube, strip, ellipse } from '../core/draw.js';
import { scaleColor, css, shade } from '../core/color.js';

export class Leg {
  constructor(pelican, side = 'near') {
    this.p = pelican;
    this.side = side;
    this.far = side === 'far';
    this.H = new Vec2();
    this.K = new Vec2();
    this.An = new Vec2();
    this.P = new Vec2();
    this.tilt = 0;
    this.thighCtrl = [new Vec2(), new Vec2()];
    this.shinCtrl = [new Vec2(), new Vec2()];
    this.thighSampled = null;
    this.shinSampled = null;
    this.thighPoly = null;
    this.shinPoly = null;
    this.footPts = A.leg.foot.map(() => new Vec2());
    this.toeTips = A.leg.toeTips.map((pair) => pair.map(() => new Vec2()));
    this.time = 0;
  }

  thighWidth = (t) => {
    const L = A.leg;
    return lerp(L.thighWidthHip, L.thighWidthKnee, Math.pow(t, 0.7)) * (1 + 0.2 * Math.sin(Math.PI * t));
  };

  shinWidth = (t) => lerp(A.leg.shinWidthTop, A.leg.shinWidthAnkle, t) * (1 + 0.1 * Math.sin(Math.PI * t));

  update(dt, env) {
    const pose = this.p.pose;
    const body = this.p.body;
    this.time = env.time;
    const pedal = this.far ? env.pedalFar : env.pedalNear;
    const hip = this.far ? body.attach.hipFar : body.attach.hipNear;
    const crank = env.crankAngle + (this.far ? Math.PI : 0);
    const effort = env.pedalEffort;
    const pedaling = 1 - pose.get('coasting');

    // 踝关节：发力段脚尖下压
    this.tilt = Math.sin(crank) * 0.26 * effort * pedaling + (this.far ? 0 : 0);
    const c = Math.cos(this.tilt);
    const s = Math.sin(this.tilt);
    const o = A.leg.ankleOffset;
    const ax = pedal.x + o.x * c - o.y * s;
    const ay = pedal.y + o.x * s + o.y * c;

    this.H.copy(hip);
    this.P.copy(pedal);
    const ik = solveTwoBone(hip, { x: ax, y: ay }, A.leg.thigh, A.leg.shin, -1);
    this.K.copy(ik.mid);
    this.An.copy(ik.end);

    this.thighCtrl[0].copy(this.H);
    this.thighCtrl[1].copy(this.K);
    this.shinCtrl[0].copy(this.K);
    this.shinCtrl[1].copy(this.An);
    this.thighSampled = sampleSpline(this.thighCtrl, false, 8, 1);
    this.shinSampled = sampleSpline(this.shinCtrl, false, 8, 1);
    this.thighPoly = tube(this.thighSampled, this.thighWidth).polygon;
    this.shinPoly = tube(this.shinSampled, this.shinWidth).polygon;

    // 脚蹼顶点：踏板局部 → 鹈鹕局部（带踝关节倾斜）
    const base = A.leg.foot;
    for (let i = 0; i < base.length; i++) {
      const lx = base[i].x;
      const ly = base[i].y;
      this.footPts[i].set(pedal.x + lx * c - ly * s, pedal.y + lx * s + ly * c);
    }
    for (let i = 0; i < A.leg.toeTips.length; i++) {
      for (let j = 0; j < 2; j++) {
        const b = A.leg.toeTips[i][j];
        this.toeTips[i][j].set(pedal.x + b.x * c - b.y * s, pedal.y + b.x * s + b.y * c);
      }
    }
  }

  render(ctx, env) {
    if (!this.thighSampled) return;
    const tint = this.far ? FAR_TINT * 0.92 : 1;
    const col = (c) => (tint < 1 ? css(scaleColor(c, tint)) : css(c));
    const outline = this.far ? 'rgba(50, 38, 30, 0.6)' : PLUMAGE.outline;

    // 1. 大腿（羽毛）
    smoothPath(ctx, this.thighPoly, true, 0.9);
    ctx.fillStyle = col(PLUMAGE.feather);
    ctx.fill();
    ctx.save();
    smoothPath(ctx, this.thighPoly, true, 0.9);
    ctx.clip();
    const sh = strip(this.thighSampled, this.thighWidth, 0.2, 1.0);
    smoothPath(ctx, sh, true, 0.9);
    ctx.fillStyle = css('#9c7c62', 0.2);
    ctx.fill();
    const hi = strip(this.thighSampled, this.thighWidth, -0.8, -0.2);
    smoothPath(ctx, hi, true, 0.9);
    ctx.fillStyle = css('#ffffff', 0.35);
    ctx.fill();
    ctx.restore();
    // 膝盖处的羽毛边
    const kDir = Math.atan2(this.K.y - this.H.y, this.K.x - this.H.x);
    for (let i = -1; i <= 1; i++) {
      const a = kDir + Math.PI + i * 0.55;
      const bx = this.K.x - Math.cos(kDir) * 0.015 + Math.cos(a + Math.PI / 2) * 0 * i;
      const by = this.K.y - Math.sin(kDir) * 0.015;
      ctx.beginPath();
      ctx.ellipse(bx + Math.cos(a) * 0.02, by + Math.sin(a) * 0.02, 0.024, 0.014, a + Math.PI, 0, Math.PI * 2);
      ctx.fillStyle = col(PLUMAGE.feather);
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 0.0035;
      ctx.stroke();
    }
    smoothPath(ctx, this.thighPoly, true, 0.9);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.0055;
    ctx.stroke();

    // 2. 小腿
    smoothPath(ctx, this.shinPoly, true, 0.9);
    ctx.fillStyle = col(PLUMAGE.leg);
    ctx.fill();
    ctx.save();
    smoothPath(ctx, this.shinPoly, true, 0.9);
    ctx.clip();
    const ssh = strip(this.shinSampled, this.shinWidth, 0.3, 1.0);
    smoothPath(ctx, ssh, true, 0.9);
    ctx.fillStyle = css('#7a4410', 0.28);
    ctx.fill();
    const shi = strip(this.shinSampled, this.shinWidth, -0.75, -0.2);
    smoothPath(ctx, shi, true, 0.9);
    ctx.fillStyle = css('#ffe6b0', 0.4);
    ctx.fill();
    // 鳞片
    ctx.strokeStyle = css('#7a4410', 0.3);
    ctx.lineWidth = 0.002;
    ctx.beginPath();
    const pts = this.shinSampled.points;
    for (let i = 2; i < pts.length - 2; i += 3) {
      const a = this.shinSampled.normals[i];
      const ang = Math.atan2(a.y, a.x);
      ctx.moveTo(pts[i].x + Math.cos(ang) * 0.02, pts[i].y + Math.sin(ang) * 0.02);
      ctx.arc(pts[i].x, pts[i].y, 0.02, ang, ang + Math.PI, false);
    }
    ctx.stroke();
    ctx.restore();
    smoothPath(ctx, this.shinPoly, true, 0.9);
    ctx.strokeStyle = 'rgba(90, 50, 15, 0.6)';
    ctx.lineWidth = 0.004;
    ctx.stroke();

    // 膝盖骨
    ellipse(ctx, this.K.x, this.K.y, 0.03, 0.026, kDir);
    ctx.fillStyle = col(shade(PLUMAGE.leg, -0.08));
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 50, 15, 0.45)';
    ctx.lineWidth = 0.003;
    ctx.stroke();

    // 3. 脚蹼
    smoothPath(ctx, this.footPts, true, 1);
    ctx.fillStyle = col(PLUMAGE.leg);
    ctx.fill();
    ctx.save();
    smoothPath(ctx, this.footPts, true, 1);
    ctx.clip();
    // 蹼上的光
    ellipse(ctx, this.P.x + 0.02, this.P.y - 0.03, 0.06, 0.012, this.tilt);
    ctx.fillStyle = css('#ffe6b0', 0.35);
    ctx.fill();
    // 脚趾
    ctx.strokeStyle = css('#7a4410', 0.5);
    ctx.lineWidth = 0.004;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [a, b] of this.toeTips) {
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 0.004, b.x, b.y);
    }
    ctx.stroke();
    ctx.restore();
    smoothPath(ctx, this.footPts, true, 1);
    ctx.strokeStyle = 'rgba(90, 50, 15, 0.6)';
    ctx.lineWidth = 0.004;
    ctx.stroke();

    // 爪尖
    ctx.fillStyle = css('#4a2c10');
    for (const [, b] of this.toeTips) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 0.006, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 踝关节的小鼓包
    ellipse(ctx, this.An.x, this.An.y + 0.004, 0.02, 0.016, this.tilt);
    ctx.fillStyle = col(PLUMAGE.legLight);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 50, 15, 0.4)';
    ctx.lineWidth = 0.0025;
    ctx.stroke();
  }
}

/**
 * Neck.js —— 脖子
 *
 * 鹈鹕的脖子很长，骑在车上时它是整只鸟最「软」的部分：
 * 身体每颠一下，头都要晚半拍才跟上，中间那一段还会再多晃一下。
 *
 * 实现：四个控制点（脖子根、两个中间点、头）过一条 Catmull-Rom 样条，
 * 头和两个中间点各自是一根二维弹簧。中间点的目标位置由根和头插值出来，
 * 并沿法线方向向前后各鼓一点，形成鹈鹕标志性的 S 形。
 * 样条再被采样成一条粗细渐变的「管子」。
 */

import { ANATOMY as A, PLUMAGE } from './anatomy.js';
import { Vec2, lerp, smoothstep } from '../core/math.js';
import { smoothPath, sampleSpline, tube, strip } from '../core/draw.js';
import { SpringVec2 } from '../core/spring.js';
import { css } from '../core/color.js';

export class Neck {
  constructor(pelican) {
    this.p = pelican;
    const N = A.neck;
    this.head = new SpringVec2(N.headRest.x, N.headRest.y, N.headStiffness, N.headDamping);
    this.m1 = new SpringVec2(0.3, -0.5, N.midStiffness, N.midDamping);
    this.m2 = new SpringVec2(0.38, -0.65, N.midStiffness * 1.15, N.midDamping);
    this.base = new Vec2(N.headRest.x, N.headRest.y + 0.45);
    this.ctrl = [new Vec2(), new Vec2(), new Vec2(), new Vec2()];
    this.sampled = null;
    this.tubePoly = null;
    this.widthAt = this.widthAt.bind(this);
    this.tangent = new Vec2(0, -1);
    this.tangentAngle = -Math.PI / 2;
    this.bulge = { active: false, progress: 0, size: 0, duration: 0.5 };
    this.initialized = false;
    this.length = 0.45;
  }

  reset(target) {
    this.initialized = true;
    this.head.snap(target.x, target.y);
    this.m1.snap(target.x - 0.06, target.y + 0.2);
    this.m2.snap(target.x - 0.02, target.y + 0.1);
  }

  /** 打一个吞咽的「咕嘟」：一个鼓包从头根沿脖子滑到胸口 */
  gulp(size = 0.034, duration = 0.5) {
    this.bulge.active = true;
    this.bulge.progress = 0;
    this.bulge.size = size;
    this.bulge.duration = duration;
  }

  /** 给头一个冲量（颠簸、甩头） */
  impulse(x, y) {
    this.head.impulse(x, y);
    this.m1.impulse(x * 0.5, y * 0.5);
    this.m2.impulse(x * 0.8, y * 0.8);
  }

  update(dt, env) {
    const pose = this.p.pose;
    const target = this.p.body.attach.headTarget;
    const base = this.p.body.attach.neckBase;
    if (!this.initialized) this.reset(target);

    const stiff = pose.get('neckStiff');
    const N = A.neck;
    this.head.stiffness = N.headStiffness * stiff;
    this.m1.stiffness = N.midStiffness * stiff;
    this.m2.stiffness = N.midStiffness * 1.15 * stiff;
    this.head.dampingRatio = N.headDamping;

    this.head.set(target.x, target.y);
    this.head.update(dt);
    const H = this.head;

    const dx = H.x - base.x;
    const dy = H.y - base.y;
    const len = Math.hypot(dx, dy) || 1e-4;
    this.length = len;
    const nx = -dy / len;
    const ny = dx / len;
    const bow = N.bowAmount * len * (1 - pose.get('neckExtend'));
    this.m1.set(base.x + dx * 0.36 + nx * bow, base.y + dy * 0.36 + ny * bow).update(dt);
    this.m2.set(base.x + dx * 0.72 - nx * bow, base.y + dy * 0.72 - ny * bow).update(dt);

    this.base.copy(base);
    this.ctrl[0].copy(base);
    this.ctrl[1].set(this.m1.x, this.m1.y);
    this.ctrl[2].set(this.m2.x, this.m2.y);
    this.ctrl[3].set(H.x, H.y);

    this.sampled = sampleSpline(this.ctrl, false, 8, 1);
    this.tubePoly = tube(this.sampled, this.widthAt).polygon;
    const last = this.sampled.tangents[this.sampled.tangents.length - 1];
    this.tangent.copy(last);
    this.tangentAngle = Math.atan2(last.y, last.x);

    if (this.bulge.active) {
      this.bulge.progress += dt / this.bulge.duration;
      if (this.bulge.progress >= 1) this.bulge.active = false;
    }
  }

  /** 脖子在某处的粗细（t: 0 根部 → 1 头部） */
  widthAt(t) {
    const N = A.neck;
    const tt = smoothstep(t);
    let w = lerp(lerp(N.widthRoot, N.widthMid, tt), lerp(N.widthMid, N.widthHead, tt), tt);
    // 喉部下段稍微丰满
    w += 0.02 * Math.sin(Math.PI * Math.min(1, t * 1.4)) * (1 - t);
    if (this.bulge.active) {
      const center = 1 - this.bulge.progress;
      const d = (t - center) / 0.085;
      w += this.bulge.size * Math.exp(-d * d) * Math.sin(Math.PI * Math.min(1, this.bulge.progress * 4));
    }
    return w;
  }

  render(ctx, env) {
    if (!this.sampled) return;
    const poly = this.tubePoly;

    smoothPath(ctx, poly, true, 0.9);
    ctx.fillStyle = css(PLUMAGE.feather);
    ctx.fill();

    ctx.save();
    smoothPath(ctx, poly, true, 0.9);
    ctx.clip();

    // 喉侧的阴影
    const sh = strip(this.sampled, this.widthAt, 0.25, 1.0);
    smoothPath(ctx, sh, true, 0.9);
    ctx.fillStyle = css('#9c7c62', 0.2);
    ctx.fill();

    // 后颈的高光
    const hi = strip(this.sampled, this.widthAt, -0.8, -0.2);
    smoothPath(ctx, hi, true, 0.9);
    ctx.fillStyle = css('#ffffff', 0.4);
    ctx.fill();

    // 脖子下段的几圈羽毛纹
    ctx.strokeStyle = css('#8a6a50', 0.1);
    ctx.lineWidth = 0.0028;
    const pts = this.sampled.points;
    const nrm = this.sampled.normals;
    ctx.beginPath();
    for (let k = 1; k <= 4; k++) {
      const t = 0.08 + k * 0.075;
      const idx = Math.round(t * (pts.length - 1));
      const p = pts[idx];
      const n = nrm[idx];
      const w = this.widthAt(t) * 0.5;
      const segs = 5;
      for (let s = 0; s < segs; s++) {
        const a = lerp(-0.75, 0.75, s / segs);
        const bx = p.x + n.x * w * a;
        const by = p.y + n.y * w * a;
        const r = 0.014;
        const ang = Math.atan2(n.y, n.x) + Math.PI / 2;
        ctx.moveTo(bx + Math.cos(ang) * r, by + Math.sin(ang) * r);
        ctx.arc(bx, by, r, ang, ang + Math.PI, false);
      }
    }
    ctx.stroke();

    ctx.restore();

    // 线稿
    smoothPath(ctx, poly, true, 0.9);
    ctx.strokeStyle = PLUMAGE.outline;
    ctx.lineWidth = 0.006;
    ctx.stroke();
  }
}

/**
 * Wing.js —— 翅膀
 *
 * 鹈鹕没有手，所以翅膀就是它的手臂：肩膀 → 肘 → 腕（抓着车把），用两骨 IK 解出来。
 * 翅膀本身分三层羽毛：
 *   - 次级飞羽：从上臂和前臂的后缘垂下来，白色，短而圆
 *   - 覆羽：翅膀的上表面，带一排排扇贝纹
 *   - 初级飞羽：腕部的「手指」，黑色翼尖。握把时它们像手指一样扣在车把上；
 *     抬起来挥手时则会张开成扇形，每根羽毛都有自己的滞后和抖动
 *
 * 近侧翅膀画在身体之上，远侧翅膀画在身体和车架之后并整体压暗。
 */

import { ANATOMY as A, PLUMAGE, FAR_TINT } from './anatomy.js';
import { Vec2, lerp, clamp, smoothstep } from '../core/math.js';
import { smoothPath, sampleSpline, tube, strip } from '../core/draw.js';
import { solveTwoBone } from '../core/math.js';
import { Spring } from '../core/spring.js';
import { scaleColor, css } from '../core/color.js';
import { drawFeather, scallopRow, featherBase, featherTip } from './feathers.js';

export class Wing {
  constructor(pelican, side = 'near') {
    this.p = pelican;
    this.side = side;
    this.far = side === 'far';
    this.S = new Vec2();
    this.E = new Vec2();
    this.W = new Vec2();
    this.target = new Vec2();
    this.ctrl = [new Vec2(), new Vec2(), new Vec2()];
    this.sampled = null;
    this.corePoly = null;
    this.mode = 'grip';
    this.lift = 0;
    this.time = 0;
    this.foreAngle = 0;
    this.widthAt = this.widthAt.bind(this);
    this.flutterPhase = Math.random() * 6;
    this.primaryAngleOffsets = new Float32Array(A.wing.primaryCount);
    // 抖毛：一根欠阻尼弹簧，让初级飞羽交替上下颤动
    this.flutter = new Spring(0, 210, 0.32);
  }

  /** 抖一抖翅膀上的羽毛 */
  ruffle(strength = 1) {
    this.flutter.impulse(strength * 3);
  }

  widthAt(t) {
    const W = A.wing;
    return t < 0.5
      ? lerp(W.widthShoulder, W.widthElbow, smoothstep(t * 2))
      : lerp(W.widthElbow, W.widthWrist, smoothstep((t - 0.5) * 2));
  }

  update(dt, env) {
    const pose = this.p.pose;
    const body = this.p.body;
    this.time = env.time;
    this.flutter.update(dt);
    this.S.copy(this.far ? body.attach.shoulderFar : body.attach.shoulderNear);
    this.lift = pose.get(this.far ? 'wingFarLift' : 'wingNearLift');
    this.mode = this.p.wingMode[this.side];
    const grip = this.far ? env.gripFar : env.gripNear;

    let mt = null;
    const t = env.time;
    switch (this.mode) {
      case 'ring': {
        const b = env.bellPos;
        const flick = pose.get('wingFlick');
        mt = new Vec2(b.x + 0.012, b.y - 0.03 + flick * 0.03);
        break;
      }
      case 'wave': {
        const amp = pose.get('waveAmp');
        mt = new Vec2(
          this.S.x + 0.02 + Math.sin(t * 6.2) * 0.12 * amp,
          this.S.y - 0.44 + Math.sin(t * 6.2 + 1.2) * 0.035,
        );
        break;
      }
      case 'flap': {
        mt = new Vec2(this.S.x - 0.07, this.S.y - 0.38 + Math.sin(t * 17) * 0.07);
        break;
      }
      case 'point':
        mt = new Vec2(this.S.x + 0.3, this.S.y - 0.18);
        break;
      case 'reach':
        mt = this.p.wingTarget[this.side];
        break;
      default:
        mt = null;
    }
    if (mt) {
      this.target.set(lerp(grip.x, mt.x, this.lift), lerp(grip.y, mt.y, this.lift));
    } else {
      this.target.copy(grip);
    }

    const ik = solveTwoBone(this.S, this.target, A.wing.upper, A.wing.fore, 1);
    this.E.copy(ik.mid);
    this.W.copy(ik.end);
    this.foreAngle = Math.atan2(this.W.y - this.E.y, this.W.x - this.E.x);

    this.ctrl[0].copy(this.S);
    this.ctrl[1].copy(this.E);
    this.ctrl[2].copy(this.W);
    this.sampled = sampleSpline(this.ctrl, false, 9, 1);
    this.corePoly = tube(this.sampled, this.widthAt).polygon;
  }

  render(ctx, env) {
    if (!this.sampled) return;
    const tint = this.far ? FAR_TINT : 1;
    const col = (c) => (tint < 1 ? css(scaleColor(c, tint)) : css(c));
    const outline = this.far ? 'rgba(50, 38, 30, 0.6)' : PLUMAGE.outline;
    const W = A.wing;

    // 1. 次级飞羽：被风吹得向后飘，抖毛时交替颤动
    const { points, normals } = this.sampled;
    const nSec = W.secondaryCount;
    const wind = this.p.behaviors.env ? this.p.behaviors.env.apparentWind : { x: 0, y: 0 };
    const windK = clamp(Math.hypot(wind.x, wind.y) / 6, 0, 1.2);
    for (let i = 0; i < nSec; i++) {
      const u = 0.12 + (0.76 * i) / (nSec - 1);
      const idx = Math.round(u * (points.length - 1));
      const p = points[idx];
      const n = normals[idx];
      const w = this.widthAt(u) * 0.5;
      const bx = p.x + n.x * w * 0.75;
      const by = p.y + n.y * w * 0.75;
      const nAng = Math.atan2(n.y, n.x);
      const shake = this.flutter.v * (i % 2 === 0 ? 0.14 : -0.14);
      const angle = nAng + (i - (nSec - 1) / 2) * 0.07 + 0.08 + windK * 0.3 + shake;
      const len = lerp(0.085, W.secondaryLength, u) * (1 + 0.08 * Math.sin(i * 1.7));
      drawFeather(ctx, bx, by, angle, len, W.secondaryWidth, {
        base: col(PLUMAGE.feather),
        tip: col(PLUMAGE.secondaryTip),
        tipStart: 0.72,
        outline,
        outlineWidth: 0.0035,
        rachis: false,
        curl: 0.18,
        tipRound: 0.9,
      });
    }

    // 2. 翅膀核心（覆羽）
    const poly = this.corePoly;
    smoothPath(ctx, poly, true, 0.9);
    ctx.fillStyle = col(PLUMAGE.feather);
    ctx.fill();

    ctx.save();
    smoothPath(ctx, poly, true, 0.9);
    ctx.clip();
    // 后缘阴影
    const sh = strip(this.sampled, this.widthAt, 0.3, 1.0);
    smoothPath(ctx, sh, true, 0.9);
    ctx.fillStyle = css('#9c7c62', 0.22);
    ctx.fill();
    // 前缘高光
    const hi = strip(this.sampled, this.widthAt, -0.85, -0.25);
    smoothPath(ctx, hi, true, 0.9);
    ctx.fillStyle = css('#ffffff', 0.42);
    ctx.fill();
    // 覆羽的扇贝纹：两排
    scallopRow(ctx, this.sampled, this.widthAt, 1, 0.05, 0.55, 5, 0.017, css('#8a6a50', 0.16), 0.0028);
    scallopRow(ctx, this.sampled, this.widthAt, 1, 0.5, 0.95, 4, 0.014, css('#8a6a50', 0.16), 0.0028);
    scallopRow(ctx, this.sampled, this.widthAt, -1, 0.1, 0.5, 4, 0.013, css('#8a6a50', 0.12), 0.0025);
    ctx.restore();

    // 3. 初级飞羽（黑色的「手指」）
    this.renderPrimaries(ctx, env, col, outline);

    // 4. 腕部的小翼羽
    const alula = this.foreAngle - 2.35 + this.lift * 0.4;
    drawFeather(ctx, this.W.x, this.W.y - 0.01, alula, 0.055, 0.02, {
      base: col(PLUMAGE.feather),
      outline,
      outlineWidth: 0.003,
      rachis: false,
      curl: 0.1,
    });

    // 5. 线稿
    smoothPath(ctx, poly, true, 0.9);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.006;
    ctx.stroke();
  }

  renderPrimaries(ctx, env, col, outline) {
    const W = A.wing;
    const n = W.primaryCount;
    const lift = this.lift;
    const t = env.time;
    const waveAmp = this.p.pose.get('waveAmp');
    // 握把：扣在车把上（向下向前卷）；抬起：张开成扇形（向上向前）
    const gripBase = this.foreAngle + W.gripCurl;
    const liftBase = this.foreAngle - 0.55;
    const base = lerp(gripBase, liftBase, lift);
    const spread = lerp(W.gripSpread, W.liftSpread, lift);
    const feathers = [];
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      const flutter =
        lift > 0.02 ? Math.sin(t * (11 + i * 1.3) + this.flutterPhase + i * 0.9) * 0.09 * lift * (0.4 + waveAmp) : 0;
      const lag = Math.sin(t * 4 + i * 0.5) * 0.02;
      const shake = this.flutter.v * (i % 2 === 0 ? 0.22 : -0.22);
      const angle = base + k * spread + flutter + lag + shake + this.primaryAngleOffsets[i];
      const len = W.primaryLengths[i] * (1 + lift * 0.12);
      const ox = this.W.x - Math.cos(this.foreAngle) * 0.012 * (i - 2);
      const oy = this.W.y - Math.sin(this.foreAngle) * 0.012 * (i - 2);
      feathers.push({ ox, oy, angle, len });
    }
    const curl = lerp(0.22, -0.08, lift);
    // 第一遍：所有白色羽身
    for (let i = n - 1; i >= 0; i--) {
      const f = feathers[i];
      featherBase(ctx, f.ox, f.oy, f.angle, f.len, W.primaryWidth, { base: col(PLUMAGE.feather), outline, outlineWidth: 0.0038, curl });
    }
    // 第二遍：所有黑色羽尖（这样每一根的黑尖都能露出来）
    for (let i = n - 1; i >= 0; i--) {
      const f = feathers[i];
      const info = featherTip(ctx, f.ox, f.oy, f.angle, f.len, W.primaryWidth, 0.42, {
        tip: col(PLUMAGE.primary),
        outline,
        outlineWidth: 0.0038,
        curl: curl * 0.58,
        sheen: this.far ? 0.04 : 0.1,
        rachisColor: 'rgba(255, 255, 255, 0.16)',
      });
      // 黑色羽尖上的一道紫蓝光泽
      ctx.beginPath();
      ctx.ellipse(info.mid.x, info.mid.y, f.len * 0.14, 0.005, f.angle, 0, Math.PI * 2);
      ctx.fillStyle = css(PLUMAGE.primaryHi, this.far ? 0.2 : 0.4);
      ctx.fill();
    }
  }
}

/**
 * Head.js —— 头
 *
 * 头是观众看最多的地方，所以这里的细节最密：
 *   - 头型：一颗略扁的鹅卵石，额头平滑地过渡进喙根
 *   - 眼睛：眼周裸皮、眼白、虹膜、瞳孔、高光、上下眼皮、眉毛
 *   - 眨眼：随机间隔，偶尔连眨两下；眼皮走的是正弦曲线，不是线性
 *   - 视线：有指针时追着指针看，没有时随机扫视
 *   - 转头（yaw）：伪 3D —— 喙变短、眼睛后移，看起来像在回头看镜头
 *   - 冠羽：后脑勺一撮黄色羽毛，每根都是一条角度滞后链，风一吹就抖
 */

import { ANATOMY as A, PLUMAGE, HEAD_TANGENT_WEIGHT } from './anatomy.js';
import { Vec2, HALF_PI, wrapAngle, lerp, clamp, rand } from '../core/math.js';
import { smoothPath, sampleSpline, tube, ellipse, circle, linearGradient } from '../core/draw.js';
import { LagChain, AccelerationTracker } from '../core/spring.js';
import { Repeater } from '../core/timeline.js';
import { css, shade } from '../core/color.js';
import { drawFeather } from './feathers.js';

export class Head {
  constructor(pelican) {
    this.p = pelican;
    this.pos = new Vec2(A.neck.headRest.x, A.neck.headRest.y);
    this.rot = 0;
    this.yaw = 0;
    this.accel = new AccelerationTracker(0.3);
    this.lid = 0;
    this.blinkT = -1;
    this.pendingDouble = false;
    this.blinks = new Repeater(A.blinkInterval[0], A.blinkInterval[1], false);
    this.saccades = new Repeater(A.saccadeInterval[0], A.saccadeInterval[1], true);
    this.saccadeTarget = new Vec2(0, 0.1);
    this.outline = A.head.outline.map((p) => p.clone());
    this.crest = [];
    this.crestPts = [];
    this.crestWind = [];
    const n = A.head.crestCount;
    for (let i = 0; i < n; i++) {
      const len = A.head.crestLengths[i];
      this.crest.push(new LagChain(3, len / 3, 140 - i * 10, 0.5));
      this.crestPts.push([new Vec2(), new Vec2(), new Vec2(), new Vec2()]);
      this.crestWind.push(0);
    }
    this.crestRoot = new Vec2();
    this._tmp = new Vec2();
  }

  /** 头局部坐标 → 鹈鹕局部坐标 */
  toWorld(x, y, out = new Vec2()) {
    const c = Math.cos(this.rot);
    const s = Math.sin(this.rot);
    out.x = this.pos.x + x * c - y * s;
    out.y = this.pos.y + x * s + y * c;
    return out;
  }

  /** 鹈鹕局部 → 头局部（向量） */
  toLocalVec(x, y, out = new Vec2()) {
    const c = Math.cos(this.rot);
    const s = Math.sin(this.rot);
    out.x = x * c + y * s;
    out.y = -x * s + y * c;
    return out;
  }

  blink(double = false) {
    if (this.blinkT < 0) this.blinkT = 0;
    if (double) this.pendingDouble = true;
  }

  update(dt, env) {
    const pose = this.p.pose;
    const neck = this.p.neck;
    this.pos.set(neck.head.x, neck.head.y);
    this.accel.update(this.pos.x, this.pos.y, dt);

    // 朝向：脖子末端切线 × 权重 + 俯仰 + 点头；理羽等行为可以给定绝对朝向
    const rel = wrapAngle(neck.tangentAngle + HALF_PI);
    let rot = rel * HEAD_TANGENT_WEIGHT + 0.02 + pose.get('headTilt') + pose.get('nod');
    const aimW = pose.get('headAimW');
    rot = lerp(rot, pose.get('headAim'), aimW);
    this.rot = rot;
    this.yaw = clamp(pose.get('headYaw') + pose.get('lookAtCam') * 0.45, -0.7, 0.7);

    // 眨眼
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const d = A.blinkDuration;
      if (this.blinkT >= d) {
        if (this.pendingDouble) {
          this.pendingDouble = false;
          this.blinkT = 0;
        } else {
          this.blinkT = -1;
          this.lid = 0;
        }
      } else {
        this.lid = Math.sin(Math.PI * clamp(this.blinkT / d, 0, 1));
      }
    }
    if (this.blinks.update(dt)) this.blink(Math.random() < 0.22);

    // 视线
    let px = 0;
    let py = 0;
    const pointer = env.pointerLocal;
    if (pointer && !env.gazeLock) {
      const eye = this.toWorld(A.head.eye.x, A.head.eye.y, this._tmp);
      const dx = pointer.x - eye.x;
      const dy = pointer.y - eye.y;
      const l = Math.hypot(dx, dy) || 1e-6;
      const k = clamp(l / 1.1, 0, 1);
      px = (dx / l) * k;
      py = (dy / l) * k;
    } else {
      if (this.saccades.update(dt)) {
        this.saccadeTarget.set(rand(-0.7, 0.7), rand(-0.35, 0.45));
      }
      px = this.saccadeTarget.x;
      py = this.saccadeTarget.y;
    }
    const cam = pose.get('lookAtCam');
    pose.set('pupilX', px * (1 - cam));
    pose.set('pupilY', py * (1 - cam * 0.5));

    // 冠羽
    const root = A.head.crestRoot;
    this.toWorld(root.x, root.y, this.crestRoot);
    const raise = pose.get('crestRaise');
    const wind = env.apparentWind;
    const windMag = Math.hypot(wind.x, wind.y);
    const n = this.crest.length;
    for (let i = 0; i < n; i++) {
      const chain = this.crest[i];
      const k = i - (n - 1) / 2;
      const baseAngle = A.head.crestAngle + this.rot + k * A.head.crestSpread - raise * 0.42;
      chain.setRoot(baseAngle);
      // 风：把羽毛往风向吹，再叠一点高频抖动
      const windAngle = Math.atan2(wind.y, wind.x);
      const flutter = Math.sin(env.time * (9 + windMag * 1.5) + i * 1.3) * 0.06 * clamp(windMag / 6, 0, 1);
      for (let s = 0; s < 3; s++) {
        const lag = wrapAngle(windAngle - chain.angles[s]) * 0.05 * clamp(windMag / 5, 0, 1) * (s + 1);
        chain.setBend(s, lag + flutter * (s + 1) * 0.6 - raise * 0.05);
      }
      chain.update(dt);
      chain.computePoints(this.crestRoot, this.crestPts[i]);
    }
  }

  render(ctx, env) {
    this.renderCrest(ctx, env);

    const { pos, rot } = this;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(rot);
    const yaw = this.yaw;

    // 头型（转头时稍微变宽一点，制造一点立体感）
    ctx.save();
    ctx.scale(1 + Math.abs(yaw) * 0.12, 1);
    smoothPath(ctx, this.outline, true, 1);
    ctx.fillStyle = css(PLUMAGE.feather);
    ctx.fill();
    ctx.save();
    ctx.clip();
    // 头顶高光
    ellipse(ctx, -0.015, -0.062, 0.075, 0.026, -0.15);
    ctx.fillStyle = css('#ffffff', 0.5);
    ctx.fill();
    // 下巴阴影
    ellipse(ctx, 0.015, 0.075, 0.08, 0.022, 0.1);
    ctx.fillStyle = css('#9c7c62', 0.22);
    ctx.fill();
    // 后脑勺的羽毛纹：三排小扇贝
    ctx.strokeStyle = css('#8a6a50', 0.11);
    ctx.lineWidth = 0.0025;
    ctx.beginPath();
    for (let r = 0; r < 3; r++) {
      const cy = -0.038 + r * 0.026;
      const cols = r === 1 ? 3 : 2;
      for (let c = 0; c < cols; c++) {
        const cx = -0.072 + c * 0.026 + (r % 2) * 0.013;
        ctx.moveTo(cx + 0.012, cy);
        ctx.arc(cx, cy, 0.012, 0, Math.PI, false);
      }
    }
    ctx.stroke();
    ctx.restore();
    smoothPath(ctx, this.outline, true, 1);
    ctx.strokeStyle = PLUMAGE.outline;
    ctx.lineWidth = 0.0055;
    ctx.stroke();
    ctx.restore();

    // 眼周裸皮（转向镜头时眼睛往后移）
    const eyeX = A.head.eye.x - yaw * 0.028;
    const eyeY = A.head.eye.y;
    const skin = A.head.skinRadius;
    ellipse(ctx, eyeX, eyeY, skin, skin * 0.92, 0);
    ctx.fillStyle = css(PLUMAGE.skin);
    ctx.fill();
    ellipse(ctx, eyeX + 0.004, eyeY + 0.003, skin * 0.8, skin * 0.74, 0);
    ctx.fillStyle = css(shade(PLUMAGE.skin, -0.08), 0.6);
    ctx.fill();

    this.renderEye(ctx, env, eyeX, eyeY);
    this.renderBrow(ctx, env, eyeX, eyeY);

    ctx.restore();
  }

  renderEye(ctx, env, ex, ey) {
    const expr = this.p.expression.current;
    const r = A.head.eyeRadius;
    const irisR = A.head.irisRadius;
    const pupilR = A.head.pupilRadius * (expr.pupilScale ?? 1);
    const px = this.p.pose.get('pupilX');
    const py = this.p.pose.get('pupilY');
    const open = clamp(expr.eyeOpen - this.lid, 0, 1.2);
    const squint = expr.squint;
    const upperCover = clamp(1 - open, 0, 1);
    const lowerCover = clamp(squint * 0.75, 0, 0.8);

    ctx.save();
    circle(ctx, ex, ey, r);
    ctx.clip();

    // 眼白
    ctx.fillStyle = css(PLUMAGE.eyeWhite);
    ctx.fillRect(ex - r, ey - r, r * 2, r * 2);
    // 眼白上部的淡阴影（眼窝）
    ctx.fillStyle = css('#9c7c62', 0.18);
    ctx.fillRect(ex - r, ey - r, r * 2, r * 0.55);

    // 虹膜
    const ix = ex + px * (r - irisR) * 0.85;
    const iy = ey + py * (r - irisR) * 0.85 + 0.002;
    circle(ctx, ix, iy, irisR);
    ctx.fillStyle = css(PLUMAGE.irisDark);
    ctx.fill();
    circle(ctx, ix, iy - 0.002, irisR * 0.82);
    const ig = linearGradient(ctx, ix, iy - irisR, ix, iy + irisR, [
      [0, css(shade(PLUMAGE.iris, 0.25))],
      [0.6, css(PLUMAGE.iris)],
      [1, css(shade(PLUMAGE.iris, -0.3))],
    ]);
    ctx.fillStyle = ig;
    ctx.fill();

    // 瞳孔
    circle(ctx, ix + px * 0.002, iy + py * 0.002, pupilR);
    ctx.fillStyle = css(PLUMAGE.pupil);
    ctx.fill();

    // 高光：一大一小
    circle(ctx, ix - irisR * 0.42, iy - irisR * 0.45, r * 0.19);
    ctx.fillStyle = css('#ffffff', 0.92);
    ctx.fill();
    circle(ctx, ix + irisR * 0.3, iy + irisR * 0.35, r * 0.08);
    ctx.fillStyle = css('#ffffff', 0.6);
    ctx.fill();

    // 上眼皮
    if (upperCover > 0.001) {
      const ly = ey - r + upperCover * r * 2;
      ctx.beginPath();
      ctx.moveTo(ex - r, ly - 0.004);
      ctx.quadraticCurveTo(ex, ly + 0.006, ex + r, ly - 0.004);
      ctx.lineTo(ex + r, ey - r - 0.01);
      ctx.lineTo(ex - r, ey - r - 0.01);
      ctx.closePath();
      ctx.fillStyle = css(shade(PLUMAGE.feather, -0.05));
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ex - r, ly - 0.004);
      ctx.quadraticCurveTo(ex, ly + 0.007, ex + r, ly - 0.004);
      ctx.strokeStyle = 'rgba(74, 56, 44, 0.6)';
      ctx.lineWidth = 0.0045;
      ctx.stroke();
    }
    // 下眼皮（眯眼）
    if (lowerCover > 0.001) {
      const ly = ey + r - lowerCover * r * 1.6;
      ctx.beginPath();
      ctx.moveTo(ex - r, ly + 0.004);
      ctx.quadraticCurveTo(ex, ly - 0.005, ex + r, ly + 0.004);
      ctx.lineTo(ex + r, ey + r + 0.01);
      ctx.lineTo(ex - r, ey + r + 0.01);
      ctx.closePath();
      ctx.fillStyle = css(shade(PLUMAGE.feather, -0.03));
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ex - r, ly + 0.004);
      ctx.quadraticCurveTo(ex, ly - 0.006, ex + r, ly + 0.004);
      ctx.strokeStyle = 'rgba(74, 56, 44, 0.5)';
      ctx.lineWidth = 0.004;
      ctx.stroke();
    }
    ctx.restore();

    // 完全闭上时画一条弧线：开心是 ⌒，困倦是 ︶
    if (upperCover > 0.97) {
      const happy = (expr.smile ?? 0) > 0.25;
      ctx.beginPath();
      if (happy) {
        ctx.moveTo(ex - r * 0.9, ey + r * 0.1);
        ctx.quadraticCurveTo(ex, ey - r * 0.7, ex + r * 0.9, ey + r * 0.1);
      } else {
        ctx.moveTo(ex - r * 0.9, ey - r * 0.05);
        ctx.quadraticCurveTo(ex, ey + r * 0.5, ex + r * 0.9, ey - r * 0.05);
      }
      ctx.strokeStyle = PLUMAGE.outlineStrong;
      ctx.lineWidth = 0.006;
      ctx.lineCap = 'round';
      ctx.stroke();
      return;
    }

    // 眼圈
    circle(ctx, ex, ey, r);
    ctx.strokeStyle = css('#5a4030', 0.55);
    ctx.lineWidth = 0.003;
    ctx.stroke();
  }

  renderBrow(ctx, env, ex, ey) {
    const expr = this.p.expression.current;
    const brow = expr.brow ?? 0;
    const r = A.head.eyeRadius;
    const y0 = ey - r - 0.012;
    ctx.beginPath();
    ctx.moveTo(ex - 0.03, y0 + brow * 0.014);
    ctx.quadraticCurveTo(ex, y0 - 0.006 - brow * 0.004, ex + 0.028, y0 - brow * 0.012);
    ctx.strokeStyle = css('#4a3628', 0.55);
    ctx.lineWidth = 0.005;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  renderCrest(ctx, env) {
    const n = this.crest.length;
    for (let i = n - 1; i >= 0; i--) {
      const pts = this.crestPts[i];
      const len = A.head.crestLengths[i];
      const sampled = sampleSpline(pts, false, 4, 1);
      const w0 = 0.024 - i * 0.003;
      const poly = tube(sampled, (t) => lerp(w0, 0.005, t * t)).polygon;
      smoothPath(ctx, poly, true, 0.9);
      ctx.fillStyle = css(i % 2 === 0 ? PLUMAGE.crest : shade(PLUMAGE.crest, -0.08));
      ctx.fill();
      ctx.strokeStyle = css('#8a6a1e', 0.55);
      ctx.lineWidth = 0.0035;
      ctx.stroke();
      // 羽干
      const tip = pts[3];
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(tip.x, tip.y);
      ctx.strokeStyle = css('#8a6a1e', 0.35);
      ctx.lineWidth = 0.002;
      ctx.stroke();
    }
  }
}

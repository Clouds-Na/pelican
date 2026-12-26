/**
 * Beak.js —— 喙与喉囊
 *
 * 鹈鹕之所以是鹈鹕，全在这张嘴上。它由三层组成：
 *   1. 上喙：又长又扁，尖端有一个小钩（ nail ），张嘴时会微微上抬
 *   2. 下颌：两根细骨（ rami ）从铰链伸到尖端
 *   3. 喉囊：挂在两根下颌骨之间的一层皮，能装下一条鱼
 *
 * 喉囊的「果冻感」来自 SagChain：每个点的下垂量受头部加速度驱动，
 * 头往上一顶，皮就往下坠；头往下一顿，皮就荡起来。装了鱼以后更沉、坠得更深。
 */

import { ANATOMY as A, PLUMAGE } from './anatomy.js';
import { Vec2, clamp, lerp, smoothstep } from '../core/math.js';
import { smoothPath, curveThrough, linearGradient, ellipse, polygon } from '../core/draw.js';
import { Spring, SagChain } from '../core/spring.js';
import { css, shade } from '../core/color.js';
import { drawFishSilhouette } from './Fish.js';

export class Beak {
  constructor(pelican) {
    this.p = pelican;
    this.jaw = new Spring(0, 190, 0.42);
    this.jaw.min = 0;
    this.jaw.max = 1.15;
    this.sag = new SagChain(A.beak.chainPoints, 120, 260);
    this.sag.gain = 0.0048;
    this.sag.damping = 5;
    this.angle = 0;
    this.upperRot = 0;
    this.held = null;
    this.inPouch = null;
    this.fullness = 0;
    this.chainPts = Array.from({ length: A.beak.chainPoints }, () => new Vec2());
    this.jawLine = [new Vec2(), new Vec2(), new Vec2(), new Vec2()];
    this.tipPos = new Vec2();
    this.hingePos = new Vec2();
    this.d = new Vec2();
  }

  get open() {
    return clamp(this.jaw.v, 0, 1.15);
  }

  /** 翘起嘴角（开心） */
  get smile() {
    return this.p.expression.current.smile ?? 0;
  }

  holdFish(fish) {
    this.held = fish;
    fish.state = 'beak';
  }

  dropToPouch() {
    if (!this.held) return false;
    this.inPouch = this.held;
    this.inPouch.state = 'pouch';
    this.held = null;
    this.sag.kick(0.45, 1.4, 0.35);
    return true;
  }

  /** 吞下去：喉囊变瘪，脖子鼓起一个包往下滑 */
  swallow() {
    if (!this.inPouch) return false;
    const fish = this.inPouch;
    this.inPouch = null;
    this.sag.kick(0.3, -1.2, 0.3);
    this.p.neck.gulp(0.03 + fish.size * 0.02, 0.55);
    return true;
  }

  /** 戳喉囊 */
  jiggle(strength = 1) {
    this.sag.kick(0.5, strength, 0.35);
  }

  update(dt, env) {
    const pose = this.p.pose;
    const head = this.p.head;
    const expr = this.p.expression.current;
    const t = env.time;

    // 目标张嘴度 = 行为 + 表情 + 喘气 + 咀嚼（表情只占很小的权重，免得平时嘴缝总是开着）
    const pant = pose.get('pant');
    const chew = pose.get('chew');
    const pantOsc = pant > 0.01 ? (0.09 + 0.07 * Math.sin(t * 7.2)) * pant : 0;
    const chewOsc = chew > 0.01 ? Math.abs(Math.sin(t * 9.5)) * 0.13 * chew : 0;
    const talk = this.p.behaviors.talkOsc;
    this.jaw.target = clamp(pose.get('beakOpen') + (expr.beakOpen || 0) * 0.4 + pantOsc + chewOsc + talk, 0, 1.15);
    this.jaw.update(dt);
    this.angle = this.open * A.beak.maxOpen;
    this.upperRot = -this.open * 0.11;

    // 喉囊饱满度平滑过渡
    const targetFull = this.inPouch ? 1 : 0;
    this.fullness += (targetFull - this.fullness) * (1 - Math.exp(-8 * dt));

    const loose = pose.get('pouchLoose');
    const sagAmp =
      A.beak.restSag * (1 - 0.32 * this.open) * (1 + loose * 0.6) + A.beak.fullSag * this.fullness;
    this.sag.setRest(
      (u) => Math.pow(Math.sin(Math.PI * u), 0.72) * sagAmp,
      () => -0.004,
      () => A.beak.maxSag,
    );

    // 头部加速度 → 头局部 → 下颌局部（只取垂直于下颌的分量）
    const hl = head.toLocalVec(head.accel.ax, head.accel.ay, this.d);
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    const jawY = -hl.x * s + hl.y * c;
    this.sag.inertial = -jawY;

    this.sag.update(dt);

    // 几何：下颌线与喉囊链
    const B = A.beak;
    const dx = B.tip.x - B.hinge.x;
    const dy = B.tip.y - B.hinge.y;
    this.d.set(dx, dy);
    const n = this.chainPts.length;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const lx = dx * u;
      const ly = dy * u + this.sag.s[i];
      const pt = this.chainPts[i];
      pt.x = B.hinge.x + lx * c - ly * s;
      pt.y = B.hinge.y + lx * s + ly * c;
    }
    for (let i = 0; i < this.jawLine.length; i++) {
      const u = i / (this.jawLine.length - 1);
      const lx = dx * u;
      const ly = dy * u;
      const pt = this.jawLine[i];
      pt.x = B.hinge.x + lx * c - ly * s;
      pt.y = B.hinge.y + lx * s + ly * c;
    }
    this.tipPos.copy(this.chainPts[n - 1]);
    this.hingePos.copy(this.chainPts[0]);
  }

  /** 喙尖在鹈鹕局部坐标里的位置（气泡 / 音符挂这里） */
  tipWorld(out = new Vec2()) {
    return this.p.head.toWorld(this.tipPos.x, this.tipPos.y, out);
  }

  render(ctx, env) {
    const head = this.p.head;
    const B = A.beak;
    ctx.save();
    ctx.translate(head.pos.x, head.pos.y);
    ctx.rotate(head.rot);
    const cosYaw = Math.cos(head.yaw);
    if (cosYaw < 0.98) ctx.scale(cosYaw, 1);

    const open = this.open;
    const chin = B.chin;

    // 1. 口腔（张得比较大时才可见）
    if (open > 0.1) {
      const U = B.upper;
      ctx.beginPath();
      ctx.moveTo(B.hinge.x, B.hinge.y);
      for (let i = U.length - 1; i >= 5; i--) ctx.lineTo(U[i].x, U[i].y - 0.004);
      for (let i = this.chainPts.length - 1; i >= 0; i--) ctx.lineTo(this.chainPts[i].x, this.chainPts[i].y);
      ctx.closePath();
      ctx.fillStyle = css(PLUMAGE.mouth);
      ctx.fill();
      // 舌头
      if (open > 0.12) {
        const c = Math.cos(this.angle);
        const s = Math.sin(this.angle);
        const tx = B.hinge.x + (0.075 * c - 0.012 * s);
        const ty = B.hinge.y + (0.075 * s + 0.012 * c);
        ellipse(ctx, tx, ty, 0.05, 0.014, this.angle + 0.05);
        ctx.fillStyle = css(PLUMAGE.tongue);
        ctx.fill();
      }
    }

    // 2. 喉囊
    this.renderPouch(ctx, env);

    // 3. 远侧下颌骨（张嘴时在近侧那根的后面露出来）
    if (open > 0.08) {
      ctx.beginPath();
      ctx.moveTo(B.hinge.x - 0.004, B.hinge.y - 0.012);
      ctx.lineTo(this.tipPos.x - 0.004, this.tipPos.y - 0.014);
      ctx.strokeStyle = css(shade(PLUMAGE.ramus, -0.25));
      ctx.lineWidth = 0.011;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // 4. 近侧下颌骨：沿直线颌线的一根细骨，根部粗、尖端细，喉囊从它的下缘垂下去
    this.renderRamus(ctx);
    void curveThrough;

    // 5. 叼着的鱼
    if (this.held) {
      const c = Math.cos(this.angle);
      const s = Math.sin(this.angle);
      const fx = B.hinge.x + (0.25 * c - 0.01 * s);
      const fy = B.hinge.y + (0.25 * s + 0.01 * c);
      this.held.render(ctx, fx, fy, head.rot + this.angle + 0.55, 1);
    }

    // 6. 上喙
    this.renderUpper(ctx, env);

    ctx.restore();
  }

  renderRamus(ctx) {
    const jl = this.jawLine;
    const dx = jl[3].x - jl[0].x;
    const dy = jl[3].y - jl[0].y;
    const len = Math.hypot(dx, dy) || 1e-6;
    // 法线朝向喉囊一侧（下）
    const nx = -dy / len;
    const ny = dx / len;
    const w0 = 0.012;
    const w1 = 0.005;
    ctx.beginPath();
    ctx.moveTo(jl[0].x - nx * w0 * 0.55, jl[0].y - ny * w0 * 0.55);
    ctx.lineTo(jl[3].x - nx * w1 * 0.5, jl[3].y - ny * w1 * 0.5);
    ctx.lineTo(jl[3].x + nx * w1, jl[3].y + ny * w1);
    ctx.lineTo(jl[0].x + nx * w0, jl[0].y + ny * w0);
    ctx.closePath();
    ctx.fillStyle = css(PLUMAGE.ramus);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 60, 20, 0.55)';
    ctx.lineWidth = 0.0035;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // 上缘的一道高光
    ctx.beginPath();
    ctx.moveTo(jl[0].x - nx * w0 * 0.2, jl[0].y - ny * w0 * 0.2);
    ctx.lineTo(jl[3].x - nx * w1 * 0.15, jl[3].y - ny * w1 * 0.15);
    ctx.strokeStyle = css(shade(PLUMAGE.ramus, 0.4), 0.75);
    ctx.lineWidth = 0.003;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  renderPouch(ctx, env) {
    const B = A.beak;
    const chain = this.chainPts;
    const smile = this.smile;
    const lift = smile * 0.012;

    ctx.beginPath();
    ctx.moveTo(B.chin.x, B.chin.y);
    ctx.lineTo(chain[0].x, chain[0].y - lift);
    curveThrough(ctx, chain);
    for (let i = this.jawLine.length - 2; i >= 1; i--) ctx.lineTo(this.jawLine[i].x, this.jawLine[i].y);
    ctx.lineTo(B.hinge.x, B.hinge.y - lift);
    ctx.closePath();

    const g = linearGradient(ctx, B.hinge.x, B.hinge.y, B.hinge.x + 0.1, B.hinge.y + 0.22, [
      [0, css(PLUMAGE.pouchLight)],
      [0.35, css(PLUMAGE.pouch)],
      [1, css(PLUMAGE.pouchDark)],
    ]);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // 里面的鱼：一条模糊的影子
    if (this.inPouch || this.fullness > 0.05) {
      const a = this.fullness;
      const c = Math.cos(this.angle);
      const s = Math.sin(this.angle);
      const fx = B.hinge.x + 0.2 * c - 0.085 * s;
      const fy = B.hinge.y + 0.2 * s + 0.085 * c + this.sag.at(0.45) * 0.2;
      drawFishSilhouette(ctx, fx, fy, this.angle + 0.25, 0.2, css('#3a4a5c', 0.32 * a), env.time);
    }

    // 上部受光
    ellipse(ctx, B.hinge.x + 0.16, B.hinge.y + 0.035 + this.angle * 0.1, 0.14, 0.02, this.angle + 0.05);
    ctx.fillStyle = css(PLUMAGE.pouchLight, 0.55);
    ctx.fill();

    // 下缘更深
    ctx.strokeStyle = css('#a85a2c', 0.22);
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(chain[1].x, chain[1].y - 0.01);
    curveThrough(ctx, chain.slice(1, chain.length - 1));
    ctx.stroke();

    // 皮肤的纹路：从铰链向前呈放射状
    const stretch = clamp(this.open * 1.5 + this.fullness * 0.8 - 0.2, 0, 1);
    if (stretch > 0.02) {
      ctx.strokeStyle = css('#a85a2c', 0.28 * stretch);
      ctx.lineWidth = 0.0035;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const u = 0.25 + k * 0.18;
        const pt = chain[Math.round(u * (chain.length - 1))];
        ctx.moveTo(B.hinge.x + 0.01, B.hinge.y + 0.005);
        ctx.quadraticCurveTo(
          B.hinge.x + 0.08,
          B.hinge.y + 0.02 + k * 0.008,
          lerp(B.hinge.x, pt.x, 0.92),
          lerp(B.hinge.y, pt.y, 0.92),
        );
      }
      ctx.stroke();
    }
    ctx.restore();

    // 线稿
    ctx.beginPath();
    ctx.moveTo(B.chin.x, B.chin.y);
    ctx.lineTo(chain[0].x, chain[0].y - lift);
    curveThrough(ctx, chain);
    ctx.strokeStyle = PLUMAGE.outline;
    ctx.lineWidth = 0.005;
    ctx.stroke();
  }

  renderUpper(ctx, env) {
    const B = A.beak;
    const U = B.upper;
    ctx.save();
    ctx.translate(B.hinge.x, B.hinge.y);
    ctx.rotate(this.upperRot);
    ctx.translate(-B.hinge.x, -B.hinge.y);

    smoothPath(ctx, U, true, 1);
    const g = linearGradient(ctx, U[0].x, U[0].y, U[4].x, U[4].y + 0.05, [
      [0, css(PLUMAGE.beakLight)],
      [0.3, css(PLUMAGE.beak)],
      [0.75, css(PLUMAGE.beak)],
      [1, css(PLUMAGE.beakDark)],
    ]);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    smoothPath(ctx, U, true, 1);
    ctx.clip();

    // 喙脊高光
    ctx.beginPath();
    ctx.moveTo(U[0].x, U[0].y);
    for (let i = 1; i <= 4; i++) ctx.lineTo(U[i].x, U[i].y);
    for (let i = 4; i >= 0; i--) ctx.lineTo(U[i].x, U[i].y + 0.022);
    ctx.closePath();
    ctx.fillStyle = css('#fff1b8', 0.45);
    ctx.fill();

    // 下缘阴影
    ctx.beginPath();
    ctx.moveTo(U[10].x, U[10].y);
    for (let i = 9; i >= 5; i--) ctx.lineTo(U[i].x, U[i].y);
    for (let i = 5; i <= 10; i++) ctx.lineTo(U[i].x, U[i].y - 0.014);
    ctx.closePath();
    ctx.fillStyle = css('#9a5512', 0.26);
    ctx.fill();

    // 纵向纹理
    ctx.strokeStyle = css('#9a5512', 0.2);
    ctx.lineWidth = 0.0025;
    ctx.beginPath();
    ctx.moveTo(0.1, -0.012);
    ctx.quadraticCurveTo(0.3, -0.008, 0.5, 0.02);
    ctx.moveTo(0.1, -0.026);
    ctx.quadraticCurveTo(0.3, -0.024, 0.48, 0.004);
    ctx.stroke();

    // 尖端的钩
    ctx.beginPath();
    ctx.moveTo(0.47, -0.028);
    ctx.quadraticCurveTo(0.56, 0.01, 0.512, 0.052);
    ctx.lineTo(0.44, 0.036);
    ctx.closePath();
    ctx.fillStyle = css(PLUMAGE.beakTip);
    ctx.fill();
    ctx.restore();

    // 鼻孔
    ctx.strokeStyle = css('#8a4a10', 0.55);
    ctx.lineWidth = 0.003;
    ctx.beginPath();
    ctx.moveTo(0.105, -0.018);
    ctx.lineTo(0.15, -0.014);
    ctx.moveTo(0.112, -0.006);
    ctx.lineTo(0.15, -0.002);
    ctx.stroke();

    // 线稿
    smoothPath(ctx, U, true, 1);
    ctx.strokeStyle = 'rgba(100, 55, 15, 0.6)';
    ctx.lineWidth = 0.0048;
    ctx.stroke();
    ctx.restore();
  }
}

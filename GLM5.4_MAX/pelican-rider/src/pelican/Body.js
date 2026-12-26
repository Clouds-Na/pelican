/**
 * Body.js —— 躯干
 *
 * 身体是一个用 Catmull-Rom 样条闭合的「梨形」：
 * 后面圆（屁股坐在座垫上），前面收窄（胸口）。它带着所有附件一起动：
 * 脖子根、两个肩、两个髋、尾根都在 body-local 坐标里定义，每帧经过 Transform 变换。
 *
 * 躯干自己的动画：
 *   - 前倾 lean（冲刺时压低、滑行时坐直）
 *   - 随踏板的起伏（每圈两次）与左右摆（每圈一次）
 *   - 呼吸
 *   - 颠簸时的挤压 / 拉伸（squash & stretch）
 *   - 肚子的果冻抖动（SagChain）
 */

import { ANATOMY as A, PLUMAGE } from './anatomy.js';
import { Transform, Vec2 } from '../core/math.js';
import { smoothPath, linearGradient, ellipse } from '../core/draw.js';
import { SagChain, Spring } from '../core/spring.js';
import { css } from '../core/color.js';
import { scallopGrid } from './feathers.js';

const CENTROID = new Vec2(0.03, -0.19);

export class Body {
  constructor(pelican) {
    this.p = pelican;
    this.xf = new Transform();
    this.base = A.body.outline;
    this.outline = this.base.map((p) => p.clone());
    this.rest = this.base.map((p) => p.clone());
    this.attach = {
      neckBase: new Vec2(),
      shoulderNear: new Vec2(),
      shoulderFar: new Vec2(),
      hipNear: new Vec2(),
      hipFar: new Vec2(),
      tailRoot: new Vec2(),
      backTop: new Vec2(),
      bellyBottom: new Vec2(),
      chestFront: new Vec2(),
      headTarget: new Vec2(),
    };
    this.squash = new Spring(0, 220, 0.45);
    // 抖毛：一根欠阻尼弹簧，数值为正时全身轮廓向外「炸」一点
    this.fluff = new Spring(0, 240, 0.3);
    this.belly = new SagChain(6, 70, 120);
    this.belly.setRest(() => 0, () => -0.006, () => 0.045);
    this.belly.gain = 0.0004;
    this.breath = 0;
    this.time = 0;
    this.bob = 0;
    this.rotation = 0;
    this.bounds = { x: -0.3, y: -0.42, w: 0.65, h: 0.47 };
  }

  /** 颠簸 / 被戳：整个身体「duang」一下 */
  kick(amount) {
    this.squash.impulse(amount);
    this.belly.kick(0.5, amount * 0.25, 0.5);
  }

  /** 抖毛：羽毛炸开、身体左右迅速颤几下 */
  ruffle(strength = 1) {
    this.fluff.impulse(strength * 2.2);
    this.squash.impulse(strength * 0.4);
  }

  reset() {
    this.squash.snap(0);
    this.fluff.snap(0);
    this.belly.reset();
  }

  update(dt, env) {
    const pose = this.p.pose;
    this.time = env.time;
    const crank = env.crankAngle;
    const effort = env.pedalEffort;
    const pedaling = 1 - pose.get('coasting');
    const bobAmp = pose.get('bobAmp');
    const swayAmp = pose.get('bodySway');

    // 呼吸：越放松越明显
    this.breath += dt * pose.get('breatheRate');
    const breathe = Math.sin(this.breath * 2.1) * 0.011 * (1.1 - effort * 0.6);

    // 随踏板的起伏与摇摆
    const bob = Math.sin(crank * 2) * 0.012 * bobAmp * (0.3 + effort) * pedaling;
    const sway = Math.sin(crank) * 0.03 * swayAmp * (0.2 + effort) * pedaling;
    this.bob = bob + env.bodyLift;
    const lean = pose.get('lean') + env.leanExtra;
    this.rotation = lean + sway;

    this.squash.update(dt);
    this.fluff.update(dt);
    const q = this.squash.v;
    const fluff = Math.max(0, this.fluff.v) * 0.014;
    // 抖毛时的快速左右颤动
    const shiver = this.fluff.v * Math.sin(env.time * 70) * 0.004;

    const xf = this.xf;
    xf.px = A.body.pivot.x;
    xf.py = A.body.pivot.y;
    xf.rotation = this.rotation;
    xf.x = shiver;
    xf.y = this.bob;
    xf.sx = 1 + q + fluff;
    xf.sy = 1 - q + breathe + fluff;
    xf.freeze();

    // 轮廓：抖毛时每一片羽毛都向外支棱起来，胸口做扇贝边，肚子做果冻
    const chest = A.body.chestIndices;
    const ruffled = Math.max(0, this.fluff.v) * 0.02;
    for (let k = 0; k < this.base.length; k++) {
      const b = this.base[k];
      const nx = b.x - CENTROID.x;
      const ny = b.y - CENTROID.y;
      const l = Math.hypot(nx, ny) || 1;
      const dir = k % 2 === 0 ? 1 : -1;
      this.rest[k].set(
        b.x + (nx / l) * (ruffled * (0.6 + 0.4 * dir)),
        b.y + (ny / l) * (ruffled * (0.6 + 0.4 * dir)),
      );
    }
    for (let k = 0; k < chest.length; k++) {
      const idx = chest[k];
      const dir = k % 2 === 0 ? 1 : -1;
      const b = this.base[idx];
      const nx = b.x - CENTROID.x;
      const ny = b.y - CENTROID.y;
      const l = Math.hypot(nx, ny) || 1;
      this.rest[idx].x += (nx / l) * dir * 0.0065;
      this.rest[idx].y += (ny / l) * dir * 0.0065;
    }
    // 肚子加速度驱动
    this.belly.inertial = env.bodyAccelY;
    this.belly.update(dt);
    const bellyIdx = A.body.bellyIndices;
    for (let k = 0; k < bellyIdx.length; k++) {
      const idx = bellyIdx[k];
      const s = this.belly.s[k + 1];
      this.rest[idx].y += s;
    }
    for (let i = 0; i < this.base.length; i++) {
      const r = this.rest[i];
      this.outline[i].set(r.x, r.y);
      xf.apply(r.x, r.y, this.outline[i]);
    }

    // 附件
    const a = this.attach;
    xf.apply(A.body.neckBase.x, A.body.neckBase.y, a.neckBase);
    xf.apply(A.body.shoulderNear.x, A.body.shoulderNear.y, a.shoulderNear);
    xf.apply(A.body.shoulderFar.x, A.body.shoulderFar.y, a.shoulderFar);
    xf.apply(A.body.hipNear.x, A.body.hipNear.y, a.hipNear);
    xf.apply(A.body.hipFar.x, A.body.hipFar.y, a.hipFar);
    xf.apply(A.body.tailRoot.x, A.body.tailRoot.y, a.tailRoot);
    xf.apply(A.body.backTop.x, A.body.backTop.y, a.backTop);
    xf.apply(A.body.bellyBottom.x, A.body.bellyBottom.y, a.bellyBottom);
    xf.apply(A.body.chestFront.x, A.body.chestFront.y, a.chestFront);

    // 头部目标位置：静止位置 + 行为给的偏移，再跟随身体变换
    const hr = A.neck.headRest;
    const fx = hr.x + pose.get('headFwd');
    const fy = hr.y - pose.get('headUp');
    xf.apply(fx, fy, a.headTarget);
  }

  render(ctx, env) {
    const pts = this.outline;
    const xf = this.xf;

    // 1. 底色
    smoothPath(ctx, pts, true, 1);
    ctx.fillStyle = css(PLUMAGE.feather);
    ctx.fill();

    ctx.save();
    smoothPath(ctx, pts, true, 1);
    ctx.clip();

    // 2. 下半身的体积阴影：从中间往下越来越深
    const b = this.bounds;
    ctx.save();
    ctx.translate(xf.x + xf.px, xf.y + xf.py);
    ctx.rotate(xf.rotation);
    ctx.scale(xf.sx, xf.sy);
    ctx.translate(-xf.px, -xf.py);
    const g = linearGradient(ctx, 0, b.y + b.h * 0.42, 0, b.y + b.h, [
      [0, css('#a8886a', 0)],
      [0.55, css('#a8886a', 0.17)],
      [1, css('#8a6a50', 0.36)],
    ]);
    ctx.fillStyle = g;
    ctx.fillRect(b.x - 0.1, b.y - 0.1, b.w + 0.2, b.h + 0.2);

    // 3. 背部受光：一个柔和的椭圆高光
    ellipse(ctx, -0.05, -0.345, 0.19, 0.055, -0.18);
    ctx.fillStyle = css('#ffffff', 0.45);
    ctx.fill();
    ellipse(ctx, 0.12, -0.3, 0.08, 0.035, -0.35);
    ctx.fillStyle = css('#ffffff', 0.3);
    ctx.fill();

    // 4. 层层覆羽的扇贝纹
    scallopGrid(
      ctx,
      { x: b.x, y: b.y + b.h * 0.3, w: b.w, h: b.h },
      0.021,
      0.021,
      css('#8a6a50', 0.11),
      0.0028,
      Math.sin(this.breath) * 0.002,
      9,
    );
    // 胸口再加一层更小、更浅的
    scallopGrid(ctx, { x: 0.18, y: -0.3, w: 0.2, h: 0.25 }, 0.014, 0.015, css('#8a6a50', 0.09), 0.0025, 0.004, 8);

    // 5. 近侧翅膀投在身上的软阴影
    ellipse(ctx, 0.13, -0.09, 0.115, 0.05, 1.15);
    ctx.fillStyle = css('#6b5040', 0.16);
    ctx.fill();

    // 6. 大腿根部的阴影
    ellipse(ctx, -0.03, -0.03, 0.075, 0.045, 0.3);
    ctx.fillStyle = css('#6b5040', 0.14);
    ctx.fill();

    ctx.restore();

    // 7. 脖子根处的胸羽（盖在脖子上方的那一圈在 Neck 之后画，这里只画底色）
    ctx.restore();

    // 8. 线稿
    smoothPath(ctx, pts, true, 1);
    ctx.strokeStyle = PLUMAGE.outline;
    ctx.lineWidth = 0.0065;
    ctx.stroke();
  }

  /** 胸口的一圈羽毛，画在脖子之上，让脖子看起来是从身体里「长」出来的 */
  renderChestFluff(ctx) {
    const a = this.attach;
    const c = A.body.chestIndices.map((i) => this.outline[i]);
    ctx.save();
    // 用身体轮廓做 clip，再在脖子两侧各画几片小羽毛
    smoothPath(ctx, this.outline, true, 1);
    ctx.clip();
    const top = c[c.length - 1];
    const fx = this.xf;
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const px = fx.apply(0.2 + t * 0.08, -0.38 + t * 0.05, new Vec2());
      ctx.beginPath();
      ctx.ellipse(px.x, px.y, 0.03, 0.018, fx.rotation + 0.5 + t * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = css(PLUMAGE.feather);
      ctx.fill();
      ctx.strokeStyle = 'rgba(74, 56, 44, 0.35)';
      ctx.lineWidth = 0.0035;
      ctx.stroke();
    }
    ctx.restore();
  }
}

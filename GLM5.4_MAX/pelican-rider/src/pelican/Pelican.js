/**
 * Pelican.js —— 把所有部件装成一只鹈鹕
 *
 * 更新顺序（每帧）：
 *   行为大脑（决定目标）→ 表情混合 → 姿态弹簧 → 躯干 → 脖子 → 头 → 喙 → 尾 → 腿 → 翅 → 情绪符号
 *
 * 绘制顺序（从后到前）：
 *   [far 层]  远侧腿、远侧翅膀
 *   [自行车画在两层之间]
 *   [main 层] 尾巴、脖子、躯干、胸羽、头（含冠羽）、喙、近侧腿、近侧翅膀、情绪符号
 */

import { ANATOMY as A } from './anatomy.js';
import { Vec2 } from '../core/math.js';
import { createPose, POSE_DEFAULTS } from './pose.js';
import { Body } from './Body.js';
import { Neck } from './Neck.js';
import { Head } from './Head.js';
import { Beak } from './Beak.js';
import { Wing } from './Wing.js';
import { Leg } from './Leg.js';
import { Tail } from './Tail.js';
import { ExpressionMixer } from './expressions.js';
import { Emotes } from './emotes.js';
import { BehaviorBrain } from './behaviors.js';

export class Pelican {
  constructor(events) {
    this.events = events;
    this.pose = createPose();
    this.body = new Body(this);
    this.neck = new Neck(this);
    this.head = new Head(this);
    this.beak = new Beak(this);
    this.tail = new Tail(this);
    this.wingNear = new Wing(this, 'near');
    this.wingFar = new Wing(this, 'far');
    this.legNear = new Leg(this, 'near');
    this.legFar = new Leg(this, 'far');
    this.expression = new ExpressionMixer();
    this.emotes = new Emotes(this);
    this.behaviors = new BehaviorBrain(this);
    this.wingMode = { near: 'grip', far: 'grip' };
    this.wingTarget = { near: new Vec2(), far: new Vec2() };
    this.hip = A.hipOnBike.clone();
    this.fishEaten = 0;
    this.blinkRequest = false;
    this.blinkDouble = false;
    this.initDone = false;
    this.lastAccel = 0;
    this.leanExtra = 0;
  }

  /** 第一次拿到车架几何后调用，把所有弹簧放到正确的初始位置 */
  init(env) {
    this.body.update(1 / 60, env);
    this.neck.reset(this.body.attach.headTarget);
    this.head.update(1 / 60, env);
    this.beak.update(1 / 60, env);
    this.legFar.update(1 / 60, env);
    this.legNear.update(1 / 60, env);
    this.wingFar.update(1 / 60, env);
    this.wingNear.update(1 / 60, env);
    this.initDone = true;
  }

  /** 行为 + 表情 + 姿态：在自行车更新之前运行，这样车能读到鹈鹕这一帧的指令 */
  think(dt, env) {
    if (!this.initDone) this.init(env);
    this.behaviors.update(dt, env);
    this.expression.update(dt);
    this.pose.update(dt);
    // 加速度带来的惯性前倾 / 后仰
    const accel = env.accel ?? 0;
    this.leanExtra += (accel * 0.012 - this.leanExtra) * (1 - Math.exp(-6 * dt));
    env.leanExtra = this.leanExtra;
    env.pedalEffort = this.pose.get('pedalEffort');
    env.coasting = this.pose.get('coasting') > 0.5;
    env.bodyLift = 0;
    env.bodyAccelY = 0;
  }

  /** 骨架：在自行车更新之后运行，踏板 / 车把位置是最新的 */
  update(dt, env) {
    const pose = this.pose;
    env.crankAngle = env.crankAngle ?? 0;
    env.pedalEffort = pose.get('pedalEffort');
    env.leanExtra = this.leanExtra;
    env.bodyAccelY = env.bodyAccelY ?? 0;
    this.body.update(dt, env);
    this.neck.update(dt, env);
    this.head.update(dt, env);
    this.beak.update(dt, env);
    this.tail.update(dt, env);
    this.legFar.update(dt, env);
    this.legNear.update(dt, env);
    this.wingFar.update(dt, env);
    this.wingNear.update(dt, env);
    this.emotes.update(dt, env);
    // 只有明确请求时才眨眼（否则每帧调用会让眼睛永远处于眨眼循环里）
    if (this.blinkRequest) {
      this.head.blink(this.blinkDouble);
      this.blinkRequest = false;
      this.blinkDouble = false;
    }
  }

  /** 远侧部件：画在自行车后面 */
  renderFar(ctx, env) {
    this.legFar.render(ctx, env);
    this.wingFar.render(ctx, env);
  }

  /** 近侧部件：画在自行车前面 */
  renderMain(ctx, env) {
    this.tail.render(ctx, env);
    this.neck.render(ctx, env);
    this.body.render(ctx, env);
    this.body.renderChestFluff(ctx);
    this.head.render(ctx, env);
    this.beak.render(ctx, env);
    this.legNear.render(ctx, env);
    this.wingNear.render(ctx, env);
    this.emotes.render(ctx, env);
  }

  /** 点击命中了某个部位 */
  interact(part) {
    switch (part) {
      case 'bell':
        this.behaviors.trigger('ringBell', { byUser: true });
        break;
      case 'body':
      case 'wing':
        this.behaviors.trigger('startle', { part });
        break;
      case 'head':
        this.behaviors.trigger('headshake', { part });
        break;
      case 'pouch':
        this.behaviors.trigger('pouchPoke', { part });
        break;
      case 'beak':
        this.behaviors.trigger('beakPoke', { part });
        break;
      case 'basket':
        this.behaviors.trigger('snack', { byUser: true });
        break;
      case 'tail':
        this.tail.kick(2.5);
        this.behaviors.trigger('lookBack', { part });
        break;
      default:
        this.behaviors.trigger('glance', { part });
    }
  }

  /** 颠簸：全身都抖一下 */
  jolt(strength = 1) {
    this.body.kick(strength);
    this.neck.impulse(0, -0.6 * strength);
    this.beak.jiggle(strength * 1.2);
    this.tail.kick(strength);
    this.wingNear.primaryAngleOffsets[2] += strength * 0.1;
  }

  /** 抖毛：全身羽毛炸开、颤几下再落回去（理羽后、溅水后、大风天） */
  ruffle(strength = 1) {
    this.body.ruffle(strength);
    this.wingNear.ruffle(strength);
    this.wingFar.ruffle(strength * 0.7);
    this.tail.kick(strength * 2.2);
    this.beak.jiggle(strength * 0.6);
    this.neck.impulse(0, 0.15 * strength);
    for (const chain of this.head.crest) chain.impulse(strength * 1.2);
    this.events.emit('ruffle', { strength });
  }

  /** 命中测试：返回被点到的部位名（鹈鹕局部坐标） */
  hitTest(x, y) {
    const h = this.head;
    // 头
    const dx = x - h.pos.x;
    const dy = y - h.pos.y;
    if (dx * dx + dy * dy < 0.1 * 0.1) return 'head';
    // 喙：从铰链到尖的一条粗线段
    const tip = this.beak.tipWorld(new Vec2());
    const hinge = h.toWorld(A.beak.hinge.x, A.beak.hinge.y, new Vec2());
    if (segDist(x, y, hinge.x, hinge.y, tip.x, tip.y) < 0.035) return 'beak';
    // 喉囊：喙下方的一个椭圆区域
    const mid = h.toWorld(A.beak.hinge.x + 0.2, A.beak.hinge.y + 0.1, new Vec2());
    const pdx = x - mid.x;
    const pdy = y - mid.y;
    if (pdx * pdx * 25 + pdy * pdy * 60 < 1.0) return 'pouch';
    // 身体
    if (pointInPoly(x, y, this.body.outline)) return 'body';
    // 近侧翅膀：肩到腕的粗线段
    const w = this.wingNear;
    if (segDist(x, y, w.S.x, w.S.y, w.E.x, w.E.y) < 0.08 || segDist(x, y, w.E.x, w.E.y, w.W.x, w.W.y) < 0.06) {
      return 'wing';
    }
    return null;
  }
}

function segDist(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const l2 = abx * abx + aby * aby || 1e-9;
  let t = ((px - ax) * abx + (py - ay) * aby) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

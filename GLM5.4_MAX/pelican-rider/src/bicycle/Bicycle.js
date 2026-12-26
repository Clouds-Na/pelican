/**
 * Bicycle.js —— 把车装起来，并让它跑
 *
 * 运动模型：
 *   - 速度：根据鹈鹕给的 target / effort 加速或刹车，带一点平滑
 *   - 车轮：角速度 = 速度 / 半径，一直转
 *   - 曲柄：蹬车时追目标踏频；滑行时（飞轮）慢慢停下，并自然落到水平位置
 *   - 链条：随曲柄走
 *   - 悬挂：颠簸时给一个冲量，yOffset（上下）和 pitch（俯仰）两个欠阻尼弹簧负责「duang」
 *   - 车身随蹬踏的微小起伏
 */

import { TAU, wrapAngle } from '../core/math.js';
import { Spring } from '../core/spring.js';
import { G } from './geometry.js';
import { Wheel } from './Wheel.js';
import { Frame } from './Frame.js';
import { Drivetrain } from './Drivetrain.js';
import { Steering } from './Steering.js';
import { Saddle } from './Saddle.js';
import { Basket } from './Basket.js';

export class Bicycle {
  constructor(events) {
    this.events = events;
    this.rearWheel = new Wheel(G.rearAxle, true);
    this.frontWheel = new Wheel(G.frontAxle, false);
    this.frame = new Frame();
    this.drivetrain = new Drivetrain();
    this.steering = new Steering();
    this.saddle = new Saddle();
    this.basket = new Basket();

    this.x = 0;
    this.y = 0;
    this.speed = 0;
    this.accel = 0;
    this.wheelAngle = 0;
    this.wheelOmega = 0;
    this.crankAngle = -Math.PI / 2;
    this.crankOmega = 0;
    this.cadence = 0;
    this.chainTravel = 0;
    this.distance = 0;
    this.time = 0;
    this.bob = 0;
    this.lampOn = false;
    this.coasting = false;
    this.effort = 0.6;

    this.yOffset = new Spring(0, 170, 0.32);
    this.pitch = new Spring(0, 130, 0.38);
  }

  jolt(strength = 1) {
    this.yOffset.impulse(strength * 0.8);
    this.pitch.impulse(strength * 1.4);
  }

  ringBell() {
    this.steering.ringBell();
  }

  update(dt, ctl, env) {
    this.time += dt;
    const prev = this.speed;
    const target = ctl.speedTarget;
    const effort = ctl.effort;
    const coasting = ctl.coasting;
    this.coasting = coasting;
    this.effort = effort;

    if (coasting) {
      // 滑行：只有风阻和滚动阻力
      const drag = 0.25 + 0.01 * this.speed * this.speed;
      if (this.speed > target) this.speed = Math.max(target, this.speed - drag * dt * 1.5);
      else this.speed = Math.min(target, this.speed + 0.5 * dt);
    } else if (this.speed < target) {
      const maxAccel = 1.2 + effort * 1.3;
      this.speed = Math.min(target, this.speed + maxAccel * dt);
    } else {
      const maxDecel = 2.0 + (1.2 - Math.min(1.2, effort)) * 2;
      this.speed = Math.max(target, this.speed - maxDecel * dt);
    }
    const instAccel = dt > 0 ? (this.speed - prev) / dt : 0;
    this.accel += (instAccel - this.accel) * (1 - Math.exp(-8 * dt));
    this.distance += this.speed * dt;
    this.x = this.distance;

    this.wheelOmega = this.speed / G.wheelRadius;
    this.wheelAngle = (this.wheelAngle + this.wheelOmega * dt) % TAU;

    if (!coasting) {
      const targetOmega = (ctl.cadenceTarget * TAU) / 60;
      this.crankOmega += (targetOmega - this.crankOmega) * (1 - Math.exp(-3 * dt));
      this.crankAngle += this.crankOmega * dt;
    } else {
      this.crankOmega += (0 - this.crankOmega) * (1 - Math.exp(-6 * dt));
      this.crankAngle += this.crankOmega * dt;
      const nearest = Math.round(this.crankAngle / Math.PI) * Math.PI;
      this.crankAngle += wrapAngle(nearest - this.crankAngle) * (1 - Math.exp(-2.5 * dt));
    }
    this.cadence = (this.crankOmega * 60) / TAU;
    this.chainTravel += this.crankOmega * G.chainringR * dt;

    this.yOffset.update(dt);
    this.pitch.update(dt);
    const pedaling = coasting ? 0 : 1;
    this.bob = Math.sin(this.crankAngle * 2) * 0.0035 * effort * pedaling;

    this.steering.update(dt, env.night);
    this.steering.lampOn = this.lampOn;
    this.saddle.update(dt, 0.5 + effort * 0.5);
    this.basket.update(dt, env);
    this.rearWheel.update(this.wheelAngle, this.wheelOmega);
    this.frontWheel.update(this.wheelAngle, this.wheelOmega);
    this.drivetrain.update(this.crankAngle, this.wheelAngle, this.chainTravel);
  }

  /** 车体在「演员」坐标系里的位置与俯仰 */
  get pose() {
    return { x: this.x, y: this.yOffset.v + this.bob, pitch: this.pitch.v };
  }

  renderFar(ctx, env) {
    this.frame.renderFar(ctx, env);
    this.steering.renderFar(ctx, env);
    this.drivetrain.renderFar(ctx, env);
  }

  render(ctx, env) {
    this.rearWheel.render(ctx, env);
    this.frontWheel.render(ctx, env);
    this.frame.render(ctx, env);
    this.drivetrain.render(ctx, env);
    this.saddle.render(ctx, env);
    this.steering.render(ctx, env);
    this.basket.render(ctx, env);
  }
}

/**
 * Seagulls.js —— 海鸥
 *
 * 三种海鸥：
 *   - 天上的鸥群：一小群一小群地飞，翅膀上下扇动；靠近时鹈鹕会挥手打招呼
 *   - 站着的海鸥：站在路灯顶上或路上，按铃就飞走
 *   - 丢鱼的海鸥：叼着一条鱼从前面飞来，在鹈鹕头顶把鱼一丢 —— 这是「接鱼」行为的触发源
 */

import { TAU, Vec2, hash1, lerp, rand, pick, clamp } from '../core/math.js';
import { sampleSpline, smoothPath, circle, ellipse } from '../core/draw.js';
import { css } from '../core/color.js';
import { Fish } from '../pelican/Fish.js';
import { ANATOMY } from '../pelican/anatomy.js';
import { LAYOUT } from './layout.js';

export class Seagulls {
  constructor(events) {
    this.events = events;
    this.flocks = [];
    this.perched = new Map();
    this.dropper = null;
    this.dropTimer = 28;
    this.time = 0;
    for (let i = 0; i < 3; i++) this.flocks.push(this.makeFlock(i * 40 + 10));
    this.scaredUntil = 0;
  }

  makeFlock(x) {
    const n = 3 + Math.floor(Math.random() * 4);
    const birds = [];
    for (let i = 0; i < n; i++) {
      birds.push({ ox: (i - n / 2) * 0.5 + rand(-0.2, 0.2), oy: rand(-0.3, 0.3), phase: rand(0, TAU), s: rand(0.07, 0.1) });
    }
    return { x, y: rand(-3.4, -2.2), birds, vx: rand(0.6, 1.2), dir: 1, flap: rand(5, 8) };
  }

  update(dt, scene) {
    this.time += dt;
    const cam = scene.camera;
    const bike = scene.bike;
    // 鸥群：在视差 0.5 的层里慢慢飘，飞出视野就从另一边回来
    const cx = cam.x * 0.5;
    for (const f of this.flocks) {
      f.x += f.vx * dt;
      f.y += Math.sin(this.time * 0.5 + f.x) * 0.05 * dt;
      if (f.x > cx + 30) f.x = cx - 40 - Math.random() * 10;
      if (f.x < cx - 45) f.x = cx + 28 + Math.random() * 10;
    }
    // 路灯顶上的海鸥
    const factor = LAYOUT.parallax.farSidewalk;
    const spacing = LAYOUT.spacing.lamp;
    const pcx = cam.x * factor;
    const i0 = Math.floor((pcx - 12) / spacing);
    const i1 = Math.ceil((pcx + 12) / spacing);
    for (let i = i0; i <= i1; i++) {
      if (hash1(i * 3 + 101) < 0.72) continue;
      if (!this.perched.has(i)) this.perched.set(i, { flying: false, vx: 0, vy: 0, dx: 0, dy: 0, t: rand(0, 10), flap: rand(0, TAU) });
    }
    for (const [i, g] of this.perched) {
      g.t += dt;
      if (this.time < this.scaredUntil && !g.flying) {
        g.flying = true;
        g.vx = rand(0.5, 1.5);
        g.vy = -1.6;
      }
      if (g.flying) {
        g.dx += g.vx * dt;
        g.dy += g.vy * dt;
        g.vy -= 0.25 * dt;
        g.flap += dt * 14;
        if (g.dy < -6) this.perched.delete(i);
      } else if (Math.sin(g.t * 0.7) > 0.985) {
        g.vx = rand(-1, 1);
      }
    }
    for (const key of [...this.perched.keys()]) if (key < i0 - 3) this.perched.delete(key);

    // 丢鱼的海鸥：从后面追上来，越过鹈鹕头顶时把鱼一丢
    if (!this.dropper) {
      this.dropTimer -= dt;
      if (this.dropTimer <= 0 && bike.speed > 3.5) {
        this.startDrop(scene);
      }
    } else {
      const d = this.dropper;
      d.t += dt;
      d.x += d.vx * dt;
      d.y = d.y0 + Math.sin(d.t * 3) * 0.06;
      d.flap += dt * 9;
      const px = d.x - bike.x;
      if (!d.dropped && px > 0.55) {
        d.dropped = true;
        this.dropFish(scene, d);
      }
      if (d.x > bike.x + 16) {
        this.dropper = null;
        this.dropTimer = rand(35, 60);
      }
    }
  }

  startDrop(scene) {
    const bike = scene.bike;
    // 海鸥飞到鹈鹕头顶上方约 0.6 米处，在提前 0.5 米的位置松口
    const headWorldY = bike.pose.y + ANATOMY.hipOnBike.y - 0.755;
    this.dropper = {
      x: bike.x - 15,
      y0: headWorldY - 0.62,
      y: headWorldY - 0.62,
      vx: bike.speed + 3.2,
      t: 0,
      flap: 0,
      dropped: false,
      fish: new Fish(1.1),
      squeal: false,
    };
    this.events.emit('gullIncoming');
  }

  dropFish(scene, d) {
    const fish = d.fish;
    d.fish = null;
    // 鱼在「鹈鹕局部坐标」里做抛体运动：世界速度 → 相对车的速度
    const hip = scene.pelican.hip;
    const pose = scene.bike.pose;
    const localX = d.x - bikeX(scene) - hip.x;
    const localY = d.y - pose.y - hip.y;
    fish.toss(localX, localY, 0.2, -0.4, rand(-6, 6));
    scene.flyingFish.push(fish);
    this.events.emit('fishDropped', { fish });
  }

  scareAll() {
    this.scaredUntil = this.time + 1.2;
  }

  /** 有鸥群在附近吗（给鹈鹕挥手用） */
  get nearby() {
    const cx = this._camX * 0.5;
    return this.flocks.some((f) => Math.abs(f.x - cx) < 4.5);
  }

  // ---------------------------------------------------------------------------
  // 绘制
  // ---------------------------------------------------------------------------

  renderFlying(ctx, view, scene) {
    this._camX = scene.camera.x;
    const cx = scene.camera.x * 0.5;
    // 鸥群（视差 0.5，比云近、比路远）
    ctx.save();
    scene.camera.apply(ctx, 0.5);
    for (const f of this.flocks) {
      if (Math.abs(f.x - cx) > 22) continue;
      for (const b of f.birds) {
        const flap = Math.sin(this.time * f.flap + b.phase);
        this.gull(ctx, f.x + b.ox, f.y + b.oy, b.s, flap, 1, this.time);
      }
    }
    ctx.restore();

    // 丢鱼的海鸥（在世界坐标里，视差 1），朝右飞
    const d = this.dropper;
    if (d) {
      const flap = Math.sin(d.flap);
      this.gull(ctx, d.x, d.y, 0.16, flap, 1, this.time);
      if (d.fish) {
        ctx.save();
        ctx.translate(d.x - 0.05, d.y + 0.1);
        ctx.rotate(0.9 + Math.sin(this.time * 6) * 0.1);
        d.fish.render(ctx, 0, 0, 0, 0.9, this.time);
        ctx.restore();
      }
    }
  }

  renderPerched(ctx, view, scene) {
    const cam = scene.camera;
    const factor = LAYOUT.parallax.farSidewalk;
    const spacing = LAYOUT.spacing.lamp;
    const cx = cam.x * factor;
    for (const [i, g] of this.perched) {
      const x = i * spacing + (hash1(i * 3) - 0.5) * spacing * 0.4 + g.dx;
      if (Math.abs(x - cx) > 14) continue;
      const y = LAYOUT.sidewalkFar[0] + 0.02 - 1.86 + g.dy;
      if (g.flying) {
        this.gull(ctx, x, y, 0.12, Math.sin(g.flap), 1, this.time);
      } else {
        this.standing(ctx, x, y, 0.9, g.vx > 0 ? 1 : -1, g.t);
      }
    }
  }

  /** 站在路上的海鸥（由 RoadFeatures 调用） */
  renderStanding(ctx, c) {
    if (c.flying) this.gull(ctx, c.x, c.y, 0.13, Math.sin(c.t * 14), 1, this.time);
    else this.standing(ctx, c.x, c.y - 0.09, 1.0, 1, c.t);
  }

  /** 飞翔的海鸥：身体 + 两片上下扇动的翅膀 */
  gull(ctx, x, y, s, flap, dir, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    // 翅膀：两段二次曲线
    const up = flap;
    ctx.strokeStyle = '#e8e6e0';
    ctx.lineWidth = s * 0.28;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, 0);
    ctx.quadraticCurveTo(-s * 0.7, -s * 0.6 * up - s * 0.1, -s * 1.3, -s * 1.0 * up);
    ctx.moveTo(s * 0.2, 0);
    ctx.quadraticCurveTo(s * 0.7, -s * 0.6 * up - s * 0.1, s * 1.3, -s * 1.0 * up);
    ctx.stroke();
    ctx.strokeStyle = '#8a8f98';
    ctx.lineWidth = s * 0.12;
    ctx.beginPath();
    ctx.moveTo(-s * 0.8, -s * 0.65 * up);
    ctx.lineTo(-s * 1.3, -s * 1.0 * up);
    ctx.moveTo(s * 0.8, -s * 0.65 * up);
    ctx.lineTo(s * 1.3, -s * 1.0 * up);
    ctx.stroke();
    // 身体
    ellipse(ctx, 0, 0, s * 0.55, s * 0.2, 0);
    ctx.fillStyle = '#f4f2ec';
    ctx.fill();
    // 头
    circle(ctx, s * 0.6, -s * 0.1, s * 0.18);
    ctx.fill();
    // 喙
    ctx.beginPath();
    ctx.moveTo(s * 0.75, -s * 0.12);
    ctx.lineTo(s * 0.98, -s * 0.06);
    ctx.lineTo(s * 0.75, -s * 0.02);
    ctx.closePath();
    ctx.fillStyle = '#f0a030';
    ctx.fill();
    // 尾
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, 0);
    ctx.lineTo(-s * 0.85, -s * 0.08);
    ctx.lineTo(-s * 0.85, s * 0.08);
    ctx.closePath();
    ctx.fillStyle = '#d8d6d0';
    ctx.fill();
    ctx.restore();
  }

  /** 站着的海鸥 */
  standing(ctx, x, y, s, dir, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * s, s);
    // 腿
    ctx.strokeStyle = '#f0a030';
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.moveTo(-0.02, 0.06);
    ctx.lineTo(-0.02, 0.12);
    ctx.moveTo(0.03, 0.06);
    ctx.lineTo(0.03, 0.12);
    ctx.stroke();
    // 身体
    ellipse(ctx, 0, -0.02, 0.1, 0.075, -0.2);
    ctx.fillStyle = '#f4f2ec';
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,80,90,0.35)';
    ctx.lineWidth = 0.004;
    ctx.stroke();
    // 收拢的翅膀
    ellipse(ctx, -0.02, -0.03, 0.075, 0.04, -0.25);
    ctx.fillStyle = '#c9ccd2';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.08, -0.02);
    ctx.lineTo(-0.13, 0.0);
    ctx.lineTo(-0.08, 0.0);
    ctx.closePath();
    ctx.fillStyle = '#3a3a40';
    ctx.fill();
    // 头（偶尔转一下）
    const turn = Math.sin(t * 0.7) > 0.95 ? -0.02 : 0;
    circle(ctx, 0.08 + turn, -0.12, 0.045);
    ctx.fillStyle = '#f4f2ec';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0.12 + turn, -0.13);
    ctx.lineTo(0.17 + turn, -0.115);
    ctx.lineTo(0.12 + turn, -0.1);
    ctx.closePath();
    ctx.fillStyle = '#f0a030';
    ctx.fill();
    circle(ctx, 0.095 + turn, -0.13, 0.008);
    ctx.fillStyle = '#1a1a1e';
    ctx.fill();
    ctx.restore();
  }
}

function bikeX(scene) {
  return scene.bike.x;
}

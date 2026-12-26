/**
 * Particles.js —— 粒子
 *
 * 一个对象池，按类型决定物理行为和画法：
 *   drop   水滴（重力，细长形）
 *   dust   灰尘 / 水雾（上升、变大、变淡）
 *   leaf   落叶（轻重力、左右摇摆、旋转）
 *   petal  花瓣（比叶子轻）
 *   spark  萤火虫 / 星星点（漂浮、闪烁）
 *   smoke  烟囱的烟（上升、变大）
 *   feather 一根飘落的鹈鹕羽毛
 */

import { TAU, rand, pick } from '../core/math.js';
import { ellipse, circle } from '../core/draw.js';
import { css } from '../core/color.js';

const MAX = 420;

export class Particles {
  constructor() {
    this.active = [];
    this.pool = [];
    for (let i = 0; i < MAX; i++) this.pool.push({});
  }

  spawn(type, x, y, opts = {}) {
    const p = this.pool.pop() || {};
    p.type = type;
    p.x = x;
    p.y = y;
    p.vx = opts.vx ?? 0;
    p.vy = opts.vy ?? 0;
    p.size = opts.size ?? 0.03;
    p.life = 0;
    p.maxLife = opts.life ?? 1;
    p.color = opts.color ?? null;
    p.spin = opts.spin ?? 0;
    p.rot = opts.rot ?? rand(0, TAU);
    p.phase = rand(0, TAU);
    p.gravity = opts.gravity ?? this.defaultGravity(type);
    p.drag = opts.drag ?? this.defaultDrag(type);
    this.active.push(p);
    return p;
  }

  defaultGravity(type) {
    switch (type) {
      case 'drop':
        return 9.8;
      case 'leaf':
        return 1.6;
      case 'petal':
        return 0.9;
      case 'feather':
        return 0.5;
      case 'dust':
        return -0.3;
      case 'smoke':
        return -0.6;
      default:
        return 0;
    }
  }

  defaultDrag(type) {
    switch (type) {
      case 'drop':
        return 0.4;
      case 'leaf':
      case 'petal':
      case 'feather':
        return 1.8;
      case 'dust':
      case 'smoke':
        return 1.2;
      default:
        return 0;
    }
  }

  update(dt, scene) {
    const t = scene.time;
    const wind = scene.world.weather;
    const list = this.active;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        list.splice(i, 1);
        this.pool.push(p);
        continue;
      }
      p.vy += p.gravity * dt;
      // 风与阻力
      const rel = wind.windX * 0.6 - p.vx;
      p.vx += rel * p.drag * dt;
      p.vy -= p.vy * p.drag * 0.3 * dt;
      if (p.type === 'leaf' || p.type === 'petal' || p.type === 'feather') {
        p.vx += Math.sin(t * 3 + p.phase) * 0.8 * dt;
        p.vy += Math.cos(t * 2.3 + p.phase) * 0.3 * dt;
        p.rot += p.spin * dt + Math.sin(t * 2 + p.phase) * 0.8 * dt;
      } else if (p.type === 'spark') {
        p.vx += Math.sin(t * 1.7 + p.phase) * 0.4 * dt;
        p.vy += Math.cos(t * 2.1 + p.phase) * 0.4 * dt;
      } else if (p.type === 'smoke' || p.type === 'dust') {
        p.size += dt * (p.type === 'smoke' ? 0.08 : 0.05);
      } else if (p.type === 'drop') {
        p.rot = Math.atan2(p.vy, p.vx);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  render(ctx, scene) {
    for (const p of this.active) {
      const k = p.life / p.maxLife;
      switch (p.type) {
        case 'drop': {
          ctx.fillStyle = css('#dff1ff', 0.85 * (1 - k));
          ellipse(ctx, p.x, p.y, p.size * 1.6, p.size * 0.7, p.rot);
          ctx.fill();
          break;
        }
        case 'dust': {
          circle(ctx, p.x, p.y, p.size * (0.6 + k * 0.6));
          ctx.fillStyle = p.color ?? css('#d8c9b0', 0.4 * (1 - k));
          ctx.fill();
          break;
        }
        case 'leaf':
        case 'petal': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(p.rot * 1.3)));
          ellipse(ctx, 0, 0, p.size, p.size * 0.45, 0);
          ctx.fillStyle = css(p.color, 1 - k * 0.5);
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'feather': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.cos(p.rot * 0.7)));
          ellipse(ctx, 0, 0, p.size, p.size * 0.3, 0);
          ctx.fillStyle = css('#fbf6ee', 0.95 - k * 0.5);
          ctx.fill();
          ctx.strokeStyle = css('#8a6a50', 0.3);
          ctx.lineWidth = 0.002;
          ctx.stroke();
          ctx.restore();
          break;
        }
        case 'spark': {
          const tw = 0.5 + 0.5 * Math.sin(scene.time * 6 + p.phase);
          circle(ctx, p.x, p.y, p.size * (0.5 + tw * 0.5));
          ctx.fillStyle = css(p.color ?? '#ffe9a0', (1 - k) * tw);
          ctx.fill();
          break;
        }
        case 'smoke': {
          circle(ctx, p.x, p.y, p.size * (0.5 + k));
          ctx.fillStyle = p.color ?? css('#d0d0d8', 0.25 * (1 - k));
          ctx.fill();
          break;
        }
        default:
          break;
      }
    }
  }

  /** 后轮扬起的尘土 */
  dustPuff(x, y, speed) {
    this.spawn('dust', x, y, {
      vx: -0.4 - Math.random() * 0.6,
      vy: -0.2 - Math.random() * 0.5,
      size: 0.03 + Math.random() * 0.04,
      life: 0.5 + Math.random() * 0.4,
      color: pick(['rgba(200,185,160,0.45)', 'rgba(180,170,150,0.4)', 'rgba(220,210,190,0.4)']),
    });
  }

  /** 夜里的萤火虫 */
  firefly(x, y) {
    this.spawn('spark', x, y, {
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.2,
      size: 0.012 + Math.random() * 0.008,
      life: 3 + Math.random() * 3,
      color: '#e8ff9a',
    });
  }
}

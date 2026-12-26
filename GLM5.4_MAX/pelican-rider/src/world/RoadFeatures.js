/**
 * RoadFeatures.js —— 路面上的东西
 *
 * 每隔 2.5 米一个「格子」，格子里有什么由哈希决定：
 *   水坑 → 鹈鹕冲过去溅水花     减速带 → 鹈鹕绷紧、车颠一下
 *   井盖 / 裂缝 / 补丁 / 落叶    螃蟹横穿 → 按铃     站着的海鸥 → 按铃把它吓飞
 *
 * 路面层只负责「世界侧」的事：接近时发事件，压过时发命中事件；
 * 鹈鹕怎么反应由它的行为大脑决定。
 */

import { TAU, hash2, lerp } from '../core/math.js';
import { circle, ellipse } from '../core/draw.js';
import { css, shade } from '../core/color.js';
import { LAYOUT } from './layout.js';

const CELL = 2.5;
const AHEAD = 7;

export class RoadFeatures {
  constructor(events) {
    this.events = events;
    this.triggered = new Set();
    this.passed = new Set();
    this.creatures = new Map();
    this.time = 0;
    this.lastBell = -10;
  }

  featureAt(i) {
    if (i < 10) return null;
    const r = hash2(i, 71);
    const x = i * CELL + hash2(i, 13) * 1.4 + 0.4;
    if (r < 0.06) return { type: 'puddle', x, w: 0.7 + hash2(i, 3) * 0.6, i };
    if (r < 0.105) return { type: 'bump', x, i };
    if (r < 0.22) return { type: 'manhole', x, y: lerp(-0.15, 0.25, hash2(i, 5)), i };
    if (r < 0.36) return { type: 'crack', x, i, seed: i };
    if (r < 0.47) return { type: 'leaves', x, i, seed: i };
    if (r < 0.52) return { type: 'crab', x, i, y: 0.35, dir: -1 };
    if (r < 0.56) return { type: 'gull', x, i, y: lerp(-0.1, 0.15, hash2(i, 9)) };
    if (r < 0.64) return { type: 'patch', x, i, seed: i };
    if (r < 0.68) return { type: 'bikeSymbol', x, i };
    return null;
  }

  update(dt, scene) {
    this.time += dt;
    const bx = scene.bike.x;
    const i0 = Math.floor((bx - 4) / CELL);
    const i1 = Math.floor((bx + AHEAD) / CELL);
    for (let i = i0; i <= i1; i++) {
      const f = this.featureAt(i);
      if (!f) continue;
      const d = f.x - bx;
      // 接近时触发
      if (!this.triggered.has(i) && d < AHEAD - 1.5 && d > 0) {
        this.triggered.add(i);
        if (f.type === 'puddle') this.events.emit('puddleAhead', f);
        else if (f.type === 'bump') this.events.emit('bumpAhead', f);
        else if (f.type === 'crab' || f.type === 'gull') this.events.emit('creatureAhead', f);
      }
      // 压过
      if (!this.passed.has(i) && d <= 0.02 && d > -1) {
        this.passed.add(i);
        if (f.type === 'puddle') {
          scene.puddleHit = true;
          this.splash(scene, f);
        } else if (f.type === 'bump') {
          scene.bumpHit = true;
          scene.bike.jolt(1.1);
        } else if (f.type === 'leaves') {
          this.scatterLeaves(scene, f);
        }
      }
    }
    // 生物状态
    for (let i = i0; i <= i1 + 4; i++) {
      const f = this.featureAt(i);
      if (!f || (f.type !== 'crab' && f.type !== 'gull')) continue;
      if (!this.creatures.has(i)) {
        this.creatures.set(i, { kind: f.type, x: f.x, y: f.y, dir: -1, t: Math.random() * 3, flying: false, vx: 0, vy: 0, legs: 0 });
      }
    }
    for (const [i, c] of this.creatures) {
      c.t += dt;
      const f = this.featureAt(i);
      const d = f ? f.x - bx : 99;
      const scared = this.time - this.lastBell < 1.5;
      if (c.kind === 'crab') {
        const rush = scared || d < 2.5;
        c.y += c.dir * (rush ? 0.9 : 0.18) * dt;
        if (c.y < -0.3) c.y = -0.3;
        if (c.y > 0.42) c.y = 0.42;
        c.legs = Math.sin(c.t * (rush ? 30 : 10));
      } else if (c.kind === 'gull') {
        if ((scared || d < 3.2) && !c.flying) {
          c.flying = true;
          c.vx = 1.5 + Math.random();
          c.vy = -1.8;
        }
        if (c.flying) {
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.vy -= 0.3 * dt;
          c.vx += 0.6 * dt;
        }
      }
    }
    // 清理远处的记录
    for (const key of [...this.triggered]) if (key < i0 - 10) this.triggered.delete(key);
    for (const key of [...this.passed]) if (key < i0 - 10) this.passed.delete(key);
    for (const key of [...this.creatures.keys()]) if (key < i0 - 2) this.creatures.delete(key);
  }

  splash(scene, f) {
    const parts = scene.world.particles;
    const px = scene.bike.x - 0.3;
    for (let k = 0; k < 26; k++) {
      parts.spawn('drop', px + (Math.random() - 0.5) * 0.6, 0.02, {
        vx: -1 - Math.random() * 2.5 + scene.bike.speed * 0.2,
        vy: -1.5 - Math.random() * 3,
        size: 0.015 + Math.random() * 0.025,
        life: 0.5 + Math.random() * 0.4,
      });
    }
    for (let k = 0; k < 8; k++) {
      parts.spawn('dust', px + (Math.random() - 0.5) * 0.4, -0.02, {
        vx: -0.5 - Math.random(),
        vy: -0.3 - Math.random() * 0.4,
        size: 0.06 + Math.random() * 0.08,
        life: 0.6 + Math.random() * 0.4,
        color: 'rgba(220,235,250,0.5)',
      });
    }
  }

  scatterLeaves(scene, f) {
    const parts = scene.world.particles;
    const colors = ['#c96f2a', '#d9a03a', '#a85a22', '#8a9a3a'];
    for (let k = 0; k < 7; k++) {
      parts.spawn('leaf', scene.bike.x - 0.4 + (Math.random() - 0.5) * 0.5, 0.0, {
        vx: -0.5 + Math.random() * 1.5,
        vy: -1.2 - Math.random() * 1.5,
        size: 0.03 + Math.random() * 0.02,
        life: 1.4 + Math.random() * 0.8,
        color: colors[k % colors.length],
        spin: (Math.random() - 0.5) * 12,
      });
    }
  }

  bellRung() {
    this.lastBell = this.time;
  }

  render(ctx, view, scene) {
    const cam = scene.camera;
    const P = scene.world.tod.palette;
    const left = cam.x - view.w / 2 / cam.scale - 1;
    const right = cam.x + view.w / 2 / cam.scale + 1;
    // 车道线：远侧虚线
    ctx.strokeStyle = css('#f4f1e8', 0.55);
    ctx.lineWidth = 0.02;
    ctx.setLineDash([0.6, 0.5]);
    ctx.lineDashOffset = -cam.x;
    ctx.beginPath();
    ctx.moveTo(left, LAYOUT.roadFar + 0.06);
    ctx.lineTo(right, LAYOUT.roadFar + 0.06);
    ctx.stroke();
    ctx.setLineDash([]);
    // 近侧实线
    ctx.strokeStyle = css('#f4f1e8', 0.45);
    ctx.beginPath();
    ctx.moveTo(left, LAYOUT.roadNear - 0.05);
    ctx.lineTo(right, LAYOUT.roadNear - 0.05);
    ctx.stroke();

    const i0 = Math.floor(left / CELL);
    const i1 = Math.ceil(right / CELL);
    for (let i = i0; i <= i1; i++) {
      const f = this.featureAt(i);
      if (!f) continue;
      switch (f.type) {
        case 'puddle':
          this.puddle(ctx, f, scene);
          break;
        case 'bump':
          this.bump(ctx, f);
          break;
        case 'manhole':
          this.manhole(ctx, f);
          break;
        case 'crack':
          this.crack(ctx, f);
          break;
        case 'patch':
          this.patch(ctx, f, P);
          break;
        case 'leaves':
          this.leaves(ctx, f);
          break;
        case 'bikeSymbol':
          this.bikeSymbol(ctx, f);
          break;
        case 'crab':
          this.crab(ctx, this.creatures.get(i) || { x: f.x, y: f.y, legs: 0 });
          break;
        case 'gull': {
          const c = this.creatures.get(i);
          if (c) scene.world.gulls.renderStanding(ctx, c);
          break;
        }
        default:
          break;
      }
    }
  }

  puddle(ctx, f, scene) {
    const passed = this.passed.has(f.i);
    const sky = scene.world.tod.palette.skyBottom;
    ellipse(ctx, f.x, 0.04, f.w / 2, 0.05, 0);
    ctx.fillStyle = css(sky, passed ? 0.35 : 0.6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,40,48,0.5)';
    ctx.lineWidth = 0.006;
    ctx.stroke();
    ellipse(ctx, f.x - f.w * 0.15, 0.03, f.w * 0.2, 0.012, 0);
    ctx.fillStyle = css('#ffffff', passed ? 0.1 : 0.35);
    ctx.fill();
  }

  bump(ctx, f) {
    ctx.beginPath();
    ctx.ellipse(f.x, 0.0, 0.18, 0.045, 0, Math.PI, TAU);
    ctx.closePath();
    ctx.fillStyle = '#e0b030';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#2a2a2e';
    for (let k = -2; k <= 2; k++) {
      ctx.save();
      ctx.translate(f.x + k * 0.07, -0.02);
      ctx.rotate(-0.5);
      ctx.fillRect(-0.012, -0.06, 0.024, 0.12);
      ctx.restore();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,40,40,0.5)';
    ctx.lineWidth = 0.004;
    ctx.stroke();
  }

  manhole(ctx, f) {
    circle(ctx, f.x, f.y, 0.13);
    ctx.fillStyle = '#3a3a40';
    ctx.fill();
    ctx.strokeStyle = '#1e1e22';
    ctx.lineWidth = 0.006;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 0.004;
    ctx.beginPath();
    for (let k = -2; k <= 2; k++) {
      ctx.moveTo(f.x - 0.1, f.y + k * 0.04);
      ctx.lineTo(f.x + 0.1, f.y + k * 0.04);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(f.x, f.y, 0.1, 0, TAU);
    ctx.stroke();
  }

  crack(ctx, f) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 0.008;
    ctx.beginPath();
    let x = f.x;
    let y = LAYOUT.roadFar + 0.1;
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += 0.06 + hash2(f.seed, k) * 0.1;
      y += (hash2(f.seed, k + 9) - 0.5) * 0.12;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  patch(ctx, f, P) {
    ctx.beginPath();
    ctx.moveTo(f.x - 0.3, LAYOUT.roadFar + 0.1);
    ctx.lineTo(f.x + 0.25, LAYOUT.roadFar + 0.14);
    ctx.lineTo(f.x + 0.32, LAYOUT.roadNear - 0.08);
    ctx.lineTo(f.x - 0.2, LAYOUT.roadNear - 0.12);
    ctx.closePath();
    ctx.fillStyle = css(shade(P.road, -0.22), 0.8);
    ctx.fill();
  }

  leaves(ctx, f) {
    const colors = ['#c96f2a', '#d9a03a', '#a85a22'];
    for (let k = 0; k < 5; k++) {
      const x = f.x + (hash2(f.seed, k) - 0.5) * 0.6;
      const y = lerp(LAYOUT.roadFar + 0.15, LAYOUT.roadNear - 0.1, hash2(f.seed, k + 7));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(hash2(f.seed, k + 3) * TAU);
      ellipse(ctx, 0, 0, 0.03, 0.014, 0);
      ctx.fillStyle = colors[k % 3];
      ctx.fill();
      ctx.restore();
    }
  }

  bikeSymbol(ctx, f) {
    ctx.save();
    ctx.translate(f.x, 0.08);
    ctx.strokeStyle = css('#f4f1e8', 0.3);
    ctx.lineWidth = 0.015;
    circle(ctx, -0.18, 0, 0.08);
    ctx.stroke();
    circle(ctx, 0.18, 0, 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.18, 0);
    ctx.lineTo(-0.04, -0.14);
    ctx.lineTo(0.1, -0.14);
    ctx.lineTo(0.18, 0);
    ctx.moveTo(-0.04, -0.14);
    ctx.lineTo(0.02, 0);
    ctx.lineTo(-0.18, 0);
    ctx.moveTo(0.1, -0.14);
    ctx.lineTo(0.08, -0.2);
    ctx.lineTo(0.14, -0.2);
    ctx.stroke();
    ctx.restore();
  }

  crab(ctx, c) {
    if (!c) return;
    ctx.save();
    ctx.translate(c.x, c.y);
    ellipse(ctx, 0, 0, 0.06, 0.035, 0);
    ctx.fillStyle = '#e0563a';
    ctx.fill();
    ctx.strokeStyle = '#8a2a1a';
    ctx.lineWidth = 0.004;
    ctx.stroke();
    ctx.strokeStyle = '#8a2a1a';
    ctx.lineWidth = 0.006;
    ctx.beginPath();
    for (let k = -1; k <= 1; k++) {
      const sw = Math.sin(c.legs * 3 + k) * 0.015;
      ctx.moveTo(k * 0.03, 0.02);
      ctx.lineTo(k * 0.035 + sw, 0.05);
      ctx.moveTo(k * 0.03, -0.02);
      ctx.lineTo(k * 0.035 - sw, -0.05);
    }
    ctx.stroke();
    circle(ctx, -0.07, -0.02, 0.02);
    ctx.fillStyle = '#e0563a';
    ctx.fill();
    circle(ctx, 0.07, -0.02, 0.02);
    ctx.fill();
    ctx.fillStyle = '#2a2320';
    ctx.fillRect(-0.02, -0.04, 0.008, 0.008);
    ctx.fillRect(0.015, -0.04, 0.008, 0.008);
    ctx.restore();
  }
}

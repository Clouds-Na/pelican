/**
 * Props.js —— 道具
 *
 * 世界里的所有「东西」都在这里，按视差层组织：
 *   - 远层（0.18）：灯塔、码头
 *   - 沙滩层（0.45）：遮阳伞、浴巾、沙堡、救生员小屋
 *   - 人行道层（0.85）：路灯、椰子树、长椅、路牌、公交站、鱼市摊位、码头入口、海边小屋
 *   - 前景层（1.12）：灌木丛、花丛、矮篱笆
 *
 * 每个物件的位置、大小、颜色都由它所在的「格子编号」哈希出来，所以滚动时是稳定的。
 * 路段类型（海滨步道 / 小镇 / 码头 / 鱼市 / 灯塔）决定哪些物件会出现。
 */

import { TAU, hash1, lerp, clamp, smoothstep } from '../core/math.js';
import { sampleSpline, tube, smoothPath, circle, ellipse, roundRect, line, linearGradient, radialGradient, star, label, FONT } from '../core/draw.js';
import { css, shade, hslToRgb } from '../core/color.js';
import { Vec2 } from '../core/math.js';
import { LAYOUT, sectionTypeAt } from './layout.js';

/** 遍历某一层里可见的所有格子 */
function eachVisible(cam, factor, spacing, view, pad, fn, seed = 0) {
  const halfW = view.w / 2 / cam.scale + pad;
  const cx = cam.x * factor;
  const i0 = Math.floor((cx - halfW) / spacing);
  const i1 = Math.ceil((cx + halfW) / spacing);
  for (let i = i0; i <= i1; i++) {
    fn(i, i * spacing + (hash1(i * 3 + seed) - 0.5) * spacing * 0.4);
  }
}

export class Props {
  constructor(events) {
    this.events = events;
    this.refilled = new Set();
    this.time = 0;
    this.lighthouseBeam = 0;
  }

  update(dt, scene) {
    this.time += dt;
    this.lighthouseBeam += dt * 0.6;
    // 鱼市补货：经过摊位时给车篮补满鱼
    const bike = scene.bike;
    const type = sectionTypeAt(bike.x);
    if (type === 'market') {
      const idx = Math.floor(bike.x / 6);
      if (!this.refilled.has(idx)) {
        this.refilled.add(idx);
        if (scene.bike.basket.count < scene.bike.basket.capacity) {
          scene.bike.basket.refill();
          this.events.emit('basketRefill');
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 远层：灯塔 / 码头
  // ---------------------------------------------------------------------------
  renderFar(ctx, view, scene) {
    const cam = scene.camera;
    const factor = LAYOUT.parallax.lighthouse;
    ctx.save();
    cam.apply(ctx, factor);
    const spacing = LAYOUT.sectionLength * 0.5;
    eachVisible(cam, factor, spacing, view, 6, (i, x) => {
      const worldX = x + cam.x * (1 - factor);
      const type = sectionTypeAt(worldX);
      if (type === 'lighthouse') this.lighthouse(ctx, x, scene, i);
      else if (type === 'pier') this.pier(ctx, x, scene, i);
    });
    ctx.restore();
  }

  lighthouse(ctx, x, scene, seed) {
    const tod = scene.world.tod;
    const night = tod.lampsOn;
    const baseY = LAYOUT.horizonY + 0.02;
    // 岩石小岛
    ctx.beginPath();
    ctx.moveTo(x - 1.3, baseY + 0.02);
    ctx.quadraticCurveTo(x - 0.9, baseY - 0.28, x - 0.2, baseY - 0.32);
    ctx.quadraticCurveTo(x + 0.5, baseY - 0.36, x + 1.1, baseY - 0.12);
    ctx.quadraticCurveTo(x + 1.3, baseY, x + 1.3, baseY + 0.02);
    ctx.closePath();
    ctx.fillStyle = '#5a5e6a';
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.moveTo(x - 0.6, baseY - 0.28);
    ctx.lineTo(x + 0.3, baseY - 0.33);
    ctx.lineTo(x + 0.6, baseY - 0.05);
    ctx.lineTo(x - 0.2, baseY);
    ctx.closePath();
    ctx.fill();
    // 塔
    const tx = x;
    const ty = baseY - 0.3;
    const h = 0.9;
    ctx.beginPath();
    ctx.moveTo(tx - 0.16, ty);
    ctx.lineTo(tx - 0.1, ty - h);
    ctx.lineTo(tx + 0.1, ty - h);
    ctx.lineTo(tx + 0.16, ty);
    ctx.closePath();
    ctx.fillStyle = '#f4f1e8';
    ctx.fill();
    // 红条纹
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#d9453a';
    for (let k = 0; k < 3; k++) ctx.fillRect(tx - 0.2, ty - h * (0.2 + k * 0.3), 0.4, h * 0.12);
    ctx.restore();
    // 灯室
    roundRect(ctx, tx - 0.1, ty - h - 0.14, 0.2, 0.14, 0.02);
    ctx.fillStyle = '#2a2f36';
    ctx.fill();
    ctx.fillStyle = night > 0.1 ? css('#fff3b0', 0.5 + night * 0.5) : '#9fb4c8';
    ctx.fillRect(tx - 0.07, ty - h - 0.11, 0.14, 0.08);
    // 顶
    ctx.beginPath();
    ctx.moveTo(tx - 0.12, ty - h - 0.14);
    ctx.lineTo(tx, ty - h - 0.26);
    ctx.lineTo(tx + 0.12, ty - h - 0.14);
    ctx.closePath();
    ctx.fillStyle = '#d9453a';
    ctx.fill();
    // 夜里的扫射光
    if (night > 0.05) {
      const a = Math.sin(this.lighthouseBeam * 2) * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(tx, ty - h - 0.07);
      ctx.rotate(a);
      const g = linearGradient(ctx, 0, 0, 4, 0, [
        [0, css('#fff6c8', 0.35 * night)],
        [1, css('#fff6c8', 0)],
      ]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -0.02);
      ctx.lineTo(4, -0.5);
      ctx.lineTo(4, 0.5);
      ctx.lineTo(0, 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      const rg = radialGradient(ctx, tx, ty - h - 0.07, 0, 0.5, [
        [0, css('#fff6c8', 0.6 * night)],
        [1, css('#fff6c8', 0)],
      ]);
      ctx.fillStyle = rg;
      ctx.fillRect(tx - 0.5, ty - h - 0.57, 1, 1);
    }
  }

  pier(ctx, x, scene, seed) {
    // 从岸边伸进海里的木栈桥（侧视看到的是一排桩子和桥面）
    const y = LAYOUT.shoreY - 0.12;
    const len = 14;
    ctx.fillStyle = '#6b5236';
    for (let k = 0; k < len; k += 1.4) {
      ctx.fillRect(x + k, y, 0.09, LAYOUT.shoreY - y + 0.04);
      ctx.fillStyle = '#4a3822';
      ctx.fillRect(x + k + 0.05, y, 0.04, LAYOUT.shoreY - y + 0.04);
      ctx.fillStyle = '#6b5236';
    }
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(x - 0.2, y - 0.07, len + 0.4, 0.07);
    ctx.fillStyle = '#a8865a';
    ctx.fillRect(x - 0.2, y - 0.07, len + 0.4, 0.02);
    // 栏杆
    ctx.strokeStyle = '#5a4630';
    ctx.lineWidth = 0.015;
    ctx.beginPath();
    ctx.moveTo(x - 0.1, y - 0.22);
    ctx.lineTo(x + len, y - 0.22);
    ctx.stroke();
    for (let k = 0; k < len; k += 0.7) {
      ctx.beginPath();
      ctx.moveTo(x + k, y - 0.07);
      ctx.lineTo(x + k, y - 0.22);
      ctx.stroke();
    }
    // 尽头的小亭子
    roundRect(ctx, x + len - 1.2, y - 0.5, 1.0, 0.44, 0.03);
    ctx.fillStyle = '#f4e9d0';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + len - 1.35, y - 0.5);
    ctx.lineTo(x + len - 0.7, y - 0.75);
    ctx.lineTo(x + len - 0.05, y - 0.5);
    ctx.closePath();
    ctx.fillStyle = '#d9453a';
    ctx.fill();
  }

  // ---------------------------------------------------------------------------
  // 沙滩层
  // ---------------------------------------------------------------------------
  renderBeach(ctx, view, scene) {
    const cam = scene.camera;
    const factor = LAYOUT.parallax.beach;
    ctx.save();
    cam.apply(ctx, factor);
    const P = scene.world.tod.palette;
    eachVisible(cam, factor, LAYOUT.spacing.umbrella, view, 3, (i, x) => {
      const worldX = x + cam.x * (1 - factor);
      const type = sectionTypeAt(worldX);
      if (type === 'pier') return;
      const r = hash1(i * 11 + 2);
      const y = lerp(LAYOUT.beachTop + 0.2, LAYOUT.beachBottom - 0.08, hash1(i * 5 + 7));
      if (r < 0.45) this.umbrella(ctx, x, y, scene, i);
      else if (r < 0.62) this.towel(ctx, x, y, scene, i);
      else if (r < 0.72) this.sandcastle(ctx, x, y, scene, i);
      else if (r < 0.74) this.lifeguard(ctx, x, y, scene, i);
    });
    ctx.restore();
  }

  umbrella(ctx, x, y, scene, seed) {
    const hue = Math.floor(hash1(seed * 7 + 1) * 360);
    const c1 = hslToRgb(hue, 0.65, 0.55);
    const c2 = '#fff7e8';
    const tilt = (hash1(seed * 13 + 5) - 0.5) * 0.3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    line(ctx, 0, 0, 0, -0.55);
    ctx.strokeStyle = '#8a7a6a';
    ctx.lineWidth = 0.015;
    ctx.stroke();
    for (let k = 0; k < 6; k++) {
      const a0 = Math.PI + (k / 6) * Math.PI;
      const a1 = Math.PI + ((k + 1) / 6) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(0, -0.55);
      ctx.arc(0, -0.55, 0.3, a0, a1);
      ctx.closePath();
      ctx.fillStyle = css(k % 2 === 0 ? c1 : c2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, -0.55, 0.3, Math.PI, TAU);
    ctx.strokeStyle = 'rgba(60,40,30,0.35)';
    ctx.lineWidth = 0.006;
    ctx.stroke();
    circle(ctx, 0, -0.57, 0.015);
    ctx.fillStyle = '#8a7a6a';
    ctx.fill();
    ctx.restore();
    this.towel(ctx, x + 0.25, y + 0.02, scene, seed + 3);
  }

  towel(ctx, x, y, scene, seed) {
    const hue = Math.floor(hash1(seed * 17 + 3) * 360);
    const c = hslToRgb(hue, 0.5, 0.65);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = css(c);
    ctx.fillRect(-0.2, -0.03, 0.4, 0.06);
    ctx.fillStyle = css('#ffffff', 0.5);
    for (let k = 0; k < 4; k++) ctx.fillRect(-0.18 + k * 0.1, -0.03, 0.03, 0.06);
    ctx.restore();
  }

  sandcastle(ctx, x, y, scene, seed) {
    const P = scene.world.tod.palette;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = css(shade(P.sand, -0.2));
    roundRect(ctx, -0.12, -0.08, 0.24, 0.08, 0.01);
    ctx.fill();
    for (const dx of [-0.08, 0, 0.08]) {
      ctx.fillRect(dx - 0.025, -0.17, 0.05, 0.09);
      ctx.beginPath();
      ctx.moveTo(dx - 0.035, -0.17);
      ctx.lineTo(dx, -0.22);
      ctx.lineTo(dx + 0.035, -0.17);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#d9453a';
    ctx.lineWidth = 0.004;
    line(ctx, 0, -0.22, 0, -0.28);
    ctx.stroke();
    ctx.fillStyle = '#d9453a';
    ctx.beginPath();
    ctx.moveTo(0, -0.28);
    ctx.lineTo(0.05, -0.265);
    ctx.lineTo(0, -0.25);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  lifeguard(ctx, x, y, scene, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#8a7a6a';
    ctx.lineWidth = 0.02;
    for (const dx of [-0.2, 0.2]) {
      line(ctx, dx, 0, dx, -0.45);
      ctx.stroke();
    }
    line(ctx, -0.2, -0.2, 0.2, -0.3);
    ctx.stroke();
    roundRect(ctx, -0.28, -0.75, 0.56, 0.32, 0.02);
    ctx.fillStyle = '#f4e9d0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,30,0.4)';
    ctx.lineWidth = 0.005;
    ctx.stroke();
    ctx.fillStyle = '#3a7ac8';
    ctx.fillRect(-0.1, -0.68, 0.2, 0.16);
    ctx.beginPath();
    ctx.moveTo(-0.34, -0.75);
    ctx.lineTo(0, -0.92);
    ctx.lineTo(0.34, -0.75);
    ctx.closePath();
    ctx.fillStyle = '#d9453a';
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 人行道层
  // ---------------------------------------------------------------------------
  renderSidewalk(ctx, view, scene) {
    const cam = scene.camera;
    const factor = LAYOUT.parallax.farSidewalk;
    ctx.save();
    cam.apply(ctx, factor);
    const baseY = LAYOUT.sidewalkFar[0] + 0.02;

    // 小镇段：一排彩色小屋（画在最前面，因为要遮住海）
    eachVisible(cam, factor, LAYOUT.spacing.house, view, 4, (i, x) => {
      const worldX = x + cam.x * (1 - factor);
      if (sectionTypeAt(worldX) !== 'town') return;
      this.house(ctx, x, baseY, scene, i);
    });

    // 鱼市段：摊位
    eachVisible(cam, factor, 6, view, 4, (i, x) => {
      const worldX = x + cam.x * (1 - factor);
      if (sectionTypeAt(worldX) !== 'market') return;
      this.stall(ctx, x, baseY, scene, i);
    });

    // 码头段：入口拱门
    eachVisible(cam, factor, 10, view, 4, (i, x) => {
      const worldX = x + cam.x * (1 - factor);
      if (sectionTypeAt(worldX) !== 'pier') return;
      if (hash1(i * 19 + 4) < 0.6) return;
      this.pierGate(ctx, x, baseY, scene, i);
    });

    // 路灯
    eachVisible(cam, factor, LAYOUT.spacing.lamp, view, 3, (i, x) => {
      this.lamp(ctx, x, baseY, scene, i);
    });

    // 椰子树
    eachVisible(cam, factor, LAYOUT.spacing.palm, view, 4, (i, x) => {
      const worldX = x + cam.x * (1 - factor);
      const type = sectionTypeAt(worldX);
      if (type === 'town') return;
      if (hash1(i * 23 + 8) < 0.3) return;
      this.palm(ctx, x, baseY, scene, i);
    });

    // 长椅
    eachVisible(cam, factor, LAYOUT.spacing.bench, view, 3, (i, x) => {
      const worldX = x + cam.x * (1 - factor);
      const type = sectionTypeAt(worldX);
      if (type !== 'promenade') return;
      if (hash1(i * 29 + 1) < 0.3) return;
      this.bench(ctx, x, baseY, scene, i);
    });

    // 杂项：路牌、消防栓、垃圾桶、公交站
    eachVisible(cam, factor, 13, view, 3, (i, x) => {
      const worldX = x + cam.x * (1 - factor);
      const type = sectionTypeAt(worldX);
      const r = hash1(i * 31 + 6);
      if (r < 0.25) this.sign(ctx, x, baseY, scene, i);
      else if (r < 0.45) this.hydrant(ctx, x, baseY, scene, i);
      else if (r < 0.6) this.trashcan(ctx, x, baseY, scene, i);
      else if (r < 0.7 && type === 'town') this.busStop(ctx, x, baseY, scene, i);
      else if (r < 0.8 && type === 'market') this.flags(ctx, x, baseY, scene, i);
    });
    ctx.restore();
  }

  house(ctx, x, y, scene, seed) {
    const P = scene.world.tod.palette;
    const hue = Math.floor(hash1(seed * 37 + 1) * 360);
    const body = hslToRgb(hue, 0.42, 0.72);
    const roof = shade(hslToRgb(hue, 0.5, 0.4), -0.1);
    const w = lerp(1.4, 2.2, hash1(seed * 41 + 3));
    const h = lerp(1.1, 1.7, hash1(seed * 43 + 7));
    const night = scene.world.tod.lampsOn;
    ctx.save();
    ctx.translate(x, y);
    // 墙
    ctx.fillStyle = css(body);
    ctx.fillRect(-w / 2, -h, w, h);
    // 墙的阴影
    ctx.fillStyle = css('#000000', 0.08);
    ctx.fillRect(-w / 2, -h * 0.3, w, h * 0.3);
    // 屋顶
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 0.12, -h);
    ctx.lineTo(0, -h - 0.42);
    ctx.lineTo(w / 2 + 0.12, -h);
    ctx.closePath();
    ctx.fillStyle = css(roof);
    ctx.fill();
    // 门
    const doorX = -w * 0.25;
    roundRect(ctx, doorX - 0.14, -0.62, 0.28, 0.62, 0.03);
    ctx.fillStyle = css(shade(body, -0.5));
    ctx.fill();
    circle(ctx, doorX + 0.08, -0.3, 0.02);
    ctx.fillStyle = '#e3b94a';
    ctx.fill();
    // 窗
    for (const wx of [w * 0.12, w * 0.34]) {
      roundRect(ctx, wx - 0.14, -h + 0.2, 0.28, 0.3, 0.02);
      ctx.fillStyle = night > 0.3 ? css('#ffd98a', 0.7 + night * 0.3) : '#9cc8e0';
      ctx.fill();
      ctx.strokeStyle = css('#ffffff', 0.8);
      ctx.lineWidth = 0.02;
      ctx.stroke();
      line(ctx, wx, -h + 0.2, wx, -h + 0.5);
      ctx.lineWidth = 0.01;
      ctx.stroke();
    }
    // 遮阳篷
    if (hash1(seed * 47) > 0.5) {
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 0.05 + (k * (w - 0.1)) / 5, -h + 0.55);
        ctx.lineTo(-w / 2 + 0.05 + ((k + 1) * (w - 0.1)) / 5, -h + 0.55);
        ctx.lineTo(-w / 2 + 0.05 + ((k + 1) * (w - 0.1)) / 5, -h + 0.72);
        ctx.lineTo(-w / 2 + 0.05 + (k * (w - 0.1)) / 5, -h + 0.72);
        ctx.closePath();
        ctx.fillStyle = k % 2 === 0 ? '#f4f1e8' : '#e36f5a';
        ctx.fill();
      }
    }
    // 烟囱
    if (hash1(seed * 53) > 0.5) {
      ctx.fillStyle = css(shade(roof, -0.3));
      ctx.fillRect(w * 0.2, -h - 0.5, 0.16, 0.3);
    }
    ctx.restore();
  }

  stall(ctx, x, y, scene, seed) {
    ctx.save();
    ctx.translate(x, y);
    // 摊台
    ctx.fillStyle = '#5a4630';
    ctx.fillRect(-0.9, -0.5, 1.8, 0.5);
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(-0.95, -0.55, 1.9, 0.08);
    // 台面上的鱼
    ctx.fillStyle = '#9fb8c9';
    for (let k = 0; k < 5; k++) {
      ellipse(ctx, -0.7 + k * 0.3, -0.58, 0.11, 0.025, 0);
      ctx.fill();
    }
    // 支柱
    ctx.strokeStyle = '#5a4630';
    ctx.lineWidth = 0.03;
    for (const dx of [-0.95, 0.95]) {
      line(ctx, dx, 0, dx, -1.2);
      ctx.stroke();
    }
    // 条纹遮阳篷
    for (let k = 0; k < 7; k++) {
      ctx.beginPath();
      ctx.moveTo(-1.1 + (k * 2.2) / 7, -1.2);
      ctx.lineTo(-1.1 + ((k + 1) * 2.2) / 7, -1.2);
      ctx.lineTo(-1.1 + ((k + 1) * 2.2) / 7, -1.0);
      ctx.lineTo(-1.1 + (k * 2.2) / 7, -1.0);
      ctx.closePath();
      ctx.fillStyle = k % 2 === 0 ? '#d9453a' : '#fff7e8';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-1.1, -1.0);
    for (let k = 0; k <= 7; k++) ctx.lineTo(-1.1 + (k * 2.2) / 7, -1.0 + (k % 2 === 0 ? 0.06 : 0));
    ctx.strokeStyle = 'rgba(60,40,30,0.4)';
    ctx.lineWidth = 0.006;
    ctx.stroke();
    // 招牌
    roundRect(ctx, -0.45, -1.62, 0.9, 0.3, 0.04);
    ctx.fillStyle = '#2a4a6a';
    ctx.fill();
    label(ctx, 'FRESH FISH', 0, -1.47, 0.16, '#f4e9d0', { family: FONT, weight: 800 });
    // 冰桶
    ctx.fillStyle = '#c9ced6';
    ctx.fillRect(0.5, -0.75, 0.3, 0.22);
    ctx.fillStyle = '#5b7d99';
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(0.55 + k * 0.08, -0.75);
      ctx.lineTo(0.58 + k * 0.08, -0.88);
      ctx.lineTo(0.62 + k * 0.08, -0.75);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  pierGate(ctx, x, y, scene, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(-0.9, -1.5, 0.12, 1.5);
    ctx.fillRect(0.78, -1.5, 0.12, 1.5);
    ctx.fillStyle = '#d9453a';
    ctx.fillRect(-0.9, -0.7, 0.12, 0.25);
    ctx.fillRect(0.78, -0.7, 0.12, 0.25);
    roundRect(ctx, -1.1, -1.9, 2.2, 0.45, 0.06);
    ctx.fillStyle = '#2a4a6a';
    ctx.fill();
    label(ctx, 'PIER  →', 0, -1.67, 0.3, '#f4e9d0', { family: FONT, weight: 900 });
    ctx.restore();
  }

  lamp(ctx, x, y, scene, seed) {
    const night = scene.world.tod.lampsOn;
    ctx.save();
    ctx.translate(x, y);
    // 底座
    roundRect(ctx, -0.07, -0.08, 0.14, 0.08, 0.02);
    ctx.fillStyle = '#3a4048';
    ctx.fill();
    // 杆
    ctx.strokeStyle = '#3a4048';
    ctx.lineWidth = 0.045;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -0.05);
    ctx.lineTo(0, -1.75);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.moveTo(-0.012, -0.08);
    ctx.lineTo(-0.012, -1.74);
    ctx.stroke();
    // 弯臂伸向路面
    ctx.strokeStyle = '#3a4048';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.moveTo(0, -1.75);
    ctx.quadraticCurveTo(0.02, -2.0, 0.42, -1.98);
    ctx.stroke();
    // 灯罩
    ctx.beginPath();
    ctx.moveTo(0.3, -1.99);
    ctx.lineTo(0.54, -1.99);
    ctx.lineTo(0.5, -1.9);
    ctx.lineTo(0.34, -1.9);
    ctx.closePath();
    ctx.fillStyle = '#2a2f36';
    ctx.fill();
    // 灯泡
    ellipse(ctx, 0.42, -1.88, 0.07, 0.025, 0);
    ctx.fillStyle = night > 0.05 ? css('#fff3b0', 0.6 + night * 0.4) : '#cfd4dc';
    ctx.fill();
    if (night > 0.05) {
      const rg = radialGradient(ctx, 0.42, -1.86, 0.02, 0.9, [
        [0, css('#ffe9a0', 0.45 * night)],
        [1, css('#ffe9a0', 0)],
      ]);
      ctx.fillStyle = rg;
      ctx.fillRect(0.42 - 0.9, -1.86 - 0.9, 1.8, 1.8);
      // 地面上的光斑
      const sg = radialGradient(ctx, 0.42, -0.3, 0.05, 1.2, [
        [0, css('#ffe9a0', 0.22 * night)],
        [1, css('#ffe9a0', 0)],
      ]);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0.42, -0.2, 1.3, 0.25, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  palm(ctx, x, y, scene, seed) {
    const wind = scene.world.weather;
    const t = wind.time;
    const P = scene.world.tod.palette;
    const h = lerp(1.8, 2.8, hash1(seed * 7 + 2));
    const lean = (hash1(seed * 11 + 4) - 0.5) * 0.8;
    const sway = Math.sin(t * 0.9 + seed) * 0.05 + wind.windX * 0.02;
    const top = new Vec2(x + lean + sway, y - h);
    const mid = new Vec2(x + lean * 0.3, y - h * 0.5);
    const base = new Vec2(x, y);
    ctx.save();
    // 树干
    const sampled = sampleSpline([base, mid, top], false, 6, 1);
    const poly = tube(sampled, (u) => lerp(0.16, 0.08, u)).polygon;
    smoothPath(ctx, poly, true, 0.9);
    ctx.fillStyle = css(shade('#9a7a52', (1 - scene.world.tod.daylight) * -0.4));
    ctx.fill();
    ctx.save();
    ctx.clip();
    // 树干上的环纹
    ctx.strokeStyle = 'rgba(60,40,20,0.3)';
    ctx.lineWidth = 0.01;
    ctx.beginPath();
    for (let k = 1; k < 10; k++) {
      const u = k / 10;
      const p = sampled.points[Math.round(u * (sampled.points.length - 1))];
      const n = sampled.normals[Math.round(u * (sampled.points.length - 1))];
      ctx.moveTo(p.x + n.x * 0.08, p.y + n.y * 0.08);
      ctx.lineTo(p.x - n.x * 0.08, p.y - n.y * 0.08);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x - 1, y - h, 2, h);
    ctx.restore();
    // 椰子
    for (const [dx, dy] of [
      [-0.05, 0.06],
      [0.06, 0.08],
      [0.0, 0.12],
    ]) {
      circle(ctx, top.x + dx, top.y + dy, 0.055);
      ctx.fillStyle = '#5a3a1a';
      ctx.fill();
    }
    // 叶子
    const n = 8;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI + (k / (n - 1)) * Math.PI + Math.sin(t * 1.3 + k + seed) * 0.04 + wind.windX * 0.03;
      const len = lerp(0.9, 1.3, hash1(seed * 13 + k));
      const droop = 0.35 + hash1(seed * 17 + k) * 0.3;
      const tip = new Vec2(top.x + Math.cos(a) * len, top.y + Math.sin(a) * len * 0.6 + droop * 0.5);
      const midp = new Vec2(top.x + Math.cos(a) * len * 0.5, top.y + Math.sin(a) * len * 0.5 * 0.6 - 0.12);
      const frond = sampleSpline([top, midp, tip], false, 6, 1);
      const fp = tube(frond, (u) => lerp(0.16, 0.01, u * u)).polygon;
      smoothPath(ctx, fp, true, 0.9);
      ctx.fillStyle = css(k % 2 === 0 ? '#3f8f4f' : '#4ea35a');
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,60,30,0.4)';
      ctx.lineWidth = 0.004;
      ctx.stroke();
    }
    ctx.restore();
  }

  bench(ctx, x, y, scene, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#3a5a4a';
    for (const dx of [-0.3, 0.3]) ctx.fillRect(dx - 0.02, -0.42, 0.04, 0.42);
    ctx.fillStyle = '#8a6a44';
    roundRect(ctx, -0.42, -0.44, 0.84, 0.05, 0.01);
    ctx.fill();
    roundRect(ctx, -0.42, -0.72, 0.84, 0.05, 0.01);
    ctx.fill();
    roundRect(ctx, -0.42, -0.62, 0.84, 0.04, 0.01);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(-0.4, -0.44, 0.8, 0.01);
    ctx.restore();
  }

  sign(ctx, x, y, scene, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#8a8f98';
    ctx.fillRect(-0.02, -1.3, 0.04, 1.3);
    // 「鹈鹕出没」菱形路牌
    ctx.save();
    ctx.translate(0, -1.45);
    ctx.rotate(Math.PI / 4);
    roundRect(ctx, -0.22, -0.22, 0.44, 0.44, 0.04);
    ctx.fillStyle = '#f6c445';
    ctx.fill();
    ctx.strokeStyle = '#2a2320';
    ctx.lineWidth = 0.015;
    ctx.stroke();
    ctx.restore();
    // 牌子上的鹈鹕剪影：一个圆身体 + 长喙
    ellipse(ctx, -0.03, -1.44, 0.08, 0.06, -0.3);
    ctx.fillStyle = '#2a2320';
    ctx.fill();
    circle(ctx, 0.06, -1.52, 0.035);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0.08, -1.53);
    ctx.lineTo(0.17, -1.49);
    ctx.lineTo(0.08, -1.47);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-0.08, -1.38, 0.03, 0.08);
    ctx.fillRect(0.0, -1.38, 0.03, 0.08);
    ctx.restore();
  }

  hydrant(ctx, x, y, scene, seed) {
    ctx.save();
    ctx.translate(x, y);
    roundRect(ctx, -0.06, -0.3, 0.12, 0.3, 0.04);
    ctx.fillStyle = '#d9453a';
    ctx.fill();
    circle(ctx, 0, -0.32, 0.05);
    ctx.fill();
    roundRect(ctx, -0.11, -0.22, 0.22, 0.05, 0.02);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-0.04, -0.28, 0.02, 0.24);
    ctx.restore();
  }

  trashcan(ctx, x, y, scene, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#4a5a4a';
    ctx.beginPath();
    ctx.moveTo(-0.11, -0.4);
    ctx.lineTo(0.11, -0.4);
    ctx.lineTo(0.09, 0);
    ctx.lineTo(-0.09, 0);
    ctx.closePath();
    ctx.fill();
    roundRect(ctx, -0.13, -0.46, 0.26, 0.06, 0.02);
    ctx.fillStyle = '#3a4a3a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 0.006;
    for (const dx of [-0.05, 0, 0.05]) {
      line(ctx, dx, -0.36, dx * 0.8, -0.04);
      ctx.stroke();
    }
    ctx.restore();
  }

  busStop(ctx, x, y, scene, seed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#5a6470';
    ctx.fillRect(-0.7, -1.5, 0.06, 1.5);
    ctx.fillRect(0.64, -1.5, 0.06, 1.5);
    roundRect(ctx, -0.9, -1.6, 1.8, 0.12, 0.03);
    ctx.fillStyle = '#3a4450';
    ctx.fill();
    ctx.fillStyle = 'rgba(160,200,230,0.35)';
    ctx.fillRect(-0.64, -1.48, 0.6, 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(-0.6, -1.44, 0.1, 1.1);
    // 长凳
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(-0.5, -0.42, 1.0, 0.05);
    // 站牌
    ctx.fillStyle = '#2a4a6a';
    roundRect(ctx, 0.3, -1.35, 0.3, 0.5, 0.03);
    ctx.fill();
    label(ctx, 'BUS', 0.45, -1.1, 0.14, '#f4e9d0', { family: FONT, weight: 800 });
    ctx.restore();
  }

  flags(ctx, x, y, scene, seed) {
    const wind = scene.world.weather;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#8a7a6a';
    ctx.lineWidth = 0.015;
    line(ctx, 0, 0, 0, -1.6);
    ctx.stroke();
    const colors = ['#d9453a', '#f6c445', '#3a7ac8', '#4a9a5a'];
    for (let k = 0; k < 3; k++) {
      const fy = -1.55 + k * 0.2;
      const flap = Math.sin(wind.time * 6 + k * 2 + seed) * 0.03 * (1 + Math.abs(wind.windX));
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.quadraticCurveTo(0.15, fy + flap, 0.32, fy + 0.03);
      ctx.lineTo(0.3, fy + 0.12);
      ctx.quadraticCurveTo(0.15, fy + 0.1 + flap, 0, fy + 0.14);
      ctx.closePath();
      ctx.fillStyle = colors[(seed + k) % colors.length];
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 前景层
  // ---------------------------------------------------------------------------
  renderNear(ctx, view, scene) {
    const cam = scene.camera;
    const factor = LAYOUT.parallax.near;
    ctx.save();
    cam.apply(ctx, factor);
    const y = LAYOUT.sidewalkNear[0] + 0.26;
    const P = scene.world.tod.palette;
    eachVisible(cam, factor, LAYOUT.spacing.hedge, view, 3, (i, x) => {
      const r = hash1(i * 7 + 3);
      if (r < 0.12) return; // 偶尔留个口子
      this.hedge(ctx, x, y, scene, i);
    });
    eachVisible(cam, factor, 5.5, view, 3, (i, x) => {
      if (hash1(i * 11 + 9) < 0.4) return;
      this.flowers(ctx, x, y + 0.1, scene, i);
    });
    ctx.restore();
  }

  hedge(ctx, x, y, scene, seed) {
    const P = scene.world.tod.palette;
    const w = lerp(0.9, 1.3, hash1(seed * 5 + 1));
    const h = lerp(0.14, 0.26, hash1(seed * 9 + 2));
    const wind = scene.world.weather;
    const sway = Math.sin(wind.time * 2 + seed) * 0.006 * (1 + Math.abs(wind.windX));
    ctx.save();
    ctx.translate(x, y);
    // 几个圆叠成灌木
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const cx = -w / 2 + (k / 4) * w + sway;
      const cy = -h * (0.6 + 0.4 * Math.sin((k / 4) * Math.PI));
      const r = h * (0.45 + 0.2 * Math.sin((k / 4) * Math.PI));
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, TAU);
    }
    ctx.fillStyle = css(shade(P.grass, -0.25));
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = css(shade(P.grass, 0.1), 0.7);
    for (let k = 0; k < 5; k++) {
      const cx = -w / 2 + (k / 4) * w + sway - 0.03;
      const cy = -h * (0.6 + 0.4 * Math.sin((k / 4) * Math.PI)) - 0.03;
      circle(ctx, cx, cy, h * 0.28);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  flowers(ctx, x, y, scene, seed) {
    const P = scene.world.tod.palette;
    const wind = scene.world.weather;
    const colors = ['#f0566e', '#f6c445', '#ffffff', '#c86bd9', '#ff8a4a'];
    for (let k = 0; k < 5; k++) {
      const fx = x + (hash1(seed * 13 + k) - 0.5) * 1.2;
      const fh = lerp(0.2, 0.42, hash1(seed * 17 + k));
      const sway = Math.sin(wind.time * 2.4 + k + seed) * 0.015 * (1 + Math.abs(wind.windX));
      ctx.strokeStyle = css(shade(P.grass, -0.4));
      ctx.lineWidth = 0.01;
      ctx.beginPath();
      ctx.moveTo(fx, y);
      ctx.quadraticCurveTo(fx + sway * 0.5, y - fh * 0.5, fx + sway, y - fh);
      ctx.stroke();
      const c = colors[Math.floor(hash1(seed * 23 + k) * colors.length)];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * TAU;
        ellipse(ctx, fx + sway + Math.cos(a) * 0.03, y - fh + Math.sin(a) * 0.03, 0.025, 0.014, a);
        ctx.fillStyle = c;
        ctx.fill();
      }
      circle(ctx, fx + sway, y - fh, 0.016);
      ctx.fillStyle = '#f6c445';
      ctx.fill();
    }
  }
}

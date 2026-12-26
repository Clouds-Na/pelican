/**
 * Sea.js —— 海
 *
 * 从海平线到岸边的这一条带：渐变的底色、一排排滚动的波浪线、岸边的白沫、
 * 太阳在水面上的粼光、远处的帆船和货轮、偶尔跃起的海豚。
 * 整条带在一个视差很小的层里，所以看起来很远。
 */

import { TAU, Vec2, hash1, lerp, clamp, smoothstepEdge } from '../core/math.js';
import { linearGradient, circle, polygon } from '../core/draw.js';
import { css, shade } from '../core/color.js';
import { LAYOUT } from './layout.js';

export class Sea {
  constructor(events) {
    this.events = events;
    this.time = 0;
    this.boats = [];
    this.dolphin = null;
    this.dolphinTimer = 9;
    this.ship = { x: 40, speed: 0.05 };
  }

  update(dt, scene) {
    this.time += dt;
    // 海豚：每隔一段时间跳一回
    this.dolphinTimer -= dt;
    if (this.dolphinTimer <= 0 && !this.dolphin) {
      const cam = scene.camera;
      const lx = cam.x * LAYOUT.parallax.seaNear + 4 + Math.random() * 5;
      this.dolphin = { x: lx, y: -1.22, t: 0, dur: 1.3, dir: Math.random() < 0.5 ? 1 : -1 };
      this.dolphinTimer = 12 + Math.random() * 14;
    }
    if (this.dolphin) {
      this.dolphin.t += dt;
      if (this.dolphin.t >= this.dolphin.dur) this.dolphin = null;
    }
    this.ship.x += this.ship.speed * dt;
    if (this.ship.x > scene.camera.x + 90) this.ship.x = scene.camera.x - 60;
  }

  render(ctx, view, scene) {
    const P = scene.world.tod.palette;
    const cam = scene.camera;
    const t = this.time;
    const hz = LAYOUT.horizonY;
    const shore = LAYOUT.shoreY;
    const band = shore - hz;

    // 远海（视差小）
    ctx.save();
    cam.apply(ctx, LAYOUT.parallax.seaFar);
    const halfW = view.w / 2 / cam.scale + 2;
    const cx = cam.x * LAYOUT.parallax.seaFar;
    const g = linearGradient(ctx, 0, hz, 0, shore, [
      [0, css(P.seaFar)],
      [1, css(P.seaNear)],
    ]);
    ctx.fillStyle = g;
    ctx.fillRect(cx - halfW, hz, halfW * 2, band);
    // 海平线
    ctx.fillStyle = css(shade(P.horizon, 0.1), 0.6);
    ctx.fillRect(cx - halfW, hz - 0.004, halfW * 2, 0.008);

    this.renderSunGlitter(ctx, view, scene, cx, halfW);
    this.renderShip(ctx, scene);
    this.renderBoats(ctx, scene, cx, halfW);
    this.renderWaves(ctx, scene, cx, halfW, t);
    this.renderDolphin(ctx, scene, cx, halfW);
    this.renderShore(ctx, scene, cx, halfW, t, P);
    ctx.restore();
  }

  renderSunGlitter(ctx, view, scene, cx, halfW) {
    const sky = scene.world.sky;
    const tod = scene.world.tod;
    if (!sky.sunVisible || tod.sunElev < 0.25) {
      // 太阳低的时候才明显
    }
    const warm = 1 - smoothstepEdge(0.08, 0.45, tod.sunElev);
    if (warm < 0.05 || !sky.sunVisible) return;
    const cam = scene.camera;
    const sx = cam.x * LAYOUT.parallax.seaFar + (sky.sunX - view.w / 2) / cam.scale;
    const g = linearGradient(ctx, 0, LAYOUT.horizonY, 0, LAYOUT.shoreY, [
      [0, css('#ffd9a0', 0.5 * warm)],
      [1, css('#ffd9a0', 0)],
    ]);
    ctx.fillStyle = g;
    const wTop = 0.25;
    const wBot = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx - wTop, LAYOUT.horizonY);
    ctx.lineTo(sx + wTop, LAYOUT.horizonY);
    ctx.lineTo(sx + wBot, LAYOUT.shoreY);
    ctx.lineTo(sx - wBot, LAYOUT.shoreY);
    ctx.closePath();
    ctx.fill();
    // 粼光
    ctx.fillStyle = css('#fff2d0', 0.7 * warm);
    for (let i = 0; i < 40; i++) {
      const u = hash1(i * 7 + 3);
      const v = hash1(i * 11 + 5);
      const y = LAYOUT.horizonY + v * (LAYOUT.shoreY - LAYOUT.horizonY);
      const w = lerp(wTop, wBot, v) * 0.9;
      const flick = Math.sin(this.time * (2 + u * 4) + i) > 0.3 ? 1 : 0;
      if (!flick) continue;
      const x = sx + (u - 0.5) * 2 * w;
      ctx.fillRect(x, y, 0.03 + v * 0.05, 0.006);
    }
  }

  renderWaves(ctx, scene, cx, halfW, t) {
    const P = scene.world.tod.palette;
    const hz = LAYOUT.horizonY;
    const shore = LAYOUT.shoreY;
    const rows = 7;
    for (let r = 0; r < rows; r++) {
      const u = (r + 1) / (rows + 1);
      const y = lerp(hz, shore, u * u);
      const amp = lerp(0.003, 0.014, u);
      const k = lerp(2.6, 1.3, u);
      const spd = lerp(0.5, 1.1, u) * (r % 2 === 0 ? 1 : -1);
      ctx.beginPath();
      const step = 0.5;
      for (let x = cx - halfW - step; x <= cx + halfW + step; x += step) {
        const yy = y + Math.sin(x * k + t * spd + r * 1.7) * amp + Math.sin(x * k * 0.37 + t * 0.4) * amp * 0.6;
        if (x === cx - halfW - step) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = css(shade(P.seaNear, 0.45), lerp(0.25, 0.55, u));
      ctx.lineWidth = lerp(0.004, 0.012, u);
      ctx.stroke();
    }
    // 近岸的浪尖白沫
    ctx.fillStyle = css('#ffffff', 0.5);
    for (let i = 0; i < 26; i++) {
      const u = hash1(i * 13 + 1);
      const v = hash1(i * 17 + 2);
      const x = cx + (u - 0.5) * 2 * halfW * 0.9 + Math.sin(t * 0.3 + i) * 0.3;
      const y = lerp(hz, shore, 0.6 + v * 0.38);
      const k = Math.sin(t * 1.3 + i * 2.1) * 0.5 + 0.5;
      ctx.fillRect(x, y, 0.04 + v * 0.06, 0.006);
      if (k > 0.6) ctx.fillRect(x + 0.02, y - 0.008, 0.025, 0.005);
    }
  }

  renderShore(ctx, scene, cx, halfW, t, P) {
    const shore = LAYOUT.shoreY;
    // 岸边白沫：一条上下起伏的带
    const breath = Math.sin(t * 0.8) * 0.03;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, shore + 0.02);
    for (let x = cx - halfW; x <= cx + halfW; x += 0.4) {
      ctx.lineTo(x, shore - 0.01 + Math.sin(x * 1.9 + t * 1.4) * 0.012 + breath);
    }
    ctx.lineTo(cx + halfW, shore + 0.06 + breath);
    for (let x = cx + halfW; x >= cx - halfW; x -= 0.4) {
      ctx.lineTo(x, shore + 0.04 + Math.sin(x * 1.3 - t * 0.9) * 0.01 + breath);
    }
    ctx.closePath();
    ctx.fillStyle = css('#ffffff', 0.75);
    ctx.fill();
  }

  renderBoats(ctx, scene, cx, halfW) {
    const t = this.time;
    const spacing = 19;
    const i0 = Math.floor((cx - halfW) / spacing);
    const i1 = Math.ceil((cx + halfW) / spacing);
    for (let i = i0; i <= i1; i++) {
      const r = hash1(i * 29 + 11);
      if (r < 0.35) continue;
      const x = i * spacing + hash1(i * 7 + 3) * 8 + Math.sin(t * 0.05 + i) * 2;
      const y = lerp(LAYOUT.horizonY + 0.06, LAYOUT.shoreY - 0.1, hash1(i * 19 + 5) * 0.6);
      const s = lerp(0.05, 0.1, (y - LAYOUT.horizonY) / (LAYOUT.shoreY - LAYOUT.horizonY));
      this.sailboat(ctx, x, y + Math.sin(t * 1.3 + i) * 0.004, s, r, Math.sin(t * 0.7 + i) * 0.04);
    }
  }

  sailboat(ctx, x, y, s, r, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    // 倒影
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(-s * 1.2, 0, s * 2.4, s * 0.25);
    // 船身
    ctx.beginPath();
    ctx.moveTo(-s * 1.3, -s * 0.1);
    ctx.lineTo(s * 1.3, -s * 0.1);
    ctx.lineTo(s * 0.9, s * 0.25);
    ctx.lineTo(-s * 1.0, s * 0.25);
    ctx.closePath();
    ctx.fillStyle = r > 0.7 ? '#f4f1e8' : '#3d4a5c';
    ctx.fill();
    // 桅杆
    ctx.strokeStyle = '#2a2320';
    ctx.lineWidth = s * 0.06;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.1);
    ctx.lineTo(0, -s * 2.2);
    ctx.stroke();
    // 主帆
    ctx.beginPath();
    ctx.moveTo(s * 0.08, -s * 2.1);
    ctx.lineTo(s * 0.08, -s * 0.25);
    ctx.lineTo(s * 1.2, -s * 0.25);
    ctx.closePath();
    ctx.fillStyle = r > 0.5 ? '#ffffff' : '#f7e7c6';
    ctx.fill();
    // 前帆
    ctx.beginPath();
    ctx.moveTo(-s * 0.08, -s * 1.9);
    ctx.lineTo(-s * 0.08, -s * 0.3);
    ctx.lineTo(-s * 0.9, -s * 0.3);
    ctx.closePath();
    ctx.fillStyle = r > 0.5 ? '#f1ece0' : '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  renderShip(ctx, scene) {
    const x = this.ship.x;
    const y = LAYOUT.horizonY + 0.03;
    ctx.save();
    ctx.translate(x, y);
    // 货轮：远处的剪影
    ctx.fillStyle = '#2d3a4c';
    ctx.beginPath();
    ctx.moveTo(-2.4, 0);
    ctx.lineTo(2.4, 0);
    ctx.lineTo(2.0, 0.14);
    ctx.lineTo(-2.2, 0.14);
    ctx.closePath();
    ctx.fill();
    // 集装箱
    const colors = ['#c84a3a', '#3a7ac8', '#e0a030', '#4a9a5a', '#d8d8d8'];
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = colors[(i * 3 + j) % colors.length];
        ctx.fillRect(-1.8 + i * 0.36, -0.12 * (j + 1), 0.32, 0.1);
      }
    }
    // 舰桥
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(1.5, -0.42, 0.4, 0.4);
    ctx.fillStyle = '#2d3a4c';
    ctx.fillRect(1.55, -0.38, 0.3, 0.08);
    ctx.restore();
  }

  renderDolphin(ctx, scene, cx, halfW) {
    const d = this.dolphin;
    if (!d) return;
    if (d.x < cx - halfW || d.x > cx + halfW) return;
    const k = d.t / d.dur;
    const y = -1.2 - Math.sin(k * Math.PI) * 0.18;
    const x = d.x + (k - 0.5) * 0.5 * d.dir;
    const angle = Math.cos(k * Math.PI) * -1.2 * d.dir;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // 海豚的身体：一道弯月
    ctx.beginPath();
    ctx.moveTo(-0.09, 0);
    ctx.quadraticCurveTo(0, -0.06, 0.1, 0.0);
    ctx.quadraticCurveTo(0, -0.02, -0.09, 0);
    ctx.closePath();
    ctx.fillStyle = '#4a5a70';
    ctx.fill();
    // 背鳍
    ctx.beginPath();
    ctx.moveTo(-0.01, -0.045);
    ctx.lineTo(0.02, -0.085);
    ctx.lineTo(0.04, -0.04);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // 水花
    const splash = Math.sin(k * Math.PI);
    ctx.fillStyle = css('#ffffff', 0.6 * (1 - splash));
    ctx.beginPath();
    ctx.arc(x, -1.2, 0.04 + 0.05 * (1 - splash), Math.PI, TAU);
    ctx.fill();
  }
}

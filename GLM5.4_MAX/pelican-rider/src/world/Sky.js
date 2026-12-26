/**
 * Sky.js —— 天空
 *
 * 渐变 + 太阳 / 月亮 + 星星 + 流星。
 * 太阳沿一条弧线从左到右划过，日落时贴着海平线变成一个橙红的圆；
 * 夜里星星按确定性哈希布满天空，各自以不同的频率闪烁，偶尔划过一颗流星。
 */

import { TAU, hash1, hash2, clamp, lerp, smoothstepEdge } from '../core/math.js';
import { circle, linearGradient, radialGradient } from '../core/draw.js';
import { css, lerpColor, shade, hslToRgb } from '../core/color.js';
import { LAYOUT } from './layout.js';

export class Sky {
  constructor(events) {
    this.events = events;
    this.stars = [];
    for (let i = 0; i < 170; i++) {
      this.stars.push({
        x: hash1(i * 3 + 1),
        y: hash1(i * 3 + 2) * 0.6,
        r: 0.5 + hash1(i * 3 + 3) * 1.4,
        tw: 1.5 + hash1(i * 7 + 11) * 4,
        ph: hash1(i * 5 + 17) * TAU,
        big: hash1(i * 11 + 23) > 0.93,
      });
    }
    this.meteor = null;
    this.meteorTimer = 4;
    this.time = 0;
  }

  update(dt, scene) {
    this.time += dt;
    const tod = scene.world.tod;
    if (tod.palette.star > 0.4 && !this.meteor) {
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        const dir = hash1(Math.floor(this.time)) > 0.5 ? 1 : -1;
        this.meteor = {
          x: 0.2 + Math.random() * 0.6,
          y: 0.05 + Math.random() * 0.25,
          vx: dir * (0.5 + Math.random() * 0.3),
          vy: 0.18 + Math.random() * 0.1,
          life: 0,
          max: 0.9 + Math.random() * 0.4,
        };
        this.meteorTimer = 6 + Math.random() * 10;
      }
    }
    if (this.meteor) {
      this.meteor.life += dt;
      this.meteor.x += this.meteor.vx * dt;
      this.meteor.y += this.meteor.vy * dt;
      if (this.meteor.life >= this.meteor.max) this.meteor = null;
    }
  }

  /** 在屏幕坐标下画（不经过相机变换） */
  render(ctx, view, scene) {
    const tod = scene.world.tod;
    const P = tod.palette;
    const cam = scene.camera;
    const horizon = cam.horizonScreenY(LAYOUT.horizonY);
    const { w, h } = view;

    // 渐变
    const g = linearGradient(ctx, 0, 0, 0, horizon + 2, [
      [0, css(P.skyTop)],
      [0.7, css(P.skyBottom)],
      [1, css(P.horizon)],
    ]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    this.renderStars(ctx, view, scene, horizon);
    this.renderSunMoon(ctx, view, scene, horizon);

    // 日出 / 日落时地平线上的一圈暖光
    if (tod.golden > 0.02) {
      const sx = w * (tod.dawn > tod.dusk ? 0.12 : 0.88);
      const rg = radialGradient(ctx, sx, horizon, 0, w * 0.6, [
        [0, css('#ffd9a0', 0.55 * tod.golden)],
        [0.4, css('#ffb070', 0.22 * tod.golden)],
        [1, css('#ffb070', 0)],
      ]);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
  }

  renderStars(ctx, view, scene, horizon) {
    const alpha = scene.world.tod.palette.star;
    if (alpha < 0.02) return;
    const { w, h } = view;
    const t = this.time;
    ctx.save();
    for (const s of this.stars) {
      const tw = 0.55 + 0.45 * Math.sin(t * s.tw + s.ph);
      const a = alpha * tw;
      const x = s.x * w;
      const y = s.y * horizon;
      const r = s.r * (view.dpr ? 1 : 1) * (w / 1920 + 0.4);
      ctx.globalAlpha = a;
      ctx.fillStyle = s.big ? '#fff6d8' : '#ffffff';
      if (s.big) {
        // 大星星画成四角星
        ctx.beginPath();
        ctx.moveTo(x, y - r * 2.2);
        ctx.lineTo(x + r * 0.5, y - r * 0.5);
        ctx.lineTo(x + r * 2.2, y);
        ctx.lineTo(x + r * 0.5, y + r * 0.5);
        ctx.lineTo(x, y + r * 2.2);
        ctx.lineTo(x - r * 0.5, y + r * 0.5);
        ctx.lineTo(x - r * 2.2, y);
        ctx.lineTo(x - r * 0.5, y - r * 0.5);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
    }
    // 流星
    if (this.meteor) {
      const m = this.meteor;
      const k = m.life / m.max;
      const a = Math.sin(k * Math.PI) * alpha;
      const x = m.x * w;
      const y = m.y * horizon;
      const len = 0.08 * w;
      const mg = linearGradient(ctx, x, y, x - m.vx * len * 2, y - m.vy * len * 2, [
        [0, css('#ffffff', a)],
        [1, css('#ffffff', 0)],
      ]);
      ctx.strokeStyle = mg;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - m.vx * len * 2, y - m.vy * len * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderSunMoon(ctx, view, scene, horizon) {
    const tod = scene.world.tod;
    const { w, h } = view;
    const t = tod.hour;

    // 太阳：弧线
    const arc = tod.sunArc;
    const sunX = lerp(w * 0.08, w * 0.92, arc);
    const sunY = horizon - Math.sin(arc * Math.PI) * h * 0.62;
    const elev = tod.sunElev;
    if (elev > -0.12) {
      const warm = 1 - smoothstepEdge(0.05, 0.5, elev);
      const color = lerpColor([255, 250, 225], [255, 140, 70], warm);
      const r = lerp(0.028, 0.045, warm) * h;
      const glowR = r * (4 + warm * 3);
      const a = smoothstepEdge(-0.12, 0.0, elev);
      ctx.save();
      ctx.globalAlpha = a;
      const rg = radialGradient(ctx, sunX, sunY, r * 0.6, glowR, [
        [0, css(color, 0.6)],
        [0.35, css(color, 0.22)],
        [1, css(color, 0)],
      ]);
      ctx.fillStyle = rg;
      ctx.fillRect(sunX - glowR, sunY - glowR, glowR * 2, glowR * 2);
      circle(ctx, sunX, sunY, r);
      const sg = radialGradient(ctx, sunX - r * 0.3, sunY - r * 0.3, 0, r, [
        [0, css(shade(color, 0.5))],
        [0.7, css(color)],
        [1, css(shade(color, -0.1))],
      ]);
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.restore();
      this.sunX = sunX;
      this.sunY = sunY;
      this.sunR = r;
      this.sunVisible = a > 0.5;
    } else {
      this.sunVisible = false;
    }

    // 月亮：和太阳反相
    const moonArc = clamp(((t + 12) % 24 - 6) / 12, 0, 1);
    const moonVisible = 1 - tod.daylight;
    if (moonVisible > 0.02) {
      const mx = lerp(w * 0.1, w * 0.9, moonArc);
      const my = horizon - Math.sin(moonArc * Math.PI) * h * 0.6;
      const r = 0.032 * h;
      ctx.save();
      ctx.globalAlpha = moonVisible;
      const rg = radialGradient(ctx, mx, my, r * 0.5, r * 3.2, [
        [0, css('#dfe8ff', 0.25)],
        [1, css('#dfe8ff', 0)],
      ]);
      ctx.fillStyle = rg;
      ctx.fillRect(mx - r * 3.2, my - r * 3.2, r * 6.4, r * 6.4);
      circle(ctx, mx, my, r);
      ctx.fillStyle = '#f3f1e1';
      ctx.fill();
      // 环形山
      ctx.fillStyle = 'rgba(180,178,160,0.55)';
      for (const [cx, cy, cr] of [
        [-0.3, -0.25, 0.18],
        [0.25, 0.1, 0.22],
        [-0.15, 0.4, 0.12],
        [0.4, -0.35, 0.1],
        [-0.45, 0.15, 0.09],
      ]) {
        circle(ctx, mx + cx * r, my + cy * r, cr * r);
        ctx.fill();
      }
      // 阴影：用天空在该高度的颜色盖出一个弯月
      const P = tod.palette;
      const skyHere = lerpColor(P.skyTop, P.skyBottom, clamp(my / horizon, 0, 1));
      circle(ctx, mx + r * 0.42, my - r * 0.18, r * 0.92);
      ctx.fillStyle = css(skyHere);
      ctx.fill();
      ctx.restore();
    }
  }
}

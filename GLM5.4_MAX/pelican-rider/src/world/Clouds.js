/**
 * Clouds.js —— 云
 *
 * 卡通风格的积云：几个圆球叠在一个平底上。每朵云的位置、大小、球的个数都由哈希决定，
 * 所以卷轴滚动时云是「固定」的；它们还会随时间慢慢飘。
 * 两层：远层小而慢，近层大而快一点。颜色跟随昼夜调色板。
 */

import { TAU, hash1, hash2, lerp, clamp } from '../core/math.js';
import { circle, roundRect, linearGradient } from '../core/draw.js';
import { css, shade } from '../core/color.js';
import { LAYOUT } from './layout.js';

const PUFFS = [
  [-0.55, 0.0, 0.28],
  [-0.3, -0.18, 0.36],
  [0.0, -0.3, 0.44],
  [0.32, -0.16, 0.36],
  [0.58, 0.0, 0.26],
  [0.12, -0.05, 0.4],
  [-0.15, -0.05, 0.42],
];

export class Clouds {
  constructor(events) {
    this.events = events;
    this.layers = [
      { factor: LAYOUT.parallax.cloudsFar, spacing: 7.5, count: 3, yMin: -3.0, yMax: -2.15, sMin: 0.5, sMax: 0.85, alpha: 0.7, drift: 0.06 },
      { factor: LAYOUT.parallax.cloudsNear, spacing: 11, count: 2, yMin: -2.8, yMax: -1.8, sMin: 0.85, sMax: 1.35, alpha: 1, drift: 0.11 },
    ];
    this.time = 0;
    this.offset = 0;
  }

  update(dt, scene) {
    const wind = scene.world.weather.windX;
    this.offset += (0.12 + wind * 0.025) * dt;
  }

  render(ctx, view, scene) {
    const P = scene.world.tod.palette;
    const cam = scene.camera;
    const night = scene.world.tod.night;
    const cloudColor = P.cloud;
    for (const layer of this.layers) {
      ctx.save();
      cam.apply(ctx, layer.factor);
      const halfW = view.w / 2 / cam.scale + 3;
      const cx = cam.x * layer.factor - this.offset * layer.drift * 10;
      const i0 = Math.floor((cx - halfW) / layer.spacing);
      const i1 = Math.ceil((cx + halfW) / layer.spacing);
      for (let i = i0; i <= i1; i++) {
        const r = hash1(i * 17 + layer.factor * 1000);
        if (r < 0.25) continue;
        const x = i * layer.spacing + hash1(i * 31 + 7) * layer.spacing * 0.6;
        const y = lerp(layer.yMin, layer.yMax, hash1(i * 13 + 3));
        const s = lerp(layer.sMin, layer.sMax, hash1(i * 23 + 9));
        const n = 4 + Math.floor(hash1(i * 41 + 5) * 4);
        this.drawCloud(ctx, x, y, s, n, cloudColor, layer.alpha, night);
      }
      ctx.restore();
    }
  }

  drawCloud(ctx, x, y, s, n, color, alpha, night) {
    const top = css(shade(color, 0.18));
    const bottom = css(shade(color, -0.16));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    // 平底
    roundRect(ctx, x - 0.95 * s, y - 0.3 * s, 1.9 * s, 0.3 * s, 0.15 * s);
    for (let i = 0; i < n; i++) {
      const [dx, dy, r] = PUFFS[i % PUFFS.length];
      const wob = Math.sin(this.time * 0.3 + i + x) * 0.01;
      ctx.moveTo(x + (dx + r) * s, y + (dy + wob) * s);
      ctx.arc(x + dx * s, y + (dy + wob) * s, r * s, 0, TAU);
    }
    const g = linearGradient(ctx, x, y - 0.8 * s, x, y, [
      [0, top],
      [0.6, css(color)],
      [1, bottom],
    ]);
    ctx.fillStyle = g;
    ctx.fill();
    // 底部阴影
    ctx.save();
    ctx.clip();
    ctx.fillStyle = css('#6a7aa0', night > 0.5 ? 0.25 : 0.12);
    ctx.fillRect(x - 1.1 * s, y - 0.2 * s, 2.2 * s, 0.25 * s);
    ctx.restore();
    ctx.restore();
  }
}

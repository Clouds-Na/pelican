/**
 * Terrain.js —— 地形
 *
 * 沙滩、栏杆、人行道、路缘、沥青路、近侧步道。
 * 每一条带都是横向连续的，所以直接在路面层（视差 1）的变换里填满整个视野；
 * 只有纹理（地砖缝、栏杆柱）需要按各自视差层单独滚动。
 */

import { hash1, lerp } from '../core/math.js';
import { linearGradient, roundRect } from '../core/draw.js';
import { css, shade } from '../core/color.js';
import { LAYOUT, sectionTypeAt } from './layout.js';

export class Terrain {
  constructor(events) {
    this.events = events;
  }

  render(ctx, view, scene) {
    const cam = scene.camera;
    const P = scene.world.tod.palette;
    const night = scene.world.tod.night;
    const left = cam.x - view.w / 2 / cam.scale - 1;
    const right = cam.x + view.w / 2 / cam.scale + 1;
    const w = right - left;

    // 1. 沙滩（从岸线到栏杆脚下）
    const bt = LAYOUT.beachTop;
    const bb = LAYOUT.beachBottom;
    const sg = linearGradient(ctx, 0, bt, 0, bb, [
      [0, css(shade(P.sand, -0.18))],
      [0.25, css(P.sand)],
      [1, css(shade(P.sand, -0.06))],
    ]);
    ctx.fillStyle = sg;
    ctx.fillRect(left, bt, w, bb - bt + 0.05);
    // 湿沙
    ctx.fillStyle = css(shade(P.sand, -0.22), 0.5);
    ctx.fillRect(left, bt, w, 0.06);
    // 沙滩上的小点
    ctx.fillStyle = css(shade(P.sand, -0.3), 0.35);
    for (let i = Math.floor(left * 3); i < right * 3; i++) {
      const x = i / 3 + hash1(i) * 0.3;
      const y = lerp(bt + 0.08, bb - 0.02, hash1(i * 3 + 1));
      ctx.fillRect(x, y, 0.012, 0.006);
    }

    // 2. 栏杆（视差 0.7）
    this.railing(ctx, view, scene, P);

    // 3. 远侧人行道 + 路缘（视差 0.85）
    this.sidewalk(ctx, view, scene, P, LAYOUT.parallax.farSidewalk, LAYOUT.sidewalkFar, true, night);

    // 4. 沥青路（视差 1）
    const rf = LAYOUT.roadFar;
    const rn = LAYOUT.roadNear;
    const rg = linearGradient(ctx, 0, rf, 0, rn, [
      [0, css(shade(P.road, 0.1))],
      [0.5, css(P.road)],
      [1, css(shade(P.road, -0.12))],
    ]);
    ctx.fillStyle = rg;
    ctx.fillRect(left, rf, w, rn - rf);
    // 路面的颗粒
    ctx.fillStyle = css('#000000', 0.08);
    for (let i = Math.floor(left * 6); i < right * 6; i++) {
      const x = i / 6 + hash1(i * 5 + 2) * 0.2;
      const y = lerp(rf + 0.02, rn - 0.02, hash1(i * 7 + 4));
      ctx.fillRect(x, y, 0.02, 0.008);
    }
    // 远侧路缘的面
    ctx.fillStyle = css(shade(P.road, -0.3));
    ctx.fillRect(left, rf - LAYOUT.curbH, w, LAYOUT.curbH);
    ctx.fillStyle = css(shade(P.road, 0.25), 0.5);
    ctx.fillRect(left, rf - LAYOUT.curbH - 0.006, w, 0.008);

    // 5. 近侧路缘 + 步道
    this.sidewalk(ctx, view, scene, P, 1.0, LAYOUT.sidewalkNear, false, night);
    ctx.fillStyle = css(shade(P.road, -0.3));
    ctx.fillRect(left, rn, w, LAYOUT.curbH);
    ctx.fillStyle = css(shade(P.road, 0.25), 0.5);
    ctx.fillRect(left, rn - 0.004, w, 0.008);
  }

  /** 一条人行道带 + 地砖缝 */
  sidewalk(ctx, view, scene, P, factor, range, far, night) {
    const cam = scene.camera;
    const [y0, y1] = range;
    const left = cam.x - view.w / 2 / cam.scale - 1;
    const right = cam.x + view.w / 2 / cam.scale + 1;
    const w = right - left;
    // 一直填到屏幕底部以下，开场镜头拉远时也不会露出天空色
    const bottom = Math.max(y1, cam.viewBottom + 1.5);
    const base = far ? shade(P.sand, -0.08) : shade(P.sand, -0.02);
    const g = linearGradient(ctx, 0, y0, 0, y1, [
      [0, css(shade(base, -0.12))],
      [1, css(shade(base, 0.08))],
    ]);
    ctx.fillStyle = g;
    ctx.fillRect(left, y0, w, bottom - y0);
    // 地砖：按视差层滚动
    ctx.save();
    ctx.translate(cam.x * (1 - factor), 0);
    const step = far ? 0.6 : 0.8;
    const ox = cam.x * (1 - factor);
    const i0 = Math.floor((left - ox) / step);
    const i1 = Math.ceil((right - ox) / step);
    ctx.strokeStyle = css('#000000', 0.1);
    ctx.lineWidth = 0.006;
    ctx.beginPath();
    for (let i = i0; i <= i1; i++) {
      const x = i * step;
      ctx.moveTo(x, y0);
      ctx.lineTo(x, bottom);
    }
    const rows = Math.ceil((bottom - y0) / step);
    for (let r = 1; r < rows; r++) {
      const y = y0 + r * step;
      ctx.moveTo(left - ox, y);
      ctx.lineTo(right - ox, y);
    }
    ctx.stroke();
    // 近侧步道偶尔有一块颜色不同的砖
    if (!far) {
      for (let i = i0; i <= i1; i++) {
        if (hash1(i * 3 + 9) < 0.8) continue;
        ctx.fillStyle = css(shade(base, hash1(i) > 0.5 ? -0.18 : 0.12), 0.6);
        ctx.fillRect(i * step + 0.01, y0 + 0.01, step - 0.02, step - 0.01);
      }
    }
    ctx.restore();
  }

  /** 海边栏杆：柱子 + 两道横杆，在码头段留出缺口 */
  railing(ctx, view, scene, P) {
    const cam = scene.camera;
    const factor = LAYOUT.parallax.railing;
    ctx.save();
    cam.apply(ctx, factor);
    const halfW = view.w / 2 / cam.scale + 2;
    const cx = cam.x * factor;
    const y = LAYOUT.railingY;
    const spacing = 1.6;
    const i0 = Math.floor((cx - halfW) / spacing);
    const i1 = Math.ceil((cx + halfW) / spacing);
    const color = css(shade(P.grass, -0.1));
    const hi = css(shade(P.grass, 0.35));
    ctx.lineCap = 'round';
    // 横杆
    for (const dy of [0, -0.22]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      ctx.moveTo(cx - halfW, y + dy - 0.08);
      ctx.lineTo(cx + halfW, y + dy - 0.08);
      ctx.stroke();
      ctx.strokeStyle = hi;
      ctx.lineWidth = 0.008;
      ctx.beginPath();
      ctx.moveTo(cx - halfW, y + dy - 0.095);
      ctx.lineTo(cx + halfW, y + dy - 0.095);
      ctx.stroke();
    }
    // 柱子
    for (let i = i0; i <= i1; i++) {
      const x = i * spacing;
      // 码头段：留缺口
      const type = sectionTypeAt((x - cx) / factor + cam.x);
      ctx.fillStyle = color;
      roundRect(ctx, x - 0.025, y - 0.32, 0.05, 0.34, 0.01);
      ctx.fill();
      ctx.fillStyle = hi;
      ctx.fillRect(x - 0.018, y - 0.31, 0.012, 0.3);
      ctx.beginPath();
      ctx.arc(x, y - 0.33, 0.03, Math.PI, 0);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - 0.008, y - 0.34, 0.01, 0, Math.PI * 2);
      ctx.fillStyle = hi;
      ctx.fill();
    }
    ctx.restore();
  }
}

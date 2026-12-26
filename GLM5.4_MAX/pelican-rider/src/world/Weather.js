/**
 * Weather.js —�?�? *
 * 风是整个世界「活着」的关键：椰子树、旗帜、鹈鹕的冠羽和尾羽、云的速度、飘落的叶子都听它的�? * 基础风是缓慢变化的噪声，阵风则是间歇出现的脉冲�? */

import { fbm1, noise1, smoothstepEdge, rand } from '../core/math.js';

export class Weather {
  constructor() {
    this.time = 0;
    this.windX = 0;
    this.windY = 0;
    this.gust = 0;
    this.gustDir = 1;
    this.base = 0;
    this.strength = 0;
  }

  update(dt, scene) {
    this.time += dt;
    const t = this.time;
    this.base = fbm1(t * 0.07, 3, 3) * 2.2;
    const g = smoothstepEdge(0.25, 0.85, noise1(t * 0.22, 17) * 0.5 + 0.5);
    if (g > 0.02 && this.gust < 0.02) this.gustDir = rand(-1, 1) > -0.3 ? 1 : -1;
    this.gust = g * 4.5;
    this.windX = this.base + this.gust * this.gustDir;
    this.windY = noise1(t * 0.13, 9) * 0.6 + noise1(t * 1.1, 5) * 0.25 * (this.gust / 4.5);
    this.strength = Math.abs(this.windX);
  }

  /** 作用于某个物体的风（带一点局部差异） */
  at(seed = 0) {
    const t = this.time;
    return {
      x: this.windX + noise1(t * 0.9 + seed * 7, seed + 100) * 0.6,
      y: this.windY + noise1(t * 1.3 + seed * 5, seed + 200) * 0.3,
    };
  }
}

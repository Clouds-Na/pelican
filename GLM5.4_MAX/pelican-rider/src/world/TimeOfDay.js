/**
 * TimeOfDay.js —— 昼夜循环与调色板
 *
 * 一天 24 小时压缩到几分钟里循环。太阳沿一条弧线划过天空，夜里换成月亮和星星；
 * 天空、海、路、沙的颜色都在关键帧之间插值，同时给演员（鹈鹕 + 自行车）
 * 一个「环境光色」，用它做 multiply 让夜里的白鹈鹕泛蓝、黄昏时泛橙。
 */

import { smoothstepEdge, clamp, lerp } from '../core/math.js';
import { lerpColor, hexToRgb, gradientAt, css } from '../core/color.js';

/** 各时刻的颜色关键帧（小时 → 颜色） */
const KEYS = [
  { h: 0, skyTop: '#0a1230', skyBottom: '#1b2b52', seaFar: '#16305a', seaNear: '#0f2347', sand: '#3a4058', road: '#2a2d36', grass: '#1e3a30', ambient: '#6f7fb8', horizon: '#22345c', star: 1, cloud: '#2a3458' },
  { h: 4.5, skyTop: '#121c44', skyBottom: '#2d3a66', seaFar: '#1c3a66', seaNear: '#14305a', sand: '#4a4c62', road: '#30333d', grass: '#24443a', ambient: '#8a90c4', horizon: '#34457a', star: 0.75, cloud: '#3a4470' },
  { h: 6, skyTop: '#3b4a8c', skyBottom: '#f0a070', seaFar: '#5a6fa0', seaNear: '#c4886a', sand: '#b89a86', road: '#4e4a52', grass: '#3f6a4a', ambient: '#ffd2b4', horizon: '#f4b080', star: 0.1, cloud: '#f0b090' },
  { h: 7.5, skyTop: '#5e97dc', skyBottom: '#f6d6b0', seaFar: '#3a84c6', seaNear: '#8ecdea', sand: '#ecd6a8', road: '#6a6c72', grass: '#5f9e5c', ambient: '#fff1e0', horizon: '#f8d8b8', star: 0, cloud: '#fff0e0' },
  { h: 10, skyTop: '#3d8de6', skyBottom: '#c9e8f8', seaFar: '#2a7fc8', seaNear: '#6ac6ea', sand: '#f1dfa9', road: '#6e7076', grass: '#6fb36a', ambient: '#fffaf0', horizon: '#cfe9f6', star: 0, cloud: '#ffffff' },
  { h: 13, skyTop: '#3588e8', skyBottom: '#c4e9fb', seaFar: '#2678c6', seaNear: '#62c4ec', sand: '#f4e3ae', road: '#70727a', grass: '#74b86e', ambient: '#ffffff', horizon: '#cae6f6', star: 0, cloud: '#ffffff' },
  { h: 16.5, skyTop: '#4a8fdc', skyBottom: '#e2e2d6', seaFar: '#2f7fc0', seaNear: '#6bbfe0', sand: '#f0d9a0', road: '#6c6e74', grass: '#6aae62', ambient: '#fff0d8', horizon: '#e2dccc', star: 0, cloud: '#fff4e4' },
  { h: 18, skyTop: '#5a5c9e', skyBottom: '#ff9a48', seaFar: '#6a6a9c', seaNear: '#e0905c', sand: '#d9a67a', road: '#5a4e56', grass: '#4e7a48', ambient: '#ffc79c', horizon: '#ff9e58', star: 0, cloud: '#ffb080' },
  { h: 19.3, skyTop: '#262e62', skyBottom: '#c05a6c', seaFar: '#3a3a72', seaNear: '#8a4a66', sand: '#7a6474', road: '#3c3a48', grass: '#2e4e3c', ambient: '#c8a0c0', horizon: '#b05870', star: 0.35, cloud: '#9a5a7a' },
  { h: 21, skyTop: '#0f1a3a', skyBottom: '#2a3562', seaFar: '#1a3060', seaNear: '#122a52', sand: '#4a4c62', road: '#30333d', grass: '#24443a', ambient: '#8490c4', horizon: '#2c3c6c', star: 0.85, cloud: '#2c3860' },
  { h: 24, skyTop: '#0a1230', skyBottom: '#1b2b52', seaFar: '#16305a', seaNear: '#0f2347', sand: '#3a4058', road: '#2a2d36', grass: '#1e3a30', ambient: '#6f7fb8', horizon: '#22345c', star: 1, cloud: '#2a3458' },
];

const COLOR_FIELDS = ['skyTop', 'skyBottom', 'seaFar', 'seaNear', 'sand', 'road', 'grass', 'ambient', 'horizon', 'cloud'];
const TABLE = {};
for (const f of COLOR_FIELDS) {
  TABLE[f] = KEYS.map((k) => ({ t: k.h / 24, color: hexToRgb(k[f]) }));
}
const STARS = KEYS.map((k) => ({ t: k.h / 24, color: [k.star * 255, k.star * 255, k.star * 255] }));

export class TimeOfDay {
  constructor(startHour = 9.6, cycleSeconds = 300) {
    this.hour = startHour;
    this.cycle = cycleSeconds;
    this.palette = {};
    this.compute();
  }

  update(dt) {
    this.hour = (this.hour + (dt * 24) / this.cycle) % 24;
    this.compute();
  }

  compute() {
    const h = this.hour;
    const t = h / 24;
    // 太阳高度：正午为 1，日出日落为 0，半夜为 -1
    this.sunElev = Math.sin(((h - 6) / 12) * Math.PI);
    this.daylight = smoothstepEdge(-0.1, 0.22, this.sunElev);
    this.night = 1 - smoothstepEdge(-0.22, -0.03, this.sunElev);
    this.dawn = Math.exp(-(((h - 6.2) / 1.1) ** 2));
    this.dusk = Math.exp(-(((h - 17.8) / 1.1) ** 2));
    this.golden = Math.max(this.dawn, this.dusk);
    // 太阳 / 月亮在天空弧线上的位置参数（0 = 刚升起，1 = 落下）
    this.sunArc = clamp((h - 5.5) / 13, 0, 1);
    this.moonArc = clamp(((h + 6) % 24) / 12, 0, 1) * (1 - this.daylight) + (1 - clamp((h - 18) / 12, 0, 1)) * 0;
    this.moonUp = this.sunElev < 0.25;

    for (const f of COLOR_FIELDS) this.palette[f] = gradientAt(TABLE[f], t);
    this.palette.star = gradientAt(STARS, t)[0] / 255;
    // 路灯 / 车灯：太阳落到地平线附近就亮
    this.lampsOn = 1 - smoothstepEdge(-0.08, 0.12, this.sunElev);
    this.h = h;
  }

  get lightColor() {
    return this.palette.ambient;
  }

  get lightCss() {
    return css(this.palette.ambient);
  }

  get isNight() {
    return this.night > 0.5;
  }

  /** 时:分 字符串（调试 / 显示用） */
  get clock() {
    const hh = Math.floor(this.hour);
    const mm = Math.floor((this.hour - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  /** 光照强度（0~1），用于阴影透明度等 */
  get lightLevel() {
    return lerp(0.25, 1, this.daylight);
  }

  /** 环境光的近似色温（0 冷 → 1 暖） */
  get warmth() {
    const a = this.palette.ambient;
    return clamp((a[0] - a[2]) / 120 + 0.5, 0, 1);
  }

  /** 两套调色板插值（给需要混合的模块用） */
  static mixPalette(a, b, k) {
    const out = {};
    for (const f of COLOR_FIELDS) out[f] = lerpColor(a[f], b[f], k);
    return out;
  }
}

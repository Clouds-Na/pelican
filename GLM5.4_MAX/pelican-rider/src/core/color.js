/**
 * color.js —— 颜色工具
 *
 * 内部统一用 [r, g, b]（0-255）三元数组表示颜色，方便做插值；
 * 输出到 Canvas 时再用 rgba() 字符串。调色板随昼夜变化时就靠 lerpColor 做过渡。
 */

import { clamp, lerp } from './math.js';

const HEX_CACHE = new Map();

export function hexToRgb(hex) {
  const cached = HEX_CACHE.get(hex);
  if (cached) return cached;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  HEX_CACHE.set(hex, c);
  return c;
}

/** 解析任意输入（#hex / 数组 / {r,g,b}）为 [r,g,b] */
export function parseColor(c) {
  if (Array.isArray(c)) return c.length === 4 ? [c[0], c[1], c[2]] : c;
  if (typeof c === 'string') return hexToRgb(c);
  if (c && typeof c.r === 'number') return [c.r, c.g, c.b];
  return [255, 0, 255];
}

export function rgb(r, g, b, a = 1) {
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

/** 任意颜色 → css 字符串，可附带透明度 */
export function css(c, a = 1) {
  const [r, g, b] = parseColor(c);
  return a >= 1 ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

export function lerpColor(a, b, t) {
  const ca = parseColor(a);
  const cb = parseColor(b);
  return [
    ca[0] + (cb[0] - ca[0]) * t,
    ca[1] + (cb[1] - ca[1]) * t,
    ca[2] + (cb[2] - ca[2]) * t,
  ];
}

export function mix(a, b, t) {
  return lerpColor(a, b, t);
}

/** amt > 0 向白色靠拢，amt < 0 向黑色靠拢，范围 [-1, 1] */
export function shade(c, amt) {
  const [r, g, b] = parseColor(c);
  if (amt >= 0) {
    return [r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt];
  }
  return [r * (1 + amt), g * (1 + amt), b * (1 + amt)];
}

/** 给一组颜色统一乘一个系数（用于「远侧翅膀整体压暗」） */
export function scaleColor(c, k) {
  const [r, g, b] = parseColor(c);
  return [r * k, g * k, b * k];
}

export function withAlpha(c, a) {
  return css(c, a);
}

export function luminance(c) {
  const [r, g, b] = parseColor(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

export function rgbToHsl(c) {
  const [r, g, b] = parseColor(c).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return [h, s, l];
}

/** 调整亮度（按比例），不改色相 */
export function adjustLightness(c, dl) {
  const [h, s, l] = rgbToHsl(c);
  return hslToRgb(h, s, clamp(l + dl, 0, 1));
}

/** 调整饱和度 */
export function adjustSaturation(c, ds) {
  const [h, s, l] = rgbToHsl(c);
  return hslToRgb(h, clamp(s + ds, 0, 1), l);
}

/**
 * 在一组关键帧颜色之间按 t 插值。
 * keys = [{ t: 0, color }, { t: 0.5, color }, { t: 1, color }]
 */
export function gradientAt(keys, t) {
  if (t <= keys[0].t) return parseColor(keys[0].color);
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i].t) {
      const a = keys[i - 1];
      const b = keys[i];
      const k = (t - a.t) / (b.t - a.t);
      return lerpColor(a.color, b.color, k);
    }
  }
  return parseColor(keys[keys.length - 1].color);
}

/** 生成一条从亮到暗的多色阶（给羽毛、皮肤做体积感） */
export function ramp(base, steps = 5) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    out.push(shade(base, lerp(0.35, -0.4, t)));
  }
  return out;
}

/** 根据温度（0 冷 - 1 暖）生成环境光色 */
export function ambientLight(warmth) {
  return lerpColor([176, 196, 236], [255, 226, 176], clamp(warmth, 0, 1));
}

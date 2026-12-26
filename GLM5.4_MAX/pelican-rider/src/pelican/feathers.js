/**
 * feathers.js —— 羽毛绘制原语
 *
 * 整只鹈鹕的「质感」基本都来自这里：
 *   - featherPath / drawFeather：一根有弧度、有黑尖的羽毛
 *   - scallopGrid：身体上成排的扇贝纹（看起来像一层层覆羽）
 *   - scallopRow：沿一条曲线排布的扇贝边（翅膀覆羽）
 *   - fluffEdge：轮廓边缘的一圈小绒毛
 */

import { Vec2, TAU } from '../core/math.js';
import { css, shade } from '../core/color.js';

/**
 * 构造一根羽毛的路径。
 * 羽毛从 (x, y) 出发朝 angle 方向长 length，最大宽度 width。
 * curl ∈ [-1, 1] 控制羽尖向法线方向的弯曲。
 * 返回 { tip: Vec2, mid: Vec2, nx, ny } 供调用者画羽干 / 羽尖。
 */
export function featherPath(ctx, x, y, angle, length, width, curl = 0, baseShare = 0.22, tipRound = 0.55) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const nx = -s;
  const ny = c;
  // 弯曲在长度方向上的偏移量
  const bend = curl * length;
  const w = width * 0.5;
  // 几个关键点：根、1/4、中、3/4、尖
  const at = (t, side, extra = 0) => {
    const bendT = bend * t * t;
    const ww = w * side + extra;
    return [x + c * length * t + nx * (ww + bendT), y + s * length * t + ny * (ww + bendT)];
  };
  const [tipX, tipY] = at(1, 0);
  const r = width * tipRound * 0.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  // 前缘（法线正方向）：根部收窄，然后鼓起来
  let [px, py] = at(baseShare, 0.55);
  ctx.quadraticCurveTo(px, py, ...(at(0.5, 1)));
  [px, py] = at(0.78, 0.92);
  ctx.quadraticCurveTo(px, py, ...(at(0.95, 0.55)));
  // 圆润的尖端
  const [cx1, cy1] = at(1.02, 0.25);
  ctx.quadraticCurveTo(cx1, cy1, tipX, tipY);
  const [cx2, cy2] = at(1.02, -0.25);
  ctx.quadraticCurveTo(cx2, cy2, ...(at(0.93, -0.6)));
  // 后缘（法线负方向）
  [px, py] = at(0.7, -0.95);
  ctx.quadraticCurveTo(px, py, ...(at(0.45, -1)));
  [px, py] = at(baseShare, -0.55);
  ctx.quadraticCurveTo(px, py, x, y);
  ctx.closePath();
  const [mx, my] = at(0.5, 0);
  return { tip: new Vec2(tipX, tipY), mid: new Vec2(mx, my), nx, ny, c, s, at };
}

/**
 * 一根完整的羽毛：底色 + 羽尖颜色 + 羽干 + 线稿。
 * opts: { curl, tip, tipStart, outline, outlineWidth, rachis, rachisColor, base, shade }
 */
export function drawFeather(ctx, x, y, angle, length, width, opts = {}) {
  const {
    curl = 0,
    base = '#f8f2e8',
    tip = null,
    tipStart = 0.5,
    outline = 'rgba(74, 56, 44, 0.5)',
    outlineWidth = 0.004,
    rachis = true,
    rachisColor = 'rgba(90, 70, 50, 0.25)',
    sheen = 0,
    tipRound = 0.55,
  } = opts;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const info = featherPath(ctx, x, y, angle, length, width, curl, 0.22, tipRound);
  ctx.fillStyle = base;
  ctx.fill();
  // 根部靠近身体的一侧稍微压暗，制造层叠感
  if (shade !== false) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = css('#000000', 0.07);
    ctx.beginPath();
    const nx = info.nx;
    const ny = info.ny;
    ctx.moveTo(x, y);
    ctx.lineTo(x + c * length * 0.5 + nx * width, y + s * length * 0.5 + ny * width);
    ctx.lineTo(x + c * length * 0.5 - nx * width * 0.2, y + s * length * 0.5 - ny * width * 0.2);
    ctx.closePath();
    ctx.fill();
    if (sheen > 0) {
      ctx.fillStyle = css('#ffffff', sheen);
      ctx.beginPath();
      ctx.ellipse(
        x + c * length * 0.62 + info.nx * width * 0.12,
        y + s * length * 0.62 + info.ny * width * 0.12,
        length * 0.22,
        width * 0.1,
        angle,
        0,
        TAU,
      );
      ctx.fill();
    }
    ctx.restore();
  }
  if (tip) {
    const tx = x + c * length * tipStart;
    const ty = y + s * length * tipStart;
    featherPath(ctx, tx, ty, angle, length * (1 - tipStart) * 1.02, width * (1 - tipStart * 0.35), curl * (1 - tipStart), 0, tipRound);
    ctx.fillStyle = tip;
    ctx.fill();
  }
  if (rachis) {
    const bend = curl * length;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + c * length * 0.55 + info.nx * bend * 0.3,
      y + s * length * 0.55 + info.ny * bend * 0.3,
      info.tip.x - c * length * 0.08,
      info.tip.y - s * length * 0.08,
    );
    ctx.strokeStyle = rachisColor;
    ctx.lineWidth = Math.max(outlineWidth * 0.45, 0.0015);
    ctx.stroke();
  }
  // 重新构造一遍路径用于描边（因为中间画了别的）
  featherPath(ctx, x, y, angle, length, width, curl, 0.22, tipRound);
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineWidth;
    ctx.stroke();
  }
  return info;
}

/**
 * 只画羽毛的「底色」部分（白色羽身 + 阴影 + 线稿）。
 * 成排的羽毛要分两遍画：先把所有羽毛的底色画完，再画所有羽尖，
 * 否则后一根羽毛的白色羽根会把前一根的黑色羽尖盖住。
 */
export function featherBase(ctx, x, y, angle, length, width, opts = {}) {
  const {
    curl = 0,
    base = '#f8f2e8',
    outline = 'rgba(74, 56, 44, 0.5)',
    outlineWidth = 0.004,
    tipRound = 0.55,
  } = opts;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const info = featherPath(ctx, x, y, angle, length, width, curl, 0.22, tipRound);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = css('#000000', 0.07);
  ctx.beginPath();
  const nx = info.nx;
  const ny = info.ny;
  ctx.moveTo(x, y);
  ctx.lineTo(x + c * length * 0.5 + nx * width, y + s * length * 0.5 + ny * width);
  ctx.lineTo(x + c * length * 0.5 - nx * width * 0.2, y + s * length * 0.5 - ny * width * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  featherPath(ctx, x, y, angle, length, width, curl, 0.22, tipRound);
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineWidth;
    ctx.stroke();
  }
  return info;
}

/** 只画羽尖（颜色 + 光泽 + 羽干 + 线稿）。与 featherBase 配套使用。 */
export function featherTip(ctx, x, y, angle, length, width, tipStart, opts = {}) {
  const {
    curl = 0,
    tip = '#2a2830',
    outline = 'rgba(74, 56, 44, 0.5)',
    outlineWidth = 0.004,
    sheen = 0,
    tipRound = 0.55,
    rachisColor = 'rgba(255, 255, 255, 0.14)',
  } = opts;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const tx = x + c * length * tipStart;
  const ty = y + s * length * tipStart;
  const tl = length * (1 - tipStart) * 1.02;
  const info = featherPath(ctx, tx, ty, angle, tl, width * (1 - tipStart * 0.35), curl * (1 - tipStart), 0, tipRound);
  ctx.fillStyle = tip;
  ctx.fill();
  if (sheen > 0) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = css('#ffffff', sheen);
    ctx.beginPath();
    ctx.ellipse(
      tx + c * tl * 0.55 + info.nx * width * 0.1,
      ty + s * tl * 0.55 + info.ny * width * 0.1,
      tl * 0.3,
      width * 0.08,
      angle,
      0,
      TAU,
    );
    ctx.fill();
    ctx.restore();
  }
  // 羽干
  const bend = curl * length * (1 - tipStart);
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.quadraticCurveTo(
    tx + c * tl * 0.5 + info.nx * bend * 0.3,
    ty + s * tl * 0.5 + info.ny * bend * 0.3,
    info.tip.x - c * tl * 0.06,
    info.tip.y - s * tl * 0.06,
  );
  ctx.strokeStyle = rachisColor;
  ctx.lineWidth = Math.max(outlineWidth * 0.45, 0.0015);
  ctx.stroke();
  featherPath(ctx, tx, ty, angle, tl, width * (1 - tipStart * 0.35), curl * (1 - tipStart), 0, tipRound);
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineWidth;
    ctx.stroke();
  }
  return info;
}

/**
 * 成排的扇贝纹。调用者需要先 clip 到目标形状。
 * 每一行相对上一行错开半个间距，看起来像鱼鳞一样层层叠叠。
 */
export function scallopGrid(ctx, area, radius, rowGap, color, lineWidth = 0.003, phase = 0, rows = 12) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  const cols = Math.ceil(area.w / (radius * 2)) + 2;
  for (let r = 0; r < rows; r++) {
    const y = area.y + r * rowGap + phase;
    const offset = (r % 2) * radius;
    for (let cix = 0; cix < cols; cix++) {
      const x = area.x + cix * radius * 2 + offset;
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, Math.PI, false);
    }
  }
  ctx.stroke();
}

/**
 * 沿一条中心线的某一侧排一排扇贝（翅膀覆羽的下缘）。
 * side = +1 法线正方向，-1 法线负方向。
 */
export function scallopRow(ctx, sampled, widthFn, side, tStart, tEnd, count, radius, color, lineWidth = 0.003) {
  const { points, normals } = sampled;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const t = tStart + ((tEnd - tStart) * (i + 0.5)) / count;
    const idx = Math.min(points.length - 1, Math.round(t * (points.length - 1)));
    const p = points[idx];
    const n = normals[idx];
    const w = widthFn(t, idx) * 0.5 * side;
    const cx = p.x + n.x * w;
    const cy = p.y + n.y * w;
    const ang = Math.atan2(n.y * side, n.x * side);
    ctx.moveTo(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius);
    ctx.arc(cx, cy, radius, ang - Math.PI / 2, ang + Math.PI / 2, false);
  }
  ctx.stroke();
}

/**
 * 轮廓边缘的绒毛：沿一组点的外法线方向画一圈小半圆，让剪影不那么「光滑」。
 * 法线朝外需要调用者保证（sampleSpline 对逆时针轮廓给出的法线方向取决于点的顺序）。
 */
export function fluffEdge(ctx, pts, normals, radius, color, every = 1, offset = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += every) {
    const p = pts[i];
    const n = normals[i];
    const cx = p.x + n.x * offset;
    const cy = p.y + n.y * offset;
    const a = Math.atan2(n.y, n.x);
    ctx.moveTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    ctx.arc(cx, cy, radius, a - Math.PI * 0.55, a + Math.PI * 0.55, false);
  }
  ctx.fill();
}

/** 一小簇绒毛（胸口、大腿根） */
export function tuft(ctx, x, y, angle, count, length, width, color, outline) {
  for (let i = 0; i < count; i++) {
    const k = count > 1 ? i / (count - 1) - 0.5 : 0;
    drawFeather(ctx, x, y, angle + k * 0.7, length * (1 - Math.abs(k) * 0.5), width, {
      base: color,
      outline,
      rachis: false,
      tipRound: 0.9,
      outlineWidth: 0.003,
    });
  }
}

/** 给一根羽毛的底色根据光照压暗 / 提亮 */
export function litFeather(base, light) {
  return shade(base, light);
}

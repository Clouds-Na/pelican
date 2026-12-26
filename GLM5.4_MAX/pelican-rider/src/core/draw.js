/**
 * draw.js —— Canvas 绘制辅助
 *
 * 这里的函数全部工作在「当前变换」下，也就是说坐标单位是米。
 * 线宽也用米来写（例如 0.006 ≈ 230px/m 下的 1.4 像素）。
 *
 * 核心思路：所有有机形状（身体、脖子、翅膀、喙）都表示成一组控制点，
 * 由 Catmull-Rom 样条把它们变成光滑曲线，再用 `tube()` 之类的函数
 * 沿曲线生成有粗细变化的轮廓。
 */

import { Vec2, TAU, clamp } from './math.js';
import { css } from './color.js';

// ---------------------------------------------------------------------------
// 路径构建
// ---------------------------------------------------------------------------

export function pathFromPoints(ctx, pts, closed = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (closed) ctx.closePath();
}

/**
 * 让路径平滑地穿过一组点（Catmull-Rom 转换为三次贝塞尔）。
 * closed = true 时首尾相连，适合身体、头这类闭合轮廓。
 */
export function smoothPath(ctx, pts, closed = true, tension = 1) {
  const n = pts.length;
  if (n < 2) return;
  const get = (i) => pts[closed ? ((i + n) % n) : clamp(i, 0, n - 1)];
  const k = 1 / (6 * tension);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const c1x = p1.x + (p2.x - p0.x) * k;
    const c1y = p1.y + (p2.y - p0.y) * k;
    const c2x = p2.x - (p3.x - p1.x) * k;
    const c2y = p2.y - (p3.y - p1.y) * k;
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2.x, p2.y);
  }
  if (closed) ctx.closePath();
}

/**
 * Catmull-Rom 采样为密集点列。这是所有「管状」绘制的基础。
 * 返回 { points, normals, tangents }
 */
export function sampleSpline(pts, closed = false, perSpan = 6, tension = 1) {
  const n = pts.length;
  const out = [];
  const get = (i) => pts[closed ? ((i + n) % n) : clamp(i, 0, n - 1)];
  const k = 1 / (6 * tension);
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const c1x = p1.x + (p2.x - p0.x) * k;
    const c1y = p1.y + (p2.y - p0.y) * k;
    const c2x = p2.x - (p3.x - p1.x) * k;
    const c2y = p2.y - (p3.y - p1.y) * k;
    const steps = i === spans - 1 ? perSpan : perSpan;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      const a = mt * mt * mt;
      const b = 3 * mt * mt * t;
      const c = 3 * mt * t * t;
      const d = t * t * t;
      out.push(
        new Vec2(
          a * p1.x + b * c1x + c * c2x + d * p2.x,
          a * p1.y + b * c1y + c * c2y + d * p2.y,
        ),
      );
    }
  }
  if (!closed) out.push(pts[n - 1].clone());
  return withNormals(out);
}

export function withNormals(points) {
  const n = points.length;
  const normals = [];
  const tangents = [];
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    const t = new Vec2(b.x - a.x, b.y - a.y).normalize();
    tangents.push(t);
    normals.push(new Vec2(-t.y, t.x));
  }
  return { points, normals, tangents };
}

/**
 * 沿一条中心线生成有粗细变化的闭合轮廓（脖子、腿、车架管）。
 * widthFn(t, i) 返回该处的总宽度。
 * 返回 { left, right, polygon }：left 是法线正方向的一侧。
 */
export function tube(sampled, widthFn) {
  const { points, normals } = sampled;
  const n = points.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0;
    const w = widthFn(t, i) * 0.5;
    const p = points[i];
    const nm = normals[i];
    left.push(new Vec2(p.x + nm.x * w, p.y + nm.y * w));
    right.push(new Vec2(p.x - nm.x * w, p.y - nm.y * w));
  }
  const polygon = left.concat(right.slice().reverse());
  return { left, right, polygon };
}

/**
 * 沿中心线的一侧生成一条「带状」多边形，用于给脖子加喉部阴影、给高光加亮边。
 * from / to 是相对半宽的比例（-1 ~ 1）。
 */
export function strip(sampled, widthFn, from, to) {
  const { points, normals } = sampled;
  const a = [];
  const b = [];
  for (let i = 0; i < points.length; i++) {
    const t = points.length > 1 ? i / (points.length - 1) : 0;
    const w = widthFn(t, i) * 0.5;
    const p = points[i];
    const nm = normals[i];
    a.push(new Vec2(p.x + nm.x * w * from, p.y + nm.y * w * from));
    b.push(new Vec2(p.x + nm.x * w * to, p.y + nm.y * w * to));
  }
  return a.concat(b.slice().reverse());
}

// ---------------------------------------------------------------------------
// 基础图形
// ---------------------------------------------------------------------------

export function ellipse(ctx, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(rx, 0.0001), Math.max(ry, 0.0001), rotation, 0, TAU);
}

export function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(r, 0.0001), 0, TAU);
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** 一段有宽度的圆弧（挡泥板、车把弯） */
export function arcBand(ctx, cx, cy, r, a0, a1, w) {
  const r0 = r - w / 2;
  const r1 = r + w / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r1, a0, a1, false);
  ctx.arc(cx, cy, r0, a1, a0, true);
  ctx.closePath();
}

export function star(ctx, x, y, r, points = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * inner;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function heart(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x, y, x - s * 0.55, y - s * 0.25, x - s * 0.5, y - s * 0.55);
  ctx.bezierCurveTo(x - s * 0.45, y - s * 0.85, x - s * 0.05, y - s * 0.9, x, y - s * 0.55);
  ctx.bezierCurveTo(x + s * 0.05, y - s * 0.9, x + s * 0.45, y - s * 0.85, x + s * 0.5, y - s * 0.55);
  ctx.bezierCurveTo(x + s * 0.55, y - s * 0.25, x, y, x, y + s * 0.35);
  ctx.closePath();
}

export function polygon(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/**
 * 一片羽毛：从根部 (x, y) 出发，朝 angle 方向伸长 length。
 * curl 让羽尖略微弯曲，让成排的羽毛看起来有层次而不是一堆直线。
 */
export function feather(ctx, x, y, angle, length, width, curl = 0, tipRound = 0.6) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const ex = x + c * length;
  const ey = y + s * length;
  // 法线
  const nx = -s;
  const ny = c;
  // 控制点让根部窄、中段宽、尖端圆
  const w = width;
  const midx = x + c * length * 0.45;
  const midy = y + s * length * 0.45;
  const bendx = nx * curl * length;
  const bendy = ny * curl * length;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(midx + nx * w * 0.5 + bendx * 0.3, midy + ny * w * 0.5 + bendy * 0.3, ex + nx * w * tipRound * 0.5 + bendx, ey + ny * w * tipRound * 0.5 + bendy);
  ctx.quadraticCurveTo(ex + bendx * 1.3, ey + bendy * 1.3, ex - nx * w * tipRound * 0.5 + bendx, ey - ny * w * tipRound * 0.5 + bendy);
  ctx.quadraticCurveTo(midx - nx * w * 0.5 + bendy * 0.3, midy - ny * w * 0.5 + bendx * 0.3, x, y);
  ctx.closePath();
}

/** 给当前路径填充 + 描边 */
export function fillStroke(ctx, fill, stroke = null, lineWidth = 0.006) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function strokeOnly(ctx, stroke, lineWidth) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export function fillOnly(ctx, fill) {
  ctx.fillStyle = fill;
  ctx.fill();
}

export function linearGradient(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

export function radialGradient(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

export function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
}

export function strokeLine(ctx, x0, y0, x1, y1, color, width) {
  line(ctx, x0, y0, x1, y1);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** 一条穿过若干点的平滑曲线（开放） */
export function curve(ctx, pts, tension = 1) {
  smoothPath(ctx, pts, false, tension);
}

/**
 * 用二次贝塞尔「穿过」一组开放点（中点法）。
 * 与 smoothPath 的区别：它不会 moveTo，可以接在一条已有路径后面继续画，
 * 这样就能把「光滑的下缘」和「笔直的上缘」拼成一个闭合形状（喉囊）。
 */
export function curveThrough(ctx, pts) {
  const n = pts.length;
  if (n < 2) return;
  if (n === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < n - 1; i++) {
    const p = pts[i];
    const nx = pts[i + 1];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + nx.x) / 2, (p.y + nx.y) / 2);
  }
  ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
}

/** 用给定的线宽把一条中心线画成「有圆柱感」的管子：阴影 + 主体 + 高光 */
export function cylinder(ctx, pts, width, color, { light = 0.35, shadow = 0.3, outline = null } = {}) {
  const sampled = sampleSpline(pts, false, 5);
  const poly = tube(sampled, () => width).polygon;
  smoothPath(ctx, poly, true, 0.8);
  ctx.fillStyle = color;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.004;
    ctx.stroke();
  }
  // 阴影：法线负方向的一条细带
  const sh = strip(sampled, () => width, -0.95, -0.45);
  smoothPath(ctx, sh, true, 0.8);
  ctx.fillStyle = css('#000000', shadow);
  ctx.fill();
  // 高光：沿法线正方向偏移的一条细带
  const hi = strip(sampled, () => width, 0.35, 0.75);
  smoothPath(ctx, hi, true, 0.8);
  ctx.fillStyle = css('#ffffff', light);
  ctx.fill();
  return { sampled, poly };
}

/**
 * 创建离屏 canvas。整个项目里所有需要「先画到别处再合成」的地方
 * （云朵缓存、角色光照层）都用它。
 */
export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

/** 在指定变换下执行 fn，结束后恢复（避免 save/restore 深度爆炸） */
export function scoped(ctx, fn) {
  ctx.save();
  try {
    fn();
  } finally {
    ctx.restore();
  }
}

/**
 * 对一个多边形按法线方向做缩放（身体挤压 / 拉伸时用）。
 * 直接修改传入的数组。
 */
export function inflate(pts, amount) {
  const s = withNormals(pts);
  for (let i = 0; i < pts.length; i++) {
    pts[i].x += s.normals[i].x * amount;
    pts[i].y += s.normals[i].y * amount;
  }
  return pts;
}

/** 计算一组点的包围盒 */
export function bounds(pts) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** 在多边形内部按比例取一点（用于把高光 / 阴影放到合适的位置） */
export function centroid(pts) {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return new Vec2(x / pts.length, y / lenSafe(pts));
}

const lenSafe = (pts) => (pts.length || 1);

/** 细小的闪光（四角星） */
export function sparkle(ctx, x, y, s, a) {
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x, y, x + s, y);
  ctx.quadraticCurveTo(x, y, x, y + s);
  ctx.quadraticCurveTo(x, y, x - s, y);
  ctx.quadraticCurveTo(x, y, x, y - s);
  ctx.fillStyle = css('#ffffff', a);
  ctx.fill();
}

/** 文字（自动处理字体） */
export function label(ctx, text, x, y, size, color, { align = 'center', baseline = 'middle', weight = 700, family = FONT } = {}) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export const FONT = '"Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
export const FONT_DISPLAY = 'Georgia, "Times New Roman", "Songti SC", "SimSun", serif';
export const FONT_HAND = '"Segoe Print", "Comic Sans MS", "Bradley Hand", "Marker Felt", cursive';

/** 把 canvas 的所有状态重置到已知值 */
export function resetState(ctx) {
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
}

export function setDash(ctx, pattern, offset = 0) {
  ctx.setLineDash(pattern);
  ctx.lineDashOffset = offset;
}

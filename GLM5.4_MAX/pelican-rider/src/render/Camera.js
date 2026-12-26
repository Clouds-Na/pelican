/**
 * Camera.js —— 相机
 *
 * 没有任何用户可调的控件，相机完全由动画自己驱动：
 *   - 跟着车走，把车放在画面 42% 的位置，给前方留出空间
 *   - 根据鹈鹕正在做什么自动推拉：冲刺拉远、滑行/理羽/回头看镜头时推近
 *   - 开场 2.8 秒从远处缓缓推近
 *   - 颠簸 / 受惊时轻微震动，指数衰减
 *   - 呼吸式的微小缩放，让画面永远不会「死」
 */

import { damp, lerp, smootherstep, noise1, clamp } from '../core/math.js';

/** 行为 → 目标缩放 */
const ZOOM_BY_BEHAVIOR = {
  cruise: 1.0,
  sprint: 0.84,
  recover: 0.95,
  coast: 1.05,
  ringBell: 1.08,
  snack: 1.02,
  catchFish: 0.98,
  brace: 1.0,
  splash: 0.9,
  wave: 1.0,
  startle: 1.1,
  headshake: 1.14,
  beakPoke: 1.14,
  pouchPoke: 1.1,
  preen: 1.06,
  yawn: 1.04,
  sing: 1.06,
  lookBack: 1.1,
  nod: 1.08,
  glance: 1.04,
};

export class Camera {
  constructor() {
    this.x = 0;
    this.y = -1.15;
    this.zoom = 0.5;
    this.targetZoom = 1;
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeRot = 0;
    this.baseScale = 240;
    this.viewW = 1920;
    this.viewH = 1080;
    this.intro = 0;
    this.shakeSeed = Math.random() * 100;
    this.userZoom = 0;
  }

  setViewport(w, h) {
    // 尺寸无效（旋转屏幕、面板切换的瞬间可能短暂为 0）时保持上一次的值，
    // 否则 baseScale 会变成 0，相机位置会算出 NaN 且再也恢复不了
    if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return;
    this.viewW = w;
    this.viewH = h;
    // 竖屏时让可见高度更大一点，避免鹈鹕顶到边
    const visible = w < h ? 4.6 : 3.7;
    this.baseScale = h / visible;
  }

  get scale() {
    return this.baseScale * this.zoom;
  }

  addShake(amount) {
    this.shake = Math.min(1.6, this.shake + amount);
  }

  update(dt, scene) {
    const bike = scene.bike;
    const pose = bike.pose;
    const s = this.scale;
    if (!(s > 1e-6)) return;

    this.intro = Math.min(1, this.intro + dt / 2.8);
    const introZoom = lerp(0.5, 1, smootherstep(this.intro));

    const behavior = scene.pelican.behaviors.currentName;
    const bz = ZOOM_BY_BEHAVIOR[behavior] ?? 1;
    this.targetZoom = damp(this.targetZoom, bz, 1.6, dt);
    const breathe = Math.sin(scene.time * 0.31) * 0.008;
    const tz = (this.targetZoom + breathe) * introZoom;

    // 把车放在画面宽度的 42% 处；相机略微跟随鹈鹕头部高度
    const head = scene.pelican.head.pos;
    const tx = bike.x + (this.viewW / s) * 0.08 * introZoom;
    const ty = -0.98 + pose.y * 0.25 + (head.y + 0.755 + 0.655) * 0.12;
    // 任何一步算出非有限值都直接吸附到目标，防止 NaN 传播
    if (!Number.isFinite(this.x) || !Number.isFinite(this.y) || !Number.isFinite(this.zoom)) {
      this.x = tx;
      this.y = ty;
      this.zoom = tz;
    }
    this.x = damp(this.x, tx, 9, dt);
    this.y = damp(this.y, ty, 2.5, dt);
    this.zoom = damp(this.zoom, tz, 2.4, dt);

    this.shake = damp(this.shake, 0, 6.5, dt);
    const k = this.shake * this.shake;
    const t = scene.time * 40 + this.shakeSeed;
    this.shakeX = noise1(t, 1) * 0.05 * k;
    this.shakeY = noise1(t, 7) * 0.04 * k;
    this.shakeRot = noise1(t, 13) * 0.012 * k;
  }

  /** 应用相机变换。parallax < 1 的层（远山、云）移动得更慢 */
  apply(ctx, parallax = 1) {
    const s = this.scale;
    ctx.translate(this.viewW / 2, this.viewH / 2);
    if (this.shakeRot) ctx.rotate(this.shakeRot);
    ctx.scale(s, s);
    ctx.translate(-(this.x * parallax + this.shakeX * parallax), -(this.y + this.shakeY));
  }

  /** 只做缩放、不平移（给天空这种固定在屏幕上的层用） */
  applyFixed(ctx) {
    const s = this.scale;
    ctx.translate(this.viewW / 2, this.viewH / 2);
    ctx.scale(s, s);
    ctx.translate(this.shakeX * 0.3, -(this.y + this.shakeY * 0.3));
  }

  /** 屏幕坐标 → 世界坐标 */
  screenToWorld(sx, sy) {
    const s = this.scale;
    return { x: (sx - this.viewW / 2) / s + this.x + this.shakeX, y: (sy - this.viewH / 2) / s + this.y + this.shakeY };
  }

  worldToScreen(wx, wy) {
    const s = this.scale;
    return { x: (wx - this.x) * s + this.viewW / 2, y: (wy - this.y) * s + this.viewH / 2 };
  }

  /** 当前视野在世界坐标里的范围（x 方向） */
  get viewLeft() {
    return this.x - this.viewW / 2 / this.scale;
  }

  get viewRight() {
    return this.x + this.viewW / 2 / this.scale;
  }

  get viewTop() {
    return this.y - this.viewH / 2 / this.scale;
  }

  get viewBottom() {
    return this.y + this.viewH / 2 / this.scale;
  }

  /** 某个世界高度对应的屏幕 y */
  screenYOf(worldY) {
    return (worldY - this.y) * this.scale + this.viewH / 2;
  }

  /** 地平线（世界 y = HORIZON）的屏幕 y */
  horizonScreenY(horizonY) {
    return clamp(this.screenYOf(horizonY), this.viewH * 0.3, this.viewH * 0.62);
  }
}

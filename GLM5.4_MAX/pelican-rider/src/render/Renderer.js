/**
 * Renderer.js —— 画布管理与合成
 *
 * 一张主画布 + 一张离屏的「演员」画布。
 * 演员（鹈鹕 + 自行车）先画到离屏画布上，整体做一次 multiply 光照，
 * 再贴回主画布 —— 这样黄昏 / 夜晚的颜色能统一地作用到每一个零件上。
 *
 * 分辨率跟随 devicePixelRatio（上限 2），帧时间连续偏高时会自动降低内部分辨率。
 */

import { makeCanvas, resetState } from '../core/draw.js';
import { css } from '../core/color.js';
import { ANATOMY } from '../pelican/anatomy.js';

/** 演员在车架坐标里的包围盒（上边留出空间给飞过来的鱼和气泡） */
const ACTOR_BOX = { x: -1.0, y: -2.7, w: 2.5, h: 3.15 };

/** 颠簸时车身绕哪个点俯仰：后轮的触地点 */
const PIVOT = { x: -0.46, y: 0.27 };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.quality = 1;
    this.size = { w: 1, h: 1 };
    this.actor = null;
    this.actorScale = 0;
    this.slowFrames = 0;
    this.frameTimes = [];
    this.renders = 0;
  }

  resize(w, h) {
    if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return;
    this.size.w = w;
    this.size.h = h;
    const dpr = this.dpr * this.quality;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.pixelRatio = dpr;
  }

  /**
   * 根据真实的帧间隔自适应内部分辨率：
   * 连续 60 个可见帧的平均间隔超过 22ms（约 45fps）就把分辨率降 15%，最低 0.6。
   * Canvas 2D 的绘制指令是异步光栅化的，量 JS 耗时没有意义，只能看帧率。
   */
  trackFrame(rawDt) {
    if (rawDt <= 0 || rawDt > 0.2) return; // 切换标签页回来的那一帧不算
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    this.frameTimes.push(rawDt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (avg > 0.022 && this.quality > 0.6) {
      this.quality = Math.max(0.6, this.quality - 0.15);
      this.resize(this.size.w, this.size.h);
    }
  }

  ensureActorCanvas(pxPerMeter) {
    if (this.actor && Math.abs(pxPerMeter / this.actorScale - 1) < 0.06) return this.actor;
    this.actorScale = pxPerMeter;
    const w = ACTOR_BOX.w * pxPerMeter;
    const h = ACTOR_BOX.h * pxPerMeter;
    if (this.actor) {
      this.actor.canvas.width = Math.ceil(w);
      this.actor.canvas.height = Math.ceil(h);
    } else {
      this.actor = makeCanvas(w, h);
    }
    return this.actor;
  }

  render(scene) {
    const ctx = this.ctx;
    const { w, h } = this.size;
    const dpr = this.pixelRatio;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    resetState(ctx);

    const view = { w, h, dpr };
    // 背景层和地面层各自按视差应用相机变换（见 World.layer）
    scene.world.renderBackground(ctx, view, scene);
    scene.world.renderGround(ctx, view, scene);

    // 演员（鹈鹕 + 自行车）在路面层，视差为 1
    ctx.save();
    scene.camera.apply(ctx, 1);
    this.renderActor(ctx, view, scene);
    ctx.restore();

    scene.world.renderForeground(ctx, view, scene);
    scene.world.renderOverlay(ctx, view, scene);
    this.renders++;
  }

  /** 悬挂形变：上下偏移 + 绕后轮触地点的俯仰。离屏画布和主画布都用它，保证两者一致 */
  applySuspension(ctx, pose) {
    ctx.translate(0, pose.y);
    ctx.translate(PIVOT.x, PIVOT.y);
    ctx.rotate(pose.pitch);
    ctx.translate(-PIVOT.x, -PIVOT.y);
  }

  renderActor(ctx, view, scene) {
    const cam = scene.camera;
    const pxm = cam.scale * this.pixelRatio;
    const off = this.ensureActorCanvas(pxm);
    const octx = off.ctx;
    const pose = scene.bike.pose;
    const hip = ANATOMY.hipOnBike;

    // 离屏画布 = 车架局部坐标（原点在中轴）
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, off.canvas.width, off.canvas.height);
    resetState(octx);
    octx.setTransform(pxm, 0, 0, pxm, -ACTOR_BOX.x * pxm, -ACTOR_BOX.y * pxm);

    // 地面阴影：贴在地面上，不随悬挂上下动
    scene.renderActorShadow(octx, scene);

    octx.save();
    this.applySuspension(octx, pose);

    scene.bike.renderFar(octx, scene.env);
    octx.save();
    octx.translate(hip.x, hip.y);
    scene.pelican.renderFar(octx, scene.env);
    octx.restore();

    scene.bike.render(octx, scene.env);

    octx.save();
    octx.translate(hip.x, hip.y);
    scene.pelican.renderMain(octx, scene.env);
    scene.renderFlyingFish(octx);
    octx.restore();

    octx.restore();

    // 光照：用环境光色给演员「着色」。source-atop 只作用于已经画了东西的像素，
    // 不会像 multiply 那样把透明区域也填成实色。白天环境光接近白色时直接跳过。
    const light = scene.world.tod.palette.ambient;
    const lum = (0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2]) / 255;
    const tintA = (1 - lum) * 0.9;
    if (tintA > 0.02) {
      octx.globalCompositeOperation = 'source-atop';
      octx.fillStyle = css(light, tintA);
      octx.fillRect(ACTOR_BOX.x - 0.2, ACTOR_BOX.y - 0.2, ACTOR_BOX.w + 0.4, ACTOR_BOX.h + 0.4);
      octx.globalCompositeOperation = 'source-over';
    }

    // 贴回主画布（此时主画布已经处于相机的世界变换中）
    ctx.save();
    ctx.translate(pose.x, 0);
    ctx.drawImage(off.canvas, ACTOR_BOX.x, ACTOR_BOX.y, ACTOR_BOX.w, ACTOR_BOX.h);
    ctx.save();
    this.applySuspension(ctx, pose);
    // 车灯光锥是发光体，不受环境光变暗
    scene.bike.steering.renderLampGlow(ctx);
    ctx.restore();
    ctx.restore();
  }
}

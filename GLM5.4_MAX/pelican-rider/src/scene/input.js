/**
 * input.js —— 输入
 *
 * 这个动画没有任何「控件」，唯一的交互是直接戳鹈鹕：
 *   - 移动鼠标：鹈鹕的眼睛会跟着看
 *   - 点身体：吓一跳；点头：甩头；点喉囊：看它晃；点铃：叮铃；点车篮：吃鱼
 *
 * 第一次点击 / 按键同时用来解锁音频（浏览器的要求）。
 */

export class Input {
  constructor(canvas, scene) {
    this.canvas = canvas;
    this.scene = scene;
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0, inside: false, down: false };
    this.attached = false;
  }

  attach() {
    if (this.attached) return;
    this.attached = true;
    const c = this.canvas;
    c.addEventListener('pointermove', this.onMove);
    c.addEventListener('pointerdown', this.onDown);
    c.addEventListener('pointerup', this.onUp);
    c.addEventListener('pointerleave', this.onLeave);
    c.addEventListener('pointerenter', this.onEnter);
    window.addEventListener('keydown', this.onKey);
    c.style.touchAction = 'none';
  }

  detach() {
    if (!this.attached) return;
    this.attached = false;
    const c = this.canvas;
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointerleave', this.onLeave);
    c.removeEventListener('pointerenter', this.onEnter);
    window.removeEventListener('keydown', this.onKey);
  }

  updateFromEvent(e) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = this.scene.camera.screenToWorld(sx, sy);
    this.pointer.sx = sx;
    this.pointer.sy = sy;
    this.pointer.x = w.x;
    this.pointer.y = w.y;
    this.pointer.inside = true;
  }

  onMove = (e) => {
    this.updateFromEvent(e);
  };

  onEnter = (e) => {
    this.updateFromEvent(e);
  };

  onLeave = () => {
    this.pointer.inside = false;
  };

  onDown = (e) => {
    this.updateFromEvent(e);
    this.pointer.down = true;
    this.scene.hooks.onInteract?.();
    this.scene.handlePointerDown(this.pointer);
    if (e.pointerType === 'touch') {
      // 触屏：手指抬起后视为离开
      setTimeout(() => {
        this.pointer.inside = false;
      }, 1500);
    }
  };

  onUp = () => {
    this.pointer.down = false;
  };

  onKey = (e) => {
    if (e.repeat) return;
    this.scene.hooks.onInteract?.();
    this.scene.handleKey(e.key);
  };
}

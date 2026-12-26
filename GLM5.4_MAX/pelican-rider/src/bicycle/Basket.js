/**
 * Basket.js —— 藤编车篮
 *
 * 挂在车把前面的篮子，里面装着鹈鹕的零食：几条鱼（只露出尾巴，还会蹦）、
 * 一根法棍、几朵小雏菊。鱼被吃掉一条就少一条，路过鱼市会补货。
 *
 * 绘制顺序：篮子后壁 → 里面的东西 → 篮子前壁（盖住东西的下半截）→ 篮口。
 */

import { TAU, Vec2, clamp } from '../core/math.js';
import { smoothPath, circle, ellipse, roundRect, line, linearGradient } from '../core/draw.js';
import { G } from './geometry.js';
import { Fish, drawFish } from '../pelican/Fish.js';
import { css, shade } from '../core/color.js';

export class Basket {
  constructor() {
    this.fish = [];
    this.capacity = 3;
    this.refill(3);
    this.jump = [0, 0, 0];
    this.time = 0;
  }

  refill(n = this.capacity) {
    while (this.fish.length < n) this.fish.push(new Fish(0.9 + Math.random() * 0.3));
  }

  takeFish() {
    return this.fish.length ? this.fish.shift() : null;
  }

  returnFish(f) {
    if (f && this.fish.length < this.capacity) {
      f.state = 'basket';
      this.fish.unshift(f);
    }
  }

  get count() {
    return this.fish.length;
  }

  /** 篮口椭圆上的某个位置（局部坐标） */
  slot(i) {
    const B = G.basket;
    const n = 3;
    const t = n > 1 ? i / (n - 1) : 0.5;
    return new Vec2(B.x - 0.07 + t * 0.11, B.top + 0.01);
  }

  update(dt, env) {
    this.time = env.time;
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      const hop = Math.sin(this.time * 2.6 + i * 2.1);
      this.jump[i] = Math.max(0, hop - 0.55) * 0.09;
      f.wiggle = 1.5;
    }
  }

  render(ctx, env) {
    const C = G.colors;
    const B = G.basket;
    const x0 = B.x - B.w / 2;
    const x1 = B.x + B.w / 2;
    const top = B.top;
    const bot = B.top + B.h;
    const inset = 0.02;
    const rx = B.w / 2;
    const ry = 0.022;

    // 支架
    ctx.strokeStyle = C.chromeDark;
    ctx.lineWidth = 0.006;
    ctx.lineCap = 'round';
    line(ctx, x0 + 0.05, bot - 0.02, G.frontAxle.x - 0.03, G.frontAxle.y + 0.08);
    ctx.stroke();
    line(ctx, x1 - 0.06, bot - 0.02, G.frontAxle.x + 0.0, G.frontAxle.y + 0.1);
    ctx.stroke();

    // 篮子后壁：篮口椭圆的「里面」
    ellipse(ctx, B.x, top, rx, ry, 0);
    ctx.fillStyle = css(shade(C.wickerDark, -0.45));
    ctx.fill();

    // 里面的东西
    this.renderContents(ctx, env);

    // 篮子前壁
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.lineTo(x1, top);
    ctx.lineTo(x1 - inset, bot);
    ctx.lineTo(x0 + inset, bot);
    ctx.closePath();
    const g = linearGradient(ctx, x0, 0, x1, 0, [
      [0, C.wickerDark],
      [0.3, C.wicker],
      [0.6, C.wickerLight],
      [1, C.wickerDark],
    ]);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // 横向藤条（交替深浅，略下垂）
    const rows = 9;
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const y = top + t * B.h;
      const k = inset * t;
      ctx.beginPath();
      ctx.moveTo(x0 + k, y);
      ctx.quadraticCurveTo(B.x, y + 0.012, x1 - k, y);
      ctx.strokeStyle = r % 2 === 0 ? css(shade(C.wicker, -0.18)) : css(shade(C.wickerLight, 0.1));
      ctx.lineWidth = 0.014;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0 + k, y - 0.004);
      ctx.quadraticCurveTo(B.x, y + 0.008, x1 - k, y - 0.004);
      ctx.strokeStyle = css('#ffffff', 0.18);
      ctx.lineWidth = 0.004;
      ctx.stroke();
    }
    // 竖向藤条
    const cols = 9;
    for (let c = 0; c < cols; c++) {
      const t = (c + 0.5) / cols;
      const xa = x0 + t * B.w;
      const xb = x0 + inset + t * (B.w - inset * 2);
      ctx.beginPath();
      ctx.moveTo(xa, top);
      ctx.lineTo(xb, bot);
      ctx.strokeStyle = css(shade(C.wickerDark, 0.05), 0.9);
      ctx.lineWidth = 0.009;
      ctx.stroke();
      ctx.strokeStyle = css('#ffffff', 0.15);
      ctx.lineWidth = 0.003;
      ctx.stroke();
    }
    ctx.restore();

    // 前壁线稿
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.lineTo(x0 + inset, bot);
    ctx.lineTo(x1 - inset, bot);
    ctx.lineTo(x1, top);
    ctx.strokeStyle = css('#4a2c10', 0.6);
    ctx.lineWidth = 0.003;
    ctx.stroke();

    // 篮口：一圈粗藤边
    ctx.beginPath();
    ctx.ellipse(B.x, top, rx, ry, 0, 0, Math.PI);
    ctx.strokeStyle = C.wickerDark;
    ctx.lineWidth = 0.02;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(B.x, top, rx, ry, 0, 0.05, Math.PI - 0.05);
    ctx.strokeStyle = C.wickerLight;
    ctx.lineWidth = 0.01;
    ctx.stroke();
    // 篮口的缠带
    ctx.strokeStyle = css(shade(C.wickerDark, -0.3), 0.8);
    ctx.lineWidth = 0.003;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI;
      const px = B.x + Math.cos(a) * rx;
      const py = top + Math.sin(a) * ry;
      ctx.moveTo(px - 0.004, py - 0.012);
      ctx.lineTo(px + 0.004, py + 0.012);
    }
    ctx.stroke();
  }

  renderContents(ctx, env) {
    const B = G.basket;
    const top = B.top;

    // 法棍：斜插在右边
    ctx.save();
    ctx.translate(B.x + 0.08, top - 0.02);
    ctx.rotate(-0.55);
    roundRect(ctx, -0.11, -0.026, 0.22, 0.052, 0.026);
    const bg = linearGradient(ctx, 0, -0.026, 0, 0.026, [
      [0, '#e9b872'],
      [0.5, '#d49a4e'],
      [1, '#a86a2a'],
    ]);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = css('#6a3a12', 0.6);
    ctx.lineWidth = 0.0025;
    ctx.stroke();
    ctx.strokeStyle = css('#fff0c8', 0.8);
    ctx.lineWidth = 0.006;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      line(ctx, -0.07 + i * 0.045, -0.012, -0.05 + i * 0.045, 0.012);
      ctx.stroke();
    }
    ctx.restore();

    // 雏菊：左边三朵
    for (let i = 0; i < 3; i++) {
      const fx = B.x - 0.09 + i * 0.028;
      const fy = top - 0.035 - (i % 2) * 0.012 + Math.sin(this.time * 2 + i) * 0.003;
      line(ctx, fx, fy, fx + 0.01, top + 0.02);
      ctx.strokeStyle = '#4f8a3a';
      ctx.lineWidth = 0.003;
      ctx.stroke();
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * TAU + i;
        ellipse(ctx, fx + Math.cos(a) * 0.011, fy + Math.sin(a) * 0.011, 0.009, 0.005, a);
        ctx.fillStyle = '#fffaf0';
        ctx.fill();
      }
      circle(ctx, fx, fy, 0.007);
      ctx.fillStyle = '#f6c445';
      ctx.fill();
      circle(ctx, fx - 0.002, fy - 0.002, 0.0025);
      ctx.fillStyle = css('#ffffff', 0.6);
      ctx.fill();
    }

    // 鱼：头朝下插在篮子里，尾巴露在外面蹦
    for (let i = 0; i < this.fish.length; i++) {
      const f = this.fish[i];
      const s = this.slot(i);
      const jump = this.jump[i];
      const tilt = 0.25 + Math.sin(this.time * 3 + i) * 0.12;
      drawFish(ctx, s.x, s.y + 0.06 - jump, Math.PI / 2 + tilt, 0.2 * f.size, {
        variant: { back: '#5b7d99', belly: '#dfe8ee', fin: '#44647f', stripe: '#9fb8c8' },
        time: this.time + i,
        wiggle: 1.6,
      });
    }
  }
}

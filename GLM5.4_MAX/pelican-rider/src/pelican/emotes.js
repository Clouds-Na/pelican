/**
 * emotes.js —— 情绪符号
 *
 * 鹈鹕不会说话，但可以用漫画的方式表达：
 *   - 对话气泡 / 心理想法气泡（SQUAWK!、……）
 *   - 头顶的 ! ? ♥ ♪
 *   - 从喙边飘出的音符
 *   - 太阳穴飞出的汗滴
 *   - 车铃的声波涟漪
 *   - 冲刺时的速度线
 *
 * 所有符号在「鹈鹕局部坐标」里生成并绘制（随车一起动），
 * 但它们自己会飘、会转、会淡出。
 */

import { Vec2, TAU, rand, pick, easeOutBack, clamp01, lerp } from '../core/math.js';
import { roundRect, heart, ellipse, circle, label, FONT_HAND, FONT, sparkle } from '../core/draw.js';
import { css } from '../core/color.js';

export class Emotes {
  constructor(pelican) {
    this.p = pelican;
    this.items = [];
    this.bubble = null;
  }

  // -------------------------------------------------------------------------
  // 生成
  // -------------------------------------------------------------------------

  /** 头顶冒出一个符号：'!' '?' '♥' '♪' '♪♪' 'zzz' '×' */
  mark(type, pos = null, opts = {}) {
    const anchor = pos || this.p.head.pos.clone().add(new Vec2(0.02, -0.13));
    this.items.push({
      type: 'mark',
      glyph: type,
      pos: anchor,
      vel: new Vec2(rand(-0.05, 0.05), -0.25),
      life: 0,
      maxLife: opts.life ?? 1.1,
      size: opts.size ?? (type === '♥' ? 0.09 : type === '♪♪' ? 0.1 : 0.13),
      color: opts.color ?? (type === '♥' ? '#f0566e' : type === '♪' || type === '♪♪' ? '#2d5b8f' : '#e8452c'),
      spin: opts.spin ?? 0,
      rot: 0,
    });
  }

  /** 一个音符从喙边 / 头顶飘出来 */
  note(tone = null) {
    const head = this.p.head.pos;
    this.items.push({
      type: 'note',
      glyph: tone ?? pick(['♪', '♫', '♪', '♬']),
      pos: new Vec2(head.x + rand(0.02, 0.14), head.y - rand(0.08, 0.16)),
      vel: new Vec2(rand(-0.12, 0.08), rand(-0.55, -0.35)),
      life: 0,
      maxLife: rand(1.6, 2.4),
      size: rand(0.07, 0.11),
      color: pick(['#2d5b8f', '#3b7a57', '#c86b2c', '#7b4fa0']),
      spin: rand(-2.5, 2.5),
      rot: rand(-0.4, 0.4),
      sway: rand(0, TAU),
    });
  }

  /** 汗滴 */
  sweat(side = 1) {
    const head = this.p.head.pos;
    this.items.push({
      type: 'sweat',
      pos: new Vec2(head.x + side * rand(0.03, 0.08), head.y - rand(0.05, 0.09)),
      vel: new Vec2(-rand(0.3, 0.7), -rand(0.5, 0.9)),
      life: 0,
      maxLife: 0.9,
      size: rand(0.022, 0.034),
      gravity: 4,
    });
  }

  /** 车铃的声波涟漪 */
  ripple(pos) {
    this.items.push({
      type: 'ripple',
      pos: pos.clone(),
      vel: new Vec2(0, 0),
      life: 0,
      maxLife: 0.9,
      size: 0.03,
    });
  }

  /** 冲刺速度线：从身后掠过 */
  speedLine(env) {
    const y = rand(-1.3, 0.1);
    this.items.push({
      type: 'line',
      pos: new Vec2(rand(0.5, 1.2), y),
      vel: new Vec2(-rand(6, 10), 0),
      life: 0,
      maxLife: rand(0.25, 0.45),
      size: rand(0.3, 0.8),
    });
  }

  /** 一小团灰尘 / 水花碎沫之类的小圆点 */
  puff(pos, vel, color, size, life = 0.6) {
    this.items.push({
      type: 'puff',
      pos: pos.clone(),
      vel,
      life: 0,
      maxLife: life,
      size,
      color,
    });
  }

  /** 闪光（吃到鱼 / 开心） */
  sparkle(pos) {
    this.items.push({
      type: 'sparkle',
      pos: pos.clone(),
      vel: new Vec2(rand(-0.1, 0.1), rand(-0.2, -0.05)),
      life: 0,
      maxLife: 0.8,
      size: rand(0.04, 0.07),
    });
  }

  /** 对话气泡 */
  say(text, { dur = 1.5, style = 'speech', color = '#2a2320' } = {}) {
    this.bubble = { text, style, life: 0, maxLife: dur, color };
    return this.bubble;
  }

  /** 心理想法气泡 */
  think(text, opts = {}) {
    return this.say(text, { ...opts, style: 'think' });
  }

  clearBubble() {
    if (this.bubble) this.bubble.maxLife = Math.min(this.bubble.maxLife, this.bubble.life + 0.15);
  }

  // -------------------------------------------------------------------------
  // 更新 & 绘制
  // -------------------------------------------------------------------------

  update(dt, env) {
    for (const it of this.items) {
      it.life += dt;
      if (it.gravity) it.vel.y += it.gravity * dt;
      if (it.type === 'note') {
        it.vel.x += Math.sin(env.time * 3 + it.sway) * 0.4 * dt;
        it.rot = Math.sin(env.time * 2.5 + it.sway) * 0.35;
      }
      if (it.type === 'puff') {
        it.vel.scale(1 - 2.5 * dt);
        it.vel.y -= 0.4 * dt;
      }
      if (it.spin) it.rot += it.spin * dt;
      it.pos.addScaled(it.vel, dt);
    }
    this.items = this.items.filter((it) => it.life < it.maxLife);
    if (this.bubble) {
      this.bubble.life += dt;
      if (this.bubble.life >= this.bubble.maxLife) this.bubble = null;
    }
  }

  render(ctx, env) {
    for (const it of this.items) {
      const k = it.life / it.maxLife;
      switch (it.type) {
        case 'mark':
          this.renderMark(ctx, it, k);
          break;
        case 'note':
          this.renderNote(ctx, it, k);
          break;
        case 'sweat':
          this.renderSweat(ctx, it, k);
          break;
        case 'ripple':
          this.renderRipple(ctx, it, k);
          break;
        case 'line':
          this.renderLine(ctx, it, k);
          break;
        case 'puff':
          this.renderPuff(ctx, it, k);
          break;
        case 'sparkle':
          this.renderSparkle(ctx, it, k);
          break;
        default:
          break;
      }
    }
    if (this.bubble) this.renderBubble(ctx, env);
  }

  renderMark(ctx, it, k) {
    const pop = easeOutBack(clamp01(k * 4));
    const fade = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(it.pos.x, it.pos.y);
    ctx.scale(pop, pop);
    const s = it.size;
    if (it.glyph === '♥') {
      heart(ctx, 0, 0, s * 1.4);
      ctx.fillStyle = it.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 20, 40, 0.6)';
      ctx.lineWidth = 0.004;
      ctx.stroke();
      ellipse(ctx, -s * 0.25, -s * 0.45, s * 0.14, s * 0.08, -0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fill();
    } else if (it.glyph === '♪' || it.glyph === '♪♪') {
      ctx.font = `900 ${s * 2.2}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 0.012;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.strokeText(it.glyph, 0, 0);
      ctx.fillStyle = it.color;
      ctx.fillText(it.glyph, 0, 0);
    } else {
      ctx.font = `900 ${s * 2.4}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 0.014;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.strokeText(it.glyph, 0, 0);
      ctx.fillStyle = it.color;
      ctx.fillText(it.glyph, 0, 0);
    }
    ctx.restore();
  }

  renderNote(ctx, it, k) {
    const fade = k < 0.1 ? k / 0.1 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(it.pos.x, it.pos.y);
    ctx.rotate(it.rot);
    const s = it.size;
    // 用路径画一个八分音符，避免字体差异
    ctx.beginPath();
    ctx.ellipse(-s * 0.3, s * 0.5, s * 0.32, s * 0.24, -0.4, 0, TAU);
    ctx.fillStyle = it.color;
    ctx.fill();
    ctx.lineWidth = s * 0.12;
    ctx.strokeStyle = it.color;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.02, s * 0.42);
    ctx.lineTo(-s * 0.02, -s * 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.02, -s * 0.6);
    ctx.quadraticCurveTo(s * 0.5, -s * 0.45, s * 0.42, s * 0.0);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.35, -s * 0.02, -s * 0.3);
    ctx.fill();
    ctx.restore();
  }

  renderSweat(ctx, it, k) {
    const fade = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(it.pos.x, it.pos.y);
    const a = Math.atan2(it.vel.y, it.vel.x);
    ctx.rotate(a + Math.PI / 2);
    const s = it.size;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.6);
    ctx.quadraticCurveTo(s, -s * 0.2, s * 0.8, s * 0.4);
    ctx.arc(0, s * 0.4, s * 0.8, 0, Math.PI, false);
    ctx.quadraticCurveTo(-s, -s * 0.2, 0, -s * 1.6);
    ctx.fillStyle = 'rgba(150, 205, 240, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 130, 180, 0.7)';
    ctx.lineWidth = 0.003;
    ctx.stroke();
    ellipse(ctx, -s * 0.3, s * 0.2, s * 0.2, s * 0.3, 0.3);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fill();
    ctx.restore();
  }

  renderRipple(ctx, it, k) {
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.6;
    for (let i = 0; i < 2; i++) {
      const r = it.size + k * 0.2 - i * 0.05;
      if (r <= 0) continue;
      circle(ctx, it.pos.x, it.pos.y, r);
      ctx.strokeStyle = '#f6d365';
      ctx.lineWidth = 0.006;
      ctx.stroke();
    }
    ctx.restore();
  }

  renderLine(ctx, it, k) {
    const fade = Math.sin(Math.PI * k);
    ctx.save();
    ctx.globalAlpha = fade * 0.5;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.012;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(it.pos.x, it.pos.y);
    ctx.lineTo(it.pos.x + it.size, it.pos.y);
    ctx.stroke();
    ctx.restore();
  }

  renderPuff(ctx, it, k) {
    const fade = 1 - k;
    ctx.save();
    ctx.globalAlpha = fade * 0.85;
    circle(ctx, it.pos.x, it.pos.y, it.size * (0.6 + k * 0.8));
    ctx.fillStyle = it.color;
    ctx.fill();
    ctx.restore();
  }

  renderSparkle(ctx, it, k) {
    const fade = Math.sin(Math.PI * k);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(it.pos.x, it.pos.y);
    ctx.rotate(k * 2);
    sparkle(ctx, 0, 0, it.size, 0.95);
    ctx.restore();
  }

  renderBubble(ctx, env) {
    const b = this.bubble;
    const k = b.life / b.maxLife;
    const pop = easeOutBack(clamp01(b.life * 5));
    const fade = k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1;
    const beak = this.p.beak.tipWorld(new Vec2());
    const anchor = new Vec2(beak.x + 0.04, beak.y - 0.1);
    const isThink = b.style === 'think';

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(anchor.x, anchor.y);
    ctx.scale(pop, pop);

    const fontSize = 0.11;
    ctx.font = `800 ${fontSize}px ${FONT_HAND}`;
    const tw = ctx.measureText(b.text).width;
    const w = Math.max(tw + 0.14, 0.3);
    const h = fontSize * 1.6;
    const bx = 0.03;
    const by = -h - 0.14;

    // 气泡体
    roundRect(ctx, bx, by, w, h, h * 0.5);
    ctx.fillStyle = 'rgba(255, 253, 247, 0.96)';
    ctx.fill();
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 0.007;
    ctx.stroke();

    if (isThink) {
      for (let i = 0; i < 3; i++) {
        const r = 0.028 - i * 0.008;
        const cx = bx - 0.02 - i * 0.045;
        const cy = by + h + 0.02 + i * 0.05;
        circle(ctx, cx, cy, r);
        ctx.fillStyle = 'rgba(255, 253, 247, 0.96)';
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // 尾巴：一个指向喙的小三角
      ctx.beginPath();
      ctx.moveTo(bx + 0.06, by + h - 0.01);
      ctx.lineTo(bx - 0.01, by + h + 0.1);
      ctx.lineTo(bx + 0.16, by + h - 0.01);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 253, 247, 0.96)';
      ctx.fill();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 0.007;
      ctx.stroke();
      // 盖住三角与气泡相接处的线
      ctx.beginPath();
      ctx.moveTo(bx + 0.07, by + h - 0.004);
      ctx.lineTo(bx + 0.15, by + h - 0.004);
      ctx.strokeStyle = 'rgba(255, 253, 247, 1)';
      ctx.lineWidth = 0.008;
      ctx.stroke();
    }

    label(ctx, b.text, bx + w / 2, by + h / 2 + 0.004, fontSize, b.color, { family: FONT_HAND, weight: 800 });
    ctx.restore();
  }
}

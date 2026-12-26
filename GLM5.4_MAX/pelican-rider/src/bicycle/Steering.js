/**
 * Steering.js —— 把立、车把、握把、铜铃、车灯
 *
 * 近侧车把和握把画在车的前面，远侧那根压暗后画在后面，这样有一点 3/4 视角的立体感。
 * 铜铃被按下去时会「嗡」地弹一下（一个回弹弹簧驱动缩放）。
 * 车灯夜里会亮：一个朝前下方扩散的光锥 + 一个刺眼的灯珠。
 */

import { TAU, clamp } from '../core/math.js';
import { Spring } from '../core/spring.js';
import { sampleSpline, smoothPath, cylinder, circle, roundRect, linearGradient, ellipse, arcBand } from '../core/draw.js';
import { G, BAR_NEAR, BAR_FAR } from './geometry.js';
import { css, shade } from '../core/color.js';

export class Steering {
  constructor() {
    this.barNear = sampleSpline(BAR_NEAR, false, 5, 1);
    this.barFar = sampleSpline(BAR_FAR, false, 5, 1);
    this.ring = new Spring(0, 600, 0.25);
    this.lampGlow = 0;
    this.lampOn = false;
    this.steer = 0;
  }

  ringBell() {
    this.ring.impulse(18);
  }

  update(dt, night) {
    this.ring.update(dt);
    const target = this.lampOn ? 1 : 0;
    this.lampGlow += (target - this.lampGlow) * (1 - Math.exp(-6 * dt));
    void night;
  }

  renderFar(ctx, env) {
    const C = G.colors;
    cylinder(ctx, BAR_FAR, G.tubes.bar, css(shade(C.chrome, -0.3)), { light: 0.15, shadow: 0.3 });
    // 远侧握把
    this.grip(ctx, G.gripFar, BAR_FAR[2], true);
  }

  render(ctx, env) {
    const C = G.colors;
    // 车灯（装在头管前面，先画，让把立盖住支架）
    this.renderLamp(ctx, env);

    // 把立
    cylinder(ctx, [G.headTop, G.stemTop], G.tubes.stem, C.chrome, { light: 0.6, shadow: 0.25 });
    // 把立顶部的锁紧螺母
    circle(ctx, G.stemTop.x, G.stemTop.y, 0.016);
    ctx.fillStyle = C.chromeDark;
    ctx.fill();

    // 近侧车把
    cylinder(ctx, BAR_NEAR, G.tubes.bar, C.chrome, { light: 0.6, shadow: 0.25 });
    // 把立与车把之间的夹紧环
    circle(ctx, G.stemTop.x, G.stemTop.y + 0.004, 0.018);
    const cg = linearGradient(ctx, G.stemTop.x - 0.018, G.stemTop.y - 0.014, G.stemTop.x + 0.018, G.stemTop.y + 0.022, [
      [0, C.chromeLight],
      [0.5, C.chrome],
      [1, C.chromeDark],
    ]);
    ctx.fillStyle = cg;
    ctx.fill();

    // 近侧握把
    this.grip(ctx, G.gripNear, BAR_NEAR[3], false);

    // 铜铃
    this.renderBell(ctx, env);

    // 刹车手柄：握把内侧一小段向下弯的杆
    ctx.beginPath();
    ctx.moveTo(0.34, -0.692);
    ctx.quadraticCurveTo(0.345, -0.665, 0.33, -0.645);
    ctx.strokeStyle = C.chromeDark;
    ctx.lineWidth = 0.007;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  grip(ctx, p, from, far) {
    const C = G.colors;
    // 握把是一根从车把末端向外的胶囊
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const len = Math.hypot(dx, dy) + 0.06;
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(ang);
    roundRect(ctx, -0.01, -0.015, len, 0.03, 0.015);
    ctx.fillStyle = far ? shade(C.leatherDark, -0.2) : C.leather;
    ctx.fill();
    ctx.strokeStyle = css('#2a1608', 0.7);
    ctx.lineWidth = 0.0025;
    ctx.stroke();
    // 高光条
    roundRect(ctx, 0.0, -0.011, len - 0.02, 0.007, 0.0035);
    ctx.fillStyle = css(far ? '#5a3a24' : C.leatherLight, 0.8);
    ctx.fill();
    // 末端金属盖
    roundRect(ctx, len - 0.012, -0.016, 0.012, 0.032, 0.006);
    ctx.fillStyle = far ? C.chromeDark : C.chrome;
    ctx.fill();
    ctx.restore();
  }

  /** 车灯的光锥：发光体，画在光照合成之后 */
  renderLampGlow(ctx) {
    const glow = this.lampGlow;
    if (glow < 0.02) return;
    const l = G.lamp;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(l.x + 0.02, l.y);
    ctx.lineTo(l.x + 2.2, l.y - 0.5);
    ctx.lineTo(l.x + 2.2, l.y + 0.7);
    ctx.closePath();
    const g = linearGradient(ctx, l.x, l.y, l.x + 2.2, l.y, [
      [0, css('#fff4c2', 0.4 * glow)],
      [0.5, css('#fff4c2', 0.12 * glow)],
      [1, css('#fff4c2', 0)],
    ]);
    ctx.fillStyle = g;
    ctx.fill();
    circle(ctx, l.x + 0.02, l.y, 0.12);
    const rg = ctx.createRadialGradient(l.x + 0.02, l.y, 0.005, l.x + 0.02, l.y, 0.12);
    rg.addColorStop(0, css('#fffbe0', 0.85 * glow));
    rg.addColorStop(1, css('#fffbe0', 0));
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.restore();
  }

  renderBell(ctx, env) {
    const C = G.colors;
    const b = G.bell;
    // 铃的回弹：ring 是一个围绕 0 振动的弹簧
    const k = clamp(this.ring.v, -1, 1);
    const squash = 1 + k * 0.18;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(squash, 1 / squash);
    // 底座
    roundRect(ctx, -0.03, 0.012, 0.06, 0.012, 0.004);
    ctx.fillStyle = C.brassDark;
    ctx.fill();
    // 铃盖（半球）
    ctx.beginPath();
    ctx.arc(0, 0.014, 0.03, Math.PI, 0);
    ctx.closePath();
    const g = linearGradient(ctx, -0.03, -0.016, 0.03, 0.014, [
      [0, css('#fff1b0')],
      [0.45, C.brass],
      [1, C.brassDark],
    ]);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = css('#5a3a08', 0.7);
    ctx.lineWidth = 0.0025;
    ctx.stroke();
    // 顶钮
    circle(ctx, 0, -0.018, 0.007);
    ctx.fillStyle = C.brassDark;
    ctx.fill();
    // 拨杆
    ctx.beginPath();
    ctx.moveTo(0.022, 0.008);
    ctx.quadraticCurveTo(0.05, 0.0, 0.058, -0.012);
    ctx.strokeStyle = C.chromeDark;
    ctx.lineWidth = 0.005;
    ctx.lineCap = 'round';
    ctx.stroke();
    // 高光
    ellipse(ctx, -0.012, -0.004, 0.008, 0.004, -0.5);
    ctx.fillStyle = css('#ffffff', 0.7);
    ctx.fill();
    ctx.restore();
  }

  renderLamp(ctx, env) {
    const C = G.colors;
    const l = G.lamp;
    const glow = this.lampGlow;
    // 支架
    ctx.beginPath();
    ctx.moveTo(l.x - 0.035, l.y + 0.012);
    ctx.lineTo(l.x - 0.05, l.y + 0.03);
    ctx.strokeStyle = C.chromeDark;
    ctx.lineWidth = 0.007;
    ctx.stroke();
    // 灯壳（子弹形）
    ctx.beginPath();
    ctx.moveTo(l.x - 0.04, l.y - 0.03);
    ctx.lineTo(l.x + 0.015, l.y - 0.038);
    ctx.quadraticCurveTo(l.x + 0.045, l.y - 0.02, l.x + 0.045, l.y);
    ctx.quadraticCurveTo(l.x + 0.045, l.y + 0.02, l.x + 0.015, l.y + 0.038);
    ctx.lineTo(l.x - 0.04, l.y + 0.03);
    ctx.closePath();
    const g = linearGradient(ctx, l.x, l.y - 0.04, l.x, l.y + 0.04, [
      [0, C.chromeLight],
      [0.5, C.chrome],
      [1, C.chromeDark],
    ]);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = css('#2a2f36', 0.7);
    ctx.lineWidth = 0.0025;
    ctx.stroke();
    // 灯珠
    ellipse(ctx, l.x + 0.028, l.y, 0.012, 0.03);
    ctx.fillStyle = glow > 0.05 ? css('#fffbe0') : css('#e9e2c8');
    ctx.fill();
    ellipse(ctx, l.x + 0.026, l.y - 0.008, 0.004, 0.008);
    ctx.fillStyle = css('#ffffff', 0.8);
    ctx.fill();
    // 散热纹
    ctx.strokeStyle = css('#000000', 0.25);
    ctx.lineWidth = 0.0015;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(l.x - 0.03 + i * 0.012, l.y - 0.03);
      ctx.lineTo(l.x - 0.03 + i * 0.012, l.y + 0.03);
    }
    ctx.stroke();
  }
}

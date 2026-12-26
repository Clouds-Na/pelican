/**
 * Tail.js —— 尾巴
 *
 * 五根短尾羽呈扇形从尾根伸出去，朝后偏上。
 * 每根羽毛的角度都是一根弹簧：身体一晃、风一吹，尾巴就跟着左右摆，
 * 外侧的羽毛弹簧更软，所以会多晃一下 —— 这就是「层次感」。
 */

import { ANATOMY as A, PLUMAGE } from './anatomy.js';
import { Vec2, clamp, wrapAngle } from '../core/math.js';
import { Spring } from '../core/spring.js';
import { drawFeather } from './feathers.js';

export class Tail {
  constructor(pelican) {
    this.p = pelican;
    this.root = new Vec2();
    const T = A.tail;
    this.feathers = T.offsets.map((offset, i) => ({
      offset,
      length: T.lengths[i],
      spring: new Spring(T.baseAngle + offset, 34 + i * 9, 0.5),
    }));
    this.baseAngle = T.baseAngle;
  }

  kick(strength = 1) {
    for (const f of this.feathers) f.spring.impulse(strength);
  }

  update(dt, env) {
    const body = this.p.body;
    const pose = this.p.pose;
    this.root.copy(body.attach.tailRoot);
    const wag = pose.get('tailWag');
    const wind = env.apparentWind;
    const windMag = Math.hypot(wind.x, wind.y);
    const windAngle = Math.atan2(wind.y, wind.x);
    const n = this.feathers.length;
    for (let i = 0; i < n; i++) {
      const f = this.feathers[i];
      const base = this.baseAngle + f.offset + body.rotation * 0.9;
      const wagOsc = Math.sin(env.time * 5.2 + i * 0.4) * 0.07 * wag;
      const windK = clamp(windMag / 5, 0, 1.2) * 0.3 * (0.4 + i / (n - 1));
      const flutter = Math.sin(env.time * 8 + i * 1.1) * 0.03 * clamp(windMag / 5, 0, 1);
      const target = base + wagOsc + wrapAngle(windAngle - base) * windK + flutter;
      f.spring.set(target);
      f.spring.update(dt);
    }
  }

  render(ctx, env) {
    const n = this.feathers.length;
    for (let i = 0; i < n; i++) {
      const f = this.feathers[i];
      const k = i - (n - 1) / 2;
      // 各根羽毛的根部沿尾根的垂直方向略微错开
      const a = f.spring.v;
      const nx = -Math.sin(this.baseAngle + this.p.body.rotation);
      const ny = Math.cos(this.baseAngle + this.p.body.rotation);
      const ox = this.root.x + nx * k * 0.012 - Math.cos(a) * 0.02;
      const oy = this.root.y + ny * k * 0.012 - Math.sin(a) * 0.02;
      drawFeather(ctx, ox, oy, a, f.length, A.tail.width, {
        base: PLUMAGE.feather,
        tip: PLUMAGE.secondaryTip,
        tipStart: 0.78,
        outline: PLUMAGE.outline,
        outlineWidth: 0.004,
        rachis: true,
        rachisColor: 'rgba(120, 100, 80, 0.3)',
        curl: 0.12,
        tipRound: 0.75,
      });
    }
  }
}

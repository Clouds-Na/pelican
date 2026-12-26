/**
 * expressions.js —— 表情
 *
 * 一张表情就是一组参数：眼睛睁多大、眯多少、眉毛什么角度、嘴张多大、冠羽竖多高……
 * ExpressionMixer 把当前表情和若干「叠加情绪」按权重混合，输出一组连续的参数。
 * 行为系统只负责说「现在要开心」「再加一点惊讶」，过渡由这里的弹簧完成。
 */

import { Spring } from '../core/spring.js';

/**
 * eyeOpen: 睁眼程度（1 正常，>1 瞪大）
 * squint:  眯眼（下眼皮抬起）
 * brow:    眉毛角度（-1 担忧/上扬，+1 皱眉/严肃）
 * beakOpen: 嘴张程度（叠加到行为给的张嘴度上）
 * smile:   嘴角上扬（0~1）
 * crest:   冠羽竖起程度
 * pupilScale: 瞳孔缩放（受惊时缩小）
 */
export const EXPRESSIONS = {
  neutral: { eyeOpen: 1.0, squint: 0.0, brow: 0.0, beakOpen: 0.0, smile: 0.15, crest: 0.25, pupilScale: 1.0 },
  happy: { eyeOpen: 0.88, squint: 0.18, brow: -0.25, beakOpen: 0.06, smile: 0.7, crest: 0.35, pupilScale: 1.0 },
  squint: { eyeOpen: 0.5, squint: 0.55, brow: 0.6, beakOpen: 0.04, smile: 0.0, crest: 0.5, pupilScale: 0.85 },
  wide: { eyeOpen: 1.25, squint: 0.0, brow: -0.85, beakOpen: 0.28, smile: 0.0, crest: 1.0, pupilScale: 0.6 },
  sleepy: { eyeOpen: 0.22, squint: 0.15, brow: 0.2, beakOpen: 0.0, smile: 0.1, crest: 0.05, pupilScale: 1.0 },
  singing: { eyeOpen: 0.3, squint: 0.3, brow: -0.45, beakOpen: 0.5, smile: 0.55, crest: 0.6, pupilScale: 1.0 },
  chewing: { eyeOpen: 0.72, squint: 0.3, brow: -0.15, beakOpen: 0.1, smile: 0.35, crest: 0.3, pupilScale: 1.0 },
  annoyed: { eyeOpen: 0.6, squint: 0.4, brow: 0.85, beakOpen: 0.0, smile: -0.35, crest: 0.1, pupilScale: 0.9 },
  focused: { eyeOpen: 0.82, squint: 0.35, brow: 0.4, beakOpen: 0.0, smile: 0.0, crest: 0.6, pupilScale: 0.85 },
  surprised: { eyeOpen: 1.15, squint: 0.0, brow: -0.7, beakOpen: 0.45, smile: 0.0, crest: 0.9, pupilScale: 0.7 },
  dreamy: { eyeOpen: 0.5, squint: 0.2, brow: -0.3, beakOpen: 0.0, smile: 0.45, crest: 0.2, pupilScale: 1.05 },
  panting: { eyeOpen: 0.8, squint: 0.25, brow: 0.1, beakOpen: 0.3, smile: 0.1, crest: 0.2, pupilScale: 1.0 },
  proud: { eyeOpen: 0.75, squint: 0.3, brow: -0.1, beakOpen: 0.0, smile: 0.5, crest: 0.85, pupilScale: 0.95 },
  curious: { eyeOpen: 1.08, squint: 0.0, brow: -0.5, beakOpen: 0.05, smile: 0.2, crest: 0.7, pupilScale: 0.9 },
};

const KEYS = Object.keys(EXPRESSIONS.neutral);

export class ExpressionMixer {
  constructor() {
    this.weights = new Map();
    for (const name of Object.keys(EXPRESSIONS)) {
      this.weights.set(name, new Spring(name === 'neutral' ? 1 : 0, 9, 1));
    }
    this.active = 'neutral';
    this.blends = new Map();
    this.current = { ...EXPRESSIONS.neutral };
  }

  /** 设置主表情 */
  set(name) {
    if (EXPRESSIONS[name]) this.active = name;
  }

  /** 叠加一种情绪的权重（比如冲刺时叠一点 squint） */
  blend(name, weight) {
    if (!EXPRESSIONS[name]) return;
    if (weight <= 0.001) this.blends.delete(name);
    else this.blends.set(name, weight);
  }

  update(dt) {
    let total = 0;
    const acc = {};
    for (const k of KEYS) acc[k] = 0;
    for (const [name, spring] of this.weights) {
      let target = name === this.active ? 1 : 0;
      if (this.blends.has(name)) target = Math.max(target, this.blends.get(name));
      spring.set(target);
      const w = Math.max(0, spring.update(dt));
      if (w < 0.002) continue;
      const e = EXPRESSIONS[name];
      for (const k of KEYS) acc[k] += e[k] * w;
      total += w;
    }
    if (total < 1e-4) {
      Object.assign(this.current, EXPRESSIONS.neutral);
      return;
    }
    for (const k of KEYS) this.current[k] = acc[k] / total;
  }
}

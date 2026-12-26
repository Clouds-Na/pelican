/**
 * pose.js —— 姿态通道定义
 *
 * 行为系统通过这些通道向骨架「下命令」。每个通道都是一根弹簧，
 * 刚度 k 决定多快到位，阻尼比 d 决定要不要回弹（喉囊、头这种软的地方 d 会低一点）。
 */

import { ChannelMixer } from '../core/spring.js';

/**
 * v: 默认值  k: 刚度（1/s²）  d: 阻尼比  min/max: 取值范围
 */
export const POSE_CHANNELS = {
  // —— 躯干 ——
  lean: { v: 0.04, k: 18, d: 0.85, min: -0.45, max: 0.5 }, // 前倾角（弧度）
  bobAmp: { v: 1, k: 8, d: 1, min: 0, max: 2.2 }, // 踏板起伏的倍率
  bodySway: { v: 1, k: 8, d: 1, min: 0, max: 2 }, // 身体随踏板左右摇（这里表现为旋转摆动）的倍率
  breatheRate: { v: 1, k: 3, d: 1, min: 0.3, max: 3 },

  // —— 脖子 / 头 ——
  headFwd: { v: 0, k: 22, d: 0.75, min: -0.62, max: 0.3 }, // 头部前伸（米）
  headUp: { v: 0, k: 22, d: 0.75, min: -0.5, max: 0.36 }, // 头部上抬（米）
  headTilt: { v: 0.04, k: 14, d: 0.6, min: -0.9, max: 1.1 }, // 头部俯仰
  headYaw: { v: 0, k: 5, d: 0.9, min: -0.6, max: 0.6 }, // 转头看向镜头的伪 3D
  headAim: { v: 0, k: 10, d: 0.8 }, // 绝对朝向（理羽时用）
  headAimW: { v: 0, k: 6, d: 1, min: 0, max: 1 }, // 绝对朝向的权重
  neckExtend: { v: 0.35, k: 6, d: 0.9, min: 0, max: 1 }, // 脖子伸展程度
  neckStiff: { v: 1, k: 3, d: 1, min: 0.4, max: 2 }, // 脖子紧张度（影响弹簧刚度）
  nod: { v: 0, k: 30, d: 0.5 }, // 点头（叠加）

  // —— 喙 ——
  beakOpen: { v: 0, k: 70, d: 0.5, min: 0, max: 1 }, // 张嘴 0~1（会回弹）
  pant: { v: 0, k: 2.5, d: 1, min: 0, max: 1 }, // 喘气
  chew: { v: 0, k: 20, d: 0.7, min: 0, max: 1 }, // 咀嚼

  // —— 眼睛 ——
  pupilX: { v: 0, k: 40, d: 0.9, min: -1, max: 1 },
  pupilY: { v: 0, k: 40, d: 0.9, min: -1, max: 1 },
  crestRaise: { v: 0.25, k: 12, d: 0.55, min: 0, max: 1 }, // 冠羽竖起
  lookAtCam: { v: 0, k: 4, d: 1, min: 0, max: 1 },

  // —— 翅膀 ——
  wingNearLift: { v: 0, k: 26, d: 0.55, min: 0, max: 1 },
  wingFarLift: { v: 0, k: 26, d: 0.55, min: 0, max: 1 },
  waveAmp: { v: 0, k: 10, d: 1, min: 0, max: 1 }, // 挥手幅度
  wingFlick: { v: 0, k: 400, d: 0.35 }, // 按铃时的手腕轻弹（靠冲量驱动）

  // —— 骑行 ——
  speedTarget: { v: 4.6, k: 0.9, d: 1, min: 0, max: 11 }, // m/s
  cadenceTarget: { v: 68, k: 2, d: 1, min: 0, max: 130 }, // rpm
  pedalEffort: { v: 0.6, k: 4, d: 1, min: 0, max: 1.6 },
  coasting: { v: 0, k: 5, d: 1, min: 0, max: 1 }, // 0 蹬车 → 1 滑行

  // —— 其它 ——
  tailWag: { v: 0.25, k: 5, d: 1, min: 0, max: 1.5 },
  pouchLoose: { v: 0, k: 6, d: 1, min: -0.5, max: 1 }, // 喉囊松弛度
  sweat: { v: 0, k: 1.5, d: 1, min: 0, max: 1 }, // 出汗速率
};

export function createPose() {
  const mixer = new ChannelMixer();
  for (const [name, c] of Object.entries(POSE_CHANNELS)) {
    mixer.define(name, c.v, c.k, c.d);
    const ch = mixer.channels.get(name);
    ch.min = c.min ?? -Infinity;
    ch.max = c.max ?? Infinity;
  }
  return mixer;
}

/** 所有通道的默认值（行为退出时 relax 用） */
export const POSE_DEFAULTS = Object.fromEntries(Object.entries(POSE_CHANNELS).map(([k, c]) => [k, c.v]));

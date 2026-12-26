/**
 * geometry.js —— 自行车几何
 *
 * 车架坐标：原点在中轴（BB），x 向前，y 向下，单位米。
 * 这是一辆复古的海岸巡游车（cruiser）：奶油色轮胎、青绿色车架、镀铬前叉、藤编车篮、铜铃。
 *
 * 常识数字：
 *   - 轮距 ~1.06 m，轮径 ~0.67 m（700c 带胎）
 *   - 中轴离地 0.27 m，比轮轴低 0.07 m
 *   - 座管角 72°，头管角 72°，脚踏曲柄 0.17 m
 */

import { Vec2 } from '../core/math.js';

const v = (x, y) => new Vec2(x, y);

export const G = {
  wheelRadius: 0.335,
  tireWidth: 0.03,
  sidewallRadius: 0.3,
  rimRadius: 0.292,
  rimWidth: 0.014,
  spokeRadius: 0.29,
  hubRadius: 0.03,
  spokeCount: 28,

  rearAxle: v(-0.46, -0.07),
  frontAxle: v(0.6, -0.07),
  bb: v(0, 0),

  chainringR: 0.1,
  chainringTeeth: 36,
  cogR: 0.044,
  cogTeeth: 16,
  crankLen: 0.17,
  pedalW: 0.1,
  pedalH: 0.022,

  seatCluster: v(-0.17, -0.53),
  headTop: v(0.43, -0.565),
  headBottom: v(0.478, -0.405),
  seatPostTop: v(-0.2, -0.625),
  saddleCenter: v(-0.215, -0.655),
  stemTop: v(0.405, -0.665),
  gripNear: v(0.265, -0.685),
  gripFar: v(0.248, -0.7),
  bell: v(0.335, -0.708),
  lamp: v(0.525, -0.475),
  basket: { x: 0.56, y: -0.655, w: 0.26, h: 0.19, top: -0.755 },

  /** 管材粗细 */
  tubes: {
    down: 0.03,
    top: 0.028,
    seat: 0.028,
    headTube: 0.036,
    stays: 0.016,
    fork: 0.022,
    seatPost: 0.022,
    stem: 0.024,
    bar: 0.02,
  },

  colors: {
    frame: '#2a9d8f',
    frameDark: '#1d7268',
    frameLight: '#5ec4b6',
    cream: '#f4e9d0',
    chrome: '#c9ced6',
    chromeDark: '#7d848f',
    chromeLight: '#f2f5f8',
    tire: '#2b2a2e',
    tireHi: '#4a484e',
    sidewall: '#e9d9b5',
    leather: '#7a4a2a',
    leatherDark: '#4e2c16',
    leatherLight: '#a56a40',
    wicker: '#b9803f',
    wickerDark: '#8a5a26',
    wickerLight: '#d6a260',
    brass: '#e3b94a',
    brassDark: '#a67c1e',
    chain: '#3a3a40',
    chainLight: '#8a8f98',
    red: '#d9453a',
    orange: '#f08a2a',
  },
};

/** 几根车架管的端点 */
export const TUBES = {
  down: [G.headBottom, G.bb],
  top: [G.headTop, G.seatCluster],
  seat: [G.bb, G.seatCluster],
  seatStay: [G.seatCluster, G.rearAxle],
  chainStay: [G.bb, G.rearAxle],
  headTube: [G.headTop, G.headBottom],
  seatPost: [G.seatCluster, G.seatPostTop],
  stem: [G.headTop, G.stemTop],
};

/** 刹车线：从把手附近垂到前叉冠 */
export const BRAKE_CABLE = [v(0.33, -0.665), v(0.42, -0.6), v(0.47, -0.52), v(0.48, -0.43)];

/** 前叉：从头管下端到前轴，带一点向前弯的 rake */
export const FORK_NEAR = [v(0.478, -0.405), v(0.51, -0.3), v(0.575, -0.17), v(0.6, -0.07)];
export const FORK_FAR = [v(0.462, -0.412), v(0.495, -0.31), v(0.56, -0.18), v(0.585, -0.08)];

/** 座垫轮廓 */
export const SADDLE = [
  v(-0.1, -0.662),
  v(-0.17, -0.678),
  v(-0.26, -0.682),
  v(-0.335, -0.676),
  v(-0.345, -0.642),
  v(-0.27, -0.628),
  v(-0.17, -0.638),
  v(-0.11, -0.648),
];

/** 车把（近侧）：从把立顶端向后弯到握把 */
export const BAR_NEAR = [v(0.405, -0.665), v(0.37, -0.69), v(0.31, -0.695), v(0.265, -0.685)];
export const BAR_FAR = [v(0.39, -0.68), v(0.355, -0.705), v(0.295, -0.71), v(0.248, -0.7)];

/** 后货架：几根细杆 + 一卷毯子 */
export const RACK = {
  deck: [v(-0.62, -0.46), v(-0.3, -0.46)],
  struts: [
    [v(-0.6, -0.46), v(-0.47, -0.09)],
    [v(-0.33, -0.46), v(-0.44, -0.09)],
    [v(-0.3, -0.46), v(-0.19, -0.52)],
  ],
  blanket: { x: -0.47, y: -0.5, w: 0.22, h: 0.07, color: '#e36f5a', stripe: '#f6d365' },
};

/** 挡泥板弧线：角度以弧度表示，-π/2 是正上方 */
export const FENDERS = {
  rear: { a0: -Math.PI * 0.95, a1: Math.PI * 0.05, r: 0.365, w: 0.045 },
  front: { a0: -Math.PI * 1.05, a1: Math.PI * 0.18, r: 0.365, w: 0.045 },
};

/** 车篮的藤条参数 */
export const BASKET = {
  rows: 8,
  cols: 8,
  rimR: 0.012,
};

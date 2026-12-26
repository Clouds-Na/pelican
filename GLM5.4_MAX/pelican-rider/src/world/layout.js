/**
 * layout.js —— 世界的纵向布局
 *
 * 侧视卷轴，相机稍微俯视，所以「地面」是一条有厚度的带：
 *
 *   y = -3.3 ─┬─ 天空
 *             │
 *   y = -1.45 ─┼─ 海平线
 *             │  海（远 → 近）
 *   y = -1.02 ─┼─ 岸边
 *             │  沙滩
 *   y = -0.60 ─┼─ 栏杆
 *             │  人行道（远侧）
 *   y = -0.30 ─┼─ 路缘
 *             │  沥青路
 *   y =  0.00 ─┼─ 鹈鹕骑车的那条线
 *             │
 *   y =  0.40 ─┼─ 路缘
 *             │  人行道（近侧）/ 前景花丛
 *   y =  1.1  ─┴─ 屏幕底部
 */

export const LAYOUT = {
  groundY: 0,
  horizonY: -1.45,
  shoreY: -1.02,
  beachTop: -1.02,
  beachBottom: -0.6,
  railingY: -0.6,
  sidewalkFar: [-0.6, -0.3],
  sidewalkNear: [0.4, 1.2],
  roadFar: -0.3,
  roadNear: 0.4,
  curbH: 0.035,

  /** 视差系数 */
  parallax: {
    sun: 0.0,
    cloudsFar: 0.04,
    cloudsNear: 0.1,
    seaFar: 0.12,
    seaNear: 0.2,
    lighthouse: 0.18,
    boats: 0.16,
    beach: 0.45,
    railing: 0.7,
    farSidewalk: 0.85,
    road: 1.0,
    near: 1.12,
  },

  /** 物件间距（米） */
  spacing: {
    lamp: 11,
    palm: 7.5,
    bench: 17,
    umbrella: 6,
    house: 9,
    fence: 2.2,
    hedge: 1.4,
    gullPost: 23,
  },

  sectionLength: 60,

  /** 一段路的类型 */
  sections: ['promenade', 'promenade', 'town', 'pier', 'market', 'promenade', 'lighthouse', 'promenade'],
};

/** 第 index 段路是什么类型 */
export function sectionTypeAt(x) {
  const idx = Math.floor(x / LAYOUT.sectionLength);
  // 第一段固定是海滨步道，让开场干净
  if (idx >= 0 && idx < 1) return 'promenade';
  return LAYOUT.sections[Math.floor(hash(idx * 13 + 5) * LAYOUT.sections.length)];
}

/** 确定性哈希（避免和 math.js 的循环依赖，这里放一份极简版） */
export function hash(n) {
  n = Math.floor(n) | 0;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

/** 这一段路在哪个区间 [x0, x1) */
export function sectionRange(x) {
  const i = Math.floor(x / LAYOUT.sectionLength);
  return [i * LAYOUT.sectionLength, (i + 1) * LAYOUT.sectionLength, i];
}

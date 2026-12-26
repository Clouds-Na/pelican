/**
 * behaviors.js —— 行为大脑
 *
 * 这是鹈鹕的「性格」所在。它是一个带冷却时间的行为状态机：
 *   - cruise 是默认状态：匀速骑车，偶尔看看风景
 *   - 其它行为（冲刺、滑行、按铃、吃鱼、挥手、理羽、打哈欠、唱歌……）按权重随机插入
 *   - 世界事件（前方有减速带、海鸥丢下来一条鱼）和用户点击会「触发」高优先级的行为
 *
 * 每个行为用 Timeline 描述自己的动作序列：什么时候低头、什么时候叼鱼、什么时候吞。
 * 行为只负责设定目标（pose.set），过渡由弹簧完成；行为之间不会互相打架，
 * 因为 cruise 进入时会把所有通道 relax 回默认值。
 */

import { Timeline, Ease, Repeater } from '../core/timeline.js';
import { rand, pick, chance, clamp, lerp, Vec2, TAU } from '../core/math.js';
import { POSE_DEFAULTS } from './pose.js';
import { ANATOMY } from './anatomy.js';

const NIBBLE_HZ = 7;
/** 头部的静止位置（鹈鹕局部坐标） */
const REST_HEAD = ANATOMY.neck.headRest;

export const BEHAVIORS = {
  // -------------------------------------------------------------------------
  // 默认：巡航
  // -------------------------------------------------------------------------
  cruise: {
    priority: 0,
    duration: () => rand(3.2, 6.5),
    idle: true,
    enter(p, b) {
      p.pose.relax(POSE_DEFAULTS);
      p.pose.set('speedTarget', rand(4.2, 5.3));
      p.pose.set('cadenceTarget', 68);
      p.wingMode.near = 'grip';
      p.wingMode.far = 'grip';
      p.expression.set(pick(['neutral', 'neutral', 'neutral', 'happy', 'dreamy']));
      b.cruiseSpeed = p.pose.target('speedTarget');
    },
    update(p, b, dt, env) {
      // 偶尔左右看看
      if (b.lookTimer.update(dt)) {
        p.pose.set('headYaw', rand(-0.12, 0.12));
        p.pose.set('headTilt', rand(-0.06, 0.14));
        p.pose.set('headUp', rand(-0.01, 0.03));
      }
    },
  },

  // -------------------------------------------------------------------------
  // 冲刺 + 恢复
  // -------------------------------------------------------------------------
  sprint: {
    priority: 1,
    cooldown: 16,
    weight: 0.9,
    duration: () => rand(3.4, 4.8),
    canRun: (p, env) => env.speed > 3.5 && !env.night,
    enter(p, b) {
      const d = rand(3.4, 4.8);
      b.dur = d;
      p.pose.set('speedTarget', rand(8.2, 9.2));
      p.pose.set('cadenceTarget', 114);
      p.pose.set('pedalEffort', 1.45);
      p.pose.set('lean', 0.21);
      p.pose.set('headFwd', 0.07);
      p.pose.set('headUp', -0.015);
      p.pose.set('neckExtend', 0.72);
      p.pose.set('bobAmp', 1.35);
      p.pose.set('bodySway', 1.5);
      p.pose.set('breatheRate', 2.2);
      p.pose.set('sweat', 0.9);
      p.pose.set('tailWag', 0.1);
      p.expression.set('squint');
      p.emotes.mark('!');
      b.emit('sprint');
    },
    update(p, b, dt, env) {
      if (chance(dt * 1.6)) p.emotes.sweat(chance(0.5) ? 1 : -1);
      if (env.speed > 6.2 && chance(dt * 26)) p.emotes.speedLine(env);
      p.expression.blend('focused', 0.5);
    },
    exit(p) {
      p.pose.set('sweat', 0);
      p.pose.set('breatheRate', 2.6);
    },
  },

  recover: {
    priority: 0,
    duration: () => 2.6,
    enter(p, b) {
      p.pose.set('pant', 1);
      p.pose.set('speedTarget', 4.4);
      p.pose.set('pedalEffort', 0.45);
      p.pose.set('lean', 0.0);
      p.pose.set('breatheRate', 2.6);
      p.expression.set('panting');
      b.during(1.2, 2.6, (k) => p.pose.set('pant', 1 - k));
      b.at(1.4, () => p.expression.set('happy'));
      b.at(2.0, () => p.pose.set('breatheRate', 1));
    },
  },

  // -------------------------------------------------------------------------
  // 滑行看风景
  // -------------------------------------------------------------------------
  coast: {
    priority: 0,
    weight: 1.1,
    cooldown: 5,
    duration: () => rand(3.5, 5.5),
    canRun: (p, env) => env.speed > 4,
    enter(p, b) {
      p.pose.set('coasting', 1);
      p.pose.set('speedTarget', 3.4);
      p.pose.set('lean', -0.07);
      p.pose.set('headUp', 0.05);
      p.pose.set('neckExtend', 0.5);
      p.pose.set('crestRaise', 0.5);
      p.pose.set('tailWag', 0.9);
      p.expression.set(pick(['dreamy', 'happy', 'proud']));
      b.side = chance(0.5) ? 1 : -1;
      b.whistle = chance(0.4);
      b.noteTimer = new Repeater(0.3, 0.55, true);
    },
    update(p, b, dt, env) {
      const t = b.time;
      // 慢慢转头看海、看镜头
      const yaw = Math.sin(t * 0.9) * 0.32 * b.side;
      p.pose.set('headYaw', yaw);
      p.pose.set('headTilt', 0.08 + Math.sin(t * 1.3) * 0.1);
      p.pose.set('lookAtCam', Math.max(0, Math.sin(t * 0.9)) * 0.5);
      if (b.whistle && b.noteTimer.update(dt)) {
        p.emotes.note();
        b.emit('whistle', { pitch: rand(-2, 5) });
      }
    },
    exit(p) {
      p.pose.set('coasting', 0);
      p.pose.set('lookAtCam', 0);
    },
  },

  // -------------------------------------------------------------------------
  // 按铃
  // -------------------------------------------------------------------------
  ringBell: {
    priority: 2,
    cooldown: 2.5,
    retrigger: true,
    duration: () => 1.5,
    enter(p, b, payload) {
      p.wingMode.near = 'ring';
      p.pose.set('wingNearLift', 1);
      p.pose.set('headTilt', 0.16);
      p.expression.set('happy');
      const bell = () => {
        p.pose.impulse('wingFlick', 14);
        b.emit('bell');
        if (b.env && b.env.bellPos) p.emotes.ripple(b.env.bellPos);
      };
      b.at(0.32, bell);
      b.at(0.62, bell);
      if (payload && payload.byUser) b.at(0.92, bell);
      b.at(1.1, () => p.expression.set('neutral'));
    },
    exit(p) {
      p.pose.set('wingNearLift', 0);
      p.pose.set('headTilt', POSE_DEFAULTS.headTilt);
      p.wingMode.near = 'grip';
    },
  },

  // -------------------------------------------------------------------------
  // 从车篮里叼鱼吃
  // -------------------------------------------------------------------------
  snack: {
    priority: 1,
    cooldown: 9,
    weight: 1.2,
    retrigger: true,
    duration: () => 3.6,
    canRun: (p, env) => env.basketFish > 0,
    enter(p, b) {
      p.pose.set('pedalEffort', 0.45);
      p.pose.set('headFwd', 0.16);
      p.pose.set('headUp', -0.38);
      p.pose.set('headTilt', 0.55);
      p.pose.set('neckExtend', 0.3);
      p.pose.set('pupilY', 1);
      p.expression.set('curious');
      b.during(0.0, 0.8, (k) => p.pose.set('beakOpen', k * 0.45), Ease.settle);
      b.at(0.85, () => {
        const fish = env_takeFish(b);
        if (fish) {
          p.beak.holdFish(fish);
          p.pose.set('beakOpen', 0.25);
          b.emit('bite');
        } else {
          p.pose.set('beakOpen', 0);
          p.emotes.think('……');
        }
      });
      b.at(1.0, () => {
        p.pose.set('headUp', 0.1);
        p.pose.set('headFwd', 0.04);
        p.pose.set('headTilt', -0.35);
        p.pose.set('neckExtend', 0.75);
        p.pose.set('pupilY', -1);
      });
      b.at(1.55, () => {
        p.pose.set('beakOpen', 0.9);
        p.expression.set('surprised');
      });
      b.at(1.8, () => {
        if (p.beak.dropToPouch()) {
          p.expression.set('chewing');
          b.chew = true;
          b.emit('chew');
        }
      });
      b.at(2.45, () => {
        if (p.beak.swallow()) {
          b.chew = false;
          p.fishEaten++;
          p.pose.set('beakOpen', 0);
          p.pose.set('headTilt', -0.2);
          b.emit('gulp');
        }
      });
      b.at(2.9, () => {
        p.expression.set('happy');
        p.emotes.mark('♥');
        p.emotes.sparkle(new Vec2(p.head.pos.x, p.head.pos.y - 0.1));
        p.emotes.sparkle(new Vec2(p.head.pos.x + 0.1, p.head.pos.y + 0.05));
      });
      b.at(3.2, () => p.expression.set('proud'));
    },
    update(p, b, dt) {
      if (b.chew) p.pose.set('chew', 0.5 + 0.5 * Math.sin(b.time * NIBBLE_HZ * TAU));
    },
    exit(p, b) {
      b.chew = false;
      p.pose.set('chew', 0);
      p.pose.set('pupilY', 0);
      if (p.beak.held) {
        // 没吃完的鱼放回去
        env_returnFish(b, p.beak.held);
        p.beak.held = null;
      }
    },
  },

  // -------------------------------------------------------------------------
  // 接住海鸥丢下的鱼
  // -------------------------------------------------------------------------
  catchFish: {
    priority: 3,
    cooldown: 3,
    duration: () => 2.6,
    enter(p, b, payload) {
      b.fish = payload ? payload.fish : null;
      b.caught = false;
      p.pose.set('beakOpen', 1);
      p.pose.set('headUp', 0.13);
      p.pose.set('headFwd', 0.05);
      p.pose.set('headTilt', -0.5);
      p.pose.set('neckExtend', 0.85);
      p.pose.set('pupilY', -1);
      p.expression.set('wide');
      p.emotes.mark('!');
      b.emit('gasp');
    },
    update(p, b, dt, env) {
      const fish = b.fish;
      if (fish && !b.caught && fish.state === 'tossed') {
        const pouch = p.head.toWorld(0.25, 0.12, new Vec2());
        const d = Math.hypot(fish.pos.x - pouch.x, fish.pos.y - pouch.y);
        // 靠近时把鱼「吸」进喉囊，保证一定接得住
        if (d < 0.35) {
          fish.vel.x += (pouch.x - fish.pos.x) * 18 * dt;
          fish.vel.y += (pouch.y - fish.pos.y) * 12 * dt;
        }
        if (d < 0.12 || fish.pos.y > pouch.y) {
          b.caught = true;
          fish.state = 'pouch';
          fish.alive = false;
          p.beak.inPouch = fish;
          p.beak.jiggle(1.5);
          p.pose.set('beakOpen', 0.2);
          p.pose.set('headTilt', 0.1);
          p.expression.set('chewing');
          p.fishEaten++;
          b.emit('catch');
          b.at(b.time + 0.45, () => {
            if (p.beak.swallow()) b.emit('gulp');
          });
          b.at(b.time + 0.9, () => {
            p.expression.set('happy');
            p.emotes.mark('♥');
          });
        }
      }
    },
    exit(p) {
      p.pose.set('pupilY', 0);
      p.pose.set('beakOpen', 0);
    },
  },

  // -------------------------------------------------------------------------
  // 减速带：绷紧 → 颠一下
  // -------------------------------------------------------------------------
  brace: {
    priority: 2,
    cooldown: 1.5,
    duration: () => 3.2,
    enter(p, b) {
      p.pose.set('speedTarget', 3.0);
      p.pose.set('lean', -0.1);
      p.pose.set('headUp', -0.02);
      p.pose.set('crestRaise', 0.7);
      p.expression.set('focused');
      b.hit = false;
      b.hitAt = 0;
    },
    update(p, b, dt, env) {
      if (env.bumpHit && !b.hit) {
        b.hit = true;
        b.hitAt = b.time;
        p.jolt(1.0);
        p.expression.set('wide');
        p.emotes.mark('!');
        b.emit('squawk', { kind: 'short' });
        b.emit('bump');
      }
      // 压过去以后缓 0.9 秒再回到巡航
      if (b.hit && b.time > b.hitAt + 0.9) {
        p.expression.set('neutral');
        return true;
      }
      return false;
    },
  },

  // -------------------------------------------------------------------------
  // 水坑：冲过去溅一身水
  // -------------------------------------------------------------------------
  splash: {
    priority: 1,
    cooldown: 2,
    duration: () => 1.8,
    enter(p, b) {
      p.pose.set('speedTarget', 6.5);
      p.pose.set('lean', 0.12);
      p.pose.set('pedalEffort', 1.1);
      p.expression.set('happy');
      b.hit = false;
    },
    update(p, b, dt, env) {
      if (env.puddleHit && !b.hit) {
        b.hit = true;
        p.jolt(0.4);
        p.expression.set('wide');
        p.emotes.say('Wheee!');
        b.emit('splash');
        b.at(b.time + 0.5, () => p.expression.set('happy'));
        // 溅了一身水，甩一甩
        b.at(b.time + 0.75, () => p.ruffle(1.0));
      }
    },
  },

  // -------------------------------------------------------------------------
  // 挥翅膀打招呼
  // -------------------------------------------------------------------------
  wave: {
    priority: 1,
    cooldown: 6,
    weight: 0.6,
    duration: () => 2.4,
    enter(p, b) {
      p.wingMode.near = 'wave';
      p.pose.set('wingNearLift', 1);
      p.pose.set('waveAmp', 1);
      p.pose.set('headUp', 0.06);
      p.pose.set('headYaw', 0.2);
      p.expression.set('happy');
      b.noteTimer = new Repeater(0.25, 0.45, true);
      b.at(0.3, () => p.emotes.mark('♪'));
    },
    update(p, b, dt) {
      if (b.noteTimer.update(dt)) p.emotes.note();
      p.pose.set('headTilt', -0.15 + Math.sin(b.time * 6.2) * 0.06);
    },
    exit(p) {
      p.pose.set('wingNearLift', 0);
      p.pose.set('waveAmp', 0);
      p.pose.set('headYaw', 0);
      p.wingMode.near = 'grip';
    },
  },

  // -------------------------------------------------------------------------
  // 被戳：吓一跳
  // -------------------------------------------------------------------------
  startle: {
    priority: 3,
    cooldown: 1.2,
    retrigger: true,
    duration: () => 1.7,
    enter(p, b) {
      p.expression.set('wide');
      p.pose.set('crestRaise', 1);
      p.pose.set('headUp', 0.09);
      p.pose.set('headTilt', -0.3);
      p.pose.set('neckExtend', 0.9);
      p.pose.set('beakOpen', 0.9);
      p.pose.set('wingNearLift', 1);
      p.pose.set('wingFarLift', 0.8);
      p.wingMode.near = 'flap';
      p.wingMode.far = 'flap';
      p.body.kick(1.3);
      p.neck.impulse(0, -0.9);
      p.beak.jiggle(1.4);
      p.tail.kick(2);
      p.emotes.say(pick(['SQUAWK!', 'SQUAWK!!', 'HRRNK!']), { dur: 1.0 });
      b.emit('squawk', { kind: 'loud' });
      b.talk = 0.35;
      b.at(0.5, () => {
        p.pose.set('wingNearLift', 0);
        p.pose.set('wingFarLift', 0);
        p.wingMode.near = 'grip';
        p.wingMode.far = 'grip';
        p.pose.set('beakOpen', 0);
      });
      b.at(0.9, () => {
        p.expression.set('annoyed');
        p.pose.set('lookAtCam', 1);
        p.pose.set('headTilt', 0.05);
      });
      b.at(1.45, () => p.emotes.say(pick(['…', '哼。', 'Hmph.']), { dur: 0.5, style: 'think' }));
    },
    update(p, b, dt) {
      if (b.talk > 0) {
        b.talk -= dt;
        p.behaviors.talkOsc = Math.sin(b.time * 46) * 0.22;
      } else {
        p.behaviors.talkOsc = 0;
      }
    },
    exit(p) {
      p.pose.set('lookAtCam', 0);
      p.pose.set('crestRaise', POSE_DEFAULTS.crestRaise);
      p.behaviors.talkOsc = 0;
      p.expression.set('neutral');
    },
  },

  // -------------------------------------------------------------------------
  // 戳头 / 戳喙：甩甩头
  // -------------------------------------------------------------------------
  headshake: {
    priority: 2,
    cooldown: 1,
    retrigger: true,
    duration: () => 1.1,
    enter(p, b) {
      p.expression.set('curious');
      p.pose.set('crestRaise', 0.9);
      p.emotes.mark('?', new Vec2(p.head.pos.x - 0.02, p.head.pos.y - 0.14));
      b.emit('chirp');
    },
    update(p, b) {
      const k = Math.max(0, 1 - b.time / 0.8);
      p.pose.impulse('nod', Math.sin(b.time * 30) * 0.9 * k);
      p.neck.impulse(Math.sin(b.time * 30) * 0.5 * k, 0);
    },
    exit(p) {
      p.pose.set('crestRaise', POSE_DEFAULTS.crestRaise);
    },
  },

  beakPoke: {
    priority: 2,
    cooldown: 1,
    retrigger: true,
    duration: () => 1.0,
    enter(p, b) {
      p.beak.jiggle(2.2);
      p.neck.impulse(0.3, 0.2);
      p.expression.set('surprised');
      p.emotes.mark('!', new Vec2(p.head.pos.x + 0.15, p.head.pos.y - 0.12));
      b.emit('squawk', { kind: 'short' });
      b.at(0.4, () => p.expression.set('annoyed'));
    },
  },

  // -------------------------------------------------------------------------
  // 戳喉囊：低头看它晃
  // -------------------------------------------------------------------------
  pouchPoke: {
    priority: 2,
    cooldown: 1,
    retrigger: true,
    duration: () => 1.4,
    enter(p, b) {
      p.beak.jiggle(2.5);
      p.pose.set('headTilt', 0.45);
      p.pose.set('pupilY', 1);
      p.expression.set('curious');
      p.emotes.think('……');
      b.emit('boing');
      b.at(0.6, () => p.emotes.mark('?'));
    },
    exit(p) {
      p.pose.set('pupilY', 0);
    },
  },

  // -------------------------------------------------------------------------
  // 理羽：回头啄尾巴
  // -------------------------------------------------------------------------
  preen: {
    priority: 0,
    cooldown: 20,
    weight: 0.5,
    duration: () => 3.4,
    canRun: (p, env) => env.speed < 6.5,
    enter(p, b) {
      p.pose.set('coasting', 0.8);
      p.pose.set('lean', -0.05);
      p.pose.set('speedTarget', 4.2);
      p.pose.set('neckExtend', 0.15);
      p.pose.set('headYaw', 0);
      p.expression.set('sleepy');
      // 头停在尾根前上方，喙的中段正好碰到尾羽（喙很长，不能把头凑到尾巴上）
      const hr = REST_HEAD;
      const tail = p.body.attach.tailRoot;
      const hx = tail.x + 0.15;
      const hy = tail.y - 0.27;
      p.pose.set('headFwd', hx - hr.x);
      p.pose.set('headUp', hr.y - hy);
      p.pose.set('headAimW', 1);
      p.pose.set('headAim', Math.atan2(tail.y + 0.03 - hy, tail.x - hx));
      b.nibble = false;
      b.at(0.9, () => {
        b.nibble = true;
      });
      b.at(2.4, () => {
        b.nibble = false;
        p.pose.set('headAimW', 0);
        p.pose.set('headFwd', 0);
        p.pose.set('headUp', 0.02);
        p.pose.set('neckExtend', 0.5);
      });
      b.at(2.6, () => {
        p.ruffle(0.8);
        p.expression.set('happy');
        p.emotes.mark('♪');
      });
    },
    update(p, b) {
      if (b.nibble) {
        p.pose.set('beakOpen', Math.max(0, Math.sin(b.time * NIBBLE_HZ * TAU)) * 0.18);
        p.pose.impulse('nod', Math.sin(b.time * NIBBLE_HZ * TAU) * 0.35);
        p.tail.kick(0.3);
        if (chance(0.1)) b.emit('peck');
      } else {
        p.pose.set('beakOpen', 0);
      }
    },
    exit(p) {
      p.pose.set('headAimW', 0);
      p.pose.set('beakOpen', 0);
    },
  },

  // -------------------------------------------------------------------------
  // 打哈欠
  // -------------------------------------------------------------------------
  yawn: {
    priority: 0,
    cooldown: 25,
    weight: 0.45,
    duration: () => 3.2,
    canRun: (p, env) => env.dawn > 0.3 || env.dusk > 0.3 || env.night > 0.5,
    enter(p, b) {
      p.pose.set('coasting', 1);
      p.pose.set('lean', -0.1);
      p.pose.set('neckExtend', 1);
      p.pose.set('headUp', 0.11);
      p.pose.set('headTilt', -0.3);
      p.expression.set('sleepy');
      b.during(0.0, 0.7, (k) => p.pose.set('beakOpen', k), Ease.inOutSine);
      b.during(0.7, 1.6, () => p.pose.set('beakOpen', 1));
      b.during(1.6, 2.2, (k) => p.pose.set('beakOpen', 1 - k), Ease.settle);
      b.at(0.6, () => b.emit('yawn'));
      b.at(2.2, () => {
        p.expression.set('neutral');
        p.pose.set('headTilt', 0.3);
      });
      b.at(2.4, () => {
        // 甩甩头清醒一下
        b.shake = 0.5;
      });
    },
    update(p, b, dt) {
      if (b.shake > 0) {
        b.shake -= dt;
        p.pose.impulse('nod', Math.sin(b.time * 28) * 0.6);
        p.neck.impulse(Math.sin(b.time * 28) * 0.3, 0);
      }
    },
    exit(p) {
      p.pose.set('coasting', 0);
      p.pose.set('beakOpen', 0);
    },
  },

  // -------------------------------------------------------------------------
  // 吹口哨
  // -------------------------------------------------------------------------
  sing: {
    priority: 0,
    cooldown: 10,
    weight: 0.8,
    duration: () => 3.2,
    enter(p, b) {
      p.expression.set('singing');
      p.pose.set('headUp', 0.04);
      p.pose.set('coasting', 0.6);
      p.pose.set('neckExtend', 0.6);
      p.pose.set('crestRaise', 0.7);
      b.noteTimer = new Repeater(0.3, 0.38, true);
      b.at(0.2, () => p.emotes.mark('♪'));
    },
    update(p, b, dt) {
      if (b.noteTimer.update(dt)) {
        p.emotes.note();
        b.emit('whistle', { pitch: Math.round(rand(0, 7)) });
        p.pose.impulse('nod', 0.25);
      }
      p.pose.set('headTilt', -0.1 + Math.sin(b.time * 5.5) * 0.08);
      p.pose.set('beakOpen', 0.25);
    },
    exit(p) {
      p.pose.set('beakOpen', 0);
      p.pose.set('coasting', 0);
    },
  },

  // -------------------------------------------------------------------------
  // 回头看镜头
  // -------------------------------------------------------------------------
  lookBack: {
    priority: 1,
    cooldown: 4,
    weight: 0.7,
    duration: () => 2.6,
    enter(p, b) {
      p.pose.set('headYaw', 0.55);
      p.pose.set('lookAtCam', 1);
      p.pose.set('headTilt', 0.12);
      p.pose.set('crestRaise', 0.6);
      p.expression.set('curious');
      b.at(0.6, () => p.emotes.think(pick(['……', '嗯?', '…'])));
      b.at(1.6, () => p.expression.set('happy'));
    },
    exit(p) {
      p.pose.set('headYaw', 0);
      p.pose.set('lookAtCam', 0);
    },
  },

  // -------------------------------------------------------------------------
  // 打瞌睡（夜里）
  // -------------------------------------------------------------------------
  nod: {
    priority: 0,
    cooldown: 18,
    weight: 0.8,
    duration: () => 3.0,
    canRun: (p, env) => env.night > 0.6,
    enter(p, b) {
      p.pose.set('coasting', 0.9);
      p.expression.set('sleepy');
      p.pose.set('headUp', -0.05);
      p.pose.set('headTilt', 0.35);
      p.pose.set('neckStiff', 0.55);
      p.pose.set('crestRaise', 0.05);
      p.pose.set('tailWag', 0.05);
      b.zz = new Repeater(0.55, 0.6, true);
      b.at(1.9, () => {
        p.expression.set('wide');
        p.pose.set('headUp', 0.07);
        p.pose.set('neckStiff', 1.4);
        p.pose.set('headTilt', -0.2);
        p.emotes.mark('!');
        b.emit('chirp');
        b.zz = null;
      });
      b.at(2.4, () => {
        p.expression.set('neutral');
        p.pose.set('headTilt', 0.1);
      });
    },
    update(p, b, dt) {
      if (b.zz && b.zz.update(dt)) p.emotes.mark('z', new Vec2(p.head.pos.x - 0.06, p.head.pos.y - 0.1), { size: 0.1, color: '#9fb4d8' });
    },
    exit(p) {
      p.pose.set('coasting', 0);
      p.pose.set('neckStiff', 1);
    },
  },

  // -------------------------------------------------------------------------
  // 抖毛：全身羽毛炸开、颤几下
  // -------------------------------------------------------------------------
  ruffle: {
    priority: 0,
    cooldown: 12,
    weight: 0.4,
    duration: () => 1.3,
    enter(p, b) {
      p.expression.set('happy');
      p.pose.set('crestRaise', 0.8);
      p.pose.set('headTilt', -0.15);
      p.ruffle(1.1);
      b.at(0.42, () => p.ruffle(0.9));
      b.at(0.8, () => p.ruffle(0.6));
      b.at(1.0, () => p.emotes.mark('♪', null, { size: 0.09, life: 0.9 }));
    },
    exit(p) {
      p.pose.set('crestRaise', POSE_DEFAULTS.crestRaise);
    },
  },

  // -------------------------------------------------------------------------
  // 伸懒腰：把脖子抻得老长
  // -------------------------------------------------------------------------
  stretch: {
    priority: 0,
    cooldown: 22,
    weight: 0.4,
    duration: () => 2.6,
    canRun: (p, env) => env.speed > 3.5,
    enter(p, b) {
      p.pose.set('coasting', 1);
      p.pose.set('lean', -0.1);
      p.pose.set('neckExtend', 1);
      p.pose.set('headUp', 0.16);
      p.pose.set('headFwd', -0.02);
      p.pose.set('headTilt', -0.3);
      p.pose.set('neckStiff', 0.7);
      p.pose.set('crestRaise', 0.6);
      p.expression.set('sleepy');
      b.during(0.0, 0.8, (k) => p.pose.set('beakOpen', k * 0.25), Ease.inOutSine);
      b.at(1.5, () => {
        p.pose.set('headTilt', 0.25);
        p.pose.set('headUp', -0.01);
        p.pose.set('neckExtend', 0.4);
        p.pose.set('neckStiff', 1.3);
        p.expression.set('happy');
        p.emotes.mark('♪', null, { size: 0.09, life: 0.9 });
      });
      b.at(1.9, () => p.ruffle(0.5));
    },
    exit(p) {
      p.pose.set('coasting', 0);
      p.pose.set('beakOpen', 0);
      p.pose.set('neckStiff', 1);
    },
  },

  // -------------------------------------------------------------------------
  // 被点到了空白处：瞥一眼
  // -------------------------------------------------------------------------
  glance: {
    priority: 1,
    cooldown: 1,
    duration: () => 1.2,
    enter(p, b, payload) {
      p.pose.set('headYaw', 0.35);
      p.expression.set('curious');
    },
    exit(p) {
      p.pose.set('headYaw', 0);
    },
  },
};

// 行为里用到的两个小工具：从车篮拿鱼 / 放回去（车篮由场景注入）
function env_takeFish(b) {
  return b.env && b.env.takeBasketFish ? b.env.takeBasketFish() : null;
}
function env_returnFish(b, fish) {
  if (b.env && b.env.returnBasketFish) b.env.returnBasketFish(fish);
}

// ---------------------------------------------------------------------------
// 大脑
// ---------------------------------------------------------------------------

export class BehaviorBrain {
  constructor(pelican) {
    this.p = pelican;
    this.current = null;
    this.time = 0;
    this.dur = null;
    this.timeline = null;
    this.cooldowns = new Map();
    this.env = null;
    this.talkOsc = 0;
    this.lookTimer = new Repeater(1.2, 3.5, true);
    this.sweatTimer = new Repeater(0.25, 0.6, true);
    this.lineTimer = new Repeater(0.04, 0.1, true);
    this.afterSprint = false;
    this.history = [];
  }

  get name() {
    return this.current ? this.current.name : 'none';
  }

  /** 当前行为持续多久（某些行为在 enter 里决定） */
  get duration() {
    if (this.dur != null) return this.dur;
    if (!this.current || !this.current.duration) return null;
    return this.current.duration(this.p, this.env);
  }

  // --- Timeline 辅助 -------------------------------------------------------
  timelineOf(duration) {
    this.timeline = new Timeline(duration);
    return this.timeline;
  }
  at(t, fn) {
    if (!this.timeline) this.timelineOf(999);
    this.timeline.at(t, fn);
    return this;
  }
  during(t0, t1, fn, ease) {
    if (!this.timeline) this.timelineOf(999);
    this.timeline.during(t0, t1, fn, ease);
    return this;
  }
  emit(name, payload) {
    this.p.events.emit(name, payload);
  }

  // --- 状态机 ---------------------------------------------------------------
  start(name, payload) {
    const def = BEHAVIORS[name];
    if (!def) return;
    if (this.current && this.current.exit) this.current.exit(this.p, this, this.payload);
    this.current = def;
    this.currentName = name;
    this.time = 0;
    this.dur = null;
    this.payload = payload;
    this.timeline = null;
    this.history.push(name);
    if (this.history.length > 20) this.history.shift();
    if (def.enter) def.enter(this.p, this, payload);
    if (def.cooldown) this.cooldowns.set(name, def.cooldown);
  }

  /** 当前行为结束：回巡航，或者（巡航结束后）按权重挑下一个 */
  finish() {
    const wasCruise = this.currentName === 'cruise';
    if (this.afterSprint) {
      this.afterSprint = false;
      this.start('recover');
      return;
    }
    if (!wasCruise) {
      this.start('cruise');
      return;
    }
    const next = this.pickNext();
    this.start(next);
  }

  pickNext() {
    const env = this.env;
    const p = this.p;
    const candidates = [];
    for (const [name, def] of Object.entries(BEHAVIORS)) {
      if (name === 'cruise' || name === 'recover' || name === 'brace' || name === 'splash' || name === 'catchFish') continue;
      if (!def.weight) continue;
      if (this.cooldowns.has(name)) continue;
      if (def.canRun && !def.canRun(p, env)) continue;
      candidates.push([name, def.weight]);
    }
    // 冲刺之后要喘气
    if (this.currentName === 'sprint') this.afterSprint = true;
    if (!candidates.length) return 'cruise';
    let total = 0;
    for (const [, w] of candidates) total += w;
    let r = Math.random() * total;
    for (const [name, w] of candidates) {
      r -= w;
      if (r <= 0) return name;
    }
    return 'cruise';
  }

  /** 外部触发：世界事件 / 用户点击 */
  trigger(name, payload) {
    const def = BEHAVIORS[name];
    if (!def) return false;
    // 可重复触发的行为（按铃、被戳）不受冷却限制；其它行为冷却中一律拒绝
    if (!def.retrigger && this.cooldowns.has(name)) return false;
    if (this.current) {
      const curP = this.current.priority ?? 0;
      const newP = def.priority ?? 0;
      if (newP < curP) return false;
      if (this.currentName === name && !def.retrigger) return false;
    }
    this.start(name, payload);
    return true;
  }

  update(dt, env) {
    this.env = env;
    this.time += dt;
    for (const [k, v] of this.cooldowns) {
      const nv = v - dt;
      if (nv <= 0) this.cooldowns.delete(k);
      else this.cooldowns.set(k, nv);
    }
    if (this.timeline) {
      if (this.timeline.update(dt)) this.timeline = null;
    }
    if (!this.current) this.start('cruise');
    const def = this.current;
    let done = false;
    if (def.update) done = def.update(this.p, this, dt, env) === true;
    // 冲刺结束标记
    if (this.currentName === 'sprint') this.afterSprint = true;
    const dur = this.duration;
    if (!done && dur != null && this.time >= dur) {
      if (def.exit) def.exit(this.p, this, this.payload);
      this.current = null;
      this.finish();
      return;
    }
    if (done) {
      if (def.exit) def.exit(this.p, this, this.payload);
      this.current = null;
      this.finish();
    }
  }
}

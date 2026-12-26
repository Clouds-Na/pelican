/**
 * Scene.js —— 场景总装与主循环
 *
 * 每帧的顺序：
 *   1. 世界更新（昼夜、风、路面特征 → 发出事件）
 *   2. 组装 env（踏板 / 车把位置换算到鹈鹕坐标系）
 *   3. 鹈鹕思考（行为大脑、表情、姿态弹簧）
 *   4. 自行车按鹈鹕的指令更新（速度、踏频、颠簸）
 *   5. 重新组装 env，鹈鹕骨架更新（这次踏板位置是最新的）
 *   6. 空中的鱼、相机、音频
 *
 * 接鱼的那一瞬间会进入 0.45 倍慢动作，接住后自动恢复。
 */

import { Emitter } from '../core/events.js';
import { Vec2, clamp } from '../core/math.js';
import { Pelican } from '../pelican/Pelican.js';
import { ANATOMY } from '../pelican/anatomy.js';
import { Bicycle } from '../bicycle/Bicycle.js';
import { G } from '../bicycle/geometry.js';
import { Camera } from '../render/Camera.js';
import { Renderer } from '../render/Renderer.js';
import { World } from '../world/World.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { Input } from './input.js';
import { ellipse } from '../core/draw.js';
import { css } from '../core/color.js';

export class Scene {
  constructor(canvas, hooks = {}) {
    this.canvas = canvas;
    this.hooks = hooks;
    this.events = new Emitter();
    this.renderer = new Renderer(canvas);
    this.camera = new Camera();
    this.pelican = new Pelican(this.events);
    this.bike = new Bicycle(this.events);
    this.world = new World(this.events, this.camera);
    this.audio = new AudioEngine(this.events);
    this.input = new Input(canvas, this);
    this.time = 0;
    this.running = false;
    this.lastT = 0;
    this.rafId = 0;
    this.timeScale = 1;
    this.flyingFish = [];
    this.bumpHit = false;
    this.puddleHit = false;
    this.env = {
      time: 0,
      dt: 0,
      speed: 0,
      accel: 0,
      crankAngle: 0,
      pedalNear: new Vec2(),
      pedalFar: new Vec2(),
      gripNear: new Vec2(),
      gripFar: new Vec2(),
      bellPos: new Vec2(),
      apparentWind: new Vec2(),
      pointerLocal: null,
      night: 0,
      dawn: 0,
      dusk: 0,
      basketFish: 3,
      bumpHit: false,
      puddleHit: false,
      gullsNearby: false,
      coasting: false,
      pedalEffort: 0.6,
      leanExtra: 0,
      bodyLift: 0,
      bodyAccelY: 0,
      gazeLock: false,
      takeBasketFish: () => this.bike.basket.takeFish(),
      returnBasketFish: (f) => this.bike.basket.returnFish(f),
    };
    this._tmp = new Vec2();
    this.bind();
  }

  // ---------------------------------------------------------------------------
  // 事件接线：世界 → 鹈鹕 → 声音
  // ---------------------------------------------------------------------------

  bind() {
    const e = this.events;
    const p = this.pelican;
    const b = p.behaviors;
    const audio = this.audio;

    e.on('bumpAhead', () => b.trigger('brace'));
    e.on('puddleAhead', () => b.trigger('splash'));
    e.on('creatureAhead', (f) => {
      if (f.type === 'crab') b.trigger('brace');
      b.trigger('ringBell');
    });
    e.on('fishDropped', ({ fish }) => b.trigger('catchFish', { fish }));
    e.on('gullIncoming', () => {
      p.emotes.mark('?', new Vec2(p.head.pos.x - 0.02, p.head.pos.y - 0.14));
      audio.chirp();
    });
    e.on('gullsOverhead', () => b.trigger('wave'));
    e.on('basketRefill', () => {
      const bk = G.basket;
      p.emotes.sparkle(new Vec2(bk.x - this.pelican.hip.x, bk.top - this.pelican.hip.y - 0.05));
      p.emotes.sparkle(new Vec2(bk.x - this.pelican.hip.x + 0.08, bk.top - this.pelican.hip.y));
    });

    e.on('squawk', (o) => {
      audio.squawk(o && o.kind);
      this.camera.addShake(o && o.kind === 'loud' ? 0.55 : 0.25);
    });
    e.on('bell', () => {
      audio.bell();
      this.bike.ringBell();
    });
    e.on('whistle', (o) => audio.whistle(o && o.pitch));
    e.on('gulp', () => audio.gulp());
    e.on('splash', () => {
      audio.splash();
      this.camera.addShake(0.35);
    });
    e.on('bite', () => audio.bite());
    e.on('catch', () => {
      audio.catchFish();
      this.camera.addShake(0.25);
    });
    e.on('chirp', () => audio.chirp());
    e.on('boing', () => audio.boing());
    e.on('yawn', () => audio.yawn());
    e.on('peck', () => audio.peck());
    e.on('sprint', () => audio.sprint());
    e.on('gasp', () => audio.gasp());
    e.on('chew', () => audio.chew());
    e.on('ruffle', () => audio.ruffle());
    e.on('bump', () => audio.thud(1));
    // 一阵大风吹过：鹈鹕偶尔抖一下毛
    e.on('gust', () => p.ruffle(0.55));
    e.on('startle', () => {});
  }

  // ---------------------------------------------------------------------------
  // 生命周期
  // ---------------------------------------------------------------------------

  start() {
    this.input.attach();
    this.resize(window.innerWidth, window.innerHeight);
    this.running = true;
    this.lastT = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.input.detach();
    this.audio.dispose();
    this.events.clear();
  }

  resize(w, h) {
    if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return;
    this.renderer.resize(w, h);
    this.camera.setViewport(w, h);
  }

  loop = (t) => {
    if (!this.running) return;
    const rawDt = (t - this.lastT) / 1000;
    this.lastT = t;
    const dt = clamp(rawDt, 0, 0.05);
    try {
      this.update(dt);
      this.renderer.render(this);
    } catch (err) {
      console.error('[scene]', err);
    }
    this.renderer.trackFrame(rawDt);
    this.rafId = requestAnimationFrame(this.loop);
  };

  // ---------------------------------------------------------------------------
  // 更新
  // ---------------------------------------------------------------------------

  update(dt) {
    // 接鱼时的慢动作
    const catching = this.pelican.behaviors.currentName === 'catchFish' && this.flyingFish.length > 0;
    const targetScale = catching ? 0.45 : 1;
    this.timeScale += (targetScale - this.timeScale) * (1 - Math.exp(-9 * dt));
    dt *= this.timeScale;
    this.time += dt;

    this.bumpHit = false;
    this.puddleHit = false;
    this.world.update(dt, this);
    this.buildEnv(dt);
    this.pelican.think(dt, this.env);

    const pose = this.pelican.pose;
    this.bike.update(
      dt,
      {
        speedTarget: pose.get('speedTarget'),
        cadenceTarget: pose.get('cadenceTarget'),
        effort: pose.get('pedalEffort'),
        coasting: pose.get('coasting') > 0.5,
      },
      this.env,
    );
    this.buildEnv(dt);
    this.pelican.update(dt, this.env);
    this.updateFish(dt);
    this.camera.update(dt, this);
    this.audio.update(dt, this);
    this.hooks.onFrame?.(this);
  }

  /** 把自行车上的关键点换算到鹈鹕坐标系，组装成 env */
  buildEnv(dt) {
    const e = this.env;
    const bike = this.bike;
    const hip = ANATOMY.hipOnBike;
    const toLocal = (x, y, out) => out.set(x - hip.x, y - hip.y);
    e.time = this.time;
    e.dt = dt;
    e.speed = bike.speed;
    e.accel = bike.accel;
    e.crankAngle = bike.crankAngle;
    toLocal(bike.drivetrain.pedalNear.x, bike.drivetrain.pedalNear.y, e.pedalNear);
    toLocal(bike.drivetrain.pedalFar.x, bike.drivetrain.pedalFar.y, e.pedalFar);
    toLocal(G.gripNear.x, G.gripNear.y, e.gripNear);
    toLocal(G.gripFar.x, G.gripFar.y, e.gripFar);
    toLocal(G.bell.x, G.bell.y, e.bellPos);
    e.apparentWind.set(-bike.speed * 0.85 + this.world.weather.windX, this.world.weather.windY);
    const tod = this.world.tod;
    e.night = tod.night;
    e.dawn = tod.dawn;
    e.dusk = tod.dusk;
    e.basketFish = bike.basket.count;
    e.bumpHit = this.bumpHit;
    e.puddleHit = this.puddleHit;
    e.gullsNearby = this.world.gulls.nearby;
    e.coasting = this.pelican.pose.get('coasting') > 0.5;
    e.pedalEffort = this.pelican.pose.get('pedalEffort');
    // 指针 → 鹈鹕局部
    const ptr = this.input.pointer;
    if (ptr.inside) {
      const l = this.worldToPelican(ptr.x, ptr.y, this._tmp);
      e.pointerLocal = l;
    } else {
      e.pointerLocal = null;
    }
  }

  /** 世界坐标 → 鹈鹕局部坐标（忽略俯仰，它很小） */
  worldToPelican(wx, wy, out = new Vec2()) {
    const pose = this.bike.pose;
    const hip = ANATOMY.hipOnBike;
    const dx = wx - pose.x;
    const dy = wy - pose.y;
    const c = Math.cos(-pose.pitch);
    const s = Math.sin(-pose.pitch);
    return out.set(dx * c - dy * s - hip.x, dx * s + dy * c - hip.y);
  }

  updateFish(dt) {
    for (let i = this.flyingFish.length - 1; i >= 0; i--) {
      const fish = this.flyingFish[i];
      if (fish.state === 'tossed') {
        fish.updateTossed(dt);
        if (fish.pos.y > 0.3) {
          // 掉到地上了
          const parts = this.world.particles;
          for (let k = 0; k < 6; k++) {
            parts.spawn('dust', this.bike.x + fish.pos.x + this.pelican.hip.x, 0.02, {
              vx: (Math.random() - 0.5) * 1.5,
              vy: -0.3 - Math.random() * 0.5,
              size: 0.03,
              life: 0.5,
            });
          }
          this.audio.bite();
          this.flyingFish.splice(i, 1);
        }
      } else {
        this.flyingFish.splice(i, 1);
      }
    }
  }

  renderFlyingFish(ctx) {
    for (const fish of this.flyingFish) {
      fish.render(ctx, fish.pos.x, fish.pos.y, fish.angle, 1, this.time);
    }
  }

  /** 地面阴影 */
  renderActorShadow(ctx) {
    const tod = this.world.tod;
    const elev = tod.sunElev;
    const night = tod.night;
    const spread = 1 + (1 - clamp(elev, 0, 1)) * 0.9;
    const shift = tod.dusk > tod.dawn ? -0.3 : 0.3;
    const a = (0.22 * tod.daylight + 0.1 * night) * (1 - clamp(tod.golden * 0.4, 0, 0.4));
    const y = 0.272;
    ctx.save();
    ellipse(ctx, 0.07 + shift * (spread - 1), y, 0.78 * spread, 0.045, 0);
    ctx.fillStyle = css('#000000', a);
    ctx.fill();
    ellipse(ctx, 0.07, y, 0.5, 0.035, 0);
    ctx.fillStyle = css('#000000', a * 0.6);
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 交互
  // ---------------------------------------------------------------------------

  handlePointerDown(ptr) {
    const local = this.worldToPelican(ptr.x, ptr.y, this._tmp);
    const part = this.pelican.hitTest(local.x, local.y) ?? this.hitBike(local.x, local.y);
    this.pelican.interact(part);
    if (!part) {
      // 点到空白：也当作一个轻微的互动，鹈鹕瞥一眼
      this.pelican.behaviors.trigger('glance');
    }
  }

  hitBike(x, y) {
    const bx = G.bell.x - ANATOMY.hipOnBike.x;
    const by = G.bell.y - ANATOMY.hipOnBike.y;
    if (Math.hypot(x - bx, y - by) < 0.07) return 'bell';
    const B = G.basket;
    const hx = ANATOMY.hipOnBike.x;
    const hy = ANATOMY.hipOnBike.y;
    if (x > B.x - B.w / 2 - hx && x < B.x + B.w / 2 - hx && y > B.top - hy - 0.05 && y < B.top + B.h - hy) {
      return 'basket';
    }
    // 尾巴区域
    const tail = this.pelican.body.attach.tailRoot;
    if (Math.hypot(x - tail.x + 0.1, y - tail.y - 0.05) < 0.12) return 'tail';
    return null;
  }

  handleKey(key) {
    switch (key) {
      case ' ':
      case 'b':
        this.pelican.behaviors.trigger('ringBell', { byUser: true });
        break;
      case 's':
        this.pelican.behaviors.trigger('startle', { part: 'body' });
        break;
      case 'f':
        this.world.gulls.startDrop(this);
        break;
      case 'n':
        this.pelican.behaviors.trigger('snack', { byUser: true });
        break;
      default:
        break;
    }
  }
}

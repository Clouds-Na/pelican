/**
 * World.js —— 世界总装
 *
 * 把天空、云、海、沙滩、地形、道具、路面特征、粒子、海鸥装在一起，
 * 按正确的先后顺序画出来。每个视差层各自应用相机变换（见 layer()）。
 *
 * 背景层（renderBackground）：天空 → 云 → 海
 * 地面层（renderGround）：    灯塔/码头 → 沙滩 → 栏杆/人行道/路 → 远侧道具 → 路灯上的海鸥 → 路面特征
 * 前景层（renderForeground）：飞着的海鸥 → 粒子 → 近侧灌木花丛
 * 叠加层（renderOverlay）：   暗角
 */

import { TimeOfDay } from './TimeOfDay.js';
import { Weather } from './Weather.js';
import { Sky } from './Sky.js';
import { Clouds } from './Clouds.js';
import { Sea } from './Sea.js';
import { Terrain } from './Terrain.js';
import { Props } from './Props.js';
import { RoadFeatures } from './RoadFeatures.js';
import { Particles } from './Particles.js';
import { Seagulls } from './Seagulls.js';
import { css } from '../core/color.js';
import { rand } from '../core/math.js';
import { LAYOUT } from './layout.js';

export class World {
  constructor(events, camera) {
    this.events = events;
    this.camera = camera;
    this.tod = new TimeOfDay(9.4, 300);
    this.weather = new Weather();
    this.sky = new Sky(events);
    this.clouds = new Clouds(events);
    this.sea = new Sea(events);
    this.terrain = new Terrain(events);
    this.props = new Props(events);
    this.features = new RoadFeatures(events);
    this.particles = new Particles();
    this.gulls = new Seagulls(events);
    this.time = 0;
    this.dustTimer = 0;
    this.fireflyTimer = 0;
    this.ambientTimer = 0;
    this.gustTimer = 0;
    this.events.on('bell', () => this.features.bellRung());
  }

  update(dt, scene) {
    this.time += dt;
    this.tod.update(dt);
    this.weather.update(dt, scene);
    this.sky.update(dt, scene);
    this.clouds.update(dt, scene);
    this.sea.update(dt, scene);
    this.props.update(dt, scene);
    this.features.update(dt, scene);
    this.gulls.update(dt, scene);
    this.particles.update(dt, scene);

    scene.bike.lampOn = this.tod.lampsOn > 0.4;

    // 后轮的尘土：加速或急刹时
    const bike = scene.bike;
    this.dustTimer -= dt;
    if (this.dustTimer <= 0 && (bike.accel > 0.9 || bike.accel < -1.5) && bike.speed > 1) {
      this.dustTimer = 0.05;
      this.particles.dustPuff(bike.x - 0.46, 0.0, bike.speed);
    }
    // 大风：每 7 秒最多触发一次
    this.gustTimer -= dt;
    if (this.gustTimer <= 0 && Math.abs(this.weather.windX) > 4.2) {
      this.gustTimer = 7;
      this.events.emit('gust', { wind: this.weather.windX });
    }
    // 夜里的萤火虫
    if (this.tod.night > 0.5) {
      this.fireflyTimer -= dt;
      if (this.fireflyTimer <= 0) {
        this.fireflyTimer = rand(0.3, 0.9);
        this.particles.firefly(bike.x + rand(-4, 5), rand(-0.2, 0.8));
      }
    }
    // 偶尔从前景吹过一片叶子 / 花瓣，或者从鹈鹕身上飘下一根羽毛
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = rand(1.5, 4);
      const r = Math.random();
      if (r < 0.5) {
        this.particles.spawn('leaf', bike.x + rand(-3, 6), rand(-2.5, -1), {
          vx: rand(-1.5, -0.5),
          vy: rand(0.2, 0.8),
          size: rand(0.02, 0.035),
          life: rand(3, 5),
          color: ['#c96f2a', '#d9a03a', '#a85a22', '#8a9a3a'][Math.floor(Math.random() * 4)],
          spin: rand(-3, 3),
        });
      } else if (r < 0.75) {
        this.particles.spawn('petal', bike.x + rand(-3, 6), rand(-2, -1), {
          vx: rand(-1, 0),
          vy: rand(0.2, 0.6),
          size: rand(0.015, 0.025),
          life: rand(3, 5),
          color: ['#f0566e', '#f6c445', '#ffffff', '#c86bd9'][Math.floor(Math.random() * 4)],
          spin: rand(-3, 3),
        });
      } else if (r < 0.85 && this.weather.windX > 2.5) {
        this.particles.spawn('feather', bike.x - 0.3, -1.6, {
          vx: rand(-1, 0),
          vy: rand(0, 0.3),
          size: 0.04,
          life: 5,
          spin: rand(-2, 2),
        });
      }
    }
  }

  /** 在指定视差层里绘制 */
  layer(ctx, scene, factor, fn) {
    ctx.save();
    this.camera.apply(ctx, factor);
    fn();
    ctx.restore();
  }

  renderBackground(ctx, view, scene) {
    this.sky.render(ctx, view, scene);
    this.clouds.render(ctx, view, scene);
    this.sea.render(ctx, view, scene);
  }

  renderGround(ctx, view, scene) {
    this.props.renderFar(ctx, view, scene);
    this.props.renderBeach(ctx, view, scene);
    this.layer(ctx, scene, 1, () => this.terrain.render(ctx, view, scene));
    this.props.renderSidewalk(ctx, view, scene);
    this.gulls.renderPerched(ctx, view, scene);
    this.layer(ctx, scene, 1, () => this.features.render(ctx, view, scene));
  }

  renderForeground(ctx, view, scene) {
    this.gulls.renderFlying(ctx, view, scene);
    this.layer(ctx, scene, 1, () => this.particles.render(ctx, scene));
    this.props.renderNear(ctx, view, scene);
  }

  renderOverlay(ctx, view, scene) {
    const { w, h } = view;
    // 暗角
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(10,14,30,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 夜里再压一层淡淡的蓝
    const night = this.tod.night;
    if (night > 0.02) {
      ctx.fillStyle = css('#0a1430', 0.12 * night);
      ctx.fillRect(0, 0, w, h);
    }
  }

  get horizonY() {
    return LAYOUT.horizonY;
  }
}

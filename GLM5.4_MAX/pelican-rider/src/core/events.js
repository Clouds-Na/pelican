/**
 * events.js —— 一个极小的事件总线
 *
 * 世界（前方有水坑）、鹈鹕（受惊）、音频（叮铃）之间通过事件解耦。
 */

export class Emitter {
  constructor() {
    this.handlers = new Map();
  }

  on(name, fn) {
    if (!this.handlers.has(name)) this.handlers.set(name, new Set());
    this.handlers.get(name).add(fn);
    return () => this.off(name, fn);
  }

  once(name, fn) {
    const off = this.on(name, (payload) => {
      off();
      fn(payload);
    });
    return off;
  }

  off(name, fn) {
    this.handlers.get(name)?.delete(fn);
  }

  emit(name, payload) {
    const set = this.handlers.get(name);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[event:${name}]`, err);
      }
    }
  }

  clear() {
    this.handlers.clear();
  }
}

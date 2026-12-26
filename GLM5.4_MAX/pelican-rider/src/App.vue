<script setup>
/**
 * App.vue —— 整个应用只有这一个组件
 *
 * 它只做三件事：
 *   1. 提供一块铺满视口的画布，并把尺寸变化交给 Scene
 *   2. 在第一次点击 / 按键时解锁音频（浏览器的要求）
 *   3. 显示标题和一条会自动消失的提示
 *
 * 没有任何设置面板、没有任何滑块 —— 所有「控制」都在鹈鹕自己的行为大脑里。
 */
import { ref, shallowRef, onMounted, onBeforeUnmount } from 'vue';
import { Scene } from './scene/Scene.js';

const canvasRef = ref(null);
const scene = shallowRef(null);
const ready = ref(false);
const interacted = ref(false);
const hintVisible = ref(false);
const errored = ref(false);
const errorMessage = ref('');

let resizeObserver = null;
let hintTimer = 0;

onMounted(() => {
  try {
    const s = new Scene(canvasRef.value, {
      onInteract: () => {
        interacted.value = true;
        s.audio.unlock();
      },
      onFrame: () => {
        if (!ready.value) {
          ready.value = true;
          hintTimer = window.setTimeout(() => {
            hintVisible.value = true;
            window.setTimeout(() => (hintVisible.value = false), 7000);
          }, 1200);
        }
      },
    });
    scene.value = s;
    // 仅用于开发 / 调试：?debug 时把场景挂到 window 上方便排查
    if (import.meta.env.DEV || window.location.search.includes('debug')) window.__scene = s;
    s.start();

    resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      s.resize(rect.width, rect.height);
    });
    resizeObserver.observe(canvasRef.value.parentElement);
  } catch (err) {
    errored.value = true;
    errorMessage.value = String((err && err.stack) || err);
    console.error(err);
  }
});

onBeforeUnmount(() => {
  window.clearTimeout(hintTimer);
  if (import.meta.env.DEV && window.__scene === scene.value) delete window.__scene;
  if (resizeObserver) resizeObserver.disconnect();
  if (scene.value) scene.value.stop();
  scene.value = null;
});
</script>

<template>
  <div class="stage">
    <canvas ref="canvasRef" class="stage__canvas" aria-label="一只鹈鹕骑着自行车沿海岸公路前行" />
    <transition name="fade">
      <header v-if="ready" class="title" :class="{ 'title--quiet': interacted }">
        <h1 class="title__main">鹈鹕骑行</h1>
        <p class="title__sub">Pelican Rider</p>
      </header>
    </transition>
    <transition name="fade">
      <p v-if="ready && !interacted && hintVisible" class="hint">点点鹈鹕试试 · 第一次点击会打开声音</p>
    </transition>
    <pre v-if="errored" class="error">{{ errorMessage }}</pre>
  </div>
</template>

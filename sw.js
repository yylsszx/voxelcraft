/**
 * VoxelCraft - Service Worker
 * 预缓存全部静态资源 -> 离线可玩（游戏逻辑 100% 本地，零延迟）
 * 版本号更新缓存失效
 */

const VERSION = 'vc-1.0.0';
const CORE_CACHE = 'core-' + VERSION;

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './vendor/three.module.min.js',
  './vendor/postprocessing/EffectComposer.js',
  './vendor/postprocessing/RenderPass.js',
  './vendor/postprocessing/ShaderPass.js',
  './vendor/postprocessing/UnrealBloomPass.js',
  './vendor/postprocessing/Pass.js',
  './vendor/postprocessing/MaskPass.js',
  './vendor/postprocessing/OutputPass.js',
  './vendor/shaders/CopyShader.js',
  './vendor/shaders/LuminosityHighPassShader.js',
  './vendor/shaders/OutputShader.js',
  './css/style.css',
  './src/main.js',
  './src/util.js',
  './src/core/blocks.js',
  './src/core/noise.js',
  './src/core/worldgen.js',
  './src/core/world.js',
  './src/core/light.js',
  './src/core/mesher.js',
  './src/core/raycast.js',
  './src/core/physics.js',
  './src/render/atlas.js',
  './src/render/renderer.js',
  './src/render/chunkview.js',
  './src/render/sky.js',
  './src/render/particles.js',
  './src/render/avatar.js',
  './src/player/controls.js',
  './src/game/game.js',
  './src/game/interact.js',
  './src/ui/i18n.js',
  './src/ui/hud.js',
  './src/ui/menus.js',
  './src/audio/sfx.js',
  './src/net/sync.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CORE_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CORE_CACHE).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // API 不缓存
  if (url.pathname.startsWith('/api/')) return;
  if (e.request.method !== 'GET') return;
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((res) => {
        // 运行时缓存同源静态资源
        if (res.ok) {
          const clone = res.clone();
          caches.open(CORE_CACHE).then((c) => c.put(e.request, clone));
        }
        return res;
      }).catch(() => {
        if (e.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
      });
    })
  );
});

/**
 * VoxelCraft - 入口
 * 注册 Service Worker、启动游戏、暴露调试接口
 */

import { Game } from './game/game.js';
import { setLang } from './ui/i18n.js';

const params = new URLSearchParams(location.search);
const AUTOTEST = params.has('autotest');

function boot() {
  const canvas = document.getElementById('game-canvas');
  const game = new Game(canvas);

  // 自动测试钩子
  if (AUTOTEST) {
    const waitReady = setInterval(() => {
      if (game.state === 'menu') {
        clearInterval(waitReady);
        game.startNewWorld('AUTOTEST', 4242);
        const waitPlaying = setInterval(() => {
          if (game.state === 'playing') {
            clearInterval(waitPlaying);
            game._autotest = { frames: 0 };
            document.title = 'VC_AUTOTEST_RUN';
          }
        }, 200);
      }
    }, 200);
  }

  // 首次交互解锁音频
  const unlock = () => {
    game.audio.init();
    game.audio.resume();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  // 恢复语言（Game 构造中可能被 settings 覆盖）
  setLang(game.settings.lang);

  window.__vc = game; // 调试 / 自动化
  window.addEventListener('error', (e) => {
    console.error('[vc-error]', e.message, e.filename, e.lineno);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

// Service Worker（https / localhost 下生效；dev/autotest 模式跳过并清理）
if ('serviceWorker' in navigator && !params.has('dev') && !AUTOTEST) {
  const isLocal = location.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(location.hostname);
  if (location.protocol === 'https:' || isLocal) {
    addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
} else if ('serviceWorker' in navigator && (params.has('dev') || AUTOTEST)) {
  navigator.serviceWorker.getRegistrations().then((rs) =>
    rs.forEach((r) => r.unregister())
  ).catch(() => {});
  if (window.caches) {
    caches.keys().then((keys) =>
      keys.forEach((k) => caches.delete(k))
    ).catch(() => {});
  }
}

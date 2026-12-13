/**
 * VoxelCraft - 输入控制
 * 桌面：指针锁定视角、WASD、双击空格飞行、Ctrl/双击W 疾跑、滚轮快捷栏、
 *       左键破坏（可长按连发）、右键放置（可长按）、中键拾取
 * 触屏：左半摇杆、右侧拖动视角、单击放置 / 长按破坏、双击跳跃键切换飞行
 */

import { clamp } from '../util.js';

export class Controls {
  constructor(canvas, settings, cb) {
    this.canvas = canvas;
    this.settings = settings;   // {sens, invertY, autojumpTouch}
    this.cb = cb;               // 事件回调集合
    this.touchMode = matchMedia('(pointer: coarse)').matches
      || 'ontouchstart' in window;

    // 供物理/交互读取
    this.state = {
      fwd: 0, strafe: 0,
      jump: false, sneak: false, sprint: false,
      flyUp: false, flyDown: false,
      attack: false, place: false, // 长按状态
      lookDX: 0, lookDY: 0,       // 累计视角增量
      lockRequest: false,
    };

    this.keys = new Set();
    this._lastSpace = 0;
    this._lastW = 0;
    this._locked = false;
    this._joy = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    this._look = { id: -1, lx: 0, ly: 0, moved: 0, t0: 0, holdTimer: null, holding: false };
    this._lastJumpTap = 0;

    this._bind();
  }

  /* ================== 桌面 ================== */

  _bind() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('pointerlockchange', this._onLockChange);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('wheel', this._onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('resize', () => this.cb.onResize && this.cb.onResize());

    if (this.touchMode) this._bindTouch();
  }

  requestLock() {
    if (!this.touchMode && !this._locked) {
      this.state.lockRequest = true;
      try {
        const p = this.canvas.requestPointerLock?.();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        /* 浏览器要求用户手势，忽略：下次点击会重试 */
      }
    }
  }

  get locked() { return this._locked; }

  _onLockChange = () => {
    this._locked = document.pointerLockElement === this.canvas;
    if (!this._locked && this.state.lockRequest === false) {
      this.cb.onPause && this.cb.onPause();
    }
    this.state.lockRequest = false;
  };

  _onKeyDown = (e) => {
    if (e.repeat) return;
    const code = e.code;
    // 菜单快捷键（不受锁定影响）
    if (code === 'Escape') { this.cb.onEscape && this.cb.onEscape(); return; }
    if (this.cb.onKey && this.cb.onKey(code, e) === true) {
      e.preventDefault();
      return;
    }
    if (!this.cb.isGameActive || !this.cb.isGameActive()) return;

    this.keys.add(code);
    const t = performance.now();

    if (code === 'Space') {
      if (t - this._lastSpace < 280) {
        this.cb.onToggleFly && this.cb.onToggleFly();
        this._lastSpace = 0;
      } else this._lastSpace = t;
    }
    if (code === 'KeyW') {
      if (t - this._lastW < 260) this.state.sprint = true;
      this._lastW = t;
    }
    if (code === 'ControlLeft' || code === 'ControlRight') this.state.sprint = true;
    if (code.startsWith('Digit')) {
      const n = +code.slice(5);
      if (n >= 1 && n <= 9) this.cb.onHotbar && this.cb.onHotbar(n - 1);
    }
    this._syncFromKeys();
    e.preventDefault();
  };

  _onKeyUp = (e) => {
    this.keys.delete(e.code);
    if (e.code === 'KeyW') this.state.sprint = false;
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') this.state.sprint = false;
    this._syncFromKeys();
  };

  _onBlur = () => {
    this.keys.clear();
    this.state.attack = false;
    this.state.place = false;
    this._syncFromKeys();
  };

  _syncFromKeys() {
    const k = this.keys;
    this.state.fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0)
      - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    this.state.strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0)
      - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    this.state.jump = k.has('Space');
    this.state.sneak = k.has('ShiftLeft') || k.has('ShiftRight');
  }

  _onMouseDown = (e) => {
    if (!this.cb.isGameActive || !this.cb.isGameActive()) return;
    if (!this._locked && !this.touchMode) {
      this.requestLock();
      return;
    }
    if (e.button === 0) this.state.attack = true;
    if (e.button === 2) this.state.place = true;
    if (e.button === 1) {
      this.cb.onPick && this.cb.onPick();
      e.preventDefault();
    }
  };

  _onMouseUp = (e) => {
    if (e.button === 0) this.state.attack = false;
    if (e.button === 2) this.state.place = false;
  };

  _onMouseMove = (e) => {
    if (!this._locked) return;
    const s = (this.settings.sens || 1) * 0.0023;
    this.state.lookDX += e.movementX * s;
    this.state.lookDY += (this.settings.invertY ? -e.movementY : e.movementY) * s;
  };

  _onWheel = (e) => {
    if (!this.cb.isGameActive || !this.cb.isGameActive()) return;
    e.preventDefault();
    this.cb.onWheel && this.cb.onWheel(Math.sign(e.deltaY));
  };

  /* ================== 触屏 ================== */

  _bindTouch() {
    const joyEl = document.getElementById('joystick');
    const knobEl = document.getElementById('joystick-knob');
    const lookEl = document.getElementById('touch-look');
    if (!joyEl || !lookEl) return;

    const JR = 52; // 摇杆半径

    lookEl.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (this._look.id !== -1) continue;
        this._look.id = t.identifier;
        this._look.lx = t.clientX;
        this._look.ly = t.clientY;
        this._look.moved = 0;
        this._look.t0 = performance.now();
        this._look.holding = false;
        // 长按破坏
        this._look.holdTimer = setTimeout(() => {
          this._look.holding = true;
          this.state.attack = true;
        }, 240);
      }
      e.preventDefault();
    }, { passive: false });

    lookEl.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this._look.id) continue;
        const dx = t.clientX - this._look.lx;
        const dy = t.clientY - this._look.ly;
        this._look.moved += Math.abs(dx) + Math.abs(dy);
        this._look.lx = t.clientX;
        this._look.ly = t.clientY;
        if (this._look.moved > 14 && this._look.holdTimer) {
          clearTimeout(this._look.holdTimer);
          this._look.holdTimer = null;
        }
        const s = (this.settings.sens || 1) * 0.0042;
        this.state.lookDX += dx * s;
        this.state.lookDY += (this.settings.invertY ? -dy : dy) * s;
      }
      e.preventDefault();
    }, { passive: false });

    const lookEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this._look.id) continue;
        if (this._look.holdTimer) { clearTimeout(this._look.holdTimer); this._look.holdTimer = null; }
        this.state.attack = false;
        const quick = performance.now() - this._look.t0 < 220 && this._look.moved < 16;
        if (quick && !this._look.holding) this.state.place = true;
        // place 在 game 中消费一次后置 false
        this._look.id = -1;
        this._look.holding = false;
      }
      e.preventDefault();
    };
    lookEl.addEventListener('touchend', lookEnd, { passive: false });
    lookEl.addEventListener('touchcancel', lookEnd, { passive: false });

    /* 摇杆 */
    joyEl.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      this._joy.active = true;
      this._joy.id = t.identifier;
      const r = joyEl.getBoundingClientRect();
      this._joy.ox = r.left + r.width / 2;
      this._joy.oy = r.top + r.height / 2;
      this._joyMove(t, knobEl, JR);
      e.preventDefault();
    }, { passive: false });

    joyEl.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this._joy.id) continue;
        this._joyMove(t, knobEl, JR);
      }
      e.preventDefault();
    }, { passive: false });

    const joyEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== this._joy.id) continue;
        this._joy.active = false;
        this._joy.id = -1;
        this.state.fwd = 0; this.state.strafe = 0;
        knobEl.style.transform = 'translate(-50%,-50%)';
      }
    };
    joyEl.addEventListener('touchend', joyEnd);
    joyEl.addEventListener('touchcancel', joyEnd);

    /* 按钮 */
    this._bindBtn('btn-jump', {
      down: () => {
        this.state.jump = true;
        const t = performance.now();
        if (t - this._lastJumpTap < 300) this.cb.onToggleFly && this.cb.onToggleFly();
        this._lastJumpTap = t;
      },
      up: () => { this.state.jump = false; },
    });
    this._bindBtn('btn-sneak', {
      down: () => {
        this.state.sneak = !this.state.sneak;
        document.getElementById('btn-sneak').classList.toggle('active', this.state.sneak);
      },
    });
    this._bindBtn('btn-up', { down: () => (this.state.flyUp = true), up: () => (this.state.flyUp = false) });
    this._bindBtn('btn-down', { down: () => (this.state.flyDown = true), up: () => (this.state.flyDown = false) });
    this._bindBtn('btn-pick', { down: () => this.cb.onPick && this.cb.onPick() });
    this._bindBtn('btn-inventory', { down: () => this.cb.onInventory && this.cb.onInventory() });
    this._bindBtn('btn-pause', { down: () => this.cb.onPause && this.cb.onPause() });
    this._bindBtn('btn-fly', { down: () => this.cb.onToggleFly && this.cb.onToggleFly() });
  }

  _joyMove(t, knobEl, R) {
    let dx = t.clientX - this._joy.ox;
    let dy = t.clientY - this._joy.oy;
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    // 死区
    const nx = dx / R, ny = dy / R;
    const mag = Math.hypot(nx, ny);
    if (mag < 0.16) { this.state.fwd = 0; this.state.strafe = 0; return; }
    // 前推（屏幕上）= 前进
    this.state.fwd = clamp(-ny * 1.35, -1, 1);
    this.state.strafe = clamp(nx * 1.35, -1, 1);
    if (this._joy.maxMag === undefined) this._joy.maxMag = 0;
    this._joy.maxMag = Math.max(this._joy.maxMag, mag);
    if (this._joy.maxMag > 0.92) this.state.sprint = true;
    else if (this._joy.maxMag < 0.5) this.state.sprint = false;
  }

  _bindBtn(id, { down, up }) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('touchstart', (e) => { e.preventDefault(); down && down(); }, { passive: false });
    el.addEventListener('touchend', (e) => { e.preventDefault(); up && up(); }, { passive: false });
    el.addEventListener('touchcancel', () => up && up());
  }

  /* 飞行状态切换时显示上/下按钮 */
  setFlyUI(flying) {
    document.body.classList.toggle('flying', flying);
  }

  setTouchMode(on) {
    this.touchMode = on;
    document.body.classList.toggle('touch-mode', on);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('pointerlockchange', this._onLockChange);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('wheel', this._onWheel);
  }
}

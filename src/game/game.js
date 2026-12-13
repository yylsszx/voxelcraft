/**
 * VoxelCraft - 游戏主控
 * 状态机（菜单/加载/游玩）、固定步长物理、相机（第一/第三人称+摆动）、
 * 昼夜与天气机、自动存档、云同步、设置应用、自动测试钩子
 */

import * as THREE from 'three';
import { Renderer, QUALITY_PRESETS } from '../render/renderer.js';
import { Atlas } from '../render/atlas.js';
import { ChunkView } from '../render/chunkview.js';
import { Sky } from '../render/sky.js';
import { Particles } from '../render/particles.js';
import { Avatar } from '../render/avatar.js';
import { Controls } from '../player/controls.js';
import { PlayerPhysics } from '../core/physics.js';
import { World } from '../core/world.js';
import { LightEngine } from '../core/light.js';
import { B, BLOCKS, isLiquid } from '../core/blocks.js';
import { Interact } from './interact.js';
import { HUD } from '../ui/hud.js';
import { Menus } from '../ui/menus.js';
import { AudioSys } from '../audio/sfx.js';
import { t, setLang } from '../ui/i18n.js';
import {
  loadJSON, saveJSON, storage, compressToB64, decompressFromB64, uid, clamp, lerp,
} from '../util.js';
import { uploadWorld } from '../net/sync.js';
import { raycast, hasCover } from '../core/raycast.js';

const PANORAMA_SEED = 20261213;
const AUTOSAVE_SEC = 45;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.atlas = new Atlas();
    this.renderer.buildMaterials(this.atlas.texture);
    this.scene = this.renderer.scene;
    this.camera = this.renderer.camera;

    this.sky = new Sky(this.scene, this.renderer);
    this.particles = new Particles(this.scene);
    this.avatar = new Avatar(this.scene);
    this.audio = new AudioSys();
    this.player = new PlayerPhysics();

    this.settings = loadJSON('vc:settings', {
      lang: (navigator.language || 'zh').startsWith('zh') ? 'zh' : 'en',
      quality: 'auto', renderDist: 0, fov: 75, sens: 1.0, invertY: false,
      shadows: null, clouds: null, particles: 'normal', bobbing: true,
      volMaster: 0.8, volSfx: 0.9, volMusic: 0.5,
    });
    setLang(this.settings.lang);

    this.state = 'boot';
    this.worldId = null;
    this.worldName = '';
    this.currentWorldCode = null;
    this.world = null;
    this.lightEngine = null;
    this.chunkview = null;
    this.interact = null;
    this._saving = false;
    this._autosaveT = 0;
    this._weatherT = 20;
    this._coverCheck = 0;
    this._fpsAcc = 0; this._fpsN = 0; this._fps = 0;
    this._lastT = performance.now();
    this._elapsed = 0;
    this._frame = 0;
    this._accum = 0;
    this.viewMode = 0; // 0 第一人称 1 第三人称后 2 前
    this._bobPhase = 0;
    this._menuAngle = 0;
    this._underwater = 0;
    this.settingsReturn = 'menu-main';

    // HUD / 菜单 / 输入
    this.hud = new HUD(this);
    this.menus = new Menus(this);
    this.controls = new Controls(canvas, this.settings, this._ctrlCallbacks());
    this.controls.setTouchMode(this.controls.touchMode);
    if (this.controls.touchMode) this.settings.autoJump = true;

    window.addEventListener('pagehide', () => this.saveWorld(false));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.saveWorld(false);
    });

    this.applySettings();
    this.startPanorama();
    this.menus.show('menu-main');
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  /* ================= 输入回调 ================= */

  _ctrlCallbacks() {
    return {
      isGameActive: () => this.state === 'playing' && !this.menus.isOpen(),
      onPause: () => this.openPause(),
      onEscape: () => {
        if (this.state !== 'playing') return;
        if (this.menus.current === 'inventory') { this.closeMenus(); return; }
        if (this.menus.isOpen()) { this.closeMenus(); return; }
        this.openPause();
      },
      onInventory: () => {
        if (this.state !== 'playing') return;
        if (this.menus.current === 'inventory') this.closeMenus();
        else { this.audio.playUI(); this.menus.show('inventory'); }
      },
      onKey: (code) => {
        if (this.state !== 'playing') return false;
        if (this.menus.isOpen() && this.menus.current !== 'inventory') return false;
        switch (code) {
          case 'F1':
            this.hud.setHudVisible(!document.getElementById('hud').classList.contains('hidden'));
            return true;
          case 'F2':
            this.screenshot();
            return true;
          case 'F3':
            this.hud.setDebugEnabled(!document.getElementById('debug').classList.contains('on'));
            return true;
          case 'F5':
            this.viewMode = (this.viewMode + 1) % 3;
            return true;
          case 'KeyE':
            if (!this.menus.isOpen()) { this.audio.playUI(); this.menus.show('inventory'); }
            else if (this.menus.current === 'inventory') this.closeMenus();
            return true;
          default:
            return false;
        }
      },
      onToggleFly: () => this.toggleFly(),
      onHotbar: (i) => { this.hud.select(i); this.audio.playUI(); },
      onWheel: (d) => this.hud.wheel(d),
      onPick: () => this.interact && this.interact.pickBlock(),
      onResize: () => this.renderer.resize(),
    };
  }

  toggleFly() {
    this.player.flying = !this.player.flying;
    if (this.player.flying) this.player.vy = Math.max(this.player.vy, 0);
    this.controls.setFlyUI(this.player.flying);
    this.audio.playSwish();
    this.hud.toast(this.player.flying ? t('hud.flyOn') : t('hud.flyOff'), 1200);
  }

  openPause() {
    if (this.state !== 'playing') return;
    this.saveWorld(false);
    this.menus.show('screen-pause');
    this.audio.playUI();
  }

  closePause() {
    this.menus.hide();
    this.controls.requestLock();
  }

  closeMenus() {
    this.menus.hide();
    this.controls.requestLock();
  }

  onMenuState() { /* 由 menus 调用，无需额外处理 */ }

  isEN() { return this.settings.lang === 'en'; }

  /* ================= 设置 ================= */

  detectQuality() {
    if (this.settings.quality !== 'auto') return this.settings.quality;
    const mem = navigator.deviceMemory || 8;
    if (this.controls.touchMode) return mem <= 4 ? 'medium' : 'medium';
    return mem <= 4 ? 'medium' : 'high';
  }

  applySettings(live = false) {
    const s = this.settings;
    const preset = QUALITY_PRESETS[this.detectQuality()] || QUALITY_PRESETS.high;

    this.renderer.setPixelRatioCap(preset.pixelRatio);
    this.renderer.renderer.shadowMap.enabled =
      s.shadows === null ? preset.shadows : !!s.shadows;
    if (this.sky.sun.shadow.mapSize.x !== preset.shadowRes && s.shadows === null) {
      this.sky.sun.shadow.mapSize.set(preset.shadowRes, preset.shadowRes);
      if (this.sky.sun.shadow.map) {
        this.sky.sun.shadow.map.dispose();
        this.sky.sun.shadow.map = null;
      }
    } else if (s.shadows === true && this.sky.sun.shadow.mapSize.x < 2048) {
      this.sky.sun.shadow.mapSize.set(2048, 2048);
      if (this.sky.sun.shadow.map) { this.sky.sun.shadow.map.dispose(); this.sky.sun.shadow.map = null; }
    } else if (s.shadows === false && this.sky.sun.shadow.map) {
      this.sky.sun.shadow.map.dispose();
      this.sky.sun.shadow.map = null;
    }

    this.sky.clouds.visible = s.clouds === null ? preset.clouds : !!s.clouds;
    this.particles.scale = s.particles === 'low' ? 0.4 : s.particles === 'high' ? 1.5 : 1.0;
    this.renderer.setBloom(s.quality === 'high' || s.quality === 'ultra' || preset.bloom);

    this.renderer.setFov(s.fov);
    if (this.chunkview) {
      this.chunkview.renderDist = s.renderDist > 0 ? s.renderDist : preset.renderDist;
    }
    this._renderDist = s.renderDist > 0 ? s.renderDist : preset.renderDist;

    this.audio.setVolumes({
      master: s.volMaster, sfx: s.volSfx, music: s.volMusic,
    });
    this.controls.settings = this.settings;
    saveJSON('vc:settings', s);
  }

  /* ================= 世界生命周期 ================= */

  startPanorama() {
    this.state = 'menu';
    this.worldId = null;
    this.world = new World(PANORAMA_SEED);
    this.lightEngine = new LightEngine(this.world);
    this._teardownChunkView();
    this.chunkview = new ChunkView(this.scene, this.world, this.lightEngine, this.atlas, this.renderer);
    this.chunkview.renderDist = 3;
    const [sx, , sz] = this.world.gen.findSpawn();
    this._panoCenter = [sx, this.world.gen.height(Math.floor(sx), Math.floor(sz)), sz];
    this.sky.onLightning = null;
  }

  enterMenuPanorama() {
    if (this.state !== 'menu') this.startPanorama();
  }

  _teardownChunkView() {
    if (this.chunkview) { this.chunkview.dispose(); this.chunkview = null; }
  }

  _setupWorld(seed, name, saveData) {
    this.world = new World(seed);
    this.lightEngine = new LightEngine(this.world);
    if (saveData) this.world.applySave(saveData);
    this._teardownChunkView();
    this.chunkview = new ChunkView(this.scene, this.world, this.lightEngine, this.atlas, this.renderer);
    this.chunkview.renderDist = this._renderDist || 6;
    this.worldName = name;
    this.player = new PlayerPhysics();
    if (saveData && saveData.player) this.player.deserialize(saveData.player);
    else {
      const [sx, sy, sz] = this.world.gen.findSpawn();
      this.player.x = sx; this.player.y = sy + 0.1; this.player.z = sz;
    }
    this.interact = new Interact(this);
    this.interact.refreshWorld(this.world);
    this.state = 'loading';
    this.menus.show('loading');
    this._autosaveT = 0;
  }

  startNewWorld(name, seed) {
    this.saveWorld(false);
    this.worldId = uid();
    this.currentWorldCode = null;
    this._setupWorld(seed, name, null);
    this._updateWorldIndex();
  }

  loadWorldById(id) {
    const meta = this.listWorlds().find((w) => w.id === id);
    const raw = storage.get('vc:world:' + id);
    if (!raw || !meta) return;
    decompressFromB64(raw).then((data) => {
      this.worldId = id;
      this.currentWorldCode = meta.code || null;
      this._setupWorld(data.seed >>> 0, meta.name, data);
    }).catch((e) => {
      console.error('[save] 读取失败', e);
    });
  }

  importWorld(data, code) {
    // 云端数据校验（防损坏/恶意结构）
    if (!data || typeof data.seed !== 'number' || data.v !== 1 || typeof data.edits !== 'object') {
      throw new Error('invalid');
    }
    const id = uid();
    const meta = {
      id, name: (data.name || 'Cloud World').slice(0, 24), seed: data.seed >>> 0,
      created: Date.now(), updated: Date.now(), edits: data.editCount || 0, code,
    };
    return compressToB64(data).then((b64) => {
      storage.set('vc:world:' + id, b64);
      const list = this.listWorlds();
      list.push(meta);
      saveJSON('vc:worlds', list);
      return id;
    });
  }

  buildSaveData() {
    const data = this.world.serialize(this.player);
    data.name = this.worldName || t('world.name.ph');
    return data;
  }

  saveWorld(manual) {
    if (!this.worldId || this.state === 'menu' || this.state === 'boot' || this.state === 'loading') return;
    if (this._saving) return;
    this._saving = true;
    const data = this.buildSaveData();
    compressToB64(data).then((b64) => {
      const r = storage.set('vc:world:' + this.worldId, b64);
      this._updateWorldIndex(data.editCount);
      if (r === 'quota' && manual) this.hud.toast(t('sync.err.size'));
      else if (manual) {
        this.hud.toast(t('hud.saved'), 1500);
        this.audio.playUI('success');
      }
    }).catch(() => {}).finally(() => { this._saving = false; });
  }

  _updateWorldIndex(editCount) {
    const list = this.listWorlds();
    let meta = list.find((w) => w.id === this.worldId);
    if (!meta) {
      meta = { id: this.worldId, name: this.worldName, seed: this.world.seed, created: Date.now() };
      list.push(meta);
    }
    meta.name = this.worldName || meta.name;
    meta.updated = Date.now();
    if (editCount !== undefined) meta.edits = editCount;
    if (this.currentWorldCode) meta.code = this.currentWorldCode;
    saveJSON('vc:worlds', list);
  }

  listWorlds() { return loadJSON('vc:worlds', []); }

  deleteWorld(id) {
    storage.remove('vc:world:' + id);
    saveJSON('vc:worlds', this.listWorlds().filter((w) => w.id !== id));
  }

  async uploadCurrentWorld() {
    const data = this.buildSaveData();
    const code = await uploadWorld(data, this.currentWorldCode);
    this.currentWorldCode = code;
    this._updateWorldIndex(data.editCount);
    return code;
  }

  quitToMenu() {
    this.saveWorld(false);
    this.particles.setWeather('none');
    this.audio.setRain(false);
    this.state = 'menu';
    this.startPanorama();
    this.menus.show('menu-main');
  }

  /* ================= 截图 ================= */

  screenshot() {
    this.renderer.render(0.016);
    this.canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'voxelcraft-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      this.hud.toast(t('hud.screenshot'), 1500);
    }, 'image/png');
  }

  /* ================= 天气 / 环境 ================= */

  _weatherTick(dt) {
    this._weatherT -= dt;
    if (this._weatherT <= 0) {
      const raining = this.world.weather === 'rain';
      this.world.weather = raining ? 'clear' : (Math.random() < 0.4 ? 'rain' : 'clear');
      this._weatherT = 30 + Math.random() * 60;
      if (this.world.weather === 'rain') {
        if (Math.random() < 0.5) this.sky.startStorm();
        this.sky.onLightning = () => this.audio.playThunder();
      }
    }

    // 降水形态按生物群系
    const p = this.player;
    const bx = Math.floor(p.x), bz = Math.floor(p.z);
    const biome = this.world.biomeName(bx, bz);
    if (this.world.weather === 'rain') {
      const mode = biome === 3 ? 'snow' : biome === 2 ? 'none' : 'rain';
      this.particles.setWeather(mode);
      // 室内 / 室外雨声
      this._coverCheck -= dt;
      if (this._coverCheck <= 0) {
        this._coverCheck = 0.6;
        const covered = this.world.highestAt(bx, bz) > Math.floor(p.y + 1.5);
        this.audio.setRain(mode === 'rain' && !covered, covered ? 0.3 : 1);
      }
    } else {
      this.particles.setWeather('none');
      this.audio.setRain(false);
    }
  }

  /* ================= 主循环 ================= */

  _loop(now) {
    requestAnimationFrame(this._loop);
    let dt = (now - this._lastT) / 1000;
    this._lastT = now;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) return;
    this._elapsed += dt;
    this._frame++;
    this._fpsAcc += dt; this._fpsN++;
    if (this._fpsAcc >= 0.5) {
      this._fps = Math.round(this._fpsN / this._fpsAcc);
      this._fpsAcc = 0; this._fpsN = 0;
    }

    const st = this.state;
    const active = st === 'playing' && !this.menus.isOpen();

    /* ---- 菜单全景 ---- */
    if (st === 'menu') {
      this._menuAngle += dt * 0.05;
      const [cx, cy0, cz] = this._panoCenter;
      const a = this._menuAngle;
      const cam = this.camera;
      const r = 22;
      cam.position.set(cx + Math.cos(a) * r, cy0 + 11, cz + Math.sin(a) * r);
      cam.lookAt(cx, cy0 + 2, cz);
      this.chunkview.update(cx, cz, 6);
      this.sky.update(dt, {
        dayT: 0.30, weather: 'clear',
        playerPos: cam.position, renderDist: 4, elapsed: this._elapsed,
      });
      this.avatar.group.visible = false;
      this.renderer.resize();
      this.renderer.render(dt);
      return;
    }

    /* ---- 加载 ---- */
    if (st === 'loading') {
      const p = this.player;
      this.chunkview.update(p.x, p.z, 40, true);
      const done = this.chunkview.loadingTotal - this.chunkview.pendingInit.size;
      const total = Math.max(1, this.chunkview.loadingTotal);
      this.menus.setLoadingProgress(clamp(done / total, 0.02, 0.99));
      // 相机提前就位（第一人称）
      this.camera.position.set(p.x, p.eyeY, p.z);
      this._updateCamera(0);
      this.sky.update(dt, {
        dayT: this.world.timeOfDay, weather: this.world.weather,
        playerPos: this.camera.position, renderDist: this._renderDist, elapsed: this._elapsed,
      });
      this.renderer.render(dt);
      if (this.chunkview.pendingInit.size === 0) {
        this.state = 'playing';
        this.menus.hide();
        if (!this.controls.touchMode) this.hud.toast(t('hud.click'), 3200);
        this.audio.init();
        this.audio.startMusic();
        this.controls.setFlyUI(this.player.flying);
      }
      return;
    }

    /* ---- 游玩 ---- */
    if (st === 'playing') {
      const p = this.player;
      const c = this.controls;

      // 视角
      p.yaw -= c.state.lookDX;
      p.pitch = clamp(p.pitch - c.state.lookDY, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
      c.state.lookDX = 0; c.state.lookDY = 0;

      // 物理固定步长
      if (active) {
        const inp = c.state;
        p.sneaking = inp.sneak && !p.flying;
        p.sprinting = inp.sprint && inp.fwd > 0 && !p.sneaking;
        this._accum = Math.min(this._accum + dt, 0.1);
        const STEP = 1 / 120;
        let wasInWater = p.inWater;
        while (this._accum >= STEP) {
          p.step(this.world, inp, STEP);
          this._accum -= STEP;
        }
        // 落水声
        if (!wasInWater && p.inWater) this.audio.playSplash();
        // 脚步声
        if (p.stepDist > 2.1) {
          p.stepDist = 0;
          const under = this.world.getBlock(
            Math.floor(p.x), Math.floor(p.y - 0.4), Math.floor(p.z));
          this.audio.playStep(BLOCKS[under]?.sound || 'grass');
        }
        // 触屏自动跳（贴墙自动上台阶）
        if (this.settings.autoJump && p.onGround && !p.flying &&
            (inp.fwd !== 0 || inp.strafe !== 0) && this._autoJumpCheck()) {
          p.vy = 8.4;
        }
      }

      // 世界时间
      if (active) {
        this.world.timeOfDay =
          (this.world.timeOfDay + dt / this.world.dayLength) % 1;
        this._weatherTick(dt);
      }

      // 区块调度 & 交互
      this.chunkview.update(p.x, p.z, active ? 7 : 3);
      if (active) this.interact.update(dt);
      else { this.interact.box.visible = false; this.interact.faceGlow.visible = false; }

      // 水下
      this._underwater = lerp(this._underwater, p.headInWater ? 1 : 0, 1 - Math.exp(-10 * dt));
      this.hud.setWaterTint(this._underwater > 0.5);

      // 音乐情绪
      const e = Math.sin(this.world.timeOfDay * Math.PI * 2);
      this.audio.setMusicMood(e < -0.05);

      // 自动存档
      if (active) {
        this._autosaveT += dt;
        if (this._autosaveT > AUTOSAVE_SEC) {
          this._autosaveT = 0;
          this.saveWorld(false);
        }
      }

      // 渲染元素
      this.sky.update(dt, {
        dayT: this.world.timeOfDay, weather: this.world.weather,
        playerPos: p, renderDist: this._renderDist,
        underwater: this._underwater, elapsed: this._elapsed,
      });
      this.particles.update(dt, this.camera.position, this.world);
      this.avatar.update(p, dt, this.viewMode > 0);
      this._updateCamera(dt);

      // HUD
      if (this._frame % 15 === 0) {
        this.hud.updateDebug({
          fps: this._fps,
          triangles: this.renderer.renderer.info.render.triangles,
          calls: this.renderer.renderer.info.render.calls,
          chunks: this.chunkview.meshes.size,
        });
      }

      // 自动测试
      if (this._autotest) this._autotestTick(dt);

      this.renderer.render(dt);
    }
  }

  _autoJumpCheck() {
    const p = this.player;
    // 前方脚部是否有 1 格高的台阶
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    const fx = -sy * (p.vx > 0 ? 1 : 0) + cy * (p.strafeDir || 0);
    const dirX = p.vx, dirZ = p.vz;
    const len = Math.hypot(dirX, dirZ) || 1;
    const dx = dirX / len, dz = dirZ / len;
    if (Math.hypot(p.vx, p.vz) < 0.5) return false;
    const ax = Math.floor(p.x + dx * 0.75), az = Math.floor(p.z + dz * 0.75);
    const fy = Math.floor(p.y + 0.05);
    const low = this.world.getBlock(ax, fy, az);
    const high = this.world.getBlock(ax, fy + 1, az);
    const head = this.world.getBlock(ax, fy + 2, az);
    const isSolidId = (id) => id > 0 && BLOCKS[id] && BLOCKS[id].solid;
    return isSolidId(low) && !isSolidId(high) && !isSolidId(head);
  }

  _updateCamera(dt) {
    const p = this.player;
    const cam = this.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);

    // 摆动
    const speed = Math.hypot(p.vx, p.vz);
    let bobY = 0, roll = 0;
    if (this.settings.bobbing && p.onGround && !p.flying && speed > 0.5) {
      this._bobPhase += speed * dt * 1.9;
      const k = clamp(speed / 4.3, 0, 1.2);
      bobY = Math.sin(this._bobPhase * 2) * 0.05 * k;
      roll = Math.sin(this._bobPhase) * 0.007 * k;
    }

    if (this.viewMode === 0) {
      cam.position.set(p.x, p.eyeY + bobY, p.z);
      cam.rotation.order = 'YXZ';
      cam.rotation.set(p.pitch, p.yaw, roll);
    } else {
      const eye = new THREE.Vector3(p.x, p.eyeY, p.z);
      const back = this.viewMode === 1 ? dir.clone().negate() : dir.clone();
      const dist = 4.3;
      const hit = raycast(this.world, eye.x, eye.y, eye.z, back.x, back.y, back.z, dist + 0.3);
      const d = hit ? Math.max(0.4, hit.dist - 0.35) : dist;
      cam.position.set(
        eye.x + back.x * d,
        eye.y + back.y * d + 0.15,
        eye.z + back.z * d
      );
      if (this.viewMode === 2) cam.lookAt(eye);
      else {
        cam.rotation.order = 'YXZ';
        cam.rotation.set(p.pitch, p.yaw, 0);
      }
    }

    // FOV 动态
    const target = this.settings.fov
      + (p.sprinting && !p.inWater ? 8 : 0)
      + (p.flying ? 4 : 0);
    if (Math.abs(cam.fov - target) > 0.1) {
      cam.fov = lerp(cam.fov, target, 1 - Math.exp(-9 * (dt || 0.016)));
      cam.updateProjectionMatrix();
    }
  }

  /* ================= 自动测试（?autotest） ================= */

  _autotestTick() {
    if (!this._autotest) return;
    const f = this._autotest;
    f.frames++;
    const st = this.controls.state;
    if (f.frames < 90) st.fwd = 1;               // 前进
    else if (f.frames === 90) { st.fwd = 0; this.toggleFly(); }
    else if (f.frames > 90 && f.frames < 150) st.jump = true; // 飞行上升
    else if (f.frames === 150) { st.jump = false; this.toggleFly(); }
    else if (f.frames === 165) {
      // 传送落地保证确定性
      const p = this.player;
      const h = this.world.gen.height(Math.floor(p.x), Math.floor(p.z));
      p.y = h + 1.05; p.vy = 0; p.pitch = -0.7;
    }
    else if (f.frames === 170) this.interact.target && this.interact.breakBlock(this.interact.target);
    else if (f.frames === 200) this.interact.placeBlock();
    else if (f.frames === 230) this.viewMode = 1;
    if (f.frames >= 320) {
      const stats = {
        ok: true,
        frames: f.frames,
        chunks: this.chunkview.meshes.size,
        pending: this.chunkview.pendingCount,
        calls: this.renderer.renderer.info.render.calls,
        tris: this.renderer.renderer.info.render.triangles,
        fps: this._fps,
        playerY: +this.player.y.toFixed(1),
        edits: this.world.edits.size,
        edited: this.world.edits.size > 0,
      };
      stats.ok = stats.ok && stats.edited;
      console.log('[VC_AUTOTEST] ' + JSON.stringify(stats));
      document.title = stats.ok ? 'VC_AUTOTEST_OK' : 'VC_AUTOTEST_FAIL';
      window.__vcStats = stats;
      this._autotest = null;
    }
  }
}

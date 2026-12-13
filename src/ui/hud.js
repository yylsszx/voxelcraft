/**
 * VoxelCraft - HUD
 * 快捷栏（等距方块图标）/ 准星 / 调试面板 / 提示气泡 / 水下色调
 */

import { t } from './i18n.js';
import { BLOCKS, B } from '../core/blocks.js';

const DEFAULT_HOTBAR = [
  B.grass, B.dirt, B.stone, B.planks, B.log,
  B.glass, B.brick, B.glowstone, B.torch,
];

export class HUD {
  constructor(game) {
    this.game = game;
    this.slot = 0;
    this.hotbar = [...DEFAULT_HOTBAR];
    this._nameTimer = null;
    this._els = {
      hotbar: document.getElementById('hotbar'),
      crosshair: document.getElementById('crosshair'),
      debug: document.getElementById('debug'),
      toastBox: document.getElementById('toasts'),
      blockName: document.getElementById('block-name'),
      waterTint: document.getElementById('water-tint'),
      coords: document.getElementById('coords'),
      hud: document.getElementById('hud'),
    };
    this._buildHotbar();
  }

  _buildHotbar() {
    const el = this._els.hotbar;
    el.innerHTML = '';
    this.slots = [];
    for (let i = 0; i < 9; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.slot = i;
      const img = document.createElement('img');
      img.draggable = false;
      img.alt = '';
      slot.appendChild(img);
      const num = document.createElement('span');
      num.className = 'slot-num';
      num.textContent = i + 1;
      slot.appendChild(num);
      slot.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.select(i);
      });
      el.appendChild(slot);
      this.slots.push({ el: slot, img });
    }
    this.refreshHotbar();
  }

  refreshHotbar() {
    for (let i = 0; i < 9; i++) {
      const id = this.hotbar[i];
      const { img } = this.slots[i];
      if (id && BLOCKS[id]) {
        img.src = this.game.atlas.icon(id, 64);
        img.style.visibility = 'visible';
      } else {
        img.style.visibility = 'hidden';
      }
      this.slots[i].el.classList.toggle('selected', i === this.slot);
    }
  }

  select(i) {
    this.slot = ((i % 9) + 9) % 9;
    this.refreshHotbar();
    this.flashName(this.hotbar[this.slot]);
  }

  wheel(dir) {
    this.select(this.slot + dir);
    this.game.audio.playUI();
  }

  selectedBlock() { return this.hotbar[this.slot] || 0; }

  /** 拾取：已有该方块则选中，否则放入当前格 */
  pickIntoHotbar(id) {
    const i = this.hotbar.indexOf(id);
    if (i >= 0) this.slot = i;
    else this.hotbar[this.slot] = id;
    this.refreshHotbar();
    this.flashName(id);
  }

  setSlot(i, id) {
    this.hotbar[i] = id;
    this.refreshHotbar();
  }

  flashName(id) {
    const def = id && BLOCKS[id];
    const nameEl = this._els.blockName;
    nameEl.textContent = def ? (this.game.isEN() ? def.nameEn : def.name) : '';
    nameEl.classList.add('show');
    clearTimeout(this._nameTimer);
    this._nameTimer = setTimeout(() => nameEl.classList.remove('show'), 1400);
  }

  toast(msg, ms = 2600) {
    const box = this._els.toastBox;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => el.remove(), 350);
    }, ms);
  }

  setWaterTint(on) {
    this._els.waterTint.classList.toggle('on', !!on);
  }

  setHudVisible(on) {
    this._els.hud.classList.toggle('hidden', !on);
  }

  setDebugEnabled(on) {
    this._els.debug.classList.toggle('on', !!on);
  }

  updateDebug(info) {
    if (!this._els.debug.classList.contains('on')) return;
    const p = this.game.player;
    const biomeKeys = ['plains', 'forest', 'desert', 'snowy', 'mountain', 'ocean'];
    const b = biomeKeys[this.game.world.biomeName(Math.floor(p.x), Math.floor(p.z))] || 'plains';
    const hh = Math.floor(((this.game.world.timeOfDay + 0.75) % 1) * 24);
    const mm = Math.floor((((this.game.world.timeOfDay + 0.75) % 1) * 24 - hh) * 60);
    this._els.debug.innerHTML =
      `<div>${t('debug.fps')}: <b>${info.fps}</b> &nbsp; ${t('debug.faces')}: <b>${(info.triangles / 2 / 1000).toFixed(1)}k</b> &nbsp; ${t('debug.chunk')}: <b>${info.chunks}</b> / DC <b>${info.calls}</b></div>` +
      `<div>${t('debug.pos')}: <b>${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}</b> &nbsp; ${t('debug.time')}: <b>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</b></div>` +
      `<div>${t('debug.biome')}: <b>${t('biome.' + b)}</b> &nbsp; ${t('debug.seed')}: <b>${this.game.world.seed}</b></div>`;
  }
}

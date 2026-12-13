/**
 * VoxelCraft - 菜单系统
 * 主菜单 / 新世界 / 存档列表 / 同步码 / 设置 / 暂停 / 方块库 / 加载页 / 关于
 */

import { t, setLang, tipsList } from './i18n.js';
import { BLOCKS, INVENTORY_GROUPS } from '../core/blocks.js';
import { loadJSON, saveJSON, fmtDate, storage } from '../util.js';
import { uploadWorld, downloadWorld, validCode } from '../net/sync.js';

export class Menus {
  constructor(game) {
    this.game = game;
    this.el = {};
    for (const id of [
      'menu-main', 'screen-new', 'screen-worlds', 'screen-download', 'screen-about',
      'screen-pause', 'screen-settings', 'screen-sync', 'inventory', 'loading',
    ]) {
      this.el[id] = document.getElementById(id);
    }
    this.overlay = document.getElementById('overlay');
    this.current = null;
    this._bind();
    this.refreshI18n();
  }

  /* ---------- 屏幕管理 ---------- */

  show(name) {
    this.overlay.classList.remove('hidden');
    for (const k of Object.keys(this.el)) this.el[k].classList.add('hidden');
    if (name && this.el[name]) this.el[name].classList.remove('hidden');
    this.current = name || null;
    this.game.onMenuState(!!name);
    document.body.classList.toggle('in-menu', !!name);
    if (name === 'screen-worlds') this.buildWorldList();
    if (name === 'screen-settings') this.syncSettingsUI();
    if (name === 'inventory') this.buildInventory();
    if (name === 'loading') this.newTip();
    if (name === 'screen-sync') this.buildSync();
    if (name === 'menu-main') this.game.enterMenuPanorama();
  }

  hide() {
    this.overlay.classList.add('hidden');
    for (const k of Object.keys(this.el)) this.el[k].classList.add('hidden');
    this.current = null;
    this.game.onMenuState(false);
    document.body.classList.remove('in-menu');
  }

  isOpen() { return this.current !== null; }

  /* ---------- i18n ---------- */

  refreshI18n() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      el.placeholder = t(el.dataset.i18nPh);
    });
  }

  /* ---------- 事件绑定 ---------- */

  _bind() {
    const g = this.game;
    const $ = (id) => document.getElementById(id);

    // 主菜单
    $('btn-new').onclick = () => { g.audio.playUI(); this.show('screen-new'); };
    $('btn-load').onclick = () => { g.audio.playUI(); this.show('screen-worlds'); };
    $('btn-download').onclick = () => { g.audio.playUI(); this.show('screen-download'); };
    $('btn-settings-main').onclick = () => {
      g.audio.playUI();
      g.settingsReturn = 'menu-main';
      this.show('screen-settings');
    };
    $('btn-about').onclick = () => { g.audio.playUI(); this.show('screen-about'); };

    // 新世界
    $('btn-create').onclick = () => {
      g.audio.playUI();
      const name = ($('inp-name').value || '').trim() || t('world.name.ph');
      const seedRaw = ($('inp-seed').value || '').trim();
      const seed = seedRaw === '' ? (Math.random() * 0xffffffff) >>> 0
        : (/^-?\d+$/.test(seedRaw) ? (parseInt(seedRaw, 10) >>> 0)
          : (() => { let h = 0; for (const c of seedRaw) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h >>> 0; })());
      g.startNewWorld(name, seed);
    };
    $('btn-new-back').onclick = () => { g.audio.playUI(); this.show('menu-main'); };

    // 存档列表
    $('btn-worlds-back').onclick = () => { g.audio.playUI(); this.show('menu-main'); };

    // 同步码下载
    $('btn-pull').onclick = async () => {
      const code = $('inp-code').value.trim().toUpperCase();
      if (!validCode(code)) { this.toast(t('sync.err.code')); return; }
      const btn = $('btn-pull');
      btn.disabled = true;
      btn.textContent = '…';
      try {
        const data = await downloadWorld(code);
        const id = await g.importWorld(data, code);
        g.audio.playUI('success');
        this.toast(t('sync.ok'));
        this.show('screen-worlds');
      } catch (e) {
        g.audio.playUI();
        this.toast(
          e.message === 'notfound' ? t('sync.err.notfound')
            : e.message === 'size' ? t('sync.err.size')
              : t('sync.err.offline')
        );
      } finally {
        btn.disabled = false;
        btn.textContent = t('sync.pull');
      }
    };
    $('btn-download-back').onclick = () => { g.audio.playUI(); this.show('menu-main'); };

    // 关于
    $('btn-about-back').onclick = () => { g.audio.playUI(); this.show('menu-main'); };

    // 暂停
    $('btn-resume').onclick = () => { g.audio.playUI(); g.closePause(); };
    $('btn-save').onclick = () => { g.saveWorld(true); g.audio.playUI(); };
    $('btn-cloud').onclick = () => { g.audio.playUI(); this.show('screen-sync'); };
    $('btn-settings-pause').onclick = () => {
      g.audio.playUI();
      g.settingsReturn = 'screen-pause';
      this.show('screen-settings');
    };
    $('btn-quit').onclick = () => { g.saveWorld(true); g.quitToMenu(); g.audio.playUI(); };
    for (const [id, tv] of [
      ['btn-time-dawn', 0.02], ['btn-time-noon', 0.25],
      ['btn-time-dusk', 0.52], ['btn-time-night', 0.78],
    ]) {
      $(id).onclick = () => {
        g.world.timeOfDay = tv;
        g.audio.playUI();
      };
    }

    // 设置
    $('btn-settings-back').onclick = () => {
      g.audio.playUI();
      g.applySettings(); // 确保应用
      this.show(g.settingsReturn || 'menu-main');
    };
    this._bindSettings();

    // 同步（暂停内）
    $('btn-upload').onclick = async () => {
      const btn = $('btn-upload');
      btn.disabled = true;
      btn.textContent = '…';
      try {
        const code = await g.uploadCurrentWorld();
        g.audio.playUI('success');
        this.toast(t('sync.uploaded'));
        this.buildSync();
      } catch (e) {
        g.audio.playUI();
        this.toast(
          e.message === 'size' ? t('sync.err.size') : t('sync.err.offline')
        );
      } finally {
        btn.disabled = false;
        btn.textContent = t('sync.upload');
      }
    };
    $('btn-copy-code').onclick = () => {
      const code = $('sync-code').textContent.trim();
      navigator.clipboard?.writeText(code).then(
        () => this.toast(t('sync.copied')),
        () => {}
      );
    };
    $('btn-sync-back').onclick = () => { g.audio.playUI(); this.show('screen-pause'); };

    // 加载页
    this.newTip();
  }

  /* ---------- 设置 ---------- */

  _bindSettings() {
    const g = this.game;
    const $ = (id) => document.getElementById(id);
    const bindRange = (id, key, fmt) => {
      const el = $(id);
      el.addEventListener('input', () => {
        g.settings[key] = +el.value;
        const label = $(id + '-val');
        if (label) label.textContent = fmt ? fmt(+el.value) : el.value;
        g.applySettings(true);
      });
    };
    const bindCheck = (id, key) => {
      $(id).addEventListener('change', (e) => {
        g.settings[key] = e.target.checked;
        g.applySettings(true);
      });
    };
    const bindSelect = (id, key) => {
      $(id).addEventListener('change', (e) => {
        g.settings[key] = e.target.value;
        g.applySettings(true);
      });
    };

    bindSelect('sel-quality', 'quality');
    bindRange('rng-dist', 'renderDist', (v) => (v === 0 ? t('set.quality.auto') : v));
    bindRange('rng-fov', 'fov');
    bindRange('rng-sens', 'sens', (v) => (+v).toFixed(1));
    bindCheck('chk-invert', 'invertY');
    bindCheck('chk-shadows', 'shadows');
    bindCheck('chk-clouds', 'clouds');
    bindSelect('sel-particles', 'particles');
    bindCheck('chk-bobbing', 'bobbing');
    bindRange('rng-master', 'volMaster');
    bindRange('rng-sfx', 'volSfx');
    bindRange('rng-music', 'volMusic');
    $('sel-lang').addEventListener('change', (e) => {
      g.settings.lang = e.target.value;
      setLang(e.target.value);
      this.refreshI18n();
      this.syncSettingsUI();
      g.applySettings(true);
      g.audio.playUI();
    });
  }

  syncSettingsUI() {
    const s = this.game.settings;
    const $ = (id) => document.getElementById(id);
    $('sel-quality').value = s.quality;
    $('rng-dist').value = s.renderDist;
    $('rng-dist-val').textContent = s.renderDist === 0 ? t('set.quality.auto') : s.renderDist;
    $('rng-fov').value = s.fov;
    $('rng-fov-val').textContent = s.fov;
    $('rng-sens').value = s.sens;
    $('rng-sens-val').textContent = (+s.sens).toFixed(1);
    $('chk-invert').checked = !!s.invertY;
    $('chk-shadows').checked = s.shadows !== false && s.shadows !== 0;
    $('chk-clouds').checked = s.clouds !== false;
    $('sel-particles').value = String(s.particles);
    $('chk-bobbing').checked = !!s.bobbing;
    $('rng-master').value = s.volMaster;
    $('rng-master-val').textContent = Math.round(s.volMaster * 100) + '%';
    $('rng-sfx').value = s.volSfx;
    $('rng-sfx-val').textContent = Math.round(s.volSfx * 100) + '%';
    $('rng-music').value = s.volMusic;
    $('rng-music-val').textContent = Math.round(s.volMusic * 100) + '%';
    $('sel-lang').value = s.lang || 'zh';
  }

  /* ---------- 存档列表 ---------- */

  buildWorldList() {
    const g = this.game;
    const listEl = document.getElementById('world-list');
    listEl.innerHTML = '';
    const worlds = g.listWorlds();
    if (!worlds.length) {
      const empty = document.createElement('div');
      empty.className = 'world-empty';
      empty.textContent = t('world.empty');
      listEl.appendChild(empty);
      return;
    }
    for (const w of [...worlds].sort((a, b) => b.updated - a.updated)) {
      const row = document.createElement('div');
      row.className = 'world-row';
      const info = document.createElement('div');
      info.className = 'world-info';
      info.innerHTML =
        `<div class="world-name">${escapeHtml(w.name)}</div>` +
        `<div class="world-meta">${t('world.savedAt')} ${fmtDate(w.updated)}`
        + (w.edits ? ` · ${w.edits}${t('world.edits')}` : '')
        + (w.code ? ` · <span class="tag">${t('world.cloud')} ${w.code}</span>` : '')
        + '</div>';
      const actions = document.createElement('div');
      actions.className = 'world-actions';
      const btnPlay = mkBtn(t('world.continue'), 'btn-primary');
      btnPlay.onclick = () => { g.audio.playUI(); g.loadWorldById(w.id); };
      const btnDel = mkBtn(t('world.delete'), 'btn-danger');
      btnDel.onclick = () => {
        if (!confirm(t('world.deleteConfirm'))) return;
        g.deleteWorld(w.id);
        this.buildWorldList();
      };
      actions.append(btnPlay, btnDel);
      row.append(info, actions);
      listEl.appendChild(row);
    }
  }

  /* ---------- 方块库 ---------- */

  buildInventory() {
    const g = this.game;
    const box = document.getElementById('inv-grid');
    const searchEl = document.getElementById('inv-search');
    box.innerHTML = '';
    const q = (searchEl.value || '').trim().toLowerCase();

    for (const group of INVENTORY_GROUPS) {
      const ids = group.ids.filter((id) => {
        if (!q) return true;
        const d = BLOCKS[id];
        return d.name.includes(q) || d.nameEn.toLowerCase().includes(q) || d.key.includes(q);
      });
      if (!ids.length) continue;
      const title = document.createElement('div');
      title.className = 'inv-group-title';
      title.textContent = t('inv.' + group.key);
      box.appendChild(title);
      const grid = document.createElement('div');
      grid.className = 'inv-cells';
      for (const id of ids) {
        const cell = document.createElement('button');
        cell.className = 'inv-cell';
        cell.title = g.isEN() ? BLOCKS[id].nameEn : BLOCKS[id].name;
        const img = document.createElement('img');
        img.src = g.atlas.icon(id, 64);
        img.draggable = false;
        cell.appendChild(img);
        cell.addEventListener('click', () => {
          g.hud.setSlot(g.hud.slot, id);
          g.hud.flashName(id);
          g.audio.playUI();
        });
        grid.appendChild(cell);
      }
      box.appendChild(grid);
    }

    // 搜索框只绑定一次
    if (!searchEl._bound) {
      searchEl._bound = true;
      searchEl.addEventListener('input', () => this.buildInventory());
    }
  }

  /* ---------- 同步面板 ---------- */

  buildSync() {
    const codeEl = document.getElementById('sync-code');
    const g = this.game;
    codeEl.textContent = g.currentWorldCode || '------';
  }

  /* ---------- 加载页 ---------- */

  newTip() {
    const tips = tipsList();
    const el = document.getElementById('load-tip-text');
    el.textContent = tips[(Math.random() * tips.length) | 0];
  }

  setLoadingProgress(p) {
    const bar = document.getElementById('load-bar');
    bar.style.width = Math.round(p * 100) + '%';
    const pct = document.getElementById('load-pct');
    if (pct) pct.textContent = Math.round(p * 100) + '%';
  }

  toast(msg, ms) { this.game.hud.toast(msg, ms); }
}

function mkBtn(text, cls) {
  const b = document.createElement('button');
  b.className = cls || '';
  b.textContent = text;
  return b;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

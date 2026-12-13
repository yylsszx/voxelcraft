/**
 * VoxelCraft - 世界数据管理
 * 区块存储、方块读写、修改记录（存档只存差异，体积小）、序列化
 */

import { Generator, BIOME } from './worldgen.js';
import { B, bidx, CHUNK_X, CHUNK_Z, WORLD_H, SEA, isOpaque } from './blocks.js';
import { ckey } from '../util.js';

export class Chunk {
  constructor(cx, cz, blocks) {
    this.cx = cx;
    this.cz = cz;
    this.blocks = blocks;                    // Uint8Array
    this.sky = new Uint8Array(blocks.length); // 天光 0-15
    this.blk = new Uint8Array(blocks.length); // 光源 0-15
    this.lit = false;        // 光照是否已初始化
    this.meshDirty = true;   // 网格需要重建
  }
}

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.gen = new Generator(this.seed);
    this.chunks = new Map();      // "cx,cz" -> Chunk
    this.edits = new Map();      // "cx,cz" -> Map(idx -> id)（玩家修改差异）
    this.timeOfDay = 0.28;       // 0-1，0.25 = 正午
    this.dayLength = 1200;       // 一昼夜秒数
    this.weather = 'clear';     // clear | rain
    this.weatherT = 0;
    this.dirtyLight = new Set(); // 光照待重算区块（由 LightEngine 维护）
  }

  key(cx, cz) { return ckey(cx, cz); }

  getChunk(cx, cz) { return this.chunks.get(ckey(cx, cz)); }

  /** 确保区块已生成（不含光照，光照由 LightEngine 负责） */
  ensureChunk(cx, cz) {
    const k = ckey(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = new Chunk(cx, cz, this.gen.genChunk(cx, cz));
      // 应用已有修改
      const e = this.edits.get(k);
      if (e) for (const [i, id] of e) c.blocks[i] = id;
      this.chunks.set(k, c);
      // 邻区块的边界面剔除需要重新计算
      for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nb = this.chunks.get(ckey(cx + dx, cz + dz));
        if (nb) nb.meshDirty = true;
      }
    }
    return c;
  }

  hasChunk(cx, cz) { return this.chunks.has(ckey(cx, cz)); }

  /** 世界坐标读取（未生成区块返回 -1 便于判断边界） */
  getBlock(x, y, z) {
    if (y < 0 || y >= WORLD_H) return y < 0 ? B.bedrock : 0;
    const cx = Math.floor(x / CHUNK_X), cz = Math.floor(z / CHUNK_Z);
    const c = this.chunks.get(ckey(cx, cz));
    if (!c) return -1;
    return c.blocks[bidx(x - cx * CHUNK_X, y, z - cz * CHUNK_Z)];
  }

  /** 快速判定：对网格生成用（未生成区块当作不透明处理） */
  getBlockForMesh(x, y, z) {
    if (y < 0) return B.bedrock;
    if (y >= WORLD_H) return 0;
    const cx = Math.floor(x / CHUNK_X), cz = Math.floor(z / CHUNK_Z);
    const c = this.chunks.get(ckey(cx, cz));
    if (!c) return -1;
    return c.blocks[bidx(x - cx * CHUNK_X, y, z - cz * CHUNK_Z)];
  }

  /**
   * 写方块（记录修改 + 标脏区块 + 邻界标脏）
   * 返回旧方块 id；未生成区块返回 -1
   */
  setBlock(x, y, z, id) {
    if (y < 0 || y >= WORLD_H) return -1;
    const cx = Math.floor(x / CHUNK_X), cz = Math.floor(z / CHUNK_Z);
    const k = ckey(cx, cz);
    const c = this.chunks.get(k);
    if (!c) return -1;
    const lx = x - cx * CHUNK_X, lz = z - cz * CHUNK_Z;
    const i = bidx(lx, y, lz);
    const old = c.blocks[i];
    if (old === id) return old;
    c.blocks[i] = id;

    // 记录修改差异
    let e = this.edits.get(k);
    if (!e) { e = new Map(); this.edits.set(k, e); }
    e.set(i, id);

    // 标脏：本区块 + 边界邻区块
    c.meshDirty = true;
    this.dirtyLight.add(k);
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === CHUNK_X - 1) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === CHUNK_Z - 1) this.markDirty(cx, cz + 1);
    return old;
  }

  markDirty(cx, cz) {
    const c = this.chunks.get(ckey(cx, cz));
    if (c) { c.meshDirty = true; this.dirtyLight.add(ckey(cx, cz)); }
  }

  /** 光照读取（世界坐标） */
  getLight(x, y, z, isSky = true) {
    if (y < 0) return 0;
    if (y >= WORLD_H) return isSky ? 15 : 0;
    const cx = Math.floor(x / CHUNK_X), cz = Math.floor(z / CHUNK_Z);
    const c = this.chunks.get(ckey(cx, cz));
    if (!c) return isSky ? 15 : 0;
    return (isSky ? c.sky : c.blk)[bidx(x - cx * CHUNK_X, y, z - cz * CHUNK_Z)];
  }

  setLight(x, y, z, v, isSky = true) {
    const cx = Math.floor(x / CHUNK_X), cz = Math.floor(z / CHUNK_Z);
    const c = this.chunks.get(ckey(cx, cz));
    if (!c) return false;
    const lx = x - cx * CHUNK_X, lz = z - cz * CHUNK_Z;
    const i = bidx(lx, y, lz);
    (isSky ? c.sky : c.blk)[i] = v;
    // 光照变化区块需要重网格
    c.meshDirty = true;
    this.dirtyLight.add(ckey(cx, cz));
    // 若在边界，邻区块网格也使用本格光照（平滑光照采样跨界）
    if (lx === 0) this.meshOnlyDirty(cx - 1, cz);
    else if (lx === CHUNK_X - 1) this.meshOnlyDirty(cx + 1, cz);
    if (lz === 0) this.meshOnlyDirty(cx, cz - 1);
    else if (lz === CHUNK_Z - 1) this.meshOnlyDirty(cx, cz + 1);
    return true;
  }

  meshOnlyDirty(cx, cz) {
    const c = this.chunks.get(ckey(cx, cz));
    if (c) c.meshDirty = true;
  }

  /** 某列地表最高非空 y（找出生点/降水检测用） */
  highestAt(x, z) {
    const cx = Math.floor(x / CHUNK_X), cz = Math.floor(z / CHUNK_Z);
    const c = this.chunks.get(ckey(cx, cz));
    if (!c) return -1;
    const lx = x - cx * CHUNK_X, lz = z - cz * CHUNK_Z;
    for (let y = WORLD_H - 1; y >= 0; y--) {
      const id = c.blocks[bidx(lx, y, lz)];
      if (id !== 0 && id !== B.water && !isOpaque(id) === false) return y;
      if (id !== 0 && id !== B.water) return y;
    }
    return 0;
  }

  biomeName(x, z) {
    const h = this.gen.height(x, z);
    return this.gen.biomeAt(x, z, h);
  }

  /* ---------------- 序列化 ---------------- */

  /** 存档数据（含玩家状态由 game.js 注入） */
  serialize(player) {
    const edits = {};
    let count = 0;
    for (const [k, m] of this.edits) {
      if (m.size === 0) continue;
      const arr = new Array(m.size * 2);
      let i = 0;
      for (const [idx, id] of m) { arr[i++] = idx; arr[i++] = id; }
      edits[k] = arr;
      count += m.size;
    }
    return {
      v: 1,
      seed: this.seed,
      time: this.timeOfDay,
      dayLen: this.dayLength,
      weather: this.weather,
      edits,
      editCount: count,
      player: player ? player.serialize() : null,
    };
  }

  /** 从存档恢复修改（不建区块，ensureChunk 时应用） */
  applySave(data) {
    this.seed = data.seed >>> 0;
    this.gen = new Generator(this.seed);
    this.timeOfDay = +data.time || 0.28;
    this.dayLength = +data.dayLen || 1200;
    this.weather = data.weather === 'rain' ? 'rain' : 'clear';
    this.edits.clear();
    this.chunks.clear();
    for (const k of Object.keys(data.edits || {})) {
      const arr = data.edits[k];
      const m = new Map();
      for (let i = 0; i < arr.length; i += 2) m.set(arr[i], arr[i + 1]);
      this.edits.set(k, m);
    }
  }
}

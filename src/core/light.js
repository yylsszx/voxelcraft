/**
 * VoxelCraft - 体素光照引擎
 * 天光（sky）+ 方块光源（block）两套 0-15 光照，BFS 传播 + 增量重算。
 * 特性：竖直天光不衰减（15 直射）、水体/树叶衰减、火把/萤石发光、
 *       放置/破坏方块时基于「移除-重传」算法局部重算。
 */

import { WORLD_H, LIGHT_FILTER, LIGHT_EMIT, OPAQUE } from './blocks.js';

const MAX_POPS = 400000; // BFS 安全上限

export class LightEngine {
  constructor(world) {
    this.world = world;
    this.q = [];   // 传播队列 [x,y,z]
    this.rq = [];  // 移除队列 [x,y,z,oldLevel]
  }

  /* ---------------- 工具 ---------------- */

  idAt(x, y, z) {
    const id = this.world.getBlock(x, y, z);
    return id === -1 ? 255 : id; // 未生成区块视作不透明墙
  }

  filterOf(id) { return LIGHT_FILTER[id] || 15; }
  isOpaque(id) { return id === 255 || OPAQUE[id] === 1; }

  /* ---------------- 区块初始化 ---------------- */

  initChunk(chunk) {
    const w = this.world;
    const { cx, cz } = chunk;
    const bx = cx * 16, bz = cz * 16;
    const { blocks, sky, blk } = chunk;

    // 1) 竖直天光扫描
    for (let lx = 0; lx < 16; lx++) {
      for (let lz = 0; lz < 16; lz++) {
        let l = 15;
        const col = (lx * 16 + lz) * WORLD_H;
        for (let y = WORLD_H - 1; y >= 0; y--) {
          const id = blocks[col + y];
          if (l > 0) {
            if (this.isOpaque(id)) l = 0;
            else {
              const f = this.filterOf(id);
              if (f > 1) l = Math.max(0, l - (f - 1));
            }
          }
          sky[col + y] = l;
        }
      }
    }

    // 2) 邻区块边界光引入（跨区块传播）+ 自身需横向扩散的格子
    this.q.length = 0;
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      if (!w.hasChunk(cx + dx, cz + dz)) continue;
      for (let i = 0; i < 16; i++) {
        for (let y = 0; y < WORLD_H; y++) {
          // 邻区块与本区块接壤的边缘格
          const nx = dx === -1 ? bx - 1 : dx === 1 ? bx + 16 : bx + i;
          const nz = dz === -1 ? bz - 1 : dz === 1 ? bz + 16 : bz + i;
          const s = w.getLight(nx, y, nz, true);
          const b = w.getLight(nx, y, nz, false);
          if (s > 1) this.q.push(nx, y, nz);
          if (b > 1) this.q.push(nx, y, nz); // 用同一队列跑两次（sky/blk 分开跑）
        }
      }
    }
    // 天光横向扩散种子（明暗交界处）
    for (let lx = 0; lx < 16; lx++)
      for (let lz = 0; lz < 16; lz++)
        for (let y = 0; y < WORLD_H; y++)
          if (sky[(lx * 16 + lz) * WORLD_H + y] > 1) this.q.push(bx + lx, y, bz + lz);

    this.propagate(true);
    if (this.q.length) this.propagate(false);

    // 3) 光源
    this.q.length = 0;
    for (let i = 0; i < blocks.length; i++) {
      const id = blocks[i];
      if (id && LIGHT_EMIT[id]) {
        blk[i] = LIGHT_EMIT[id];
        const y = i % WORLD_H;
        const rest = (i - y) / WORLD_H;
        this.q.push(bx + (rest >> 4), y, bz + (rest & 15));
      }
    }
    // 邻界光源引入
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      if (!w.hasChunk(cx + dx, cz + dz)) continue;
      for (let i = 0; i < 16; i++)
        for (let y = 0; y < WORLD_H; y++) {
          const nx = dx === -1 ? bx - 1 : dx === 1 ? bx + 16 : bx + i;
          const nz = dz === -1 ? bz - 1 : dz === 1 ? bz + 16 : bz + i;
          if (w.getLight(nx, y, nz, false) > 1) this.q.push(nx, y, nz);
        }
    }
    this.propagate(false);

    chunk.lit = true;

    // 边界邻区块的光照采样可能变化 -> 重网格
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
      w.meshOnlyDirty(cx + dx, cz + dz);
  }

  /* ---------------- BFS 传播 ---------------- */

  propagate(isSky) {
    const w = this.world;
    const q = this.q;
    let pops = 0;
    while (q.length) {
      if (++pops > MAX_POPS) { console.warn('[light] BFS 上限'); break; }
      const z = q.pop(), y = q.pop(), x = q.pop();
      const L = w.getLight(x, y, z, isSky);
      if (L <= 1) continue;

      // 6 方向
      for (let d = 0; d < 6; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        const nz = z + (d === 4 ? 1 : d === 5 ? -1 : 0);
        if (ny < 0 || ny >= WORLD_H) continue;
        const nid = this.idAt(nx, ny, nz);
        if (this.isOpaque(nid)) continue;
        const f = this.filterOf(nid);
        // 天光竖直下射：满级光穿透不额外衰减
        const cost = isSky && d === 3 && L === 15 ? Math.max(0, f - 1) : Math.max(1, f);
        const nl = L - cost;
        if (nl > w.getLight(nx, ny, nz, isSky)) {
          if (w.setLight(nx, ny, nz, nl, isSky)) q.push(nx, ny, nz);
        }
      }
    }
  }

  /* ---------------- 移除 + 重传（方块修改时） ---------------- */

  removeAndRepropagate(x, y, z, isSky) {
    const w = this.world;
    const rq = this.rq;
    this.q.length = 0;
    const old = w.getLight(x, y, z, isSky);
    if (old > 0) {
      w.setLight(x, y, z, 0, isSky);
      rq.push(x, y, z, old);
    }
    let pops = 0;
    while (rq.length) {
      if (++pops > MAX_POPS) { console.warn('[light] 移除 BFS 上限'); break; }
      const ol = rq.pop(), oz = rq.pop(), oy = rq.pop(), ox = rq.pop();
      for (let d = 0; d < 6; d++) {
        const nx = ox + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const ny = oy + (d === 2 ? 1 : d === 3 ? -1 : 0);
        const nz = oz + (d === 4 ? 1 : d === 5 ? -1 : 0);
        if (ny < 0 || ny >= WORLD_H) continue;
        const nl = w.getLight(nx, ny, nz, isSky);
        if (nl === 0) continue;
        // 更弱的光一定来自当前源 -> 移除；
        // 天光竖直满级链也来自上方 -> 移除
        const fromHere = nl < ol || (isSky && d === 3 && nl === 15 && ol === 15);
        if (fromHere) {
          w.setLight(nx, ny, nz, 0, isSky);
          rq.push(nx, ny, nz, nl);
        } else {
          // 独立光源 -> 作为重传种子
          this.q.push(nx, ny, nz);
        }
      }
    }
    this.propagate(isSky);
  }

  /** 方块修改后调用 */
  updateBlock(x, y, z, oldId, newId) {
    // 旧天光/旧光被破坏
    this.removeAndRepropagate(x, y, z, true);
    this.removeAndRepropagate(x, y, z, false);

    // 新光源
    if (newId && LIGHT_EMIT[newId]) {
      this.world.setLight(x, y, z, LIGHT_EMIT[newId], false);
      this.q.push(x, y, z);
      this.propagate(false);
    }

    // 破坏方块后：邻光涌入（把 6 邻居塞进两个队列重跑）
    if (!OPAQUE[newId] && oldId !== newId) {
      this.q.length = 0;
      for (let d = 0; d < 6; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        const nz = z + (d === 4 ? 1 : d === 5 ? -1 : 0);
        if (ny < 0 || ny >= WORLD_H) continue;
        if (this.idAt(nx, ny, nz) !== 255) this.q.push(nx, ny, nz);
      }
      this.propagate(true);
      this.q.length = 0;
      for (let d = 0; d < 6; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        const nz = z + (d === 4 ? 1 : d === 5 ? -1 : 0);
        if (ny < 0 || ny >= WORLD_H) continue;
        if (this.idAt(nx, ny, nz) !== 255) this.q.push(nx, ny, nz);
      }
      this.propagate(false);
    }
  }
}

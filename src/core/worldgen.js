/**
 * VoxelCraft - 世界生成器
 * 生物群系 / 大陆与山脊地形 / 洞穴 / 矿脉 / 树木 / 地表植被，全部确定性生成
 */

import { Simplex } from './noise.js';
import { hash2i, hash3i, clamp, lerp, smoothstep } from '../util.js';
import { B, bidx, CHUNK_X, CHUNK_Z, WORLD_H, SEA } from './blocks.js';

export const BIOME = {
  PLAINS: 0, FOREST: 1, DESERT: 2, SNOWY: 3, MOUNTAIN: 4, OCEAN: 5,
};

export class Generator {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.nCont = new Simplex(seed ^ 0x1a2b3c);
    this.nRidge = new Simplex(seed ^ 0x4d5e6f);
    this.nDetail = new Simplex(seed ^ 0x778899);
    this.nTemp = new Simplex(seed ^ 0xaabbcc);
    this.nMoist = new Simplex(seed ^ 0xddeeff);
    this.nCave1 = new Simplex(seed ^ 0x123321);
    this.nCave2 = new Simplex(seed ^ 0x456654);
    this.nMountain = new Simplex(seed ^ 0x0f1e2d);
  }

  /** 山地掩码 0..1（大陆内部高海拔区域） */
  mountainMask(x, z) {
    const m = this.nMountain.fbm2(x / 700, z / 700, 3);
    return smoothstep(0.18, 0.55, m);
  }

  /** 地表高度 */
  height(x, z) {
    const cont = this.nCont.fbm2(x / 850, z / 850, 4);        // 大陆起伏 [-1,1]
    const detail = this.nDetail.fbm2(x / 180, z / 180, 3);   // 细节
    const mm = this.mountainMask(x, z);
    const ridge = this.nRidge.ridge2(x / 420, z / 420, 4);   // 山脊 0..1

    let h = 40 + cont * 15 + detail * 4;
    h += ridge * 40 * mm; // 山地区域抬升
    // 山脚缓坡过渡
    h = lerp(h, h * 0.92 + 2, smoothstep(0.0, 0.3, mm) * 0.4);
    return clamp(Math.round(h), 4, WORLD_H - 6);
  }

  /** 温度 / 湿度 0..1 */
  climate(x, z) {
    const t = (this.nTemp.fbm2(x / 1100, z / 1100, 3) + 1) / 2;
    const m = (this.nMoist.fbm2(x / 900, z / 900, 3) + 1) / 2;
    return [t, m];
  }

  biomeAt(x, z, h = -1) {
    if (h < 0) h = this.height(x, z);
    if (h < SEA - 1) return BIOME.OCEAN;
    const mm = this.mountainMask(x, z);
    if (mm > 0.5 && h > 58) return BIOME.MOUNTAIN;
    const [t, m] = this.climate(x, z);
    if (t < 0.32) return BIOME.SNOWY;
    if (t > 0.62 && m < 0.4) return BIOME.DESERT;
    if (m > 0.56) return BIOME.FOREST;
    return BIOME.PLAINS;
  }

  /** 洞穴：双 3D 噪声交汇形成隧道 */
  isCave(x, y, z) {
    if (y < 5 || y > 56) return false;
    const a = this.nCave1.noise3(x / 85, y / 60, z / 85);
    const b = this.nCave2.noise3(x / 110, y / 70, z / 110);
    return a * a + b * b < 0.016; // 截断成管道
  }

  /** 矿脉（2x2x2 团簇哈希） */
  oreAt(x, y, z) {
    const s = this.seed;
    const cx = x >> 1, cy = y >> 1, cz = z >> 1;
    const roll = hash3i(s ^ 0x51ab, cx, cy, cz);
    const inVein = hash3i(s ^ 0x9e37, x, y, z) < 0.62;
    if (!inVein) return 0;
    if (y <= 14 && roll < 0.028) return B.diamond_ore;
    if (y <= 28 && roll < 0.052) return B.gold_ore;
    if (y <= 52 && roll < 0.125) return B.iron_ore;
    if (y <= 70 && roll < 0.24) return B.coal_ore;
    return 0;
  }

  /** 生成一个区块的方块数组 */
  genChunk(cx, cz) {
    const blocks = new Uint8Array(CHUNK_X * CHUNK_Z * WORLD_H);
    const s = this.seed;

    // 每列高度缓存
    for (let lx = 0; lx < CHUNK_X; lx++) {
      for (let lz = 0; lz < CHUNK_Z; lz++) {
        const wx = cx * CHUNK_X + lx;
        const wz = cz * CHUNK_Z + lz;
        const h = this.height(wx, wz);
        const biome = this.biomeAt(wx, wz, h);
        const ocean = biome === BIOME.OCEAN;

        // ---- 柱状填充 ----
        for (let y = 0; y <= h; y++) {
          let id;
          if (y === 0 || (y <= 2 && hash3i(s ^ 0xbed0, wx, y, wz) < 0.5)) {
            id = B.bedrock;
          } else if (y === h) {
            // 地表
            if (ocean) id = hash2i(s ^ 0x77aa, wx, wz) < 0.6 ? B.sand : B.gravel;
            else if (biome === BIOME.DESERT) id = B.sand;
            else if (biome === BIOME.SNOWY) id = B.snowy_grass;
            else if (biome === BIOME.MOUNTAIN && h > 62) id = h > 70 ? B.snowy_grass : B.stone;
            else if (h <= SEA + 1) id = B.sand; // 滩涂
            else id = B.grass;
          } else if (y >= h - 3) {
            id = biome === BIOME.DESERT ? (y >= h - 1 ? B.sand : B.sandstone)
              : biome === BIOME.OCEAN ? B.sand
              : biome === BIOME.MOUNTAIN && h > 62 ? B.stone
              : B.dirt;
          } else {
            id = B.stone;
            const ore = this.oreAt(wx, y, wz);
            if (ore) id = ore;
          }

          // ---- 洞穴挖空 ----
          if (id !== B.bedrock && y > 2 && y <= h - 2 && this.isCave(wx, y, wz)) {
            // 海平面附近不挖穿，避免海水漏入
            if (!(h <= SEA + 2 && y > h - 8)) id = 0;
          }
          blocks[bidx(lx, y, lz)] = id;
        }

        // ---- 水 / 冰 ----
        if (h < SEA) {
          for (let y = h + 1; y <= SEA; y++) blocks[bidx(lx, y, lz)] = B.water;
          if (biome === BIOME.SNOWY) blocks[bidx(lx, SEA, lz)] = B.ice;
        }

        // ---- 洞穴积水（低洼洞穴填水到 y<26）----
        // 保持简单：跳过（避免复杂水压模拟）

        // ---- 地表植被 / 树木（限内部列，保证树冠不跨区块）----
        if (!ocean && lx >= 2 && lx <= 13 && lz >= 2 && lz <= 13) {
          const top = blocks[bidx(lx, h, lz)];
          const r = hash2i(s ^ 0x7ee5, wx, wz);
          if (top === B.grass) {
            if (biome === BIOME.FOREST && r < 0.055) this.tree(blocks, lx, h + 1, lz, r, 'oak');
            else if (biome === BIOME.PLAINS && r < 0.012) this.tree(blocks, lx, h + 1, lz, r, 'oak');
            else if (r > 0.94 && r < 0.965) blocks[bidx(lx, h + 1, lz)] = B.flower_red;
            else if (r >= 0.965 && r < 0.985) blocks[bidx(lx, h + 1, lz)] = B.flower_yellow;
            else if (r >= 0.985 && r < 0.994) blocks[bidx(lx, h + 1, lz)] = B.tall_grass;
            else if (r >= 0.994 && biome === BIOME.PLAINS) blocks[bidx(lx, h + 1, lz)] = B.pumpkin;
          } else if (top === B.grass && biome === BIOME.FOREST && r < 0.09) {
            // 白桦穿插
            this.tree(blocks, lx, h + 1, lz, r, 'birch');
          } else if (top === B.snowy_grass && biome === BIOME.SNOWY && r < 0.045) {
            this.tree(blocks, lx, h + 1, lz, r, 'spruce');
          } else if (top === B.sand && biome === BIOME.DESERT && r < 0.007) {
            const ch = 2 + ((hash2i(s ^ 0xcac7, wx, wz) * 2) | 0);
            for (let i = 0; i < ch && h + 1 + i < WORLD_H; i++)
              blocks[bidx(lx, h + 1 + i, lz)] = B.cactus;
          } else if (top === B.grass && biome === BIOME.PLAINS && r >= 0.30 && r < 0.335) {
            blocks[bidx(lx, h + 1, lz)] = B.tall_grass; // 平原草丛更密
          }
        }
      }
    }
    return blocks;
  }

  /** 在区块内种树（已保证 2..13 边距） */
  tree(blocks, lx, y0, lz, r, kind) {
    const put = (x, y, z, id, onlyAir = false) => {
      if (x < 0 || x > 15 || z < 0 || z > 15 || y < 0 || y >= WORLD_H) return;
      const i = bidx(x, y, z);
      if (onlyAir && blocks[i] !== 0) return;
      blocks[i] = id;
    };
    const rr = (n) => ((r * 7919 + n * 104729) % 1000) / 1000;

    if (kind === 'spruce') {
      const h = 6 + ((rr(1) * 3) | 0);
      for (let i = 0; i < h; i++) put(lx, y0 + i, lz, B.spruce_log);
      // 锥形树冠
      for (let ly = 2; ly <= h; ly++) {
        const rad = ly < h - 1 ? (((h - ly) % 2) + ((ly < 4) ? 1 : 2)) : 0;
        for (let dx = -rad; dx <= rad; dx++)
          for (let dz = -rad; dz <= rad; dz++)
            if (dx || dz) put(lx + dx, y0 + ly, lz + dz, B.spruce_leaves, true);
      }
      put(lx, y0 + h, lz, B.spruce_leaves, true);
      put(lx, y0 + h - 1, lz, B.spruce_leaves, true);
      return;
    }

    const isBirch = kind === 'birch';
    const log = isBirch ? B.birch_log : B.log;
    const leaf = isBirch ? B.birch_leaves : B.leaves;
    const h = 4 + ((rr(1) * 3) | 0);
    for (let i = 0; i < h; i++) put(lx, y0 + i, lz, log);
    const topY = y0 + h - 1;
    // 树冠球团
    for (let dy = -2; dy <= 1; dy++) {
      const rad = dy === 1 ? 1 : dy === 0 ? 2 : 2;
      for (let dx = -rad; dx <= rad; dx++)
        for (let dz = -rad; dz <= rad; dz++) {
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && rr(dx * 9 + dz * 3 + dy) < 0.5) continue;
          if (dx === 0 && dz === 0 && dy <= 0) continue;
          put(lx + dx, topY + dy, lz + dz, leaf, true);
        }
    }
    put(lx, topY + 2, lz, leaf, true);
  }

  /** 出生点：从原点向外螺旋寻找合适地表 */
  findSpawn() {
    for (let r = 0; r < 64; r++) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const x = Math.round(Math.cos(ang) * r * 8);
        const z = Math.round(Math.sin(ang) * r * 8);
        const h = this.height(x, z);
        if (h > SEA + 1 && h < 70) {
          const b = this.biomeAt(x, z, h);
          if (b !== BIOME.OCEAN) return [x + 0.5, h + 1.02, z + 0.5];
        }
      }
    }
    return [0.5, 80, 0.5];
  }
}

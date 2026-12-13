/**
 * VoxelCraft - 程序化纹理图集
 * 执行 blocks.js 中的瓦片绘制器生成 256x256 图集，
 * 并提供：three.js 纹理 / 瓦片索引 / 等距方块图标（物品栏/快捷栏）/ 平均色表
 */

import * as THREE from 'three';
import { TILES, BLOCKS, B } from '../core/blocks.js';
import { mulberry32 } from '../util.js';

const S = 16; // 瓦片像素
const GRID = 16; // 16x16 瓦片网格

export class Atlas {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.index = {};   // name -> [tx, ty]
    this.avgColor = {}; // blockId -> [r,g,b]
    this.iconCache = new Map();

    this._build();
    this._texture = null;
  }

  /* ---- 给 blocks.js 绘制器提供的像素工具箱 ---- */
  _toolkit(tx, ty) {
    const ctx = this.ctx;
    const rng = mulberry32((tx * 7919 + ty * 104729) ^ 0x5eed);
    const img = ctx.getImageData(tx * S, ty * S, S, S);
    const data = img.data;
    const set = (x, y, r, g, b, a = 255) => {
      if (x < 0 || x > 15 || y < 0 || y > 15) return;
      const i = ((y | 0) * S + (x | 0)) * 4;
      data[i] = Math.max(0, Math.min(255, r));
      data[i + 1] = Math.max(0, Math.min(255, g));
      data[i + 2] = Math.max(0, Math.min(255, b));
      data[i + 3] = a;
    };
    const get = (x, y) => {
      const i = ((y | 0) * S + (x | 0)) * 4;
      return [data[i], data[i + 1], data[i + 2], data[i + 3]];
    };
    const base = (r, g, b, vary = 10) => {
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const n = (rng() - 0.5) * 2 * vary;
          set(x, y, r + n, g + n, b + n * 0.85, 255);
        }
    };
    const T = {
      set, get, base, rng, size: S,
      // 树叶：双层绿 + 随机镂空
      leaves(r, g, b, vary) {
        for (let y = 0; y < 16; y++)
          for (let x = 0; x < 16; x++) {
            const n = (rng() - 0.5) * 2 * vary;
            const deep = rng() < 0.3;
            set(x, y, r + n - (deep ? 16 : 0), g + n - (deep ? 20 : 0), b + n * 0.5 - (deep ? 12 : 0),
              rng() < 0.12 ? 0 : 255);
          }
      },
      // 矿石：石头底 + 色斑
      ore(r, g, b) {
        TILES.stone(T);
        for (let i = 0; i < 2; i++) {
          const cx = 2 + (rng() * 11) | 0, cy = 2 + (rng() * 11) | 0;
          const pat = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2]];
          for (const [dx, dy] of pat) {
            const n = (rng() - 0.5) * 30;
            set(cx + dx, cy + dy, r + n, g + n, b + n, 255);
          }
        }
      },
      // 花：茎 + 花瓣 + 花芯
      flower(pr, pg, pb, cr, cg, cb) {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, 0, 0, 0, 0);
        for (let y = 15; y >= 7; y--) {
          const n = (rng() - 0.5) * 24;
          set(7 + (y < 11 ? (rng() < 0.3 ? 1 : 0) : 0), y, 62 + n, 118 + n, 44 + n * 0.4, 255);
        }
        const petals = [[6, 4], [8, 4], [5, 5], [7, 5], [9, 5], [6, 6], [8, 6], [7, 4], [7, 6], [7, 3], [7, 7]];
        for (const [px, py] of petals) {
          const n = (rng() - 0.5) * 26;
          set(px, py, pr + n, pg + n, pb + n, 255);
        }
        set(7, 5, cr, cg, cb, 255);
      },
    };
    return {
      T,
      flush() { ctx.putImageData(img, tx * S, ty * S); },
    };
  }

  _build() {
    const names = Object.keys(TILES);
    names.forEach((name, i) => {
      const tx = i % GRID, ty = (i / GRID) | 0;
      this.index[name] = [tx, ty];
      const { T, flush } = this._toolkit(tx, ty);
      try {
        TILES[name](T);
      } catch (e) {
        console.warn('[atlas] 瓦片绘制失败:', name, e);
      }
      flush();
    });
  }

  get texture() {
    if (!this._texture) {
      const tex = new THREE.CanvasTexture(this.canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestMipmapNearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      this._texture = tex;
    }
    return this._texture;
  }

  /** 方块平均色（粒子用） */
  avgColorOf(blockId) {
    if (this.avgColor[blockId]) return this.avgColor[blockId];
    const def = BLOCKS[blockId];
    if (!def || !def.tiles) return [140, 140, 140];
    const name = def.tiles.cross || def.tiles.side || def.tiles.all || 'stone';
    const [tx, ty] = this.index[name] || [0, 0];
    const d = this.ctx.getImageData(tx * S, ty * S, S, S).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 64) continue;
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
    }
    n = n || 1;
    const c = [r / n / 255, g / n / 255, b / n / 255];
    this.avgColor[blockId] = c;
    return c;
  }

  /* ---- 等距方块图标（快捷栏 / 物品栏） ---- */
  icon(blockId, size = 64) {
    const key = blockId + '_' + size;
    if (this.iconCache.has(key)) return this.iconCache.get(key);
    const def = BLOCKS[blockId];
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    if (!def || !def.tiles) return '';

    const tileCanvas = (name) => {
      const [tx, ty] = this.index[name] || [0, 0];
      const c = document.createElement('canvas');
      c.width = c.height = S;
      c.getContext('2d').drawImage(this.canvas, tx * S, ty * S, S, S, 0, 0, S, S);
      return c;
    };

    if (def.cross || def.liquid) {
      // 交叉面 / 水：平铺大图
      const t = tileCanvas(def.tiles.cross || def.tiles.all);
      ctx.drawImage(t, 4, 4, size - 8, size - 8);
    } else {
      // 等距三面
      const top = tileCanvas(def.tiles.top || def.tiles.all);
      const side = tileCanvas(def.tiles.side || def.tiles.all);
      const shade = (cvTile, k) => {
        const c = document.createElement('canvas');
        c.width = c.height = S;
        const cx = c.getContext('2d');
        cx.drawImage(cvTile, 0, 0);
        cx.globalCompositeOperation = 'source-atop';
        cx.fillStyle = `rgba(0,0,0,${1 - k})`;
        cx.fillRect(0, 0, S, S);
        return c;
      };
      const s = size / 64;
      // 顶面菱形四角
      const q = (ctx2, img, A, B, C, D) => {
        // 双线性贴图 A(u0v0) B(u1v0) C(u1v1) D(u0v1)
        for (let v = 0; v < 16; v++)
          for (let u = 0; u < 16; u++) {
            const fx = u / 15.001, fy = v / 15.001;
            const x = A[0] + (B[0] - A[0]) * fx + (D[0] - A[0]) * fy + (A[0] - B[0] + C[0] - D[0]) * fx * fy;
            const y = A[1] + (B[1] - A[1]) * fx + (D[1] - A[1]) * fy + (A[1] - B[1] + C[1] - D[1]) * fx * fy;
            ctx2.drawImage(img, u, v, 1, 1, x, y, Math.ceil(s * 1.4), Math.ceil(s * 1.4));
          }
      };
      const T = [32 * s, 5 * s], R = [58 * s, 18 * s], C = [32 * s, 31 * s], L = [6 * s, 18 * s];
      const C2 = [32 * s, 58 * s], R2 = [58 * s, 45 * s], L2 = [6 * s, 45 * s];
      q(ctx, top, T, R, C, L);            // 顶
      q(ctx, shade(side, 0.80), L, C, C2, L2);   // 左
      q(ctx, shade(side, 0.62), C, R, R2, C2);   // 右
    }
    const url = cv.toDataURL();
    this.iconCache.set(key, url);
    return url;
  }
}

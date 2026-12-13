/**
 * VoxelCraft - 方块注册表 + 纹理瓦片定义
 * 所有纹理均为程序化像素绘制（无任何版权素材）。
 * 本文件为纯数据层：不引用 DOM / three.js，绘制函数由 render/atlas.js 调用执行。
 */

/* ---------------- 世界常量 ---------------- */
export const CHUNK_X = 16;
export const CHUNK_Z = 16;
export const WORLD_H = 96;
export const SEA = 34;          // 海平面高度
export const CHUNK_VOL = CHUNK_X * CHUNK_Z * WORLD_H;

/** 区块内局部坐标 -> 数组下标 */
export const bidx = (lx, y, lz) => (lx * CHUNK_Z + lz) * WORLD_H + y;

/* ---------------- 瓦片绘制器 ----------------
 * 每个绘制器拿到工具箱 T：
 *   T.set(x,y,r,g,b,a)   写一个像素
 *   T.base(r,g,b,vary)   带噪声的底色填充
 *   T.rng()              [0,1) 确定性随机
 *   S = 16               瓦片尺寸
 */
export const TILES = {
  stone: (T) => T.base(127, 127, 127, 13),

  dirt: (T) => {
    T.base(134, 96, 67, 14);
    for (let i = 0; i < 9; i++)
      T.set((T.rng() * 16) | 0, (T.rng() * 16) | 0, 105, 74, 50, 255);
  },

  grass_top: (T) => {
    T.base(110, 166, 68, 16);
    for (let i = 0; i < 14; i++)
      T.set((T.rng() * 16) | 0, (T.rng() * 16) | 0, 90, 142, 55, 255);
    for (let i = 0; i < 6; i++)
      T.set((T.rng() * 16) | 0, (T.rng() * 16) | 0, 132, 185, 84, 255);
  },

  grass_side: (T) => {
    T.base(134, 96, 67, 14); // 泥土
    for (let x = 0; x < 16; x++) {
      const d = 2 + ((T.rng() * 3) | 0); // 草皮厚度 2-4
      for (let y = 0; y < d; y++) {
        const n = (T.rng() - 0.5) * 24;
        T.set(x, y, 108 + n, 163 + n, 66 + n * 0.5, 255);
      }
    }
  },

  cobble: (T) => {
    T.base(120, 120, 120, 10);
    // 4x4 鹅卵石块，每块随机灰度 + 深色缝
    for (let cx = 0; cx < 4; cx++)
      for (let cy = 0; cy < 4; cy++) {
        const g = 100 + (T.rng() * 60) | 0;
        const ox = (T.rng() * 2) | 0, oy = (T.rng() * 2) | 0;
        for (let x = 0; x < 3; x++)
          for (let y = 0; y < 3; y++) {
            const n = (T.rng() - 0.5) * 16;
            const px = cx * 4 + x + ox > 15 ? 15 : cx * 4 + x + ox;
            const py = cy * 4 + y + oy > 15 ? 15 : cy * 4 + y + oy;
            T.set(px, py, g + n, g + n, g + n, 255);
          }
      }
  },

  planks: (T) => {
    T.base(162, 127, 78, 8);
    for (let b = 0; b < 4; b++) {
      const y0 = b * 4;
      const shade = (T.rng() - 0.5) * 18;
      for (let y = y0; y < y0 + 4; y++)
        for (let x = 0; x < 16; x++) {
          const o = T.get(x, y);
          T.set(x, y, o[0] + shade, o[1] + shade * 0.8, o[2] + shade * 0.5, 255);
        }
      T.set(0, y0 + 3, 118, 88, 52, 255);
      T.set(15, y0 + 3, 118, 88, 52, 255);
      for (let x = 0; x < 16; x++) T.set(x, y0, 146, 112, 66, 255);
    }
  },

  log_side: (T) => {
    T.base(103, 82, 49, 8);
    for (let x = 0; x < 16; x++) {
      if (T.rng() < 0.42) {
        const d = 12 + (T.rng() * 16) | 0;
        for (let y = 0; y < 16; y++) {
          const o = T.get(x, y);
          T.set(x, y, o[0] - d, o[1] - d, o[2] - d * 0.5, 255);
        }
      }
    }
  },

  log_top: (T) => {
    T.base(154, 123, 74, 6);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = Math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2);
        const ring = Math.sin(d * 2.2) * 14;
        if (d > 7.2) T.set(x, y, 103, 82, 49, 255);
        else {
          const o = T.get(x, y);
          T.set(x, y, o[0] + ring, o[1] + ring, o[2] + ring * 0.6, 255);
        }
      }
  },

  leaves_oak: (T) => T.leaves(58, 112, 40, 26),
  leaves_birch: (T) => T.leaves(96, 138, 62, 22),
  leaves_spruce: (T) => T.leaves(44, 88, 56, 24),

  birch_side: (T) => {
    T.base(216, 215, 208, 7);
    for (let i = 0; i < 6; i++) {
      const x = (T.rng() * 16) | 0;
      const y0 = (T.rng() * 12) | 0;
      const h = 2 + (T.rng() * 3) | 0;
      for (let y = y0; y < y0 + h; y++) T.set(x, y, 58, 56, 50, 255);
    }
  },

  spruce_side: (T) => {
    T.base(74, 56, 33, 8);
    for (let x = 0; x < 16; x++)
      if (T.rng() < 0.5) {
        const d = 10 + (T.rng() * 12) | 0;
        for (let y = 0; y < 16; y++) {
          const o = T.get(x, y);
          T.set(x, y, o[0] - d, o[1] - d, o[2] - d * 0.4, 255);
        }
      }
  },

  sand: (T) => {
    T.base(219, 206, 160, 10);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const ripple = Math.sin((y + Math.sin(x * 0.7) * 2) * 1.1) * 6;
        const o = T.get(x, y);
        T.set(x, y, o[0] + ripple, o[1] + ripple, o[2] + ripple * 0.6, 255);
      }
  },

  sandstone: (T) => {
    T.base(214, 200, 152, 7);
    for (let y = 0; y < 16; y++) {
      const band = Math.sin(y * 0.9) * 9 + (T.rng() - 0.5) * 4;
      for (let x = 0; x < 16; x++) {
        const o = T.get(x, y);
        T.set(x, y, o[0] + band, o[1] + band, o[2] + band * 0.7, 255);
      }
    }
  },

  gravel: (T) => {
    T.base(131, 127, 126, 8);
    for (let i = 0; i < 30; i++) {
      const x = (T.rng() * 16) | 0, y = (T.rng() * 16) | 0;
      const g = 95 + (T.rng() * 90) | 0;
      const br = T.rng() < 0.2;
      T.set(x, y, br ? g * 0.72 : g, br ? g * 0.66 : g, br ? g * 0.6 : g, 255);
    }
  },

  glass: (T) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) T.set(x, y, 0, 0, 0, 0);
    const c = [200, 224, 228, 255];
    for (let i = 0; i < 16; i++) {
      T.set(i, 0, ...c); T.set(i, 15, ...c); T.set(0, i, ...c); T.set(15, i, ...c);
    }
    for (let i = 2; i < 7; i++) T.set(i, 9 - i + 2, 232, 246, 248, 190);
    for (let i = 5; i < 11; i++) T.set(i, 20 - i + 1, 232, 246, 248, 120);
  },

  water: (T) => {
    T.base(48, 100, 189, 10);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const w = Math.sin((x + y * 2.6) * 0.55 + T.rng() * 0.4) * 14;
        const o = T.get(x, y);
        T.set(x, y, o[0] + w * 0.5, o[1] + w * 0.8, o[2] + w, 255);
      }
  },

  ice: (T) => {
    T.base(160, 200, 238, 12);
    for (let i = 0; i < 5; i++) {
      let x = (T.rng() * 16) | 0, y = (T.rng() * 16) | 0;
      for (let s = 0; s < 5; s++) {
        T.set(x & 15, y & 15, 205, 230, 250, 255);
        x += (T.rng() * 3) | 0 - 1;
        y += (T.rng() * 3) | 0 - 1;
      }
    }
  },

  snow: (T) => T.base(242, 246, 250, 6),

  snowy_grass_side: (T) => {
    T.base(134, 96, 67, 14);
    for (let x = 0; x < 16; x++) {
      const d = 2 + ((T.rng() * 3) | 0);
      for (let y = 0; y < d; y++) {
        const n = (T.rng() - 0.5) * 8;
        T.set(x, y, 240 + n, 244 + n, 250 + n, 255);
      }
    }
  },

  bedrock: (T) => {
    T.base(70, 70, 74, 10);
    for (let i = 0; i < 16; i++) {
      const x = (T.rng() * 16) | 0, y = (T.rng() * 16) | 0;
      const g = 30 + (T.rng() * 26) | 0;
      for (let dx = 0; dx < 2; dx++)
        for (let dy = 0; dy < 2; dy++) T.set((x + dx) & 15, (y + dy) & 15, g, g, g + 3, 255);
    }
  },

  coal_ore: (T) => T.ore(38, 38, 42),
  iron_ore: (T) => T.ore(196, 151, 118),
  gold_ore: (T) => T.ore(232, 190, 70),
  diamond_ore: (T) => T.ore(98, 219, 214),

  obsidian: (T) => {
    T.base(28, 22, 44, 7);
    for (let i = 0; i < 8; i++)
      T.set((T.rng() * 16) | 0, (T.rng() * 16) | 0, 74, 52, 116, 255);
  },

  brick: (T) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const row = (y / 4) | 0;
        const shift = row % 2 === 0 ? 0 : 4;
        const mortar = y % 4 === 3 || (x + shift) % 8 === 7;
        if (mortar) T.set(x, y, 176, 168, 160, 255);
        else {
          const n = (T.rng() - 0.5) * 14;
          T.set(x, y, 158 + n, 78 + n * 0.5, 62 + n * 0.5, 255);
        }
      }
  },

  stone_bricks: (T) => {
    T.base(122, 122, 122, 8);
    for (let i = 0; i < 16; i++) {
      T.set(i, 7, 96, 96, 96, 255); T.set(i, 15, 96, 96, 96, 255);
      T.set(7, i, 96, 96, 96, 255); T.set(15, i, 96, 96, 96, 255);
    }
    T.set(7, 7, 104, 104, 104, 255);
  },

  mossy_cobble: (T) => {
    TILES.cobble(T);
    for (let i = 0; i < 40; i++) {
      const x = (T.rng() * 16) | 0, y = (T.rng() * 16) | 0;
      if (T.rng() < 0.55) T.set(x, y, 88 + (T.rng() * 30) | 0, 128 + (T.rng() * 30) | 0, 62, 255);
    }
  },

  glowstone: (T) => {
    T.base(196, 158, 96, 12);
    for (let i = 0; i < 14; i++) {
      const x = (T.rng() * 16) | 0, y = (T.rng() * 16) | 0;
      const s = 1 + (T.rng() * 2) | 0;
      for (let dx = 0; dx <= s; dx++)
        for (let dy = 0; dy <= s; dy++)
          T.set((x + dx) & 15, (y + dy) & 15, 250, 220, 140, 255);
    }
  },

  bookshelf: (T) => {
    TILES.planks(T);
    for (const y0 of [2, 9])
      for (let x = 1; x < 15; x++) {
        if (x % 3 === 0) {
          for (let y = y0; y < y0 + 5; y++) T.set(x, y, 40, 30, 22, 255);
        } else {
          const pal = [[160, 60, 50], [60, 90, 150], [170, 140, 60], [90, 130, 70], [130, 70, 130]];
          const c = pal[(x + y0) % pal.length];
          for (let y = y0; y < y0 + 5; y++) {
            const n = (T.rng() - 0.5) * 14;
            T.set(x, y, c[0] + n, c[1] + n, c[2] + n, 255);
          }
        }
      }
  },

  pumpkin_side: (T) => {
    T.base(208, 122, 36, 10);
    for (let x = 0; x < 16; x++)
      if (x % 3 === 0)
        for (let y = 0; y < 16; y++) {
          const o = T.get(x, y);
          T.set(x, y, o[0] - 26, o[1] - 18, o[2] - 8, 255);
        }
  },

  pumpkin_top: (T) => {
    T.base(196, 116, 34, 10);
    for (let y = 6; y < 10; y++)
      for (let x = 6; x < 10; x++)
        T.set(x, y, 92 + (T.rng() * 20) | 0, 116 + (T.rng() * 20) | 0, 44, 255);
  },

  cactus_side: (T) => {
    T.base(58, 118, 38, 9);
    for (let y = 0; y < 16; y++) for (const x of [0, 15]) T.set(x, y, 40, 88, 28, 255);
    for (let y = 1; y < 16; y += 3)
      for (let x = 3; x < 14; x += 5) T.set(x, y, 208, 220, 180, 255);
  },

  cactus_top: (T) => {
    T.base(70, 132, 44, 8);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (d > 6.6) T.set(x, y, 46, 96, 30, 255);
      else if (d < 2.4) T.set(x, y, 92, 152, 60, 255);
    }
  },

  torch: (T) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) T.set(x, y, 0, 0, 0, 0);
    for (let y = 6; y < 16; y++) {
      const n = (T.rng() - 0.5) * 16;
      T.set(7, y, 116 + n, 88 + n, 48 + n * 0.5, 255);
      T.set(8, y, 104 + n, 78 + n, 42 + n * 0.5, 255);
    }
    T.set(7, 5, 250, 216, 120, 255); T.set(8, 5, 250, 216, 120, 255);
    T.set(7, 4, 255, 244, 190, 255); T.set(8, 4, 255, 244, 190, 255);
    T.set(7, 3, 255, 250, 224, 255); T.set(8, 3, 255, 250, 224, 255);
  },

  flower_red: (T) => T.flower(214, 58, 48, 250, 216, 100),
  flower_yellow: (T) => T.flower(238, 210, 66, 180, 130, 40),

  tall_grass: (T) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) T.set(x, y, 0, 0, 0, 0);
    for (const x of [2, 5, 8, 11, 13]) {
      const h = 7 + ((T.rng() * 6) | 0);
      for (let y = 15; y > 15 - h; y--) {
        const n = (T.rng() - 0.5) * 30;
        T.set(x + ((T.rng() < 0.25 && y < 10) ? 1 : 0), y, 86 + n, 138 + n, 52 + n * 0.5, 255);
      }
    }
  },
};

/* ---------------- 声音材质分组 ---------------- */
const SND = {
  STONE: 'stone', DIRT: 'grass', WOOD: 'wood', SAND: 'sand',
  GLASS: 'glass', WOOL: 'wool', SNOW: 'snow', GRAVEL: 'gravel',
};

/* ---------------- 方块定义 ---------------- */
const D = []; // id -> def

function def(id, key, name, nameEn, opts = {}) {
  D[id] = {
    id, key, name, nameEn,
    solid: opts.solid !== undefined ? opts.solid : true,
    opaque: opts.opaque !== undefined ? opts.opaque : true,
    cross: !!opts.cross,
    liquid: !!opts.liquid,
    light: opts.light || 0,
    filter: opts.filter !== undefined ? opts.filter : 1, // 光照衰减
    replaceable: !!opts.replaceable,
    sound: opts.sound || SND.STONE,
    hardness: opts.hardness || 1,
    tiles: opts.tiles, // {all} | {top,side,bottom} | {cross}
  };
}

def(0, 'air', '空气', 'Air', { solid: false, opaque: false, tiles: null });

// --- 自然 ---
def(1, 'stone', '石头', 'Stone', { tiles: { all: 'stone' } });
def(2, 'grass', '草方块', 'Grass Block', { tiles: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, sound: SND.DIRT });
def(3, 'dirt', '泥土', 'Dirt', { tiles: { all: 'dirt' }, sound: SND.DIRT });
def(4, 'cobblestone', '圆石', 'Cobblestone', { tiles: { all: 'cobble' } });
def(5, 'planks', '橡木木板', 'Oak Planks', { tiles: { all: 'planks' }, sound: SND.WOOD });
def(6, 'log', '橡木原木', 'Oak Log', { tiles: { top: 'log_top', side: 'log_side', bottom: 'log_top' }, sound: SND.WOOD });
def(7, 'leaves', '橡树树叶', 'Oak Leaves', { tiles: { all: 'leaves_oak' }, opaque: false, filter: 2, sound: SND.GRASS });
def(8, 'sand', '沙子', 'Sand', { tiles: { all: 'sand' }, sound: SND.SAND });
def(9, 'sandstone', '砂岩', 'Sandstone', { tiles: { all: 'sandstone' }, sound: SND.SAND });
def(10, 'gravel', '沙砾', 'Gravel', { tiles: { all: 'gravel' }, sound: SND.GRAVEL });
def(11, 'glass', '玻璃', 'Glass', { tiles: { all: 'glass' }, opaque: false, sound: SND.GLASS });
def(12, 'water', '水', 'Water', { tiles: { all: 'water' }, solid: false, opaque: false, liquid: true, filter: 3, replaceable: true });
def(13, 'snow', '雪块', 'Snow Block', { tiles: { all: 'snow' }, sound: SND.SNOW });
def(14, 'snowy_grass', '积雪草方块', 'Snowy Grass', { tiles: { top: 'snow', side: 'snowy_grass_side', bottom: 'dirt' }, sound: SND.SNOW });
def(15, 'ice', '冰', 'Ice', { tiles: { all: 'ice' } });
def(16, 'birch_log', '白桦原木', 'Birch Log', { tiles: { top: 'log_top', side: 'birch_side', bottom: 'log_top' }, sound: SND.WOOD });
def(17, 'birch_leaves', '白桦树叶', 'Birch Leaves', { tiles: { all: 'leaves_birch' }, opaque: false, filter: 2, sound: SND.GRASS });
def(18, 'spruce_log', '云杉原木', 'Spruce Log', { tiles: { top: 'log_top', side: 'spruce_side', bottom: 'log_top' }, sound: SND.WOOD });
def(19, 'spruce_leaves', '云杉树叶', 'Spruce Leaves', { tiles: { all: 'leaves_spruce' }, opaque: false, filter: 2, sound: SND.GRASS });
def(20, 'cactus', '仙人掌', 'Cactus', { tiles: { top: 'cactus_top', side: 'cactus_side', bottom: 'cactus_top' }, sound: SND.WOOL });

// --- 矿物 ---
def(21, 'coal_ore', '煤矿石', 'Coal Ore', { tiles: { all: 'coal_ore' } });
def(22, 'iron_ore', '铁矿石', 'Iron Ore', { tiles: { all: 'iron_ore' } });
def(23, 'gold_ore', '金矿石', 'Gold Ore', { tiles: { all: 'gold_ore' } });
def(24, 'diamond_ore', '钻石矿石', 'Diamond Ore', { tiles: { all: 'diamond_ore' } });
def(25, 'bedrock', '基岩', 'Bedrock', { tiles: { all: 'bedrock' } });
def(26, 'obsidian', '黑曜石', 'Obsidian', { tiles: { all: 'obsidian' } });

// --- 建筑 ---
def(27, 'brick', '红砖块', 'Bricks', { tiles: { all: 'brick' } });
def(28, 'stone_bricks', '石砖', 'Stone Bricks', { tiles: { all: 'stone_bricks' } });
def(29, 'mossy_cobble', '苔石', 'Mossy Cobblestone', { tiles: { all: 'mossy_cobble' } });
def(30, 'glowstone', '萤石', 'Glowstone', { tiles: { all: 'glowstone' }, light: 15, sound: SND.GLASS });
def(31, 'bookshelf', '书架', 'Bookshelf', { tiles: { top: 'planks', side: 'bookshelf', bottom: 'planks' }, sound: SND.WOOD });
def(32, 'pumpkin', '南瓜', 'Pumpkin', { tiles: { top: 'pumpkin_top', side: 'pumpkin_side', bottom: 'pumpkin_top' }, sound: SND.WOOD });

// --- 装饰 / 光源 ---
def(33, 'torch', '火把', 'Torch', { tiles: { cross: 'torch' }, solid: false, opaque: false, cross: true, light: 14, sound: SND.WOOD });
def(34, 'flower_red', '虞美人', 'Poppy', { tiles: { cross: 'flower_red' }, solid: false, opaque: false, cross: true, replaceable: false, sound: SND.GRASS });
def(35, 'flower_yellow', '蒲公英', 'Dandelion', { tiles: { cross: 'flower_yellow' }, solid: false, opaque: false, cross: true, sound: SND.GRASS });
def(36, 'tall_grass', '草丛', 'Grass', { tiles: { cross: 'tall_grass' }, solid: false, opaque: false, cross: true, replaceable: true, sound: SND.GRASS });

// --- 羊毛 ---
const WOOLS = [
  [37, 'white', '白色羊毛', 'White Wool', 237, 237, 237],
  [38, 'gray', '灰色羊毛', 'Gray Wool', 141, 141, 141],
  [39, 'black', '黑色羊毛', 'Black Wool', 34, 34, 38],
  [40, 'red', '红色羊毛', 'Red Wool', 176, 46, 38],
  [41, 'orange', '橙色羊毛', 'Orange Wool', 230, 127, 51],
  [42, 'yellow', '黄色羊毛', 'Yellow Wool', 240, 200, 50],
  [43, 'green', '绿色羊毛', 'Green Wool', 94, 154, 60],
  [44, 'cyan', '青色羊毛', 'Cyan Wool', 44, 153, 160],
  [45, 'blue', '蓝色羊毛', 'Blue Wool', 53, 68, 160],
  [46, 'purple', '紫色羊毛', 'Purple Wool', 128, 58, 179],
  [47, 'pink', '粉色羊毛', 'Pink Wool', 237, 140, 174],
  [48, 'brown', '棕色羊毛', 'Brown Wool', 130, 90, 60],
];
for (const [id, key, name, nameEn, r, g, b] of WOOLS) {
  def(id, 'wool_' + key, name, nameEn, {
    tiles: { all: 'wool_' + key },
    sound: SND.WOOL,
  });
  TILES['wool_' + key] = (T) => {
    T.base(r, g, b, 8);
    for (let i = 0; i < 10; i++)
      T.set((T.rng() * 16) | 0, (T.rng() * 16) | 0, r * 0.9 | 0, g * 0.9 | 0, b * 0.9 | 0, 255);
    for (let y = 0; y < 16; y += 2)
      for (let x = 0; x < 16; x++)
        if ((x + y) % 4 === 0) T.set(x, y, r * 0.94 | 0, g * 0.94 | 0, b * 0.94 | 0, 255);
  };
}

export const BLOCKS = D;
export const B = {}; // key -> id
for (const d of D) if (d) B[d.key] = d.id;

/* ---------------- 快速查询表 ---------------- */
export const OPAQUE = new Uint8Array(256);
export const SOLID = new Uint8Array(256);
export const LIGHT_EMIT = new Uint8Array(256);
export const LIGHT_FILTER = new Uint8Array(256).fill(15); // 默认全挡（未定义方块）
for (const d of D) {
  if (!d) continue;
  OPAQUE[d.id] = d.opaque ? 1 : 0;
  SOLID[d.id] = d.solid ? 1 : 0;
  LIGHT_EMIT[d.id] = d.light;
  LIGHT_FILTER[d.id] = d.opaque ? 15 : d.filter;
}
LIGHT_FILTER[0] = 1; // 空气只衰减 1

export const isOpaque = (id) => OPAQUE[id] === 1;
export const isSolid = (id) => SOLID[id] === 1;
export const isLiquid = (id) => id === B.water;
export const isCross = (id) => !!(D[id] && D[id].cross);

/** 创造模式物品栏分组（[起始id, 结束id, 分类]） */
export const INVENTORY_GROUPS = [
  { key: 'nature', ids: [2, 3, 1, 4, 6, 16, 18, 7, 17, 19, 5, 8, 9, 10, 13, 14, 15, 20] },
  { key: 'mineral', ids: [21, 22, 23, 24, 26, 25, 30] },
  { key: 'build', ids: [27, 28, 29, 11, 31, 32, 12] },
  { key: 'wool', ids: WOOLS.map((w) => w[0]) },
  { key: 'decor', ids: [33, 34, 35, 36] },
];

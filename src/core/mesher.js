/**
 * VoxelCraft - 区块网格生成
 * 面剔除 / 逐顶点平滑光照采样（MC 风格 4 格平均）/ 环境光遮蔽 AO /
 * 交叉植物与火把 / 水面下沉 1/8 格
 * 输出纯 TypedArray，由 render/chunkview.js 转 three.js BufferGeometry
 */

import {
  bidx, CHUNK_X, CHUNK_Z, WORLD_H, B, BLOCKS, OPAQUE, isCross,
} from './blocks.js';

/* 六个面的顶点 / UV / AO 切向表（详见实现注释） */
const FACES = [
  { // +X
    n: [1, 0, 0],
    v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    t: [
      [[0, -1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]],
      [[0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1]],
    ],
  },
  { // -X
    n: [-1, 0, 0],
    v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    t: [
      [[0, -1, 0], [0, 0, -1]], [[0, -1, 0], [0, 0, 1]],
      [[0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, -1]],
    ],
  },
  { // +Y
    n: [0, 1, 0],
    v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    t: [
      [[-1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, 1]],
      [[1, 0, 0], [0, 0, -1]], [[-1, 0, 0], [0, 0, -1]],
    ],
  },
  { // -Y
    n: [0, -1, 0],
    v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    t: [
      [[-1, 0, 0], [0, 0, -1]], [[1, 0, 0], [0, 0, -1]],
      [[1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1]],
    ],
  },
  { // +Z
    n: [0, 0, 1],
    v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    t: [
      [[0, -1, 0], [-1, 0, 0]], [[0, -1, 0], [1, 0, 0]],
      [[0, 1, 0], [1, 0, 0]], [[0, 1, 0], [-1, 0, 0]],
    ],
  },
  { // -Z
    n: [0, 0, -1],
    v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    t: [
      [[0, -1, 0], [1, 0, 0]], [[0, -1, 0], [-1, 0, 0]],
      [[0, 1, 0], [-1, 0, 0]], [[0, 1, 0], [1, 0, 0]],
    ],
  },
];
const FACE_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

const AO_F = [0.45, 0.66, 0.83, 1.0];
const TILE = 1 / 16;      // 图集 16x16 瓦片
const INSET = 0.5 / 256;   // 半纹素防渗色

export class Mesher {
  constructor(world, tileIndex) {
    this.world = world;
    this.tile = tileIndex; // 瓦片名 -> [tx, ty]
  }

  uvRect(name) {
    const [tx, ty] = this.tile[name] || this.tile.stone;
    const u0 = tx * TILE + INSET, u1 = (tx + 1) * TILE - INSET;
    const v1 = 1 - (ty * TILE + INSET), v0 = 1 - ((ty + 1) * TILE - INSET);
    return [u0, v0, u1, v1];
  }

  /** 计算某面 4 顶点平滑光照与 AO，写入 col 数组 */
  cornerLight(x, y, z, face, out, outAO) {
    const w = this.world;
    const n = face.n;
    const cx = x + n[0], cy = y + n[1], cz = z + n[2]; // 面朝向的空气格
    for (let i = 0; i < 4; i++) {
      const [a, b] = face.t[i];
      // 4 个采样格：c、c+a、c+b、c+a+b
      let sky = 0, blk = 0, cnt = 0;
      let s1 = 0, s2 = 0, cc = 0;
      const cells = [
        [cx, cy, cz, 0],
        [cx + a[0], cy + a[1], cz + a[2], 1],
        [cx + b[0], cy + b[1], cz + b[2], 2],
        [cx + a[0] + b[0], cy + a[1] + b[1], cz + a[2] + b[2], 3],
      ];
      for (const [px, py, pz, which] of cells) {
        const id = py < 0 || py >= WORLD_H
          ? (py < 0 ? 255 : 0)
          : (() => { const v = w.getBlockForMesh(px, py, pz); return v === -1 ? 255 : v; })();
        const op = OPAQUE[id] === 1 || id === 255;
        if (which === 0) {
          sky = w.getLight(px, py, pz, true);
          blk = w.getLight(px, py, pz, false);
          cnt = 1;
          continue;
        }
        if (which === 1) s1 = op ? 1 : 0;
        else if (which === 2) s2 = op ? 1 : 0;
        else cc = op ? 1 : 0;
        if (!op) {
          sky += w.getLight(px, py, pz, true);
          blk += w.getLight(px, py, pz, false);
          cnt++;
        }
      }
      out[i * 2] = sky / cnt / 15;
      out[i * 2 + 1] = blk / cnt / 15;
      outAO[i] = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
    }
  }

  /** 生成分离数组组：solid（含 cutout）与 water */
  build(chunk) {
    const w = this.world;
    const { cx, cz, blocks } = chunk;
    const bx = cx * CHUNK_X, bz = cz * CHUNK_Z;

    const solid = {
      pos: [], nor: [], uv: [], col: [], idx: [],
    };
    const water = {
      pos: [], nor: [], uv: [], col: [], idx: [],
    };

    const light = [0, 0, 0, 0, 0, 0, 0, 0]; // 4 顶点 × (sky, blk)
    const ao = [0, 0, 0, 0];

    const pushQuad = (
      g, verts, n, rect, lights, aos, flip = false
    ) => {
      const base = g.pos.length / 3;
      for (let i = 0; i < 4; i++) {
        const v = verts[i];
        g.pos.push(v[0], v[1], v[2]);
        g.nor.push(n[0], n[1], n[2]);
        const [u0, v0, u1, v1] = rect;
        g.uv.push(
          u0 + FACE_UV[i][0] * (u1 - u0),
          v0 + FACE_UV[i][1] * (v1 - v0)
        );
        const a = aos ? AO_F[aos[i]] : 1;
        g.col.push(lights[i * 2], lights[i * 2 + 1], a);
      }
      // AO 各向异性：按对角线和选择三角剖分，避免插值走样
      if (flip) g.idx.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
      else g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    for (let lx = 0; lx < CHUNK_X; lx++) {
      for (let lz = 0; lz < CHUNK_Z; lz++) {
        const col = (lx * CHUNK_Z + lz) * WORLD_H;
        const wx = bx + lx, wz = bz + lz;
        for (let y = 0; y < WORLD_H; y++) {
          const id = blocks[col + y];
          if (!id) continue;

          /* ---- 交叉面（火把 / 花 / 草丛） ---- */
          if (isCross(id)) {
            const def = BLOCKS[id];
            const rect = this.uvRect(def.tiles.cross);
            const s = w.getLight(wx, y, wz, true) / 15;
            const bl = w.getLight(wx, y, wz, false) / 15;
            const L = [s, bl, s, bl, s, bl, s, bl];
            const X0 = 0.15, X1 = 0.85;
            const quads = [
              [[X0, 0, X0], [X1, 0, X1], [X1, 1, X1], [X0, 1, X0]],
              [[X1, 0, X1], [X0, 0, X0], [X0, 1, X0], [X1, 1, X1]],
              [[X0, 0, X1], [X1, 0, X0], [X1, 1, X0], [X0, 1, X1]],
              [[X1, 0, X0], [X0, 0, X1], [X0, 1, X1], [X1, 1, X0]],
            ];
            for (const q of quads) {
              const verts = q.map((p) => [wx + p[0], y + p[1], wz + p[2]]);
              pushQuad(solid, verts, [0, 1, 0], rect, L, null);
            }
            continue;
          }

          /* ---- 水 ---- */
          if (id === B.water) {
            const above = w.getBlockForMesh(wx, y + 1, wz);
            const topOpen = above === 0;
            const h = topOpen ? 0.875 : 1;
            for (let f = 0; f < 6; f++) {
              const face = FACES[f];
              const nx = wx + face.n[0], ny = y + face.n[1], nz = wz + face.n[2];
              if (ny < 0) continue;
              const nid = ny >= WORLD_H ? 0 : w.getBlockForMesh(nx, ny, nz);
              if (nid === -1 || nid === B.water || (OPAQUE[nid] === 1)) continue;
              // 顶点
              const verts = face.v.map((p) => [
                wx + p[0],
                y + p[1] * h,
                wz + p[2],
              ]);
              // 光照取面朝向格
              const s = w.getLight(nx, Math.max(0, Math.min(WORLD_H - 1, ny)), nz, true) / 15;
              const bl = w.getLight(nx, Math.max(0, Math.min(WORLD_H - 1, ny)), nz, false) / 15;
              const L = [s, bl, s, bl, s, bl, s, bl];
              pushQuad(water, verts, face.n, this.uvRect('water'), L, null);
            }
            continue;
          }

          /* ---- 常规方块 ---- */
          const def = BLOCKS[id];
          const isLeaf = id === B.leaves || id === B.birch_leaves || id === B.spruce_leaves;
          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const nx = wx + face.n[0], ny = y + face.n[1], nz = wz + face.n[2];
            let nid;
            if (ny < 0) nid = B.bedrock;
            else if (ny >= WORLD_H) nid = 0;
            else nid = w.getBlockForMesh(nx, ny, nz);
            if (nid === -1) continue;          // 邻区块未生成：暂不渲染
            if (OPAQUE[nid] === 1) continue;   // 被不透明块挡住
            if (nid === id && !isLeaf) continue; // 同材质连接面（玻璃等）
            if (nid === B.water && !OPAQUE[id]) continue; // 水后同类处理

            // 瓦片：按面选贴图
            const tileName =
              f === 2 ? def.tiles.top : f === 3 ? def.tiles.bottom : def.tiles.side;
            const rect = this.uvRect(tileName);

            this.cornerLight(wx, y, wz, face, light, ao);
            const verts = face.v.map((p) => [wx + p[0], y + p[1], wz + p[2]]);
            // AO 对角翻转判定
            const flip = ao[0] + ao[2] > ao[1] + ao[3];
            pushQuad(solid, verts, face.n, rect, light, ao, flip);
          }
        }
      }
    }

    return { solid, water };
  }

  /** 转为 BufferGeometry 数据（由 chunkview 调 three API 包装） */
  static toGeometryData(g) {
    if (g.idx.length === 0) return null;
    return {
      position: new Float32Array(g.pos),
      normal: new Float32Array(g.nor),
      uv: new Float32Array(g.uv),
      color: new Float32Array(g.col),
      index: g.idx.length > 65535
        ? new Uint32Array(g.idx)
        : new Uint16Array(g.idx),
    };
  }
}

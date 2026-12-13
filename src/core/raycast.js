/**
 * VoxelCraft - 体素射线（Amanatides & Woo DDA）
 * 用于准星指向、放置定位、第三人称相机防穿墙
 */

import { WORLD_H, B } from './blocks.js';
import { isLiquid, isCross } from './blocks.js';

/**
 * @returns {null | {x,y,z, px,py,pz, nx,ny,nz, id, dist}}
 *   x,y,z 命中方块；px.. 面前放置格；nx.. 面法线；dist 距离
 */
export function raycast(world, ox, oy, oz, dx, dy, dz, maxDist = 6, hitLiquid = false) {
  // 归一化
  const len = Math.hypot(dx, dy, dz);
  if (len === 0) return null;
  dx /= len; dy /= len; dz /= len;

  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;

  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

  const boundX = x + (stepX > 0 ? 1 : 0);
  const boundY = y + (stepY > 0 ? 1 : 0);
  const boundZ = z + (stepZ > 0 ? 1 : 0);

  let tMaxX = dx !== 0 ? (boundX - ox) / dx : Infinity;
  let tMaxY = dy !== 0 ? (boundY - oy) / dy : Infinity;
  let tMaxZ = dz !== 0 ? (boundZ - oz) / dz : Infinity;

  let px = x, py = y, pz = z; // 上一个（穿过的）格
  let nx = 0, ny = 0, nz = 0; // 入射面法线
  let t = 0;

  for (let i = 0; i < 256; i++) {
    if (t > maxDist) return null;
    if (y >= 0 && y < WORLD_H) {
      const id = world.getBlock(x, y, z);
      if (
        id > 0 &&
        id !== -1 &&
        (hitLiquid || !isLiquid(id)) // 默认穿过水
      ) {
        return { x, y, z, px, py, pz, nx, ny, nz, id, dist: t };
      }
    }
    px = x; py = y; pz = z;
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      t = tMaxX; x += stepX;
      tMaxX += tDeltaX;
      nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      t = tMaxY; y += stepY;
      tMaxY += tDeltaY;
      nx = 0; ny = -stepY; nz = 0;
    } else {
      t = tMaxZ; z += stepZ;
      tMaxZ += tDeltaZ;
      nx = 0; ny = 0; nz = -stepZ;
    }
  }
  return null;
}

/** 上方是否有遮挡（雨声/雨滴用），返回 true = 有顶 */
export function hasCover(world, x, y, z) {
  for (let yy = y + 1; yy < WORLD_H; yy++) {
    const id = world.getBlock(x, yy, z);
    if (id > 0 && !isCross(id) && id !== B.water) return true;
  }
  return false;
}

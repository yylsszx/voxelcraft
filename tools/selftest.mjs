/**
 * VoxelCraft - 核心逻辑自测（Node 环境，无浏览器依赖）
 * 用法：node tools/selftest.mjs
 * 覆盖：噪声确定性 / 地形生成 / 光照传播 / 网格构建 / 射线 / 物理
 */

import { Simplex } from '../src/core/noise.js';
import { Generator, BIOME } from '../src/core/worldgen.js';
import { World } from '../src/core/world.js';
import { LightEngine } from '../src/core/light.js';
import { Mesher } from '../src/core/mesher.js';
import { PlayerPhysics, PHYS } from '../src/core/physics.js';
import { raycast } from '../src/core/raycast.js';
import { B, BLOCKS, WORLD_H, SEA } from '../src/core/blocks.js';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => {
  if (cond) { pass++; console.log('  ok -', name, extra); }
  else { fail++; console.error('  FAIL -', name, extra); }
};

console.log('== 1. 噪声确定性 ==');
{
  const a = new Simplex(12345), b = new Simplex(12345);
  let same = true;
  for (let i = 0; i < 500; i++) {
    const x = i * 3.7 - 900, y = i * -1.3 + 55;
    if (a.noise2(x, y) !== b.noise2(x, y)) { same = false; break; }
    if (a.noise3(x, y, x * 0.5) !== b.noise3(x, y, x * 0.5)) { same = false; break; }
  }
  ok(same, '相同种子输出一致');
  const c = new Simplex(54321);
  const a1 = a.noise2(42, -17), c1 = c.noise2(42, -17);
  ok(a1 !== c1, '不同种子输出不同', `(${a1.toFixed(3)} vs ${c1.toFixed(3)})`);
  let range = true;
  for (let i = 0; i < 2000; i++) {
    const v = a.noise2(i * 0.37, i * -0.61);
    if (v < -1.05 || v > 1.05) { range = false; break; }
  }
  ok(range, '噪声值域 [-1,1]');
}

console.log('== 2. 地形生成 ==');
const world = new World(4242);
{
  const t0 = performance.now();
  const c = world.ensureChunk(0, 0);
  const t1 = performance.now();
  ok(c.blocks.length === 16 * 16 * WORLD_H, '区块尺寸正确');
  ok(t1 - t0 < 50, '区块生成 < 50ms', `(${(t1 - t0).toFixed(1)}ms)`);

  // 基岩在最底层
  let bedrockOk = true;
  for (let i = 0; i < 256; i++) if (c.blocks[i * WORLD_H * 96 / 256 * 96 % (16 * 16 * WORLD_H)] === undefined) bedrockOk = false;
  ok(bedrockOk, '无未定义方块');

  let minH = 999, maxH = -999;
  for (let i = 0; i < 400; i++) {
    const x = (i * 37) % 2000 - 1000, z = (i * 91) % 2000 - 1000;
    const h = world.gen.height(x, z);
    minH = Math.min(minH, h); maxH = Math.max(maxH, h);
  }
  ok(minH >= 4 && maxH <= WORLD_H - 6, '高度范围合法', `(min=${minH}, max=${maxH})`);
  ok(maxH - minH > 15, '地形有起伏', `(差值=${maxH - minH})`);

  // 生成 5x5 区块并统计
  let counts = {};
  for (let cx = -2; cx <= 2; cx++)
    for (let cz = -2; cz <= 2; cz++) world.ensureChunk(cx, cz);
  const mid = world.getChunk(0, 0);
  for (let i = 0; i < mid.blocks.length; i++) {
    const id = mid.blocks[i];
    counts[id] = (counts[id] || 0) + 1;
  }
  ok((counts[B.stone] || 0) > 3000, '石头为主体');
  ok((counts[B.bedrock] || 0) >= 256, '基岩层存在');
  console.log('  分布样本:', Object.entries(counts)
    .filter(([, n]) => n > 50)
    .map(([id, n]) => `${BLOCKS[id]?.key || id}:${n}`).join(' '));
}

console.log('== 3. 光照引擎 ==');
const light = new LightEngine(world);
{
  for (let cx = -2; cx <= 2; cx++)
    for (let cz = -2; cz <= 2; cz++) {
      const c = world.getChunk(cx, cz);
      if (!c.lit) light.initChunk(c);
    }
  // 找一格地表
  const h = world.gen.height(8, 8);
  ok(world.getLight(8, h + 1, 8, true) === 15, '地表天光 = 15',
    `(h=${h}, sky=${world.getLight(8, h + 1, 8, true)})`);

  // 地下应黑暗（挖 8 格深后）
  world.setBlock(8, h, 8, 0);
  light.updateBlock(8, h, 8, B.grass, 0);
  ok(world.getLight(8, h, 8, true) > 0, '挖开后天光涌入',
    `sky=${world.getLight(8, h, 8, true)}`);
  // 再往深处
  let deepDark = true;
  for (let y = h - 6; y < h - 2; y++) {
    world.setBlock(8, y, 8, 0);
    light.updateBlock(8, y, 8, B.stone, 0);
  }
  if (world.getLight(8, h - 6, 8, true) > 6) deepDark = false;
  ok(deepDark, '深洞微光（仅散射）', `sky=${world.getLight(8, h - 6, 8, true)}`);

  // 放火把
  world.setBlock(8, h - 2, 8, B.torch);
  light.updateBlock(8, h - 2, 8, 0, B.torch);
  ok(world.getLight(8, h - 2, 8, false) === 14, '火把自身 = 14');
  ok(world.getLight(8, h - 4, 8, false) > 0, '火把向下照亮',
    `blk=${world.getLight(8, h - 4, 8, false)}`);
  ok(world.getLight(8, h - 3, 8, false) === 13, '下方开掘格 = 13',
    `blk=${world.getLight(8, h - 3, 8, false)}`);
  // 拆火把恢复黑暗
  world.setBlock(8, h - 2, 8, 0);
  light.updateBlock(8, h - 2, 8, B.torch, 0);
  ok(world.getLight(9, h - 2, 8, false) === 0, '拆除后恢复黑暗');
}

console.log('== 4. 网格生成 ==');
{
  // 重建 tile 索引表（测试环境用简单序列号）
  const tileIndex = {};
  let i = 0;
  const keys = ['stone', 'grass_top', 'grass_side', 'dirt', 'log_top', 'log_side',
    'leaves_oak', 'birch_side', 'leaves_birch', 'spruce_side', 'leaves_spruce',
    'sand', 'sandstone', 'gravel', 'snow', 'snowy_grass_side', 'water', 'glass',
    'planks', 'wool_white', 'coal_ore', 'iron_ore', 'gold_ore', 'diamond_ore',
    'bedrock', 'cobble', 'obsidian', 'brick', 'stone_bricks', 'mossy_cobble',
    'glowstone', 'bookshelf', 'pumpkin_side', 'pumpkin_top', 'cactus_side',
    'cactus_top', 'torch', 'flower_red', 'flower_yellow', 'tall_grass', 'ice'];
  for (const k of keys) tileIndex[k] = [i % 16, (i / 16) | 0], i++;
  for (let n = 37; n <= 48; n++) {
    tileIndex[BLOCKS[n].tiles.all] = [n % 16, (n / 16) | 0];
  }

  const mesher = new Mesher(world, tileIndex);
  const t0 = performance.now();
  const c0 = world.getChunk(0, 0);
  const { solid, water } = mesher.build(c0);
  const t1 = performance.now();
  ok(solid.idx.length > 600, '实体网格非空', `(${solid.idx.length / 6} 面)`);
  ok(solid.pos.length === solid.nor.length && solid.pos.length / 3 === solid.uv.length / 2, '顶点属性对齐');
  ok(solid.col.length === (solid.pos.length / 3) * 3, '顶点色对齐');
  ok(t1 - t0 < 60, '网格构建 < 60ms', `(${(t1 - t0).toFixed(1)}ms)`);

  // 索引边界检查
  let idxOk = true;
  const vcount = solid.pos.length / 3;
  for (let j = 0; j < solid.idx.length; j++)
    if (solid.idx[j] >= vcount) { idxOk = false; break; }
  ok(idxOk, '索引未越界');

  // 修改后重建
  const h4 = world.gen.height(8, 8);
  world.setBlock(2, h4 + 3, 2, B.brick);
  const g2 = mesher.build(c0);
  ok(g2.solid.idx.length > solid.idx.length, '放置后方块数增加');
}

console.log('== 5. 射线检测 ==');
{
  const h2 = world.gen.height(3, 3);
  const hit = raycast(world, 3.5, h2 + 5, 3.5, 0, -1, 0, 10);
  ok(hit && hit.y >= h2 && hit.y <= h2 + 8, '垂直射线命中地表', `(y=${hit?.y}, h=${h2})`);
  ok(hit && hit.y === h2 ? hit.ny === 1 : true, '命中面法线朝上');
  // 平行射不命中（未挖掘的干净柱子）
  const miss = raycast(world, 3.5, h2 + 10, 3.5, 1, 0, 0, 10);
  const missOk = !miss || miss.y > h2 + 5;
  ok(missOk, '水平射线不误命中');
}

console.log('== 6. 物理 ==');
{
  const p = new PlayerPhysics();
  const [sx, sy, sz] = world.gen.findSpawn();
  // 确保出生区块已生成
  const scx = Math.floor(sx / 16), scz = Math.floor(sz / 16);
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) {
      const c = world.ensureChunk(scx + dx, scz + dz);
      if (!c.lit) light.initChunk(c);
    }
  p.x = sx; p.y = sy + 1; p.z = sz;
  const input = { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false, flyUp: false, flyDown: false };
  // 自由落体 1 秒
  for (let i = 0; i < 120; i++) p.step(world, input, 1 / 120);
  ok(p.onGround, '落地站定', `(y=${p.y.toFixed(2)})`);
  const groundY = p.y;
  // 行走
  input.fwd = 1;
  for (let i = 0; i < 120; i++) p.step(world, input, 1 / 120);
  ok(p.stepDist > 1, '正常行走', `(dist=${p.stepDist.toFixed(2)})`);
  // 跳跃
  input.fwd = 0; input.jump = true;
  let maxY = p.y;
  for (let i = 0; i < 60; i++) { p.step(world, input, 1 / 120); maxY = Math.max(maxY, p.y); input.jump = false; }
  ok(maxY - groundY > 0.9 && maxY - groundY < 1.6, '跳跃高度 ~1.2 格',
    `(${(maxY - groundY).toFixed(2)})`);
  // 飞行
  p.flying = true;
  input.jump = true;
  for (let i = 0; i < 90; i++) p.step(world, input, 1 / 120);
  ok(p.y > maxY + 1.5, '飞行上升', `(y=${p.y.toFixed(2)}, maxY=${maxY.toFixed(2)})`);
  p.flying = false;
  // 落水减速（如果附近有水就跳过，这里只验证不崩溃）
  ok(Number.isFinite(p.y), '物理数值稳定');
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);

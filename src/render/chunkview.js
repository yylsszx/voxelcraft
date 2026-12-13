/**
 * VoxelCraft - 区块网格视图
 * 按视野距离调度：生成(ensureChunk) → 光照(initChunk) → 网格(build+上传)，
 * 帧预算分片、脏区优先、超距卸载、加载进度统计
 */

import * as THREE from 'three';
import { Mesher } from '../core/mesher.js';
import { ckey } from '../util.js';

export class ChunkView {
  constructor(scene, world, lightEngine, atlas, renderer) {
    this.scene = scene;
    this.world = world;
    this.light = lightEngine;
    this.renderer = renderer;
    this.mesher = new Mesher(world, atlas.index);
    this.materials = renderer.materials;

    this.renderDist = 6;
    this.meshes = new Map();  // key -> {solid, water}
    this.pendingInit = new Set();
    this.pendingMesh = new Set();
    this.loadingTotal = 0;   // 初始加载总数（供进度条）
    this.loadingDone = 0;

    this._center = null;
    this._spiral = null;    // 预排序偏移表
  }

  /** 以 (cx,cz) 为中心、半径 R 的偏移环（按距离排序） */
  _spiralOffsets(R) {
    if (this._spiral && this._spiralR === R) return this._spiral;
    const list = [];
    for (let dx = -R; dx <= R; dx++)
      for (let dz = -R; dz <= R; dz++) {
        const d = Math.hypot(dx, dz);
        if (d <= R + 0.35) list.push([dx, dz, d]);
      }
    list.sort((a, b) => a[2] - b[2]);
    this._spiral = list;
    this._spiralR = R;
    return list;
  }

  /** 每帧调用：驱动生成/重建，预算 ms */
  update(px, pz, budgetMs = 7, fullSpeed = false) {
    const cx = Math.floor(px / 16), cz = Math.floor(pz / 16);
    const R = this.renderDist;
    const t0 = performance.now();

    if (this._center !== cx + ',' + cz || this._spiralR !== R) {
      this._center = cx + ',' + cz;
      this.loadingTotal = 0;
      // 新的调度集合
      const want = new Set();
      for (const [dx, dz] of this._spiralOffsets(R))
        want.add(ckey(cx + dx, cz + dz));
      // 卸载
      for (const k of this.meshes.keys()) {
        if (!want.has(k)) this._dispose(k);
      }
      for (const k of [...this.pendingInit]) if (!want.has(k)) this.pendingInit.delete(k);
      for (const k of [...this.pendingMesh]) if (!want.has(k)) this.pendingMesh.delete(k);
      // 统计初始加载量
      for (const k of want) {
        if (!this.meshes.has(k)) { this.pendingInit.add(k); this.loadingTotal++; }
      }
    }

    // 1) 生成 + 光照（重活，预算内尽量做）
    for (const k of this.pendingInit) {
      if (!fullSpeed && performance.now() - t0 > budgetMs) break;
      const p = k.split(',');
      const c = this.world.ensureChunk(+p[0], +p[1]);
      this.light.initChunk(c);
      this.pendingInit.delete(k);
      this.pendingMesh.add(k);
      this.loadingDone++;
      if (fullSpeed && performance.now() - t0 > 40) break; // 加载页也分片防卡
    }

    // 2) 脏区块网格重建（含光照改动的）
    for (const c of this.world.chunks.values()) {
      if (c.meshDirty) this.pendingMesh.add(ckey(c.cx, c.cz));
    }
    this.world.dirtyLight.clear();

    // 3) 构建网格（按与中心距离排序，近处优先）
    if (this.pendingMesh.size) {
      const arr = [...this.pendingMesh]
        .map((k) => {
          const [a, b] = k.split(',');
          return [k, +a, +b, Math.hypot(+a - cx, +b - cz)];
        })
        .sort((x, y) => x[3] - y[3]);
      for (const [k, mcx, mcz] of arr) {
        if (!fullSpeed && performance.now() - t0 > budgetMs + 4) break;
        if (fullSpeed && performance.now() - t0 > 46) break;
        const chunk = this.world.chunks.get(k);
        this.pendingMesh.delete(k);
        if (!chunk) continue;
        this._buildMesh(chunk);
      }
    }
  }

  _buildMesh(chunk) {
    chunk.meshDirty = false;
    const k = ckey(chunk.cx, chunk.cz);
    const old = this.meshes.get(k);
    if (old) {
      if (old.solid) {
        this.scene.remove(old.solid);
        old.solid.geometry.dispose();
      }
      if (old.water) {
        this.scene.remove(old.water);
        old.water.geometry.dispose();
      }
    }

    const data = this.mesher.build(chunk);
    const entry = { solid: null, water: null };

    const makeMesh = (g, mat, castShadow, receiveShadow) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(g.color, 3));
      geo.setIndex(new THREE.BufferAttribute(g.index, 1));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      if (castShadow && this.materials.solidDepth) m.customDepthMaterial = this.materials.solidDepth;
      return m;
    };

    const solidG = Mesher.toGeometryData(data.solid);
    if (solidG) {
      entry.solid = makeMesh(solidG, this.materials.solid, true, true);
      this.scene.add(entry.solid);
    }
    const waterG = Mesher.toGeometryData(data.water);
    if (waterG) {
      entry.water = makeMesh(waterG, this.materials.water, false, false);
      entry.water.renderOrder = 2;
      this.scene.add(entry.water);
    }
    this.meshes.set(k, entry);
  }

  _dispose(k) {
    const old = this.meshes.get(k);
    if (!old) return;
    if (old.solid) { this.scene.remove(old.solid); old.solid.geometry.dispose(); }
    if (old.water) { this.scene.remove(old.water); old.water.geometry.dispose(); }
    this.meshes.delete(k);
  }

  get pendingCount() { return this.pendingInit.size + this.pendingMesh.size; }

  dispose() {
    for (const k of [...this.meshes.keys()]) this._dispose(k);
  }
}

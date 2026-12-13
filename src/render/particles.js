/**
 * VoxelCraft - 粒子系统
 * 方块碎裂粒子（InstancedMesh，按方块平均色着色）+ 雨 / 雪（跟随相机柱状区域）
 */

import * as THREE from 'three';
import { clamp } from '../util.js';

const MAX_BLOCK = 220;
const MAX_RAIN = 420;

export class Particles {
  constructor(scene) {
    this.scene = scene;

    /* ---- 碎裂粒子 ---- */
    this.blockMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.095, 0.095, 0.095),
      new THREE.MeshLambertMaterial({ color: 0xffffff }),
      MAX_BLOCK
    );
    this.blockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.blockMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX_BLOCK * 3).fill(1), 3
    );
    this.blockMesh.frustumCulled = false;
    this.blockMesh.count = 0;
    scene.add(this.blockMesh);
    this.pool = []; // {alive, life, x,y,z, vx,vy,vz}
    for (let i = 0; i < MAX_BLOCK; i++) this.pool.push({ alive: false });

    /* ---- 雨 / 雪 ---- */
    this.rainMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.022, 0.46, 0.022),
      new THREE.MeshBasicMaterial({ color: 0x9fb8d4, transparent: true, opacity: 0.55 }),
      MAX_RAIN
    );
    this.rainMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.count = 0;
    this.rainMesh.visible = false;
    scene.add(this.rainMesh);
    this.rain = [];
    for (let i = 0; i < MAX_RAIN; i++) this.rain.push({ x: 0, y: 0, z: 0 });

    this._m = new THREE.Matrix4();
    this._c = new THREE.Color();
    this.mode = 'none'; // none | rain | snow
    this.scale = 1.0;  // 粒子规模（画质设置）
  }

  spawnBurst(x, y, z, colorRGB, count = 16) {
    let spawned = 0;
    const n = Math.round(count * this.scale);
    for (const p of this.pool) {
      if (spawned >= n) break;
      if (p.alive) continue;
      p.alive = true;
      p.life = 0.55 + Math.random() * 0.4;
      p.maxLife = p.life;
      p.x = x + (Math.random() - 0.5) * 0.7;
      p.y = y + (Math.random() - 0.5) * 0.7;
      p.z = z + (Math.random() - 0.5) * 0.7;
      const sp = 1.6 + Math.random() * 2.4;
      const a = Math.random() * Math.PI * 2;
      const up = 2.2 + Math.random() * 3.0;
      p.vx = Math.cos(a) * sp * 0.55;
      p.vy = up;
      p.vz = Math.sin(a) * sp * 0.55;
      p.r = colorRGB[0] * (0.75 + Math.random() * 0.45);
      p.g = colorRGB[1] * (0.75 + Math.random() * 0.45);
      p.b = colorRGB[2] * (0.75 + Math.random() * 0.45);
      spawned++;
    }
  }

  setWeather(mode) {
    this.mode = mode;
    this.rainMesh.visible = mode !== 'none';
    // 改形状：雪 = 小方块，雨 = 长条
    const geo = this.rainMesh.geometry;
    if (mode === 'snow') {
      this.rainMesh.scale.set(2.6, 2.6, 2.6); // 0.022*2.6≈0.06 方块
    } else {
      this.rainMesh.scale.set(1, 1, 1);
    }
    if (mode !== 'none') {
      const count = mode === 'snow' ? Math.round(MAX_RAIN * 0.55 * this.scale)
        : Math.round(MAX_RAIN * this.scale);
      this.rainMesh.count = count;
      for (let i = 0; i < MAX_RAIN; i++) this.rain[i].init = false;
    } else {
      this.rainMesh.count = 0;
    }
  }

  update(dt, camPos, world) {
    /* 碎裂粒子 */
    let idx = 0;
    for (let i = 0; i < this.pool.length && idx < MAX_BLOCK; i++) {
      const p = this.pool[i];
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) { p.alive = false; continue; }
      p.vy -= 17 * dt;
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt, nz = p.z + p.vz * dt;
      // 简单地面碰撞
      const bid = world.getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz));
      if (bid > 0 && bid !== 12) { // 非水则停
        p.vx *= 0.4; p.vz *= 0.4; p.vy = Math.abs(p.vy) < 1 ? 0 : -p.vy * 0.3;
      } else {
        p.x = nx; p.y = ny; p.z = nz;
      }
      const s = clamp(p.life / p.maxLife, 0, 1) * 0.9 + 0.1;
      this._m.makeScale(s, s, s);
      this._m.setPosition(p.x, p.y, p.z);
      this.blockMesh.setMatrixAt(idx, this._m);
      this._c.setRGB(clamp(p.r, 0, 1), clamp(p.g, 0, 1), clamp(p.b, 0, 1));
      this.blockMesh.setColorAt(idx, this._c);
      idx++;
    }
    this.blockMesh.count = idx;
    if (idx) {
      this.blockMesh.instanceMatrix.needsUpdate = true;
      if (this.blockMesh.instanceColor) this.blockMesh.instanceColor.needsUpdate = true;
    }

    /* 雨 / 雪 */
    if (this.mode !== 'none') {
      const snow = this.mode === 'snow';
      const speed = snow ? 2.2 : 19;
      const R = 15;
      for (let i = 0; i < this.rainMesh.count; i++) {
        const d = this.rain[i];
        if (!d.init || d.y < camPos.y - 9) {
          d.init = true;
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * R;
          d.x = camPos.x + Math.cos(a) * r;
          d.z = camPos.z + Math.sin(a) * r;
          d.y = camPos.y + 7 + Math.random() * 6;
          d.sway = Math.random() * Math.PI * 2;
        }
        d.y -= speed * dt;
        d.sway += dt * 2;
        const wx = snow ? d.x + Math.sin(d.sway) * 0.4 : d.x;
        this._m.identity();
        this._m.setPosition(wx, d.y, d.z);
        this.rainMesh.setMatrixAt(i, this._m);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }
  }
}

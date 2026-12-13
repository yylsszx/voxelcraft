/**
 * VoxelCraft - 交互（准星射线 / 破坏 / 放置 / 拾取 / 高亮框）
 */

import * as THREE from 'three';
import { raycast } from '../core/raycast.js';
import { B, BLOCKS, isSolid, isLiquid } from '../core/blocks.js';

const REACH = 6;
const COOLDOWN = 0.22;

export class Interact {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.scene = game.scene;
    this.cd = 0;
    this.cdPlace = 0;
    this.target = null;

    // 高亮框
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.box = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({
        color: 0x0a0a0a, transparent: true, opacity: 0.75,
        depthTest: true,
      })
    );
    this.box.visible = false;
    this.scene.add(this.box);

    // 目标面微光片
    const plane = new THREE.PlaneGeometry(1.002, 1.002);
    this.faceGlow = new THREE.Mesh(
      plane,
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false,
      })
    );
    this.faceGlow.visible = false;
    this.scene.add(this.faceGlow);
  }

  refreshWorld(world) { this.world = world; }

  rayFromCamera() {
    const cam = this.game.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const p = cam.position;
    // 第三人称相机后移，等效延长射程
    const reach = REACH + (this.game.viewMode > 0 ? 4.5 : 0);
    return raycast(this.world, p.x, p.y, p.z, dir.x, dir.y, dir.z, reach);
  }

  update(dt) {
    const st = this.game.controls.state;
    this.cd = Math.max(0, this.cd - dt);
    this.cdPlace = Math.max(0, this.cdPlace - dt);

    this.target = this.rayFromCamera();
    if (this.target) {
      const t = this.target;
      this.box.visible = true;
      this.box.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
      const pulse = 0.62 + Math.sin(performance.now() * 0.006) * 0.12;
      this.box.material.opacity = pulse;
      // 面光片贴到命中面
      const g = this.faceGlow;
      g.visible = true;
      g.position.set(
        t.x + 0.5 + t.nx * 0.5035,
        t.y + 0.5 + t.ny * 0.5035,
        t.z + 0.5 + t.nz * 0.5035
      );
      g.lookAt(
        t.x + 0.5 + t.nx * 2,
        t.y + 0.5 + t.ny * 2,
        t.z + 0.5 + t.nz * 2
      );
    } else {
      this.box.visible = false;
      this.faceGlow.visible = false;
    }

    // 破坏（长按连发）
    if (st.attack && this.target && this.cd <= 0) {
      this.cd = COOLDOWN;
      this.breakBlock(this.target);
    }
    // 放置（长按连发；触屏单击由 state.place 一次性触发）
    if (st.place && this.cdPlace <= 0) {
      this.cdPlace = COOLDOWN;
      this.placeBlock();
      if (this.game.controls.touchMode) st.place = false;
    }
  }

  breakBlock(t) {
    const id = this.world.getBlock(t.x, t.y, t.z);
    if (id <= 0) return;
    if (id === B.bedrock) return; // 基岩不可破坏
    const def = BLOCKS[id];
    this.world.setBlock(t.x, t.y, t.z, 0);
    this.game.lightEngine.updateBlock(t.x, t.y, t.z, id, 0);
    this.game.particles.spawnBurst(
      t.x + 0.5, t.y + 0.5, t.z + 0.5,
      this.game.atlas.avgColorOf(id), 15
    );
    this.game.audio.playBreak(def.sound);
  }

  placeBlock() {
    const t = this.target;
    if (!t) return;
    const id = this.game.hud.selectedBlock();
    if (!id) return;
    const def = BLOCKS[id];

    // 目标格：可替换（草丛/水）则直接替换，否则用命中面外侧格
    const cur = this.world.getBlock(t.x, t.y, t.z);
    const curDef = BLOCKS[cur];
    let px = t.x, py = t.y, pz = t.z;
    if (!(curDef && curDef.replaceable)) {
      px = t.px; py = t.py; pz = t.pz;
    }
    // 越界
    if (py < 0 || py >= 96) return;
    const at = this.world.getBlock(px, py, pz);
    if (at !== 0 && !(BLOCKS[at] && BLOCKS[at].replaceable)) return;

    // 不能把实体方块放进自己身体里
    if (isSolid(id) && this.game.player.intersectsBlock(px, py, pz)) return;

    this.world.setBlock(px, py, pz, id);
    this.game.lightEngine.updateBlock(px, py, pz, at || 0, id);
    this.game.audio.playPlace(def.sound);
  }

  pickBlock() {
    const t = this.target;
    if (!t) return;
    const id = this.world.getBlock(t.x, t.y, t.z);
    if (!id) return;
    this.game.hud.pickIntoHotbar(id);
    this.game.audio.playUI();
  }
}

/**
 * VoxelCraft - 玩家化身（第三人称）
 * 原创设计：青绿上衣 / 藏蓝长裤 / 背包细节，方块小人，行走摆臂动画
 */

import * as THREE from 'three';
import { clamp, lerp } from '../util.js';

function box(w, h, d, color) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  m.castShadow = true;
  return m;
}

export class Avatar {
  constructor(scene) {
    this.group = new THREE.Group();

    const SKIN = 0xe8b48c, SHIRT = 0x2e9e8f, PANTS = 0x2c3a56, HAIR = 0x4a3324, SHOE = 0x3a2e26;

    this.head = new THREE.Group();
    const headBox = box(0.5, 0.5, 0.5, SKIN);
    this.head.add(headBox);
    const hair = box(0.52, 0.16, 0.52, HAIR);
    hair.position.y = 0.2;
    this.head.add(hair);
    // 眼睛（正面 -Z）
    const eyeL = box(0.07, 0.09, 0.02, 0x203040);
    eyeL.position.set(-0.11, 0.03, -0.255);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    this.head.add(eyeL, eyeR);
    this.head.position.y = 1.45;
    this.group.add(this.head);

    this.body = box(0.5, 0.68, 0.26, SHIRT);
    this.body.position.y = 0.86;
    this.group.add(this.body);
    // 背包
    const bag = box(0.34, 0.42, 0.12, 0x8a6a3f);
    bag.position.set(0, 0.92, 0.2);
    this.group.add(bag);

    this.armL = new THREE.Group();
    this.armR = new THREE.Group();
    const armGeo = box(0.2, 0.6, 0.2, SHIRT);
    const handL = box(0.2, 0.14, 0.2, SKIN);
    handL.position.y = -0.34;
    const armL2 = armGeo.clone();
    armL2.position.y = -0.05;
    this.armL.add(armL2, handL);
    this.armR.add(armGeo, handL.clone());
    this.armL.position.set(-0.36, 1.16, 0);
    this.armR.position.set(0.36, 1.16, 0);
    this.group.add(this.armL, this.armR);

    this.legL = new THREE.Group();
    this.legR = new THREE.Group();
    const leg = box(0.22, 0.52, 0.22, PANTS);
    leg.position.y = -0.26;
    const shoe = box(0.24, 0.12, 0.28, SHOE);
    shoe.position.set(0, -0.56, -0.03);
    this.legL.add(leg.clone(), shoe.clone());
    this.legR.add(leg, shoe);
    this.legL.position.set(-0.13, 0.52, 0);
    this.legR.position.set(0.13, 0.52, 0);
    this.group.add(this.legL, this.legR);

    this.group.visible = false;
    scene.add(this.group);

    this.walkPhase = 0;
    this.swing = 0;
  }

  /**
   * @param player PlayerPhysics
   * @param dt
   * @param visible 第三人称时为 true
   */
  update(player, dt, visible) {
    this.group.visible = visible;
    if (!visible) return;
    this.group.position.set(player.x, player.y, player.z);
    this.group.rotation.y = player.yaw; // 模型正面（局部 -Z）对齐物理前方

    const speed = Math.hypot(player.vx, player.vz);
    if (player.onGround || player.flying) this.walkPhase += speed * dt * 2.4;

    const swing = Math.sin(this.walkPhase) * clamp(speed / 4.5, 0, 1) * 0.75;
    this.armL.rotation.x = swing;
    this.armR.rotation.x = -swing;
    this.legL.rotation.x = -swing;
    this.legR.rotation.x = swing;

    // 飞行时手臂微抬
    if (player.flying) {
      this.armL.rotation.z = lerp(this.armL.rotation.z, 0.5, 0.15);
      this.armR.rotation.z = lerp(this.armR.rotation.z, -0.5, 0.15);
    } else {
      this.armL.rotation.z = lerp(this.armL.rotation.z, 0, 0.15);
      this.armR.rotation.z = lerp(this.armR.rotation.z, 0, 0.15);
    }

    this.head.rotation.x = clamp(-player.pitch, -1.2, 1.2);
  }
}

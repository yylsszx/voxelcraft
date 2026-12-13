/**
 * VoxelCraft - 玩家物理
 * AABB 体素碰撞（逐轴扫描）、重力/跳跃、疾跑、潜行护栏（不会掉出方块边缘）、
 * 飞行（平滑加减速）、游泳浮力、土狼时间 + 跳跃缓冲（精细手感）
 */

import { WORLD_H, B, isSolid } from './blocks.js';

export const PHYS = {
  WALK: 4.32,
  SPRINT: 5.62,
  SNEAK: 1.32,
  FLY: 10.8,
  FLY_SPRINT: 16.5,
  SWIM: 2.35,
  JUMP_V: 8.9,
  GRAVITY: 30.5,
  TERMINAL: 62,
  WATER_G: 5.2,
  WATER_TERMINAL: 3.2,
  ACCEL_GROUND: 42,
  ACCEL_AIR: 11,
  ACCEL_FLY: 38,
  DRAG_FLY: 5.2,
  COYOTE: 0.09,
  JUMP_BUFFER: 0.11,
};

export class PlayerPhysics {
  constructor() {
    this.x = 0; this.y = 80; this.z = 0;   // 脚底中心
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0;       // 弧度，0 = -Z
    this.pitch = 0;
    this.w = 0.3;       // 半宽
    this.h = 1.8;
    this.eyeStand = 1.62;
    this.eyeSneak = 1.32;
    this.onGround = false;
    this.flying = false;
    this.sneaking = false;
    this.sprinting = false;
    this.inWater = false;
    this.headInWater = false;
    this.coyote = 0;
    this.jumpBuf = 0;
    this.stepDist = 0;    // 脚步声累计
    this.fallSpeed = 0;   // 落地检测
    this._landedV = 0;
  }

  get eyeY() { return this.y + (this.sneaking ? this.eyeSneak : this.eyeStand); }

  /** 眼睛位置（供相机） */
  eyePos() { return [this.x, this.eyeY, this.z]; }

  serialize() {
    return {
      x: +this.x.toFixed(3), y: +this.y.toFixed(3), z: +this.z.toFixed(3),
      yaw: +this.yaw.toFixed(4), pitch: +this.pitch.toFixed(4),
      fly: this.flying,
    };
  }

  deserialize(d) {
    if (!d) return;
    this.x = +d.x || 0; this.y = +d.y || 80; this.z = +d.z || 0;
    this.yaw = +d.yaw || 0; this.pitch = +d.pitch || 0;
    this.flying = !!d.fly;
  }

  /** 当前格是否在水中（脚/身体） */
  probeWater(world) {
    const bx = Math.floor(this.x), bz = Math.floor(this.z);
    const body = world.getBlock(bx, Math.floor(this.y + 0.4), bz);
    const head = world.getBlock(bx, Math.floor(this.y + 1.5), bz);
    this.inWater = body === B.water;
    this.headInWater = head === B.water;
  }

  /** 玩家 AABB 是否与指定方块格重叠（放置校验） */
  intersectsBlock(bx, by, bz) {
    return (
      this.x + this.w > bx && this.x - this.w < bx + 1 &&
      this.y + this.h > by && this.y < by + 1 &&
      this.z + this.w > bz && this.z - this.w < bz + 1
    );
  }

  /**
   * 单步推进
   * @param input {fwd, strafe, jump, sneak, sprint, flyUp, flyDown}
   */
  step(world, input, dt) {
    this.probeWater(world);
    this._landedV = 0;
    this.coyote = Math.max(0, this.coyote - dt);
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (input.jump) this.jumpBuf = PHYS.JUMP_BUFFER;

    // ---- 期望水平速度 ----
    let speed = PHYS.WALK;
    if (this.flying) speed = this.sprinting ? PHYS.FLY_SPRINT : PHYS.FLY;
    else if (this.inWater) speed = PHYS.SWIM;
    else if (this.sneaking) speed = PHYS.SNEAK;
    else if (this.sprinting) speed = PHYS.SPRINT;

    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    // yaw=0 面向 -Z；fwd 前进方向
    let wx = (-sy * input.fwd + cy * input.strafe) * speed;
    let wz = (-cy * input.fwd - sy * input.strafe) * speed;

    // ---- 水平加速度 ----
    const accel = this.flying ? PHYS.ACCEL_FLY
      : this.onGround ? PHYS.ACCEL_GROUND : PHYS.ACCEL_AIR;
    const k = 1 - Math.exp(-accel * dt / Math.max(speed, 0.01));
    this.vx += (wx - this.vx) * k;
    this.vz += (wz - this.vz) * k;

    // ---- 垂直 ----
    if (this.flying) {
      let vy = 0;
      if (input.jump || input.flyUp) vy += PHYS.FLY;
      if (input.sneak || input.flyDown) vy -= PHYS.FLY;
      const kv = 1 - Math.exp(-PHYS.ACCEL_FLY * dt / PHYS.FLY);
      this.vy += (vy - this.vy) * kv;
    } else if (this.inWater) {
      if (input.jump) this.vy = Math.min(this.vy + 24 * dt, 3.6);
      else this.vy = Math.max(this.vy - PHYS.WATER_G * dt, -PHYS.WATER_TERMINAL);
    } else {
      if (this.jumpBuf > 0 && (this.onGround || this.coyote > 0)) {
        this.vy = PHYS.JUMP_V;
        this.onGround = false;
        this.coyote = 0;
        this.jumpBuf = 0;
      }
      this.vy = Math.max(this.vy - PHYS.GRAVITY * dt, -PHYS.TERMINAL);
    }

    // ---- 位移与碰撞（子步进防穿透） ----
    const maxDisp = Math.max(
      Math.abs(this.vx), Math.abs(this.vy), Math.abs(this.vz)
    ) * dt;
    const n = Math.min(8, Math.max(1, Math.ceil(maxDisp / 0.35)));
    const sdt = dt / n;

    let grounded = false;
    for (let s = 0; s < n; s++) {
      // 潜行护栏：贴边时不下坠
      const guardX = this.onGround && this.sneaking && !this.flying
        ? this.guardAxis(world, this.vx * sdt, 0) : true;
      const guardZ = this.onGround && this.sneaking && !this.flying
        ? this.guardAxis(world, this.vz * sdt, 1) : true;

      if (guardX) this.moveAxis(world, this.vx * sdt, 0);
      else this.vx = 0;
      if (guardZ) this.moveAxis(world, this.vz * sdt, 1);
      else this.vz = 0;
      const beforeVy = this.vy;
      this.moveAxis(world, this.vy * sdt, 2, () => {
        if (beforeVy < 0) { this._landedV = beforeVy; grounded = true; }
        if (beforeVy > 0) this.vy = 0; // 顶头
      });
    }

    if (grounded) {
      this.onGround = true;
      this.fallSpeed = 0;
    } else {
      if (this.onGround) this.coyote = PHYS.COYOTE;
      this.onGround = false;
      this.fallSpeed = Math.max(this.fallSpeed, -this.vy);
    }

    // 脚步声距离
    if (this.onGround || this.flying) {
      this.stepDist += Math.hypot(this.vx, this.vz) * dt;
    }
  }

  /** 潜行护栏：检查移动后脚下是否仍有支撑 */
  guardAxis(world, disp, axis /* 0=x 1=z */) {
    if (disp === 0) return true;
    const nx = axis === 0 ? this.x + disp : this.x;
    const nz = axis === 1 ? this.z + disp : this.z;
    // 脚下 0.06 以下范围内四角是否有实体
    const corners = [
      [nx - this.w, nz - this.w], [nx + this.w, nz - this.w],
      [nx - this.w, nz + this.w], [nx + this.w, nz + this.w],
    ];
    const fy = Math.floor(this.y - 0.06);
    for (const [cx, cz] of corners) {
      const id = world.getBlock(Math.floor(cx), fy, Math.floor(cz));
      if (id > 0 && isSolid(id)) return true;
    }
    return false;
  }

  /** 单轴移动 + 体素碰撞 */
  moveAxis(world, disp, axis, onHit) {
    if (disp === 0) return;
    const pos = axis === 0 ? 'x' : axis === 1 ? 'z' : 'y';
    let np = this[pos] + disp;

    if (axis === 2) {
      // 垂直：检查头顶/脚底
      if (disp > 0) {
        const top = np + this.h;
        const bx = Math.floor(this.x - this.w), bx2 = Math.floor(this.x + this.w);
        const bz = Math.floor(this.z - this.w), bz2 = Math.floor(this.z + this.w);
        for (let x = bx; x <= bx2; x++)
          for (let z = bz; z <= bz2; z++) {
            const id = world.getBlock(x, Math.floor(top - 1e-4), z);
            if (id > 0 && isSolid(id)) {
              np = Math.floor(top - 1e-4) - this.h - 1e-4;
              if (onHit) onHit();
              break;
            }
          }
        // 出界上界
        if (np > WORLD_H - this.h) np = WORLD_H - this.h;
      } else {
        const foot = np;
        const bx = Math.floor(this.x - this.w), bx2 = Math.floor(this.x + this.w);
        const bz = Math.floor(this.z - this.w), bz2 = Math.floor(this.z + this.w);
        for (let x = bx; x <= bx2; x++)
          for (let z = bz; z <= bz2; z++) {
            const id = world.getBlock(x, Math.floor(foot), z);
            if (id > 0 && isSolid(id)) {
              np = Math.floor(foot) + 1;
              if (onHit) onHit();
              break;
            }
          }
        if (np < -10) { np = -10; } // 掉出世界兜底
      }
      this.y = np;
      return;
    }

    // 水平：AABB 高度范围扫描
    const y0 = Math.floor(this.y + 0.001);
    const y1 = Math.floor(this.y + this.h - 0.001);
    const w = this.w;
    const cx = axis === 0 ? np : this.x;
    const cz = axis === 1 ? np : this.z;
    const minX = Math.floor(cx - w), maxX = Math.floor(cx + w);
    const minZ = Math.floor(cz - w), maxZ = Math.floor(cz + w);

    let clamped = false;
    for (let y = y0; y <= y1; y++)
      for (let x = minX; x <= maxX; x++)
        for (let z = minZ; z <= maxZ; z++) {
          const id = world.getBlock(x, y, z);
          if (id > 0 && isSolid(id)) {
            let cand;
            if (axis === 0) {
              cand = disp > 0 ? x - w - 1e-4 : x + 1 + w + 1e-4;
            } else {
              cand = disp > 0 ? z - w - 1e-4 : z + 1 + w + 1e-4;
            }
            // 取最紧的碰撞面
            if (!clamped) { np = cand; clamped = true; }
            else np = disp > 0 ? Math.min(np, cand) : Math.max(np, cand);
          }
        }
    this[pos] = np;
  }
}

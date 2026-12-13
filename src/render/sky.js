/**
 * VoxelCraft - 天空与大气
 * 渐变穹顶（着色器）/ 太阳眩光 / 月亮 / 星空 / 漂移云层 /
 * 昼夜色彩关键帧 / 动态太阳+月影 / 雨雪天氛围 / 闪电
 */

import * as THREE from 'three';
import { Simplex } from '../core/noise.js';
import { clamp, lerp, smoothstep } from '../util.js';

const DOME_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const DOME_FRAG = /* glsl */`
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uFlash;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = pow(clamp(d.y, 0.0, 1.0), 0.62);
  vec3 col = mix(uHorizon, uTop, h);
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(sd, 260.0) * 1.35 + pow(sd, 28.0) * 0.22);
  col += vec3(1.0) * uFlash * 0.8;
  gl_FragColor = vec4(col, 1.0);
}`;

/* 昼夜关键帧（按太阳仰角插值） */
const KEY = {
  day: {
    top: [0.27, 0.52, 0.86], horizon: [0.66, 0.79, 0.91],
    sun: [1.0, 0.98, 0.92], sunI: 2.7, hemi: 0.85, amb: 0.32,
    skyLight: [1, 1, 1], cloud: [1, 1, 1],
  },
  sunset: {
    top: [0.19, 0.26, 0.48], horizon: [1.0, 0.62, 0.38],
    sun: [1.0, 0.6, 0.28], sunI: 1.5, hemi: 0.5, amb: 0.24,
    skyLight: [0.78, 0.66, 0.6], cloud: [1.0, 0.82, 0.72],
  },
  night: {
    top: [0.016, 0.03, 0.065], horizon: [0.05, 0.08, 0.14],
    sun: [0.55, 0.62, 0.9], sunI: 0.34, hemi: 0.2, amb: 0.1,
    skyLight: [0.10, 0.12, 0.21], cloud: [0.16, 0.2, 0.3],
  },
};

const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.flash = 0;
    this.lightningTimer = 0;

    /* ---- 穹顶 ---- */
    this.domeMat = new THREE.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0.27, 0.52, 0.86) },
        uHorizon: { value: new THREE.Color(0.66, 0.79, 0.91) },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunCol: { value: new THREE.Color(1, 1, 1) },
        uFlash: { value: 0 },
      },
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(820, 48, 24), this.domeMat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    /* ---- 星空 ---- */
    const starGeo = new THREE.BufferGeometry();
    {
      const N = 900;
      const pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        // 均匀球面
        const u = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        pos[i * 3] = Math.cos(a) * r * 770;
        pos[i * 3 + 1] = Math.abs(u) * 770; // 只在上半球
        pos[i * 3 + 2] = Math.sin(a) * r * 770;
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    }
    this.starMat = new THREE.PointsMaterial({
      color: 0xffffff, size: 1.7, sizeAttenuation: false,
      transparent: true, opacity: 0, depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    /* ---- 月亮 ---- */
    const moonTex = this._moonTexture();
    this.moonMat = new THREE.SpriteMaterial({
      map: moonTex, transparent: true, opacity: 0, depthWrite: false,
    });
    this.moon = new THREE.Sprite(this.moonMat);
    this.moon.scale.set(52, 52, 1);
    this.moon.renderOrder = -8;
    scene.add(this.moon);

    /* ---- 云层 ---- */
    this.cloudTex = this._cloudTexture();
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: this.cloudTex, transparent: true, opacity: 0.55,
      depthWrite: false, fog: true,
    });
    this.clouds = new THREE.Mesh(
      new THREE.PlaneGeometry(1050, 1050),
      this.cloudMat
    );
    this.clouds.rotation.x = -Math.PI / 2;
    this.clouds.position.y = 118;
    this.clouds.renderOrder = -5;
    this.clouds.frustumCulled = false;
    scene.add(this.clouds);

    /* ---- 灯光 ---- */
    this.sun = new THREE.DirectionalLight(0xffffff, 2.7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 420;
    this.sun.shadow.camera.left = -48;
    this.sun.shadow.camera.right = 48;
    this.sun.shadow.camera.top = 48;
    this.sun.shadow.camera.bottom = -48;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.02;
    this.sunTarget = new THREE.Object3D();
    scene.add(this.sunTarget);
    this.sun.target = this.sunTarget;
    scene.add(this.sun);

    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a4a3a, 0.85);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.3);
    scene.add(this.ambient);

    this.fog = new THREE.Fog(0xaecbe8, 50, 140);
    scene.fog = this.fog;

    this._cloudTime = 0;
    this.onLightning = null; // 闪电回调（音效）
  }

  _moonTexture() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(64, 64, 30, 64, 64, 62);
    g.addColorStop(0, 'rgba(228,232,240,1)');
    g.addColorStop(0.78, 'rgba(212,218,230,1)');
    g.addColorStop(0.92, 'rgba(190,198,216,0.55)');
    g.addColorStop(1, 'rgba(190,198,216,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(64, 64, 62, 0, Math.PI * 2);
    c.fill();
    // 环形山
    c.fillStyle = 'rgba(150,158,178,0.6)';
    for (const [x, y, r] of [[48, 52, 9], [76, 70, 12], [58, 82, 6], [82, 44, 7]])
      c.beginPath(), c.arc(x, y, r, 0, Math.PI * 2), c.fill();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _cloudTexture() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    const n = new Simplex(9527);
    const img = c.createImageData(256, 256);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const v = n.fbm2(x / 26, y / 26, 4) * 0.5 + 0.5;
        const a = smoothstep(0.56, 0.78, v);
        const i = (y * 256 + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = a * 255;
      }
    c.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** 主更新 */
  update(dt, { dayT, weather, playerPos, renderDist, underwater = 0, elapsed = 0 }) {
    // --- 太阳方向 ---
    const th = dayT * Math.PI * 2;
    const sx = Math.cos(th), sy = Math.sin(th);
    this.sunDir.set(sx, sy, 0.26).normalize();
    const e = sy; // 仰角近似

    // --- 关键帧混合 ---
    let top, hor, sunC, sunI, hemiI, ambI, skyL, cloudC;
    if (e >= 0.32) {
      ({ top, horizon: hor, sun: sunC, sunI, hemi: hemiI, amb: ambI, skyLight: skyL, cloud: cloudC } = KEY.day);
    } else if (e >= -0.06) {
      const t = smoothstep(0.32, -0.06, e);
      top = mix3(KEY.day.top, KEY.sunset.top, t);
      hor = mix3(KEY.day.horizon, KEY.sunset.horizon, t);
      sunC = mix3(KEY.day.sun, KEY.sunset.sun, t);
      sunI = lerp(KEY.day.sunI, KEY.sunset.sunI, t);
      hemiI = lerp(KEY.day.hemi, KEY.sunset.hemi, t);
      ambI = lerp(KEY.day.amb, KEY.sunset.amb, t);
      skyL = mix3(KEY.day.skyLight, KEY.sunset.skyLight, t);
      cloudC = mix3(KEY.day.cloud, KEY.sunset.cloud, t);
    } else {
      const t = smoothstep(-0.06, -0.2, e);
      top = mix3(KEY.sunset.top, KEY.night.top, t);
      hor = mix3(KEY.sunset.horizon, KEY.night.horizon, t);
      sunC = mix3(KEY.sunset.sun, KEY.night.sun, t);
      sunI = lerp(KEY.sunset.sunI, KEY.night.sunI, t);
      hemiI = lerp(KEY.sunset.hemi, KEY.night.hemi, t);
      ambI = lerp(KEY.sunset.amb, KEY.night.amb, t);
      skyL = mix3(KEY.sunset.skyLight, KEY.night.skyLight, t);
      cloudC = mix3(KEY.sunset.cloud, KEY.night.cloud, t);
    }

    // --- 雨雪天氛围 ---
    const raining = weather !== 'clear';
    if (raining) {
      const k = 0.62;
      top = top.map((v) => v * k);
      hor = hor.map((v) => v * k);
      sunI *= 0.42;
      hemiI *= 0.8;
      skyL = skyL.map((v) => v * 0.72);
      cloudC = cloudC.map((v) => v * 0.7);
    }

    const night = smoothstep(0.02, -0.14, e) * (raining ? 0.4 : 1);

    // --- 穹顶 & 星月 ---
    this.dome.position.copy(playerPos);
    this.domeMat.uniforms.uTop.value.setRGB(...top);
    this.domeMat.uniforms.uHorizon.value.setRGB(...hor);
    this.domeMat.uniforms.uSunDir.value.copy(this.sunDir);
    this.domeMat.uniforms.uSunCol.value.setRGB(
      sunC[0] * sunI * 0.4, sunC[1] * sunI * 0.4, sunC[2] * sunI * 0.4
    );
    this.domeMat.uniforms.uFlash.value = this.flash;

    this.stars.position.copy(playerPos);
    this.stars.rotation.y = elapsed * 0.004;
    this.starMat.opacity = night * (raining ? 0.25 : 0.95);

    this.moon.position.set(
      playerPos.x - this.sunDir.x * 700,
      playerPos.y - this.sunDir.y * 700,
      playerPos.z - this.sunDir.z * 700
    );
    this.moonMat.opacity = night;

    // --- 云 ---
    this._cloudTime += dt;
    this.clouds.position.x = playerPos.x;
    this.clouds.position.z = playerPos.z;
    this.clouds.visible = true;
    const drift = 6.5;
    this.cloudTex.offset.set(
      (playerPos.x + this._cloudTime * drift) / 1050,
      -playerPos.z / 1050
    );
    this.cloudMat.color.setRGB(...cloudC);
    this.cloudMat.opacity = raining ? 0.78 : 0.55;

    // --- 太阳光 / 月影 ---
    const isDay = e > -0.04;
    const lightDir = isDay ? this.sunDir : this.sunDir.clone().multiplyScalar(-1);
    this.sun.position.set(
      playerPos.x + lightDir.x * 150,
      playerPos.y + lightDir.y * 150,
      playerPos.z + lightDir.z * 150
    );
    this.sunTarget.position.copy(playerPos);
    this.sun.color.setRGB(...sunC);
    this.sun.intensity = isDay ? sunI : Math.max(sunI, 0.34);
    this.sun.castShadow = this.renderer.renderer.shadowMap.enabled;

    this.hemi.intensity = hemiI;
    this.ambient.intensity = ambI;

    // --- 雾 ---
    const far = renderDist * 16 * 0.95;
    const near = far * (raining ? 0.32 : 0.45);
    this.fog.near = near;
    this.fog.far = far * (raining ? 0.75 : 1);
    const fogC = hor;
    if (underwater > 0) {
      this.fog.color.setRGB(
        lerp(fogC[0], 0.05, underwater),
        lerp(fogC[1], 0.22, underwater),
        lerp(fogC[2], 0.42, underwater)
      );
      this.fog.near = 2;
      this.fog.far = lerp(far, 26, underwater);
    } else {
      this.fog.color.setRGB(...fogC);
    }

    // --- 体素天光颜色（驱动材质 uniform）---
    const u = this.renderer.uniforms.uSkyLight;
    u.value.setRGB(...skyL);

    // --- 闪电 ---
    this.flash *= Math.exp(-9 * dt);
    if (this.lightningTimer > 0) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) this._strike();
    }
  }

  _strike() {
    this.flash = 1;
    this.lightningTimer = 4 + Math.random() * 9;
    if (this.onLightning) this.onLightning();
  }

  startStorm() {
    if (this.lightningTimer <= 0) this.lightningTimer = 3 + Math.random() * 6;
  }
}

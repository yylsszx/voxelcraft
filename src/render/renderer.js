/**
 * VoxelCraft - 渲染器与材质
 * 体素光照着色（顶点色三通道：天光/光源/AO 映射进 Lambert）、
 * 水面波动、阴影、泛光（高/极高画质）、画质预设
 */

import * as THREE from 'three';
import { EffectComposer } from '../../vendor/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../vendor/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/postprocessing/OutputPass.js';

export const QUALITY_PRESETS = {
  low:    { pixelRatio: 1,    shadows: false, shadowRes: 0,    renderDist: 3, clouds: false, bloom: false, particles: 0.4 },
  medium: { pixelRatio: 1.5,  shadows: true,  shadowRes: 1024, renderDist: 4, clouds: true,  bloom: false, particles: 0.7 },
  high:   { pixelRatio: 2,    shadows: true,  shadowRes: 2048, renderDist: 6, clouds: true,  bloom: true,  particles: 1.0 },
  ultra:  { pixelRatio: 2,    shadows: true,  shadowRes: 4096, renderDist: 8, clouds: true,  bloom: true,  particles: 1.5 },
};

/** 体素光照着色注入（Lambert 顶点色三通道：R=天光 G=光源 B=AO）
 *  在 lights_fragment_end 之后：直接/间接光分别乘以体素光与 AO，
 *  光源通道额外叠加自发光贡献（夜间火把可见的关键） */
const VOXEL_LIGHTS = /* glsl */`
#include <lights_fragment_end>
vec3 vcSky = vec3( vColor.r ) * uSkyLight;
vec3 vcBlock = vec3( vColor.g ) * uBlockLight;
vec3 vcMax = max( vcSky, vcBlock );
float vcAO = vColor.b;
reflectedLight.directDiffuse   *= vcMax * vcAO;
reflectedLight.indirectDiffuse *= vcMax * vcAO;
reflectedLight.indirectDiffuse += diffuseColor.rgb * vcBlock * 1.22;
`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.08, 1000);

    // 共享 uniforms（sky.js 每帧更新）
    this.uniforms = {
      uSkyLight: { value: new THREE.Color(1, 1, 1) },
      uBlockLight: { value: new THREE.Color(1.0, 0.86, 0.62) },
      uTime: { value: 0 },
    };

    this._materials = null;
    this.composer = null;
    this.bloomPass = null;
    this.bloomEnabled = false;
    this._pixelRatioCap = 2;
  }

  /** 生成体素 / 水材质（需 atlas 纹理） */
  buildMaterials(atlasTexture) {
    const self = this;
    const patchVoxel = (shader) => {
      shader.uniforms.uSkyLight = self.uniforms.uSkyLight;
      shader.uniforms.uBlockLight = self.uniforms.uBlockLight;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSkyLight;\nuniform vec3 uBlockLight;')
        .replace('#include <color_fragment>', '/* 体素光通道在 lights_fragment_end 处理 */')
        .replace('#include <lights_fragment_end>', VOXEL_LIGHTS);
    };

    const solid = new THREE.MeshLambertMaterial({
      map: atlasTexture,
      vertexColors: true,
      alphaTest: 0.4,
    });
    solid.onBeforeCompile = patchVoxel;

    // 阴影也要带 alphaTest（树叶镂空阴影）
    const solidDepth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: atlasTexture,
      alphaTest: 0.4,
    });

    const water = new THREE.MeshLambertMaterial({
      map: atlasTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    water.onBeforeCompile = (shader) => {
      patchVoxel(shader);
      shader.uniforms.uTime = self.uniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float wv = sin(uTime * 1.7 + transformed.x * 0.9 + transformed.z * 0.7)
                   * 0.045;
           transformed.y += wv;`
        );
    };

    this._materials = { solid, solidDepth, water };
    return this._materials;
  }

  get materials() { return this._materials; }

  setupBloom() {
    if (this.composer) return;
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.x, size.y),
      0.22,   // strength：克制的微光
      0.55,   // radius
      0.86    // threshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  setBloom(on) {
    if (on && !this.composer) this.setupBloom();
    this.bloomEnabled = on && !!this.composer;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this._pixelRatioCap));
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
  }

  setPixelRatioCap(cap) {
    this._pixelRatioCap = cap;
    this.resize();
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  render(dt) {
    this.uniforms.uTime.value += dt;
    if (this.bloomEnabled && this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  get info() {
    const i = this.renderer.info;
    return {
      calls: i.render.calls,
      triangles: i.render.triangles,
      geometries: i.memory.geometries,
      textures: i.memory.textures,
      fps: this._fps,
    };
  }
}

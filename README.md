# VoxelCraft 体素世界

**完全原创的网页体素沙盒游戏** —— 无限地形、体素光照引擎、实时软阴影、昼夜循环、天气系统、
跨设备云同步、离线可玩。所有纹理 / 音效 / 音乐均由程序实时生成，不包含任何
Minecraft（我的世界）版权素材，仅向其开创的玩法类型致敬。

[Cloudflare 官方部署](https://voxelcraft-j8b.pages.dev) · [备用在线试玩](https://voxelcraft-wlt3.zai.site) · [English intro below](#-english-intro)

| 主菜单 | 白天探索 | 夜晚火把光 |
|:---:|:---:|:---:|
| ![主菜单](docs/screenshots/menu.jpg) | ![白天](docs/screenshots/gameplay.jpg) | ![夜晚火把](docs/screenshots/night.jpg) |

| 第一人称 | 方块库 |
|:---:|:---:|
| ![第一人称](docs/screenshots/first-person.jpg) | ![方块库](docs/screenshots/inventory.jpg) |

---

## 特性一览

| 系统 | 说明 |
| --- | --- |
| 无限世界 | 种子化 Simplex 噪声地形：平原 / 森林 / 沙漠 / 雪原 / 山地 / 海洋六种生物群系，洞穴、矿脉、树木、花草、仙人掌、南瓜 |
| 体素光照 | 天光竖直投射 + BFS 横向传播的 0-15 级双通道光照（天光 / 光源），火把与萤石暖光，洞穴天然黑暗，方块修改增量重算 |
| 高级光影 | 逐顶点平滑光照（4 格采样）、环境光遮蔽（AO）、2048/4096 PCF 软阴影、ACES 色调映射、泛光（高画质档）、水面波动、雾效 |
| 昼夜循环 | 20 分钟一天：日出日落色彩关键帧、太阳眩光、月亮、星空、漂移云层 |
| 天气系统 | 晴 / 雨 / 雷雨自然切换，雪原降雪、沙漠无雨，闪电 + 雷声，室内雨声衰减 |
| 精细操作 | 指针锁定鼠标视角（灵敏度 / 反转 Y）、双击空格飞行、疾跑（Ctrl/双击W）、潜行护栏（不会掉出方块边缘）、土狼时间 + 跳跃缓冲、F5 三视角 |
| 48 种方块 | 自然 / 矿物 / 建筑 / 12 色羊毛 / 装饰五大类，中键拾取，方块库搜索 |
| 多端适配 | 桌面键鼠 + 手机触屏（虚拟摇杆、长按破坏、单击放置、飞行按钮、自动跳台阶），PWA 可安装 |
| 云同步 | 6 位同步码跨设备继续游玩（Cloudflare Pages Function + KV），gzip 压缩，结构校验 |
| 离线可玩 | Service Worker 预缓存全部资源，断网后依旧完整可玩 —— 游戏逻辑 100% 本地，零延迟 |
| 程序化音频 | WebAudio 合成 8 类材质音效（破坏 / 放置 / 脚步按材质区分）、雨声、雷声、生成式五声音阶环境音乐（昼夜不同调性） |
| 存档系统 | 本地多存档（gzip + localStorage）、45 秒自动存档、云端上传 / 下载 |

画质预设：`低 / 中 / 高 / 极高` 四档（默认按设备自动选择），阴影分辨率、视野距离、
像素比、粒子密度、泛光随档位调整，全部可在设置中实时修改。

## 快速开始（本地运行）

无需构建，任意静态服务器即可：

```bash
# 方式一：Python
python3 -m http.server 3000

# 方式二：Node（任意静态服务器）
npx serve .
```

浏览器打开 `http://localhost:3000` 即可游玩。

> 注意：直接双击 index.html（file:// 协议）无法加载 ES 模块，请务必通过 HTTP 访问。

核心逻辑自测（Node 环境，验证噪声 / 地形 / 光照 / 网格 / 射线 / 物理）：

```bash
node tools/selftest.mjs
```

## 操作说明

### 桌面

| 按键 | 功能 |
| --- | --- |
| `W A S D` | 移动（`W`×2 疾跑） |
| `空格` | 跳跃 / 飞行上升（`空格`×2 切换飞行） |
| `Shift` | 潜行（边缘护栏）/ 飞行下降 |
| `Ctrl` | 疾跑 |
| 鼠标左键 | 破坏方块（长按连发） |
| 鼠标右键 | 放置方块（长按连发） |
| 鼠标中键 | 拾取方块 |
| `1-9` / 滚轮 | 快捷栏 |
| `E` | 方块库 |
| `F1` / `F2` / `F3` / `F5` | 隐藏 HUD / 截图 / 调试面板 / 切换视角 |
| `Esc` | 暂停菜单 |

### 手机（触屏）

- 左下虚拟摇杆移动（推满自动疾跑）
- 右侧拖动转视角；**轻点放置、长按破坏**
- 双击跳跃键切换飞行；独立上升 / 下降 / 潜行 / 拾取按钮
- 自动跳台阶默认开启

## 部署到 Cloudflare Pages

项目 = 纯静态前端（`/`）+ Pages Functions 云同步 API（`functions/api/`），两种部署方式任选：

### 方式 A：控制台直连 GitHub（推荐，零配置 CI）

1. 把本仓库推到你的 GitHub；
2. Cloudflare 控制台 → **Workers & Pages → Create → Pages → Connect to Git**，选择该仓库；
3. 构建命令留空，输出目录填 `/`；
4. 部署完成后进入 **Settings → Functions → KV namespace bindings**，
   变量名填 `WORLD_KV`，选择（或新建）一个 KV 命名空间 —— 云同步即刻可用。

### 方式 B：GitHub Actions 自动部署（本仓库已内置 workflow）

1. Cloudflare 控制台 → **Workers & Pages → Create → Pages**，手动创建名为 `voxelcraft` 的项目（或直接 `npx wrangler pages project create voxelcraft`）；
2. 创建 API Token：**My Profile → API Tokens → Create Token**，使用 *Cloudflare Pages — Edit* 模板；
3. 在 GitHub 仓库 **Settings → Secrets and variables → Actions** 添加：
   - `CLOUDFLARE_API_TOKEN` = 上一步的 Token
   - `CLOUDFLARE_ACCOUNT_ID` = 账户 ID（控制台首页右侧）
4. 把 `wrangler.toml` 中的 KV id 替换为你的命名空间 id（`npx wrangler kv namespace create WORLD_KV` 可创建）；
5. 之后每次 push 到 `main` 分支即自动部署（workflow 内置核心逻辑自测）。

### 方式 C：本地 wrangler 手动部署

```bash
npm install -g wrangler
wrangler login
wrangler kv namespace create WORLD_KV   # 把 id 填入 wrangler.toml
wrangler pages deploy . --project-name=voxelcraft
```

### 关于中国大陆访问

- 游戏逻辑 100% 在浏览器本地运行，**实际操作延迟为零**，资源全部随站点分发（无任何第三方 CDN 依赖），PWA 安装后可完全离线游玩；
- Cloudflare 默认 `*.pages.dev` 域名在大陆速度一般（可用但慢），建议绑定自定义域名；追求极致大陆速度可自行套用大陆 CDN，本项目纯静态，无需任何改动。

## 技术架构

```
├── index.html            入口 + UI 骨架（importmap 引用本地 three.js）
├── css/style.css         全部界面样式
├── sw.js                 Service Worker（预缓存清单 + 离线回退）
├── manifest.webmanifest  PWA 清单
├── vendor/               three.js r170 + 后处理插件（MIT，本地化，无 CDN 依赖）
├── functions/api/        Cloudflare Pages Functions（world 上传/下载 + ping）
├── icons/                PWA 图标（tools/generate-icons.py 程序生成）
├── tools/                selftest.mjs 核心自测 / generate-icons.py
└── src/
    ├── core/             纯算法层（Node 可直接测试）
    │   ├── noise.js        种子化 Simplex 2D/3D + fbm + 脊线
    │   ├── blocks.js       48 种方块注册表 + 纹理绘制规则（纯数据）
    │   ├── worldgen.js     生物群系 / 地形 / 洞穴 / 矿脉 / 树木
    │   ├── world.js        区块存储 / 方块读写 / 修改差异存档
    │   ├── light.js        体素光照引擎（天光+光源 BFS / 增量重算）
    │   ├── mesher.js        面剔除 + 平滑光照 + AO + 水面下沉
    │   ├── raycast.js      DDA 体素射线
    │   └── physics.js      AABB 体素碰撞 / 潜行护栏 / 飞行 / 游泳
    ├── render/           three.js 层
    │   ├── atlas.js        程序化纹理图集 + 等距方块图标
    │   ├── renderer.js     渲染器 / 体素光照着色注入 / 泛光管线
    │   ├── chunkview.js    区块网格调度（帧预算 / 脏区优先 / 卸载）
    │   ├── sky.js          天空穹顶 / 日月星云 / 昼夜关键帧 / 闪电
    │   ├── particles.js    碎裂粒子 + 雨/雪
    │   └── avatar.js       第三人称方块小人（行走动画）
    ├── player/controls.js 键鼠 + 触屏统一输入
    ├── game/             game.js 主控 / interact.js 破坏放置拾取
    ├── ui/               i18n（中英）/ hud / menus
    ├── audio/sfx.js      程序化音效 + 生成式音乐
    └── net/sync.js       云同步（gzip + 同步码）
```

### 体素光照着色原理

每个网格顶点携带三通道顶点色：`R = 天光(0-1)`、`G = 方块光源(0-1)`、`B = AO 系数`。
材质通过 `onBeforeCompile` 注入自定义片元着色：

```glsl
vec3 vox = max(vColor.r * uSkyLight,   // 天光随昼夜变色
               vColor.g * uBlockLight); // 光源恒定暖色
diffuseColor.rgb *= vColor.b * vox;
```

于是 DirectionalLight 的实时软阴影与体素光照自然叠加：洞穴黑暗、火把暖光、
夜晚冷蓝全部由光照引擎驱动，无需任何手动调参。

## 原创声明

- 引擎、纹理、音效、音乐、UI 全部原创（程序化生成）；
- 渲染基于 [three.js](https://threejs.org)（MIT License，已本地化于 vendor/）；
- 不包含、不引用任何 Minecraft / Mojang / 微软 的素材、代码或数据；
- 云端仅存储玩家自己的存档差异（gzip 压缩的方块修改记录），无任何账号系统与追踪。

## License

[MIT](LICENSE)（three.js 部分遵循其自身 MIT 许可）

---

## English Intro

VoxelCraft is a fully original browser voxel sandbox: infinite seeded terrain
(6 biomes, caves, ore veins, trees), a real voxel lighting engine (sky light +
block light BFS with incremental relighting, torches & glowstone), per-vertex
smooth lighting with ambient occlusion, PCF soft shadows, ACES tone mapping,
bloom, a 20-minute day/night cycle, dynamic weather (rain / snow / lightning),
48 procedurally textured blocks, precise controls (pointer lock, double-tap
fly, sneak edge-guard, coyote time), full touch support, PWA offline play, and
cross-device cloud saves via a 6-char sync code (Cloudflare Pages Function +
KV). Everything runs 100% client-side - zero-latency gameplay. No Minecraft
assets are used; rendering is powered by three.js (MIT, vendored).

Deploy: push to GitHub and connect the repo in Cloudflare Pages (build command
empty, output dir `/`), then bind a KV namespace named `WORLD_KV` under
Settings → Functions. Or use the bundled GitHub Actions workflow.

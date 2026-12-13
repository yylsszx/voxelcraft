/**
 * VoxelCraft - 多语言（简体中文 / English）
 */

const STRINGS = {
  'app.title': { zh: 'VoxelCraft 体素世界', en: 'VoxelCraft' },
  'app.subtitle': { zh: '在浏览器中建造属于你的世界', en: 'Build your world in the browser' },
  'app.version': { zh: '原创体素沙盒', en: 'Original voxel sandbox' },

  'menu.new': { zh: '创建新世界', en: 'New World' },
  'menu.load': { zh: '我的世界存档', en: 'My Worlds' },
  'menu.download': { zh: '同步码下载', en: 'Download by Code' },
  'menu.settings': { zh: '设置', en: 'Settings' },
  'menu.about': { zh: '关于', en: 'About' },

  'world.name': { zh: '世界名称', en: 'World Name' },
  'world.name.ph': { zh: '我的新世界', en: 'My New World' },
  'world.seed': { zh: '种子（留空随机）', en: 'Seed (blank = random)' },
  'world.create': { zh: '开始创造', en: 'Create & Play' },
  'world.continue': { zh: '继续游玩', en: 'Continue' },
  'world.delete': { zh: '删除', en: 'Delete' },
  'world.deleteConfirm': { zh: '确定删除该世界？此操作不可恢复。', en: 'Delete this world? This cannot be undone.' },
  'world.empty': { zh: '还没有存档，先创建一个新世界吧', en: 'No worlds yet. Create one first.' },
  'world.savedAt': { zh: '保存于', en: 'Saved' },
  'world.cloud': { zh: '已绑定同步码', en: 'Cloud linked' },
  'world.edits': { zh: '处修改', en: 'edits' },

  'load.title': { zh: '正在生成世界', en: 'Generating World' },
  'load.tip': { zh: '小贴士', en: 'Tip' },
  'sync.title': { zh: '云同步', en: 'Cloud Sync' },
  'sync.code': { zh: '本世界同步码', en: 'This world sync code' },
  'sync.upload': { zh: '上传到云端', en: 'Upload to Cloud' },
  'sync.uploaded': { zh: '上传成功，在其它设备输入此同步码即可继续', en: 'Uploaded. Enter this code on another device to continue.' },
  'sync.enter': { zh: '输入同步码', en: 'Enter sync code' },
  'sync.enter.ph': { zh: '6 位同步码，如 K7P2QM', en: '6-char code, e.g. K7P2QM' },
  'sync.pull': { zh: '下载世界', en: 'Download World' },
  'sync.ok': { zh: '下载成功，已加入存档列表', en: 'Downloaded and added to your worlds.' },
  'sync.err.code': { zh: '同步码格式不对（6 位，不含 0/1/I/L/O）', en: 'Invalid code (6 chars, no 0/1/I/L/O)' },
  'sync.err.notfound': { zh: '云端没有找到这个同步码的世界', en: 'No world found for this code.' },
  'sync.err.offline': { zh: '网络不可用或云同步未部署（本地存档不受影响）', en: 'Network unavailable or sync not deployed (local saves unaffected).' },
  'sync.err.size': { zh: '世界太大，无法同步（请减少修改量）', en: 'World too large to sync.' },
  'sync.copy': { zh: '复制', en: 'Copy' },
  'sync.copied': { zh: '已复制', en: 'Copied' },

  'pause.title': { zh: '游戏暂停', en: 'Paused' },
  'pause.resume': { zh: '回到游戏', en: 'Resume' },
  'pause.save': { zh: '保存世界', en: 'Save World' },
  'pause.cloud': { zh: '云同步', en: 'Cloud Sync' },
  'pause.time': { zh: '时间', en: 'Time' },
  'pause.dawn': { zh: '清晨', en: 'Dawn' },
  'pause.noon': { zh: '正午', en: 'Noon' },
  'pause.dusk': { zh: '黄昏', en: 'Dusk' },
  'pause.night': { zh: '夜晚', en: 'Night' },
  'pause.quit': { zh: '保存并退出', en: 'Save & Quit' },

  'set.title': { zh: '设置', en: 'Settings' },
  'set.video': { zh: '画面', en: 'Graphics' },
  'set.quality': { zh: '画质预设', en: 'Quality preset' },
  'set.quality.auto': { zh: '自动', en: 'Auto' },
  'set.renderdist': { zh: '视野距离', en: 'Render distance' },
  'set.fov': { zh: '视场角 FOV', en: 'Field of view' },
  'set.shadows': { zh: '动态阴影', en: 'Dynamic shadows' },
  'set.clouds': { zh: '云层', en: 'Clouds' },
  'set.particles': { zh: '粒子效果', en: 'Particles' },
  'set.bloom': { zh: '泛光（高画质）', en: 'Bloom (High+)' },
  'set.bobbing': { zh: '视角摆动', en: 'View bobbing' },
  'set.controls': { zh: '操作', en: 'Controls' },
  'set.sens': { zh: '鼠标/触控灵敏度', en: 'Look sensitivity' },
  'set.invert': { zh: '反转 Y 轴', en: 'Invert Y axis' },
  'set.audio': { zh: '声音', en: 'Audio' },
  'set.vol.master': { zh: '总音量', en: 'Master volume' },
  'set.vol.sfx': { zh: '音效', en: 'Sound effects' },
  'set.vol.music': { zh: '音乐', en: 'Music' },
  'set.lang': { zh: '语言 / Language', en: 'Language' },
  'set.back': { zh: '返回', en: 'Back' },
  'set.apply': { zh: '应用', en: 'Apply' },

  'inv.title': { zh: '方块库', en: 'Block Library' },
  'inv.search': { zh: '搜索方块…', en: 'Search blocks…' },
  'inv.nature': { zh: '自然', en: 'Nature' },
  'inv.mineral': { zh: '矿物', en: 'Minerals' },
  'inv.build': { zh: '建筑', en: 'Building' },
  'inv.wool': { zh: '羊毛', en: 'Wool' },
  'inv.decor': { zh: '装饰', en: 'Decoration' },
  'inv.tip': { zh: '点击方块放入当前快捷栏格（按 E 或 Esc 关闭）', en: 'Click a block to put it in the selected hotbar slot (E / Esc to close)' },

  'hud.saved': { zh: '世界已保存', en: 'World saved' },
  'hud.flyOn': { zh: '飞行：开', en: 'Flying: on' },
  'hud.flyOff': { zh: '飞行：关', en: 'Flying: off' },
  'hud.screenshot': { zh: '截图已保存', en: 'Screenshot saved' },
  'hud.autotest': { zh: '自动化测试完成', en: 'Autotest finished' },
  'hud.click': { zh: '点击画面锁定鼠标开始操作（Esc 暂停）', en: 'Click to lock mouse (Esc to pause)' },

  'about.title': { zh: '关于 VoxelCraft', en: 'About VoxelCraft' },
  'about.body': {
    zh: 'VoxelCraft 是一款完全原创的网页体素沙盒游戏：引擎、纹理、音效与音乐全部程序化生成，不含任何《我的世界》版权素材，仅向其开创的玩法致敬。游戏逻辑 100% 在浏览器本地运行，离线可玩，云同步仅传输你自己的存档数据。渲染基于 MIT 协议的 three.js。',
    en: 'VoxelCraft is an original browser voxel sandbox. Engine, textures, sounds and music are all procedurally generated - no Minecraft assets are used. Gameplay runs 100% locally in your browser and works offline; cloud sync only transfers your own saves. Rendering uses three.js (MIT).',
  },
  'about.close': { zh: '知道了', en: 'Got it' },

  'debug.fps': { zh: '帧率', en: 'FPS' },
  'debug.pos': { zh: '坐标', en: 'XYZ' },
  'debug.chunk': { zh: '区块', en: 'Chunk' },
  'debug.biome': { zh: '生物群系', en: 'Biome' },
  'debug.faces': { zh: '面数', en: 'Faces' },
  'debug.seed': { zh: '种子', en: 'Seed' },
  'debug.time': { zh: '时间', en: 'Time' },

  'biome.plains': { zh: '平原', en: 'Plains' },
  'biome.forest': { zh: '森林', en: 'Forest' },
  'biome.desert': { zh: '沙漠', en: 'Desert' },
  'biome.snowy': { zh: '雪原', en: 'Snowy Tundra' },
  'biome.mountain': { zh: '山地', en: 'Mountains' },
  'biome.ocean': { zh: '海洋', en: 'Ocean' },

  'tips': {
    zh: [
      '双击空格键可以切换飞行模式',
      '潜行（Shift）时不会从方块边缘掉落',
      '按 F5 切换第三人称视角',
      '中键点击方块可以快速拾取到手中',
      '夜晚记得用火把或萤石照明',
      '挖到 y<14 的深度有机会遇到钻石',
      '雨雪天气会自然转换，雷雨天小心闪电',
      '按 F2 随时截图保存精彩瞬间',
      '手机上双击跳跃按钮也能切换飞行',
      '设置里可以把界面切成英文',
    ],
    en: [
      'Double-tap Space to toggle flying',
      'Sneak (Shift) prevents falling off edges',
      'Press F5 for third-person view',
      'Middle-click a block to pick it up',
      'Light up the night with torches or glowstone',
      'Diamonds can be found below y=14',
      'Weather changes naturally - watch for lightning',
      'Press F2 to take a screenshot anytime',
      'Double-tap the jump button to fly on touch devices',
      'You can switch the UI to English in settings',
    ],
  },
};

let lang = 'zh';

export function setLang(l) { lang = l === 'en' ? 'en' : 'zh'; }
export function getLang() { return lang; }

export function t(key) {
  const s = STRINGS[key];
  if (!s) return key;
  return s[lang] || s.zh || key;
}

/** 提示文案数组 */
export function tipsList() {
  return STRINGS.tips[lang] || STRINGS.tips.zh;
}

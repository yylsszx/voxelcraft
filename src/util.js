/**
 * VoxelCraft - 通用工具库
 * 纯数学与序列化工具，无 DOM / three.js 依赖（可被 Node 自测脚本直接引用）
 */

/* ---------------- 基础数学 ---------------- */

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, t) => {
  t = clamp((t - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const mod = (n, m) => ((n % m) + m) % m;
export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

/* ---------------- 确定性哈希 / 随机 ---------------- */

/** 字符串 -> 32位整数种子 */
export function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** mulberry32 快速种子随机数生成器，返回 ()=>[0,1) */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 整数坐标 -> [0,1) 的快速确定性哈希（地形特征用） */
export function hash2i(seed, x, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ (seed | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3i(seed, x, y, z) {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 1103515245) ^
    Math.imul(z, 668265263) ^
    (seed | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* ---------------- 序列化（gzip + base64） ---------------- */

function bytesToB64(bytes) {
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  }
  return typeof btoa !== 'undefined'
    ? btoa(bin)
    : Buffer.from(bytes).toString('base64');
}

function b64ToBytes(b64) {
  const bin =
    typeof atob !== 'undefined'
      ? atob(b64)
      : Buffer.from(b64, 'base64').toString('binary');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const textEnc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
const textDec = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;

function nodeGzip() {
  try {
    // Node 环境自测用（浏览器不会走到这里）
    const z = globalThis.__zlib || null;
    return z;
  } catch {
    return null;
  }
}

export const canCompress =
  typeof CompressionStream !== 'undefined' || !!nodeGzip();

/** JSON 对象 -> gzip -> base64 字符串 */
export async function compressToB64(obj) {
  const json = JSON.stringify(obj);
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const stream = new Blob([json]).stream().pipeThrough(cs);
    const buf = new Uint8Array(await new Response(stream).arrayBuffer());
    return bytesToB64(buf);
  }
  // 无压缩兜底（老浏览器）：直接 base64 并打标记
  return 'R' + bytesToB64(textEnc.encode(json));
}

/** base64（可选 gzip）-> JSON 对象 */
export async function decompressFromB64(b64) {
  if (b64[0] === 'R') {
    // 未压缩标记
    return JSON.parse(textDec.decode(b64ToBytes(b64.slice(1))));
  }
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([b64ToBytes(b64)]).stream().pipeThrough(ds);
    const text = await new Response(stream).text();
    return JSON.parse(text);
  }
  throw new Error('decompress_unsupported');
}

/* ---------------- 本地存储（隐私模式兜底） ---------------- */

const memStore = new Map();
let storageWarned = false;
export const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return memStore.has(key) ? memStore.get(key) : null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      memStore.set(key, value);
      if (!storageWarned) {
        storageWarned = true;
        return 'quota';
      }
      return false;
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      memStore.delete(key);
    }
  },
};

export function loadJSON(key, fallback) {
  const raw = storage.get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJSON(key, obj) {
  return storage.set(key, JSON.stringify(obj));
}

/* ---------------- 杂项 ---------------- */

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function fmtDate(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}`;
}

/** 求两个无符号整数的稳定字符串键 */
export const ckey = (cx, cz) => cx + ',' + cz;

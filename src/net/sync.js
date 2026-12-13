/**
 * VoxelCraft - 云同步（Cloudflare Pages Function + KV）
 * 浏览器 gzip 压缩 -> base64 -> POST /api/world
 * 同步码：6 位无歧义字符（去掉 0/1/I/L/O）
 */

import { compressToB64, decompressFromB64 } from '../util.js';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_BYTES = 4.6 * 1024 * 1024;

export function genCode() {
  let s = '';
  for (let i = 0; i < 6; i++)
    s += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0];
  return s;
}

export function validCode(c) {
  return typeof c === 'string' && /^[A-HJKMNP-Z2-9]{6}$/.test(c);
}

/** 压缩并校验大小，返回 b64 payload；超限返回 null */
async function pack(saveObj) {
  const b64 = await compressToB64(saveObj);
  if (b64.length > MAX_BYTES) return null;
  return b64;
}

/** 上传：成功返回同步码 */
export async function uploadWorld(saveObj, existingCode = null) {
  const payload = await pack(saveObj);
  if (!payload) throw new Error('size');
  const code = existingCode && validCode(existingCode) ? existingCode : genCode();
  let res;
  try {
    res = await fetch('/api/world', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, payload }),
    });
  } catch {
    throw new Error('offline');
  }
  if (!res.ok) {
    if (res.status === 413) throw new Error('size');
    throw new Error('offline');
  }
  const data = await res.json().catch(() => null);
  if (!data || !data.ok) throw new Error(data?.error || 'offline');
  return code;
}

/** 下载：成功返回存档对象 */
export async function downloadWorld(code) {
  code = (code || '').trim().toUpperCase();
  if (!validCode(code)) throw new Error('code');
  let res;
  try {
    res = await fetch('/api/world?code=' + encodeURIComponent(code));
  } catch {
    throw new Error('offline');
  }
  if (res.status === 404) throw new Error('notfound');
  if (!res.ok) throw new Error('offline');
  const data = await res.json().catch(() => null);
  if (!data || !data.ok || !data.payload) throw new Error('notfound');
  try {
    return await decompressFromB64(data.payload);
  } catch {
    throw new Error('notfound');
  }
}

/**
 * VoxelCraft - 云同步 API（Cloudflare Pages Function）
 * POST /api/world  { code, payload }   上传（gzip+base64，上限 ~4.6MB）
 * GET  /api/world?code=XXXXXX          下载
 * GET  /api/ping                       健康检查
 *
 * 绑定：KV namespace 绑定名 WORLD_KV（见 wrangler.toml / Pages 控制台）
 * 校验：同步码字符集白名单、体积上限 —— 云端不接收任何非法结构
 */

const CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;
const MAX_PAYLOAD = 4_800_000; // base64 字符数上限
const MAX_BODY = 5_200_000;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  } });
}

export async function onRequestPost({ request, env }) {
  if (!env.WORLD_KV) {
    return json({ ok: false, error: 'kv_unbound' }, 501);
  }
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ ok: false, error: 'too_large' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: 'bad_json' }, 400);
  }
  const { code, payload } = body || {};
  if (typeof code !== 'string' || !CODE_RE.test(code)) {
    return json({ ok: false, error: 'bad_code' }, 400);
  }
  if (typeof payload !== 'string' || payload.length === 0 || payload.length > MAX_PAYLOAD) {
    return json({ ok: false, error: 'too_large' }, 413);
  }
  await env.WORLD_KV.put('world:' + code, JSON.stringify({
    p: payload,
    t: Date.now(),
  }));
  return json({ ok: true, size: payload.length });
}

export async function onRequestGet({ request, env }) {
  if (!env.WORLD_KV) {
    return json({ ok: false, error: 'kv_unbound' }, 501);
  }
  const url = new URL(request.url);
  const code = (url.searchParams.get('code') || '').toUpperCase();
  if (!CODE_RE.test(code)) {
    return json({ ok: false, error: 'bad_code' }, 400);
  }
  const raw = await env.WORLD_KV.get('world:' + code);
  if (!raw) return json({ ok: false, error: 'not_found' }, 404);
  try {
    const data = JSON.parse(raw);
    return json({ ok: true, payload: data.p, ts: data.t });
  } catch {
    return json({ ok: false, error: 'corrupt' }, 500);
  }
}

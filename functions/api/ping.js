/** VoxelCraft - /api/ping 健康检查（Cloudflare Pages Function） */

const json = (data) =>
  new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

export async function onRequestGet() {
  return json({ ok: true, ts: Date.now(), app: 'voxelcraft' });
}

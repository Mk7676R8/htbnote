import { jsonResponse, type Env } from './admin/_auth';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = (await request.json()) as { email?: string };
    const email = String(body?.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: '請輸入有效的 Email 地址。' }, 400);
    }

    if (env.SUBSCRIBE_WEBHOOK_URL) {
      await fetch(env.SUBSCRIBE_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'htbnote', subscribedAt: new Date().toISOString() }),
      });
    }

    return jsonResponse({ ok: true, message: '已成功訂閱！新筆記推出時會寄送通知給你。' });
  } catch {
    return jsonResponse({ error: '無法處理訂閱請求。' }, 400);
  }
};

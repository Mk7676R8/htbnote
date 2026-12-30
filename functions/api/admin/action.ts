import {
  ghGetFile,
  ghPutFile,
  ghTriggerWorkflow,
  jsonResponse,
  verifyAdmin,
  type Env,
} from './_auth';

function updateFrontmatterField(md: string, updates: Record<string, string | number>): string {
  const match = md.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return md;
  let fm = match[1];
  for (const [key, val] of Object.entries(updates)) {
    const formatted = typeof val === 'number' ? String(val) : `'${String(val).replace(/'/g, "''")}'`;
    const re = new RegExp(`^${key}:.*$`, 'm');
    if (re.test(fm)) {
      fm = fm.replace(re, `${key}: ${formatted}`);
    } else {
      fm += `\n${key}: ${formatted}`;
    }
  }
  return md.replace(/^---\n[\s\S]*?\n---/, `---\n${fm}\n---`);
}

function getTodayHKT(): string {
  const hkt = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return hkt.toISOString().slice(0, 10);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!verifyAdmin(request, env)) {
    return jsonResponse({ error: '密碼錯誤或未設定 ADMIN_PASSWORD' }, 401);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: '無效的 JSON 請求' }, 400);
  }

  try {
    switch (body.action) {
      case 'trigger_sync': {
        await ghTriggerWorkflow(env, 'daily-publish.yml', { mode: 'sync-only' });
        return jsonResponse({ ok: true, message: '已觸發 Notion 同步工作流，約 1-2 分鐘後自動更新網站。' });
      }

      case 'publish_next': {
        await ghTriggerWorkflow(env, 'daily-publish.yml', { mode: 'publish-only' });
        return jsonResponse({ ok: true, message: '已觸發上架排程第 1 篇文章，約 1-2 分鐘後完成部署。' });
      }

      case 'publish_slug': {
        const slug = String(body.slug || '').trim();
        if (!slug) return jsonResponse({ error: '缺少 slug' }, 400);
        await ghTriggerWorkflow(env, 'daily-publish.yml', {
          mode: 'publish-only',
          target_slug: slug,
        });
        return jsonResponse({ ok: true, message: `已觸發立即上架「${slug}」，約 1-2 分鐘後上線。` });
      }

      case 'update_post': {
        const slug = String(body.slug || '').trim();
        if (!slug) return jsonResponse({ error: '缺少 slug' }, 400);

        const mdPath = `content/posts/${slug}.md`;
        const [mdFile, indexFile] = await Promise.all([
          ghGetFile(env, mdPath),
          ghGetFile(env, 'data/cms-index.json'),
        ]);
        if (!mdFile) return jsonResponse({ error: `找不到文章檔案 ${mdPath}` }, 404);

        const updates: Record<string, string | number> = {};
        if (body.status) updates.status = body.status;
        if (typeof body.scheduledOrder === 'number') updates.scheduledOrder = body.scheduledOrder;
        if (body.status === 'published') {
          updates.publishedAt = getTodayHKT();
          updates.scheduledOrder = 0;
        }

        const newMd = updateFrontmatterField(mdFile.text, updates);
        await ghPutFile(env, mdPath, newMd, `cms: update ${slug} (${body.status || 'order'})`, mdFile.sha);

        if (indexFile) {
          const items = JSON.parse(indexFile.text);
          for (const item of items) {
            if (item.slug === slug) {
              if (body.status) item.status = body.status;
              if (typeof body.scheduledOrder === 'number') item.scheduledOrder = body.scheduledOrder;
              if (body.status === 'published') {
                item.publishedAt = getTodayHKT();
                item.scheduledOrder = 0;
              }
            }
          }
          await ghPutFile(
            env,
            'data/cms-index.json',
            JSON.stringify(items, null, 2),
            `cms: refresh index for ${slug}`,
            indexFile.sha
          );
        }

        return jsonResponse({ ok: true, message: `已更新「${slug}」，Cloudflare Pages 將自動重新部署。` });
      }

      case 'update_config': {
        const configFile = await ghGetFile(env, 'data/cms-config.json');
        const current = configFile ? JSON.parse(configFile.text) : {};
        const next = { ...current, ...(body.config || {}) };
        await ghPutFile(
          env,
          'data/cms-config.json',
          JSON.stringify(next, null, 2),
          'cms: update cms-config.json',
          configFile?.sha
        );
        return jsonResponse({ ok: true, config: next, message: '已儲存 CMS 設定。' });
      }

      case 'save_promos': {
        const promosFile = await ghGetFile(env, 'data/promos.json');
        const promos = Array.isArray(body.promos) ? body.promos : [];
        await ghPutFile(
          env,
          'data/promos.json',
          JSON.stringify(promos, null, 2),
          'cms: update SaaS promos',
          promosFile?.sha
        );
        return jsonResponse({ ok: true, promos, message: '已儲存 SaaS 推廣設定，Cloudflare Pages 將自動更新。' });
      }

      case 'create_post': {
        const title = String(body.title || '').trim();
        const content = String(body.content || '').trim();
        if (!title) return jsonResponse({ error: '請輸入文章標題' }, 400);

        const rawSlug = String(body.slug || '').trim();
        const slug =
          rawSlug ||
          `htb-${Date.now().toString(36)}`
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-');
        const section = ['note', 'analysis', 'article'].includes(body.section) ? body.section : 'note';
        const topic = String(body.topic || 'AI 與科技').trim();
        const topicSlug = String(body.topicSlug || 'ai-tech').trim();
        const tags = Array.isArray(body.tags)
          ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
          : [];
        const status = ['published', 'queued', 'draft'].includes(body.status) ? body.status : 'queued';
        const today = getTodayHKT();

        const indexFile = await ghGetFile(env, 'data/cms-index.json');
        const items = indexFile ? JSON.parse(indexFile.text) : [];
        const maxOrder = items.reduce(
          (acc: number, it: any) =>
            it.status === 'queued' && typeof it.scheduledOrder === 'number' && it.scheduledOrder < 9000
              ? Math.max(acc, it.scheduledOrder)
              : acc,
          0
        );
        const scheduledOrder = status === 'queued' ? maxOrder + 1 : 0;

        const fmLines = [
          '---',
          `slug: '${slug.replace(/'/g, "''")}'`,
          `title: '${title.replace(/'/g, "''")}'`,
          `section: '${section}'`,
          `topic: '${topic.replace(/'/g, "''")}'`,
          `topicSlug: '${topicSlug.replace(/'/g, "''")}'`,
          `tags: [${tags.map((t: string) => `'${t.replace(/'/g, "''")}'`).join(', ')}]`,
          `status: '${status}'`,
          `publishedAt: '${status === 'published' ? today : ''}'`,
          `updatedAt: '${today}'`,
          `scheduledOrder: ${scheduledOrder}`,
          `summary: '${String(body.summary || '').replace(/'/g, "''")}'`,
          '---',
          '',
          content || '',
          '',
        ];
        const mdPath = `content/posts/${slug}.md`;
        const existingMd = await ghGetFile(env, mdPath);
        await ghPutFile(env, mdPath, fmLines.join('\n'), `cms: add post ${slug}`, existingMd?.sha);

        const nextEntry = {
          slug,
          title,
          section,
          topic,
          topicSlug,
          tags,
          status,
          publishedAt: status === 'published' ? today : '',
          scheduledOrder,
          updatedAt: today,
        };
        const filtered = items.filter((i: any) => i.slug !== slug);
        filtered.push(nextEntry);
        await ghPutFile(
          env,
          'data/cms-index.json',
          JSON.stringify(filtered, null, 2),
          `cms: index post ${slug}`,
          indexFile?.sha
        );

        return jsonResponse({
          ok: true,
          slug,
          message:
            status === 'published'
              ? `已上架「${title}」，Cloudflare Pages 將自動部署。`
              : `已將「${title}」加入每日排程佇列（#${scheduledOrder}）。`,
        });
      }

      default:
        return jsonResponse({ error: `不支援的操作：${body.action}` }, 400);
    }
  } catch (err: any) {
    return jsonResponse({ error: err?.message || '操作失敗' }, 500);
  }
};

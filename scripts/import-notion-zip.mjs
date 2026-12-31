#!/usr/bin/env node
/**
 * Imports all Markdown articles from an extracted Notion export directory
 * into content/posts/*.md and rebuilds data/cms-index.json.
 *
 * Published matching:
 * - #1–#313, #453–#463, #465–#489 -> status: "published" (currently live on htbnote.com)
 * - All other articles (#314–#442, #464, etc.) -> status: "queued" (daily 10:00 HKT auto-publish)
 */
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const SOURCE_DIR = process.argv[2];
if (!SOURCE_DIR || !fs.existsSync(SOURCE_DIR)) {
  console.error('Usage: node scripts/import-notion-zip.mjs <extracted-notion-dir>');
  process.exit(1);
}

const POSTS_DIR = path.resolve(process.cwd(), 'content/posts');
const CMS_INDEX_PATH = path.resolve(process.cwd(), 'data/cms-index.json');

const PUBLISHED_DATES = {
  301: '2026-12-15',
  302: '2026-12-16',
  303: '2026-12-17',
  304: '2026-12-18',
  305: '2026-12-19',
  306: '2026-12-20',
  307: '2026-12-21',
  308: '2026-12-22',
  309: '2026-12-23',
  310: '2026-12-24',
  311: '2026-12-28',
  312: '2026-12-29',
  313: '2026-12-30',
};

function isPublishedOnHTB(num) {
  if (num >= 1 && num <= 313) return true;
  if (num >= 453 && num <= 463) return true;
  if (num >= 465 && num <= 489) return true;
  return false;
}

function getPublishedDate(num) {
  if (PUBLISHED_DATES[num]) return PUBLISHED_DATES[num];
  if (num >= 465 && num <= 489) return '2026-12-27';
  if (num >= 453 && num <= 463) return '2026-12-14';
  return '2026-12-09';
}

function mapTopicAndSection(rawTopic, aiFocus, num) {
  // Batch 7 (#465–#489) uses AI tool focus as topic on htbnote.com
  if (num >= 465 && num <= 489 && aiFocus) {
    const f = aiFocus.trim();
    if (/claude/i.test(f)) return { topic: 'Claude', topicSlug: 'claude', section: 'note', defaultTags: ['Claude', 'AI 實測', 'AI 工具'] };
    if (/chatgpt/i.test(f)) return { topic: 'ChatGPT', topicSlug: 'chatgpt', section: 'note', defaultTags: ['ChatGPT', 'AI 實測', 'AI 工具'] };
    if (/gemini/i.test(f)) return { topic: 'Gemini', topicSlug: 'gemini', section: 'note', defaultTags: ['Gemini', 'AI 實測', 'AI 工具'] };
    if (/muse/i.test(f)) return { topic: 'Muse', topicSlug: 'muse', section: 'note', defaultTags: ['Muse', 'AI 實測', 'AI 工具'] };
    if (/manus/i.test(f)) return { topic: 'Manus', topicSlug: 'manus', section: 'note', defaultTags: ['Manus', 'AI 實測', 'AI 工具'] };
  }

  const t = String(rawTopic || '').trim();
  switch (t) {
    case 'AI與科技':
    case 'AI 與科技':
    case 'AI':
      return { topic: 'AI 與科技', topicSlug: 'ai-tech', section: 'note', defaultTags: ['AI 工具', '科技趨勢', 'AI Agent'] };
    case 'AI實測與教學': {
      const toolTag = aiFocus ? aiFocus.trim() : 'AI 工具';
      return { topic: 'AI 與科技', topicSlug: 'ai-tech', section: 'note', defaultTags: [toolTag, 'AI 實測', 'AI 工具'] };
    }
    case 'iPhone 實用教學':
      return { topic: 'iPhone 實用教學', topicSlug: 'iphone-guide', section: 'note', defaultTags: ['iPhone 實用教學'] };
    case '系統架構':
      return { topic: '系統架構', topicSlug: 'system-architecture', section: 'note', defaultTags: ['系統架構', '工程取捨', '分散式與高併發'] };
    case '產品與設計':
    case '軟件拆解':
    case '產品與軟件拆解':
      return { topic: '產品與軟件拆解', topicSlug: 'product-teardown', section: 'analysis', defaultTags: ['軟件拆解', '產品設計', '使用者體驗'] };
    case '職場與生產力':
      return { topic: '職場與生產力', topicSlug: 'work-productivity', section: 'note', defaultTags: ['工作效率', '決策思維', '職場與職涯'] };
    case '創業與金錢':
      return { topic: '創業與金錢', topicSlug: 'startup-money', section: 'analysis', defaultTags: ['商業模式', '創業策略', '定價與變現'] };
    case '寫作與創作':
      return { topic: '寫作與創作', topicSlug: 'writing-creation', section: 'note', defaultTags: ['寫作方法', '內容創作'] };
    case '心理與習慣':
    case '個人成長':
      return { topic: '心理與習慣', topicSlug: 'psychology-habits', section: 'article', defaultTags: ['行為心理', '習慣系統', '個人成長'] };
    case '生活觀察':
      return { topic: '生活觀察', topicSlug: 'life-observation', section: 'article', defaultTags: ['生活觀察', '當代日常'] };
    case '健康與跑步':
      return { topic: '健康與跑步', topicSlug: 'health-running', section: 'article', defaultTags: ['健康管理', '耐力與複利'] };
    case '品牌與消費':
    case '品牌背後拆解':
      return { topic: '品牌與消費', topicSlug: 'brand-consumer', section: 'analysis', defaultTags: ['品牌拆解', '品牌定位', '消費心理'] };
    case '行銷與增長':
    case '從0做Marketing':
    case '行銷品牌':
    case '行銷拆解與實戰':
      return { topic: '行銷與增長', topicSlug: 'marketing-growth', section: 'analysis', defaultTags: ['增長飛輪', '行銷策略', '留客策略'] };
    case '會員系統':
      return { topic: '會員系統', topicSlug: 'membership-systems', section: 'analysis', defaultTags: ['會員系統', '忠誠度設計'] };
    default:
      return { topic: t || 'AI 與科技', topicSlug: 'ai-tech', section: 'note', defaultTags: ['AI 工具', '科技趨勢'] };
  }
}

function walkMdFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMdFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(full);
    }
  }
  return results;
}

function parseNotionMarkdown(raw) {
  const lines = raw.split(/\r?\n/);
  let idx = 0;
  while (idx < lines.length && !lines[idx].trim()) idx++;

  let title = '';
  if (idx < lines.length && lines[idx].startsWith('# ')) {
    title = lines[idx].slice(2).trim();
    idx++;
  }

  while (idx < lines.length && !lines[idx].trim()) idx++;

  const props = {};
  while (idx < lines.length) {
    const line = lines[idx];
    if (!line.trim()) {
      idx++;
      break;
    }
    const m = line.match(/^([^:：]{1,24}):\s*(.*)$/);
    if (m) {
      props[m[1].trim()] = m[2].trim();
      idx++;
    } else {
      break;
    }
  }

  const body = lines.slice(idx).join('\n').trim();
  return { title, props, body };
}

function main() {
  fs.mkdirSync(POSTS_DIR, { recursive: true });
  // Clean existing generated posts
  for (const f of fs.readdirSync(POSTS_DIR)) {
    if (f.endsWith('.md')) fs.unlinkSync(path.join(POSTS_DIR, f));
  }

  const allFiles = walkMdFiles(SOURCE_DIR);
  const parsedPosts = [];

  for (const filePath of allFiles) {
    // Skip root overview page
    if (path.basename(filePath).startsWith('HTB note｜長文')) continue;

    const raw = fs.readFileSync(filePath, 'utf-8');
    const { title, props, body } = parseNotionMarkdown(raw);
    const numStr = props['編號'] || '';
    if (!/^\d+$/.test(numStr)) continue;
    const num = parseInt(numStr, 10);

    const mapped = mapTopicAndSection(props['主題'], props['AI工具焦點'], num);
    const rawTags = props['標籤']
      ? props['標籤']
          .split(/[,，、]/)
          .map((s) => s.trim().replace(/^IPhone\b/, 'iPhone'))
          .filter(Boolean)
      : [];
    const tags = Array.from(new Set([...rawTags, ...mapped.defaultTags])).slice(0, 4);

    const published = isPublishedOnHTB(num);
    const slug = `htb-${String(num).padStart(3, '0')}`;

    parsedPosts.push({
      num,
      slug,
      title: title || slug,
      section: mapped.section,
      topic: mapped.topic,
      topicSlug: mapped.topicSlug,
      tags,
      status: published ? 'published' : 'queued',
      publishedAt: published ? getPublishedDate(num) : '',
      updatedAt: published ? getPublishedDate(num) : '2026-12-30',
      body,
    });
  }

  // Sort by num so queued articles have clean sequential scheduledOrder (1, 2, 3...)
  parsedPosts.sort((a, b) => a.num - b.num);

  let queueOrder = 1;
  const cmsIndex = [];
  let pubCount = 0;
  let queuedCount = 0;

  for (const post of parsedPosts) {
    const scheduledOrder = post.status === 'queued' ? queueOrder++ : 0;
    if (post.status === 'published') pubCount++;
    else queuedCount++;

    const summary = post.body
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[#>*_`\[\]()]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 145);

    const fm = {
      slug: post.slug,
      title: post.title,
      section: post.section,
      topic: post.topic,
      topicSlug: post.topicSlug,
      tags: post.tags,
      status: post.status,
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
      scheduledOrder,
      summary,
    };

    const mdContent = matter.stringify(post.body + '\n', fm);
    fs.writeFileSync(path.join(POSTS_DIR, `${post.slug}.md`), mdContent, 'utf-8');

    cmsIndex.push({
      slug: post.slug,
      title: post.title,
      section: post.section,
      topic: post.topic,
      topicSlug: post.topicSlug,
      tags: post.tags,
      status: post.status,
      publishedAt: post.publishedAt,
      scheduledOrder,
      updatedAt: post.updatedAt,
    });
  }

  cmsIndex.sort((a, b) => {
    if (a.status !== b.status) {
      const order = { queued: 0, draft: 1, published: 2 };
      return (order[a.status] ?? 9) - (order[b.status] ?? 9);
    }
    if (a.status === 'queued') return a.scheduledOrder - b.scheduledOrder;
    return (b.publishedAt || '').localeCompare(a.publishedAt || '');
  });

  fs.writeFileSync(CMS_INDEX_PATH, JSON.stringify(cmsIndex, null, 2), 'utf-8');
  console.log(`🎉 Imported ${parsedPosts.length} articles!`);
  console.log(`   ✅ Published (live now): ${pubCount}`);
  console.log(`   🗓️ Queued (1 per day @ 10:00 HKT): ${queuedCount}`);
}

main();

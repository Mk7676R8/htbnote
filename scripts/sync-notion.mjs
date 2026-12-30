#!/usr/bin/env node
/**
 * HTBnote Notion Sync Engine
 * Recursively syncs all articles (databases + nested pages) under NOTION_ROOT_PAGE_ID
 * Matches existing 349 published articles from data/htb-published-manifest.json -> status: "published"
 * Places all other (unpublished) articles into the daily publish queue -> status: "queued"
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@notionhq/client';
import matter from 'gray-matter';

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const ROOT_PAGE_ID = (process.env.NOTION_ROOT_PAGE_ID || '430305bd73768162ade3dfc9d591ed92').replace(/-/g, '');
const POSTS_DIR = path.resolve(process.cwd(), 'content/posts');
const MANIFEST_PATH = path.resolve(process.cwd(), 'data/htb-published-manifest.json');
const CMS_CONFIG_PATH = path.resolve(process.cwd(), 'data/cms-config.json');
const CMS_INDEX_PATH = path.resolve(process.cwd(), 'data/cms-index.json');

if (!NOTION_TOKEN) {
  console.error('❌ Missing NOTION_TOKEN environment variable.');
  process.exit(1);
}

const notion = new Client({ auth: NOTION_TOKEN });

const TOPIC_MAP = {
  'AI 與科技': { slug: 'ai-tech', section: 'note' },
  'Claude': { slug: 'claude', section: 'note' },
  'ChatGPT': { slug: 'chatgpt', section: 'note' },
  'Gemini': { slug: 'gemini', section: 'note' },
  'Muse': { slug: 'muse', section: 'note' },
  'Manus': { slug: 'manus', section: 'note' },
  'iPhone 實用教學': { slug: 'iphone-guide', section: 'note' },
  '系統架構': { slug: 'system-architecture', section: 'note' },
  '產品與軟件拆解': { slug: 'product-teardown', section: 'analysis' },
  '職場與生產力': { slug: 'work-productivity', section: 'note' },
  '創業與金錢': { slug: 'startup-money', section: 'analysis' },
  '寫作與創作': { slug: 'writing-creation', section: 'note' },
  '心理與習慣': { slug: 'psychology-habits', section: 'article' },
  '生活觀察': { slug: 'life-observation', section: 'article' },
  '健康與跑步': { slug: 'health-running', section: 'article' },
  '品牌與消費': { slug: 'brand-consumer', section: 'analysis' },
  '行銷與增長': { slug: 'marketing-growth', section: 'analysis' },
  '會員系統': { slug: 'membership-systems', section: 'analysis' },
};

function normalizeTitle(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/[？?！!：:「」『』""''（）()，,。.、·\-—_]/g, '')
    .toLowerCase();
}

function slugify(title, fallbackId) {
  const ascii = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const shortId = String(fallbackId || '').replace(/-/g, '').slice(-8);
  return ascii ? `${ascii}-${shortId}` : `htb-${shortId}`;
}

function richTextToMarkdown(richText = []) {
  return richText
    .map((t) => {
      let text = t.plain_text || '';
      if (!text) return '';
      const ann = t.annotations || {};
      if (ann.code) text = `\`${text}\``;
      if (ann.bold) text = `**${text}**`;
      if (ann.italic) text = `*${text}*`;
      if (ann.strikethrough) text = `~~${text}~~`;
      if (t.href) text = `[${text}](${t.href})`;
      return text;
    })
    .join('');
}

async function listAllBlocks(blockId) {
  const blocks = [];
  let cursor;
  do {
    const res = await notion.blocks.children.list({
      block_id: blockId,
      page_size: 100,
      start_cursor: cursor,
    });
    blocks.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return blocks;
}

async function blocksToMarkdown(blockId, depth = 0) {
  const blocks = await listAllBlocks(blockId);
  const lines = [];
  const indent = '  '.repeat(depth);

  for (const b of blocks) {
    const type = b.type;
    const data = b[type];
    if (!data) continue;

    switch (type) {
      case 'paragraph': {
        const txt = richTextToMarkdown(data.rich_text);
        lines.push(txt ? `${indent}${txt}\n` : '');
        break;
      }
      case 'heading_1':
        lines.push(`## ${richTextToMarkdown(data.rich_text)}\n`);
        break;
      case 'heading_2':
        lines.push(`## ${richTextToMarkdown(data.rich_text)}\n`);
        break;
      case 'heading_3':
        lines.push(`### ${richTextToMarkdown(data.rich_text)}\n`);
        break;
      case 'bulleted_list_item':
        lines.push(`${indent}- ${richTextToMarkdown(data.rich_text)}`);
        break;
      case 'numbered_list_item':
        lines.push(`${indent}1. ${richTextToMarkdown(data.rich_text)}`);
        break;
      case 'to_do':
        lines.push(`${indent}- [${data.checked ? 'x' : ' '}] ${richTextToMarkdown(data.rich_text)}`);
        break;
      case 'quote':
        lines.push(`> ${richTextToMarkdown(data.rich_text)}\n`);
        break;
      case 'callout': {
        const icon = data.icon?.emoji ? `${data.icon.emoji} ` : '';
        lines.push(`> ${icon}${richTextToMarkdown(data.rich_text)}\n`);
        break;
      }
      case 'code': {
        const lang = data.language && data.language !== 'plain text' ? data.language : '';
        const code = (data.rich_text || []).map((t) => t.plain_text).join('');
        lines.push(`\`\`\`${lang}\n${code}\n\`\`\`\n`);
        break;
      }
      case 'divider':
        lines.push(`---\n`);
        break;
      case 'image': {
        const url = data.type === 'external' ? data.external?.url : data.file?.url;
        const caption = richTextToMarkdown(data.caption || []);
        if (url) lines.push(`![${caption}](${url})\n`);
        break;
      }
      case 'bookmark':
        if (data.url) lines.push(`[${data.url}](${data.url})\n`);
        break;
      case 'toggle':
        lines.push(`${indent}**${richTextToMarkdown(data.rich_text)}**\n`);
        break;
      case 'table': {
        const rows = await listAllBlocks(b.id);
        rows.forEach((row, rIdx) => {
          const cells = (row.table_row?.cells || []).map((c) => richTextToMarkdown(c).replace(/\|/g, '\\|'));
          lines.push(`| ${cells.join(' | ')} |`);
          if (rIdx === 0) {
            lines.push(`| ${cells.map(() => '---').join(' | ')} |`);
          }
        });
        lines.push('');
        break;
      }
      default:
        break;
    }

    if (b.has_children && type !== 'table' && type !== 'child_page' && type !== 'child_database') {
      const childMd = await blocksToMarkdown(b.id, depth + 1);
      if (childMd.trim()) lines.push(childMd);
    }
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function extractPropText(prop) {
  if (!prop) return '';
  switch (prop.type) {
    case 'title':
      return (prop.title || []).map((t) => t.plain_text).join('').trim();
    case 'rich_text':
      return (prop.rich_text || []).map((t) => t.plain_text).join('').trim();
    case 'select':
      return prop.select?.name || '';
    case 'status':
      return prop.status?.name || '';
    case 'multi_select':
      return (prop.multi_select || []).map((s) => s.name);
    case 'date':
      return prop.date?.start || '';
    default:
      return '';
  }
}

function getPageMetadata(page, parentContextTopic = '') {
  const props = page.properties || {};
  let title = '';
  let slug = '';
  let topic = parentContextTopic || '';
  let section = '';
  let tags = [];
  let publishedAt = '';
  let summary = '';

  for (const [key, prop] of Object.entries(props)) {
    const k = key.toLowerCase();
    if (prop.type === 'title') {
      title = extractPropText(prop);
    } else if (k.includes('slug') || k === 'url' || k === 'id') {
      slug = extractPropText(prop);
    } else if (k.includes('topic') || k.includes('category') || k.includes('分類') || k.includes('主題')) {
      const v = extractPropText(prop);
      if (typeof v === 'string' && v) topic = v;
    } else if (k.includes('section') || k.includes('形式') || k.includes('類型') || k.includes('type')) {
      const v = extractPropText(prop);
      if (typeof v === 'string' && v) section = v;
    } else if (k.includes('tag') || k.includes('標籤')) {
      const v = extractPropText(prop);
      if (Array.isArray(v)) tags = v;
      else if (typeof v === 'string' && v) tags = v.split(/[,，、]/).map((s) => s.trim()).filter(Boolean);
    } else if (k.includes('date') || k.includes('日期') || k.includes('publish')) {
      const v = extractPropText(prop);
      if (typeof v === 'string' && v) publishedAt = v.slice(0, 10);
    } else if (k.includes('summary') || k.includes('excerpt') || k.includes('摘要')) {
      const v = extractPropText(prop);
      if (typeof v === 'string' && v) summary = v;
    }
  }

  return {
    notionId: page.id,
    title: title || 'Untitled',
    slug,
    topic,
    section,
    tags,
    publishedAt,
    summary,
    lastEditedTime: page.last_edited_time,
    createdTime: page.created_time,
  };
}

async function queryDatabasePages(databaseId, parentTopic = '') {
  const pages = [];
  let cursor;
  do {
    const res = await notion.databases.query({
      database_id: databaseId,
      page_size: 100,
      start_cursor: cursor,
    });
    for (const p of res.results) {
      if (p.object === 'page') {
        pages.push({ page: p, parentTopic });
      }
    }
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return pages;
}

async function discoverNotionArticles(rootId, parentTopic = '', visited = new Set()) {
  const cleanId = rootId.replace(/-/g, '');
  if (visited.has(cleanId)) return [];
  visited.add(cleanId);

  const discovered = [];
  const blocks = await listAllBlocks(rootId);

  for (const b of blocks) {
    if (b.type === 'child_database') {
      const dbTitle = b.child_database?.title || parentTopic;
      console.log(`📚 Found database: "${dbTitle}" (${b.id})`);
      const dbPages = await queryDatabasePages(b.id, dbTitle);
      discovered.push(...dbPages);
    } else if (b.type === 'child_page') {
      const pageTitle = b.child_page?.title || '';
      const subBlocks = await listAllBlocks(b.id);
      const hasSubContainer = subBlocks.some(
        (sb) => sb.type === 'child_database' || sb.type === 'child_page'
      );
      if (hasSubContainer) {
        console.log(`📁 Traversing folder page: "${pageTitle}"`);
        const nested = await discoverNotionArticles(b.id, pageTitle, visited);
        discovered.push(...nested);
      } else {
        const fullPage = await notion.pages.retrieve({ page_id: b.id });
        discovered.push({ page: fullPage, parentTopic });
      }
    }
  }

  return discovered;
}

function loadExistingPostsByNotionId() {
  const map = new Map();
  if (!fs.existsSync(POSTS_DIR)) return map;
  for (const file of fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md'))) {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf-8');
    const { data } = matter(raw);
    if (data.notionId) {
      map.set(String(data.notionId), { file, data });
    }
  }
  return map;
}

function loadPublishedManifest() {
  const byTitle = new Map();
  const bySlug = new Map();
  if (!fs.existsSync(MANIFEST_PATH)) return { byTitle, bySlug };
  const list = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
  for (const item of list) {
    byTitle.set(normalizeTitle(item.title), item);
    bySlug.set(item.slug, item);
  }
  return { byTitle, bySlug };
}

function mapSectionValue(rawSection, topicName) {
  const s = String(rawSection || '').trim().toLowerCase();
  if (s === 'note' || s === '筆記') return 'note';
  if (s === 'analysis' || s === '分析') return 'analysis';
  if (s === 'article' || s === '文章') return 'article';
  return TOPIC_MAP[topicName]?.section || 'note';
}

export async function rebuildCmsIndex() {
  if (!fs.existsSync(POSTS_DIR)) fs.mkdirSync(POSTS_DIR, { recursive: true });
  const files = fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md'));
  const items = files.map((file) => {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf-8');
    const { data } = matter(raw);
    return {
      slug: data.slug || file.replace(/\.md$/, ''),
      title: data.title || '',
      section: data.section || 'note',
      topic: data.topic || 'AI 與科技',
      topicSlug: data.topicSlug || 'ai-tech',
      tags: Array.isArray(data.tags) ? data.tags : [],
      status: data.status || 'published',
      publishedAt: data.publishedAt || '',
      scheduledOrder: Number(data.scheduledOrder ?? 9999),
      notionId: data.notionId || '',
      updatedAt: data.updatedAt || '',
    };
  });

  items.sort((a, b) => {
    if (a.status !== b.status) {
      const order = { queued: 0, draft: 1, published: 2 };
      return (order[a.status] ?? 9) - (order[b.status] ?? 9);
    }
    if (a.status === 'queued') return a.scheduledOrder - b.scheduledOrder;
    return (b.publishedAt || '').localeCompare(a.publishedAt || '');
  });

  fs.mkdirSync(path.dirname(CMS_INDEX_PATH), { recursive: true });
  fs.writeFileSync(CMS_INDEX_PATH, JSON.stringify(items, null, 2), 'utf-8');
  return items;
}

async function main() {
  fs.mkdirSync(POSTS_DIR, { recursive: true });
  const existingMap = loadExistingPostsByNotionId();
  const { byTitle, bySlug } = loadPublishedManifest();

  console.log(`🔄 Syncing Notion root page: ${ROOT_PAGE_ID}`);
  const discovered = await discoverNotionArticles(ROOT_PAGE_ID);
  console.log(`✅ Discovered ${discovered.length} Notion article pages.`);

  let nextQueueOrder = 1;
  for (const { data } of existingMap.values()) {
    if (typeof data.scheduledOrder === 'number' && data.scheduledOrder < 9000) {
      nextQueueOrder = Math.max(nextQueueOrder, data.scheduledOrder + 1);
    }
  }

  let syncedCount = 0;
  let publishedMatched = 0;
  let queuedCount = 0;

  for (const { page, parentTopic } of discovered) {
    const meta = getPageMetadata(page, parentTopic);
    const existing = existingMap.get(meta.notionId);
    const manifestHit =
      (meta.slug && bySlug.get(meta.slug)) || byTitle.get(normalizeTitle(meta.title));

    // Skip unchanged pages unless force flag is passed
    if (
      existing &&
      !process.argv.includes('--force') &&
      existing.data.notionLastEdited === meta.lastEditedTime
    ) {
      continue;
    }

    const markdownBody = await blocksToMarkdown(meta.notionId);
    const topicName = manifestHit?.topic || meta.topic || 'AI 與科技';
    const topicInfo = TOPIC_MAP[topicName] || {
      slug: topicName.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-') || 'ai-tech',
      section: 'note',
    };
    const section = manifestHit?.section || mapSectionValue(meta.section, topicName);
    const slug = existing?.data.slug || manifestHit?.slug || meta.slug || slugify(meta.title, meta.notionId);
    const tags =
      meta.tags.length > 0
        ? meta.tags
        : manifestHit?.tags || [topicName];

    let status = existing?.data.status;
    let scheduledOrder = existing?.data.scheduledOrder;
    let publishedAt = existing?.data.publishedAt;

    if (!status) {
      if (manifestHit) {
        status = 'published';
        publishedAt = manifestHit.publishedAt || '2026-12-09';
        scheduledOrder = 0;
        publishedMatched += 1;
      } else {
        status = 'queued';
        publishedAt = '';
        scheduledOrder = nextQueueOrder++;
        queuedCount += 1;
      }
    }

    const frontmatter = {
      slug,
      title: meta.title,
      section,
      topic: topicName,
      topicSlug: topicInfo.slug,
      tags,
      status,
      publishedAt: publishedAt || (status === 'published' ? new Date().toISOString().slice(0, 10) : ''),
      updatedAt: (meta.lastEditedTime || new Date().toISOString()).slice(0, 10),
      scheduledOrder: scheduledOrder ?? 9999,
      notionId: meta.notionId,
      notionLastEdited: meta.lastEditedTime,
      summary: meta.summary || '',
    };

    const fileContent = matter.stringify(markdownBody + '\n', frontmatter);
    fs.writeFileSync(path.join(POSTS_DIR, `${slug}.md`), fileContent, 'utf-8');
    syncedCount += 1;
  }

  const allItems = await rebuildCmsIndex();

  // Update lastSyncAt in cms-config.json
  const cfg = fs.existsSync(CMS_CONFIG_PATH)
    ? JSON.parse(fs.readFileSync(CMS_CONFIG_PATH, 'utf-8'))
    : {};
  cfg.lastSyncAt = new Date().toISOString();
  fs.writeFileSync(CMS_CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf-8');

  console.log(
    `🎉 Sync complete! Updated: ${syncedCount} | Total in repo: ${allItems.length} (Published: ${
      allItems.filter((i) => i.status === 'published').length
    }, Queued: ${allItems.filter((i) => i.status === 'queued').length})`
  );
  if (publishedMatched || queuedCount) {
    console.log(`   Newly matched published: ${publishedMatched}, Newly queued: ${queuedCount}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('❌ Notion sync failed:', err);
    process.exit(1);
  });
}

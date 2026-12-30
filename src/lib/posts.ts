import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import {
  SECTIONS,
  SITE_CONFIG,
  TOPICS,
  TOPIC_BY_NAME,
  TOPIC_BY_SLUG,
  type SaaSPromoConfig,
  type SectionKey,
} from '../config/site';

export type PostStatus = 'published' | 'queued' | 'draft';

export interface TocItem {
  id: string;
  text: string;
  depth: 2 | 3;
}

export interface Post {
  slug: string;
  title: string;
  section: SectionKey;
  sectionLabel: string;
  topic: string;
  topicSlug: string;
  tags: string[];
  status: PostStatus;
  publishedAt: string;
  updatedAt: string;
  scheduledOrder: number;
  notionId?: string;
  summary: string;
  wordCount: number;
  readingTime: number;
  featured: boolean;
  body: string;
  html: string;
  toc: TocItem[];
}

export interface CmsConfig {
  mustReadSlugs: string[];
  dailyPublishEnabled: boolean;
  dailyPublishHourHKT: number;
  notionRootPageId: string;
  lastSyncAt: string | null;
  lastAutoPublishAt: string | null;
}

const POSTS_DIR = path.resolve(process.cwd(), 'content/posts');
const PROMOS_FILE = path.resolve(process.cwd(), 'data/promos.json');
const CMS_CONFIG_FILE = path.resolve(process.cwd(), 'data/cms-config.json');

function countCjkAndWords(text: string): number {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_\-|~]/g, ' ')
    .trim();
  const cjk = (plain.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const latin = (plain.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}

function renderMarkdownWithToc(markdown: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  let secIndex = 0;

  const renderer = new marked.Renderer();
  renderer.heading = function ({ tokens, depth }) {
    const text = this.parser.parseInline(tokens);
    const plainText = text.replace(/<[^>]+>/g, '').trim();
    if (depth === 2 || depth === 3) {
      secIndex += 1;
      const id = `sec-${secIndex}`;
      toc.push({ id, text: plainText, depth: depth as 2 | 3 });
      return `<h${depth} id="${id}">${text}</h${depth}>\n`;
    }
    return `<h${depth}>${text}</h${depth}>\n`;
  };

  const html = marked.parse(markdown || '', {
    renderer,
    gfm: true,
    breaks: false,
  }) as string;

  return { html, toc };
}

function inferTopicSlug(topicName: string): string {
  const found = TOPIC_BY_NAME.get(topicName);
  if (found) return found.slug;
  return topicName
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-|-$/g, '') || 'ai-tech';
}

function inferSection(sectionRaw: string | undefined, topicName: string): SectionKey {
  if (sectionRaw === 'note' || sectionRaw === 'analysis' || sectionRaw === 'article') {
    return sectionRaw;
  }
  const found = TOPIC_BY_NAME.get(topicName);
  if (found) return found.section;
  return 'note';
}

let cachedAllPosts: Post[] | null = null;

export function getAllPosts(includeUnpublished = false): Post[] {
  if (!cachedAllPosts) {
    if (!fs.existsSync(POSTS_DIR)) {
      cachedAllPosts = [];
    } else {
      const files = fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md'));
      const posts: Post[] = [];

      for (const file of files) {
        const fullPath = path.join(POSTS_DIR, file);
        const raw = fs.readFileSync(fullPath, 'utf-8');
        const { data, content } = matter(raw);
        const slug = String(data.slug || file.replace(/\.md$/, ''));
        const topic = String(data.topic || 'AI 與科技');
        const section = inferSection(data.section, topic);
        const topicSlug = String(data.topicSlug || inferTopicSlug(topic));
        const tags = Array.isArray(data.tags)
          ? data.tags.map((t) => String(t).trim()).filter(Boolean)
          : [];
        const wordCount = Number(data.wordCount) || countCjkAndWords(content);
        const readingTime = Number(data.readingTime) || Math.max(1, Math.round(wordCount / 380));
        const { html, toc } = renderMarkdownWithToc(content);
        const plainExcerpt = content
          .replace(/```[\s\S]*?```/g, '')
          .replace(/[#>*_`\[\]()]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 150);

        posts.push({
          slug,
          title: String(data.title || slug),
          section,
          sectionLabel: SECTIONS[section].label,
          topic,
          topicSlug,
          tags,
          status: (data.status as PostStatus) || 'published',
          publishedAt: String(data.publishedAt || '2026-12-09'),
          updatedAt: String(data.updatedAt || data.publishedAt || '2026-12-09'),
          scheduledOrder: Number(data.scheduledOrder ?? 9999),
          notionId: data.notionId ? String(data.notionId) : undefined,
          summary: String(data.summary || plainExcerpt),
          wordCount,
          readingTime,
          featured: Boolean(data.featured),
          body: content,
          html,
          toc,
        });
      }

      posts.sort((a, b) => {
        if (b.publishedAt !== a.publishedAt) return b.publishedAt.localeCompare(a.publishedAt);
        return a.slug.localeCompare(b.slug);
      });

      cachedAllPosts = posts;
    }
  }

  if (includeUnpublished) return cachedAllPosts;
  return cachedAllPosts.filter((p) => p.status === 'published');
}

export function getPublishedPosts(): Post[] {
  return getAllPosts(false);
}

export function getCmsConfig(): CmsConfig {
  try {
    if (fs.existsSync(CMS_CONFIG_FILE)) {
      return JSON.parse(fs.readFileSync(CMS_CONFIG_FILE, 'utf-8'));
    }
  } catch {
    // fallback
  }
  return {
    mustReadSlugs: SITE_CONFIG.mustReadSlugs,
    dailyPublishEnabled: true,
    dailyPublishHourHKT: 10,
    notionRootPageId: SITE_CONFIG.notionRootPageId,
    lastSyncAt: null,
    lastAutoPublishAt: null,
  };
}

export function getSaaSPromos(): SaaSPromoConfig[] {
  try {
    if (fs.existsSync(PROMOS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PROMOS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [];
}

export function getMatchingPromosForPost(post: Post): SaaSPromoConfig[] {
  return getSaaSPromos().filter((p) => {
    if (!p.enabled) return false;
    const hasTopicFilter = p.targetTopics && p.targetTopics.length > 0;
    const hasTagFilter = p.targetTags && p.targetTags.length > 0;
    if (!hasTopicFilter && !hasTagFilter) return true;
    if (hasTopicFilter && p.targetTopics.includes(post.topicSlug)) return true;
    if (hasTagFilter && post.tags.some((t) => p.targetTags.includes(t))) return true;
    return false;
  });
}

export function getTopicCounts(posts: Post[]) {
  const counts = new Map<string, number>();
  for (const post of posts) {
    counts.set(post.topicSlug, (counts.get(post.topicSlug) || 0) + 1);
  }
  const known = TOPICS.map((t) => ({
    ...t,
    count: counts.get(t.slug) || 0,
  }));
  // Include any extra dynamic topics synced from Notion
  for (const post of posts) {
    if (!TOPIC_BY_SLUG.has(post.topicSlug) && !known.some((k) => k.slug === post.topicSlug)) {
      known.push({
        slug: post.topicSlug,
        name: post.topic,
        section: post.section,
        count: counts.get(post.topicSlug) || 0,
      });
    }
  }
  return known;
}

export function getTagCounts(posts: Post[]) {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.tags) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function getMustReadPosts(posts: Post[]): Post[] {
  const cfg = getCmsConfig();
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const picked: Post[] = [];
  for (const slug of cfg.mustReadSlugs) {
    const p = bySlug.get(slug);
    if (p) picked.push(p);
  }
  if (picked.length < 5) {
    for (const p of posts) {
      if (!picked.some((x) => x.slug === p.slug)) {
        picked.push(p);
      }
      if (picked.length >= 5) break;
    }
  }
  return picked.slice(0, 5);
}

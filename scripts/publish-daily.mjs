#!/usr/bin/env node
/**
 * Daily Auto-Publisher for HTBnote
 * Publishes 1 queued (unpublished) article per day (HKT 10:00 via GitHub Actions).
 */
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { rebuildCmsIndex } from './sync-notion.mjs';

const POSTS_DIR = path.resolve(process.cwd(), 'content/posts');
const CMS_CONFIG_PATH = path.resolve(process.cwd(), 'data/cms-config.json');

function getTodayHKT() {
  const now = new Date();
  const hkt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return hkt.toISOString().slice(0, 10);
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const force = args.includes('--force');
  const slugIdx = args.indexOf('--slug');
  const targetSlug = slugIdx >= 0 ? args[slugIdx + 1] : null;
  const countIdx = args.indexOf('--count');
  const count = countIdx >= 0 ? Math.max(1, Number(args[countIdx + 1]) || 1) : 1;

  const cfg = fs.existsSync(CMS_CONFIG_PATH)
    ? JSON.parse(fs.readFileSync(CMS_CONFIG_PATH, 'utf-8'))
    : { dailyPublishEnabled: true };

  if (!cfg.dailyPublishEnabled && !force && !targetSlug) {
    console.log('⏸️ Daily auto-publish is paused in data/cms-config.json. Exiting.');
    return;
  }

  if (!fs.existsSync(POSTS_DIR)) {
    console.log('ℹ️ No posts directory found.');
    return;
  }

  const files = fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md'));
  const queued = [];

  for (const file of files) {
    const fullPath = path.join(POSTS_DIR, file);
    const raw = fs.readFileSync(fullPath, 'utf-8');
    const parsed = matter(raw);
    const slug = parsed.data.slug || file.replace(/\.md$/, '');
    if (targetSlug) {
      if (slug === targetSlug) {
        queued.push({ file, fullPath, parsed, slug, order: 0 });
      }
    } else if (parsed.data.status === 'queued') {
      queued.push({
        file,
        fullPath,
        parsed,
        slug,
        order: Number(parsed.data.scheduledOrder ?? 9999),
      });
    }
  }

  queued.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));

  if (queued.length === 0) {
    console.log('✅ No queued articles remaining to publish.');
    return;
  }

  const toPublish = queued.slice(0, targetSlug ? 1 : count);
  const today = getTodayHKT();

  for (const item of toPublish) {
    console.log(`🚀 Publishing: [${item.slug}] ${item.parsed.data.title} (date: ${today})`);
    if (!dryRun) {
      item.parsed.data.status = 'published';
      item.parsed.data.publishedAt = today;
      item.parsed.data.updatedAt = today;
      item.parsed.data.scheduledOrder = 0;
      const updated = matter.stringify(item.parsed.content, item.parsed.data);
      fs.writeFileSync(item.fullPath, updated, 'utf-8');
    }
  }

  if (!dryRun) {
    await rebuildCmsIndex();
    cfg.lastAutoPublishAt = new Date().toISOString();
    fs.writeFileSync(CMS_CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf-8');
  }

  console.log(`🎉 Done! Published ${toPublish.length} article(s).`);
}

main().catch((err) => {
  console.error('❌ Daily publish failed:', err);
  process.exit(1);
});

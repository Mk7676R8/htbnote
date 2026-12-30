import type { APIRoute } from 'astro';
import { getPublishedPosts } from '../lib/posts';

export const GET: APIRoute = () => {
  const posts = getPublishedPosts().map((p) => ({
    slug: p.slug,
    title: p.title,
    section: p.section,
    sectionLabel: p.sectionLabel,
    topic: p.topic,
    topicSlug: p.topicSlug,
    tags: p.tags,
    summary: p.summary,
    publishedAt: p.publishedAt,
  }));

  return new Response(JSON.stringify(posts), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};

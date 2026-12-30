import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { SITE_CONFIG } from '../config/site';
import { getPublishedPosts } from '../lib/posts';

export const GET: APIRoute = (context) => {
  const posts = getPublishedPosts().slice(0, 50);
  return rss({
    title: SITE_CONFIG.title,
    description: SITE_CONFIG.description,
    site: context.site || 'https://htbnote.com',
    items: posts.map((post) => ({
      title: post.title,
      pubDate: new Date(post.publishedAt),
      description: post.summary,
      link: `/post/${post.slug}`,
      categories: [post.topic, ...post.tags],
    })),
    customData: '<language>zh-hk</language>',
  });
};

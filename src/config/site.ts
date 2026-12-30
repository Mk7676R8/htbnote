export type SectionKey = 'note' | 'analysis' | 'article';

export interface SectionConfig {
  key: SectionKey;
  label: string;
  description: string;
}

export interface TopicConfig {
  slug: string;
  name: string;
  section: SectionKey;
  description?: string;
}

export interface SaaSPromoConfig {
  id: string;
  enabled: boolean;
  badge: string;
  title: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  /** Empty array = show on all posts; otherwise match topic slug or tag */
  targetTopics: string[];
  targetTags: string[];
  placement: 'inline-bottom' | 'sidebar' | 'both';
}

export const SITE_CONFIG = {
  title: 'How to basic 筆記',
  fullTitle: 'How to basic 筆記｜AI、系統架構、產品拆解與增長知識庫',
  description: '拆解 AI、系統架構、產品設計與現代生活底層邏輯的知識庫。',
  author: 'Joe Chan',
  authorUrl: 'https://www.linkedin.com/',
  copyrightYear: 2026,
  defaultLocale: 'zh-HK',
  notionRootPageId: '430305bd73768162ade3dfc9d591ed92',
  dailyPublishTimeHKT: '10:00',
  /** Featured 5 must-read slugs (configurable via CMS) */
  mustReadSlugs: ['htb-273', 'htb-277', 'htb-201', 'htb-238', 'htb-294'],
};

export const SECTIONS: Record<SectionKey, SectionConfig> = {
  note: {
    key: 'note',
    label: '筆記',
    description: 'AI 工具實測、系統架構、職場生產力與創作方法的結構化筆記。',
  },
  analysis: {
    key: 'analysis',
    label: '分析',
    description: '深度拆解科技產品、商業模式、品牌策略、增長飛輪與會員系統。',
  },
  article: {
    key: 'article',
    label: '文章',
    description: '行為心理、習慣系統、健康與當代生活觀察的長篇思考。',
  },
};

export const TOPICS: TopicConfig[] = [
  { slug: 'ai-tech', name: 'AI 與科技', section: 'note' },
  { slug: 'claude', name: 'Claude', section: 'note' },
  { slug: 'chatgpt', name: 'ChatGPT', section: 'note' },
  { slug: 'gemini', name: 'Gemini', section: 'note' },
  { slug: 'muse', name: 'Muse', section: 'note' },
  { slug: 'manus', name: 'Manus', section: 'note' },
  { slug: 'iphone-guide', name: 'iPhone 實用教學', section: 'note' },
  { slug: 'system-architecture', name: '系統架構', section: 'note' },
  { slug: 'product-teardown', name: '產品與軟件拆解', section: 'analysis' },
  { slug: 'work-productivity', name: '職場與生產力', section: 'note' },
  { slug: 'startup-money', name: '創業與金錢', section: 'analysis' },
  { slug: 'writing-creation', name: '寫作與創作', section: 'note' },
  { slug: 'psychology-habits', name: '心理與習慣', section: 'article' },
  { slug: 'life-observation', name: '生活觀察', section: 'article' },
  { slug: 'health-running', name: '健康與跑步', section: 'article' },
  { slug: 'brand-consumer', name: '品牌與消費', section: 'analysis' },
  { slug: 'marketing-growth', name: '行銷與增長', section: 'analysis' },
  { slug: 'membership-systems', name: '會員系統', section: 'analysis' },
];

export const TOPIC_BY_NAME = new Map(TOPICS.map((t) => [t.name, t]));
export const TOPIC_BY_SLUG = new Map(TOPICS.map((t) => [t.slug, t]));

/** Default SaaS product promo slots (can be managed in /admin CMS & data/promos.json) */
export const DEFAULT_SAAS_PROMOS: SaaSPromoConfig[] = [];

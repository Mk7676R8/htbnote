export type TagColorClass =
  | 'tag-teal'
  | 'tag-purple'
  | 'tag-slate'
  | 'tag-rose'
  | 'tag-amber'
  | 'tag-green'
  | 'tag-neutral';

const TAG_COLOR_MAP: Record<string, TagColorClass> = {
  // Teal / Mint
  '使用者體驗': 'tag-teal',
  '網路效應': 'tag-teal',
  '產品設計': 'tag-teal',
  '軟件拆解': 'tag-teal',
  // Purple
  'AI Agent': 'tag-purple',
  '科技趨勢': 'tag-purple',
  'AI 工具': 'tag-purple',
  'AI 實測': 'tag-purple',
  '行為心理': 'tag-purple',
  '內容創作': 'tag-purple',
  'ChatGPT': 'tag-purple',
  'Gemini': 'tag-purple',
  'Manus': 'tag-purple',
  'Muse': 'tag-purple',
  '深度思考': 'tag-purple',
  'Claude Code': 'tag-purple',
  // Slate-Blue
  '演算法': 'tag-slate',
  '分散式與高併發': 'tag-slate',
  '數據架構': 'tag-slate',
  '工程取捨': 'tag-slate',
  '系統架構': 'tag-slate',
  'IPhone 實用教學': 'tag-slate',
  'iPhone 實用教學': 'tag-slate',
  'Cursor': 'tag-slate',
  // Rose
  '品牌定位': 'tag-rose',
  '行銷策略': 'tag-rose',
  '消費心理': 'tag-rose',
  '品牌拆解': 'tag-rose',
  '寫作方法': 'tag-rose',
  // Amber
  '定價與變現': 'tag-amber',
  '增長飛輪': 'tag-amber',
  '留客策略': 'tag-amber',
  '商業模式': 'tag-amber',
  '創業策略': 'tag-amber',
  '決策思維': 'tag-amber',
  '忠誠度設計': 'tag-amber',
  '會員系統': 'tag-amber',
  '增長與留存': 'tag-amber',
  'Claude': 'tag-amber',
  // Green
  '個人系統': 'tag-green',
  '習慣系統': 'tag-green',
  '耐力與複利': 'tag-green',
  '個人成長': 'tag-green',
  '健康管理': 'tag-green',
  // Neutral
  '工作效率': 'tag-neutral',
  '生活觀察': 'tag-neutral',
  '當代日常': 'tag-neutral',
  '職場與職涯': 'tag-neutral',
};

const PALETTE: TagColorClass[] = [
  'tag-teal',
  'tag-purple',
  'tag-slate',
  'tag-rose',
  'tag-amber',
  'tag-green',
  'tag-neutral',
];

export function getTagColorClass(tag: string): TagColorClass {
  if (TAG_COLOR_MAP[tag]) return TAG_COLOR_MAP[tag];
  let hash = 0;
  for (let i = 0; i < tag.length; i++) {
    hash = (hash * 31 + tag.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

import { z } from 'zod';

/**
 * 三大游玩模式：
 * - character:  默认 · 角色声优（同作品主角团 + 人气声优配音）
 * - anime:      番剧暗线（制作公司 / 特色标签 / 年代 / 评分段 / 监督脚本）
 * - tag-blitz:  标签乱斗（纯 Bangumi 特色社区 Tag 自动碰撞）
 */
export const GameModeSchema = z.enum(['character', 'anime', 'tag-blitz']);
export type GameMode = z.infer<typeof GameModeSchema>;

export const PlayTypeSchema = z.enum(['daily', 'archive', 'endless']);
export type PlayType = z.infer<typeof PlayTypeSchema>;

export const DifficultyLevelSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);
export type DifficultyLevel = z.infer<typeof DifficultyLevelSchema>;

export const TileItemSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  originalName: z.string().optional(),
  subText: z.string().optional(),
  originalSubText: z.string().optional(),
  imageUrl: z.string().url().nullable(),
  bgmUrl: z.string().url(),
  groupIndex: DifficultyLevelSchema,
  redHerringHint: z.string().optional(),
  redHerringHintEn: z.string().optional(),
});
export type TileItem = z.infer<typeof TileItemSchema>;

export const PuzzleGroupSchema = z.object({
  level: DifficultyLevelSchema,
  dimension: z.string(),
  dimensionEn: z.string().optional(),
  category: z.string(),
  categoryEn: z.string().optional(),
  description: z.string(),
  descriptionEn: z.string().optional(),
  colorHex: z.string(),
  emoji: z.string(),
  items: z.array(TileItemSchema).length(4),
});
export type PuzzleGroup = z.infer<typeof PuzzleGroupSchema>;

export const PuzzleResponseSchema = z.object({
  id: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mode: GameModeSchema,
  playType: PlayTypeSchema,
  seed: z.string(),
  puzzleNumber: z.number().int().nonnegative(),
  isFallback: z.boolean().default(false),
  isCustomOverride: z.boolean().default(false),
  groups: z.array(PuzzleGroupSchema).length(4),
  shuffledTiles: z.array(TileItemSchema).length(16),
});
export type PuzzleResponse = z.infer<typeof PuzzleResponseSchema>;

export interface DifficultyTheme {
  level: DifficultyLevel;
  label: string;
  labelEn: string;
  emoji: string;
  colorHex: string;
  bgClass: string;
  badgeClass: string;
  titleClass: string;
  descClass: string;
}

/**
 * 昼/夜双主题自适应 4 色难度体系：
 * - 昼间漫画风：明快高饱和四色底板 + 墨黑字
 * - 深夜番暗黑风：深邃霓虹暗色底板 + 对应亮霓虹边框与高对比亮色文字（每一行字都随主题同步变色）
 */
export const DIFFICULTY_THEMES: Record<DifficultyLevel, DifficultyTheme> = {
  0: {
    level: 0,
    label: '直球入门',
    labelEn: 'Straightforward',
    emoji: '🟨',
    colorHex: '#FFD600',
    bgClass: 'diff-banner-0',
    badgeClass: 'diff-badge-0',
    titleClass: 'diff-title-0',
    descClass: 'diff-desc-0',
  },
  1: {
    level: 1,
    label: '进阶暗线',
    labelEn: 'Tricky',
    emoji: '🟩',
    colorHex: '#A3E635',
    bgClass: 'diff-banner-1',
    badgeClass: 'diff-badge-1',
    titleClass: 'diff-title-1',
    descClass: 'diff-desc-1',
  },
  2: {
    level: 2,
    label: '老饕推理',
    labelEn: 'Deep Cut',
    emoji: '🟦',
    colorHex: '#38BDF8',
    bgClass: 'diff-banner-2',
    badgeClass: 'diff-badge-2',
    titleClass: 'diff-title-2',
    descClass: 'diff-desc-2',
  },
  3: {
    level: 3,
    label: '硬核陷阱',
    labelEn: 'Expert Trap',
    emoji: '🟪',
    colorHex: '#C084FC',
    bgClass: 'diff-banner-3',
    badgeClass: 'diff-badge-3',
    titleClass: 'diff-title-3',
    descClass: 'diff-desc-3',
  },
};

export interface ModeCatalogItem {
  id: GameMode;
  title: string;
  titleEn: string;
  shortTitle: string;
  tier: 'main' | 'chill';
  tierLabel: string;
  tierLabelEn: string;
  tagline: string;
  taglineEn: string;
}

export const MODE_CATALOG: ModeCatalogItem[] = [
  {
    id: 'character',
    title: '角色声优',
    titleEn: 'Character & CV',
    shortTitle: '角色',
    tier: 'main',
    tierLabel: '默认',
    tierLabelEn: 'Default',
    tagline: '主角团与人气声优连线',
    taglineEn: 'Main casts & shared voice actors',
  },
  {
    id: 'anime',
    title: '番剧暗线',
    titleEn: 'Anime Links',
    shortTitle: '番剧',
    tier: 'main',
    tierLabel: '进阶',
    tierLabelEn: 'Advanced',
    tagline: '厂牌、标签、年代、评分与名监督',
    taglineEn: 'Studios, tags, eras, ratings & directors',
  },
  {
    id: 'tag-blitz',
    title: '标签乱斗',
    titleEn: 'Tag Blitz',
    shortTitle: '乱斗',
    tier: 'chill',
    tierLabel: '换换口味',
    tierLabelEn: 'Casual',
    tagline: '纯社区特色标签轻快碰撞',
    taglineEn: 'Fast-paced Bangumi community tags',
  },
];

export const MAX_MISTAKES = 4;
export const MAX_HINTS = 4;
export const ARCHIVE_DAYS = 14;
export const TAG_BLITZ_UNLOCK_DAYS = 3;
export const ENDLESS_UNLOCK_DAYS = 7;
export const REVEAL_UNLOCK_DAYS = 14;

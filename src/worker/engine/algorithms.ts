import { createPrng, seededSample, seededShuffle } from './prng';
import {
  CREATOR_RULES,
  ENSEMBLE_POOL,
  ERA_AND_SOURCE_RULES,
  SEIYUU_POOL,
  STUDIO_RULES,
  THEME_TAG_RULES,
  type AnimeRule,
  type EnsembleEntry,
  type SeiyuuEntry,
} from './rules-pool';

/**
 * 番剧暗线（anime）出题算法版本标识：
 * - v1-mixed:    旧版 4 维度固定槽位（制作公司 + 标签 + 年代/原作 + 监督/评分）
 * - v2-raw-tags: 主打版（前 3 组在原生标签/制作公司/原作载体间动态混排不套模板；
 *                第 4 组紫色高难位轮换主创关联/年份/年代/评分/冷门标签，保留“排除法保底 + 猜中超爽”的乐趣）
 */
export type AnimeAlgorithmId = 'v1-mixed' | 'v2-raw-tags';

export const ACTIVE_ANIME_ALGORITHM: AnimeAlgorithmId = 'v2-raw-tags';

/** 跨天去重冷却窗口（天） */
export const COOLDOWN_DAYS = 7;

/**
 * 高度重叠的父子/近义标签互斥表：避免同一盘 16 格里出现难以区分的规则组合。
 */
export const EXCLUSIVE_TAG_PAIRS: ReadonlyArray<[string, string]> = [
  ['tag-music', 'tag-band'],
  ['tag-music', 'tag-idol'],
  ['tag-band', 'tag-idol'],
  ['tag-game', 'tag-galgame'],
  ['tag-mystery', 'tag-suspense'],
  ['tag-mystery', 'tag-mindgame'],
  ['tag-suspense', 'tag-mindgame'],
  ['tag-scifi', 'tag-cyberpunk'],
  ['tag-scifi', 'tag-mecha'],
  ['tag-scifi', 'tag-postapoc'],
  ['tag-isekai', 'tag-fantasy'],
  ['tag-battle', 'tag-hotblooded'],
  ['tag-sliceoflife', 'tag-healing'],
  ['tag-sliceoflife', 'tag-school'],
  ['tag-romance', 'tag-harem'],
  ['tag-romance', 'tag-youth'],
  ['tag-school', 'tag-youth'],
  ['tag-tearjerker', 'tag-depressing'],
  ['tag-horror', 'tag-depressing'],
  // 跨维度互斥：制作公司与强绑定主创/题材
  ['studio-shaft', 'creator-shinbo'],
  ['studio-trigger', 'creator-imaishi'],
  ['studio-houbunsha', 'tag-sliceoflife'],
  ['studio-houbunsha', 'tag-healing'],
  ['studio-sunrise', 'tag-mecha'],
  ['source-lightnovel', 'tag-isekai'],
];

/**
 * 去包装后的 Bangumi 原生公共标签规则池（共 36 条）：
 * 直接展示真实 Bangumi 标签名，并在说明中如实写明判定口径（meta_tags + 社区 Top 5 高频标签）。
 */
export const RAW_TAG_RULES: AnimeRule[] = THEME_TAG_RULES.map((rule) => {
  const primaryTag = (rule.matchTags && rule.matchTags[0]) || rule.tags?.[0] || rule.category;
  return {
    ...rule,
    dimension: 'BGM 标签',
    dimensionEn: 'BGM Tag',
    category: `标签「${primaryTag}」`,
    categoryEn: `Tag "${primaryTag}"`,
    description: `Bangumi 官方或社区高频（Top 5）公共标签包含「${primaryTag}」。`,
    descriptionEn: `Tagged "${primaryTag}" in Bangumi meta_tags or top 5 community tags.`,
  };
});

/**
 * 客观制作公司 + 原作载体池（可用于前 3 组动态混排，打破“永远全是标签”的套路）
 */
const SOURCE_RULES: AnimeRule[] = ERA_AND_SOURCE_RULES.filter(
  (r) => !r.airDate || r.airDate.length === 0,
).map((rule) => {
  const primaryTag = (rule.matchTags && rule.matchTags[0]) || rule.tags?.[0] || rule.category;
  return {
    ...rule,
    dimension: '原作载体',
    dimensionEn: 'Source',
    category: `标签「${primaryTag}」`,
    categoryEn: `Tag "${primaryTag}"`,
    description: `Bangumi 官方或社区高频（Top 5）公共标签包含「${primaryTag}」。`,
    descriptionEn: `Tagged "${primaryTag}" in Bangumi meta_tags or top 5 community tags.`,
    rankMax: 10000,
  };
});

const STUDIO_CLEAN_RULES: AnimeRule[] = STUDIO_RULES.map((rule) => ({
  ...rule,
  rankMax: 5000,
}));

export const OBJECTIVE_EXTRA_RULES: AnimeRule[] = [...STUDIO_CLEAN_RULES, ...SOURCE_RULES];

/**
 * 紫色高难位（Level 3）专属挑战池：
 * 汇集“难但猜中超有成就感”的规则（主创关联 / 经典年份 / 世纪老番 / 高分殿堂），
 * 并统一修正主创文案为客观口径（不再把监督/总监督/脚本混称为“监督作品”）。
 */
const ERA_PRE_2000_RULE: AnimeRule = {
  id: 'era-pre2000',
  bucket: 'era',
  dimension: '播出年代',
  dimensionEn: 'Classic Era',
  category: '2000 年前经典老番',
  categoryEn: 'Pre-2000 Classics',
  description: '首播于 1999 年及以前的世纪末/上世纪动画经典。',
  descriptionEn: 'Classic anime that premiered in 1999 or earlier.',
  airDate: ['>=1970-01-01', '<=1999-12-31'],
  rankMax: 5000,
};

const CLEAN_CREATOR_AND_SCORE_RULES: AnimeRule[] = CREATOR_RULES.map((rule) => {
  if (rule.rating && rule.rating.length > 0) {
    return rule;
  }
  const personTag = (rule.matchTags && rule.matchTags[0]) || rule.tags?.[0] || rule.category;
  return {
    ...rule,
    dimension: '主创关联',
    dimensionEn: 'Creator Tag',
    category: `主创关联「${personTag}」`,
    categoryEn: `Creator Tag "${personTag}"`,
    description: `Bangumi 官方或社区高频（Top 5）标签关联「${personTag}」（含监督、总监督、脚本或核心主创）。`,
    descriptionEn: `Tagged "${personTag}" in Bangumi meta_tags or top 5 tags (director, chief director, writer, or key staff).`,
    rankMax: 5000,
  };
});

const ERA_ONLY_RULES: AnimeRule[] = ERA_AND_SOURCE_RULES.filter(
  (r) => r.airDate && r.airDate.length > 0,
).map((rule) => ({
  ...rule,
  rankMax: 3000,
}));

export const PURPLE_WILDCARD_RULES: AnimeRule[] = [
  ...CLEAN_CREATOR_AND_SCORE_RULES,
  ...ERA_ONLY_RULES,
  ERA_PRE_2000_RULE,
];

export interface RankWindow {
  rankMin: number;
  rankMax: number;
  offset: number;
  band: 'popular' | 'mid' | 'deep';
}

/**
 * 分层加权 Rank 抽样窗口：
 * 打破原先“sort=rank + offset 0/4/8 只拉前 35 部”的瓶颈，
 * 在热门层（1~1500）、中段怀旧层（1501~5000）、冷门考古层（5001~10000）之间按权重分层抽取，
 * 并结合组别难度（level 0 偏热门，level 2/3 允许更多怀旧与冷门）。
 */
export function pickAnimeRankWindow(
  level: number,
  rng: () => number,
  rule: AnimeRule,
): RankWindow {
  const ruleCap = rule.rankMax ?? 10000;

  // 评分殿堂（rankMax <= 1000）直接遵守其上限
  if (ruleCap <= 1000) {
    return {
      rankMin: 1,
      rankMax: ruleCap,
      offset: Math.floor(rng() * 4) * 6,
      band: 'popular',
    };
  }

  // 单一年份/老番/制作公司/主创的池子体量相对较小，偏热门~中段拉取避免空池
  if (rule.airDate && rule.airDate.length > 0) {
    return {
      rankMin: 1,
      rankMax: Math.min(3500, ruleCap),
      offset: Math.floor(rng() * 3) * 6,
      band: 'mid',
    };
  }
  if (rule.bucket === 'studio' || rule.bucket === 'creator') {
    return {
      rankMin: 1,
      rankMax: Math.min(5000, ruleCap),
      offset: Math.floor(rng() * 4) * 6,
      band: 'popular',
    };
  }

  // 公共标签池：按组别调整分层权重 [热门层, 中段怀旧层, 冷门考古层]
  // 整体加权约为：热门 55% / 中段怀旧 30% / 冷门考古 15%
  const thresholds: [number, number] =
    level === 0
      ? [0.75, 0.95] // 黄色组：75% 热门 + 20% 中段 + 5% 冷门
      : level === 1
        ? [0.60, 0.90] // 绿色组：60% 热门 + 30% 中段 + 10% 冷门
        : level === 2
          ? [0.45, 0.80] // 蓝色组：45% 热门 + 35% 中段 + 20% 冷门
          : [0.35, 0.72]; // 紫色组：35% 热门 + 37% 中段 + 28% 冷门

  const roll = rng();
  if (roll < thresholds[0]) {
    return {
      rankMin: 1,
      rankMax: Math.min(1500, ruleCap),
      offset: Math.floor(rng() * 6) * 8,
      band: 'popular',
    };
  }
  if (roll < thresholds[1]) {
    return {
      rankMin: 1501,
      rankMax: Math.min(5000, ruleCap),
      offset: Math.floor(rng() * 5) * 8,
      band: 'mid',
    };
  }
  return {
    rankMin: 5001,
    rankMax: Math.min(10000, ruleCap),
    offset: Math.floor(rng() * 4) * 8,
    band: 'deep',
  };
}

function hasRuleConflict(rules: AnimeRule[]): boolean {
  const idSet = new Set(rules.map((r) => r.id));
  if (idSet.size !== rules.length) return true;
  return EXCLUSIVE_TAG_PAIRS.some(([a, b]) => idSet.has(a) && idSet.has(b));
}

function parseDayIndex(dateStr: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return 0;
  const utcMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const epochMs = Date.UTC(2025, 0, 1);
  return Math.floor((utcMs - epochMs) / 86_400_000);
}

/**
 * 确定性双射洗牌轮询器（Bijective Shuffled-Cycle）：
 * 1. 同一轮内严格双射（pool.length 天内零重复）
 * 2. 跨轮边界也严格满足至少 COOLDOWN_DAYS 天冷却
 */
function buildBijectiveCycle<T extends { id: number | string }>(
  pool: T[],
  namespace: string,
  cycle: number,
  avoidHeadIds?: Set<number | string>,
): T[] {
  const arr = seededShuffle(pool, createPrng(`${namespace}:cycle:${cycle}`));
  if (avoidHeadIds && arr.length > COOLDOWN_DAYS * 2) {
    let swapCursor = arr.length - 1;
    for (let i = 0; i < COOLDOWN_DAYS; i++) {
      if (avoidHeadIds.has(arr[i].id)) {
        while (swapCursor >= COOLDOWN_DAYS && avoidHeadIds.has(arr[swapCursor].id)) {
          swapCursor--;
        }
        if (swapCursor >= COOLDOWN_DAYS) {
          [arr[i], arr[swapCursor]] = [arr[swapCursor], arr[i]];
          swapCursor--;
        }
      }
    }
  }
  return arr;
}

function pickFromShuffledCycle<T extends { id: number | string }>(
  pool: T[],
  namespace: string,
  dayIndex: number,
  attemptOffset = 0,
): T {
  const n = pool.length;
  const shifted = dayIndex + attemptOffset;
  const idx = ((shifted % n) + n) % n;
  const cycle = Math.floor(shifted / n);

  const prev = buildBijectiveCycle(pool, namespace, cycle - 1);
  const prevTail = new Set(prev.slice(Math.max(0, n - COOLDOWN_DAYS)).map((x) => x.id));
  const current = buildBijectiveCycle(pool, namespace, cycle, prevTail);
  return current[idx];
}

/**
 * 为 v2-raw-tags 构建整轮无冲突日排期：
 * 36 条标签 ÷ 每天 4 条 = 每轮 9 天零重复；跨轮交界处尽量避开上一轮末尾。
 */
function buildRawTagCycle(cycle: number): AnimeRule[][] {
  const daysPerCycle = Math.floor(RAW_TAG_RULES.length / 4);
  for (let tries = 0; tries < 40; tries++) {
    const shuffled = seededShuffle(RAW_TAG_RULES, createPrng(`anime-tag-cycle:${cycle}:v${tries}`));
    const groups: AnimeRule[][] = [];
    let ok = true;
    for (let d = 0; d < daysPerCycle; d++) {
      const slice = shuffled.slice(d * 4, d * 4 + 4);
      if (hasRuleConflict(slice)) {
        ok = false;
        break;
      }
      groups.push(slice);
    }
    if (ok) return groups;
  }
  const fallback = seededShuffle(RAW_TAG_RULES, createPrng(`anime-tag-cycle-fb:${cycle}`));
  return Array.from({ length: daysPerCycle }, (_, d) => fallback.slice(d * 4, d * 4 + 4));
}

function pickDailyRawTagsByCycle(dateStr: string, attempt: number): AnimeRule[] {
  const daysPerCycle = Math.floor(RAW_TAG_RULES.length / 4);
  const dayIdx = parseDayIndex(dateStr);
  const cycle = Math.floor(dayIdx / daysPerCycle);
  const slot = ((dayIdx % daysPerCycle) + daysPerCycle) % daysPerCycle;

  if (attempt === 0) {
    const prevCycle = buildRawTagCycle(cycle - 1);
    const prevTailIds = new Set(prevCycle.slice(-2).flat().map((r) => r.id));
    const curCycle = buildRawTagCycle(cycle);
    const ordered = [...curCycle].sort((a, b) => {
      const ca = a.filter((r) => prevTailIds.has(r.id)).length;
      const cb = b.filter((r) => prevTailIds.has(r.id)).length;
      return ca - cb;
    });
    return ordered[slot];
  }

  const altCycle = buildRawTagCycle(cycle * 17 + attempt);
  return altCycle[(slot + attempt) % altCycle.length];
}

/**
 * v2-raw-tags 每日动态混排策略：
 * - 不写死“第 0 组一定是公司、第 1 组一定是标签”的机械模板；
 * - 前 3 组（黄/绿/蓝）：以 Bangumi 原生标签为主，约 50% 的日子动态混入 1 条客观制作公司/原作载体，
 *   并在前 3 组内随机打散位置，让玩家每天都有新鲜感；
 * - 第 4 组（紫·高难位）：约 75% 的日子从 PURPLE_WILDCARD_RULES（主创关联/年份/老番/高分殿堂）轮询抽取，
 *   约 25% 的日子保留为纯原生标签，连“紫色位一定是什么”都不套死模板。
 */
function buildV2DynamicRuleSet(dateStr: string, attempt: number): AnimeRule[] | null {
  const dayIdx = parseDayIndex(dateStr);
  const rng = createPrng(`v2-mix:${dateStr}:try${attempt}`);
  const baseTags = pickDailyRawTagsByCycle(dateStr, attempt);

  // 前 3 组：2~3 条原生标签 + 0~1 条制作公司/原作载体，并打散顺序
  const mixObjective = rng() < 0.5;
  let frontThree: AnimeRule[];
  if (mixObjective) {
    const objRule = pickFromShuffledCycle(OBJECTIVE_EXTRA_RULES, 'v2-obj-pool', dayIdx, attempt * 5);
    frontThree = seededShuffle([baseTags[0], baseTags[1], objRule], rng);
  } else {
    frontThree = seededShuffle([baseTags[0], baseTags[1], baseTags[2]], rng);
  }

  // 第 4 组（紫色高难位）：75% 抽高难挑战池（主创/年份/老番/高分），25% 留纯标签
  const useWildcardPurple = rng() < 0.75;
  const purpleRule = useWildcardPurple
    ? pickFromShuffledCycle(PURPLE_WILDCARD_RULES, 'v2-purple-pool', dayIdx, attempt * 7)
    : baseTags[3];

  const candidate = [...frontThree, purpleRule];
  if (hasRuleConflict(candidate)) {
    // 若与动态混入的规则撞车，退回当日纯 4 标签组合兜底
    return hasRuleConflict(baseTags) ? null : baseTags;
  }
  return candidate;
}

/**
 * 根据指定算法版本、日期与尝试序号，抽取 4 条候选规则。
 * 返回 null 表示该次抽样命中了规则层互斥条件，应跳过并进入下一次尝试。
 */
export function selectAnimeRuleSet(
  dateStr: string,
  seed: string,
  attempt: number,
  algorithm: AnimeAlgorithmId = ACTIVE_ANIME_ALGORITHM,
): AnimeRule[] | null {
  if (algorithm === 'v1-mixed') {
    const rng = createPrng(`anime-rules:${seed}:try${attempt}`);
    const r0 = seededSample(STUDIO_RULES, 1, rng)[0];
    const r1 = seededSample(THEME_TAG_RULES, 1, rng)[0];
    const r2 = seededSample(ERA_AND_SOURCE_RULES, 1, rng)[0];
    const r3 = seededSample(CREATOR_RULES, 1, rng)[0];

    if (hasRuleConflict([r0, r1, r2, r3])) {
      return null;
    }
    return [r0, r1, r2, r3];
  }

  const isDailyDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
  if (isDailyDate) {
    return buildV2DynamicRuleSet(dateStr, attempt);
  }

  const rng = createPrng(`anime-raw-tags-fallback:${seed}:try${attempt}`);
  const selected = seededSample(RAW_TAG_RULES, 4, rng);
  return hasRuleConflict(selected) ? null : selected;
}

export function getAnimeMaxAttempts(algorithm: AnimeAlgorithmId = ACTIVE_ANIME_ALGORITHM): number {
  return algorithm === 'v2-raw-tags' ? 8 : 5;
}

export interface CharacterCastSelection {
  ensemble: EnsembleEntry;
  easySeiyuu: SeiyuuEntry;
  medSeiyuu: SeiyuuEntry;
  hardSeiyuu: SeiyuuEntry;
}

const EASY_SEIYUU = SEIYUU_POOL.filter((s) => s.tier === 'easy');
const MED_SEIYUU = SEIYUU_POOL.filter((s) => s.tier === 'medium');
const HARD_SEIYUU = SEIYUU_POOL.filter((s) => s.tier === 'hard');

/**
 * 角色/声优模式的确定性轮询选角：
 * - 主角团池（65 部）：整轮 ~65 天零重复，跨轮至少 7 天冷却
 * - 声优池（209 位，分 easy/medium/hard 三档各 ~70 人）：每档整轮 ~70 天零重复，跨轮至少 7 天冷却
 */
export function selectCharacterCast(dateStr: string, attempt: number): CharacterCastSelection {
  const dayIdx = parseDayIndex(dateStr);
  const shift = attempt * 11;

  const ensemble = pickFromShuffledCycle(ENSEMBLE_POOL, 'ensemble-v2', dayIdx, shift);
  const easySeiyuu = pickFromShuffledCycle(EASY_SEIYUU, 'seiyuu-easy-v2', dayIdx, shift);
  const medSeiyuu = pickFromShuffledCycle(MED_SEIYUU, 'seiyuu-med-v2', dayIdx, shift);
  const hardSeiyuu = pickFromShuffledCycle(HARD_SEIYUU, 'seiyuu-hard-v2', dayIdx, shift);

  return { ensemble, easySeiyuu, medSeiyuu, hardSeiyuu };
}

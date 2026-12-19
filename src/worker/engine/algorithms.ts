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
 *                第 4 组紫色高难位轮换主创关联/年份/老番/7分档/8分档/标签）
 */
export type AnimeAlgorithmId = 'v1-mixed' | 'v2-raw-tags';

export const ACTIVE_ANIME_ALGORITHM: AnimeAlgorithmId = 'v2-raw-tags';

/**
 * 全局难度系数配置（策划调参统一入口）：
 * 后续若基于通关率/失误率校准各模式手感，只需调整此对象，无需改动底层出题逻辑。
 */
export const DIFFICULTY_CONFIG = {
  /** 番剧暗线模式 */
  anime: {
    /** 跨天去重冷却窗口（天） */
    cooldownDays: 7,
    /** 简单档（前 2 组：黄/绿）默认 Rank 范围，保证盘面至少一半是熟面孔 */
    easyRankRange: [1, 2000] as readonly [number, number],
    /** 困难档（后 2 组：蓝/紫）默认 Rank 范围，热门与怀旧自然混合 */
    hardRankRange: [1, 6000] as readonly [number, number],
    /** 困难档触发“怀旧深水窗”的概率与 Rank 范围（偶尔蹦出老番/冷门惊喜，但避免整盘全员生面孔） */
    deepNostalgiaChance: 0.25,
    deepNostalgiaRankRange: [1501, 8000] as readonly [number, number],
    /** 随机 offset 档位数与步长（打破固定拉取最顶端前 35 部的限制） */
    easyOffsetSteps: 5,
    hardOffsetSteps: 6,
    offsetStride: 8,
    /** 前 3 组中动态混入 1 条制作公司/原作载体的概率 */
    objectiveMixChance: 0.5,
    /** 第 4 组（紫色高难位）抽取高难挑战池的概率（其余保留为纯标签） */
    purpleWildcardChance: 0.75,
    /** 跨组防歧义校验深度：正向归属看 Top 5，组外排斥放宽检查到 Top 10 */
    crossGroupTagTopN: 10,
    /** 单条规则在组外最多允许的跨组命中数（0 = 严格零诱导陷阱，任意牌只属于唯一一组） */
    maxExtraTrapPerGroup: 0,
    /** 最大规则重试次数 */
    maxAttempts: 8,
  },
  /** 角色与声优模式 */
  character: {
    /** 跨轮交界处最小冷却天数 */
    cooldownDays: 7,
    /** 角色选角权重：主角加分（调低会让配角更容易出现，难度上升） */
    protagWeight: 50,
    /** 角色选角权重：跨季出场次数加分 */
    appearanceWeight: 8,
    /** 角色选角权重：随机扰动幅度（调大增加冷门角色概率） */
    randomJitter: 14,
  },
} as const;

export const COOLDOWN_DAYS = DIFFICULTY_CONFIG.anime.cooldownDays;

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
  ['tag-tearjerker', 'tag-healing'],
  ['tag-healing', 'tag-horror'],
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
 * 客观制作公司 + 原作载体池（可用于前 3 组动态混排）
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
 * 紫色高难位（Level 3）专属挑战池（全部口径透明化）：
 * - 主创关联：明确写明基于 Bangumi 公共标签，不把总监督/脚本硬写成“监督”
 * - 首播年份：统一写明「XXXX 年首播动画」，去掉“高分/霸权”等误导性修饰
 * - 世纪老番：2000 年前首播
 * - 评分整数档：清晰的「Bangumi 8 分档（8.0 ~ 8.99）」与「Bangumi 7 分档（7.0 ~ 7.99）」
 */
const ERA_PRE_2000_RULE: AnimeRule = {
  id: 'era-pre2000',
  bucket: 'era',
  dimension: '播出年代',
  dimensionEn: 'Classic Era',
  category: '2000 年前首播动画',
  categoryEn: 'Premiered Before 2000',
  description: '首播日期在 1999 年及以前的动画作品。',
  descriptionEn: 'Anime that first premiered in 1999 or earlier.',
  airDate: ['>=1970-01-01', '<=1999-12-31'],
  rankMax: 5000,
};

const TRANSPARENT_SCORE_RULES: AnimeRule[] = [
  {
    id: 'score-tier-8',
    bucket: 'score',
    dimension: 'BGM 评分',
    dimensionEn: 'BGM Rating',
    category: 'Bangumi 8 分档（8.0 ~ 8.99）',
    categoryEn: 'Bangumi 8.0–8.99 Tier',
    description: 'Bangumi 社区评分位于 8.0 ~ 8.99 区间的动画。',
    descriptionEn: 'Anime with a Bangumi community rating between 8.0 and 8.99.',
    rating: ['>=8.0', '<9.0'],
    rankMax: 800,
  },
  {
    id: 'score-tier-7',
    bucket: 'score',
    dimension: 'BGM 评分',
    dimensionEn: 'BGM Rating',
    category: 'Bangumi 7 分档（7.0 ~ 7.99）',
    categoryEn: 'Bangumi 7.0–7.99 Tier',
    description: 'Bangumi 社区评分位于 7.0 ~ 7.99 区间的动画。',
    descriptionEn: 'Anime with a Bangumi community rating between 7.0 and 7.99.',
    rating: ['>=7.0', '<8.0'],
    rankMax: 6000,
  },
];

const CLEAN_CREATOR_RULES: AnimeRule[] = CREATOR_RULES.filter(
  (r) => !r.rating || r.rating.length === 0,
).map((rule) => {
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

const CLEAN_ERA_RULES: AnimeRule[] = ERA_AND_SOURCE_RULES.filter(
  (r) => r.airDate && r.airDate.length > 0,
).map((rule) => {
  const yearMatch = /^>=(\d{4})-/.exec(rule.airDate?.[0] ?? '');
  const year = yearMatch ? yearMatch[1] : '';
  return {
    ...rule,
    dimension: '播出年份',
    dimensionEn: 'Release Year',
    category: year ? `${year} 年首播动画` : rule.category,
    categoryEn: year ? `Premiered in ${year}` : rule.categoryEn,
    description: year ? `首播日期在 ${year} 年内的动画作品。` : rule.description,
    descriptionEn: year ? `Anime that first aired in ${year}.` : rule.descriptionEn,
    rankMax: 3500,
  };
});

export const PURPLE_WILDCARD_RULES: AnimeRule[] = [
  ...CLEAN_CREATOR_RULES,
  ...CLEAN_ERA_RULES,
  ERA_PRE_2000_RULE,
  ...TRANSPARENT_SCORE_RULES,
];

export interface RankWindow {
  rankMin: number;
  rankMax: number;
  offset: number;
  band: 'easy' | 'hard' | 'deep';
}

/**
 * 两档清晰分层 Rank 抽样窗口（受 DIFFICULTY_CONFIG.anime 统一控制）：
 * - 简单档（level 0, 1）：1 ~ 2000，保证盘面至少一半是眼熟的热门番
 * - 困难档（level 2, 3）：默认 1 ~ 6000（热门 + 怀旧自然混合），25% 概率走 1501 ~ 8000 怀旧深水窗
 */
export function pickAnimeRankWindow(
  level: number,
  rng: () => number,
  rule: AnimeRule,
): RankWindow {
  const cfg = DIFFICULTY_CONFIG.anime;
  const ruleCap = rule.rankMax ?? 10000;

  // 评分 8 分档等本身限定极窄 rankMax（<=1000）的规则，尊重其上限
  if (ruleCap <= 1000) {
    return {
      rankMin: 1,
      rankMax: ruleCap,
      offset: Math.floor(rng() * 4) * 6,
      band: 'easy',
    };
  }

  // 年份/制作公司/主创的池子体量相对较小，在 1 ~ ruleCap 内均匀采样
  if ((rule.airDate && rule.airDate.length > 0) || rule.bucket === 'studio' || rule.bucket === 'creator') {
    return {
      rankMin: 1,
      rankMax: Math.min(4000, ruleCap),
      offset: Math.floor(rng() * 4) * 6,
      band: level <= 1 ? 'easy' : 'hard',
    };
  }

  // 简单档：前 2 组（黄 / 绿）
  if (level <= 1) {
    return {
      rankMin: cfg.easyRankRange[0],
      rankMax: Math.min(cfg.easyRankRange[1], ruleCap),
      offset: Math.floor(rng() * cfg.easyOffsetSteps) * cfg.offsetStride,
      band: 'easy',
    };
  }

  // 困难档：后 2 组（蓝 / 紫）
  if (rng() < cfg.deepNostalgiaChance) {
    return {
      rankMin: cfg.deepNostalgiaRankRange[0],
      rankMax: Math.min(cfg.deepNostalgiaRankRange[1], ruleCap),
      offset: Math.floor(rng() * 4) * cfg.offsetStride,
      band: 'deep',
    };
  }

  return {
    rankMin: cfg.hardRankRange[0],
    rankMax: Math.min(cfg.hardRankRange[1], ruleCap),
    offset: Math.floor(rng() * cfg.hardOffsetSteps) * cfg.offsetStride,
    band: 'hard',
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
 * 2. 跨轮边界也严格满足至少 cooldownDays 天冷却
 */
function buildBijectiveCycle<T extends { id: number | string }>(
  pool: T[],
  namespace: string,
  cycle: number,
  cooldownDays: number,
  avoidHeadIds?: Set<number | string>,
): T[] {
  const arr = seededShuffle(pool, createPrng(`${namespace}:cycle:${cycle}`));
  if (avoidHeadIds && arr.length > cooldownDays * 2) {
    let swapCursor = arr.length - 1;
    for (let i = 0; i < cooldownDays; i++) {
      if (avoidHeadIds.has(arr[i].id)) {
        while (swapCursor >= cooldownDays && avoidHeadIds.has(arr[swapCursor].id)) {
          swapCursor--;
        }
        if (swapCursor >= cooldownDays) {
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
  cooldownDays: number,
  attemptOffset = 0,
): T {
  const n = pool.length;
  const shifted = dayIndex + attemptOffset;
  const idx = ((shifted % n) + n) % n;
  const cycle = Math.floor(shifted / n);

  const prev = buildBijectiveCycle(pool, namespace, cycle - 1, cooldownDays);
  const prevTail = new Set(prev.slice(Math.max(0, n - cooldownDays)).map((x) => x.id));
  const current = buildBijectiveCycle(pool, namespace, cycle, cooldownDays, prevTail);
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
 * v2-raw-tags 每日动态混排策略（受 DIFFICULTY_CONFIG.anime 统一控制）
 */
function buildV2DynamicRuleSet(dateStr: string, attempt: number): AnimeRule[] | null {
  const cfg = DIFFICULTY_CONFIG.anime;
  const dayIdx = parseDayIndex(dateStr);
  const rng = createPrng(`v2-mix:${dateStr}:try${attempt}`);
  const baseTags = pickDailyRawTagsByCycle(dateStr, attempt);

  // 前 3 组：2~3 条原生标签 + 0~1 条制作公司/原作载体，并打散顺序
  const mixObjective = rng() < cfg.objectiveMixChance;
  let frontThree: AnimeRule[];
  if (mixObjective) {
    const objRule = pickFromShuffledCycle(OBJECTIVE_EXTRA_RULES, 'v2-obj-pool', dayIdx, cfg.cooldownDays, attempt * 5);
    frontThree = seededShuffle([baseTags[0], baseTags[1], objRule], rng);
  } else {
    frontThree = seededShuffle([baseTags[0], baseTags[1], baseTags[2]], rng);
  }

  // 第 4 组（紫色高难位）：按 purpleWildcardChance 抽挑战池（主创/年份/老番/7分档/8分档），其余留纯标签
  const useWildcardPurple = rng() < cfg.purpleWildcardChance;
  const purpleRule = useWildcardPurple
    ? pickFromShuffledCycle(PURPLE_WILDCARD_RULES, 'v2-purple-pool', dayIdx, cfg.cooldownDays, attempt * 7)
    : baseTags[3];

  const candidate = [...frontThree, purpleRule];
  if (hasRuleConflict(candidate)) {
    return hasRuleConflict(baseTags) ? null : baseTags;
  }
  return candidate;
}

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
  return algorithm === 'v2-raw-tags' ? DIFFICULTY_CONFIG.anime.maxAttempts : 5;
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
  const cooldown = DIFFICULTY_CONFIG.character.cooldownDays;
  const dayIdx = parseDayIndex(dateStr);
  const shift = attempt * 11;

  const ensemble = pickFromShuffledCycle(ENSEMBLE_POOL, 'ensemble-v2', dayIdx, cooldown, shift);
  const easySeiyuu = pickFromShuffledCycle(EASY_SEIYUU, 'seiyuu-easy-v2', dayIdx, cooldown, shift);
  const medSeiyuu = pickFromShuffledCycle(MED_SEIYUU, 'seiyuu-med-v2', dayIdx, cooldown, shift);
  const hardSeiyuu = pickFromShuffledCycle(HARD_SEIYUU, 'seiyuu-hard-v2', dayIdx, cooldown, shift);

  return { ensemble, easySeiyuu, medSeiyuu, hardSeiyuu };
}

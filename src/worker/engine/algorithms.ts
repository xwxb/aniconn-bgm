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
 * - v1-mixed:    4 维度混搭（制作公司 + 特色标签 + 年代/原作 + 名监督/评分）
 * - v2-raw-tags: 纯 Bangumi 原生公共标签（去包装文案 + 7 天冷却去重 + 分层 Rank 权重抽样）
 *
 * 后续若继续迭代 v3 / v4，可直接在此文件追加策略并切换下方 ACTIVE_ANIME_ALGORITHM。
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
];

/**
 * 去包装后的 Bangumi 原生公共标签规则池（共 36 条）：
 * 直接展示真实 Bangumi 标签名，并在说明中如实写明判定口径（meta_tags + 社区 Top 5 高频标签），
 * 不做“萝卜”“空气系”等二次主观解读。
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
  // 对评分殿堂等本身限定极窄 rankMax（<=1000）的规则，尊重其上限
  const ruleCap = rule.rankMax ?? 10000;
  if (ruleCap <= 1000) {
    return {
      rankMin: 1,
      rankMax: ruleCap,
      offset: Math.floor(rng() * 4) * 6,
      band: 'popular',
    };
  }

  // 按组别调整分层权重：[热门层, 中段怀旧层, 冷门考古层]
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
      offset: Math.floor(rng() * 6) * 8, // 0, 8, 16, 24, 32, 40
      band: 'popular',
    };
  }
  if (roll < thresholds[1]) {
    return {
      rankMin: 1501,
      rankMax: Math.min(5000, ruleCap),
      offset: Math.floor(rng() * 5) * 8, // 0, 8, 16, 24, 32
      band: 'mid',
    };
  }
  return {
    rankMin: 5001,
    rankMax: Math.min(10000, ruleCap),
    offset: Math.floor(rng() * 4) * 8, // 0, 8, 16, 24
    band: 'deep',
  };
}

function hasTagConflict(rules: AnimeRule[]): boolean {
  const idSet = new Set(rules.map((r) => r.id));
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
 * 确定性洗牌轮询器（Shuffled-Cycle Permutation）：
 * 将池子按轮次做确定性 Fisher-Yates 洗牌，确保一整轮（pool.length 天）内零重复，
 * 并在跨轮交界处自动避开上一轮末尾 7 天的条目，实现零 KV 依赖的跨天冷却去重。
 */
/**
 * 确定性双射洗牌轮询器（Bijective Shuffled-Cycle）：
 * 对整轮做一次确定性洗牌，并在跨轮交界处把与上一轮末尾 COOLDOWN_DAYS 天重叠的元素
 * 原地交换到本轮后半段，保证：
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
 * 36 条标签 ÷ 每天 4 条 = 每轮 9 天零重复；跨轮交界处保证与上一轮后 7 天尽量错开。
 */
function buildRawTagCycle(cycle: number): AnimeRule[][] {
  const daysPerCycle = Math.floor(RAW_TAG_RULES.length / 4); // 9 天/轮
  for (let tries = 0; tries < 40; tries++) {
    const shuffled = seededShuffle(RAW_TAG_RULES, createPrng(`anime-tag-cycle:${cycle}:v${tries}`));
    const groups: AnimeRule[][] = [];
    let ok = true;
    for (let d = 0; d < daysPerCycle; d++) {
      const slice = shuffled.slice(d * 4, d * 4 + 4);
      if (hasTagConflict(slice)) {
        ok = false;
        break;
      }
      groups.push(slice);
    }
    if (ok) return groups;
  }
  // 极端兜底：直接切片
  const fallback = seededShuffle(RAW_TAG_RULES, createPrng(`anime-tag-cycle-fb:${cycle}`));
  return Array.from({ length: daysPerCycle }, (_, d) => fallback.slice(d * 4, d * 4 + 4));
}

function pickDailyRawTagsByCycle(dateStr: string, attempt: number): AnimeRule[] {
  const daysPerCycle = Math.floor(RAW_TAG_RULES.length / 4); // 9 天/轮
  const dayIdx = parseDayIndex(dateStr);
  const cycle = Math.floor(dayIdx / daysPerCycle);
  const slot = ((dayIdx % daysPerCycle) + daysPerCycle) % daysPerCycle;

  if (attempt === 0) {
    // 跨轮时若第 0~1 天和上一轮末尾 2 天有重叠，通过确定性轮次偏移避开
    const prevCycle = buildRawTagCycle(cycle - 1);
    const prevTailIds = new Set(prevCycle.slice(-2).flat().map((r) => r.id));
    const curCycle = buildRawTagCycle(cycle);
    // 把与上一轮末尾重叠最少的组排到本轮最前面
    const ordered = [...curCycle].sort((a, b) => {
      const ca = a.filter((r) => prevTailIds.has(r.id)).length;
      const cb = b.filter((r) => prevTailIds.has(r.id)).length;
      return ca - cb;
    });
    return ordered[slot];
  }

  // attempt > 0 时换一组同轮内或偏移后的无冲突组合
  const altCycle = buildRawTagCycle(cycle * 17 + attempt);
  return altCycle[(slot + attempt) % altCycle.length];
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

    if (
      (r0.id === 'studio-shaft' && r3.id === 'creator-shinbo') ||
      (r0.id === 'studio-trigger' && r3.id === 'creator-imaishi')
    ) {
      return null;
    }
    return [r0, r1, r2, r3];
  }

  // v2-raw-tags: 4 组纯 Bangumi 原生高频公共标签 + 整轮 9 天零重复排期 + 互斥对过滤
  const isDailyDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
  if (isDailyDate) {
    return pickDailyRawTagsByCycle(dateStr, attempt);
  }

  const rng = createPrng(`anime-raw-tags-fallback:${seed}:try${attempt}`);
  const selected = seededSample(RAW_TAG_RULES, 4, rng);
  return hasTagConflict(selected) ? null : selected;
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

import { createPrng, seededSample } from './prng';
import {
  CREATOR_RULES,
  ERA_AND_SOURCE_RULES,
  STUDIO_RULES,
  THEME_TAG_RULES,
  type AnimeRule,
} from './rules-pool';

/**
 * 番剧暗线（anime）出题算法版本标识：
 * - v1-mixed:    4 维度混搭（制作公司 + 特色标签 + 年代/原作 + 名监督/评分）
 * - v2-raw-tags: 纯 Bangumi 原生公共标签（不加主观包装文案，口径明示 Top 5）
 *
 * 后续若继续迭代 v3 / v4，可直接在此文件追加策略并切换下方 ACTIVE_ANIME_ALGORITHM。
 */
export type AnimeAlgorithmId = 'v1-mixed' | 'v2-raw-tags';

export const ACTIVE_ANIME_ALGORITHM: AnimeAlgorithmId = 'v2-raw-tags';

/**
 * 高度重叠的父子/近义标签互斥表：避免同一盘 16 格里出现难以区分的规则组合。
 */
export const EXCLUSIVE_TAG_PAIRS: ReadonlyArray<[string, string]> = [
  ['tag-music', 'tag-band'],
  ['tag-game', 'tag-galgame'],
  ['tag-mystery', 'tag-suspense'],
  ['tag-scifi', 'tag-cyberpunk'],
  ['tag-scifi', 'tag-mecha'],
];

/**
 * 去包装后的 Bangumi 原生公共标签规则池：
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

/**
 * 根据指定算法版本与尝试序号，抽取 4 条候选规则。
 * 返回 null 表示该次抽样命中了规则层互斥条件，应跳过并进入下一次尝试。
 */
export function selectAnimeRuleSet(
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

  // v2-raw-tags: 4 组纯 Bangumi 原生高频公共标签（保留互斥对过滤）
  const rng = createPrng(`anime-raw-tags:${seed}:try${attempt}`);
  const selected = seededSample(RAW_TAG_RULES, 4, rng);
  const idSet = new Set(selected.map((r) => r.id));
  if (EXCLUSIVE_TAG_PAIRS.some(([a, b]) => idSet.has(a) && idSet.has(b))) {
    return null;
  }
  return selected;
}

export function getAnimeMaxAttempts(algorithm: AnimeAlgorithmId = ACTIVE_ANIME_ALGORITHM): number {
  return algorithm === 'v2-raw-tags' ? 8 : 5;
}

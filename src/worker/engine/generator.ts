import {
  DIFFICULTY_THEMES,
  PuzzleResponseSchema,
  type DifficultyLevel,
  type GameMode,
  type PlayType,
  type PuzzleGroup,
  type PuzzleResponse,
  type TileItem,
} from '../../shared/schema';
import {
  BgmClient,
  extractChineseCharName,
  getSubjectCoreTags,
  extractFranchiseKeys,
  normalizeFranchiseKey,
  pickBestImageUrl,
  type BgmPersonCharacter,
  type BgmSubject,
} from '../services/bgm-client';
import { buildFallbackPuzzle } from './fallback';
import { createPrng, getPuzzleNumber, seededSample, seededShuffle } from './prng';
import {
  ACTIVE_ANIME_ALGORITHM,
  DIFFICULTY_CONFIG,
  EXCLUSIVE_TAG_PAIRS,
  getAnimeMaxAttempts,
  pickAnimeRankWindow,
  selectAnimeRuleSet,
  selectCharacterCast,
} from './algorithms';
import {
  ENSEMBLE_POOL,
  SEIYUU_POOL,
  THEME_TAG_RULES,
  type AnimeRule,
  type EnsembleEntry,
  type SeiyuuEntry,
} from './rules-pool';

export interface GeneratePuzzleInput {
  date: string;
  mode: GameMode;
  playType: PlayType;
  seed: string;
  bgmClient: BgmClient;
}

export interface BoardValidationReport {
  valid: boolean;
  solutionCount: number;
  extraMatchesPerGroup: number[];
  reason?: string;
}

/**
 * 严格判定某部番剧是否满足某条规则：
 * - 标签类规则：仅基于 Bangumi 官方固定标签（meta_tags）+ 社区前 5 高频标签（Top 5 tags）
 * - 年份类规则：精确校验首播年份区间
 * - 评分分档规则：精确校验 Bangumi 社区评分范围
 */
export function subjectMatchesRule(subject: BgmSubject, rule: AnimeRule, tagTopN = 5): boolean {
  // 1. 评分分档判定
  if (rule.rating && rule.rating.length > 0) {
    const score = subject.rating?.score;
    if (typeof score !== 'number') return false;
    for (const cond of rule.rating) {
      if (cond.startsWith('>=')) {
        if (score < Number(cond.slice(2))) return false;
      } else if (cond.startsWith('<=')) {
        if (score > Number(cond.slice(2))) return false;
      } else if (cond.startsWith('>')) {
        if (score <= Number(cond.slice(1))) return false;
      } else if (cond.startsWith('<')) {
        if (score >= Number(cond.slice(1))) return false;
      }
    }
    return true;
  }

  // 2. 年份区间判定
  if (rule.airDate && rule.airDate.length > 0) {
    const d = subject.date ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    for (const cond of rule.airDate) {
      if (cond.startsWith('>=')) {
        if (d < cond.slice(2)) return false;
      } else if (cond.startsWith('<=')) {
        if (d > cond.slice(2)) return false;
      }
    }
    return true;
  }

  // 3. 核心标签判定（meta_tags + Top 5 社区高频标签）
  const checkTags = rule.matchTags && rule.matchTags.length > 0 ? rule.matchTags : rule.tags;
  if (!checkTags || checkTags.length === 0) return false;
  const coreTags = getSubjectCoreTags(subject, tagTopN);
  return checkTags.some((t) => coreTags.has(t.toLowerCase()));
}

/**
 * 事后全局验题器（Post-Validation）：
 * 1. 检查任意一条规则在其余 12 张牌里最多额外命中 1 张（杜绝 6 选 4 盲猜感）
 * 2. 回溯求解 16 张牌分配到 4 组（每组 4 张）的合法方案总数，严格要求唯一解（solutionCount === 1），
 *    彻底杜绝“A 换 B 也成立”的多解歧义！
 */
export function validateAnimeBoard(
  groupsSubjects: BgmSubject[][],
  rules: AnimeRule[],
): BoardValidationReport {
  const allSubjects = groupsSubjects.flat();
  if (allSubjects.length !== 16 || rules.length !== 4) {
    return { valid: false, solutionCount: 0, extraMatchesPerGroup: [0, 0, 0, 0], reason: '数量不足16张' };
  }

  // 构造 16×4 匹配矩阵（每张牌对所属组强制为 true，对其他组按严格核心规则反查）
  const matchMatrix: boolean[][] = allSubjects.map((subj, idx) => {
    const ownGroup = Math.floor(idx / 4);
    return rules.map((rule, rIdx) => (rIdx === ownGroup ? true : subjectMatchesRule(subj, rule, DIFFICULTY_CONFIG.anime.crossGroupTagTopN)));
  });

  // 统计每条规则在“其他 12 张牌”中的额外命中数
  const extraMatchesPerGroup = [0, 0, 0, 0];
  for (let r = 0; r < 4; r++) {
    let extra = 0;
    for (let i = 0; i < 16; i++) {
      if (Math.floor(i / 4) !== r && matchMatrix[i][r]) {
        extra++;
      }
    }
    extraMatchesPerGroup[r] = extra;
    // 单条规则在外部最多允许 1 张“合法诱导陷阱”，超过 1 张（即盘面上 >=6 张同属该类）直接淘汰
    if (extra > DIFFICULTY_CONFIG.anime.maxExtraTrapPerGroup) {
      return {
        valid: false,
        solutionCount: 0,
        extraMatchesPerGroup,
        reason: `规则「${rules[r].category}」在外部额外命中 ${extra} 张（超过上限 ${DIFFICULTY_CONFIG.anime.maxExtraTrapPerGroup}）`,
      };
    }
  }

  // 回溯求解合法分配总数（找到第 2 个解即立刻剪枝返回，耗时 < 1ms）
  const counts = [0, 0, 0, 0];
  let solutions = 0;

  // 优先分配可选组最少的牌（MRV 启发式，极速剪枝）
  const order = Array.from({ length: 16 }, (_, i) => i).sort((a, b) => {
    const ca = matchMatrix[a].filter(Boolean).length;
    const cb = matchMatrix[b].filter(Boolean).length;
    return ca - cb;
  });

  function dfs(pos: number) {
    if (solutions >= 2) return;
    if (pos === 16) {
      solutions++;
      return;
    }
    const cardIdx = order[pos];
    for (let g = 0; g < 4; g++) {
      if (counts[g] < 4 && matchMatrix[cardIdx][g]) {
        counts[g]++;
        dfs(pos + 1);
        counts[g]--;
        if (solutions >= 2) return;
      }
    }
  }

  dfs(0);

  if (solutions !== 1) {
    return {
      valid: false,
      solutionCount: solutions,
      extraMatchesPerGroup,
      reason: `存在多解歧义（合法分法数=${solutions}）`,
    };
  }

  return { valid: true, solutionCount: 1, extraMatchesPerGroup };
}

/**
 * 统一出题入口：根据模式路由至不同组局引擎，并执行严格的 Zod 契约校验
 */
function commonPrefixLen(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  let i = 0;
  while (i < len && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  return i;
}

function isCjkPrefix(s: string): boolean {
  return /[\u3040-\u30ff\u3400-\u9fff]/.test(s);
}

function hasFranchiseConflict(usedFranchises: Set<string>, candidateKeys: string | string[]): boolean {
  const keys = Array.isArray(candidateKeys) ? candidateKeys : [candidateKeys];
  for (const fKey of keys) {
    if (usedFranchises.has(fKey)) return true;
    if (fKey.length < 2) continue;
    for (const existing of usedFranchises) {
      if (existing.length < 2) continue;
      if (existing.startsWith(fKey) || fKey.startsWith(existing)) return true;
      // 公共前缀判定：中日文 >=5 字（如「金田一少年」/「金田一少年の事件簿」）、纯拉丁 >=8 字符视为同系列，避免误伤「魔法少女」4 字题材前缀
      const lcp = commonPrefixLen(existing, fKey);
      if (lcp >= 5 && isCjkPrefix(fKey.slice(0, lcp))) return true;
      if (lcp >= 8) return true;
    }
  }
  return false;
}

export async function generatePuzzle(input: GeneratePuzzleInput): Promise<PuzzleResponse> {
  try {
    let groups: PuzzleGroup[];
    if (input.mode === 'anime') {
      groups = await generateAnimeGroups(input.date, input.seed, input.bgmClient);
    } else if (input.mode === 'tag-blitz') {
      groups = await generateTagBlitzGroups(input.seed, input.bgmClient);
    } else {
      groups = await generateCharacterGroups(input.date, input.seed, input.bgmClient);
    }

    const rng = createPrng(`shuffle:${input.seed}`);
    const allTiles = groups.flatMap((g) => g.items);
    const shuffledTiles = seededShuffle(allTiles, rng);

    const candidate: PuzzleResponse = {
      id: `${input.mode}:${input.playType}:${input.seed}`,
      date: input.date,
      mode: input.mode,
      playType: input.playType,
      seed: input.seed,
      puzzleNumber: getPuzzleNumber(input.date),
      isFallback: false,
      isCustomOverride: false,
      groups,
      shuffledTiles,
    };

    return PuzzleResponseSchema.parse(candidate);
  } catch (err) {
    console.error('[PuzzleGenerator] Failed to build live puzzle, using fallback:', err);
    return buildFallbackPuzzle(input);
  }
}

/**
 * 通用番剧组局核心 + 事后全局验题器：
 * 1. 拉取 4 组候选池（优先过滤出符合核心标签/年份/评分的作品）
 * 2. 在内存中最多进行 12 轮确定性组合采样（零额外 API 请求），挑选通过严格唯一解验题的最佳盘面
 */
async function assembleAnimeGroupsFromRules(
  selectedRules: AnimeRule[],
  seed: string,
  bgmClient: BgmClient,
): Promise<PuzzleGroup[]> {
  const rng = createPrng(`anime-assemble:${seed}`);

  // 并行拉取 4 个规则的候选池
  const pools = await Promise.all(
    selectedRules.map(async (rule, idx) => {
      const win = pickAnimeRankWindow(idx, rng, rule);
      let list = await bgmClient.searchAnimeSubjects({
        tags: rule.tags,
        airDate: rule.airDate,
        rating: rule.rating,
        rankMin: win.rankMin,
        rankMax: win.rankMax,
        limit: 40,
        offset: win.offset,
      });
      if (list.length < 10 && (win.offset > 0 || win.rankMin > 1)) {
        list = await bgmClient.searchAnimeSubjects({
          tags: rule.tags,
          airDate: rule.airDate,
          rating: rule.rating,
          rankMin: 1,
          rankMax: Math.max(rule.rankMax ?? 10000, 10000),
          limit: 40,
          offset: 0,
        });
      }
      // 优先保留通过核心标签/年份/评分强验证的作品（若太少则回退到原列表）
      const strictList = list.filter((s) => subjectMatchesRule(s, rule));
      return {
        rule,
        level: idx as DifficultyLevel,
        candidates: strictList.length >= 6 ? strictList : list,
      };
    }),
  );

  // 在已有候选池中进行最多 12 次零开销采样，直到通过严格的“唯一解 + 最多1陷阱”全局验题
  for (let sampleTry = 0; sampleTry < 12; sampleTry++) {
    const sampleRng = createPrng(`sample:${seed}:${sampleTry}`);
    const maxTraps = DIFFICULTY_CONFIG.anime.maxExtraTrapPerGroup;
    const allowTrap = maxTraps > 0 && sampleTry < 6;
    const order = [0, 1, 2, 3].sort((a, b) => pools[a].candidates.length - pools[b].candidates.length);
    const usedIds = new Set<number>();
    const usedFranchises = new Set<string>();
    const pickedSubjects: BgmSubject[][] = [[], [], [], []];
    const trapHintMap = new Map<number, { zh: string; en: string }>();
    let failed = false;

    for (const idx of order) {
      const { level, candidates } = pools[idx];
      const otherRules = selectedRules
        .map((r, i) => ({ r, i }))
        .filter(({ i }) => i !== idx);

      const valid = candidates.filter((s) => {
        if (usedIds.has(s.id)) return false;
        if (!pickBestImageUrl(s.images, s.image, 'cover')) return false;
        if (hasFranchiseConflict(usedFranchises, extractFranchiseKeys(s))) return false;
        return true;
      });

      const pure: BgmSubject[] = [];
      const traps: Array<{ s: BgmSubject; trapRule: AnimeRule }> = [];

      for (const s of seededShuffle(valid, sampleRng)) {
        const hitOther = otherRules.filter(({ r }) => subjectMatchesRule(s, r, DIFFICULTY_CONFIG.anime.crossGroupTagTopN));
        if (hitOther.length === 0) {
          pure.push(s);
        } else if (hitOther.length === 1) {
          traps.push({ s, trapRule: hitOther[0].r });
        }
        // 同时命中 >=2 个其他组的“超级混乱牌”直接丢弃
      }

      const chosen: BgmSubject[] = [];
      const localFranchises = new Set<string>();
      const tryAdd = (s: BgmSubject, trapRule?: AnimeRule) => {
        const fKeys = extractFranchiseKeys(s);
        if (usedIds.has(s.id) || hasFranchiseConflict(usedFranchises, fKeys) || hasFranchiseConflict(localFranchises, fKeys)) return false;
        for (const k of fKeys) {
          localFranchises.add(k);
          usedFranchises.add(k);
        }
        usedIds.add(s.id);
        chosen.push(s);
        if (trapRule) {
          trapHintMap.set(s.id, {
            zh: `陷阱彩蛋：它其实也符合「${trapRule.category}」`,
            en: `Red Herring: Also fits "${trapRule.categoryEn}"`,
          });
        }
        return true;
      };

      // 最多放 1 个合法诱导陷阱，其余从纯净池抽取
      if (allowTrap && traps.length > 0 && idx % 2 === sampleTry % 2) {
        tryAdd(traps[0].s, traps[0].trapRule);
      }
      for (const s of pure) {
        if (chosen.length >= 4) break;
        tryAdd(s);
      }
      if (maxTraps > 0) {
        for (const t of traps) {
          if (chosen.length >= 4) break;
          tryAdd(t.s, t.trapRule);
        }
      }

      if (chosen.length < 4) {
        failed = true;
        break;
      }
      pickedSubjects[level] = chosen;
    }

    if (failed) continue;

    // 关键步骤：运行数学级唯一解全局验题器
    const report = validateAnimeBoard(pickedSubjects, selectedRules);
    if (!report.valid) {
      continue;
    }

    // 验题通过！构建最终 4 组数据
    return ([0, 1, 2, 3] as DifficultyLevel[]).map((level) => {
      const rule = selectedRules[level];
      const theme = DIFFICULTY_THEMES[level];
      const items: TileItem[] = pickedSubjects[level].map((subject) => {
        const displayName = (subject.name_cn || subject.name).trim();
        const year = subject.date ? subject.date.slice(0, 4) : undefined;
        const scoreZh = subject.rating?.score ? `${subject.rating.score.toFixed(1)}分` : undefined;
        const scoreEn = subject.rating?.score ? `★${subject.rating.score.toFixed(1)}` : undefined;
        const subText = [year ? `${year}年` : null, scoreZh].filter(Boolean).join(' · ') || undefined;
        const originalSubText = [year, scoreEn].filter(Boolean).join(' · ') || undefined;
        const trap = trapHintMap.get(subject.id);
        return {
          id: subject.id,
          name: displayName,
          originalName: subject.name !== displayName ? subject.name : undefined,
          subText,
          originalSubText,
          imageUrl: pickBestImageUrl(subject.images, subject.image, 'cover'),
          bgmUrl: `https://bgm.tv/subject/${subject.id}`,
          groupIndex: level,
          redHerringHint: trap?.zh,
          redHerringHintEn: trap?.en,
        };
      });

      return {
        level,
        dimension: rule.dimension,
        dimensionEn: rule.dimensionEn,
        category: rule.category,
        categoryEn: rule.categoryEn,
        description: rule.description,
        descriptionEn: rule.descriptionEn,
        colorHex: theme.colorHex,
        emoji: theme.emoji,
        items,
      };
    });
  }

  throw new Error('Could not find a unique-solution anime board for selected rules');
}

/**
 * 主打模式：番剧暗线（规则抽取策略已抽离至 ./algorithms.ts，支持多版本切换）
 */
async function generateAnimeGroups(date: string, seed: string, bgmClient: BgmClient): Promise<PuzzleGroup[]> {
  const maxAttempts = getAnimeMaxAttempts(ACTIVE_ANIME_ALGORITHM);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rules = selectAnimeRuleSet(date, seed, attempt, ACTIVE_ANIME_ALGORITHM);
    if (!rules) continue;

    try {
      return await assembleAnimeGroupsFromRules(rules, `${ACTIVE_ANIME_ALGORITHM}:${seed}:try${attempt}`, bgmClient);
    } catch {
      continue;
    }
  }
  throw new Error(`Exhausted anime rule attempts (${ACTIVE_ANIME_ALGORITHM})`);
}

/**
 * 休闲模式：标签乱斗（纯 Bangumi 特色 Tag，经互斥过滤 + 唯一解验题）
 */
async function generateTagBlitzGroups(seed: string, bgmClient: BgmClient): Promise<PuzzleGroup[]> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const rng = createPrng(`tag-blitz:${seed}:try${attempt}`);
    const selected = seededSample(THEME_TAG_RULES, 4, rng);
    const idSet = new Set(selected.map((r) => r.id));
    if (EXCLUSIVE_TAG_PAIRS.some(([a, b]) => idSet.has(a) && idSet.has(b))) {
      continue;
    }
    try {
      return await assembleAnimeGroupsFromRules(selected, `blitz:${seed}:try${attempt}`, bgmClient);
    } catch {
      continue;
    }
  }
  throw new Error('Exhausted tag-blitz rule attempts');
}

const ENSEMBLE_FLAVOR_TEMPLATES = [
  (t: string) => `全是《${t}》里天天同框的核心主角团，一眼就能认出熟人！`,
  (t: string) => `来自《${t}》的主角小队——把他们拆散在 16 宫格里也藏不住羁绊。`,
  (t: string) => `《${t}》原班主角人马集结！打开作品提示几乎白送的一组。`,
];

const SEIYUU_FLAVOR_EASY = [
  (n: string, jp: string) => `一开口就藏不住辨识度！全部由 ${n}（${jp}）倾情献声。`,
  (n: string, jp: string) => `声优控的送分题：四位角色幕后都是同一位声音——${n}（${jp}）。`,
];

const SEIYUU_FLAVOR_MED = [
  (n: string, jp: string) => `不同画风背后是同一个人：均由实力派声优 ${n}（${jp}）配音。`,
  (n: string, jp: string) => `声线切换自如！这四位角色全出自 ${n}（${jp}）之口。`,
];

const SEIYUU_FLAVOR_HARD = [
  (n: string, jp: string) => `声优都是怪物系列！你能听出他们全是 ${n}（${jp}）配的吗？`,
  (n: string, jp: string) => `跨作品声线盲盒：背后藏着同一位大魔王 ${n}（${jp}）！`,
];

/**
 * 默认模式：角色与声优连线
 */
async function generateCharacterGroups(date: string, seed: string, bgmClient: BgmClient): Promise<PuzzleGroup[]> {
  const isDailyDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && seed === date;
  for (let attempt = 0; attempt < 6; attempt++) {
    const rng = createPrng(`char-rules:${seed}:try${attempt}`);
    let ensemble: EnsembleEntry;
    let easySeiyuu: SeiyuuEntry;
    let medSeiyuu: SeiyuuEntry;
    let hardSeiyuu: SeiyuuEntry;

    if (isDailyDate) {
      ({ ensemble, easySeiyuu, medSeiyuu, hardSeiyuu } = selectCharacterCast(date, attempt));
    } else {
      ensemble = seededSample(ENSEMBLE_POOL, 1, rng)[0];
      easySeiyuu = seededSample(
        SEIYUU_POOL.filter((s) => s.tier === 'easy'),
        1,
        rng,
      )[0];
      medSeiyuu = seededSample(
        SEIYUU_POOL.filter((s) => s.tier === 'medium' && s.id !== easySeiyuu.id),
        1,
        rng,
      )[0];
      hardSeiyuu = seededSample(
        SEIYUU_POOL.filter(
          (s) => s.tier === 'hard' && s.id !== easySeiyuu.id && s.id !== medSeiyuu.id,
        ),
        1,
        rng,
      )[0];
    }

    try {
      const [ensembleChars, s1Chars, s2Chars, s3Chars] = await Promise.all([
        bgmClient.getSubjectCharacters(ensemble.id),
        bgmClient.getPersonAnimeCharacters(easySeiyuu.id),
        bgmClient.getPersonAnimeCharacters(medSeiyuu.id),
        bgmClient.getPersonAnimeCharacters(hardSeiyuu.id),
      ]);

      const usedCharIds = new Set<number>();
      const blockedSubjectIds = new Set<number>([ensemble.id]);
      const chosenSeiyuuIds = new Set<number>([easySeiyuu.id, medSeiyuu.id, hardSeiyuu.id]);
      const seiyuuCharIdSets = [
        new Set(s1Chars.map((c) => c.id)),
        new Set(s2Chars.map((c) => c.id)),
        new Set(s3Chars.map((c) => c.id)),
      ];
      const allSeiyuuCharIds = new Set<number>([
        ...seiyuuCharIdSets[0],
        ...seiyuuCharIdSets[1],
        ...seiyuuCharIdSets[2],
      ]);

      // 过滤掉由当盘三位声优配音的主角团成员，彻底杜绝“盘面上出现 5 个同一声优角色”的歧义
      const isCleanEnsembleChar = (c: (typeof ensembleChars)[number]) =>
        !allSeiyuuCharIds.has(c.id) &&
        !(c.actors ?? []).some((a) => chosenSeiyuuIds.has(a.id));

      const cleanEnsembleChars = ensembleChars.filter(isCleanEnsembleChar);
      const protags = cleanEnsembleChars.filter((c) => c.relation === '主角');
      const ensemblePool = protags.length >= 4 ? protags : cleanEnsembleChars;
      const pickedEnsemble = seededSample(ensemblePool, 4, rng);
      if (pickedEnsemble.length < 4) {
        throw new Error(`Ensemble ${ensemble.id} has < 4 non-conflicting chars`);
      }
      for (const c of pickedEnsemble) {
        usedCharIds.add(c.id);
      }

      const pickForSeiyuu = (
        seiyuu: SeiyuuEntry,
        rawList: BgmPersonCharacter[],
        otherSeiyuuCharIds: Set<number>,
      ): Array<{
        id: number;
        rawName: string;
        subText: string;
        originalSubText: string;
        imageUrl: string | null;
      }> => {
        const appearanceCount = new Map<number, number>();
        for (const item of rawList) {
          appearanceCount.set(item.id, (appearanceCount.get(item.id) ?? 0) + 1);
        }

        const byCharId = new Map<number, BgmPersonCharacter>();
        for (const item of rawList) {
          if (usedCharIds.has(item.id) || blockedSubjectIds.has(item.subject_id) || otherSeiyuuCharIds.has(item.id)) continue;
          const prev = byCharId.get(item.id);
          const itemScore = (item.staff === '主角' ? 10 : 0) + (item.subject_name_cn ? 2 : 0);
          const prevScore = prev
            ? (prev.staff === '主角' ? 10 : 0) + (prev.subject_name_cn ? 2 : 0)
            : -1;
          if (!prev || itemScore > prevScore) {
            byCharId.set(item.id, item);
          }
        }

        const ranked = Array.from(byCharId.values())
          .map((c) => ({
            char: c,
            score:
              (c.staff === '主角' ? DIFFICULTY_CONFIG.character.protagWeight : 0) +
              Math.min(appearanceCount.get(c.id) ?? 1, 6) * DIFFICULTY_CONFIG.character.appearanceWeight +
              rng() * DIFFICULTY_CONFIG.character.randomJitter,
          }))
          .sort((a, b) => b.score - a.score);

        const picked: Array<{
          id: number;
          rawName: string;
          subText: string;
          originalSubText: string;
          imageUrl: string | null;
        }> = [];
        const localSubjects = new Set<number>();
        const localFranchises = new Set<string>();

        for (const { char } of ranked) {
          if (picked.length >= 4) break;
          const animeTitle = (char.subject_name_cn || char.subject_name || '').trim();
          const jpTitle = (char.subject_name || char.subject_name_cn || '').trim();
          const fKey = normalizeFranchiseKey(animeTitle || String(char.subject_id));
          if (localSubjects.has(char.subject_id) || localFranchises.has(fKey)) continue;

          localSubjects.add(char.subject_id);
          localFranchises.add(fKey);
          usedCharIds.add(char.id);
          picked.push({
            id: char.id,
            rawName: char.name,
            subText: animeTitle || '动画角色',
            originalSubText: jpTitle || 'Anime Character',
            imageUrl: pickBestImageUrl(char.images, undefined, 'portrait'),
          });
        }

        if (picked.length < 4) {
          throw new Error(`Seiyuu ${seiyuu.name} yielded only ${picked.length} unique chars`);
        }
        return picked;
      };

      const g0Raw = pickedEnsemble.map((c) => ({
        id: c.id,
        rawName: c.name,
        subText: ensemble.shortTitle,
        originalSubText: ensemble.jpTitle,
        imageUrl: pickBestImageUrl(c.images, undefined, 'portrait'),
      }));
      const g1Raw = pickForSeiyuu(easySeiyuu, s1Chars, new Set([...seiyuuCharIdSets[1], ...seiyuuCharIdSets[2]]));
      const g2Raw = pickForSeiyuu(medSeiyuu, s2Chars, new Set([...seiyuuCharIdSets[0], ...seiyuuCharIdSets[2]]));
      const g3Raw = pickForSeiyuu(hardSeiyuu, s3Chars, new Set([...seiyuuCharIdSets[0], ...seiyuuCharIdSets[1]]));

      const allRaw = [...g0Raw, ...g1Raw, ...g2Raw, ...g3Raw];
      const details = await Promise.all(allRaw.map((c) => bgmClient.getCharacterDetail(c.id)));
      const cnNameMap = new Map<number, string>();
      details.forEach((d, idx) => {
        if (d) {
          cnNameMap.set(allRaw[idx].id, extractChineseCharName(d));
        }
      });

      const toTiles = (rawItems: typeof g0Raw, level: DifficultyLevel): TileItem[] =>
        rawItems.map((item) => {
          const cnName = cnNameMap.get(item.id) || item.rawName;
          return {
            id: item.id,
            name: cnName,
            originalName: cnName !== item.rawName ? item.rawName : undefined,
            subText: item.subText,
            originalSubText: item.originalSubText,
            imageUrl: item.imageUrl,
            bgmUrl: `https://bgm.tv/character/${item.id}`,
            groupIndex: level,
          };
        });

      const specs: Array<{
        level: DifficultyLevel;
        dimension: string;
        dimensionEn: string;
        category: string;
        categoryEn: string;
        description: string;
        descriptionEn: string;
        items: TileItem[];
      }> = [
        {
          level: 0,
          dimension: '同作品主角团',
          dimensionEn: 'Main Cast',
          category: `《${ensemble.title}》主角团`,
          categoryEn: `${ensemble.jpTitle} — Main Cast`,
          description: seededSample(ENSEMBLE_FLAVOR_TEMPLATES, 1, rng)[0](ensemble.title),
          descriptionEn: `Four lead characters sharing the spotlight in ${ensemble.jpTitle}.`,
          items: toTiles(g0Raw, 0),
        },
        {
          level: 1,
          dimension: '同声优配音',
          dimensionEn: 'Same Voice Actor',
          category: `声优「${easySeiyuu.name}」配音`,
          categoryEn: `Voiced by ${easySeiyuu.jp}`,
          description: seededSample(SEIYUU_FLAVOR_EASY, 1, rng)[0](easySeiyuu.name, easySeiyuu.jp),
          descriptionEn: `Unmistakable voice! All four characters are voiced by ${easySeiyuu.jp}.`,
          items: toTiles(g1Raw, 1),
        },
        {
          level: 2,
          dimension: '同声优配音',
          dimensionEn: 'Same Voice Actor',
          category: `声优「${medSeiyuu.name}」配音`,
          categoryEn: `Voiced by ${medSeiyuu.jp}`,
          description: seededSample(SEIYUU_FLAVOR_MED, 1, rng)[0](medSeiyuu.name, medSeiyuu.jp),
          descriptionEn: `Different worlds, same voice—all performed by ${medSeiyuu.jp}.`,
          items: toTiles(g2Raw, 2),
        },
        {
          level: 3,
          dimension: '同声优配音',
          dimensionEn: 'Same Voice Actor',
          category: `声优「${hardSeiyuu.name}」配音`,
          categoryEn: `Voiced by ${hardSeiyuu.jp}`,
          description: seededSample(SEIYUU_FLAVOR_HARD, 1, rng)[0](hardSeiyuu.name, hardSeiyuu.jp),
          descriptionEn: `Seiyuu vocal range flex! Every one of them is voiced by ${hardSeiyuu.jp}.`,
          items: toTiles(g3Raw, 3),
        },
      ];

      return specs.map((s) => ({
        ...s,
        colorHex: DIFFICULTY_THEMES[s.level].colorHex,
        emoji: DIFFICULTY_THEMES[s.level].emoji,
      }));
    } catch {
      continue;
    }
  }
  throw new Error('Exhausted character group attempts');
}

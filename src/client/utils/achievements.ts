import type { DifficultyLevel, GameMode } from '../../shared/schema';
import type { Lang } from './i18n';

export type AchievementId =
  | 'first-blood'
  | 'flawless'
  | 'clutch'
  | 'speedrun'
  | 'ascending-order'
  | 'reverse-order'
  | 'four-way-dodge'
  | 'double-one-away'
  | 'four-miss-streak'
  | 'no-source-char'
  | 'all-modes'
  | 'night-owl'
  | 'days-3'
  | 'days-7'
  | 'days-14';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
  secret?: boolean;
  /** 特殊成就：解锁后同步开启对应功能 */
  rewardNote?: string;
  rewardNoteEn?: string;
}

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  {
    id: 'first-blood',
    title: '初手命中',
    titleEn: 'Opening Read',
    desc: '第一轮提交就直接命中一组',
    descEn: 'Crack a group on your first guess',
  },
  {
    id: 'flawless',
    title: 'ノーミス',
    titleEn: 'No Miss',
    desc: '零失误且零提示通关',
    descEn: 'Clear with zero mistakes and zero hints',
  },
  {
    id: 'clutch',
    title: '残血生还',
    titleEn: 'Last Heart',
    desc: '仅剩 1 颗心时通关',
    descEn: 'Clear a board with 1 heart left',
  },
  {
    id: 'speedrun',
    title: '即答',
    titleEn: 'Instant Read',
    desc: '60 秒内完成通关',
    descEn: 'Clear a board within 60 seconds',
  },
  {
    id: 'ascending-order',
    title: '步步高升',
    titleEn: 'Straight Up',
    desc: '按 黄 → 绿 → 蓝 → 紫 顺序通关',
    descEn: 'Clear in Yellow → Green → Blue → Purple order',
  },
  {
    id: 'reverse-order',
    title: '下克上',
    titleEn: 'Reverse Sweep',
    desc: '按 紫 → 蓝 → 绿 → 黄 倒序通关',
    descEn: 'Clear in Purple → Blue → Green → Yellow order',
  },
  {
    id: 'four-way-dodge',
    title: '四色齐全',
    titleEn: 'Rainbow Miss',
    desc: '一次提交里 4 张牌分别来自 4 个不同组',
    descEn: 'Submit 4 tiles from 4 different groups',
  },
  {
    id: 'double-one-away',
    title: 'あと一歩',
    titleEn: 'One Away ×2',
    desc: '同一局内连续两次差一个',
    descEn: 'Hit One Away twice in a row',
  },
  {
    id: 'four-miss-streak',
    title: '平常心',
    titleEn: 'Calm Mind',
    desc: '一组未解，连续猜错 4 次结束',
    descEn: 'Miss 4 times in a row with 0 groups solved',
  },
  {
    id: 'no-source-char',
    title: '耳熟',
    titleEn: 'By Ear',
    desc: '角色模式不开「作品提示」通关',
    descEn: 'Clear Character & CV without Show Anime',
  },
  {
    id: 'all-modes',
    title: '全制霸',
    titleEn: 'All Modes',
    desc: '角色、番剧、标签乱斗三种模式都通关过',
    descEn: 'Clear a board in all 3 game modes',
  },
  {
    id: 'night-owl',
    title: '深夜番时段',
    titleEn: 'Late Night Slot',
    desc: '凌晨 2–3 点游玩（北京时间）',
    descEn: 'Play between 2:00 and 3:59 AM (UTC+8)',
  },
  {
    id: 'days-3',
    title: '三日',
    titleEn: 'Three Days',
    desc: '累计在 3 个不同日期游玩',
    descEn: 'Play on 3 different days',
    secret: true,
    rewardNote: '解锁「标签乱斗」模式',
    rewardNoteEn: 'Unlocks Tag Blitz Mode',
  },
  {
    id: 'days-7',
    title: '七日',
    titleEn: 'Seven Days',
    desc: '累计在 7 个不同日期游玩',
    descEn: 'Play on 7 different days',
    secret: true,
    rewardNote: '解锁「无限练习」',
    rewardNoteEn: 'Unlocks Endless Mode',
  },
  {
    id: 'days-14',
    title: '十四日',
    titleEn: 'Fourteen Days',
    desc: '累计在 14 个不同日期游玩',
    descEn: 'Play on 14 different days',
    secret: true,
    rewardNote: '设置中解锁「揭晓答案」',
    rewardNoteEn: 'Unlocks Reveal Answers in Settings',
  },
];

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementDef> = Object.fromEntries(
  ACHIEVEMENT_CATALOG.map((a) => [a.id, a]),
) as Record<AchievementId, AchievementDef>;

export function getAchievementCopy(ach: AchievementDef, lang: Lang) {
  return {
    title: lang === 'en' ? ach.titleEn : ach.title,
    desc: lang === 'en' ? ach.descEn : ach.desc,
    rewardNote: lang === 'en' ? ach.rewardNoteEn : ach.rewardNote,
  };
}

export function getBeijingHour(): number {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const cst = new Date(utcMs + 8 * 3600_000);
  return cst.getHours();
}

export function formatUnlockDateNow(): string {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const cst = new Date(utcMs + 8 * 3600_000);
  const y = cst.getFullYear();
  const m = String(cst.getMonth() + 1).padStart(2, '0');
  const d = String(cst.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

export interface RoundEvaluationInput {
  mode: GameMode;
  status: 'playing' | 'won' | 'lost';
  mistakesLeft: number;
  maxMistakes: number;
  hintsUsed: number;
  solvedLevels: DifficultyLevel[];
  guessHistory: DifficultyLevel[][];
  usedCharSourceThisGame: boolean;
  consecutiveOneAway: number;
  playedDaysCount: number;
  wonModes: GameMode[];
  roundElapsedSec: number;
  beijingHour: number;
}

export function evaluateNewAchievements(
  input: RoundEvaluationInput,
  alreadyUnlocked: readonly string[],
): AchievementId[] {
  const unlocked = new Set(alreadyUnlocked);
  const newlyEarned: AchievementId[] = [];

  const grant = (id: AchievementId) => {
    if (!unlocked.has(id)) {
      unlocked.add(id);
      newlyEarned.push(id);
    }
  };

  if (input.beijingHour >= 2 && input.beijingHour <= 3) {
    grant('night-owl');
  }

  if (input.guessHistory.length >= 1) {
    const firstRow = input.guessHistory[0];
    if (firstRow.length === 4 && firstRow.every((lv) => lv === firstRow[0])) {
      grant('first-blood');
    }

    const latestRow = input.guessHistory[input.guessHistory.length - 1];
    if (new Set(latestRow).size === 4) {
      grant('four-way-dodge');
    }
  }

  if (input.consecutiveOneAway >= 2) {
    grant('double-one-away');
  }

  if (input.status === 'won') {
    if (input.mistakesLeft === input.maxMistakes && input.hintsUsed === 0) {
      grant('flawless');
    }
    if (input.mistakesLeft === 1) {
      grant('clutch');
    }
    if (input.roundElapsedSec > 0 && input.roundElapsedSec <= 60) {
      grant('speedrun');
    }
    if (
      input.solvedLevels.length === 4 &&
      input.solvedLevels[0] === 0 &&
      input.solvedLevels[1] === 1 &&
      input.solvedLevels[2] === 2 &&
      input.solvedLevels[3] === 3
    ) {
      grant('ascending-order');
    }
    if (
      input.solvedLevels.length === 4 &&
      input.solvedLevels[0] === 3 &&
      input.solvedLevels[1] === 2 &&
      input.solvedLevels[2] === 1 &&
      input.solvedLevels[3] === 0
    ) {
      grant('reverse-order');
    }
    if (input.mode === 'character' && !input.usedCharSourceThisGame) {
      grant('no-source-char');
    }
    const modesSet = new Set([...input.wonModes, input.mode]);
    if (modesSet.has('character') && modesSet.has('anime') && modesSet.has('tag-blitz')) {
      grant('all-modes');
    }
  } else if (input.status === 'lost') {
    if (input.solvedLevels.length === 0 && input.guessHistory.length >= 4) {
      grant('four-miss-streak');
    }
  }

  if (input.playedDaysCount >= 3) grant('days-3');
  if (input.playedDaysCount >= 7) grant('days-7');
  if (input.playedDaysCount >= 14) grant('days-14');

  return newlyEarned;
}

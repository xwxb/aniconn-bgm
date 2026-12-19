import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DIFFICULTY_THEMES,
  ENDLESS_UNLOCK_DAYS,
  MAX_HINTS,
  TAG_BLITZ_UNLOCK_DAYS,
  MAX_MISTAKES,
  REVEAL_UNLOCK_DAYS,
  type DifficultyLevel,
  type GameMode,
  type PlayType,
  type PuzzleResponse,
  type TileItem,
} from '../../shared/schema';
import {
  ACHIEVEMENT_MAP,
  evaluateNewAchievements,
  formatUnlockDateNow,
  getAchievementCopy,
  getBeijingHour,
  type AchievementId,
} from '../utils/achievements';
import { FlavorToast, formatIssueLabel } from '../utils/flavor-copy';
import { getGroupDisplay, getModeText, getUI, type Lang } from '../utils/i18n';
import { gameSfx } from '../utils/sound';
import type { BurstEvent } from '../components/ConfettiBurst';

export type GameStatus = 'playing' | 'won' | 'lost';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'warning' | 'success' | 'danger';
}

export interface HistoryGroupSummary {
  level: DifficultyLevel;
  category: string;
  categoryEn?: string;
  tileNames: string[];
}

/**
 * 完整可还原的单局历史战绩归档（永不截断，纳入 JSON 存档导入导出）
 */
export interface PuzzleHistoryRecord {
  puzzleId: string;
  date: string;
  mode: GameMode;
  playType: PlayType;
  seed: string;
  status: 'won' | 'lost';
  solvedCount: number;
  solvedLevels: DifficultyLevel[];
  mistakesLeft: number;
  hintsUsed: number;
  guessHistory: DifficultyLevel[][];
  guessTileIds: number[][];
  elapsedSec?: number;
  completedAt: string;
  groupsSummary?: HistoryGroupSummary[];
}

export interface PlayerStats {
  played: number;
  won: number;
  currentStreak: number;
  maxStreak: number;
  playedDays: string[];
  wonModes: GameMode[];
  unlockedAchievements: AchievementId[];
  achievementDates: Record<string, string>;
  zoomCount: number;
  bgmClickCount: number;
  shareCount: number;
  lastPlayDate?: string;
  completedIds: Record<string, 'won' | 'lost'>;
}

interface PersistedPuzzleProgress {
  solvedLevels: DifficultyLevel[];
  mistakesLeft: number;
  hintsLeft: number;
  hintedIds: number[];
  guessHistory: DifficultyLevel[][];
  guessTileIds: number[][];
  triedSignatures: string[];
  status: GameStatus;
  recordedInStats?: boolean;
}

const PROGRESS_STORAGE_KEY = 'bgm_conn_progress_v2';
const STATS_STORAGE_KEY = 'bgm_conn_stats_v2';
const HISTORY_STORAGE_KEY = 'bgm_conn_history_v1';

const DEFAULT_STATS: PlayerStats = {
  played: 0,
  won: 0,
  currentStreak: 0,
  maxStreak: 0,
  playedDays: [],
  wonModes: [],
  unlockedAchievements: [],
  achievementDates: {},
  zoomCount: 0,
  bgmClickCount: 0,
  shareCount: 0,
  completedIds: {},
};

function readAllProgress(): Record<string, PersistedPuzzleProgress> {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, PersistedPuzzleProgress>) : {};
  } catch {
    return {};
  }
}

function writeAllProgress(all: Record<string, PersistedPuzzleProgress>) {
  try {
    const keys = Object.keys(all);
    // 仅在超出 180 条时清理最早的进行中/历史进度缓存（完整战绩已单独永久保存在 HISTORY_STORAGE_KEY）
    if (keys.length > 180) {
      for (const k of keys.slice(0, keys.length - 180)) {
        delete all[k];
      }
    }
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

function writePuzzleProgress(puzzleId: string, progress: PersistedPuzzleProgress) {
  const all = readAllProgress();
  all[puzzleId] = progress;
  writeAllProgress(all);
}

export function readHistoryRecords(): Record<string, PuzzleHistoryRecord> {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, PuzzleHistoryRecord>) : {};
  } catch {
    return {};
  }
}

function writeHistoryRecords(records: Record<string, PuzzleHistoryRecord>) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore
  }
}

export function readPlayerStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      playedDays: Array.isArray(parsed.playedDays) ? parsed.playedDays : [],
      wonModes: Array.isArray(parsed.wonModes) ? parsed.wonModes : [],
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      achievementDates: parsed.achievementDates ?? {},
      zoomCount: typeof parsed.zoomCount === 'number' ? parsed.zoomCount : 0,
      bgmClickCount: typeof parsed.bgmClickCount === 'number' ? parsed.bgmClickCount : 0,
      shareCount: typeof parsed.shareCount === 'number' ? parsed.shareCount : 0,
      completedIds: parsed.completedIds ?? {},
    };
  } catch {
    return DEFAULT_STATS;
  }
}

function writePlayerStats(stats: PlayerStats) {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export function useGameState(
  puzzle: PuzzleResponse | null,
  showCharSource = false,
  lang: Lang = 'zh',
) {
  const ui = getUI(lang);
  const [tiles, setTiles] = useState<TileItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [solvedLevels, setSolvedLevels] = useState<DifficultyLevel[]>([]);
  const [mistakesLeft, setMistakesLeft] = useState<number>(MAX_MISTAKES);
  const [hintsLeft, setHintsLeft] = useState<number>(MAX_HINTS);
  const [hintedIds, setHintedIds] = useState<number[]>([]);
  const [guessHistory, setGuessHistory] = useState<DifficultyLevel[][]>([]);
  const [guessTileIds, setGuessTileIds] = useState<number[][]>([]);
  const [triedSignatures, setTriedSignatures] = useState<string[]>([]);
  const [status, setStatus] = useState<GameStatus>('playing');
  const [shakingIds, setShakingIds] = useState<number[]>([]);
  const [jumpingIds, setJumpingIds] = useState<number[]>([]);
  const [rejectedId, setRejectedId] = useState<number | null>(null);
  const [rejectTick, setRejectTick] = useState<number>(0);
  const [maxBumpTick, setMaxBumpTick] = useState<number>(0);
  const [shuffling, setShuffling] = useState<boolean>(false);
  const [dealing, setDealing] = useState<boolean>(false);
  const [hitFlashIds, setHitFlashIds] = useState<number[]>([]);
  const [boardEffect, setBoardEffect] = useState<'thump' | 'shake' | null>(null);
  const [boardEffectTick, setBoardEffectTick] = useState<number>(0);
  const [burstEvent, setBurstEvent] = useState<BurstEvent | null>(null);
  const [lostHeartIndex, setLostHeartIndex] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [stats, setStats] = useState<PlayerStats>(() => readPlayerStats());
  const [historyMap, setHistoryMap] = useState<Record<string, PuzzleHistoryRecord>>(() =>
    readHistoryRecords(),
  );

  const toastTimerRef = useRef<number | null>(null);
  const recordedRef = useRef<boolean>(false);
  const consecutiveOneAwayRef = useRef<number>(0);
  const usedCharSourceRef = useRef<boolean>(false);
  const roundStartAtRef = useRef<number>(Date.now());
  const roundShufflesRef = useRef<number>(0);
  const [achievementToast, setAchievementToast] = useState<string | null>(null);
  const achTimerRef = useRef<number | null>(null);
  const rejectTimerRef = useRef<number | null>(null);
  const lastMaxToastAtRef = useRef<number>(0);
  const shuffleTimerRef = useRef<number | null>(null);
  const heartTimerRef = useRef<number | null>(null);
  const boardEffectTimerRef = useRef<number | null>(null);
  const dealTimerRef = useRef<number | null>(null);

  const tagBlitzUnlocked =
    stats.playedDays.length >= TAG_BLITZ_UNLOCK_DAYS ||
    stats.unlockedAchievements.includes('days-3');
  const endlessUnlocked =
    stats.playedDays.length >= ENDLESS_UNLOCK_DAYS || stats.unlockedAchievements.includes('days-7');
  const revealUnlocked =
    stats.playedDays.length >= REVEAL_UNLOCK_DAYS || stats.unlockedAchievements.includes('days-14');

  const historyList = useMemo(
    () =>
      Object.values(historyMap).sort((a, b) =>
        (b.completedAt || b.date).localeCompare(a.completedAt || a.date),
      ),
    [historyMap],
  );

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  }, []);

  useEffect(() => {
    if (puzzle?.mode === 'character' && showCharSource && status === 'playing') {
      usedCharSourceRef.current = true;
    }
  }, [puzzle, showCharSource, status]);

  const showAchievementBanner = useCallback(
    (ids: AchievementId[]) => {
      if (ids.length === 0) return;
      if (achTimerRef.current) window.clearTimeout(achTimerRef.current);
      const first = ACHIEVEMENT_MAP[ids[0]];
      const copy = getAchievementCopy(first, lang);
      const extra =
        ids.length > 1
          ? lang === 'en'
            ? ` (+${ids.length - 1})`
            : ` 等 ${ids.length} 项`
          : '';
      setAchievementToast(
        lang === 'en' ? `🏆 ${copy.title}${extra}` : `🏆 成就解锁：${copy.title}${extra}`,
      );
      achTimerRef.current = window.setTimeout(() => setAchievementToast(null), 3400);
    },
    [lang],
  );

  const checkAndGrantAchievements = useCallback(
    (overrides?: {
      status?: GameStatus;
      mistakesLeft?: number;
      solvedLevels?: DifficultyLevel[];
      guessHistory?: DifficultyLevel[][];
      playedDaysCount?: number;
    }) => {
      if (!puzzle) return;
      const curStatus = overrides?.status ?? status;
      const curMistakes = overrides?.mistakesLeft ?? mistakesLeft;
      const curSolved = overrides?.solvedLevels ?? solvedLevels;
      const curHistory = overrides?.guessHistory ?? guessHistory;
      const elapsedSec = Math.max(1, Math.round((Date.now() - roundStartAtRef.current) / 1000));

      setStats((prev) => {
        const newly = evaluateNewAchievements(
          {
            mode: puzzle.mode,
            status: curStatus,
            mistakesLeft: curMistakes,
            maxMistakes: MAX_MISTAKES,
            hintsUsed: MAX_HINTS - hintsLeft,
            solvedLevels: curSolved,
            guessHistory: curHistory,
            usedCharSourceThisGame: usedCharSourceRef.current,
            consecutiveOneAway: consecutiveOneAwayRef.current,
            playedDaysCount: overrides?.playedDaysCount ?? prev.playedDays.length,
            wonModes: prev.wonModes,
            roundElapsedSec: elapsedSec,
            beijingHour: getBeijingHour(),
          },
          prev.unlockedAchievements,
        );
        if (newly.length === 0) return prev;
        const todayStr = formatUnlockDateNow();
        const nextDates = { ...prev.achievementDates };
        for (const id of newly) {
          if (!nextDates[id]) nextDates[id] = todayStr;
        }
        const next: PlayerStats = {
          ...prev,
          unlockedAchievements: [...prev.unlockedAchievements, ...newly],
          achievementDates: nextDates,
        };
        writePlayerStats(next);
        window.setTimeout(() => showAchievementBanner(newly), 120);
        return next;
      });
    },
    [puzzle, status, mistakesLeft, hintsLeft, solvedLevels, guessHistory, showAchievementBanner],
  );

  const touchPlayedDay = useCallback((dateStr: string) => {
    setStats((prev) => {
      const nextDays = prev.playedDays.includes(dateStr)
        ? prev.playedDays
        : [...prev.playedDays, dateStr].sort();
      const next: PlayerStats = {
        ...prev,
        playedDays: nextDays,
        lastPlayDate: dateStr,
      };
      writePlayerStats(next);
      return next;
    });
  }, []);

  const recordZoom = useCallback(() => {
    setStats((prev) => {
      const next: PlayerStats = { ...prev, zoomCount: prev.zoomCount + 1 };
      writePlayerStats(next);
      return next;
    });
  }, []);

  const recordBgmClick = useCallback(() => {
    setStats((prev) => {
      const next: PlayerStats = { ...prev, bgmClickCount: prev.bgmClickCount + 1 };
      writePlayerStats(next);
      return next;
    });
  }, []);

  const recordShare = useCallback(() => {
    setStats((prev) => {
      const next: PlayerStats = { ...prev, shareCount: prev.shareCount + 1 };
      writePlayerStats(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!puzzle) return;
    const saved = readAllProgress()[puzzle.id];
    if (saved) {
      const solvedSet = new Set(saved.solvedLevels);
      setSolvedLevels(saved.solvedLevels);
      setMistakesLeft(saved.mistakesLeft);
      setHintsLeft(saved.hintsLeft ?? MAX_HINTS);
      setHintedIds(saved.hintedIds ?? []);
      setGuessHistory(saved.guessHistory ?? []);
      setGuessTileIds(saved.guessTileIds ?? []);
      setTriedSignatures(saved.triedSignatures ?? []);
      setStatus(saved.status);
      recordedRef.current = Boolean(saved.recordedInStats);
      setTiles(
        saved.status === 'playing'
          ? puzzle.shuffledTiles.filter((t) => !solvedSet.has(t.groupIndex))
          : [],
      );
    } else {
      setSolvedLevels([]);
      setMistakesLeft(MAX_MISTAKES);
      setHintsLeft(MAX_HINTS);
      setHintedIds([]);
      setGuessHistory([]);
      setGuessTileIds([]);
      setTriedSignatures([]);
      setStatus('playing');
      recordedRef.current = false;
      setTiles(puzzle.shuffledTiles);
    }
    consecutiveOneAwayRef.current = 0;
    roundStartAtRef.current = Date.now();
    roundShufflesRef.current = 0;
    usedCharSourceRef.current = Boolean(puzzle.mode === 'character' && showCharSource);
    setSelectedIds([]);
    setShakingIds([]);
    setJumpingIds([]);
    setRejectedId(null);
    setShuffling(false);
    setHitFlashIds([]);
    setBoardEffect(null);
    setLostHeartIndex(null);
    setDealing(true);
    if (dealTimerRef.current) window.clearTimeout(dealTimerRef.current);
    dealTimerRef.current = window.setTimeout(() => setDealing(false), 520);
  }, [puzzle]);

  useEffect(() => {
    if (!puzzle) return;
    writePuzzleProgress(puzzle.id, {
      solvedLevels,
      mistakesLeft,
      hintsLeft,
      hintedIds,
      guessHistory,
      guessTileIds,
      triedSignatures,
      status,
      recordedInStats: recordedRef.current,
    });
  }, [
    puzzle,
    solvedLevels,
    mistakesLeft,
    hintsLeft,
    hintedIds,
    guessHistory,
    guessTileIds,
    triedSignatures,
    status,
  ]);

  const recordOutcome = useCallback(
    (
      outcome: 'won' | 'lost',
      snapshot: {
        solvedLevels: DifficultyLevel[];
        mistakesLeft: number;
        hintsUsed: number;
        guessHistory: DifficultyLevel[][];
        guessTileIds: number[][];
      },
    ) => {
      if (!puzzle || recordedRef.current) return;
      recordedRef.current = true;
      const elapsedSec = Math.max(1, Math.round((Date.now() - roundStartAtRef.current) / 1000));

      const record: PuzzleHistoryRecord = {
        puzzleId: puzzle.id,
        date: puzzle.date,
        mode: puzzle.mode,
        playType: puzzle.playType,
        seed: puzzle.seed,
        status: outcome,
        solvedCount: snapshot.solvedLevels.length,
        solvedLevels: snapshot.solvedLevels,
        mistakesLeft: snapshot.mistakesLeft,
        hintsUsed: snapshot.hintsUsed,
        guessHistory: snapshot.guessHistory,
        guessTileIds: snapshot.guessTileIds,
        elapsedSec,
        completedAt: new Date().toISOString(),
        groupsSummary: puzzle.groups.map((g) => ({
          level: g.level,
          category: g.category,
          categoryEn: g.categoryEn,
          tileNames: g.items.map((i) => i.name),
        })),
      };

      setHistoryMap((prev) => {
        const next = { ...prev, [puzzle.id]: record };
        writeHistoryRecords(next);
        return next;
      });

      setStats((prev) => {
        const nextStreak = outcome === 'won' ? prev.currentStreak + 1 : 0;
        const nextDays = prev.playedDays.includes(puzzle.date)
          ? prev.playedDays
          : [...prev.playedDays, puzzle.date].sort();
        const nextWonModes =
          outcome === 'won' && !prev.wonModes.includes(puzzle.mode)
            ? [...prev.wonModes, puzzle.mode]
            : prev.wonModes;
        const next: PlayerStats = {
          ...prev,
          played: prev.played + 1,
          won: prev.won + (outcome === 'won' ? 1 : 0),
          currentStreak: nextStreak,
          maxStreak: Math.max(prev.maxStreak, nextStreak),
          playedDays: nextDays,
          lastPlayDate: puzzle.date,
          wonModes: nextWonModes,
          completedIds: {
            ...prev.completedIds,
            [puzzle.id]: outcome,
          },
        };
        writePlayerStats(next);
        return next;
      });
    },
    [puzzle],
  );

  const toggleSelect = useCallback(
    (tileId: number) => {
      if (status !== 'playing') return;
      if (selectedIds.includes(tileId)) {
        gameSfx.deselect();
        setSelectedIds((prev) => prev.filter((id) => id !== tileId));
        return;
      }
      if (selectedIds.length >= 4) {
        gameSfx.rejectMax();
        setRejectedId(tileId);
        setRejectTick((t) => t + 1);
        setMaxBumpTick((t) => t + 1);
        if (rejectTimerRef.current) window.clearTimeout(rejectTimerRef.current);
        rejectTimerRef.current = window.setTimeout(() => {
          setRejectedId(null);
        }, 380);
        const now = Date.now();
        if (now - lastMaxToastAtRef.current > 1500) {
          lastMaxToastAtRef.current = now;
          showToast(ui.maxSelectedToast, 'warning');
        }
        return;
      }
      const nextLen = selectedIds.length + 1;
      gameSfx.select(nextLen);
      setSelectedIds((prev) => [...prev, tileId]);
      if (nextLen === 4) {
        setMaxBumpTick((t) => t + 1);
      }
    },
    [status, selectedIds, showToast, ui.maxSelectedToast],
  );

  const deselectAll = useCallback(() => {
    if (selectedIds.length > 0) {
      gameSfx.deselect();
    }
    setSelectedIds([]);
  }, [selectedIds.length]);

  const selectTiles = useCallback(
    (tileIds: number[]) => {
      if (status !== 'playing') return;
      const activeSet = new Set(tiles.map((t) => t.id));
      const valid = Array.from(new Set(tileIds.filter((id) => activeSet.has(id)))).slice(0, 4);
      if (valid.length === 0) return;
      gameSfx.select(valid.length);
      setSelectedIds(valid);
      if (valid.length === 4) {
        setMaxBumpTick((t) => t + 1);
      }
    },
    [status, tiles],
  );

  const shuffleTiles = useCallback(() => {
    roundShufflesRef.current += 1;
    gameSfx.shuffle();
    setShuffling(true);
    if (shuffleTimerRef.current) window.clearTimeout(shuffleTimerRef.current);
    shuffleTimerRef.current = window.setTimeout(() => setShuffling(false), 260);
    setTiles((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
  }, []);

  const useHint = useCallback(() => {
    if (!puzzle || status !== 'playing') return;
    if (hintsLeft <= 0) {
      showToast(ui.noHintsLeftToast, 'info');
      return;
    }

    const solvedSet = new Set(solvedLevels);
    const unsolvedGroups = puzzle.groups.filter((g) => !solvedSet.has(g.level));
    const targetGroup = unsolvedGroups.find(
      (g) => !g.items.some((item) => hintedIds.includes(item.id)),
    );

    if (!targetGroup) {
      showToast(ui.allGroupsHintedToast, 'info');
      return;
    }

    const pairIds = targetGroup.items.slice(0, 2).map((i) => i.id);
    setHintsLeft((h) => Math.max(0, h - 1));
    setHintedIds((prev) => Array.from(new Set([...prev, ...pairIds])));
    setSelectedIds(pairIds);
    gameSfx.hint();
    setJumpingIds(pairIds);
    window.setTimeout(() => setJumpingIds([]), 420);
    showToast(FlavorToast.hintApplied(lang), 'info');
  }, [puzzle, status, hintsLeft, solvedLevels, hintedIds, showToast, ui.noHintsLeftToast, ui.allGroupsHintedToast, lang]);

  const submitGuess = useCallback(() => {
    if (!puzzle || status !== 'playing' || selectedIds.length !== 4) return;
    touchPlayedDay(puzzle.date);

    const signature = [...selectedIds].sort((a, b) => a - b).join('-');
    if (triedSignatures.includes(signature)) {
      showToast(FlavorToast.duplicate(lang), 'info');
      setShakingIds(selectedIds);
      window.setTimeout(() => setShakingIds([]), 450);
      return;
    }

    const pickedTiles = selectedIds
      .map((id) => tiles.find((t) => t.id === id))
      .filter((t): t is TileItem => Boolean(t));

    if (pickedTiles.length !== 4) return;

    const levels = pickedTiles.map((t) => t.groupIndex);
    const nextHistory = [...guessHistory, levels];
    const nextTileIds = [...guessTileIds, [...selectedIds]];
    setGuessHistory(nextHistory);
    setGuessTileIds(nextTileIds);

    const counts = new Map<DifficultyLevel, number>();
    for (const lv of levels) {
      counts.set(lv, (counts.get(lv) ?? 0) + 1);
    }

    const matchedEntry = Array.from(counts.entries()).find(([, count]) => count === 4);
    if (matchedEntry) {
      const [matchedLevel] = matchedEntry;
      const orderedJumpIds = tiles
        .filter((t) => selectedIds.includes(t.id))
        .map((t) => t.id);
      const nextSolved = [...solvedLevels, matchedLevel];

      // 瞬间命中闪白 + 70ms 极短顿帧（Hitstop），强化击中爽感
      setHitFlashIds(orderedJumpIds);
      window.setTimeout(() => setHitFlashIds([]), 240);
      window.setTimeout(() => setJumpingIds(orderedJumpIds), 70);

      if (nextSolved.length === 4) {
        gameSfx.win();
      } else {
        gameSfx.solveGroup(nextSolved.length);
      }

      window.setTimeout(() => {
        setJumpingIds([]);
        setSolvedLevels(nextSolved);
        setTiles((prev) => prev.filter((t) => t.groupIndex !== matchedLevel));
        setHintedIds((prev) =>
          prev.filter(
            (id) => !puzzle.groups.find((g) => g.level === matchedLevel)?.items.some((i) => i.id === id),
          ),
        );
        setSelectedIds([]);

        // 横幅砸定：同步低音落地 + 极克制 3.5px 纵向震感 + 对应难度色粒子爆发
        gameSfx.thump();
        setBoardEffect('thump');
        setBoardEffectTick((t) => t + 1);
        if (boardEffectTimerRef.current) window.clearTimeout(boardEffectTimerRef.current);
        boardEffectTimerRef.current = window.setTimeout(() => setBoardEffect(null), 240);

        const groupColor = DIFFICULTY_THEMES[matchedLevel].colorHex;
        consecutiveOneAwayRef.current = 0;
        if (nextSolved.length === 4) {
          setStatus('won');
          setBurstEvent({ id: Date.now(), intensity: 'win' });
          recordOutcome('won', {
            solvedLevels: nextSolved,
            mistakesLeft,
            hintsUsed: MAX_HINTS - hintsLeft,
            guessHistory: nextHistory,
            guessTileIds: nextTileIds,
          });
          showToast(ui.allSolvedToast, 'success');
          checkAndGrantAchievements({
            status: 'won',
            mistakesLeft,
            solvedLevels: nextSolved,
            guessHistory: nextHistory,
          });
        } else {
          setBurstEvent({
            id: Date.now(),
            colors: [groupColor, '#18181B', '#FFFFFF'],
            intensity: 'group',
          });
          const matchedGroup = puzzle.groups.find((g) => g.level === matchedLevel);
          const groupTitle = matchedGroup ? getGroupDisplay(matchedGroup, lang).category : '';
          showToast(FlavorToast.solvedGroup(matchedLevel, groupTitle, lang), 'success');
          checkAndGrantAchievements({
            status: 'playing',
            mistakesLeft,
            solvedLevels: nextSolved,
            guessHistory: nextHistory,
          });
        }
      }, 530);
      return;
    }

    setTriedSignatures((prev) => [...prev, signature]);
    const nextMistakes = Math.max(0, mistakesLeft - 1);
    setMistakesLeft(nextMistakes);
    setLostHeartIndex(nextMistakes);
    if (heartTimerRef.current) window.clearTimeout(heartTimerRef.current);
    heartTimerRef.current = window.setTimeout(() => setLostHeartIndex(null), 500);
    setBoardEffect('shake');
    setBoardEffectTick((t) => t + 1);
    if (boardEffectTimerRef.current) window.clearTimeout(boardEffectTimerRef.current);
    boardEffectTimerRef.current = window.setTimeout(() => setBoardEffect(null), 280);
    setShakingIds(selectedIds);
    window.setTimeout(() => setShakingIds([]), 480);

    const countValues = Array.from(counts.values());
    const isOneAway = countValues.includes(3);
    const isTwoTwo = countValues.length === 2 && countValues.every((v) => v === 2);
    const isFourDistinct = countValues.length === 4;

    if (isOneAway) {
      consecutiveOneAwayRef.current += 1;
    } else {
      consecutiveOneAwayRef.current = 0;
    }

    if (isOneAway && nextMistakes > 0) {
      gameSfx.oneAway();
    } else {
      gameSfx.miss();
    }

    if (nextMistakes === 0) {
      setStatus('lost');
      recordOutcome('lost', {
        solvedLevels,
        mistakesLeft: 0,
        hintsUsed: MAX_HINTS - hintsLeft,
        guessHistory: nextHistory,
        guessTileIds: nextTileIds,
      });
      setSelectedIds([]);
      setTiles([]);
      showToast(ui.gameOverToast, 'danger');
      checkAndGrantAchievements({
        status: 'lost',
        mistakesLeft: 0,
        solvedLevels,
        guessHistory: nextHistory,
      });
    } else if (isOneAway) {
      showToast(FlavorToast.oneAway(consecutiveOneAwayRef.current >= 2, lang), 'warning');
      checkAndGrantAchievements({
        status: 'playing',
        mistakesLeft: nextMistakes,
        solvedLevels,
        guessHistory: nextHistory,
      });
    } else if (isTwoTwo) {
      showToast(FlavorToast.twoTwo(lang), 'danger');
      checkAndGrantAchievements({
        status: 'playing',
        mistakesLeft: nextMistakes,
        solvedLevels,
        guessHistory: nextHistory,
      });
    } else if (isFourDistinct) {
      showToast(FlavorToast.fourDodge(lang), 'danger');
      checkAndGrantAchievements({
        status: 'playing',
        mistakesLeft: nextMistakes,
        solvedLevels,
        guessHistory: nextHistory,
      });
    } else {
      showToast(FlavorToast.normalMiss(lang), 'danger');
      checkAndGrantAchievements({
        status: 'playing',
        mistakesLeft: nextMistakes,
        solvedLevels,
        guessHistory: nextHistory,
      });
    }
  }, [
    puzzle,
    status,
    selectedIds,
    triedSignatures,
    tiles,
    solvedLevels,
    mistakesLeft,
    hintsLeft,
    guessHistory,
    guessTileIds,
    recordOutcome,
    showToast,
    touchPlayedDay,
    checkAndGrantAchievements,
    lang,
    ui.allSolvedToast,
    ui.gameOverToast,
  ]);

  const revealAll = useCallback(() => {
    if (!puzzle || status !== 'playing') return;
    setStatus('lost');
    setMistakesLeft(0);
    setSelectedIds([]);
    setTiles([]);
    recordOutcome('lost', {
      solvedLevels,
      mistakesLeft: 0,
      hintsUsed: MAX_HINTS - hintsLeft,
      guessHistory,
      guessTileIds,
    });
    showToast(ui.revealedAllToast, 'info');
  }, [
    puzzle,
    status,
    solvedLevels,
    hintsLeft,
    guessHistory,
    guessTileIds,
    recordOutcome,
    showToast,
    ui.revealedAllToast,
  ]);

  const resetCurrentPuzzle = useCallback(() => {
    if (!puzzle) return;
    const all = readAllProgress();
    delete all[puzzle.id];
    writeAllProgress(all);

    setSolvedLevels([]);
    setMistakesLeft(MAX_MISTAKES);
    setHintsLeft(MAX_HINTS);
    setHintedIds([]);
    setGuessHistory([]);
    setGuessTileIds([]);
    setTriedSignatures([]);
    setStatus('playing');
    recordedRef.current = false;
    roundStartAtRef.current = Date.now();
    roundShufflesRef.current = 0;
    setTiles(puzzle.shuffledTiles);
    setSelectedIds([]);
    showToast(ui.resetDoneToast, 'info');
  }, [puzzle, showToast, ui.resetDoneToast]);

  /**
   * 完整存档导出（v3）：包含生涯统计、全部可还原历史战绩、当前未完成进度
   */
  const exportSaveData = useCallback((): string => {
    return JSON.stringify(
      {
        version: 3,
        exportedAt: new Date().toISOString(),
        stats: readPlayerStats(),
        history: readHistoryRecords(),
        progress: readAllProgress(),
      },
      null,
      2,
    );
  }, []);

  /**
   * 个人存档导入（兼容 v2 / v3，完整还原历史战绩）
   */
  const importSaveData = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(rawJson) as {
          stats?: Partial<PlayerStats>;
          history?: Record<string, PuzzleHistoryRecord>;
          progress?: Record<string, PersistedPuzzleProgress>;
        };
        if (!parsed || typeof parsed !== 'object' || !parsed.stats) {
          return { ok: false, message: ui.importInvalidMsg };
        }
        const mergedStats: PlayerStats = {
          ...DEFAULT_STATS,
          ...parsed.stats,
          playedDays: Array.isArray(parsed.stats.playedDays) ? parsed.stats.playedDays : [],
          wonModes: Array.isArray(parsed.stats.wonModes) ? parsed.stats.wonModes : [],
          unlockedAchievements: Array.isArray(parsed.stats.unlockedAchievements)
            ? parsed.stats.unlockedAchievements
            : [],
          achievementDates: parsed.stats.achievementDates ?? {},
          zoomCount: typeof parsed.stats.zoomCount === 'number' ? parsed.stats.zoomCount : 0,
          bgmClickCount:
            typeof parsed.stats.bgmClickCount === 'number' ? parsed.stats.bgmClickCount : 0,
          shareCount: typeof parsed.stats.shareCount === 'number' ? parsed.stats.shareCount : 0,
          completedIds: parsed.stats.completedIds ?? {},
        };
        writePlayerStats(mergedStats);
        setStats(mergedStats);

        if (parsed.history && typeof parsed.history === 'object') {
          writeHistoryRecords(parsed.history);
          setHistoryMap(parsed.history);
        }
        if (parsed.progress && typeof parsed.progress === 'object') {
          writeAllProgress(parsed.progress);
        }
        showToast(ui.importSuccessToast, 'success');
        return { ok: true, message: ui.importSuccessMsg };
      } catch {
        return { ok: false, message: ui.importParseFailMsg };
      }
    },
    [showToast, ui.importInvalidMsg, ui.importParseFailMsg, ui.importSuccessMsg, ui.importSuccessToast],
  );

  const shareText = useMemo(() => {
    if (!puzzle) return '';
    const modeName = getModeText(puzzle.mode, lang).title;
    const header =
      puzzle.playType === 'endless'
        ? lang === 'en'
          ? `Bangumi Connections · ${modeName} (Endless)`
          : `Bangumi 16 宫格 · ${modeName}（无限局）`
        : lang === 'en'
          ? `Bangumi Connections ${formatIssueLabel(puzzle.date, lang)} · ${modeName}`
          : `Bangumi 16 宫格 ${formatIssueLabel(puzzle.date, lang)} · ${modeName}`;

    const rows = guessHistory.map((row) =>
      row.map((lv) => DIFFICULTY_THEMES[lv].emoji).join(''),
    );
    const hearts = '❤️'.repeat(mistakesLeft) + '🤍'.repeat(Math.max(0, MAX_MISTAKES - mistakesLeft));
    const verdict =
      status === 'won'
        ? lang === 'en'
          ? `Cleared! ${hearts}`
          : `全破通关！${hearts}`
        : lang === 'en'
          ? `${solvedLevels.length}/4 Solved ${hearts}`
          : `解开 ${solvedLevels.length}/4 组 ${hearts}`;

    return [header, ...rows, verdict].join('\n');
  }, [puzzle, guessHistory, status, mistakesLeft, solvedLevels.length, lang]);

  return {
    tiles,
    selectedIds,
    solvedLevels,
    mistakesLeft,
    hintsLeft,
    hintedIds,
    guessHistory,
    guessTileIds,
    status,
    shakingIds,
    jumpingIds,
    rejectedId,
    rejectTick,
    maxBumpTick,
    shuffling,
    dealing,
    hitFlashIds,
    boardEffect,
    boardEffectTick,
    burstEvent,
    lostHeartIndex,
    toast,
    achievementToast,
    stats,
    historyMap,
    historyList,
    tagBlitzUnlocked,
    endlessUnlocked,
    revealUnlocked,
    shareText,
    toggleSelect,
    selectTiles,
    deselectAll,
    shuffleTiles,
    useHint,
    submitGuess,
    revealAll,
    resetCurrentPuzzle,
    exportSaveData,
    importSaveData,
    recordZoom,
    recordBgmClick,
    recordShare,
    showToast,
  };
}

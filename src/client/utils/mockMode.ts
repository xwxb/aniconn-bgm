import {
  ARCHIVE_DAYS,
  MODE_CATALOG,
  type GameMode,
  type PlayType,
} from '../../shared/schema';
import { buildFallbackPuzzle } from '../../worker/engine/fallback';
import { getChinaDateString, getRecentDateList } from '../../worker/engine/prng';
import { APP_VERSION } from './changelog';
import {
  LEADERBOARD_MIN_STREAK,
  type DifficultyVoteValue,
  type PublicLeaderboardEntry,
  type TelemetrySummary,
} from './communityApi';

const STATS_STORAGE_KEY = 'bgm_conn_stats_v2';
const TUTORIAL_SEEN_KEY = 'bgm_conn_seen_tutorial_v1';
const CHANGELOG_SEEN_KEY = 'bgm_conn_seen_version';

export function isMockMode(): boolean {
  if (import.meta.env.VITE_MOCK === '1') return true;
  if (!import.meta.env.DEV) return false;
  if (typeof window !== 'undefined') {
    try {
      const qs = new URLSearchParams(window.location.search);
      return qs.get('mock') === '1' || qs.get('mock') === 'true';
    } catch {
      return false;
    }
  }
  return false;
}

export function buildMockStatsPayload(days: 12 | 4): string {
  const today = getChinaDateString();
  const playedDays = getRecentDateList(today, days);
  const won = days === 12 ? 18 : 4;
  const played = days === 12 ? 20 : 5;
  return JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    stats: {
      played,
      won,
      currentStreak: days,
      maxStreak: days,
      playedDays,
      wonModes: ['character', 'anime'],
      unlockedAchievements: days === 12 ? ['first_win', 'streak_7'] : ['first_win'],
      achievementDates: {},
      zoomCount: 3,
      bgmClickCount: 2,
      shareCount: 1,
      lastPlayDate: today,
      completedIds: {},
    },
    history: [],
  });
}

interface MockLbItem {
  clientId: string;
  nickname: string;
  currentStreak: number;
  maxStreak: number;
  won: number;
  played: number;
  playedDays: number;
  updatedAt: string;
}

let mockInstalled = false;

export function installMockEnvironment(): void {
  if (mockInstalled || !isMockMode() || typeof window === 'undefined') return;
  mockInstalled = true;

  // 首次打开 Mock 预览时跳过新手弹窗与更新弹窗，并预置一个 12 连胜存档方便直接体验榜单
  try {
    if (!localStorage.getItem(TUTORIAL_SEEN_KEY)) {
      localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
    }
    if (!localStorage.getItem(CHANGELOG_SEEN_KEY)) {
      localStorage.setItem(CHANGELOG_SEEN_KEY, APP_VERSION);
    }
    if (!localStorage.getItem(STATS_STORAGE_KEY)) {
      const seeded = JSON.parse(buildMockStatsPayload(12)) as { stats: unknown };
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded.stats));
    }
  } catch {
    // ignore storage restrictions in sandboxed iframes
  }

  const today = getChinaDateString();
  const voteBuckets = new Map<
    string,
    { easy: number; just_right: number; hard: number; won: number; lost: number }
  >();
  const clientVotes = new Map<string, DifficultyVoteValue>();

  const getBucket = (mode: GameMode, date: string) => {
    const key = `${mode}:${date}`;
    let b = voteBuckets.get(key);
    if (!b) {
      b = { easy: 6, just_right: 19, hard: 11, won: 28, lost: 8 };
      voteBuckets.set(key, b);
    }
    return b;
  };

  const toSummary = (mode: GameMode, date: string): TelemetrySummary => {
    const b = getBucket(mode, date);
    const totalVotes = b.easy + b.just_right + b.hard;
    const total = b.won + b.lost;
    const pct = (n: number) => (totalVotes > 0 ? Math.round((n / totalVotes) * 100) : 0);
    return {
      date,
      mode,
      total,
      won: b.won,
      lost: b.lost,
      winRate: total > 0 ? Math.round((b.won / total) * 100) : 0,
      votes: { easy: b.easy, just_right: b.just_right, hard: b.hard },
      votePct: { easy: pct(b.easy), just_right: pct(b.just_right), hard: pct(b.hard) },
    };
  };

  const leaderboard: MockLbItem[] = [
    {
      clientId: 'mock-u1',
      nickname: 'Masahiro',
      maxStreak: 21,
      currentStreak: 21,
      won: 30,
      played: 31,
      playedDays: 24,
      updatedAt: new Date().toISOString(),
    },
    {
      clientId: 'mock-u2',
      nickname: 'moret',
      maxStreak: 16,
      currentStreak: 9,
      won: 25,
      played: 28,
      playedDays: 19,
      updatedAt: new Date().toISOString(),
    },
    {
      clientId: 'mock-u3',
      nickname: '修学好古（减肥版',
      maxStreak: 12,
      currentStreak: 7,
      won: 16,
      played: 20,
      playedDays: 15,
      updatedAt: new Date().toISOString(),
    },
    {
      clientId: 'mock-u4',
      nickname: '京阿尼头号粉丝',
      maxStreak: 9,
      currentStreak: 9,
      won: 14,
      played: 16,
      playedDays: 11,
      updatedAt: new Date().toISOString(),
    },
    {
      clientId: 'mock-u5',
      nickname: '深夜补番人',
      maxStreak: 7,
      currentStreak: 7,
      won: 9,
      played: 11,
      playedDays: 8,
      updatedAt: new Date().toISOString(),
    },
  ];

  const formatLeaderboard = (clientId?: string) => {
    const sorted = [...leaderboard].sort((a, b) => {
      if (b.maxStreak !== a.maxStreak) return b.maxStreak - a.maxStreak;
      if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
      if (b.won !== a.won) return b.won - a.won;
      const rA = a.played > 0 ? a.won / a.played : 0;
      const rB = b.played > 0 ? b.won / b.played : 0;
      return rB - rA;
    });
    let myRank: number | null = null;
    const entries: PublicLeaderboardEntry[] = sorted.slice(0, 50).map((item, idx) => {
      const rank = idx + 1;
      const isMe = Boolean(clientId && item.clientId === clientId);
      if (isMe) myRank = rank;
      return {
        rank,
        nickname: item.nickname,
        currentStreak: item.currentStreak,
        maxStreak: item.maxStreak,
        won: item.won,
        played: item.played,
        winRate: item.played > 0 ? Math.round((item.won / item.played) * 100) : 0,
        playedDays: item.playedDays,
        updatedAt: item.updatedAt,
        isMe: isMe || undefined,
      };
    });
    return { entries, totalEntries: sorted.length, myRank };
  };

  const jsonResp = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const apiIndex = rawUrl.indexOf('/api/');
    if (apiIndex === -1) {
      return realFetch(input, init);
    }

    const parsedUrl = new URL(rawUrl.slice(apiIndex), 'http://mock.local');
    const path = parsedUrl.pathname;
    const method = (init?.method || 'GET').toUpperCase();

    if (path === '/api/meta' && method === 'GET') {
      return jsonResp({
        today,
        archiveDates: getRecentDateList(today, ARCHIVE_DAYS),
        modes: MODE_CATALOG,
      });
    }

    if (path === '/api/puzzle' && method === 'GET') {
      const mode = (parsedUrl.searchParams.get('mode') || 'character') as GameMode;
      const date = parsedUrl.searchParams.get('date') || today;
      const playType: PlayType = date === today ? 'daily' : 'archive';
      const puzzle = buildFallbackPuzzle({
        date,
        mode,
        playType,
        seed: `${mode}-${date}`,
      });
      return jsonResp({ ...puzzle, isFallback: false });
    }

    if (path === '/api/telemetry/summary' && method === 'GET') {
      const mode = (parsedUrl.searchParams.get('mode') || 'character') as GameMode;
      const date = parsedUrl.searchParams.get('date') || today;
      return jsonResp({ ok: true, hasKv: true, summary: toSummary(mode, date) });
    }

    if (path === '/api/telemetry/vote' && method === 'POST') {
      const body = JSON.parse(String(init?.body || '{}')) as {
        date: string;
        mode: GameMode;
        vote: DifficultyVoteValue;
        status: 'won' | 'lost';
        clientId: string;
      };
      const b = getBucket(body.mode, body.date);
      const dedupKey = `${body.mode}:${body.date}:${body.clientId}`;
      const prev = clientVotes.get(dedupKey);
      if (prev) {
        if (prev !== body.vote) {
          b[prev] = Math.max(0, b[prev] - 1);
          b[body.vote] += 1;
          clientVotes.set(dedupKey, body.vote);
        }
      } else {
        b[body.vote] += 1;
        if (body.status === 'won') b.won += 1;
        else b.lost += 1;
        clientVotes.set(dedupKey, body.vote);
      }
      return jsonResp({
        ok: true,
        hasKv: true,
        alreadyVoted: Boolean(prev),
        summary: toSummary(body.mode, body.date),
      });
    }

    if (path === '/api/leaderboard' && method === 'GET') {
      const clientId = parsedUrl.searchParams.get('clientId') || undefined;
      return jsonResp({
        ok: true,
        hasKv: true,
        minStreak: LEADERBOARD_MIN_STREAK,
        ...formatLeaderboard(clientId),
      });
    }

    if (path === '/api/leaderboard/submit' && method === 'POST') {
      const body = JSON.parse(String(init?.body || '{}')) as {
        clientId: string;
        nickname: string;
        currentStreak: number;
        maxStreak: number;
        won: number;
        played: number;
        playedDays: number;
      };
      const nick = (body.nickname || '').trim();
      if (body.maxStreak < LEADERBOARD_MIN_STREAK || body.playedDays < LEADERBOARD_MIN_STREAK) {
        return jsonResp(
          { ok: false, error: `为防止广告刷榜，需连续完成至少 ${LEADERBOARD_MIN_STREAK} 天题目后才可上榜` },
          403,
        );
      }
      if (nick.length < 2 || nick.length > 16) {
        return jsonResp({ ok: false, error: '昵称长度需在 2 ~ 16 个字符之间' }, 400);
      }
      if (/(https?:\/\/|www\.|\.(com|cn|net|org|xyz|top|cc|me|tv|io|gg|vip)\b)/i.test(nick)) {
        return jsonResp({ ok: false, error: '昵称不能包含网址或域名' }, 400);
      }
      if (/\d{7,}/.test(nick)) {
        return jsonResp({ ok: false, error: '昵称不能包含 7 位及以上连续数字' }, 400);
      }
      const next: MockLbItem = {
        clientId: body.clientId,
        nickname: nick,
        currentStreak: body.currentStreak,
        maxStreak: body.maxStreak,
        won: body.won,
        played: body.played,
        playedDays: body.playedDays,
        updatedAt: new Date().toISOString(),
      };
      const idx = leaderboard.findIndex((e) => e.clientId === body.clientId);
      if (idx >= 0) leaderboard[idx] = next;
      else leaderboard.push(next);
      return jsonResp({ ok: true, ...formatLeaderboard(body.clientId) });
    }

    if (path === '/api/feedback' && method === 'POST') {
      return jsonResp({ ok: true, id: `fb_mock_${Date.now().toString(36)}` });
    }

    return realFetch(input, init);
  };
}

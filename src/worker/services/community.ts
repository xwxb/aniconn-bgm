import { z } from 'zod';
import { GameModeSchema, type GameMode } from '../../shared/schema';
import { getRecentDateList } from '../engine/prng';

export const LEADERBOARD_MIN_STREAK = 7;
const LEADERBOARD_KV_KEY = 'leaderboard:v1:global';
const FEEDBACK_KV_KEY = 'feedback:v1:inbox';
const TELEMETRY_TTL_SECONDS = 90 * 86400; // 90 天
const VOTE_DEDUP_TTL_SECONDS = 35 * 86400; // 35 天
const MAX_LEADERBOARD_ENTRIES = 100;
const MAX_FEEDBACK_ENTRIES = 200;

export const DifficultyVoteValueSchema = z.enum(['easy', 'just_right', 'hard']);
export type DifficultyVoteValue = z.infer<typeof DifficultyVoteValueSchema>;

export const TelemetryVoteRequestSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mode: GameModeSchema,
  vote: DifficultyVoteValueSchema,
  status: z.enum(['won', 'lost']),
  solvedCount: z.number().int().min(0).max(4),
  mistakesLeft: z.number().int().min(0).max(4),
  guessesCount: z.number().int().min(1).max(30),
  clientId: z.string().min(6).max(64),
});

export interface TelemetryBucket {
  date: string;
  mode: GameMode;
  votes: {
    easy: number;
    just_right: number;
    hard: number;
  };
  won: number;
  lost: number;
  total: number;
  mistakesSum: number;
  updatedAt: string;
}

export interface TelemetrySummary {
  date: string;
  mode: GameMode;
  total: number;
  won: number;
  lost: number;
  winRate: number;
  votes: {
    easy: number;
    just_right: number;
    hard: number;
  };
  votePct: {
    easy: number;
    just_right: number;
    hard: number;
  };
}

export const LeaderboardSubmitSchema = z.object({
  clientId: z.string().min(8).max(64),
  nickname: z.string().trim().min(2).max(16),
  currentStreak: z.number().int().min(0).max(3650),
  maxStreak: z.number().int().min(0).max(3650),
  won: z.number().int().min(0).max(20000),
  played: z.number().int().min(0).max(20000),
  playedDays: z.number().int().min(0).max(3650),
});

export interface StoredLeaderboardEntry {
  clientId: string;
  nickname: string;
  currentStreak: number;
  maxStreak: number;
  won: number;
  played: number;
  playedDays: number;
  updatedAt: string;
}

export interface PublicLeaderboardEntry {
  rank: number;
  nickname: string;
  currentStreak: number;
  maxStreak: number;
  won: number;
  played: number;
  winRate: number;
  playedDays: number;
  updatedAt: string;
  isMe?: boolean;
}

export const FeedbackSubmitSchema = z.object({
  clientId: z.string().min(6).max(64),
  category: z.enum(['puzzle', 'bug', 'idea', 'other']),
  message: z.string().trim().min(4).max(500),
  nickname: z.string().trim().max(32).optional().default(''),
  context: z
    .object({
      date: z.string().max(16).optional(),
      mode: z.string().max(24).optional(),
      version: z.string().max(16).optional(),
    })
    .optional(),
});

export interface StoredFeedbackItem {
  id: string;
  createdAt: string;
  category: 'puzzle' | 'bug' | 'idea' | 'other';
  message: string;
  nickname: string;
  context?: {
    date?: string;
    mode?: string;
    version?: string;
  };
}

function telemetryKvKey(mode: GameMode, date: string): string {
  return `telemetry:v1:${mode}:${date}`;
}

function voteDedupKvKey(mode: GameMode, date: string, clientId: string): string {
  return `tvote:v1:${mode}:${date}:${clientId}`;
}

export function formatTelemetrySummary(bucket: TelemetryBucket | null, mode: GameMode, date: string): TelemetrySummary {
  if (!bucket || bucket.total <= 0) {
    return {
      date,
      mode,
      total: 0,
      won: 0,
      lost: 0,
      winRate: 0,
      votes: { easy: 0, just_right: 0, hard: 0 },
      votePct: { easy: 0, just_right: 0, hard: 0 },
    };
  }
  const totalVotes = bucket.votes.easy + bucket.votes.just_right + bucket.votes.hard;
  const pct = (n: number) => (totalVotes > 0 ? Math.round((n / totalVotes) * 100) : 0);
  return {
    date: bucket.date,
    mode: bucket.mode,
    total: bucket.total,
    won: bucket.won,
    lost: bucket.lost,
    winRate: Math.round((bucket.won / bucket.total) * 100),
    votes: bucket.votes,
    votePct: {
      easy: pct(bucket.votes.easy),
      just_right: pct(bucket.votes.just_right),
      hard: pct(bucket.votes.hard),
    },
  };
}

export async function getTelemetrySummary(
  kv: KVNamespace | undefined,
  mode: GameMode,
  date: string,
): Promise<TelemetrySummary> {
  if (!kv) return formatTelemetrySummary(null, mode, date);
  try {
    const raw = (await kv.get(telemetryKvKey(mode, date), 'json')) as TelemetryBucket | null;
    return formatTelemetrySummary(raw, mode, date);
  } catch {
    return formatTelemetrySummary(null, mode, date);
  }
}

export async function recordTelemetryVote(
  kv: KVNamespace | undefined,
  payload: z.infer<typeof TelemetryVoteRequestSchema>,
): Promise<{ ok: boolean; hasKv: boolean; alreadyVoted: boolean; summary: TelemetrySummary }> {
  if (!kv) {
    return {
      ok: true,
      hasKv: false,
      alreadyVoted: false,
      summary: formatTelemetrySummary(null, payload.mode, payload.date),
    };
  }

  const dedupKey = voteDedupKvKey(payload.mode, payload.date, payload.clientId);
  const prevVote = (await kv.get(dedupKey)) as DifficultyVoteValue | null;
  const bucketKey = telemetryKvKey(payload.mode, payload.date);
  const existing = (await kv.get(bucketKey, 'json')) as TelemetryBucket | null;

  const bucket: TelemetryBucket = existing ?? {
    date: payload.date,
    mode: payload.mode,
    votes: { easy: 0, just_right: 0, hard: 0 },
    won: 0,
    lost: 0,
    total: 0,
    mistakesSum: 0,
    updatedAt: new Date().toISOString(),
  };

  if (prevVote) {
    // 若用户改选了难度，仅替换投票计数，不重复累加 total/won/lost
    if (prevVote !== payload.vote) {
      bucket.votes[prevVote] = Math.max(0, bucket.votes[prevVote] - 1);
      bucket.votes[payload.vote] += 1;
      bucket.updatedAt = new Date().toISOString();
      await Promise.all([
        kv.put(bucketKey, JSON.stringify(bucket), { expirationTtl: TELEMETRY_TTL_SECONDS }),
        kv.put(dedupKey, payload.vote, { expirationTtl: VOTE_DEDUP_TTL_SECONDS }),
      ]);
    }
    return {
      ok: true,
      hasKv: true,
      alreadyVoted: true,
      summary: formatTelemetrySummary(bucket, payload.mode, payload.date),
    };
  }

  bucket.votes[payload.vote] += 1;
  bucket.total += 1;
  if (payload.status === 'won') {
    bucket.won += 1;
  } else {
    bucket.lost += 1;
  }
  bucket.mistakesSum += 4 - payload.mistakesLeft;
  bucket.updatedAt = new Date().toISOString();

  await Promise.all([
    kv.put(bucketKey, JSON.stringify(bucket), { expirationTtl: TELEMETRY_TTL_SECONDS }),
    kv.put(dedupKey, payload.vote, { expirationTtl: VOTE_DEDUP_TTL_SECONDS }),
  ]);

  return {
    ok: true,
    hasKv: true,
    alreadyVoted: false,
    summary: formatTelemetrySummary(bucket, payload.mode, payload.date),
  };
}

export async function getTelemetryOverview(
  kv: KVNamespace | undefined,
  today: string,
  days = 14,
): Promise<{
  hasKv: boolean;
  days: number;
  byMode: Record<'character' | 'anime', { total: number; winRate: number; votes: { easy: number; just_right: number; hard: number }; daily: TelemetrySummary[] }>;
}> {
  const dates = getRecentDateList(today, Math.min(Math.max(days, 1), 30));
  const modes: Array<'character' | 'anime'> = ['character', 'anime'];

  const buildModeReport = async (mode: 'character' | 'anime') => {
    const list = await Promise.all(dates.map((d) => getTelemetrySummary(kv, mode, d)));
    let total = 0;
    let won = 0;
    const votes = { easy: 0, just_right: 0, hard: 0 };
    for (const s of list) {
      total += s.total;
      won += s.won;
      votes.easy += s.votes.easy;
      votes.just_right += s.votes.just_right;
      votes.hard += s.votes.hard;
    }
    return {
      total,
      winRate: total > 0 ? Math.round((won / total) * 100) : 0,
      votes,
      daily: list.filter((s) => s.total > 0),
    };
  };

  const [character, anime] = await Promise.all(modes.map((m) => buildModeReport(m)));
  return {
    hasKv: Boolean(kv),
    days: dates.length,
    byMode: { character, anime },
  };
}

/**
 * 昵称防广告/防刷校验：禁止网址、域名、7 位以上连续数字（QQ/手机号）及换行控制字符
 */
export function validateNickname(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (cleaned.length < 2 || cleaned.length > 16) {
    return { ok: false, error: '昵称长度需在 2 ~ 16 个字符之间' };
  }
  if (/(https?:\/\/|www\.|\.(com|cn|net|org|xyz|top|cc|me|tv|io|gg|vip)\b)/i.test(cleaned)) {
    return { ok: false, error: '昵称不能包含网址或域名' };
  }
  if (/\d{7,}/.test(cleaned)) {
    return { ok: false, error: '昵称不能包含 7 位及以上连续数字' };
  }
  return { ok: true, value: cleaned };
}

function sortLeaderboardEntries(list: StoredLeaderboardEntry[]): StoredLeaderboardEntry[] {
  return [...list].sort((a, b) => {
    if (b.maxStreak !== a.maxStreak) return b.maxStreak - a.maxStreak;
    if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
    if (b.won !== a.won) return b.won - a.won;
    const rateA = a.played > 0 ? a.won / a.played : 0;
    const rateB = b.played > 0 ? b.won / b.played : 0;
    if (rateB !== rateA) return rateB - rateA;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

function toPublicLeaderboard(
  list: StoredLeaderboardEntry[],
  clientId?: string,
): { entries: PublicLeaderboardEntry[]; myRank: number | null } {
  const sorted = sortLeaderboardEntries(list);
  let myRank: number | null = null;
  const publicList: PublicLeaderboardEntry[] = [];
  sorted.forEach((item, idx) => {
    const rank = idx + 1;
    const isMe = Boolean(clientId && item.clientId === clientId);
    if (isMe) myRank = rank;
    if (idx < 50) {
      publicList.push({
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
      });
    }
  });
  return { entries: publicList, myRank };
}

export async function getLeaderboard(
  kv: KVNamespace | undefined,
  clientId?: string,
): Promise<{
  ok: boolean;
  hasKv: boolean;
  minStreak: number;
  entries: PublicLeaderboardEntry[];
  totalEntries: number;
  myRank: number | null;
}> {
  if (!kv) {
    return {
      ok: true,
      hasKv: false,
      minStreak: LEADERBOARD_MIN_STREAK,
      entries: [],
      totalEntries: 0,
      myRank: null,
    };
  }
  try {
    const raw = (await kv.get(LEADERBOARD_KV_KEY, 'json')) as StoredLeaderboardEntry[] | null;
    const list = Array.isArray(raw) ? raw : [];
    const { entries, myRank } = toPublicLeaderboard(list, clientId);
    return {
      ok: true,
      hasKv: true,
      minStreak: LEADERBOARD_MIN_STREAK,
      entries,
      totalEntries: list.length,
      myRank,
    };
  } catch {
    return {
      ok: true,
      hasKv: true,
      minStreak: LEADERBOARD_MIN_STREAK,
      entries: [],
      totalEntries: 0,
      myRank: null,
    };
  }
}

export async function submitLeaderboardEntry(
  kv: KVNamespace | undefined,
  payload: z.infer<typeof LeaderboardSubmitSchema>,
): Promise<
  | {
      ok: true;
      entries: PublicLeaderboardEntry[];
      totalEntries: number;
      myRank: number | null;
    }
  | { ok: false; status: 400 | 403 | 429 | 503; error: string }
> {
  if (!kv) {
    return { ok: false, status: 503, error: '当前服务端未绑定 KV 存储，暂不支持排行榜提交' };
  }

  if (payload.maxStreak < LEADERBOARD_MIN_STREAK || payload.playedDays < LEADERBOARD_MIN_STREAK) {
    return {
      ok: false,
      status: 403,
      error: `为防止广告刷榜，需连续完成至少 ${LEADERBOARD_MIN_STREAK} 天题目后才可上榜`,
    };
  }

  if (payload.won > payload.played || payload.currentStreak > payload.maxStreak) {
    return { ok: false, status: 400, error: '提交的统计数据不合法' };
  }

  const nickCheck = validateNickname(payload.nickname);
  if (!nickCheck.ok) {
    return { ok: false, status: 400, error: nickCheck.error };
  }

  // 轻量频控：同一玩家 15 秒内最多更新一次
  const rlKey = `lb:rl:${payload.clientId}`;
  if (await kv.get(rlKey)) {
    return { ok: false, status: 429, error: '更新太频繁啦，请 15 秒后再试' };
  }

  const raw = (await kv.get(LEADERBOARD_KV_KEY, 'json')) as StoredLeaderboardEntry[] | null;
  const list = Array.isArray(raw) ? [...raw] : [];
  const nextEntry: StoredLeaderboardEntry = {
    clientId: payload.clientId,
    nickname: nickCheck.value,
    currentStreak: payload.currentStreak,
    maxStreak: payload.maxStreak,
    won: payload.won,
    played: payload.played,
    playedDays: payload.playedDays,
    updatedAt: new Date().toISOString(),
  };

  const existingIdx = list.findIndex((e) => e.clientId === payload.clientId);
  if (existingIdx >= 0) {
    list[existingIdx] = nextEntry;
  } else {
    list.push(nextEntry);
  }

  const trimmed = sortLeaderboardEntries(list).slice(0, MAX_LEADERBOARD_ENTRIES);
  await Promise.all([
    kv.put(LEADERBOARD_KV_KEY, JSON.stringify(trimmed)),
    kv.put(rlKey, '1', { expirationTtl: 15 }),
  ]);

  const { entries, myRank } = toPublicLeaderboard(trimmed, payload.clientId);
  return {
    ok: true,
    entries,
    totalEntries: trimmed.length,
    myRank,
  };
}

export async function submitFeedback(
  kv: KVNamespace | undefined,
  payload: z.infer<typeof FeedbackSubmitSchema>,
): Promise<{ ok: true; id: string } | { ok: false; status: 429 | 503; error: string }> {
  if (!kv) {
    return { ok: false, status: 503, error: '当前服务端未绑定 KV 存储，暂无法提交反馈' };
  }

  // 频控：同一设备 60 秒内最多提交一条反馈
  const rlKey = `fb:rl:${payload.clientId}`;
  if (await kv.get(rlKey)) {
    return { ok: false, status: 429, error: '提交太快啦，请 1 分钟后再试' };
  }

  const raw = (await kv.get(FEEDBACK_KV_KEY, 'json')) as StoredFeedbackItem[] | null;
  const list = Array.isArray(raw) ? [...raw] : [];
  const id = `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const item: StoredFeedbackItem = {
    id,
    createdAt: new Date().toISOString(),
    category: payload.category,
    message: payload.message,
    nickname: payload.nickname,
    context: payload.context,
  };

  list.unshift(item);
  const trimmed = list.slice(0, MAX_FEEDBACK_ENTRIES);

  await Promise.all([
    kv.put(FEEDBACK_KV_KEY, JSON.stringify(trimmed)),
    kv.put(rlKey, '1', { expirationTtl: 60 }),
  ]);

  return { ok: true, id };
}

export async function readFeedbackInbox(kv: KVNamespace | undefined): Promise<StoredFeedbackItem[]> {
  if (!kv) return [];
  try {
    const raw = (await kv.get(FEEDBACK_KV_KEY, 'json')) as StoredFeedbackItem[] | null;
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

import type { GameMode } from '../../shared/schema';

export const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(
  /\/+$/,
  '',
);

export const LEADERBOARD_MIN_STREAK = 7;

export type DifficultyVoteValue = 'easy' | 'just_right' | 'hard';
export type FeedbackCategory = 'puzzle' | 'bug' | 'idea' | 'other';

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

export interface LeaderboardResponse {
  ok: boolean;
  hasKv: boolean;
  minStreak: number;
  entries: PublicLeaderboardEntry[];
  totalEntries: number;
  myRank: number | null;
}

const CLIENT_ID_STORAGE_KEY = 'bgm_conn_client_id_v1';
const NICKNAME_STORAGE_KEY = 'bgm_conn_nickname_v1';
const DIFF_VOTES_STORAGE_KEY = 'bgm_conn_diff_votes_v1';

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `bgm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `bgm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function readSavedNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveNickname(nickname: string): void {
  try {
    localStorage.setItem(NICKNAME_STORAGE_KEY, nickname.trim());
  } catch {
    // ignore storage errors
  }
}

function voteMapKey(mode: GameMode, date: string): string {
  return `${mode}:${date}`;
}

export function readDifficultyVote(mode: GameMode, date: string): DifficultyVoteValue | null {
  try {
    const raw = localStorage.getItem(DIFF_VOTES_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, DifficultyVoteValue>;
    const v = map[voteMapKey(mode, date)];
    return v === 'easy' || v === 'just_right' || v === 'hard' ? v : null;
  } catch {
    return null;
  }
}

export function saveDifficultyVote(mode: GameMode, date: string, vote: DifficultyVoteValue): void {
  try {
    const raw = localStorage.getItem(DIFF_VOTES_STORAGE_KEY);
    const map: Record<string, DifficultyVoteValue> = raw ? JSON.parse(raw) : {};
    map[voteMapKey(mode, date)] = vote;
    // 只保留最近 60 条记录，避免 localStorage 膨胀
    const keys = Object.keys(map);
    if (keys.length > 60) {
      for (const k of keys.slice(0, keys.length - 60)) {
        delete map[k];
      }
    }
    localStorage.setItem(DIFF_VOTES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export async function fetchDifficultySummary(
  mode: GameMode,
  date: string,
): Promise<{ hasKv: boolean; summary: TelemetrySummary } | null> {
  try {
    const qs = new URLSearchParams({ mode, date });
    const resp = await fetch(`${API_BASE}/api/telemetry/summary?${qs.toString()}`);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      ok: boolean;
      hasKv: boolean;
      summary: TelemetrySummary;
    };
    if (!data?.summary) return null;
    return { hasKv: Boolean(data.hasKv), summary: data.summary };
  } catch {
    return null;
  }
}

export async function submitDifficultyVote(payload: {
  date: string;
  mode: GameMode;
  vote: DifficultyVoteValue;
  status: 'won' | 'lost';
  solvedCount: number;
  mistakesLeft: number;
  guessesCount: number;
}): Promise<{ ok: boolean; hasKv: boolean; summary: TelemetrySummary } | null> {
  try {
    const resp = await fetch(`${API_BASE}/api/telemetry/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        guessesCount: Math.max(1, Math.min(30, payload.guessesCount)),
        clientId: getOrCreateClientId(),
      }),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as { ok: boolean; hasKv: boolean; summary: TelemetrySummary };
  } catch {
    return null;
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardResponse | null> {
  try {
    const qs = new URLSearchParams({ clientId: getOrCreateClientId() });
    const resp = await fetch(`${API_BASE}/api/leaderboard?${qs.toString()}`);
    if (!resp.ok) return null;
    return (await resp.json()) as LeaderboardResponse;
  } catch {
    return null;
  }
}

export async function submitLeaderboard(payload: {
  nickname: string;
  currentStreak: number;
  maxStreak: number;
  won: number;
  played: number;
  playedDays: number;
}): Promise<
  | {
      ok: true;
      entries: PublicLeaderboardEntry[];
      totalEntries: number;
      myRank: number | null;
    }
  | { ok: false; error: string }
> {
  try {
    const resp = await fetch(`${API_BASE}/api/leaderboard/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        clientId: getOrCreateClientId(),
      }),
    });
    const ct = resp.headers.get('content-type') ?? '';
    if (!ct.toLowerCase().includes('application/json')) {
      return { ok: false, error: '服务端数据返回异常，请稍后再试' };
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      error?: string;
      entries?: PublicLeaderboardEntry[];
      totalEntries?: number;
      myRank?: number | null;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || '提交失败，请稍后再试' };
    }
    return {
      ok: true,
      entries: data.entries ?? [],
      totalEntries: data.totalEntries ?? 0,
      myRank: data.myRank ?? null,
    };
  } catch {
    return { ok: false, error: '网络异常，请稍后再试' };
  }
}

export async function submitFeedback(payload: {
  category: FeedbackCategory;
  message: string;
  nickname?: string;
  context?: {
    date?: string;
    mode?: string;
    version?: string;
  };
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const resp = await fetch(`${API_BASE}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        nickname: payload.nickname?.trim() ?? '',
        clientId: getOrCreateClientId(),
      }),
    });
    const ct = resp.headers.get('content-type') ?? '';
    if (!ct.toLowerCase().includes('application/json')) {
      return { ok: false, error: '服务端数据返回异常，请稍后再试' };
    }
    const data = (await resp.json()) as { ok?: boolean; id?: string; error?: string };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || '提交失败，请稍后再试' };
    }
    return { ok: true, id: data.id ?? '' };
  } catch {
    return { ok: false, error: '网络异常，请稍后再试' };
  }
}

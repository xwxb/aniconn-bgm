import {
  CheckCircle2,
  Crown,
  Flame,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { GameMode, PuzzleResponse } from '../../shared/schema';
import type { GameStatus, PlayerStats } from '../hooks/useGameState';
import { APP_VERSION } from '../utils/changelog';
import {
  LEADERBOARD_MIN_STREAK,
  fetchDifficultySummary,
  fetchLeaderboard,
  readDifficultyVote,
  readSavedNickname,
  saveDifficultyVote,
  saveNickname,
  submitDifficultyVote,
  submitFeedback,
  submitLeaderboard,
  type DifficultyVoteValue,
  type FeedbackCategory,
  type PublicLeaderboardEntry,
  type TelemetrySummary,
} from '../utils/communityApi';
import { getModeText, type Lang } from '../utils/i18n';

function CommunityModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-[#FAF8F5] dark:bg-zinc-900 zine-box p-5 animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b-2 border-zinc-950 dark:border-zinc-700">
          <h2 className="text-lg font-black tracking-tight">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white dark:bg-zinc-800 zine-btn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * 1. 结算页可选难度投票卡片（完全自愿点击才上报，无静默追踪）
 */
export function DifficultyVoteCard({
  lang,
  puzzle,
  status,
  solvedCount,
  mistakesLeft,
  guessesCount,
}: {
  lang: Lang;
  puzzle: PuzzleResponse;
  status: GameStatus;
  solvedCount: number;
  mistakesLeft: number;
  guessesCount: number;
}) {
  const [selectedVote, setSelectedVote] = useState<DifficultyVoteValue | null>(() =>
    readDifficultyVote(puzzle.mode, puzzle.date),
  );
  const [summary, setSummary] = useState<TelemetrySummary | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hasKv, setHasKv] = useState(true);

  useEffect(() => {
    const saved = readDifficultyVote(puzzle.mode, puzzle.date);
    setSelectedVote(saved);
    setSummary(null);
    if (saved) {
      void fetchDifficultySummary(puzzle.mode, puzzle.date).then((res) => {
        if (res) {
          setHasKv(res.hasKv);
          if (res.summary.total > 0) setSummary(res.summary);
        }
      });
    }
  }, [puzzle.mode, puzzle.date]);

  if (puzzle.playType === 'endless' || (status !== 'won' && status !== 'lost')) {
    return null;
  }

  const handleVote = async (vote: DifficultyVoteValue) => {
    if (submitting) return;
    setSubmitting(true);
    setSelectedVote(vote);
    saveDifficultyVote(puzzle.mode, puzzle.date, vote);
    const res = await submitDifficultyVote({
      date: puzzle.date,
      mode: puzzle.mode,
      vote,
      status,
      solvedCount,
      mistakesLeft,
      guessesCount: Math.max(1, guessesCount),
    });
    if (res) {
      setHasKv(res.hasKv);
      if (res.summary) setSummary(res.summary);
    }
    setSubmitting(false);
  };

  const options: Array<{
    value: DifficultyVoteValue;
    labelZh: string;
    labelEn: string;
    activeClass: string;
    icon: ReactNode;
  }> = [
    {
      value: 'easy',
      labelZh: '偏简单',
      labelEn: 'Too Easy',
      activeClass: 'bg-[#A3E635] text-zinc-950',
      icon: <ThumbsUp className="w-3.5 h-3.5" />,
    },
    {
      value: 'just_right',
      labelZh: '刚刚好',
      labelEn: 'Just Right',
      activeClass: 'bg-[#FFD600] text-zinc-950',
      icon: <Zap className="w-3.5 h-3.5" />,
    },
    {
      value: 'hard',
      labelZh: '偏难',
      labelEn: 'Too Hard',
      activeClass: 'bg-[#FF5C8D] text-zinc-950',
      icon: <ThumbsDown className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="mt-3 p-3 rounded-xl bg-white dark:bg-zinc-800/90 border-2 border-zinc-950 dark:border-zinc-700">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-black text-zinc-900 dark:text-zinc-100">
          {lang === 'en' ? 'How did this puzzle feel?' : '觉得今天这盘难度如何？'}
        </span>
        <span className="text-[10px] font-bold text-zinc-400">
          {lang === 'en' ? 'Optional · anonymous' : '自愿投票 · 匿名统计'}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {options.map((opt) => {
          const isActive = selectedVote === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={submitting}
              onClick={() => void handleVote(opt.value)}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-black transition-all zine-btn ${
                isActive
                  ? opt.activeClass
                  : 'bg-[#FAF8F5] dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700'
              }`}
            >
              {opt.icon}
              <span>{lang === 'en' ? opt.labelEn : opt.labelZh}</span>
            </button>
          );
        })}
      </div>

      {selectedVote && summary && summary.total > 0 && (
        <div className="mt-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-700 space-y-1.5">
          <div className="w-full h-2 rounded-full overflow-hidden flex border border-zinc-950/60 bg-zinc-200 dark:bg-zinc-700">
            {summary.votePct.easy > 0 && (
              <div
                className="h-full bg-[#A3E635] transition-all duration-300"
                style={{ width: `${summary.votePct.easy}%` }}
              />
            )}
            {summary.votePct.just_right > 0 && (
              <div
                className="h-full bg-[#FFD600] transition-all duration-300"
                style={{ width: `${summary.votePct.just_right}%` }}
              />
            )}
            {summary.votePct.hard > 0 && (
              <div
                className="h-full bg-[#FF5C8D] transition-all duration-300"
                style={{ width: `${summary.votePct.hard}%` }}
              />
            )}
          </div>

          <div className="flex items-center justify-between text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
            <span>
              {lang === 'en'
                ? `Easy ${summary.votePct.easy}% · OK ${summary.votePct.just_right}% · Hard ${summary.votePct.hard}%`
                : `简单 ${summary.votePct.easy}% · 刚好 ${summary.votePct.just_right}% · 偏难 ${summary.votePct.hard}%`}
            </span>
            <span className="font-mono">
              {lang === 'en'
                ? `${summary.total} votes · ${summary.winRate}% win`
                : `${summary.total} 人 · 通关率 ${summary.winRate}%`}
            </span>
          </div>
        </div>
      )}

      {selectedVote && !hasKv && (
        <p className="mt-2 text-[10px] font-bold text-zinc-400 text-center">
          {lang === 'en'
            ? 'Vote saved locally (server KV not bound).'
            : '已记录你的手感反馈（当前环境未绑定云端 KV）。'}
        </p>
      )}
    </div>
  );
}

/**
 * 2. 轻量免登录排行榜弹窗（7 天连胜防刷门槛）
 */
export function LeaderboardModal({
  lang,
  stats,
  onClose,
}: {
  lang: Lang;
  stats: PlayerStats;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [hasKv, setHasKv] = useState(true);
  const [minStreak, setMinStreak] = useState(LEADERBOARD_MIN_STREAK);
  const [entries, setEntries] = useState<PublicLeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [nickname, setNickname] = useState(() => readSavedNickname());
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    void fetchLeaderboard().then((res) => {
      if (!active) return;
      if (res) {
        setHasKv(res.hasKv);
        setMinStreak(res.minStreak || LEADERBOARD_MIN_STREAK);
        setEntries(res.entries ?? []);
        setMyRank(res.myRank ?? null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const playedDaysCount = stats.playedDays.length;
  const eligible = stats.maxStreak >= minStreak && playedDaysCount >= minStreak;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eligible || submitting) return;
    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 16) {
      setStatusMsg({
        tone: 'err',
        text: lang === 'en' ? 'Nickname must be 2–16 characters.' : '昵称长度需在 2 ~ 16 个字符之间',
      });
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);
    const res = await submitLeaderboard({
      nickname: trimmed,
      currentStreak: stats.currentStreak,
      maxStreak: stats.maxStreak,
      won: stats.won,
      played: stats.played,
      playedDays: playedDaysCount,
    });
    setSubmitting(false);

    if (!res.ok) {
      setStatusMsg({ tone: 'err', text: res.error });
      return;
    }

    saveNickname(trimmed);
    setEntries(res.entries);
    setMyRank(res.myRank);
    setStatusMsg({
      tone: 'ok',
      text: res.myRank
        ? lang === 'en'
          ? `Score synced! You're ranked #${res.myRank}.`
          : `战绩已同步！当前排名第 #${res.myRank} 名`
        : lang === 'en'
          ? 'Score synced!'
          : '战绩已同步！',
    });
  };

  return (
    <CommunityModalShell
      title={lang === 'en' ? 'Streak Leaderboard' : '连胜排行榜'}
      onClose={onClose}
    >
      <div className="space-y-3">
        {/* 榜单列表 */}
        <div className="rounded-xl bg-white dark:bg-zinc-800/80 border-2 border-zinc-950 dark:border-zinc-700 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 bg-[#FFD600] text-zinc-950 border-b-2 border-zinc-950 text-[11px] font-black">
            <span className="inline-flex items-center gap-1">
              <Crown className="w-3.5 h-3.5" />
              {lang === 'en' ? 'Top 50 · By Max Streak' : 'Top 50 · 按最长连胜排序'}
            </span>
            {myRank && (
              <span className="px-1.5 py-0.5 rounded bg-zinc-950 text-[#FFD600] font-mono text-[10px]">
                {lang === 'en' ? `Me #${myRank}` : `我 #${myRank}`}
              </span>
            )}
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs font-bold text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#FF5C8D]" />
              <span>{lang === 'en' ? 'Loading leaderboard...' : '正在加载榜单...'}</span>
            </div>
          ) : !hasKv ? (
            <p className="py-8 px-4 text-center text-xs font-bold text-zinc-500">
              {lang === 'en'
                ? 'Leaderboard requires Cloudflare KV binding on the Worker.'
                : '当前服务端尚未绑定 KV 存储，暂无法读取排行榜。'}
            </p>
          ) : entries.length === 0 ? (
            <p className="py-8 px-4 text-center text-xs font-bold text-zinc-500">
              {lang === 'en'
                ? `No entries yet. Reach a ${minStreak}-day streak to be the first!`
                : `还没有人上榜，连续打卡 ${minStreak} 天成为首位上榜玩家吧！`}
            </p>
          ) : (
            <div className="max-h-60 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-700">
              {entries.map((row) => {
                const rankBg =
                  row.rank === 1
                    ? 'bg-[#FFD600] text-zinc-950'
                    : row.rank === 2
                      ? 'bg-zinc-200 text-zinc-950'
                      : row.rank === 3
                        ? 'bg-amber-300 text-zinc-950'
                        : 'bg-zinc-100 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200';
                return (
                  <div
                    key={`${row.rank}-${row.nickname}`}
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                      row.isMe ? 'bg-pink-50/90 dark:bg-pink-950/30' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 shrink-0 rounded-md border border-zinc-950 font-mono text-[11px] font-black flex items-center justify-center ${rankBg}`}
                      >
                        {row.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-black truncate">{row.nickname}</span>
                          {row.isMe && (
                            <span className="px-1 py-0.2 rounded bg-[#FF5C8D] text-zinc-950 text-[9px] font-black">
                              {lang === 'en' ? 'YOU' : '我'}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 font-mono">
                          {lang === 'en'
                            ? `${row.won}W / ${row.played}P (${row.winRate}%)`
                            : `${row.won} 胜 / ${row.played} 局 · 胜率 ${row.winRate}%`}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono">
                      <div className="inline-flex items-center gap-1 font-black text-zinc-950 dark:text-zinc-100">
                        <Flame className="w-3.5 h-3.5 text-[#FF5C8D]" />
                        <span>{row.maxStreak}</span>
                      </div>
                      <p className="text-[10px] font-bold text-zinc-400">
                        {lang === 'en' ? `now ${row.currentStreak}` : `当前 ${row.currentStreak}`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 底部上榜表单 / 7 天门槛进度 */}
        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-800/90 border-2 border-zinc-950 dark:border-zinc-700 space-y-2.5">
          {eligible ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-black">
                <span>{lang === 'en' ? 'Submit / Update My Score' : '提交 / 更新我的战绩'}</span>
                <span className="font-mono text-[11px] text-[#FF5C8D]">
                  {lang === 'en'
                    ? `Max ${stats.maxStreak} · ${stats.won}W`
                    : `最长 ${stats.maxStreak} 连胜 · ${stats.won} 胜`}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={16}
                  placeholder={lang === 'en' ? 'Nickname (2–16 chars)' : '输入昵称（2~16字，免登录）'}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-zinc-950 dark:border-zinc-600 bg-[#FAF8F5] dark:bg-zinc-900 text-xs font-bold focus:outline-none focus:border-[#FF5C8D]"
                />
                <button
                  type="submit"
                  disabled={submitting || !hasKv}
                  className="shrink-0 px-3.5 py-2 rounded-xl text-xs bg-[#A3E635] text-zinc-950 zine-btn disabled:opacity-50"
                >
                  {submitting
                    ? '...'
                    : myRank
                      ? lang === 'en'
                        ? 'Update'
                        : '更新'
                      : lang === 'en'
                        ? 'Join'
                        : '上榜'}
                </button>
              </div>
              {statusMsg && (
                <p
                  className={`text-[11px] font-black ${
                    statusMsg.tone === 'ok'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[#FF5C8D]'
                  }`}
                >
                  {statusMsg.text}
                </p>
              )}
            </form>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-zinc-800 dark:text-zinc-100">
                <Lock className="w-3.5 h-3.5 text-[#FF5C8D] shrink-0" />
                <span>
                  {lang === 'en'
                    ? `Unlock at ${minStreak}-day streak (anti-spam)`
                    : `连续打卡 ${minStreak} 天解锁上榜（免登录防刷门槛）`}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{lang === 'en' ? 'Max Streak' : '最长连胜'}</span>
                    <span className="font-mono">
                      {Math.min(stats.maxStreak, minStreak)}/{minStreak}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-700 border border-zinc-950 overflow-hidden">
                    <div
                      className="h-full bg-[#FF5C8D]"
                      style={{ width: `${Math.min(100, Math.round((stats.maxStreak / minStreak) * 100))}%` }}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">{lang === 'en' ? 'Days Played' : '游玩天数'}</span>
                    <span className="font-mono">
                      {Math.min(playedDaysCount, minStreak)}/{minStreak}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-700 border border-zinc-950 overflow-hidden">
                    <div
                      className="h-full bg-[#FFD600]"
                      style={{ width: `${Math.min(100, Math.round((playedDaysCount / minStreak) * 100))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </CommunityModalShell>
  );
}

/**
 * 3. 网页版反馈渠道弹窗
 */
export function FeedbackModal({
  lang,
  date,
  mode,
  onClose,
}: {
  lang: Lang;
  date: string;
  mode: GameMode;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<FeedbackCategory>('puzzle');
  const [message, setMessage] = useState('');
  const [nickname, setNickname] = useState(() => readSavedNickname());
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const modeTitle = getModeText(mode, lang).title;

  const categories: Array<{ value: FeedbackCategory; zh: string; en: string }> = [
    { value: 'puzzle', zh: '题目纠错 / 歧义', en: 'Puzzle Issue' },
    { value: 'bug', zh: 'Bug 反馈', en: 'Bug Report' },
    { value: 'idea', zh: '功能建议', en: 'Feature Idea' },
    { value: 'other', zh: '其他留言', en: 'Other' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 4) {
      setErrorMsg(lang === 'en' ? 'Please write at least 4 characters.' : '请至少输入 4 个字再提交');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const res = await submitFeedback({
      category,
      message: trimmed,
      nickname: nickname.trim(),
      context: {
        date,
        mode,
        version: APP_VERSION,
      },
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    if (nickname.trim()) saveNickname(nickname.trim());
    setSubmitted(true);
  };

  return (
    <CommunityModalShell
      title={lang === 'en' ? 'Send Feedback' : '反馈与建议'}
      onClose={onClose}
    >
      {submitted ? (
        <div className="py-6 text-center space-y-3">
          <CheckCircle2 className="w-11 h-11 text-emerald-500 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-base font-black">
              {lang === 'en' ? 'Feedback received!' : '收到啦，感谢反馈！'}
            </h3>
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {lang === 'en'
                ? 'Thanks for helping improve Bangumi 16. Adopted suggestions will be credited in future changelogs.'
                : '我们会定期查看所有反馈；被采纳的优化和纠错也会在后续更新日志里署名致谢。'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-zinc-950 dark:bg-[#FFD600] text-white dark:text-zinc-950 text-xs font-black zine-btn"
          >
            {lang === 'en' ? 'Back to game' : '回到游戏'}
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-xs font-black text-zinc-700 dark:text-zinc-200">
              {lang === 'en' ? 'Category' : '反馈类型'}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {categories.map((cat) => {
                const active = category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={`py-2 px-2.5 rounded-xl text-xs font-black transition-all zine-btn ${
                      active
                        ? 'bg-[#FFD600] text-zinc-950'
                        : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    {lang === 'en' ? cat.en : cat.zh}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-black">
              <label htmlFor="bgm-feedback-msg">
                {lang === 'en' ? 'Details' : '具体说明'}
              </label>
              <span className="font-mono text-[10px] text-zinc-400">{message.length}/500</span>
            </div>
            <textarea
              id="bgm-feedback-msg"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={500}
              rows={4}
              placeholder={
                lang === 'en'
                  ? 'e.g. Two groups had overlapping anime, or a feature you would love to see...'
                  : '例如：今天某两组答案有歧义、某个标签不合适，或者想要的新功能...'
              }
              className="w-full rounded-xl border-2 border-zinc-950 dark:border-zinc-600 bg-white dark:bg-zinc-800 p-2.5 text-xs font-medium focus:outline-none focus:border-[#FF5C8D]"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="bgm-feedback-nick" className="block text-xs font-black">
              {lang === 'en' ? 'Nickname (optional)' : '昵称（选填）'}
            </label>
            <input
              id="bgm-feedback-nick"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={32}
              placeholder={
                lang === 'en'
                  ? 'For changelog credits (no ID/link needed)'
                  : '采纳后会按昵称写进更新日志致谢'
              }
              className="w-full px-3 py-2 rounded-xl border-2 border-zinc-950 dark:border-zinc-600 bg-white dark:bg-zinc-800 text-xs font-bold focus:outline-none focus:border-[#FF5C8D]"
            />
          </div>

          <div className="flex items-center gap-1.5 text-[10px] font-bold text-zinc-500 bg-zinc-100 dark:bg-zinc-800/80 px-2.5 py-1.5 rounded-lg">
            <MessageSquarePlus className="w-3.5 h-3.5 shrink-0 text-[#FF5C8D]" />
            <span>
              {lang === 'en'
                ? `Auto-attached: ${date} · ${modeTitle} · v${APP_VERSION}`
                : `提交时会自动附带：${date} · ${modeTitle} · v${APP_VERSION}`}
            </span>
          </div>

          {errorMsg && <p className="text-xs font-black text-[#FF5C8D]">{errorMsg}</p>}

          <button
            type="submit"
            disabled={submitting || message.trim().length < 4}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs bg-[#FF5C8D] text-zinc-950 zine-btn disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {lang === 'en' ? 'Submit Feedback' : '提交反馈'}
          </button>
        </form>
      )}
    </CommunityModalShell>
  );
}

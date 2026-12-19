import { APP_VERSION, CHANGELOG_RELEASES } from '../utils/changelog';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  Globe,
  HelpCircle,
  MessageSquarePlus,
  Sparkles,
  Infinity as InfinityIcon,
  RotateCcw,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  DIFFICULTY_THEMES,
  MAX_MISTAKES,
  type DifficultyLevel,
  type GameMode,
  type PuzzleResponse,
  type TileItem,
} from '../../shared/schema';
import type { GameStatus, PlayerStats, PuzzleHistoryRecord } from '../hooks/useGameState';
import { ACHIEVEMENT_CATALOG, getAchievementCopy } from '../utils/achievements';
import { formatIssueLabel, getVerdictCopy } from '../utils/flavor-copy';
import {
  getDifficultyLabel,
  getModeText,
  getTileDisplayName,
  getTileSecondaryName,
  getTileSubText,
  getUI,
  type Lang,
} from '../utils/i18n';
import { DifficultyVoteCard } from './CommunityModals';
import { SharePoster } from './SharePoster';

function ModalShell({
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
 * 1. 大图预览弹窗
 */
export function PreviewModal({
  lang,
  tile,
  mode,
  showCharName = true,
  allowBgmLink,
  onBgmClick,
  onClose,
}: {
  lang: Lang;
  tile: TileItem;
  mode: GameMode;
  showCharName?: boolean;
  allowBgmLink: boolean;
  onBgmClick?: () => void;
  onClose: () => void;
}) {
  const ui = getUI(lang);
  const displayName = getTileDisplayName(tile, lang);
  const secondaryName = getTileSecondaryName(tile, lang);
  const displaySub = getTileSubText(tile, lang);

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/75 backdrop-blur-[2px] flex items-center justify-center p-4 animate-pop-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl bg-[#FAF8F5] dark:bg-zinc-900 zine-box overflow-hidden p-3"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-zinc-950/75 text-white hover:bg-[#FF5C8D] hover:text-zinc-950 flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center">
          {tile.imageUrl ? (
            <img
              src={tile.imageUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-full max-h-[66vh] object-contain rounded-xl bg-zinc-950/5"
            />
          ) : (
            <div className="w-full h-48 rounded-xl bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center font-black text-3xl">
              {displayName.slice(0, 1)}
            </div>
          )}

          <div className="w-full mt-2.5 text-center px-1">
            {mode !== 'character' || allowBgmLink || showCharName ? (
              <>
                <h3 className="text-base sm:text-lg font-black leading-snug">{displayName}</h3>
                {secondaryName && (
                  <p className="text-xs font-bold text-zinc-500 mt-0.5">{secondaryName}</p>
                )}
              </>
            ) : (
              <p className="text-xs font-bold text-zinc-400">
                {lang === 'en' ? 'Character name hidden' : '已隐藏角色名'}
              </p>
            )}
            {mode === 'character' && displaySub && allowBgmLink && (
              <p className="text-xs font-black text-[#FF5C8D] mt-1">{ui.sourcePrefix(displaySub)}</p>
            )}
          </div>

          {allowBgmLink && (
            <a
              href={tile.bgmUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onBgmClick}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs bg-[#FF5C8D] text-zinc-950 zine-btn"
            >
              {ui.gotoBgm}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 2. 往期 14 天回溯弹窗
 */
export function ArchiveModal({
  lang,
  dates,
  today,
  selectedDate,
  mode,
  stats,
  historyMap,
  onPickDate,
  onClose,
}: {
  lang: Lang;
  dates: string[];
  today: string;
  selectedDate: string;
  mode: GameMode;
  stats: PlayerStats;
  historyMap: Record<string, PuzzleHistoryRecord>;
  onPickDate: (date: string) => void;
  onClose: () => void;
}) {
  const ui = getUI(lang);
  return (
    <ModalShell title={ui.archiveModalTitle} onClose={onClose}>
      <p className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-3">
        {ui.archiveModalDesc}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {dates.map((d) => {
          const isToday = d === today;
          const isCurrent = d === selectedDate;
          const playType = isToday ? 'daily' : 'archive';
          const puzzleId = `${mode}:${playType}:${mode}-${d}`;
          const record = stats.completedIds[puzzleId];
          const hist = historyMap[puzzleId];

          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                onPickDate(d);
                onClose();
              }}
              className={`flex flex-col gap-1.5 px-3 py-2.5 rounded-xl border-2 border-zinc-950 dark:border-zinc-100 text-left transition-all ${
                isCurrent
                  ? 'bg-[#FFD600] text-zinc-950 shadow-[2px_2px_0px_#18181B]'
                  : 'bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <div>
                  <p className="text-sm font-black leading-tight">{d}</p>
                  <p className="text-[10px] font-bold opacity-75">
                    {isToday ? ui.todayTag : ui.archiveTag}
                  </p>
                </div>
                {hist ? (
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded border border-zinc-950 ${
                      hist.status === 'won'
                        ? 'bg-[#A3E635] text-zinc-950'
                        : 'bg-zinc-200 text-zinc-900'
                    }`}
                  >
                    {hist.solvedCount}/4
                  </span>
                ) : record === 'won' ? (
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[#A3E635] text-zinc-950 border border-zinc-950">
                    {ui.clearedTag}
                  </span>
                ) : record === 'lost' ? (
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-zinc-300 text-zinc-900 border border-zinc-950">
                    {ui.revealedTag}
                  </span>
                ) : null}
              </div>

              {/* 迷你逐轮猜测色块矩阵 */}
              {hist && hist.guessHistory.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {hist.guessHistory.map((row, rIdx) => (
                    <div key={rIdx} className="inline-flex gap-0.5">
                      {row.map((lv, cIdx) => (
                        <span
                          key={cIdx}
                          className="w-2 h-2 rounded-[2px] border border-zinc-950/60"
                          style={{ backgroundColor: DIFFICULTY_THEMES[lv].colorHex }}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}

/**
 * 3A. 本局结算与带图分享弹窗
 */
export function ResultModal({
  lang,
  puzzle,
  status,
  mistakesLeft,
  solvedLevels,
  guessHistory,
  guessTileIds,
  endlessUnlocked,
  shareText,
  onStartEndless,
  onShare,
  onClose,
}: {
  lang: Lang;
  puzzle: PuzzleResponse | null;
  status: GameStatus;
  mistakesLeft: number;
  solvedLevels: DifficultyLevel[];
  guessHistory: DifficultyLevel[][];
  guessTileIds: number[][];
  endlessUnlocked: boolean;
  shareText: string;
  onStartEndless: () => void;
  onShare?: () => void;
  onClose: () => void;
}) {
  const ui = getUI(lang);
  const verdict =
    puzzle && status !== 'playing'
      ? getVerdictCopy({
          status,
          mistakesLeft,
          maxMistakes: MAX_MISTAKES,
          solvedCount: solvedLevels.length,
          guessCount: guessHistory.length,
          hintsUsed: 0,
          seedNum: puzzle.puzzleNumber + guessHistory.length,
          lang,
        })
      : null;

  return (
    <ModalShell title={ui.resultModalTitle} onClose={onClose}>
      {puzzle && verdict && (
        <div
          className={`mb-4 p-3.5 rounded-xl border-2 border-zinc-950 dark:border-zinc-100 text-center ${
            verdict.tone === 'perfect'
              ? 'bg-[#FFD600] text-zinc-950'
              : verdict.tone === 'win' || verdict.tone === 'clutch'
                ? 'bg-[#A3E635] text-zinc-950'
                : verdict.tone === 'near'
                  ? 'bg-[#38BDF8] text-zinc-950'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100'
          }`}
        >
          <span className="inline-block text-[10px] font-black px-2 py-0.5 rounded bg-zinc-950 text-white mb-1">
            {verdict.badge} ·{' '}
            {puzzle.playType === 'endless'
              ? ui.endlessRoundTag
              : formatIssueLabel(puzzle.date, lang)}
          </span>
          <div className="flex items-center justify-center gap-1.5 font-black text-base">
            <Trophy className="w-4 h-4 shrink-0" />
            <span>{verdict.headline}</span>
          </div>
          <p className="text-xs font-bold opacity-85 mt-1">{verdict.subline}</p>
        </div>
      )}

      {puzzle && (
        <SharePoster
          lang={lang}
          puzzle={puzzle}
          status={status}
          mistakesLeft={mistakesLeft}
          solvedLevels={solvedLevels}
          guessHistory={guessHistory}
          guessTileIds={guessTileIds}
          shareText={shareText}
          onShare={onShare}
        />
      )}

      {puzzle && (
        <DifficultyVoteCard
          lang={lang}
          puzzle={puzzle}
          status={status}
          solvedCount={solvedLevels.length}
          mistakesLeft={mistakesLeft}
          guessesCount={guessHistory.length}
        />
      )}

      {endlessUnlocked && (
        <button
          type="button"
          onClick={() => {
            onStartEndless();
            onClose();
          }}
          className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm bg-[#A3E635] text-zinc-950 zine-btn"
        >
          <InfinityIcon className="w-4 h-4" />
          {ui.playAnotherEndless}
        </button>
      )}
    </ModalShell>
  );
}

/**
 * 3B. 独立生涯统计与 12 项成就图鉴面板
 */
function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m${String(s).padStart(2, '0')}s` : `${s}s`;
}

export function StatsModal({
  lang,
  stats,
  historyList,
  hasCurrentResult,
  onOpenCurrentResult,
  onClose,
}: {
  lang: Lang;
  stats: PlayerStats;
  historyList: PuzzleHistoryRecord[];
  hasCurrentResult: boolean;
  onOpenCurrentResult: () => void;
  onClose: () => void;
}) {
  const ui = getUI(lang);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const winRate = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;

  return (
    <ModalShell title={lang === 'en' ? 'Stats & History' : '统计与历史战绩'} onClose={onClose}>
      <div className="grid grid-cols-4 gap-2 mb-3">
        {[
          { label: ui.kpiPlayed, value: stats.played },
          { label: ui.kpiWinRate, value: `${winRate}%` },
          { label: ui.kpiStreak, value: stats.currentStreak },
          { label: ui.kpiDays, value: stats.playedDays.length },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-zinc-800 rounded-xl p-2.5 text-center border-2 border-zinc-950 dark:border-zinc-100"
          >
            <p className="text-lg font-black leading-none">{kpi.value}</p>
            <p className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 mt-1">
              {kpi.label}
            </p>
          </div>
        ))}
      </div>

      {hasCurrentResult && (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenCurrentResult();
          }}
          className="mb-4 w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl text-xs bg-[#FFD600] text-zinc-950 zine-btn"
        >
          {ui.viewCurrentPoster}
        </button>
      )}

      {/* 历史战绩详情列表 */}
      <div className="pt-2 border-t-2 border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between text-xs font-black mb-2">
          <span>{lang === 'en' ? 'Recent Boards' : '历史战绩'}</span>
          <span className="font-mono text-zinc-500">{historyList.length}</span>
        </div>

        {historyList.length === 0 ? (
          <p className="text-xs font-bold text-zinc-500 text-center py-6">
            {lang === 'en'
              ? 'No finished boards yet. Complete a puzzle to record your history.'
              : '还没有已结算的对局记录，打完一局后这里会完整保存你的每次推理。'}
          </p>
        ) : (
          <div className="space-y-2">
            {historyList.map((rec) => {
              const modeLabel = getModeText(rec.mode, lang).title;
              const isExpanded = expandedId === rec.puzzleId;
              const issue =
                rec.playType === 'endless'
                  ? ui.endlessRoundTag
                  : formatIssueLabel(rec.date, lang);
              const hearts =
                '♥'.repeat(rec.mistakesLeft) +
                '♡'.repeat(Math.max(0, MAX_MISTAKES - rec.mistakesLeft));
              const dur = formatDuration(rec.elapsedSec);

              return (
                <div
                  key={rec.puzzleId}
                  className="rounded-xl bg-white dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-700 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : rec.puzzleId)}
                    className="w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-700/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black">{issue}</span>
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200">
                          {modeLabel}
                        </span>
                        <span
                          className={`text-[10px] font-black px-1.5 py-0.5 rounded border border-zinc-950 ${
                            rec.status === 'won'
                              ? 'bg-[#A3E635] text-zinc-950'
                              : 'bg-zinc-200 text-zinc-900'
                          }`}
                        >
                          {lang === 'en' ? `${rec.solvedCount}/4` : `中 ${rec.solvedCount}/4`}
                        </span>
                      </div>
                      <p className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 mt-1 font-mono">
                        {hearts}
                        {dur ? ` · ${dur}` : ''}
                        {rec.guessHistory.length > 0
                          ? ` · ${rec.guessHistory.length}${lang === 'en' ? ' guesses' : ' 轮'}`
                          : ''}
                      </p>
                    </div>

                    {/* 右侧迷你逐轮色块矩阵 */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex flex-col gap-0.5">
                        {rec.guessHistory.slice(0, 8).map((row, rIdx) => (
                          <div key={rIdx} className="flex gap-0.5">
                            {row.map((lv, cIdx) => (
                              <span
                                key={cIdx}
                                className="w-2.5 h-2.5 rounded-[2px] border border-zinc-950/60"
                                style={{ backgroundColor: DIFFICULTY_THEMES[lv].colorHex }}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-400 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {/* 展开后展示当期 4 组暗线分类快照 */}
                  {isExpanded && rec.groupsSummary && rec.groupsSummary.length > 0 && (
                    <div className="px-3 pb-2.5 pt-1.5 border-t border-zinc-200 dark:border-zinc-700 space-y-1 bg-zinc-50/70 dark:bg-zinc-900/50">
                      {rec.groupsSummary.map((g) => {
                        const solved = rec.solvedLevels.includes(g.level);
                        const title = lang === 'en' ? g.categoryEn || g.category : g.category;
                        return (
                          <div
                            key={g.level}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm border border-zinc-950 shrink-0"
                                style={{ backgroundColor: DIFFICULTY_THEMES[g.level].colorHex }}
                              />
                              <span className="font-bold truncate">{title}</span>
                            </div>
                            <span
                              className={`shrink-0 text-[10px] font-black ${
                                solved ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400'
                              }`}
                            >
                              {solved
                                ? lang === 'en'
                                  ? 'Solved'
                                  : '已破译'
                                : lang === 'en'
                                  ? 'Missed'
                                  : '未解'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

/**
 * 3C. 独立成就页面弹窗（与统计解耦，轻巧清爽）
 */
export function AchievementsModal({
  lang,
  stats,
  onClose,
}: {
  lang: Lang;
  stats: PlayerStats;
  onClose: () => void;
}) {
  const ui = getUI(lang);
  const unlockedSet = new Set(stats.unlockedAchievements);
  const unlockedCount = stats.unlockedAchievements.length;
  const totalAch = ACHIEVEMENT_CATALOG.length;

  const sortedCatalog = [...ACHIEVEMENT_CATALOG].sort((a, b) => {
    const au = unlockedSet.has(a.id) ? 0 : 1;
    const bu = unlockedSet.has(b.id) ? 0 : 1;
    return au - bu;
  });

  return (
    <ModalShell title={lang === 'en' ? 'Achievements' : '成就'} onClose={onClose}>
      <div className="mb-3">
        <div className="flex items-center justify-between text-xs font-black mb-1">
          <span>{ui.achProgressLabel}</span>
          <span className="font-mono text-[#FF5C8D]">
            {unlockedCount} / {totalAch}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-600 overflow-hidden">
          <div
            className="h-full bg-[#FF5C8D] transition-all duration-300"
            style={{ width: `${Math.round((unlockedCount / totalAch) * 100)}%` }}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        {sortedCatalog.map((ach) => {
          const isUnlocked = unlockedSet.has(ach.id);
          const isHidden = Boolean(ach.secret && !isUnlocked);
          const copy = getAchievementCopy(ach, lang);
          const unlockDate = stats.achievementDates?.[ach.id];

          return (
            <div
              key={ach.id}
              className={`flex items-start justify-between gap-2.5 px-3 py-2 rounded-xl border-2 transition-colors ${
                isUnlocked
                  ? 'bg-white dark:bg-zinc-800 border-zinc-950 dark:border-[#FFD600]'
                  : 'bg-zinc-100/75 dark:bg-zinc-800/40 border-zinc-300 dark:border-zinc-700/80 opacity-75'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`w-5 text-center shrink-0 text-sm leading-5 font-black select-none ${
                    isUnlocked ? '' : 'opacity-60'
                  }`}
                >
                  {isUnlocked ? '🏆' : isHidden ? '？' : '🔒'}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-black leading-snug">
                    {isHidden ? '？？？' : copy.title}
                  </p>
                  <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 leading-snug mt-0.5">
                    {isHidden ? (lang === 'en' ? 'Hidden achievement' : '隐藏成就') : copy.desc}
                  </p>
                  {isUnlocked && copy.rewardNote && (
                    <p className="mt-0.5 text-[10px] font-black text-[#D84A76] dark:text-[#FF5C8D]">
                      {copy.rewardNote}
                    </p>
                  )}
                </div>
              </div>

              {isUnlocked && unlockDate && (
                <div className="shrink-0 text-right font-mono">
                  <p className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500">
                    {unlockDate}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
}

/**
 * 4. 设置与高级功能弹窗（主题 / 国际模式语言切换 / 重置本局 / 14天解锁后的揭晓答案 / 存档码 JSON）
 */
export function SettingsModal({
  lang,
  showCharName,
  status,
  stats,
  revealUnlocked,
  onToggleLang,
  onToggleCharName,
  onResetCurrent,
  onRevealAll,
  onExportSave,
  onImportSave,
  onOpenHelp,
  onOpenLeaderboard,
  onOpenFeedback,
  onOpenChangelog,
  onClose,
}: {
  lang: Lang;
  showCharName: boolean;
  status: GameStatus;
  stats: PlayerStats;
  revealUnlocked: boolean;
  onToggleLang: () => void;
  onToggleCharName: () => void;
  onResetCurrent: () => void;
  onRevealAll: () => void;
  onExportSave: () => string;
  onImportSave: (raw: string) => { ok: boolean; message: string };
  onOpenHelp: () => void;
  onOpenLeaderboard: () => void;
  onOpenFeedback: () => void;
  onOpenChangelog: () => void;
  onClose: () => void;
}) {
  const ui = getUI(lang);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [copiedSave, setCopiedSave] = useState(false);

  const handleCopyExport = async () => {
    const json = onExportSave();
    try {
      await navigator.clipboard.writeText(json);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = json;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedSave(true);
    window.setTimeout(() => setCopiedSave(false), 2000);
  };

  const handleDownloadExport = () => {
    const json = onExportSave();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bangumi-16-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDoImport = () => {
    const res = onImportSave(importText.trim());
    setImportMsg(res.message);
    if (res.ok) {
      setImportText('');
    }
  };

  return (
    <ModalShell title={ui.settingsModalTitle} onClose={onClose}>
      <div className="space-y-3">
        {/* 外观、语言与辅助 */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-600 text-xs font-black"
          >
            <span className="inline-flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#38BDF8]" />
              {ui.langLabel}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#FFD600] text-zinc-950 border border-zinc-950">
              {lang === 'en' ? ui.langEn : ui.langZh}
            </span>
          </button>

          <label className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-600 text-xs font-black cursor-pointer">
            <span>{ui.charNameSetting}</span>
            <input
              type="checkbox"
              checked={showCharName}
              onChange={onToggleCharName}
              className="w-4 h-4 accent-[#FF5C8D] cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={onOpenHelp}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-600 text-xs font-black hover:bg-zinc-50 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#FF5C8D]" />
              {ui.openTutorialBtn}
            </span>
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-600 text-xs font-black hover:bg-zinc-50 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#FFD600]" />
              {lang === 'en' ? 'Streak Leaderboard' : '连胜排行榜'}
            </span>
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          </button>

          <button
            type="button"
            onClick={onOpenFeedback}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-600 text-xs font-black hover:bg-zinc-50 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-[#A3E635]" />
              {lang === 'en' ? 'Send Feedback' : '反馈与建议'}
            </span>
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          </button>

          <button
            type="button"
            onClick={onOpenChangelog}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-600 text-xs font-black hover:bg-zinc-50 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FFD600]" />
              {lang === 'en' ? `What's New (v${APP_VERSION})` : `更新日志（v${APP_VERSION}）`}
            </span>
            <ChevronRight className="w-4 h-4 text-zinc-400" />
          </button>
        </div>

        {/* 当前对局操作 */}
        <div className="pt-2 border-t-2 border-zinc-200 dark:border-zinc-800 space-y-2">
          <p className="text-[11px] font-black text-zinc-500">{ui.currentRoundSection}</p>
          <div className={`grid gap-2 ${revealUnlocked ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={() => {
                onResetCurrent();
                onClose();
              }}
              className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs bg-white dark:bg-zinc-800 zine-btn"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {ui.resetRoundBtn}
            </button>

            {revealUnlocked && (
              <button
                type="button"
                disabled={status !== 'playing'}
                onClick={() => {
                  onRevealAll();
                  onClose();
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 zine-btn"
              >
                <Eye className="w-3.5 h-3.5" />
                {ui.revealAllBtn}
              </button>
            )}
          </div>
        </div>

        {/* 折叠的高级功能：个人数据导入 / 导出 */}
        <div className="pt-2 border-t-2 border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setAdvancedOpen((o) => !o)}
            className="w-full flex items-center justify-between text-xs font-black text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 py-1"
          >
            <span>{ui.advancedSaveHeader}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {advancedOpen && (
            <div className="mt-2.5 space-y-2.5 p-3 rounded-xl bg-white dark:bg-zinc-950 border-2 border-zinc-950 dark:border-zinc-700 animate-pop-in">
              <p className="text-[11px] font-bold text-zinc-500">
                {ui.savedDaysNote(stats.playedDays.length)}
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyExport()}
                  className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs bg-[#FFD600] text-zinc-950 zine-btn"
                >
                  {copiedSave ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSave ? ui.copiedSaveBtn : ui.copySaveBtn}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExport}
                  className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-800 zine-btn"
                >
                  <Download className="w-3.5 h-3.5" />
                  {ui.downloadJsonBtn}
                </button>
              </div>

              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={3}
                placeholder={ui.importPlaceholder}
                className="w-full rounded-lg border-2 border-zinc-300 dark:border-zinc-700 bg-transparent p-2 text-[11px] font-mono focus:outline-none focus:border-[#FF5C8D]"
              />

              <button
                type="button"
                disabled={!importText.trim()}
                onClick={handleDoImport}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs bg-[#FF5C8D] text-zinc-950 zine-btn"
              >
                <Upload className="w-3.5 h-3.5" />
                {ui.importBtn}
              </button>

              {importMsg && (
                <p className="text-[11px] font-black text-center text-[#FF5C8D]">{importMsg}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

/**
 * 5. 玩法说明弹窗
 */
export function HelpModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const ui = getUI(lang);
  return (
    <ModalShell title={ui.helpModalTitle} onClose={onClose}>
      <div className="space-y-3 text-xs sm:text-sm font-medium leading-relaxed">
        <p className="font-bold">{ui.helpIntro}</p>

        <div className="space-y-1.5">
          <p className="font-black text-xs text-zinc-500">{ui.helpDiffHeader}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {([0, 1, 2, 3] as DifficultyLevel[]).map((lv) => {
              const t = DIFFICULTY_THEMES[lv];
              return (
                <div
                  key={lv}
                  className={`px-2.5 py-1.5 rounded-lg border-2 border-zinc-950 font-black text-xs ${t.bgClass} ${t.titleClass}`}
                >
                  {t.emoji} {getDifficultyLabel(lv, lang)}
                </div>
              );
            })}
          </div>
        </div>

        <ul className="text-xs space-y-1.5 text-zinc-600 dark:text-zinc-300 list-disc pl-4">
          <li>
            <strong>{ui.helpTip1Title}</strong>
            {ui.helpTip1Body}
          </li>
          <li>
            <strong>{ui.helpTip2Title}</strong>
            {ui.helpTip2Body}
          </li>
          <li>
            <strong>{ui.helpTip3Title}</strong>
            {ui.helpTip3Body}
          </li>
        </ul>

        <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 text-[11px] font-bold text-zinc-500">
          <span>
            {ui.inspirationPrefix}{' '}
            <a
              href="https://www.aniconnections.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-zinc-800 dark:text-zinc-200 underline decoration-2 decoration-[#FF5C8D] hover:text-[#FF5C8D]"
            >
              aniconnections.com
              <ExternalLink className="w-3 h-3" />
            </a>
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl text-xs sm:text-sm bg-[#FF5C8D] text-zinc-950 zine-btn"
        >
          {ui.startPlayingBtn}
        </button>
      </div>
    </ModalShell>
  );
}

/**
 * 6. 版本更新日志 & 社区致谢弹窗
 */
export function ChangelogModal({
  lang,
  onClose,
}: {
  lang: Lang;
  onClose: () => void;
}) {
  return (
    <ModalShell
      title={lang === 'en' ? `What's New · v${APP_VERSION}` : `更新日志 · v${APP_VERSION}`}
      onClose={onClose}
    >
      <div className="space-y-4">
        {CHANGELOG_RELEASES.map((rel, rIdx) => {
          const content = lang === 'en' ? rel.en : rel.zh;
          const isLatest = rIdx === 0;
          return (
            <div
              key={rel.version}
              className={`rounded-xl border-2 border-zinc-950 dark:border-zinc-700 p-3.5 ${
                isLatest ? 'bg-white dark:bg-zinc-900' : 'bg-zinc-50 dark:bg-zinc-900/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border-2 border-zinc-950 text-xs font-black ${
                    isLatest
                      ? 'bg-[#FFD600] text-zinc-950'
                      : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  v{rel.version}
                </span>
                <span className="text-[11px] font-mono font-bold text-zinc-400">{rel.date}</span>
              </div>

              <ul className="space-y-2.5 text-xs leading-relaxed">
                {content.items.map((item, idx) => (
                  <li key={idx} className="space-y-0.5">
                    <div className="font-black text-zinc-900 dark:text-zinc-100">
                      · {item.title}
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300 font-medium pl-2.5">
                      {item.body}
                      {item.thanks && item.thanks.length > 0 && (
                        <span className="ml-1.5 inline-flex flex-wrap gap-1 align-baseline">
                          {item.thanks.map((name) => (
                            <span
                              key={name}
                              className="inline-block px-1.5 py-0.2 rounded bg-pink-50 dark:bg-pink-950/50 text-[#FF5C8D] font-bold text-[11px]"
                            >
                              {lang === 'en' ? `thx ${name}` : `感谢 ${name}`}
                            </span>
                          ))}
                        </span>
                      )}
                    </p>
                  </li>
                ))}
              </ul>

              {content.details && content.details.length > 0 && (
                <details className="mt-3 pt-2 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <summary className="cursor-pointer font-black select-none hover:text-zinc-900 dark:hover:text-zinc-200">
                    {lang === 'en' ? 'Algorithm details' : '展开算法规则'}
                  </summary>
                  <ul className="mt-1.5 space-y-1 pl-3 list-disc font-medium">
                    {content.details.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-zinc-950 dark:bg-[#FFD600] text-white dark:text-zinc-950 text-xs font-black zine-btn"
        >
          {lang === 'en' ? 'Got it!' : '知道了，开玩！'}
        </button>
      </div>
    </ModalShell>
  );
}

/**
 * 9. 出题原则 & FAQ 弹窗
 */
export function RulesFaqModal({
  lang,
  onOpenFeedback,
  onClose,
}: {
  lang: Lang;
  onOpenFeedback?: () => void;
  onClose: () => void;
}) {
  const isEn = lang === 'en';
  const principles = isEn
    ? [
        {
          title: 'Zero Cross-Group Traps',
          body: 'Every tile strictly belongs to its own group only. Cross-group exclusion checks up to Top 10 community tags so a tile that obviously fits another group will not be used as a red herring.',
        },
        {
          title: 'Transparent Tag & Tier Rules',
          body: 'Groups 1–3 use Bangumi official meta_tags + Top 5 community tags (with an occasional studio or source rule). Group 4 (Purple) rotates creator tags, premiere year, pre-2000 classics, or 7/8 rating tiers—at most 1 per board.',
        },
        {
          title: 'Franchise Dedup & 7-Day Cooldown',
          body: 'Both Chinese and original Japanese titles (plus primary title prefixes) are checked so sequels, movies, or specials from the same franchise never appear together. Rules and casts rotate on a 7-day cooldown.',
        },
        {
          title: 'No MVs / Shorts / CMs',
          body: 'Non-mainline entries (MV, shorts, CM, PV, and "Other" platform) are filtered out via Bangumi metadata.',
        },
      ]
    : [
        {
          title: '严格零跨组陷阱（0 诱导）',
          body: '每张牌只属于它自己的那一组，组外排斥放宽检查到 Bangumi 社区 Top 10 标签，不再故意塞「明明也符合另一组但判错」的红鲱鱼。',
        },
        {
          title: '透明口径与难度分层',
          body: '前 3 组优先使用 Bangumi 官方 meta_tags 与社区高频 Top 5 公共标签（偶尔混入 1 条制作公司或原作载体）；第 4 组（紫色高难位）轮换主创关联、首播年份、2000 年前老番或 7/8 分整数档，每盘最多 1 条，不会同时撞「年份 + 主创」。',
        },
        {
          title: '同系列去重 + 7 天轮换冷却',
          body: '同时比对中文名、日文原名与主标题前缀，避免同一系列的续作、剧场版或特别篇同场出现；规则池与声优/作品池按 7 天冷却轮换。',
        },
        {
          title: '过滤非正片条目',
          body: '通过 Bangumi 官方分类与 meta_tags 自动排除 MV、短片、CM、PV 等非正片条目。',
        },
      ];

  const faqs = isEn
    ? [
        {
          q: 'Why does a show feel like it fits a tag, yet is not in that group?',
          a: 'Tag membership strictly follows Bangumi official meta_tags + Top 5 community tags. If a specific entry looks clearly off, tap Feedback below to flag it.',
        },
        {
          q: 'Why are rating / premiere-year groups hard?',
          a: '8.0–8.99 tier is capped to Rank 1–800 well-known titles, and year/creator groups stay in Rank 1–3500/5000. They only appear in the Purple slot so you can deduce them by elimination.',
        },
        {
          q: 'Why does the leaderboard require a 7-day streak?',
          a: 'Since there is no login and stats live locally, the 7-day gate prevents drive-by spam. Both daily and archive puzzles count.',
        },
        {
          q: 'When do new puzzles roll out?',
          a: 'Daily at 00:00 Beijing Time (UTC+8), with a 14-day playable archive.',
        },
      ]
    : [
        {
          q: '为什么某部番我觉得也有这个标签，但不在那一组？',
          a: '标签判定严格以 Bangumi 官方 meta_tags 与社区前 5 高频标签为准，且会避开同时命中多组的条目。如果遇到明显不合理的题面，欢迎直接点下方「反馈建议」。',
        },
        {
          q: '为什么年份 / 评分 / 主创组有时会偏难？',
          a: '8 分档限定在 Rank 1–800 的高人气名作，年份与主创限定在 Rank 1–3500/5000，且只放在紫色压轴位，先解开前 3 组后通常可以直接排除出来。',
        },
        {
          q: '排行榜为什么要求 7 天连胜？',
          a: '本站免登录、存档保存在本地，设 7 天门槛主要是防止随手刷榜；每日一题和往期补题都会计入连胜与游玩天数。',
        },
        {
          q: '题库什么时候更新？',
          a: '每天北京时间 00:00 自动切换新一天题库，支持回溯最近 14 天。',
        },
      ];

  return (
    <ModalShell title={isEn ? 'Algorithm Rules & FAQ' : '出题原则 & 常见问题'} onClose={onClose}>
      <div className="space-y-4 text-xs">
        <div className="space-y-2">
          <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {isEn ? 'How Puzzles Are Built' : '出题算法原则'}
          </h3>
          {principles.map((item) => (
            <div
              key={item.title}
              className="p-2.5 rounded-xl bg-white dark:bg-zinc-800/80 border-2 border-zinc-950/85 dark:border-zinc-700"
            >
              <p className="font-black text-zinc-950 dark:text-zinc-100">{item.title}</p>
              <p className="mt-1 font-bold text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {isEn ? 'FAQ' : '常见问题'}
          </h3>
          {faqs.map((item) => (
            <div
              key={item.q}
              className="p-2.5 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/50 border border-zinc-300 dark:border-zinc-700"
            >
              <p className="font-black text-zinc-900 dark:text-zinc-100">Q: {item.q}</p>
              <p className="mt-1 font-bold text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {item.a}
              </p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          {onOpenFeedback && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFeedback();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-[#A3E635] text-zinc-950 zine-btn"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              {isEn ? 'Send Feedback' : '去提反馈建议'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl text-xs bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 zine-btn"
          >
            {isEn ? 'Close' : '知道了'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  type GameMode,
  type PlayType,
  type PuzzleResponse,
  type TileItem,
} from '../shared/schema';
import { Board } from './components/Board';
import { ConfettiBurst } from './components/ConfettiBurst';
import { FeedbackModal, LeaderboardModal } from './components/CommunityModals';
import { Header } from './components/Header';
import { MockToolbar } from './components/MockToolbar';
import { RoundLogPanel } from './components/RoundLogPanel';
import {
  AchievementsModal,
  ArchiveModal,
  ChangelogModal,
  HelpModal,
  PreviewModal,
  ResultModal,
  RulesFaqModal,
  SettingsModal,
  StatsModal,
} from './components/Modals';
import { useGameState } from './hooks/useGameState';
import { buildFallbackPuzzle } from '../worker/engine/fallback';
import { APP_VERSION, hasSeenLatestChangelog, markChangelogSeen } from './utils/changelog';
import { detectInitialLang, getUI, persistLang, type Lang } from './utils/i18n';
import { persistSoundEnabled, readSoundEnabled } from './utils/sound';

interface MetaResponse {
  today: string;
  archiveDates: string[];
}

const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/+$/, '');
const LAST_MODE_STORAGE_KEY = 'bgm_conn_last_mode_v1';
const TUTORIAL_SEEN_STORAGE_KEY = 'bgm_conn_seen_tutorial_v1';

function hasSeenTutorial(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_SEEN_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

function markTutorialSeen(): void {
  try {
    localStorage.setItem(TUTORIAL_SEEN_STORAGE_KEY, '1');
  } catch {
    // ignore
  }
}

function readInitialMode(): GameMode {
  try {
    const saved = localStorage.getItem(LAST_MODE_STORAGE_KEY);
    if (saved === 'character' || saved === 'anime') {
      return saved;
    }

  } catch {
    // ignore storage errors
  }
  return 'character';
}

function persistLastMode(nextMode: GameMode): void {
  try {
    localStorage.setItem(LAST_MODE_STORAGE_KEY, nextMode);
  } catch {
    // ignore
  }
}

function getLocalChinaDateFallback(): string {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const cst = new Date(utcMs + 8 * 3600_000);
  const y = cst.getFullYear();
  const m = String(cst.getMonth() + 1).padStart(2, '0');
  const d = String(cst.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function safeReadJson<T>(resp: Response): Promise<T | null> {
  if (!resp.ok) return null;
  const contentType = resp.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

function isValidPuzzlePayload(data: unknown): data is PuzzleResponse {
  if (!data || typeof data !== 'object') return false;
  const p = data as Partial<PuzzleResponse>;
  return (
    Array.isArray(p.groups) &&
    p.groups.length === 4 &&
    Array.isArray(p.shuffledTiles) &&
    p.shuffledTiles.length === 16
  );
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => detectInitialLang());
  const ui = getUI(lang);

  const [today, setToday] = useState<string>(() => getLocalChinaDateFallback());
  const [archiveDates, setArchiveDates] = useState<string[]>([]);
  const [mode, setMode] = useState<GameMode>(() => readInitialMode());
  const [playType, setPlayType] = useState<PlayType>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalChinaDateFallback());
  const [endlessNonce, setEndlessNonce] = useState<string>('');

  const [puzzle, setPuzzle] = useState<PuzzleResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [degradedNotice, setDegradedNotice] = useState<string | null>(null);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => readSoundEnabled());
  const [showCharName, setShowCharName] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('bgm_conn_char_name');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [previewTile, setPreviewTile] = useState<TileItem | null>(null);
  const [openArchive, setOpenArchive] = useState<boolean>(false);
  const [openHelp, setOpenHelp] = useState<boolean>(() => !hasSeenTutorial());
  const [openResult, setOpenResult] = useState<boolean>(false);
  const [openStats, setOpenStats] = useState<boolean>(false);
  const [openAchievements, setOpenAchievements] = useState<boolean>(false);
  const [openSettings, setOpenSettings] = useState<boolean>(false);
  const [openLeaderboard, setOpenLeaderboard] = useState<boolean>(false);
  const [openFeedback, setOpenFeedback] = useState<boolean>(false);
  const [openRulesFaq, setOpenRulesFaq] = useState<boolean>(false);
  const [openChangelog, setOpenChangelog] = useState<boolean>(
    () => hasSeenTutorial() && !hasSeenLatestChangelog(),
  );

  const game = useGameState(puzzle, false, lang);

  useEffect(() => {
    if (mode === 'tag-blitz') {
      setMode('character');
      persistLastMode('character');
    }
  }, [mode]);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    persistLang(lang);
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem('bgm_conn_char_name', showCharName ? '1' : '0');
    } catch {
      // ignore
    }
  }, [showCharName]);

  useEffect(() => {
    fetch(`${API_BASE}/api/meta`)
      .then((r) => safeReadJson<MetaResponse>(r))
      .then((data) => {
        if (data?.today) {
          setToday(data.today);
          setSelectedDate((prev) => prev || data.today);
          setArchiveDates(data.archiveDates ?? []);
        }
      })
      .catch(() => {
        // 保留本地兜底日期
      });
  }, []);

  const fetchPuzzle = useCallback(
    async (forceFresh = false) => {
      setLoading(true);
      setError(null);
      setDegradedNotice(null);

      const targetDate = playType === 'archive' && selectedDate ? selectedDate : today;
      const buildUrl = (bustCache: boolean) => {
        const qs = new URLSearchParams({ mode });
        if (playType === 'endless') {
          qs.set('endless', '1');
          if (endlessNonce) qs.set('seed', endlessNonce);
        } else if (playType === 'archive' && selectedDate) {
          qs.set('date', selectedDate);
        }
        if (bustCache) {
          qs.set('_t', String(Date.now()));
        }
        return `${API_BASE}/api/puzzle?${qs.toString()}`;
      };

      const tryOnce = async (bustCache: boolean): Promise<PuzzleResponse | null> => {
        try {
          const resp = await fetch(buildUrl(bustCache), bustCache ? { cache: 'no-store' } : undefined);
          const data = await safeReadJson<PuzzleResponse>(resp);
          return isValidPuzzlePayload(data) ? data : null;
        } catch {
          return null;
        }
      };

      try {
        // 首次拉取失败或拿到非 JSON（例如坏缓存/HTML 回落）时，自动强制绕过缓存重试一次
        let data = await tryOnce(forceFresh);
        if (!data && !forceFresh) {
          data = await tryOnce(true);
        }

        if (data) {
          setPuzzle(data);
          return;
        }

        // 在线题库不可用时自动降级到本地应急题库，保证玩家仍可正常游玩且不暴露技术报错
        const fallback = buildFallbackPuzzle({
          date: targetDate,
          mode,
          playType,
          seed:
            playType === 'endless'
              ? `${mode}-endless-${endlessNonce || 'offline'}`
              : `${mode}-${targetDate}`,
        });
        setPuzzle(fallback);
        setDegradedNotice(
          lang === 'en'
            ? 'Online puzzle data is temporarily unavailable. Switched to offline backup puzzle.'
            : '在线题库数据暂时异常，已自动切换至应急题库，可先正常游玩。',
        );
      } catch {
        setError(
          lang === 'en'
            ? 'Puzzle data is temporarily unavailable. Please try again later.'
            : '题库数据加载异常，请稍后重试。',
        );
      } finally {
        setLoading(false);
      }
    },
    [mode, playType, selectedDate, today, endlessNonce, lang],
  );

  useEffect(() => {
    void fetchPuzzle();
  }, [fetchPuzzle]);

  useEffect(() => {
    persistSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    if (game.status === 'won' || game.status === 'lost') {
      const timer = window.setTimeout(() => setOpenResult(true), 780);
      return () => window.clearTimeout(timer);
    }
  }, [game.status]);

  const hasOpenModal =
    Boolean(previewTile) ||
    openArchive ||
    openHelp ||
    openResult ||
    openStats ||
    openAchievements ||
    openSettings ||
    openLeaderboard ||
    openFeedback ||
    openRulesFaq ||
    openChangelog;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hasOpenModal || game.status !== 'playing') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape' && game.selectedIds.length > 0) {
        e.preventDefault();
        game.deselectAll();
      } else if (
        e.key === 'Enter' &&
        game.selectedIds.length === 4 &&
        tag !== 'BUTTON' &&
        target?.getAttribute('role') !== 'button'
      ) {
        e.preventDefault();
        game.submitGuess();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasOpenModal, game.status, game.selectedIds.length, game.deselectAll, game.submitGuess]);

  const handleChangeMode = (nextMode: GameMode) => {
    if (nextMode === 'tag-blitz') return;
    setMode(nextMode);
    persistLastMode(nextMode);
    if (playType === 'endless') {
      setEndlessNonce(Math.random().toString(36).slice(2, 10));
    }
  };

  const handleSelectDaily = () => {
    setPlayType('daily');
    setSelectedDate(today);
  };

  const handlePickArchiveDate = (date: string) => {
    setSelectedDate(date);
    setPlayType(date === today ? 'daily' : 'archive');
  };

  const handleStartEndless = () => {
    setPlayType('endless');
    setEndlessNonce(Math.random().toString(36).slice(2, 10));
  };

  const handleToggleLang = () => {
    setLang((prev) => (prev === 'zh' ? 'en' : 'zh'));
  };

  return (
    <div className="min-h-screen flex flex-col">
      <div className="w-full h-1.5 grid grid-cols-4 shrink-0" aria-hidden="true">
        <span className="bg-[#FFD600]" />
        <span className="bg-[#A3E635]" />
        <span className="bg-[#38BDF8]" />
        <span className="bg-[#D8B4FE]" />
      </div>
      {(import.meta.env.DEV || import.meta.env.VITE_MOCK === '1') && (
        <MockToolbar
          currentMaxStreak={game.stats.maxStreak}
          onImportSave={game.importSaveData}
          onRevealAndOpenResult={() => {
            if (game.status === 'playing') {
              game.revealAll();
            }
            setOpenResult(true);
          }}
          onOpenLeaderboard={() => setOpenLeaderboard(true)}
          onOpenFeedback={() => setOpenFeedback(true)}
        />
      )}
      <Header
        lang={lang}
        mode={mode}
        playType={playType}
        selectedDate={selectedDate}
        today={today}
        puzzle={puzzle}
        tagBlitzUnlocked={false}
        endlessUnlocked={false}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((v) => !v)}
        onChangeMode={handleChangeMode}
        onSelectDaily={handleSelectDaily}
        onOpenArchive={() => setOpenArchive(true)}
        onOpenLeaderboard={() => setOpenLeaderboard(true)}
        onStartEndless={handleStartEndless}
        onOpenHelp={() => setOpenHelp(true)}
        onOpenStats={() => setOpenStats(true)}
        onOpenAchievements={() => setOpenAchievements(true)}
        onOpenSettings={() => setOpenSettings(true)}
      />

      {game.toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 w-full max-w-md flex justify-center">
          <div
            key={game.toast.id}
            className={`px-4 py-2 rounded-xl font-black text-sm zine-box animate-pop-in text-center ${
              game.toast.tone === 'warning'
                ? 'bg-[#FFD600] text-zinc-950'
                : game.toast.tone === 'success'
                  ? 'bg-[#A3E635] text-zinc-950'
                  : game.toast.tone === 'danger'
                    ? 'bg-[#FF5C8D] text-zinc-950'
                    : 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
            }`}
          >
            {game.toast.text}
          </div>
        </div>
      )}

      {game.achievementToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 w-full max-w-md flex justify-center">
          <div className="px-4 py-2 rounded-xl font-black text-xs sm:text-sm bg-[#FFD600] text-zinc-950 border-2 border-zinc-950 shadow-[4px_4px_0px_#18181B] animate-pop-in text-center">
            {game.achievementToast}
          </div>
        </div>
      )}

      <main className="flex-1 w-full">
        {loading ? (
          <section className="w-full max-w-2xl mx-auto px-3 sm:px-4 pb-6">
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
              {Array.from({ length: 16 }).map((_, idx) => (
                <div
                  key={idx}
                  style={{ animationDelay: `${(idx % 4) * 70}ms` }}
                  className="rounded-xl bg-zinc-200/80 dark:bg-zinc-800/80 border-2 border-zinc-950/15 animate-pulse aspect-[3/4] sm:aspect-[4/4.6]"
                />
              ))}
            </div>
            <div className="mt-5 flex items-center justify-center gap-2 text-xs font-black text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#FF5C8D]" />
              <span>{ui.loadingText}</span>
            </div>
          </section>
        ) : error || !puzzle ? (
          <div className="max-w-md mx-auto px-4 py-16 text-center">
            <div className="p-6 rounded-2xl bg-white dark:bg-zinc-900 zine-box">
              <AlertTriangle className="w-10 h-10 text-[#FF5C8D] mx-auto mb-2" />
              <h2 className="text-base font-black mb-1">{ui.loadErrorTitle}</h2>
              <p className="text-xs font-bold text-zinc-500 mb-4">{error ?? ui.unknownError}</p>
              <button
                type="button"
                onClick={() => void fetchPuzzle(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm bg-[#FFD600] text-zinc-950 zine-btn"
              >
                <RefreshCw className="w-4 h-4" />
                {ui.reloadBtn}
              </button>
            </div>
          </div>
        ) : (
          <>
            {degradedNotice && (
              <div className="w-full max-w-2xl mx-auto px-3 sm:px-4 mb-2.5">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFD600] text-zinc-950 border-2 border-zinc-950 shadow-[2.5px_2.5px_0px_#18181B] text-xs font-black">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span className="truncate">{degradedNotice}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void fetchPuzzle(true)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-950 text-[#FFD600] text-[11px] font-black hover:bg-zinc-800 transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {lang === 'en' ? 'Retry' : '重试在线'}
                  </button>
                </div>
              </div>
            )}
            <div className="w-full max-w-[1320px] mx-auto xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,42rem)_minmax(0,1fr)] xl:items-start xl:gap-5 xl:px-4">
              <div className="hidden xl:block" aria-hidden="true" />
              <div className="min-w-0">
                <Board
                  lang={lang}
                  puzzle={puzzle}
                  tiles={game.tiles}
                  selectedIds={game.selectedIds}
                  hintedIds={game.hintedIds}
                  solvedLevels={game.solvedLevels}
                  mistakesLeft={game.mistakesLeft}
                  hintsLeft={game.hintsLeft}
                  status={game.status}
                  shakingIds={game.shakingIds}
                  jumpingIds={game.jumpingIds}
                  rejectedId={game.rejectedId}
                  rejectTick={game.rejectTick}
                  maxBumpTick={game.maxBumpTick}
                  shuffling={game.shuffling}
                  dealing={game.dealing}
                  hitFlashIds={game.hitFlashIds}
                  boardEffect={game.boardEffect}
                  boardEffectTick={game.boardEffectTick}
                  lostHeartIndex={game.lostHeartIndex}
                  showCharName={showCharName}
                  onToggleCharName={() => setShowCharName((s) => !s)}
                  onToggleSelect={game.toggleSelect}
                  onPreviewTile={(t) => {
                    setPreviewTile(t);
                    game.recordZoom();
                  }}
                  onShuffle={game.shuffleTiles}
                  onDeselectAll={game.deselectAll}
                  onUseHint={game.useHint}
                  onSubmit={game.submitGuess}
                  onOpenResult={() => setOpenResult(true)}
                  onBgmClick={game.recordBgmClick}
                />
              </div>
              <div className="hidden xl:block sticky top-4 max-w-[280px] w-full justify-self-start pt-6">
                <RoundLogPanel
                  lang={lang}
                  puzzle={puzzle}
                  guessHistory={game.guessHistory}
                  guessTileIds={game.guessTileIds}
                  solvedLevels={game.solvedLevels}
                  status={game.status}
                  showCharName={showCharName}
                  variant="sidebar"
                  onSelectTiles={game.selectTiles}
                />
              </div>
            </div>
            <div className="xl:hidden">
              <RoundLogPanel
                lang={lang}
                puzzle={puzzle}
                guessHistory={game.guessHistory}
                guessTileIds={game.guessTileIds}
                solvedLevels={game.solvedLevels}
                status={game.status}
                showCharName={showCharName}
                variant="inline"
                onSelectTiles={game.selectTiles}
              />
            </div>
          </>
        )}
      </main>

      <footer className="w-full py-4 text-center text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
        {ui.footerPrefix}{' '}
        <a
          href="https://bgm.tv"
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-2 decoration-[#FF5C8D] hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {ui.footerSite}
        </a>{' '}
        · {ui.footerSuffix} ·{' '}
        <button
          type="button"
          onClick={() => setOpenRulesFaq(true)}
          className="underline decoration-2 decoration-[#38BDF8] hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {lang === 'en' ? 'Rules & FAQ' : '出题原则 & FAQ'}
        </button>{' '}
        ·{' '}
        <button
          type="button"
          onClick={() => setOpenChangelog(true)}
          className="underline decoration-2 decoration-[#FFD600] hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {lang === 'en' ? `v${APP_VERSION} Changelog` : `v${APP_VERSION} 更新日志`}
        </button>{' '}
        ·{' '}
        <button
          type="button"
          onClick={() => setOpenFeedback(true)}
          className="underline decoration-2 decoration-[#A3E635] hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {lang === 'en' ? 'Feedback' : '反馈建议'}
        </button>
      </footer>

      {previewTile && (
        <PreviewModal
          lang={lang}
          tile={previewTile}
          mode={mode}
          showCharName={showCharName}
          allowBgmLink={game.status !== 'playing'}
          onBgmClick={game.recordBgmClick}
          onClose={() => setPreviewTile(null)}
        />
      )}

      {openArchive && (
        <ArchiveModal
          lang={lang}
          dates={archiveDates.length > 0 ? archiveDates : [today]}
          today={today}
          selectedDate={selectedDate}
          mode={mode}
          stats={game.stats}
          historyMap={game.historyMap}
          onPickDate={handlePickArchiveDate}
          onClose={() => setOpenArchive(false)}
        />
      )}

      {openResult && (
        <ResultModal
          lang={lang}
          puzzle={puzzle}
          status={game.status}
          mistakesLeft={game.mistakesLeft}
          solvedLevels={game.solvedLevels}
          guessHistory={game.guessHistory}
          guessTileIds={game.guessTileIds}
          endlessUnlocked={false}
          shareText={game.shareText}
          onStartEndless={handleStartEndless}
          onShare={game.recordShare}
          onClose={() => setOpenResult(false)}
        />
      )}

      {openSettings && (
        <SettingsModal
          lang={lang}
          showCharName={showCharName}
          status={game.status}
          stats={game.stats}
          revealUnlocked={game.revealUnlocked}
          onToggleLang={handleToggleLang}
          onToggleCharName={() => setShowCharName((s) => !s)}
          onResetCurrent={game.resetCurrentPuzzle}
          onRevealAll={game.revealAll}
          onExportSave={game.exportSaveData}
          onImportSave={game.importSaveData}
          onOpenHelp={() => {
            setOpenSettings(false);
            setOpenHelp(true);
          }}
          onOpenLeaderboard={() => {
            setOpenSettings(false);
            setOpenLeaderboard(true);
          }}
          onOpenFeedback={() => {
            setOpenSettings(false);
            setOpenFeedback(true);
          }}
          onOpenChangelog={() => {
            setOpenSettings(false);
            setOpenChangelog(true);
          }}
          onClose={() => setOpenSettings(false)}
        />
      )}

      {openStats && (
        <StatsModal
          lang={lang}
          stats={game.stats}
          historyList={game.historyList}
          hasCurrentResult={game.status !== 'playing' || game.guessHistory.length > 0}
          onOpenCurrentResult={() => setOpenResult(true)}
          onClose={() => setOpenStats(false)}
        />
      )}

      {openAchievements && (
        <AchievementsModal
          lang={lang}
          stats={game.stats}
          onClose={() => setOpenAchievements(false)}
        />
      )}

      {openLeaderboard && (
        <LeaderboardModal
          lang={lang}
          stats={game.stats}
          onClose={() => setOpenLeaderboard(false)}
        />
      )}

      {openFeedback && (
        <FeedbackModal
          lang={lang}
          date={puzzle?.date ?? selectedDate}
          mode={mode}
          onClose={() => setOpenFeedback(false)}
        />
      )}

      {openRulesFaq && (
        <RulesFaqModal
          lang={lang}
          onOpenFeedback={() => setOpenFeedback(true)}
          onClose={() => setOpenRulesFaq(false)}
        />
      )}

      {openChangelog && (
        <ChangelogModal
          lang={lang}
          onClose={() => {
            markChangelogSeen();
            setOpenChangelog(false);
          }}
        />
      )}

      {openHelp && (
        <HelpModal
          lang={lang}
          onClose={() => {
            markTutorialSeen();
            markChangelogSeen();
            setOpenHelp(false);
          }}
        />
      )}
      <ConfettiBurst event={game.burstEvent} />
    </div>
  );
}

import {
  BarChart3,
  Calendar,
  HelpCircle,
  Infinity as InfinityIcon,
  Palette,
  RefreshCw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  MODE_CATALOG,
  type GameMode,
  type PlayType,
  type PuzzleResponse,
} from '../../shared/schema';
import { formatIssueLabel } from '../utils/flavor-copy';
import { getModeText, getUI, type Lang } from '../utils/i18n';

interface HeaderProps {
  lang: Lang;
  mode: GameMode;
  playType: PlayType;
  selectedDate: string;
  today: string;
  puzzle: PuzzleResponse | null;
  showCharName: boolean;
  showCharSource: boolean;
  tagBlitzUnlocked: boolean;
  endlessUnlocked: boolean;
  visualTheme: 'zine' | 'clean';
  soundEnabled: boolean;
  onToggleSound: () => void;
  onToggleTheme: () => void;
  onChangeMode: (mode: GameMode) => void;
  onSelectDaily: () => void;
  onOpenArchive: () => void;
  onStartEndless: () => void;
  onToggleCharName: () => void;
  onToggleCharSource: () => void;
  onOpenHelp: () => void;
  onOpenStats: () => void;
  onOpenAchievements: () => void;
  onOpenSettings: () => void;
}

export function Header({
  lang,
  mode,
  playType,
  selectedDate,
  today,
  puzzle,
  showCharName,
  showCharSource,
  tagBlitzUnlocked,
  endlessUnlocked,
  visualTheme,
  soundEnabled,
  onToggleSound,
  onToggleTheme,
  onChangeMode,
  onSelectDaily,
  onOpenArchive,
  onStartEndless,
  onToggleCharName,
  onToggleCharSource,
  onOpenHelp,
  onOpenStats,
  onOpenAchievements,
  onOpenSettings,
}: HeaderProps) {
  const ui = getUI(lang);
  const visibleModes = MODE_CATALOG.filter(
    (item) => item.id !== 'tag-blitz' || tagBlitzUnlocked,
  );

  return (
    <header className="w-full max-w-3xl mx-auto pt-3.5 pb-2.5 px-3 sm:px-4">
      {/* 第一行：报头 + 工具图标 */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 sm:w-10 sm:h-10 shrink-0 overflow-hidden select-none ${
              visualTheme === 'clean'
                ? 'rounded-md border border-[#F5C2D7]'
                : 'rounded-lg zine-box-sm'
            }`}
          >
            {visualTheme === 'clean' ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 64 64"
                className="w-full h-full block"
                aria-hidden="true"
              >
                <rect width="64" height="64" fill="#FCE7F3" />
                <rect x="8" y="8" width="21" height="21" rx="4" fill="#F472B6" />
                <rect x="35" y="8" width="21" height="21" rx="4" fill="#F9A8D4" />
                <rect x="8" y="35" width="21" height="21" rx="4" fill="#F9A8D4" />
                <rect x="35" y="35" width="21" height="21" rx="4" fill="#F472B6" />
              </svg>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 64 64"
                className="w-full h-full block"
                aria-hidden="true"
              >
                <rect width="64" height="64" fill="#1E1B24" />
                <g transform="rotate(-7 32 32)">
                  <rect x="13" y="13" width="42" height="42" rx="9" fill="#FF4F2B" />
                  <rect x="10" y="10" width="42" height="42" rx="9" fill="#FFFFFF" />
                  <rect x="14" y="14" width="16" height="16" rx="3" fill="#FF2E63" />
                  <rect x="32" y="14" width="16" height="16" rx="3" fill="#FFE600" />
                  <rect x="14" y="32" width="16" height="16" rx="3" fill="#00D2FF" />
                  <rect x="32" y="32" width="16" height="16" rx="3" fill="#1E1B24" />
                  <path d="M36 44 L44 36" stroke="#FFE600" strokeWidth="4" strokeLinecap="round" />
                  <circle
                    cx="31"
                    cy="31"
                    r="4.5"
                    fill="#FFFFFF"
                    stroke="#1E1B24"
                    strokeWidth="2.5"
                  />
                </g>
              </svg>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-lg sm:text-2xl font-black tracking-tight leading-none">
                {ui.appTitle}
              </h1>
              {puzzle && playType !== 'endless' && (
                <span className="text-[11px] font-black px-2 py-0.5 issue-pill">
                  {formatIssueLabel(puzzle.date, lang)}
                </span>
              )}
              {playType === 'endless' && (
                <span className="text-[11px] font-black px-1.5 py-0.5 bg-[#A3E635] text-zinc-950 border-2 border-zinc-950 rounded">
                  {ui.endlessBadge}
                </span>
              )}
            </div>
            <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              {ui.appSubtitle}
            </p>
          </div>
        </div>

        {/* 右侧图标栏 */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenHelp}
            title={ui.helpTitle}
            className="p-2 rounded-lg bg-white zine-btn"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenStats}
            title={lang === 'en' ? 'Stats & History' : '统计与历史'}
            className="p-2 rounded-lg bg-white zine-btn"
          >
            <BarChart3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenAchievements}
            title={lang === 'en' ? 'Achievements' : '成就'}
            className="p-2 rounded-lg bg-white zine-btn"
          >
            <Trophy className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            title={
              lang === 'en'
                ? soundEnabled
                  ? 'Mute sound'
                  : 'Unmute sound'
                : soundEnabled
                  ? '关闭音效'
                  : '开启音效'
            }
            aria-pressed={soundEnabled}
            className={`p-2 rounded-lg zine-btn ${
              soundEnabled ? 'bg-white text-zinc-900' : 'bg-white text-zinc-400'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={ui.themeSwitchTitle}
            className={`p-2 rounded-lg zine-btn ${
              visualTheme === 'clean'
                ? 'bg-white text-rose-600'
                : 'bg-white text-zinc-900'
            }`}
          >
            <Palette className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title={ui.settingsTitle}
            className="p-2 rounded-lg bg-white zine-btn"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 第二行：直出模式分段切换 + 期数与辅助控制条 */}
      <div className="flex flex-wrap items-center justify-between gap-2 header-control-strip">
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* 直接可见的模式分段按钮：角色声优 / 番剧暗线（累计 3 天后浮现标签乱斗） */}
          <div
            role="tablist"
            aria-label={lang === 'en' ? 'Game mode' : '游戏模式'}
            className="inline-flex items-center mode-tabs-wrap gap-0.5"
          >
            {visibleModes.map((item) => {
              const isCurrent = item.id === mode;
              const mt = getModeText(item.id, lang);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  title={mt.tagline}
                  onClick={() => onChangeMode(item.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-black transition-all ${
                    isCurrent ? 'mode-tab-active' : 'mode-tab-idle'
                  }`}
                >
                  {mt.title}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onSelectDaily}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-black ${
              playType === 'daily' ? 'pill-btn-daily-active' : 'pill-btn'
            }`}
          >
            {ui.dailyBtn}
            <span className="opacity-75 font-bold">{today.slice(5)}</span>
          </button>

          <button
            type="button"
            onClick={onOpenArchive}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-black ${
              playType === 'archive' ? 'pill-btn-archive-active' : 'pill-btn'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            {playType === 'archive' ? `${ui.archivePrefix} ${selectedDate.slice(5)}` : ui.archiveBtn}
          </button>

          {/* 隐藏彩蛋：仅在浏览器累计保存满 7 天游玩记录后悄然浮现 */}
          {endlessUnlocked && (
            <button
              type="button"
              onClick={onStartEndless}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-black ${
                playType === 'endless' ? 'pill-btn-endless-active' : 'pill-btn'
              }`}
            >
              {playType === 'endless' ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <InfinityIcon className="w-3.5 h-3.5" />
              )}
              {playType === 'endless' ? ui.endlessNextBtn : ui.endlessBtn}
            </button>
          )}
        </div>

        {mode === 'character' && (
          <div className="inline-flex items-center gap-2.5">
            <label className="inline-flex items-center gap-1 text-xs font-black cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showCharName}
                onChange={onToggleCharName}
                className="w-3.5 h-3.5 accent-[#FF5C8D] rounded cursor-pointer"
              />
              <span>{ui.charNameLabel}</span>
            </label>
            <label className="inline-flex items-center gap-1 text-xs font-black cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showCharSource}
                onChange={onToggleCharSource}
                className="w-3.5 h-3.5 accent-[#FF5C8D] rounded cursor-pointer"
              />
              <span>{ui.charSourceLabel}</span>
            </label>
          </div>
        )}
      </div>
    </header>
  );
}

import {
  BarChart3,
  Calendar,
  Crown,
  HelpCircle,
  Infinity as InfinityIcon,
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
  tagBlitzUnlocked: boolean;
  endlessUnlocked: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onChangeMode: (mode: GameMode) => void;
  onSelectDaily: () => void;
  onOpenArchive: () => void;
  onOpenLeaderboard: () => void;
  onStartEndless: () => void;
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
  tagBlitzUnlocked,
  endlessUnlocked,
  soundEnabled,
  onToggleSound,
  onChangeMode,
  onSelectDaily,
  onOpenArchive,
  onOpenLeaderboard,
  onStartEndless,
  onOpenHelp,
  onOpenStats,
  onOpenAchievements,
  onOpenSettings,
}: HeaderProps) {
  const ui = getUI(lang);
  const visibleModes = MODE_CATALOG.filter(
    (item) => item.id !== 'tag-blitz' || tagBlitzUnlocked,
  );
  const shortToday = today.slice(5).replace('-', '.');
  const shortSelected = selectedDate.slice(5).replace('-', '.');

  return (
    <header className="w-full max-w-2xl mx-auto pt-3 pb-2.5 px-3 sm:px-4">
      {/* 第一行：漫画杂志封面报头 + 彩色键帽工具章 */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-lg zine-box-sm overflow-hidden select-none -rotate-3 transition-transform hover:rotate-0">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              className="w-full h-full block"
              aria-hidden="true"
            >
              <rect width="64" height="64" fill="#18181B" />
              <g transform="rotate(-6 32 32)">
                <rect x="13" y="13" width="42" height="42" rx="8" fill="#FF3E7F" />
                <rect x="10" y="10" width="42" height="42" rx="8" fill="#FFFFFF" />
                <rect x="14" y="14" width="16" height="16" rx="3" fill="#FF3E7F" />
                <rect x="32" y="14" width="16" height="16" rx="3" fill="#FFD600" />
                <rect x="14" y="32" width="16" height="16" rx="3" fill="#38BDF8" />
                <rect x="32" y="32" width="16" height="16" rx="3" fill="#18181B" />
                <path d="M36 44 L44 36" stroke="#FFD600" strokeWidth="4" strokeLinecap="round" />
                <circle
                  cx="31"
                  cy="31"
                  r="4.5"
                  fill="#FFFFFF"
                  stroke="#18181B"
                  strokeWidth="2.5"
                />
              </g>
            </svg>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="font-display text-xl sm:text-[26px] leading-none tracking-tight text-zinc-950 drop-shadow-[1.5px_1.5px_0px_#FFD600]">
                {ui.appTitle}
              </h1>
              <span className="inline-block -rotate-3 px-1.5 py-0.5 rounded text-[11px] sm:text-xs leading-none issue-sticker">
                4×4
              </span>
              {puzzle && playType !== 'endless' && (
                <span className="font-mono text-[10px] sm:text-[11px] font-extrabold px-1.5 py-0.5 rounded bg-zinc-950 text-[#FFD600] border border-zinc-950 leading-none">
                  {formatIssueLabel(puzzle.date, lang)}
                </span>
              )}
              {playType === 'endless' && (
                <span className="font-mono text-[10px] sm:text-[11px] font-extrabold px-1.5 py-0.5 rounded bg-[#A3E635] text-zinc-950 border-2 border-zinc-950 leading-none">
                  ∞ {ui.endlessBadge}
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs font-black text-zinc-600 truncate mt-1 flex items-center gap-1">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#FF3E7F] shrink-0" />
              <span className="truncate">{ui.appSubtitle}</span>
            </p>
          </div>
        </div>

        {/* 右侧漫画实体键帽工具栏 */}
        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          <button
            type="button"
            onClick={onOpenHelp}
            title={ui.helpTitle}
            className="p-2 rounded-lg bg-[#FFD600] text-zinc-950 zine-btn"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenStats}
            title={lang === 'en' ? 'Stats & History' : '统计与历史'}
            className="p-2 rounded-lg bg-[#E0F2FE] text-zinc-950 zine-btn"
          >
            <BarChart3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenAchievements}
            title={lang === 'en' ? 'Achievements' : '成就'}
            className="p-2 rounded-lg bg-[#F3E8FF] text-zinc-950 zine-btn"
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
              soundEnabled ? 'bg-[#FFFDF8] text-zinc-950' : 'bg-zinc-200 text-zinc-500'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title={ui.settingsTitle}
            className="p-2 rounded-lg bg-zinc-950 text-white zine-btn"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 第二行：去白框套娃的实体贴纸模式卡 + 刊号选关条（单行不折行） */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pb-1">
        <div
          role="tablist"
          aria-label={lang === 'en' ? 'Game mode' : '游戏模式'}
          className="flex items-center gap-1.5 flex-nowrap shrink-0"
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
                className={`px-2.5 sm:px-3 py-1.5 text-xs whitespace-nowrap mode-sticker ${
                  isCurrent ? 'mode-sticker-active' : 'mode-sticker-idle'
                }`}
              >
                {mt.title}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
          <button
            type="button"
            onClick={onSelectDaily}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-black whitespace-nowrap ${
              playType === 'daily' ? 'stage-pill-daily' : 'stage-pill'
            }`}
          >
            <span>{ui.dailyBtn}</span>
            <span className="hidden sm:inline font-mono text-[11px] opacity-85">{shortToday}</span>
          </button>

          <button
            type="button"
            onClick={onOpenArchive}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-black whitespace-nowrap ${
              playType === 'archive' ? 'stage-pill-archive' : 'stage-pill'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span className={playType === 'archive' ? 'font-mono text-[11px]' : ''}>
              {playType === 'archive' ? shortSelected : ui.archiveBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            title={lang === 'en' ? 'Streak Leaderboard' : '连胜排行榜'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-black whitespace-nowrap stage-pill"
          >
            <Crown className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
            <span>{lang === 'en' ? 'Ranks' : '榜单'}</span>
          </button>

          {endlessUnlocked && (
            <button
              type="button"
              onClick={onStartEndless}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-black whitespace-nowrap ${
                playType === 'endless' ? 'stage-pill-endless' : 'stage-pill'
              }`}
            >
              {playType === 'endless' ? (
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{playType === 'endless' ? ui.endlessNextBtn : ui.endlessBtn}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

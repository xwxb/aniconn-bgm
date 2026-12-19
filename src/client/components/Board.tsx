import {
  ExternalLink,
  Heart,
  Lightbulb,
  RotateCcw,
  Send,
  Share2,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import {
  DIFFICULTY_THEMES,
  MAX_MISTAKES,
  type DifficultyLevel,
  type PuzzleGroup,
  type PuzzleResponse,
  type TileItem,
} from '../../shared/schema';
import type { GameStatus } from '../hooks/useGameState';
import {
  getDifficultyLabel,
  getGroupDisplay,
  getTileDisplayName,
  getTileSubText,
  getTrapHint,
  getUI,
  type Lang,
} from '../utils/i18n';
import { TileCard } from './TileCard';

interface BoardProps {
  lang: Lang;
  puzzle: PuzzleResponse;
  tiles: TileItem[];
  selectedIds: number[];
  hintedIds: number[];
  solvedLevels: DifficultyLevel[];
  mistakesLeft: number;
  hintsLeft: number;
  status: GameStatus;
  shakingIds: number[];
  jumpingIds: number[];
  rejectedId: number | null;
  rejectTick: number;
  maxBumpTick: number;
  shuffling: boolean;
  dealing: boolean;
  hitFlashIds: number[];
  boardEffect: 'thump' | 'shake' | null;
  boardEffectTick: number;
  lostHeartIndex: number | null;
  showCharName: boolean;
  onToggleCharName: () => void;
  onToggleSelect: (id: number) => void;
  onPreviewTile: (tile: TileItem) => void;
  onShuffle: () => void;
  onDeselectAll: () => void;
  onUseHint: () => void;
  onSubmit: () => void;
  onOpenResult: () => void;
  onBgmClick: () => void;
}

export function Board({
  lang,
  puzzle,
  tiles,
  selectedIds,
  hintedIds,
  solvedLevels,
  mistakesLeft,
  hintsLeft,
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
  lostHeartIndex,
  showCharName,
  onToggleCharName,
  onToggleSelect,
  onPreviewTile,
  onShuffle,
  onDeselectAll,
  onUseHint,
  onSubmit,
  onOpenResult,
  onBgmClick,
}: BoardProps) {
  const ui = getUI(lang);
  const visibleGroups: PuzzleGroup[] =
    status === 'playing'
      ? solvedLevels
          .map((lv) => puzzle.groups.find((g) => g.level === lv))
          .filter((g): g is PuzzleGroup => Boolean(g))
      : puzzle.groups;

  const showName = puzzle.mode !== 'character' || showCharName;
  const showSubText = false;

  // 当同时有多组卡片被高亮提示时，按组分配编号与颜色以防混淆
  const HINT_BADGE_COLORS = ['#FFD600', '#A3E635', '#38BDF8', '#D8B4FE'];
  const hintedGroupOrder: DifficultyLevel[] = [];
  for (const id of hintedIds) {
    const t = tiles.find((tile) => tile.id === id);
    if (t && !hintedGroupOrder.includes(t.groupIndex)) {
      hintedGroupOrder.push(t.groupIndex);
    }
  }
  const multiHintActive = hintedGroupOrder.length > 1;

  return (
    <section
      data-fx-tick={boardEffectTick}
      className={`w-full max-w-2xl mx-auto px-3 sm:px-4 pb-6 ${
        boardEffect === 'thump'
          ? 'animate-board-thump'
          : boardEffect === 'shake'
            ? 'animate-board-shake'
            : ''
      }`}
    >
      {puzzle.isFallback && (
        <div className="mb-3 px-3 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 border-2 border-zinc-950 dark:border-amber-400 text-xs font-bold">
          {ui.fallbackNotice}
        </div>
      )}
      {puzzle.isCustomOverride && (
        <div className="mb-3 px-3 py-2 rounded-xl bg-[#FF5C8D] text-zinc-950 zine-box-sm text-xs font-black flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{ui.customOverrideNotice}</span>
        </div>
      )}

      {/* 已解开（或赛后揭晓）的四色横幅 */}
      {visibleGroups.length > 0 && (
        <div className="space-y-2.5 mb-3">
          {visibleGroups.map((group) => {
            const theme = DIFFICULTY_THEMES[group.level];
            const gText = getGroupDisplay(group, lang);
            const trapItems = group.items.filter((i) => i.redHerringHint);
            return (
              <div
                key={group.level}
                className={`relative overflow-hidden rounded-2xl p-3 sm:p-4 zine-box animate-banner-slam ${theme.bgClass}`}
              >
                <div className="absolute inset-0 overflow-hidden pointer-events-none">
                  <div className="w-1/3 h-full bg-gradient-to-r from-transparent via-white/45 to-transparent animate-tile-sheen" />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-black px-2 py-0.5 rounded-md border border-zinc-950 dark:border-transparent ${theme.badgeClass}`}
                  >
                    {gText.dimension} · {getDifficultyLabel(group.level, lang)}
                  </span>
                  <h3 className={`font-display text-base sm:text-lg tracking-tight ${theme.titleClass}`}>
                    {gText.category}
                  </h3>
                </div>

                <p className={`text-xs font-bold mt-1 ${theme.descClass}`}>{gText.description}</p>

                <div
                  className={`grid gap-2 mt-3 ${
                    puzzle.mode === 'character'
                      ? 'grid-cols-2 sm:grid-cols-4'
                      : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {group.items.map((item) => {
                    const itemName = getTileDisplayName(item, lang);
                    const itemSub = getTileSubText(item, lang);
                    const isChar = puzzle.mode === 'character';
                    return (
                      <a
                        key={item.id}
                        href={item.bgmUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={itemName}
                        onClick={onBgmClick}
                        className="group/link flex items-center gap-2.5 p-2 rounded-xl bg-white/95 hover:bg-white dark:bg-zinc-950/80 dark:hover:bg-zinc-900 border-2 border-zinc-950 dark:border-zinc-700 text-zinc-950 dark:text-zinc-100 transition-transform hover:-translate-y-0.5"
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={itemName}
                            referrerPolicy="no-referrer"
                            className={`rounded-lg object-cover border border-zinc-950 shrink-0 ${
                              isChar
                                ? 'w-10 h-10 object-[50%_8%]'
                                : 'w-11 h-14 object-center'
                            }`}
                          />
                        ) : (
                          <div
                            className={`rounded-lg bg-zinc-900 text-white font-black text-xs flex items-center justify-center shrink-0 ${
                              isChar ? 'w-10 h-10' : 'w-11 h-14'
                            }`}
                          >
                            {itemName.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <p
                              className={`text-xs font-black leading-snug text-zinc-950 dark:text-zinc-100 ${
                                isChar ? 'line-clamp-2' : 'line-clamp-2 sm:text-[13px]'
                              }`}
                            >
                              {itemName}
                            </p>
                            <ExternalLink className="w-3 h-3 mt-0.5 shrink-0 opacity-50 group-hover/link:opacity-100" />
                          </div>
                          {itemSub && (
                            <p className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400 truncate mt-0.5">
                              {itemSub}
                            </p>
                          )}
                        </div>
                      </a>
                    );
                  })}
                </div>

                {trapItems.length > 0 && (
                  <p className="mt-2 text-[11px] font-black text-zinc-950 dark:text-zinc-100 bg-white/55 dark:bg-zinc-950/60 border border-zinc-950/30 dark:border-white/20 rounded-lg px-2.5 py-1 inline-block">
                    🎭 {getTileDisplayName(trapItems[0], lang)} — {getTrapHint(trapItems[0], lang)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 棋盘上方极简引导与角色模式开关（固定单行高度，不造成布局跳动） */}
      {tiles.length > 0 && (
        <div className="flex items-center justify-between gap-2 mb-1.5 px-0.5 min-h-[20px]">
          <span className="text-[11px] font-bold text-zinc-400">
            {lang === 'en' ? 'Long-press card to zoom' : '长按卡片可放大'}
          </span>
          {puzzle.mode === 'character' && (
            <div className="inline-flex items-center gap-2.5 shrink-0">
              <label className="inline-flex items-center gap-1 text-[11px] font-black text-zinc-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCharName}
                  onChange={onToggleCharName}
                  className="w-3.5 h-3.5 accent-[#FF5C8D] rounded cursor-pointer"
                />
                <span>{ui.charNameLabel}</span>
              </label>
            </div>
          )}
        </div>
      )}

      {/* 剩余未解开的 4x4 卡片网格 */}
      {tiles.length > 0 && (
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
          {tiles.map((tile, tileIdx) => {
            const isHinted = hintedIds.includes(tile.id);
            const hintOrderIdx = isHinted ? hintedGroupOrder.indexOf(tile.groupIndex) : -1;
            const hintBadgeText =
              isHinted && multiHintActive && hintOrderIdx >= 0
                ? `${ui.hintBadge}${hintOrderIdx + 1}`
                : undefined;
            const hintColorHex =
              isHinted && multiHintActive && hintOrderIdx >= 0
                ? HINT_BADGE_COLORS[hintOrderIdx % HINT_BADGE_COLORS.length]
                : undefined;
            const jumpIdx = jumpingIds.indexOf(tile.id);
            return (
              <TileCard
                key={tile.id}
                lang={lang}
                tile={tile}
                mode={puzzle.mode}
                selected={selectedIds.includes(tile.id)}
                selectionFull={selectedIds.length === 4}
                rejected={rejectedId === tile.id}
                rejectTick={rejectTick}
                hinted={isHinted}
                hintBadgeText={hintBadgeText}
                hintColorHex={hintColorHex}
                shaking={shakingIds.includes(tile.id)}
                jumping={jumpIdx >= 0}
                jumpDelayMs={jumpIdx >= 0 ? jumpIdx * 65 : 0}
                hitFlash={hitFlashIds.includes(tile.id)}
                shuffling={shuffling}
                shuffleDelayMs={(tileIdx % 4) * 28}
                dealing={dealing}
                dealDelayMs={((Math.floor(tileIdx / 4) + (tileIdx % 4)) * 26)}
                showName={showName}
                showSubText={showSubText}
                onToggle={onToggleSelect}
                onPreview={onPreviewTile}
              />
            );
          })}
        </div>
      )}

      {/* 底部状态与主操作栏 */}
      <div className="mt-4 flex flex-col items-center gap-3">
        {status === 'playing' ? (
          <>
            <div className="flex items-center gap-3 px-4 py-1.5 rounded-xl arcade-hud">
              <div className="flex items-center gap-1.5">
                {Array.from({ length: MAX_MISTAKES }).map((_, idx) => {
                  const alive = idx < mistakesLeft;
                  const justLost = lostHeartIndex === idx;
                  return (
                    <Heart
                      key={idx}
                      className={`w-4 h-4 transition-all duration-300 ${
                        justLost
                          ? 'fill-rose-500 text-rose-400 animate-heart-break'
                          : alive
                            ? 'fill-[#FF3E7F] text-[#FF3E7F] scale-100 drop-shadow-[0_0_4px_rgba(255,62,127,0.5)]'
                            : 'fill-zinc-800 text-zinc-700 scale-75'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="w-px h-3.5 bg-zinc-700" aria-hidden="true" />
              <div
                key={`slots-${maxBumpTick}`}
                className={`flex items-center gap-2 ${maxBumpTick > 0 ? 'animate-ready-bump' : ''}`}
              >
                <div className="flex items-center gap-1" aria-hidden="true">
                  {[0, 1, 2, 3].map((slot) => {
                    const filled = slot < selectedIds.length;
                    return (
                      <span
                        key={slot}
                        className={`w-2.5 h-2.5 rounded-[3px] transition-all duration-200 ${
                          filled
                            ? selectedIds.length === 4
                              ? 'bg-[#A3E635] scale-110 shadow-[0_0_6px_rgba(163,230,53,0.7)]'
                              : 'bg-[#FFD600] scale-110'
                            : 'bg-zinc-700 scale-90'
                        }`}
                      />
                    );
                  })}
                </div>
                <span
                  className={`font-mono text-xs font-extrabold transition-colors duration-200 ${
                    selectedIds.length === 4 ? 'text-[#A3E635]' : 'text-zinc-300'
                  }`}
                >
                  {selectedIds.length}/4
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onShuffle}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-white dark:bg-zinc-900 zine-btn"
              >
                <Shuffle
                  className={`w-4 h-4 transition-transform duration-200 ${
                    shuffling ? 'rotate-180 scale-110' : ''
                  }`}
                />
                {ui.shuffleBtn}
              </button>

              <button
                type="button"
                onClick={onDeselectAll}
                disabled={selectedIds.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm bg-white dark:bg-zinc-900 zine-btn"
              >
                <RotateCcw className="w-4 h-4" />
                {ui.deselectBtn}
              </button>

              <button
                type="button"
                onClick={onUseHint}
                disabled={hintsLeft <= 0}
                title={ui.hintTooltip}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm action-hint zine-btn"
              >
                <Lightbulb className="w-4 h-4" />
                {ui.hintBtn(hintsLeft)}
              </button>

              <button
                key={`submit-${selectedIds.length === 4 ? maxBumpTick : 0}`}
                type="button"
                onClick={onSubmit}
                disabled={selectedIds.length !== 4}
                className={`font-display inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-xs sm:text-sm tracking-wide action-submit zine-btn ${
                  selectedIds.length === 4 ? 'submit-ready animate-ready-bump' : ''
                }`}
              >
                <Send className="w-4 h-4" />
                {ui.submitBtn}
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={onOpenResult}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm bg-[#FFD600] text-zinc-950 zine-btn"
          >
            <Share2 className="w-4 h-4" />
            {ui.openResultBtn}
          </button>
        )}
      </div>
    </section>
  );
}

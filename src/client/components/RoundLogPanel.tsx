import { ChevronDown, ChevronUp, ClipboardList, CornerUpLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DIFFICULTY_THEMES,
  type DifficultyLevel,
  type PuzzleResponse,
  type TileItem,
} from '../../shared/schema';
import type { GameStatus } from '../hooks/useGameState';
import { getGroupDisplay, getTileDisplayName, type Lang } from '../utils/i18n';

interface RoundLogPanelProps {
  lang: Lang;
  puzzle: PuzzleResponse;
  guessHistory: DifficultyLevel[][];
  guessTileIds: number[][];
  solvedLevels: DifficultyLevel[];
  status: GameStatus;
  showCharName: boolean;
  variant: 'sidebar' | 'inline';
  onSelectTiles: (tileIds: number[]) => void;
}

type GuessOutcomeKind = 'solved' | 'oneAway' | 'twoTwo' | 'twoAway' | 'fourDiff';

interface ClassifiedGuess {
  attemptNo: number;
  kind: GuessOutcomeKind;
  solvedLevel?: DifficultyLevel;
  tiles: TileItem[];
  unsolvedIds: number[];
}

function classifyGuess(levels: DifficultyLevel[]): {
  kind: GuessOutcomeKind;
  solvedLevel?: DifficultyLevel;
} {
  const counts = new Map<DifficultyLevel, number>();
  for (const lv of levels) {
    counts.set(lv, (counts.get(lv) ?? 0) + 1);
  }
  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  if (sorted[0]?.[1] === 4) {
    return { kind: 'solved', solvedLevel: sorted[0][0] };
  }
  if (sorted[0]?.[1] === 3) {
    return { kind: 'oneAway' };
  }
  if (sorted.length === 2 && sorted[0]?.[1] === 2 && sorted[1]?.[1] === 2) {
    return { kind: 'twoTwo' };
  }
  if (sorted[0]?.[1] === 2) {
    return { kind: 'twoAway' };
  }
  return { kind: 'fourDiff' };
}

function getOutcomeBadge(kind: Exclude<GuessOutcomeKind, 'solved'>, lang: Lang): {
  label: string;
  className: string;
} {
  switch (kind) {
    case 'oneAway':
      return {
        label: lang === 'en' ? '1 Away' : '差 1 个',
        className:
          'bg-[#FFD600] text-zinc-950 border border-zinc-950 shadow-[1.5px_1.5px_0px_#18181B]',
      };
    case 'twoTwo':
      return {
        label: lang === 'en' ? '2 + 2' : '2+2 对半',
        className:
          'bg-[#38BDF8]/25 text-sky-950 dark:bg-sky-900/60 dark:text-sky-100 border border-sky-700/40',
      };
    case 'twoAway':
      return {
        label: lang === 'en' ? '2 Away' : '差 2 个',
        className:
          'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200 border border-zinc-400/50 dark:border-zinc-700',
      };
    case 'fourDiff':
      return {
        label: lang === 'en' ? 'All 4 Diff' : '4 组各 1',
        className:
          'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200 border border-rose-400/50 dark:border-rose-800',
      };
  }
}

export function RoundLogPanel({
  lang,
  puzzle,
  guessHistory,
  guessTileIds,
  solvedLevels,
  status,
  showCharName,
  variant,
  onSelectTiles,
}: RoundLogPanelProps) {
  const [inlineExpanded, setInlineExpanded] = useState(true);

  const tileById = useMemo(() => {
    const map = new Map<number, TileItem>();
    for (const g of puzzle.groups) {
      for (const item of g.items) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [puzzle]);

  const solvedSet = useMemo(() => new Set(solvedLevels), [solvedLevels]);

  const entries = useMemo<ClassifiedGuess[]>(() => {
    const list: ClassifiedGuess[] = [];
    for (let i = 0; i < guessHistory.length; i++) {
      const levels = guessHistory[i];
      const ids = guessTileIds[i] ?? [];
      if (!levels || levels.length !== 4) continue;
      const { kind, solvedLevel } = classifyGuess(levels);
      const tiles = ids
        .map((id) => tileById.get(id))
        .filter((t): t is TileItem => Boolean(t));
      const unsolvedIds = tiles
        .filter((t) => !solvedSet.has(t.groupIndex))
        .map((t) => t.id);
      list.push({
        attemptNo: i + 1,
        kind,
        solvedLevel,
        tiles,
        unsolvedIds,
      });
    }
    return list.reverse();
  }, [guessHistory, guessTileIds, tileById, solvedSet]);

  if (variant === 'inline' && entries.length === 0) {
    return null;
  }

  const isCharMode = puzzle.mode === 'character';
  const hideNames = isCharMode && !showCharName;
  const oneAwayCount = entries.filter((e) => e.kind === 'oneAway').length;

  const listContent =
    entries.length === 0 ? (
      <div className="px-3 py-5 text-center">
        <p className="text-xs font-black text-zinc-500 dark:text-zinc-400">
          {lang === 'en' ? 'No guesses yet' : '暂无提交记录'}
        </p>
        <p className="text-[11px] font-bold text-zinc-400 dark:text-zinc-500 mt-1 leading-relaxed">
          {lang === 'en'
            ? 'Submitted combos and closeness clues will appear here for deduction.'
            : '提交后的组合与「差几个」线索会记在这里，方便排除推理。'}
        </p>
      </div>
    ) : (
      <div className="space-y-2 max-h-[calc(100vh-11rem)] overflow-y-auto pr-0.5">
        {entries.map((entry) => {
          if (entry.kind === 'solved' && entry.solvedLevel !== undefined) {
            const group = puzzle.groups.find((g) => g.level === entry.solvedLevel);
            const theme = DIFFICULTY_THEMES[entry.solvedLevel];
            const title = group ? getGroupDisplay(group, lang).category : '';
            return (
              <div
                key={entry.attemptNo}
                className={`rounded-xl px-2.5 py-2 border-2 border-zinc-950 ${theme.bgClass} text-zinc-950`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-zinc-950 text-white shrink-0">
                    #{entry.attemptNo}
                  </span>
                  <span className="text-xs font-black truncate flex-1">{title}</span>
                  <span className="text-[10px] font-black shrink-0">
                    {lang === 'en' ? 'Solved' : '已解出'}
                  </span>
                </div>
              </div>
            );
          }

          const badge = getOutcomeBadge(
            entry.kind as Exclude<GuessOutcomeKind, 'solved'>,
            lang,
          );
          const canReuse = status === 'playing' && entry.unsolvedIds.length > 0;

          return (
            <div
              key={entry.attemptNo}
              className={`rounded-xl p-2.5 border-2 transition-colors ${
                entry.kind === 'oneAway'
                  ? 'border-zinc-950 bg-amber-50/90 dark:bg-amber-950/25 dark:border-amber-400/70'
                  : 'border-zinc-950/80 dark:border-zinc-700 bg-white dark:bg-zinc-900'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 tabular-nums">
                    #{entry.attemptNo}
                  </span>
                  <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-md ${badge.className}`}>
                    {badge.label}
                  </span>
                </div>
                {canReuse && (
                  <button
                    type="button"
                    onClick={() => onSelectTiles(entry.unsolvedIds)}
                    title={
                      lang === 'en'
                        ? 'Re-select remaining unsolved tiles from this guess'
                        : '回填这组里尚未解出的卡片'
                    }
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black text-zinc-600 dark:text-zinc-300 hover:bg-zinc-950 hover:text-white dark:hover:bg-zinc-100 dark:hover:text-zinc-950 transition-colors shrink-0"
                  >
                    <CornerUpLeft className="w-3 h-3" />
                    <span>{lang === 'en' ? 'Reuse' : '回填'}</span>
                  </button>
                )}
              </div>

              {entry.tiles.length > 0 && (
                <div className={hideNames ? 'grid grid-cols-4 gap-1.5' : 'grid grid-cols-2 gap-1.5'}>
                  {entry.tiles.map((tile) => {
                    const isTileSolved = solvedSet.has(tile.groupIndex);
                    const revealDot = isTileSolved || status !== 'playing';
                    const dotColor = DIFFICULTY_THEMES[tile.groupIndex].colorHex;
                    const displayName = getTileDisplayName(tile, lang);

                    if (hideNames) {
                      return (
                        <div
                          key={tile.id}
                          className={`relative aspect-square rounded-lg overflow-hidden border border-zinc-950/70 dark:border-zinc-600 ${
                            isTileSolved ? 'opacity-45 grayscale-[35%]' : ''
                          }`}
                        >
                          {tile.imageUrl ? (
                            <img
                              src={tile.imageUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-[50%_8%]"
                            />
                          ) : (
                            <div className="w-full h-full bg-zinc-200 dark:bg-zinc-800" />
                          )}
                          {revealDot && (
                            <span
                              className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full border border-zinc-950"
                              style={{ backgroundColor: dotColor }}
                            />
                          )}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={tile.id}
                        title={displayName}
                        className={`flex items-center gap-1.5 px-1.5 py-1 rounded-lg border text-[11px] font-bold min-w-0 ${
                          isTileSolved
                            ? 'bg-zinc-100/80 dark:bg-zinc-800/50 border-zinc-300 dark:border-zinc-700 text-zinc-400 dark:text-zinc-500 line-through'
                            : 'bg-zinc-50 dark:bg-zinc-800/80 border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {tile.imageUrl && (
                          <img
                            src={tile.imageUrl}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            className={`w-5 h-5 rounded object-cover border border-zinc-950/40 shrink-0 ${
                              isCharMode ? 'object-[50%_8%]' : 'object-center'
                            } ${isTileSolved ? 'opacity-50' : ''}`}
                          />
                        )}
                        <span className="truncate flex-1">{displayName}</span>
                        {revealDot && (
                          <span
                            className="w-2 h-2 rounded-full border border-zinc-950/70 shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );

  if (variant === 'sidebar') {
    return (
      <aside className="rounded-2xl bg-white/95 dark:bg-zinc-900/95 p-3 zine-box">
        <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b-2 border-zinc-950/10 dark:border-zinc-800">
          <div className="flex items-center gap-1.5 min-w-0">
            <ClipboardList className="w-4 h-4 text-[#FF5C8D] shrink-0" />
            <h2 className="text-xs font-black tracking-tight text-zinc-950 dark:text-zinc-100">
              {lang === 'en' ? 'Round Log' : '本局记录'}
            </h2>
          </div>
          <span className="text-[11px] font-black px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
            {entries.length}
          </span>
        </div>
        {listContent}
      </aside>
    );
  }

  return (
    <section className="w-full max-w-2xl mx-auto px-3 sm:px-4 pb-5">
      <div className="rounded-2xl bg-white/95 dark:bg-zinc-900/95 p-3 zine-box">
        <button
          type="button"
          onClick={() => setInlineExpanded((v) => !v)}
          className="w-full flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <ClipboardList className="w-4 h-4 text-[#FF5C8D] shrink-0" />
            <span className="text-xs font-black text-zinc-950 dark:text-zinc-100">
              {lang === 'en' ? 'Round Log' : '本局记录'}
            </span>
            <span className="text-[11px] font-black px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
              {entries.length}
            </span>
            {oneAwayCount > 0 && status === 'playing' && (
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-[#FFD600] text-zinc-950 border border-zinc-950">
                {lang === 'en' ? `${oneAwayCount}× 1 Away` : `${oneAwayCount} 次差 1 个`}
              </span>
            )}
          </div>
          {inlineExpanded ? (
            <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
          )}
        </button>
        {inlineExpanded && <div className="mt-2.5">{listContent}</div>}
      </div>
    </section>
  );
}

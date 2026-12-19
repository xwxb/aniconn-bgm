import { Check, Lightbulb } from 'lucide-react';
import { useRef, useState } from 'react';
import type { GameMode, TileItem } from '../../shared/schema';
import { getTileDisplayName, getTileSubText, getUI, type Lang } from '../utils/i18n';

interface TileCardProps {
  lang: Lang;
  tile: TileItem;
  mode: GameMode;
  selected: boolean;
  selectionFull: boolean;
  rejected: boolean;
  rejectTick: number;
  hinted: boolean;
  hintBadgeText?: string;
  hintColorHex?: string;
  shaking: boolean;
  jumping: boolean;
  jumpDelayMs?: number;
  hitFlash?: boolean;
  shuffling?: boolean;
  shuffleDelayMs?: number;
  dealing?: boolean;
  dealDelayMs?: number;
  showName: boolean;
  showSubText: boolean;
  onToggle: (id: number) => void;
  onPreview: (tile: TileItem) => void;
}

const FALLBACK_GRADIENTS = [
  'from-[#FF5C8D] to-[#FF9E6D]',
  'from-[#38BDF8] to-[#818CF8]',
  'from-[#A3E635] to-[#2DD4BF]',
  'from-[#D8B4FE] to-[#F472B6]',
  'from-[#FFD600] to-[#FB923C]',
];

export function TileCard({
  lang,
  tile,
  mode,
  selected,
  selectionFull,
  rejected,
  rejectTick,
  hinted,
  hintBadgeText,
  hintColorHex,
  shaking,
  jumping,
  jumpDelayMs = 0,
  hitFlash = false,
  shuffling = false,
  shuffleDelayMs = 0,
  dealing = false,
  dealDelayMs = 0,
  showName,
  showSubText,
  onToggle,
  onPreview,
}: TileCardProps) {
  const ui = getUI(lang);
  const [imgError, setImgError] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const isPortrait = mode === 'character';
  const gradient = FALLBACK_GRADIENTS[tile.id % FALLBACK_GRADIENTS.length];
  const displayName = getTileDisplayName(tile, lang);
  const displaySubText = getTileSubText(tile, lang);
  const initialChar = displayName.trim().slice(0, 1) || 'B';

  const handlePointerDown = () => {
    longPressedRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      onPreview(tile);
    }, 420);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleClick = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    onToggle(tile.id);
  };

  const animClass = jumping
    ? 'animate-tile-jump'
    : shaking
      ? 'animate-shake'
      : rejected
        ? 'animate-reject-nudge'
        : shuffling
          ? 'animate-shuffle-pop'
          : dealing
            ? 'animate-card-deal'
            : selected
              ? 'animate-tile-select'
              : '';

  const animStyle = jumping
    ? { animationDelay: `${jumpDelayMs}ms` }
    : shuffling
      ? { animationDelay: `${shuffleDelayMs}ms` }
      : dealing
        ? { animationDelay: `${dealDelayMs}ms` }
        : undefined;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerUp={clearLongPress}
      onPointerLeave={clearLongPress}
      onPointerCancel={clearLongPress}
      onContextMenu={(e) => {
        e.preventDefault();
        clearLongPress();
        onPreview(tile);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle(tile.id);
        }
      }}
      style={animStyle}
      className={`group relative overflow-hidden select-none cursor-pointer tile-card aspect-[3/4] sm:aspect-[4/4.6]
        ${
          rejected
            ? 'tile-card-rejected'
            : selected
              ? 'tile-card-selected'
              : hinted
                ? 'tile-card-hinted'
                : ''
        }
        ${selectionFull && !selected && !rejected ? 'tile-card-dimmed' : ''}
        ${animClass}
      `}
    >
      {tile.imageUrl && !imgError ? (
        <img
          src={tile.imageUrl}
          alt={displayName}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover transition-transform duration-300 ease-out ${
            selected ? 'scale-[1.06]' : 'group-hover:scale-105'
          } ${isPortrait ? 'object-[50%_6%]' : 'object-center'}`}
        />
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${gradient} flex items-center justify-center transition-transform duration-300 ${
            selected ? 'scale-[1.05]' : 'group-hover:scale-105'
          }`}
        >
          <span className="text-4xl font-black text-zinc-950/75 select-none">{initialChar}</span>
        </div>
      )}

      {/* 选中时的柔光着色与斜向扫光 */}
      {selected && (
        <>
          <div className="absolute inset-0 bg-[#FF5C8D]/18 pointer-events-none transition-opacity duration-200" />
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/55 to-transparent animate-tile-sheen" />
          </div>
        </>
      )}

      {/* 命中瞬间的极短白色高光闪击（Hit Flash） */}
      {hitFlash && (
        <div className="absolute inset-0 bg-white pointer-events-none animate-hit-flash z-20" />
      )}

      {/* 选满 4 张再点第 5 张时的强视觉拒绝闪烁 */}
      {rejected && (
        <div
          key={rejectTick}
          className="absolute inset-0 bg-rose-500/25 pointer-events-none flex items-center justify-center"
        >
          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black border-2 border-zinc-950 shadow animate-badge-pop">
            4/4
          </span>
        </div>
      )}

      {selected ? (
        <div className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-[#FF5C8D] text-zinc-950 border-2 border-zinc-950 flex items-center justify-center shadow-md animate-badge-pop">
          <Check className="w-3.5 h-3.5 stroke-[3.5]" />
        </div>
      ) : hinted ? (
        <div
          title={ui.hintBadgeTitle}
          style={hintColorHex ? { backgroundColor: hintColorHex } : undefined}
          className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-[#FFD600] text-zinc-950 border-2 border-zinc-950 flex items-center gap-0.5 text-[10px] font-black shadow"
        >
          <Lightbulb className="w-3 h-3" />
          {hintBadgeText ?? ui.hintBadge}
        </div>
      ) : null}

      {(showName || (showSubText && displaySubText)) && (
        <div
          className={`absolute inset-x-0 bottom-0 pt-5 pb-1.5 px-1.5 ${
            selected ? 'tile-caption-selected' : 'tile-caption'
          }`}
        >
          {showName && (
            <p className="text-[10px] sm:text-xs font-black text-white leading-[1.2] line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] text-center">
              {displayName}
            </p>
          )}
          {showSubText && displaySubText && (
            <p className="text-[9px] sm:text-[10px] font-bold text-[#FFD600] truncate text-center mt-0.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
              {displaySubText}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

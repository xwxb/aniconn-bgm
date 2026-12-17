import { Check, Lightbulb, ZoomIn } from 'lucide-react';
import { useRef, useState } from 'react';
import type { GameMode, TileItem } from '../../shared/schema';
import { getTileDisplayName, getTileSubText, getUI, type Lang } from '../utils/i18n';

interface TileCardProps {
  lang: Lang;
  tile: TileItem;
  mode: GameMode;
  selected: boolean;
  hinted: boolean;
  hintBadgeText?: string;
  hintColorHex?: string;
  shaking: boolean;
  jumping: boolean;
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
  hinted,
  hintBadgeText,
  hintColorHex,
  shaking,
  jumping,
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
    }, 480);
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
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle(tile.id);
        }
      }}
      className={`group relative overflow-hidden select-none cursor-pointer transition-all duration-150 tile-card
        ${isPortrait ? 'aspect-[3/4]' : 'aspect-[4/3.1]'}
        ${
          selected
            ? 'tile-card-selected'
            : hinted
              ? 'tile-card-hinted'
              : ''
        }
        ${shaking ? 'animate-shake' : ''}
        ${jumping ? 'animate-tile-jump' : ''}
      `}
    >
      {tile.imageUrl && !imgError ? (
        <img
          src={tile.imageUrl}
          alt={displayName}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${
            isPortrait ? 'object-[50%_6%]' : 'object-center'
          }`}
        />
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${gradient} flex items-center justify-center`}
        >
          <span className="text-4xl font-black text-zinc-950/75 select-none">{initialChar}</span>
        </div>
      )}

      {selected ? (
        <div className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-[#FF5C8D] dark:bg-[#FFD600] text-zinc-950 border-2 border-zinc-950 flex items-center justify-center shadow">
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

      <button
        type="button"
        title={ui.zoomTitle}
        onClick={(e) => {
          e.stopPropagation();
          onPreview(tile);
        }}
        className="absolute top-1.5 right-1.5 w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-zinc-950/70 text-white hover:bg-[#FFD600] hover:text-zinc-950 border border-white/40 flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
      >
        <ZoomIn className="w-3.5 h-3.5" />
      </button>

      {(showName || (showSubText && displaySubText)) && (
        <div
          className={`absolute inset-x-0 bottom-0 py-1.5 px-1.5 ${
            selected ? 'tile-caption-selected' : 'tile-caption'
          }`}
        >
          {showName && (
            <p className="text-[11px] sm:text-xs font-black text-white leading-tight line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] text-center">
              {displayName}
            </p>
          )}
          {showSubText && displaySubText && (
            <p className="text-[10px] font-bold text-[#FFD600] truncate text-center mt-0.5">
              {displaySubText}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

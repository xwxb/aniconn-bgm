import { Check, Copy, Download, Image as ImageIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DIFFICULTY_THEMES,
  MAX_MISTAKES,
  type DifficultyLevel,
  type PuzzleResponse,
  type TileItem,
} from '../../shared/schema';
import type { GameStatus } from '../hooks/useGameState';
import { formatIssueLabel, getVerdictCopy } from '../utils/flavor-copy';
import {
  getDifficultyLabel,
  getGroupDisplay,
  getModeText,
  getTileDisplayName,
  getUI,
  type Lang,
} from '../utils/i18n';

interface SharePosterProps {
  lang: Lang;
  puzzle: PuzzleResponse;
  status: GameStatus;
  mistakesLeft: number;
  solvedLevels: DifficultyLevel[];
  guessHistory: DifficultyLevel[][];
  guessTileIds: number[][];
  shareText: string;
  onShare?: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBadgeCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  bg: string,
  fg: string,
  symbol: string,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#18181B';
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, cx, cy + 0.5);
  ctx.restore();
}

export function SharePoster({
  lang,
  puzzle,
  status,
  mistakesLeft,
  solvedLevels,
  guessHistory,
  guessTileIds,
  shareText,
  onShare,
}: SharePosterProps) {
  const ui = getUI(lang);
  const [includeAnswers, setIncludeAnswers] = useState(false);
  const [posterDataUrl, setPosterDataUrl] = useState<string | null>(null);
  const [copiedImg, setCopiedImg] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [copyHint, setCopyHint] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const canRevealAnswersInShare = solvedLevels.length > 0;

  useEffect(() => {
    let cancelled = false;

    async function renderPoster() {
      const tileMap = new Map<number, TileItem>();
      for (const t of puzzle.shuffledTiles) tileMap.set(t.id, t);

      const hasGuesses = guessTileIds.length > 0;
      const displayRows: Array<{
        label: string;
        tagText: string;
        tagBg: string;
        tileIds: number[];
        levels: DifficultyLevel[];
        impostorIndex: number;
        isHitRow: boolean;
      }> = [];

      if (hasGuesses) {
        for (let r = 0; r < guessTileIds.length; r++) {
          const tileIds = guessTileIds[r];
          const levels = guessHistory[r] ?? [];
          const counts = new Map<DifficultyLevel, number>();
          for (const lv of levels) counts.set(lv, (counts.get(lv) ?? 0) + 1);
          const maxSame = Math.max(...Array.from(counts.values()), 0);
          let impostorIndex = -1;
          if (maxSame === 3) {
            const majorityLevel = Array.from(counts.entries()).find(([, c]) => c === 3)?.[0];
            impostorIndex = levels.findIndex((lv) => lv !== majorityLevel);
          }

          displayRows.push({
            label: `R${r + 1}`,
            tagText:
              maxSame === 4
                ? ui.posterTagHit
                : maxSame === 3
                  ? ui.posterTagOneAway
                  : maxSame === 1
                    ? ui.posterTagDodge
                    : ui.posterTagMiss,
            tagBg:
              maxSame === 4
                ? '#A3E635'
                : maxSame === 3
                  ? '#FFD600'
                  : maxSame === 1
                    ? '#F472B6'
                    : '#E4E4E7',
            tileIds,
            levels,
            impostorIndex,
            isHitRow: maxSame === 4,
          });
        }
      } else {
        for (const group of puzzle.groups) {
          displayRows.push({
            label: `G${group.level + 1}`,
            tagText:
              lang === 'en'
                ? getDifficultyLabel(group.level, lang).slice(0, 4).toUpperCase()
                : getDifficultyLabel(group.level, lang).slice(0, 2),
            tagBg: DIFFICULTY_THEMES[group.level].colorHex,
            tileIds: group.items.map((i) => i.id),
            levels: [group.level, group.level, group.level, group.level],
            impostorIndex: -1,
            isHitRow: false,
          });
        }
      }

      const rows = displayRows.length;
      const width = 680;
      const pad = 26;
      const headerH = 112;
      const tileW = 128;
      const tileH = puzzle.mode === 'character' ? 148 : 108;
      const rowGap = 14;
      const tileGap = 10;
      const gridH = rows * (tileH + rowGap) - rowGap;
      const answerSectionH =
        includeAnswers && canRevealAnswersInShare ? 30 + solvedLevels.length * 36 : 0;
      const footerH = 42;
      const height =
        pad * 2 + headerH + gridH + (answerSectionH > 0 ? answerSectionH + 16 : 0) + footerH;

      const dpr = 2;
      const canvas = canvasRef.current ?? document.createElement('canvas');
      canvasRef.current = canvas;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(dpr, dpr);

      // 1. 纸感背景 + 漫画网点
      ctx.fillStyle = '#FAF8F5';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = 'rgba(24,24,27,0.085)';
      for (let gx = 12; gx < width; gx += 18) {
        for (let gy = 12; gy < height; gy += 18) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.lineWidth = 4;
      ctx.strokeStyle = '#18181B';
      roundRectPath(ctx, 10, 10, width - 20, height - 20, 18);
      ctx.stroke();

      // 2. 报头
      const modeName = getModeText(puzzle.mode, lang).title;

      ctx.fillStyle = '#18181B';
      roundRectPath(ctx, pad + 3, pad + 3, 46, 46, 10);
      ctx.fill();
      const brandLogo = await loadImage("data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2064%2064%22%20width=%2264%22%20height=%2264%22%3E%20%3Crect%20width=%2264%22%20height=%2264%22%20fill=%22%231E1B24%22/%3E%20%3Cg%20transform=%22rotate(-7%2032%2032)%22%3E%20%3Crect%20x=%2213%22%20y=%2213%22%20width=%2242%22%20height=%2242%22%20rx=%229%22%20fill=%22%23FF4F2B%22/%3E%20%3Crect%20x=%2210%22%20y=%2210%22%20width=%2242%22%20height=%2242%22%20rx=%229%22%20fill=%22%23FFFFFF%22/%3E%20%3Crect%20x=%2214%22%20y=%2214%22%20width=%2216%22%20height=%2216%22%20rx=%223%22%20fill=%22%23FF2E63%22/%3E%20%3Crect%20x=%2232%22%20y=%2214%22%20width=%2216%22%20height=%2216%22%20rx=%223%22%20fill=%22%23FFE600%22/%3E%20%3Crect%20x=%2214%22%20y=%2232%22%20width=%2216%22%20height=%2216%22%20rx=%223%22%20fill=%22%2300D2FF%22/%3E%20%3Crect%20x=%2232%22%20y=%2232%22%20width=%2216%22%20height=%2216%22%20rx=%223%22%20fill=%22%231E1B24%22/%3E%20%3Cpath%20d=%22M36%2044%20L44%2036%22%20stroke=%22%23FFE600%22%20stroke-width=%224%22%20stroke-linecap=%22round%22/%3E%20%3Ccircle%20cx=%2231%22%20cy=%2231%22%20r=%224.5%22%20fill=%22%23FFFFFF%22%20stroke=%22%231E1B24%22%20stroke-width=%222.5%22/%3E%20%3C/g%3E%20%3C/svg%3E");
      ctx.save();
      roundRectPath(ctx, pad, pad, 46, 46, 10);
      ctx.clip();
      if (brandLogo) {
        ctx.drawImage(brandLogo, pad, pad, 46, 46);
      } else {
        ctx.fillStyle = '#1E1B24';
        ctx.fillRect(pad, pad, 46, 46);
      }
      ctx.restore();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#18181B';
      roundRectPath(ctx, pad, pad, 46, 46, 10);
      ctx.stroke();
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'left';
      ctx.fillStyle = '#18181B';
      ctx.font =
        lang === 'en'
          ? '900 19px system-ui, -apple-system, sans-serif'
          : '900 22px system-ui, -apple-system, "PingFang SC", sans-serif';
      const issueTitle =
        puzzle.playType === 'endless'
          ? `${ui.appTitle} · ${modeName}`
          : `${ui.appTitle} · ${formatIssueLabel(puzzle.date, lang)}`;
      ctx.fillText(issueTitle, pad + 58, pad + 16);

      const heartsStr =
        '♥'.repeat(mistakesLeft) + '♡'.repeat(Math.max(0, MAX_MISTAKES - mistakesLeft));
      ctx.fillStyle = '#52525B';
      ctx.font = '800 13px system-ui, -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(
        `${modeName}  ·  ${heartsStr}  ·  ${ui.posterSolvedSummary(solvedLevels.length)}`,
        pad + 58,
        pad + 40,
      );

      const verdict =
        status !== 'playing'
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

      if (verdict) {
        const badgeText =
          status === 'won' ? verdict.badge : ui.posterSolvedBadge(solvedLevels.length);
        const badgeBg =
          verdict.tone === 'perfect'
            ? '#FFD600'
            : verdict.tone === 'win' || verdict.tone === 'clutch'
              ? '#A3E635'
              : verdict.tone === 'near'
                ? '#38BDF8'
                : '#E4E4E7';
        ctx.fillStyle = '#18181B';
        roundRectPath(ctx, width - pad - 130 + 3, pad + 6 + 3, 130, 36, 10);
        ctx.fill();
        ctx.fillStyle = badgeBg;
        roundRectPath(ctx, width - pad - 130, pad + 6, 130, 36, 10);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#18181B';
        ctx.stroke();
        ctx.fillStyle = '#18181B';
        ctx.font = '900 13px system-ui, "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, width - pad - 65, pad + 25);
      }

      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, pad + 66);
      ctx.lineTo(width - pad, pad + 66);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#18181B';
      ctx.font = '900 13px system-ui, "PingFang SC", sans-serif';
      ctx.fillText(
        hasGuesses ? ui.posterGridTitleGuesses : ui.posterGridTitleOverview,
        pad,
        pad + 90,
      );

      // 3. 并发加载图片
      const uniqueUrls = new Set<string>();
      for (const row of displayRows) {
        for (const id of row.tileIds) {
          const t = tileMap.get(id);
          if (t?.imageUrl) uniqueUrls.add(t.imageUrl);
        }
      }
      const loadedImgs = new Map<string, HTMLImageElement | null>();
      await Promise.all(
        Array.from(uniqueUrls).map(async (u) => {
          loadedImgs.set(u, await loadImage(u));
        }),
      );
      if (cancelled) return;

      // 4. 绘制缩略图与命中/内鬼角标
      let curY = pad + headerH;
      for (const row of displayRows) {
        ctx.fillStyle = '#18181B';
        roundRectPath(ctx, pad + 2, curY + tileH / 2 - 24 + 2, 52, 48, 8);
        ctx.fill();
        ctx.fillStyle = row.tagBg;
        roundRectPath(ctx, pad, curY + tileH / 2 - 24, 52, 48, 8);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#18181B';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#18181B';
        ctx.font = '900 11px system-ui, sans-serif';
        ctx.fillText(row.label, pad + 26, curY + tileH / 2 - 9);
        ctx.font = '900 10px system-ui, "PingFang SC", sans-serif';
        ctx.fillText(row.tagText, pad + 26, curY + tileH / 2 + 9);

        const startX = pad + 64;
        for (let c = 0; c < 4; c++) {
          const tile = tileMap.get(row.tileIds[c]);
          const lv = row.levels[c] ?? 0;
          const theme = DIFFICULTY_THEMES[lv];
          const x = startX + c * (tileW + tileGap);
          const y = curY;

          ctx.fillStyle = '#18181B';
          roundRectPath(ctx, x + 3, y + 3, tileW, tileH, 10);
          ctx.fill();

          ctx.fillStyle = theme.colorHex;
          roundRectPath(ctx, x, y, tileW, tileH, 10);
          ctx.fill();

          const inset = row.isHitRow ? 6 : 5;
          const ix = x + inset;
          const iy = y + inset;
          const iw = tileW - inset * 2;
          const ih = tileH - inset * 2;

          ctx.save();
          roundRectPath(ctx, ix, iy, iw, ih, 6);
          ctx.clip();

          const rawName = tile ? getTileDisplayName(tile, lang) : '';
          const img = tile?.imageUrl ? loadedImgs.get(tile.imageUrl) : null;
          if (img && img.naturalWidth > 0) {
            const scale = Math.max(iw / img.naturalWidth, ih / img.naturalHeight);
            const dw = img.naturalWidth * scale;
            const dh = img.naturalHeight * scale;
            const dx = ix + (iw - dw) / 2;
            const dy =
              puzzle.mode === 'character'
                ? iy + Math.min(0, (ih - dh) * 0.06)
                : iy + (ih - dh) / 2;
            ctx.drawImage(img, dx, dy, dw, dh);
          } else {
            ctx.fillStyle = '#27272A';
            ctx.fillRect(ix, iy, iw, ih);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '900 28px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText((rawName || '?').slice(0, 1), ix + iw / 2, iy + ih / 2 - 6);
          }

          ctx.fillStyle = 'rgba(24, 24, 27, 0.9)';
          ctx.fillRect(ix, iy + ih - 24, iw, 24);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 11px system-ui, "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          const clipped = rawName.length > 9 ? `${rawName.slice(0, 8)}…` : rawName;
          ctx.fillText(clipped, ix + iw / 2, iy + ih - 12);
          ctx.restore();

          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#18181B';
          roundRectPath(ctx, x, y, tileW, tileH, 10);
          ctx.stroke();

          if (row.isHitRow) {
            drawBadgeCircle(ctx, x + tileW - 14, y + 14, 10, '#A3E635', '#18181B', '✓');
          } else if (row.impostorIndex === c) {
            drawBadgeCircle(ctx, x + tileW - 14, y + 14, 10, '#FF5C8D', '#18181B', '✕');
          }
        }

        curY += tileH + rowGap;
      }

      // 5. 可选：附带已破译的答案分类名
      if (includeAnswers && canRevealAnswersInShare) {
        curY += 8;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#18181B';
        ctx.font = '900 13px system-ui, "PingFang SC", sans-serif';
        ctx.fillText(ui.posterSolvedCategories, pad, curY + 12);
        curY += 24;

        const solvedSet = new Set(solvedLevels);
        for (const group of puzzle.groups.filter((g) => solvedSet.has(g.level))) {
          const theme = DIFFICULTY_THEMES[group.level];
          const gText = getGroupDisplay(group, lang);
          ctx.fillStyle = theme.colorHex;
          roundRectPath(ctx, pad, curY, width - pad * 2, 28, 8);
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#18181B';
          ctx.stroke();

          ctx.fillStyle = '#18181B';
          ctx.font = '900 12px system-ui, "PingFang SC", sans-serif';
          ctx.fillText(`[${gText.dimension}] ${gText.category}`, pad + 10, curY + 15);
          curY += 36;
        }
      }

      // 6. 底部落款
      ctx.textAlign = 'center';
      ctx.fillStyle = '#71717A';
      ctx.font = '700 11px system-ui, "PingFang SC", sans-serif';
      ctx.fillText(ui.posterFooter, width / 2, height - 23);

      try {
        setPosterDataUrl(canvas.toDataURL('image/png'));
      } catch {
        setPosterDataUrl(null);
      }
    }

    void renderPoster();
    return () => {
      cancelled = true;
    };
  }, [
    lang,
    ui,
    puzzle,
    status,
    mistakesLeft,
    solvedLevels,
    guessHistory,
    guessTileIds,
    includeAnswers,
    canRevealAnswersInShare,
  ]);

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setCopyHint(null);
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('clipboard-image-unsupported');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedImg(true);
      onShare?.();
      window.setTimeout(() => setCopiedImg(false), 2200);
    } catch {
      setCopyHint(ui.posterCopyBlocked);
    }
  };

  const handleDownloadPng = () => {
    if (!posterDataUrl) return;
    const a = document.createElement('a');
    a.href = posterDataUrl;
    a.download = `bangumi-16-${puzzle.mode}-${puzzle.date}.png`;
    a.click();
    onShare?.();
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedText(true);
    window.setTimeout(() => setCopiedText(false), 2000);
  };

  return (
    <div className="space-y-3">
      {canRevealAnswersInShare && (
        <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-zinc-800 border-2 border-zinc-950 dark:border-zinc-600 text-xs font-black cursor-pointer">
          <span>{ui.posterIncludeAnswers}</span>
          <input
            type="checkbox"
            checked={includeAnswers}
            onChange={(e) => setIncludeAnswers(e.target.checked)}
            className="w-4 h-4 accent-[#FF5C8D] cursor-pointer"
          />
        </label>
      )}

      <div className="rounded-xl overflow-hidden border-2 border-zinc-950 dark:border-zinc-100 bg-zinc-100 dark:bg-zinc-950">
        {posterDataUrl ? (
          <img src={posterDataUrl} alt={ui.posterAlt} className="w-full h-auto block" />
        ) : (
          <div className="py-10 text-center text-xs font-bold text-zinc-500">
            {ui.posterRendering}
          </div>
        )}
      </div>

      {copyHint && (
        <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/50 px-2.5 py-1.5 rounded-lg">
          {copyHint}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleCopyImage()}
          disabled={!posterDataUrl}
          className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm bg-[#FF5C8D] text-zinc-950 zine-btn"
        >
          {copiedImg ? <Check className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
          {copiedImg ? ui.posterCopiedImg : ui.posterCopyImg}
        </button>

        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={!posterDataUrl}
          className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm bg-[#FFD600] text-zinc-950 zine-btn"
        >
          <Download className="w-4 h-4" />
          {ui.posterDownloadPng}
        </button>
      </div>

      {guessHistory.length > 0 && (
        <button
          type="button"
          onClick={() => void handleCopyText()}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs bg-white dark:bg-zinc-800 zine-btn"
        >
          {copiedText ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedText ? ui.posterCopiedText : ui.posterCopyText}
        </button>
      )}
    </div>
  );
}

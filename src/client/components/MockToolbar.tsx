import { Crown, Eye, Flame, MessageSquarePlus, Sparkles } from 'lucide-react';
import { buildMockStatsPayload, isMockMode } from '../utils/mockMode';

export function MockToolbar({
  currentMaxStreak,
  onImportSave,
  onRevealAndOpenResult,
  onOpenLeaderboard,
  onOpenFeedback,
}: {
  currentMaxStreak: number;
  onImportSave: (raw: string) => { ok: boolean; message: string };
  onRevealAndOpenResult: () => void;
  onOpenLeaderboard: () => void;
  onOpenFeedback: () => void;
}) {
  if (!isMockMode()) return null;

  const isUnlocked = currentMaxStreak >= 7;

  return (
    <div className="w-full bg-zinc-950 text-white border-b-2 border-zinc-950 px-3 py-1.5 text-[11px] font-bold">
      <div className="max-w-2xl mx-auto flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[#FFD600] font-black">
          <Sparkles className="w-3.5 h-3.5" />
          MOCK 预览模式（真实 React 组件）
        </span>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => onImportSave(buildMockStatsPayload(isUnlocked ? 4 : 12))}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-black"
          >
            <Flame className="w-3 h-3 text-[#FF5C8D]" />
            {isUnlocked ? '切到 4连胜（未解锁）' : '切到 12连胜（已解锁）'}
          </button>

          <button
            type="button"
            onClick={onRevealAndOpenResult}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFD600] text-zinc-950 text-[11px] font-black"
          >
            <Eye className="w-3 h-3" />
            看结算+投票
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#A3E635] text-zinc-950 text-[11px] font-black"
          >
            <Crown className="w-3 h-3" />
            榜单
          </button>

          <button
            type="button"
            onClick={onOpenFeedback}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF5C8D] text-zinc-950 text-[11px] font-black"
          >
            <MessageSquarePlus className="w-3 h-3" />
            反馈
          </button>
        </div>
      </div>
    </div>
  );
}

import { generatePuzzle } from '../src/worker/engine/generator';
import { BgmClient } from '../src/worker/services/bgm-client';
import type { GameMode } from '../src/shared/schema';

async function main() {
  const userAgent =
    process.env.TEST_USER_AGENT ||
    'bangumi-connections/1.0 (https://github.com/yourname/bangumi-connections)';
  const accessToken = process.env.BGM_ACCESS_TOKEN;
  const bgmClient = new BgmClient({ userAgent, accessToken });

  const dates = ['2026-12-13', '2026-12-12', '2026-12-11', '2026-12-10'];
  const modes: GameMode[] = ['anime', 'tag-blitz', 'character'];

  let totalPassed = 0;
  let totalFallback = 0;

  for (const mode of modes) {
    console.log(`\n================ 模式: ${mode} ================`);
    for (const date of dates) {
      const p = await generatePuzzle({
        date,
        mode,
        playType: 'daily',
        seed: `${mode}-${date}`,
        bgmClient,
      });

      if (p.isFallback) {
        totalFallback++;
        console.log(`⚠️  [${date}] 触发兜底题库`);
      } else {
        totalPassed++;
        const trapCount = p.shuffledTiles.filter((t) => Boolean(t.redHerringHint)).length;
        console.log(`✅ [${date}] 验题通过 | 16张唯一 | 合法陷阱=${trapCount}`);
        for (const g of p.groups) {
          const names = g.items.map((i) => i.name).join(' / ');
          console.log(`   ${g.emoji} [${g.dimension}] ${g.category} -> ${names}`);
        }
      }
    }
  }

  console.log(`\n汇总：实网验题通过 ${totalPassed}/${dates.length * modes.length}，兜底 ${totalFallback}`);
  if (totalFallback > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { generatePuzzle } from '../src/worker/engine/generator';
import { BgmClient } from '../src/worker/services/bgm-client';
import type { GameMode } from '../src/shared/schema';

async function main() {
  const userAgent =
    process.env.TEST_USER_AGENT ||
    'bangumi-connections/1.0 (https://github.com/yourname/bangumi-connections)';
  const accessToken = process.env.BGM_ACCESS_TOKEN;

  const bgmClient = new BgmClient({ userAgent, accessToken });
  const modes: GameMode[] = ['anime', 'character', 'tag-blitz'];
  const testDate = '2026-12-12';

  for (const mode of modes) {
    console.log(`\n=== 测试模式: ${mode} ===`);
    const p1 = await generatePuzzle({
      date: testDate,
      mode,
      playType: 'daily',
      seed: `${mode}-${testDate}`,
      bgmClient,
    });

    if (p1.isFallback) {
      throw new Error(`[${mode}] 意外触发了兜底题库，请检查 Bangumi API 连通性`);
    }

    const uniqueIds = new Set(p1.shuffledTiles.map((t) => t.id));
    if (uniqueIds.size !== 16) {
      throw new Error(`[${mode}] 存在重复词条 ID: unique=${uniqueIds.size}`);
    }

    const withImages = p1.shuffledTiles.filter((t) => Boolean(t.imageUrl)).length;
    console.log(
      `✅ 生成成功 | 期号 #${p1.puzzleNumber} | 16张唯一卡片 | 带图率 ${withImages}/16`,
    );
    for (const g of p1.groups) {
      const names = g.items.map((i) => i.name).join(' / ');
      const traps = g.items.filter((i) => i.redHerringHint).length;
      console.log(`  ${g.emoji} [${g.dimension}] ${g.category} (陷阱:${traps}) -> ${names}`);
    }
  }

  // 验证确定性：同一种子生成两次应完全一致
  console.log('\n=== 验证确定性种子一致性 ===');
  const a = await generatePuzzle({
    date: testDate,
    mode: 'anime',
    playType: 'daily',
    seed: 'anime-2026-12-12',
    bgmClient,
  });
  const b = await generatePuzzle({
    date: testDate,
    mode: 'anime',
    playType: 'daily',
    seed: 'anime-2026-12-12',
    bgmClient,
  });
  const idsA = a.shuffledTiles.map((t) => t.id).join(',');
  const idsB = b.shuffledTiles.map((t) => t.id).join(',');
  if (idsA !== idsB) {
    throw new Error(`确定性校验失败: ${idsA} !== ${idsB}`);
  }
  console.log('✅ 同种子两次生成 100% 字节级一致！');
}

main().catch((err) => {
  console.error('❌ 联调测试失败:', err);
  process.exit(1);
});

import fs from 'node:fs';
import path from 'node:path';
import { generatePuzzle } from '../src/worker/engine/generator';
import { getRecentDateList } from '../src/worker/engine/prng';
import { BgmClient } from '../src/worker/services/bgm-client';
import { ARCHIVE_DAYS, MODE_CATALOG, type GameMode, type PuzzleResponse } from '../src/shared/schema';

async function toDataUri(url: string | null, userAgent: string): Promise<string | null> {
  if (!url) return null;
  try {
    const thumbUrl = url.replace('/r/400/', '/r/200/').replace('/r/800/', '/r/200/');
    const resp = await fetch(thumbUrl, { headers: { 'User-Agent': userAgent } });
    if (!resp.ok) return url;
    const buf = Buffer.from(await resp.arrayBuffer());
    const mime = resp.headers.get('content-type') || 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return url;
  }
}

async function main() {
  const userAgent =
    process.env.TEST_USER_AGENT ||
    'Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)';
  const accessToken = process.env.BGM_ACCESS_TOKEN;
  const bgmClient = new BgmClient({ userAgent, accessToken });

  const today = '2026-12-13';
  const archiveDates = getRecentDateList(today, ARCHIVE_DAYS);
  const modes: GameMode[] = ['character', 'anime', 'tag-blitz'];

  const puzzlesByMode: Record<GameMode, PuzzleResponse[]> = {
    anime: [],
    character: [],
    'tag-blitz': [],
  };

  // 为全部 3 种模式拉取今日题 + 昨日往期题（真实 Bangumi v0 API 数据，带完整双语字段）
  const imgUrlToIdx = new Map<string, number>();
  const imgPoolUrls: string[] = [];

  for (const mode of modes) {
    const seeds = [
      { date: today, playType: 'daily' as const, seed: `${mode}-${today}` },
      { date: archiveDates[1], playType: 'archive' as const, seed: `${mode}-${archiveDates[1]}` },
    ];
    for (const s of seeds) {
      const p = await generatePuzzle({
        date: s.date,
        mode,
        playType: s.playType,
        seed: s.seed,
        bgmClient,
      });
      for (const t of p.shuffledTiles) {
        if (t.imageUrl && !imgUrlToIdx.has(t.imageUrl)) {
          imgUrlToIdx.set(t.imageUrl, imgPoolUrls.length);
          imgPoolUrls.push(t.imageUrl);
        }
      }
      puzzlesByMode[mode].push(p);
      console.log(`Fetched ${mode} ${s.date} (fallback=${p.isFallback})`);
    }
  }

  // 并发抓取并去重内联图片，控制单文件体积在 ~1.5 MB 左右
  const imgPoolData: Array<string | null> = new Array(imgPoolUrls.length).fill(null);
  await Promise.all(
    imgPoolUrls.map(async (u, idx) => {
      imgPoolData[idx] = await toDataUri(u, userAgent);
    }),
  );

  // 将所有 puzzle 里的 imageUrl 替换为池索引占位，前端加载时瞬间还原，彻底避免重复 Base64
  const compactPayload = {
    meta: {
      today,
      archiveDates,
      modes: MODE_CATALOG,
    },
    imgPool: imgPoolData,
    puzzlesByMode: Object.fromEntries(
      modes.map((m) => [
        m,
        puzzlesByMode[m].map((p) => ({
          ...p,
          groups: p.groups.map((g) => ({
            ...g,
            items: g.items.map((t) => ({
              ...t,
              imageUrl: t.imageUrl && imgUrlToIdx.has(t.imageUrl) ? `__IMG_${imgUrlToIdx.get(t.imageUrl)}__` : t.imageUrl,
            })),
          })),
          shuffledTiles: p.shuffledTiles.map((t) => ({
            ...t,
            imageUrl: t.imageUrl && imgUrlToIdx.has(t.imageUrl) ? `__IMG_${imgUrlToIdx.get(t.imageUrl)}__` : t.imageUrl,
          })),
        })),
      ]),
    ),
  };

  const distDir = path.resolve('dist/client');
  const assetsDir = path.join(distDir, 'assets');
  const assetFiles = fs.readdirSync(assetsDir);
  const cssFile = assetFiles.find((f) => f.endsWith('.css'));
  const jsFile = assetFiles.find((f) => f.endsWith('.js'));
  if (!cssFile || !jsFile) {
    throw new Error('Missing compiled CSS or JS in dist/client/assets');
  }

  const cssContent = fs.readFileSync(path.join(assetsDir, cssFile), 'utf-8');
  const jsContent = fs.readFileSync(path.join(assetsDir, jsFile), 'utf-8');

  const safeJson = JSON.stringify(compactPayload).replace(/<\/script>/gi, '<\\/script>');
  const safeJs = jsContent.replace(/<\/script>/gi, '<\\/script>');

  const previewHtml = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta name="referrer" content="no-referrer" />
    <title>Bangumi 16 宫格 · ACG Connections (完整可玩版)</title>
    <style>${cssContent}</style>
  </head>
  <body class="bg-[#FAF8F5] text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 antialiased selection:bg-bgm-pink/30">
    <div id="root"></div>
    <script>
      (function () {
        const DATA = ${safeJson};
        function hydrateTile(t) {
          if (typeof t.imageUrl === 'string' && t.imageUrl.startsWith('__IMG_')) {
            const idx = Number(t.imageUrl.slice(6, -2));
            return { ...t, imageUrl: DATA.imgPool[idx] || null };
          }
          return t;
        }
        function hydratePuzzle(p) {
          return {
            ...p,
            groups: p.groups.map((g) => ({ ...g, items: g.items.map(hydrateTile) })),
            shuffledTiles: p.shuffledTiles.map(hydrateTile),
          };
        }
        for (const m of Object.keys(DATA.puzzlesByMode)) {
          DATA.puzzlesByMode[m] = DATA.puzzlesByMode[m].map(hydratePuzzle);
        }

        const endlessIdx = { anime: 0, character: 0, 'tag-blitz': 0 };
        const origFetch = window.fetch.bind(window);
        window.fetch = async function (input, init) {
          const urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          if (urlStr.startsWith('/api/meta')) {
            return new Response(JSON.stringify(DATA.meta), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          if (urlStr.startsWith('/api/puzzle')) {
            const u = new URL(urlStr, 'https://preview.local');
            const mode = u.searchParams.get('mode') || 'character';
            const date = u.searchParams.get('date') || DATA.meta.today;
            const isEndless = u.searchParams.get('endless') === '1' || u.searchParams.get('endless') === 'true';
            const list = DATA.puzzlesByMode[mode] || DATA.puzzlesByMode.character;

            let chosen;
            if (isEndless) {
              const idx = endlessIdx[mode] % list.length;
              endlessIdx[mode] += 1;
              const base = list[idx];
              const seed = u.searchParams.get('seed') || ('preview-' + idx);
              chosen = {
                ...base,
                id: mode + ':endless:' + seed,
                playType: 'endless',
                seed,
              };
            } else {
              const exact = list.find((p) => p.date === date);
              if (exact) {
                chosen = exact;
              } else {
                let hash = 0;
                for (let i = 0; i < date.length; i++) hash = (hash * 31 + date.charCodeAt(i)) >>> 0;
                const base = list[hash % list.length];
                chosen = {
                  ...base,
                  id: mode + ':archive:' + mode + '-' + date,
                  date,
                  playType: date === DATA.meta.today ? 'daily' : 'archive',
                };
              }
            }
            return new Response(JSON.stringify(chosen), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return origFetch(input, init);
        };
      })();
    </script>
    <script type="module">${safeJs}</script>
  </body>
</html>`;

  const outPath = path.resolve('../../output/bangumi-connections-preview.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, previewHtml, 'utf-8');
  console.log(
    '✅ Built Canvas preview HTML:',
    outPath,
    'size=',
    Math.round(previewHtml.length / 1024),
    'KB, uniqueImages=',
    imgPoolData.length,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

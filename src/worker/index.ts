import { Hono } from 'hono';
import { z } from 'zod';
import {
  ARCHIVE_DAYS,
  GameModeSchema,
  MODE_CATALOG,
  PuzzleResponseSchema,
  type PlayType,
} from '../shared/schema';
import { generatePuzzle } from './engine/generator';
import { getChinaDateString, getRecentDateList, isValidArchiveDate } from './engine/prng';
import { BgmClient } from './services/bgm-client';

export interface WorkerBindings {
  ASSETS: Fetcher;
  BGM_USER_AGENT?: string;
  BGM_ACCESS_TOKEN?: string;
  CUSTOM_OVERRIDE_URL?: string;
}

const PuzzleQuerySchema = z.object({
  mode: GameModeSchema.default('anime'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endless: z.enum(['1', 'true', '0', 'false']).optional(),
  seed: z.string().max(64).optional(),
});

const app = new Hono<{ Bindings: WorkerBindings }>();

/**
 * 尝试从外部 CUSTOM_OVERRIDE_URL 加载特殊日期的自定义整活题库
 */
async function tryFetchCustomOverride(
  overrideUrl: string | undefined,
  date: string,
  mode: string,
): Promise<z.infer<typeof PuzzleResponseSchema> | null> {
  if (!overrideUrl || !overrideUrl.startsWith('http')) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const resp = await fetch(overrideUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;

    const json = (await resp.json()) as Record<string, unknown>;
    const key = `${date}:${mode}`;
    const raw = json[key];
    if (!raw) return null;

    const parsed = PuzzleResponseSchema.safeParse({
      ...(raw as Record<string, unknown>),
      isCustomOverride: true,
    });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

app.get('/api/health', (c) => {
  return c.json({
    ok: true,
    today: getChinaDateString(),
    hasToken: Boolean(c.env.BGM_ACCESS_TOKEN),
    timestamp: new Date().toISOString(),
  });
});

/**
 * 返回今日东八区日期、过去 14 天回溯日期列表与模式目录
 */
app.get('/api/meta', (c) => {
  const today = getChinaDateString();
  return c.json(
    {
      today,
      archiveDates: getRecentDateList(today, ARCHIVE_DAYS),
      modes: MODE_CATALOG,
    },
    200,
    { 'Cache-Control': 'public, max-age=300' },
  );
});

/**
 * 核心出题接口：
 * - 每日一题：GET /api/puzzle?mode=anime
 * - 往期回溯：GET /api/puzzle?mode=character&date=2026-12-08
 * - 无限练习：GET /api/puzzle?mode=tag-blitz&endless=1&seed=abc123
 */
app.get('/api/puzzle', async (c) => {
  const parsed = PuzzleQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    return c.json({ error: '请求参数不合法', details: parsed.error.flatten() }, 400);
  }

  const { mode, endless, seed: customSeed } = parsed.data;
  const today = getChinaDateString();
  const isEndless = endless === '1' || endless === 'true';

  let targetDate = today;
  let playType: PlayType = 'daily';

  if (isEndless) {
    playType = 'endless';
  } else if (parsed.data.date && parsed.data.date !== today) {
    if (!isValidArchiveDate(parsed.data.date, today, 30)) {
      return c.json({ error: '仅支持查询今天及过去 30 天内的往期题目' }, 400);
    }
    targetDate = parsed.data.date;
    playType = 'archive';
  }

  const effectiveSeed = isEndless
    ? `${mode}-endless-${customSeed || crypto.randomUUID().slice(0, 8)}`
    : `${mode}-${targetDate}`;

  // 边缘缓存（仅针对每日一题与往期回溯；无限练习不缓存）
  const cacheStorage = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }) : null;
  const edgeCache = cacheStorage?.default;
  const cacheKeyUrl = new URL(c.req.url);
  cacheKeyUrl.search = `?mode=${mode}&date=${targetDate}`;
  const cacheKey = new Request(cacheKeyUrl.toString(), { method: 'GET' });

  if (!isEndless && edgeCache) {
    const cached = await edgeCache.match(cacheKey);
    if (cached) {
      return cached;
    }
  }

  // 检查是否存在自定义节假日整活题库覆盖
  if (!isEndless) {
    const override = await tryFetchCustomOverride(c.env.CUSTOM_OVERRIDE_URL, targetDate, mode);
    if (override) {
      const resp = c.json(override, 200, {
        'Cache-Control': 'public, max-age=3600',
        'X-BGM-Puzzle-Source': 'custom-override',
      });
      if (edgeCache) c.executionCtx.waitUntil(edgeCache.put(cacheKey, resp.clone()));
      return resp;
    }
  }

  const bgmClient = new BgmClient({
    userAgent:
      c.env.BGM_USER_AGENT ||
      'bangumi-connections/1.0 (https://github.com/yourname/bangumi-connections)',
    accessToken: c.env.BGM_ACCESS_TOKEN,
  });

  const puzzle = await generatePuzzle({
    date: targetDate,
    mode,
    playType,
    seed: effectiveSeed,
    bgmClient,
  });

  // 兜底题只短缓存 2 分钟，正常每日题缓存 24 小时，往期题缓存 30 天
  const cacheControl = isEndless
    ? 'no-store'
    : puzzle.isFallback
      ? 'public, max-age=120'
      : playType === 'archive'
        ? 'public, max-age=2592000'
        : 'public, max-age=86400';

  const response = c.json(puzzle, 200, {
    'Cache-Control': cacheControl,
    'X-BGM-Puzzle-Source': puzzle.isFallback ? 'fallback' : 'live-bangumi',
  });

  if (!isEndless && edgeCache) {
    c.executionCtx.waitUntil(edgeCache.put(cacheKey, response.clone()));
  }

  return response;
});

// 其余非 /api/* 请求交由 Cloudflare Workers Static Assets 托管（SPA）
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('Not Found', 404);
});

export default app;

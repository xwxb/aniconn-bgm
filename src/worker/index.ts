import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import {
  ARCHIVE_DAYS,
  GameModeSchema,
  MODE_CATALOG,
  PuzzleResponseSchema,
  type GameMode,
  type PlayType,
  type PuzzleResponse,
} from '../shared/schema';
import { generatePuzzle } from './engine/generator';
import {
  getChinaDateString,
  getRecentDateList,
  isValidArchiveDate,
  shiftDateString,
} from './engine/prng';
import { BgmClient } from './services/bgm-client';
import {
  FeedbackSubmitSchema,
  LeaderboardSubmitSchema,
  TelemetryVoteRequestSchema,
  getLeaderboard,
  getTelemetryOverview,
  getTelemetrySummary,
  readFeedbackInbox,
  recordTelemetryVote,
  submitFeedback,
  submitLeaderboardEntry,
} from './services/community';

export interface WorkerBindings {
  ASSETS: Fetcher;
  PUZZLE_KV?: KVNamespace;
  BGM_USER_AGENT?: string;
  BGM_ACCESS_TOKEN?: string;
  CUSTOM_OVERRIDE_URL?: string;
  ADMIN_TOKEN?: string;
}

const PREWARM_MODES: readonly GameMode[] = ['character', 'anime', 'tag-blitz'];
const KV_PUZZLE_TTL_SECONDS = 35 * 86400; // 35 天：覆盖今日与 30 天往期回溯
const KV_OVERRIDE_TTL_SECONDS = 3600; // 自定义整活题库 KV 缓 1 小时，方便随时热更新
const MAX_PREWARM_PER_CRON = 3; // 单次 Cron 最多生成 3 题，严控在免费版 50 子请求上限内

const PuzzleQuerySchema = z.object({
  mode: GameModeSchema.default('anime'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endless: z.enum(['1', 'true', '0', 'false']).optional(),
  seed: z.string().max(64).optional(),
});

const TelemetrySummaryQuerySchema = z.object({
  mode: GameModeSchema.default('character'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const app = new Hono<{ Bindings: WorkerBindings }>();

// 开放 /api/* 跨域访问，方便前后端解耦部署及社区第三方前端直接调用
app.use(
  '/api/*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    exposeHeaders: ['X-BGM-Puzzle-Source'],
  }),
);

function buildKvKey(date: string, mode: GameMode): string {
  return `puzzle:${date}:${mode}`;
}

const WORKER_VERSION = '0.3.2';

function getCacheControlHeader(
  playType: PlayType,
  puzzle: Pick<PuzzleResponse, 'isFallback' | 'isCustomOverride'>,
): string {
  if (playType === 'endless') return 'no-store';
  if (puzzle.isFallback) return 'public, max-age=60';
  if (puzzle.isCustomOverride) return 'public, max-age=300';
  return playType === 'archive' ? 'public, max-age=3600' : 'public, max-age=300';
}

function createBgmClient(env: WorkerBindings): BgmClient {
  return new BgmClient({
    userAgent:
      env.BGM_USER_AGENT ||
      'bangumi-connections/1.0 (https://github.com/xwxb/aniconn-bgm)',
    accessToken: env.BGM_ACCESS_TOKEN,
  });
}

async function readPuzzleFromKv(
  kv: KVNamespace | undefined,
  date: string,
  mode: GameMode,
): Promise<PuzzleResponse | null> {
  if (!kv) return null;
  try {
    const raw = await kv.get(buildKvKey(date, mode), 'json');
    if (!raw) return null;
    const parsed = PuzzleResponseSchema.safeParse(raw);
    if (!parsed.success || parsed.data.isFallback) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

async function writePuzzleToKv(
  kv: KVNamespace | undefined,
  date: string,
  mode: GameMode,
  puzzle: PuzzleResponse,
): Promise<void> {
  if (!kv || puzzle.isFallback) return;
  try {
    const expirationTtl = puzzle.isCustomOverride
      ? KV_OVERRIDE_TTL_SECONDS
      : KV_PUZZLE_TTL_SECONDS;
    await kv.put(buildKvKey(date, mode), JSON.stringify(puzzle), { expirationTtl });
  } catch {
    // KV 写入失败不影响主流程响应
  }
}

/**
 * 尝试从外部 CUSTOM_OVERRIDE_URL 加载特殊日期的自定义整活题库
 */
async function tryFetchCustomOverride(
  overrideUrl: string | undefined,
  date: string,
  mode: string,
): Promise<PuzzleResponse | null> {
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
    version: WORKER_VERSION,
    today: getChinaDateString(),
    hasToken: Boolean(c.env.BGM_ACCESS_TOKEN),
    hasKv: Boolean(c.env.PUZZLE_KV),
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

  // 唯一真相源缓存：Cloudflare KV 全局持久化缓存（跨机房共享，删 KV 即在 ~60s 内生效，不再被 24h edge-cache 锁死）
  if (!isEndless && c.env.PUZZLE_KV) {
    const kvCached = await readPuzzleFromKv(c.env.PUZZLE_KV, targetDate, mode);
    if (kvCached) {
      const normalized: PuzzleResponse =
        kvCached.playType === playType
          ? kvCached
          : { ...kvCached, playType, id: `${kvCached.mode}:${playType}:${kvCached.seed}` };
      return c.json(normalized, 200, {
        'Cache-Control': getCacheControlHeader(playType, normalized),
        'X-BGM-Puzzle-Source': normalized.isCustomOverride ? 'kv-custom-override' : 'kv-cache',
      });
    }
  }

  // 检查是否存在自定义节假日整活题库覆盖
  if (!isEndless) {
    const override = await tryFetchCustomOverride(c.env.CUSTOM_OVERRIDE_URL, targetDate, mode);
    if (override) {
      if (c.env.PUZZLE_KV) {
        c.executionCtx.waitUntil(writePuzzleToKv(c.env.PUZZLE_KV, targetDate, mode, override));
      }
      return c.json(override, 200, {
        'Cache-Control': getCacheControlHeader(playType, override),
        'X-BGM-Puzzle-Source': 'custom-override',
      });
    }
  }

  const bgmClient = createBgmClient(c.env);

  const puzzle = await generatePuzzle({
    date: targetDate,
    mode,
    playType,
    seed: effectiveSeed,
    bgmClient,
  });

  if (!isEndless && c.env.PUZZLE_KV && !puzzle.isFallback) {
    c.executionCtx.waitUntil(writePuzzleToKv(c.env.PUZZLE_KV, targetDate, mode, puzzle));
  }

  return c.json(puzzle, 200, {
    'Cache-Control': getCacheControlHeader(playType, puzzle),
    'X-BGM-Puzzle-Source': puzzle.isFallback ? 'fallback' : 'live-bangumi',
  });
});

/**
 * 可选难度遥测：玩家结算后主动点击「偏简单 / 刚刚好 / 偏难」时才上报，完全自愿无静默追踪
 */
app.post('/api/telemetry/vote', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: '请求体必须为合法 JSON' }, 400);
  }
  const parsed = TelemetryVoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: '投票参数不合法', details: parsed.error.flatten() }, 400);
  }
  const result = await recordTelemetryVote(c.env.PUZZLE_KV, parsed.data);
  return c.json(result, 200, { 'Cache-Control': 'no-store' });
});

app.get('/api/telemetry/summary', async (c) => {
  const parsed = TelemetrySummaryQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    return c.json({ error: '查询参数不合法', details: parsed.error.flatten() }, 400);
  }
  const targetDate = parsed.data.date || getChinaDateString();
  const summary = await getTelemetrySummary(c.env.PUZZLE_KV, parsed.data.mode, targetDate);
  return c.json(
    { ok: true, hasKv: Boolean(c.env.PUZZLE_KV), summary },
    200,
    { 'Cache-Control': 'public, max-age=30' },
  );
});

function checkAdminToken(c: {
  env: WorkerBindings;
  req: { header: (name: string) => string | undefined; query: (name: string) => string | undefined };
}): { ok: true } | { ok: false; error: string } {
  const expected = c.env.ADMIN_TOKEN?.trim();
  if (!expected) {
    return { ok: false, error: '未配置 ADMIN_TOKEN，暂未开放管理读取接口' };
  }
  const authHeader = c.req.header('Authorization') ?? '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryToken = c.req.query('token')?.trim() ?? '';
  const provided = bearerToken || queryToken;
  if (!provided || provided !== expected) {
    return { ok: false, error: '无权访问' };
  }
  return { ok: true };
}

app.get('/api/telemetry/overview', async (c) => {
  const auth = checkAdminToken(c);
  if (!auth.ok) {
    return c.json({ ok: false, error: auth.error }, 403, { 'Cache-Control': 'no-store' });
  }
  const rawDays = Number(c.req.query('days') ?? 14);
  const days = Number.isFinite(rawDays) ? Math.min(Math.max(Math.trunc(rawDays), 1), 30) : 14;
  const overview = await getTelemetryOverview(c.env.PUZZLE_KV, getChinaDateString(), days);
  return c.json({ ok: true, ...overview }, 200, { 'Cache-Control': 'no-store' });
});

/**
 * 轻量免登录排行榜：7 天连胜门槛 + 昵称防广告校验
 */
app.get('/api/leaderboard', async (c) => {
  const clientId = c.req.query('clientId') || undefined;
  const result = await getLeaderboard(c.env.PUZZLE_KV, clientId);
  return c.json(result, 200, { 'Cache-Control': 'no-store' });
});

app.post('/api/leaderboard/submit', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: '请求体必须为合法 JSON' }, 400);
  }
  const parsed = LeaderboardSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: '提交参数不合法', details: parsed.error.flatten() }, 400);
  }
  const result = await submitLeaderboardEntry(c.env.PUZZLE_KV, parsed.data);
  if (!result.ok) {
    return c.json({ ok: false, error: result.error }, result.status, {
      'Cache-Control': 'no-store',
    });
  }
  return c.json(result, 200, { 'Cache-Control': 'no-store' });
});

/**
 * 网页版反馈渠道：写入 KV 收集箱（60 秒频控），读取需配置 ADMIN_TOKEN 鉴权
 */
app.post('/api/feedback', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: '请求体必须为合法 JSON' }, 400);
  }
  const parsed = FeedbackSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: '反馈内容长度需在 4 ~ 500 字之间', details: parsed.error.flatten() }, 400);
  }
  const result = await submitFeedback(c.env.PUZZLE_KV, parsed.data);
  if (!result.ok) {
    return c.json({ ok: false, error: result.error }, result.status, {
      'Cache-Control': 'no-store',
    });
  }
  return c.json(result, 200, { 'Cache-Control': 'no-store' });
});

app.get('/api/feedback', async (c) => {
  const auth = checkAdminToken(c);
  if (!auth.ok) {
    return c.json({ ok: false, error: auth.error }, 403, { 'Cache-Control': 'no-store' });
  }
  const items = await readFeedbackInbox(c.env.PUZZLE_KV);
  return c.json({ ok: true, count: items.length, items }, 200, { 'Cache-Control': 'no-store' });
});

/**
 * 管理员按需强刷指定日期题库（需配置 ADMIN_TOKEN 鉴权）：
 * POST /api/admin/refresh?mode=anime&date=2026-12-19
 * 删除对应 KV 缓存并立即用当前算法重新生成写回。
 */
app.post('/api/admin/refresh', async (c) => {
  const auth = checkAdminToken(c);
  if (!auth.ok) {
    return c.json({ ok: false, error: auth.error }, 403, { 'Cache-Control': 'no-store' });
  }
  const parsed = PuzzleQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    return c.json({ ok: false, error: '请求参数不合法', details: parsed.error.flatten() }, 400, {
      'Cache-Control': 'no-store',
    });
  }
  const { mode } = parsed.data;
  const today = getChinaDateString();
  const targetDate = parsed.data.date || today;
  if (targetDate !== today && !isValidArchiveDate(targetDate, today, 30)) {
    return c.json({ ok: false, error: '仅支持刷新今天及过去 30 天内的题目' }, 400, {
      'Cache-Control': 'no-store',
    });
  }
  const playType: PlayType = targetDate === today ? 'daily' : 'archive';
  if (c.env.PUZZLE_KV) {
    await c.env.PUZZLE_KV.delete(buildKvKey(targetDate, mode));
  }
  const bgmClient = createBgmClient(c.env);
  const puzzle = await generatePuzzle({
    date: targetDate,
    mode,
    playType,
    seed: `${mode}-${targetDate}`,
    bgmClient,
  });
  if (c.env.PUZZLE_KV && !puzzle.isFallback) {
    await writePuzzleToKv(c.env.PUZZLE_KV, targetDate, mode, puzzle);
  }
  return c.json(
    {
      ok: true,
      version: WORKER_VERSION,
      date: targetDate,
      mode,
      isFallback: Boolean(puzzle.isFallback),
      groups: puzzle.groups.map((g) => ({
        level: g.level,
        dimension: g.dimension,
        category: g.category,
      })),
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
});

// 防止任何未匹配的 /api/* 路径落入静态资源回落返回 index.html
app.all('/api/*', (c) => {
  return c.json({ ok: false, error: '请求的接口不存在' }, 404, { 'Cache-Control': 'no-store' });
});

// 其余非 /api/* 请求交由 Cloudflare Workers Static Assets 托管（SPA）
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('Not Found', 404);
});

/**
 * Cron Trigger 定时预热：提前算好今日（若缺失）与明日的三模式题目并写入 KV
 * 建议在 Cloudflare Workers 后台配置 Cron：50 15 * * *（北京时间 23:50）
 */
async function prewarmDailyPuzzles(env: WorkerBindings): Promise<void> {
  if (!env.PUZZLE_KV) {
    console.warn('[cron] PUZZLE_KV is not bound; skipping puzzle prewarm.');
    return;
  }

  const today = getChinaDateString();
  const tomorrow = shiftDateString(today, 1);
  const bgmClient = createBgmClient(env);

  const targets: Array<{ date: string; mode: GameMode }> = [];
  for (const date of [today, tomorrow]) {
    for (const mode of PREWARM_MODES) {
      targets.push({ date, mode });
    }
  }

  let generatedCount = 0;

  for (const { date, mode } of targets) {
    if (generatedCount >= MAX_PREWARM_PER_CRON) break;

    const existing = await readPuzzleFromKv(env.PUZZLE_KV, date, mode);
    if (existing) continue;

    try {
      const override = await tryFetchCustomOverride(env.CUSTOM_OVERRIDE_URL, date, mode);
      if (override) {
        await writePuzzleToKv(env.PUZZLE_KV, date, mode, override);
        continue;
      }

      const puzzle = await generatePuzzle({
        date,
        mode,
        playType: 'daily',
        seed: `${mode}-${date}`,
        bgmClient,
      });

      generatedCount += 1;
      if (!puzzle.isFallback) {
        await writePuzzleToKv(env.PUZZLE_KV, date, mode, puzzle);
        console.log(`[cron] prewarmed ${date}:${mode}`);
      } else {
        console.warn(`[cron] fallback returned for ${date}:${mode}, skipped KV write`);
      }
    } catch (err) {
      console.error(`[cron] failed to prewarm ${date}:${mode}`, err);
    }
  }
}

const scheduled: ExportedHandlerScheduledHandler<WorkerBindings> = (_controller, env, ctx) => {
  ctx.waitUntil(prewarmDailyPuzzles(env));
};

export { app };

export default {
  fetch: app.fetch,
  scheduled,
} satisfies ExportedHandler<WorkerBindings>;

import { z } from 'zod';

const BGM_API_BASE = 'https://api.bgm.tv/v0';

export interface BgmClientConfig {
  userAgent: string;
  accessToken?: string;
}

const BgmImagesSchema = z
  .object({
    large: z.string().optional(),
    common: z.string().optional(),
    medium: z.string().optional(),
    small: z.string().optional(),
    grid: z.string().optional(),
  })
  .nullable()
  .optional();

const BgmTagSchema = z.object({
  name: z.string(),
  count: z.number().optional(),
});

export const BgmSubjectSchema = z.object({
  id: z.number(),
  name: z.string(),
  name_cn: z.string().optional().default(''),
  date: z.string().nullable().optional(),
  platform: z.string().optional(),
  images: BgmImagesSchema,
  image: z.string().optional(),
  rating: z
    .object({
      rank: z.number().optional(),
      total: z.number().optional(),
      score: z.number().optional(),
    })
    .optional(),
  tags: z.array(BgmTagSchema).optional().default([]),
  meta_tags: z.array(z.string()).optional().default([]),
  nsfw: z.boolean().optional(),
});

/**
 * 提取番剧的核心高置信度标签：
 * Bangumi 官方固定元标签（meta_tags） + 社区投票数前 5 名的高频标签（Top 5 tags）
 * 避免底部低票冷门标签造成误判或虚假重叠
 */
export function getSubjectCoreTags(subject: BgmSubject, topN = 5): Set<string> {
  const result = new Set<string>();
  for (const mt of subject.meta_tags ?? []) {
    if (mt.trim()) result.add(mt.trim().toLowerCase());
  }
  const topTags = [...(subject.tags ?? [])]
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .slice(0, topN);
  for (const t of topTags) {
    if (t.name.trim()) result.add(t.name.trim().toLowerCase());
  }
  return result;
}
export type BgmSubject = z.infer<typeof BgmSubjectSchema>;

const SearchSubjectsResponseSchema = z.object({
  data: z.array(BgmSubjectSchema).default([]),
  total: z.number().optional().default(0),
});

export const BgmPersonCharacterSchema = z.object({
  id: z.number(),
  name: z.string(),
  type: z.number().optional(),
  images: BgmImagesSchema,
  subject_id: z.number(),
  subject_type: z.number(),
  subject_name: z.string().optional().default(''),
  subject_name_cn: z.string().optional().default(''),
  staff: z.string().optional().default(''),
});
export type BgmPersonCharacter = z.infer<typeof BgmPersonCharacterSchema>;

export const BgmSubjectCharacterSchema = z.object({
  id: z.number(),
  name: z.string(),
  relation: z.string().optional().default(''),
  images: BgmImagesSchema,
  actors: z
    .array(
      z.object({
        id: z.number(),
        name: z.string().optional(),
      }),
    )
    .optional()
    .default([]),
});
export type BgmSubjectCharacter = z.infer<typeof BgmSubjectCharacterSchema>;

const BgmCharacterDetailSchema = z.object({
  id: z.number(),
  name: z.string(),
  images: BgmImagesSchema,
  infobox: z
    .array(
      z.object({
        key: z.string(),
        value: z.unknown(),
      }),
    )
    .optional()
    .default([]),
  stat: z
    .object({
      collects: z.number().optional(),
      comments: z.number().optional(),
    })
    .optional(),
});
export type BgmCharacterDetail = z.infer<typeof BgmCharacterDetailSchema>;

/**
 * 清洗 Bangumi 图片 URL：优先取高清且体积适中的尺寸
 */
export function pickBestImageUrl(
  images: z.infer<typeof BgmImagesSchema>,
  fallback?: string,
  preferType: 'cover' | 'portrait' = 'cover',
): string | null {
  const candidates =
    preferType === 'portrait'
      ? [images?.medium, images?.large, images?.small, fallback]
      : [images?.common, images?.medium, images?.large, fallback];

  for (const url of candidates) {
    if (typeof url === 'string' && url.startsWith('http')) {
      return url.replace(/^http:\/\//i, 'https://');
    }
  }
  return null;
}

/**
 * 从角色 infobox 中提取简体中文名
 */
export function extractChineseCharName(detail: BgmCharacterDetail): string {
  const cnEntry = detail.infobox.find((item) => item.key === '简体中文名');
  if (cnEntry && typeof cnEntry.value === 'string' && cnEntry.value.trim().length > 0) {
    return cnEntry.value.trim();
  }
  return detail.name;
}

/**
 * 提取番剧系列归一化 Key，避免同一系列不同季/剧场版/特别篇同时出现在同一局中
 */
export function normalizeFranchiseKey(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[！!？?。.,，：:·\-—~～△☆★♪「」『』()（）\[\]【】\s]+/g, '')
    .replace(/^(剧场版总集篇|剧场版|总集篇|电影版|电影|特别篇|新编|新剧场版|劇場版|映画|ova|oad|tv)+/gi, '')
    .replace(/第[一二三四五六七八九十\d]+[季期部章话部分]/g, '')
    .replace(/\d{4}年(特别篇|剧场版|版)?/g, '')
    .replace(/(新シリーズ|スペシャル|special|themovie|season|part|cour|vol|ova|oad|sp)\d*/gi, '')
    .replace(/(剧场版总集篇|剧场版|总集篇|特别篇|完结篇|续篇|外传|前篇|后篇|上篇|下篇|final|movie|ii|iii|iv|2nd|3rd|4th|\d+)+$/gi, '');
  return cleaned || title.toLowerCase();
}

/**
 * 同时从中文名与原名提取多粒度系列特征 Key（完整归一化 + 主标题首段），
 * 解决中译名微差（如「金田一少年事件簿」vs「金田一少年之事件簿」）与长副标题漏去重问题。
 */
export function extractFranchiseKeys(subject: { name?: string; name_cn?: string }): string[] {
  const rawTitles = [subject.name_cn, subject.name]
    .map((t) => (t ?? '').trim())
    .filter((t) => t.length > 0);

  const keys = new Set<string>();
  for (const raw of rawTitles) {
    const full = normalizeFranchiseKey(raw);
    if (full.length >= 2) keys.add(full);

    // 剥离前导「剧场版/电影版」后取第一个分隔符前的主标题段（如「名侦探柯南 贝克街的亡灵」->「名侦探柯南」）
    const strippedLead = raw
      .replace(/^(剧场版总集篇|剧场版|总集篇|电影版|电影|特别篇|新编|新剧场版|劇場版|映画|OVA|OAD|TV)[\s·:：\-—~～]*/i, '')
      .trim();
    const primarySeg = strippedLead.split(/[\s:：~～—\-(（\[【]/)[0]?.trim() ?? '';
    if (primarySeg.length >= 2) {
      const segKey = normalizeFranchiseKey(primarySeg);
      if (segKey.length >= 2) keys.add(segKey);
    }
  }
  return Array.from(keys);
}

export class BgmClient {
  private readonly headers: Record<string, string>;

  constructor(config: BgmClientConfig) {
    this.headers = {
      'User-Agent': config.userAgent,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (config.accessToken && config.accessToken.trim().length > 0) {
      this.headers.Authorization = `Bearer ${config.accessToken.trim()}`;
    }
  }

  private async requestJson(path: string, init?: RequestInit, retries = 2): Promise<unknown> {
    const url = `${BGM_API_BASE}${path}`;
    let lastError: unknown = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const resp = await fetch(url, {
          ...init,
          headers: {
            ...this.headers,
            ...(init?.headers ?? {}),
          },
        });

        if (resp.ok) {
          return await resp.json();
        }

        // 对 429 限频或 5xx 临时错误进行短暂退避重试
        if ((resp.status === 429 || resp.status >= 500) && attempt < retries) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          continue;
        }
        throw new Error(`Bangumi API ${resp.status} on ${path}`);
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        }
      }
    }
    throw lastError ?? new Error(`Bangumi API failed on ${path}`);
  }

  /**
   * 按标签、排名、年份区间检索高人气动画（type=2）
   */
  async searchAnimeSubjects(params: {
    tags?: string[];
    airDate?: string[];
    rating?: string[];
    rankMin?: number;
    rankMax?: number;
    limit?: number;
    offset?: number;
  }): Promise<BgmSubject[]> {
    const limit = params.limit ?? 30;
    const offset = params.offset ?? 0;
    const rankFilter = [
      params.rankMin && params.rankMin > 1 ? `>=${params.rankMin}` : '>0',
      `<=${params.rankMax ?? 10000}`,
    ];
    const filter: Record<string, unknown> = {
      type: [2],
      rank: rankFilter,
      nsfw: false,
    };
    if (params.tags && params.tags.length > 0) {
      filter.tag = params.tags;
    }
    if (params.airDate && params.airDate.length > 0) {
      filter.air_date = params.airDate;
    }
    if (params.rating && params.rating.length > 0) {
      filter.rating = params.rating;
    }

    const raw = await this.requestJson(`/search/subjects?limit=${limit}&offset=${offset}`, {
      method: 'POST',
      body: JSON.stringify({
        sort: 'rank',
        filter,
      }),
    });

    const parsed = SearchSubjectsResponseSchema.safeParse(raw);
    if (!parsed.success) {
      return [];
    }
    const EXCLUDED_META_TAGS = new Set(['MV', '短片', 'CM', 'PV']);
    return parsed.data.data.filter((s) => {
      if (s.nsfw) return false;
      if (s.platform === '其他') return false;
      if ((s.meta_tags ?? []).some((mt) => EXCLUDED_META_TAGS.has(mt))) return false;
      return true;
    });
  }

  /**
   * 获取指定声优配音的角色列表（仅保留动画 type=2 且带图的角色）
   */
  async getPersonAnimeCharacters(personId: number): Promise<BgmPersonCharacter[]> {
    const raw = await this.requestJson(`/persons/${personId}/characters`, {
      method: 'GET',
    });
    const parsed = z.array(BgmPersonCharacterSchema).safeParse(raw);
    if (!parsed.success) return [];
    return parsed.data.filter(
      (c) => c.subject_type === 2 && pickBestImageUrl(c.images, undefined, 'portrait') !== null,
    );
  }

  /**
   * 获取指定动画的角色列表
   */
  async getSubjectCharacters(subjectId: number): Promise<BgmSubjectCharacter[]> {
    const raw = await this.requestJson(`/subjects/${subjectId}/characters`, {
      method: 'GET',
    });
    const parsed = z.array(BgmSubjectCharacterSchema).safeParse(raw);
    if (!parsed.success) return [];
    return parsed.data.filter(
      (c) =>
        pickBestImageUrl(c.images, undefined, 'portrait') !== null &&
        !c.name.includes('モブ') &&
        !c.name.includes('路人') &&
        !c.name.includes('旁白'),
    );
  }

  /**
   * 批量补全角色简体中文名（单次最多并发 16 个，严控在 Cloudflare Workers 子请求上限内）
   */
  async getCharacterDetail(characterId: number): Promise<BgmCharacterDetail | null> {
    try {
      const raw = await this.requestJson(`/characters/${characterId}`, { method: 'GET' }, 1);
      const parsed = BgmCharacterDetailSchema.safeParse(raw);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}

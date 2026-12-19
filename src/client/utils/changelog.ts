export const APP_VERSION = '0.3.1';
const CHANGELOG_POPUP_VERSION = '0.3';

const SEEN_VERSION_STORAGE_KEY = 'bgm_conn_seen_version';

export interface ChangelogItem {
  title: string;
  body: string;
  thanks?: string[];
}

export interface ChangelogRelease {
  version: string;
  date: string;
  zh: {
    items: ChangelogItem[];
    details?: string[];
  };
  en: {
    items: ChangelogItem[];
    details?: string[];
  };
}

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: '0.3',
    date: '2026-12-19',
    zh: {
      items: [
        {
          title: '题库大幅扩容 & 防重复',
          body: '声优池扩至 200+ 位、主角团扩至 65 部，番剧标签扩至 36 条并放宽排名区间，加入轮询冷却，告别来来回回老熟人。',
          thanks: ['@Masahiro', '@moret'],
        },
        {
          title: '出题口径更透明',
          body: '去掉容易歧义的二次加工文案，统一按 Bangumi 公共标签出题，并补上「催泪 / 治愈」等易混标签互斥；主创、年份与 7/8 分档收归紫色高难位轮换。',
          thanks: ['@moret'],
        },
        {
          title: '修复角色撞车 & 精简模式',
          body: '修了主角团角色与声优组撞车（盘面出现 5 位同一声优角色）的 Bug；先隐藏了尚不成熟的无限模式入口。',
          thanks: ['@Masahiro'],
        },
        {
          title: '字体与界面翻新',
          body: '把缺简体字的德拉黑体换成了简体完整的得意黑，同时重做了整体视觉与交互手感。',
          thanks: ['@修学好古（减肥版'],
        },
        {
          title: '连胜排行榜、难度投票与网页反馈',
          body: '新增免登录连胜榜单（连续打卡 7 天解锁上榜防刷）、结算页自愿难度投票（点击后可看大家的手感分布）以及页脚/设置里的反馈渠道。',
        },
      ],
      details: [
        '番剧抽样：简单组取 Rank 1–2000，困难组取 Rank 1–6000（怀旧老番深水窗至 8000）。',
        '防歧义与去重：正向归属看官方 meta_tags + 公共 Top 5 标签，跨组防冲突校验放宽至 Top 10；自动过滤官方 MV/短片条目与高相似片名续作。',
        '防重复冷却：角色主角团与声优池按洗牌轮询抽取，跨轮保留 7 天冷却。',
      ],
    },
    en: {
      items: [
        {
          title: 'Expanded Pools & Cooldown',
          body: 'Expanded voice actors to 200+, ensembles to 65, and anime tags to 36 with wider rank sampling and cycle cooldowns.',
          thanks: ['@Masahiro', '@moret'],
        },
        {
          title: 'Clearer Rules & Exclusions',
          body: 'Switched anime categories to transparent Bangumi community tags with tearjerker/healing conflict checks; moved creator tags, years, and 7/8 rating tiers to the purple slot.',
          thanks: ['@moret'],
        },
        {
          title: 'Cross-Group Seiyuu Fix',
          body: 'Prevented ensemble protagonists from overlapping selected voice actor groups, and temporarily hid the unfinished endless mode entry.',
          thanks: ['@Masahiro'],
        },
        {
          title: 'Typography & UI Overhaul',
          body: 'Replaced missing Simplified Chinese glyphs with Smiley Sans and refreshed the overall manga-zine visuals and game feel.',
          thanks: ['@修学好古（减肥版'],
        },
        {
          title: 'Leaderboard, Difficulty Vote & Feedback',
          body: 'Added a no-login streak leaderboard (7-day streak anti-spam gate), optional post-game difficulty voting with live community breakdown, and an in-app feedback form.',
        },
      ],
      details: [
        'Anime sampling: easy groups draw from Rank 1–2000, hard groups from Rank 1–6000 (up to 8000 for nostalgic cuts).',
        'Disambiguation & dedup: positive match uses official meta_tags + Top 5 tags, cross-group conflict checks cover Top 10; filters official MV/shorts and near-duplicate sequel titles.',
        'Cooldown: ensembles and voice actors rotate via shuffled cycles with a 7-day cross-cycle cooldown.',
      ],
    },
  },
  {
    version: '0.2',
    date: '2026-12-17',
    zh: {
      items: [
        {
          title: '初始公开试玩版',
          body: '上线角色与声优连线、番剧暗线、14 天题库回溯与 Cloudflare KV 缓存。',
        },
      ],
    },
    en: {
      items: [
        {
          title: 'Initial Public Demo',
          body: 'Launched Character & CV, Anime Links, 14-day archive, and Cloudflare KV puzzle caching.',
        },
      ],
    },
  },
];

export function hasSeenLatestChangelog(): boolean {
  try {
    return localStorage.getItem(SEEN_VERSION_STORAGE_KEY) === CHANGELOG_POPUP_VERSION;
  } catch {
    return true;
  }
}

export function markChangelogSeen(): void {
  try {
    localStorage.setItem(SEEN_VERSION_STORAGE_KEY, CHANGELOG_POPUP_VERSION);
  } catch {
    // ignore storage errors
  }
}

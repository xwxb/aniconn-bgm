import {
  DIFFICULTY_THEMES,
  MODE_CATALOG,
  type DifficultyLevel,
  type GameMode,
  type PuzzleGroup,
  type TileItem,
} from '../../shared/schema';

export type Lang = 'zh' | 'en';

const LANG_STORAGE_KEY = 'bgm_conn_lang';

/**
 * 语言解析优先级：URL ?lang=en|intl|zh > localStorage > 默认中文 zh
 */
export function detectInitialLang(): Lang {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('lang') ?? '').toLowerCase();
    if (q === 'en' || q === 'intl' || q === 'global' || q === 'jp') return 'en';
    if (q === 'zh' || q === 'cn') return 'zh';
  } catch {
    // ignore
  }
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore
  }
  return 'zh';
}

export function persistLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
  try {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      const url = new URL(window.location.href);
      if (lang === 'en') {
        url.searchParams.set('lang', 'en');
      } else {
        url.searchParams.delete('lang');
      }
      window.history.replaceState(null, '', url.toString());
    }
  } catch {
    // ignore in sandboxed iframes
  }
}

/**
 * 国际模式下优先使用 Bangumi 原生名称（日语原名）
 */
export function getTileDisplayName(tile: TileItem, lang: Lang): string {
  if (lang === 'en') {
    return tile.originalName || tile.name;
  }
  return tile.name;
}

export function getTileSecondaryName(tile: TileItem, lang: Lang): string | undefined {
  if (lang === 'en') {
    return tile.originalName && tile.name !== tile.originalName ? tile.name : undefined;
  }
  return tile.originalName;
}

export function getTileSubText(tile: TileItem, lang: Lang): string | undefined {
  if (lang === 'en') {
    return tile.originalSubText || tile.subText;
  }
  return tile.subText;
}

export function getGroupDisplay(group: PuzzleGroup, lang: Lang) {
  if (lang === 'en') {
    return {
      dimension: group.dimensionEn || group.dimension,
      category: group.categoryEn || group.category,
      description: group.descriptionEn || group.description,
    };
  }
  return {
    dimension: group.dimension,
    category: group.category,
    description: group.description,
  };
}

export function getTrapHint(tile: TileItem, lang: Lang): string | undefined {
  if (lang === 'en') {
    return tile.redHerringHintEn || tile.redHerringHint;
  }
  return tile.redHerringHint;
}

export function getModeText(modeId: GameMode, lang: Lang) {
  const item = MODE_CATALOG.find((m) => m.id === modeId) ?? MODE_CATALOG[0];
  return {
    title: lang === 'en' ? item.titleEn : item.title,
    tierLabel: lang === 'en' ? item.tierLabelEn : item.tierLabel,
    tagline: lang === 'en' ? item.taglineEn : item.tagline,
  };
}

export function getDifficultyLabel(level: DifficultyLevel, lang: Lang): string {
  return lang === 'en' ? DIFFICULTY_THEMES[level].labelEn : DIFFICULTY_THEMES[level].label;
}

export interface UIText {
  appTitle: string;
  appSubtitle: string;
  endlessBadge: string;
  helpTitle: string;
  statsTitle: string;
  settingsTitle: string;
  dailyBtn: string;
  archiveBtn: string;
  archivePrefix: string;
  endlessNextBtn: string;
  endlessBtn: string;
  charNameLabel: string;
  charSourceLabel: string;
  loadingText: string;
  loadErrorTitle: string;
  unknownError: string;
  reloadBtn: string;
  footerPrefix: string;
  footerSite: string;
  footerSuffix: string;
  fallbackNotice: string;
  customOverrideNotice: string;
  hintBadge: string;
  hintBadgeTitle: string;
  zoomTitle: string;
  selectedCount: (n: number) => string;
  shuffleBtn: string;
  deselectBtn: string;
  hintBtn: (left: number) => string;
  hintTooltip: string;
  submitBtn: string;
  openResultBtn: string;
  previewModalTitle: string;
  sourcePrefix: (s: string) => string;
  gotoBgm: string;
  archiveModalTitle: string;
  archiveModalDesc: string;
  todayTag: string;
  archiveTag: string;
  clearedTag: string;
  revealedTag: string;
  resultModalTitle: string;
  endlessRoundTag: string;
  playAnotherEndless: string;
  statsModalTitle: string;
  kpiPlayed: string;
  kpiWinRate: string;
  kpiStreak: string;
  kpiDays: string;
  viewCurrentPoster: string;
  achProgressLabel: string;
  secretAchTitle: string;
  secretAchDesc: string;
  settingsModalTitle: string;
  themeLabel: string;
  themeZine: string;
  themeClean: string;
  themeSwitchTitle: string;
  langLabel: string;
  langZh: string;
  langEn: string;
  charNameSetting: string;
  charSourceSetting: string;
  currentRoundSection: string;
  resetRoundBtn: string;
  revealAllBtn: string;
  advancedSaveHeader: string;
  savedDaysNote: (days: number) => string;
  copySaveBtn: string;
  copiedSaveBtn: string;
  downloadJsonBtn: string;
  importPlaceholder: string;
  importBtn: string;
  helpModalTitle: string;
  helpIntro: string;
  helpDiffHeader: string;
  helpTip1Title: string;
  helpTip1Body: string;
  helpTip2Title: string;
  helpTip2Body: string;
  helpTip3Title: string;
  helpTip3Body: string;
  openTutorialBtn: string;
  startPlayingBtn: string;
  inspirationPrefix: string;
  posterIncludeAnswers: string;
  posterAlt: string;
  posterRendering: string;
  posterCopyBlocked: string;
  posterCopiedImg: string;
  posterCopyImg: string;
  posterDownloadPng: string;
  posterCopiedText: string;
  posterCopyText: string;
  posterGridTitleGuesses: string;
  posterGridTitleOverview: string;
  posterSolvedCategories: string;
  posterFooter: string;
  posterSolvedSummary: (n: number) => string;
  posterSolvedBadge: (n: number) => string;
  posterTagHit: string;
  posterTagOneAway: string;
  posterTagDodge: string;
  posterTagMiss: string;
  noHintsLeftToast: string;
  maxSelectedToast: string;
  allGroupsHintedToast: string;
  allSolvedToast: string;
  gameOverToast: string;
  revealedAllToast: string;
  resetDoneToast: string;
  importSuccessToast: string;
  importSuccessMsg: string;
  importInvalidMsg: string;
  importParseFailMsg: string;
  achUnlockBanner: (icon: string, title: string, count: number) => string;
}

const ZH_UI: UIText = {
  appTitle: 'BANGUMI 16宫格',
  appSubtitle: 'ACG CONNECTIONS · 每日四组暗线推理',
  endlessBadge: '无限彩蛋',
  helpTitle: '玩法说明',
  statsTitle: '生涯与成就',
  settingsTitle: '设置与更多',
  dailyBtn: '今日一题',
  archiveBtn: '14天回溯',
  archivePrefix: '往期',
  endlessNextBtn: '换一局',
  endlessBtn: '无限练习',
  charNameLabel: '角色名',
  charSourceLabel: '作品名',
  loadingText: '正在加载今日 16 宫格...',
  loadErrorTitle: '题目加载失败',
  unknownError: '未知错误',
  reloadBtn: '重新加载',
  footerPrefix: '数据源自',
  footerSite: 'Bangumi 番组计划',
  footerSuffix: '每日东八区零点同步更新',
  fallbackNotice: '当前接口繁忙，已切换至本地精选备用题库。',
  customOverrideNotice: '今日特别彩蛋题！',
  hintBadge: '提示',
  hintBadgeTitle: '同组提示卡片',
  zoomTitle: '查看大图',
  selectedCount: (n) => `已选 ${n}/4`,
  shuffleBtn: '洗牌',
  deselectBtn: '取消全选',
  hintBtn: (left) => `提示 (${left})`,
  hintTooltip: '高亮同一暗线的 2 张卡片，帮你找到突破口',
  submitBtn: '提交连线',
  openResultBtn: '生成带图战绩海报 & 分享',
  previewModalTitle: '卡片大图',
  sourcePrefix: (s) => `出处：《${s}》`,
  gotoBgm: '前往 Bangumi 词条',
  archiveModalTitle: '往期 14 天回溯',
  archiveModalDesc: '每天东八区零点同步更新。点击任意日期可补玩往期题目，进度自动留在本地。',
  todayTag: '今日同步题',
  archiveTag: '往期归档',
  clearedTag: '已通关',
  revealedTag: '已揭晓',
  resultModalTitle: '本局结算与分享',
  endlessRoundTag: '无限局',
  playAnotherEndless: '再来一局无限彩蛋题',
  statsModalTitle: '生涯与成就图鉴',
  kpiPlayed: '已玩',
  kpiWinRate: '胜率',
  kpiStreak: '连胜',
  kpiDays: '打卡天',
  viewCurrentPoster: '查看本局带图战绩海报',
  achProgressLabel: '成就收集进度',
  secretAchTitle: '隐藏彩蛋',
  secretAchDesc: '继续坚持每日打卡，某天会悄然触发…',
  settingsModalTitle: '设置',
  themeLabel: '视觉风格',
  themeZine: '漫画涂鸦风',
  themeClean: '极简复古风',
  themeSwitchTitle: '切换视觉风格（漫画涂鸦 / 极简复古）',
  langLabel: '语言 / Language',
  langZh: '简体中文',
  langEn: 'International (EN + 日本語)',
  charNameSetting: '角色模式显示角色名',
  charSourceSetting: '角色模式显示出处作品（辅助）',
  currentRoundSection: '当前对局',
  resetRoundBtn: '重置本局选择',
  revealAllBtn: '揭晓本局答案',
  advancedSaveHeader: '高级选项：个人存档导入 / 导出',
  savedDaysNote: (days) => `当前已保存 ${days} 天游玩记录，跨设备可导出存档码 (JSON) 备份迁移。`,
  copySaveBtn: '复制存档码 (JSON)',
  copiedSaveBtn: '已复制存档',
  downloadJsonBtn: '下载 JSON',
  importPlaceholder: '在此粘贴导出的存档码 (JSON)...',
  importBtn: '导入并恢复存档',
  helpModalTitle: '玩法说明',
  helpIntro: '从 16 张卡片中找出 4 组各含 4 张的隐藏暗线！每局有 4 颗心，4 组均可各使用 1 次「双牌提示」。',
  helpDiffHeader: '四色难度梯度',
  helpTip1Title: '双牌提示：',
  helpTip1Body: '卡关时点「提示」，系统会为你高亮一组未解暗线的 2 张牌（4 组各可提示 1 次），同时高亮多组时会标出不同编号方便区分。',
  helpTip2Title: 'One Away 与防重扣：',
  helpTip2Body: '差 1 张时会弹出提示；重复提交猜错过的组合不会扣血。',
  helpTip3Title: '大图与补番：',
  helpTip3Body: '长按卡片或点放大镜看完整原图；解开后点击词条可直达 Bangumi。',
  openTutorialBtn: '查看玩法教程',
  startPlayingBtn: '开始游玩',
  inspirationPrefix: '致谢：灵感来自',
  posterIncludeAnswers: '在海报中附带已破译的答案分类名',
  posterAlt: 'Bangumi 16宫格带图战绩海报',
  posterRendering: '正在绘制带图战绩海报...',
  posterCopyBlocked: '当前环境限制直接复制图片，请点「保存 PNG」或直接长按/右键上方战绩图保存。',
  posterCopiedImg: '图片已复制!',
  posterCopyImg: '复制战绩图',
  posterDownloadPng: '保存 PNG',
  posterCopiedText: 'Emoji 文字已复制',
  posterCopyText: '复制纯文字 Emoji 矩阵',
  posterGridTitleGuesses: '本局推理现场（按提交顺序）',
  posterGridTitleOverview: '本期 16 宫格总览',
  posterSolvedCategories: '已破译的暗线分类',
  posterFooter: 'Bangumi 16 宫格 · 每日四组二次元暗线推理',
  posterSolvedSummary: (n) => `破译 ${n}/4 组`,
  posterSolvedBadge: (n) => `解开 ${n}/4`,
  posterTagHit: '命中!',
  posterTagOneAway: '差1个!',
  posterTagDodge: '避雷针',
  posterTagMiss: '未中',
  noHintsLeftToast: '本局 4 次提示已全部用完，靠你的二次元直觉冲吧！',
  maxSelectedToast: '已选满 4 张，请先取消一张或直接提交',
  allGroupsHintedToast: '当前剩余未解组均已给出提示！',
  allSolvedToast: '全组破译完成！',
  gameOverToast: '本局结束，来看看全部暗线揭晓！',
  revealedAllToast: '已揭晓本局全部答案',
  resetDoneToast: '已重置本局选择，重新开始挑战！',
  importSuccessToast: '个人存档已成功导入！',
  importSuccessMsg: '导入成功',
  importInvalidMsg: '存档格式无效：缺少 stats 字段',
  importParseFailMsg: 'JSON 解析失败，请检查粘贴内容是否完整',
  achUnlockBanner: (icon, title, count) =>
    `${icon} 解锁成就：${title}${count > 1 ? ` 等 ${count} 项成就` : ''}`,
};

const EN_UI: UIText = {
  appTitle: 'BANGUMI CONNECTIONS',
  appSubtitle: 'ACG 16-TILE PUZZLE · DAILY 4×4 LINKS',
  endlessBadge: 'ENDLESS',
  helpTitle: 'How to Play',
  statsTitle: 'Stats & Achievements',
  settingsTitle: 'Settings',
  dailyBtn: 'Daily',
  archiveBtn: '14-Day Archive',
  archivePrefix: 'Archive',
  endlessNextBtn: 'New Board',
  endlessBtn: 'Endless',
  charNameLabel: 'Names',
  charSourceLabel: 'Anime',
  loadingText: 'Loading today’s 16-tile board...',
  loadErrorTitle: 'Failed to Load Puzzle',
  unknownError: 'Unknown error',
  reloadBtn: 'Retry',
  footerPrefix: 'Powered by',
  footerSite: 'Bangumi (bgm.tv)',
  footerSuffix: 'Resets daily at 00:00 UTC+8',
  fallbackNotice: 'API busy — switched to curated offline backup puzzle.',
  customOverrideNotice: 'Special curated bonus puzzle today!',
  hintBadge: 'HINT',
  hintBadgeTitle: 'Hinted pair from the same group',
  zoomTitle: 'Inspect image',
  selectedCount: (n) => `${n}/4 Selected`,
  shuffleBtn: 'Shuffle',
  deselectBtn: 'Deselect',
  hintBtn: (left) => `Hint (${left})`,
  hintTooltip: 'Highlight 2 tiles that belong to the same unsolved group',
  submitBtn: 'Submit',
  openResultBtn: 'Share Visual Result Poster',
  previewModalTitle: 'Tile Preview',
  sourcePrefix: (s) => `From: ${s}`,
  gotoBgm: 'Open on Bangumi',
  archiveModalTitle: '14-Day Archive',
  archiveModalDesc: 'New puzzles drop daily at 00:00 UTC+8. Pick any past date to catch up.',
  todayTag: 'Today’s Daily',
  archiveTag: 'Archive',
  clearedTag: 'CLEARED',
  revealedTag: 'REVEALED',
  resultModalTitle: 'Result & Share',
  endlessRoundTag: 'Endless',
  playAnotherEndless: 'Play Another Endless Board',
  statsModalTitle: 'Stats & Achievements',
  kpiPlayed: 'Played',
  kpiWinRate: 'Win %',
  kpiStreak: 'Streak',
  kpiDays: 'Days',
  viewCurrentPoster: 'View Current Result Poster',
  achProgressLabel: 'Achievements Unlocked',
  secretAchTitle: 'Secret Milestone',
  secretAchDesc: 'Keep playing daily — something hidden awaits…',
  settingsModalTitle: 'Settings',
  themeLabel: 'Visual Style',
  themeZine: 'Comic Zine',
  themeClean: 'Classic Minimal',
  themeSwitchTitle: 'Switch Visual Style (Comic Zine / Classic Minimal)',
  langLabel: 'Language / 语言',
  langZh: '简体中文',
  langEn: 'International (EN + 日本語)',
  charNameSetting: 'Show character names in Character mode',
  charSourceSetting: 'Show anime titles under characters (assist)',
  currentRoundSection: 'Current Board',
  resetRoundBtn: 'Reset Current Board',
  revealAllBtn: 'Reveal Answers',
  advancedSaveHeader: 'Advanced: Save Code (JSON) Import / Export',
  savedDaysNote: (days) => `${days} played day(s) saved locally. Export your Save Code (JSON) to transfer devices.`,
  copySaveBtn: 'Copy Save Code (JSON)',
  copiedSaveBtn: 'Copied!',
  downloadJsonBtn: 'Download JSON',
  importPlaceholder: 'Paste your exported Save Code (JSON) here...',
  importBtn: 'Import & Restore',
  helpModalTitle: 'How to Play',
  helpIntro: 'Find 4 hidden groups of 4 anime or characters! You get 4 hearts and 4 Pair Hints (1 per group).',
  helpDiffHeader: 'Difficulty Tiers',
  helpTip1Title: 'Pair Hint: ',
  helpTip1Body: 'Stuck? Tap Hint to highlight 2 tiles from an unsolved group (1 hint for each of the 4 groups, numbered if multiple are active).',
  helpTip2Title: 'One Away & Duplicate Guard: ',
  helpTip2Body: '3/4 matches trigger a One Away alert. Repeating an already-tried wrong combo costs no hearts.',
  helpTip3Title: 'Zoom & Bangumi Links: ',
  helpTip3Body: 'Long-press or tap the magnifier for full art. Solved tiles link directly to Bangumi.',
  openTutorialBtn: 'View How to Play',
  startPlayingBtn: 'Start Playing',
  inspirationPrefix: 'Credits: Inspired by',
  posterIncludeAnswers: 'Include solved category names on poster',
  posterAlt: 'Bangumi Connections Result Poster',
  posterRendering: 'Rendering visual result poster...',
  posterCopyBlocked: 'Clipboard image copy is blocked here—use "Save PNG" or long-press/right-click the image.',
  posterCopiedImg: 'Image Copied!',
  posterCopyImg: 'Copy Poster',
  posterDownloadPng: 'Save PNG',
  posterCopiedText: 'Emoji Text Copied',
  posterCopyText: 'Copy Emoji Grid Text',
  posterGridTitleGuesses: 'YOUR GUESS TIMELINE',
  posterGridTitleOverview: 'BOARD OVERVIEW',
  posterSolvedCategories: 'SOLVED CATEGORIES',
  posterFooter: 'Bangumi Connections · Daily 4×4 ACG Puzzle',
  posterSolvedSummary: (n) => `${n}/4 Solved`,
  posterSolvedBadge: (n) => `${n}/4 SOLVED`,
  posterTagHit: 'HIT!',
  posterTagOneAway: '1 AWAY',
  posterTagDodge: 'DODGE',
  posterTagMiss: 'MISS',
  noHintsLeftToast: 'All 4 hints used—trust your anime instincts!',
  maxSelectedToast: '4 already selected — deselect one or submit',
  allGroupsHintedToast: 'All remaining unsolved groups already have hints!',
  allSolvedToast: 'All 4 groups cracked!',
  gameOverToast: 'Out of hearts—let’s see the full reveal!',
  revealedAllToast: 'All answers revealed',
  resetDoneToast: 'Board reset—fresh start!',
  importSuccessToast: 'Save data imported!',
  importSuccessMsg: 'Imported successfully',
  importInvalidMsg: 'Invalid save format: missing stats field',
  importParseFailMsg: 'Failed to parse JSON—please check the pasted text',
  achUnlockBanner: (icon, title, count) =>
    `${icon} Achievement Unlocked: ${title}${count > 1 ? ` (+${count - 1} more)` : ''}`,
};

export function getUI(lang: Lang): UIText {
  return lang === 'en' ? EN_UI : ZH_UI;
}

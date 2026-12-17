/**
 * FNV-1a 32-bit 字符串哈希，用于将日期与模式转为稳定无符号整数种子
 */
export function hashStringToSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 确定性伪随机数生成器（返回 [0, 1)）
 */
export function createPrng(seed: string | number): () => number {
  let state = typeof seed === 'number' ? seed >>> 0 : hashStringToSeed(seed);
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 确定性 Fisher-Yates 洗牌（不修改原数组）
 */
export function seededShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 从数组中按确定性随机抽取不重复的 N 项
 */
export function seededSample<T>(items: readonly T[], count: number, rng: () => number): T[] {
  if (items.length <= count) return seededShuffle(items, rng);
  return seededShuffle(items, rng).slice(0, count);
}

/**
 * 获取东八区（UTC+8）当前日期字符串 YYYY-MM-DD
 */
export function getChinaDateString(now: Date = new Date()): string {
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const cst = new Date(utcMs + 8 * 3600_000);
  const y = cst.getFullYear();
  const m = String(cst.getMonth() + 1).padStart(2, '0');
  const d = String(cst.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 对 YYYY-MM-DD 日期字符串按天偏移（正数向后，负数向前）
 */
export function shiftDateString(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + offsetDays * 86_400_000);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * 计算某个 YYYY-MM-DD 距离起点日期（2026-01-01）的期号（第 #N 期）
 */
export function getPuzzleNumber(dateStr: string): number {
  const epoch = Date.UTC(2026, 0, 1);
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((target - epoch) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

/**
 * 校验日期是否落在允许的回溯范围内（今天及过去 maxDaysBack 天）
 */
export function isValidArchiveDate(dateStr: string, todayStr: string, maxDaysBack = 30): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [y, m, d] = dateStr.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(y, m - 1, d);
  if (Number.isNaN(targetUtc)) return false;
  // 校验日期真实有效（防止 2026-02-31 之类的非法日期）
  const check = new Date(targetUtc);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return false;
  }
  const diffDays = Math.round((todayUtc - targetUtc) / 86_400_000);
  return diffDays >= 0 && diffDays <= maxDaysBack;
}

/**
 * 生成包含今天在内的过去 N 天日期列表（倒序：今天在前）
 */
export function getRecentDateList(todayStr: string, days: number): string[] {
  const [y, m, d] = todayStr.split('-').map(Number);
  const base = Date.UTC(y, m - 1, d);
  const result: string[] = [];
  for (let i = 0; i < days; i++) {
    const dt = new Date(base - i * 86_400_000);
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    result.push(`${yy}-${mm}-${dd}`);
  }
  return result;
}

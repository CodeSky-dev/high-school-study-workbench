export const WEEKDAY_SHORT = ["日", "一", "二", "三", "四", "五", "六"] as const;
export const WEEKDAY_FULL = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string): boolean {
  if (!DATE_KEY_RE.test(value)) return false;
  const parsed = parseDateKey(value);
  return toDateKey(parsed) === value;
}

export function toDateKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [year = 1970, month = 1, day = 1] = key.split("-").map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return date;
}

export function addDaysKey(key: string, delta: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + delta);
  return toDateKey(date);
}

export function daysBetween(fromKey: string, toKey: string): number {
  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);
  return Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000);
}

export function formatShortDate(key: string): string {
  const date = parseDateKey(key);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatLongDate(key: string): string {
  const date = parseDateKey(key);
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatDueLabel(key: string, todayKey: string): { label: string; overdue: boolean } {
  const diff = daysBetween(todayKey, key);
  if (diff < 0) return { label: `逾期 ${Math.abs(diff)} 天`, overdue: true };
  if (diff === 0) return { label: "今天", overdue: false };
  if (diff === 1) return { label: "明天", overdue: false };
  if (diff === 2) return { label: "后天", overdue: false };
  return { label: formatShortDate(key), overdue: false };
}

export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe} 分钟`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins === 0 ? `${hours} 小时` : `${hours} 小时 ${mins} 分`;
}

export function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 6) return "夜深了";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  if (hour < 23) return "晚上好";
  return "夜深了";
}

export function nowIso(): string {
  return new Date().toISOString();
}

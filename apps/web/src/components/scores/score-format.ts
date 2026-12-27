import type { ExamBaselineMode } from "@study/core";

export const BASELINE_MODE_META: Record<ExamBaselineMode, string> = {
  previous: "较上一场",
  "same-type": "较同类型上一场",
  "same-scope": "较同范围上一场",
  custom: "较指定基准",
  none: "不对比基准",
};

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function signedText(value: number | null | undefined, unit = ""): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const rounded = round1(value);
  if (Math.abs(rounded) < 0.05) return `0${unit}`;
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)}${unit}`;
}

/** Positive rankChange means moved up in ranking (improvement). */
export function rankDeltaLabel(delta: number | null | undefined): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) return "—";
  const rounded = Math.round(delta);
  if (rounded === 0) return "持平";
  return `${rounded > 0 ? "前进" : "后退"} ${Math.abs(rounded)} 名`;
}

export function percentileShiftLabel(shift: number | null | undefined): string {
  if (shift === null || shift === undefined || !Number.isFinite(shift)) return "—";
  const rounded = round1(shift);
  if (Math.abs(rounded) < 0.05) return "百分位持平";
  return `百分位${rounded > 0 ? "前移" : "后移"} ${Math.abs(rounded)}`;
}

/** Returns Tailwind semantic text class where positive input = improvement. */
export function improvementClass(value: number | null | undefined): string {
  if (value === null || value === undefined || Math.abs(value) < 0.05) return "text-ink-2";
  return value > 0 ? "text-success" : "text-danger";
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${round1(value)}%`;
}

export function computeExamTotal(exam: { scores: readonly { score: number }[] }): number {
  return round1(exam.scores.reduce((sum, item) => sum + item.score, 0));
}

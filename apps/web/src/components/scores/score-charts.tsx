import type { ReactNode } from "react";
import { SUBJECT_META, type ExamPoint, type Subject } from "@study/core";
import { formatPercent, improvementClass, round1 } from "./score-format";

export const SVG_FONT = "var(--font-body)";
export const SVG_LINE = "var(--line)";
export const SVG_TEXT_SECONDARY = "var(--ink-secondary)";
export const SVG_INK = "var(--ink)";
export const SVG_ACCENT = "var(--chart-highlight)";

const SVG_W = 720;
const SVG_H = 268;
const PAD_L = 54;
const PAD_R = 26;
const PAD_T = 26;
const PAD_B = 50;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

export interface LineChartDatum {
  id: string;
  xLabel: string;
  shortLabel: string;
  value: number;
  valueText: string;
  metaText: string;
}

function computeNiceDomain(values: number[], referenceValues: number[], invertY: boolean, fixed?: [number, number]): [number, number] {
  if (fixed) return fixed;
  const pool = [...values, ...referenceValues].filter((v) => Number.isFinite(v));
  if (pool.length === 0) return [0, 100];
  const rawMin = Math.min(...pool);
  const rawMax = Math.max(...pool);
  const span = Math.max(1, rawMax - rawMin);
  const pad = span * 0.22;
  let low = rawMin - pad;
  let high = rawMax + pad;
  if (!invertY && rawMin >= 0) low = Math.max(0, low);
  if (invertY) {
    low = Math.max(0, low);
    high = Math.min(100, high);
    if (high - low < 4) high = Math.min(100, low + 4);
  }
  if (high - low < 1) high = low + 1;
  return [low, high];
}

export function LineTrendChart({
  points,
  ariaLabel,
  formatTick = (v) => `${Math.round(v)}`,
  fixedDomain,
  referenceLines = [],
  smallerIsBetter = false,
  selectedId = null,
}: {
  points: LineChartDatum[];
  ariaLabel: string;
  formatTick?: (value: number) => string;
  fixedDomain?: [number, number];
  referenceLines?: { value: number; label: string; emphasis?: boolean }[];
  smallerIsBetter?: boolean;
  selectedId?: string | null;
}) {
  const domain = computeNiceDomain(points.map((p) => p.value), referenceLines.map((r) => r.value), smallerIsBetter, fixedDomain);
  const [dLow, dHigh] = domain;
  const span = dHigh - dLow || 1;
  // Normal SVG: larger value higher on canvas. smallerIsBetter inverts so smaller value is higher.
  const yOf = (v: number) =>
    smallerIsBetter
      ? PAD_T + ((v - dLow) / span) * PLOT_H
      : PAD_T + ((dHigh - v) / span) * PLOT_H;
  const xOf = (index: number) =>
    points.length <= 1 ? PAD_L + PLOT_W / 2 : PAD_L + (index / (points.length - 1)) * PLOT_W;

  const coords = points.map((p, i) => ({ x: xOf(i), y: yOf(p.value), point: p }));
  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const stride = Math.max(1, Math.ceil(points.length / 7));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const value = smallerIsBetter ? dLow + span * ratio : dHigh - span * ratio;
    const y = smallerIsBetter ? PAD_T + PLOT_H * ratio : PAD_T + PLOT_H * ratio;
    return { value, y };
  });

  const edgeAnchor = (index: number): "start" | "middle" | "end" =>
    coords.length <= 1 ? "middle" : index === 0 ? "start" : index === coords.length - 1 ? "end" : "middle";

  return (
    <div>
      <p className="mb-1.5 text-[11px] text-ink-3 sm:hidden">左右滑动查看完整图表</p>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="w-full min-w-[480px]" role="img" aria-label={ariaLabel}>
          {ticks.map((tick, i) => (
            <g key={i}>
              <line x1={PAD_L} x2={SVG_W - PAD_R} y1={tick.y} y2={tick.y} stroke={SVG_LINE} strokeWidth="1" />
              <text x={PAD_L - 9} y={tick.y + 4} textAnchor="end" fontSize="11" fill={SVG_TEXT_SECONDARY} style={{ fontFamily: SVG_FONT }}>
                {formatTick(tick.value)}
              </text>
            </g>
          ))}
          {referenceLines.map((ref, i) => {
            const y = yOf(ref.value);
            if (y < PAD_T - 2 || y > PAD_T + PLOT_H + 2) return null;
            return (
              <g key={`ref-${i}`}>
                <line
                  x1={PAD_L}
                  x2={SVG_W - PAD_R}
                  y1={y}
                  y2={y}
                  stroke={ref.emphasis ? SVG_ACCENT : SVG_TEXT_SECONDARY}
                  strokeWidth="1.4"
                  strokeDasharray="5 4"
                />
                <text x={SVG_W - PAD_R} y={y - 5} textAnchor="end" fontSize="10.5" fill={ref.emphasis ? SVG_ACCENT : SVG_TEXT_SECONDARY} style={{ fontFamily: SVG_FONT }}>
                  {ref.label}
                </text>
              </g>
            );
          })}
          {coords.length >= 2 ? (
            <polyline points={polyline} fill="none" stroke={SVG_ACCENT} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          ) : null}
          {coords.map(({ x, y, point }, index) => {
            const isSelected = selectedId ? point.id === selectedId : index === coords.length - 1;
            return (
              <g key={point.id}>
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 5.5 : 4.5}
                  fill={isSelected ? SVG_ACCENT : "var(--p-color-bg-surface)"}
                  stroke={SVG_ACCENT}
                  strokeWidth="2"
                >
                  <title>{point.metaText}</title>
                </circle>
                <text
                  x={x}
                  y={Math.max(12, y - 11)}
                  textAnchor={edgeAnchor(index)}
                  fontSize="11"
                  fontWeight={isSelected ? "650" : "450"}
                  fill={isSelected ? SVG_INK : SVG_TEXT_SECONDARY}
                  style={{ fontFamily: SVG_FONT, fontVariantNumeric: "tabular-nums" }}
                >
                  {point.valueText}
                </text>
                {(index % stride === 0 || index === coords.length - 1) ? (
                  <text x={x} y={SVG_H - 26} textAnchor={edgeAnchor(index)} fontSize="11" fill={isSelected ? SVG_INK : SVG_TEXT_SECONDARY} style={{ fontFamily: SVG_FONT }}>
                    {point.xLabel}
                  </text>
                ) : null}
                {(index % stride === 0 || index === coords.length - 1) ? (
                  <text x={x} y={SVG_H - 10} textAnchor={edgeAnchor(index)} fontSize="10.5" fill={SVG_TEXT_SECONDARY} style={{ fontFamily: SVG_FONT }}>
                    {point.shortLabel}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function SubjectMultiLineChart({
  series,
  subjects,
  mode,
}: {
  series: readonly ExamPoint[];
  subjects: readonly Subject[];
  mode: "rate" | "score";
}) {
  const allValues: number[] = [];
  for (const point of series) {
    for (const subject of subjects) {
      const entry = point.bySubject[subject];
      if (entry) allValues.push(mode === "rate" ? entry.rate : entry.score);
    }
  }
  const domain = computeNiceDomain(allValues, mode === "rate" ? [60, 80] : [], false);
  const [dLow, dHigh] = domain;
  const span = dHigh - dLow || 1;
  const yOf = (v: number) => PAD_T + ((dHigh - v) / span) * PLOT_H;
  const xOf = (index: number) =>
    series.length <= 1 ? PAD_L + PLOT_W / 2 : PAD_L + (index / (series.length - 1)) * PLOT_W;
  const stride = Math.max(1, Math.ceil(series.length / 7));

  return (
    <div>
      <p className="mb-1.5 text-[11px] text-ink-3 sm:hidden">左右滑动查看完整图表</p>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full min-w-[500px]"
          role="img"
          aria-label={mode === "rate" ? "六科得分率走势图" : "六科计分走势对比图"}
        >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = PAD_T + PLOT_H * (1 - ratio);
          const value = dLow + span * ratio;
          return (
            <g key={ratio}>
              <line x1={PAD_L} x2={SVG_W - PAD_R} y1={y} y2={y} stroke={SVG_LINE} strokeWidth="1" />
              <text x={PAD_L - 9} y={y + 4} textAnchor="end" fontSize="11" fill={SVG_TEXT_SECONDARY} style={{ fontFamily: SVG_FONT }}>
                {mode === "rate" ? `${Math.round(value)}%` : Math.round(value)}
              </text>
            </g>
          );
        })}
        {subjects.map((subject) => {
          const present = series
            .map((point, index) => {
              const entry = point.bySubject[subject];
              if (!entry) return null;
              const v = mode === "rate" ? entry.rate : entry.score;
              return { x: xOf(index), y: yOf(v), v, point };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);
          const color = SUBJECT_META[subject].color;
          return (
            <g key={subject}>
              {present.length >= 2 ? (
                <polyline
                  points={present.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
                  fill="none"
                  stroke={color}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}
              {present.map((p, i) => (
                <circle key={p.point.exam.id} cx={p.x} cy={p.y} r={i === present.length - 1 ? 4.5 : 3.4} fill={color} stroke="var(--p-color-bg-surface)" strokeWidth="1.5">
                  <title>{`${p.point.exam.name}（${p.point.exam.date}）· ${subject}：${p.v}${mode === "rate" ? "% 得分率" : ` 分（满分 ${p.point.bySubject[subject]?.maxScore ?? "—"}）`}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
          {series.map((point, index) =>
            index % stride === 0 || index === series.length - 1 ? (
              <text
                key={point.exam.id}
                x={xOf(index)}
                y={SVG_H - 12}
                textAnchor={series.length <= 1 ? "middle" : index === 0 ? "start" : index === series.length - 1 ? "end" : "middle"}
                fontSize="11"
                fill={SVG_TEXT_SECONDARY}
                style={{ fontFamily: SVG_FONT }}
              >
                {point.exam.date.slice(5).replace("-", "/")}
              </text>
            ) : null,
          )}
        </svg>
      </div>
    </div>
  );
}

/** Dual score-rate bars with fixed value/delta columns — native HTML so text never scales down or clips. */
export function SubjectRateCompareChart({ point }: { point: ExamPoint }) {
  return (
    <div role="img" aria-label={`${point.exam.name} 各科得分率与基准对比图`}>
      <div className="mb-2.5 flex items-center gap-3 text-[11px] text-ink-3">
        <span className="w-14 shrink-0 sm:w-16">科目</span>
        <span className="min-w-0 flex-1">得分率（上条基准 · 下条本场）</span>
        <span className="w-12 shrink-0 text-right">得分率</span>
        <span className="w-12 shrink-0 text-right">较基准</span>
      </div>
      <div className="space-y-3.5">
        {point.subjects.map((entry) => {
          const base = point.baseline?.scores.find((s) => s.subject === entry.subject);
          const baseRate = base ? (base.score / base.maxScore) * 100 : null;
          const curW = Math.min(100, Math.max(0, entry.rate));
          const baseW = baseRate === null ? 0 : Math.min(100, Math.max(0, baseRate));
          return (
            <div key={entry.subject} className="flex items-center gap-3">
              <span className="flex w-14 shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-ink sm:w-16">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: SUBJECT_META[entry.subject].color }}
                  aria-hidden="true"
                />
                {entry.subject}
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="h-2 w-full rounded-[3px] bg-[var(--p-color-bg-surface-secondary)]">
                  {baseRate !== null ? (
                    <div
                      className="h-full rounded-[3px] bg-[var(--chart-muted)] opacity-75"
                      style={{ width: `${Math.max(1, baseW)}%` }}
                      title={`${entry.subject} 基准得分率：${formatPercent(baseRate)}`}
                    />
                  ) : null}
                </div>
                <div className="h-2.5 w-full rounded-[3px] bg-[var(--p-color-bg-surface-secondary)]">
                  <div
                    className="h-full rounded-[3px]"
                    style={{ width: `${Math.max(1.5, curW)}%`, backgroundColor: SUBJECT_META[entry.subject].color }}
                    title={`本场得分：${entry.score}/${entry.maxScore}（得分率 ${entry.rate}%）`}
                  />
                </div>
              </div>
              <span className="w-12 shrink-0 text-right text-xs font-semibold tabular text-ink">{formatPercent(entry.rate)}</span>
              <span className={`w-12 shrink-0 whitespace-nowrap text-right text-xs tabular ${improvementClass(entry.deltaRate)}`}>
                {entry.deltaRate === null ? "—" : `${entry.deltaRate >= 0 ? "+" : "−"}${round1(Math.abs(entry.deltaRate))}`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Diverging bar chart for grade-assignment delta (assigned minus raw), built with native HTML. */
export function AssignmentDeltaChart({
  items,
}: {
  items: readonly { id: string; label: string; rawScore: number; score: number; delta: number }[];
}) {
  const maxAbs = Math.max(6, ...items.map((item) => Math.abs(item.delta)));
  const domainMax = Math.ceil(maxAbs / 2) * 2 + 2;
  const halfBarMaxPct = 42;
  const ticks = [domainMax, domainMax / 2, 0, -domainMax / 2, -domainMax];
  const minWidth = items.length > 12 ? items.length * 38 : undefined;

  return (
    <div className="overflow-x-auto" role="img" aria-label="原始分与赋分损益对比柱状图，正值表示赋分高于原始分">
      <div style={minWidth ? { minWidth } : undefined}>
        <div className="mt-2 flex gap-2">
          <div className="relative h-[168px] w-8 shrink-0 text-right text-[11px] leading-none text-ink-3 tabular">
            {ticks.map((v, i) => (
              <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 25}%` }}>
                {v > 0 ? `+${v}` : v}
              </span>
            ))}
          </div>
          <div className="relative h-[168px] min-w-0 flex-1">
            {[0, 25, 50, 75, 100].map((top, i) => (
              <div
                key={top}
                className={`absolute inset-x-0 border-t ${i === 2 ? "border-[var(--line-strong)]" : "border-line"}`}
                style={{ top: `${top}%` }}
              />
            ))}
            <div className="relative flex h-full items-stretch">
              {items.map((item) => {
                const hPct = Math.min(halfBarMaxPct, (Math.abs(item.delta) / domainMax) * halfBarMaxPct);
                const positive = item.delta >= 0;
                const neutral = Math.abs(item.delta) < 0.05;
                const barColor = neutral
                  ? "var(--chart-muted)"
                  : positive
                    ? "var(--p-color-bg-fill-success)"
                    : "var(--p-color-bg-fill-critical)";
                const labelClass = neutral ? "text-ink-3" : positive ? "text-success" : "text-danger";
                const deltaText = `${item.delta >= 0 ? "+" : "−"}${round1(Math.abs(item.delta))}`;
                return (
                  <div key={item.id} className="relative min-w-0 flex-1">
                    <div
                      className="absolute left-1/2 w-5 -translate-x-1/2 rounded-[3px] sm:w-7"
                      style={{
                        backgroundColor: barColor,
                        height: `${Math.max(hPct, 0.8)}%`,
                        ...(positive ? { bottom: "50%" } : { top: "50%" }),
                      }}
                      title={`${item.label}：卷面原始分 ${item.rawScore} → 计分赋分 ${item.score}（${deltaText} 分）`}
                    />
                    <span
                      className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[2px] bg-[var(--p-color-bg-surface)] px-1 text-[11px] font-semibold tabular ${labelClass}`}
                      style={
                        positive
                          ? { bottom: `calc(50% + ${hPct}% + 4px)` }
                          : { top: `calc(50% + ${hPct}% + 4px)` }
                      }
                    >
                      {deltaText}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <div className="w-8 shrink-0" />
          <div className="flex min-w-0 flex-1">
            {items.map((item) => (
              <span key={item.id} className="min-w-0 flex-1 truncate text-center text-xs text-ink-3 tabular" title={item.label}>
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ChartLegend({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2">{children}</div>;
}

import type { ExamPoint } from "@study/core";
import { round1 } from "@study/core";
import { SVG_FONT, SVG_INK, SVG_LINE, SVG_TEXT_SECONDARY } from "./score-charts";
import { signedText } from "./score-format";

interface BridgeStep {
  id: string;
  label: string;
  kind: "total" | "delta";
  startValue: number;
  endValue: number;
  delta: number | null;
  subText: string;
  title: string;
}

/** Strictly conserved score-change waterfall over subjects shared by current & baseline. */
export function ScoreBridgeChart({ point }: { point: ExamPoint }) {
  const baseline = point.baseline;
  const shared = point.subjects.filter((s) => s.inBaseline && s.deltaScore !== null);
  if (!baseline || shared.length === 0) return null;

  const sharedBaseTotal = round1(
    shared.reduce((sum, entry) => {
      const base = baseline.scores.find((s) => s.subject === entry.subject);
      return sum + (base?.score ?? 0);
    }, 0),
  );
  const sharedCurrentTotal = round1(sharedBaseTotal + (point.sharedDeltaTotal ?? 0));

  const steps: BridgeStep[] = [
    {
      id: "baseline-total",
      label: "基准",
      kind: "total",
      startValue: 0,
      endValue: sharedBaseTotal,
      delta: null,
      subText: `${sharedBaseTotal}`,
      title: `基准考试「${baseline.name}」在共有 ${shared.length} 科上的合计：${sharedBaseTotal} 分`,
    },
  ];

  let running = sharedBaseTotal;
  for (const entry of [...shared].sort((a, b) => (a.deltaScore ?? 0) - (b.deltaScore ?? 0))) {
    const delta = round1(entry.deltaScore ?? 0);
    steps.push({
      id: entry.subject,
      label: entry.subject,
      kind: "delta",
      startValue: running,
      endValue: round1(running + delta),
      delta,
      subText: signedText(delta),
      title: `${entry.subject}：${round1(entry.score - delta)} → ${entry.score} 分（${signedText(delta, " 分")}，得分率 ${entry.rate}%）`,
    });
    running = round1(running + delta);
  }

  steps.push({
    id: "current-total",
    label: "本场",
    kind: "total",
    startValue: 0,
    endValue: sharedCurrentTotal,
    delta: null,
    subText: `${sharedCurrentTotal}`,
    title: `本场「${point.exam.name}」在共有 ${shared.length} 科上的合计：${sharedCurrentTotal} 分`,
  });

  const allLevels = steps.flatMap((s) => (s.kind === "total" ? [s.endValue] : [s.startValue, s.endValue]));
  const minLevel = Math.min(...allLevels);
  const maxLevel = Math.max(...allLevels);
  const rangePad = Math.max(8, (maxLevel - minLevel) * 0.28);
  const dLow = Math.max(0, Math.floor(minLevel - rangePad));
  const dHigh = Math.ceil(maxLevel + rangePad * 0.6);
  const span = Math.max(1, dHigh - dLow);

  const w = 760;
  const h = 282;
  const padL = 58;
  const padR = 22;
  const padT = 30;
  const padB = 46;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const yOf = (v: number) => padT + ((dHigh - v) / span) * plotH;
  const slot = plotW / steps.length;
  const barW = Math.min(54, slot * 0.64);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--p-color-bg-fill-success)]" aria-hidden="true" />提分科目
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--p-color-bg-fill-critical)]" aria-hidden="true" />失分拖累科目
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--chart-muted)]" aria-hidden="true" />合计柱
        </span>
        <span className="ml-auto tabular">共有科目净变化 {signedText(point.sharedDeltaTotal, " 分")}</span>
      </div>
      <p className="mb-1.5 text-[11px] text-ink-3 sm:hidden">左右滑动查看完整瀑布图</p>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[540px]" role="img" aria-label={`分数涨跌归因瀑布图：从基准合计 ${sharedBaseTotal} 分到本场合计 ${sharedCurrentTotal} 分`}>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padT + plotH * (1 - ratio);
            const value = round1(dLow + span * ratio);
            return (
              <g key={ratio}>
                <line x1={padL} x2={w - padR} y1={y} y2={y} stroke={SVG_LINE} strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill={SVG_TEXT_SECONDARY} style={{ fontFamily: SVG_FONT }}>
                  {value}
                </text>
              </g>
            );
          })}
          {steps.map((step, i) => {
            const cx = padL + slot * i + slot / 2;
            const isTotal = step.kind === "total";
            const topY = isTotal ? yOf(step.endValue) : yOf(Math.max(step.startValue, step.endValue));
            const bottomY = isTotal ? yOf(dLow) : yOf(Math.min(step.startValue, step.endValue));
            const height = Math.max(2, bottomY - topY);
            const fill = isTotal
              ? "var(--chart-muted)"
              : (step.delta ?? 0) >= 0 ? "var(--p-color-bg-fill-success)" : "var(--p-color-bg-fill-critical)";
            const prev = steps[i - 1];
            return (
              <g key={step.id}>
                {prev && !isTotal ? (
                  <line
                    x1={cx - slot + barW / 2}
                    x2={cx - barW / 2}
                    y1={yOf(step.startValue)}
                    y2={yOf(step.startValue)}
                    stroke={SVG_TEXT_SECONDARY}
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                ) : null}
                <rect
                  x={cx - barW / 2}
                  y={topY}
                  width={barW}
                  height={height}
                  rx={3}
                  fill={fill}
                  opacity={isTotal && i === 0 ? 0.65 : 1}
                >
                  <title>{step.title}</title>
                </rect>
                <text
                  x={cx}
                  y={Math.max(13, topY - 7)}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="600"
                  fill={isTotal ? SVG_INK : (step.delta ?? 0) >= 0 ? "var(--p-color-text-success)" : "var(--p-color-text-critical)"}
                  style={{ fontFamily: SVG_FONT, fontVariantNumeric: "tabular-nums" }}
                >
                  {step.subText}
                </text>
                <text x={cx} y={h - 16} textAnchor="middle" fontSize="11.5" fill={SVG_INK} style={{ fontFamily: SVG_FONT }}>
                  {step.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {!point.hasIdenticalSubjects ? (
        <p className="mt-2 text-xs leading-5 text-ink-2">
          两场参考科目不完全一致：本图仅对两场共有 {point.sharedSubjectCount} 科做严格守恒拆解（合计变化 {signedText(point.sharedDeltaTotal, " 分")}），
          未共同参考科目：{point.missingSubjects.join("、") || "基准中另有科目"}。
        </p>
      ) : (
        <p className="mt-2 text-xs leading-5 text-ink-3">六科 Δ 之和严格等于总分净变化；纵轴按分数区间局部放大以清晰呈现单科增减。</p>
      )}
    </div>
  );
}

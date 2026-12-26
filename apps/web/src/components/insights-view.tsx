"use client";

import { Download, Flame, SlidersHorizontal, Target } from "@phosphor-icons/react";
import {
  MASTERY_META,
  REASON_META,
  REASON_ORDER,
  formatLongDate,
  formatMinutes,
  getHeatmapWeeks,
  getRollingWeekSeries,
  getStreakDays,
  getSubjectBreakdown,
  getTodayStats,
  toDateKey,
} from "@study/core";
import { useStudy } from "./study-provider";

function buildDonutSegments(entries: { subject: string; percent: number; color: string; minutes: number }[], circumference: number) {
  const result: { subject: string; percent: number; color: string; minutes: number; dash: string; offset: number }[] = [];
  let offsetAcc = 0;
  for (const entry of entries) {
    const length = (entry.percent / 100) * circumference;
    result.push({ ...entry, dash: `${length} ${circumference - length}`, offset: -offsetAcc });
    offsetAcc += length;
  }
  return result;
}

export function InsightsView() {
  const { state, setSettingsOpen, store } = useStudy();
  const todayKey = toDateKey(new Date());
  const stats = getTodayStats(state, todayKey);
  const week = getRollingWeekSeries(state, todayKey);
  const breakdown = getSubjectBreakdown(state, todayKey, 7);
  const heatmap = getHeatmapWeeks(state, todayKey, 14);
  const maxMinutes = Math.max(stats.focusGoal, ...week.map((d) => d.minutes), 60);
  const yMax = Math.ceil(maxMinutes / 30) * 30;
  const totalWeekMinutes = week.reduce((sum, d) => sum + d.minutes, 0);
  const total14WeekMinutes = heatmap.flat().reduce((sum, c) => sum + c.minutes, 0);
  const reasonCounts = REASON_ORDER.map((reason) => ({
    reason,
    label: REASON_META[reason],
    count: state.mistakes.filter((m) => m.reason === reason).length,
  })).sort((a, b) => b.count - a.count);

  // SVG geometry for weekly bars
  const svgW = 660;
  const svgH = 248;
  const padL = 42;
  const padR = 16;
  const padT = 26;
  const padB = 38;
  const plotH = svgH - padT - padB;
  const plotW = svgW - padL - padR;
  const slot = plotW / week.length;
  const barW = Math.min(42, slot * 0.56);
  const goalY = padT + plotH - (stats.focusGoal / yMax) * plotH;

  // Donut geometry
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const segments = buildDonutSegments(breakdown, circumference);
  const totalSubjectMinutes = breakdown.reduce((sum, s) => sum + s.minutes, 0);

  return (
    <div className="space-y-8 view-enter">
      <section className="panel flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center sm:px-8">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">
            <Target size={15} /> 阶段目标 · {state.profile.examName}
          </div>
          <h2 className="mt-2.5 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            距 {formatLongDate(state.profile.examDate)} 还有 <span className="serif-num mx-1 text-[1.28em] leading-none text-accent tabular">{stats.examDays}</span> 天
          </h2>
          <p className="mt-2.5 text-sm text-ink-2">
            目标方向：<strong className="font-semibold text-ink">{state.profile.targetUniversity || "写下目标院校"}</strong> · 每天稳稳推进 {stats.focusGoal} 分钟
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => setSettingsOpen(true)}><SlidersHorizontal size={16} /> 调整目标</button>
          <button type="button" className="btn btn-outline" onClick={() => {
            const blob = new Blob([store.exportJson()], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `daxue-backup-${todayKey}.json`;
            anchor.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}><Download size={16} /> 导出数据</button>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-12">
        <section className="editorial-block xl:col-span-7" aria-labelledby="week-focus-title">
          <div className="editorial-block-head">
            <div>
              <h3 id="week-focus-title" className="font-display text-2xl font-semibold text-ink">近 7 天专注趋势</h3>
              <p className="mt-0.5 text-xs text-ink-3">虚线为你的每日目标（{stats.focusGoal} 分钟）· 朱色柱为今日</p>
            </div>
            <div className="text-right">
              <p className="serif-num text-4xl leading-none text-ink tabular">{formatMinutes(totalWeekMinutes)}</p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-ink-3">近 7 天累计</p>
            </div>
          </div>

          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="mt-4 w-full" role="img" aria-label="近 7 天每日专注分钟柱状图">
            {[0, 0.5, 1].map((ratio) => {
              const value = Math.round(yMax * ratio);
              const y = padT + plotH - ratio * plotH;
              return (
                <g key={ratio}>
                  <line x1={padL} x2={svgW - padR} y1={y} y2={y} stroke="var(--line)" strokeDasharray={ratio === 0 ? undefined : "2 4"} />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="font-mono">{value}</text>
                </g>
              );
            })}
            <line x1={padL} x2={svgW - padR} y1={goalY} y2={goalY} stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="5 4" />
            {week.map((day, index) => {
              const height = (day.minutes / yMax) * plotH;
              const x = padL + index * slot + (slot - barW) / 2;
              const y = padT + plotH - height;
              const isToday = day.dateKey === todayKey;
              return (
                <g key={day.dateKey}>
                  <rect x={x} y={y} width={barW} height={Math.max(2, height)} rx={7} fill={isToday ? "var(--accent)" : "var(--brand)"} opacity={day.minutes === 0 ? 0.18 : isToday ? 1 : 0.88}>
                    <title>{`${day.dateKey}：${day.minutes} 分钟（${day.count} 段）`}</title>
                  </rect>
                  <text x={x + barW / 2} y={Math.max(padT - 6, y - 7)} textAnchor="middle" fontSize="11" fontWeight="500" fill="var(--ink-secondary)" className="font-mono tabular">
                    {day.minutes}
                  </text>
                  <text x={x + barW / 2} y={svgH - 14} textAnchor="middle" fontSize="11" fontWeight={isToday ? "700" : "500"} fill={isToday ? "var(--accent)" : "var(--ink-muted)"}>
                    {isToday ? "今天" : day.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        <section className="editorial-block xl:col-span-5" aria-labelledby="subject-mix-title">
          <div className="editorial-block-head">
            <div>
              <h3 id="subject-mix-title" className="font-display text-2xl font-semibold text-ink">近 7 天科目投入</h3>
              <p className="mt-0.5 text-xs text-ink-3">看看时间有没有都流向你最擅长的那一科</p>
            </div>
          </div>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <svg width={152} height={152} viewBox="0 0 152 152" role="img" aria-label="科目专注占比圆环图" className="shrink-0">
              <circle cx={76} cy={76} r={radius} fill="none" stroke="var(--surface-muted)" strokeWidth={14} />
              {segments.map((seg) => (
                <circle
                  key={seg.subject}
                  cx={76}
                  cy={76}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={14}
                  strokeLinecap="butt"
                  strokeDasharray={seg.dash}
                  strokeDashoffset={seg.offset}
                  transform="rotate(-90 76 76)"
                >
                  <title>{`${seg.subject}：${seg.minutes} 分钟（${seg.percent}%）`}</title>
                </circle>
              ))}
              <text x={76} y={77} textAnchor="middle" fontSize="28" fill="var(--ink)" className="serif-num">
                {(totalSubjectMinutes / 60).toFixed(1)}h
              </text>
              <text x={76} y={95} textAnchor="middle" fontSize="10" fill="var(--ink-muted)">近 7 天</text>
            </svg>
            <ul className="hairline-divide w-full flex-1">
              {breakdown.slice(0, 6).map((item) => (
                <li key={item.subject} className="flex items-center justify-between py-1.5 text-xs">
                  <span className="flex items-center gap-2 text-ink-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.subject}
                  </span>
                  <span className="font-mono text-ink tabular">{item.minutes}m · {item.percent}%</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <section className="editorial-block" aria-labelledby="heatmap-title">
        <div className="editorial-block-head">
          <div>
            <h3 id="heatmap-title" className="font-display text-2xl font-semibold text-ink">近 14 周坚持热力图</h3>
            <p className="mt-0.5 text-xs text-ink-3">颜色越深代表当天专注越久，横轴每列是一周（周一至周日）。</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1.5"><Flame size={14} className="text-accent" /> 当前连续 {getStreakDays(state.sessions, todayKey)} 天</span>
            <span>累计 <strong className="font-mono text-ink tabular">{Math.round(total14WeekMinutes / 60)}</strong> 小时</span>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto pb-2">
          <div className="flex min-w-[580px] gap-3">
            <div className="flex flex-col justify-between py-0.5 font-mono text-[10px] text-ink-3">
              <span>一</span><span className="invisible">二</span><span>三</span><span className="invisible">四</span><span>五</span><span className="invisible">六</span><span>日</span>
            </div>
            <div className="flex flex-1 justify-between gap-1.5">
              {heatmap.map((column, colIdx) => (
                <div key={colIdx} className="flex flex-1 flex-col gap-1.5">
                  {column.map((cell) => (
                    <div
                      key={cell.dateKey}
                      title={`${cell.dateKey} · 专注 ${cell.minutes} 分钟`}
                      aria-label={`${cell.dateKey} 专注 ${cell.minutes} 分钟`}
                      style={cell.dateKey === todayKey ? { outline: "1.5px solid var(--accent)", outlineOffset: 1 } : undefined}
                      className={`aspect-square w-full min-w-[12px] max-w-[18px] rounded-[5px] ${["heatmap-0", "heatmap-1", "heatmap-2", "heatmap-3", "heatmap-4"][cell.level] ?? "heatmap-0"}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-end gap-1.5 font-mono text-[10px] text-ink-3">
          <span>少</span>
          {[0, 1, 2, 3, 4].map((level) => <span key={level} className={`h-3 w-3 rounded-[4px] ${["heatmap-0", "heatmap-1", "heatmap-2", "heatmap-3", "heatmap-4"][level]}`} />)}
          <span>多</span>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
        <section className="editorial-block" aria-labelledby="mastery-insight-title">
          <div className="editorial-block-head">
            <h3 id="mastery-insight-title" className="font-display text-2xl font-semibold text-ink">错题掌握进度与任务完成</h3>
          </div>
          <div className="mt-5 space-y-4">
            {MASTERY_META.map((label, idx) => {
              const count = state.mistakes.filter((m) => m.mastery === idx).length;
              const pct = state.mistakes.length === 0 ? 0 : Math.round((count / state.mistakes.length) * 100);
              return (
                <div key={label}>
                  <div className="flex justify-between text-xs text-ink-2"><span>{label}</span><span className="font-mono tabular">{count} 题 · {pct}%</span></div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-cream">
                    <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%`, opacity: [1, 0.8, 0.55, 0.32][idx] }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-5 border-t border-line pt-4 text-xs text-ink-3">全部任务总完成率：<strong className="font-mono text-ink tabular">{stats.taskCompletionRate}%</strong></p>
        </section>

        <section className="editorial-block" aria-labelledby="reason-insight-title">
          <div className="editorial-block-head">
            <div>
              <h3 id="reason-insight-title" className="font-display text-2xl font-semibold text-ink">错因归因排行</h3>
              <p className="mt-0.5 text-xs text-ink-3">找出最值得花时间修补的失分源头</p>
            </div>
          </div>
          {reasonCounts.every((r) => r.count === 0) ? (
            <p className="py-8 text-center text-sm text-ink-3">录入错题后，这里会统计最常见的错因。</p>
          ) : (
            <ul className="mt-5 space-y-3.5">
              {reasonCounts.map((item, index) => {
                const max = Math.max(1, reasonCounts[0]?.count ?? 1);
                return (
                  <li key={item.reason} className="flex items-center gap-3 text-xs">
                    <span className="w-5 font-mono text-[10px] text-ink-3">0{index + 1}</span>
                    <span className="w-16 shrink-0 text-ink-2">{item.label}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-cream">
                      <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(item.count / max) * 100}%` }} />
                    </div>
                    <span className="w-8 text-right font-mono text-ink tabular">{item.count}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

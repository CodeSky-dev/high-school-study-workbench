"use client";

import { Download, Edit, Target } from "@/components/icons";
import {
  MASTERY_META,
  REASON_META,
  REASON_ORDER,
  formatLongDate,
  formatMinutes,
  getHeatmapWeeks,
  getRollingWeekSeries,
  getSubjectBreakdown,
  getTodayStats,
  toDateKey,
} from "@study/core";
import { useStudy } from "./study-provider";
import { EmptyState, PageHeader, ProgressBar } from "./ui";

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
  const maxReasonCount = Math.max(1, ...reasonCounts.map((r) => r.count));

  const svgW = 660;
  const svgH = 248;
  const padL = 42;
  const padR = 16;
  const padT = 28;
  const padB = 38;
  const plotH = svgH - padT - padB;
  const plotW = svgW - padL - padR;
  const slot = plotW / week.length;
  const barW = Math.min(44, slot * 0.6);
  const goalY = padT + plotH - (stats.focusGoal / yMax) * plotH;

  const exportBackup = () => {
    const blob = new Blob([store.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `duxue-backup-${todayKey}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="view-enter space-y-6">
      <PageHeader
        title="学习分析"
        meta={`${state.profile.examName} · ${formatLongDate(state.profile.examDate)}（还有 ${stats.examDays} 天）`}
        actions={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setSettingsOpen(true)}>
              <Edit size={16} aria-hidden="true" /> 调整目标
            </button>
            <button type="button" className="btn btn-primary" onClick={exportBackup}>
              <Download size={16} aria-hidden="true" /> 导出备份
            </button>
          </>
        }
      />

      <section className="panel p-4 sm:p-5" aria-label="考试目标摘要">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Target size={20} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-ink">
                目标院校：{state.profile.targetUniversity || "未设置"}
              </p>
              <p className="mt-1 text-xs text-ink-2">每日专注目标 {stats.focusGoal} 分钟 · 当前年级 {state.profile.grade}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="panel grid grid-cols-2 xl:grid-cols-4" aria-label="关键学习指标">
        <div className="border-b border-r border-line p-4 sm:p-5 xl:border-b-0">
          <p className="text-xs font-medium text-ink-2">今日专注</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular">{stats.focusMinutes} <span className="text-sm font-normal text-ink-2">分钟</span></p>
          <p className="mt-1 text-xs text-ink-3">已完成 {stats.focusSessions} 段</p>
        </div>
        <div className="border-b border-line p-4 sm:p-5 xl:border-b-0 xl:border-r">
          <p className="text-xs font-medium text-ink-2">近 7 天专注</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular">{formatMinutes(totalWeekMinutes)}</p>
          <p className="mt-1 text-xs text-ink-3">日均 {Math.round(totalWeekMinutes / 7)} 分钟</p>
        </div>
        <div className="border-r border-line p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-2">连续学习</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular">{stats.streakDays} <span className="text-sm font-normal text-ink-2">天</span></p>
          <p className="mt-1 text-xs text-ink-3">按有专注记录的自然日统计</p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-2">错题收录</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular">{state.mistakes.length} <span className="text-sm font-normal text-ink-2">道</span></p>
          <p className="mt-1 text-xs text-ink-3">仍在复习 {stats.reviewMistakeCount} 道</p>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <section className="section-block xl:col-span-7" aria-labelledby="week-focus-title">
          <div className="section-head">
            <div>
              <h2 id="week-focus-title" className="section-title">近 7 天每日专注时长</h2>
              <p className="mt-1 text-xs text-ink-2">单位：分钟</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[var(--p-border-radius-050)] bg-[var(--chart-highlight)]" aria-hidden="true" />今天</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[var(--p-border-radius-050)] bg-[var(--chart-muted)]" aria-hidden="true" />其他日期</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-[var(--ink-secondary)]" aria-hidden="true" />目标 {stats.focusGoal}</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="min-w-[460px] w-full" role="img" aria-label={`近 7 天每日专注分钟柱状图，每日目标 ${stats.focusGoal} 分钟`}>
              {[0, 0.5, 1].map((ratio) => {
                const value = Math.round(yMax * ratio);
                const y = padT + plotH - ratio * plotH;
                return (
                  <g key={ratio}>
                    <line x1={padL} x2={svgW - padR} y1={y} y2={y} stroke="var(--line)" strokeWidth="1" />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--ink-secondary)" style={{ fontFamily: "var(--font-body)" }}>
                      {value}
                    </text>
                  </g>
                );
              })}
              {goalY >= padT && goalY <= padT + plotH ? (
                <line x1={padL} x2={svgW - padR} y1={goalY} y2={goalY} stroke="var(--ink-secondary)" strokeWidth="1.5" strokeDasharray="5 4" />
              ) : null}
              {week.map((day, index) => {
                const height = (day.minutes / yMax) * plotH;
                const x = padL + index * slot + (slot - barW) / 2;
                const y = padT + plotH - height;
                const isToday = day.dateKey === todayKey;
                return (
                  <g key={day.dateKey}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      rx={4}
                      ry={4}
                      height={Math.max(day.minutes > 0 ? 4 : 0, height)}
                      fill={isToday ? "var(--chart-highlight)" : "var(--chart-muted)"}
                    >
                      <title>{`${day.dateKey}：专注 ${day.minutes} 分钟，共 ${day.count} 段`}</title>
                    </rect>
                    <text
                      x={x + barW / 2}
                      y={Math.max(padT - 8, y - 7)}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isToday ? "650" : "450"}
                      fill={isToday ? "var(--brand-text)" : "var(--ink-secondary)"}
                      style={{ fontFamily: "var(--font-body)" }}
                    >
                      {day.minutes}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={svgH - 14}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight={isToday ? "650" : "450"}
                      fill={isToday ? "var(--brand-text)" : "var(--ink-secondary)"}
                      style={{ fontFamily: "var(--font-body)" }}
                    >
                      {isToday ? "今天" : day.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        <section className="section-block xl:col-span-5" aria-labelledby="subject-mix-title">
          <div className="section-head">
            <div>
              <h2 id="subject-mix-title" className="section-title">近 7 天科目投入</h2>
              <p className="mt-1 text-xs text-ink-2">按专注分钟数从高到低排列</p>
            </div>
            <span className="text-sm font-semibold text-ink tabular">{formatMinutes(breakdown.reduce((sum, s) => sum + s.minutes, 0))}</span>
          </div>

          {breakdown.length === 0 ? (
            <EmptyState title="近 7 天暂无科目专注数据" description="完成专注计时后，这里会显示各科目投入占比。" />
          ) : (
            <ul className="space-y-4">
              {breakdown.slice(0, 6).map((item) => (
                <li key={item.subject}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-medium text-ink">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
                      {item.subject}
                    </span>
                    <span className="text-ink-2 tabular">{item.minutes} 分钟 · {item.percent}%</span>
                  </div>
                  <ProgressBar value={item.percent} label={`${item.subject}专注占比 ${item.percent}%`} color={item.color} className="!h-1.5" />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="section-block" aria-labelledby="heatmap-title">
        <div className="section-head">
          <div>
            <h2 id="heatmap-title" className="section-title">近 14 周每日记录</h2>
            <p className="mt-1 text-xs text-ink-2">每列代表一周（周一至周日），每格代表一天</p>
          </div>
          <span className="text-xs text-ink-2">14 周累计 <strong className="font-semibold text-ink tabular">{Math.round(total14WeekMinutes / 60)}</strong> 小时</span>
        </div>

        <div className="overflow-x-auto pb-2" tabIndex={0} role="region" aria-label="近 14 周专注热力图，可横向滚动">
          <div className="flex min-w-[560px] gap-2">
            <div className="flex flex-col justify-between py-0.5 text-[11px] text-ink-3">
              <span>一</span><span className="invisible">二</span><span>三</span><span className="invisible">四</span><span>五</span><span className="invisible">六</span><span>日</span>
            </div>
            <div className="flex flex-1 justify-between gap-1.5">
              {heatmap.map((column, colIdx) => (
                <div key={colIdx} className="flex w-[20px] shrink-0 flex-col gap-1.5">
                  {column.map((cell) => (
                    <div
                      key={cell.dateKey}
                      title={`${cell.dateKey}：专注 ${cell.minutes} 分钟`}
                      role="img"
                      aria-label={`${cell.dateKey} 专注 ${cell.minutes} 分钟`}
                      style={
                        cell.dateKey === todayKey
                          ? { boxShadow: "0 0 0 2px var(--ink)" }
                          : undefined
                      }
                      className={`aspect-square w-full ${["heatmap-0", "heatmap-1", "heatmap-2", "heatmap-3", "heatmap-4"][cell.level] ?? "heatmap-0"}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
          <span>深色外框标记今天的位置</span>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="heatmap-0 h-3 w-3" aria-hidden="true" /><span>0 分钟</span>
            <span className="heatmap-1 ml-1 h-3 w-3" aria-hidden="true" /><span>&lt;45</span>
            <span className="heatmap-2 ml-1 h-3 w-3" aria-hidden="true" /><span>45–89</span>
            <span className="heatmap-3 ml-1 h-3 w-3" aria-hidden="true" /><span>90–149</span>
            <span className="heatmap-4 ml-1 h-3 w-3" aria-hidden="true" /><span>≥150 分钟</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <section className="section-block" aria-labelledby="mastery-insight-title">
          <div className="section-head">
            <h2 id="mastery-insight-title" className="section-title">错题掌握情况</h2>
            <span className="text-xs text-ink-3">共 {state.mistakes.length} 道</span>
          </div>
          {state.mistakes.length === 0 ? (
            <EmptyState title="尚未收录错题" description="在错题本中添加错题后，这里会显示掌握进度。" />
          ) : (
            <div className="space-y-4">
              {MASTERY_META.map((label, idx) => {
                const count = state.mistakes.filter((m) => m.mastery === idx).length;
                const pct = Math.round((count / state.mistakes.length) * 100);
                return (
                  <div key={label}>
                    <div className="mb-1.5 flex justify-between text-xs text-ink-2">
                      <span className="font-medium text-ink">{label}</span>
                      <span className="tabular">{count} 道 · {pct}%</span>
                    </div>
                    <ProgressBar value={pct} label={`${label}占比 ${pct}%`} className="!h-2" />
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-5 border-t border-line pt-4 text-xs text-ink-2">
            全部任务总完成率：<strong className="font-semibold text-ink tabular">{stats.taskCompletionRate}%</strong>
          </p>
        </section>

        <section className="section-block" aria-labelledby="reason-insight-title">
          <div className="section-head">
            <h2 id="reason-insight-title" className="section-title">错因分布</h2>
            <span className="text-xs text-ink-3">按错题数量统计</span>
          </div>
          {reasonCounts.every((r) => r.count === 0) ? (
            <EmptyState title="暂无错因统计" description="录入错题并选择错因后，这里会汇总主要失分原因。" />
          ) : (
            <ul className="space-y-4">
              {reasonCounts.map((item) => (
                <li key={item.reason} className="text-xs">
                  <div className="mb-1.5 flex items-center justify-between text-ink-2">
                    <span className="font-medium text-ink">{item.label}</span>
                    <span className="tabular">{item.count} 道</span>
                  </div>
                  <ProgressBar value={(item.count / maxReasonCount) * 100} label={`${item.label}：${item.count} 道`} className="!h-2" />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

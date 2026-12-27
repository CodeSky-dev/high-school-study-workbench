"use client";

import { useMemo, useState } from "react";
import { Add, Edit, Eye, Scale } from "@/components/icons";
import {
  SUBJECT_META,
  buildExamSeries,
  resolveOrderedSubjects,
  subjectShortName,
  type ExamBaselineMode,
  type Subject,
} from "@study/core";
import { useStudy } from "../study-provider";
import { EmptyState, Tag } from "../ui";
import { LineTrendChart, SubjectMultiLineChart } from "./score-charts";
import { BASELINE_MODE_META, formatPercent, improvementClass, rankDeltaLabel, signedText } from "./score-format";
import { ScoreBridgeChart } from "./waterfall-chart";

type TrendMetric = "total" | "rate" | "rank" | "percentile";
const BASELINE_MODES: ExamBaselineMode[] = ["previous", "same-type", "same-scope", "none"];

export function ScoresTrendTab() {
  const { state, openExamModal, setViewingExamId, setExamProfileOpen } = useStudy();
  const [baselineMode, setBaselineMode] = useState<ExamBaselineMode>("previous");
  const [explicitBaselineId, setExplicitBaselineId] = useState<string | null>(null);
  const [metric, setMetric] = useState<TrendMetric>("total");
  const [subjectChartMode, setSubjectChartMode] = useState<"rate" | "score">("rate");
  const [hiddenSubjects, setHiddenSubjects] = useState<Subject[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);

  const series = useMemo(
    () =>
      buildExamSeries(state.examRecords, state.examProfile, {
        baselineMode,
        explicitBaselineId,
      }),
    [state.examRecords, state.examProfile, baselineMode, explicitBaselineId],
  );

  const orderedSubjects = useMemo(
    () => resolveOrderedSubjects(state.examProfile, state.examRecords).slice(0, 6),
    [state.examProfile, state.examRecords],
  );
  const visibleSubjects = orderedSubjects.filter((s) => !hiddenSubjects.includes(s));

  // Waterfall focus: user-selected exam or latest exam that has a baseline.
  const defaultBridgePoint = [...series].reverse().find((p) => p.baseline !== null) ?? series[series.length - 1] ?? null;
  const bridgePoint =
    (selectedExamId ? series.find((p) => p.exam.id === selectedExamId) : null) ?? defaultBridgePoint;

  const profile = state.examProfile;

  const mainChart = (() => {
    if (metric === "total") {
      const refs: { value: number; label: string; emphasis?: boolean }[] = [];
      if (profile) refs.push({ value: profile.targetTotalScore, label: `目标 ${profile.targetTotalScore}`, emphasis: true });
      if (profile?.specialLine != null) refs.push({ value: profile.specialLine, label: `特招参考 ${profile.specialLine}` });
      if (profile?.undergraduateLine != null) refs.push({ value: profile.undergraduateLine, label: `本科参考 ${profile.undergraduateLine}` });
      return {
        ariaLabel: "历次考试总分走势图",
        points: series.map((p) => ({
          id: p.exam.id,
          xLabel: p.exam.date.slice(5).replace("-", "/"),
          shortLabel: p.exam.name.slice(0, 6),
          value: p.totalScore,
          valueText: `${Math.round(p.totalScore)}`,
          metaText: `${p.exam.name}（${p.exam.date}）：总分 ${p.totalScore} / ${p.totalMaxScore} 分（得分率 ${p.totalRate}%）${p.missingSubjects.length > 0 ? `，缺 ${p.missingSubjects.join("、")}` : ""}`,
        })),
        refs,
        formatTick: (v: number) => `${Math.round(v)}`,
        smallerIsBetter: false,
      };
    }
    if (metric === "rate") {
      return {
        ariaLabel: "历次考试总得分率走势图",
        points: series.map((p) => ({
          id: p.exam.id,
          xLabel: p.exam.date.slice(5).replace("-", "/"),
          shortLabel: p.exam.name.slice(0, 6),
          value: p.totalRate,
          valueText: `${Math.round(p.totalRate)}%`,
          metaText: `${p.exam.name}：总得分率 ${p.totalRate}%（跨满分试卷可比）`,
        })),
        refs: [] as { value: number; label: string; emphasis?: boolean }[],
        formatTick: (v: number) => `${Math.round(v)}%`,
        smallerIsBetter: false,
      };
    }
    if (metric === "percentile") {
      return {
        ariaLabel: "年级排名百分位走势图，越靠上表示年级位置越靠前",
        points: series
          .filter((p) => p.gradeTopPercent !== null)
          .map((p) => ({
            id: p.exam.id,
            xLabel: p.exam.date.slice(5).replace("-", "/"),
            shortLabel: p.exam.name.slice(0, 6),
            value: p.gradeTopPercent!,
            valueText: `${Math.round(p.gradeTopPercent!)}%`,
            metaText: `${p.exam.name}：年级第 ${p.gradeRank} / ${p.gradeParticipants} 名（前 ${p.gradeTopPercent}%）`,
          })),
        refs: [] as { value: number; label: string; emphasis?: boolean }[],
        formatTick: (v: number) => `${Math.round(v)}%`,
        smallerIsBetter: true,
      };
    }
    return {
      ariaLabel: "年级排名走势变化图",
      points: series
        .filter((p) => p.gradeRank !== null)
        .map((p) => ({
          id: p.exam.id,
          xLabel: p.exam.date.slice(5).replace("-", "/"),
          shortLabel: p.exam.name.slice(0, 6),
          value: p.gradeRank!,
          valueText: `${p.gradeRank}`,
          metaText: `${p.exam.name}：年级第 ${p.gradeRank} 名${p.gradeParticipants ? `（共 ${p.gradeParticipants} 人）` : ""}`,
        })),
      refs: [] as { value: number; label: string; emphasis?: boolean }[],
      formatTick: (v: number) => `${Math.round(v)}`,
      smallerIsBetter: true,
    };
  })();

  if (series.length === 0) {
    return <EmptyState title="暂无趋势数据" description="录入成绩后，这里会展示总分、得分率、排名与六科走势。" />;
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <section className="panel flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4" aria-label="趋势筛选条件">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-ink-2">涨跌对比基准</span>
          <div className="switcher" role="group" aria-label="选择基准对比模式">
            {BASELINE_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                className="switcher-btn text-xs"
                data-active={baselineMode === mode}
                aria-pressed={baselineMode === mode}
                onClick={() => setBaselineMode(mode)}
              >
                {BASELINE_MODE_META[mode]}
              </button>
            ))}
          </div>
          {baselineMode !== "none" ? (
            <label className="sr-only" htmlFor="explicit-baseline-select">指定基准考试</label>
          ) : null}
          {baselineMode !== "none" ? (
            <select
              id="explicit-baseline-select"
              className="input select w-auto py-1 text-xs"
              value={explicitBaselineId ?? ""}
              onChange={(e) => {
                const value = e.target.value || null;
                setExplicitBaselineId(value);
                if (value) setBaselineMode("custom");
              }}
              aria-label="指定基准考试（选填）"
            >
              <option value="">自动匹配</option>
              {series.map((p) => (
                <option key={p.exam.id} value={p.exam.id}>固定基准：{p.exam.name}（{p.exam.date.slice(5)}）</option>
              ))}
            </select>
          ) : null}
        </div>
        <p className="text-xs text-ink-3">
          提示：跨校联考与校内考试难度不同，切换「较同类型」或「较同范围」更能反映真实进退。
        </p>
      </section>

      {/* Main trend */}
      <section className="section-block" aria-labelledby="score-main-trend-title">
        <div className="section-head flex-wrap">
          <div>
            <h2 id="score-main-trend-title" className="section-title">
              {metric === "total" ? "总分走势" : metric === "rate" ? "总得分率走势" : metric === "percentile" ? "年级百分位走势" : "年级名次走势"}
            </h2>
            <p className="mt-1 text-xs text-ink-2">
              {metric === "total"
                ? "不同满分试卷直接比总分可能失真，可切换「得分率」消除满分差异"
                : metric === "rate"
                  ? "总得分率 = 已录入科目分数之和 ÷ 满分之和，适合跨周测/月考对比"
                  : "百分位 = 排名 ÷ 参考人数 × 100%，越靠上越靠前（比绝对名次更稳定）"}
            </p>
          </div>
          <div className="switcher" role="group" aria-label="切换趋势指标">
            {(
              [
                ["total", "总分"],
                ["rate", "得分率"],
                ["percentile", "年级百分位"],
                ["rank", "年级名次"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className="switcher-btn text-xs"
                data-active={metric === key}
                aria-pressed={metric === key}
                onClick={() => setMetric(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {mainChart.points.length === 0 ? (
          <EmptyState
            title="未填写该指标所需数据"
            description={metric === "rank" || metric === "percentile" ? "在录入成绩时填写「年级排名」与「年级人数」后即可查看排名走势。" : "请先录入考试分数。"}
            action={
              series.length > 0 ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => openExamModal(series[series.length - 1]!.exam)}>
                  补充最近一场排名
                </button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
              <span>{mainChart.smallerIsBetter ? "纵轴越靠上表示名次越靠前（正值排名在上方）" : "圆点悬停可查看详情，点击下方场次标签可定位瀑布归因"}</span>
              {metric === "rate" || metric === "percentile" ? <span>纵轴单位：百分比 %</span> : <span>纵轴单位：分 / 名次</span>}
            </div>
            <LineTrendChart
              points={mainChart.points}
              ariaLabel={mainChart.ariaLabel}
              formatTick={mainChart.formatTick}
              referenceLines={mainChart.refs}
              smallerIsBetter={mainChart.smallerIsBetter}
              selectedId={bridgePoint?.exam.id ?? null}
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-3" role="group" aria-label="选择场次查看涨跌归因">
              <span className="mr-1 text-xs text-ink-3">归因场次：</span>
              {series.slice(-10).map((point) => {
                const active = bridgePoint?.exam.id === point.exam.id;
                return (
                  <button
                    key={point.exam.id}
                    type="button"
                    className={`btn btn-sm text-xs ${active ? "btn-outline" : "btn-tertiary"}`}
                    aria-pressed={active}
                    onClick={() => setSelectedExamId(point.exam.id)}
                  >
                    {point.exam.date.slice(5).replace("-", "/")} {point.exam.name.slice(0, 6)}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Waterfall attribution */}
      {bridgePoint ? (
        <section className="section-block" aria-labelledby="score-waterfall-title">
          <div className="section-head flex-wrap">
            <div>
              <h2 id="score-waterfall-title" className="section-title">
                分数涨跌归因瀑布 · {bridgePoint.exam.name}
              </h2>
              <p className="mt-1 text-xs text-ink-2">
                {bridgePoint.baseline ? `对比基准：${bridgePoint.baseline.name}（${bridgePoint.baseline.date}）` : "首场记录暂无对比基准"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => setViewingExamId(bridgePoint.exam.id)}>
                <Eye size={14} aria-hidden="true" /> 查看本场复盘
              </button>
              <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => openExamModal(bridgePoint.exam)}>
                <Edit size={14} aria-hidden="true" /> 编辑
              </button>
            </div>
          </div>
          {bridgePoint.baseline ? (
            <ScoreBridgeChart point={bridgePoint} />
          ) : (
            <EmptyState title="再录入 1 场考试即可生成分数归因" description="瀑布图会精确拆解每一科为总分贡献了多少增量或失分。" />
          )}
        </section>
      ) : null}

      {/* Six-subject trend */}
      <section className="section-block" aria-labelledby="score-subject-multi-title">
        <div className="section-head flex-wrap">
          <div>
            <h2 id="score-subject-multi-title" className="section-title">六科走势叠加</h2>
            <p className="mt-1 text-xs text-ink-2">点击科目标签可显示或隐藏对应折线，缺考场次不绘制该点</p>
          </div>
          <div className="switcher" role="group" aria-label="切换六科图纵轴口径">
            <button
              type="button"
              className="switcher-btn text-xs"
              data-active={subjectChartMode === "rate"}
              aria-pressed={subjectChartMode === "rate"}
              onClick={() => setSubjectChartMode("rate")}
            >
              得分率 %
            </button>
            <button
              type="button"
              className="switcher-btn text-xs"
              data-active={subjectChartMode === "score"}
              aria-pressed={subjectChartMode === "score"}
              onClick={() => setSubjectChartMode("score")}
            >
              计分分数
            </button>
          </div>
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {orderedSubjects.map((subject) => {
            const active = !hiddenSubjects.includes(subject);
            return (
              <button
                key={subject}
                type="button"
                className={`btn btn-sm text-xs ${active ? "btn-outline" : "btn-tertiary opacity-60"}`}
                aria-pressed={active}
                onClick={() =>
                  setHiddenSubjects((prev) =>
                    prev.includes(subject) ? prev.filter((s) => s !== subject) : [...prev, subject],
                  )
                }
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: SUBJECT_META[subject].color }} aria-hidden="true" />
                {subjectShortName(subject)} · {subject}
              </button>
            );
          })}
        </div>
        {visibleSubjects.length > 0 ? (
          <SubjectMultiLineChart series={series} subjects={visibleSubjects} mode={subjectChartMode} />
        ) : (
          <p className="py-8 text-center text-xs text-ink-3">已隐藏全部科目，点击上方科目标签重新显示。</p>
        )}
      </section>

      {/* Exam history table */}
      <section className="section-block" aria-labelledby="exam-history-table-title">
        <div className="section-head">
          <h2 id="exam-history-table-title" className="section-title">历次成绩与排名一览</h2>
          <span className="text-xs text-ink-2 tabular">共 {series.length} 场</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>日期 / 考试</th>
                <th>总分（得分率）</th>
                <th>较基准</th>
                <th>年级排名</th>
                <th>名次变化</th>
                <th>科目完整度</th>
                <th className="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {[...series].reverse().map((point) => (
                <tr key={point.exam.id}>
                  <td>
                    <button
                      type="button"
                      className="text-left font-medium text-ink underline decoration-transparent underline-offset-4 hover:decoration-current"
                      onClick={() => setViewingExamId(point.exam.id)}
                    >
                      {point.exam.name}
                    </button>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3 tabular">
                      <span>{point.exam.date}</span>
                      {point.exam.isDemo ? <Tag tone="warning">演示</Tag> : null}
                    </div>
                  </td>
                  <td className="tabular">
                    <span className="font-semibold text-ink">{point.totalScore}</span>
                    <span className="text-xs text-ink-3"> / {point.totalMaxScore}（{formatPercent(point.totalRate)}）</span>
                  </td>
                  <td className={`tabular ${improvementClass(point.sharedDeltaTotal ?? point.deltaTotal)}`}>
                    {point.baseline ? signedText(point.sharedDeltaTotal ?? point.deltaTotal, " 分") : "—"}
                  </td>
                  <td className="tabular">
                    {point.gradeRank !== null ? (
                      <>
                        <span className="font-medium">{point.gradeRank}</span>
                        {point.gradeTopPercent !== null ? <span className="ml-1 text-xs text-ink-3">（前 {formatPercent(point.gradeTopPercent)}）</span> : null}
                      </>
                    ) : "—"}
                  </td>
                  <td className={`text-xs tabular ${improvementClass(point.deltaGradeRank)}`}>{rankDeltaLabel(point.deltaGradeRank)}</td>
                  <td>
                    {point.isFullSelection ? (
                      <Tag tone="success">6/6 科</Tag>
                    ) : (
                      <Tag tone="caution">{point.subjectCount}/6 科</Tag>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => setViewingExamId(point.exam.id)}>复盘</button>
                      <button type="button" className="btn btn-ghost btn-sm text-xs" onClick={() => openExamModal(point.exam)}>编辑</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
          <Scale size={13} aria-hidden="true" />
          <span>赋分科目若按排名换算，排名口径须为全省或同选科群体，校内总分排名不等同于单科排名。</span>
          <button type="button" className="btn btn-plain btn-sm ml-auto text-xs" onClick={() => openExamModal(null)}>
            <Add size={14} aria-hidden="true" /> 录入下一场
          </button>
        </div>
      </section>

      {profile ? null : (
        <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-xs text-ink-2">
          <span>尚未设置选科档案，当前图表已按已录入科目自动排列。</span>
          <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => setExamProfileOpen(true)}>设置选科</button>
        </div>
      )}
    </div>
  );
}

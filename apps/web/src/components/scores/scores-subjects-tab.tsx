"use client";

import { useMemo } from "react";
import { Book, Calculator, Gauge } from "@/components/icons";
import {
  REASON_META,
  SUBJECT_META,
  resolveOrderedSubjects,
  summarizeSubjectStats,
  type ExamPoint,
  type Subject,
} from "@study/core";
import { useStudy } from "../study-provider";
import { EmptyState, Tag } from "../ui";
import { AssignmentDeltaChart } from "./score-charts";
import { formatPercent, improvementClass, rankDeltaLabel, signedText } from "./score-format";

/** Score-rate bars + target line for a single subject across exams. */
function SubjectRateTargetChart({
  series,
  subject,
  targetScore,
}: {
  series: readonly ExamPoint[];
  subject: Subject;
  targetScore: number | null;
}) {
  const points = series
    .map((p) => ({ point: p, entry: p.bySubject[subject] }))
    .filter((item): item is { point: ExamPoint; entry: NonNullable<ExamPoint["bySubject"][Subject]> } => Boolean(item.entry));

  if (points.length === 0) {
    return <EmptyState title={`暂无${subject}成绩记录`} description="录入包含该科的考试后自动绘制单科趋势。" />;
  }

  const rates = points.map((p) => p.entry.rate);
  const maxScore = points[points.length - 1]!.entry.maxScore;
  const targetRate = targetScore !== null ? Math.min(105, (targetScore / Math.max(1, maxScore)) * 100) : null;
  const pool = targetRate !== null ? [...rates, targetRate] : rates;
  const rawMin = Math.max(0, Math.min(...pool) - 14);
  const rawMax = Math.min(100, Math.max(...pool) + 12);
  const dLow = Math.max(0, Math.floor(rawMin / 10) * 10);
  const dHigh = Math.min(100, Math.max(dLow + 20, Math.ceil(rawMax / 10) * 10));
  const domainSpan = dHigh - dLow || 1;
  const targetVisible = targetRate !== null && targetRate >= dLow && targetRate <= dHigh;
  const targetBottomPct = targetRate !== null ? ((targetRate - dLow) / domainSpan) * 100 : 0;
  const minWidth = points.length > 10 ? points.length * 42 : undefined;
  const tickValues = [dHigh, dLow + domainSpan / 2, dLow];

  return (
    <div role="img" aria-label={`${subject}历次得分率与单科目标对比图`}>
      {targetRate !== null ? (
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
          <span className="text-ink-3">纵轴为得分率（{dLow}%–{dHigh}%）</span>
          <span className="inline-flex items-center gap-1.5 tabular">
            <span
              className="inline-block w-5 border-t-2 border-dashed"
              style={{ borderColor: "var(--p-color-bg-fill-emphasis)" }}
              aria-hidden="true"
            />
            单科目标 {targetScore} 分（{targetRate.toFixed(1)}%）
          </span>
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <div style={minWidth ? { minWidth } : undefined}>
          <div className="mt-1 flex gap-2 pt-6">
            <div className="relative h-[180px] w-9 shrink-0 text-right text-[11px] leading-none text-ink-3 tabular">
              {tickValues.map((val, i) => (
                <span key={val} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 50}%` }}>
                  {Math.round(val)}%
                </span>
              ))}
            </div>
            <div className="relative h-[180px] min-w-0 flex-1">
              {[0, 50, 100].map((top) => (
                <div key={top} className="absolute inset-x-0 border-t border-line" style={{ top: `${top}%` }} />
              ))}
              {targetVisible && targetRate !== null ? (
                <div
                  className="absolute inset-x-0 border-t-2 border-dashed"
                  style={{
                    bottom: `${targetBottomPct}%`,
                    borderColor: "var(--p-color-bg-fill-emphasis)",
                  }}
                  title={`单科目标：${targetScore} 分（得分率 ${targetRate.toFixed(1)}%）`}
                />
              ) : null}
              <div className="relative flex h-full items-stretch">
                {points.map(({ point, entry }) => {
                  const barPct = Math.min(100, Math.max(3, ((entry.rate - dLow) / domainSpan) * 100));
                  return (
                    <div key={point.exam.id} className="relative min-w-0 flex-1">
                      <div
                        className="absolute bottom-0 left-1/2 w-6 -translate-x-1/2 rounded-t-[4px] opacity-90 sm:w-9"
                        style={{ height: `${barPct}%`, backgroundColor: SUBJECT_META[subject].color }}
                        title={`${point.exam.name}（${point.exam.date}）：${entry.score} / ${entry.maxScore} 分，得分率 ${entry.rate}%`}
                      />
                      <span
                        className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[2px] bg-[var(--p-color-bg-surface)] px-1 text-xs font-semibold tabular text-ink"
                        style={{ bottom: `calc(${barPct}% + 5px)` }}
                      >
                        {Math.round(entry.score)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <div className="w-9 shrink-0" />
            <div className="flex min-w-0 flex-1">
              {points.map(({ point }) => (
                <span key={point.exam.id} className="min-w-0 flex-1 whitespace-nowrap text-center text-xs text-ink-3 tabular">
                  {point.exam.date.slice(5).replace("-", "/")}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ScoresSubjectsTab({
  series,
  selectedSubject,
  onSelectSubject,
}: {
  series: readonly ExamPoint[];
  selectedSubject: Subject | null;
  onSelectSubject: (subject: Subject) => void;
}) {
  const { state, openCalculator, openMistakesForExam, openPaceForSubject, setViewingExamId } = useStudy();
  const orderedSubjects = useMemo(
    () => resolveOrderedSubjects(state.examProfile, state.examRecords).slice(0, 6),
    [state.examProfile, state.examRecords],
  );
  const activeSubject: Subject | null =
    selectedSubject && (orderedSubjects.length === 0 || orderedSubjects.includes(selectedSubject))
      ? selectedSubject
      : orderedSubjects[0] ?? null;

  const stats = useMemo(
    () => (activeSubject ? summarizeSubjectStats(series, activeSubject) : null),
    [series, activeSubject],
  );

  const subjectEntries = useMemo(() => {
    if (!activeSubject) return [];
    return series
      .map((point) => ({ point, entry: point.bySubject[activeSubject] }))
      .filter((item): item is { point: ExamPoint; entry: NonNullable<ExamPoint["bySubject"][Subject]> } => Boolean(item.entry))
      .reverse();
  }, [series, activeSubject]);

  const assignmentSamples = useMemo(
    () =>
      series
        .map((p) => {
          const e = p.bySubject[activeSubject ?? "化学"];
          if (!e || e.rawScore === null || e.assignedDelta === null) return null;
          return {
            id: p.exam.id,
            label: p.exam.date.slice(5).replace("-", "/"),
            rawScore: e.rawScore,
            score: e.score,
            delta: e.assignedDelta,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    [series, activeSubject],
  );

  if (!activeSubject || !stats) {
    return <EmptyState title="暂无单科数据" description="录入成绩后即可查看每一科的得分率、波动性与排名画像。" />;
  }

  const targetScore = state.examProfile?.subjectTargets.find((t) => t.subject === activeSubject)?.targetScore ?? null;

  return (
    <div className="space-y-4">
      {/* Subject selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="选择查看科目画像">
          {orderedSubjects.map((subject) => {
            const active = subject === activeSubject;
            return (
              <button
                key={subject}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active}
                className={`btn btn-sm ${active ? "btn-primary" : "btn-outline"}`}
                onClick={() => onSelectSubject(subject)}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: active ? "currentColor" : SUBJECT_META[subject].color }}
                  aria-hidden="true"
                />
                {subject}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => openCalculator(activeSubject)}>
            <Calculator size={14} aria-hidden="true" /> 赋分试算
          </button>
          <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => openMistakesForExam("", activeSubject)}>
            <Book size={14} aria-hidden="true" /> 本科错题
          </button>
          <button type="button" className="btn btn-outline btn-sm text-xs" onClick={() => openPaceForSubject(activeSubject)}>
            <Gauge size={14} aria-hidden="true" /> {activeSubject}配时训练
          </button>
        </div>
      </div>

      {/* Stats strip */}
      <section className="panel p-4 sm:p-5" aria-labelledby="subject-stat-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 id="subject-stat-heading" className="section-title">{activeSubject}画像概览</h2>
            <Tag tone={stats.volatilityTone}>{stats.volatilityLabel}</Tag>
          </div>
          <span className="text-xs text-ink-3 tabular">样本 {stats.count} 场 · 得分率标准差 {stats.rateStdDev} 个百分点</span>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <dt className="text-xs text-ink-2">最近一次</dt>
            <dd className="mt-1 text-xl font-semibold text-ink tabular">{stats.lastScore ?? "—"}</dd>
            <dd className="text-xs text-ink-3">得分率 {formatPercent(stats.lastRate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">平均计分</dt>
            <dd className="mt-1 text-xl font-semibold text-ink tabular">{stats.averageScore ?? "—"}</dd>
            <dd className="text-xs text-ink-3">平均得分率 {formatPercent(stats.averageRate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">最高 / 最低</dt>
            <dd className="mt-1 text-lg font-semibold text-ink tabular">{stats.bestScore ?? "—"} / {stats.lowestScore ?? "—"}</dd>
            <dd className="text-xs text-ink-3">历史区间</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">近 3 场均得分率</dt>
            <dd className="mt-1 text-xl font-semibold text-ink tabular">{formatPercent(stats.recentThreeAverageRate)}</dd>
            <dd className="text-xs text-ink-3">近期水平参考</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">平均年级百分位</dt>
            <dd className="mt-1 text-xl font-semibold text-ink tabular">
              {stats.averageRankTopPercent !== null ? `前 ${stats.averageRankTopPercent}%` : "—"}
            </dd>
            <dd className="text-xs text-ink-3">按填了排名的场次</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">平均赋分损益</dt>
            <dd className={`mt-1 text-xl font-semibold tabular ${improvementClass(stats.averageAssignedDelta)}`}>
              {stats.averageAssignedDelta !== null ? signedText(stats.averageAssignedDelta, " 分") : "—"}
            </dd>
            <dd className="text-xs text-ink-3">{stats.assignedSampleCount} 场填了原始分</dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <section className="section-block xl:col-span-7" aria-labelledby="subject-rate-target-title">
          <div className="section-head">
            <div>
              <h2 id="subject-rate-target-title" className="section-title">得分率走势{targetScore !== null ? "与目标线" : ""}</h2>
              <p className="mt-1 text-xs text-ink-2">
                柱顶数字为计分分数；{targetScore !== null ? `已设单科目标 ${targetScore} 分` : "可在选科与目标中设置单科目标线"}
              </p>
            </div>
          </div>
          <SubjectRateTargetChart series={series} subject={activeSubject} targetScore={targetScore} />
        </section>

        <section className="section-block xl:col-span-5" aria-labelledby="subject-assignment-title">
          <div className="section-head">
            <div>
              <h2 id="subject-assignment-title" className="section-title">赋分损益</h2>
              <p className="mt-1 text-xs text-ink-2">计分赋分 − 卷面原始分（正数绿柱表示赋分加分）</p>
            </div>
          </div>
          {assignmentSamples.length > 0 ? (
            <AssignmentDeltaChart items={assignmentSamples} />
          ) : (
            <EmptyState
              title="填写原始分后自动分析赋分损益"
              description="等级赋分科目在录入时补充「原始分」，即可看到每次考试赋分帮你加了多少分或拉开多少差距。"
            />
          )}
        </section>
      </div>

      <section className="section-block" aria-labelledby="subject-records-title">
        <div className="section-head">
          <h2 id="subject-records-title" className="section-title">{activeSubject}历次明细</h2>
          <span className="text-xs text-ink-2 tabular">{subjectEntries.length} 次记录</span>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>考试 / 日期</th>
                <th>计分</th>
                <th>原始分</th>
                <th>得分率</th>
                <th>较基准</th>
                <th>单科年级排名</th>
                <th>名次进退</th>
                <th>错因与备注</th>
              </tr>
            </thead>
            <tbody>
              {subjectEntries.map(({ point, entry }) => (
                <tr key={point.exam.id}>
                  <td>
                    <button type="button" className="text-left font-medium text-ink hover:underline" onClick={() => setViewingExamId(point.exam.id)}>
                      {point.exam.name}
                    </button>
                    <div className="text-xs text-ink-3 tabular">{point.exam.date}</div>
                  </td>
                  <td className="font-semibold tabular">
                    {entry.score}
                    <span className="text-xs font-normal text-ink-3"> / {entry.maxScore}</span>
                  </td>
                  <td className="tabular text-ink-2">{entry.rawScore ?? "—"}</td>
                  <td className="tabular">{formatPercent(entry.rate)}</td>
                  <td className={`tabular ${improvementClass(entry.deltaScore)}`}>{entry.inBaseline ? signedText(entry.deltaScore, " 分") : "—"}</td>
                  <td className="tabular">
                    {entry.gradeRank !== null ? `${entry.gradeRank} 名` : "—"}
                    {entry.rankTopPercent !== null ? <span className="ml-1 text-xs text-ink-3">（前 {entry.rankTopPercent}%）</span> : null}
                  </td>
                  <td className={`text-xs tabular ${improvementClass(entry.rankChange)}`}>{rankDeltaLabel(entry.rankChange)}</td>
                  <td className="max-w-[220px] text-xs text-ink-2">
                    {entry.reasons.length > 0 ? (
                      <div className="mb-1 flex flex-wrap gap-1">
                        {entry.reasons.map((r) => <Tag key={r} tone="neutral">{REASON_META[r]}</Tag>)}
                      </div>
                    ) : null}
                    {entry.note || (entry.reasons.length === 0 ? "—" : "")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

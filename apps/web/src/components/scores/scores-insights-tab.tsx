"use client";

import { useMemo, useState } from "react";
import { Download, Target } from "@/components/icons";
import {
  INSIGHT_CATEGORY_META,
  buildExamReportMarkdown,
  buildExamSeries,
  computeGoalAllocation,
  examsToCsv,
  generateExamInsights,
  type ExamInsightCategory,
  type Subject,
} from "@study/core";
import { downloadTextFile } from "@/lib/backup";
import { notifyToast } from "@/lib/timer-store";
import { useStudy } from "../study-provider";
import { ProgressBar, Tag } from "../ui";
import { InsightCard } from "./insight-card";

export function ScoresInsightsTab({
  onNavigateTab,
}: {
  onNavigateTab: (tab: "subjects" | "trend", subject?: Subject) => void;
}) {
  const { state, store, registerUndo, setExamProfileOpen } = useStudy();
  const [category, setCategory] = useState<ExamInsightCategory | "all">("all");
  // Use local calendar date consistently with the rest of the app.
  const localToday = (() => {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  })();

  const report = useMemo(
    () =>
      generateExamInsights({
        records: state.examRecords,
        profile: state.examProfile,
        sessions: state.sessions,
        todayKey: localToday,
      }),
    [state.examRecords, state.examProfile, state.sessions, localToday],
  );

  const series = useMemo(
    () => buildExamSeries(state.examRecords, state.examProfile, { baselineMode: "previous" }),
    [state.examRecords, state.examProfile],
  );
  const allocation = useMemo(() => computeGoalAllocation(state.examProfile, series), [state.examProfile, series]);

  const categoryCounts = useMemo(() => {
    const map = new Map<ExamInsightCategory, number>();
    for (const item of report.items) map.set(item.category, (map.get(item.category) ?? 0) + 1);
    return map;
  }, [report.items]);

  const filteredItems = category === "all" ? report.items : report.items.filter((item) => item.category === category);

  const exportMarkdown = () => {
    const md = buildExamReportMarkdown({
      records: state.examRecords,
      profile: state.examProfile,
      sessions: state.sessions,
      todayKey: localToday,
      studentName: state.profile.studentName,
    });
    downloadTextFile(md, `笃学成绩分析报告-${localToday}.md`, "text/markdown;charset=utf-8");
    notifyToast("分析报告已导出（Markdown 格式）");
  };

  const exportCsv = () => {
    const csv = examsToCsv(state.examRecords, state.examProfile);
    downloadTextFile(csv, `笃学成绩明细-${localToday}.csv`, "text/csv;charset=utf-8");
    notifyToast("成绩明细已导出（Excel 可直接打开 CSV）");
  };

  const applySuggestedTargets = () => {
    const profile = state.examProfile;
    if (!profile || !allocation) return;
    const beforeTargets = profile.subjectTargets.map((item) => ({ ...item }));
    const subjectTargets = allocation.allocations.map((item) => ({
      subject: item.subject,
      targetScore: Math.round(item.suggestedTarget),
    }));
    const baseInput = {
      province: profile.province,
      mode: profile.mode,
      assignmentRuleId: profile.assignmentRuleId,
      subjects: profile.subjects,
      electiveSubjects: profile.electiveSubjects,
      primaryElective: profile.primaryElective,
      targetTotalScore: profile.targetTotalScore,
      specialLine: profile.specialLine,
      undergraduateLine: profile.undergraduateLine,
    };
    store.saveExamProfile({ ...baseInput, subjectTargets });
    const restore = () => store.saveExamProfile({ ...baseInput, subjectTargets: beforeTargets });
    registerUndo("应用建议单科目标", restore);
    notifyToast("已将建议单科目标写入选科档案", {
      actionLabel: "撤销",
      onAction: restore,
    });
  };

  return (
    <div className="space-y-5">
      {/* Summary & export bar */}
      <section className="panel p-4 sm:p-5" aria-labelledby="insight-engine-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="insight-engine-heading" className="section-title">笃学自动诊断</h2>
              <Tag tone="emphasis">{report.items.length} 条结论</Tag>
              {report.readiness.canCompare ? <Tag tone="success">已开启对比归因</Tag> : <Tag tone="info">基础结构分析</Tag>}
            </div>
            <p className="mt-2 text-sm leading-6 text-ink-2">{report.readiness.message}</p>
            <p className="mt-1 text-xs text-ink-3">
              诊断基于已录入分数、排名百分位、赋分规则与近 14 天专注记录实时计算；修改任意成绩后自动重算，不上传任何个人信息。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-outline btn-sm text-xs" onClick={exportCsv}>
              <Download size={14} aria-hidden="true" /> 导出成绩明细 CSV
            </button>
            <button type="button" className="btn btn-primary btn-sm text-xs" onClick={exportMarkdown}>
              <Download size={14} aria-hidden="true" /> 导出完整报告 Markdown
            </button>
          </div>
        </div>
      </section>

      {/* Goal allocation */}
      {allocation && state.examProfile ? (
        <section className="section-block" aria-labelledby="goal-allocation-title">
          <div className="section-head flex-wrap">
            <div>
              <h2 id="goal-allocation-title" className="section-title">目标差距与单科增量分配</h2>
              <p className="mt-1 text-xs text-ink-2">
                {allocation.baselineLabel} <strong className="text-ink tabular">{allocation.baselineTotal}</strong> 分 →
                目标 <strong className="text-ink tabular">{allocation.targetTotalScore}</strong> 分
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {allocation.surplus ? (
                <Tag tone="success">已达目标总分</Tag>
              ) : (
                <Tag tone="warning">还差约 {allocation.gap} 分</Tag>
              )}
              {!allocation.surplus ? (
                <button type="button" className="btn btn-outline btn-sm text-xs" onClick={applySuggestedTargets}>
                  <Target size={14} aria-hidden="true" /> 应用建议单科目标
                </button>
              ) : (
                <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => setExamProfileOpen(true)}>调整目标</button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>科目</th>
                  <th>{allocation.baselineLabel}</th>
                  <th>建议阶段增量</th>
                  <th>折算单科参考目标</th>
                  <th>满分占比进度</th>
                </tr>
              </thead>
              <tbody>
                {allocation.allocations.map((item) => (
                  <tr key={item.subject}>
                    <td className="font-medium">{item.subject}</td>
                    <td className="tabular">{item.currentAverage}</td>
                    <td className={`tabular ${item.suggestedDelta > 0 ? "text-success font-medium" : "text-ink-2"}`}>
                      {item.suggestedDelta > 0 ? `+${item.suggestedDelta} 分` : "保持"}
                    </td>
                    <td className="tabular">
                      {item.suggestedTarget} <span className="text-xs text-ink-3">/ {item.maxScore}</span>
                      {item.targetScore !== null ? (
                        <span className="ml-2 text-xs text-ink-3">（档案目标 {item.targetScore}）</span>
                      ) : null}
                    </td>
                    <td className="w-40">
                      <ProgressBar value={(item.suggestedTarget / Math.max(1, item.maxScore)) * 100} label={`${item.subject}建议目标占满分比例`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-4 py-3 text-xs text-ink-2">
          <span>尚未设置选科与目标总分，设置后可查看目标差距拆解与单科增量分配。</span>
          <button type="button" className="btn btn-outline btn-sm text-xs" onClick={() => setExamProfileOpen(true)}>设置选科与目标</button>
        </div>
      )}

      {/* Category filters */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按类别筛选诊断结论">
        <button
          type="button"
          className={`btn btn-sm ${category === "all" ? "btn-primary" : "btn-outline"}`}
          aria-pressed={category === "all"}
          onClick={() => setCategory("all")}
        >
          全部 ({report.items.length})
        </button>
        {(Object.keys(INSIGHT_CATEGORY_META) as ExamInsightCategory[]).map((key) => {
          const count = categoryCounts.get(key) ?? 0;
          if (count === 0) return null;
          return (
            <button
              key={key}
              type="button"
              className={`btn btn-sm ${category === key ? "btn-primary" : "btn-outline"}`}
              aria-pressed={category === key}
              onClick={() => setCategory(key)}
            >
              {INSIGHT_CATEGORY_META[key]} ({count})
            </button>
          );
        })}
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-ink-2">
          当前类别下暂无诊断结论。录入更多场次或调整筛选类别查看其他分析。
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => (
            <InsightCard key={item.id} item={item} onNavigateTab={onNavigateTab} />
          ))}
        </div>
      )}
    </div>
  );
}

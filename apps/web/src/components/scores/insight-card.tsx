"use client";

import { ArrowRight, ChartLine, InformationFilled, Target, WarningAltFilled } from "@/components/icons";
import {
  INSIGHT_CATEGORY_META,
  addDaysKey,
  toDateKey,
  type ExamInsightAction,
  type ExamInsightItem,
  type ExamInsightTone,
  type Subject,
} from "@study/core";
import { notifyToast } from "@/lib/timer-store";
import { useStudy } from "../study-provider";
import { Tag, type TagTone } from "../ui";

const TONE_TAG: Record<ExamInsightTone, TagTone> = {
  success: "success",
  info: "info",
  warning: "warning",
  critical: "critical",
};

const TONE_LABEL: Record<ExamInsightTone, string> = {
  success: "积极信号",
  info: "结构参考",
  warning: "需要关注",
  critical: "优先处理",
};

function ToneIcon({ tone }: { tone: ExamInsightTone }) {
  if (tone === "success") return <ChartLine size={15} className="text-success" aria-hidden="true" />;
  if (tone === "critical" || tone === "warning") return <WarningAltFilled size={15} className={tone === "critical" ? "text-danger" : "text-warning"} aria-hidden="true" />;
  return <InformationFilled size={15} className="text-ink-3" aria-hidden="true" />;
}

export function InsightCard({
  item,
  onNavigateTab,
  compact = false,
}: {
  item: ExamInsightItem;
  onNavigateTab: (tab: "subjects" | "trend", subject?: Subject) => void;
  compact?: boolean;
}) {
  const { store, setView, openDecompose, openPaceForSubject, openMistakesForExam, setViewingExamId, registerUndo } = useStudy();

  const runAction = (action: ExamInsightAction) => {
    switch (action.type) {
      case "create-task": {
        const dueDate = addDaysKey(toDateKey(new Date()), 3);
        const created = store.addTask({
          title: action.title.slice(0, 120),
          subject: action.subject,
          priority: "high",
          kind: action.taskKind,
          dueDate,
          estimatedPomodoros: Math.min(16, Math.max(1, action.pomodoros)),
          notes: `来自成绩自动诊断：${item.title}`.slice(0, 500),
        });
        registerUndo("生成学习建议任务", () => store.deleteTask(created.id));
        notifyToast(`已生成学习任务：${created.title}（${created.dueDate} 到期）`, {
          actionLabel: "查看任务",
          onAction: () => setView("tasks"),
        });
        return;
      }
      case "decompose":
        openDecompose(action.title);
        return;
      case "pace":
        openPaceForSubject(action.subject);
        return;
      case "mistakes":
        openMistakesForExam(action.examName ?? "", action.subject);
        return;
      case "view-exam":
        setViewingExamId(action.examId);
        return;
      case "view-subjects":
        onNavigateTab("subjects", item.subject ?? undefined);
        return;
      case "view-trend":
        onNavigateTab("trend");
        return;
      case "planner":
        setView("planner");
        return;
    }
  };

  return (
    <article className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Tag tone={TONE_TAG[item.tone]}>
            <span className="inline-flex items-center gap-1">
              <ToneIcon tone={item.tone} />
              {TONE_LABEL[item.tone]}
            </span>
          </Tag>
          <Tag tone="neutral">{INSIGHT_CATEGORY_META[item.category]}</Tag>
          {item.subject ? <Tag tone="info">{item.subject}</Tag> : null}
        </div>
      </div>

      <h3 className="mt-2.5 text-sm font-semibold leading-6 text-ink sm:text-[15px]">{item.title}</h3>

      <ul className="mt-2.5 space-y-1 text-xs leading-5 text-ink-2">
        {(compact ? item.evidence.slice(0, 2) : item.evidence).map((line, index) => (
          <li key={index} className="flex items-start gap-2">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--ink-muted)]" aria-hidden="true" />
            <span className="min-w-0">{line}</span>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-xs leading-5 text-ink">{item.suggestion}</p>

      {item.action || item.secondaryAction ? (
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {item.action ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => runAction(item.action!)}>
              {item.action.label}
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          ) : null}
          {item.secondaryAction ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => runAction(item.secondaryAction!)}>
              {item.secondaryAction.label}
            </button>
          ) : null}
          {item.action?.type === "create-task" ? (
            <span className="inline-flex items-center gap-1 text-xs text-ink-3">
              <Target size={12} aria-hidden="true" /> 3 天内到期 · 可 Ctrl+Z 撤销
            </span>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

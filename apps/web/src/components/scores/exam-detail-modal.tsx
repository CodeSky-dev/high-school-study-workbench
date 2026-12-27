"use client";

import { useMemo, useState } from "react";
import { Add, ArrowRight, Checkmark, Edit, Target, Timer } from "@/components/icons";
import {
  EXAM_SCOPE_META,
  EXAM_TYPE_META,
  REASON_META,
  buildExamPoint,
  buildExamSeries,
  resolveOrderedSubjects,
  type ExamActionItem,
  type ExamRecord,
  type Subject,
} from "@study/core";
import { notifyToast } from "@/lib/timer-store";
import { useStudy } from "../study-provider";
import { Modal, ProgressBar, SubjectBadge, Tag } from "../ui";
import { DeleteButton } from "../ui-delete";
import { formatPercent, improvementClass, rankDeltaLabel, signedText } from "./score-format";

function DetailBody({
  exam,
  onClose,
}: {
  exam: ExamRecord;
  onClose: () => void;
}) {
  const {
    state,
    store,
    setView,
    setViewingExamId,
    openExamModal,
    openMistakesForExam,
    openPaceForSubject,
    deleteExamRecord,
    registerUndo,
  } = useStudy();

  const [newActionText, setNewActionText] = useState("");
  const [newActionSubject, setNewActionSubject] = useState<Subject | "">("");

  const point = useMemo(() => {
    const series = buildExamSeries(state.examRecords, state.examProfile, { baselineMode: "previous" });
    const found = series.find((item) => item.exam.id === exam.id);
    if (found) return found;
    return buildExamPoint(exam, null, resolveOrderedSubjects(state.examProfile, state.examRecords));
  }, [state.examRecords, state.examProfile, exam]);

  const orderedForDisplay = point.subjects.map((s) => s.subject);
  const assignedDeltas = point.subjects
    .map((s) => s.assignedDelta)
    .filter((v): v is number => v !== null);
  const netAssignment = assignedDeltas.length > 0 ? assignedDeltas.reduce((a, b) => a + b, 0) : null;

  const weakest = [...point.subjects].sort((a, b) => a.rate - b.rate)[0] ?? null;
  const strongest = [...point.subjects].sort((a, b) => b.rate - a.rate)[0] ?? null;

  const handleGenerateTask = (action: ExamActionItem) => {
    const freshExam = store.getSnapshot().examRecords.find((r) => r.id === exam.id);
    if (!freshExam) return;
    if (action.taskId) {
      const linked = store.getSnapshot().tasks.find((t) => t.id === action.taskId);
      if (linked) {
        setViewingExamId(null);
        setView("tasks");
        return;
      }
    }
    const beforeExam: ExamRecord = freshExam;
    const created = store.createTaskForExamAction(exam.id, action.id);
    if (!created) {
      notifyToast("生成任务失败，请稍后重试");
      return;
    }
    registerUndo("考试行动生成任务", () => {
      store.deleteTask(created.id);
      store.restoreExamRecord(beforeExam);
    });
    notifyToast(`已生成学习任务，截止 ${created.dueDate}`, {
      actionLabel: "查看任务",
      onAction: () => {
        setViewingExamId(null);
        setView("tasks");
      },
    });
  };

  const submitQuickAction = () => {
    const text = newActionText.trim();
    if (!text) return;
    store.upsertExamActionItem(exam.id, { text, subject: newActionSubject || null });
    setNewActionText("");
    notifyToast("已添加改进行动");
  };

  return (
    <div className="space-y-5">
      {/* Top meta */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
          <Tag tone="info">{EXAM_TYPE_META[exam.type]}</Tag>
          <Tag tone="neutral">{EXAM_SCOPE_META[exam.scope]}</Tag>
          <span className="tabular">{exam.date}</span>
          {exam.isDemo ? <Tag tone="warning">演示数据</Tag> : null}
          {!point.isFullSelection ? <Tag tone="caution">本场录入 {point.subjectCount} 科</Tag> : null}
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => openExamModal(exam)}>
          <Edit size={14} aria-hidden="true" /> 编辑成绩与反思
        </button>
      </div>

      {/* KPI strip */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-line p-3">
          <dt className="text-xs text-ink-2">总分（得分率）</dt>
          <dd className="mt-1 text-xl font-semibold text-ink tabular">
            {point.totalScore}
            <span className="ml-1 text-xs font-normal text-ink-2">/ {point.totalMaxScore}</span>
          </dd>
          <dd className="mt-1 text-xs tabular text-ink-2">
            {formatPercent(point.totalRate)}
            {point.deltaTotal !== null ? (
              <span className={`ml-1.5 ${improvementClass(point.deltaTotal)}`}>{signedText(point.deltaTotal, " 分")}</span>
            ) : null}
          </dd>
        </div>
        <div className="rounded-xl border border-line p-3">
          <dt className="text-xs text-ink-2">年级排名</dt>
          <dd className="mt-1 text-xl font-semibold text-ink tabular">
            {exam.gradeRank ?? "—"}
            <span className="ml-1 text-xs font-normal text-ink-2">{exam.gradeParticipants ? `/ ${exam.gradeParticipants} 人` : ""}</span>
          </dd>
          <dd className="mt-1 text-xs text-ink-2 tabular">
            {point.gradeTopPercent !== null ? `前 ${formatPercent(point.gradeTopPercent)}` : "未填人数"}
            {point.deltaGradeRank !== null ? (
              <span className={`ml-1.5 ${improvementClass(point.deltaGradeRank)}`}>{rankDeltaLabel(point.deltaGradeRank)}</span>
            ) : null}
          </dd>
        </div>
        <div className="rounded-xl border border-line p-3">
          <dt className="text-xs text-ink-2">班级排名</dt>
          <dd className="mt-1 text-xl font-semibold text-ink tabular">
            {exam.classRank ?? "—"}
            <span className="ml-1 text-xs font-normal text-ink-2">{exam.classParticipants ? `/ ${exam.classParticipants} 人` : ""}</span>
          </dd>
          <dd className="mt-1 text-xs text-ink-2 tabular">
            {point.deltaClassRank !== null ? `名次${rankDeltaLabel(point.deltaClassRank)}` : exam.cityRank ? `市/联考第 ${exam.cityRank} 名` : "—"}
          </dd>
        </div>
        <div className="rounded-xl border border-line p-3">
          <dt className="text-xs text-ink-2">行动完成度</dt>
          <dd className="mt-1 text-xl font-semibold text-ink tabular">
            {point.actionDoneCount} <span className="text-xs font-normal text-ink-2">/ {point.actionTotalCount} 项</span>
          </dd>
          <ProgressBar value={point.actionTotalCount > 0 ? (point.actionDoneCount / point.actionTotalCount) * 100 : 0} label="行动完成进度" className="mt-2" />
        </div>
      </dl>

      {point.baseline ? (
        <p className="text-xs text-ink-3">涨跌对比基准：{point.baseline.name}（{point.baseline.date}）。</p>
      ) : (
        <p className="text-xs text-ink-3">这是当前序列中的首场可比记录，录入下一场考试后将自动显示分数与排名进退。</p>
      )}

      {/* Subject breakdown */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-ink">六科成绩与排名明细</h3>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>科目</th>
                <th>计分</th>
                <th>得分率</th>
                <th>较基准</th>
                <th>赋分损益</th>
                <th>单科年级排名</th>
                <th>错因与备注</th>
              </tr>
            </thead>
            <tbody>
              {point.subjects.map((entry) => {
                const base = point.baseline?.scores.find((s) => s.subject === entry.subject);
                return (
                  <tr key={entry.subject}>
                    <td><SubjectBadge subject={entry.subject} size="xs" /></td>
                    <td className="font-medium tabular">
                      {entry.score}
                      <span className="ml-1 text-xs font-normal text-ink-3">/ {entry.maxScore}</span>
                    </td>
                    <td className="tabular">{formatPercent(entry.rate)}</td>
                    <td className={`tabular ${improvementClass(entry.deltaScore)}`}>
                      {entry.inBaseline ? signedText(entry.deltaScore, " 分") : "新增科目"}
                    </td>
                    <td className={`tabular ${improvementClass(entry.assignedDelta)}`}>
                      {entry.assignedDelta !== null ? (
                        <span title={`原始分 ${entry.rawScore}`}>{signedText(entry.assignedDelta)}</span>
                      ) : base ? "—" : "—"}
                    </td>
                    <td className="tabular text-ink-2">
                      {entry.gradeRank !== null ? (
                        <>
                          第 {entry.gradeRank} 名
                          {entry.rankTopPercent !== null ? <span className="ml-1 text-xs">（前 {formatPercent(entry.rankTopPercent)}）</span> : null}
                        </>
                      ) : "—"}
                    </td>
                    <td className="max-w-[240px] text-xs text-ink-2">
                      {entry.reasons.length > 0 || entry.note ? (
                        <div className="space-y-1">
                          {entry.reasons.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {entry.reasons.map((r) => <Tag key={r} tone="neutral">{REASON_META[r]}</Tag>)}
                            </div>
                          ) : null}
                          {entry.note ? <p>{entry.note}</p> : null}
                        </div>
                      ) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {orderedForDisplay.length === 0 ? <p className="text-xs text-ink-3">暂无科目成绩。</p> : null}
      </div>

      {/* Auto summary for this exam */}
      <div className="inline-note inline-note-info">
        <div className="space-y-1.5 text-xs leading-5">
          <p className="font-medium text-ink">笃学本场速览</p>
          <ul className="space-y-1 text-ink-2">
            {weakest && strongest && weakest.subject !== strongest.subject ? (
              <li>· 本场得分率最高为 {strongest.subject}（{formatPercent(strongest.rate)}），最低为 {weakest.subject}（{formatPercent(weakest.rate)}），相差 {(strongest.rate - weakest.rate).toFixed(1)} 个百分点。</li>
            ) : null}
            {netAssignment !== null ? (
              <li className={improvementClass(netAssignment)}>
                · 赋分科目合计损益 {signedText(netAssignment, " 分")}（基于 {assignedDeltas.length} 门填写了原始分的科目：计分 − 原始分）。
              </li>
            ) : null}
            {point.gradeTopPercentChange !== null ? (
              <li>· 年级百分位较基准{point.gradeTopPercentChange >= 0 ? "前移" : "后移"} {Math.abs(point.gradeTopPercentChange)} 个百分点（当前前 {formatPercent(point.gradeTopPercent)}）。</li>
            ) : point.gradeTopPercent !== null ? (
              <li>· 当前年级百分位：前 {formatPercent(point.gradeTopPercent)}；继续记录可获得百分位进退对比。</li>
            ) : null}
          </ul>
        </div>
      </div>

      {/* Reflection */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">考后反思</h3>
          {!exam.reflection.trim() ? (
            <button type="button" className="btn btn-plain btn-sm text-xs" onClick={() => openExamModal(exam)}>
              去写复盘
            </button>
          ) : null}
        </div>
        {exam.reflection.trim() ? (
          <div className="rounded-xl border border-line bg-[var(--p-color-bg-surface-secondary)] p-3.5 text-sm leading-6 text-ink">
            {exam.reflection.split("\n").map((line, i) =>
              line.trim() ? <p key={i} className={i > 0 ? "mt-1.5" : ""}>{line}</p> : null,
            )}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-line p-3.5 text-xs text-ink-3">
            尚未填写反思。写下 1 个主要失分原因和 2 条具体改进动作，帮助下次考前快速回顾。
          </p>
        )}
      </div>

      {/* Actions */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-ink">改进行动与任务联动</h3>
        {exam.nextActions.length > 0 ? (
          <ul className="divide-y divide-[var(--line)] rounded-xl border border-line">
            {exam.nextActions.map((action) => {
              const linkedTask = action.taskId ? state.tasks.find((t) => t.id === action.taskId) : null;
              return (
                <li key={action.id} className="flex flex-wrap items-center gap-2.5 p-2.5 sm:flex-nowrap">
                  <input
                    type="checkbox"
                    className="checkbox shrink-0"
                    checked={action.done}
                    aria-label={`标记行动完成：${action.text}`}
                    onChange={() => store.toggleExamActionItem(exam.id, action.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${action.done ? "text-ink-3 line-through" : "text-ink"}`}>{action.text}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
                      {action.subject ? <span>{action.subject}</span> : null}
                      {linkedTask ? (
                        <span className={linkedTask.completed ? "text-success" : "text-info"}>
                          {linkedTask.completed ? "关联任务已完成" : `已关联任务 · ${linkedTask.dueDate} 到期`}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-tertiary btn-sm shrink-0 text-xs"
                    onClick={() => handleGenerateTask(action)}
                  >
                    {linkedTask ? <Checkmark size={13} aria-hidden="true" /> : <Target size={13} aria-hidden="true" />}
                    {linkedTask ? "查看任务" : "生成任务"}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-ink-3">暂无改进行动，可在下方直接补充。</p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <input
            className="input min-w-[180px] flex-1 text-xs"
            placeholder="补充一条可执行的改进动作（回车添加）"
            maxLength={120}
            value={newActionText}
            onChange={(e) => setNewActionText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitQuickAction();
              }
            }}
          />
          <select
            className="input select w-28 text-xs"
            aria-label="行动科目"
            value={newActionSubject}
            onChange={(e) => setNewActionSubject(e.target.value as Subject | "")}
          >
            <option value="">不限科目</option>
            {point.subjects.map((s) => <option key={s.subject} value={s.subject}>{s.subject}</option>)}
          </select>
          <button type="button" className="btn btn-outline btn-sm text-xs" disabled={!newActionText.trim() || exam.nextActions.length >= 8} onClick={submitQuickAction}>
            <Add size={14} aria-hidden="true" /> 添加
          </button>
        </div>
      </div>

      {/* Cross-module actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-secondary btn-sm text-xs"
            onClick={() => {
              onClose();
              openMistakesForExam(exam.name);
              notifyToast("已按本场考试名称筛选错题本来源，可在错题本清空搜索查看全部");
            }}
          >
            筛选本场相关错题 <ArrowRight size={13} aria-hidden="true" />
          </button>
          {weakest ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm text-xs"
              onClick={() => {
                onClose();
                openPaceForSubject(weakest.subject);
              }}
            >
              <Timer size={13} aria-hidden="true" /> {weakest.subject}配时训练
            </button>
          ) : null}
          {weakest ? (
            <button
              type="button"
              className="btn btn-plain btn-sm text-xs"
              onClick={() => {
                onClose();
                openExamModal(null, {
                  name: "",
                  date: new Date().toISOString().slice(0, 10),
                  type: exam.type,
                  scope: exam.scope,
                  scores: exam.scores.map((s) => ({ ...s })),
                  gradeParticipants: exam.gradeParticipants,
                  classParticipants: exam.classParticipants,
                });
              }}
            >
              以此为底稿新建下一场
            </button>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <DeleteButton
            label={`删除考试 ${exam.name}`}
            onDelete={() => {
              deleteExamRecord(exam);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}

export function ExamDetailModal() {
  const { viewingExamId, setViewingExamId, state } = useStudy();
  const exam = state.examRecords.find((item) => item.id === viewingExamId) ?? null;

  return (
    <Modal
      open={exam !== null}
      onClose={() => setViewingExamId(null)}
      title={exam ? exam.name : "考试复盘"}
      subtitle={exam ? `${exam.date} · 成绩、排名、反思与行动复盘` : undefined}
      maxWidth="max-w-3xl"
    >
      {exam ? (
        <DetailBody
          key={exam.id}
          exam={exam}
          onClose={() => setViewingExamId(null)}
        />
      ) : null}
    </Modal>
  );
}

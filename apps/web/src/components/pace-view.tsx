"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Add,
  Checkmark,
  Gauge,
  Pause,
  Play,
  Restart,
  SkipForward,
  Stop,
  TrashCan,
  WarningFilled,
} from "@/components/icons";
import {
  EXAM_TEMPLATES,
  SUBJECTS,
  buildPaceAdvice,
  buildPaceSectionReports,
  createId,
  formatTimer,
  nowIso,
  paceReportsToRecordFields,
  paceReportsToTrainingTasks,
  rebalancePaceSections,
  summarizePacePlan,
  templateToPacePlan,
  toDateKey,
  type PacePlan,
  type PaceSection,
  type Subject,
} from "@study/core";
import {
  PACE_RUN_STORAGE_KEY,
  completeCurrentSection,
  createPaceRun,
  finishPaceRunEarly,
  getCurrentSectionElapsed,
  getTotalRunSeconds,
  parseStoredPaceRun,
  togglePaceRun,
  type PaceRunState,
} from "@/lib/pace-runner";
import { noiseEngine } from "@/lib/noise";
import { notifyToast } from "@/lib/timer-store";
import { tapHaptic } from "@/lib/mobile-motion";
import { useStudy } from "./study-provider";
import { BookmarkSealArt, EmptyState, PageHeader, ProgressBar, SubjectBadge, Tag } from "./ui";

const STRIP_CLASSES = ["heatmap-1", "heatmap-2", "heatmap-3", "heatmap-4"] as const;

function readInitialRun(): PaceRunState | null {
  if (typeof window === "undefined") return null;
  try {
    return parseStoredPaceRun(window.localStorage.getItem(PACE_RUN_STORAGE_KEY));
  } catch {
    return null;
  }
}

function intInRange(raw: string, min: number, max: number, fallback: number): number {
  const value = Number(raw);
  if (!raw.trim() || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function PaceView() {
  const { state, store, now, setView, paceSubjectPreset } = useStudy();
  const todayKey = toDateKey(now);

  const [sourceId, setSourceId] = useState("template:math-new-gaokao");
  const [draft, setDraft] = useState<PacePlan>(() =>
    templateToPacePlan(EXAM_TEMPLATES[0]!, nowIso()),
  );
  const [run, setRun] = useState<PaceRunState | null>(readInitialRun);
  const [tickMs, setTickMs] = useState(() => Date.now());
  const [consumedPaceNonce, setConsumedPaceNonce] = useState(0);
  if (paceSubjectPreset && paceSubjectPreset.nonce !== consumedPaceNonce) {
    setConsumedPaceNonce(paceSubjectPreset.nonce);
    if (!run || run.finished) {
      const subject = paceSubjectPreset.subject;
      const templateId =
        subject === "数学" ? "math-new-gaokao"
          : subject === "语文" ? "chinese-new-gaokao"
            : subject === "英语" ? "english-new-gaokao"
              : subject === "物理" ? "physics-new-gaokao"
                : "elective-generic-75";
      const template = EXAM_TEMPLATES.find((item) => item.templateId === templateId) ?? EXAM_TEMPLATES[0]!;
      setSourceId(`template:${templateId}`);
      setDraft(templateToPacePlan(template, nowIso(), subject));
      setRun(null);
      notifyToast(`已切换为${subject}配时方案`);
    } else {
      notifyToast("当前有进行中的配时演练，未切换方案");
    }
  }
  const stopChimeRef = useRef<string | null>(null);

  const summary = useMemo(() => summarizePacePlan(draft), [draft]);
  const isCustomSource = sourceId.startsWith("saved:");
  const existingCustom = isCustomSource ? state.pacePlans.find((p) => p.id === draft.id) : undefined;

  const selectSource = (nextSourceId: string) => {
    if (run && !run.finished) {
      notifyToast("请先结束或退出当前计时演练，再切换配时方案");
      return;
    }
    setSourceId(nextSourceId);
    if (nextSourceId.startsWith("template:")) {
      const templateId = nextSourceId.slice("template:".length);
      const template = EXAM_TEMPLATES.find((item) => item.templateId === templateId) ?? EXAM_TEMPLATES[0]!;
      setDraft(templateToPacePlan(template, nowIso()));
    } else {
      const plan = state.pacePlans.find((item) => item.id === nextSourceId.slice("saved:".length));
      if (plan) {
        setDraft({ ...plan, sections: plan.sections.map((s) => ({ ...s })) });
      }
    }
    setRun(null);
  };

  useEffect(() => {
    try {
      if (run) window.localStorage.setItem(PACE_RUN_STORAGE_KEY, JSON.stringify(run));
      else window.localStorage.removeItem(PACE_RUN_STORAGE_KEY);
    } catch {
      // Continue with in-memory run if storage is unavailable.
    }
  }, [run]);

  useEffect(() => {
    if (!run?.running) return;
    const id = window.setInterval(() => setTickMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [run?.running]);

  useEffect(() => {
    if (!run || run.finished || !run.running) return;
    const section = run.plan.sections[run.sectionIndex];
    if (!section) return;
    const elapsed = getCurrentSectionElapsed(run, tickMs);
    const chimeKey = `${run.startedAt}-${run.sectionIndex}`;
    if (elapsed >= section.stopMinutes * 60 && stopChimeRef.current !== chimeKey) {
      stopChimeRef.current = chimeKey;
      noiseEngine.chime();
    }
  }, [run, tickMs]);

  // Space toggles the pace run when not typing in a field or pressing a button.
  useEffect(() => {
    if (!run || run.finished) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, button, a, [role='button'], [contenteditable='true']")) return;
      if (event.code === "Space") {
        event.preventDefault();
        setRun((prev) => (prev ? togglePaceRun(prev, Date.now()) : prev));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [run]);

  const updateSection = (index: number, patch: Partial<PaceSection>) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section, i) => (i === index ? { ...section, ...patch } : section)),
    }));
  };

  const addSection = () => {
    if (draft.sections.length >= 12) return;
    setDraft((prev) => ({
      ...prev,
      sections: [...prev.sections, { id: createId("sec"), name: "新板块", score: 10, minutes: 10, stopMinutes: 12 }],
    }));
  };

  const removeSection = (index: number) => {
    if (draft.sections.length <= 2) return;
    setDraft((prev) => ({ ...prev, sections: prev.sections.filter((_, i) => i !== index) }));
  };

  const persistDraft = () => {
    if (!draft.name.trim()) {
      notifyToast("请先填写方案名称");
      return;
    }
    if (summary.errors.length > 0) {
      notifyToast(summary.errors[0] ?? "配时方案存在需要修正的问题");
      return;
    }
    const existing = state.pacePlans.some((plan) => plan.id === draft.id);
    const saved = store.savePacePlan(
      existing
        ? { id: draft.id, name: draft.name, subject: draft.subject, durationMinutes: draft.durationMinutes, totalScore: draft.totalScore, sections: draft.sections, targetRate: draft.targetRate }
        : { name: draft.name, subject: draft.subject, durationMinutes: draft.durationMinutes, totalScore: draft.totalScore, sections: draft.sections, targetRate: draft.targetRate },
    );
    setDraft(saved);
    setSourceId(`saved:${saved.id}`);
    notifyToast(existing ? "常用配时方案已更新" : "已保存为常用配时方案");
  };

  const removeCustomPlan = () => {
    const snapshot = existingCustom ?? draft;
    store.deletePacePlan(draft.id);
    const fallback = EXAM_TEMPLATES.find((t) => t.subject === snapshot.subject) ?? EXAM_TEMPLATES[0]!;
    const nextDraft = templateToPacePlan(fallback, nowIso());
    setDraft(nextDraft);
    setSourceId(`template:${fallback.templateId}`);
    notifyToast("已删除常用配时方案", {
      actionLabel: "撤销",
      onAction: () => store.restorePacePlan(snapshot),
    });
  };

  const finalizeRunIfNeeded = (next: PaceRunState): PaceRunState => {
    if (!next.finished || next.recordSaved) return next;
    const reports = buildPaceSectionReports(next.plan.sections, next.results, next.plan.targetRate);
    const fields = paceReportsToRecordFields(next.plan, reports, toDateKey(new Date()));
    store.addPaceRecord(fields);
    return { ...next, recordSaved: true };
  };

  const startRun = () => {
    if (summary.errors.length > 0 || !draft.name.trim()) {
      notifyToast(summary.errors[0] ?? "请先填写方案名称");
      return;
    }
    const normalized: PacePlan = {
      ...draft,
      name: draft.name.trim(),
      sections: draft.sections.map((s) => ({ ...s })),
    };
    stopChimeRef.current = null;
    setRun(createPaceRun(normalized, Date.now()));
    tapHaptic(10);
    notifyToast(`开始配时演练：${normalized.name}`);
  };

  const advanceSection = (skipped: boolean) => {
    if (!run || run.finished) return;
    const next = finalizeRunIfNeeded(completeCurrentSection(run, Date.now(), skipped));
    setRun(next);
    tapHaptic(10);
  };

  const finishEarly = () => {
    if (!run || run.finished) return;
    const next = finalizeRunIfNeeded(finishPaceRunEarly(run, Date.now()));
    setRun(next);
    notifyToast("已结束本次演练并保存配时记录");
  };

  const runReports = useMemo(
    () => (run?.finished ? buildPaceSectionReports(run.plan.sections, run.results, run.plan.targetRate) : []),
    [run],
  );
  const runAdvice = useMemo(() => buildPaceAdvice(runReports), [runReports]);

  const createTrainingTasks = () => {
    if (!run) return;
    const drafts = paceReportsToTrainingTasks(run.plan, runReports, todayKey);
    if (drafts.length === 0) {
      notifyToast("各板块均未超出计划用时，无需额外生成限时任务");
      return;
    }
    const created = drafts.map((item) => store.addTask(item));
    notifyToast(`已生成 ${created.length} 项限时训练任务`, {
      actionLabel: "查看任务",
      durationMs: 7000,
      onAction: () => setView("tasks"),
    });
  };

  const activeRunSection = run && !run.finished ? run.plan.sections[run.sectionIndex] : undefined;
  const runSectionElapsed = run ? getCurrentSectionElapsed(run, tickMs) : 0;
  const runSectionRemaining = activeRunSection ? activeRunSection.minutes * 60 - runSectionElapsed : 0;
  const runTotalElapsed = run ? getTotalRunSeconds(run, tickMs) : 0;
  const runTotalRemaining = run ? run.plan.durationMinutes * 60 - runTotalElapsed : 0;
  const overStopLine = Boolean(activeRunSection && runSectionElapsed >= activeRunSection.stopMinutes * 60);

  return (
    <div className="view-enter space-y-4">
      <PageHeader
        title="配时训练"
        meta="按分值规划各题型用时与超时提醒线，训练考试中到点止损的节奏"
        actions={
          <label className="flex flex-nowrap items-center gap-2 text-xs text-ink-2">
            <span className="shrink-0 whitespace-nowrap">选择方案</span>
            <select
              className="input select min-w-[180px] text-sm"
              value={sourceId}
              onChange={(e) => selectSource(e.target.value)}
              aria-label="选择配时方案"
            >
              <optgroup label="内置试卷模板">
                {EXAM_TEMPLATES.map((template) => (
                  <option key={template.templateId} value={`template:${template.templateId}`}>
                    {template.name}（{template.durationMinutes} 分钟）
                  </option>
                ))}
              </optgroup>
              {state.pacePlans.length > 0 ? (
                <optgroup label="我的常用方案">
                  {state.pacePlans.map((plan) => (
                    <option key={plan.id} value={`saved:${plan.id}`}>{plan.name}</option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </label>
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        {/* Budget editor */}
        <section className="section-block min-w-0 xl:col-span-5" aria-labelledby="pace-editor-title">
          <div className="section-head">
            <h2 id="pace-editor-title" className="section-title">配时方案</h2>
            <Tag tone="neutral">{draft.sections.length} 个板块</Tag>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="pace-name" className="label">方案名称</label>
              <input
                id="pace-name"
                className="input"
                value={draft.name}
                maxLength={60}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pace-subject" className="label">科目</label>
                <select
                  id="pace-subject"
                  className="input select"
                  value={draft.subject}
                  onChange={(e) => setDraft((prev) => ({ ...prev, subject: e.target.value as Subject }))}
                >
                  {SUBJECTS.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="pace-target-rate" className="label">目标得分率（{Math.round(draft.targetRate * 100)}%）</label>
                <input
                  id="pace-target-rate"
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.05}
                  value={draft.targetRate}
                  className="mt-2 w-full"
                  onChange={(e) => setDraft((prev) => ({ ...prev, targetRate: Number(e.target.value) }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pace-duration" className="label">考试总时长（分钟）</label>
                <input
                  id="pace-duration"
                  type="number"
                  min={20}
                  max={240}
                  className="input tabular"
                  value={draft.durationMinutes}
                  onChange={(e) => setDraft((prev) => ({ ...prev, durationMinutes: intInRange(e.target.value, 20, 240, prev.durationMinutes) }))}
                />
              </div>
              <div>
                <label htmlFor="pace-total-score" className="label">试卷满分</label>
                <input
                  id="pace-total-score"
                  type="number"
                  min={50}
                  max={300}
                  className="input tabular"
                  value={draft.totalScore}
                  onChange={(e) => setDraft((prev) => ({ ...prev, totalScore: intInRange(e.target.value, 50, 300, prev.totalScore) }))}
                />
              </div>
            </div>

            <div className="border-t border-line pt-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
                <span>各板块：名称 / 分值 / 计划分钟 / 提醒线</span>
                <button
                  type="button"
                  className="btn btn-tertiary px-2 text-xs"
                  onClick={() => {
                    setDraft((prev) => ({ ...prev, sections: rebalancePaceSections(prev.sections, prev.durationMinutes) }));
                    notifyToast("已按比例收敛各板块用时至考试总时长");
                  }}
                >
                  按比例收敛至总时长
                </button>
              </div>

              <div className="space-y-2">
                {draft.sections.map((section, index) => (
                  <div
                    key={section.id}
                    className="grid grid-cols-[minmax(0,1fr)_56px_62px_62px_36px] items-center gap-1.5 rounded-lg border border-line p-2"
                  >
                    <label className="sr-only" htmlFor={`pace-sec-name-${index}`}>第 {index + 1} 个板块名称</label>
                    <input
                      id={`pace-sec-name-${index}`}
                      className="input min-w-0 px-2 text-xs sm:text-sm"
                      value={section.name}
                      maxLength={30}
                      onChange={(e) => updateSection(index, { name: e.target.value.slice(0, 30) })}
                    />
                    <label className="sr-only" htmlFor={`pace-sec-score-${index}`}>{section.name}分值</label>
                    <input
                      id={`pace-sec-score-${index}`}
                      type="number"
                      min={0}
                      max={300}
                      className="input min-w-0 px-1 text-center text-xs tabular"
                      value={section.score}
                      title="分值"
                      onChange={(e) => updateSection(index, { score: intInRange(e.target.value, 0, 300, section.score) })}
                    />
                    <label className="sr-only" htmlFor={`pace-sec-min-${index}`}>{section.name}计划分钟</label>
                    <input
                      id={`pace-sec-min-${index}`}
                      type="number"
                      min={1}
                      max={180}
                      className="input min-w-0 px-1 text-center text-xs tabular"
                      value={section.minutes}
                      title="计划用时（分钟）"
                      onChange={(e) => updateSection(index, { minutes: intInRange(e.target.value, 1, 180, section.minutes) })}
                    />
                    <label className="sr-only" htmlFor={`pace-sec-stop-${index}`}>{section.name}超时提醒线</label>
                    <input
                      id={`pace-sec-stop-${index}`}
                      type="number"
                      min={1}
                      max={180}
                      className="input min-w-0 px-1 text-center text-xs tabular"
                      value={section.stopMinutes}
                      title="超时提醒线（分钟）"
                      onChange={(e) => updateSection(index, { stopMinutes: intInRange(e.target.value, 1, 180, section.stopMinutes) })}
                    />
                    <button
                      type="button"
                      className="btn btn-tertiary btn-icon"
                      disabled={draft.sections.length <= 2}
                      onClick={() => removeSection(index)}
                      aria-label={`删除板块：${section.name}`}
                      title="删除板块"
                    >
                      <TrashCan size={14} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn btn-outline mt-2 w-full" disabled={draft.sections.length >= 12} onClick={addSection}>
                <Add size={16} aria-hidden="true" /> 添加板块
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line bg-[var(--p-color-bg-surface-secondary)] p-3 text-xs">
              <div>
                <dt className="text-ink-2">已分配用时</dt>
                <dd className="mt-0.5 text-base font-semibold text-ink tabular">{summary.allocatedMinutes} / {draft.durationMinutes} 分钟</dd>
              </div>
              <div>
                <dt className="text-ink-2">板块分值合计</dt>
                <dd className="mt-0.5 text-base font-semibold text-ink tabular">{summary.totalSectionScore} / {draft.totalScore} 分</dd>
              </div>
              <div>
                <dt className="text-ink-2">目标得分率下预估得分</dt>
                <dd className="mt-0.5 text-base font-semibold text-ink tabular">{summary.expectedScore} 分</dd>
              </div>
              <div>
                <dt className="text-ink-2">机动剩余时间</dt>
                <dd className="mt-0.5 text-base font-semibold text-ink tabular">{summary.remainingMinutes} 分钟</dd>
              </div>
            </dl>

            {summary.errors.map((error) => (
              <div key={error} className="inline-note inline-note-error" role="alert">
                <WarningFilled size={18} className="shrink-0" aria-hidden="true" />
                <p>{error}</p>
              </div>
            ))}
            {summary.errors.length === 0 && summary.warnings.map((warning) => (
              <div key={warning} className="inline-note inline-note-warning" role="status">
                <WarningFilled size={18} className="shrink-0" aria-hidden="true" />
                <p>{warning}</p>
              </div>
            ))}

            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              <button type="button" className="btn btn-outline" disabled={summary.errors.length > 0} onClick={persistDraft}>
                {existingCustom ? "更新常用方案" : "保存为常用方案"}
              </button>
              {isCustomSource && existingCustom ? (
                <button type="button" className="btn btn-tertiary text-danger" onClick={removeCustomPlan}>删除</button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Live runner or plan overview */}
        <div className="min-w-0 space-y-4 xl:col-span-7">
          {run && !run.finished && activeRunSection ? (
            <section className="panel p-4 sm:p-5" aria-labelledby="pace-live-title" aria-live="off">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone="emphasis">{run.running ? "计时演练中" : "已暂停"}</Tag>
                  <span className="text-xs text-ink-2 tabular">板块 {run.sectionIndex + 1} / {run.plan.sections.length}</span>
                  <span className="text-xs text-ink-3">{run.plan.name}</span>
                </div>
                <span className="text-xs text-ink-2 tabular">
                  全卷剩余 <strong className={runTotalRemaining < 0 ? "text-danger" : "text-ink"}>{formatTimer(Math.max(0, runTotalRemaining))}</strong>
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 id="pace-live-title" className="text-xl font-semibold text-ink">{activeRunSection.name}</h2>
                  <p className="mt-1 text-xs text-ink-2 tabular">
                    满分 {activeRunSection.score} 分 · 计划 {activeRunSection.minutes} 分钟 · 超时提醒线 {activeRunSection.stopMinutes} 分钟
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs font-medium text-ink-2">{runSectionRemaining >= 0 ? "本板块剩余" : "本板块已超出"}</p>
                  <p className={`data-num mt-0.5 text-5xl font-semibold ${runSectionRemaining < 0 ? "text-danger" : "text-ink"}`}>
                    {runSectionRemaining < 0 ? "+" : ""}{formatTimer(Math.abs(runSectionRemaining))}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-xs text-ink-2 tabular">
                  <span>本板块已用 {formatTimer(runSectionElapsed)}</span>
                  <span>计划 {activeRunSection.minutes} 分钟 / 提醒线 {activeRunSection.stopMinutes} 分钟</span>
                </div>
                <ProgressBar
                  value={(runSectionElapsed / (activeRunSection.minutes * 60)) * 100}
                  label="当前板块时间消耗进度"
                />
              </div>

              {overStopLine ? (
                <div className="inline-note inline-note-warning mt-4" role="status">
                  <WarningFilled size={18} className="shrink-0" aria-hidden="true" />
                  <p>
                    已到超时提醒线（{activeRunSection.stopMinutes} 分钟）。如果本题仍未出结果，建议在草稿纸标记题号后先进入下一板块，避免挤压后面的大题时间。
                  </p>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => advanceSection(false)}>
                  <Checkmark size={16} aria-hidden="true" /> 完成本板块，下一板块
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setRun((prev) => (prev ? togglePaceRun(prev, Date.now()) : prev))}>
                  {run.running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                  {run.running ? "暂停" : "继续"}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => advanceSection(true)}>
                  <SkipForward size={16} aria-hidden="true" /> 超时跳过本板块
                </button>
                <button type="button" className="btn btn-tertiary" onClick={finishEarly}>
                  <Stop size={16} aria-hidden="true" /> 提前结束并记录
                </button>
              </div>
              <p className="mt-2 text-xs text-ink-3">快捷键：空格 暂停 / 继续 · 关闭页面后回来仍可继续计时</p>

              <ol className="mt-4 divide-y divide-line border-t border-line text-xs">
                {run.plan.sections.map((section, index) => {
                  const result = run.results.find((r) => r.sectionId === section.id);
                  const isCurrent = index === run.sectionIndex;
                  return (
                    <li key={section.id} className={`flex items-center justify-between gap-2 py-2 ${isCurrent ? "font-semibold text-ink" : "text-ink-2"}`}>
                      <span>{index + 1}. {section.name}{isCurrent ? "（当前）" : ""}</span>
                      <span className="tabular">
                        {result
                          ? `${formatTimer(result.actualSeconds)} / 计划 ${section.minutes} 分${result.skipped ? " · 跳过" : ""}`
                          : `计划 ${section.minutes} 分`}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : run?.finished ? (
            <section className="section-block" aria-labelledby="pace-summary-title">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="flex items-center gap-3">
                  <BookmarkSealArt size={48} />
                  <div>
                    <p className="text-xs font-semibold text-brand-ink">配时演练记录</p>
                    <h2 id="pace-summary-title" className="text-lg font-semibold text-ink">本次演练已完成</h2>
                    <p className="text-xs text-ink-2">
                      预估得分 <strong className="text-ink">{paceReportsToRecordFields(run.plan, runReports, todayKey).estimatedScore}</strong> / {run.plan.totalScore} 分 · 超时板块 {runReports.filter((r) => r.diffSeconds > 0).length} 个
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-outline" onClick={() => { setRun(null); }}>
                    关闭记录
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => startRun()}>
                    <Restart size={16} aria-hidden="true" /> 再练一次
                  </button>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="板块配时对比表，可横向滚动">
                <table className="data-table min-w-[540px]">
                  <thead>
                    <tr>
                      <th scope="col">板块</th>
                      <th scope="col" className="text-right">计划用时</th>
                      <th scope="col" className="text-right">实际用时</th>
                      <th scope="col" className="text-right">差值</th>
                      <th scope="col" className="text-right">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runReports.map((report) => (
                      <tr key={report.sectionId}>
                        <th scope="row" className="font-medium text-ink">{report.name}</th>
                        <td className="text-right tabular text-ink-2">{report.plannedMinutes} 分</td>
                        <td className="text-right tabular font-medium">{formatTimer(report.actualSeconds)}</td>
                        <td className={`text-right tabular ${report.diffSeconds > 60 ? "text-danger" : "text-ink-2"}`}>
                          {report.diffSeconds > 0 ? "+" : report.diffSeconds < 0 ? "−" : ""}{formatTimer(Math.abs(report.diffSeconds))}
                        </td>
                        <td className="text-right">
                          {report.skipped ? <Tag tone="warning">提前跳过</Tag> : report.diffSeconds > 60 ? <Tag tone="caution">超时</Tag> : <Tag tone="success">达标</Tag>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 rounded-lg border border-line bg-[var(--p-color-bg-surface-secondary)] p-3">
                <h3 className="text-xs font-semibold text-ink">下次改进建议</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-5 text-ink-2">
                  {runAdvice.map((tip) => <li key={tip}>{tip}</li>)}
                </ul>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={createTrainingTasks}>
                  <Add size={16} aria-hidden="true" /> 将超时/跳过板块生成训练任务
                </button>
              </div>
            </section>
          ) : (
            <section className="section-block" aria-labelledby="pace-preview-title">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div>
                  <h2 id="pace-preview-title" className="section-title">配时预算预览</h2>
                  <p className="mt-1 text-xs text-ink-2">总时长 {draft.durationMinutes} 分钟 · 满分 {draft.totalScore} 分 · 开始后可暂停或跳过单个板块</p>
                </div>
                <button type="button" className="btn btn-primary" disabled={summary.errors.length > 0 || !draft.name.trim()} onClick={startRun}>
                  <Play size={16} aria-hidden="true" /> 开始计时演练
                </button>
              </div>

              <div className="mt-4" aria-hidden="true">
                <div className="flex h-4 w-full overflow-hidden rounded-[var(--p-border-radius-100)] bg-[var(--p-color-bg-surface-tertiary)]">
                  {draft.sections.map((section, index) => (
                    <span
                      key={section.id}
                      className={STRIP_CLASSES[index % STRIP_CLASSES.length]}
                      style={{ width: `${summary.allocatedMinutes > 0 ? (section.minutes / Math.max(summary.allocatedMinutes, draft.durationMinutes)) * 100 : 0}%` }}
                      title={`${section.name}：${section.minutes} 分钟`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="配时预算表，可横向滚动">
                <table className="data-table min-w-[520px]">
                  <thead>
                    <tr>
                      <th scope="col">板块</th>
                      <th scope="col" className="text-right">分值</th>
                      <th scope="col" className="text-right">计划用时</th>
                      <th scope="col" className="text-right">每分约用</th>
                      <th scope="col" className="text-right">提醒线</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.sections.map((section) => (
                      <tr key={section.id}>
                        <th scope="row" className="font-medium text-ink">{section.name}</th>
                        <td className="text-right tabular text-ink-2">{section.score} 分</td>
                        <td className="text-right tabular font-medium">{section.minutes} 分钟</td>
                        <td className="text-right tabular text-ink-2">
                          {section.score > 0 ? `${((section.minutes * 60) / section.score).toFixed(0)} 秒/分` : "机动"}
                        </td>
                        <td className="text-right tabular text-ink-2">{section.stopMinutes} 分钟</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="inline-note mt-4">
                <Gauge size={18} className="shrink-0 text-brand-ink" aria-hidden="true" />
                <p>演练时不强制锁屏做题；每做完一个板块点击「完成本板块」记录实际用时。到达提醒线时会响铃提示并给出止损建议。</p>
              </div>
            </section>
          )}

          {/* History */}
          <section className="section-block" aria-labelledby="pace-history-title">
            <div className="section-head">
              <h2 id="pace-history-title" className="section-title">历史演练记录</h2>
              <span className="text-xs text-ink-3 tabular">{state.paceRecords.length} 次</span>
            </div>
            {state.paceRecords.length === 0 ? (
              <EmptyState
                icon={<Gauge size={20} />}
                title="还没有配时演练记录"
                description="完成一次计时演练后，这里会保存各板块的实际用时、预估得分与改进建议。"
              />
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="历史配时记录表，可横向滚动">
                <table className="data-table min-w-[600px]">
                  <thead>
                    <tr>
                      <th scope="col">日期</th>
                      <th scope="col">方案</th>
                      <th scope="col" className="text-right">实际 / 计划用时</th>
                      <th scope="col" className="text-right">预估得分</th>
                      <th scope="col" className="text-right">超时板块</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.paceRecords.slice(0, 10).map((record) => (
                      <tr key={record.id}>
                        <td className="tabular text-ink-2">{record.date.slice(5)}</td>
                        <th scope="row" className="font-medium text-ink">
                          <span className="inline-flex items-center gap-2">
                            <SubjectBadge subject={record.subject} size="xs" />
                            <span className="max-w-[200px] truncate">{record.planName}</span>
                          </span>
                        </th>
                        <td className="text-right tabular text-ink-2">{formatTimer(record.actualSeconds)} / {record.plannedMinutes} 分</td>
                        <td className="text-right tabular font-medium">{record.estimatedScore} / {record.totalScore}</td>
                        <td className="text-right tabular">
                          {record.overCount > 0 ? <Tag tone="caution">{record.overCount} 个</Tag> : <Tag tone="success">0</Tag>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

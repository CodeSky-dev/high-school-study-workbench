"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Add,
  Checkmark,
  Layers,
  Pause,
  Play,
  Restart,
  SkipForward,
  Timer,
  TrashCan,
} from "@/components/icons";
import {
  DECOMPOSE_MODE_META,
  SUBJECTS,
  TASK_KIND_META,
  buildDecomposition,
  formatDueLabel,
  formatMinutes,
  formatTimer,
  inferDecomposeMode,
  toDateKey,
  type ActionPlan,
  type DecomposeMode,
  type Subject,
} from "@study/core";
import { inferSubjectFromText } from "@/lib/quick-capture";
import { noiseEngine } from "@/lib/noise";
import { notifyToast } from "@/lib/timer-store";
import { tapHaptic } from "@/lib/mobile-motion";
import { useStudy } from "./study-provider";
import { BookmarkSealArt, EmptyState, PageHeader, ProgressBar, SubjectBadge, Tag } from "./ui";

const BUDGET_PRESETS = [15, 25, 45, 60, 90] as const;
const RUN_STORAGE_KEY = "daxue.desk.decompose.run.v1";

interface GuidedRun {
  planId: string;
  stepIndex: number;
  baseSeconds: number;
  startedAtMs: number | null;
  running: boolean;
}

function getElapsedSeconds(run: GuidedRun, nowMs: number): number {
  if (!run.running || run.startedAtMs === null) return run.baseSeconds;
  return run.baseSeconds + Math.max(0, Math.floor((nowMs - run.startedAtMs) / 1000));
}

function readStoredRun(): GuidedRun | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuidedRun>;
    if (
      typeof parsed.planId !== "string" ||
      typeof parsed.stepIndex !== "number" ||
      !Number.isInteger(parsed.stepIndex) ||
      parsed.stepIndex < 0 ||
      typeof parsed.baseSeconds !== "number" ||
      parsed.baseSeconds < 0
    ) {
      return null;
    }
    return {
      planId: parsed.planId,
      stepIndex: parsed.stepIndex,
      baseSeconds: Math.floor(parsed.baseSeconds),
      startedAtMs: typeof parsed.startedAtMs === "number" ? parsed.startedAtMs : null,
      running: Boolean(parsed.running && parsed.startedAtMs !== null),
    };
  } catch {
    return null;
  }
}

const EXAMPLE_TASKS: Array<{ title: string; subject: Subject; mode: DecomposeMode; budget: number }> = [
  { title: "导数含参讨论 12 题并订正", subject: "数学", mode: "steady", budget: 45 },
  { title: "限时完成一套物理综合卷", subject: "物理", mode: "paper", budget: 60 },
  { title: "背英语 Unit 4 单词与短语 40 个", subject: "英语", mode: "recite", budget: 25 },
  { title: "电磁感应错题重做 8 题", subject: "物理", mode: "mistake", budget: 45 },
];

export function DecomposeView() {
  const { state, store, now, setView, decomposePreset } = useStudy();
  const todayKey = toDateKey(now);

  const [title, setTitle] = useState("");
  const [subjectOverride, setSubjectOverride] = useState<Subject | null>(null);
  const [modeOverride, setModeOverride] = useState<DecomposeMode | null>(null);
  const [budgetMinutes, setBudgetMinutes] = useState<number>(45);
  const [dueDate, setDueDate] = useState(todayKey);
  const [formError, setFormError] = useState("");
  const [tab, setTab] = useState<"preview" | "saved">("preview");
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [lastPresetNonce, setLastPresetNonce] = useState<number | null>(null);

  const [run, setRun] = useState<GuidedRun | null>(() => readStoredRun());
  const [tickMs, setTickMs] = useState(() => Date.now());
  const [finishedPlanTitle, setFinishedPlanTitle] = useState<string | null>(null);
  const chimedKeyRef = useRef<string | null>(null);

  if (decomposePreset && decomposePreset.nonce !== lastPresetNonce) {
    setLastPresetNonce(decomposePreset.nonce);
    setTitle(decomposePreset.title);
    setSubjectOverride(null);
    setModeOverride(inferDecomposeMode(decomposePreset.title));
    setTab("preview");
    setSelectedPlanId(null);
    setFormError("");
  }

  const effectiveTitle = title.trim();
  const subject: Subject = subjectOverride ?? inferSubjectFromText(effectiveTitle) ?? "数学";
  const mode: DecomposeMode = modeOverride ?? (effectiveTitle ? inferDecomposeMode(effectiveTitle) : "steady");

  const previewSteps = useMemo(
    () => buildDecomposition({ title: effectiveTitle || "当前学习任务", subject, mode, budgetMinutes }),
    [effectiveTitle, subject, mode, budgetMinutes],
  );

  const sortedPlans = useMemo(
    () => [...state.actionPlans].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [state.actionPlans],
  );
  const selectedPlan = sortedPlans.find((plan) => plan.id === selectedPlanId) ?? sortedPlans[0] ?? null;
  const activeRunPlan = run ? state.actionPlans.find((plan) => plan.id === run.planId) ?? null : null;

  useEffect(() => {
    try {
      if (run) window.localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify(run));
      else window.localStorage.removeItem(RUN_STORAGE_KEY);
    } catch {
      // In-memory guided run continues working when storage is unavailable.
    }
  }, [run]);

  useEffect(() => {
    if (!run?.running) return;
    const id = window.setInterval(() => setTickMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [run?.running]);

  useEffect(() => {
    if (!run || !activeRunPlan) return;
    const step = activeRunPlan.steps[run.stepIndex];
    if (!step) return;
    const elapsed = getElapsedSeconds(run, tickMs);
    if (elapsed >= step.minutes * 60 && chimedKeyRef.current !== `${planKey(run)}`) {
      chimedKeyRef.current = planKey(run);
      noiseEngine.chime();
      notifyToast(`步骤「${step.title}」已到建议用时`);
    }
  }, [run, activeRunPlan, tickMs]);

  const savePlan = (event?: FormEvent): ActionPlan | null => {
    event?.preventDefault();
    if (!effectiveTitle) {
      setFormError("请先写下要拆解的大任务名称");
      document.getElementById("decompose-title-input")?.focus();
      return null;
    }
    setFormError("");
    const created = store.addActionPlan({
      title: effectiveTitle,
      subject,
      mode,
      budgetMinutes,
      dueDate,
      steps: previewSteps,
    });
    setSelectedPlanId(created.id);
    setTab("saved");
    setFinishedPlanTitle(null);
    notifyToast("拆解方案已保存", {
      actionLabel: "撤销",
      onAction: () => store.deleteActionPlan(created.id),
    });
    return created;
  };

  const startGuided = (plan: ActionPlan) => {
    const firstUndone = plan.steps.findIndex((step) => !step.done);
    const index = firstUndone >= 0 ? firstUndone : 0;
    setFinishedPlanTitle(null);
    setRun({ planId: plan.id, stepIndex: index, baseSeconds: 0, startedAtMs: Date.now(), running: true });
    tapHaptic(10);
    notifyToast(`开始第 ${index + 1} 步：${plan.steps[index]?.title ?? plan.title}`);
  };

  const toggleGuidedPause = () => {
    if (!run) return;
    const nowMs = Date.now();
    if (run.running) {
      setRun({ ...run, running: false, baseSeconds: getElapsedSeconds(run, nowMs), startedAtMs: null });
    } else {
      setRun({ ...run, running: true, startedAtMs: nowMs });
    }
  };

  const advanceGuided = (markDone: boolean) => {
    if (!run || !activeRunPlan) return;
    const nowMs = Date.now();
    const current = activeRunPlan.steps[run.stepIndex];
    if (!current) return;
    const elapsed = getElapsedSeconds(run, nowMs);

    if (markDone && elapsed >= 60) {
      const linkedTaskId = activeRunPlan.taskIds[run.stepIndex];
      store.logFocusSession({
        taskId: typeof linkedTaskId === "string" ? linkedTaskId : null,
        subject: activeRunPlan.subject,
        minutes: Math.min(180, Math.max(1, Math.round(elapsed / 60))),
        mode: "custom",
        startedAt: new Date(nowMs - elapsed * 1000).toISOString(),
      });
    }
    if (markDone && !current.done) {
      store.toggleActionPlanStep(activeRunPlan.id, current.id);
    }

    const freshPlan = store.getSnapshot().actionPlans.find((p) => p.id === activeRunPlan.id);
    const nextIndex = freshPlan?.steps.findIndex((step, idx) => idx > run.stepIndex && !step.done) ?? -1;
    if (!freshPlan || nextIndex < 0) {
      setRun(null);
      setFinishedPlanTitle(activeRunPlan.title);
      notifyToast("本次拆解步骤已全部处理完毕", { tone: "milestone" });
      return;
    }
    chimedKeyRef.current = null;
    setRun({
      planId: freshPlan.id,
      stepIndex: nextIndex,
      baseSeconds: 0,
      startedAtMs: run.running ? nowMs : null,
      running: run.running,
    });
  };

  const applyPlanToTasks = (plan: ActionPlan) => {
    const createdCount = store.applyActionPlanToTasks(plan.id, now);
    notifyToast(
      createdCount > 0 ? `已生成 ${createdCount} 项学习任务` : "学习任务已更新，已完成进度保持不变",
      {
        actionLabel: "查看任务",
        durationMs: 7000,
        onAction: () => setView("tasks"),
      },
    );
  };

  const removePlan = (plan: ActionPlan) => {
    store.deleteActionPlan(plan.id);
    if (run?.planId === plan.id) setRun(null);
    notifyToast(`已删除拆解方案：${plan.title}`, {
      actionLabel: "撤销",
      onAction: () => store.restoreActionPlan(plan),
    });
  };

  const runStep = activeRunPlan && run ? activeRunPlan.steps[run.stepIndex] : undefined;
  const runElapsed = run ? getElapsedSeconds(run, tickMs) : 0;
  const runRemaining = runStep ? runStep.minutes * 60 - runElapsed : 0;

  return (
    <div className="view-enter space-y-4">
      <PageHeader
        title="任务拆解"
        meta={`把笼统的大任务拆成有产出、有时限的小步骤 · 已保存 ${state.actionPlans.length} 份方案`}
        actions={
          <button type="button" className="btn btn-outline" onClick={() => setView("tasks")}>
            查看学习任务
          </button>
        }
      />

      {/* Guided step-through mode */}
      {activeRunPlan && run && runStep ? (
        <section className="panel p-4 sm:p-5" aria-labelledby="guided-step-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-2">
              <Tag tone="emphasis">分步执行中</Tag>
              <span className="tabular">第 {run.stepIndex + 1} / {activeRunPlan.steps.length} 步</span>
              <span>·</span>
              <span className="truncate">{activeRunPlan.title}</span>
            </span>
            <button type="button" className="btn btn-tertiary px-2 text-xs" onClick={() => setRun(null)}>
              暂时退出引导
            </button>
          </div>

          <ProgressBar
            value={(activeRunPlan.steps.filter((s) => s.done).length / activeRunPlan.steps.length) * 100}
            label="方案步骤完成进度"
            className="mt-3"
          />

          <div className="mt-4 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <h2 id="guided-step-title" className="text-lg font-semibold leading-7 text-ink sm:text-xl">
                {runStep.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-ink-2">{runStep.detail}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-[var(--p-color-bg-surface-secondary)] px-3 py-2 text-xs text-ink-2">
                <span className="font-medium text-ink">本步产出核对：</span>
                <span>{runStep.artifact}</span>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-[var(--p-color-bg-surface-secondary)] p-4 text-center lg:col-span-4">
              <p className="text-xs font-medium text-ink-2">{runRemaining >= 0 ? "本步剩余时间" : "已超出建议用时"}</p>
              <p className={`data-num mt-1 text-4xl font-semibold ${runRemaining < 0 ? "text-danger" : "text-ink"}`}>
                {runRemaining < 0 ? "+" : ""}{formatTimer(Math.abs(runRemaining))}
              </p>
              <p className="mt-1 text-xs text-ink-3 tabular">
                已用 {formatTimer(runElapsed)} / 预算 {runStep.minutes} 分钟 · {run.running ? "计时中" : "已暂停"}
              </p>
            </div>
          </div>

          {runRemaining < 0 ? (
            <div className="inline-note inline-note-caution mt-4" role="status">
              <Timer size={18} className="shrink-0" aria-hidden="true" />
              <p>已到本步建议用时。如果接近收尾可完成本步；若仍无进展，建议先跳过并在下一步或订正时回头处理。</p>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => advanceGuided(true)}>
              <Checkmark size={16} aria-hidden="true" /> 完成本步并继续
            </button>
            <button type="button" className="btn btn-outline" onClick={toggleGuidedPause}>
              {run.running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              {run.running ? "暂停计时" : "继续计时"}
            </button>
            <button type="button" className="btn btn-tertiary" onClick={() => advanceGuided(false)}>
              <SkipForward size={16} aria-hidden="true" /> 跳过本步
            </button>
            <span className="ml-auto hidden text-xs text-ink-3 xl:inline">完成本步时，超过 1 分钟的用时自动计入专注统计</span>
          </div>
        </section>
      ) : null}

      {finishedPlanTitle && !run ? (
        <section className="focus-receipt flex flex-wrap items-center justify-between gap-3 p-4" aria-live="polite">
          <div className="flex items-center gap-3">
            <BookmarkSealArt size={44} />
            <div>
              <p className="text-sm font-semibold text-ink">「{finishedPlanTitle}」的分步执行已结束</p>
              <p className="text-xs text-ink-2">各步骤完成状态已保存，可同步到学习任务列表核对。</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {selectedPlan ? (
              <button type="button" className="btn btn-outline" onClick={() => applyPlanToTasks(selectedPlan)}>
                同步到学习任务
              </button>
            ) : null}
            <button type="button" className="btn btn-tertiary" onClick={() => setFinishedPlanTitle(null)}>关闭</button>
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        {/* Builder form */}
        <section className="section-block min-w-0 xl:col-span-5" aria-labelledby="decompose-builder-title">
          <div className="section-head">
            <h2 id="decompose-builder-title" className="section-title">新建拆解</h2>
            <span className="text-xs text-ink-3">无需联网，自动按科目拆解</span>
          </div>

          <form onSubmit={savePlan} className="space-y-3" noValidate>
            <div>
              <label htmlFor="decompose-title-input" className="label">要拆解的大任务 *</label>
              <input
                id="decompose-title-input"
                className={`input ${formError ? "input-error" : ""}`}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError("");
                }}
                placeholder="例如：完成导数专题第 1–16 题并订正"
                maxLength={120}
                aria-invalid={Boolean(formError)}
                aria-describedby={formError ? "decompose-title-error" : undefined}
              />
              {formError ? <p id="decompose-title-error" className="error-text mt-1">{formError}</p> : null}
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="填入示例任务">
                {EXAMPLE_TASKS.map((example) => (
                  <button
                    key={example.title}
                    type="button"
                    className="btn btn-tertiary px-2 text-xs"
                    onClick={() => {
                      setTitle(example.title);
                      setSubjectOverride(example.subject);
                      setModeOverride(example.mode);
                      setBudgetMinutes(example.budget);
                      setFormError("");
                    }}
                  >
                    {example.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="decompose-subject" className="label">科目</label>
                <select
                  id="decompose-subject"
                  className="input select"
                  value={subject}
                  onChange={(e) => setSubjectOverride(e.target.value as Subject)}
                >
                  {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="decompose-due" className="label">截止日期</label>
                <input
                  id="decompose-due"
                  type="date"
                  className="input"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label htmlFor="decompose-mode" className="label">拆解策略</label>
              <select
                id="decompose-mode"
                className="input select"
                value={mode}
                onChange={(e) => setModeOverride(e.target.value as DecomposeMode)}
              >
                {(Object.keys(DECOMPOSE_MODE_META) as DecomposeMode[]).map((key) => (
                  <option key={key} value={key}>{DECOMPOSE_MODE_META[key].label}</option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-ink-2">{DECOMPOSE_MODE_META[mode].description}</p>
            </div>

            <fieldset className="border-0 p-0">
              <legend className="label">本次可用时间</legend>
              <div className="switcher" role="radiogroup" aria-label="可用时间分钟数">
                {BUDGET_PRESETS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={budgetMinutes === value}
                    data-active={budgetMinutes === value}
                    className="switcher-btn"
                    onClick={() => setBudgetMinutes(value)}
                  >
                    {value} 分
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <button type="submit" className="btn btn-primary">
                <Add size={16} aria-hidden="true" /> 保存拆解方案
              </button>
              <button
                type="button"
                className="btn btn-tertiary"
                disabled={!effectiveTitle}
                onClick={() => {
                  const created = savePlan();
                  if (created) startGuided(created);
                }}
              >
                <Play size={16} aria-hidden="true" /> 保存并立即分步执行
              </button>
            </div>
          </form>
        </section>

        {/* Preview & saved plans */}
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <section className="section-block" aria-label="拆解步骤与已保存方案">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="switcher" role="tablist" aria-label="步骤视图切换">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "preview"}
                  data-active={tab === "preview"}
                  className="switcher-btn"
                  onClick={() => setTab("preview")}
                >
                  即时预览（{previewSteps.length} 步）
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "saved"}
                  data-active={tab === "saved"}
                  className="switcher-btn"
                  onClick={() => setTab("saved")}
                >
                  已保存方案（{state.actionPlans.length}）
                </button>
              </div>
              {tab === "preview" ? <span className="text-xs text-ink-3 tabular">合计 {formatMinutes(budgetMinutes)}</span> : null}
            </div>

            {tab === "preview" ? (
              <div>
                <ol className="divide-y divide-line">
                  {previewSteps.map((step, index) => (
                    <li key={`${index}-${step.title}`} className="py-3 first:pt-1 last:pb-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--p-color-bg-surface-tertiary)] text-xs font-semibold text-ink tabular">
                            {index + 1}
                          </span>
                          <h3 className="min-w-0 break-words text-sm font-semibold text-ink">{step.title}</h3>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Tag tone="neutral">{TASK_KIND_META[step.kind]}</Tag>
                          <Tag tone="info">{step.minutes} 分钟</Tag>
                        </div>
                      </div>
                      <p className="mt-1.5 pl-8 text-xs leading-5 text-ink-2 sm:pl-8 sm:text-sm sm:leading-6">{step.detail}</p>
                      <p className="mt-1 pl-8 text-xs text-ink-3 sm:pl-8">产出核对：{step.artifact}</p>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-2">
                  <span>保存后可随时执行分步计时，或拆成多条学习任务。</span>
                  <button type="button" className="btn btn-primary" onClick={() => savePlan()}>
                    <Add size={16} aria-hidden="true" /> 保存此方案
                  </button>
                </div>
              </div>
            ) : selectedPlan ? (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
                  <div className="min-w-0">
                    <h3 className="break-words text-base font-semibold text-ink">{selectedPlan.title}</h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                      <SubjectBadge subject={selectedPlan.subject} size="xs" />
                      <Tag tone="neutral">{DECOMPOSE_MODE_META[selectedPlan.mode].label}</Tag>
                      <span className="tabular">预算 {selectedPlan.budgetMinutes} 分钟</span>
                      <span>·</span>
                      <span>截止 {formatDueLabel(selectedPlan.dueDate, todayKey).label}</span>
                    </div>
                  </div>
                  <button type="button" className="btn btn-tertiary btn-icon text-danger" onClick={() => removePlan(selectedPlan)} aria-label={`删除方案：${selectedPlan.title}`} title="删除方案">
                    <TrashCan size={16} aria-hidden="true" />
                  </button>
                </div>

                <ol className="mt-2 divide-y divide-line">
                  {selectedPlan.steps.map((step, index) => (
                    <li key={step.id} className="flex items-start gap-3 py-2.5">
                      <input
                        type="checkbox"
                        className="checkbox mt-1"
                        checked={step.done}
                        onChange={() => store.toggleActionPlanStep(selectedPlan.id, step.id)}
                        aria-label={`${step.done ? "标记为未完成" : "标记步骤完成"}：${step.title}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-medium ${step.done ? "text-ink-3 line-through" : "text-ink"}`}>
                          {index + 1}. {step.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-5 text-ink-2">{step.detail}</p>
                        <p className="mt-1 text-xs text-ink-3">产出：{step.artifact}</p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-ink-2 tabular">{step.minutes} 分钟</span>
                    </li>
                  ))}
                </ol>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                  <button type="button" className="btn btn-primary" onClick={() => startGuided(selectedPlan)}>
                    <Play size={16} aria-hidden="true" /> 开始分步执行
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => applyPlanToTasks(selectedPlan)}>
                    <Restart size={16} aria-hidden="true" /> {selectedPlan.taskIds.length > 0 ? "同步更新学习任务" : "生成学习任务"}
                  </button>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<Layers size={22} />}
                title="还没有保存的拆解方案"
                description="在左侧输入一个让你感觉无从下手的大任务，先预览拆出的步骤，再保存执行。"
              />
            )}
          </section>

          {tab === "saved" && sortedPlans.length > 1 ? (
            <section className="section-block" aria-label="切换其他已保存方案">
              <div className="section-head">
                <h3 className="section-title">其他方案</h3>
              </div>
              <div className="space-y-1.5">
                {sortedPlans.map((plan) => {
                  const doneCount = plan.steps.filter((s) => s.done).length;
                  const active = selectedPlan?.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors"
                      style={{
                        borderColor: active ? "var(--p-color-border-focus)" : "var(--p-color-border-secondary)",
                        background: active ? "var(--p-color-bg-surface-emphasis)" : "var(--p-color-bg-surface)",
                      }}
                      onClick={() => setSelectedPlanId(plan.id)}
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{plan.title}</span>
                      <span className="shrink-0 text-xs text-ink-2 tabular">{doneCount}/{plan.steps.length} 步 · {plan.budgetMinutes} 分钟</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {tab === "preview" && state.actionPlans.length > 0 ? (
            <section className="section-block" aria-label="继续已保存的拆解方案">
              <div className="section-head">
                <h3 className="section-title">最近保存的方案</h3>
                <button type="button" className="btn btn-tertiary px-2 text-xs" onClick={() => setTab("saved")}>全部查看</button>
              </div>
              <div className="divide-y divide-line">
                {sortedPlans.slice(0, 3).map((plan) => (
                  <div key={plan.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{plan.title}</p>
                      <p className="text-xs text-ink-2">{plan.subject} · {plan.steps.length} 步 · 已完成 {plan.steps.filter((s) => s.done).length} 步</p>
                    </div>
                    <button type="button" className="btn btn-outline px-3 text-xs" onClick={() => startGuided(plan)}>
                      <Play size={14} aria-hidden="true" /> 分步执行
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function planKey(run: GuidedRun): string {
  return `${run.planId}-${run.stepIndex}-${run.startedAtMs ?? run.baseSeconds}`;
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  ArrowRight,
  Download,
  Renew,
  Search,
  Stamp,
  Undo,
  Upload,
  WarningFilled,
} from "@/components/icons";
import {
  MASTERY_META,
  PRIORITY_META,
  REASON_META,
  SUBJECTS,
  TASK_KIND_META,
  computeNextReview,
  createMistakeSchema,
  createTaskSchema,
  getDueMistakes,
  profileSchema,
  toDateKey,
  type CreateTaskInput,
  type Mistake,
  type Priority,
  type ReviewRating,
  type Subject,
  type Task,
} from "@study/core";
import { downloadTextFile } from "@/lib/backup";
import { inferSubjectFromText } from "@/lib/quick-capture";
import { notifyToast } from "@/lib/timer-store";
import { useStudy, type ViewKey } from "./study-provider";
import { BookmarkSealArt, Modal, ProgressBar, SubjectBadge, Tag } from "./ui";

function FieldError({ id, message }: { id?: string; message?: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} className="error-text">
      <WarningFilled size={14} className="shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export function TaskModal() {
  const { editingTask, setEditingTask } = useStudy();
  const open = editingTask !== undefined;
  return (
    <Modal open={open} onClose={() => setEditingTask(undefined)} title={editingTask ? "编辑学习任务" : "新建学习任务"}>
      {open ? <TaskForm key={editingTask?.id ?? "new"} initial={editingTask ?? null} /> : null}
    </Modal>
  );
}

function TaskForm({ initial }: { initial: Task | null }) {
  const { store, setEditingTask } = useStudy();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [subject, setSubject] = useState<Subject>(initial?.subject ?? "数学");
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? "medium");
  const [kind, setKind] = useState<Task["kind"]>(initial?.kind ?? "homework");
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? toDateKey(new Date()));
  const [estimatedPomodoros, setEstimatedPomodoros] = useState(String(initial?.estimatedPomodoros ?? 2));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const estValue = Number(estimatedPomodoros);
    const payload: CreateTaskInput = {
      title,
      subject,
      priority,
      kind,
      dueDate,
      estimatedPomodoros: estimatedPomodoros.trim() && Number.isFinite(estValue) ? estValue : Number.NaN,
      notes,
    };
    const parsed = createTaskSchema.safeParse(payload);
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (key === "estimatedPomodoros") {
          mapped[key] = "请输入 1 到 16 之间的番茄数";
        } else if (issue.message.includes("date") || key === "dueDate") {
          mapped[key] = "请选择有效的截止日期";
        } else {
          mapped[key] = issue.message;
        }
      }
      setErrors(mapped);
      const firstKey = Object.keys(mapped)[0];
      const fieldIds: Record<string, string> = { title: "task-title", dueDate: "task-due", estimatedPomodoros: "task-est" };
      const targetId = (firstKey && fieldIds[firstKey]) || "task-title";
      window.setTimeout(() => document.getElementById(targetId)?.focus(), 0);
      return;
    }
    if (initial) {
      store.updateTask(initial.id, parsed.data);
      notifyToast("任务已保存");
    } else {
      store.addTask(parsed.data);
      notifyToast("任务已添加");
    }
    setEditingTask(undefined);
  };

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <p className="text-xs text-ink-2">带 * 的字段为必填项</p>
      <div>
        <label htmlFor="task-title" className="label">任务名称 *</label>
        <input
          id="task-title"
          className={`input ${errors.title ? "input-error" : ""}`}
          value={title}
          aria-required="true"
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? "task-title-error" : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
            if (errors.title) setErrors((prev) => ({ ...prev, title: "" }));
          }}
          placeholder="例如：完成导数含参讨论 12 题并订正"
          maxLength={120}
        />
        <FieldError id="task-title-error" message={errors.title} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="task-subject" className="label">科目</label>
          <select id="task-subject" className="input select" value={subject} onChange={(e) => setSubject(e.target.value as Subject)}>
            {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="task-kind" className="label">任务类型</label>
          <select id="task-kind" className="input select" value={kind} onChange={(e) => setKind(e.target.value as Task["kind"])}>
            {Object.entries(TASK_KIND_META).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      <fieldset className="border-0 p-0">
        <legend className="label">优先级</legend>
        <div className="switcher" role="radiogroup" aria-label="任务优先级">
          {(Object.keys(PRIORITY_META) as Priority[]).map((item) => (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={priority === item}
              data-active={priority === item}
              className="switcher-btn"
              onClick={() => setPriority(item)}
            >
              {PRIORITY_META[item].label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="task-due" className="label">截止日期</label>
          <input
            id="task-due"
            type="date"
            className={`input ${errors.dueDate ? "input-error" : ""}`}
            value={dueDate}
            aria-invalid={Boolean(errors.dueDate)}
            aria-describedby={errors.dueDate ? "task-due-error" : undefined}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <FieldError id="task-due-error" message={errors.dueDate} />
        </div>
        <div>
          <label htmlFor="task-est" className="label">预计番茄数（25 分钟 / 个）</label>
          <input
            id="task-est"
            type="number"
            min={1}
            max={16}
            className={`input tabular ${errors.estimatedPomodoros ? "input-error" : ""}`}
            value={estimatedPomodoros}
            aria-invalid={Boolean(errors.estimatedPomodoros)}
            aria-describedby={errors.estimatedPomodoros ? "task-est-error" : undefined}
            onChange={(e) => {
              setEstimatedPomodoros(e.target.value);
              if (errors.estimatedPomodoros) setErrors((prev) => ({ ...prev, estimatedPomodoros: "" }));
            }}
          />
          <FieldError id="task-est-error" message={errors.estimatedPomodoros} />
        </div>
      </div>

      <div>
        <label htmlFor="task-notes" className="label">备注（选填）</label>
        <textarea
          id="task-notes"
          className="input min-h-[88px] resize-y"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
          placeholder="填写完成范围、页码或注意事项"
        />
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={() => setEditingTask(undefined)}>取消</button>
        <button type="submit" className="btn btn-primary">{initial ? "保存任务" : "添加任务"}</button>
      </div>
    </form>
  );
}

export function MistakeModal() {
  const { editingMistake, setEditingMistake } = useStudy();
  const open = editingMistake !== undefined;
  return (
    <Modal
      open={open}
      onClose={() => setEditingMistake(undefined)}
      title={editingMistake ? "编辑错题" : "录入错题"}
      maxWidth="max-w-2xl"
    >
      {open ? <MistakeForm key={editingMistake?.id ?? "new"} initial={editingMistake ?? null} /> : null}
    </Modal>
  );
}

function MistakeForm({ initial }: { initial: Mistake | null }) {
  const { store, setEditingMistake } = useStudy();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [subject, setSubject] = useState<Subject>(initial?.subject ?? "数学");
  const [reason, setReason] = useState<Mistake["reason"]>(initial?.reason ?? "concept");
  const [source, setSource] = useState(initial?.source ?? "");
  const [question, setQuestion] = useState(initial?.question ?? "");
  const [solution, setSolution] = useState(initial?.solution ?? "");
  const [tagsText, setTagsText] = useState(initial?.tags.join("，") ?? "");
  const [nextReviewDate, setNextReviewDate] = useState(initial?.nextReviewDate ?? toDateKey(new Date()));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const clearError = (field: string) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Truncate overlong tags to match the 20-char schema limit; otherwise the save
    // silently fails because tag errors are not rendered as form fields.
    const tags = tagsText.split(/[,，、\s]+/).map((s) => s.trim().slice(0, 20)).filter(Boolean).slice(0, 6);
    const parsed = createMistakeSchema.safeParse({
      title,
      subject,
      reason,
      source,
      question,
      solution,
      tags,
      nextReviewDate,
    });
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!mapped[key]) mapped[key] = issue.message;
      }
      setErrors(mapped);
      const firstKey = Object.keys(mapped)[0];
      const fieldIds: Record<string, string> = {
        title: "mis-title",
        nextReviewDate: "mis-review",
        source: "mis-source",
        question: "mis-question",
        solution: "mis-solution",
        tags: "mis-tags",
      };
      const targetId = (firstKey && fieldIds[firstKey]) || "mis-title";
      window.setTimeout(() => document.getElementById(targetId)?.focus(), 0);
      return;
    }
    if (initial) {
      store.updateMistake(initial.id, parsed.data);
      notifyToast("错题已保存");
    } else {
      store.addMistake(parsed.data);
      notifyToast("错题已添加");
    }
    setEditingMistake(undefined);
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-xs text-ink-2">带 * 的字段为必填项</p>
      <div>
        <label htmlFor="mis-title" className="label">题目或考点摘要 *</label>
        <input
          id="mis-title"
          className={`input ${errors.title ? "input-error" : ""}`}
          value={title}
          aria-required="true"
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? "mis-title-error" : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
            clearError("title");
          }}
          placeholder="例如：板块模型中静摩擦力方向判断错误"
          maxLength={160}
        />
        <FieldError id="mis-title-error" message={errors.title} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="mis-subject" className="label">科目</label>
          <select id="mis-subject" className="input select" value={subject} onChange={(e) => { setSubject(e.target.value as Subject); clearError("subject"); }}>
            {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="mis-reason" className="label">错因</label>
          <select id="mis-reason" className="input select" value={reason} onChange={(e) => { setReason(e.target.value as Mistake["reason"]); clearError("reason"); }}>
            {Object.entries(REASON_META).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="mis-review" className="label">下次复习日期</label>
          <input
            id="mis-review"
            type="date"
            className={`input ${errors.nextReviewDate ? "input-error" : ""}`}
            value={nextReviewDate}
            aria-invalid={Boolean(errors.nextReviewDate)}
            aria-describedby={errors.nextReviewDate ? "mis-review-error" : undefined}
            onChange={(e) => { setNextReviewDate(e.target.value); clearError("nextReviewDate"); }}
          />
          <FieldError id="mis-review-error" message={errors.nextReviewDate} />
        </div>
      </div>

      <div>
        <label htmlFor="mis-source" className="label">来源（选填）</label>
        <input id="mis-source" className="input" value={source} onChange={(e) => { setSource(e.target.value); clearError("source"); }} placeholder="例如：高三期中联考数学第 16 题" maxLength={80} />
      </div>

      <div>
        <label htmlFor="mis-question" className="label">题干与关键条件</label>
        <textarea id="mis-question" className="input min-h-[92px] resize-y" value={question} onChange={(e) => { setQuestion(e.target.value); clearError("question"); }} maxLength={1500} placeholder="粘贴或简要记录题目条件" />
      </div>

      <div>
        <label htmlFor="mis-solution" className="label">正确思路与注意事项</label>
        <textarea id="mis-solution" className="input min-h-[104px] resize-y" value={solution} onChange={(e) => { setSolution(e.target.value); clearError("solution"); }} maxLength={1500} placeholder="记录正确解法的关键步骤，以及下次要避免的错因" />
      </div>

      <div>
        <label htmlFor="mis-tags" className="label">标签（选填）</label>
        <input id="mis-tags" className="input" value={tagsText} onChange={(e) => { setTagsText(e.target.value); clearError("tags"); }} placeholder="导数，恒成立" />
        <p className="field-hint">多个标签用逗号或空格分隔，最多 6 个</p>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={() => setEditingMistake(undefined)}>取消</button>
        <button type="submit" className="btn btn-primary">保存错题</button>
      </div>
    </form>
  );
}

const RATING_LABELS: { rating: ReviewRating; label: string }[] = [
  { rating: "again", label: "重来" },
  { rating: "hard", label: "困难" },
  { rating: "good", label: "掌握" },
  { rating: "easy", label: "熟练" },
];

export function ReviewModal() {
  const { reviewingMistake, reviewMode, setReviewingMistake } = useStudy();
  return (
    <Modal
      open={reviewingMistake !== null}
      onClose={() => setReviewingMistake(null)}
      title="复习错题"
      subtitle={reviewingMistake ? (reviewMode === "due" ? "到期错题连续复习" : "单题复习") : undefined}
      maxWidth="max-w-2xl"
    >
      {reviewingMistake ? (
        <ReviewSession key={`${reviewingMistake.id}-${reviewMode}`} initial={reviewingMistake} mode={reviewMode} />
      ) : null}
    </Modal>
  );
}

interface ReviewResult {
  snapshot: Mistake;
  rating: ReviewRating;
  days: number;
  masteryBefore: number;
  masteryAfter: number;
}

function ReviewSession({ initial, mode }: { initial: Mistake; mode: "single" | "due" }) {
  const { state, store, setReviewingMistake, setEditingMistake } = useStudy();
  const todayKey = toDateKey(new Date());
  const [queue, setQueue] = useState<Mistake[]>(() => {
    if (mode !== "due") return [initial];
    const due = getDueMistakes(state.mistakes, todayKey);
    // Capture the review queue once when this session starts.
    return [initial, ...due.filter((m) => m.id !== initial.id)];
  });
  const [results, setResults] = useState<ReviewResult[]>([]);
  const [revealed, setRevealed] = useState(false);

  const index = results.length;
  const doneCount = results.length;
  const current = queue[index];
  const finished = index >= queue.length || !current;

  const rate = useCallback((rating: ReviewRating) => {
    if (!current) return;
    const next = computeNextReview(current, rating, new Date());
    setResults((prev) => [
      ...prev,
      {
        snapshot: { ...current },
        rating,
        days: next.days,
        masteryBefore: current.mastery,
        masteryAfter: next.mastery,
      },
    ]);
    store.reviewMistake(current.id, rating);
    setRevealed(false);
  }, [current, store]);

  const undoLastRating = useCallback(() => {
    const last = results[results.length - 1];
    if (!last) return;
    store.restoreMistake(last.snapshot);
    setResults((prev) => prev.slice(0, -1));
    setRevealed(true);
  }, [results, store]);

  useEffect(() => {
    if (finished) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;

      if (!revealed && (event.key === " " || event.key === "Enter")) {
        if (target?.closest("button, a")) return;
        event.preventDefault();
        setRevealed(true);
        return;
      }
      if (revealed && ["1", "2", "3", "4"].includes(event.key)) {
        const item = RATING_LABELS[Number(event.key) - 1];
        if (!item) return;
        event.preventDefault();
        rate(item.rating);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [finished, rate, revealed]);

  if (finished) {
    const solidCount = results.filter((r) => r.rating === "good" || r.rating === "easy").length;
    const remainingDue = getDueMistakes(state.mistakes, toDateKey(new Date()));

    return (
      <div className="review-card-enter py-2">
        <div className="flex items-center gap-4">
          <BookmarkSealArt size={64} complete={remainingDue.length === 0} />
          <div>
            <p className="text-xs font-semibold text-brand-ink">{mode === "due" ? "到期复习" : "单题复习"}</p>
            <h3 className="mt-1 text-xl font-semibold text-ink">本轮复习已完成</h3>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-ink-2">
          共完成 {doneCount} 道错题复习，其中 {solidCount} 道自评为掌握或熟练。下次复习日期已按自评结果更新。
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {state.mistakes.length > 0 && remainingDue.length === 0 ? (
            <Tag tone="success">今日到期错题已清零</Tag>
          ) : remainingDue.length > 0 ? (
            <span className="text-xs text-ink-2 tabular">今天还有 {remainingDue.length} 道错题待复习</span>
          ) : null}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {mode === "single" && remainingDue.length > 0 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setQueue(remainingDue);
                setResults([]);
                setRevealed(false);
              }}
            >
              继续复习其余 {remainingDue.length} 题 <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : null}
          {results.length > 0 ? (
            <button type="button" className="btn btn-outline" onClick={undoLastRating}>
              <Undo size={15} aria-hidden="true" /> 重评上一题
            </button>
          ) : null}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={() => setReviewingMistake(null)}>返回工作台</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2 tabular">
        <span>第 {index + 1} / {queue.length} 题 · 已完成 {doneCount} 题</span>
        <button
          type="button"
          className="btn btn-ghost btn-micro"
          disabled={results.length === 0}
          onClick={undoLastRating}
          title="撤销上一次评分并回到上一题"
        >
          <Undo size={14} aria-hidden="true" /> 重评上一题
        </button>
      </div>
      <ProgressBar value={(index / queue.length) * 100} label="本轮复习进度" className="mb-4" />

      <div key={current.id} className="review-card-enter">
        <article className="panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SubjectBadge subject={current.subject} />
            <Tag tone="neutral">{REASON_META[current.reason]}</Tag>
          </div>
          <h3 className="mt-3 text-lg font-semibold leading-7 text-ink">{current.title}</h3>
          {current.source ? <p className="mt-1 text-xs text-ink-3">来源：{current.source}</p> : null}

          <div className="mt-4 rounded-lg border border-line bg-[var(--p-color-bg-surface-secondary)] p-3.5 text-sm leading-6 text-ink">
            {current.question || "请先根据题目摘要独立回忆解题步骤，再查看解析。"}
          </div>

          {revealed ? (
            <div className="review-answer-reveal mt-4 rounded-lg border border-[var(--p-color-border-emphasis-subtle)] bg-[var(--p-color-bg-surface-emphasis)] p-3.5">
              <p className="text-xs font-semibold text-brand-ink">参考答案与思路</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">{current.solution || "未填写解析，请对照自己的笔记核对。"}</p>
            </div>
          ) : null}
        </article>

        {!revealed ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setReviewingMistake(null);
                setEditingMistake(current);
              }}
            >
              修改笔记
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setRevealed(true)}>
              查看解析 <kbd className="kbd kbd-on-brand ml-1" aria-hidden="true">Space</kbd> <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <p className="label">根据回忆效果选择（按 1–4 快速评分）</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {RATING_LABELS.map((item, i) => {
                const next = computeNextReview(current, item.rating, new Date());
                return (
                  <button
                    key={item.rating}
                    type="button"
                    className="btn btn-outline flex-col !h-auto !gap-1 !py-3"
                    onClick={() => rate(item.rating)}
                  >
                    <span className="flex items-center gap-1.5 font-semibold">
                      <kbd className="kbd" aria-hidden="true">{i + 1}</kbd> {item.label}
                    </span>
                    <span className="text-xs font-normal opacity-90 tabular">{next.days === 1 ? "明天复习" : `${next.days} 天后`}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <p className="mt-4 text-xs text-ink-3">当前掌握度：{MASTERY_META[current.mastery]} · 已复习 {current.reviewCount} 次</p>
      </div>
    </div>
  );
}

export function SettingsModal() {
  const { settingsOpen, setSettingsOpen, settingsFocusField } = useStudy();
  return (
    <Modal
      open={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      title="设置"
      subtitle="个人目标、考试安排与数据备份"
      initialFocusSelector={settingsFocusField ? `#${settingsFocusField}` : undefined}
    >
      {settingsOpen ? <SettingsForm /> : null}
    </Modal>
  );
}

function SettingsForm() {
  const { state, store, setSettingsOpen, setMilestonesOpen, clearAllData, syncStatus, cloudEnabled, syncNow, lastSyncedAt } = useStudy();
  const profile = state.profile;
  const [studentName, setStudentName] = useState(profile.studentName);
  const [grade, setGrade] = useState(profile.grade);
  const [targetUniversity, setTargetUniversity] = useState(profile.targetUniversity);
  const [examName, setExamName] = useState(profile.examName === "未设置" ? "" : profile.examName);
  const [examDate, setExamDate] = useState(profile.examDate);
  const [goal, setGoal] = useState(String(profile.dailyFocusGoalMinutes));
  const [motto, setMotto] = useState(profile.motto);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const confirmTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(confirmTimerRef.current), []);

  const clearError = (field: string) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const armConfirm = () => {
    window.clearTimeout(confirmTimerRef.current);
    setConfirmClear(true);
    confirmTimerRef.current = window.setTimeout(() => setConfirmClear(false), 4500);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    const goalValue = Number(goal);
    const parsed = profileSchema.safeParse({
      studentName,
      grade,
      targetUniversity,
      examName,
      examDate,
      dailyFocusGoalMinutes: goal.trim() && Number.isFinite(goalValue) ? goalValue : Number.NaN,
      motto,
    });
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        mapped[key] = key === "dailyFocusGoalMinutes"
          ? "每日专注目标需为 30–900 分钟的整数"
          : key === "examDate"
            ? "请选择有效的考试日期"
            : key === "examName"
              ? "请填写考试名称"
              : issue.message;
      }
      setErrors(mapped);
      const firstKey = Object.keys(mapped)[0];
      const fieldIds: Record<string, string> = {
        studentName: "p-name",
        examName: "p-exam",
        examDate: "p-date",
        dailyFocusGoalMinutes: "p-goal",
      };
      const targetId = (firstKey && fieldIds[firstKey]) || "p-exam";
      window.setTimeout(() => document.getElementById(targetId)?.focus(), 0);
      return;
    }
    store.updateProfile(parsed.data);
    notifyToast("设置已保存");
    setSettingsOpen(false);
  };

  const syncLabel = syncStatus === "synced"
    ? "已同步"
    : syncStatus === "syncing"
      ? "同步中"
      : syncStatus === "error"
        ? "同步未完成"
        : "当前仅保存在本机";

  return (
    <form onSubmit={save} className="space-y-3" noValidate>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="p-name" className="label">称呼</label>
          <input id="p-name" className={`input ${errors.studentName ? "input-error" : ""}`} value={studentName} onChange={(e) => { setStudentName(e.target.value); clearError("studentName"); }} maxLength={24} />
          <FieldError message={errors.studentName} />
        </div>
        <div>
          <label htmlFor="p-grade" className="label">年级</label>
          <select id="p-grade" className="input select" value={grade} onChange={(e) => setGrade(e.target.value as typeof grade)}>
            <option value="高一">高一</option>
            <option value="高二">高二</option>
            <option value="高三">高三</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="p-exam" className="label">考试名称</label>
          <input
            id="p-exam"
            className={`input ${errors.examName ? "input-error" : ""}`}
            value={examName}
            onChange={(e) => { setExamName(e.target.value); clearError("examName"); }}
            maxLength={60}
            placeholder="例如：期末联考、一月月考"
            aria-invalid={Boolean(errors.examName)}
            aria-describedby={errors.examName ? "p-exam-error" : undefined}
          />
          {!examName.trim() ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="常用考试名称">
              {["期末联考", "期中考试", "月考"].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="btn btn-outline btn-micro text-xs"
                  onClick={() => { setExamName(preset); clearError("examName"); }}
                >
                  {preset}
                </button>
              ))}
            </div>
          ) : null}
          <FieldError id="p-exam-error" message={errors.examName} />
        </div>
        <div>
          <label htmlFor="p-date" className="label">考试日期</label>
          <input id="p-date" type="date" className={`input ${errors.examDate ? "input-error" : ""}`} value={examDate} onChange={(e) => { setExamDate(e.target.value); clearError("examDate"); }} />
          <FieldError message={errors.examDate} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="p-uni" className="label">目标院校（选填）</label>
          <input id="p-uni" className="input" value={targetUniversity} onChange={(e) => setTargetUniversity(e.target.value)} maxLength={60} placeholder="输入目标院校名称" />
        </div>
        <div>
          <label htmlFor="p-goal" className="label">每日专注目标（分钟）</label>
          <input
            id="p-goal"
            type="number"
            min={30}
            max={900}
            step={10}
            className={`input tabular ${errors.dailyFocusGoalMinutes ? "input-error" : ""}`}
            value={goal}
            aria-invalid={Boolean(errors.dailyFocusGoalMinutes)}
            aria-describedby={errors.dailyFocusGoalMinutes ? "p-goal-error" : undefined}
            onChange={(e) => {
              setGoal(e.target.value);
              if (errors.dailyFocusGoalMinutes) setErrors((prev) => ({ ...prev, dailyFocusGoalMinutes: "" }));
            }}
          />
          <FieldError id="p-goal-error" message={errors.dailyFocusGoalMinutes} />
        </div>
      </div>

      <div>
        <label htmlFor="p-motto" className="label">个人备注（选填）</label>
        <input id="p-motto" className="input" value={motto} onChange={(e) => setMotto(e.target.value)} maxLength={80} placeholder="可记录需要注意的学习习惯或阶段提醒" />
      </div>

      <section className="border-t border-line pt-4" aria-labelledby="data-settings-title">
        <h3 id="data-settings-title" className="text-sm font-semibold text-ink">数据与同步</h3>
        <p className="mt-1.5 text-xs leading-5 text-ink-2">
          {cloudEnabled
            ? `云同步状态：${syncLabel}${lastSyncedAt ? ` · 上次同步 ${new Date(lastSyncedAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""}`
            : "数据会自动保存在当前浏览器。建议定期导出备份文件。"}
        </p>

        {syncStatus === "error" && cloudEnabled ? (
          <div className="inline-note inline-note-error mt-3 text-xs">
            云端同步未完成，本机数据仍然保留。检查网络后可点击“立即同步”重试。
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-outline text-xs"
            onClick={() => {
              downloadTextFile(store.exportJson(), `duxue-backup-${toDateKey(new Date())}.json`);
              notifyToast("备份文件已导出");
            }}
          >
            <Download size={15} aria-hidden="true" /> 导出备份
          </button>
          <button type="button" className="btn btn-outline text-xs" onClick={() => fileRef.current?.click()}>
            <Upload size={15} aria-hidden="true" /> 导入备份
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="选择备份文件"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 2 * 1024 * 1024) {
                notifyToast("备份文件超过 2 MB，无法导入");
                e.target.value = "";
                return;
              }
              try {
                const before = store.getSnapshot();
                const text = await file.text();
                store.importJson(text);
                notifyToast("备份已导入", {
                  actionLabel: "撤销",
                  durationMs: 9000,
                  onAction: () => {
                    store.replaceState(before);
                    notifyToast("已撤销导入，恢复原数据");
                  },
                });
                setSettingsOpen(false);
              } catch (error) {
                notifyToast(error instanceof Error ? error.message : "导入失败，请检查文件格式");
              } finally {
                e.target.value = "";
              }
            }}
          />
          {cloudEnabled ? (
            <button type="button" className="btn btn-outline text-xs" disabled={syncStatus === "syncing"} onClick={() => void syncNow()}>
              <Renew size={15} aria-hidden="true" /> {syncStatus === "syncing" ? "正在同步…" : "立即同步"}
            </button>
          ) : null}
        </div>

        <div className="mt-4 border-t border-line pt-3">
          <p className="text-xs text-ink-3">以下操作会替换或删除当前本机数据，建议先导出备份。</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-outline text-xs"
              onClick={() => {
                setSettingsOpen(false);
                setMilestonesOpen(true);
              }}
            >
              <Stamp size={15} aria-hidden="true" /> 查看学习印记
            </button>
            <button
              type="button"
              className={confirmClear ? "btn btn-danger-solid text-xs" : "btn btn-danger text-xs"}
              onClick={() => {
                if (confirmClear) {
                  window.clearTimeout(confirmTimerRef.current);
                  clearAllData();
                  setConfirmClear(false);
                  setSettingsOpen(false);
                } else {
                  armConfirm();
                }
              }}
            >
              {confirmClear ? "确认清空全部数据" : "清空全部数据"}
            </button>
          </div>
        </div>
      </section>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={() => setSettingsOpen(false)}>取消</button>
        <button type="submit" className="btn btn-primary">保存设置</button>
      </div>
    </form>
  );
}

export function CommandPalette() {
  const {
    paletteOpen,
    setPaletteOpen,
    setView,
    setEditingTask,
    setEditingMistake,
    openDecompose,
    openSettings,
    openExamModal,
    setExamProfileOpen,
    openCalculator,
    setViewingExamId,
    setMilestonesOpen,
    setImmersive,
    state,
    store,
    timerStore,
    noiseOn,
    toggleNoise,
    canUndo,
    undoLast,
    startFocusForTask,
    toggleTheme,
    theme,
    syncNow,
    cloudEnabled,
  } = useStudy();
  const timer = useSyncExternalStore(timerStore.subscribe, timerStore.getSnapshot, timerStore.getServerSnapshot);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const close = useCallback(() => {
    setPaletteOpen(false);
    setQuery("");
    setActiveIndex(0);
  }, [setPaletteOpen]);

  const trimmedQuery = query.trim();
  const quickSubject = useMemo(() => inferSubjectFromText(trimmedQuery) ?? "数学", [trimmedQuery]);

  const quickCreate = useCallback((rawTitle: string) => {
    const title = rawTitle.trim().slice(0, 120);
    if (!title) return;
    const created = store.addTask({
      title,
      subject: inferSubjectFromText(title) ?? "数学",
      priority: "medium",
      kind: "homework",
      dueDate: toDateKey(new Date()),
      estimatedPomodoros: 2,
      notes: "",
    });
    notifyToast(`已添加任务：${created.title}`, {
      actionLabel: "撤销",
      durationMs: 6000,
      onAction: () => {
        store.deleteTask(created.id);
        notifyToast("已撤销新建任务");
      },
    });
  }, [store]);

  const items = useMemo(() => {
    const nav: { id: string; label: string; hint: string; run: () => void }[] = [
      { id: "nav-today", label: "打开今日概览", hint: "页面", run: () => setView("today") },
      { id: "nav-planner", label: "打开周计划", hint: "页面", run: () => setView("planner") },
      { id: "nav-tasks", label: "打开学习任务", hint: "页面", run: () => setView("tasks") },
      { id: "nav-decompose", label: "打开任务拆解", hint: "页面", run: () => setView("decompose") },
      { id: "nav-focus", label: "打开专注计时", hint: "页面", run: () => setView("focus") },
      { id: "nav-pace", label: "打开配时训练", hint: "页面", run: () => setView("pace") },
      { id: "nav-mistakes", label: "打开错题本", hint: "页面", run: () => setView("mistakes") },
      { id: "nav-scores", label: "打开成绩跟踪", hint: "页面", run: () => setView("scores") },
      { id: "nav-schedule", label: "打开课程表", hint: "页面", run: () => setView("schedule") },
      { id: "nav-insights", label: "打开学习分析", hint: "页面", run: () => setView("insights") },
      { id: "act-task", label: "新建学习任务", hint: "快捷键 N", run: () => setEditingTask(null) },
      { id: "act-mis", label: "录入错题", hint: "操作", run: () => setEditingMistake(null) },
      { id: "act-exam", label: "录入考试成绩", hint: "快捷键 E", run: () => openExamModal(null) },
      { id: "act-exam-profile", label: "设置选科与高考目标", hint: "新高考", run: () => setExamProfileOpen(true) },
      { id: "act-grade-calc", label: "打开等级赋分计算器", hint: "工具", run: () => openCalculator() },
      {
        id: "act-timer",
        label: timer.running ? "暂停专注计时" : timer.phase === "rest" ? "开始休息计时" : "开始专注计时",
        hint: "计时",
        run: () => timerStore.toggle(),
      },
      {
        id: "act-immersive",
        label: "进入全屏专注模式",
        hint: "全屏",
        run: () => {
          setView("focus");
          setImmersive(true);
        },
      },
      { id: "act-noise", label: noiseOn ? "关闭背景雨声" : "开启背景雨声", hint: "白噪音", run: toggleNoise },
      { id: "act-milestones", label: "打开学习印记", hint: "里程碑", run: () => setMilestonesOpen(true) },
      {
        id: "act-export",
        label: "导出数据备份",
        hint: "JSON",
        run: () => {
          downloadTextFile(store.exportJson(), `duxue-backup-${toDateKey(new Date())}.json`);
          notifyToast("备份文件已导出");
        },
      },
      ...(canUndo
        ? [{ id: "act-undo", label: "撤销上一步操作", hint: "Ctrl/⌘ Z", run: () => { undoLast(); } }]
        : []),
      { id: "act-theme", label: theme === "dark" ? "切换到浅色模式" : "切换到深色模式", hint: "外观", run: toggleTheme },
      ...(cloudEnabled
        ? [{ id: "act-sync", label: "立即同步数据", hint: "云同步", run: () => void syncNow() }]
        : []),
      { id: "act-settings", label: "修改考试日期与个人目标", hint: "设置", run: () => openSettings("p-exam") },
    ];
    const q = query.trim().toLowerCase();
    // Filter all open tasks before limiting results so older tasks stay searchable.
    const matchingTasks = state.tasks
      .filter((t) => !t.completed && (!q || `开始专注：${t.title}${t.subject}`.toLowerCase().includes(q)))
      .slice(0, 20)
      .map((task) => ({
        id: `focus-${task.id}`,
        label: `开始专注：${task.title}`,
        hint: task.subject,
        run: () => startFocusForTask(task),
      }));
    const quickItem = trimmedQuery
      ? [{
          id: "quick-create",
          label: `新建今日任务：“${trimmedQuery.slice(0, 28)}${trimmedQuery.length > 28 ? "…" : ""}”`,
          hint: `快速添加 · ${quickSubject} · Shift+Enter`,
          run: () => quickCreate(trimmedQuery),
        },
        {
          id: "quick-decompose",
          label: `拆解为执行步骤：“${trimmedQuery.slice(0, 24)}${trimmedQuery.length > 24 ? "…" : ""}”`,
          hint: "任务拆解",
          run: () => openDecompose(trimmedQuery),
        }]
      : [];
    const matchingExams = state.examRecords
      .filter((exam) => q && `${exam.name}${exam.date}成绩考试复盘`.toLowerCase().includes(q))
      .slice(0, 8)
      .map((exam) => ({
        id: `exam-${exam.id}`,
        label: `查看考试复盘：${exam.name}`,
        hint: exam.date,
        run: () => {
          setView("scores");
          setViewingExamId(exam.id);
        },
      }));
    const all = [...matchingExams, ...matchingTasks, ...quickItem, ...nav];
    return (q ? all.filter((item) => `${item.label}${item.hint}`.toLowerCase().includes(q)) : all).slice(0, 10);
  }, [
    query,
    trimmedQuery,
    quickSubject,
    quickCreate,
    state.tasks,
    state.examRecords,
    setView,
    setEditingTask,
    setEditingMistake,
    openExamModal,
    setExamProfileOpen,
    openCalculator,
    setViewingExamId,
    openDecompose,
    openSettings,
    setMilestonesOpen,
    setImmersive,
    store,
    timer.running,
    timer.phase,
    timerStore,
    noiseOn,
    toggleNoise,
    canUndo,
    undoLast,
    theme,
    toggleTheme,
    syncNow,
    cloudEnabled,
    startFocusForTask,
  ]);

  const activeIndexClamped = Math.min(activeIndex, Math.max(0, items.length - 1));

  return (
    <Modal open={paletteOpen} onClose={close} title="搜索与快捷操作" maxWidth="max-w-lg">
      <div className="relative">
        <label htmlFor="command-search" className="sr-only">搜索任务、快速建任务或执行操作</label>
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden="true" />
        <input
          id="command-search"
          className="input pl-10"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex(Math.min(Math.max(0, items.length - 1), activeIndexClamped + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && e.shiftKey && trimmedQuery) {
              e.preventDefault();
              const title = trimmedQuery;
              close();
              quickCreate(title);
            } else if (e.key === "Enter" && items[activeIndexClamped]) {
              e.preventDefault();
              const action = items[activeIndexClamped];
              close();
              action.run();
            }
          }}
          placeholder="搜索任务、输入文字直接建任务，或执行操作"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls="command-results"
          aria-activedescendant={items[activeIndexClamped] ? `command-option-${items[activeIndexClamped].id}` : undefined}
        />
      </div>

      <div id="command-results" className="action-list mt-3 max-h-[340px] overflow-y-auto" role="listbox" aria-label="搜索结果">
        {items.length === 0 ? (
          <p className="p-4 text-sm text-ink-2">没有匹配“{query}”的结果，请尝试其他关键词。</p>
        ) : (
          items.map((item, index) => {
            const active = index === activeIndexClamped;
            return (
              <button
                id={`command-option-${item.id}`}
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                data-active={active}
                className="action-list-item"
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => {
                  close();
                  item.run();
                }}
              >
                <span className="min-w-0 truncate">{item.label}</span>
                <span className="ml-2 shrink-0 text-xs font-normal text-ink-2">{item.hint}</span>
              </button>
            );
          })
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
        <span className="flex flex-wrap items-center gap-1.5">
          <kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> 选择
          <kbd className="kbd ml-1">Enter</kbd> 执行
          <kbd className="kbd ml-1">Shift</kbd>+<kbd className="kbd">Enter</kbd> 建任务
        </span>
        <span className="flex items-center gap-1.5"><kbd className="kbd">Esc</kbd> 关闭</span>
      </div>
    </Modal>
  );
}

export const VIEW_LABELS: Record<ViewKey, string> = {
  today: "今日概览",
  planner: "周计划",
  tasks: "学习任务",
  decompose: "任务拆解",
  focus: "专注计时",
  pace: "配时训练",
  mistakes: "错题本",
  scores: "成绩跟踪",
  schedule: "课程表",
  insights: "学习分析",
};

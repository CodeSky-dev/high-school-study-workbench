"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, Download, MagnifyingGlass, Upload } from "@phosphor-icons/react";
import {
  MASTERY_META,
  PRIORITY_META,
  REASON_META,
  SUBJECTS,
  TASK_KIND_META,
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
import { useStudy, type ViewKey } from "./study-provider";
import { Modal, SubjectBadge } from "./ui";

function FieldError({ message }: { message?: string | undefined }) {
  return message ? <p className="error-text">{message}</p> : null;
}

export function TaskModal() {
  const { editingTask, setEditingTask } = useStudy();
  const open = editingTask !== undefined;
  return (
    <Modal
      open={open}
      onClose={() => setEditingTask(undefined)}
      title={editingTask ? "编辑学习任务" : "添加学习任务"}
      subtitle="建议用动词开头，例如「重做 12 道导数错题」，比「学数学」更容易执行。"
    >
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
  const [estimatedPomodoros, setEstimatedPomodoros] = useState(initial?.estimatedPomodoros ?? 2);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const payload: CreateTaskInput = {
      title,
      subject,
      priority,
      kind,
      dueDate,
      estimatedPomodoros,
      notes,
    };
    const parsed = createTaskSchema.safeParse(payload);
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!mapped[key]) mapped[key] = issue.message;
      }
      setErrors(mapped);
      return;
    }
    if (initial) {
      store.updateTask(initial.id, parsed.data);
      window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "任务已更新" } }));
    } else {
      store.addTask(parsed.data);
      window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "已加入学习清单" } }));
    }
    setEditingTask(undefined);
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="task-title" className="label">任务内容 *</label>
        <input
          id="task-title"
          className={`input ${errors.title ? "input-error" : ""}`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例如：完成导数含参讨论 12 题并订正"
          maxLength={120}
        />
        <FieldError message={errors.title} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="task-subject" className="label">科目</label>
          <select id="task-subject" className="input select" value={subject} onChange={(e) => setSubject(e.target.value as Subject)}>
            {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="task-kind" className="label">类型</label>
          <select id="task-kind" className="input select" value={kind} onChange={(e) => setKind(e.target.value as Task["kind"])}>
            {Object.entries(TASK_KIND_META).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <span className="label">优先级</span>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="任务优先级">
          {(Object.keys(PRIORITY_META) as Priority[]).map((item) => (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={priority === item}
              className={`btn ${priority === item ? "btn-primary" : "btn-outline"}`}
              onClick={() => setPriority(item)}
            >
              {PRIORITY_META[item].badge} · {PRIORITY_META[item].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="task-due" className="label">截止日期</label>
          <input id="task-due" type="date" className={`input ${errors.dueDate ? "input-error" : ""}`} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <FieldError message={errors.dueDate} />
        </div>
        <div>
          <label htmlFor="task-est" className="label">预计番茄数（25 分钟 / 个）</label>
          <input id="task-est" type="number" min={1} max={16} className="input tabular" value={estimatedPomodoros} onChange={(e) => setEstimatedPomodoros(Number(e.target.value))} />
          <FieldError message={errors.estimatedPomodoros} />
        </div>
      </div>

      <div>
        <label htmlFor="task-notes" className="label">备注 / 验收标准</label>
        <textarea id="task-notes" className="input ruled-textarea min-h-[92px] resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="写明做到什么程度算完成，减少拖延空间" />
      </div>

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn btn-ghost" onClick={() => setEditingTask(undefined)}>取消</button>
        <button type="submit" className="btn btn-primary">{initial ? "保存修改" : "添加任务"}</button>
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
      title={editingMistake ? "编辑错题记录" : "录入一道错题"}
      subtitle="不必抄整道题，记录考点、错因与关键突破口，复习效率更高。"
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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const tags = tagsText.split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6);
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
      return;
    }
    if (initial) {
      store.updateMistake(initial.id, parsed.data);
      window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "错题已更新" } }));
    } else {
      store.addMistake(parsed.data);
      window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "已录入错题本，今天即可复习" } }));
    }
    setEditingMistake(undefined);
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="mis-title" className="label">考点 / 错题摘要 *</label>
        <input id="mis-title" className={`input ${errors.title ? "input-error" : ""}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：板块模型中静摩擦力方向判断反了" maxLength={160} />
        <FieldError message={errors.title} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="mis-subject" className="label">科目</label>
          <select id="mis-subject" className="input select" value={subject} onChange={(e) => setSubject(e.target.value as Subject)}>
            {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="mis-reason" className="label">错因归因</label>
          <select id="mis-reason" className="input select" value={reason} onChange={(e) => setReason(e.target.value as Mistake["reason"])}>
            {Object.entries(REASON_META).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="mis-review" className="label">下次复习日期</label>
          <input id="mis-review" type="date" className="input" value={nextReviewDate} onChange={(e) => setNextReviewDate(e.target.value)} />
        </div>
      </div>
      <div>
        <label htmlFor="mis-source" className="label">来源（试卷 / 页码）</label>
        <input id="mis-source" className="input" value={source} onChange={(e) => setSource(e.target.value)} placeholder="例如：2026 届期中联考数学第 16 题" maxLength={80} />
      </div>
      <div>
        <label htmlFor="mis-question" className="label">题干 / 关键条件</label>
        <textarea id="mis-question" className="input min-h-[88px]" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={1500} />
      </div>
      <div>
        <label htmlFor="mis-solution" className="label">正确思路 / 避坑提醒</label>
        <textarea id="mis-solution" className="input min-h-[100px]" value={solution} onChange={(e) => setSolution(e.target.value)} maxLength={1500} placeholder="写清自己下次看到这类题时第一步要做什么" />
      </div>
      <div>
        <label htmlFor="mis-tags" className="label">标签（用逗号或空格分隔，最多 6 个）</label>
        <input id="mis-tags" className="input" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="导数，恒成立" />
      </div>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn btn-ghost" onClick={() => setEditingMistake(undefined)}>取消</button>
        <button type="submit" className="btn btn-primary">{initial ? "保存修改" : "保存并加入复习"}</button>
      </div>
    </form>
  );
}

const RATING_BUTTONS: { rating: ReviewRating; label: string; hint: string }[] = [
  { rating: "again", label: "重来", hint: "明天再见" },
  { rating: "hard", label: "困难", hint: "2 天后" },
  { rating: "good", label: "掌握", hint: "2–4 天后" },
  { rating: "easy", label: "熟练", hint: "5–7 天后" },
];

export function ReviewModal() {
  const { reviewingMistake, setReviewingMistake } = useStudy();
  return (
    <Modal
      open={reviewingMistake !== null}
      onClose={() => setReviewingMistake(null)}
      title="错题主动回忆"
      subtitle="先遮住解析独立想一遍，再诚实选择掌握程度，系统会自动安排下次复习。"
      maxWidth="max-w-2xl"
    >
      {reviewingMistake ? <ReviewSession key={reviewingMistake.id} initial={reviewingMistake} /> : null}
    </Modal>
  );
}

function ReviewSession({ initial }: { initial: Mistake }) {
  const { state, store, setReviewingMistake, setEditingMistake } = useStudy();
  const todayKey = toDateKey(new Date());
  const initialQueue = useMemo(() => {
    const due = getDueMistakes(state.mistakes, todayKey);
    return due.some((m) => m.id === initial.id) ? due : [initial];
    // Intentionally capture the queue snapshot at session start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [index, setIndex] = useState(() => Math.max(0, initialQueue.findIndex((m) => m.id === initial.id)));
  const [revealed, setRevealed] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  const current = initialQueue[index];
  const finished = index >= initialQueue.length || !current;

  const rate = (rating: ReviewRating) => {
    if (!current) return;
    store.reviewMistake(current.id, rating);
    setDoneCount((c) => c + 1);
    setRevealed(false);
    setIndex((i) => i + 1);
  };

  if (finished) {
    return (
      <div className="py-6 text-center">
        <div className="mx-auto flex h-16 w-16 -rotate-3 items-center justify-center rounded-full border-2 border-accent bg-accent-soft text-accent">
          <Check size={28} weight="bold" />
        </div>
        <h3 className="mt-5 font-display text-3xl font-semibold text-ink">本轮复习完成</h3>
        <p className="mt-2 text-sm text-ink-2">共完成 {doneCount} 道错题回忆，新的复习日期已排好。</p>
        <button type="button" className="btn btn-primary mt-6" onClick={() => setReviewingMistake(null)}>回到工作台</button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between text-xs text-ink-3">
        <span>进度 <strong className="font-mono text-ink">{index + 1}</strong> / {initialQueue.length}</span>
        <span>已复习 {doneCount} 题</span>
      </div>
      <div className="mb-5 h-2 overflow-hidden rounded-full bg-cream">
        <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${(index / initialQueue.length) * 100}%` }} />
      </div>

      <article className="rounded-[20px] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SubjectBadge subject={current.subject} />
          <span className="chip border border-line bg-paper text-ink-2">{REASON_META[current.reason]}</span>
        </div>
        <h3 className="mt-4 font-display text-2xl font-semibold leading-snug text-ink">{current.title}</h3>
        {current.source ? <p className="mt-1 font-mono text-[11px] text-ink-3">来源：{current.source}</p> : null}
        <div className="mt-4 rounded-2xl border border-dashed border-line-strong bg-paper p-4 text-sm leading-relaxed text-ink-2">
          {current.question || "看着标题，在草稿纸上默写关键公式与解题第一步。"}
        </div>

        {revealed ? (
          <div className="mt-4 rounded-2xl border border-brand/15 bg-brand-soft/60 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-brand">正确思路与避坑点</p>
            <p className="mt-2 text-sm leading-relaxed text-ink">{current.solution || "对比你的草稿思路，确认是否踩中了原错因。"}</p>
          </div>
        ) : null}
      </article>

      {!revealed ? (
        <div className="mt-5 flex flex-wrap justify-between gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => {
            setReviewingMistake(null);
            setEditingMistake(current);
          }}>修改笔记</button>
          <button type="button" className="btn btn-primary" onClick={() => setRevealed(true)}>
            翻面核对解析 <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RATING_BUTTONS.map((item) => (
            <button key={item.rating} type="button" className={`btn ${item.rating === "good" ? "btn-primary" : "btn-outline"} flex-col !gap-0.5 !py-2.5`} onClick={() => rate(item.rating)}>
              <span>{item.label}</span>
              <span className="text-[11px] font-normal opacity-80">{item.hint}</span>
            </button>
          ))}
        </div>
      )}
      <p className="mt-4 text-center text-xs text-ink-3">当前掌握度：{MASTERY_META[current.mastery]} · 已累计复习 {current.reviewCount} 次</p>
    </div>
  );
}

export function SettingsModal() {
  const { settingsOpen, setSettingsOpen, state, syncStatus, cloudEnabled, syncNow } = useStudy();
  return (
    <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="目标与数据设置" subtitle="个人目标、考试倒计时与本地/云端数据管理">
      {settingsOpen ? <SettingsForm key={state.updatedAt} /> : null}
      <div className="mt-6 border-t border-line pt-5">
        <h3 className="text-sm font-bold">数据同步与备份</h3>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">
          {cloudEnabled
            ? `云端同步状态：${syncStatus === "synced" ? "已同步" : syncStatus === "syncing" ? "同步中" : syncStatus === "error" ? "同步异常（本地数据安全）" : "离线/未登录"}`
            : "当前为本地优先模式：所有修改实时保存在此浏览器 localStorage 中。"}
        </p>
        <DataActions onDone={() => setSettingsOpen(false)} />
        <div className="mt-3 flex flex-wrap gap-2">
          {cloudEnabled ? <button type="button" className="btn btn-outline text-xs" onClick={() => void syncNow()}>立即同步到云端</button> : null}
          <button type="button" className="btn btn-ghost text-xs" onClick={() => setSettingsOpen(false)}>关闭</button>
        </div>
        <p className="mt-4 text-xs text-ink-3">目标大学与座右铭仅用于学习激励；最后更新：{state.profile.motto}</p>
      </div>
    </Modal>
  );
}

function SettingsForm() {
  const { state, store, setSettingsOpen } = useStudy();
  const profile = state.profile;
  const [studentName, setStudentName] = useState(profile.studentName);
  const [grade, setGrade] = useState(profile.grade);
  const [targetUniversity, setTargetUniversity] = useState(profile.targetUniversity);
  const [examName, setExamName] = useState(profile.examName);
  const [examDate, setExamDate] = useState(profile.examDate);
  const [goal, setGoal] = useState(profile.dailyFocusGoalMinutes);
  const [motto, setMotto] = useState(profile.motto);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = (event: FormEvent) => {
    event.preventDefault();
    const parsed = profileSchema.safeParse({ studentName, grade, targetUniversity, examName, examDate, dailyFocusGoalMinutes: goal, motto });
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      for (const issue of parsed.error.issues) mapped[String(issue.path[0])] = issue.message;
      setErrors(mapped);
      return;
    }
    store.updateProfile(parsed.data);
    notifySaved();
    setSettingsOpen(false);
  };

  return (
    <form onSubmit={save} className="space-y-3" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="p-name" className="label">称呼</label>
          <input id="p-name" className="input" value={studentName} onChange={(e) => setStudentName(e.target.value)} maxLength={24} />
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
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="p-exam" className="label">最近一场大考</label>
          <input id="p-exam" className="input" value={examName} onChange={(e) => setExamName(e.target.value)} maxLength={60} />
        </div>
        <div>
          <label htmlFor="p-date" className="label">考试日期</label>
          <input id="p-date" type="date" className="input" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
          <FieldError message={errors.examDate} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="p-uni" className="label">目标院校</label>
          <input id="p-uni" className="input" value={targetUniversity} onChange={(e) => setTargetUniversity(e.target.value)} maxLength={60} placeholder="写下你想去的地方" />
        </div>
        <div>
          <label htmlFor="p-goal" className="label">每日专注目标（分钟）</label>
          <input id="p-goal" type="number" min={30} max={900} step={10} className="input tabular" value={goal} onChange={(e) => setGoal(Number(e.target.value))} />
          <FieldError message={errors.dailyFocusGoalMinutes} />
        </div>
      </div>
      <div>
        <label htmlFor="p-motto" className="label">给自己的提醒</label>
        <input id="p-motto" className="input" value={motto} onChange={(e) => setMotto(e.target.value)} maxLength={80} />
      </div>
      <div className="flex justify-end pt-2">
        <button type="submit" className="btn btn-primary">保存目标</button>
      </div>
    </form>
  );
}

function notifySaved() {
  window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "目标设置已保存" } }));
}

function DataActions({ onDone }: { onDone: () => void }) {
  const { store } = useStudy();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" className="btn btn-outline text-xs" onClick={() => {
        const blob = new Blob([store.exportJson()], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `daxue-desk-backup-${toDateKey(new Date())}.json`;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>
        <Download size={15} /> 导出 JSON
      </button>
      <button type="button" className="btn btn-outline text-xs" onClick={() => fileRef.current?.click()}>
        <Upload size={15} /> 导入备份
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
          try {
            store.importJson(await file.text());
            window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "备份已恢复" } }));
            onDone();
          } catch (error) {
            window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: error instanceof Error ? error.message : "导入失败" } }));
          } finally {
            e.target.value = "";
          }
        }}
      />
      <button type="button" className="btn btn-ghost text-xs" onClick={() => {
        store.resetDemo();
        window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "已恢复演示数据" } }));
        onDone();
      }}>恢复示例数据</button>
      <button type="button" className="btn btn-danger text-xs" onClick={() => {
        if (confirmClear) {
          store.clearAll();
          setConfirmClear(false);
          onDone();
        } else {
          setConfirmClear(true);
        }
      }}>{confirmClear ? "再次点击确认清空" : "清空全部数据"}</button>
    </div>
  );
}

export function CommandPalette() {
  const {
    paletteOpen,
    setPaletteOpen,
    setView,
    setEditingTask,
    setEditingMistake,
    setSettingsOpen,
    state,
    startFocusForTask,
    toggleTheme,
    theme,
    syncNow,
  } = useStudy();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo(() => {
    const nav: { id: string; label: string; hint: string; run: () => void }[] = [
      { id: "nav-today", label: "前往今日驾驶舱", hint: "视图", run: () => setView("today") },
      { id: "nav-planner", label: "前往目标周计划", hint: "视图", run: () => setView("planner") },
      { id: "nav-tasks", label: "前往学习任务", hint: "视图", run: () => setView("tasks") },
      { id: "nav-focus", label: "前往专注计时", hint: "视图", run: () => setView("focus") },
      { id: "nav-mistakes", label: "前往错题本", hint: "视图", run: () => setView("mistakes") },
      { id: "nav-schedule", label: "前往课程表", hint: "视图", run: () => setView("schedule") },
      { id: "nav-insights", label: "前往学情复盘", hint: "视图", run: () => setView("insights") },
      { id: "act-task", label: "新建学习任务", hint: "快捷键 N", run: () => setEditingTask(null) },
      { id: "act-mis", label: "录入一道错题", hint: "动作", run: () => setEditingMistake(null) },
      { id: "act-theme", label: theme === "dark" ? "切换为白昼制图模式" : "切换为子夜观测模式", hint: "外观", run: toggleTheme },
      { id: "act-sync", label: "立即同步 / 检查同步状态", hint: "云端", run: () => void syncNow() },
      { id: "act-settings", label: "修改考试日期与每日目标", hint: "设置", run: () => setSettingsOpen(true) },
    ];
    const matchingTasks = state.tasks
      .filter((t) => !t.completed)
      .slice(0, 20)
      .map((task) => ({
        id: `focus-${task.id}`,
        label: `专注：${task.title}`,
        hint: task.subject,
        run: () => startFocusForTask(task),
      }));
    const all = [...matchingTasks, ...nav];
    const q = query.trim().toLowerCase();
    return (q ? all.filter((item) => `${item.label}${item.hint}`.toLowerCase().includes(q)) : all).slice(0, 10);
  }, [query, state.tasks, setView, setEditingTask, setEditingMistake, theme, toggleTheme, syncNow, setSettingsOpen, startFocusForTask]);

  const close = () => {
    setPaletteOpen(false);
    setQuery("");
    setActiveIndex(0);
  };

  return (
    <Modal open={paletteOpen} onClose={close} title="快速指令" maxWidth="max-w-lg">
      <div className="relative">
        <MagnifyingGlass size={18} className="pointer-events-none absolute left-3 top-3 text-ink-3" />
        <input
          className="input pl-10"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((i) => Math.min(items.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && items[activeIndex]) {
              e.preventDefault();
              const action = items[activeIndex];
              close();
              action.run();
            }
          }}
          placeholder="搜索功能，或直接搜任务开始专注…"
          aria-label="搜索快捷指令"
        />
      </div>
      <div className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line" role="listbox" aria-label="快捷指令结果">
        {items.length === 0 ? (
          <p className="p-4 text-center text-sm text-ink-3">没有匹配的指令</p>
        ) : (
          items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              className={`flex min-h-[44px] w-full items-center justify-between px-3 text-left text-sm ${index === activeIndex ? "bg-brand-soft text-brand" : "bg-paper text-ink"}`}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => {
                close();
                item.run();
              }}
            >
              <span className="truncate font-medium">{item.label}</span>
              <span className="ml-3 shrink-0 text-xs text-ink-3">{item.hint}</span>
            </button>
          ))
        )}
      </div>
      <p className="mt-3 text-center text-xs text-ink-3">快捷键：⌘K / Ctrl+K 打开面板 · N 新建任务 · 空格 在专注页开始/暂停</p>
    </Modal>
  );
}

export const VIEW_LABELS: Record<ViewKey, string> = {
  today: "今日",
  planner: "计划",
  tasks: "任务",
  focus: "专注",
  mistakes: "错题",
  schedule: "课表",
  insights: "复盘",
};

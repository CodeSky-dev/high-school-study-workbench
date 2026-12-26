"use client";

import { PencilSimple, Play, Timer } from "@phosphor-icons/react";
import { PRIORITY_META, TASK_KIND_META, formatDueLabel, toDateKey, type Task } from "@study/core";
import { useStudy } from "./study-provider";
import { SubjectBadge } from "./ui";
import { DeleteButton } from "./ui-delete";

export function PomodoroDots({ done, total }: { done: number; total: number }) {
  const count = Math.max(1, Math.min(8, total));
  return (
    <span className="inline-flex items-center gap-1" title={`已完成 ${done}/${total} 个番茄`} aria-label={`已完成 ${done} / ${total} 个番茄`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 w-3.5 rounded-full ${i < done ? "bg-brand" : "bg-line/80"}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function TaskRow({ task, compact = false }: { task: Task; compact?: boolean }) {
  const { store, setEditingTask, startFocusForTask } = useStudy();
  const todayKey = toDateKey(new Date());
  const due = formatDueLabel(task.dueDate, todayKey);

  return (
    <div
      className={`group relative flex items-start gap-3 transition-colors hover:bg-surface focus-within:bg-surface ${compact ? "py-3.5 pl-1 pr-1" : "px-4 py-4 sm:px-5"}`}
    >
      <span
        className={`pointer-events-none absolute bottom-3 left-0 top-3 w-[3px] origin-left scale-x-0 rounded-r-full bg-brand transition-transform duration-150 group-hover:scale-x-100 ${task.completed ? "hidden" : ""}`}
        aria-hidden="true"
      />
      <input
        type="checkbox"
        className="checkbox mt-0.5"
        checked={task.completed}
        onChange={() => store.toggleTask(task.id)}
        aria-label={`${task.completed ? "取消完成" : "完成任务"}：${task.title}`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <SubjectBadge subject={task.subject} size="xs" />
          <span
            className={`font-mono text-[10px] font-semibold tracking-wider ${
              task.priority === "high"
                ? "bg-accent-soft px-1.5 py-0.5 text-accent"
                : "border border-line px-1.5 py-0 text-ink-3"
            }`}
          >
            {PRIORITY_META[task.priority].badge}
          </span>
          <span className="text-[11px] text-ink-3">{TASK_KIND_META[task.kind]}</span>
          <span className={`font-mono text-[11px] ${due.overdue && !task.completed ? "font-semibold text-accent" : "text-ink-3"}`}>
            / 截止 {task.completed ? "已完成" : due.label}
          </span>
        </div>
        <p className={`mt-1.5 text-sm font-semibold leading-snug sm:text-[15px] ${task.completed ? "text-ink-3 line-through decoration-line-strong" : "text-ink"}`}>
          {task.title}
        </p>
        {!compact && task.notes ? <p className="mt-1 text-xs leading-relaxed text-ink-2">{task.notes}</p> : null}
        <div className="mt-2 flex items-center gap-2">
          <PomodoroDots done={task.completedPomodoros} total={task.estimatedPomodoros} />
          <span className="font-mono text-[11px] text-ink-3 tabular">{task.completedPomodoros}/{task.estimatedPomodoros}</span>
        </div>
      </div>

      {!task.completed ? (
        <div className="flex shrink-0 items-center gap-0.5 sm:opacity-75 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            type="button"
            className="btn btn-ghost min-h-[44px] min-w-[38px] !p-1.5 text-brand hover:bg-brand-soft sm:min-h-[38px]"
            onClick={() => startFocusForTask(task)}
            aria-label={`开始专注：${task.title}`}
            title="开始专注"
          >
            <Play size={16} weight="fill" />
          </button>
          <button
            type="button"
            className="btn btn-ghost min-h-[44px] min-w-[38px] !p-1.5 sm:min-h-[38px]"
            onClick={() => setEditingTask(task)}
            aria-label={`编辑任务：${task.title}`}
            title="编辑"
          >
            <PencilSimple size={16} />
          </button>
          {!compact ? <DeleteButton onDelete={() => store.deleteTask(task.id)} label={`删除任务：${task.title}`} /> : null}
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-ghost min-h-[40px] min-w-[38px] !p-1.5"
          onClick={() => setEditingTask(task)}
          aria-label={`编辑任务：${task.title}`}
        >
          <Timer size={15} />
        </button>
      )}
    </div>
  );
}

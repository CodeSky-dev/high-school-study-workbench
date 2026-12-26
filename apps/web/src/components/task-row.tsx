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
          className={`h-2 w-2 rounded-[3px] ${i < done ? "bg-brand" : "bg-line-strong"}`}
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
    <div className={`group flex items-start gap-3 ${compact ? "py-3" : "px-5 py-4"} transition-colors hover:bg-surface`}>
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
          {task.priority === "high" ? (
            <span className="chip bg-accent-soft text-accent">{PRIORITY_META[task.priority].badge} 优先</span>
          ) : (
            <span className="text-[11px] text-ink-3">{TASK_KIND_META[task.kind]}</span>
          )}
          <span className={`text-[11px] ${due.overdue && !task.completed ? "font-semibold text-accent" : "text-ink-3"}`}>
            · 截止 {task.completed ? "已完成" : due.label}
          </span>
        </div>
        <p className={`mt-1.5 text-sm font-semibold leading-snug ${task.completed ? "text-ink-3 line-through decoration-line-strong" : "text-ink"}`}>
          {task.title}
        </p>
        {!compact && task.notes ? <p className="mt-1 text-xs leading-relaxed text-ink-3">{task.notes}</p> : null}
        <div className="mt-2 flex items-center gap-2">
          <PomodoroDots done={task.completedPomodoros} total={task.estimatedPomodoros} />
          <span className="font-mono text-[11px] text-ink-3 tabular">{task.completedPomodoros}/{task.estimatedPomodoros}</span>
        </div>
      </div>

      {!task.completed ? (
        <div className="flex shrink-0 items-center gap-0.5 sm:opacity-70 sm:transition-opacity sm:group-hover:opacity-100">
          <button
            type="button"
            className="btn btn-ghost min-h-[36px] min-w-[36px] p-1.5 text-brand"
            onClick={() => startFocusForTask(task)}
            aria-label={`开始专注：${task.title}`}
            title="开始专注"
          >
            <Play size={16} weight="fill" />
          </button>
          <button
            type="button"
            className="btn btn-ghost min-h-[36px] min-w-[36px] p-1.5"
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
          className="btn btn-ghost min-h-[36px] min-w-[36px] p-1.5"
          onClick={() => setEditingTask(task)}
          aria-label={`编辑任务：${task.title}`}
        >
          <Timer size={15} />
        </button>
      )}
    </div>
  );
}

"use client";

import { Edit, Play, WarningFilled } from "@/components/icons";
import { PRIORITY_META, TASK_KIND_META, formatDueLabel, toDateKey, type Task } from "@study/core";
import { useStudy } from "./study-provider";
import { SubjectBadge, Tag } from "./ui";
import { DeleteButton } from "./ui-delete";

export function PomodoroDots({ done, total }: { done: number; total: number }) {
  const count = Math.max(1, Math.min(8, total));
  const completed = Math.min(done, count);
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`h-2 w-3.5 rounded-[var(--p-border-radius-050)] ${i < completed ? "bg-[var(--p-color-bg-fill-emphasis)]" : "bg-[var(--p-color-bg-fill-secondary)]"}`}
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
      className={`group flex items-start gap-3 transition-colors duration-100 hover:bg-surface-hover ${
        compact ? "-mx-2 px-2 py-3.5" : "px-4 py-4 sm:px-5"
      }`}
    >
      <input
        type="checkbox"
        className="checkbox mt-1"
        checked={task.completed}
        onChange={() => store.toggleTask(task.id)}
        aria-label={`${task.completed ? "标记为未完成" : "完成任务"}：${task.title}`}
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <SubjectBadge subject={task.subject} size="xs" />
          {task.priority === "high" && !task.completed ? (
            <Tag tone="warning">高优先级</Tag>
          ) : (
            <span className="text-xs text-ink-3">{PRIORITY_META[task.priority].label}</span>
          )}
          <span className="text-xs text-ink-3">{TASK_KIND_META[task.kind]}</span>
          {task.completed ? (
            <span className="text-xs text-ink-3">已完成</span>
          ) : due.overdue ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger">
              <WarningFilled size={13} aria-hidden="true" /> {due.label}
            </span>
          ) : (
            <span className="text-xs text-ink-2">截止：{due.label}</span>
          )}
        </div>

        <p className={`mt-1.5 break-words text-[15px] font-semibold leading-6 ${task.completed ? "text-ink-3 line-through decoration-line-strong" : "text-ink"}`}>
          {task.title}
        </p>
        {!compact && task.notes ? <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-ink-2">{task.notes}</p> : null}

        <div className="mt-2.5 flex flex-wrap items-center gap-2.5" aria-label={`已完成 ${task.completedPomodoros} / ${task.estimatedPomodoros} 个番茄`}>
          <PomodoroDots done={task.completedPomodoros} total={task.estimatedPomodoros} />
          <span className="text-xs text-ink-3 tabular">{task.completedPomodoros} / {task.estimatedPomodoros} 个番茄</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5" aria-label="任务操作">
        {!task.completed ? (
          <button
            type="button"
            className="btn btn-tertiary btn-icon text-brand-ink"
            onClick={() => startFocusForTask(task)}
            aria-label={`开始专注：${task.title}`}
            title="开始专注"
          >
            <Play size={16} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-tertiary btn-icon text-ink-2 hover:text-ink"
          onClick={() => setEditingTask(task)}
          aria-label={`编辑任务：${task.title}`}
          title="编辑任务"
        >
          <Edit size={16} aria-hidden="true" />
        </button>
        {!compact ? <DeleteButton onDelete={() => store.deleteTask(task.id)} label={`删除任务：${task.title}`} /> : null}
      </div>
    </div>
  );
}

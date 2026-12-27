"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Edit, Layers, Play, WarningFilled } from "@/components/icons";
import { PRIORITY_META, TASK_KIND_META, formatDueLabel, toDateKey, type Task } from "@study/core";
import { prefersReducedMotion, tapHaptic } from "@/lib/mobile-motion";
import { useStudy } from "./study-provider";
import { SubjectBadge, Tag } from "./ui";
import { DeleteButton } from "./ui-delete";

const SWIPE_THRESHOLD = 80;
const SWIPE_MAX = 96;

interface DragState {
  startX: number;
  startY: number;
  offset: number;
  locked: boolean;
  pointerId: number;
}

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
  const { now, setEditingTask, startFocusForTask, toggleTask, deleteTask, openDecompose } = useStudy();
  const todayKey = toDateKey(now);
  const due = formatDueLabel(task.dueDate, todayKey);
  const contentRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const settleTimer = useRef<number | undefined>(undefined);
  const [dragging, setDragging] = useState(false);
  const [settling, setSettling] = useState(false);
  const [sweep, setSweep] = useState(false);
  const wasCompleted = useRef(task.completed);

  useEffect(() => {
    const justCompleted = task.completed && !wasCompleted.current;
    wasCompleted.current = task.completed;
    if (!justCompleted) return;
    tapHaptic(12);
    setSweep(true);
    const id = window.setTimeout(() => setSweep(false), 280);
    return () => window.clearTimeout(id);
  }, [task.completed]);

  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  const paintSwipe = (offset: number) => {
    if (contentRef.current) {
      contentRef.current.style.transform = offset > 0 ? `translate3d(${-offset}px, 0, 0)` : "";
    }
    if (railRef.current) railRef.current.style.opacity = String(Math.min(1, offset / 48));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch" || prefersReducedMotion() || task.completed) return;
    if ((event.target as HTMLElement).closest("button, input, select, a, label")) return;
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      offset: 0,
      locked: false,
      pointerId: event.pointerId,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null;
        return;
      }
      if (dx >= -10) return;
      drag.locked = true;
      setDragging(true);
      setSettling(false);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture can fail if the pointer was already released.
      }
    }
    drag.offset = Math.min(SWIPE_MAX, -dx);
    paintSwipe(drag.offset);
  };

  const finishSwipe = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const triggered = !cancelled && drag.locked && drag.offset >= SWIPE_THRESHOLD;
    setDragging(false);
    setSettling(true);
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => setSettling(false), 220);
    if (triggered) {
      tapHaptic(12);
      startFocusForTask(task);
    } else {
      paintSwipe(0);
    }
  };

  return (
    <div
      className={`task-swipe-shell ${compact ? "-mx-2" : ""}`}
      data-sweep={sweep}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishSwipe}
      onPointerCancel={(event) => finishSwipe(event, true)}
    >
      <div ref={railRef} className="task-swipe-rail" aria-hidden="true">
        <Play size={16} /> 开始专注
      </div>
      <div
        ref={contentRef}
        data-dragging={dragging}
        data-settling={settling}
        className={`task-swipe-content group flex items-start gap-3 transition-colors duration-100 ${
          compact ? "px-2 py-2.5" : "px-4 py-3 sm:px-5"
        }`}
      >
        <input
          type="checkbox"
          className="checkbox mt-1"
          checked={task.completed}
          onChange={() => toggleTask(task)}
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

          <p className={`task-title-text mt-1 break-words text-sm font-semibold leading-5 ${task.completed ? "is-completed text-ink-3" : "text-ink"}`}>
            {task.title}
          </p>
          {!compact && task.notes ? <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-ink-2">{task.notes}</p> : null}

          <div className="mt-2 flex flex-wrap items-center gap-2" aria-label={`已完成 ${task.completedPomodoros} / ${task.estimatedPomodoros} 个番茄`}>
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
          {!task.completed ? (
            <button
              type="button"
              className="btn btn-tertiary btn-icon text-ink-2 hover:text-ink"
              onClick={() => openDecompose(task.title)}
              aria-label={`拆解任务步骤：${task.title}`}
              title="拆解成执行步骤"
            >
              <Layers size={16} aria-hidden="true" />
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
          {!compact ? <DeleteButton onDelete={() => deleteTask(task)} label={`删除任务：${task.title}`} /> : null}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { Add, ListChecked, Search, Close } from "@/components/icons";
import { SUBJECTS, addDaysKey, sortTasks, toDateKey, type Subject } from "@study/core";
import { useStudy } from "./study-provider";
import { useStableTaskOrder } from "@/lib/use-stable-task-order";
import { EmptyState, PageHeader } from "./ui";
import { TaskRow } from "./task-row";

type FilterKey = "all" | "today" | "week" | "overdue" | "done";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "today", label: "今天到期" },
  { key: "week", label: "本周" },
  { key: "overdue", label: "已逾期" },
  { key: "done", label: "已完成" },
];

function matchesTaskFilter(task: { completed: boolean; dueDate: string }, target: FilterKey, todayKey: string): boolean {
  const weekEnd = addDaysKey(todayKey, 6);
  switch (target) {
    case "today":
      // Overdue work has its own tab; including it here double-counts the same task.
      return !task.completed && task.dueDate === todayKey;
    case "week":
      return !task.completed && task.dueDate >= todayKey && task.dueDate <= weekEnd;
    case "overdue":
      return !task.completed && task.dueDate < todayKey;
    case "done":
      return task.completed;
    default:
      return true;
  }
}

export function TasksView() {
  const { state, now, setEditingTask } = useStudy();
  const [filter, setFilter] = useState<FilterKey>("all");
  const [subject, setSubject] = useState<Subject | "all">("all");
  const [query, setQuery] = useState("");
  const todayKey = toDateKey(now);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = state.tasks.filter((task) => {
      if (subject !== "all" && task.subject !== subject) return false;
      if (q && !`${task.title} ${task.notes} ${task.subject}`.toLowerCase().includes(q)) return false;
      return matchesTaskFilter(task, filter, todayKey);
    });
    return sortTasks(list, todayKey);
  }, [state.tasks, filter, subject, query, todayKey]);
  const orderedTasks = useStableTaskOrder(filtered, `${filter}|${subject}|${query.trim()}`);

  const unfinishedCount = state.tasks.filter((task) => !task.completed).length;
  const hasActiveFilters = filter !== "all" || subject !== "all" || query.trim() !== "";

  const clearFilters = () => {
    setFilter("all");
    setSubject("all");
    setQuery("");
  };

  return (
    <div className="view-enter space-y-4">
      <PageHeader
        title="学习任务"
        meta={`共 ${state.tasks.length} 项任务 · ${unfinishedCount} 项未完成`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditingTask(null)}>
            <Add size={16} aria-hidden="true" /> 新建任务 <kbd className="kbd kbd-on-brand ml-1 hidden sm:inline-flex" aria-hidden="true">N</kbd>
          </button>
        }
      />

      <div
        className="tab-list"
        role="tablist"
        aria-label="按时间或状态筛选任务"
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const currentIndex = FILTERS.findIndex((item) => item.key === filter);
          const nextIndex = event.key === "Home"
            ? 0
            : event.key === "End"
              ? FILTERS.length - 1
              : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + FILTERS.length) % FILTERS.length;
          const next = FILTERS[nextIndex];
          if (!next) return;
          setFilter(next.key);
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
        }}
      >
        {FILTERS.map((item) => {
          const count = state.tasks.filter((task) => matchesTaskFilter(task, item.key, todayKey)).length;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={filter === item.key}
              data-active={filter === item.key}
              className="tab-link"
              onClick={() => setFilter(item.key)}
            >
              <span>{item.label}</span>
              <span className="text-xs text-ink-3 tabular">{count}</span>
            </button>
          );
        })}
      </div>

      <section className="panel overflow-hidden" aria-label="任务列表">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-xs text-ink-2">
            显示 <strong className="font-semibold text-ink tabular">{filtered.length}</strong> 项 · 按优先级和截止日期排序
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:w-64 sm:flex-none">
              <label htmlFor="task-search" className="sr-only">搜索任务</label>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden="true" />
              <input
                id="task-search"
                className={`input pl-9 ${query ? "pr-10" : ""}`}
                placeholder="搜索任务名称或备注"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button
                  type="button"
                  className="absolute right-0.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-2 hover:bg-surface-hover hover:text-ink"
                  onClick={() => setQuery("")}
                  aria-label="清空搜索关键词"
                >
                  <Close size={16} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <label htmlFor="task-filter-subject" className="sr-only">按科目筛选</label>
            <select
              id="task-filter-subject"
              className="input select sm:w-32"
              value={subject}
              onChange={(e) => setSubject(e.target.value as Subject | "all")}
            >
              <option value="all">全部科目</option>
              {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            {hasActiveFilters ? (
              <button type="button" className="btn btn-ghost text-xs" onClick={clearFilters}>重置筛选</button>
            ) : null}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<ListChecked size={24} />}
            title={hasActiveFilters ? "没有符合筛选条件的任务" : "还没有学习任务"}
            description={hasActiveFilters ? "可以更换筛选条件或清空搜索关键词。" : "添加一项具体的作业、复习或背诵任务，开始今天的安排。"}
            action={
              <div className="flex flex-wrap gap-2">
                {hasActiveFilters ? <button type="button" className="btn btn-outline" onClick={clearFilters}>清除筛选条件</button> : null}
                <button type="button" className="btn btn-primary" onClick={() => setEditingTask(null)}><Add size={16} /> 新建任务</button>
              </div>
            }
          />
        ) : (
          <>
            <div className="divide-y divide-line">
              {orderedTasks.map((task) => <TaskRow key={task.id} task={task} />)}
            </div>
            <p className="border-t border-line bg-[var(--p-color-bg-surface-secondary)] px-4 py-2 text-xs text-ink-3">
              勾选后位置保持不变，切换筛选时重新排序 · 可按 Ctrl/⌘ Z 撤销
            </p>
          </>
        )}
      </section>
    </div>
  );
}

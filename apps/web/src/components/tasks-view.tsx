"use client";

import { useMemo, useState } from "react";
import { ClipboardText, MagnifyingGlass, Plus } from "@phosphor-icons/react";
import { SUBJECTS, addDaysKey, sortTasks, toDateKey, type Subject } from "@study/core";
import { useStudy } from "./study-provider";
import { TaskRow } from "./task-row";

type FilterKey = "all" | "today" | "week" | "overdue" | "done";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "today", label: "今天" },
  { key: "week", label: "本周" },
  { key: "overdue", label: "逾期" },
  { key: "done", label: "已完成" },
];

export function TasksView() {
  const { state, setEditingTask } = useStudy();
  const [filter, setFilter] = useState<FilterKey>("all");
  const [subject, setSubject] = useState<Subject | "all">("all");
  const [query, setQuery] = useState("");
  const todayKey = toDateKey(new Date());

  const filtered = useMemo(() => {
    const weekEnd = addDaysKey(todayKey, 6);
    const q = query.trim().toLowerCase();
    const list = state.tasks.filter((task) => {
      if (subject !== "all" && task.subject !== subject) return false;
      if (q && !`${task.title} ${task.notes} ${task.subject}`.toLowerCase().includes(q)) return false;
      switch (filter) {
        case "today":
          return !task.completed && task.dueDate <= todayKey;
        case "week":
          return !task.completed && task.dueDate >= todayKey && task.dueDate <= weekEnd;
        case "overdue":
          return !task.completed && task.dueDate < todayKey;
        case "done":
          return task.completed;
        default:
          return true;
      }
    });
    return sortTasks(list, todayKey);
  }, [state.tasks, filter, subject, query, todayKey]);

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col justify-between gap-4 border-b border-line-strong pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="kicker text-brand">TASK LEDGER · 行动总账</p>
          <p className="mt-2 text-sm text-ink-2">把作业、试卷与背诵拆成可以在 1–3 个番茄内完成的小块。</p>
        </div>
        <button type="button" className="btn btn-primary self-start sm:self-auto" onClick={() => setEditingTask(null)}>
          <Plus size={16} weight="bold" /> 新建任务 <kbd className="ml-1 rounded-md border border-current/35 px-1.5 font-mono text-[10px] opacity-85">N</kbd>
        </button>
      </div>

      <div className="panel flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="任务状态筛选">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={filter === item.key}
              data-active={filter === item.key}
              className="tab-link"
              onClick={() => setFilter(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative">
            <MagnifyingGlass size={16} className="pointer-events-none absolute left-3 top-3.5 text-ink-3" />
            <input
              className="input pl-9 sm:w-56"
              placeholder="搜索任务或备注…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="搜索任务"
            />
          </div>
          <label htmlFor="task-filter-subject" className="sr-only">按科目筛选</label>
          <select id="task-filter-subject" className="input select sm:w-32" value={subject} onChange={(e) => setSubject(e.target.value as Subject | "all")}>
            <option value="all">全部科目</option>
            {SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
      </div>

      <section className="panel overflow-hidden" aria-label="任务列表">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 font-mono text-[11px] text-ink-3">
          <span>INDEX · 共 {filtered.length} 项 · 按优先级与截止日期排序</span>
          <span>{filtered.filter((t) => t.completed).length} 项已完成</span>
        </div>
        {filtered.length === 0 ? (
          <div className="py-16 text-center">
            <ClipboardText size={36} className="mx-auto text-ink-3" weight="light" />
            <h3 className="mt-3 font-display text-2xl font-semibold text-ink">这个筛选条件下没有任务</h3>
            <p className="mt-1 text-sm text-ink-3">换一个筛选条件，或者添加一项 25 分钟内能推进的小任务。</p>
            <button type="button" className="btn btn-primary mt-5" onClick={() => setEditingTask(null)}><Plus size={16} /> 新建任务</button>
          </div>
        ) : (
          <div className="hairline-divide">
            {filtered.map((task) => <TaskRow key={task.id} task={task} />)}
          </div>
        )}
      </section>
    </div>
  );
}

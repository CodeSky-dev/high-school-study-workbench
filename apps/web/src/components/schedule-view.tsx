"use client";

import { useState, type FormEvent } from "react";
import { Add, Edit, Renew } from "@carbon/icons-react";
import { PERIODS, SUBJECTS, SUBJECT_META, createSeedCourses, type CourseSlot, type Subject } from "@study/core";
import { useStudy } from "./study-provider";
import { Modal, PageHeader } from "./ui";

const DAYS = [
  { value: 1, label: "周一" },
  { value: 2, label: "周二" },
  { value: 3, label: "周三" },
  { value: 4, label: "周四" },
  { value: 5, label: "周五" },
  { value: 6, label: "周六" },
  { value: 7, label: "周日" },
];

const GROUP_LABELS: Record<string, string> = { morning: "上午", afternoon: "下午", evening: "晚自习" };

export function ScheduleView() {
  const { state, store } = useStudy();
  const [editingCell, setEditingCell] = useState<{ dayOfWeek: number; periodId: string; current: string } | null>(null);
  const todayJs = new Date().getDay();
  const todayDow = todayJs === 0 ? 7 : todayJs;

  const findCourse = (day: number, periodId: string): CourseSlot | undefined =>
    state.courses.find((c) => c.dayOfWeek === day && c.periodId === periodId);

  return (
    <div className="view-enter space-y-5">
      <PageHeader
        title="课程表"
        meta="周一至周日 · 正课与晚自习 · 点击任意时段编辑或清空"
        actions={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                store.commitCourses(createSeedCourses());
                window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "已恢复示例课程表" } }));
              }}
            >
              <Renew size={16} aria-hidden="true" /> 恢复示例课表
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setEditingCell({ dayOfWeek: todayDow, periodId: "e1", current: findCourse(todayDow, "e1")?.title ?? "" })}
            >
              <Edit size={16} aria-hidden="true" /> 编辑今日晚自习
            </button>
          </>
        }
      />

      <p className="text-xs text-ink-3 lg:hidden">左右滑动表格可查看完整一周课程。</p>

      <section className="panel overflow-hidden" aria-label="每周课程表">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="课程表表格，可横向滚动">
          <table className="w-full min-w-[980px] table-fixed border-collapse text-left">
            <thead>
              <tr>
                <th scope="col" className="w-36 border-b border-r border-line bg-[var(--surface-muted)] px-4 py-3 text-xs font-semibold text-ink-2">
                  节次与时间
                </th>
                {DAYS.map((day) => {
                  const isToday = day.value === todayDow;
                  return (
                    <th
                      key={day.value}
                      scope="col"
                      className={`border-b border-r border-line px-3 py-3 text-center text-sm font-semibold last:border-r-0 ${isToday ? "bg-[var(--brand-soft)] text-brand-ink shadow-[inset_0_-2px_0_var(--brand)]" : "bg-[var(--surface-muted)] text-ink"}`}
                    >
                      <span>{day.label}</span>
                      {isToday ? <span className="ml-1.5 text-xs font-normal">（今天）</span> : null}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {PERIODS.map((period, idx) => {
                const prevGroup = idx > 0 ? PERIODS[idx - 1]?.group : null;
                const groupStart = prevGroup !== period.group;
                const divider = groupStart && idx > 0 ? "border-t-2 border-t-[var(--line-strong)]" : "";
                return (
                  <tr key={period.id}>
                    <th scope="row" className={`border-b border-r border-line bg-[var(--surface)] px-4 py-2.5 align-middle ${divider}`}>
                      <span className="block text-xs font-semibold text-ink">
                        {period.label}
                        <span className="ml-1.5 font-normal text-ink-3">{GROUP_LABELS[period.group]}</span>
                      </span>
                      <span className="mt-0.5 block font-mono text-xs font-normal text-ink-2 tabular">{period.time}</span>
                    </th>
                    {DAYS.map((day) => {
                      const course = findCourse(day.value, period.id);
                      const meta = course && (SUBJECTS as readonly string[]).includes(course.title)
                        ? SUBJECT_META[course.title as Subject]
                        : undefined;
                      const isToday = day.value === todayDow;
                      return (
                        <td
                          key={day.value}
                          className={`border-b border-r border-line p-1 align-middle last:border-r-0 ${divider}`}
                          style={isToday ? { backgroundColor: "color-mix(in srgb, var(--brand) 4%, var(--surface-elevated))" } : undefined}
                        >
                          <button
                            type="button"
                            className={`group flex min-h-[50px] w-full items-center justify-center rounded-none border border-transparent px-2 py-1.5 text-left transition-colors hover:border-[var(--brand)] hover:bg-surface-hover focus-visible:border-[var(--brand)] ${course ? "justify-start" : ""}`}
                            style={
                              course
                                ? {
                                    backgroundColor: meta
                                      ? `color-mix(in srgb, ${meta.color} 10%, var(--surface-elevated))`
                                      : "var(--surface-muted)",
                                    borderLeftWidth: "3px",
                                    borderLeftColor: meta?.color ?? "var(--ink-muted)",
                                  }
                                : undefined
                            }
                            onClick={() => setEditingCell({ dayOfWeek: day.value, periodId: period.id, current: course?.title ?? "" })}
                            aria-label={`${day.label}${period.label}：${course?.title ?? "空闲"}，点击编辑`}
                          >
                            {course ? (
                              <span className="truncate text-xs font-semibold text-ink">{course.title}</span>
                            ) : (
                              <Add size={14} className="text-ink-3 opacity-45 group-hover:opacity-100" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <CourseCellModal cell={editingCell} onClose={() => setEditingCell(null)} />
    </div>
  );
}

function CourseCellModal({
  cell,
  onClose,
}: {
  cell: { dayOfWeek: number; periodId: string; current: string } | null;
  onClose: () => void;
}) {
  const period = cell ? PERIODS.find((p) => p.id === cell.periodId) : undefined;
  return (
    <Modal
      open={cell !== null}
      onClose={onClose}
      title={cell ? `${DAYS.find((d) => d.value === cell.dayOfWeek)?.label ?? ""} · ${period?.label ?? "编辑课程"}` : "编辑课程"}
      subtitle={period ? `上课时段 ${period.time}` : undefined}
    >
      {cell ? <CourseCellForm key={`${cell.dayOfWeek}-${cell.periodId}`} dayOfWeek={cell.dayOfWeek} periodId={cell.periodId} initial={cell.current} onClose={onClose} /> : null}
    </Modal>
  );
}

function CourseCellForm({ dayOfWeek, periodId, initial, onClose }: { dayOfWeek: number; periodId: string; initial: string; onClose: () => void }) {
  const { store } = useStudy();
  const [title, setTitle] = useState(initial);

  const save = (event: FormEvent) => {
    event.preventDefault();
    store.upsertCourse(dayOfWeek, periodId, title);
    window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: title.trim() ? "课程已保存" : "该时段已清空" } }));
    onClose();
  };

  return (
    <form onSubmit={save}>
      <label htmlFor="course-cell-title" className="label">课程或安排名称</label>
      <input
        id="course-cell-title"
        className="input"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={20}
        placeholder="例如：数学、晚自习、英语周测"
      />
      <p className="field-hint">留空并保存即可清空此节。</p>

      <p className="label mt-4">常用科目</p>
      <div className="flex flex-wrap gap-2">
        {SUBJECTS.map((s) => (
          <button key={s} type="button" className={`btn btn-outline px-3 text-xs ${title === s ? "!bg-[var(--brand-soft)] font-semibold" : ""}`} onClick={() => setTitle(s)}>
            {s}
          </button>
        ))}
        <button type="button" className="btn btn-outline px-3 text-xs" onClick={() => setTitle("自习")}>自习</button>
        <button type="button" className="btn btn-outline px-3 text-xs" onClick={() => setTitle("周测")}>周测</button>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            store.upsertCourse(dayOfWeek, periodId, "");
            window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "该时段已清空" } }));
            onClose();
          }}
        >
          清空此节
        </button>
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>取消</button>
          <button type="submit" className="btn btn-primary">保存课程</button>
        </div>
      </div>
    </form>
  );
}

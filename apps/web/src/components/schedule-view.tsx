"use client";

import { useState, type FormEvent } from "react";
import { CalendarBlank, PencilSimple } from "@phosphor-icons/react";
import { PERIODS, SUBJECTS, SUBJECT_META, createSeedCourses, type CourseSlot } from "@study/core";
import { useStudy } from "./study-provider";
import { Modal } from "./ui";

const DAYS = [
  { value: 1, label: "周一", en: "MON" },
  { value: 2, label: "周二", en: "TUE" },
  { value: 3, label: "周三", en: "WED" },
  { value: 4, label: "周四", en: "THU" },
  { value: 5, label: "周五", en: "FRI" },
  { value: 6, label: "周六", en: "SAT" },
  { value: 7, label: "周日", en: "SUN" },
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
    <div className="space-y-6 view-enter">
      <div className="flex flex-col justify-between gap-4 border-b border-line-strong pb-5 lg:flex-row lg:items-end">
        <div>
          <p className="kicker text-brand">EPHEMERIS · 每周星历</p>
          <p className="mt-2 flex items-center gap-2 text-sm text-ink-2">
            <CalendarBlank size={17} className="shrink-0 text-brand" />
            覆盖正课与晚自习，支持自习、周测等自定义名称。左右滑动可查看完整一周。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-outline text-xs" onClick={() => {
            store.commitCourses(createSeedCourses());
            window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: "已恢复示例课表" } }));
          }}>恢复示例课表</button>
          <button type="button" className="btn btn-primary text-xs" onClick={() => setEditingCell({ dayOfWeek: todayDow, periodId: "e1", current: findCourse(todayDow, "e1")?.title ?? "" })}>
            <PencilSimple size={14} /> 快速排一节
          </button>
        </div>
      </div>

      <section className="panel overflow-hidden bg-paper" aria-label="每周课程表">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line-strong bg-surface">
                <th scope="col" className="w-32 px-3 py-3.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-3">节次 / 时间</th>
                {DAYS.map((day) => {
                  const isToday = day.value === todayDow;
                  return (
                    <th key={day.value} scope="col" className={`px-2.5 py-3 text-center text-xs font-semibold ${isToday ? "bg-brand-soft text-brand" : "text-ink"}`}>
                      <span className="block font-mono text-[9px] font-normal tracking-[0.18em] opacity-75">{day.en}</span>
                      <span className="mt-0.5 inline-flex items-center justify-center gap-1.5 text-sm">
                        {day.label}
                        {isToday ? <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[10px] leading-none text-[var(--on-accent)]">今</span> : null}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {PERIODS.map((period, idx) => {
                const prevGroup = idx > 0 ? PERIODS[idx - 1]?.group : null;
                const groupStart = prevGroup !== period.group;
                const divider = groupStart ? "border-t-2 border-line-strong" : "";
                return (
                  <tr key={period.id} className="border-b border-line last:border-b-0">
                    <th scope="row" className={`bg-surface px-3 py-2 text-left align-middle ${divider}`}>
                      <span className="block text-xs font-semibold text-ink">{period.label}</span>
                      <span className="block font-mono text-[10px] text-ink-3 tabular">{period.time}</span>
                      {groupStart ? <span className="mt-1 inline-block rounded-full border border-line bg-cream px-2 py-0.5 font-mono text-[10px] leading-tight text-ink-2">{GROUP_LABELS[period.group]}</span> : null}
                    </th>
                    {DAYS.map((day) => {
                      const course = findCourse(day.value, period.id);
                      const meta = course && course.title in SUBJECT_META ? SUBJECT_META[course.title as keyof typeof SUBJECT_META] : null;
                      const isToday = day.value === todayDow;
                      return (
                        <td key={day.value} className={`p-1.5 align-middle ${isToday ? "bg-brand-soft/35" : ""} ${divider}`}>
                          <button
                            type="button"
                            className="group relative flex min-h-[58px] w-full flex-col justify-center overflow-hidden rounded-xl border border-transparent px-2.5 py-1.5 text-left transition hover:border-brand/45 hover:bg-surface-muted focus-visible:border-brand"
                            style={
                              course
                                ? {
                                    backgroundColor: meta
                                      ? `color-mix(in srgb, ${meta.color} 10%, var(--surface-elevated))`
                                      : "color-mix(in srgb, var(--ink-muted) 9%, var(--surface-elevated))",
                                  }
                                : undefined
                            }
                            onClick={() => setEditingCell({ dayOfWeek: day.value, periodId: period.id, current: course?.title ?? "" })}
                            aria-label={`${day.label}${period.label}：${course?.title ?? "空闲"}，点击编辑`}
                          >
                            {course ? (
                              <>
                                <span className="absolute bottom-0 left-0 top-0 w-[3px]" style={{ backgroundColor: meta?.color ?? "var(--ink-muted)" }} />
                                <span className="truncate pl-1 text-xs font-semibold text-ink">{course.title}</span>
                                <span className="mt-0.5 pl-1 font-mono text-[9px] uppercase tracking-wider text-ink-3">{meta ? "正课 / 科目" : "自定义安排"}</span>
                              </>
                            ) : (
                              <span className="w-full text-center font-mono text-sm text-ink-3 opacity-45 transition group-hover:text-brand group-hover:opacity-100">+</span>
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
  return (
    <Modal
      open={cell !== null}
      onClose={onClose}
      title={cell ? `${DAYS.find((d) => d.value === cell.dayOfWeek)?.label ?? ""} · ${PERIODS.find((p) => p.id === cell.periodId)?.label ?? ""}` : "编辑课程"}
      subtitle="输入科目或课程名称，留空保存即清空这一节。"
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
    window.dispatchEvent(new CustomEvent("daxue:toast", { detail: { message: title.trim() ? "课程已更新" : "该节已清空" } }));
    onClose();
  };

  return (
    <form onSubmit={save}>
      <label htmlFor="course-cell-title" className="label">课程名称</label>
      <input id="course-cell-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={20} placeholder="数学 / 晚自习 / 英语周测" />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {SUBJECTS.map((s) => (
          <button key={s} type="button" className="btn btn-outline min-h-[36px] px-2.5 text-xs" onClick={() => setTitle(s)}>{s}</button>
        ))}
        <button type="button" className="btn btn-outline min-h-[36px] px-2.5 text-xs" onClick={() => setTitle("自习")}>自习</button>
      </div>
      <div className="mt-6 flex items-center justify-between">
        <button type="button" className="btn btn-danger text-xs" onClick={() => {
          store.upsertCourse(dayOfWeek, periodId, "");
          onClose();
        }}>清空此节</button>
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>取消</button>
          <button type="submit" className="btn btn-primary">保存</button>
        </div>
      </div>
    </form>
  );
}

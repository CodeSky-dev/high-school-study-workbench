"use client";

import { useMemo, useState } from "react";
import { Add, Book, ChevronRight, Close, Edit, Notebook, Search } from "@/components/icons";
import {
  MASTERY_META,
  REASON_META,
  SUBJECTS,
  formatDueLabel,
  formatShortDate,
  getDueMistakes,
  toDateKey,
  type Subject,
} from "@study/core";
import { useStudy } from "./study-provider";
import { EmptyState, Modal, PageHeader, SubjectBadge, Tag } from "./ui";
import { DeleteButton } from "./ui-delete";

export function MistakesView() {
  const { state, now, setEditingMistake, setReviewingMistake, deleteMistake, mistakeSourcePreset } = useStudy();
  const [subject, setSubject] = useState<Subject | "all">("all");
  const [mastery, setMastery] = useState<number | "all">("all");
  const [onlyDue, setOnlyDue] = useState(false);
  const [query, setQuery] = useState("");
  const [detailItem, setDetailItem] = useState<string | null>(null);
  const [consumedPresetNonce, setConsumedPresetNonce] = useState(0);
  if (mistakeSourcePreset && mistakeSourcePreset.nonce !== consumedPresetNonce) {
    setConsumedPresetNonce(mistakeSourcePreset.nonce);
    setQuery(mistakeSourcePreset.query);
    setSubject(mistakeSourcePreset.subject ?? "all");
    setMastery("all");
    setOnlyDue(false);
  }
  const todayKey = toDateKey(now);
  const dueList = getDueMistakes(state.mistakes, todayKey);

  const stageCounts = [0, 1, 2, 3].map((level) => state.mistakes.filter((m) => m.mastery === level).length);
  const total = state.mistakes.length || 1;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.mistakes
      .filter((item) => {
        if (subject !== "all" && item.subject !== subject) return false;
        if (mastery !== "all" && item.mastery !== mastery) return false;
        if (onlyDue && !(item.nextReviewDate <= todayKey && item.mastery < 3)) return false;
        if (q && !`${item.title} ${item.source} ${item.tags.join(" ")} ${item.question}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.mastery !== b.mastery) return a.mastery - b.mastery;
        return a.nextReviewDate.localeCompare(b.nextReviewDate) || a.id.localeCompare(b.id);
      });
  }, [state.mistakes, subject, mastery, onlyDue, query, todayKey]);

  const detail = state.mistakes.find((m) => m.id === detailItem) ?? null;
  const hasFilters = subject !== "all" || mastery !== "all" || onlyDue || query.trim() !== "";

  const clearFilters = () => {
    setSubject("all");
    setMastery("all");
    setOnlyDue(false);
    setQuery("");
  };

  return (
    <div className="view-enter space-y-4">
      <PageHeader
        title="错题本"
        meta={`共收录 ${state.mistakes.length} 道错题 · 今天到期 ${dueList.length} 道`}
        actions={
          <>
            <button
              type="button"
              className="btn btn-outline"
              disabled={dueList.length === 0}
              onClick={() => dueList[0] && setReviewingMistake(dueList[0], "due")}
            >
              <Notebook size={16} aria-hidden="true" /> 开始复习{dueList.length > 0 ? `（${dueList.length}）` : ""}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setEditingMistake(null)}>
              <Add size={16} aria-hidden="true" /> 录入错题
            </button>
          </>
        }
      />

      <section className="section-block" aria-labelledby="mastery-dist-title">
        <div className="section-head">
          <h2 id="mastery-dist-title" className="section-title">掌握度分布</h2>
          <span className="text-xs text-ink-2">点击阶段可筛选下方列表</span>
        </div>

        <div
          className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--p-color-bg-surface-tertiary)]"
          role="img"
          aria-label={`掌握度分布：未掌握 ${stageCounts[0]} 道，待巩固 ${stageCounts[1]} 道，基本掌握 ${stageCounts[2]} 道，已掌握 ${stageCounts[3]} 道`}
        >
          {stageCounts.map((count, i) =>
            count > 0 ? (
              <div key={i} style={{ width: `${(count / total) * 100}%` }} className={`mastery-${i} !rounded-none`} />
            ) : null,
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MASTERY_META.map((label, level) => {
            const active = mastery === level;
            const pct = state.mistakes.length === 0 ? 0 : Math.round((stageCounts[level]! / state.mistakes.length) * 100);
            return (
              <button
                key={label}
                type="button"
                className={`choice-card flex-col !gap-1 p-3.5 sm:p-4`}
                data-active={active}
                onClick={() => setMastery(active ? "all" : level)}
                aria-pressed={active}
              >
                <span className={`flex items-center gap-2 text-xs font-medium ${active ? "text-brand-ink" : "text-ink-2"}`}>
                  <span className={`mastery-${level} h-2.5 w-2.5 shrink-0 rounded-full`} aria-hidden="true" />
                  {label}
                </span>
                <span className="mt-2 flex items-baseline gap-2">
                  <span className="data-num text-3xl text-ink">{stageCounts[level]}</span>
                  <span className="text-xs text-ink-3 tabular">{pct}%</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div>
        <div className="tab-list" role="group" aria-label="按科目筛选错题">
          <button type="button" data-active={subject === "all"} className="tab-link" onClick={() => setSubject("all")}>全部科目</button>
          {SUBJECTS.map((item) => (
            <button
              key={item}
              type="button"
              data-active={subject === item}
              className="tab-link"
              onClick={() => setSubject(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="panel p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex min-h-[44px] w-fit cursor-pointer items-center gap-3 text-sm text-ink">
              <input type="checkbox" className="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} />
              只看今天到期
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <label htmlFor="mistake-search" className="sr-only">搜索错题</label>
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden="true" />
                <input
                  id="mistake-search"
                  className={`input pl-9 ${query ? "pr-10" : ""}`}
                  placeholder="搜索考点、来源或标签"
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
              {hasFilters ? (
                <button type="button" className="btn btn-ghost text-xs" onClick={clearFilters}>重置筛选</button>
              ) : null}
            </div>
          </div>
          <p className="mt-3 text-xs text-ink-3">当前显示 {filtered.length} 道错题</p>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={<Book size={24} />}
            title={hasFilters ? "没有符合条件的错题" : "错题本还是空的"}
            description={hasFilters ? "调整或清除筛选条件后再查看。" : "录入做错的题目与错因，系统会按掌握程度安排复习日期。"}
            action={
              <div className="flex flex-wrap gap-2">
                {hasFilters ? <button type="button" className="btn btn-outline" onClick={clearFilters}>清除筛选条件</button> : null}
                <button type="button" className="btn btn-primary" onClick={() => setEditingMistake(null)}><Add size={16} /> 录入错题</button>
              </div>
            }
          />
        </div>
      ) : (
        <section className="panel overflow-hidden" aria-label="错题列表">
          <div className="hidden border-b border-line bg-[var(--surface-muted)] px-4 py-2.5 text-xs font-semibold text-ink-2 xl:grid xl:grid-cols-[minmax(0,1fr)_150px_120px_248px] xl:gap-3">
            <span>题目与来源</span>
            <span>科目与错因</span>
            <span>复习安排</span>
            <span>操作</span>
          </div>
          <div className="divide-y divide-line">
            {filtered.map((item) => {
              const due = formatDueLabel(item.nextReviewDate, todayKey);
              return (
                <article
                  key={item.id}
                  className="grid min-w-0 grid-cols-1 items-start gap-3 px-4 py-3 transition-colors hover:bg-surface-hover md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_150px_120px_248px] xl:items-center xl:gap-3 xl:px-4"
                >
                  <div className="min-w-0 md:col-span-2 xl:col-span-1">
                    <button
                      type="button"
                      className="text-left text-sm font-semibold leading-5 text-ink underline decoration-transparent underline-offset-4 hover:text-brand-ink hover:decoration-current"
                      onClick={() => setDetailItem(item.id)}
                    >
                      {item.title}
                    </button>
                    {item.source ? <p className="mt-1 text-xs text-ink-3">来源：{item.source}</p> : null}
                    {item.tags.length > 0 ? (
                      <p className="mt-1 text-xs text-ink-3">标签：{item.tags.join(" / ")}</p>
                    ) : null}
                  </div>

                  <div>
                    <SubjectBadge subject={item.subject} size="xs" />
                    <p className="mt-1 text-xs text-ink-2">{REASON_META[item.reason]}</p>
                  </div>

                  <div>
                    {item.mastery === 3 ? (
                      <Tag tone="success">已掌握</Tag>
                    ) : (
                      <p className={`text-sm font-medium ${due.overdue ? "text-danger" : "text-ink"}`}>
                        {due.overdue ? due.label : due.label === "今天" ? "今天复习" : `${due.label} 复习`}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-ink-3 tabular">{formatShortDate(item.nextReviewDate)} · 第 {item.reviewCount} 次</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 md:col-span-2 xl:col-span-1 xl:flex-nowrap">
                    {item.mastery < 3 ? (
                      <button type="button" className="btn btn-outline px-3 text-xs" onClick={() => setReviewingMistake(item, "single")}>
                        复习
                      </button>
                    ) : null}
                    <button type="button" className="btn btn-ghost px-2.5 text-xs" onClick={() => setDetailItem(item.id)}>
                      详情 <ChevronRight size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon text-ink-2"
                      onClick={() => setEditingMistake(item)}
                      aria-label={`编辑错题：${item.title}`}
                      title="编辑错题"
                    >
                      <Edit size={16} aria-hidden="true" />
                    </button>
                    <DeleteButton onDelete={() => deleteMistake(item)} label={`删除错题：${item.title}`} />
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <Modal open={detail !== null} onClose={() => setDetailItem(null)} title={detail?.title ?? "错题详情"} subtitle={detail?.source || undefined} maxWidth="max-w-2xl">
        {detail ? (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <SubjectBadge subject={detail.subject} />
              <Tag tone="neutral">{REASON_META[detail.reason]}</Tag>
              <Tag tone="emphasis">{MASTERY_META[detail.mastery]}</Tag>
              <span className="ml-auto text-xs text-ink-2">下次复习：{formatShortDate(detail.nextReviewDate)}</span>
            </div>

            <section className="mt-4 rounded-xl border border-line bg-[var(--p-color-bg-surface-secondary)] p-4">
              <h3 className="text-sm font-semibold text-ink">题干与关键条件</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink-2">{detail.question || "未填写题干"}</p>
            </section>

            <section className="mt-4 rounded-xl border border-line bg-[var(--p-color-bg-surface-secondary)] p-4">
              <h3 className="text-sm font-semibold text-brand-ink">正确思路与注意事项</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">{detail.solution || "未填写解析思路"}</p>
            </section>

            {detail.tags.length > 0 ? (
              <p className="mt-4 text-xs text-ink-3">标签：{detail.tags.join(" / ")}</p>
            ) : null}

            <div className="modal-actions-split">
              <DeleteButton
                onDelete={() => {
                  deleteMistake(detail);
                  setDetailItem(null);
                }}
                label={`删除错题：${detail.title}`}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setDetailItem(null);
                    setEditingMistake(detail);
                  }}
                >
                  编辑错题
                </button>
                {detail.mastery < 3 ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setDetailItem(null);
                      setReviewingMistake(detail, "single");
                    }}
                  >
                    复习这道题
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

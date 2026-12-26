"use client";

import { useMemo, useState } from "react";
import { BookOpen, CaretDown, CheckCircle, MagnifyingGlass, PencilSimple, Plus } from "@phosphor-icons/react";
import {
  MASTERY_META,
  REASON_META,
  SUBJECTS,
  formatDueLabel,
  getDueMistakes,
  toDateKey,
  type Subject,
} from "@study/core";
import { useStudy } from "./study-provider";
import { Modal, SubjectBadge } from "./ui";
import { DeleteButton } from "./ui-delete";

export function MistakesView() {
  const { state, store, setEditingMistake, setReviewingMistake } = useStudy();
  const [subject, setSubject] = useState<Subject | "all">("all");
  const [mastery, setMastery] = useState<number | "all">("all");
  const [onlyDue, setOnlyDue] = useState(false);
  const [query, setQuery] = useState("");
  const [detailItem, setDetailItem] = useState<string | null>(null);
  const todayKey = toDateKey(new Date());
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
        return a.nextReviewDate.localeCompare(b.nextReviewDate);
      });
  }, [state.mistakes, subject, mastery, onlyDue, query, todayKey]);

  const detail = state.mistakes.find((m) => m.id === detailItem) ?? null;

  return (
    <div className="space-y-7 view-enter">
      <div className="flex flex-col justify-between gap-4 border-b border-line-strong pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="kicker text-accent">ERRATA CATALOGUE · 勘误总目</p>
          <h2 className="mt-2 text-balance font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">把每一次失误，修订成定论。</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">错题不是收藏夹，而是需要按期见面的旧问题。建议用「重来 / 困难 / 掌握 / 熟练」诚实自评。</p>
        </div>
        <button type="button" className="btn btn-primary self-start sm:self-auto" onClick={() => setEditingMistake(null)}>
          <Plus size={16} weight="bold" /> 录入错题
        </button>
      </div>

      <section className="editorial-block" aria-label="错题掌握度分布">
        <div className="editorial-block-head">
          <div>
            <h3 className="font-display text-2xl font-semibold text-ink">掌握度进度</h3>
            <p className="mt-0.5 text-xs text-ink-3">共收录 {state.mistakes.length} 道错题 · 其中 {state.mistakes.filter((m) => m.mastery < 3).length} 道仍在复习循环中</p>
          </div>
          {dueList.length > 0 ? (
            <button type="button" className="btn btn-primary" onClick={() => dueList[0] && setReviewingMistake(dueList[0])}>
              <BookOpen size={16} /> 开始今日复习（{dueList.length}）
            </button>
          ) : (
            <span className="chip border border-brand/30 bg-brand-soft text-brand"><CheckCircle size={14} /> 今日复习已清零</span>
          )}
        </div>

        <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-cream" role="img" aria-label={`掌握度分布：未掌握 ${stageCounts[0]}，有点模糊 ${stageCounts[1]}，基本掌握 ${stageCounts[2]}，已攻克 ${stageCounts[3]}`}>
          {stageCounts.map((count, i) => (
            <div
              key={i}
              style={{ width: `${(count / total) * 100}%` }}
              className={["bg-accent", "bg-brand/85", "bg-brand/55", "bg-brand/30"][i]}
            />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4 sm:gap-x-6">
          {MASTERY_META.map((label, level) => (
            <button
              key={label}
              type="button"
              className={`rounded-2xl border px-3.5 py-3 text-left transition ${mastery === level ? "border-brand bg-brand-soft/65" : "border-line bg-paper hover:border-line-strong hover:bg-surface-muted/50"}`}
              onClick={() => setMastery(mastery === level ? "all" : level)}
              aria-pressed={mastery === level}
            >
              <span className="block text-xs text-ink-2">{label}</span>
              <span className="serif-num mt-1 block text-4xl leading-none text-ink tabular">{stageCounts[level]}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="panel flex flex-col gap-3 p-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-0.5">
          <button type="button" data-active={subject === "all"} className="tab-link !min-h-[38px] !px-2.5 !text-xs" onClick={() => setSubject("all")}>全部</button>
          {SUBJECTS.map((item) => (
            <button key={item} type="button" data-active={subject === item} className="tab-link !min-h-[38px] !px-2.5 !text-xs" onClick={() => setSubject(item)}>{item}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-paper px-4 text-xs font-medium text-ink">
            <input type="checkbox" className="checkbox !h-[18px] !w-[18px]" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} />
            只看今天到期
          </label>
          <div className="relative flex-1 sm:flex-none">
            <MagnifyingGlass size={15} className="pointer-events-none absolute left-3 top-3.5 text-ink-3" />
            <input className="input pl-8 sm:w-52" placeholder="搜索考点或标签…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="搜索错题" />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel py-16 text-center">
          <BookOpen size={34} className="mx-auto text-ink-3" weight="light" />
          <h3 className="mt-3 font-display text-2xl font-semibold text-ink">没有符合条件的错题</h3>
          <p className="mt-1 text-sm text-ink-3">调整筛选条件，或录入一道今天弄错/蒙对的题。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item, index) => {
            const due = formatDueLabel(item.nextReviewDate, todayKey);
            return (
              <article key={item.id} className="panel group flex flex-col p-5 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-[0.14em] text-ink-3">
                  <span>ERRATUM NO. {String(index + 1).padStart(3, "0")}</span>
                  <span className={due.overdue && item.mastery !== 3 ? "font-semibold text-accent" : "text-ink-3"}>
                    {item.mastery === 3 ? "✓ 已毕业" : `复习 · ${due.label}`}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <SubjectBadge subject={item.subject} />
                  <span className="chip border border-line bg-surface text-ink-2">{REASON_META[item.reason]}</span>
                </div>

                <h3 className="mt-3 font-display text-xl font-semibold leading-snug text-ink transition-colors group-hover:text-brand">{item.title}</h3>
                {item.source ? <p className="mt-1 font-mono text-[11px] text-ink-3">{item.source}</p> : null}
                <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-ink-2">{item.question || item.solution || "打开查看解析与思路备注。"}</p>

                {item.tags.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.tags.map((tag) => <span key={tag} className="rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-3">#{tag}</span>)}
                  </div>
                ) : null}

                <div className="mt-auto pt-4">
                  <div className="flex items-center justify-between border-t border-line pt-3 text-xs">
                    <span className="text-ink-3">{MASTERY_META[item.mastery]}</span>
                    <span className="flex items-center gap-1" aria-label={`掌握度 ${item.mastery}/3`}>
                      {[0, 1, 2].map((i) => (
                        <span key={i} className={`h-1.5 w-6 rounded-full ${i < item.mastery ? "bg-brand" : "bg-line"}`} />
                      ))}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
                    <div className="flex items-center gap-1">
                      {item.mastery < 3 ? (
                        <button type="button" className="btn btn-outline min-h-[38px] px-3 text-xs" onClick={() => setReviewingMistake(item)}>立即复习</button>
                      ) : null}
                      <button type="button" className="btn btn-ghost min-h-[38px] px-2.5 text-xs" onClick={() => setDetailItem(item.id)}>
                        详情 <CaretDown size={13} />
                      </button>
                    </div>
                    <div className="flex items-center">
                      <button type="button" className="btn btn-ghost min-h-[38px] min-w-[38px] p-1.5" onClick={() => setEditingMistake(item)} aria-label={`编辑错题：${item.title}`}>
                        <PencilSimple size={15} />
                      </button>
                      <DeleteButton onDelete={() => store.deleteMistake(item.id)} label={`删除错题：${item.title}`} />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={detail !== null} onClose={() => setDetailItem(null)} title={detail?.title ?? "错题详情"} subtitle={detail?.source} maxWidth="max-w-2xl">
        {detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <SubjectBadge subject={detail.subject} />
              <span className="chip border border-line bg-surface text-ink-2">{REASON_META[detail.reason]}</span>
              <span className="chip bg-brand-soft text-brand">{MASTERY_META[detail.mastery]}</span>
            </div>
            <section className="rounded-2xl border border-line bg-surface p-4">
              <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-3">QUESTION · 题干 / 关键条件</h4>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">{detail.question || "未填写题干，可点击右上角编辑补充。"}</p>
            </section>
            <section className="rounded-2xl border border-brand/15 bg-brand-soft/60 p-4">
              <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-brand">ERRATUM · 正确思路与避坑提醒</h4>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">{detail.solution || "尚未填写解析思路。"}</p>
            </section>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <DeleteButton onDelete={() => {
                store.deleteMistake(detail.id);
                setDetailItem(null);
              }} label={`删除错题：${detail.title}`} />
              <div className="flex gap-2">
                <button type="button" className="btn btn-outline" onClick={() => {
                  setDetailItem(null);
                  setEditingMistake(detail);
                }}>编辑笔记</button>
                {detail.mastery < 3 ? (
                  <button type="button" className="btn btn-primary" onClick={() => {
                    setDetailItem(null);
                    setReviewingMistake(detail);
                  }}>复习这道题</button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

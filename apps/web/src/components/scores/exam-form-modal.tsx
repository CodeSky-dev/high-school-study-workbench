"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Add, Calculator, TrashCan } from "@/components/icons";
import {
  CORE_SUBJECTS,
  EXAM_SCOPE_META,
  EXAM_TYPE_META,
  REASON_META,
  REASON_ORDER,
  SUBJECTS,
  computeGradeAssignment,
  createId,
  defaultMaxScoreForSubject,
  examRecordSchema,
  formatShortDate,
  getAssignmentRule,
  nowIso,
  toDateKey,
  type ErrorReason,
  type ExamActionItem,
  type ExamRecord,
  type ExamRecordInput,
  type ExamScope,
  type ExamSubjectScore,
  type ExamType,
  type Subject,
} from "@study/core";
import { notifyToast } from "@/lib/timer-store";
import { useStudy } from "../study-provider";
import { Modal, SubjectBadge, Tag } from "../ui";
import { DeleteButton } from "../ui-delete";
import { formatPercent, round1 } from "./score-format";

interface SubjectRowDraft {
  subject: Subject;
  enabled: boolean;
  score: string;
  maxScore: string;
  rawScore: string;
  gradeRank: string;
  participants: string;
  reasons: ErrorReason[];
  note: string;
  showDetail: boolean;
}

interface ActionDraft {
  id: string;
  text: string;
  subject: Subject | "";
  done: boolean;
  taskId: string | null;
}

const DEFAULT_SIX: Subject[] = ["语文", "数学", "英语", "物理", "化学", "生物"];

function parseNum(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function isValidIntOrNull(raw: string, min: number, max: number): string | null {
  if (!raw.trim()) return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) return `${min}–${max} 之间的整数`;
  return null;
}

function ExamFormInner({
  initial,
  seed,
  onDone,
}: {
  initial: ExamRecord | null;
  seed: Partial<ExamRecordInput> | null;
  onDone: () => void;
}) {
  const { state, store, now, deleteExamRecord, setView, setViewingExamId } = useStudy();
  const profile = state.examProfile;
  const todayKey = toDateKey(now);

  const baseSubjects: Subject[] = useMemo(() => {
    const base: Subject[] = profile?.subjects.length === 6 ? profile.subjects : [...DEFAULT_SIX];
    const extra = (initial?.scores ?? seed?.scores ?? []).map((s) => s.subject);
    const merged = Array.from(new Set([...base, ...extra]));
    return merged;
  }, [profile, initial, seed]);

  const [name, setName] = useState(initial?.name ?? seed?.name ?? "");
  const [date, setDate] = useState(initial?.date ?? seed?.date ?? todayKey);
  const [type, setType] = useState<ExamType>(initial?.type ?? seed?.type ?? "monthly");
  const [scope, setScope] = useState<ExamScope>(initial?.scope ?? seed?.scope ?? "school");

  const [rows, setRows] = useState<SubjectRowDraft[]>(() => {
    const sourceScores = initial?.scores ?? seed?.scores ?? null;
    const bySubject = new Map<Subject, ExamSubjectScore>();
    for (const item of sourceScores ?? []) bySubject.set(item.subject, item);
    return baseSubjects.map((subject) => {
      const found = bySubject.get(subject);
      const defaultMax = defaultMaxScoreForSubject(subject, {
        province: profile?.province ?? "广东",
        mode: profile?.mode ?? "3+1+2",
      });
      const enabled = sourceScores ? Boolean(found) : true;
      return {
        subject,
        enabled,
        score: found ? String(found.score) : "",
        maxScore: String(found?.maxScore ?? defaultMax),
        rawScore: found?.rawScore != null ? String(found.rawScore) : "",
        gradeRank: found?.gradeRank != null ? String(found.gradeRank) : "",
        participants: found?.participants != null ? String(found.participants) : "",
        reasons: found ? [...found.reasons] : [],
        note: found?.note ?? "",
        showDetail: Boolean(found && (found.reasons.length > 0 || found.note)),
      };
    });
  });

  const [gradeRank, setGradeRank] = useState(initial?.gradeRank != null ? String(initial.gradeRank) : seed?.gradeRank != null ? String(seed.gradeRank) : "");
  const [gradeParticipants, setGradeParticipants] = useState(
    initial?.gradeParticipants != null ? String(initial.gradeParticipants) : seed?.gradeParticipants != null ? String(seed.gradeParticipants) : "",
  );
  const [classRank, setClassRank] = useState(initial?.classRank != null ? String(initial.classRank) : "");
  const [classParticipants, setClassParticipants] = useState(initial?.classParticipants != null ? String(initial.classParticipants) : "");
  const [cityRank, setCityRank] = useState(initial?.cityRank != null ? String(initial.cityRank) : "");
  const [reflection, setReflection] = useState(initial?.reflection ?? "");
  const [nextActions, setNextActions] = useState<ActionDraft[]>(() =>
    (initial?.nextActions ?? []).map((item) => ({
      id: item.id,
      text: item.text,
      subject: item.subject ?? "",
      done: item.done,
      taskId: item.taskId,
    })),
  );
  const [errors, setErrors] = useState<string[]>([]);

  const ruleId = profile?.assignmentRuleId ?? "national-312";
  const rule = getAssignmentRule(ruleId);
  const mode = profile?.mode ?? "3+1+2";
  const primaryElective = profile?.primaryElective ?? (mode === "3+1+2" ? "物理" : null);

  const isAssignedSubject = (subject: Subject): boolean => {
    if ((CORE_SUBJECTS as readonly Subject[]).includes(subject)) return false;
    if (mode === "3+1+2" && primaryElective && subject === primaryElective) return false;
    return true;
  };

  const updateRow = (subject: Subject, patch: Partial<SubjectRowDraft>) => {
    setRows((prev) => prev.map((row) => (row.subject === subject ? { ...row, ...patch } : row)));
  };

  const preview = useMemo(() => {
    const enabled = rows.filter((r) => r.enabled);
    let sumScore = 0;
    let sumMax = 0;
    let validCount = 0;
    for (const r of enabled) {
      const s = parseNum(r.score);
      const m = parseNum(r.maxScore);
      if (s !== null && m !== null && m > 0 && s <= m && s >= 0) {
        sumScore += s;
        sumMax += m;
        validCount += 1;
      }
    }
    return {
      count: enabled.length,
      validCount,
      sumScore: round1(sumScore),
      sumMax: round1(sumMax),
      rate: sumMax > 0 && validCount === enabled.length ? round1((sumScore / sumMax) * 100) : null,
    };
  }, [rows]);

  const estimateAssignedScore = (row: SubjectRowDraft) => {
    const raw = parseNum(row.rawScore);
    if (raw === null) {
      notifyToast("请先填写该科的卷面原始分，再估算赋分");
      return;
    }
    const rank = parseNum(row.gradeRank) ?? parseNum(gradeRank);
    const participants = parseNum(row.participants) ?? parseNum(gradeParticipants);
    const result = computeGradeAssignment(ruleId, {
      rawScore: raw,
      rank,
      participants,
    });
    updateRow(row.subject, { score: String(result.score) });
    const modeLabel =
      rule.kind === "fixed"
        ? "固定等级分"
        : !result.estimatedInterval
          ? "填写区间等比例换算"
          : result.percentileTop !== null
            ? "排名位次估算"
            : "等级中位估算";
    notifyToast(`${row.subject}已按「${rule.shortName}」${modeLabel}填入 ${result.score} 分（${result.bandLabel}）`);
  };

  const applyQuickName = (label: string, nextType: ExamType, nextScope?: ExamScope) => {
    setName(label);
    setType(nextType);
    if (nextScope) setScope(nextScope);
  };

  const insertReflectionOutline = () => {
    const ranked = rows
      .filter((r) => r.enabled && parseNum(r.score) !== null && parseNum(r.maxScore))
      .map((r) => ({ subject: r.subject, rate: (parseNum(r.score)! / Math.max(1, parseNum(r.maxScore)!)) * 100 }))
      .sort((a, b) => a.rate - b.rate);
    const weakest = ranked.slice(0, 2).map((item) => item.subject).join("、") || "待确认科目";
    const strongest = ranked.length > 0 ? ranked[ranked.length - 1]!.subject : "待确认科目";
    const reasonSummary = rows
      .flatMap((r) => r.reasons)
      .reduce<Record<string, number>>((acc, reason) => {
        acc[reason] = (acc[reason] ?? 0) + 1;
        return acc;
      }, {});
    const topReasons = Object.entries(reasonSummary)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([key, count]) => `${REASON_META[key as ErrorReason]} ${count} 科次`)
      .join("、");

    const outline = [
      "【整体与排名】对照预期与年级排名，本次发挥处于什么位置？",
      `【优势与短板】本场得分率较高科目：${strongest}；相对薄弱科目：${weakest}。具体失分题型与分值：`,
      `【失分归因】已标记错因：${topReasons || "待补充"}。是知识漏洞还是审题、计算、时间分配问题？`,
      "【下次怎么做】考后 72 小时内要完成的具体订正与限时训练安排：",
    ].join("\n");
    setReflection((prev) => {
      const next = prev.trim() ? `${prev.trim()}\n\n${outline}` : outline;
      return next.slice(0, 1500);
    });
  };

  const addActionItem = (text = "", subject: Subject | "" = "") => {
    if (nextActions.length >= 8) return;
    setNextActions((prev) => [
      ...prev,
      { id: createId("act"), text: text.slice(0, 120), subject, done: false, taskId: null },
    ]);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problems: string[] = [];
    const trimmedName = name.trim();
    if (!trimmedName) problems.push("请填写考试名称");
    if (!date) problems.push("请选择考试日期");

    const enabledRows = rows.filter((r) => r.enabled);
    if (enabledRows.length === 0) problems.push("请至少勾选 1 个本场参考科目");

    for (const row of enabledRows) {
      if (!row.score.trim()) {
        problems.push(`${row.subject}未填写计入成绩`);
        continue;
      }
      const s = Number(row.score);
      const m = Number(row.maxScore);
      if (!Number.isFinite(s) || s < 0) problems.push(`${row.subject}计入成绩无效`);
      if (!Number.isFinite(m) || m < 10) problems.push(`${row.subject}满分需不小于 10 分`);
      if (Number.isFinite(s) && Number.isFinite(m) && s > m) problems.push(`${row.subject}计入成绩（${s}）超过单科满分（${m}）`);
      if (row.rawScore.trim()) {
        const raw = Number(row.rawScore);
        if (!Number.isFinite(raw) || raw < 0 || raw > m) problems.push(`${row.subject}原始分需在 0 到满分（${m}）之间`);
      }
    }

    const gRank = parseNum(gradeRank);
    const gPart = parseNum(gradeParticipants);
    if (isValidIntOrNull(gradeRank, 1, 20_000_000)) problems.push("年级排名需为正整数");
    if (isValidIntOrNull(gradeParticipants, 1, 20_000_000)) problems.push("年级参考人数需为正整数");
    if (gRank !== null && gPart !== null && gRank > gPart) problems.push("年级排名不能大于年级参考人数");
    if (isValidIntOrNull(classRank, 1, 500)) problems.push("班级排名需在 1–500 之间");
    if (isValidIntOrNull(classParticipants, 1, 500)) problems.push("班级人数需在 1–500 之间");
    if (isValidIntOrNull(cityRank, 1, 20_000_000)) problems.push("市/联考排名需为正整数");

    const cleanActions: ExamActionItem[] = nextActions
      .map((item) => ({
        id: item.id || createId("act"),
        text: item.text.trim().slice(0, 120),
        done: item.done,
        subject: (item.subject || null) as Subject | null,
        taskId: item.taskId,
      }))
      .filter((item) => item.text.length > 0);
    if (cleanActions.length > 8) problems.push("改进行动最多保留 8 条");

    if (problems.length > 0) {
      setErrors(problems);
      return;
    }

    const scores: ExamSubjectScore[] = enabledRows.map((row) => ({
      subject: row.subject,
      score: Number(row.score),
      rawScore: parseNum(row.rawScore),
      maxScore: Number(row.maxScore),
      gradeRank: parseNum(row.gradeRank),
      participants: parseNum(row.participants),
      reasons: row.reasons,
      note: row.note.trim().slice(0, 200),
    }));

    const totalMax = scores.reduce((sum, s) => sum + s.maxScore, 0);
    const payload: ExamRecordInput = {
      name: trimmedName,
      date,
      type,
      scope,
      maxTotalScore: Math.max(10, round1(totalMax)),
      scores,
      gradeRank: gRank,
      gradeParticipants: gPart,
      classRank: parseNum(classRank),
      classParticipants: parseNum(classParticipants),
      cityRank: parseNum(cityRank),
      reflection: reflection.trim().slice(0, 1500),
      nextActions: cleanActions.slice(0, 8),
      isDemo: initial?.isDemo ?? false,
    };

    const parsed = examRecordSchema.safeParse({
      ...payload,
      id: initial?.id ?? createId("exam"),
      createdAt: initial?.createdAt ?? nowIso(),
      updatedAt: nowIso(),
    });
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((issue) => issue.message).slice(0, 6));
      return;
    }

    try {
      if (initial) {
        store.updateExamRecord(initial.id, payload);
        notifyToast(`已更新考试：${trimmedName}`, {
          actionLabel: "查看复盘",
          onAction: () => {
            setView("scores");
            setViewingExamId(initial.id);
          },
        });
      } else {
        const created = store.addExamRecord(payload);
        notifyToast("成绩已保存，笃学已生成最新分析", {
          actionLabel: "查看复盘",
          onAction: () => {
            setView("scores");
            setViewingExamId(created.id);
          },
        });
      }
      onDone();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "保存失败，请检查输入内容"]);
    }
  };

  const weakestSuggestions = useMemo(() => {
    return rows
      .filter((r) => r.enabled && parseNum(r.score) !== null && parseNum(r.maxScore))
      .map((r) => ({ subject: r.subject, rate: parseNum(r.score)! / Math.max(1, parseNum(r.maxScore)!) }))
      .sort((a, b) => a.rate - b.rate)
      .slice(0, 2);
  }, [rows]);

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {errors.length > 0 ? (
        <div className="inline-note inline-note-error" role="alert">
          <div>
            <p className="font-medium">请检查以下内容：</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
              {errors.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="exam-name" className="label">考试名称</label>
          <input
            id="exam-name"
            className="input"
            value={name}
            maxLength={60}
            placeholder="例如：高三下学期第二次月考"
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => {
              const month = Number(date.slice(5, 7));
              applyQuickName(month >= 1 && month <= 12 ? `${month}月月考` : "月考", "monthly");
            }}>月考</button>
            <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => applyQuickName("期中考试", "midterm")}>期中考试</button>
            <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => applyQuickName("期末考试", "final")}>期末考试</button>
            <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => applyQuickName("适应性模拟考试", "mock")}>模拟考</button>
            <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => applyQuickName("多校联考", "joint", "joint")}>联考</button>
          </div>
        </div>
        <div>
          <label htmlFor="exam-date" className="label">考试日期</label>
          <input id="exam-date" type="date" className="input tabular" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="exam-type" className="label">考试类型</label>
            <select id="exam-type" className="input select" value={type} onChange={(e) => setType(e.target.value as ExamType)}>
              {(Object.keys(EXAM_TYPE_META) as ExamType[]).map((key) => (
                <option key={key} value={key}>{EXAM_TYPE_META[key]}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exam-scope" className="label">考试范围</label>
            <select id="exam-scope" className="input select" value={scope} onChange={(e) => setScope(e.target.value as ExamScope)}>
              {(Object.keys(EXAM_SCOPE_META) as ExamScope[]).map((key) => (
                <option key={key} value={key}>{EXAM_SCOPE_META[key]}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Subject scores */}
      <div className="border-t border-line pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">六科成绩与单科排名</h3>
            <p className="mt-0.5 text-xs text-ink-2">
              再选赋分科目请在「计入成绩」填写赋分后得分；原始分选填用于赋分损益分析。缺考科目可取消勾选。
            </p>
          </div>
          <div className="rounded-lg border border-line bg-[var(--p-color-bg-surface-secondary)] px-3 py-1.5 text-xs text-ink-2 tabular" aria-live="polite">
            已填 {preview.validCount}/{preview.count} 科 · 合计{" "}
            <strong className="text-sm text-ink">{preview.sumScore}</strong> / {preview.sumMax} 分
            {preview.rate !== null ? `（${preview.rate}%）` : ""}
          </div>
        </div>

        <ul className="space-y-3">
          {rows.map((row) => {
            const rate = (() => {
              const s = parseNum(row.score);
              const m = parseNum(row.maxScore);
              return s !== null && m !== null && m > 0 && s <= m ? round1((s / m) * 100) : null;
            })();
            return (
              <li key={row.subject} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={row.enabled}
                      onChange={(e) => updateRow(row.subject, { enabled: e.target.checked })}
                    />
                    <SubjectBadge subject={row.subject} />
                    {row.enabled ? (
                      rate !== null ? (
                        <span className="text-xs text-ink-2 tabular">得分率 {formatPercent(rate)}</span>
                      ) : (
                        <span className="text-xs text-ink-3">待填成绩</span>
                      )
                    ) : (
                      <span className="text-xs text-ink-3">本场未考</span>
                    )}
                  </label>
                  <div className="flex items-center gap-1.5">
                    {isAssignedSubject(row.subject) && row.rawScore.trim() ? (
                      <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => estimateAssignedScore(row)} title={`按${rule.shortName}估算赋分并填入计入成绩`}>
                        <Calculator size={13} aria-hidden="true" /> 估算赋分
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-xs"
                      aria-expanded={row.showDetail}
                      onClick={() => updateRow(row.subject, { showDetail: !row.showDetail })}
                    >
                      错因{row.reasons.length > 0 ? `(${row.reasons.length})` : ""}与备注
                    </button>
                  </div>
                </div>

                {row.enabled ? (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    <div>
                      <label htmlFor={`score-${row.subject}`} className="label text-xs">{isAssignedSubject(row.subject) ? "赋分/计分" : "成绩"}*</label>
                      <input
                        id={`score-${row.subject}`}
                        className="input tabular"
                        type="number"
                        min={0}
                        max={300}
                        step="any"
                        placeholder="必填"
                        value={row.score}
                        onChange={(e) => updateRow(row.subject, { score: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor={`max-${row.subject}`} className="label text-xs">满分</label>
                      <input
                        id={`max-${row.subject}`}
                        className="input tabular"
                        type="number"
                        min={10}
                        max={300}
                        step="any"
                        value={row.maxScore}
                        onChange={(e) => updateRow(row.subject, { maxScore: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor={`raw-${row.subject}`} className="label text-xs">原始分{isAssignedSubject(row.subject) ? "" : "（选填）"}</label>
                      <input
                        id={`raw-${row.subject}`}
                        className="input tabular"
                        type="number"
                        min={0}
                        max={300}
                        step="any"
                        placeholder="选填"
                        value={row.rawScore}
                        onChange={(e) => updateRow(row.subject, { rawScore: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor={`rank-${row.subject}`} className="label text-xs">年级排名</label>
                      <input
                        id={`rank-${row.subject}`}
                        className="input tabular"
                        type="number"
                        min={1}
                        step={1}
                        placeholder="选填"
                        value={row.gradeRank}
                        onChange={(e) => updateRow(row.subject, { gradeRank: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor={`part-${row.subject}`} className="label text-xs">单科人数</label>
                      <input
                        id={`part-${row.subject}`}
                        className="input tabular"
                        type="number"
                        min={1}
                        step={1}
                        placeholder={gradeParticipants || "年级人数"}
                        value={row.participants}
                        onChange={(e) => updateRow(row.subject, { participants: e.target.value })}
                      />
                    </div>
                  </div>
                ) : null}

                {row.enabled && (row.showDetail || row.reasons.length > 0 || row.note) ? (
                  <div className="mt-3 space-y-2 border-t border-line pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs text-ink-3">失分错因（最多 3 项）：</span>
                      {REASON_ORDER.map((reason) => {
                        const active = row.reasons.includes(reason);
                        return (
                          <button
                            key={reason}
                            type="button"
                            className={`btn btn-sm text-xs ${active ? "btn-outline" : "btn-tertiary"}`}
                            aria-pressed={active}
                            onClick={() => {
                              if (active) {
                                updateRow(row.subject, { reasons: row.reasons.filter((r) => r !== reason) });
                              } else if (row.reasons.length >= 3) {
                                notifyToast(`${row.subject}错因最多选 3 项`);
                              } else {
                                updateRow(row.subject, { reasons: [...row.reasons, reason] });
                              }
                            }}
                          >
                            {REASON_META[reason]}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      className="input text-xs"
                      aria-label={`${row.subject}备注`}
                      maxLength={200}
                      placeholder="备注：如导数第二问没做完、多选题犹豫改错（选填）"
                      value={row.note}
                      onChange={(e) => updateRow(row.subject, { note: e.target.value })}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Overall ranks */}
      <div className="border-t border-line pt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">整体排名</h3>
          <button
            type="button"
            className="btn btn-plain btn-sm text-xs"
            disabled={!gradeParticipants.trim()}
            onClick={() => {
              setRows((prev) =>
                prev.map((r) => (r.enabled && !r.participants.trim() ? { ...r, participants: gradeParticipants } : r)),
              );
              notifyToast("已为未填写单科人数的科目填入年级参考人数");
            }}
          >
            用年级人数补齐单科人数
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div>
            <label htmlFor="grade-rank" className="label text-xs">年级排名</label>
            <input id="grade-rank" className="input tabular" type="number" min={1} value={gradeRank} onChange={(e) => setGradeRank(e.target.value)} placeholder="如 156" />
          </div>
          <div>
            <label htmlFor="grade-participants" className="label text-xs">年级人数</label>
            <input id="grade-participants" className="input tabular" type="number" min={1} value={gradeParticipants} onChange={(e) => setGradeParticipants(e.target.value)} placeholder="如 980" />
          </div>
          <div>
            <label htmlFor="class-rank" className="label text-xs">班级排名</label>
            <input id="class-rank" className="input tabular" type="number" min={1} value={classRank} onChange={(e) => setClassRank(e.target.value)} placeholder="选填" />
          </div>
          <div>
            <label htmlFor="class-participants" className="label text-xs">班级人数</label>
            <input id="class-participants" className="input tabular" type="number" min={1} value={classParticipants} onChange={(e) => setClassParticipants(e.target.value)} placeholder="选填" />
          </div>
          <div>
            <label htmlFor="city-rank" className="label text-xs">市/联考排名</label>
            <input id="city-rank" className="input tabular" type="number" min={1} value={cityRank} onChange={(e) => setCityRank(e.target.value)} placeholder="选填" />
          </div>
        </div>
        {gradeRank && gradeParticipants && parseNum(gradeRank) && parseNum(gradeParticipants) ? (
          <p className="mt-2 text-xs text-ink-2">
            年级位置：前 {formatPercent(round1((parseNum(gradeRank)! / parseNum(gradeParticipants)!) * 100))}（排名越靠前百分比越小）
          </p>
        ) : null}
      </div>

      {/* Reflection & actions */}
      <div className="space-y-4 border-t border-line pt-4">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="exam-reflection" className="label mb-0">考后反思</label>
            <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={insertReflectionOutline}>
              {reflection.trim() ? "追加复盘提纲" : "填入复盘提纲"}
            </button>
          </div>
          <textarea
            id="exam-reflection"
            className="input min-h-[112px] py-2 leading-6"
            rows={4}
            maxLength={1500}
            placeholder="写清本次主要失分原因、做得好的地方与下阶段重点，比只记分数更能指导下一次考试。"
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
          />
          <p className="field-hint text-right tabular">{reflection.length} / 1500</p>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink">改进行动清单（{nextActions.length} / 8）</span>
            <button type="button" className="btn btn-outline btn-sm text-xs" disabled={nextActions.length >= 8} onClick={() => addActionItem()}>
              <Add size={14} aria-hidden="true" /> 添加行动项
            </button>
          </div>
          {nextActions.length === 0 ? (
            <p className="text-xs text-ink-3">还没有行动项。写下 1–3 条下周能做到的具体动作（如“重做错题”“限时训练”）。</p>
          ) : (
            <ul className="space-y-2">
              {nextActions.map((item, index) => (
                <li key={item.id} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={item.done}
                    aria-label={`行动 ${index + 1} 已完成`}
                    onChange={(e) =>
                      setNextActions((prev) => prev.map((a) => (a.id === item.id ? { ...a, done: e.target.checked } : a)))
                    }
                  />
                  <input
                    className="input min-w-0 flex-1 text-xs"
                    aria-label={`行动 ${index + 1} 内容`}
                    maxLength={120}
                    placeholder="例如：重做错题本中导数含参讨论题 6 道并总结分类标准"
                    value={item.text}
                    onChange={(e) =>
                      setNextActions((prev) => prev.map((a) => (a.id === item.id ? { ...a, text: e.target.value } : a)))
                    }
                  />
                  <select
                    className="input select w-full text-xs sm:w-28"
                    aria-label={`行动 ${index + 1} 科目`}
                    value={item.subject}
                    onChange={(e) =>
                      setNextActions((prev) =>
                        prev.map((a) => (a.id === item.id ? { ...a, subject: e.target.value as Subject | "" } : a)),
                      )
                    }
                  >
                    <option value="">不限科目</option>
                    {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon text-ink-3"
                    aria-label={`移除第 ${index + 1} 条行动`}
                    onClick={() => setNextActions((prev) => prev.filter((a) => a.id !== item.id))}
                  >
                    <TrashCan size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {weakestSuggestions.map((item) => (
              <button
                key={item.subject}
                type="button"
                className="btn btn-plain btn-sm text-xs"
                disabled={nextActions.length >= 8}
                onClick={() => addActionItem(`整理${item.subject}本次失分题，完成同类题限时订正`, item.subject)}
              >
                + 为{item.subject}添加改进项
              </button>
            ))}
            {initial && nextActions.some((a) => a.taskId) ? (
              <Tag tone="neutral">已关联任务的行动不会因编辑分数而丢失</Tag>
            ) : null}
          </div>
        </div>
      </div>

      <div className="modal-footer">
        {initial ? (
          <div className="mr-auto flex items-center gap-2">
            <DeleteButton
              label={`删除考试 ${initial.name}`}
              onDelete={() => {
                deleteExamRecord(initial);
                onDone();
              }}
            />
            <span className="text-xs text-ink-3">删除可撤销</span>
          </div>
        ) : null}
        <button type="button" className="btn btn-secondary" onClick={onDone}>取消</button>
        <button type="submit" className="btn btn-primary">{initial ? "保存修改" : "保存成绩"}</button>
      </div>
      <p className="text-center text-xs text-ink-3">
        {date ? `${formatShortDate(date)} · ` : ""}赋分规则参考：{rule.shortName} · 所有数据保存在本机并可同步云端
      </p>
    </form>
  );
}

export function ExamFormModal() {
  const { editingExam, setEditingExam, examFormSeed, examFormNonce } = useStudy();
  const open = editingExam !== undefined;
  const existing = editingExam ?? null;

  return (
    <Modal
      open={open}
      onClose={() => setEditingExam(undefined)}
      title={existing ? "编辑考试成绩" : "录入考试成绩"}
      subtitle="记录 6 科计分、单科与年级排名、考后反思与改进行动；保存后自动更新全部图表与诊断。"
      maxWidth="max-w-3xl"
      initialFocusSelector="#exam-name"
    >
      {open ? (
        <ExamFormInner
          key={`${examFormNonce}-${existing?.id ?? "new"}-${existing?.updatedAt ?? ""}`}
          initial={existing}
          seed={examFormSeed}
          onDone={() => setEditingExam(undefined)}
        />
      ) : null}
    </Modal>
  );
}

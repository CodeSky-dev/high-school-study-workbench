"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { Checkmark } from "@/components/icons";
import {
  ASSIGNMENT_RULE_IDS,
  CORE_SUBJECTS,
  PRIMARY_ELECTIVE_SUBJECTS,
  PROVINCE_EXAM_PRESETS,
  SECONDARY_ELECTIVE_SUBJECTS,
  THREE_THREE_ELECTIVE_SUBJECTS,
  buildCombinationOptions,
  defaultMaxScoreForSubject,
  describeBandRankRanges,
  describeSubjectCombination,
  examProfileSchema,
  getAssignmentRule,
  getProvincePreset,
  nowIso,
  validateSubjectSelection,
  type AssignmentRuleId,
  type ExamProfile,
  type GaokaoMode,
  type Subject,
} from "@study/core";
import { notifyToast } from "@/lib/timer-store";
import { useStudy } from "../study-provider";
import { Tag } from "../ui";

function canonicalElectives(sel: readonly Subject[]): Subject[] {
  return [
    ...PRIMARY_ELECTIVE_SUBJECTS.filter((s) => sel.includes(s)),
    ...THREE_THREE_ELECTIVE_SUBJECTS.filter(
      (s) => sel.includes(s) && !(PRIMARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(s),
    ),
  ];
}

function sanitizeElectivesForMode(mode: GaokaoMode, currentElectives: readonly Subject[]): Subject[] {
  if (mode === "3+3") {
    const pool = currentElectives.filter((s) => (THREE_THREE_ELECTIVE_SUBJECTS as readonly Subject[]).includes(s));
    const merged = Array.from(new Set(pool));
    for (const candidate of THREE_THREE_ELECTIVE_SUBJECTS) {
      if (merged.length >= 3) break;
      if (!merged.includes(candidate)) merged.push(candidate);
    }
    return canonicalElectives(merged.slice(0, 3));
  }
  const primary =
    currentElectives.find((s) => (PRIMARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(s)) ?? "物理";
  const secondaryPool = currentElectives.filter(
    (s) => s !== primary && (SECONDARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(s),
  );
  const secondary: Subject[] = Array.from(new Set(secondaryPool)).slice(0, 2);
  for (const candidate of SECONDARY_ELECTIVE_SUBJECTS) {
    if (secondary.length >= 2) break;
    if (!secondary.includes(candidate)) secondary.push(candidate);
  }
  return [primary, ...secondary];
}

function buildOrderedSubjects(selectedElectives: readonly Subject[]): Subject[] {
  return [...CORE_SUBJECTS, ...canonicalElectives(selectedElectives)];
}

function parseOptionalLine(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export function SubjectProfileFields({
  initialProfile,
  submitLabel = "保存选科与目标",
  onSaved,
  onCancel,
}: {
  initialProfile: ExamProfile | null;
  submitLabel?: string;
  onSaved?: (profile: ExamProfile) => void;
  onCancel?: () => void;
}) {
  const { store, state } = useStudy();
  const uid = useId();
  const preset = getProvincePreset(initialProfile?.province ?? "广东");
  const initialMode: GaokaoMode = initialProfile?.mode ?? preset.mode;
  const initialElectives = sanitizeElectivesForMode(
    initialMode,
    initialProfile && initialProfile.electiveSubjects.length === 3
      ? initialProfile.electiveSubjects
      : ["物理", "化学", "生物"],
  );

  const [province, setProvince] = useState(initialProfile?.province ?? "广东");
  const [mode, setMode] = useState<GaokaoMode>(initialMode);
  const [ruleId, setRuleId] = useState<AssignmentRuleId>(initialProfile?.assignmentRuleId ?? preset.ruleId);
  const [selectedElectives, setSelectedElectives] = useState<Subject[]>(initialElectives);
  const [targetTotalRaw, setTargetTotalRaw] = useState<string>(
    String(initialProfile?.targetTotalScore ?? (province === "上海" && initialMode === "3+3" ? 528 : 600)),
  );
  const [subjectTargetRaws, setSubjectTargetRaws] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const item of initialProfile?.subjectTargets ?? []) map[item.subject] = String(item.targetScore);
    return map;
  });
  const [specialLineRaw, setSpecialLineRaw] = useState<string>(
    initialProfile?.specialLine != null ? String(initialProfile.specialLine) : "",
  );
  const [undergradLineRaw, setUndergradLineRaw] = useState<string>(
    initialProfile?.undergraduateLine != null ? String(initialProfile.undergraduateLine) : "",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [secondaryHint, setSecondaryHint] = useState<string | null>(null);
  const [showAllCombos, setShowAllCombos] = useState(false);

  const orderedSubjects = useMemo(() => buildOrderedSubjects(selectedElectives), [selectedElectives]);
  const validation = useMemo(() => validateSubjectSelection(mode, orderedSubjects), [mode, orderedSubjects]);
  const isShanghai33 = province === "上海" && mode === "3+3";
  const totalMaxScore = isShanghai33 ? 660 : 750;
  const rule = getAssignmentRule(ruleId);
  const currentPreset = getProvincePreset(province);
  const primarySelected =
    selectedElectives.find((s) => (PRIMARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(s)) ?? null;

  const applyProvince = (nextProvince: string) => {
    const nextPreset = getProvincePreset(nextProvince);
    setProvince(nextProvince);
    setMode(nextPreset.mode);
    setRuleId(nextPreset.ruleId);
    setSelectedElectives((prev) => sanitizeElectivesForMode(nextPreset.mode, prev));
    setTargetTotalRaw(String(nextPreset.electiveMaxScore === 70 ? 528 : 600));
    setErrorMessage(null);
    setSecondaryHint(null);
  };

  const applyMode = (nextMode: GaokaoMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setSelectedElectives((prev) => sanitizeElectivesForMode(nextMode, prev));
    setErrorMessage(null);
    setSecondaryHint(null);
  };

  const pickPrimary = (subject: Subject) => {
    setSelectedElectives((prev) => [
      subject,
      ...prev.filter((s) => !(PRIMARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(s)),
    ]);
    setSecondaryHint(null);
    setErrorMessage(null);
  };

  const toggleElective = (subject: Subject) => {
    setErrorMessage(null);
    setSelectedElectives((prev) => {
      if (prev.includes(subject)) {
        setSecondaryHint(null);
        return prev.filter((s) => s !== subject);
      }
      if (prev.length >= 3) {
        setSecondaryHint(
          mode === "3+1+2"
            ? "3+1+2 选考共 3 科（首选 1 科 + 再选 2 科）。如需更换再选科目，请先点击已选再选科目取消。"
            : "3+3 模式须选考 3 科，请先点击已选科目取消后再更换。",
        );
        return prev;
      }
      setSecondaryHint(null);
      return [...prev, subject];
    });
  };

  const applyCombination = (subjects: Subject[]) => {
    setSelectedElectives(subjects.filter((s) => !(CORE_SUBJECTS as readonly Subject[]).includes(s)));
    setSecondaryHint(null);
    setErrorMessage(null);
  };

  const autoDistributeSubjectTargets = () => {
    const targetTotal = Number(targetTotalRaw);
    if (!targetTotalRaw.trim() || !Number.isFinite(targetTotal) || targetTotal <= 0) {
      setErrorMessage("请先填写有效的目标总分，再自动分配单科目标");
      return;
    }
    const ordered = buildOrderedSubjects(selectedElectives).slice(0, 6);
    if (ordered.length < 6) {
      setErrorMessage("请先选满 6 科，再分配单科目标");
      return;
    }
    const weights = ordered.map((subject) => {
      if (subject === "语文") return 0.68;
      if (subject === "数学" || subject === "英语") return 1.2;
      return 1;
    });
    const sumWeights = weights.reduce((a, b) => a + b, 0);
    const exact = ordered.map(
      (subject, i) =>
        Math.min(defaultMaxScoreForSubject(subject, { province, mode }), (weights[i]! / sumWeights) * targetTotal),
    );
    const rounded = exact.map((v) => Math.round(v));
    let diff = Math.round(targetTotal) - rounded.reduce((a, b) => a + b, 0);
    const order = rounded.map((_, i) => i).sort((a, b) => exact[b]! - rounded[b]! - (exact[a]! - rounded[a]!));
    let guard = 0;
    while (diff !== 0 && guard < 5000) {
      guard += 1;
      for (const i of order) {
        if (diff === 0) break;
        const maxScore = defaultMaxScoreForSubject(ordered[i]!, { province, mode });
        if (diff > 0 && rounded[i]! < maxScore) {
          rounded[i] = rounded[i]! + 1;
          diff -= 1;
        } else if (diff < 0 && rounded[i]! > 0) {
          rounded[i] = rounded[i]! - 1;
          diff += 1;
        }
      }
    }
    const next: Record<string, string> = {};
    ordered.forEach((subject, i) => {
      next[subject] = String(rounded[i]);
    });
    setSubjectTargetRaws(next);
    setErrorMessage(null);
  };

  const importFromStudyPlan = () => {
    if (!state.studyPlan) return;
    const next = { ...subjectTargetRaws };
    for (const item of state.studyPlan.subjects) {
      next[item.subject] = String(Math.round(item.targetScore));
    }
    setSubjectTargetRaws(next);
    notifyToast("已从周计划导入单科目标分");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validation.valid) {
      setErrorMessage(validation.errors[0] ?? "请检查选科组合");
      return;
    }
    const electives = canonicalElectives(selectedElectives);
    const parsedTarget = Number(targetTotalRaw);
    const subjectTargets = orderedSubjects
      .map((subject) => ({ subject, raw: (subjectTargetRaws[subject] ?? "").trim() }))
      .filter((item) => item.raw !== "")
      .map((item) => ({ subject: item.subject, targetScore: Number(item.raw) }));

    const candidate = {
      province: province.trim() || "广东",
      mode,
      assignmentRuleId: ruleId,
      subjects: orderedSubjects,
      electiveSubjects: electives,
      primaryElective:
        mode === "3+1+2"
          ? electives.find((s) => (PRIMARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(s)) ?? "物理"
          : null,
      targetTotalScore: targetTotalRaw.trim() && Number.isFinite(parsedTarget) ? parsedTarget : 600,
      subjectTargets,
      specialLine: parseOptionalLine(specialLineRaw),
      undergraduateLine: parseOptionalLine(undergradLineRaw),
      updatedAt: nowIso(),
    };
    const result = examProfileSchema.safeParse(candidate);
    if (!result.success) {
      setErrorMessage(result.error.issues[0]?.message ?? "选科或目标分数填写有误，请检查后重试");
      return;
    }
    try {
      store.saveExamProfile(result.data);
      setErrorMessage(null);
      notifyToast("选科与高考目标已保存");
      onSaved?.(result.data);
    } catch {
      setErrorMessage("保存失败，请检查目标分数是否在合理范围内");
    }
  };

  const combos = useMemo(() => {
    const all = buildCombinationOptions(mode);
    const sorted = [...all].sort((a, b) => Number(Boolean(b.recommended)) - Number(Boolean(a.recommended)));
    return showAllCombos ? sorted : sorted.slice(0, 4);
  }, [mode, showAllCombos]);
  const rankRanges = useMemo(() => describeBandRankRanges(rule), [rule]);

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {errorMessage ? (
        <div className="inline-note inline-note-error" role="alert">
          <p>{errorMessage}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-province`} className="label">所在省份</label>
          <select
            id={`${uid}-province`}
            className="input select"
            value={province}
            onChange={(e) => applyProvince(e.target.value)}
          >
            {PROVINCE_EXAM_PRESETS.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}（{item.mode}）
              </option>
            ))}
            {province && !PROVINCE_EXAM_PRESETS.some((item) => item.name === province) ? (
              <option value={province}>{province}</option>
            ) : null}
          </select>
          <p className="field-hint">{currentPreset.note}</p>
        </div>
        <div>
          <span className="label">高考模式</span>
          <div className="switcher" role="group" aria-label="选择高考模式">
            {(["3+1+2", "3+3"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className="switcher-btn"
                data-active={mode === m}
                aria-pressed={mode === m}
                onClick={() => applyMode(m)}
              >
                {m} 模式
              </button>
            ))}
          </div>
          <p className="field-hint">
            语数英各 150 分 + 3 门选考，总分满分 {totalMaxScore} 分
            {isShanghai33 ? "（上海选考单科满分 70 分）" : ""}。
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-rule`} className="label">选考科目赋分规则</label>
          <select
            id={`${uid}-rule`}
            className="input select"
            value={ruleId}
            onChange={(e) => setRuleId(e.target.value as AssignmentRuleId)}
          >
            {ASSIGNMENT_RULE_IDS.map((id) => (
              <option key={id} value={id}>
                {getAssignmentRule(id).name}
              </option>
            ))}
          </select>
          <p className="field-hint">{rule.summary}</p>
        </div>
        <div>
          <label htmlFor={`${uid}-target-total`} className="label">目标总分（满分 {totalMaxScore}）</label>
          <input
            id={`${uid}-target-total`}
            className="input tabular"
            type="number"
            min={100}
            max={900}
            step={1}
            value={targetTotalRaw}
            onChange={(e) => setTargetTotalRaw(e.target.value)}
            required
          />
          <p className="field-hint">用于趋势目标线与单科增量测算，可随时调整。</p>
        </div>
      </div>

      <div className="border-t border-line pt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-ink">
            {mode === "3+1+2" ? "选考科目（首选 1 科 + 再选 2 科）" : "选考科目（六选三）"}
          </span>
          <span className="text-xs text-ink-2 tabular">
            已选 {selectedElectives.length} / 3 科 · {describeSubjectCombination(orderedSubjects)}
          </span>
        </div>

        {mode === "3+1+2" ? (
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-xs font-medium text-ink-2">首选科目（原始分计入，二选一）</p>
              <div className="grid grid-cols-2 gap-2">
                {PRIMARY_ELECTIVE_SUBJECTS.map((subject) => {
                  const active = primarySelected === subject;
                  return (
                    <button
                      key={subject}
                      type="button"
                      className="choice-card justify-between"
                      data-active={active}
                      aria-pressed={active}
                      onClick={() => pickPrimary(subject)}
                    >
                      <span>{subject}</span>
                      {active ? <Checkmark size={15} aria-hidden="true" /> : <span className="text-xs text-ink-3">100 分</span>}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-ink-2">再选科目（等级赋分，四选二）</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SECONDARY_ELECTIVE_SUBJECTS.map((subject) => {
                  const active = selectedElectives.includes(subject);
                  return (
                    <button
                      key={subject}
                      type="button"
                      className="choice-card justify-between"
                      data-active={active}
                      aria-pressed={active}
                      onClick={() => toggleElective(subject)}
                    >
                      <span>{subject}</span>
                      {active ? <Checkmark size={15} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {THREE_THREE_ELECTIVE_SUBJECTS.map((subject) => {
              const active = selectedElectives.includes(subject);
              return (
                <button
                  key={subject}
                  type="button"
                  className="choice-card justify-between"
                  data-active={active}
                  aria-pressed={active}
                  onClick={() => toggleElective(subject)}
                >
                  <span>{subject}</span>
                  {active ? <Checkmark size={15} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        )}
        {secondaryHint ? <p className="mt-2 text-xs text-danger">{secondaryHint}</p> : null}
        {!validation.valid ? <p className="mt-2 text-xs text-warning">{validation.errors[0]}</p> : null}

        <div className="mt-3">
          <p className="mb-1.5 text-xs text-ink-3">常用组合快捷选择</p>
          <div className="flex flex-wrap gap-1.5">
            {combos.map((combo) => {
              const active = combo.electives.every((s) => selectedElectives.includes(s));
              return (
                <button
                  key={combo.id}
                  type="button"
                  className={`btn btn-sm ${active ? "btn-outline font-medium" : "btn-tertiary"}`}
                  aria-pressed={active}
                  onClick={() => applyCombination(combo.subjects)}
                >
                  {combo.label}
                </button>
              );
            })}
            <button type="button" className="btn btn-plain btn-sm text-xs" onClick={() => setShowAllCombos((v) => !v)}>
              {showAllCombos ? "收起" : `全部 ${mode === "3+1+2" ? 12 : 20} 种组合`}
            </button>
          </div>
        </div>
      </div>

      <div className="border-t border-line pt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-ink">单科阶段目标（选填，留空按总分自动测算）</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-tertiary btn-sm" onClick={autoDistributeSubjectTargets}>
              按目标总分分配
            </button>
            <button
              type="button"
              className="btn btn-tertiary btn-sm"
              disabled={!state.studyPlan}
              title={state.studyPlan ? "从周计划单科目标同步" : "尚未在周计划设置单科目标"}
              onClick={importFromStudyPlan}
            >
              从周计划导入
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {orderedSubjects.slice(0, 6).map((subject) => {
            const maxScore = defaultMaxScoreForSubject(subject, { province, mode });
            return (
              <div key={subject}>
                <label htmlFor={`${uid}-st-${subject}`} className="label text-xs">
                  {subject}目标（满分 {maxScore}）
                </label>
                <input
                  id={`${uid}-st-${subject}`}
                  className="input tabular"
                  type="number"
                  min={0}
                  max={maxScore}
                  placeholder="选填"
                  value={subjectTargetRaws[subject] ?? ""}
                  onChange={(e) =>
                    setSubjectTargetRaws((prev) => ({ ...prev, [subject]: e.target.value }))
                  }
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-special`} className="label">特招线参考分（选填）</label>
          <input
            id={`${uid}-special`}
            className="input tabular"
            type="number"
            min={0}
            max={900}
            placeholder="留空则不显示参考线"
            value={specialLineRaw}
            onChange={(e) => setSpecialLineRaw(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-undergrad`} className="label">本科线参考分（选填）</label>
          <input
            id={`${uid}-undergrad`}
            className="input tabular"
            type="number"
            min={0}
            max={900}
            placeholder="留空则不显示参考线"
            value={undergradLineRaw}
            onChange={(e) => setUndergradLineRaw(e.target.value)}
          />
          <p className="field-hint">分数线每年变动，不预置虚构数值；填入后显示在总分趋势图上作对照。</p>
        </div>
      </div>

      <details className="border-t border-line pt-3">
        <summary className="cursor-pointer text-xs font-medium text-ink-2">查看当前赋分规则对照表</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>等级</th>
                <th>占比</th>
                <th>排名百分位范围</th>
                <th>赋分区间 / 分值</th>
              </tr>
            </thead>
            <tbody>
              {rule.bands.map((band, i) => (
                <tr key={band.label}>
                  <td className="font-medium">{band.label}</td>
                  <td className="tabular">{band.percent}%</td>
                  <td className="tabular text-ink-2">{rankRanges[i]}</td>
                  <td className="tabular">
                    {rule.kind === "fixed" ? `${band.high} 分` : `${band.low}–${band.high} 分`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-3">{rule.sourceNote}</p>
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
          <Tag tone="neutral">语数英 150</Tag>
          {isShanghai33 ? <Tag tone="info">选考满分 70</Tag> : <Tag tone="info">选考满分 100</Tag>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onCancel ? (
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              取消
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary">
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}

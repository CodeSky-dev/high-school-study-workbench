"use client";

import { useMemo, useState } from "react";
import {
  ASSIGNMENT_RULE_IDS,
  CORE_SUBJECTS,
  SECONDARY_ELECTIVE_SUBJECTS,
  SUBJECTS,
  computeGradeAssignment,
  defaultMaxScoreForSubject,
  describeBandRankRanges,
  getAssignmentRule,
  type AssignmentRuleId,
  type Subject,
} from "@study/core";
import { useStudy } from "../study-provider";
import { Modal, Tag } from "../ui";
import { improvementClass, signedText } from "./score-format";

function CalculatorBody() {
  const { state, calculatorSubject, setCalculatorOpen, openExamModal } = useStudy();
  const profile = state.examProfile;
  const initialRule: AssignmentRuleId = profile?.assignmentRuleId ?? "national-312";

  const defaultSubject: Subject = useMemo(() => {
    if (calculatorSubject && !(CORE_SUBJECTS as readonly Subject[]).includes(calculatorSubject)) return calculatorSubject;
    if (profile) {
      const assigned = profile.subjects.find(
        (s) =>
          !(CORE_SUBJECTS as readonly Subject[]).includes(s) &&
          !(profile.mode === "3+1+2" && s === profile.primaryElective),
      );
      if (assigned) return assigned;
    }
    return "化学";
  }, [calculatorSubject, profile]);

  const [ruleId, setRuleId] = useState<AssignmentRuleId>(initialRule);
  const [subject, setSubject] = useState<Subject>(defaultSubject);
  const [rawScoreRaw, setRawScoreRaw] = useState("75");
  const [rankRaw, setRankRaw] = useState("300");
  const [participantsRaw, setParticipantsRaw] = useState("2000");
  const [bandMode, setBandMode] = useState<"auto" | string>("auto");
  const [useCustomInterval, setUseCustomInterval] = useState(false);
  const [rawLowRaw, setRawLowRaw] = useState("61");
  const [rawHighRaw, setRawHighRaw] = useState("82");

  const rule = getAssignmentRule(ruleId);
  const ranges = useMemo(() => describeBandRankRanges(rule), [rule]);

  const result = useMemo(() => {
    const raw = Number(rawScoreRaw);
    const rank = Number(rankRaw);
    const participants = Number(participantsRaw);
    return computeGradeAssignment(ruleId, {
      rawScore: Number.isFinite(raw) ? raw : 0,
      rank: rankRaw.trim() ? rank : null,
      participants: participantsRaw.trim() ? participants : null,
      bandIndex: bandMode === "auto" ? null : Number(bandMode),
      rawBandLow: useCustomInterval ? Number(rawLowRaw) : null,
      rawBandHigh: useCustomInterval ? Number(rawHighRaw) : null,
    });
  }, [ruleId, rawScoreRaw, rankRaw, participantsRaw, bandMode, useCustomInterval, rawLowRaw, rawHighRaw]);

  const rawNum = Number(rawScoreRaw);
  const assignmentDelta = Number.isFinite(rawNum) ? Math.round((result.score - rawNum) * 10) / 10 : null;

  const comparison = useMemo(() => {
    return ASSIGNMENT_RULE_IDS.map((id) => {
      const r = computeGradeAssignment(id, {
        rawScore: Number.isFinite(rawNum) ? rawNum : 0,
        rank: rankRaw.trim() ? Number(rankRaw) : null,
        participants: participantsRaw.trim() ? Number(participantsRaw) : null,
      });
      return { id, name: getAssignmentRule(id).shortName, result: r };
    });
  }, [rawNum, rankRaw, participantsRaw]);

  const applyResultToNewExam = () => {
    const entryMax = defaultMaxScoreForSubject(subject, {
      province: profile?.province ?? "广东",
      mode: profile?.mode ?? "3+1+2",
    });
    const safeMax = Math.max(entryMax, result.score);
    const scoreInput = {
      subject,
      score: Math.min(safeMax, result.score),
      rawScore: Number.isFinite(rawNum) ? Math.min(100, Math.max(0, rawNum)) : null,
      maxScore: safeMax,
      gradeRank: rankRaw.trim() ? Number(rankRaw) : null,
      participants: participantsRaw.trim() ? Number(participantsRaw) : null,
      reasons: [],
      note: `赋分计算器估算（${rule.shortName} · ${result.bandLabel}）`,
    };
    setCalculatorOpen(false);
    openExamModal(null, {
      scores: [scoreInput],
      gradeRank: rankRaw.trim() ? Number(rankRaw) : null,
      gradeParticipants: participantsRaw.trim() ? Number(participantsRaw) : null,
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="calc-rule" className="label">赋分规则</label>
          <select
            id="calc-rule"
            className="input select"
            value={ruleId}
            onChange={(e) => {
              setRuleId(e.target.value as AssignmentRuleId);
              setBandMode("auto");
              setUseCustomInterval(false);
            }}
          >
            {ASSIGNMENT_RULE_IDS.map((id) => (
              <option key={id} value={id}>{getAssignmentRule(id).name}</option>
            ))}
          </select>
          <p className="field-hint">{rule.summary}</p>
        </div>

        <div>
          <label htmlFor="calc-subject" className="label">用于录入的科目</label>
          <select id="calc-subject" className="input select" value={subject} onChange={(e) => setSubject(e.target.value as Subject)}>
            {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <p className="field-hint">赋分规则只适用于选考科目；语数英与首选物理/历史通常直接用原始分。</p>
        </div>

        {rule.kind === "linear" ? (
          <div>
            <label htmlFor="calc-raw" className="label">卷面原始分（0–100）</label>
            <input id="calc-raw" className="input tabular" type="number" min={0} max={100} step="any" value={rawScoreRaw} onChange={(e) => setRawScoreRaw(e.target.value)} />
            <p className="field-hint">赋分试算按 100 分卷面计算；上海单科满分 100、计入满分 70。</p>
          </div>
        ) : (
          <div className="rounded-lg bg-[var(--p-color-bg-surface-secondary)] p-3 text-xs leading-5 text-ink-2">
            <p className="font-medium text-ink">固定赋分规则无需原始分</p>
            <p className="mt-1">北京、天津、上海按排名所在等级直接对应固定分值，同一等级内考生赋分相同，不做区间内线性插值。</p>
          </div>
        )}

        <div>
          <label htmlFor="calc-rank" className="label">单科全省/全体排名</label>
          <input id="calc-rank" className="input tabular" type="number" min={1} value={rankRaw} onChange={(e) => setRankRaw(e.target.value)} />
          <p className="field-hint">填排名与人数可自动定位等级，也可以下方手动选等级。</p>
        </div>
        <div>
          <label htmlFor="calc-part" className="label">该科总参考人数</label>
          <input id="calc-part" className="input tabular" type="number" min={1} value={participantsRaw} onChange={(e) => setParticipantsRaw(e.target.value)} />
          <p className="field-hint">
            当前百分位：{result.percentileTop !== null ? `前 ${result.percentileTop}%` : "未提供有效排名，使用下方所选等级"}
          </p>
        </div>

        <div>
          <label htmlFor="calc-band" className="label">等级定位</label>
          <select id="calc-band" className="input select" value={bandMode} onChange={(e) => setBandMode(e.target.value)}>
            <option value="auto">按排名百分位自动判定</option>
            {rule.bands.map((band, i) => (
              <option key={band.label} value={String(i)}>
                {band.label}（{rule.kind === "fixed" ? `${band.high} 分` : `${band.low}–${band.high} 分`}）
              </option>
            ))}
          </select>
        </div>
      </div>

      {rule.kind === "linear" ? (
        <div className="border-t border-line pt-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
            <input
              type="checkbox"
              className="checkbox"
              checked={useCustomInterval}
              onChange={(e) => {
                const checked = e.target.checked;
                setUseCustomInterval(checked);
                if (checked) {
                  if (result.effectiveRawLow !== null) setRawLowRaw(String(result.effectiveRawLow));
                  if (result.effectiveRawHigh !== null) setRawHighRaw(String(result.effectiveRawHigh));
                }
              }}
            />
            手动输入该等级的原始分上下限（Y1、Y2）
          </label>
          {useCustomInterval ? (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="calc-y1" className="label text-xs">本等级原始分下限 Y1</label>
                <input id="calc-y1" className="input tabular" type="number" min={0} max={100} value={rawLowRaw} onChange={(e) => setRawLowRaw(e.target.value)} />
              </div>
              <div>
                <label htmlFor="calc-y2" className="label text-xs">本等级原始分上限 Y2</label>
                <input id="calc-y2" className="input tabular" type="number" min={0} max={100} value={rawHighRaw} onChange={(e) => setRawHighRaw(e.target.value)} />
              </div>
            </div>
          ) : result.percentileTop !== null ? (
            <p className="mt-1.5 text-xs text-ink-3">
              当前未指定原始分区间：按排名百分位（前 {result.percentileTop}%）在本等级内的相对位次等比例插值估算，参考原始分区间约 [{result.effectiveRawLow}, {result.effectiveRawHigh}]。实际 Y1/Y2 以考试机构公布为准。
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-ink-3">
              当前未填写有效单科排名与原始分区间，暂按等级中位赋分估算；建议补充上方单科排名，或勾选后输入真实 Y1/Y2 精确换算。
            </p>
          )}
        </div>
      ) : null}

      {/* Result */}
      <div className="rounded-xl border border-line bg-[var(--p-color-bg-surface-secondary)] p-4" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-ink-2">赋分试算结果</p>
            <p className="mt-1 text-3xl font-semibold text-ink tabular">
              {result.score}
              <span className="ml-1.5 text-sm font-normal text-ink-2">分</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag tone="emphasis">等级 {result.bandLabel}</Tag>
            <Tag tone="neutral">{result.bandRangeText}</Tag>
            {assignmentDelta !== null && rule.kind === "linear" ? (
              <Tag tone={assignmentDelta >= 0 ? "success" : "warning"}>
                较原始分 {signedText(assignmentDelta, " 分")}
              </Tag>
            ) : null}
          </div>
        </div>
        <p className="mt-3 text-xs leading-5 text-ink-2">{result.formulaText}</p>
        {rule.kind === "linear" && assignmentDelta !== null ? (
          <p className={`mt-1 text-xs font-medium tabular ${improvementClass(assignmentDelta)}`}>
            赋分损益解读：{assignmentDelta > 0 ? "赋分高于卷面分，排名位置相对靠前" : assignmentDelta < 0 ? "赋分低于卷面分，说明同科高分段竞争激烈或原始分处于密集区" : "赋分与原始分基本持平"}
          </p>
        ) : null}
      </div>

      <details>
        <summary className="cursor-pointer text-xs font-medium text-ink-2">对比同一排名在不同省份规则下的结果</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>规则</th>
                <th>等级</th>
                <th>试算分数</th>
                <th>口径</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td className="tabular">{row.result.bandLabel}</td>
                  <td className="font-semibold tabular">{row.result.estimatedInterval ? `约 ${row.result.score}` : row.result.score}</td>
                  <td className="text-xs text-ink-2">
                    {getAssignmentRule(row.id).kind === "fixed"
                      ? "固定分"
                      : !row.result.estimatedInterval
                        ? "按原始分区间"
                        : row.result.percentileTop !== null
                          ? "位次估算"
                          : "中位估算"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div>
        <h3 className="mb-2 text-xs font-medium text-ink-2">当前规则完整等级对照</h3>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>等级</th>
                <th>人数占比</th>
                <th>排名百分位范围</th>
                <th>赋分</th>
              </tr>
            </thead>
            <tbody>
              {rule.bands.map((band, i) => (
                <tr key={band.label} className={result.bandIndex === i ? "bg-[var(--p-color-bg-surface-selected)]" : undefined}>
                  <td className="font-medium">
                    {band.label} {result.bandIndex === i ? "· 当前命中" : ""}
                  </td>
                  <td className="tabular">{band.percent}%</td>
                  <td className="tabular text-ink-2">{ranges[i]}</td>
                  <td className="tabular">{rule.kind === "fixed" ? `${band.high} 分` : `${band.low}–${band.high} 分`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-3">{rule.sourceNote}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <p className="max-w-md text-xs leading-5 text-ink-3">
          提示：正式高考赋分由省级考试院按全省实考人数与公布区间计算；校内月考若使用校考排名，仅供参考。
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-secondary" onClick={() => setCalculatorOpen(false)}>关闭</button>
          {(SECONDARY_ELECTIVE_SUBJECTS as readonly Subject[]).includes(subject) || !(CORE_SUBJECTS as readonly Subject[]).includes(subject) ? (
            <button type="button" className="btn btn-primary" onClick={applyResultToNewExam}>
              以此结果录入成绩
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function GradeCalculatorModal() {
  const { calculatorOpen, setCalculatorOpen, calculatorSubject } = useStudy();
  return (
    <Modal
      open={calculatorOpen}
      onClose={() => setCalculatorOpen(false)}
      title="等级赋分计算器"
      subtitle="覆盖 3+1+2 通用五等级与北京、天津、上海、浙江、山东赋分规则，区分固定分与区间等比例换算。"
      maxWidth="max-w-2xl"
    >
      {calculatorOpen ? <CalculatorBody key={`${calculatorSubject ?? "default"}-${calculatorOpen}`} /> : null}
    </Modal>
  );
}

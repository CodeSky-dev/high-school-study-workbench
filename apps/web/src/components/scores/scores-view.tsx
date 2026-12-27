"use client";

import { useMemo, useState } from "react";
import {
  Add,
  Award,
  Book,
  Calculator,
  ChartLine,
  ChevronRight,
  Settings,
  Target,
} from "@/components/icons";
import {
  buildExamSeries,
  computeGoalAllocation,
  describeSubjectCombination,
  generateExamInsights,
  getAssignmentRule,
  type Subject,
} from "@study/core";
import { useStudy } from "../study-provider";
import { Banner, PageHeader, ProgressBar, SubjectBadge, Tag } from "../ui";
import { InsightCard } from "./insight-card";
import { SubjectRateCompareChart } from "./score-charts";
import { formatPercent, improvementClass, rankDeltaLabel, signedText } from "./score-format";
import { SubjectProfileFields } from "./subject-profile-panel";
import { ScoresTrendTab } from "./scores-trend-tab";
import { ScoresSubjectsTab } from "./scores-subjects-tab";
import { ScoresInsightsTab } from "./scores-insights-tab";

type ScoreTab = "overview" | "trend" | "subjects" | "insights";
const TABS: { key: ScoreTab; label: string }[] = [
  { key: "overview", label: "概览" },
  { key: "trend", label: "趋势与归因" },
  { key: "subjects", label: "六科画像" },
  { key: "insights", label: "自动分析" },
];

function OverviewTab({
  onNavigateTab,
}: {
  onNavigateTab: (tab: "subjects" | "trend" | "insights", subject?: Subject) => void;
}) {
  const { state, setViewingExamId, openExamModal } = useStudy();
  const series = useMemo(
    () => buildExamSeries(state.examRecords, state.examProfile, { baselineMode: "previous" }),
    [state.examRecords, state.examProfile],
  );
  const last = series[series.length - 1] ?? null;
  const report = useMemo(
    () =>
      generateExamInsights({
        records: state.examRecords,
        profile: state.examProfile,
        sessions: state.sessions,
        todayKey: (() => {
          const d = new Date();
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        })(),
      }),
    [state.examRecords, state.examProfile, state.sessions],
  );
  const allocation = useMemo(() => computeGoalAllocation(state.examProfile, series), [state.examProfile, series]);

  const recentExams = [...series].reverse().slice(0, 4);
  const latestPoint = series[series.length - 1] ?? null;

  return (
    <div className="space-y-5">
      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="panel p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-2">最近考试总分</p>
          {last ? (
            <>
              <p className="mt-2 text-2xl font-semibold text-ink tabular">
                {last.totalScore}
                <span className="ml-1 text-sm font-normal text-ink-3">/ {last.totalMaxScore}</span>
              </p>
              <p className="mt-1.5 text-xs tabular text-ink-2">
                得分率 {formatPercent(last.totalRate)}
                {last.deltaTotal !== null ? (
                  <span className={`ml-2 ${improvementClass(last.deltaTotal)}`}>{signedText(last.deltaTotal, " 分")}</span>
                ) : null}
              </p>
            </>
          ) : (
            <p className="mt-2 text-lg font-medium text-ink-3">—</p>
          )}
        </div>

        <div className="panel p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-2">最近年级位置</p>
          {last && last.gradeRank !== null ? (
            <>
              <p className="mt-2 text-2xl font-semibold text-ink tabular">
                第 {last.gradeRank} 名
                {last.gradeTopPercent !== null ? <span className="ml-1.5 text-sm font-normal text-ink-2">前 {last.gradeTopPercent}%</span> : null}
              </p>
              <p className="mt-1.5 text-xs tabular text-ink-2">
                {last.deltaGradeRank !== null ? (
                  <span className={improvementClass(last.deltaGradeRank)}>{rankDeltaLabel(last.deltaGradeRank)}</span>
                ) : last.exam.classRank ? `班级第 ${last.exam.classRank} 名` : "名次变化待下一场对比"}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-ink-3">最近一场未填写年级排名</p>
          )}
        </div>

        <div className="panel p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-2">近 3 次平均得分率</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular">{formatPercent(report.summary.averageRateLast3)}</p>
          <p className="mt-1.5 text-xs text-ink-3 tabular">累计记录 {series.length} 场考试</p>
        </div>

        <div className="panel p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-2">目标总分差距</p>
          {allocation ? (
            <>
              <p className="mt-2 text-2xl font-semibold text-ink tabular">
                {allocation.surplus ? `已超 ${Math.round((allocation.baselineTotal - allocation.targetTotalScore) * 10) / 10}` : `差 ${allocation.gap}`}
                <span className="ml-1 text-xs font-normal text-ink-3">分</span>
              </p>
              <ProgressBar
                value={(allocation.baselineTotal / Math.max(1, allocation.targetTotalScore)) * 100}
                label="目标总分达成度"
                className="mt-2"
              />
              <p className="mt-1.5 text-xs text-ink-3 tabular">
                {allocation.baselineLabel} {allocation.baselineTotal} / 目标 {allocation.targetTotalScore}
              </p>
            </>
          ) : (
            <div className="mt-2">
              <p className="text-xs text-ink-3">设置目标总分后自动追踪差距</p>
            </div>
          )}
        </div>
      </div>

      {series.length === 1 ? (
        <Banner tone="info">
          已录入 1 场考试，六科结构与目标差距分析已生成。再录入 1 场考试后，自动解锁涨跌归因瀑布、名次进退与投入产出诊断。
        </Banner>
      ) : null}

      {/* Six subject snapshot */}
      {latestPoint ? (
        <section className="section-block" aria-labelledby="overview-six-subjects-title">
          <div className="section-head">
            <div>
              <h2 id="overview-six-subjects-title" className="section-title">最近一场六科表现</h2>
              <p className="mt-1 text-xs text-ink-2">{latestPoint.exam.name} · {latestPoint.exam.date}</p>
            </div>
            <button type="button" className="btn btn-plain btn-sm text-xs" onClick={() => onNavigateTab("subjects")}>
              查看全部单科画像 <ChevronRight size={13} aria-hidden="true" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table [--p-space-table-cell-padding-inline:6px] sm:[--p-space-table-cell-padding-inline:12px]">
              <thead>
                <tr>
                  <th>科目</th>
                  <th>
                    <span className="hidden sm:inline">计分 / 满分</span>
                    <span className="sm:hidden">计分</span>
                  </th>
                  <th className="hidden md:table-cell">得分率</th>
                  <th>较基准</th>
                  <th>
                    <span className="hidden sm:inline">单科年级排名（前 %）</span>
                    <span className="sm:hidden">单科排名</span>
                  </th>
                  <th className="text-right">单科</th>
                </tr>
              </thead>
              <tbody>
                {latestPoint.subjects.map((entry) => (
                  <tr key={entry.subject}>
                    <td><SubjectBadge subject={entry.subject} size="xs" /></td>
                    <td className="whitespace-nowrap font-semibold tabular">
                      {entry.score}
                      <span className="text-xs font-normal text-ink-3">/{entry.maxScore}</span>
                      <span className="mt-0.5 block text-[11px] font-normal text-ink-3 md:hidden">
                        {formatPercent(entry.rate)}{entry.assignedDelta !== null ? ` · 原${entry.rawScore}` : ""}
                      </span>
                      {entry.assignedDelta !== null ? (
                        <span className="ml-2 hidden text-xs font-normal text-ink-3 md:inline" title={`原始分 ${entry.rawScore}`}>
                          原 {entry.rawScore}
                        </span>
                      ) : null}
                    </td>
                    <td className="hidden w-36 md:table-cell">
                      <div className="flex items-center gap-2">
                        <ProgressBar value={entry.rate} label={`${entry.subject}得分率`} className="w-16" />
                        <span className="text-xs tabular text-ink-2">{formatPercent(entry.rate)}</span>
                      </div>
                    </td>
                    <td className={`whitespace-nowrap tabular ${improvementClass(entry.deltaScore)}`}>
                      <span className="sm:hidden">{entry.deltaScore !== null ? signedText(entry.deltaScore) : "—"}</span>
                      <span className="hidden sm:inline">{entry.deltaScore !== null ? signedText(entry.deltaScore, " 分") : "—"}</span>
                    </td>
                    <td className="whitespace-nowrap tabular text-ink-2">
                      {entry.gradeRank !== null ? (
                        <>
                          {entry.gradeRank}
                          {entry.rankTopPercent !== null ? (
                            <span className="block text-[11px] text-ink-3 sm:ml-1 sm:inline">（前 {entry.rankTopPercent}%）</span>
                          ) : null}
                        </>
                      ) : "—"}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm px-1.5 text-xs sm:px-2.5"
                        onClick={() => onNavigateTab("subjects", entry.subject)}
                      >
                        画像
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-6">
          {latestPoint ? (
            <section className="section-block" aria-labelledby="overview-rate-compare-title">
              <div className="section-head">
                <div>
                  <h2 id="overview-rate-compare-title" className="section-title">六科得分率与基准对比</h2>
                  <p className="mt-1 text-xs text-ink-2">右侧数字为得分率较基准变化（百分点）</p>
                </div>
                <div className="flex items-center gap-3 text-xs text-ink-2">
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--chart-muted)] opacity-65" aria-hidden="true" />基准</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--chart-highlight)]" aria-hidden="true" />本场</span>
                </div>
              </div>
              <SubjectRateCompareChart point={latestPoint} />
            </section>
          ) : null}

          <section className="section-block" aria-labelledby="overview-recent-list-title">
            <div className="section-head">
              <h2 id="overview-recent-list-title" className="section-title">近期考试记录</h2>
              <button type="button" className="btn btn-plain btn-sm text-xs" onClick={() => onNavigateTab("trend")}>
                查看全部 {series.length} 场 <ChevronRight size={13} aria-hidden="true" />
              </button>
            </div>
            <ul className="divide-y divide-[var(--line)]">
              {recentExams.map((point) => (
                <li key={point.exam.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <button
                    type="button"
                    className="min-w-0 text-left"
                    onClick={() => setViewingExamId(point.exam.id)}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium text-ink hover:underline">
                      <span className="truncate">{point.exam.name}</span>
                      {point.exam.isDemo ? <Tag tone="warning">演示</Tag> : null}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-3 tabular">
                      {point.exam.date} · 年级{point.gradeRank !== null ? `第 ${point.gradeRank} 名` : "排名未填"}
                    </span>
                  </button>
                  <div className="flex items-center gap-3">
                    <span className="text-right tabular">
                      <strong className="text-sm text-ink">{point.totalScore}</strong>
                      <span className={`ml-2 text-xs ${improvementClass(point.deltaTotal)}`}>{point.deltaTotal !== null ? signedText(point.deltaTotal) : "首场"}</span>
                    </span>
                    <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={() => openExamModal(point.exam)}>
                      编辑
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-3 xl:col-span-6">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="section-title">笃学优先诊断</h2>
            <button type="button" className="btn btn-plain btn-sm text-xs" onClick={() => onNavigateTab("insights")}>
              全部 {report.items.length} 条分析 <ChevronRight size={13} aria-hidden="true" />
            </button>
          </div>
          {report.items.slice(0, 3).map((item) => (
            <InsightCard
              key={item.id}
              item={item}
              compact
              onNavigateTab={(tab, subject) => onNavigateTab(tab, subject)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ScoresView() {
  const {
    state,
    openExamModal,
    setExamProfileOpen,
    openCalculator,
    loadDemoExams,
    clearDemoExams,
  } = useStudy();
  const [activeTab, setActiveTab] = useState<ScoreTab>("overview");
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);

  const hasRecords = state.examRecords.length > 0;
  const demoCount = state.examRecords.filter((r) => r.isDemo).length;
  const realCount = state.examRecords.length - demoCount;
  const profile = state.examProfile;
  const subjectsSeries = useMemo(
    () => buildExamSeries(state.examRecords, state.examProfile, { baselineMode: "previous" }),
    [state.examRecords, state.examProfile],
  );

  const goTab = (tab: "subjects" | "trend" | "insights" | ScoreTab, subject?: Subject) => {
    if (subject) setSelectedSubject(subject);
    setActiveTab(tab);
  };

  const headerMeta = hasRecords
    ? `已记录 ${realCount} 场真实考试${demoCount > 0 ? ` + ${demoCount} 场演示数据` : ""}`
    : "基于全国新高考 3+1+2 / 3+3 标准记录 6 科成绩、排名、赋分与考后复盘，由笃学自动诊断分析";

  return (
    <div className="view-enter space-y-4">
      <PageHeader
        title="成绩跟踪"
        meta={headerMeta}
        actions={
          <>
            <span className="hidden self-center text-xs text-ink-3 lg:inline">
              按 <kbd className="rounded border border-line px-1.5 py-0.5 font-sans text-[11px] text-ink-2">E</kbd> 快速录入
            </span>
            <button type="button" className="btn btn-outline" onClick={() => openCalculator()}>
              <Calculator size={16} aria-hidden="true" /> 赋分计算器
            </button>
            {hasRecords ? (
              <>
                <button type="button" className="btn btn-outline" onClick={() => setExamProfileOpen(true)}>
                  <Settings size={15} aria-hidden="true" /> 选科与目标
                </button>
                <button type="button" className="btn btn-primary" onClick={() => openExamModal(null)}>
                  <Add size={16} aria-hidden="true" /> 录入成绩
                </button>
              </>
            ) : null}
          </>
        }
      />

      {demoCount > 0 ? (
        <Banner
          tone="warning"
          action={
            <button type="button" className="btn btn-outline btn-sm text-xs" onClick={clearDemoExams}>
              清除演示成绩
            </button>
          }
        >
          当前包含 {demoCount} 场演示考试（已标注「演示」，不影响真实记录与学习印记）。
          {realCount > 0 ? `另有 ${realCount} 场真实考试正常统计。` : "录入自己的考试成绩后，可一键清除全部演示数据（支持撤销）。"}
        </Banner>
      ) : null}

      {!hasRecords ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
            <section className="section-block xl:col-span-5" aria-labelledby="exam-onboarding-title">
              <h2 id="exam-onboarding-title" className="text-lg font-semibold text-ink">先设置你的 6 科，再记录每一场进步</h2>
              <p className="mt-2 text-sm leading-6 text-ink-2">
                默认只读你自己的成绩，不预置任何虚构分数。保存右侧选科与目标后，点击「录入第 1 场考试成绩」即可生成六科结构与排名分析。
              </p>

              <ul className="mt-5 space-y-4">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line text-ink-2">
                    <Award size={16} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-ink">全国新高考计分与 6 套赋分规则</p>
                    <p className="mt-0.5 text-xs leading-5 text-ink-2">3+1+2 通用五等级、北京/天津 21 级、上海 11 级（满分 70）、浙江 20 区间、山东 8 等级；区分固定分与区间等比例换算。</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line text-ink-2">
                    <ChartLine size={16} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-ink">一目了然的图表与涨跌归因</p>
                    <p className="mt-0.5 text-xs leading-5 text-ink-2">总分/得分率/年级百分位走势、六科叠加趋势、分数涨跌归因瀑布、原始分与赋分损益对比、单科目标线。</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line text-ink-2">
                    <Target size={16} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-ink">笃学自动诊断与行动闭环</p>
                    <p className="mt-0.5 text-xs leading-5 text-ink-2">10 组规则自动定位最大拖累科、分数与排名背离、赋分负增益与投入产出失衡；诊断结论可一键生成任务、拆解步骤或进入配时训练。</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line text-ink-2">
                    <Book size={16} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-ink">反思、错题、排名百分位联动</p>
                    <p className="mt-0.5 text-xs leading-5 text-ink-2">每场考试记录反思与行动项，关联任务完成追踪，并可跳转错题本复盘失分来源。</p>
                  </div>
                </li>
              </ul>

              <div className="mt-6 border-t border-line pt-4">
                {profile ? (
                  <div className="mb-4 rounded-xl bg-[var(--p-color-bg-surface-secondary)] p-3 text-xs leading-5 text-ink-2">
                    <p className="font-medium text-ink">
                      当前档案：{profile.province} · {profile.mode} · 选考 {describeSubjectCombination(profile.subjects)}
                    </p>
                    <p>赋分规则：{getAssignmentRule(profile.assignmentRuleId).shortName} · 目标总分 {profile.targetTotalScore} 分</p>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => openExamModal(null)}>
                    <Add size={16} aria-hidden="true" /> 录入第 1 场考试成绩
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => loadDemoExams()}>
                    载入 7 场演示成绩体验
                  </button>
                </div>
                <p className="mt-2 text-xs leading-5 text-ink-3">
                  演示数据仅在你主动点击后载入并全部标记「演示」，可随时一键清除并撤销，绝不混入真实统计。
                </p>
              </div>
            </section>

            <section className="section-block xl:col-span-7" aria-labelledby="initial-subject-profile-title">
              <div className="section-head">
                <h2 id="initial-subject-profile-title" className="section-title">
                  {profile ? "调整选科与目标" : "第 1 步：选择你的省份与 6 门选考科目"}
                </h2>
              </div>
              <SubjectProfileFields
                initialProfile={profile}
                submitLabel={profile ? "保存选科修改" : "保存选科与目标"}
              />
            </section>
          </div>
        </div>
      ) : (
        <>
          {profile ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-[var(--p-color-bg-surface)] px-4 py-2.5 text-xs">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">
                <span className="font-medium text-ink">{profile.province} · {profile.mode}</span>
                <span>选考组合 {describeSubjectCombination(profile.subjects)}</span>
                <span>{getAssignmentRule(profile.assignmentRuleId).shortName}</span>
                <span className="tabular">目标总分 {profile.targetTotalScore}</span>
              </div>
              <div className="flex items-center gap-2">
                {!hasRecords ? (
                  <button type="button" className="btn btn-tertiary btn-sm text-xs" onClick={loadDemoExams}>载入演示</button>
                ) : null}
                <button type="button" className="btn btn-ghost btn-sm text-xs" onClick={() => setExamProfileOpen(true)}>修改选科</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-4 py-2.5 text-xs text-ink-2">
              <span>尚未保存选科档案：目前按成绩记录中出现的科目排列；设置选科与目标后可开启目标差距分配。</span>
              <div className="flex gap-2">
                <button type="button" className="btn btn-outline btn-sm text-xs" onClick={loadDemoExams}>载入演示</button>
                <button type="button" className="btn btn-outline btn-sm text-xs" onClick={() => setExamProfileOpen(true)}>设置选科</button>
              </div>
            </div>
          )}

          <div
            className="tab-list"
            role="tablist"
            aria-label="成绩跟踪视图"
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const currentIndex = TABS.findIndex((item) => item.key === activeTab);
              const nextIndex =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? TABS.length - 1
                    : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
              const next = TABS[nextIndex];
              if (!next) return;
              setActiveTab(next.key);
              event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
            }}
          >
            {TABS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active}
                  className="tab-link"
                  onClick={() => setActiveTab(item.key)}
                >
                  <span>{item.label}</span>
                  {item.key === "overview" || item.key === "trend" ? (
                    <span className="text-xs text-ink-3 tabular">{state.examRecords.length}</span>
                  ) : item.key === "subjects" ? (
                    <span className="text-xs text-ink-3 tabular">6</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div role="tabpanel" className="pt-1">
            {activeTab === "overview" ? <OverviewTab onNavigateTab={goTab} /> : null}
            {activeTab === "trend" ? <ScoresTrendTab /> : null}
            {activeTab === "subjects" ? (
              <ScoresSubjectsTab
                series={subjectsSeries}
                selectedSubject={selectedSubject}
                onSelectSubject={(subject) => setSelectedSubject(subject)}
              />
            ) : null}
            {activeTab === "insights" ? (
              <ScoresInsightsTab onNavigateTab={(tab, subject) => goTab(tab, subject)} />
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

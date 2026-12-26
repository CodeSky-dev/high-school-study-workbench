"use client";

import {
  BookOpen,
  CalendarBlank,
  ChartLineUp,
  CloudCheck,
  CloudSlash,
  Command,
  House,
  ListChecks,
  Moon,
  Plus,
  Sun,
  MapTrifold,
  Target,
  Timer,
  type Icon,
} from "@phosphor-icons/react";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { toDateKey } from "@study/core";
import { useStudy, type ViewKey } from "./study-provider";
import { TodayView } from "./today-view";
import { PlannerView } from "./planner-view";
import { TasksView } from "./tasks-view";
import { FocusView, MiniTimerPill } from "./focus-view";
import { MistakesView } from "./mistakes-view";
import { ScheduleView } from "./schedule-view";
import { InsightsView } from "./insights-view";
import { CommandPalette, MistakeModal, ReviewModal, SettingsModal, TaskModal, VIEW_LABELS } from "./modals";

const NAV_ITEMS: { key: ViewKey; label: string; icon: Icon }[] = [
  { key: "today", label: "今日驾驶舱", icon: House },
  { key: "planner", label: "目标周计划", icon: MapTrifold },
  { key: "tasks", label: "学习任务", icon: ListChecks },
  { key: "focus", label: "专注计时", icon: Timer },
  { key: "mistakes", label: "错题本", icon: BookOpen },
  { key: "schedule", label: "课程表", icon: CalendarBlank },
  { key: "insights", label: "学情复盘", icon: ChartLineUp },
];

function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 rounded-2xl">
      <rect width="64" height="64" rx="16" fill="#1f4d3f" />
      <path d="M19 20h18a8 8 0 0 1 8 8v20H27a8 8 0 0 0-8-8V20Z" fill="none" stroke="#f4f1e8" strokeWidth="4" strokeLinejoin="round" />
      <path d="M19 40a8 8 0 0 1 8-8" fill="none" stroke="#e59a7e" strokeWidth="4" strokeLinecap="round" />
      <circle cx="43" cy="21" r="4" fill="#e59a7e" />
    </svg>
  );
}

function SyncIndicator() {
  const { syncStatus, cloudEnabled } = useStudy();
  const map = {
    local: { icon: CloudCheck, label: "本地已保存", tone: "text-ink-3" },
    syncing: { icon: CloudCheck, label: "同步中…", tone: "text-brand" },
    synced: { icon: CloudCheck, label: "云端已同步", tone: "text-brand" },
    offline: { icon: CloudSlash, label: "未登录云端", tone: "text-ink-3" },
    error: { icon: CloudSlash, label: "同步稍后重试", tone: "text-accent" },
  } as const;
  const item = map[syncStatus];
  const IconComp = item.icon;
  return (
    <span className={`hidden items-center gap-1.5 text-xs sm:inline-flex ${item.tone}`} title={cloudEnabled ? "数据保存在本地并自动同步到 Neon Postgres" : "数据保存在当前浏览器本地存储"}>
      <IconComp size={15} /> {item.label}
    </span>
  );
}

function AuthBlock({ clerkEnabled }: { clerkEnabled: boolean }) {
  const { setSettingsOpen } = useStudy();
  if (clerkEnabled) {
    return (
      <div className="rounded-xl border border-line bg-paper p-3">
        <Show when="signed-in">
          <div className="flex items-center gap-2.5">
            <UserButton />
            <div>
              <p className="text-xs font-semibold text-ink">云端账号</p>
              <p className="text-[11px] text-ink-3">错题与专注自动同步</p>
            </div>
          </div>
        </Show>
        <Show when="signed-out">
          <p className="text-xs font-semibold text-ink">登录以开启同步</p>
          <p className="mt-0.5 text-[11px] text-ink-3">当前修改已安全保存在本地</p>
          <div className="mt-2.5 flex gap-1.5">
            <SignInButton mode="modal">
              <button type="button" className="btn btn-outline flex-1 px-2 text-xs">登录</button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button type="button" className="btn btn-primary flex-1 px-2 text-xs">注册</button>
            </SignUpButton>
          </div>
        </Show>
      </div>
    );
  }
  return (
    <button type="button" className="w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-left transition hover:border-line-strong" onClick={() => setSettingsOpen(true)}>
      <p className="text-xs font-semibold text-ink">本地演示模式</p>
      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-3">配置 Clerk + Neon 开启登录同步</p>
    </button>
  );
}

export function AppShell() {
  const { view, setView, state, theme, toggleTheme, setEditingTask, setPaletteOpen, clerkEnabled } = useStudy();
  const todayKey = toDateKey(new Date());
  const daysLeft = Math.max(0, Math.round((new Date(`${state.profile.examDate}T12:00:00`).getTime() - new Date(`${todayKey}T12:00:00`).getTime()) / 86_400_000));
  const dueMistakeCount = state.mistakes.filter((m) => m.nextReviewDate <= todayKey && m.mastery < 3).length;

  return (
    <div className="min-h-[100dvh]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-line bg-[var(--surface)] lg:flex" aria-label="主导航">
        <div className="flex items-center gap-3 px-5 pb-5 pt-6">
          <BrandMark />
          <div>
            <p className="text-[17px] font-bold tracking-tight">笃学 Desk</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-3">STUDY WORKBENCH</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV_ITEMS.map((item) => {
            const ItemIcon = item.icon;
            return (
              <button key={item.key} type="button" data-active={view === item.key} className="nav-item" onClick={() => setView(item.key)}>
                <ItemIcon size={19} weight={view === item.key ? "fill" : "regular"} />
                <span className="flex-1">{item.label}</span>
                {item.key === "mistakes" && dueMistakeCount > 0 ? (
                  <span className="rounded-full bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white tabular">{dueMistakeCount}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 p-4">
          <button
            type="button"
            onClick={() => setView("planner")}
            className="w-full rounded-2xl border border-line bg-brand-soft/70 p-4 text-left transition hover:border-brand/40"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-brand">
              <Target size={14} /> {state.profile.examName}
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-mono text-3xl font-bold text-ink tabular">{daysLeft}</span>
              <span className="text-xs text-ink-2">天后开考</span>
            </div>
            <p className="mt-1 truncate text-xs text-ink-3">{state.profile.targetUniversity || "设定你的目标院校"}</p>
          </button>

          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-outline flex-1 text-xs" onClick={toggleTheme} aria-label={theme === "dark" ? "切换到浅色模式" : "切换到夜自习深色模式"}>
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              {theme === "dark" ? "暖纸模式" : "夜自习模式"}
            </button>
          </div>

          <AuthBlock clerkEnabled={clerkEnabled} />
        </div>
      </aside>

      {/* Main area */}
      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-md">
          <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div className="lg:hidden">
                <BrandMark size={34} />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">{VIEW_LABELS[view] === "今日" ? "今日驾驶舱" : NAV_ITEMS.find((n) => n.key === view)?.label ?? "学习工作台"}</h1>
                <p className="hidden text-xs text-ink-3 sm:block" suppressHydrationWarning>
                  {new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" })} · {state.profile.grade}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <MiniTimerPill />
              <SyncIndicator />
              <button type="button" className="btn btn-outline hidden min-h-[40px] sm:inline-flex" onClick={() => setPaletteOpen(true)} aria-label="打开快速指令面板">
                快速指令 <kbd className="ml-1 rounded bg-surface-muted px-1 font-mono text-[10px]">⌘K</kbd>
              </button>
              <button type="button" className="btn btn-ghost min-h-[40px] min-w-[40px] p-2 sm:hidden" onClick={() => setPaletteOpen(true)} aria-label="打开快速指令">
                <Command size={19} />
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setEditingTask(null)}>
                <Plus size={16} weight="bold" /> <span className="hidden sm:inline">记任务</span>
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-[1380px] px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-10" tabIndex={-1}>
          {view === "today" ? <TodayView /> : null}
          {view === "planner" ? <PlannerView /> : null}
          {view === "tasks" ? <TasksView /> : null}
          {view === "focus" ? <FocusView /> : null}
          {view === "mistakes" ? <MistakesView /> : null}
          {view === "schedule" ? <ScheduleView /> : null}
          {view === "insights" ? <InsightsView /> : null}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-7 border-t border-line bg-[color-mix(in_srgb,var(--surface-elevated)_95%,transparent)] backdrop-blur-md lg:hidden" aria-label="移动端底部导航">
        {NAV_ITEMS.map((item) => {
          const ItemIcon = item.icon;
          const shortLabels: Record<ViewKey, string> = { today: "今日", planner: "计划", tasks: "任务", focus: "专注", mistakes: "错题", schedule: "课表", insights: "复盘" };
          const shortLabel = shortLabels[item.key];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setView(item.key)}
              aria-current={view === item.key ? "page" : undefined}
              className={`flex min-h-[62px] flex-col items-center justify-center gap-1 text-[11px] ${view === item.key ? "font-bold text-brand" : "text-ink-3"}`}
            >
              <ItemIcon size={20} weight={view === item.key ? "fill" : "regular"} />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <TaskModal />
      <MistakeModal />
      <ReviewModal />
      <SettingsModal />
      <CommandPalette />
    </div>
  );
}

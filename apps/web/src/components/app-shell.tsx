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
import { CommandPalette, MistakeModal, ReviewModal, SettingsModal, TaskModal } from "./modals";
import { BrandMark } from "./ui";

const NAV_ITEMS: { key: ViewKey; label: string; shortLabel: string; code: string; icon: Icon }[] = [
  { key: "today", label: "今日驾驶舱", shortLabel: "今日", code: "01", icon: House },
  { key: "planner", label: "目标周计划", shortLabel: "计划", code: "02", icon: MapTrifold },
  { key: "tasks", label: "学习任务", shortLabel: "任务", code: "03", icon: ListChecks },
  { key: "focus", label: "专注计时", shortLabel: "专注", code: "04", icon: Timer },
  { key: "mistakes", label: "错题本", shortLabel: "错题", code: "05", icon: BookOpen },
  { key: "schedule", label: "课程表", shortLabel: "课表", code: "06", icon: CalendarBlank },
  { key: "insights", label: "学情复盘", shortLabel: "复盘", code: "07", icon: ChartLineUp },
];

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
    <span
      className={`hidden items-center gap-1.5 font-mono text-[11px] xl:inline-flex ${item.tone}`}
      title={cloudEnabled ? "数据保存在本地并自动同步到 Neon Postgres" : "数据保存在当前浏览器本地存储"}
    >
      <span className="h-1.5 w-1.5 bg-current" aria-hidden="true" />
      <IconComp size={14} /> {item.label}
    </span>
  );
}

function AuthBlock({ clerkEnabled }: { clerkEnabled: boolean }) {
  const { setSettingsOpen } = useStudy();
  if (clerkEnabled) {
    return (
      <div className="border-t border-line pt-3">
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
    <button
      type="button"
      className="group w-full border-t border-line pt-3 text-left"
      onClick={() => setSettingsOpen(true)}
    >
      <span className="flex items-center justify-between text-xs font-semibold text-ink group-hover:text-brand">
        本地演示模式
        <span className="font-mono text-[10px] font-normal text-ink-3">LOCAL</span>
      </span>
      <span className="mt-1 block text-[11px] leading-relaxed text-ink-3">配置 Clerk + Neon 开启登录同步 →</span>
    </button>
  );
}

export function AppShell() {
  const { view, setView, state, theme, toggleTheme, setEditingTask, setPaletteOpen, clerkEnabled } = useStudy();
  const now = new Date();
  const todayKey = toDateKey(now);
  const daysLeft = Math.max(0, Math.round((new Date(`${state.profile.examDate}T12:00:00`).getTime() - new Date(`${todayKey}T12:00:00`).getTime()) / 86_400_000));
  const dueMistakeCount = state.mistakes.filter((m) => m.nextReviewDate <= todayKey && m.mastery < 3).length;
  const activeNav = NAV_ITEMS.find((n) => n.key === view) ?? { key: "today", label: "今日驾驶舱", shortLabel: "今日", code: "01", icon: House };
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000) + 1;

  return (
    <div className="min-h-[100dvh]">
      {/* Desktop spine — 年鉴书脊 */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-line-strong bg-[var(--surface)] lg:flex" aria-label="主导航">
        <div className="px-6 pb-5 pt-6">
          <div className="flex items-center gap-3">
            <BrandMark size={42} />
            <div>
              <p className="font-display text-[34px] font-semibold leading-none tracking-[0.04em] text-ink">笃学</p>
              <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.22em] text-ink-3">Meridian Almanac</p>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between border-y border-line py-1.5 font-mono text-[10px] tracking-[0.12em] text-ink-3">
            <span>VOL. {now.getFullYear()}</span>
            <span>NO. {String(dayOfYear).padStart(3, "0")}</span>
          </div>
        </div>

        <p className="kicker px-6 pb-2 text-[10px]">Contents · 目录索引</p>
        <nav className="flex-1 space-y-0.5 px-3" aria-label="工作台章节">
          {NAV_ITEMS.map((item) => {
            const ItemIcon = item.icon;
            return (
              <button key={item.key} type="button" data-active={view === item.key} className="nav-item" onClick={() => setView(item.key)}>
                <span className="w-4 font-mono text-[10px] opacity-65 tabular">{item.code}</span>
                <ItemIcon size={17} weight={view === item.key ? "fill" : "regular"} />
                <span className="flex-1">{item.label}</span>
                {item.key === "mistakes" && dueMistakeCount > 0 ? (
                  <span className="rounded-full bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[var(--on-accent)] tabular">{dueMistakeCount}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="space-y-4 px-5 pb-5 pt-3">
          <button
            type="button"
            onClick={() => setView("planner")}
            className="group w-full border-t border-line-strong pt-3 text-left"
          >
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-brand">
              <Target size={13} /> {state.profile.examName}
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="serif-num text-[58px] leading-none text-ink transition-colors group-hover:text-brand">{daysLeft}</span>
              <span className="text-xs font-medium text-ink-2">天后开考</span>
            </div>
            <p className="mt-1.5 truncate text-xs text-ink-3">{state.profile.targetUniversity || "设定你的目标院校"} →</p>
          </button>

          <button
            type="button"
            className="btn btn-outline w-full text-xs"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "切换到白昼制图浅色模式" : "切换到子夜观测深色模式"}
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            {theme === "dark" ? "白昼制图模式" : "子夜观测模式"}
          </button>

          <AuthBlock clerkEnabled={clerkEnabled} />
        </div>
      </aside>

      {/* Main area */}
      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-30 border-b border-line-strong bg-[var(--bg)]">
          <div className="mx-auto flex max-w-[1420px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-9">
            <div className="flex min-w-0 items-center gap-3">
              <div className="lg:hidden">
                <BrandMark size={36} />
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2.5">
                  <h1 className="truncate font-display text-[26px] font-semibold leading-tight tracking-[0.01em] text-ink sm:text-[30px]">
                    {view === "today" ? "今日驾驶舱" : activeNav.label}
                  </h1>
                  <span className="hidden font-mono text-[10px] tracking-[0.18em] text-accent sm:inline">§ {activeNav.code}</span>
                </div>
                <p className="mt-0.5 hidden font-mono text-[10px] tracking-wide text-ink-3 sm:block" suppressHydrationWarning>
                  {now.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" })} · {state.profile.grade}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <MiniTimerPill />
              <SyncIndicator />
              <button type="button" className="btn btn-outline hidden min-h-[40px] text-xs sm:inline-flex" onClick={() => setPaletteOpen(true)} aria-label="打开快速指令面板">
                <Command size={14} /> 快速指令 <kbd className="ml-0.5 rounded-md border border-line bg-surface px-1.5 font-mono text-[10px] text-ink-3">⌘K</kbd>
              </button>
              <button type="button" className="btn btn-ghost min-h-[40px] min-w-[40px] !p-0 sm:hidden" onClick={() => setPaletteOpen(true)} aria-label="打开快速指令">
                <Command size={19} />
              </button>
              <button type="button" className="btn btn-primary min-h-[40px]" onClick={() => setEditingTask(null)}>
                <Plus size={16} weight="bold" /> <span className="hidden sm:inline">记任务</span>
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-[1420px] px-4 pb-28 pt-6 sm:px-6 lg:px-9 lg:pb-12" tabIndex={-1}>
          {view === "today" ? <TodayView /> : null}
          {view === "planner" ? <PlannerView /> : null}
          {view === "tasks" ? <TasksView /> : null}
          {view === "focus" ? <FocusView /> : null}
          {view === "mistakes" ? <MistakesView /> : null}
          {view === "schedule" ? <ScheduleView /> : null}
          {view === "insights" ? <InsightsView /> : null}
        </main>
      </div>

      {/* Mobile bottom index bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-7 border-t border-line-strong bg-paper lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="移动端底部导航"
      >
        {NAV_ITEMS.map((item) => {
          const ItemIcon = item.icon;
          const active = view === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setView(item.key)}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[62px] flex-col items-center justify-center gap-1 text-[11px] transition-colors ${active ? "bg-brand-soft/70 font-bold text-brand" : "text-ink-3"}`}
            >
              {active ? <span className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-brand" aria-hidden="true" /> : null}
              <ItemIcon size={19} weight={active ? "fill" : "regular"} />
              <span>{item.shortLabel}</span>
              {item.key === "mistakes" && dueMistakeCount > 0 ? (
                <span className="absolute right-2.5 top-2.5 h-1.5 w-1.5 bg-accent" aria-hidden="true" />
              ) : null}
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

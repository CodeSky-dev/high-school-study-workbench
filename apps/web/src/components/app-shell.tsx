"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Book,
  Calendar,
  ChartLine,
  Checkmark,
  Close,
  CloudOffline,
  Home,
  ListChecked,
  Menu,
  Moon,
  Grid,
  Renew,
  Search,
  Settings,
  Sun,
  Target,
  Timer,
  UserAvatar,
  WarningFilled,
  type CarbonIconType,
} from "@carbon/icons-react";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { toDateKey } from "@study/core";
import { useStudy, type ViewKey } from "./study-provider";
import { TodayView } from "./today-view";
import { PlannerView } from "./planner-view";
import { TasksView } from "./tasks-view";
import { FocusView, MiniTimerIndicator } from "./focus-view";
import { MistakesView } from "./mistakes-view";
import { ScheduleView } from "./schedule-view";
import { InsightsView } from "./insights-view";
import { CommandPalette, MistakeModal, ReviewModal, SettingsModal, TaskModal } from "./modals";
import { BrandMark } from "./ui";

interface NavItem {
  key: ViewKey;
  label: string;
  shortLabel: string;
  icon: CarbonIconType;
}

export const NAV_ITEMS: NavItem[] = [
  { key: "today", label: "今日概览", shortLabel: "今日", icon: Home },
  { key: "planner", label: "周计划", shortLabel: "计划", icon: Target },
  { key: "tasks", label: "学习任务", shortLabel: "任务", icon: ListChecked },
  { key: "focus", label: "专注计时", shortLabel: "专注", icon: Timer },
  { key: "mistakes", label: "错题本", shortLabel: "错题", icon: Book },
  { key: "schedule", label: "课程表", shortLabel: "课表", icon: Calendar },
  { key: "insights", label: "学习分析", shortLabel: "分析", icon: ChartLine },
];

function SyncIndicator() {
  const { syncStatus, cloudEnabled, syncNow } = useStudy();

  if (syncStatus === "error") {
    return (
      <button
        type="button"
        onClick={() => void syncNow()}
        className="shell-action shell-action-wide text-xs text-[#ff8389]"
        title="云同步未完成，点击重试（本机数据已保存）"
      >
        <WarningFilled size={16} aria-hidden="true" />
        <span className="hidden xl:inline">同步失败 · 重试</span>
      </button>
    );
  }

  const map = {
    local: { icon: Checkmark, label: "已保存到本机", title: "更改会自动保存在当前浏览器" },
    syncing: { icon: Renew, label: "正在同步", title: "正在将更改同步到账号" },
    synced: { icon: Checkmark, label: "已同步", title: "本机与云端数据一致" },
    offline: { icon: CloudOffline, label: "仅保存在本机", title: "当前未连接云端，更改已保存在本机" },
  } as const;
  const item = map[syncStatus];
  const IconComp = item.icon;

  return (
    <span
      className="hidden h-12 items-center gap-1.5 px-3 text-xs text-[var(--shell-muted)] xl:inline-flex"
      title={cloudEnabled ? item.title : "数据保存在当前浏览器本地存储"}
    >
      <IconComp size={15} aria-hidden="true" />
      <span>{item.label}</span>
    </span>
  );
}

function AuthBlock({ clerkEnabled }: { clerkEnabled: boolean }) {
  const { setSettingsOpen, cloudEnabled } = useStudy();
  if (clerkEnabled) {
    return (
      <div>
        <Show when="signed-in">
          <div className="flex items-center gap-3">
            <UserButton />
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">账号已登录</p>
              <p className="text-xs text-ink-3">{cloudEnabled ? "学习数据自动同步" : "数据保存在本机"}</p>
            </div>
          </div>
        </Show>
        <Show when="signed-out">
          <p className="flex items-center gap-2 text-sm font-medium text-ink">
            <UserAvatar size={16} aria-hidden="true" /> 多设备同步
          </p>
          <p className="mt-1 text-xs leading-5 text-ink-2">登录后同步任务、错题与专注记录</p>
          <div className="mt-3 flex gap-2">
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
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-ink">存储方式：本机</span>
        <span className="text-ink-3">自动保存</span>
      </div>
      <button type="button" className="btn btn-ghost -ml-3 mt-2 px-3 text-xs" onClick={() => setSettingsOpen(true)}>
        备份与数据管理 <ArrowRight size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

function ExamSummary({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { state, setSettingsOpen } = useStudy();
  const todayKey = toDateKey(new Date());
  const daysLeft = Math.max(
    0,
    Math.round(
      (new Date(`${state.profile.examDate}T12:00:00`).getTime() - new Date(`${todayKey}T12:00:00`).getTime()) / 86_400_000,
    ),
  );

  const open = () => {
    onOpenSettings?.();
    setSettingsOpen(true);
  };

  return (
    <div className="border-t border-line px-4 py-4">
      <p className="text-xs font-medium text-ink-2">{state.profile.examName}</p>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="data-num text-[40px] leading-none text-ink">{daysLeft}</span>
        <span className="text-xs text-ink-2">天后考试</span>
      </div>
      <p className="mt-2 truncate text-xs text-ink-3">
        {state.profile.targetUniversity ? `目标：${state.profile.targetUniversity}` : "未设置目标院校"}
      </p>
      <button type="button" className="btn btn-ghost -ml-3 mt-2 px-3 text-xs" onClick={open}>
        修改目标 <ArrowRight size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export function AppShell() {
  const {
    view,
    setView,
    state,
    theme,
    toggleTheme,
    setPaletteOpen,
    setSettingsOpen,
    clerkEnabled,
  } = useStudy();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const todayKey = toDateKey(new Date());
  const dueMistakeCount = state.mistakes.filter((m) => m.nextReviewDate <= todayKey && m.mastery < 3).length;
  const activeNav = NAV_ITEMS.find((item) => item.key === view) ?? NAV_ITEMS[0]!;

  useEffect(() => {
    if (view !== "focus") document.title = `${activeNav.label} · 笃学`;
  }, [view, activeNav.label]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerRef.current?.querySelector<HTMLElement>("button")?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileNavOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]"),
      ).filter((element) => element.getClientRects().length > 0);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileNavOpen]);

  const selectView = (key: ViewKey) => {
    setView(key);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-[100dvh] pt-12">
      {/* Carbon UI Shell global header — fixed Gray 100 */}
      <header className="shell-header fixed inset-x-0 top-0 z-40 h-12">
        <div className="flex h-12 items-center justify-between">
          <div className="flex h-12 min-w-0 items-center lg:w-64 lg:border-r lg:border-[var(--shell-line)]">
            <button
              ref={menuButtonRef}
              type="button"
              className="shell-action lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="打开功能导航"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-navigation"
            >
              <Menu size={22} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => selectView("today")}
              className="flex h-12 min-w-0 items-center gap-2.5 px-3 text-left lg:w-full lg:px-4"
              aria-label="笃学首页"
            >
              <BrandMark size={24} />
              <span className="text-base font-semibold tracking-[0.04em] text-[var(--shell-ink)]">笃学</span>
              <span className="mx-1 hidden h-4 w-px bg-[var(--shell-line)] sm:block" aria-hidden="true" />
              <span className="hidden text-xs text-[var(--shell-muted)] sm:block">学习工作台</span>
            </button>
          </div>

          <div className="flex h-12 items-center">
            <MiniTimerIndicator />
            <SyncIndicator />
            <button
              type="button"
              className="shell-action shell-action-wide"
              onClick={() => setPaletteOpen(true)}
              aria-label="搜索任务或打开快捷操作"
              title="搜索与快捷操作（Ctrl+K / ⌘K）"
            >
              <Search size={18} aria-hidden="true" />
              <span className="hidden text-xs 2xl:inline">搜索</span>
            </button>
            <button
              type="button"
              className="shell-action"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
              title={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
            >
              {theme === "dark" ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="shell-action"
              onClick={() => setSettingsOpen(true)}
              aria-label="打开设置与数据备份"
              title="设置与数据备份"
            >
              <Settings size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Carbon SideNav */}
      <aside
        className="fixed bottom-0 left-0 top-12 z-30 hidden w-64 flex-col border-r border-line bg-[var(--surface-elevated)] lg:flex"
        aria-label="主导航"
      >
        <p className="px-4 pb-2 pt-5 text-xs font-semibold text-ink-2">功能导航</p>
        <nav className="space-y-0.5" aria-label="工作台功能">
          {NAV_ITEMS.map((item) => {
            const ItemIcon = item.icon;
            const active = view === item.key;
            return (
              <button
                key={item.key}
                type="button"
                data-active={active}
                className="nav-item"
                onClick={() => setView(item.key)}
                aria-current={active ? "page" : undefined}
              >
                <ItemIcon size={16} aria-hidden="true" className="shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.key === "mistakes" && dueMistakeCount > 0 ? (
                  <span className="tag tag-red">{dueMistakeCount}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto">
          <ExamSummary />
          <div className="border-t border-line px-4 py-4">
            <AuthBlock clerkEnabled={clerkEnabled} />
          </div>
        </div>
      </aside>

      {/* Mobile slide-out navigation */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 h-full w-full cursor-default bg-black/50"
            onClick={() => setMobileNavOpen(false)}
            aria-label="关闭功能导航"
          />
          <div
            id="mobile-navigation"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="功能导航"
            className="relative flex h-full w-[min(320px,86vw)] flex-col overflow-y-auto border-r border-line bg-[var(--surface-elevated)]"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
              <span className="flex items-center gap-2.5 text-base font-semibold text-ink">
                <BrandMark size={24} /> 笃学学习工作台
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-icon text-ink"
                onClick={() => setMobileNavOpen(false)}
                aria-label="关闭功能导航"
              >
                <Close size={20} aria-hidden="true" />
              </button>
            </div>
            <nav className="py-3" aria-label="移动端全部功能">
              {NAV_ITEMS.map((item) => {
                const ItemIcon = item.icon;
                const active = view === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    data-active={active}
                    className="nav-item !min-h-[44px]"
                    onClick={() => selectView(item.key)}
                    aria-current={active ? "page" : undefined}
                  >
                    <ItemIcon size={18} aria-hidden="true" className="shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {item.key === "mistakes" && dueMistakeCount > 0 ? (
                      <span className="tag tag-red">{dueMistakeCount}</span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
            <ExamSummary onOpenSettings={() => setMobileNavOpen(false)} />
            <div className="border-t border-line px-4 py-4">
              <AuthBlock clerkEnabled={clerkEnabled} />
            </div>
          </div>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <main id="main-content" className="mx-auto max-w-[1584px] px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12" tabIndex={-1}>
          {view === "today" ? <TodayView /> : null}
          {view === "planner" ? <PlannerView /> : null}
          {view === "tasks" ? <TasksView /> : null}
          {view === "focus" ? <FocusView /> : null}
          {view === "mistakes" ? <MistakesView /> : null}
          {view === "schedule" ? <ScheduleView /> : null}
          {view === "insights" ? <InsightsView /> : null}
        </main>
      </div>

      {/* Mobile bottom bar: 4 primary destinations + full navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-[var(--surface-elevated)] lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="移动端快捷导航"
      >
        {NAV_ITEMS.filter((item) => ["today", "tasks", "focus", "mistakes"].includes(item.key)).map((item) => {
          const ItemIcon = item.icon;
          const active = view === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => selectView(item.key)}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-xs ${active ? "font-semibold text-brand-ink" : "text-ink-2"}`}
            >
              {active ? <span className="absolute inset-x-0 top-0 h-0.5 bg-[var(--brand)]" aria-hidden="true" /> : null}
              <span className="relative">
                <ItemIcon size={20} aria-hidden="true" />
                {item.key === "mistakes" && dueMistakeCount > 0 ? (
                  <span
                    className="absolute -right-3 -top-1.5 flex h-4 min-w-4 items-center justify-center bg-[#da1e28] px-1 text-[10px] font-semibold leading-none text-white"
                    aria-label={`${dueMistakeCount} 道错题待复习`}
                  >
                    {dueMistakeCount}
                  </span>
                ) : null}
              </span>
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-xs ${["planner", "schedule", "insights"].includes(view) ? "font-semibold text-brand-ink" : "text-ink-2"}`}
          aria-label="打开全部功能"
        >
          {["planner", "schedule", "insights"].includes(view) ? (
            <span className="absolute inset-x-0 top-0 h-0.5 bg-[var(--brand)]" aria-hidden="true" />
          ) : null}
          <Grid size={20} aria-hidden="true" />
          <span>更多</span>
        </button>
      </nav>

      <TaskModal />
      <MistakeModal />
      <ReviewModal />
      <SettingsModal />
      <CommandPalette />
    </div>
  );
}

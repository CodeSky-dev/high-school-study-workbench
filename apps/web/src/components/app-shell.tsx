"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  Award,
  Book,
  Calendar,
  ChartLine,
  Checkmark,
  ChevronRight,
  Close,
  CloudOffline,
  Home,
  ListChecked,
  Menu,
  Moon,
  Grid,
  Gauge,
  Layers,
  Renew,
  Search,
  Settings,
  Stamp,
  Sun,
  Target,
  Timer,
  UserAvatar,
  WarningFilled,
  type LucideIcon,
} from "@/components/icons";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { daysBetween, toDateKey } from "@study/core";
import { useStudy, type ViewKey } from "./study-provider";
import { TodayView } from "./today-view";
import { PlannerView } from "./planner-view";
import { TasksView } from "./tasks-view";
import { FocusView, MiniTimerIndicator } from "./focus-view";
import { MistakesView } from "./mistakes-view";
import { ScheduleView } from "./schedule-view";
import { InsightsView } from "./insights-view";
import { DecomposeView } from "./decompose-view";
import { PaceView } from "./pace-view";
import { ScoresView } from "./scores/scores-view";
import { ExamFormModal } from "./scores/exam-form-modal";
import { ExamDetailModal } from "./scores/exam-detail-modal";
import { ExamProfileModal } from "./scores/exam-profile-modal";
import { GradeCalculatorModal } from "./scores/grade-calculator-modal";
import { CommandPalette, MistakeModal, ReviewModal, SettingsModal, TaskModal } from "./modals";
import { MilestonesModal } from "./milestones-modal";
import { BrandMark } from "./ui";
import { tapHaptic } from "@/lib/mobile-motion";

interface NavItem {
  key: ViewKey;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { key: "today", label: "今日概览", shortLabel: "今日", icon: Home },
  { key: "planner", label: "周计划", shortLabel: "计划", icon: Target },
  { key: "tasks", label: "学习任务", shortLabel: "任务", icon: ListChecked },
  { key: "decompose", label: "任务拆解", shortLabel: "拆解", icon: Layers },
  { key: "focus", label: "专注计时", shortLabel: "专注", icon: Timer },
  { key: "pace", label: "配时训练", shortLabel: "配时", icon: Gauge },
  { key: "mistakes", label: "错题本", shortLabel: "错题", icon: Book },
  { key: "scores", label: "成绩跟踪", shortLabel: "成绩", icon: Award },
  { key: "schedule", label: "课程表", shortLabel: "课表", icon: Calendar },
  { key: "insights", label: "学习分析", shortLabel: "分析", icon: ChartLine },
];

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const subscribeNoop = () => () => {};
const readIsApplePlatform = () => /Mac|iPhone|iPad|iPod/i.test(navigator.platform);
const readServerIsApplePlatform = () => true;

const NAV_GROUPS: { label: string; keys: ViewKey[] }[] = [
  { label: "今日与安排", keys: ["today", "planner", "tasks", "decompose", "schedule"] },
  { label: "专注与复盘", keys: ["focus", "pace", "mistakes", "scores", "insights"] },
];

function SyncIndicator() {
  const { syncStatus, cloudEnabled, syncNow } = useStudy();

  if (syncStatus === "error") {
    return (
      <button
        type="button"
        onClick={() => void syncNow()}
        className="shell-action shell-action-wide text-xs text-[var(--p-color-shell-danger)]"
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
      className="hidden h-10 items-center gap-1.5 px-2.5 text-xs text-[var(--p-color-shell-muted)] xl:inline-flex"
      title={cloudEnabled ? item.title : "数据保存在当前浏览器本地存储"}
    >
      <IconComp size={15} aria-hidden="true" />
      <span>{item.label}</span>
    </span>
  );
}

function AuthBlock({ clerkEnabled }: { clerkEnabled: boolean }) {
  const { setSettingsOpen, cloudEnabled, milestones, setMilestonesOpen } = useStudy();
  const earnedMilestones = milestones.filter((item) => item.earned).length;
  if (clerkEnabled) {
    return (
      <div className="rounded-lg border border-line bg-[var(--p-color-bg-surface)] px-2.5 py-2">
        <Show when="signed-in">
          <div className="flex items-center gap-2.5">
            <UserButton />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-ink">账号已登录</p>
              <p className="truncate text-xs text-ink-3">{cloudEnabled ? "学习数据自动同步" : "数据保存在本机"}</p>
            </div>
          </div>
        </Show>
        <Show when="signed-out">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
            <UserAvatar size={15} aria-hidden="true" /> 多设备同步
          </p>
          <p className="mt-1 text-xs leading-5 text-ink-2">登录后同步任务、错题与专注记录</p>
          <div className="mt-2 flex gap-2">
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
    <div className="rounded-lg border border-line bg-[var(--p-color-bg-surface)] px-2.5 py-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-ink">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--p-color-bg-fill-success)]" aria-hidden="true" />
          本机存储
        </span>
        <span className="text-ink-3">自动保存</span>
      </div>
      <button
        type="button"
        className="mt-1 flex w-full items-center justify-between gap-2 rounded-md py-1 text-xs text-ink-2 transition-colors hover:text-ink"
        onClick={() => setSettingsOpen(true)}
      >
        备份与数据管理 <ChevronRight size={14} aria-hidden="true" className="text-ink-3" />
      </button>
      <button
        type="button"
        className="mt-0.5 flex min-h-[28px] w-full items-center justify-between gap-2 rounded-md text-xs text-ink-2 transition-colors hover:text-ink"
        onClick={() => setMilestonesOpen(true)}
        title="查看学习印记"
      >
        <span className="flex items-center gap-1.5">
          <Stamp size={14} aria-hidden="true" className="text-ink-3" />
          学习印记
        </span>
        <span className="flex items-center gap-1 text-ink-3 tabular">
          {earnedMilestones}/{milestones.length}
          <ChevronRight size={14} aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}

function ExamSummary({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { state, now, openSettings } = useStudy();
  const todayKey = toDateKey(now);
  const daysLeft = Math.max(0, daysBetween(todayKey, state.profile.examDate));
  const examUnset = state.profile.examName === "未设置";

  const open = () => {
    onOpenSettings?.();
    openSettings("p-exam");
  };

  return (
    <div className="border-t border-line p-2">
      <button
        type="button"
        onClick={open}
        className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-[var(--p-color-bg-surface)] px-2.5 py-2 text-left transition-colors hover:bg-surface-hover"
        title="修改考试目标"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--p-color-bg-surface-tertiary)] text-ink-2">
          <Target size={16} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">
            {examUnset ? "设置考试目标" : state.profile.examName}
          </span>
          <span className="block truncate text-xs text-ink-3">
            {examUnset
              ? "填写考试名称与日期"
              : `${daysLeft} 天后 · ${state.profile.targetUniversity ? state.profile.targetUniversity : "未设目标"}`}
          </span>
        </span>
        <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-ink-3" />
      </button>
    </div>
  );
}

export function AppShell() {
  const {
    view,
    setView,
    state,
    now,
    theme,
    toggleTheme,
    setPaletteOpen,
    setSettingsOpen,
    clerkEnabled,
    secretBookmark,
    unlockSecretBookmark,
  } = useStudy();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navScrolled, setNavScrolled] = useState(false);
  const [indicatorX, setIndicatorX] = useState(0);
  const isApplePlatform = useSyncExternalStore(subscribeNoop, readIsApplePlatform, readServerIsApplePlatform);
  const searchShortcut = isApplePlatform ? "⌘K" : "Ctrl K";
  const brandClicksRef = useRef<number[]>([]);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const bottomNavRef = useRef<HTMLElement>(null);
  const todayKey = toDateKey(now);
  const dueMistakeCount = state.mistakes.filter((m) => m.nextReviewDate <= todayKey && m.mastery < 3).length;
  const activeNav = NAV_ITEMS.find((item) => item.key === view) ?? NAV_ITEMS[0]!;

  useEffect(() => {
    if (view !== "focus") document.title = `${activeNav.label} · 笃学`;
  }, [view, activeNav.label]);

  useEffect(() => {
    const onScroll = () => setNavScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useIsomorphicLayoutEffect(() => {
    const nav = bottomNavRef.current;
    if (!nav) return;
    const updateIndicator = () => {
      const active = nav.querySelector<HTMLElement>('[data-active="true"], [aria-current="page"]');
      if (!active) return;
      setIndicatorX(active.offsetLeft + (active.offsetWidth - 40) / 2);
    };
    updateIndicator();
    window.addEventListener("resize", updateIndicator);
    return () => window.removeEventListener("resize", updateIndicator);
  }, [view]);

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
    if (key !== view) tapHaptic();
    setView(key);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-[100dvh] pt-14">
      {/* Polaris top bar — 56px, light paper in light theme, ink in dark */}
      <header className="shell-header fixed inset-x-0 top-0 z-40 h-14">
        <div className="flex h-14 items-center justify-between px-2 sm:px-3">
          <div className="flex h-14 min-w-0 items-center lg:w-64 lg:border-r lg:border-[var(--p-color-shell-line)]">
            <button
              ref={menuButtonRef}
              type="button"
              className="shell-action lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="打开功能导航"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-navigation"
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const nowMs = Date.now();
                brandClicksRef.current = [...brandClicksRef.current.filter((t) => nowMs - t < 2500), nowMs];
                if (brandClicksRef.current.length >= 5) {
                  brandClicksRef.current = [];
                  unlockSecretBookmark();
                }
                selectView("today");
              }}
              className="flex h-10 min-w-0 items-center gap-2 rounded-lg px-2 text-left lg:w-full lg:px-3"
              aria-label="笃学首页"
              title="笃学首页"
            >
              <BrandMark size={26} blossom={secretBookmark} />
              <span className="text-base font-semibold tracking-[0.04em] text-[var(--p-color-shell-ink)]">笃学</span>
              <span className="mx-0.5 hidden h-4 w-px bg-[var(--p-color-shell-line)] sm:block" aria-hidden="true" />
              <span className="hidden text-xs text-[var(--p-color-shell-muted)] sm:block">学习工作台</span>
            </button>
          </div>

          <div className="hidden min-w-0 flex-1 items-center gap-1.5 pl-4 text-sm md:flex">
            <span className="text-[var(--p-color-shell-muted)]">工作空间</span>
            <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-[var(--p-color-shell-muted)]" />
            <span className="truncate font-medium text-[var(--p-color-shell-ink)]">{activeNav.label}</span>
          </div>

          <div className="flex h-14 items-center gap-1">
            <MiniTimerIndicator />
            <SyncIndicator />
            <button
              type="button"
              className="shell-search"
              onClick={() => setPaletteOpen(true)}
              aria-label="搜索任务或打开快捷操作"
              title="搜索与快捷操作（Ctrl+K / ⌘K）"
            >
              <Search size={16} aria-hidden="true" />
              <span className="hidden text-xs md:inline">搜索</span>
              <kbd className="shell-kbd hidden lg:inline-flex" aria-hidden="true">{searchShortcut}</kbd>
            </button>
            <button
              type="button"
              className="shell-action"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
              title={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
            >
              {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="shell-outline ml-1"
              onClick={() => setSettingsOpen(true)}
              aria-label="打开设置与数据备份"
              title="设置与数据备份"
            >
              <Settings size={15} aria-hidden="true" />
              <span className="hidden xl:inline">系统设置</span>
            </button>
          </div>
        </div>
      </header>

      {/* Desktop navigation rail */}
      <aside
        className="rail-frame fixed bottom-0 left-0 top-14 z-30 hidden w-64 flex-col lg:flex"
        aria-label="主导航"
      >
        <nav className="rail-nav mt-1.5 overflow-y-auto px-2 pb-3" aria-label="工作台功能">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-2.5 last:mb-0">
              <p className="px-2 pb-1 pt-1.5 text-xs font-medium text-ink-3">{group.label}</p>
              <div className="space-y-0.5">
                {group.keys.map((key) => {
                  const item = NAV_ITEMS.find((entry) => entry.key === key)!;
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
                      <ItemIcon size={17} aria-hidden="true" className="shrink-0" />
                      <span className="flex-1">{item.label}</span>
                      {item.key === "mistakes" && dueMistakeCount > 0 ? (
                        <span className="tag tag-warning">{dueMistakeCount}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-auto">
          <ExamSummary />
          <div className="border-t border-line p-2">
            <AuthBlock clerkEnabled={clerkEnabled} />
          </div>
        </div>
      </aside>

      {/* Mobile slide-out navigation — light Polaris navigation surface */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 h-full w-full cursor-default bg-[var(--p-color-bg-backdrop)]"
            onClick={() => setMobileNavOpen(false)}
            aria-label="关闭功能导航"
          />
          <div
            id="mobile-navigation"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="功能导航"
            className="mobile-drawer-enter relative flex h-full w-[min(320px,86vw)] flex-col overflow-y-auto rounded-r-2xl border-r border-line bg-[var(--p-color-bg-surface)] shadow-2xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
              <span className="flex items-center gap-2.5 text-base font-semibold text-ink">
                <BrandMark size={26} blossom={secretBookmark} /> 笃学学习工作台
              </span>
              <button
                type="button"
                className="btn btn-tertiary btn-icon text-ink"
                onClick={() => setMobileNavOpen(false)}
                aria-label="关闭功能导航"
              >
                <Close size={20} aria-hidden="true" />
              </button>
            </div>
            <nav className="px-3 py-3" aria-label="移动端全部功能">
              {NAV_GROUPS.map((group, index) => (
                <div key={group.label} className={index > 0 ? "mt-3" : ""}>
                  <p className="px-3 pb-1.5 pt-1 text-xs font-medium text-ink-3">{group.label}</p>
                  <div className="space-y-0.5">
                    {group.keys.map((key) => {
                      const item = NAV_ITEMS.find((entry) => entry.key === key)!;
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
                            <span className="tag tag-warning">{dueMistakeCount}</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <div className="mt-auto">
              <ExamSummary onOpenSettings={() => setMobileNavOpen(false)} />
              <div className="border-t border-line p-2">
                <AuthBlock clerkEnabled={clerkEnabled} />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <main id="main-content" className="mx-auto max-w-[96rem] px-4 pb-20 pt-4 sm:px-5 sm:pt-5 lg:px-6 lg:pb-8" tabIndex={-1}>
          {view === "today" ? <TodayView /> : null}
          {view === "planner" ? <PlannerView /> : null}
          {view === "tasks" ? <TasksView /> : null}
          {view === "decompose" ? <DecomposeView /> : null}
          {view === "focus" ? <FocusView /> : null}
          {view === "pace" ? <PaceView /> : null}
          {view === "mistakes" ? <MistakesView /> : null}
          {view === "scores" ? <ScoresView /> : null}
          {view === "schedule" ? <ScheduleView /> : null}
          {view === "insights" ? <InsightsView /> : null}
        </main>
      </div>

      {/* Mobile bottom bar: 4 primary destinations + full navigation */}
      <nav
        ref={bottomNavRef}
        data-scrolled={navScrolled}
        className="bottom-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-[var(--p-color-bg-surface)] lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="移动端快捷导航"
      >
        <span
          className="bottom-nav-indicator"
          style={{ "--indicator-x": `${indicatorX}px` } as CSSProperties}
          aria-hidden="true"
        />
        {NAV_ITEMS.filter((item) => ["today", "tasks", "focus", "mistakes"].includes(item.key)).map((item) => {
          const ItemIcon = item.icon;
          const active = view === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => selectView(item.key)}
              data-active={active}
              aria-current={active ? "page" : undefined}
              className="bottom-nav-item"
            >
              <span className="bottom-nav-icon relative">
                <ItemIcon size={20} aria-hidden="true" />
                <span className="bottom-nav-dot" aria-hidden="true" />
                {item.key === "mistakes" && dueMistakeCount > 0 ? (
                  <span
                    className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--p-color-bg-fill-critical)] px-1 text-[10px] font-semibold leading-none text-[var(--p-color-text-critical-on-fill)]"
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
          className="bottom-nav-item"
          data-active={!["today", "tasks", "focus", "mistakes"].includes(view)}
          aria-label="打开全部功能"
        >
          <span className="bottom-nav-icon relative">
            <Grid size={20} aria-hidden="true" />
            <span className="bottom-nav-dot" aria-hidden="true" />
          </span>
          <span>更多</span>
        </button>
      </nav>

      <TaskModal />
      <MistakeModal />
      <ReviewModal />
      <SettingsModal />
      <MilestonesModal />
      <ExamFormModal />
      <ExamDetailModal />
      <ExamProfileModal />
      <GradeCalculatorModal />
      <CommandPalette />
    </div>
  );
}

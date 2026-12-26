import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  ArrowUpRight,
  CheckmarkFilled,
  Close,
  Launch,
  Moon,
  PauseFilled,
  PlayFilled,
  Restart,
  Sun,
  Timer,
} from "@carbon/icons-react";
import {
  POMODORO_PRESETS,
  SUBJECTS,
  SUBJECT_META,
  StudyStore,
  createTaskSchema,
  formatTimer,
  getTodayStats,
  sortTasks,
  toDateKey,
  type Subject,
} from "@study/core";

const store = new StudyStore();

function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" shapeRendering="crispEdges" className="shrink-0">
      <rect width="32" height="32" fill="#0f62fe" />
      <path d="M7 8h18v3H7zM7 14.5h11v3H7zM7 21h18v3H7z" fill="#ffffff" />
      <rect x="20" y="14.5" width="5" height="3" fill="#78a9ff" />
    </svg>
  );
}

export default function App() {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [presetId, setPresetId] = useState<(typeof POMODORO_PRESETS)[number]["id"]>("pomodoro");
  const preset = POMODORO_PRESETS.find((p) => p.id === presetId) ?? POMODORO_PRESETS[0];
  const [remaining, setRemaining] = useState<number>(preset.focus);
  const [running, setRunning] = useState(false);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [subject, setSubject] = useState<Subject>("数学");
  const [taskTitle, setTaskTitle] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!running || endsAt === null) return;
    const id = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(next);
      if (next === 0) {
        window.clearInterval(id);
        setRunning(false);
        setEndsAt(null);
        const minutes = Math.round(preset.focus / 60);
        store.logFocusSession({ subject, minutes, mode: preset.mode, taskId: null });
        setRemaining(preset.focus);
        setToast(`已完成 ${minutes} 分钟专注，记录已保存`);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [running, endsAt, preset.focus, preset.mode, subject]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const todayStats = getTodayStats(state, toDateKey(new Date()));
  const openTasks = useMemo(
    () => sortTasks(state.tasks.filter((t) => !t.completed), toDateKey(new Date())).slice(0, 5),
    [state.tasks],
  );
  const progress = ((preset.focus - remaining) / preset.focus) * 100;

  const selectPreset = (id: string) => {
    const next = POMODORO_PRESETS.find((p) => p.id === id) ?? preset;
    setPresetId(next.id);
    setRunning(false);
    setEndsAt(null);
    setRemaining(next.focus);
  };

  const toggleTimer = () => {
    if (running) {
      const left = endsAt ? Math.max(1, Math.ceil((endsAt - Date.now()) / 1000)) : remaining;
      setRemaining(left);
      setRunning(false);
      setEndsAt(null);
    } else {
      setEndsAt(Date.now() + remaining * 1000);
      setRunning(true);
    }
  };

  const resetTimer = () => {
    setRunning(false);
    setEndsAt(null);
    setRemaining(preset.focus);
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("daxue.desk.theme", next);
    } catch {
      // Ignore storage quota or privacy restrictions
    }
  };

  const addQuickTask = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createTaskSchema.safeParse({
      title: taskTitle,
      subject,
      dueDate: toDateKey(new Date()),
      priority: "medium",
      kind: "homework",
      estimatedPomodoros: 2,
    });
    if (!parsed.success) {
      setFieldError("请输入 1–120 个字符的任务名称");
      return;
    }
    setFieldError("");
    store.addTask(parsed.data);
    setTaskTitle("");
    setToast("已添加到今日任务");
  };

  const mainAppUrl = import.meta.env.VITE_MAIN_APP_URL ?? "http://localhost:3000";

  return (
    <div className="lab-shell">
      <header className="lab-header">
        <div className="flex h-12 min-w-0 items-center gap-2.5">
          <BrandMark size={24} />
          <span className="text-base font-semibold tracking-[0.04em] text-[var(--shell-ink)]">笃学</span>
          <span className="mx-1 hidden h-4 w-px bg-[var(--shell-line)] sm:block" aria-hidden="true" />
          <span className="hidden text-xs text-[var(--shell-muted)] sm:block">设计系统与专注小组件</span>
        </div>
        <div className="flex h-12 items-center">
          <a
            className="lab-header-link"
            href={mainAppUrl}
          >
            <span className="hidden sm:inline">打开工作台</span>
            <Launch size={16} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="lab-header-btn"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
            title={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
          >
            {theme === "dark" ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 pb-20 pt-24 sm:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-line pb-6 md:flex-row md:items-end">
          <div>
            <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-[32px]">
              设计系统规范
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-2">
              基于 IBM Carbon Design System：Gray 10 与 Gray 100 双主题、0px 直角几何、IBM Plex 字体与 Blue 60 主色。Next.js 主工作台与 Vite 小组件共享同一套设计令牌与数据模型。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="tag tag-blue">IBM Carbon</span>
            <span className="tag tag-gray">0px 圆角</span>
            <span className="tag tag-green">WCAG AA</span>
          </div>
        </div>

        <div className="lab-grid">
          {/* Left column: live widgets */}
          <div className="min-w-0 space-y-6">
            <section className="carbon-panel border-t-2 border-t-[var(--brand)] p-6 sm:p-8" aria-label="专注计时小组件">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Timer size={18} aria-hidden="true" />
                  <h2 className="m-0 text-base font-semibold">专注计时</h2>
                </div>
                <span className={`tag ${running ? "tag-green" : "tag-gray"}`}>{running ? "专注中" : "待开始"}</span>
              </div>

              <div
                className="my-6 flex"
                role="group"
                aria-label="选择专注时长"
              >
                {POMODORO_PRESETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="switcher-item"
                    aria-pressed={preset.id === item.id}
                    data-active={preset.id === item.id}
                    onClick={() => selectPreset(item.id)}
                  >
                    {Math.round(item.focus / 60)} 分钟
                  </button>
                ))}
              </div>

              <div className="timer-readout" aria-live="off">
                {formatTimer(remaining)}
              </div>
              <p className="mt-2 text-sm text-ink-2">
                {subject} · {running ? "计时进行中" : "准备就绪"}
              </p>

              <div className="progress-track my-6" role="progressbar" aria-label="专注进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
                <div className="progress-fill" style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress / 100))})` }} />
              </div>

              <div className="mb-6">
                <span className="label">关联科目</span>
                <div className="subject-grid" role="group" aria-label="科目选择">
                  {SUBJECTS.slice(0, 6).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="switcher-item"
                      aria-pressed={subject === item}
                      data-active={subject === item}
                      onClick={() => setSubject(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={toggleTimer}>
                  <span>{running ? "暂停计时" : remaining < preset.focus ? "继续计时" : "开始专注"}</span>
                  {running ? <PauseFilled size={16} aria-hidden="true" /> : <PlayFilled size={16} aria-hidden="true" />}
                </button>
                <button type="button" className="btn btn-secondary" onClick={resetTimer}>
                  <span>重置</span>
                  <Restart size={16} aria-hidden="true" />
                </button>
              </div>
            </section>

            <section className="carbon-panel" aria-label="今日任务小组件">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
                <h2 className="m-0 text-base font-semibold text-ink">今日任务</h2>
                <span className="text-xs text-ink-2">今日专注 {todayStats.focusMinutes} 分钟</span>
              </div>

              <ul className="m-0 list-none px-6 py-2">
                {openTasks.length === 0 ? (
                  <li className="py-6 text-sm text-ink-2">今日任务已全部完成。</li>
                ) : (
                  openTasks.map((task) => (
                    <li key={task.id} className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={task.completed}
                        onChange={() => store.toggleTask(task.id)}
                        aria-label={`完成任务：${task.title}`}
                      />
                      <span
                        className="h-2.5 w-2.5 shrink-0"
                        style={{ backgroundColor: SUBJECT_META[task.subject].color }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{task.title}</span>
                      <span className="shrink-0 text-xs text-ink-3">{task.subject}</span>
                    </li>
                  ))
                )}
              </ul>

              <form onSubmit={addQuickTask} className="border-t border-line bg-[var(--surface-2)] p-6" noValidate>
                <label htmlFor="quick-task" className="label">
                  快速添加今日任务
                </label>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <input
                      id="quick-task"
                      className={`input ${fieldError ? "input-invalid" : ""}`}
                      value={taskTitle}
                      onChange={(e) => {
                        setTaskTitle(e.target.value);
                        if (fieldError) setFieldError("");
                      }}
                      placeholder="输入任务名称，例如：完成数学周测卷前两页"
                      maxLength={120}
                      aria-invalid={Boolean(fieldError)}
                      aria-describedby={fieldError ? "quick-task-error" : undefined}
                    />
                    {fieldError ? (
                      <p id="quick-task-error" className="mt-1 text-xs text-[var(--danger-text)]">
                        {fieldError}
                      </p>
                    ) : null}
                  </div>
                  <button type="submit" className="btn btn-primary shrink-0" disabled={!taskTitle.trim()}>
                    添加任务
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Right column: Carbon tokens & component specimens */}
          <div className="min-w-0 space-y-6">
            <section className="carbon-panel p-6" aria-label="色彩令牌">
              <h2 className="spec-title">色彩令牌</h2>
              <p className="spec-desc">采用 Carbon 原始色板，浅色使用 Gray 10 画布与近白图层，深色使用 Gray 100 画布与 Gray 90 图层。</p>
              <div className="swatch-grid">
                {[
                  { name: "Blue 60 · 主色", token: "--brand", hex: "#0f62fe" },
                  { name: "Blue 70 · 悬停", token: "--brand-hover", hex: "#0043ce" },
                  { name: "Gray 10 · 画布", token: "--bg", hex: "#f4f4f4" },
                  { name: "Gray 100 · 深色画布", token: "dark --bg", hex: "#161616" },
                  { name: "Gray 90 · 深色图层", token: "dark layer", hex: "#262626" },
                  { name: "Red 60 · 危险操作", token: "--danger", hex: "#da1e28" },
                ].map((swatch) => (
                  <div className="swatch" key={swatch.name}>
                    <div
                      className="h-12 border-b border-line"
                      style={{ background: swatch.hex }}
                      aria-hidden="true"
                    />
                    <div className="p-2.5">
                      <p className="m-0 text-xs font-medium text-ink">{swatch.name}</p>
                      <p className="m-0 mt-0.5 font-mono text-[11px] text-ink-2">
                        {swatch.token} · {swatch.hex}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="carbon-panel p-6" aria-label="字体排印">
              <h2 className="spec-title">字体排印</h2>
              <p className="spec-desc">英文与数字使用 IBM Plex Sans，代码与刻度辅助信息使用 IBM Plex Mono；中文搭配系统黑体回退栈。</p>
              <div className="divide-y divide-[var(--line)] border-y border-line">
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-[40px] font-light leading-none text-ink">25:00</span>
                  <span className="font-mono text-xs text-ink-2">Plex Sans Light 300</span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-xl font-semibold text-ink">今日概览与周计划</span>
                  <span className="font-mono text-xs text-ink-2">SemiBold 600</span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-sm text-ink-2">任务、错题与专注记录的正文排印</span>
                  <span className="font-mono text-xs text-ink-2">Regular 400</span>
                </div>
              </div>
            </section>

            <section className="carbon-panel p-6" aria-label="按钮与标签组件">
              <h2 className="spec-title">按钮与标签</h2>
              <p className="spec-desc">直角按钮配合底部对齐图标，状态通过背景色与文字共同表达。</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary">
                  主要按钮 <ArrowUpRight size={16} aria-hidden="true" />
                </button>
                <button type="button" className="btn btn-secondary">次要按钮</button>
                <button type="button" className="btn btn-tertiary">三级按钮</button>
                <button type="button" className="btn btn-ghost">幽灵按钮</button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" disabled>禁用状态</button>
                <button type="button" className="btn btn-danger">删除操作</button>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="tag tag-blue">数学</span>
                <span className="tag tag-green">
                  <CheckmarkFilled size={12} aria-hidden="true" /> 已完成
                </span>
                <span className="tag tag-red">今日到期</span>
                <span className="tag tag-gray">中优先级</span>
              </div>
            </section>

            <section className="carbon-panel p-6" aria-label="表单与反馈组件">
              <h2 className="spec-title">表单与反馈</h2>
              <p className="spec-desc">输入框使用 Carbon 填充式底线样式，焦点态为 2px 内描边。</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="spec-input" className="label">任务名称</label>
                  <input id="spec-input" className="input" defaultValue="整理函数导数错题" />
                </div>
                <div>
                  <label htmlFor="spec-select" className="label">优先级</label>
                  <select id="spec-select" className="input" defaultValue="medium">
                    <option value="high">高优先级</option>
                    <option value="medium">中优先级</option>
                    <option value="low">低优先级</option>
                  </select>
                </div>
              </div>
              <div className="mt-5 space-y-2">
                <div className="flex justify-between text-xs text-ink-2">
                  <span>本周专注目标</span>
                  <span className="font-mono">180 / 300 分钟</span>
                </div>
                <div className="progress-track" role="progressbar" aria-label="本周专注目标" aria-valuemin={0} aria-valuemax={300} aria-valuenow={180}>
                  <div className="progress-fill" style={{ transform: "scaleX(0.6)" }} />
                </div>
              </div>
              <div className="mt-5 border-l-4 border-l-[var(--brand)] bg-[var(--brand-soft)] p-3 text-xs leading-5 text-ink">
                <strong className="font-semibold">提示：</strong>所有组件在浅色与深色主题下均满足 WCAG AA 对比度要求。
              </div>
            </section>

            <section className="carbon-panel p-6" aria-label="构建与共享说明">
              <h2 className="spec-title">双端共享架构</h2>
              <p className="spec-desc mb-0">
                主工作台基于 Next.js 16 App Router，承载完整学习视图、账号认证与云端同步接口；本实验室基于 Vite 8，提供轻量专注小组件与设计令牌预览。两端共享 <code className="font-mono text-xs">@study/core</code> 的令牌、Zod 校验与本地存储结构，互不混用构建管线。
              </p>
            </section>
          </div>
        </div>
      </main>

      {toast ? (
        <div role="status" className="lab-toast">
          <CheckmarkFilled size={20} aria-hidden="true" className="shrink-0 text-[#42be65]" />
          <span className="min-w-0 flex-1 text-sm">{toast}</span>
          <button
            type="button"
            className="flex h-8 w-8 shrink-0 items-center justify-center text-[#f4f4f4] hover:bg-[#353535]"
            onClick={() => setToast(null)}
            aria-label="关闭通知"
          >
            <Close size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

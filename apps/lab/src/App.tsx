import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  ArrowUpRight,
  CircleCheck,
  ExternalLink,
  Info,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Timer,
  TriangleAlert,
  X,
} from "lucide-react";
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

const SWATCHES = [
  { name: "画布", token: "--p-color-bg" },
  { name: "白纸卡面", token: "--p-color-bg-surface" },
  { name: "墨 · 主按钮", token: "--p-color-bg-fill-brand" },
  { name: "梅 · 强调 / 焦点", token: "--p-color-bg-fill-emphasis" },
  { name: "正文", token: "--p-color-text" },
  { name: "次要文字", token: "--p-color-text-secondary" },
  { name: "縹 · 信息", token: "--p-color-bg-fill-info" },
  { name: "若竹 · 成功", token: "--p-color-bg-fill-success" },
  { name: "朽葉 · 警告", token: "--p-color-bg-fill-warning" },
  { name: "蘇芳 · 错误", token: "--p-color-bg-fill-critical" },
  { name: "顶栏表面", token: "--p-color-shell-bg" },
  { name: "外壳纸色", token: "--p-color-shell-paper-pill" },
] as const;

const RADII = [
  { label: "100 · 4px", value: "var(--p-border-radius-100)" },
  { label: "200 · 8px", value: "var(--p-border-radius-200)" },
  { label: "300 · 12px", value: "var(--p-border-radius-300)" },
  { label: "400 · 16px", value: "var(--p-border-radius-400)" },
];

const SPACES = [
  { label: "100", token: "--p-space-100" },
  { label: "200", token: "--p-space-200" },
  { label: "300", token: "--p-space-300" },
  { label: "400", token: "--p-space-400" },
  { label: "600", token: "--p-space-600" },
  { label: "800", token: "--p-space-800" },
  { label: "1200", token: "--p-space-1200" },
  { label: "1600", token: "--p-space-1600" },
  { label: "2400", token: "--p-space-2400" },
  { label: "3200", token: "--p-space-3200" },
];

function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="#24231f" stroke="#403f3a" />
      <rect x="8" y="6.5" width="16" height="19" rx="2.5" fill="#f9f8f5" />
      <path d="M17.5 6.5H21.5V13.5L19.5 12L17.5 13.5V6.5Z" fill="#c56473" />
      <path d="M11.5 16.5H20.5M11.5 20.5H16.5" stroke="#24231f" strokeWidth="2" strokeLinecap="round" />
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
  const [activeTab, setActiveTab] = useState("week");
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );
  const [swatchValues, setSwatchValues] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!running || endsAt === null) return;
    const id = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining((prev) => (prev === next ? prev : next));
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

  useEffect(() => {
    const styles = getComputedStyle(document.documentElement);
    const next: Record<string, string> = {};
    for (const item of SWATCHES) {
      next[item.token] = styles.getPropertyValue(item.token).trim();
    }
    setSwatchValues(next);
  }, [theme]);

  const todayKey = toDateKey(new Date());
  const todayStats = getTodayStats(state, todayKey);
  const openTasks = useMemo(
    () => sortTasks(state.tasks.filter((t) => !t.completed && (t.dueDate <= todayKey || t.priority === "high")), todayKey).slice(0, 5),
    [state.tasks, todayKey],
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
      const left = endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : remaining;
      if (left === 0) {
        const minutes = Math.round(preset.focus / 60);
        store.logFocusSession({ subject, minutes, mode: preset.mode, taskId: null });
        setRunning(false);
        setEndsAt(null);
        setRemaining(preset.focus);
        setToast(`已完成 ${minutes} 分钟专注，记录已保存`);
        return;
      }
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
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={26} />
          <span className="text-[15px] font-semibold text-[var(--p-color-shell-ink)]">笃学</span>
          <span className="mx-1 hidden h-4 w-px bg-[var(--p-color-shell-line)] sm:block" aria-hidden="true" />
          <span className="hidden text-xs text-[var(--p-color-shell-muted)] sm:block">设计系统契约与专注小组件</span>
        </div>
        <div className="flex items-center gap-1">
          <a className="lab-header-link" href={mainAppUrl}>
            <span className="hidden sm:inline">打开工作台</span>
            <ExternalLink size={16} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="lab-header-btn"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
            title={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
          >
            {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 pb-16 pt-20 sm:px-6">
        <div className="mb-5 flex flex-col justify-between gap-4 border-b border-line pb-4 md:flex-row md:items-end">
          <div>
            <h1 className="text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">
              Polaris 设计契约
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-5 text-ink-2">
              以 Shopify Polaris 的令牌分层与组件契约洁净室实现：墨色主按钮、白纸卡面与暖灰画布、8px 控件圆角、12–16px
              卡片与弹窗、固定 rem 字号阶梯。白色顶栏与分组侧边导航、细边框与梅红焦点构成笃学的独特识别，Next.js
              主工作台与 Vite 小组件共享同一套令牌、组件层与数据模型。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="tag tag-emphasis">Polaris 契约</span>
            <span className="tag tag-neutral">固定 rem 阶梯</span>
            <span className="tag tag-success">WCAG 2.1 AA</span>
          </div>
        </div>

        <div className="lab-grid">
          {/* Left column: live widgets */}
          <div className="min-w-0 space-y-4">
            <section className="panel p-4 sm:p-5" aria-label="专注计时小组件">
              <div className="section-head">
                <div className="flex items-center gap-2 text-ink">
                  <Timer size={18} aria-hidden="true" />
                  <h2 className="section-title">专注计时</h2>
                </div>
                <span className={`tag ${running ? "tag-emphasis" : "tag-neutral"}`}>
                  {running ? "专注中" : "待开始"}
                </span>
              </div>

              <div className="switcher mb-6" role="group" aria-label="选择专注时长">
                {POMODORO_PRESETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="switcher-btn"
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

              <div
                className="progress-track my-6"
                role="progressbar"
                aria-label="专注进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
              >
                <div
                  className="progress-fill"
                  style={{ transform: `scaleX(${Math.min(1, Math.max(0, progress / 100))})` }}
                />
              </div>

              <div className="mb-6">
                <span className="label">关联科目</span>
                <div className="switcher-grid" role="group" aria-label="科目选择">
                  {SUBJECTS.slice(0, 6).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="switcher-btn"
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
                  {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                  <span>{running ? "暂停计时" : remaining < preset.focus ? "继续计时" : "开始专注"}</span>
                </button>
                <button type="button" className="btn btn-secondary" onClick={resetTimer}>
                  <RotateCcw size={16} aria-hidden="true" />
                  <span>重置</span>
                </button>
              </div>
            </section>

            <section className="panel overflow-hidden" aria-label="今日任务小组件">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
                <h2 className="section-title">今日任务</h2>
                <span className="text-xs text-ink-2">今日专注 {todayStats.focusMinutes} 分钟</span>
              </div>

              <ul className="hairline-divide m-0 list-none px-5 sm:px-6">
                {openTasks.length === 0 ? (
                  <li className="py-4 text-sm text-ink-2">今日任务已全部完成。</li>
                ) : (
                  openTasks.map((task) => (
                    <li key={task.id} className="flex items-center gap-3 py-3">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={task.completed}
                        onChange={() => store.toggleTask(task.id)}
                        aria-label={`完成任务：${task.title}`}
                      />
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: SUBJECT_META[task.subject].color }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{task.title}</span>
                      <span className="shrink-0 text-xs text-ink-3">{task.subject}</span>
                    </li>
                  ))
                )}
              </ul>

              <form
                onSubmit={addQuickTask}
                className="rounded-b-[var(--p-border-radius-300)] border-t border-line bg-[var(--p-color-bg-surface-secondary)] p-4 sm:p-5"
                noValidate
              >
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
                      <p id="quick-task-error" className="error-text">
                        <TriangleAlert size={14} aria-hidden="true" />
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

            <section className="panel p-4 sm:p-5" aria-label="色彩令牌">
              <h2 className="section-title">色彩令牌</h2>
              <p className="section-subtitle mb-4">
                语义角色由 <code className="font-mono text-[11px]">--p-color-*</code> 定义，浅色与深色各自映射。下方数值实时读取自
                当前文档的 CSS 变量。
              </p>
              <div className="swatch-grid">
                {SWATCHES.map((swatch) => (
                  <div className="swatch" key={swatch.token}>
                    <div
                      className="h-12 border-b border-line"
                      style={{ background: `var(${swatch.token})` }}
                      aria-hidden="true"
                    />
                    <div className="p-2.5">
                      <p className="m-0 text-xs font-medium text-ink">{swatch.name}</p>
                      <p className="m-0 mt-0.5 break-all font-mono text-[11px] text-ink-2">
                        {swatch.token.replace("--p-color-", "")} · {swatchValues[swatch.token] || "—"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right column: Polaris component specimens */}
          <div className="min-w-0 space-y-4">
            <section className="panel p-4 sm:p-5" aria-label="字体排印">
              <h2 className="section-title">字体排印</h2>
              <p className="section-subtitle mb-4">
                Inter Variable 提供 450 / 550 / 650 / 700 四档字重；字号采用固定 rem 阶梯并按断点调整，不使用流式字号。
              </p>
              <div className="hairline-divide border-y border-line">
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="data-num text-[2.5rem] font-semibold leading-none tracking-tight text-ink">25:00</span>
                  <span className="font-mono text-xs text-ink-2">650 · 2.5rem</span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-xl font-semibold tracking-tight text-ink">今日概览与周计划</span>
                  <span className="font-mono text-xs text-ink-2">650 · 1.25rem</span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-sm font-medium text-ink">任务、错题与专注记录的正文排印</span>
                  <span className="font-mono text-xs text-ink-2">550 · 0.875rem</span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-sm text-ink-2">常规正文与说明文字</span>
                  <span className="font-mono text-xs text-ink-2">450 · 0.875rem</span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-xs text-ink-2">紧凑辅助信息与刻度</span>
                  <span className="font-mono text-xs text-ink-2">450 · 0.75rem</span>
                </div>
              </div>
            </section>

            <section className="panel p-4 sm:p-5" aria-label="按钮与标签组件">
              <h2 className="section-title">按钮与标签</h2>
              <p className="section-subtitle mb-4">
                主按钮使用深色品牌填充与实体按压反馈，次要按钮为近白表面加 1px 环与内嵌高光；标签使用 8px 圆角与语义色。
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary">
                  主要按钮 <ArrowUpRight size={16} aria-hidden="true" />
                </button>
                <button type="button" className="btn btn-secondary">次要按钮</button>
                <button type="button" className="btn btn-tertiary">三级按钮</button>
                <button type="button" className="btn btn-plain">纯文本按钮</button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" disabled>禁用状态</button>
                <button type="button" className="btn btn-danger">删除操作</button>
                <button type="button" className="btn btn-danger-solid">确认删除</button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="tag tag-neutral">中优先级</span>
                <span className="tag tag-info">信息</span>
                <span className="tag tag-success">
                  <CircleCheck size={12} aria-hidden="true" /> 已完成
                </span>
                <span className="tag tag-caution">休息阶段</span>
                <span className="tag tag-warning">高优先级</span>
                <span className="tag tag-critical">今日到期</span>
                <span className="tag tag-emphasis">进行中</span>
              </div>
            </section>

            <section className="panel p-4 sm:p-5" aria-label="表单与反馈组件">
              <h2 className="section-title">表单与反馈</h2>
              <p className="section-subtitle mb-4">
                输入框使用完整 1px 边框与 8px 圆角，焦点态为 2px 外部焦点环；提示条使用语义浅色表面、圆角与状态图标。
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="spec-input" className="label">任务名称</label>
                  <input id="spec-input" className="input" defaultValue="整理函数导数错题" />
                </div>
                <div>
                  <label htmlFor="spec-select" className="label">优先级</label>
                  <select id="spec-select" className="input select" defaultValue="medium">
                    <option value="high">高优先级</option>
                    <option value="medium">中优先级</option>
                    <option value="low">低优先级</option>
                  </select>
                </div>
              </div>
              <div className="mt-4">
                <label htmlFor="spec-error" className="label">错误状态</label>
                <input
                  id="spec-error"
                  className="input input-invalid"
                  defaultValue="未填写截止日期的任务"
                  aria-invalid="true"
                  aria-describedby="spec-error-text"
                />
                <p id="spec-error-text" className="error-text">
                  <TriangleAlert size={14} aria-hidden="true" />
                  请输入 1–120 个字符的任务名称
                </p>
              </div>

              <div className="tab-list mt-4" role="tablist" aria-label="周期视图">
                {[
                  { id: "week", label: "本周" },
                  { id: "month", label: "本月" },
                  { id: "all", label: "全部" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    className="tab-link"
                    aria-selected={activeTab === tab.id}
                    data-active={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex justify-between text-xs text-ink-2">
                  <span>本周专注目标</span>
                  <span className="data-num">180 / 300 分钟</span>
                </div>
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-label="本周专注目标"
                  aria-valuemin={0}
                  aria-valuemax={300}
                  aria-valuenow={180}
                >
                  <div className="progress-fill" style={{ transform: "scaleX(0.6)" }} />
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <div className="inline-note inline-note-info">
                  <Info size={18} aria-hidden="true" />
                  <p className="text-sm leading-6">
                    所有组件在浅色与深色主题下均满足 WCAG 2.1 AA 对比度要求。
                  </p>
                </div>
                <div className="inline-note inline-note-success">
                  <CircleCheck size={18} aria-hidden="true" />
                  <p className="text-sm leading-6">专注记录已保存到本机，登录后可同步到其他设备。</p>
                </div>
                <div className="inline-note inline-note-critical">
                  <TriangleAlert size={18} aria-hidden="true" />
                  <p className="text-sm leading-6">删除错题后无法恢复，请确认后再继续。</p>
                </div>
              </div>
            </section>

            <section className="panel p-4 sm:p-5" aria-label="更多 Polaris 组件">
              <h2 className="section-title">选择、分隔与浮层</h2>
              <p className="section-subtitle mb-4">
                复选框、单选按钮、分隔线、链接、加载指示器、提示气泡与按钮组均遵循 Polaris 的尺寸、圆角与语义角色。
              </p>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <input type="checkbox" className="checkbox" defaultChecked /> 已完成复习
                </label>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <input type="radio" name="spec-radio" className="radio" defaultChecked /> 标准专注
                </label>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <input type="radio" name="spec-radio" className="radio" /> 长时专注
                </label>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <input type="checkbox" className="checkbox" disabled /> 禁用状态
                </label>
              </div>

              <hr className="divider" />

              <div className="flex flex-wrap items-center gap-4">
                <a href="#spec-input" className="link text-sm">查看任务详情</a>
                <span className="avatar" aria-hidden="true">学</span>
                <span className="btn-group">
                  <button type="button" className="btn btn-secondary btn-sm">今天</button>
                  <button type="button" className="btn btn-primary btn-sm">本周</button>
                </span>
                <span className="inline-flex items-center gap-2 text-xs text-ink-2">
                  <span className="spinner" aria-hidden="true" /> 正在同步
                </span>
                <span className="tooltip" role="tooltip">保存后自动同步到其他设备</span>
              </div>

              <div className="popover mt-4">
                <p className="text-sm font-semibold text-ink">操作列表</p>
                <div className="action-list mt-2 border-0 p-0">
                  <button type="button" className="action-list-item" data-active="true">
                    <span>开始专注</span>
                    <span className="text-xs text-ink-2">Space</span>
                  </button>
                  <button type="button" className="action-list-item">
                    <span>编辑任务</span>
                    <span className="text-xs text-ink-2">E</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <span className="skeleton h-5 w-32" aria-hidden="true" />
                <span className="tag tag-critical">高优先级</span>
                <span className="badge badge-info">信息</span>
              </div>
            </section>

            <section className="panel p-4 sm:p-5" aria-label="圆角、间距与阴影刻度">
              <h2 className="section-title">刻度系统</h2>
              <p className="section-subtitle mb-4">
                以 4px 为基准的间距刻度、2–20px 的圆角刻度与克制的分层阴影，保证界面节奏一致。
              </p>
              <div className="grid grid-cols-4 gap-3">
                {RADII.map((item) => (
                  <div key={item.label} className="text-center">
                    <div
                      className="mx-auto h-12 w-full border border-line bg-[var(--p-color-bg-surface-secondary)]"
                      style={{ borderRadius: item.value }}
                      aria-hidden="true"
                    />
                    <p className="m-0 mt-2 font-mono text-[11px] text-ink-2">{item.label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-2">
                {SPACES.map((item) => (
                  <div key={item.label} className="flex items-center gap-3">
                    <span className="w-8 shrink-0 font-mono text-[11px] text-ink-2">{item.label}</span>
                    <span
                      className="h-2 rounded-full bg-[var(--p-color-bg-fill-emphasis)]"
                      style={{ width: `var(${item.token})` }}
                      aria-hidden="true"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "100", shadow: "var(--p-shadow-100)" },
                  { label: "200", shadow: "var(--p-shadow-200)" },
                  { label: "500", shadow: "var(--p-shadow-500)" },
                  { label: "600", shadow: "var(--p-shadow-600)" },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex h-16 items-center justify-center rounded-[var(--p-border-radius-200)] bg-[var(--p-color-bg-surface)] font-mono text-[11px] text-ink-2"
                    style={{ boxShadow: item.shadow }}
                  >
                    shadow {item.label}
                  </div>
                ))}
              </div>
            </section>

            <section className="panel p-4 sm:p-5" aria-label="构建与共享说明">
              <h2 className="section-title">双端共享架构</h2>
              <p className="section-subtitle mb-0">
                主工作台基于 Next.js 16 App Router，承载完整学习视图、账号认证与云端同步接口；本实验室基于 Vite 8，提供轻量专注小组件与设计契约预览。两端共享{" "}
                <code className="font-mono text-xs">@study/core</code>{" "}
                的令牌、组件层、Zod 校验与本地存储结构，互不混用构建管线。
              </p>
            </section>
          </div>
        </div>
      </main>

      {toast ? (
        <div role="status" className="toast-item lab-toast">
          <CircleCheck
            size={18}
            aria-hidden="true"
            className="shrink-0 text-[var(--p-color-icon-toast-success)]"
          />
          <span className="min-w-0 flex-1 text-sm">{toast}</span>
          <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="关闭通知">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowCounterClockwise, ArrowUpRight, Check, Moon, Pause, Play, Plus, Sun, Timer } from "@phosphor-icons/react";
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

export default function App() {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [presetId, setPresetId] = useState<(typeof POMODORO_PRESETS)[number]["id"]>("pomodoro");
  const preset = POMODORO_PRESETS.find((p) => p.id === presetId) ?? POMODORO_PRESETS[0];
  const [remaining, setRemaining] = useState<number>(preset.focus);
  const [running, setRunning] = useState(false);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [subject, setSubject] = useState<Subject>("数学");
  const [taskTitle, setTaskTitle] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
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
        setToast(`已完成 ${minutes} 分钟专注，记录已同步至本地存储`);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [running, endsAt, preset.focus, preset.mode, subject]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const todayStats = getTodayStats(state, toDateKey(new Date()));
  const openTasks = useMemo(() => sortTasks(state.tasks.filter((t) => !t.completed), toDateKey(new Date())).slice(0, 4), [state.tasks]);
  const progress = ((preset.focus - remaining) / preset.focus) * 100;

  const selectPreset = (id: typeof presetId) => {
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

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
  };

  const addQuickTask = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createTaskSchema.safeParse({ title: taskTitle, subject, dueDate: toDateKey(new Date()), priority: "medium", kind: "homework", estimatedPomodoros: 2 });
    if (!parsed.success) return;
    store.addTask(parsed.data);
    setTaskTitle("");
    setToast("任务已添加（与主应用共享 daxue.desk.state.v1 结构）");
  };

  const mainAppUrl = import.meta.env.VITE_MAIN_APP_URL ?? "http://localhost:3000";

  return (
    <div className="lab-shell">
      <header className="lab-header">
        <div className="brand-row">
          <img src="/favicon.svg" alt="" width={38} height={38} style={{ borderRadius: 12 }} />
          <div>
            <h1>Focus Dock · 专注桌面小组件</h1>
            <p>VITE 8.4 · REACT 19 · TAILWIND-READY TOKENS</p>
          </div>
        </div>
        <div className="pill-row">
          <a className="btn btn-outline" href={mainAppUrl} style={{ textDecoration: "none", fontSize: 13 }}>
            打开 Next.js 16 主工作台 <ArrowUpRight size={15} />
          </a>
          <button type="button" className="btn btn-outline" onClick={toggleTheme} aria-label="切换主题">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} {theme === "dark" ? "浅色" : "深色"}
          </button>
        </div>
      </header>

      <div className="workspace">
        <div>
          <div className="stage">
            <span className="stage-label">Live Widget Preview · 共享 @study/core Zod 模型</span>
            <section className="dock" aria-label="专注小组件">
              <div className="dock-top">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Timer size={14} /> 笃学 Focus Dock</span>
                <span className="pill-row">
                  {POMODORO_PRESETS.map((item) => (
                    <button key={item.id} type="button" className="preset-btn" data-active={preset.id === item.id} onClick={() => selectPreset(item.id)}>
                      {Math.round(item.focus / 60)}m
                    </button>
                  ))}
                </span>
              </div>

              <div className="dock-time">{formatTimer(remaining)}</div>
              <p style={{ margin: 0, fontSize: 13, color: "#c8ded3" }}>{subject} · {running ? "正在专注，先做完这一小节" : "准备好就开始下一段"}</p>
              <div className="dock-bar"><div style={{ width: `${Math.min(100, progress)}%` }} /></div>

              <div className="pill-row" style={{ marginBottom: 16 }}>
                {SUBJECTS.slice(0, 6).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="preset-btn"
                    data-active={subject === item}
                    onClick={() => setSubject(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <div className="pill-row">
                <button type="button" className="btn btn-paper" onClick={toggleTimer}>
                  {running ? <Pause size={17} weight="fill" /> : <Play size={17} weight="fill" />}
                  {running ? "暂停" : "开始专注"}
                </button>
                <button type="button" className="btn btn-paper" style={{ background: "transparent", color: "#f4f1e8", border: "1px solid rgba(255,255,255,0.28)" }} onClick={() => { setRunning(false); setEndsAt(null); setRemaining(preset.focus); }} aria-label="重置计时器">
                  <ArrowCounterClockwise size={16} /> 重置
                </button>
              </div>
            </section>

            <section className="panel" style={{ marginTop: 20, padding: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 15 }}>今日待办（与核心 Store 实时同步）</strong>
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>今日专注 {todayStats.focusMinutes} 分钟</span>
              </div>
              <ul style={{ listStyle: "none", margin: "14px 0", padding: 0, display: "grid", gap: 8 }}>
                {openTasks.map((task) => (
                  <li key={task.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                    <input type="checkbox" checked={task.completed} onChange={() => store.toggleTask(task.id)} aria-label={`完成任务：${task.title}`} style={{ width: 18, height: 18 }} />
                    <span style={{ width: 8, height: 8, borderRadius: 3, background: SUBJECT_META[task.subject].color }} />
                    <span style={{ fontSize: 13, flex: 1 }}>{task.title}</span>
                  </li>
                ))}
              </ul>
              <form onSubmit={addQuickTask} style={{ display: "flex", gap: 8 }}>
                <input className="field" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="添加一项今日小任务…" aria-label="快速添加任务" maxLength={120} />
                <button type="submit" className="btn btn-primary" disabled={!taskTitle.trim()}><Plus size={16} /> 添加</button>
              </form>
            </section>
          </div>
        </div>

        <div>
          <section className="panel spec-section">
            <h2>Design Tokens · 松墨纸间</h2>
            <p>Next.js 16 与 Vite 8 共用同一套 CSS 变量与 Zod 数据模型。所有正文配色通过 WCAG AA 4.5:1 对比度校验。</p>
            <div className="swatches">
              {[
                { name: "--bg / 暖纸", hex: "#F4F1E8" },
                { name: "--ink / 松墨", hex: "#1B2B25" },
                { name: "--brand / 主松绿", hex: "#1F4D3F" },
                { name: "--accent / 陶土", hex: "#B04B2D" },
                { name: "Dark --bg", hex: "#131C18" },
                { name: "Dark --brand", hex: "#8CCBB0" },
              ].map((swatch) => (
                <div className="swatch" key={swatch.hex}>
                  <div className="swatch-color" style={{ background: swatch.hex }} />
                  <div className="swatch-meta"><div>{swatch.name}</div><div style={{ color: "var(--ink-muted)", marginTop: 2 }}>{swatch.hex}</div></div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel spec-section">
            <h2>组件标本 · 按钮与状态</h2>
            <p>最小交互高度 40px（主要触控行 ≥ 44px），支持键盘焦点环、disabled 与 tactile 按压反馈。</p>
            <div className="pill-row">
              <button type="button" className="btn btn-primary">主要按钮</button>
              <button type="button" className="btn btn-outline">次要按钮</button>
              <button type="button" className="btn btn-primary" disabled>禁用状态</button>
            </div>
            <div className="pill-row" style={{ marginTop: 14 }}>
              <span style={{ padding: "4px 10px", borderRadius: 999, background: "var(--brand-soft)", color: "var(--brand)", fontSize: 12 }}><Check size={12} /> 已同步</span>
              <span style={{ padding: "4px 10px", borderRadius: 999, background: "var(--accent-soft)", color: "var(--accent)", fontSize: 12 }}>今日到期</span>
            </div>
          </section>

          <section className="panel spec-section">
            <h2>为什么同时使用 Next.js 16 与 Vite 8？</h2>
            <p style={{ marginBottom: 0 }}>
              Next.js 16（App Router + Serverless API）承载完整学习工作台、Clerk 身份认证与 Neon Postgres 持久化；Vite 8（Rolldown）承载轻量桌面专注小组件与组件/Token 预览环境，共享 <code>@study/core</code> 包。两者不会混用同一个构建管线，职责清晰、各自独立构建与部署。
            </p>
          </section>
        </div>
      </div>

      {toast ? (
        <div role="status" style={{ position: "fixed", bottom: 24, right: 24, background: "var(--ink)", color: "var(--bg)", padding: "12px 18px", borderRadius: 12, fontSize: 13, zIndex: 50 }}>
          {toast}
        </div>
      ) : null}
    </div>
  );
}

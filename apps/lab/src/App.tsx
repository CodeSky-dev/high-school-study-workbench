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
          <img src="/favicon.svg" alt="" width={44} height={44} style={{ borderRadius: 12 }} />
          <div>
            <h1>Focus Dock · 专注观测仪</h1>
            <p>MERIDIAN ALMANAC · VITE 8.4 WIDGET LAB</p>
          </div>
        </div>
        <div className="pill-row">
          <a className="btn btn-outline" href={mainAppUrl} style={{ textDecoration: "none" }}>
            打开主工作台 <ArrowUpRight size={15} />
          </a>
          <button type="button" className="btn btn-outline" onClick={toggleTheme} aria-label="切换主题">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} {theme === "dark" ? "白昼制图" : "子夜观测"}
          </button>
        </div>
      </header>

      <div className="workspace">
        <div>
          <div className="stage">
            <span className="stage-label">
              <span>SPECIMEN 01 · 桌面专注仪 / 共享 @study/core Zod 模型</span>
              <span className="stamp-mini">LIVE</span>
            </span>

            <section className="dock" aria-label="专注小组件" data-running={running}>
              <div className="dock-top">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--plate-ink)" }}><Timer size={14} /> MERIDIAN TIMER</span>
                <span className="pill-row" role="group" aria-label="预设时长">
                  {POMODORO_PRESETS.map((item) => (
                    <button key={item.id} type="button" className="preset-btn-plate" aria-pressed={preset.id === item.id} data-active={preset.id === item.id} onClick={() => selectPreset(item.id)}>
                      {Math.round(item.focus / 60)}m
                    </button>
                  ))}
                </span>
              </div>

              <div className="dock-time">{formatTimer(remaining)}</div>
              <p style={{ margin: 0, fontSize: 13, color: "var(--plate-muted)" }}>{subject} · {running ? "正在专注，先做完这一小节" : "准备好就开始下一段"}</p>
              <div className="dock-bar" aria-hidden="true"><div style={{ width: `${Math.min(100, progress)}%` }} /></div>

              <div className="pill-row" style={{ marginBottom: 18 }} role="group" aria-label="科目选择">
                {SUBJECTS.slice(0, 6).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="preset-btn-plate"
                    aria-pressed={subject === item}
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
                <button type="button" className="btn btn-plate" onClick={() => { setRunning(false); setEndsAt(null); setRemaining(preset.focus); }} aria-label="重置计时器">
                  <ArrowCounterClockwise size={16} /> 重置
                </button>
              </div>
            </section>

            <section className="editorial-block" style={{ marginTop: 32 }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "14px 0", borderBottom: "1px solid var(--line-strong)" }}>
                <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 23, fontWeight: 600 }}>今日待办账本</h2>
                <span className="kicker">今日专注 {todayStats.focusMinutes} 分钟</span>
              </div>
              <ul style={{ listStyle: "none", margin: "0 0 16px", padding: 0 }}>
                {openTasks.map((task, idx) => (
                  <li key={task.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
                    <input type="checkbox" className="checkbox" checked={task.completed} onChange={() => store.toggleTask(task.id)} aria-label={`完成任务：${task.title}`} />
                    <span style={{ width: 9, height: 9, flexShrink: 0, borderRadius: "50%", background: SUBJECT_META[task.subject].color }} aria-hidden="true" />
                    <span style={{ fontSize: 13, flex: 1, minWidth: 0 }}>{task.title}</span>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-muted)" }}>0{idx + 1}</span>
                  </li>
                ))}
              </ul>
              <form onSubmit={addQuickTask} style={{ display: "flex", gap: 8 }}>
                <input className="field" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="添加一项今日小任务…" aria-label="快速添加任务" maxLength={120} style={{ flex: 1 }} />
                <button type="submit" className="btn btn-primary" disabled={!taskTitle.trim()}><Plus size={16} /> 添加</button>
              </form>
            </section>
          </div>
        </div>

        <div>
          <section className="spec-section">
            <h2>Design Tokens · 子午线年鉴</h2>
            <p>Next.js 16 与 Vite 8 共用 <code>@study/core/styles.css</code> 变量与 Zod 数据模型。冷调星图纸 + 深靛墨 + 群青主墨 + 朱红印泥，全部文本组合实测超过 WCAG AA 4.5:1。</p>
            <div className="swatches">
              {[
                { name: "--bg / 星图纸", hex: "#EEF1F6" },
                { name: "--ink / 深靛墨", hex: "#101A33" },
                { name: "--brand / 群青", hex: "#1D3FD1" },
                { name: "--accent / 朱红", hex: "#BE2B14" },
                { name: "Dark --bg / 子夜", hex: "#091121" },
                { name: "Dark --brand", hex: "#8EA9FF" },
              ].map((swatch) => (
                <div className="swatch" key={swatch.hex}>
                  <div className="swatch-color" style={{ background: swatch.hex }} />
                  <div className="swatch-meta"><div>{swatch.name}</div><div style={{ color: "var(--ink-muted)" }}>{swatch.hex}</div></div>
                </div>
              ))}
            </div>
          </section>

          <section className="spec-section">
            <h2>Typography · 衬线与刻度数字</h2>
            <p>Instrument Serif 负责大刻度读数与拉丁标题，中文标题搭配宋体衬线栈；正文与坐标标注分别使用 Geist Sans 与 Geist Mono。</p>
            <div style={{ borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)", padding: "14px 0", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <span className="serif-num" style={{ fontSize: 56, lineHeight: 1 }}>25:00</span>
              <span className="font-display" style={{ fontSize: 28, fontWeight: 600 }}>笃学 · 观测</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-muted)" }}>39°54′N 116°23′E</span>
            </div>
          </section>

          <section className="spec-section">
            <h2>组件标本 · 圆角层级与柔和触感</h2>
            <p>采用 12px 按钮/输入框、20–24px 卡片与观测盘、全圆角胶囊标签的统一圆角阶梯；悬停轻柔上浮并带柔和弥散阴影，最小触控高度 44px。</p>
            <div className="pill-row">
              <button type="button" className="btn btn-primary">主要按钮</button>
              <button type="button" className="btn btn-outline">次要按钮</button>
              <button type="button" className="btn btn-primary" disabled>禁用状态</button>
            </div>
            <div className="pill-row" style={{ marginTop: 14 }}>
              <span className="chip" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}><Check size={12} /> 已同步</span>
              <span className="chip" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>今日到期</span>
              <span className="stamp-mini">勘误已核</span>
            </div>
          </section>

          <section className="spec-section">
            <h2>为什么同时使用 Next.js 16 与 Vite 8？</h2>
            <p style={{ marginBottom: 0 }}>
              Next.js 16（App Router + Serverless API）承载完整学习工作台、Clerk 身份认证与 Neon Postgres 持久化；Vite 8（Rolldown）承载轻量桌面专注小组件与组件/Token 预览环境，共享 <code>@study/core</code> 包。两者不混用构建管线，各自独立构建与部署，同时严格遵循同一套「子午线年鉴」设计规范。
            </p>
          </section>
        </div>
      </div>

      {toast ? (
        <div role="status" className="toast-slip">{toast}</div>
      ) : null}
    </div>
  );
}

# 笃学 Desk · 高中生学习工作台

> 「把大目标拆成今天的一小节，做完它。」
>
> 为高中生打造的 **本地先用、登录同步** 学习工作台。采用「子午线年鉴 · Meridian Almanac」设计系统：冷调星图纸、深靛墨与群青主墨、朱红校勘印、Instrument Serif 刻度数字与子午线观测盘（白昼制图室 + 子夜观测站双主题），围绕「今天最重要的一件事」组织任务、番茄专注、错题勘误复习、星历课表与观测年报。

![笃学 Desk 今日驾驶舱](./docs/screenshots/today-dashboard.webp)

<table>
  <tr>
    <td width="62%"><img src="./docs/screenshots/focus-timer.webp" alt="专注计时器" /></td>
    <td width="38%"><img src="./docs/screenshots/mobile-view.webp" alt="移动端视图" /></td>
  </tr>
</table>

## ✨ 功能全景

| 模块 | 核心能力 |
| --- | --- |
| **今日驾驶舱** | 时段问候、考试倒计时、按优先级智能推荐「今日主线」、一键开启专注、今日目标进度环、发丝线 KPI 带、今日课表时间线、到期错题入口、晚间三行复盘 |
| **目标周计划** | 记录 1–6 科当前分与目标分，按分差自动倒推周配时；稳态推进/基础优先/考前冲刺三种策略；可参考近 7 天真实投入设定时间；一键生成行动任务且同周幂等更新、保留完成进度 |
| **学习任务** | Zod 严格校验增删改查、优先级 P1/P2/P3（优先于截止日期排序）、科目/类型/截止日期/预计番茄数、状态/科目/关键词筛选、逾期高亮、localStorage 持久化 |
| **专注计时** | 25/5 经典番茄、45/10 晚自习深潜、15/3 碎片冲刺与自定义分钟；**防漂移时间戳计时**（切页/刷新不丢进度）、任务绑定自动累积番茄、**Web Audio 本地合成雨声白噪音**、**全屏沉浸模式**、完成提示音与自动写入专注记录 |
| **错题本** | 题干摘要/来源/错因归因/标签/解析管理，四档掌握度（未掌握 → 已攻克），**简化间隔重复算法（重来 / 困难 / 掌握 / 熟练）**自动排定下次复习日，翻面主动回忆卡片流复习 |
| **课程表** | 周一至周日 × 正课与晚自习 11 个时段，科目色条与色块区分，今日列高亮，点击任意格子快速改课、清空或排入「自习 / 周测」等自定义项 |
| **学情复盘** | 近 7 天专注柱状图（含目标虚线）、科目投入环形图与占比、14 周坚持热力图、连续学习天数、掌握度漏斗、错因归因排行 |
| **效率与无障碍** | `⌘K / Ctrl+K` 命令面板（搜任务直接开始专注）、快捷键 `N` 新建任务、`空格` 暂停/继续计时、`ESC` 退出沉浸；JSON 备份导出/导入（Zod 校验）、恢复示例数据、清空确认 |
| **Focus Dock 小组件** | Vite 8 驱动的独立桌面专注小组件 + Design Tokens / 组件标本实验室 |

## 🧱 技术栈与双构建职责

| 技术 | 版本 | 角色 |
| --- | --- | --- |
| **Next.js** | `16.5.3` | 主应用 App Router、Server Components + 客户端叶子组件、Route Handlers、`proxy.ts`（Next 16 代理约定） |
| **Vite** | `8.4.6` | `apps/lab` 轻量 Focus Dock 桌面小组件与设计系统实验室（Rolldown 构建） |
| **React** | `19.2.9` | `useSyncExternalStore` 外部状态订阅，避免计时器每秒重渲染整页 |
| **Tailwind CSS** | `4.3.5` | v4 `@import "tailwindcss"` + `@theme inline` Token 映射，组件类置于 `@layer components` 保证工具类优先级正确 |
| **TypeScript** | `5.9.3` (`strict`) | 开启 `noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noUnusedLocals` 等超严格选项 |
| **Zod** | `4.6.7` | 领域模型、表单输入、API Body、导入备份、localStorage 反序列化全链路校验（`.strict()` + 无默认值污染补丁） |
| **Clerk** | `7.15.3` | `<ClerkProvider>`、`proxy.ts` 中 `clerkMiddleware`、`Show when="signed-in"`、`<SignIn />` / `<UserButton />` |
| **Serverless Postgres** | Neon (`@neondatabase/serverless@1.2.2` + `drizzle-orm@0.45.4`) | PostgreSQL 关系建模、`(user_id, id)` 复合主键 + 复合索引、事务内全量替换同步 |

### 为什么同时存在 Next.js 16 与 Vite 8？

Next.js（Turbopack）与 Vite 是两套独立的应用构建与运行时体系，**不将 Vite 强塞进 Next 内部**，而是按职责拆分在 pnpm Monorepo 中：

- `apps/web`：完整学习工作台、登录与云端持久化（部署到 Vercel / Node 服务器）。
- `apps/lab`：Focus Dock 轻量专注小组件 + UI Token/组件实验室（可部署为独立静态站点或嵌入桌面壳）。
- `packages/core`：两端共享的 Zod Schema、日期/统计/间隔复习算法、`StudyStore`（支持 `localStorage` + `BroadcastChannel` 跨标签页同步）与 CSS 设计 Token。

## 🏗 目录结构

```text
.
├── apps/
│   ├── web/                        # Next.js 16 主工作台
│   │   ├── drizzle/                # drizzle-kit 生成的 SQL 迁移文件
│   │   ├── src/
│   │   │   ├── app/                # App Router 页面、API Routes、登录/注册路由
│   │   │   ├── components/         # 七大视图、弹窗、命令面板、StudyProvider
│   │   │   ├── db/                 # Drizzle Schema 与 Neon Serverless Pool
│   │   │   ├── lib/                # 计时器 Store、雨声引擎、权限上下文、状态服务
│   │   │   └── proxy.ts            # Next 16 proxy（有 Clerk 密钥时挂载 clerkMiddleware）
│   │   └── drizzle.config.ts
│   └── lab/                        # Vite 8 + Tailwind v4 Focus Dock 小组件实验室
├── packages/
│   └── core/                       # 共享 Schema / 算法 / Store / Token（含 Vitest 单测）
├── .github/workflows/ci.yml        # GitHub Actions CI（typecheck + test + lint + build）
├── .impeccable.md                  # 设计上下文（用户、品牌性格、审美原则）
└── pnpm-workspace.yaml
```

## 🔄 本地优先与云端同步设计

1. **零配置即可用**：未配置 Clerk 或 `DATABASE_URL` 时，应用自动运行在**本地优先模式**，所有 CRUD、计时、复习算法与数据导出完整可用，数据写入浏览器 `localStorage`。
2. **配置后自动云同步**：同时设置 `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`、`CLERK_SECRET_KEY` 与 `DATABASE_URL` 后：
   - `StudyProvider` 请求 `GET /api/state` 拉取当前 Clerk 用户的 Postgres 状态；首次无记录时自动将本地数据上传初始化。
   - 后续本地变更经 **1 秒防抖** 自动 `PUT /api/state`，服务端通过 Zod 校验 + 体积上限（2MB）检查后，在 Drizzle 事务中按 `user_id` 隔离写入。
3. **安全边界**：未通过 Clerk 认证的请求对 `/api/state` 与 `/api/tasks` 返回 `401`（在触碰数据库前拦截）；所有 SQL 条件强制包含 `user_id`。

## 🚀 快速开始

环境要求：**Node.js ≥ 22.13**，**pnpm 12**。

```bash
pnpm install

# 启动 Next.js 16 主工作台（http://localhost:3000）——无需环境变量即可完整体验
pnpm dev

# 另开终端启动 Vite 8 Focus Dock 小组件（http://localhost:5173）
pnpm dev:lab

# 一键质量门禁（类型检查 + 单测/API 测试 + ESLint + 双应用生产构建）
pnpm verify
```

### 开启 Clerk 登录 + Neon 云端同步

1. 复制环境变量模板：
   ```bash
   cp .env.example .env.local
   # 若使用 apps/web 独立命令行工具（如 drizzle-kit），也可复制一份到 apps/web/.env.local
   cp .env.example apps/web/.env.local
   ```
   > Next 读取 `apps/web/.env.local`，因此 **Next 运行时请将变量放入 `apps/web/.env.local`**（根目录 `.env.local` 供根脚本读取）。
2. 在 [Clerk Dashboard](https://dashboard.clerk.com/) 创建应用，启用 Email 验证码登录，将公钥与私钥填入 `apps/web/.env.local`。项目已内置 `/sign-in`、`/sign-up` 路由。
3. 在 [Neon](https://neon.tech/) 创建 Serverless Postgres 项目，复制 **Pooled connection string** 到 `DATABASE_URL`。
4. 执行数据库迁移（或直接使用 Vercel/Neon 集成后手动建表）：
   ```bash
   pnpm db:migrate
   ```
   首次启动后登录页面左下角会出现「登录 / 注册」入口，登录成功后自动启用云端同步徽标。

### 部署到 Vercel

在 Vercel 导入本仓库后，建议按以下 Monorepo 配置：

- **Root Directory**：`apps/web`
- **Framework Preset**：Next.js
- **Install Command**：`cd ../.. && pnpm install --frozen-lockfile`
- **Build Command**：`cd ../.. && pnpm --filter @study/core typecheck && next build`
- 在 Environment Variables 中配置 Clerk 的 `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`、`CLERK_SECRET_KEY` 与 Neon 的 `DATABASE_URL`。
- 数据库迁移在本地或 CI 中执行：`DATABASE_URL=... pnpm db:migrate`（Drizzle Kit 读取 `apps/web/drizzle` 下的迁移文件）。

`apps/lab` 也可单独作为 Vercel Static/Vite 项目部署（Root Directory 设为 `apps/lab`，Build Command `cd ../.. && pnpm install && pnpm --filter @study/lab build`，Output Directory `dist`）。

## 🤖 GitHub Actions CI

仓库已启用 `.github/workflows/ci.yml`。推送到 `main` 或提交 Pull Request 时，GitHub Actions 会在 Node.js 22 + pnpm 环境中依次运行 strict 类型检查、单测/API 测试、ESLint 与 Next.js 16 / Vite 8 双构建；重复推送会取消同一分支尚未完成的旧任务。

## ✅ 测试与质量验收

- `packages/core`：日期合法性、间隔重复排期、连续学习天数、优先级排序、热力图、目标倒推精确配时、同周计划幂等更新、旧数据迁移、Store CRUD 与导出/导入回环、订阅通知等 **11 个 Vitest 用例**。
- `apps/web`：未登录请求在访问数据库前被 `401` 拦截、健康检查不泄露环境变量、Zod `.strict()` 补丁校验等 **4 个测试用例**。
- 已通过的本地浏览器（Chromium）端到端验收：桌面/移动端 0 横向溢出、任务校验与刷新持久化、`Ctrl+K` 导航、错题翻面复习评分、番茄倒计时与沉浸模式、课程编辑、深浅色切换、Vite 8 小组件运行，全程 **0 console/page error**。

## 🔁 持续迭代记录

**第 1 轮 · 领域与数据正确性加固**
- 测试捕获 Zod `.partial()` 对带 `.default()` 字段仍注入默认值的问题：手写补丁会在改标题时把科目/优先级重置为默认值。改为显式可选字段 + `.strict()`，并新增回归测试。
- 修复 `useSyncExternalStore` 的 `getServerSnapshot` 未缓存引用导致的 React 无限重渲染，外部 Store 全部返回稳定快照引用。

**第 2 轮 · 视觉系统与无障碍打磨**
- 发现并修复 Tailwind CSS v4 中自定义组件类写在 `@layer` 外会覆盖 `hidden sm:inline-flex` 等响应式工具类的问题，统一收拢进 `@layer components`。
- 修复热力图 `<div>` 误用 SVG `fill` 导致色块不可见；考试日期改为中文长日期格式；今日主线排序改为「优先级优先于截止日期」，让 P1 任务始终排在首位。
- 配色经脚本实测达到 WCAG AA：「白昼制图室」正文深靛墨 `#101A33` 对星图纸 `#EEF1F6` 对比度 **15.23:1**（纸面 `#FBFCFE` 上 **16.80:1**），次级文字 `#364363` **8.67:1**，弱化文字 `#525E7A` **5.72:1**，群青品牌色 `#1D3FD1` **6.91:1**，朱红强调 `#BE2B14` **5.23:1**；「子夜观测站」正文 `#EDF1FC` 对 `#091121` **16.69:1**，弱化文字 `#93A5CC` **7.63:1**（均远高于 4.5:1 门槛）。

**第 3 轮 · 考试目标倒推与周计划**
- 新增「目标周计划」独立视图，以当前分/目标分、每周可用时间与三种备考策略生成可解释的番茄配时和行动任务。
- 最大余数分配算法确保总时长精确守恒；同周重复生成采用稳定 ID 幂等更新，不重复堆积任务，也不覆盖完成进度。
- 新增可空 `study_plan` JSONB 云同步字段与 SQL 迁移；旧 localStorage 状态和历史备份自动兼容。

**第 4 轮 · 「子午线年鉴」全量设计系统重做**
- 设计方向取自 Editorial / Magazine 编辑杂志语言，融合天文历书与测绘仪器隐喻：冷调星图纸 `#EEF1F6`、深靛墨 `#101A33`、群青主墨 `#1D3FD1` 与朱红校勘印 `#BE2B14`，深色主题为「子夜观测站」`#091121`。
- 字体升级为 Instrument Serif（刻度大数字，400 不加粗伪合成）+ 中文宋体衬线标题栈 + Geist Sans/Mono；采用 12px（按钮/输入框）、20px（卡片）、24px（观测盘/弹窗）与全圆角胶囊（页签/徽章/印章）的统一圆角阶梯。
- 全量覆盖 7 大视图、全部弹窗与命令面板、登录/注册/404/错误/加载页、Vite 8 Focus Dock 实验室；新增固定深靛观测板（`--plate-*` Token）保证昼夜恒定对比度，内置 120 刻度子午线计时盘与旋转轨道环（完整支持 `prefers-reduced-motion`）。
- 浏览器实测 1440px 桌面、375px / 390px 移动端在全视图与弹窗打开态下均零横向溢出、零控制台错误，并通过对比度脚本复测。

**第 5 轮 · 圆角柔化与触感回馈**
- 根据真实使用偏好，保留子午线年鉴的深靛观测盘、衬线刻度数字与朱红印章基因，将全局形态从硬朗直角升级为统一圆角体系（12 / 20 / 24px + 999px 胶囊页签、标签与圆章）。
- 去除尖角套印括号与硬黑投影，改为极浅发丝描边、柔和弥散阴影、按钮悬停上浮与 `scale(0.98)` 按压回馈；主进度条、热力格、滑块旋钮与课表色块全部圆润化。

## 🗺 后续迭代方向（Roadmap）

- [ ] **AI 错题举一反三**：在服务端 Server Action 中接入大模型 API，基于错题考点与错因生成 2 道变式题（配合 Zod 结构化输出校验）。
- [ ] **PWA 离线支持**：添加 Web App Manifest、Service Worker 预缓存与 IndexedDB 离线队列，弱网教室场景更好用。
- [ ] **双向增量同步与冲突合并**：从「全量状态替换」升级为基于实体版本号 `updated_at` 的增量同步与字段级冲突合并。
- [x] **周计划模板与考试目标倒推**：输入目标分数差距，自动拆解到每周各科时间配比建议。
- [ ] **Playwright E2E 纳入 CI**：将本次验证用的浏览器交互脚本固化为仓库内正式 E2E 测试。

## 开源许可

MIT

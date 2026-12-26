# 笃学 · 高中生学习工作台

笃学是一款面向高中生的本地优先学习工作台，覆盖任务管理、番茄专注、错题间隔复习、课程表与考试目标周计划。未登录或未配置后端时即可完整使用，数据自动保存在本机浏览器；配置账号与数据库后可开启跨设备同步。

视觉系统基于 **IBM Carbon Design System** 全量重做，遵循高信息密度工具界面的排版、色彩与组件规范。

![今日概览](./docs/screenshots/today-dashboard.webp)

<table>
  <tr>
    <td width="62%"><img src="./docs/screenshots/focus-timer.webp" alt="专注计时" /></td>
    <td width="38%"><img src="./docs/screenshots/mobile-view.webp" alt="移动端视图" /></td>
  </tr>
</table>

## 设计系统：IBM Carbon

### 选型理由

高中生日常面对的是高密度、强时效的任务排期、表格录入与计时数据。相比偏消费级或营销页风格的设计语言，IBM Carbon 更适合这类生产力工具：

- **原生高密度网格**：Carbon 以 2x 网格（8px 基准）和 12 列栅格组织页面，适合侧栏导航、数据表格、表单面板与指标块并列的工作台结构。
- **明确的层级而非装饰**：通过 Gray 10 / Gray 100 底色与图层（layer）的明暗递进、1px 分隔线和左侧 4px 选中指示条表达层级，不依赖阴影、渐变或圆角堆叠。
- **专为数据与混合文字设计的字体**：IBM Plex Sans 自带 `tabular-nums` 等宽数字与清晰的中性笔画，适合倒计时读数与表格；IBM Plex Mono 用于快捷键与代码信息。
- **无障碍优先**：组件焦点态、触控尺寸、Content Switcher、Notification 与 Modal 交互均有成熟规范可循。

### 落地规范

| 维度 | 规范 |
| --- | --- |
| 主色与交互 | Blue 60 `#0f62fe`（主按钮/进度/焦点环），悬停 Blue 70 `#0043ce`，按下 Blue 80 `#002d9c`；浅色背景上的蓝色文字使用 Blue 70 保证对比度 |
| 浅色主题（Gray 10） | 页面画布 `#f4f4f4`，内容图层 `#fcfcfd`（避免刺眼纯白），次级填充 `#e8e8e8`，边框 `#e0e0e0`，底线输入框底线 `#8d8d8d` |
| 深色主题（Gray 100） | 页面画布 `#161616`，内容图层 `#262626`，次级填充 `#393939`，边框 `#393939`，底线 `#8d8d8d` |
| 顶栏（UI Shell） | 固定 48px Gray 100 `#161616` 全局顶栏，桌面左侧 256px SideNav（选中项 4px 蓝色左条 + 灰底），移动端抽屉 + 底部 5 项快捷导航 |
| 几何与圆角 | 全局 **0px 直角**（面板、按钮、输入框、弹窗、进度条、热力格）；仅 Tag 与复选框保留 2px 微圆角 |
| 字体 | 英文与数字使用 `@fontsource/ibm-plex-sans`（300/400/500/600/700），等宽使用 `@fontsource/ibm-plex-mono`（400/500），中文回退至思源黑体 / 苹方 / 微软雅黑 |
| 图标 | 统一使用 `@carbon/icons-react`（16 / 20 / 24px，统一 `aria-hidden` 与可访问标签） |
| 组件 | Carbon Button（Primary / Secondary / Tertiary / Ghost / Danger）、Content Switcher、填充式底线 Text Input、Tag、Tabs、Data Table、Inline / Toast Notification、全通栏分栏页脚 Modal |
| 动效 | Carbon productive motion（`cubic-bezier(0.2, 0, 0.38, 0.9)`），仅保留状态切换的短暂过渡与骨架淡入，完整支持 `prefers-reduced-motion` |
| 对比度 | 正文、次级文字、占位文字、按钮文字与语义标签组合均经脚本校验满足 WCAG AA（正文 ≥ 4.5:1，底线/边框 ≥ 3:1） |

设计上下文记录在 `.impeccable.md`，核心颜色令牌定义在 `packages/core/src/styles.css`，两端通过 `@theme inline` 映射到 Tailwind CSS v4。

## 功能模块

| 模块 | 核心能力 |
| --- | --- |
| 今日概览 | 下一项优先任务、一键开始专注、今日专注目标进度与四项指标、优先推进列表与快速添加、今日总结、今日课程与到期错题入口 |
| 周计划 | 录入 1–6 科当前分与目标分，按分差倒推每周各科时间配比；均衡分配 / 基础优先 / 限时训练三种策略；参考近 7 天专注时长；同周幂等生成或更新学习任务 |
| 学习任务 | 新建、编辑、完成与二次确认删除；P1/P2/P3 优先级、科目、类型、截止日期与预计番茄数；状态页签、关键词与科目筛选、逾期提示、localStorage 持久化 |
| 专注计时 | 25/5 标准专注、45/10 长时专注、15/3 短时专注与 5–120 分钟自定义时长；基于时间戳的防漂移倒计时；任务关联自动累计番茄；本地合成雨声；全屏专注模式；完成自动写入记录 |
| 错题本 | 题干、来源、错因、标签与解析管理；四档掌握度分布与筛选；间隔复习算法按自评（重来 / 困难 / 掌握 / 熟练）计算下次复习日期；主动回忆翻面复习流程 |
| 课程表 | 周一至周日 × 11 个时段（正课与晚自习），科目色条区分，今日列高亮，点击格子编辑或清空课程，支持自定义课程项 |
| 学习分析 | 近 7 天专注柱状图与每日目标线、科目投入排行、14 周专注热力图、连续学习天数、错题掌握度与错因分布 |
| 快捷键与数据 | `Ctrl/⌘ + K` 搜索任务与快捷操作、`N` 新建任务、`Space` 开始/暂停计时、`Esc` 关闭弹窗或退出全屏；JSON 备份导出与导入（Zod 校验）、恢复示例数据、清空确认 |

## 架构与技术栈

Monorepo 包含两个独立构建的应用与一个共享包：

- `apps/web`：Next.js `16.5.3`（App Router）主工作台，承载七大视图、命令面板、Route Handlers（`/api/state`、`/api/tasks`、`/api/health`）以及可选的账号登录与云端同步。
- `apps/lab`：Vite `8.4.6`（Rolldown）实验室，提供独立可运行的桌面专注小组件，以及 Carbon 色彩令牌、字体、按钮、标签、表单与通知的实机预览（同时作为令牌对比度与响应式的验收页）。
- `packages/core`：共享 Zod Schema、日期与统计计算、间隔复习与周计划算法、`StudyStore`（localStorage + BroadcastChannel 跨标签同步）以及 CSS 设计令牌。

| 技术 | 版本 | 说明 |
| --- | --- | --- |
| React | `19.2.9` | `useSyncExternalStore` 订阅外部 Store，计时器每秒更新只触发读数局部渲染 |
| Tailwind CSS | `4.3.5` | v4 `@import "tailwindcss"` + `@theme inline` 映射语义令牌；组件类统一放入 `@layer components` |
| TypeScript | `5.9.3` | `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noUnusedLocals` |
| Zod | `4.6.7` | 表单、API 请求体、localStorage 反序列化与导入备份全链路校验 |
| Clerk | `7.15.3` | 可选账号认证；未配置密钥时不挂载 `ClerkProvider` |
| Neon Postgres + Drizzle | `1.2.2` / `0.45.4` | 可选云端持久化；`(user_id, id)` 复合主键与 `user_id` 行级隔离 |

## 目录结构

```text
.
├── apps/
│   ├── web/                        # Next.js 16 主工作台
│   │   ├── drizzle/                # SQL 迁移文件
│   │   └── src/
│   │       ├── app/                # 页面、API Routes、登录/注册/404/错误/加载页
│   │       ├── components/         # 七大视图、Modal、命令面板、AppShell、StudyProvider
│   │       ├── db/                 # Drizzle Schema 与 Neon Serverless 连接
│   │       └── lib/                # 计时器 Store、雨声合成、身份上下文、状态服务
│   └── lab/                        # Vite 8 专注小组件与 Carbon 设计规范实验室
├── packages/
│   └── core/                       # 共享 Schema / 算法 / Store / 设计令牌（含 Vitest 单测）
├── .github/workflows/ci.yml        # GitHub Actions CI
├── .impeccable.md                  # 设计上下文（人群、品牌语气、设计原则、反参考）
└── pnpm-workspace.yaml
```

## 本地优先与云端同步

1. **默认本机运行**：不配置任何环境变量时，应用完整可用。所有数据写入浏览器 `localStorage` 并通过 Zod 校验，设置面板支持导出 / 导入 JSON 备份。
2. **开启云同步**：同时配置 `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`、`CLERK_SECRET_KEY` 与 `DATABASE_URL`（或 `POSTGRES_URL`）后：
   - `StudyProvider` 启动时请求 `GET /api/state` 拉取云端状态；若云端无记录则自动上传本机初始状态。
   - 后续变更经 1 秒防抖自动 `PUT /api/state`，服务端完成身份校验、Zod 校验与 2MB 体积检查后写入 Postgres。
3. **安全边界**：未通过身份认证的请求在访问数据库前即被 `/api/state` 与 `/api/tasks` 拦截（返回 `401`）；所有 SQL 查询均带 `user_id` 条件。未开启账号登录时，登录/注册路由展示本机模式说明而不暴露配置细节。

## 本地运行与质量验证

环境要求：Node.js ≥ 22.13，pnpm 12.16.1。

```bash
pnpm install

# 启动主工作台（http://localhost:3000），无需环境变量
pnpm dev

# 启动 Vite 8 实验室（http://localhost:5173）
pnpm dev:lab

# 同时启动两个应用
pnpm dev:all

# 完整质量门禁：strict 类型检查 + 单测/API 测试 + ESLint + Vite/Next 生产构建
pnpm verify
```

### 配置账号登录与云端同步（可选）

1. 复制环境变量模板（Next.js 运行时读取 `apps/web/.env.local`）：
   ```bash
   cp .env.example apps/web/.env.local
   ```
2. 在 [Clerk Dashboard](https://dashboard.clerk.com/) 创建应用并启用邮箱验证码登录，填入 `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` 与 `CLERK_SECRET_KEY`。
3. 在 [Neon](https://neon.tech/) 创建 Serverless Postgres 项目，将 Pooled connection string 填入 `DATABASE_URL`。
4. 执行数据库迁移并启动应用：
   ```bash
   pnpm db:migrate
   pnpm dev
   ```

## 部署

### 主工作台（Vercel）

导入仓库后建议使用以下 Monorepo 配置：

- **Root Directory**：`apps/web`
- **Framework Preset**：Next.js
- **Install Command**：`cd ../.. && pnpm install --frozen-lockfile`
- **Build Command**：`cd ../.. && pnpm --filter @study/core typecheck && next build`
- **Environment Variables**：按需配置 Clerk 与 `DATABASE_URL`；不配云同步时可留空。
- 数据库迁移在本地或 CI 执行：`DATABASE_URL=... pnpm db:migrate`（迁移文件位于 `apps/web/drizzle`）。

### 实验室（静态站点）

`apps/lab` 可独立部署为静态站点（Root Directory `apps/lab`，Build Command `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @study/lab build`，Output Directory `dist`）。可通过 `VITE_MAIN_APP_URL` 指定「打开工作台」链接的地址。

## CI 与测试

仓库包含 `.github/workflows/ci.yml`，推送到 `main` 或提交 Pull Request 时自动执行 `typecheck`、`test`、`lint` 与双应用生产构建，并支持同分支新推送自动取消旧任务。

- `packages/core`（11 个 Vitest 用例）：日期合法性、间隔重复排期、连续学习天数、优先级排序、热力图、周计划倒推配时守恒与同周幂等、旧数据迁移、Store CRUD 与备份导入导出回环。
- `apps/web`（4 个测试用例）：未认证请求在访问数据库前被拦截、健康检查接口不泄露环境变量、严格 Schema 校验。
- 浏览器端到端验证（Chromium / Playwright）：桌面 1280/1440px 与移动 375/390px 下 7 个视图及实验室均无横向溢出且底部固定导航可点击；覆盖任务校验与增删改查、专注计时与全屏 ESC、错题详情/翻面/评分、课程编辑、命令面板、设置弹窗、深浅色切换，全程 0 console error / page error。

## 后续方向

- [ ] **PWA 离线支持**：Web App Manifest、Service Worker 预缓存与 IndexedDB 离线队列。
- [ ] **增量同步与冲突合并**：由全量替换升级为基于 `updated_at` 的增量同步与字段级合并。
- [ ] **E2E 测试纳入 CI**：将 Chromium 交互验收脚本固化为 CI 中的 Playwright 测试任务。

## 开源许可

MIT

# 笃学 · 高中生学习工作台

笃学是一款面向高中生的本地优先学习工作台，覆盖任务管理、智能任务拆解与分步执行、配时训练、番茄专注、错题间隔复习、课程表与考试目标周计划。未登录或未配置后端时即可完整使用，数据自动保存在本机浏览器；配置账号与数据库后可开启跨设备同步。

视觉系统以 **Shopify Polaris Design System** 的令牌分层与组件契约为蓝本洁净室实现，采用「白纸、暖灰、墨、梅」配色：白色卡面与顶栏、暖灰画布、墨色主按钮，**梅** `#C56473` 仅用于焦点、链接与数据点缀，辅以四枚和风语义色，建立克制清晰的笃学识别。

![今日概览](./docs/screenshots/today-dashboard.webp)

<table>
  <tr>
    <td width="62%"><img src="./docs/screenshots/focus-timer.webp" alt="专注计时" /></td>
    <td width="38%"><img src="./docs/screenshots/mobile-view.webp" alt="移动端视图" /></td>
  </tr>
</table>

## 设计系统：Polaris 契约（洁净室实现）

### 选型与实现说明

高中生日常面对的是高密度、强时效的任务排期、表格录入与计时数据。Polaris 是经过大规模后台与工作台验证的企业级产品设计体系，Impeccable `typography.md` 也明确点名 Polaris 的固定 `rem` 字号阶梯（按断点调整、不使用 `clamp()` 流式字号）：

- **尺度与语义分层**：`--p-space-*`（4px 基准，0–3200 完整阶梯）、`--p-height-*` / `--p-width-*`、`--p-border-radius-*`（0–full）、`--p-border-width-*`、`--p-breakpoints-*`（xs–xl）、`--p-font-*` 固定 `rem` 字号与 `--p-text-body-*` / `--p-text-heading-*` 组合排印角色、`--p-shadow-*`（含 bevel / inset / 按钮色调阴影）、`--p-motion-*`、`--p-z-index-0..12` 等尺度令牌与 `--p-color-*` 语义角色分离，浅色与深色主题只替换语义映射。
- **墨色主操作 + 梅色点缀**：主按钮使用墨色 `#181816` 与白字，深色主题反转为浅纸按钮与墨字；梅 `#C56473` 只承担焦点、链接、强调进度与数据点缀，单界面占比 ≤ 5%，语义色各守其义。
- **克制的圆角与实体层次**：8px 控件圆角、12px 卡片、16px 弹窗、1px 边框与内嵌 bevel 阴影，既保持工具界面的秩序，也避免直角几何的冷硬。
- **无障碍优先**：控件边界 ≥ 3:1、正文 ≥ 4.5:1、2px 外部焦点环、44px 移动端触控目标与完整的减少动态效果支持。

本项目不安装 `@shopify/polaris`、`@shopify/polaris-tokens` 或 `@shopify/polaris-icons`：上游 Polaris React 已归档且仅声明 React 18 对等依赖（本项目为 React 19）；上游 Polaris 自定义许可证仅授权与 Shopify 软件或服务集成互操作的应用，并要求独立应用视觉上明显区分；Polaris 图标资产仅限 Shopify 平台合作伙伴使用。因此令牌与组件在 `packages/core/src` 中以自有代码洁净室实现，字体使用 OFL 许可的 Inter Variable，图标使用 ISC 许可的 Lucide。

### 落地规范

| 维度 | 规范 |
| --- | --- |
| 主操作与点缀 | 主按钮使用墨色 `#181816`，悬停 `#2b2b28`、按下 `#0f0f0e`，统一配白字；深色主题反转为浅纸 `#f2f2f0` 配墨字。梅 `#C56473` 只用于焦点环、强调进度与数据点缀，浅底链接使用加深梅 `#9e4553` |
| 语义色 | 縹 hanada `#3d6896` 信息、若竹 wakatake `#5e9f7e` 成功、朽葉 kuchiba `#a87a3d` 警告、蘇芳 suoh `#a64953` 错误 / 破坏性操作；各自配同色系浅底、边框与深色文字 |
| 中性表面与文字 | 白色 `#ffffff` 卡面 / 顶栏 → 暖灰 `#f7f7f6` 画布 → 纸灰 `#fbfbfa` 侧栏 → 微填充 `#f2f2f0`；边框 `#dededb`、分隔线 `#e9e9e6`；正文 `#1c1b19`、标题 `#111110`、次要文字 `#4b4a46`、辅助文字 `#6e6d68` |
| 浅色主题 | 画布 `#f7f7f6`，卡片与顶栏 `#ffffff`，侧栏 `#fbfbfa`，正文 `#1c1b19`，标题 `#111110`，次要文字 `#4b4a46`，输入边框 `#8f8d88`；白色卡片通过细边框与轻阴影从画布中分离 |
| 深色主题 | 画布 `#121211`，卡片 `#1c1c1a`，次级表面 `#212120`，正文 `#f2f2f0`，次要文字 `#c8c7c3`，输入边框 `#85847f`；主按钮反转为浅纸色配墨字 |
| 顶栏与导航 | 固定 56px 顶栏浅色为纯白 `#ffffff`、深色为墨色 `#121211`，包含当前位置面包屑与描边设置按钮；桌面 256px 侧栏使用次级纸面，选中项为白色细边框药丸，底部考试目标与本机存储改为紧凑信息卡；移动端保留抽屉与底部 5 项导航 |
| 几何与圆角 | 控件 8px、卡片 12px、弹窗 16px（窄屏贴底 sheet）、复选框 4px、标签 8px、进度条 4px；仅头像圆点等小标识使用全圆 |
| 紧凑密度 | 桌面按钮与输入框 32px 高、导航项 36px、标签 20px、弹窗内边距 16–20px、卡片内边距 12–16px，页面区块间距 16px；移动端仍保留 ≥ 44px 触控目标 |
| 字体 | 英文与数字使用 `@fontsource-variable/inter`（Inter Variable，连续字重 100–900）；正文 450、按钮/标签 550、标题 650、强调 700；中文回退至苹方 / 思源黑体 / 微软雅黑；字号使用固定 rem 阶梯 |
| 图标 | 统一使用 `lucide-react`（16 / 20 / 24px，`stroke-width: 1.8`，统一 `aria-hidden` 与可访问标签） |
| 组件 | Polaris Button（Primary / Secondary / Tertiary / Plain / Danger / Danger Solid / Success，micro / slim / medium / large）、近白 bevel 次要按钮、完整边框 8px 输入框与 2px 焦点环、8px 圆角语义 Badge / Tag、透明选中 Tabs、分段 Switcher、12px 圆角语义 Banner、Action List、Checkbox（含 indeterminate）/ RadioButton、Divider、Link、Spinner、Tooltip、Popover、ButtonGroup、Avatar、inverse Toast、右对齐按钮组页脚 Modal（含 header / title / description 结构） |
| 动效 | productive easing `cubic-bezier(0.25, 0.1, 0.25, 1)`，持续 100–200ms，仅作用于 `transform`、`opacity` 与状态颜色，完整支持 `prefers-reduced-motion` |
| 对比度 | 正文、次级/占位文字、按钮文字、语义标签与顶栏文字均满足 WCAG 2.1 AA（正文 ≥ 4.5:1，边框/焦点/图标 ≥ 3:1），由单元测试自动校验 |

设计上下文记录在 `.impeccable.md`，尺度与语义令牌定义在 `packages/core/src/styles.css`，共享组件层定义在 `packages/core/src/components.css`，两端通过 `@theme inline` 映射到 Tailwind CSS v4（主工作台与实验室均直接引用 `--p-color-*` / `--p-font-*` 语义令牌）。热力图与掌握度色阶同样收口为 `--p-color-heatmap-*` / `--p-color-mastery-*` 语义角色，深浅主题自动切换。色板由 `packages/core/src/design-contract.test.ts` 锁定（含旧版深松绿 / 矿物蓝残留检查与浅色、深色、外壳三套 WCAG AA 对比度校验）。

## 功能模块

| 模块 | 核心能力 |
| --- | --- |
| 今日概览 | 首次打开提供内联起步表单（自动识别科目）与直达考试设置；未设置考试名称时不显示虚构“100 天”倒计时；优先任务一键开始专注或标记完成；完成列表原地保留可手动收起；全完成印章卡、今日专注目标进度与四项指标、到期错题入口 |
| 周计划 | 录入 1–6 科当前分与目标分，按分差倒推每周各科时间配比；均衡分配 / 基础优先 / 限时训练三种策略；参考近 7 天专注时长；同周幂等生成或更新学习任务 |
| 学习任务 | 新建、编辑、完成与可撤销删除（含二次确认）；勾选完成时行位置保持稳定（切换筛选再重排），标题划线平滑过渡、复选框微印章动效；P1/P2/P3 优先级、科目、类型、截止日期与预计番茄数；状态页签支持方向键/Home/End 切换、关键词与科目筛选、localStorage 持久化；未完成任务可一键「拆解步骤」 |
| 任务拆解 | 输入大任务标题即可识别题量范围（如「第 5–20 题」「12 题」）并按科目特点与五种策略（最小起步 / 常规推进 / 套卷限时 / 背诵记忆 / 错题重做）生成 3–6 个步骤，每步带分钟预算、动作说明与可核对的「产出物」；时间按最大余数法精确守恒；支持「分步执行」模式逐步计时（到点温和提示、超时正计时、刷新/切页恢复），完成本步超过 1 分钟自动记入专注统计；也可一键幂等生成关联学习任务（按截止日期自动分摊日期、不覆盖已完成进度）；方案删除可撤销 |
| 配时训练 | 内置新高考数学、物理、语文、英语与选考通用 75 分钟卷模板，精确对齐分值与时长；可自定义板块名称、分值、计划用时与超时提醒线、目标得分率，自动校验预算超支、提醒线倒挂与分值缺口，支持按比例一键收敛到考试总时长并保存为常用方案；计时演练按时间戳防漂移，支持暂停、完成本板块与超时跳过，到提醒线响铃提示止损，刷新页面后可恢复；结束后生成各板块计划 vs 实际用时对比、预估得分与改进建议，自动存入历史记录并可一键将超时板块转化为限时训练任务 |
| 专注计时 | 25/5 标准专注、45/10 长时专注、15/3 短时专注与 5–120 分钟自定义时长；基于时间戳的防漂移倒计时；任务关联自动累计番茄；本地合成雨声（含完成提示音复用同一 AudioContext 并在首次手势解锁）；全屏专注模式；结束或完成一段后展示「专注回执」（记录分钟、任务番茄变化、目标达成提示、一键开始休息 / 再专注一段 / 标记任务完成） |
| 错题本 | 题干、来源、错因、标签与解析管理；四档掌握度分布与筛选；间隔复习算法按自评（重来 / 困难 / 掌握 / 熟练）计算下次复习日期；区分「单题复习」与「到期复习」队列；主动回忆支持 `Space` 查看解析、`1–4` 评分、「重评上一题」快照恢复与复习完一键继续其余到期题；删除错题可撤销 |
| 课程表 | 周一至周日 × 11 个时段（正课与晚自习），科目色条区分，今日列高亮，点击格子编辑或清空课程，支持自定义课程项 |
| 学习分析 | 近 7 天专注柱状图与每日目标线、科目投入排行、14 周专注热力图、连续学习天数、错题掌握度与错因分布 |
| 学习印记 | 8 枚里程碑印章（首次任务、首段专注、目标达成、首次复习、连续七天、十项完成、五十段专注、隐藏「梅花书签」）；已达成项持久化保留；侧栏「本机存储」卡与设置面板均可打开；短时间连点左上角笃学书签 5 次（或键盘 Konami 序列 ↑↑↓↓←→←→BA）可点亮书签上的梅花纹样并解锁隐藏印记 |
| 快捷键与数据 | `Ctrl/⌘ + K` 搜索任务与快捷操作（直接输入文字回车或 `Shift + Enter` 快速创建今日任务并识别科目，也可直接将输入文字送入任务拆解）、`N` 新建任务、`Ctrl/⌘ + Z` 撤销上一步任务/错题操作、`Space` 开始/暂停计时（专注页与配时演练）、复习中 `Space` 翻面与 `1–4` 评分、`Esc` 关闭弹窗或退出全屏；JSON 备份导出与导入（Zod 校验，自动兼容旧版缺少拆解/配时字段的备份，导入可撤销）、清空数据 9 秒内可撤销恢复 |

## 架构与技术栈

Monorepo 包含两个独立构建的应用与一个共享包：

- `apps/web`：Next.js `16.5.3`（App Router）主工作台，承载九大视图、命令面板、Route Handlers（`/api/state`、`/api/tasks`、`/api/health`）以及可选的账号登录与云端同步。
- `apps/lab`：Vite `8.4.6`（Rolldown）实验室，提供独立可运行的专注小组件，以及 Polaris 契约验收页：实时读取计算样式的色彩角色色板、Inter Variable 字重与固定 rem 字号标本、按钮/标签/表单/页签/提示条/选择控件/浮层/圆角与阴影刻度预览。
- `packages/core`：共享 Zod Schema、日期与统计计算、间隔复习与周计划算法、`StudyStore`（localStorage + BroadcastChannel 跨标签同步）以及 `styles.css` 令牌层与 `components.css` 组件层。

| 技术 | 版本 | 说明 |
| --- | --- | --- |
| React | `19.2.9` | `useSyncExternalStore` 订阅外部 Store，计时器每秒更新只触发读数局部渲染 |
| Tailwind CSS | `4.3.5` | v4 `@import "tailwindcss"` + `@theme inline` 映射语义令牌；共享组件类集中在 `@study/core/components.css` |
| TypeScript | `5.9.3` | `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noUnusedLocals` |
| Zod | `4.6.7` | 表单、API 请求体、localStorage 反序列化与导入备份全链路校验 |
| Lucide | `1.96.0` | 统一图标库，经 `apps/web/src/components/icons.ts` 映射为语义化图标名 |
| Inter Variable | `5.3.1` | `@fontsource-variable/inter` 本地字体资源，支持 450 / 550 / 650 / 700 连续字重 |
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
│   │       ├── components/         # 九大视图（含任务拆解、配时训练）、Modal、命令面板、AppShell、StudyProvider、图标映射
│   │       ├── db/                 # Drizzle Schema 与 Neon Serverless 连接
│   │       └── lib/                # 计时器 Store、雨声合成、身份上下文、状态服务
│   └── lab/                        # Vite 8 专注小组件与 Polaris 设计契约实验室
├── packages/
│   └── core/                       # 共享 Schema / 算法 / Store / 令牌与组件层（含 Vitest 单测）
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
- 数据库迁移在本地或 CI 执行：`DATABASE_URL=... pnpm db:migrate`（迁移文件位于 `apps/web/drizzle`）。若部署时未执行迁移，首次云端请求也会自动执行幂等建表（每个服务实例仅一次），无需额外配置；规范 migration 仍建议纳入 CI。

### 实验室（静态站点）

`apps/lab` 可独立部署为静态站点（Root Directory `apps/lab`，Build Command `cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @study/lab build`，Output Directory `dist`）。可通过 `VITE_MAIN_APP_URL` 指定「打开工作台」链接的地址。

## CI 与测试

仓库包含 `.github/workflows/ci.yml`，推送到 `main` 或提交 Pull Request 时自动执行 `typecheck`、`test`、`lint` 与双应用生产构建，并支持同分支新推送自动取消旧任务。

- `packages/core`（39 个 Vitest 用例）：30 个核心逻辑与新增工具算法用例覆盖日期合法性、间隔重复排期、连续学习天数、优先级排序、热力图、周计划倒推配时守恒与同周幂等、旧数据迁移、Store CRUD、快照恢复、备份导入导出回环，以及拆解步骤跨预算/策略时间精确守恒、范围题量解析、拆解方案幂等入任务与恢复、配时模板预算守恒与重平衡、配时得分/建议/训练任务生成与新旧备份兼容；另有 8 个设计契约用例——无 Carbon 令牌/色值/字体残留、`--p-*` 完整尺度（间距 / 尺寸 / 断点 / 圆角 / 字重 / 阴影 / 动效 / z-index）与 `--p-text-body-*` / `--p-text-heading-*` 排印角色齐全、浅色/深色/外壳色板 WCAG AA 对比度、组件层 Polaris 关键契约与桥接别名纯 `var(--p-*)` 引用（组件层不含裸 hex、不使用 `clamp()`）。
- `apps/web`（31 个测试用例）：计时器防漂移与阶段切换、配时演练状态机（暂停/恢复/跳题/提前交卷/存储回环）、学习印记评估与已解锁保留、任务科目关键词推断、数据库幂等建表、状态服务（含拆解与配时集合清洗）、未认证请求拦截、健康检查接口不泄露环境变量与严格 Schema 校验。
- 浏览器端到端验证（Chromium / Playwright）：桌面 1440/1280px 与移动 375/390px 下 7 个视图无横向溢出且底部固定导航可点击；覆盖首次起步真实状态、任务勾选稳定行序与撤销（含 `Ctrl/⌘ Z`）、删除与清空撤销、考试目标聚焦填写、命令面板快速建任务与科目推断、单题/到期错题键盘翻面评分与重评上一题、专注提前结束回执与休息入口、隐藏梅花书签彩蛋与学习印记持久化、深浅色切换与减少动态效果，全程 0 console error / page error。

## 后续方向

- [ ] **PWA 离线支持**：Web App Manifest、Service Worker 预缓存与 IndexedDB 离线队列。
- [ ] **增量同步与冲突合并**：由全量替换升级为基于 `updated_at` 的增量同步与字段级合并。
- [ ] **E2E 测试纳入 CI**：将 Chromium 交互验收脚本固化为 CI 中的 Playwright 测试任务。
- [ ] **配时方案分享码**：将自定义配时模板编码为短字符串，方便同学间直接导入同一份试卷配时方案。

## 开源许可

MIT

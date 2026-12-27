import { addDaysKey, daysBetween, formatMinutes } from "./date";
import { TASK_KIND_META, type ActionPlan, type DecomposeMode, type Subject, type Task, type TaskKind } from "./schemas";

export type ActionStepDraft = Omit<ActionPlan["steps"][number], "id" | "done">;

export interface DecomposeInput {
  title: string;
  subject: Subject;
  mode: DecomposeMode;
  budgetMinutes: number;
}

interface SubjectCues {
  prep: string;
  focusPoint: string;
  verify: string;
  reviewQuestion: string;
}

const SUBJECT_CUES: Record<Subject, SubjectCues> = {
  数学: {
    prep: "列出涉及的定义、公式与适用条件",
    focusPoint: "标注题干条件与所求量的对应关系",
    verify: "核对计算符号、定义域、单位与分类讨论是否完备",
    reviewQuestion: "这一步为什么这样变形，条件用在哪里？",
  },
  物理: {
    prep: "画出受力图或过程示意图并列出已知量（含单位）",
    focusPoint: "按物理过程分段，选取对应定律列方程",
    verify: "检查量纲、矢量方向、有效数字与边界情形",
    reviewQuestion: "研究对象是谁，经历了哪几个物理过程？",
  },
  化学: {
    prep: "圈出物质类别、反应条件与核心守恒关系",
    focusPoint: "逐空定位考点，方程式写全配平与条件",
    verify: "核对电荷/原子守恒、反应条件与状态符号",
    reviewQuestion: "为什么发生这个反应，遵循哪种守恒？",
  },
  生物: {
    prep: "圈出实验自变量、因变量与对照组",
    focusPoint: "用教材规范术语作答并写出因果链条",
    verify: "核对术语准确性，避免口语化与因果倒置",
    reviewQuestion: "结论成立的前提条件和实验证据是什么？",
  },
  语文: {
    prep: "标注题干指令词（概括、赏析、作用）与分值",
    focusPoint: "先回原文找依据，再按分点结构组织答案",
    verify: "对照原文检查要点是否遗漏、术语是否准确",
    reviewQuestion: "答案要点分别来自原文哪一句或哪一段？",
  },
  英语: {
    prep: "扫读题干定位关键词，标出长难句主谓结构",
    focusPoint: "逐句翻译关键句，按题型规则排除干扰项",
    verify: "核对时态语态、单复数与拼写，检查逻辑连接词",
    reviewQuestion: "正确选项在原文中的同义替换词是哪一组？",
  },
  政治: {
    prep: "列出相关原理名称与核心方法论关键词",
    focusPoint: "按「原理 + 材料对应句」两段式组织要点",
    verify: "核对原理适用范围与材料扣题程度",
    reviewQuestion: "材料中的哪句话对应这条原理？",
  },
  历史: {
    prep: "标出时间、空间与时代背景关键词",
    focusPoint: "按政治、经济、文化三个维度提取材料信息",
    verify: "检查时间顺序、因果逻辑与阶段特征表述",
    reviewQuestion: "这一事件发生的时代背景与直接影响分别是什么？",
  },
  地理: {
    prep: "判读图表坐标、图例与经纬度/等高线信息",
    focusPoint: "按自然（气地水土生）与人文要素逐项分析",
    verify: "核对方向、单位、因果关系与区域特殊条件",
    reviewQuestion: "这个地理现象的主导区位因素是什么？",
  },
};

/** Infer a decomposition mode from natural task wording (no network request). */
export function inferDecomposeMode(text: string): DecomposeMode {
  if (/错题|重做|订正|错因/.test(text)) return "mistake";
  if (/套卷|真题|模拟卷|整卷|限时|联考|周测/.test(text)) return "paper";
  if (/背|默写|单词|词汇|古文|古诗文|知识点|模板/.test(text)) return "recite";
  if (/不知从哪|先看|简单过一遍|随便做|没时间|只剩/.test(text)) return "start";
  return "steady";
}

export function extractScope(title: string): { count: number | null; unit: string; label: string; startIndex: number | null } {
  const rangeMatch = title.match(/(\d+)\s*[-–~—至]\s*(\d+)\s*(题|道|页|面|章|节|篇|组|个)/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    const unit = rangeMatch[3] ?? "题";
    if (end >= start && end - start + 1 <= 500) {
      return { count: end - start + 1, unit, label: `第 ${start}–${end} ${unit}`, startIndex: start };
    }
  }
  const countMatch = title.match(/(\d+)\s*(题|道|页|面|章|节|篇|单元|组|个|词)/);
  if (countMatch) {
    const count = Number(countMatch[1]);
    const unit = countMatch[2] === "面" ? "页" : (countMatch[2] ?? "组");
    if (count >= 1 && count <= 500) {
      return { count, unit, label: `${count} ${unit}`, startIndex: 1 };
    }
  }
  return { count: null, unit: "部分", label: "核心范围", startIndex: null };
}

/** Largest-remainder style integer allocator with hard [min, max] bounds and exact sum. */
export function distributeMinutes(totalMinutes: number, weights: readonly number[], min = 3, max = 90): number[] {
  if (weights.length === 0) return [];
  const total = Math.max(min * weights.length, Math.min(max * weights.length, Math.round(totalMinutes)));
  const positive = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 1));
  const weightSum = positive.reduce((a, b) => a + b, 0);

  const items = positive.map((weight) => {
    const exact = (weight / weightSum) * total;
    const count = Math.max(min, Math.min(max, Math.floor(exact)));
    return { count, remainder: exact - Math.floor(exact) };
  });

  let diff = total - items.reduce((sum, item) => sum + item.count, 0);
  for (let guard = 0; diff !== 0 && guard < 10_000; guard += 1) {
    let moved = false;
    const order = items.map((item, index) => ({ index, remainder: item.remainder }))
      .sort((a, b) => diff > 0 ? b.remainder - a.remainder || a.index - b.index : a.remainder - b.remainder || a.index - b.index);
    for (const { index } of order) {
      if (diff === 0) break;
      const item = items[index]!;
      if (diff > 0 && item.count < max) {
        item.count += 1;
        diff -= 1;
        moved = true;
      } else if (diff < 0 && item.count > min) {
        item.count -= 1;
        diff += 1;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return items.map((item) => item.count);
}

function splitCountLabel(count: number | null, unit: string, part: number, parts: number, startIndex: number | null = 1): string {
  if (!count) return parts === 2 ? (part === 0 ? "前半部分" : "后半部分") : `第 ${part + 1}/${parts} 组`;
  const base = Math.floor(count / parts);
  const extra = count % parts;
  const relativeStart = part * base + Math.min(part, extra) + 1;
  const relativeEnd = relativeStart + base + (part < extra ? 1 : 0) - 1;
  const offset = (startIndex ?? 1) - 1;
  const start = relativeStart + offset;
  const end = relativeEnd + offset;
  return start === end ? `第 ${start} ${unit}` : `第 ${start}–${end} ${unit}`;
}

function chooseWorkParts(budgetMinutes: number, mode: DecomposeMode): number {
  if (mode === "start") return 1;
  if (budgetMinutes < 22) return 2;
  if (budgetMinutes < 50) return 2;
  return 3;
}

/**
 * Deterministic subject-aware task decomposition.
 * Every step has a concrete output artifact and its minutes sum exactly to budgetMinutes.
 */
export function buildDecomposition(input: DecomposeInput): ActionStepDraft[] {
  const budget = Math.max(10, Math.min(240, Math.round(input.budgetMinutes)));
  const scope = extractScope(input.title);
  const cue = SUBJECT_CUES[input.subject];

  let specs: Array<{ title: string; detail: string; artifact: string; weight: number; kind: TaskKind }> = [];

  if (input.mode === "start") {
    specs = [
      {
        title: "摊开资料，划出最小范围",
        detail: `只准备本次需要的资料；${cue.prep}。圈出本次要完成的 ${scope.label}，不追求一次做完。`,
        artifact: "圈定范围的资料页",
        weight: 0.2,
        kind: "review",
      },
      {
        title: `先完整做完${scope.label}的第一小步`,
        detail: `从最熟或最简单的一道开始动手，${cue.focusPoint}。遇到卡点超过 3 分钟先做个问号标记并往下走。`,
        artifact: "第一份可核对的手写/作答记录",
        weight: 0.55,
        kind: "homework",
      },
      {
        title: "核对结果并写下下一步",
        detail: `${cue.verify}。把没弄懂的问号整理成一句话，写进备注，下次直接从它开始。`,
        artifact: "核对标记 + 下一步提示",
        weight: 0.25,
        kind: "review",
      },
    ];
  } else if (input.mode === "paper") {
    specs = [
      {
        title: "浏览全卷并划分时间预算",
        detail: `快速翻阅 ${scope.label}，按分值与熟悉度标记 A（稳拿）/B（需思考）/C（压轴）三档，先在草稿纸写下各段截止时刻。`,
        artifact: "A/B/C 标记与时间段草稿",
        weight: 0.08,
        kind: "paper",
      },
      {
        title: "第一限时块：先做 A 档与基础题",
        detail: `完成 ${splitCountLabel(scope.count, scope.unit, 0, 2)} 中的 A 档题目。${cue.focusPoint}。单题达到预计用时 1.2 倍仍无思路即跳过。`,
        artifact: "基础与中档题作答",
        weight: 0.34,
        kind: "paper",
      },
      {
        title: "第二限时块：攻坚 B/C 档题",
        detail: `回头处理 ${splitCountLabel(scope.count, scope.unit, 1, 2)} 中剩余的 B/C 档题目，优先拿前两问或关键步骤分，不在最后一问死磕。`,
        artifact: "剩余题目作答与步骤分",
        weight: 0.28,
        kind: "paper",
      },
      {
        title: "立即核对客观题与计算结果",
        detail: `对照答案先批客观题和填空，${cue.verify}。错题先标错误类型（概念/审题/计算/时间），暂不抄解析。`,
        artifact: "批改记录与错因标签",
        weight: 0.18,
        kind: "review",
      },
      {
        title: "订正错题并记入错题本",
        detail: `挑选最有价值的 1–3 道错题写清正确切入点和断点，录入「错题本」以便到期自动复习。`,
        artifact: "错题订正与入库",
        weight: 0.12,
        kind: "mistake",
      },
    ];
  } else if (input.mode === "recite") {
    const unitCount = scope.count ?? 4;
    specs = [
      {
        title: "搭建记忆框架与关键词卡",
        detail: `通读 ${scope.label}，按逻辑或时间顺序整理成不超过 7 个骨架关键词。${cue.prep}。`,
        artifact: "一页骨架关键词表",
        weight: 0.18,
        kind: "recite",
      },
      {
        title: "第一轮：读背与遮挡回忆（前半）",
        detail: `处理第 1 至 ${Math.max(1, Math.ceil(unitCount / 2))} 组内容。看 2 分钟立即遮住原文复述，卡壳处用不同颜色标记，不直接照抄。`,
        artifact: "前半部分卡壳标记",
        weight: 0.24,
        kind: "recite",
      },
      {
        title: "第二轮：读背与遮挡回忆（后半）",
        detail: `处理剩余内容并主动回忆第 1 组骨架。${cue.focusPoint}。对卡壳超过 2 次的条目单独编号。`,
        artifact: "后半部分与编号卡壳清单",
        weight: 0.24,
        kind: "recite",
      },
      {
        title: "交叉默写与易错点核验",
        detail: `打乱骨架顺序抽查 5 个点，进行默写或口述。${cue.verify}。`,
        artifact: "抽查默写核对结果",
        weight: 0.2,
        kind: "review",
      },
      {
        title: "只看卡壳清单做最后一次回忆",
        detail: `合上全部笔记，仅针对编号卡壳点做最后一次主动回忆，并安排明天早读再测一次。`,
        artifact: "明日早读复测清单",
        weight: 0.14,
        kind: "recite",
      },
    ];
  } else if (input.mode === "mistake") {
    specs = [
      {
        title: "筛选错题并按错因归类",
        detail: `从 ${scope.label} 中挑出重做价值最高的题目（跳过纯粗心计算题），按概念不清、审题偏差、思路卡点归类。`,
        artifact: "错题优先级与错因分类",
        weight: 0.18,
        kind: "mistake",
      },
      {
        title: "遮住解析独立重做第一批",
        detail: `不看原答案完整写出 ${splitCountLabel(scope.count ?? 6, scope.unit, 0, 2)} 的解题过程，严格计时并标注卡住的步骤编号。`,
        artifact: "独立重做的完整过程",
        weight: 0.28,
        kind: "mistake",
      },
      {
        title: "遮住解析独立重做第二批",
        detail: `继续完成 ${splitCountLabel(scope.count ?? 6, scope.unit, 1, 2)}。每道题做完先自问：「${cue.reviewQuestion}」`,
        artifact: "第二批重做过程",
        weight: 0.24,
        kind: "mistake",
      },
      {
        title: "对比解析定位「第一个断点」",
        detail: `只对照答案找自己第一次偏离正确思路的那一行，用一句话写清断点原因，${cue.verify}。`,
        artifact: "逐题一句话断点记录",
        weight: 0.18,
        kind: "review",
      },
      {
        title: "合上答案口头复述并更新错题本",
        detail: `随机抽 2 题用自己的话讲一遍解题路径，随后在错题本中按掌握情况自评，让系统安排下次复习。`,
        artifact: "口头复述确认与自评",
        weight: 0.12,
        kind: "review",
      },
    ];
  } else {
    // steady
    const parts = chooseWorkParts(budget, "steady");
    specs = [
      {
        title: "明确完成标准与资料准备",
        detail: `确认 ${scope.label} 的具体页码/题号与完成标准（如正确率、是否需订正），${cue.prep}。`,
        artifact: "明确的任务边界清单",
        weight: 0.12,
        kind: input.mode === "steady" ? "homework" : "review",
      },
      ...Array.from({ length: parts }, (_, part) => ({
        title: `专注推进：${splitCountLabel(scope.count, scope.unit, part, parts, scope.startIndex)}`,
        detail: `${cue.focusPoint}。本段只处理 ${splitCountLabel(scope.count, scope.unit, part, parts, scope.startIndex)}，中途不翻手机；难题先标记号，统一在订正段处理。`,
        artifact: `${splitCountLabel(scope.count, scope.unit, part, parts, scope.startIndex)}作答痕迹`,
        weight: part === 0 ? 0.25 : 0.23,
        kind: "homework" as const,
      })),
      {
        title: "集中订正与归纳方法",
        detail: `一次性核对答案并处理前面标记的难题。${cue.verify}。把共性错误归纳成一句话写进总结。`,
        artifact: "订正记录与一句方法总结",
        weight: 0.18,
        kind: "review",
      },
    ];
  }

  const maxStepsByBudget = Math.max(2, Math.floor(budget / 3));
  if (specs.length > maxStepsByBudget) specs = specs.slice(0, maxStepsByBudget);
  const minutesList = distributeMinutes(budget, specs.map((s) => s.weight));
  return specs.map((spec, index) => ({
    title: spec.title.slice(0, 80),
    detail: spec.detail.slice(0, 240),
    artifact: spec.artifact.slice(0, 80),
    minutes: minutesList[index] ?? 5,
    kind: spec.kind,
  }));
}

export type ActionPlanTaskDraft = Pick<
  Task,
  "id" | "title" | "subject" | "priority" | "kind" | "dueDate" | "estimatedPomodoros" | "notes"
>;

/** Convert a decomposition plan into deterministic, date-spread task drafts. */
export function actionPlanToTasks(plan: ActionPlan, todayKey: string): ActionPlanTaskDraft[] {
  const daysLeft = Math.max(0, daysBetween(todayKey, plan.dueDate));
  return plan.steps.map((step, index) => {
    const dueOffset = daysLeft === 0 ? 0 : Math.min(daysLeft, Math.floor((index * (daysLeft + 1)) / plan.steps.length));
    const estimatedPomodoros = Math.max(1, Math.min(16, Math.round(step.minutes / 25)));
    return {
      id: `decomp-${plan.id}-${index}`.slice(0, 80),
      title: `${plan.title}｜${step.title}`.slice(0, 120),
      subject: plan.subject,
      priority: index === 0 ? "high" : "medium",
      kind: step.kind,
      dueDate: addDaysKey(todayKey, dueOffset),
      estimatedPomodoros,
      notes: `【预计 ${formatMinutes(step.minutes)} · 第 ${index + 1}/${plan.steps.length} 步】${step.detail}\n产出：${step.artifact}（${TASK_KIND_META[step.kind]}）`.slice(0, 500),
    };
  });
}

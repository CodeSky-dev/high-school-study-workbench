import { addDaysKey, toDateKey } from "./date";
import type { AppState, CourseSlot, FocusSession, Mistake, Subject, Task } from "./schemas";

function makeId(prefix: string, index: number): string {
  return `${prefix}-${String(index).padStart(3, "0")}`;
}

const DEFAULT_TIMETABLE: Record<number, Record<string, string>> = {
  1: { p1: "语文", p2: "数学", p3: "英语", p4: "物理", p5: "化学", p6: "生物", p7: "体育", p8: "数学", e1: "晚自习", e2: "数学", e3: "英语" },
  2: { p1: "英语", p2: "物理", p3: "数学", p4: "语文", p5: "生物", p6: "化学", p7: "地理", p8: "班会", e1: "晚自习", e2: "物理", e3: "语文" },
  3: { p1: "数学", p2: "化学", p3: "物理", p4: "英语", p5: "语文", p6: "地理", p7: "生物", p8: "自习", e1: "周测复盘", e2: "英语", e3: "数学" },
  4: { p1: "物理", p2: "语文", p3: "化学", p4: "数学", p5: "英语", p6: "数学", p7: "生物", p8: "体育", e1: "晚自习", e2: "化学", e3: "错题整理" },
  5: { p1: "语文", p2: "英语", p3: "数学", p4: "生物", p5: "物理", p6: "化学", p7: "地理", p8: "自习", e1: "周总结", e2: "英语", e3: "数学" },
  6: { p1: "数学周练", p2: "理综限时", p3: "错题整理", e2: "自主学习" },
  7: { p5: "英语阅读", p6: "周计划制定", e1: "晚自习", e2: "预习物理", e3: "背诵复盘" },
};

export function createSeedCourses(): CourseSlot[] {
  const courses: CourseSlot[] = [];
  for (const [dayText, slots] of Object.entries(DEFAULT_TIMETABLE)) {
    const dayOfWeek = Number(dayText);
    for (const [periodId, title] of Object.entries(slots)) {
      courses.push({ id: `course-${dayOfWeek}-${periodId}`, dayOfWeek, periodId, title });
    }
  }
  return courses;
}

export function createSeedState(referenceDate: Date = new Date()): AppState {
  const today = toDateKey(referenceDate);
  const stamp = referenceDate.toISOString();

  const tasks: Task[] = [
    {
      id: makeId("task", 1),
      title: "导数含参单调性错题重做（12 题）",
      subject: "数学",
      priority: "high",
      kind: "mistake",
      dueDate: today,
      estimatedPomodoros: 3,
      completedPomodoros: 1,
      completed: false,
      notes: "重点看端点效应与二次求导的边界条件",
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("task", 2),
      title: "电磁感应综合卷限时训练（45 分钟）",
      subject: "物理",
      priority: "high",
      kind: "paper",
      dueDate: today,
      estimatedPomodoros: 2,
      completedPomodoros: 0,
      completed: false,
      notes: "严格计时，做完立刻对答案标出卡壳步骤",
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("task", 3),
      title: "英语核心词 List 18 复习 + 听写",
      subject: "英语",
      priority: "medium",
      kind: "recite",
      dueDate: today,
      estimatedPomodoros: 1,
      completedPomodoros: 0,
      completed: false,
      notes: "遮住中文自测，错词单独抄进活页本",
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("task", 4),
      title: "盐类水解平衡移动笔记复盘",
      subject: "化学",
      priority: "medium",
      kind: "review",
      dueDate: today,
      estimatedPomodoros: 2,
      completedPomodoros: 0,
      completed: false,
      notes: "画出温度/浓度/外加酸碱三张思维导图",
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("task", 5),
      title: "文言文实词 120 例（第 4 组）",
      subject: "语文",
      priority: "low",
      kind: "recite",
      dueDate: addDaysKey(today, 1),
      estimatedPomodoros: 1,
      completedPomodoros: 0,
      completed: false,
      notes: "结合例句记一词多义，不死记释义",
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("task", 6),
      title: "遗传系谱图与异常比例专项（2 课时）",
      subject: "生物",
      priority: "medium",
      kind: "review",
      dueDate: addDaysKey(today, 2),
      estimatedPomodoros: 4,
      completedPomodoros: 1,
      completed: false,
      notes: "先判断显隐性，再写基因型概率分叉树",
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("task", 7),
      title: "早读：必修古诗文默写易错字过关",
      subject: "语文",
      priority: "medium",
      kind: "recite",
      dueDate: today,
      estimatedPomodoros: 1,
      completedPomodoros: 1,
      completed: true,
      notes: "",
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("task", 8),
      title: "整理上周物理周测卷面与失分统计",
      subject: "物理",
      priority: "low",
      kind: "review",
      dueDate: addDaysKey(today, -1),
      estimatedPomodoros: 1,
      completedPomodoros: 0,
      completed: false,
      notes: "补完后把典型错题录入错题本",
      createdAt: stamp,
      updatedAt: stamp,
    },
  ];

  const mistakes: Mistake[] = [
    {
      id: makeId("mis", 1),
      title: "已知单调性求参数范围：漏掉端点与二阶导符号讨论",
      subject: "数学",
      reason: "concept",
      mastery: 1,
      source: "2026 届高三期中联考 · 理数 21 题",
      question: "函数 f(x) = e^x - ax² - x 在 (0,+∞) 单调递增，求实数 a 的取值范围。",
      solution: "转化为 f'(x) = e^x - 2ax - 1 ≥ 0 在 x > 0 恒成立，分离参数后用洛必达/切线放缩求极限，注意 x→0 边界与等号能否取到。",
      tags: ["导数", "恒成立"],
      nextReviewDate: today,
      reviewCount: 2,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("mis", 2),
      title: "板块模型中静摩擦力方向判断反了",
      subject: "物理",
      reason: "method",
      mastery: 0,
      source: "黄冈中学月考 · 压轴 24 题",
      question: "水平传送带加速阶段，木块与滑板之间摩擦力方向与相对运动趋势如何判定？",
      solution: "先假设接触面光滑求两者各自加速度，再比较相对滑动趋势；隔离法列牛顿第二定律，最后检查共速临界点。",
      tags: ["牛顿定律", "板块模型"],
      nextReviewDate: today,
      reviewCount: 0,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("mis", 3),
      title: "Na₂CO₃ 溶液中离子浓度大小排序与质子守恒",
      subject: "化学",
      reason: "memory",
      mastery: 2,
      source: "校本作业 · 水溶液专题",
      question: "写出 Na₂CO₃ 溶液中 c(Na⁺)、c(CO₃²⁻)、c(HCO₃⁻)、c(OH⁻) 的大小顺序与质子守恒式。",
      solution: "水解为主、二级水解弱；质子守恒 c(H⁺)+c(HCO₃⁻)+2c(H₂CO₃)=c(OH⁻)，电荷守恒与物料守恒联立可快速验证。",
      tags: ["离子平衡", "守恒"],
      nextReviewDate: today,
      reviewCount: 3,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("mis", 4),
      title: "非谓语动词作状语时忽略逻辑主语一致",
      subject: "英语",
      reason: "reading",
      mastery: 1,
      source: "2026 新高考 I 卷模拟 · 语法填空",
      question: "____ (see) from space, the earth looks like a blue ball. 混淆 seeing 与 seen。",
      solution: "先找句子的真正主语 the earth，判断与 see 是被动关系，故用过去分词 Seen。",
      tags: ["非谓语", "长难句"],
      nextReviewDate: addDaysKey(today, 1),
      reviewCount: 1,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId("mis", 5),
      title: "锋面气旋中冷暖锋位置与雨区范围误判",
      subject: "地理",
      reason: "concept",
      mastery: 3,
      source: "高二区域地理阶段测",
      question: "北半球低气压中心左侧槽线与右侧槽线分别对应哪种锋面？雨区位于锋前还是锋后？",
      solution: "北半球气旋逆时针辐合：左槽冷锋（雨区主要在锋后），右槽暖锋（雨区主要在锋前）。",
      tags: ["天气系统"],
      nextReviewDate: addDaysKey(today, 5),
      reviewCount: 4,
      createdAt: stamp,
      updatedAt: stamp,
    },
  ];

  const sessions: FocusSession[] = [];
  const subjectsCycle: Subject[] = ["数学", "物理", "英语", "化学", "语文", "生物"];
  let seed = 20261226;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let sessionIndex = 1;
  for (let offset = -83; offset <= 0; offset++) {
    const key = addDaysKey(today, offset);
    const count = offset === 0 ? 2 : rand() < 0.14 ? 0 : rand() < 0.45 ? 1 : rand() < 0.82 ? 2 : 3;
    for (let i = 0; i < count; i++) {
      const minutes = offset === 0 ? (i === 0 ? 45 : 25) : rand() < 0.35 ? 45 : 25;
      const hour = offset === 0 ? (i === 0 ? 8 : 10) : 19 + Math.floor(rand() * 3);
      const minute = Math.floor(rand() * 50);
      const started = new Date(referenceDate);
      started.setDate(started.getDate() + offset);
      started.setHours(hour, minute, 0, 0);
      const completed = new Date(started.getTime() + minutes * 60_000);
      sessions.push({
        id: makeId("session", sessionIndex++),
        taskId: null,
        subject: subjectsCycle[Math.floor(rand() * subjectsCycle.length)] ?? "数学",
        minutes,
        mode: minutes === 45 ? "long" : "pomodoro",
        date: key,
        startedAt: started.toISOString(),
        completedAt: completed.toISOString(),
      });
    }
  }

  return {
    version: 1,
    profile: {
      studentName: "林同学",
      grade: "高二",
      targetUniversity: "南方科技大学",
      examName: "期末联考",
      examDate: addDaysKey(today, 42),
      dailyFocusGoalMinutes: 180,
      motto: "把大目标拆成今天的一小节，做完它。",
    },
    tasks,
    mistakes,
    courses: createSeedCourses(),
    sessions,
    studyPlan: {
      subjects: [
        { subject: "数学", currentScore: 92, targetScore: 120 },
        { subject: "物理", currentScore: 68, targetScore: 85 },
        { subject: "英语", currentScore: 108, targetScore: 120 },
      ],
      weeklyMinutes: 300,
      strategy: "steady",
      lastAppliedWeek: null,
      updatedAt: stamp,
    },
    reflections: [
      { date: addDaysKey(today, -1), content: "物理电磁感应最后一道大题时间不够，明天做一次 45 分钟限时训练，先拿前两问。" },
      { date: today, content: "今天早读状态不错，晚自习先把导数错题清零。" },
    ],
    updatedAt: stamp,
  };
}

export function createEmptyState(profile?: AppState["profile"]): AppState {
  const now = new Date();
  const base = createSeedState(now);
  return {
    ...base,
    profile: profile ?? { ...base.profile, studentName: "同学", targetUniversity: "" },
    tasks: [],
    mistakes: [],
    courses: [],
    sessions: [],
    studyPlan: null,
    reflections: [],
    updatedAt: now.toISOString(),
  };
}

import { z } from "zod";
import { isDateKey } from "./date";
import { ASSIGNMENT_RULE_IDS, GAOKAO_MODES } from "./exam-standards";

export const SUBJECTS = ["语文", "数学", "英语", "物理", "化学", "生物", "政治", "历史", "地理"] as const;
export const subjectSchema = z.enum(SUBJECTS);
export type Subject = z.infer<typeof subjectSchema>;

export const prioritySchema = z.enum(["high", "medium", "low"]);
export type Priority = z.infer<typeof prioritySchema>;

export const taskKindSchema = z.enum(["homework", "review", "recite", "paper", "mistake", "other"]);
export type TaskKind = z.infer<typeof taskKindSchema>;

const dateKeySchema = z.string().refine(isDateKey, "日期格式必须为有效的 YYYY-MM-DD");
const idSchema = z.string().min(1).max(80);
const isoLikeSchema = z
  .string()
  .min(10)
  .max(40)
  .refine((value) => Number.isFinite(Date.parse(value)), "时间戳格式无效");

export const taskSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, "请输入任务名称").max(120, "任务名称不能超过 120 字"),
  subject: subjectSchema,
  priority: prioritySchema,
  kind: taskKindSchema,
  dueDate: dateKeySchema,
  estimatedPomodoros: z.number().int().min(1).max(16),
  completedPomodoros: z.number().int().min(0).max(100),
  completed: z.boolean(),
  notes: z.string().max(500),
  createdAt: isoLikeSchema,
  updatedAt: isoLikeSchema,
});

export const errorReasonSchema = z.enum(["concept", "reading", "calculation", "memory", "time", "method"]);
export type ErrorReason = z.infer<typeof errorReasonSchema>;

export const reviewRatingSchema = z.enum(["again", "hard", "good", "easy"]);
export type ReviewRating = z.infer<typeof reviewRatingSchema>;

export const mistakeSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, "请填写题目或考点摘要").max(160),
  subject: subjectSchema,
  reason: errorReasonSchema,
  mastery: z.number().int().min(0).max(3),
  source: z.string().max(80),
  question: z.string().max(1500),
  solution: z.string().max(1500),
  tags: z.array(z.string().trim().min(1).max(20)).max(6),
  nextReviewDate: dateKeySchema,
  reviewCount: z.number().int().min(0),
  createdAt: isoLikeSchema,
  updatedAt: isoLikeSchema,
});

export const courseSlotSchema = z.object({
  id: idSchema,
  dayOfWeek: z.number().int().min(1).max(7),
  periodId: z.string().min(1).max(16),
  title: z.string().trim().min(1).max(20),
});

export const focusSessionSchema = z.object({
  id: idSchema,
  taskId: z.string().max(80).nullable(),
  subject: subjectSchema,
  minutes: z.number().int().min(1).max(180),
  mode: z.enum(["pomodoro", "long", "custom"]),
  date: dateKeySchema,
  startedAt: isoLikeSchema,
  completedAt: isoLikeSchema,
});

export const profileSchema = z.object({
  studentName: z.string().trim().min(1).max(24),
  grade: z.enum(["高一", "高二", "高三"]),
  targetUniversity: z.string().trim().max(60),
  examName: z.string().trim().min(1).max(60),
  examDate: dateKeySchema,
  dailyFocusGoalMinutes: z.number().int().min(30).max(900),
  motto: z.string().trim().max(80),
});

export const reflectionSchema = z.object({
  date: dateKeySchema,
  content: z.string().trim().max(500),
});

export const subjectGoalSchema = z.object({
  subject: subjectSchema,
  currentScore: z.number().int().min(0).max(150),
  targetScore: z.number().int().min(0).max(150),
});

export const studyPlanSchema = z.object({
  subjects: z.array(subjectGoalSchema).min(1, "至少选择一门科目").max(6),
  weeklyMinutes: z.number().int().min(120).max(1800),
  strategy: z.enum(["steady", "foundation", "sprint"]),
  lastAppliedWeek: dateKeySchema.nullable().default(null),
  updatedAt: isoLikeSchema,
});

export const decomposeModeSchema = z.enum(["start", "steady", "paper", "recite", "mistake"]);
export type DecomposeMode = z.infer<typeof decomposeModeSchema>;

export const actionStepSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, "请输入步骤名称").max(80),
  detail: z.string().max(240),
  artifact: z.string().max(80),
  minutes: z.number().int().min(3).max(90),
  kind: taskKindSchema,
  done: z.boolean(),
});

export const actionPlanSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, "请输入要拆解的任务").max(120),
  subject: subjectSchema,
  mode: decomposeModeSchema,
  budgetMinutes: z.number().int().min(10).max(240),
  dueDate: dateKeySchema,
  steps: z.array(actionStepSchema).min(2).max(10),
  taskIds: z.array(idSchema).max(10).default([]),
  createdAt: isoLikeSchema,
  updatedAt: isoLikeSchema,
});

export const paceSectionSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1, "请输入板块名称").max(30),
  score: z.number().int().min(0).max(300),
  minutes: z.number().int().min(1).max(180),
  stopMinutes: z.number().int().min(1).max(180),
});

export const pacePlanSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1, "请输入方案名称").max(60),
  subject: subjectSchema,
  durationMinutes: z.number().int().min(20).max(240),
  totalScore: z.number().int().min(50).max(300),
  sections: z.array(paceSectionSchema).min(2).max(12),
  targetRate: z.number().min(0.3).max(1).default(0.8),
  createdAt: isoLikeSchema,
  updatedAt: isoLikeSchema,
});

export const paceRecordSectionSchema = z.object({
  sectionId: idSchema,
  name: z.string().max(30),
  plannedMinutes: z.number().int().min(1),
  actualSeconds: z.number().int().min(0),
  skipped: z.boolean(),
});

export const paceRecordSchema = z.object({
  id: idSchema,
  planId: idSchema,
  planName: z.string().trim().min(1).max(60),
  subject: subjectSchema,
  date: dateKeySchema,
  plannedMinutes: z.number().int().min(1),
  actualSeconds: z.number().int().min(0),
  estimatedScore: z.number().min(0),
  totalScore: z.number().int().min(1),
  overCount: z.number().int().min(0),
  sections: z.array(paceRecordSectionSchema).max(12),
  createdAt: isoLikeSchema,
});

export const examModeSchema = z.enum(GAOKAO_MODES);
export type GaokaoMode = z.infer<typeof examModeSchema>;

export const assignmentRuleIdSchema = z.enum(ASSIGNMENT_RULE_IDS);
export type AssignmentRuleId = z.infer<typeof assignmentRuleIdSchema>;

export const examTypeSchema = z.enum(["mock", "monthly", "midterm", "final", "quiz", "joint", "other"]);
export type ExamType = z.infer<typeof examTypeSchema>;

export const examScopeSchema = z.enum(["class", "school", "joint", "city", "province"]);
export type ExamScope = z.infer<typeof examScopeSchema>;

export const examSubjectTargetSchema = z.object({
  subject: subjectSchema,
  targetScore: z.number().min(0).max(300),
});

export const examProfileSchema = z.object({
  province: z.string().trim().min(1).max(20).default("广东"),
  mode: examModeSchema.default("3+1+2"),
  assignmentRuleId: assignmentRuleIdSchema.default("national-312"),
  subjects: z.array(subjectSchema).length(6),
  electiveSubjects: z.array(subjectSchema).length(3),
  primaryElective: subjectSchema.nullable().default(null),
  targetTotalScore: z.number().min(100).max(900).default(600),
  subjectTargets: z.array(examSubjectTargetSchema).max(6).default([]),
  specialLine: z.number().min(0).max(900).nullable().default(null),
  undergraduateLine: z.number().min(0).max(900).nullable().default(null),
  updatedAt: isoLikeSchema,
});

export const examSubjectScoreSchema = z.object({
  subject: subjectSchema,
  score: z.number().min(0).max(300),
  rawScore: z.number().min(0).max(300).nullable().default(null),
  maxScore: z.number().min(10).max(300).default(150),
  gradeRank: z.number().int().min(1).max(20_000_000).nullable().default(null),
  participants: z.number().int().min(1).max(20_000_000).nullable().default(null),
  reasons: z.array(errorReasonSchema).max(3).default([]),
  note: z.string().max(200).default(""),
}).refine((value) => value.score <= value.maxScore, {
  message: "计入成绩不能超过单科满分",
  path: ["score"],
}).refine((value) => value.rawScore === null || value.rawScore <= value.maxScore, {
  message: "原始分不能超过单科满分",
  path: ["rawScore"],
});

export const examActionItemSchema = z.object({
  id: idSchema,
  text: z.string().trim().min(1).max(120),
  done: z.boolean().default(false),
  subject: subjectSchema.nullable().default(null),
  taskId: z.string().max(80).nullable().default(null),
});

export const examRecordSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1, "请输入考试名称").max(60, "考试名称不能超过 60 字"),
  date: dateKeySchema,
  type: examTypeSchema.default("monthly"),
  scope: examScopeSchema.default("school"),
  maxTotalScore: z.number().min(10).max(900).default(750),
  scores: z.array(examSubjectScoreSchema).min(1, "至少录入 1 个科目的成绩").max(6),
  gradeRank: z.number().int().min(1).max(20_000_000).nullable().default(null),
  gradeParticipants: z.number().int().min(1).max(20_000_000).nullable().default(null),
  classRank: z.number().int().min(1).max(500).nullable().default(null),
  classParticipants: z.number().int().min(1).max(500).nullable().default(null),
  cityRank: z.number().int().min(1).max(20_000_000).nullable().default(null),
  reflection: z.string().max(1500).default(""),
  nextActions: z.array(examActionItemSchema).max(8).default([]),
  isDemo: z.boolean().default(false),
  createdAt: isoLikeSchema,
  updatedAt: isoLikeSchema,
}).refine(
  (record) => new Set(record.scores.map((item) => item.subject)).size === record.scores.length,
  { message: "同一考试中科目不能重复", path: ["scores"] },
).refine(
  (record) => record.gradeParticipants === null || record.gradeRank === null || record.gradeRank <= record.gradeParticipants,
  { message: "年级排名不能超过年级参考人数", path: ["gradeRank"] },
);

export type ExamSubjectTarget = z.infer<typeof examSubjectTargetSchema>;
export type ExamProfile = z.infer<typeof examProfileSchema>;
export type ExamSubjectScore = z.infer<typeof examSubjectScoreSchema>;
export type ExamActionItem = z.infer<typeof examActionItemSchema>;
export type ExamRecord = z.infer<typeof examRecordSchema>;
export type ExamRecordInput = Omit<ExamRecord, "id" | "createdAt" | "updatedAt"> & { id?: string };

export const EXAM_TYPE_META: Record<ExamType, string> = {
  mock: "模拟考",
  monthly: "月考",
  midterm: "期中考试",
  final: "期末考试",
  quiz: "周测小考",
  joint: "联考",
  other: "其他考试",
};

export const EXAM_SCOPE_META: Record<ExamScope, string> = {
  class: "班级测",
  school: "校内统考",
  joint: "多校联考",
  city: "市级统考",
  province: "省级联考",
};

export const appStateSchema = z.object({
  version: z.literal(1),
  profile: profileSchema,
  tasks: z.array(taskSchema).max(1000),
  mistakes: z.array(mistakeSchema).max(2000),
  courses: z.array(courseSlotSchema).max(300),
  sessions: z.array(focusSessionSchema).max(5000),
  reflections: z.array(reflectionSchema).max(366),
  studyPlan: studyPlanSchema.nullable().default(null),
  actionPlans: z.array(actionPlanSchema).max(60).default([]),
  pacePlans: z.array(pacePlanSchema).max(40).default([]),
  paceRecords: z.array(paceRecordSchema).max(100).default([]),
  examProfile: examProfileSchema.nullable().default(null),
  examRecords: z.array(examRecordSchema).max(120).default([]),
  updatedAt: isoLikeSchema,
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "请输入任务名称").max(120),
  subject: subjectSchema.default("数学"),
  priority: prioritySchema.default("medium"),
  kind: taskKindSchema.default("homework"),
  dueDate: dateKeySchema,
  estimatedPomodoros: z.number().int().min(1).max(16).default(2),
  notes: z.string().max(500).default(""),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, "请输入任务名称").max(120).optional(),
  subject: subjectSchema.optional(),
  priority: prioritySchema.optional(),
  kind: taskKindSchema.optional(),
  dueDate: dateKeySchema.optional(),
  estimatedPomodoros: z.number().int().min(1).max(16).optional(),
  notes: z.string().max(500).optional(),
  completed: z.boolean().optional(),
  completedPomodoros: z.number().int().min(0).max(100).optional(),
}).strict().refine((value) => Object.values(value).some((entry) => entry !== undefined), "至少提供一个待修改字段");

export const createMistakeSchema = z.object({
  title: z.string().trim().min(1, "请填写题目或考点摘要").max(160),
  subject: subjectSchema.default("数学"),
  reason: errorReasonSchema.default("concept"),
  source: z.string().max(80).default(""),
  question: z.string().max(1500).default(""),
  solution: z.string().max(1500).default(""),
  tags: z.array(z.string().trim().min(1).max(20)).max(6).default([]),
  nextReviewDate: dateKeySchema.optional(),
});

export const updateMistakeSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  subject: subjectSchema.optional(),
  reason: errorReasonSchema.optional(),
  source: z.string().max(80).optional(),
  question: z.string().max(1500).optional(),
  solution: z.string().max(1500).optional(),
  tags: z.array(z.string().trim().min(1).max(20)).max(6).optional(),
  nextReviewDate: dateKeySchema.optional(),
  mastery: z.number().int().min(0).max(3).optional(),
}).strict().refine((value) => Object.values(value).some((entry) => entry !== undefined), "至少提供一个待修改字段");

export const focusSessionInputSchema = z.object({
  taskId: z.string().max(80).nullable().default(null),
  subject: subjectSchema,
  minutes: z.number().int().min(1).max(180),
  mode: z.enum(["pomodoro", "long", "custom"]).default("pomodoro"),
  startedAt: isoLikeSchema.optional(),
});

export const reviewMistakeSchema = z.object({
  rating: reviewRatingSchema,
});

export const exportEnvelopeSchema = z.object({
  app: z.literal("daxue-desk"),
  exportedAt: z.string(),
  data: appStateSchema,
});

export type Task = z.infer<typeof taskSchema>;
export type Mistake = z.infer<typeof mistakeSchema>;
export type CourseSlot = z.infer<typeof courseSlotSchema>;
export type FocusSession = z.infer<typeof focusSessionSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Reflection = z.infer<typeof reflectionSchema>;
export type SubjectGoal = z.infer<typeof subjectGoalSchema>;
export type StudyPlan = z.infer<typeof studyPlanSchema>;
export type ActionStep = z.infer<typeof actionStepSchema>;
export type ActionPlan = z.infer<typeof actionPlanSchema>;
export type PaceSection = z.infer<typeof paceSectionSchema>;
export type PacePlan = z.infer<typeof pacePlanSchema>;
export type PaceRecordSection = z.infer<typeof paceRecordSectionSchema>;
export type PaceRecord = z.infer<typeof paceRecordSchema>;
export interface WeeklyPlanSubject extends SubjectGoal {
  gap: number;
  pomodoros: number;
  minutes: number;
  percent: number;
}
export interface WeeklyPlan {
  weekStart: string;
  daysLeft: number;
  weeksLeft: number;
  totalGap: number;
  totalPomodoros: number;
  totalMinutes: number;
  subjects: WeeklyPlanSubject[];
}
export type AppState = z.infer<typeof appStateSchema>;
export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;
export type CreateMistakeInput = z.input<typeof createMistakeSchema>;
export type UpdateMistakeInput = z.input<typeof updateMistakeSchema>;
export type FocusSessionInput = z.input<typeof focusSessionInputSchema>;

export const PRIORITY_META: Record<Priority, { label: string; badge: string }> = {
  high: { label: "高优先级", badge: "P1" },
  medium: { label: "中优先级", badge: "P2" },
  low: { label: "低优先级", badge: "P3" },
};

export const TASK_KIND_META: Record<TaskKind, string> = {
  homework: "作业",
  review: "复习",
  recite: "背诵",
  paper: "套卷",
  mistake: "错题",
  other: "其他",
};

export const REASON_META: Record<ErrorReason, string> = {
  concept: "概念不清",
  reading: "审题偏差",
  calculation: "计算失误",
  memory: "记忆模糊",
  time: "时间不足",
  method: "思路卡点",
};

export const MASTERY_META = ["未掌握", "待巩固", "基本掌握", "已掌握"] as const;

export const DECOMPOSE_MODE_META: Record<DecomposeMode, { label: string; description: string }> = {
  start: { label: "最小起步", description: "降低启动门槛，先完成最小可见成果" },
  steady: { label: "常规推进", description: "按范围均匀切块，最后集中订正" },
  paper: { label: "套卷限时", description: "分段限时作答，预留核对与订正时间" },
  recite: { label: "背诵记忆", description: "框架梳理与多轮遮挡主动回忆交替" },
  mistake: { label: "错题重做", description: "归类错因、独立重做并口头复述" },
};

export const PERIODS = [
  { id: "p1", label: "第 1 节", time: "08:00–08:45", group: "morning" },
  { id: "p2", label: "第 2 节", time: "08:55–09:40", group: "morning" },
  { id: "p3", label: "第 3 节", time: "10:00–10:45", group: "morning" },
  { id: "p4", label: "第 4 节", time: "10:55–11:40", group: "morning" },
  { id: "p5", label: "第 5 节", time: "14:00–14:45", group: "afternoon" },
  { id: "p6", label: "第 6 节", time: "14:55–15:40", group: "afternoon" },
  { id: "p7", label: "第 7 节", time: "16:00–16:45", group: "afternoon" },
  { id: "p8", label: "第 8 节", time: "16:55–17:40", group: "afternoon" },
  { id: "e1", label: "晚一", time: "19:00–19:40", group: "evening" },
  { id: "e2", label: "晚二", time: "19:50–20:30", group: "evening" },
  { id: "e3", label: "晚三", time: "20:40–21:20", group: "evening" },
] as const;

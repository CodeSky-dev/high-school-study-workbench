import { addDaysKey, toDateKey } from "./date";
import type { AppState, CourseSlot, Profile, StudyPlan } from "./schemas";

/** Fixed local-time reference used for SSR and the first client render so
 *  server/client text is deterministic regardless of server timezone or request
 *  time. Constructed in local time so getHours()/getDay()/toDateKey() match on
 *  both the UTC server and a user's local browser. */
export const HYDRATION_ANCHOR = new Date(2026, 0, 1, 12, 0, 0, 0);

/** Neutral profile defaults; all user-facing fields start unset and are filled in Settings. */
export function createDefaultProfile(referenceDate: Date = new Date()): Profile {
  return {
    studentName: "未设置",
    grade: "高三",
    targetUniversity: "",
    examName: "未设置",
    examDate: addDaysKey(toDateKey(referenceDate), 100),
    dailyFocusGoalMinutes: 120,
    motto: "",
  };
}

/** A completely blank working state: no demo tasks, mistakes, courses, sessions or reflections. */
export function createEmptyState(referenceDate: Date = new Date()): AppState {
  return {
    version: 1,
    profile: createDefaultProfile(referenceDate),
    tasks: [],
    mistakes: [],
    courses: [],
    sessions: [],
    reflections: [],
    studyPlan: null,
    actionPlans: [],
    pacePlans: [],
    paceRecords: [],
    examProfile: null,
    examRecords: [],
    updatedAt: referenceDate.toISOString(),
  };
}

// Fingerprints of the legacy demo dataset, used only to clean up previously
// persisted browser/cloud state. They are never rendered or inserted as data.
const DEMO_ID_PATTERNS = [/^task-\d{3}$/, /^mis-\d{3}$/, /^session-\d{3}$/];
const DEMO_REFLECTIONS = new Set([
  "物理电磁感应最后一道大题时间不够，明天做一次 45 分钟限时训练，先拿前两问。",
  "今天早读状态不错，晚自习先把导数错题清零。",
]);
const DEMO_COURSES: Record<string, string> = {
  "1-p1": "语文", "1-p2": "数学", "1-p3": "英语", "1-p4": "物理", "1-p5": "化学", "1-p6": "生物", "1-p7": "体育", "1-p8": "数学", "1-e1": "晚自习", "1-e2": "数学", "1-e3": "英语",
  "2-p1": "英语", "2-p2": "物理", "2-p3": "数学", "2-p4": "语文", "2-p5": "生物", "2-p6": "化学", "2-p7": "地理", "2-p8": "班会", "2-e1": "晚自习", "2-e2": "物理", "2-e3": "语文",
  "3-p1": "数学", "3-p2": "化学", "3-p3": "物理", "3-p4": "英语", "3-p5": "语文", "3-p6": "地理", "3-p7": "生物", "3-p8": "自习", "3-e1": "周测复盘", "3-e2": "英语", "3-e3": "数学",
  "4-p1": "物理", "4-p2": "语文", "4-p3": "化学", "4-p4": "数学", "4-p5": "英语", "4-p6": "数学", "4-p7": "生物", "4-p8": "体育", "4-e1": "晚自习", "4-e2": "化学", "4-e3": "错题整理",
  "5-p1": "语文", "5-p2": "英语", "5-p3": "数学", "5-p4": "生物", "5-p5": "物理", "5-p6": "化学", "5-p7": "地理", "5-p8": "自习", "5-e1": "周总结", "5-e2": "英语", "5-e3": "数学",
  "6-p1": "数学周练", "6-p2": "理综限时", "6-p3": "错题整理", "6-e2": "自主学习",
  "7-p5": "英语阅读", "7-p6": "周计划制定", "7-e1": "晚自习", "7-e2": "预习物理", "7-e3": "背诵复盘",
};

function isDemoId(id: string): boolean {
  return DEMO_ID_PATTERNS.some((pattern) => pattern.test(id));
}

function isDemoCourse(course: CourseSlot): boolean {
  return DEMO_COURSES[`${course.dayOfWeek}-${course.periodId}`] === course.title;
}

function isDemoPlan(plan: StudyPlan | null): boolean {
  if (!plan) return false;
  const [a, b, c] = plan.subjects;
  return (
    plan.weeklyMinutes === 300 &&
    plan.strategy === "steady" &&
    plan.subjects.length === 3 &&
    a?.subject === "数学" && a.currentScore === 92 && a.targetScore === 120 &&
    b?.subject === "物理" && b.currentScore === 68 && b.targetScore === 85 &&
    c?.subject === "英语" && c.currentScore === 108 && c.targetScore === 120
  );
}

function isDemoProfile(profile: Profile): boolean {
  return profile.studentName === "林同学" && profile.examName === "期末联考" && profile.targetUniversity === "南方科技大学";
}

/** One-time migration that removes legacy demo records from persisted state while
 *  preserving everything the user created themselves. */
export function stripDemoData(state: AppState): { state: AppState; removed: boolean } {
  const tasks = state.tasks.filter((item) => !isDemoId(item.id));
  const mistakes = state.mistakes.filter((item) => !isDemoId(item.id));
  const sessions = state.sessions.filter((item) => !isDemoId(item.id));
  const demoCourseMatches = state.courses.filter(isDemoCourse).length;
  // Courses, reflections, profile and plan are only treated as demo data when the
  // legacy dataset is still recognisably present. Matching single rows is not
  // enough: a user-created cell such as 周一第 1 节「语文」 equals the old demo
  // timetable and would otherwise be deleted on every load.
  const legacyDatasetPresent =
    tasks.length !== state.tasks.length ||
    mistakes.length !== state.mistakes.length ||
    sessions.length !== state.sessions.length ||
    isDemoProfile(state.profile) ||
    isDemoPlan(state.studyPlan) ||
    demoCourseMatches >= 40;
  const reflections = legacyDatasetPresent
    ? state.reflections.filter((item) => !DEMO_REFLECTIONS.has(item.content))
    : state.reflections;
  const courses = legacyDatasetPresent
    ? state.courses.filter((item) => !isDemoCourse(item))
    : state.courses;
  const profile = isDemoProfile(state.profile) ? createDefaultProfile() : state.profile;
  const studyPlan = isDemoPlan(state.studyPlan) ? null : state.studyPlan;

  const removed =
    tasks.length !== state.tasks.length ||
    mistakes.length !== state.mistakes.length ||
    sessions.length !== state.sessions.length ||
    reflections.length !== state.reflections.length ||
    courses.length !== state.courses.length ||
    profile !== state.profile ||
    studyPlan !== state.studyPlan;

  if (!removed) return { state, removed: false };
  return {
    state: { ...state, tasks, mistakes, sessions, reflections, courses, profile, studyPlan },
    removed: true,
  };
}

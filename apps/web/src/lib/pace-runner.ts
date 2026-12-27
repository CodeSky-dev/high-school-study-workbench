import { z } from "zod";
import { pacePlanSchema, type PacePlan } from "@study/core";

export const PACE_RUN_STORAGE_KEY = "daxue.desk.pace.run.v1";

const paceRunSectionResultSchema = z.object({
  sectionId: z.string().min(1).max(80),
  actualSeconds: z.number().int().min(0),
  skipped: z.boolean(),
});

export const paceRunStateSchema = z.object({
  plan: pacePlanSchema,
  sectionIndex: z.number().int().min(0),
  sectionElapsedBase: z.number().int().min(0),
  sectionStartedAt: z.number().finite().nullable(),
  running: z.boolean(),
  results: z.array(paceRunSectionResultSchema).max(12),
  finished: z.boolean(),
  recordSaved: z.boolean(),
  startedAt: z.string().min(10),
});

export type PaceRunState = z.infer<typeof paceRunStateSchema>;

export function createPaceRun(plan: PacePlan, nowMs: number): PaceRunState {
  return {
    plan: { ...plan, sections: plan.sections.map((s) => ({ ...s })) },
    sectionIndex: 0,
    sectionElapsedBase: 0,
    sectionStartedAt: nowMs,
    running: true,
    results: [],
    finished: false,
    recordSaved: false,
    startedAt: new Date(nowMs).toISOString(),
  };
}

export function getCurrentSectionElapsed(run: PaceRunState, nowMs: number): number {
  if (!run.running || run.sectionStartedAt === null || run.finished) return run.sectionElapsedBase;
  return run.sectionElapsedBase + Math.max(0, Math.floor((nowMs - run.sectionStartedAt) / 1000));
}

export function getTotalRunSeconds(run: PaceRunState, nowMs: number): number {
  const completed = run.results.reduce((sum, r) => sum + r.actualSeconds, 0);
  return completed + (run.finished ? 0 : getCurrentSectionElapsed(run, nowMs));
}

export function togglePaceRun(run: PaceRunState, nowMs: number): PaceRunState {
  if (run.finished) return run;
  if (run.running) {
    return {
      ...run,
      running: false,
      sectionElapsedBase: getCurrentSectionElapsed(run, nowMs),
      sectionStartedAt: null,
    };
  }
  return { ...run, running: true, sectionStartedAt: nowMs };
}

export function completeCurrentSection(run: PaceRunState, nowMs: number, skipped: boolean): PaceRunState {
  if (run.finished) return run;
  const current = run.plan.sections[run.sectionIndex];
  if (!current) return { ...run, finished: true, running: false, sectionStartedAt: null, sectionElapsedBase: 0 };
  const actualSeconds = getCurrentSectionElapsed(run, nowMs);
  const nextIndex = run.sectionIndex + 1;
  const finished = nextIndex >= run.plan.sections.length;
  return {
    ...run,
    sectionIndex: finished ? run.sectionIndex : nextIndex,
    sectionElapsedBase: 0,
    sectionStartedAt: finished || !run.running ? null : nowMs,
    running: finished ? false : run.running,
    results: [...run.results.filter((r) => r.sectionId !== current.id), { sectionId: current.id, actualSeconds, skipped }],
    finished,
  };
}

/** Submit early: keep elapsed time of the current block, mark all remaining blocks skipped. */
export function finishPaceRunEarly(run: PaceRunState, nowMs: number): PaceRunState {
  if (run.finished) return run;
  const results = run.results.slice();
  for (let index = run.sectionIndex; index < run.plan.sections.length; index += 1) {
    const section = run.plan.sections[index];
    if (!section) continue;
    const existing = results.find((r) => r.sectionId === section.id);
    if (existing) continue;
    results.push({
      sectionId: section.id,
      actualSeconds: index === run.sectionIndex ? getCurrentSectionElapsed(run, nowMs) : 0,
      skipped: true,
    });
  }
  return { ...run, results, finished: true, running: false, sectionStartedAt: null, sectionElapsedBase: 0 };
}

export function serializePaceRun(run: PaceRunState): string {
  return JSON.stringify(run);
}

export function parseStoredPaceRun(raw: string | null): PaceRunState | null {
  if (!raw) return null;
  try {
    const parsed = paceRunStateSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    if (parsed.data.sectionIndex >= parsed.data.plan.sections.length) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

import { describe, expect, it } from "vitest";
import { EXAM_TEMPLATES, templateToPacePlan } from "@study/core";
import {
  completeCurrentSection,
  createPaceRun,
  finishPaceRunEarly,
  getCurrentSectionElapsed,
  getTotalRunSeconds,
  parseStoredPaceRun,
  serializePaceRun,
  togglePaceRun,
} from "./pace-runner";

describe("pace run state machine", () => {
  const plan = templateToPacePlan(EXAM_TEMPLATES[1]!, "2026-12-26T12:00:00.000Z");
  const t0 = Date.parse("2026-12-26T12:00:00.000Z");

  it("computes drift-free elapsed seconds across pause and resume", () => {
    let run = createPaceRun(plan, t0);
    expect(getCurrentSectionElapsed(run, t0 + 65_000)).toBe(65);
    run = togglePaceRun(run, t0 + 65_000);
    expect(run.running).toBe(false);
    expect(getCurrentSectionElapsed(run, t0 + 500_000)).toBe(65);
    run = togglePaceRun(run, t0 + 500_000);
    expect(run.running).toBe(true);
    expect(getCurrentSectionElapsed(run, t0 + 510_000)).toBe(75);
  });

  it("advances sections, records skipped flags and finishes on the last section", () => {
    let run = createPaceRun(plan, t0);
    run = completeCurrentSection(run, t0 + 120_000, false);
    expect(run.sectionIndex).toBe(1);
    expect(run.results[0]).toEqual({ sectionId: plan.sections[0]!.id, actualSeconds: 120, skipped: false });
    expect(getTotalRunSeconds(run, t0 + 150_000)).toBe(150);

    for (let i = 1; i < plan.sections.length; i += 1) {
      run = completeCurrentSection(run, t0 + 150_000 + i * 30_000, i === 2);
    }
    expect(run.finished).toBe(true);
    expect(run.running).toBe(false);
    expect(run.results).toHaveLength(plan.sections.length);
    expect(run.results[2]?.skipped).toBe(true);
  });

  it("submits early with remaining sections marked skipped", () => {
    let run = createPaceRun(plan, t0);
    run = completeCurrentSection(run, t0 + 60_000, false);
    const early = finishPaceRunEarly(run, t0 + 95_000);
    expect(early.finished).toBe(true);
    expect(early.running).toBe(false);
    expect(early.results).toHaveLength(plan.sections.length);
    expect(early.results[1]?.actualSeconds).toBe(35);
    expect(early.results[1]?.skipped).toBe(true);
    expect(early.results[2]?.actualSeconds).toBe(0);
    expect(early.results[2]?.skipped).toBe(true);
  });

  it("round-trips through storage and rejects malformed payloads", () => {
    const run = createPaceRun(plan, t0);
    const restored = parseStoredPaceRun(serializePaceRun(run));
    expect(restored?.plan.id).toBe(plan.id);
    expect(restored?.sectionStartedAt).toBe(t0);
    expect(parseStoredPaceRun("{bad json")).toBeNull();
    expect(parseStoredPaceRun(JSON.stringify({ ...run, sectionIndex: 99 }))).toBeNull();
    expect(parseStoredPaceRun(null)).toBeNull();
  });
});

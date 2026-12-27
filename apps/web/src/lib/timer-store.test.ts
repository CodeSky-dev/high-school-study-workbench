import { afterEach, describe, expect, it, vi } from "vitest";
import { TimerStore } from "./timer-store";

function stubWindow() {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    dispatchEvent: () => true,
  });
  return storage;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("TimerStore regression fixes", () => {
  it("does not record a focus session or increment completedCount when finishing early during rest", () => {
    vi.useFakeTimers();
    stubWindow();
    const onFocusComplete = vi.fn();
    const onNotify = vi.fn();
    const store = new TimerStore({ onFocusComplete, onNotify }, false);

    store.skipPhase();
    expect(store.getSnapshot().phase).toBe("rest");
    store.toggle();
    vi.advanceTimersByTime(120_000);
    expect(store.getSnapshot().phase).toBe("rest");

    const minutes = store.finishEarly();
    expect(minutes).toBe(2);
    expect(store.getSnapshot().completedCount).toBe(0);
    expect(onFocusComplete).not.toHaveBeenCalled();
    expect(onNotify).toHaveBeenCalledWith("已结束休息");
  });

  it("sanitizes corrupted timer state from localStorage", () => {
    const storage = stubWindow();
    storage.set("daxue.desk.timer.v1", JSON.stringify({
      running: true,
      endsAt: "not-a-number",
      durationSeconds: -5,
      remainingSeconds: "oops",
      completedCount: -99,
      subject: "不存在的科目",
      presetId: "unknown",
      phase: "rest",
    }));

    const store = new TimerStore({ onFocusComplete: vi.fn(), onNotify: vi.fn() }, true);
    const snapshot = store.getSnapshot();
    expect(snapshot.durationSeconds).toBe(1500);
    expect(snapshot.remainingSeconds).toBe(1500);
    expect(snapshot.completedCount).toBe(0);
    expect(snapshot.subject).toBe("数学");
    expect(snapshot.running).toBe(false);
    expect(snapshot.phase).toBe("rest");
    expect(snapshot.presetId).toBe("pomodoro");
  });

  it("does not instantly complete a focus session when hydrated with zero remaining seconds", () => {
    vi.useFakeTimers();
    const storage = stubWindow();
    storage.set("daxue.desk.timer.v1", JSON.stringify({
      running: false,
      phase: "focus",
      presetId: "pomodoro",
      durationSeconds: 1500,
      remainingSeconds: 0,
    }));
    const onFocusComplete = vi.fn();
    const store = new TimerStore({ onFocusComplete, onNotify: vi.fn() }, true);

    store.toggle();
    vi.advanceTimersByTime(1000);
    expect(store.getSnapshot().running).toBe(true);
    expect(store.getSnapshot().remainingSeconds).toBe(1499);
    expect(onFocusComplete).not.toHaveBeenCalled();
  });

  it("completes the phase when paused after the deadline instead of clamping to 1 second", () => {
    vi.useFakeTimers();
    stubWindow();
    const onFocusComplete = vi.fn();
    const store = new TimerStore({ onFocusComplete, onNotify: vi.fn() }, false);

    store.toggle();
    vi.setSystemTime(Date.now() + 1_500_000);
    // Simulate a pause click landing after the deadline but before the 250ms ticker fires.
    store.toggle();
    expect(onFocusComplete).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().phase).toBe("rest");
    expect(store.getSnapshot().running).toBe(false);
  });

  it("launches a focus block instead of resuming the rest phase", () => {
    vi.useFakeTimers();
    stubWindow();
    const onFocusComplete = vi.fn();
    const store = new TimerStore({ onFocusComplete, onNotify: vi.fn() }, false);

    store.skipPhase();
    expect(store.getSnapshot().phase).toBe("rest");

    store.startFocus("task-1", "物理");
    const snapshot = store.getSnapshot();
    expect(snapshot.phase).toBe("focus");
    expect(snapshot.running).toBe(true);
    expect(snapshot.durationSeconds).toBe(1500);
    expect(snapshot.remainingSeconds).toBe(1500);
    expect(snapshot.taskId).toBe("task-1");
    expect(snapshot.subject).toBe("物理");

    vi.advanceTimersByTime(1_500_000);
    expect(onFocusComplete).toHaveBeenCalledWith({
      subject: "物理",
      minutes: 25,
      mode: "pomodoro",
      taskId: "task-1",
    });
  });
});

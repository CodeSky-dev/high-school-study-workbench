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
});

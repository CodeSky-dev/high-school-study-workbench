import { HYDRATION_ANCHOR, StudyStore, createEmptyState } from "@study/core";

let instance: StudyStore | null = null;

export function getBrowserStore(): StudyStore {
  if (!instance) {
    // A fixed anchor keeps the SSR snapshot identical to the client's first render;
    // after hydration, useSyncExternalStore switches to the localStorage snapshot.
    instance = new StudyStore({ serverSnapshot: createEmptyState(HYDRATION_ANCHOR) });
  }
  return instance;
}

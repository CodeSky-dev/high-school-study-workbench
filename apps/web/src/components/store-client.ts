import { StudyStore } from "@study/core";

let instance: StudyStore | null = null;

export function getBrowserStore(): StudyStore {
  if (!instance) {
    instance = new StudyStore();
  }
  return instance;
}

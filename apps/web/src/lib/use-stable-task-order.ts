"use client";

import { useState } from "react";
import type { Task } from "@study/core";

/**
 * Keep visible rows in their current positions while tasks are checked or unchecked,
 * so completion animations and checkboxes never jump out from under the cursor.
 * New tasks appear at the top in their sorted order; changing `resetKey` re-sorts cleanly.
 */
export function useStableTaskOrder(sortedTasks: Task[], resetKey: string): Task[] {
  const sortedIds = sortedTasks.map((task) => task.id);
  const [snapshot, setSnapshot] = useState<{ key: string; ids: string[] }>({
    key: resetKey,
    ids: sortedIds,
  });

  let baseIds = snapshot.ids;
  if (snapshot.key !== resetKey) {
    baseIds = sortedIds;
    setSnapshot({ key: resetKey, ids: sortedIds });
  } else {
    const previousSet = new Set(snapshot.ids);
    const incoming = sortedIds.filter((id) => !previousSet.has(id));
    const known = snapshot.ids.filter((id) => sortedIds.includes(id));
    if (incoming.length > 0 || known.length !== snapshot.ids.length) {
      baseIds = [...incoming, ...known];
      setSnapshot({ key: resetKey, ids: baseIds });
    }
  }

  const byId = new Map(sortedTasks.map((task) => [task.id, task]));
  return baseIds.map((id) => byId.get(id)).filter((task): task is Task => task !== undefined);
}

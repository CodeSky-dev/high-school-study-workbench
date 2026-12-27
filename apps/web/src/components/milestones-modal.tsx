"use client";

import {
  Bookmark,
  Calendar,
  Layers,
  ListChecked,
  Notebook,
  Target,
  Timer,
} from "@/components/icons";
import { useStudy } from "./study-provider";
import { Modal, ProgressBar, Tag } from "./ui";
import type { MilestoneIcon } from "@/lib/milestones";

function MilestoneGlyph({ icon }: { icon: MilestoneIcon }) {
  if (icon === "blossom") {
    return (
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        {[0, 72, 144, 216, 288].map((angle) => {
          const rad = (angle * Math.PI) / 180;
          return (
            <circle
              key={angle}
              cx={16 + Math.cos(rad) * 6.5}
              cy={16 + Math.sin(rad) * 6.5}
              r={4.4}
              fill="currentColor"
            />
          );
        })}
        <circle cx="16" cy="16" r="2.6" fill="var(--p-color-bg-surface)" />
      </svg>
    );
  }
  const props = { size: 24, "aria-hidden": true as const };
  switch (icon) {
    case "bookmark":
      return <Bookmark {...props} />;
    case "timer":
      return <Timer {...props} />;
    case "target":
      return <Target {...props} />;
    case "review":
      return <Notebook {...props} />;
    case "calendar":
      return <Calendar {...props} />;
    case "tasks":
      return <ListChecked {...props} />;
    case "layers":
      return <Layers {...props} />;
  }
}

export function MilestonesModal() {
  const { milestones, milestonesOpen, setMilestonesOpen } = useStudy();
  const earnedCount = milestones.filter((item) => item.earned).length;

  return (
    <Modal
      open={milestonesOpen}
      onClose={() => setMilestonesOpen(false)}
      title="学习印记"
      subtitle="只记录真实发生过的学习里程碑，不排名、不催办。"
      maxWidth="max-w-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="data-num text-2xl font-semibold text-ink">{earnedCount}</span>
          <span className="text-sm text-ink-2">/ {milestones.length} 枚已收集</span>
        </div>
        <Tag tone={earnedCount === milestones.length ? "success" : "neutral"}>
          {earnedCount === milestones.length ? "全部集齐" : "持续积累中"}
        </Tag>
      </div>
      <ProgressBar value={(earnedCount / Math.max(1, milestones.length)) * 100} label="学习印记收集进度" className="mt-3" />

      <div className="milestone-grid mt-4">
        {milestones.map((item) => (
          <article
            key={item.id}
            className="milestone-card"
            data-earned={item.earned}
            aria-label={`${item.title}：${item.earned ? "已获得" : "未获得"}。${item.description}`}
          >
            <div className="milestone-seal" aria-hidden="true">
              <MilestoneGlyph icon={item.icon} />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-ink">{item.title}</h3>
            <p className="mt-1 text-xs leading-5 text-ink-2">
              {!item.earned && item.clue ? item.clue : item.description}
            </p>
            <div className="mt-3">
              {item.earned ? (
                <Tag tone="success">已获得</Tag>
              ) : (
                <span className="text-xs text-ink-3 tabular">{item.progressLabel}</span>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-primary" onClick={() => setMilestonesOpen(false)}>返回学习</button>
      </div>
    </Modal>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { TrashCan } from "@carbon/icons-react";

export function DeleteButton({ onDelete, label = "删除" }: { onDelete: () => void; label?: string }) {
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  if (confirming) {
    return (
      <button
        type="button"
        className="btn btn-danger-solid px-3 text-xs"
        onClick={() => {
          clearTimer();
          onDelete();
          setConfirming(false);
        }}
        onBlur={() => {
          clearTimer();
          timerRef.current = window.setTimeout(() => setConfirming(false), 1800);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            clearTimer();
            setConfirming(false);
          }
        }}
        aria-label={`确认${label}（按 Esc 取消）`}
        autoFocus
      >
        确认删除
      </button>
    );
  }

  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon text-ink-3 hover:text-danger"
      onClick={() => {
        clearTimer();
        setConfirming(true);
        timerRef.current = window.setTimeout(() => setConfirming(false), 3500);
      }}
      aria-label={label}
      title={label}
    >
      <TrashCan size={16} aria-hidden="true" />
    </button>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Trash } from "@phosphor-icons/react";

export function DeleteButton({ onDelete, label = "删除" }: { onDelete: () => void; label?: string }) {
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (confirming) {
    return (
      <button
        type="button"
        className="btn btn-danger border border-danger/40 min-h-[36px] px-2 text-xs font-semibold"
        onClick={() => {
          onDelete();
          setConfirming(false);
        }}
        onBlur={() => {
          timerRef.current = window.setTimeout(() => setConfirming(false), 1500);
        }}
        aria-label={`确认${label}`}
      >
        确认删除
      </button>
    );
  }

  return (
    <button
      type="button"
      className="btn btn-ghost min-h-[44px] min-w-[38px] p-1.5 text-ink-3 hover:text-[var(--danger)] sm:min-h-[36px] sm:min-w-[34px]"
      onClick={() => {
        setConfirming(true);
        timerRef.current = window.setTimeout(() => setConfirming(false), 3500);
      }}
      aria-label={label}
      title={label}
    >
      <Trash size={16} />
    </button>
  );
}

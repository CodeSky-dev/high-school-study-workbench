"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "@phosphor-icons/react";
import { SUBJECT_META, type Subject } from "@study/core";

export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 rounded-[3px]">
      <rect width="64" height="64" rx="3" fill="#101a33" />
      <path d="M32 5v54M5 32h54" stroke="#b9c7ec" strokeOpacity="0.32" strokeWidth="1.4" />
      <circle cx="32" cy="32" r="21" fill="none" stroke="#f4f6ff" strokeWidth="2.4" />
      <ellipse cx="32" cy="32" rx="10" ry="21" fill="none" stroke="#f4f6ff" strokeWidth="1.8" />
      <path d="M13 26h38M13 38h38" stroke="#b9c7ec" strokeOpacity="0.7" strokeWidth="1.4" />
      <rect x="43" y="43" width="14" height="14" fill="#ff5a3c" />
      <path d="M47 50h6M50 47v6" stroke="#ffffff" strokeWidth="1.6" />
    </svg>
  );
}

export function PlateCorners() {
  return (
    <div className="pointer-events-none absolute inset-3 z-10" aria-hidden="true">
      <span className="absolute left-0 top-0 h-4 w-4 border-l border-t border-current opacity-45" />
      <span className="absolute right-0 top-0 h-4 w-4 border-r border-t border-current opacity-45" />
      <span className="absolute bottom-0 left-0 h-4 w-4 border-b border-l border-current opacity-45" />
      <span className="absolute bottom-0 right-0 h-4 w-4 border-b border-r border-current opacity-45" />
    </div>
  );
}

export function TickMarks({
  cx,
  cy,
  radius,
  count = 120,
  majorEvery = 10,
  majorLength = 10,
  minorLength = 5,
  color = "currentColor",
  opacity = 0.5,
}: {
  cx: number;
  cy: number;
  radius: number;
  count?: number;
  majorEvery?: number;
  majorLength?: number;
  minorLength?: number;
  color?: string;
  opacity?: number;
}) {
  return (
    <g stroke={color} opacity={opacity} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const major = i % majorEvery === 0;
        const length = major ? majorLength : minorLength;
        return (
          <line
            key={i}
            x1={cx}
            x2={cx}
            y1={cy - radius}
            y2={cy - radius + length}
            strokeWidth={major ? 1.5 : 1}
            transform={`rotate(${(i * 360) / count} ${cx} ${cy})`}
          />
        );
      })}
    </g>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string | undefined;
  children: ReactNode;
  maxWidth?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const first = panelRef.current?.querySelector<HTMLElement>(
        "input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])",
      );
      first?.focus();
    }, 20);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#060d1f]/60 p-0 backdrop-blur-[4px] sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`panel max-h-[92dvh] w-full ${maxWidth} overflow-y-auto rounded-b-none rounded-t-[3px] border-t-[3px] border-t-[var(--brand)] p-5 shadow-2xl sm:rounded-[3px] sm:p-7`}
      >
        <div className="mb-6 flex items-start justify-between gap-4 border-b-2 border-ink pb-4">
          <div>
            <p className="kicker mb-1.5">DAXUE RECORD · 学习记录单</p>
            <h2 className="font-display text-2xl font-semibold leading-tight text-ink sm:text-[28px]">{title}</h2>
            {subtitle ? <p className="mt-2 text-xs leading-relaxed text-ink-2">{subtitle}</p> : null}
          </div>
          <button type="button" className="btn btn-outline min-h-[40px] min-w-[40px] shrink-0 !p-0" onClick={onClose} aria-label="关闭弹窗">
            <X size={18} weight="bold" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function SubjectBadge({ subject, size = "sm" }: { subject: Subject; size?: "xs" | "sm" }) {
  const meta = SUBJECT_META[subject] ?? SUBJECT_META["数学"];
  return (
    <span
      className={`chip border ${size === "xs" ? "!px-1.5 !py-0 !text-[11px]" : ""}`}
      style={{
        backgroundColor: `color-mix(in srgb, ${meta.color} 8%, var(--surface-elevated))`,
        borderColor: `color-mix(in srgb, ${meta.color} 26%, transparent)`,
        color: "var(--ink-secondary)",
      }}
    >
      <span className="h-1.5 w-1.5 shrink-0" style={{ backgroundColor: meta.color }} aria-hidden="true" />
      {subject}
    </span>
  );
}

export function ProgressRing({
  value,
  size = 120,
  stroke = 9,
  label,
  color = "currentColor",
  trackColor = "currentColor",
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label: string;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
}) {
  const radius = (size - stroke) / 2 - 14;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  const offset = circumference - (clamped / 100) * circumference;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}：${clamped}%`}>
        <TickMarks cx={size / 2} cy={size / 2} radius={size / 2 - 3} count={72} majorEvery={6} majorLength={7} minorLength={3.5} color={trackColor} opacity={0.5} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={trackColor} strokeOpacity={0.18} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="butt"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 500ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

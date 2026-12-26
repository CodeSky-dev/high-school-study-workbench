"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Close } from "@carbon/icons-react";
import { SUBJECT_META, type Subject } from "@study/core";

export function BrandMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      shapeRendering="crispEdges"
    >
      <rect width="32" height="32" fill="#0f62fe" />
      <path d="M7 8h18v3H7zM7 14.5h11v3H7zM7 21h18v3H7z" fill="#ffffff" />
      <rect x="20" y="14.5" width="5" height="3" fill="#78a9ff" />
    </svg>
  );
}

export function PageHeader({
  title,
  meta,
  actions,
}: {
  title: string;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {meta ? <div className="mt-1.5 text-sm leading-6 text-ink-2">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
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
  const titleId = useId();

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
        "input:not([disabled]):not([type='hidden']), textarea:not([disabled]), select:not([disabled]), button:not([disabled])",
      );
      (first ?? panelRef.current)?.focus();
    }, 16);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      if (focusables.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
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
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="modal-panel"
        style={{ maxWidth: MODAL_WIDTHS[maxWidth] ?? "36rem" }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-semibold leading-7 text-ink">{title}</h2>
            {subtitle ? <p className="mt-1 text-sm leading-6 text-ink-2">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon -mr-1 -mt-1 shrink-0 text-ink hover:text-ink"
            onClick={onClose}
            aria-label="关闭对话框"
            title="关闭"
          >
            <Close size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

const MODAL_WIDTHS: Record<string, string> = {
  "max-w-md": "28rem",
  "max-w-lg": "32rem",
  "max-w-xl": "36rem",
  "max-w-2xl": "42rem",
  "max-w-3xl": "48rem",
};

type TagTone = "neutral" | "blue" | "red" | "green" | "yellow" | "outline";

export function Tag({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: TagTone;
  children: ReactNode;
  className?: string;
}) {
  const toneClass: Record<TagTone, string> = {
    neutral: "",
    blue: "tag-blue",
    red: "tag-red",
    green: "tag-green",
    yellow: "tag-yellow",
    outline: "tag-outline",
  };
  return <span className={`tag ${toneClass[tone]} ${className}`}>{children}</span>;
}

export function SubjectBadge({ subject, size = "sm" }: { subject: Subject; size?: "xs" | "sm" }) {
  const meta = SUBJECT_META[subject] ?? SUBJECT_META["数学"];
  return (
    <span
      className="tag"
      style={{
        backgroundColor: `color-mix(in srgb, ${meta.color} 12%, var(--surface-elevated))`,
        minHeight: size === "xs" ? "22px" : "24px",
      }}
    >
      <span className="h-1.5 w-1.5 shrink-0" style={{ backgroundColor: meta.color }} aria-hidden="true" />
      {subject}
    </span>
  );
}

export function ProgressBar({
  value,
  label,
  className = "",
  color,
}: {
  value: number;
  label: string;
  className?: string;
  color?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className={`progress-track ${className}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
    >
      <div
        className="progress-fill"
        style={{ transform: `scaleX(${clamped / 100})`, ...(color ? { backgroundColor: color } : {}) }}
      />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon ? <div className="mb-1 text-ink-3" aria-hidden="true">{icon}</div> : null}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description ? <p className="max-w-md text-sm leading-6 text-ink-2">{description}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Close } from "@/components/icons";
import { SUBJECT_META, type Subject } from "@study/core";
import { prefersReducedMotion, tapHaptic } from "@/lib/mobile-motion";

export function BrandMark({ size = 32, className = "", blossom = false }: { size?: number; className?: string; blossom?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className} ${blossom ? "brand-blossom-on" : ""}`}>
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="#24231f" stroke="#403f3a" />
      <rect x="8" y="6.5" width="16" height="19" rx="2.5" fill="#f9f8f5" />
      <path d="M17.5 6.5H21.5V13.5L19.5 12L17.5 13.5V6.5Z" fill="#c56473" />
      <path d={blossom ? "M11.5 16.5H17M11.5 20.5H15" : "M11.5 16.5H20.5M11.5 20.5H16.5"} stroke="#24231f" strokeWidth="2" strokeLinecap="round" />
      {blossom ? (
        <g className="brand-blossom-petal" aria-hidden="true">
          {[0, 72, 144, 216, 288].map((angle) => {
            const rad = (angle * Math.PI) / 180;
            return (
              <circle
                key={angle}
                cx={20.5 + Math.cos(rad) * 2.1}
                cy={20.5 + Math.sin(rad) * 2.1}
                r={1.55}
                fill="#c56473"
              />
            );
          })}
          <circle cx={20.5} cy={20.5} r={0.9} fill="#f9f8f5" />
        </g>
      ) : null}
    </svg>
  );
}

/** Custom line-drawn bookmark seal used for quiet milestone moments (no emoji or confetti). */
export function BookmarkSealArt({ size = 56, complete = true }: { size?: number; complete?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={`bookmark-seal-art ${complete ? "is-complete" : ""}`}>
      <rect x="6" y="6" width="52" height="52" rx="14" fill="var(--p-color-bg-surface)" stroke="var(--p-color-border)" />
      <path d="M23 15h18v33l-9-6.5-9 6.5V15z" fill="var(--p-color-bg-surface-emphasis)" stroke="var(--p-color-bg-fill-emphasis)" strokeWidth="2" strokeLinejoin="round" />
      {complete ? (
        <path className="bookmark-seal-check" d="M26.5 28.5l4 4 8-8.5" fill="none" stroke="var(--p-color-text-emphasis)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
      ) : (
        <path d="M27 27.5h10" fill="none" stroke="var(--p-color-bg-fill-emphasis)" strokeWidth="2.4" strokeLinecap="round" />
      )}
    </svg>
  );
}

type ButtonVariant = "primary" | "secondary" | "tertiary" | "plain" | "danger" | "danger-solid";

const BUTTON_VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  tertiary: "btn-tertiary",
  plain: "btn-plain",
  danger: "btn-danger",
  "danger-solid": "btn-danger-solid",
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "md" | "sm" }) {
  return (
    <button
      type={type}
      className={`btn ${BUTTON_VARIANT_CLASS[variant]} ${size === "sm" ? "btn-sm" : ""} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

type BannerTone = "info" | "success" | "caution" | "warning" | "critical";

const BANNER_TONE_CLASS: Record<BannerTone, string> = {
  info: "banner-info",
  success: "banner-success",
  caution: "banner-caution",
  warning: "banner-warning",
  critical: "banner-critical",
};

export function Banner({
  tone = "info",
  icon,
  children,
  action,
  role = "status",
}: {
  tone?: BannerTone;
  icon?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <div role={role} className={`banner ${BANNER_TONE_CLASS[tone]} ${action ? "justify-between" : ""}`}>
      <div className="flex min-w-0 flex-1 items-start gap-2">
        {icon ? <span className="note-icon shrink-0" aria-hidden="true">{icon}</span> : null}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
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
    <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {meta ? <div className="mt-1 text-[13px] leading-5 text-ink-2">{meta}</div> : null}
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
  initialFocusSelector,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string | undefined;
  children: ReactNode;
  maxWidth?: string;
  initialFocusSelector?: string | undefined;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const subtitleId = useId();
  const [prevOpen, setPrevOpen] = useState(open);
  const [sheetEntering, setSheetEntering] = useState(true);
  const [sheetDragging, setSheetDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragOffsetRef = useRef(0);
  const dragPointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  if (open !== prevOpen) {
    setPrevOpen(open);
    setSheetEntering(open);
  }

  useEffect(() => {
    if (!open || !sheetEntering) return;
    const id = window.setTimeout(() => setSheetEntering(false), 220);
    return () => window.clearTimeout(id);
  }, [open, sheetEntering]);

  const onGrabPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch" || prefersReducedMotion()) return;
    dragStartYRef.current = event.clientY;
    dragOffsetRef.current = 0;
    dragPointerIdRef.current = event.pointerId;
    setSheetDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can fail if the pointer was already released.
    }
  };

  const onGrabPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== event.pointerId || dragStartYRef.current === null) return;
    const dy = Math.max(0, event.clientY - dragStartYRef.current);
    dragOffsetRef.current = dy;
    if (panelRef.current) panelRef.current.style.transform = `translate3d(0, ${dy}px, 0)`;
    if (backdropRef.current) backdropRef.current.style.opacity = String(Math.max(0.25, 1 - dy / 320));
  };

  const resetDrag = (event: PointerEvent<HTMLDivElement>) => {
    dragPointerIdRef.current = null;
    dragStartYRef.current = null;
    dragOffsetRef.current = 0;
    setSheetDragging(false);
    if (panelRef.current) panelRef.current.style.transform = "";
    if (backdropRef.current) backdropRef.current.style.opacity = "";
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onGrabPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== event.pointerId) return;
    const shouldClose = dragOffsetRef.current >= 88;
    resetDrag(event);
    if (shouldClose) {
      tapHaptic(10);
      onCloseRef.current();
    }
  };

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      // Never override focus the user already placed inside the dialog (e.g. fast typing or form error focus).
      if (panel && document.activeElement && panel.contains(document.activeElement)) return;
      const requested = initialFocusSelector
        ? panel?.querySelector<HTMLElement>(initialFocusSelector)
        : null;
      const preferred = panel?.querySelector<HTMLElement>(
        "[data-autofocus], input:not([disabled]):not([type='hidden']), textarea:not([disabled]), select:not([disabled])",
      );
      const fallback = panel?.querySelector<HTMLElement>(
        "button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])",
      );
      (requested ?? preferred ?? fallback ?? panel)?.focus();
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
  }, [open, initialFocusSelector]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={backdropRef}
      data-sheet-enter={sheetEntering}
      data-sheet-dragging={sheetDragging}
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
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
        data-sheet-enter={sheetEntering}
        data-sheet-dragging={sheetDragging}
        className="modal-panel"
        style={{ maxWidth: MODAL_WIDTHS[maxWidth] ?? "38.75rem" }}
      >
        <div
          className="modal-grab"
          aria-hidden="true"
          onPointerDown={onGrabPointerDown}
          onPointerMove={onGrabPointerMove}
          onPointerUp={onGrabPointerUp}
          onPointerCancel={resetDrag}
        >
          <span className="modal-grab-bar" />
        </div>
        <div className="modal-header">
          <div className="min-w-0">
            <h2 id={titleId} className="modal-title">{title}</h2>
            {subtitle ? <p id={subtitleId} className="modal-description">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            className="btn btn-tertiary btn-icon shrink-0 text-ink"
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
  "max-w-xl": "38.75rem",
  "max-w-2xl": "44rem",
  "max-w-3xl": "48rem",
};

export type TagTone = "neutral" | "info" | "success" | "caution" | "warning" | "critical" | "emphasis";

export function Tag({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: TagTone;
  children: ReactNode;
  className?: string;
}) {
  return <span className={`tag tag-${tone} ${className}`}>{children}</span>;
}

export function SubjectBadge({ subject, size = "sm" }: { subject: Subject; size?: "xs" | "sm" }) {
  const meta = SUBJECT_META[subject] ?? SUBJECT_META["数学"];
  return (
    <span
      className="tag tag-neutral"
      style={{
        backgroundColor: `color-mix(in srgb, ${meta.color} 11%, var(--p-color-bg-surface))`,
        color: "var(--p-color-text)",
        minHeight: size === "xs" ? "1.375rem" : "1.5rem",
      }}
    >
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: meta.color }}
        aria-hidden="true"
      />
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
      data-complete={clamped >= 100}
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

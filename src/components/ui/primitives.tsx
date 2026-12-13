"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { initials } from "@/components/api";
import type { PublicUser } from "@/components/types";

/* --------------------------------- Avatar --------------------------------- */

export function Avatar({
  user,
  size = 32,
  ring = false,
  ringSeen = false,
  ringClose = false,
}: {
  user: PublicUser;
  size?: number;
  ring?: boolean;
  ringSeen?: boolean;
  ringClose?: boolean;
}) {
  const hue = user.avatarHue ?? 210;
  const inner = (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.38),
        background: `linear-gradient(135deg, hsl(${hue} 70% 55%), hsl(${(hue + 60) % 360} 70% 45%))`,
      }}
      aria-hidden="true"
    >
      {initials(user.displayName || user.username)}
    </div>
  );
  if (!ring && !ringSeen && !ringClose) return inner;
  const ringClass = ringClose ? "story-ring-close" : ring ? "story-ring" : "story-ring-seen";
  return (
    <div className={`${ringClass} rounded-full p-[2.5px]`}>
      <div className="rounded-full bg-white p-[2px]">{inner}</div>
    </div>
  );
}

/* --------------------------------- Button --------------------------------- */

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "text";
type ButtonSize = "sm" | "md" | "lg";

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50";
  const sizes: Record<ButtonSize, string> = {
    sm: "px-3 py-1.5 text-[13px]",
    md: "px-4 py-2 text-sm",
    lg: "px-5 py-2.5 text-sm",
  };
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]",
    secondary: "bg-[var(--bg-active)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]",
    ghost: "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]",
    danger: "bg-[var(--danger)] text-white hover:opacity-90",
    text: "text-[var(--accent)] hover:text-[var(--accent-hover)] px-0",
  };
  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} disabled={loading || props.disabled} {...props}>
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-full p-2 text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------------------------------- Input --------------------------------- */

export function Field({
  label,
  error,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-[var(--text-primary)]">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[13px] text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-[var(--text-secondary)]">{hint}</p>
      ) : null}
    </div>
  );
}

export const inputClass =
  "w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none";

/* ---------------------------------- Modal --------------------------------- */

export function Modal({
  open,
  onClose,
  label,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 prism-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
    >
      <div
        className={`prism-pop max-h-[92vh] w-full overflow-hidden rounded-xl bg-[var(--bg-panel)] shadow-[var(--shadow-modal)] ${wide ? "max-w-4xl" : "max-w-lg"}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

/* ---------------------------------- Toast --------------------------------- */

type ToastItem = { id: number; message: string; kind: "success" | "error" };
const ToastCtx = createContext<{ toast: (msg: string, kind?: "success" | "error") => void }>({
  toast: () => {},
});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const toast = useCallback((message: string, kind: "success" | "error" = "success") => {
    const id = ++counter.current;
    setToasts((t) => [...t.slice(-3), { id, message, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 left-5 z-[70] flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`prism-pop pointer-events-auto rounded-lg px-4 py-3 text-sm font-medium text-white shadow-[var(--shadow-menu)] ${
              t.kind === "error" ? "bg-[var(--danger)]" : "bg-[var(--text-primary)]"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ------------------------------- Empty/Error ------------------------------ */

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      <p className="text-lg font-semibold text-[var(--text-primary)]">{title}</p>
      <p className="max-w-sm text-sm text-[var(--text-secondary)]">{body}</p>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center" role="alert">
      <p className="text-sm text-[var(--danger)]">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/* --------------------------------- Switch --------------------------------- */

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
        checked ? "bg-[var(--accent)]" : "bg-[var(--border-subtle)]"
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`}
      />
    </button>
  );
}

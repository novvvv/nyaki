import Link from "next/link";

import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes, InputHTMLAttributes } from "react";

export function Card({
  children,
  className = "",
  ...props
}: {
  children: React.ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "ui-card rounded-lg border border-taupe/60 px-4 py-3.5",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function PrimaryButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "ui-btn-primary inline-flex items-center justify-center rounded-lg bg-ink px-3.5 py-2 text-sm font-medium text-cream transition hover:bg-umber disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function PrimaryLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "ui-btn-primary inline-flex items-center justify-center rounded-lg bg-ink px-3.5 py-2 text-sm font-medium text-cream transition hover:bg-umber",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function GhostButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "ui-btn-ghost inline-flex items-center justify-center rounded-lg px-3 py-2 text-sm font-medium text-umber/70 transition hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function SubtleButton({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "ui-btn-subtle inline-flex items-center justify-center rounded-lg border border-taupe/40 bg-transparent px-3 py-2 text-sm text-umber/65 transition hover:border-taupe/70 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="ui-label mb-1.5 block text-xs font-medium text-umber/55">
      {children}
    </label>
  );
}

export function TextInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "ui-input w-full rounded-lg border border-taupe/45 bg-cream px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink/30 focus:border-ink/25 focus:ring-2 focus:ring-taupe/35",
        className,
      )}
      {...props}
    />
  );
}

// ref까지 받는다 — 편집기가 커서 위치를 읽고 옮겨야 한다.
// React 19부터 함수 컴포넌트도 ref를 일반 prop으로 받는다(forwardRef 불필요).
export function TextArea({
  className = "",
  rows = 3,
  ...props
}: React.ComponentPropsWithRef<"textarea">) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "ui-input w-full resize-y rounded-lg border border-taupe/45 bg-cream px-3 py-2 text-sm text-ink outline-none transition placeholder:text-ink/30 focus:border-ink/25 focus:ring-2 focus:ring-taupe/35",
        className,
      )}
      {...props}
    />
  );
}

export function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="ui-badge inline-flex rounded-md border border-taupe/40 bg-subtle/70 px-2 py-0.5 text-xs font-medium text-umber/70">
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="ui-page-header mb-10 flex items-start justify-between gap-6 app:mb-6">
      <div className="min-w-0">
        <h1 className="ui-page-title truncate text-[22px] font-semibold tracking-tight text-ink">
          {title}
        </h1>
        {description ? (
          <p className="ui-page-desc mt-1.5 text-sm text-umber/55">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-16 text-center">
      <p className="text-sm font-medium text-ink/65">{title}</p>
      {description ? (
        <p className="mt-1.5 text-sm text-umber/45">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

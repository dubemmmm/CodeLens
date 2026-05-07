import Link from "next/link";

type Props = {
  variant?: "marketing" | "app";
  rightSlot?: React.ReactNode;
};

export function CodeLensNav({ variant = "app", rightSlot }: Props) {
  return (
    <nav className="flex items-center justify-between border-b border-line bg-bg/80 px-6 py-3 backdrop-blur">
      <Link href="/" className="flex items-center gap-3">
        <BrandMark />
        <div className="text-sm font-semibold text-ink">CodeLens</div>
        <div className="mono text-xs text-muted">· AI-native engineering hiring</div>
      </Link>
      <div className="flex items-center gap-2">
        {rightSlot}
        {variant === "marketing" ? (
          <>
            <Link
              href="/reviewer"
              className="rounded-lg px-3 py-1.5 text-sm text-ink-2 hover:bg-bg-2"
            >
              Reviewer
            </Link>
            <Link
              href="/new"
              className="rounded-lg bg-ink px-3 py-1.5 text-sm font-medium text-paper hover:bg-ink-2"
            >
              Create assessment →
            </Link>
          </>
        ) : (
          <>
            <Link
              href="/new"
              className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink-2 hover:bg-bg-2"
            >
              New assessment
            </Link>
            <Link
              href="/reviewer"
              className="rounded-lg border border-line px-3 py-1.5 text-sm text-ink-2 hover:bg-bg-2"
            >
              Reviewer
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}

export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--green)"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" stroke="var(--ink)" />
      <circle cx="12" cy="12" r="1.5" fill="var(--ink)" stroke="none" />
    </svg>
  );
}

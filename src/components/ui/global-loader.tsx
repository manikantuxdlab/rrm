import { cn } from "cn"

export interface GlobalLoaderProps {
  /** Primary loading message shown below the spinner */
  label?: string
  /** Optional secondary descriptive caption */
  sublabel?: string
  /** Spinner size preset */
  size?: "sm" | "md" | "lg"
  /** Container layout preset: boxed card, borderless inline block, or full viewport */
  variant?: "card" | "inline" | "fullscreen"
  className?: string
}

const sizeClasses: Record<NonNullable<GlobalLoaderProps["size"]>, { wrap: string; dot: string }> = {
  sm: { wrap: "size-6 border-2", dot: "size-1.5" },
  md: { wrap: "size-8 border-[2.5px]", dot: "size-2" },
  lg: { wrap: "size-10 border-[3px]", dot: "size-2.5" },
}

/**
 * Unified branded loading indicator used across all RRM Dashboard modules, tables, and guards.
 */
export function GlobalLoader({
  label = "Loading...",
  sublabel,
  size = "md",
  variant = "card",
  className,
}: GlobalLoaderProps) {
  const { wrap, dot } = sizeClasses[size]

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center text-center select-none",
        variant === "card" &&
          "gap-3 rounded-xl border border-border/70 bg-card py-14 px-6",
        variant === "inline" && "gap-2.5 py-10 px-4",
        variant === "fullscreen" && "min-h-screen w-full gap-4 bg-background px-6",
        className
      )}
    >
      <div className="relative flex items-center justify-center">
        <span
          aria-hidden="true"
          className={cn(
            "rounded-full border-primary/20 border-t-primary animate-spin",
            wrap
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute rounded-full bg-primary/75 animate-pulse",
            dot
          )}
        />
      </div>

      {(label || sublabel) && (
        <div className="space-y-0.5">
          {label && (
            <p className="text-xs font-semibold text-foreground tracking-tight">
              {label}
            </p>
          )}
          {sublabel && (
            <p className="text-[11px] text-muted-foreground">{sublabel}</p>
          )}
        </div>
      )}
    </div>
  )
}

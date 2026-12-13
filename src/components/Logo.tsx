import { cn } from "@/lib/utils";

/** Square ink stamp with the initials and a highlighter cursor. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative grid size-9 shrink-0 place-items-center rounded-md bg-primary font-mono text-[0.8rem] font-bold tracking-tighter text-primary-foreground",
        className,
      )}
    >
      si
      <span className="absolute right-1 bottom-1 h-[3px] w-2 rounded-[1px] bg-accent" />
    </div>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className={compact ? "size-8" : undefined} />
      <span className="font-mono text-[1rem] font-semibold tracking-tight">
        skill<span className="text-accent">_</span>issue
      </span>
    </div>
  );
}

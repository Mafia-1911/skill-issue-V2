import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <div className={cn("grid size-9 place-items-center rounded-xl bg-brand shadow-glow", className)}>
      <Sparkles className="size-[55%] text-primary-foreground" strokeWidth={2.25} />
    </div>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className={compact ? "size-8" : undefined} />
      <span className="text-[1.05rem] font-semibold tracking-tight">
        Skill <span className="font-serif text-[1.25rem] font-normal italic text-brand">Issue</span>
      </span>
    </div>
  );
}

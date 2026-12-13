import type * as React from "react";
import { cn } from "@/lib/utils";

export const fieldClass =
  "w-full min-w-0 rounded-lg border border-input bg-black/25 px-3 text-sm text-foreground shadow-[inset_0_1px_2px_oklch(0_0_0/0.3)] transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/60 focus-visible:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive/60";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(fieldClass, "h-10", className)} {...props} />;
}

export { Input };

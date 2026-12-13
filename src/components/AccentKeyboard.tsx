import { ArrowBigUp } from "lucide-react";
import { useRef, useState } from "react";
import { languageByCode } from "@shared/languages";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const upper = (ch: string) => {
  const u = ch.toLocaleUpperCase();
  return u.length === 1 ? u : ch; // ß → "SS" isn't one key
};

/** A row of accent keys. Keys don't take focus, so the caret stays in the field. */
export function AccentKeys({ keys, onKey, className }: { keys: string[]; onKey: (ch: string) => void; className?: string }) {
  const [shift, setShift] = useState(false);
  const keep = (e: React.MouseEvent) => e.preventDefault();
  return (
    <div
      role="toolbar"
      aria-label="Accent keyboard"
      className={cn("flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-popover p-1 shadow-xl", className)}
    >
      <button
        type="button"
        tabIndex={-1}
        onMouseDown={keep}
        onClick={() => setShift((s) => !s)}
        aria-pressed={shift}
        aria-label="Capitals"
        className={cn(
          "grid h-8 w-8 cursor-pointer place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-white/[0.07]",
          shift && "bg-primary/20 text-primary",
        )}
      >
        <ArrowBigUp className="size-4" />
      </button>
      {keys.map((k) => {
        const ch = shift ? upper(k) : k;
        return (
          <button
            key={k}
            type="button"
            tabIndex={-1}
            onMouseDown={keep}
            onClick={() => onKey(ch)}
            className="h-8 min-w-8 cursor-pointer rounded-sm border border-white/[0.07] bg-white/[0.03] px-1.5 font-mono text-sm transition-colors hover:border-accent/40 hover:bg-accent/10 active:translate-y-px"
          >
            {ch}
          </button>
        );
      })}
    </div>
  );
}

type AccentTextareaProps = Omit<React.ComponentProps<"textarea">, "value" | "onChange"> & {
  lang: string;
  value: string;
  onValueChange: (value: string) => void;
};

/** Textarea with a floating accent keyboard that appears above it while it has focus. */
export function AccentTextarea({ lang, value, onValueChange, className, ...props }: AccentTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const keys = languageByCode(lang)?.accents ?? [];

  const insert = (ch: string) => {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    onValueChange(value.slice(0, start) + ch + value.slice(end));
    requestAnimationFrame(() => el.setSelectionRange(start + ch.length, start + ch.length));
  };

  return (
    <div className="group relative">
      {keys.length > 0 && (
        <div className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 translate-y-1 opacity-0 transition-all duration-150 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100">
          <AccentKeys keys={keys} onKey={insert} />
        </div>
      )}
      <Textarea
        ref={ref}
        lang={lang}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className={cn("field-sizing-content", className)}
        {...props}
      />
    </div>
  );
}

import { diffSentences } from "@shared/similarity";
import { cn } from "@/lib/utils";

function scoreTone(score: number | null): string {
  if (score === null) return "text-muted-foreground bg-white/[0.04] ring-white/10";
  if (score >= 85) return "text-success bg-success/12 ring-success/25";
  if (score >= 60) return "text-warning bg-warning/12 ring-warning/25";
  return "text-destructive bg-destructive/12 ring-destructive/25";
}

export function ScoreChip({ score, className }: { score: number | null; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-sm px-1.5 py-0.5 font-mono text-xs font-semibold ring-1", scoreTone(score), className)}>
      {score === null ? "—" : `${score}%`}
    </span>
  );
}

/**
 * The "loss" view: what the learner wrote directly above the reference, with
 * wrong words struck through and the words they missed highlighted.
 */
export function LossView({ attempt, reference, className }: { attempt: string; reference: string; className?: string }) {
  if (!reference.trim()) {
    return <p className={cn("text-sm text-muted-foreground", className)}>Add a reference translation to compare against.</p>;
  }
  const diff = diffSentences(attempt, reference);
  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="grid grid-cols-[5.5rem_1fr] items-baseline gap-3">
        <span className="eyebrow">You wrote</span>
        <p className="leading-relaxed">
          {attempt.trim() ? (
            diff.attempt.map((p, i) => (
              <span
                key={i}
                className={cn(
                  p.status === "wrong" && "text-destructive line-through decoration-destructive/60 decoration-2",
                )}
              >
                {p.text}
              </span>
            ))
          ) : (
            <span className="text-muted-foreground italic">(skipped)</span>
          )}
        </p>
      </div>
      <div className="grid grid-cols-[5.5rem_1fr] items-baseline gap-3">
        <span className="eyebrow">Reference</span>
        <p className="leading-relaxed">
          {diff.reference.map((p, i) => (
            <span key={i} className={cn(p.status === "missing" && "rounded-[2px] bg-accent/20 text-accent")}>
              {p.text}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

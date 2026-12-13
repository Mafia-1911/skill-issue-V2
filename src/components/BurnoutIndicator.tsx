import type { BurnoutLevel, BurnoutSummary } from "@shared/types";
import { Activity, AlertTriangle, Flame, type LucideIcon, Shield, TrendingDown, TrendingUp, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { MOOD_EMOJI } from "@/lib/mood";
import { cn } from "@/lib/utils";

// Static class names: Tailwind can't see classes assembled at runtime.
const LEVELS: Record<BurnoutLevel, { label: string; icon: LucideIcon; text: string; badge: string; bar: string }> = {
  healthy: { label: "Healthy", icon: Shield, text: "text-success", badge: "bg-success/15 ring-success/30", bar: "bg-success" },
  moderate: { label: "Moderate", icon: Activity, text: "text-primary", badge: "bg-primary/15 ring-primary/30", bar: "bg-primary" },
  elevated: { label: "Elevated", icon: AlertTriangle, text: "text-warning", badge: "bg-warning/15 ring-warning/30", bar: "bg-warning" },
  high: { label: "High risk", icon: Flame, text: "text-destructive", badge: "bg-destructive/15 ring-destructive/30", bar: "bg-destructive" },
};

const TREND = {
  improving: { icon: TrendingUp, label: "Improving", className: "text-success" },
  declining: { icon: TrendingDown, label: "Declining", className: "text-destructive" },
  stable: { icon: ArrowRight, label: "Stable", className: "text-muted-foreground" },
} as const;

export default function BurnoutIndicator({ summary }: { summary: BurnoutSummary }) {
  if (summary.score === null || !summary.level) return null;
  const level = LEVELS[summary.level];
  const trend = TREND[summary.trend];
  const latest = summary.latest;

  return (
    <Card>
      <CardContent>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <level.icon className={cn("size-[18px]", level.text)} />
            <h3 className="text-sm font-semibold">Burnout risk</h3>
          </div>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium ring-1", level.text, level.badge)}>
            {level.label}
          </span>
        </div>

        <div className="mb-4">
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className="eyebrow">7-day score</span>
            <span className={cn("font-mono text-sm tabular-nums", level.text)}>{summary.score}/100</span>
          </div>
          <Progress value={summary.score} indicatorClassName={level.bar} />
        </div>

        {latest && (
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: "Mood", value: MOOD_EMOJI[latest.mood - 1], big: true },
              { label: "Energy", value: `${latest.energy}/5` },
              { label: "Stress", value: `${latest.stress}/5` },
            ].map((s) => (
              <div key={s.label} className="rounded-lg bg-white/[0.03] p-2 ring-1 ring-white/[0.05]">
                <p className={s.big ? "text-lg leading-6" : "font-mono text-sm leading-6 tabular-nums"}>{s.value}</p>
                <p className="eyebrow text-[10px]!">{s.label}</p>
              </div>
            ))}
          </div>
        )}

        <p className={cn("mt-3 flex items-center justify-center gap-1 text-xs", trend.className)}>
          <trend.icon className="size-3.5" /> {trend.label}
        </p>
      </CardContent>
    </Card>
  );
}

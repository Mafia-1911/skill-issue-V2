import type { DailyTask } from "@shared/types";
import { CalendarDays, CheckCircle2, Clock, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useCompleteTask, useGenerateWeeklyPlan, useRescheduleTask, useWeek } from "@/hooks/api";
import { formatDay, formatMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function TaskRow({ task }: { task: DailyTask }) {
  const complete = useCompleteTask();
  const reschedule = useRescheduleTask();
  const busy = complete.isPending || reschedule.isPending;
  const done = task.status === "completed";

  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] p-3.5 transition-colors",
        task.status === "pending" && "hover:border-primary/25",
        task.status === "rescheduled" && "opacity-50",
      )}
    >
      <span
        className={cn(
          "size-2.5 shrink-0 rounded-full",
          done ? "bg-success" : task.status === "rescheduled" ? "bg-warning" : "bg-primary shadow-[0_0_10px_var(--glow)]",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium", done && "text-muted-foreground line-through")}>{task.title}</p>
        {task.description && !done && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{task.description}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
            <Clock className="size-3" /> {formatMinutes(task.durationMinutes)}
          </span>
          {task.skillGoalTitle && (
            <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary ring-1 ring-primary/20">
              {task.skillGoalTitle}
            </span>
          )}
        </div>
      </div>

      {task.status === "pending" && (
        <div className="flex shrink-0 gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            title="Mark done"
            aria-label="Mark done"
            className="hover:text-success"
            onClick={() => complete.mutate(task.id, { onSuccess: () => toast.success("Nice! Session logged.") })}
          >
            {complete.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            title="Can't today: move to tomorrow"
            aria-label="Reschedule"
            className="hover:text-warning"
            onClick={() =>
              reschedule.mutate(task.id, {
                onSuccess: ({ rescheduledTo }) =>
                  toast("Task rescheduled", {
                    description: `A lighter version moved to ${formatDay(rescheduledTo, { weekday: "long" })}.`,
                  }),
              })
            }
          >
            <RotateCcw />
          </Button>
        </div>
      )}
      {task.status === "rescheduled" && <span className="eyebrow shrink-0 text-warning!">Moved</span>}
      {done && <CheckCircle2 className="size-4 shrink-0 text-success" />}
    </li>
  );
}

export default function WeeklyPlan() {
  const week = useWeek();
  const generate = useGenerateWeeklyPlan();

  const run = () =>
    generate.mutate(undefined, {
      onSuccess: (w) => toast.success("Weekly plan ready", { description: `${w.tasks.filter((t) => t.status === "pending").length} tasks scheduled.` }),
    });

  const hasPlan = Boolean(week.data?.plan);
  const generateButton = (
    <Button disabled={generate.isPending || week.isPending} onClick={hasPlan ? undefined : run}>
      {generate.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
      {generate.isPending ? "Planning…" : hasPlan ? "Regenerate" : "Generate plan"}
    </Button>
  );

  return (
    <div>
      <PageHeader
        eyebrow={week.data ? `${formatDay(week.data.weekStart, { month: "short", day: "numeric" })} – ${formatDay(week.data.weekEnd, { month: "short", day: "numeric" })}` : "This week"}
        title="Weekly"
        accent="plan"
        description="An AI study schedule built around your hours, priorities and wellbeing."
        actions={
          hasPlan ? (
            <ConfirmDialog
              title="Regenerate this week?"
              description="Pending tasks for the rest of the week are replaced. Completed tasks stay."
              confirmLabel="Regenerate"
              onConfirm={run}
              trigger={generateButton}
            />
          ) : (
            generateButton
          )
        }
      />

      {week.isPending ? (
        <div className="space-y-4">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      ) : week.error ? (
        <EmptyState icon={CalendarDays} title="Couldn't load your plan">
          {week.error.message}
        </EmptyState>
      ) : !week.data.plan && week.data.tasks.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No plan for this week yet">
          Hit <span className="text-primary">Generate plan</span> and AI will schedule the rest of your week.
        </EmptyState>
      ) : (
        <>
          {week.data.plan && (
            <Card className="mb-8">
              <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <p className="eyebrow mb-1.5">Week summary</p>
                  <p className="text-[0.95rem] leading-relaxed">{week.data.plan.summary}</p>
                </div>
                <div className="sm:w-56">
                  <div className="mb-2 flex items-baseline justify-between font-mono text-sm tabular-nums">
                    <span className="text-success">{week.data.plan.completedHours}h done</span>
                    <span className="text-muted-foreground">of {week.data.plan.plannedHours}h</span>
                  </div>
                  <Progress
                    value={week.data.plan.plannedHours ? (week.data.plan.completedHours / week.data.plan.plannedHours) * 100 : 0}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          <div className="space-y-7">
            {Array.from({ length: 7 }, (_, i) => addDays(week.data.weekStart, i)).map((date, i) => {
              const tasks = week.data.tasks.filter((t) => t.scheduledDate === date);
              const isToday = date === week.data.today;
              const isPast = date < week.data.today;
              return (
                <motion.section
                  key={date}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className={cn("grid gap-3 sm:grid-cols-[7.5rem_1fr]", isPast && tasks.length === 0 && "hidden sm:grid")}
                >
                  <div className={cn("pt-3", isPast && "opacity-50")}>
                    <p className={cn("eyebrow", isToday && "text-primary!")}>{isToday ? "Today" : formatDay(date, { weekday: "short" })}</p>
                    <p className="font-mono text-3xl leading-none font-semibold tracking-tighter">{formatDay(date, { day: "numeric" })}</p>
                  </div>
                  {tasks.length ? (
                    <ul className={cn("relative space-y-2", isToday && "before:absolute before:inset-y-1 before:-left-3 before:w-0.5 before:rounded-full before:bg-primary before:shadow-[0_0_12px_var(--glow)]")}>
                      {tasks.map((t) => (
                        <TaskRow key={t.id} task={t} />
                      ))}
                    </ul>
                  ) : (
                    <div className="flex items-center rounded-xl border border-dashed border-white/[0.07] px-4 py-3.5 text-sm text-muted-foreground/70">
                      {isPast ? "—" : "Rest day"}
                    </div>
                  )}
                </motion.section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

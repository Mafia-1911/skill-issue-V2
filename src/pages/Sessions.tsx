import { BookOpen, Calendar, Clock, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useDeleteSession, useGoals, useLogSession, useSessions } from "@/hooks/api";
import { formatMinutes, formatTimestamp, startOfLocalWeek } from "@/lib/format";

const NO_GOAL = "none"; // Radix Select items can't use an empty string value

function LogSessionForm({ onDone }: { onDone: () => void }) {
  const goals = useGoals();
  const log = useLogSession();
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("30");
  const [notes, setNotes] = useState("");
  const [goalId, setGoalId] = useState(NO_GOAL);
  const activeGoals = (goals.data ?? []).filter((g) => g.status === "active");
  const minutes = Number(duration);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    log.mutate(
      {
        title: title.trim(),
        durationMinutes: minutes,
        notes: notes.trim() || null,
        skillGoalId: goalId === NO_GOAL ? null : goalId,
      },
      {
        onSuccess: () => {
          toast.success("Session logged");
          onDone();
        },
      },
    );
  };

  return (
    <motion.form onSubmit={submit} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
      <Card className="mb-6">
        <CardContent className="space-y-4">
          <h3 className="font-semibold">Log a session</h3>
          <div>
            <Label htmlFor="session-title">What did you study?</Label>
            <Input id="session-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. React hooks deep dive" maxLength={160} autoFocus />
          </div>
          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <div>
              <Label htmlFor="session-duration">Minutes</Label>
              <Input id="session-duration" type="number" inputMode="numeric" min={1} max={1440} value={duration} onChange={(e) => setDuration(e.target.value)} className="font-mono" />
            </div>
            <div>
              <Label>Related skill</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a skill" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_GOAL}>No specific skill</SelectItem>
                  {activeGoals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="session-notes">Notes (optional)</Label>
            <Textarea id="session-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What did you learn?" maxLength={2000} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={!title.trim() || !(minutes >= 1) || log.isPending}>
              {log.isPending ? "Saving…" : "Save session"}
            </Button>
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.form>
  );
}

export default function Sessions() {
  const sessions = useSessions();
  const remove = useDeleteSession();
  const [showForm, setShowForm] = useState(false);
  const list = useMemo(() => sessions.data ?? [], [sessions.data]);

  const summary = useMemo(() => {
    const weekStart = startOfLocalWeek().getTime();
    const thisWeek = list.filter((s) => new Date(s.loggedAt).getTime() >= weekStart);
    const minutes = thisWeek.reduce((acc, s) => acc + s.durationMinutes, 0);
    return {
      count: thisWeek.length,
      hours: Math.round((minutes / 60) * 10) / 10,
      avg: thisWeek.length ? Math.round(minutes / thisWeek.length) : 0,
    };
  }, [list]);

  return (
    <div>
      <PageHeader
        eyebrow="Track"
        title="Learning"
        accent="sessions"
        description="Every block of focused study, logged."
        actions={
          <Button onClick={() => setShowForm((s) => !s)}>
            <Plus /> Log session
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: "Sessions this week", value: summary.count },
          { label: "Hours this week", value: `${summary.hours}h`, accent: true },
          { label: "Avg / session", value: formatMinutes(summary.avg) },
        ].map((s) => (
          <Card key={s.label} className="p-4 sm:p-5">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.p
                key={String(s.value)}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className={`font-mono text-2xl font-medium tabular-nums sm:text-3xl ${s.accent ? "text-brand" : ""}`}
              >
                {s.value}
              </motion.p>
            </AnimatePresence>
            <p className="eyebrow mt-1">{s.label}</p>
          </Card>
        ))}
      </div>

      <AnimatePresence>{showForm && <LogSessionForm onDone={() => setShowForm(false)} />}</AnimatePresence>

      {sessions.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={BookOpen} title="No sessions logged yet">
          Click <span className="text-primary">Log session</span> or complete a task from your weekly plan.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {list.map((s, i) => (
              <motion.li
                key={s.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ delay: Math.min(i * 0.02, 0.2) }}
              >
                <Card className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 ring-1 ring-primary/20">
                        <BookOpen className="size-4 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {s.source !== "manual" && (
                            <span className="mr-2 rounded-sm bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-normal text-muted-foreground uppercase">
                              {s.source === "task" ? "Plan" : s.source}
                            </span>
                          )}
                          {s.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1 font-mono">
                            <Clock className="size-3" /> {formatMinutes(s.durationMinutes)}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="size-3" /> {formatTimestamp(s.loggedAt)}
                          </span>
                          {s.skillGoalTitle && (
                            <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-primary ring-1 ring-primary/20">{s.skillGoalTitle}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <ConfirmDialog
                      title="Delete this session?"
                      description="It will be removed from your history and stats."
                      onConfirm={() => remove.mutate(s.id)}
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label="Delete session" className="hover:text-destructive">
                          <Trash2 />
                        </Button>
                      }
                    />
                  </div>
                  {s.notes && <p className="mt-2.5 border-l-2 border-primary/30 pl-3 text-xs leading-relaxed text-muted-foreground sm:ml-12">{s.notes}</p>}
                </Card>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

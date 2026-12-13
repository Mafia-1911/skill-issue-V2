import type { GoalStatus, Profile, SkillGoal } from "@shared/types";
import { CheckCircle2, Loader2, Pause, Play, Plus, Sparkles, Target, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCreateGoal, useDeleteGoal, useGoals, useProfile, useSkillBreakdown, useUpdateGoal, useUpdateProfile } from "@/hooks/api";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<GoalStatus, string> = {
  active: "bg-primary/12 text-primary ring-primary/25",
  completed: "bg-success/12 text-success ring-success/25",
  paused: "bg-white/[0.05] text-muted-foreground ring-white/10",
};

function CareerGoalCard() {
  const profile = useProfile();
  return (
    <Card className="relative mb-8 overflow-hidden">
      <div className="absolute -top-32 -right-24 size-80 rounded-full bg-primary/15 blur-3xl" />
      <CardContent className="relative">
        <div className="mb-5 flex items-center gap-2">
          <Target className="size-5 text-primary" />
          <h3 className="font-semibold">Your career goal</h3>
        </div>
        {profile.data ? <CareerGoalForm initial={profile.data} /> : <Skeleton className="h-40" />}
      </CardContent>
    </Card>
  );
}

/** Mounted once the profile has loaded, so background refetches never clobber what the user is typing. */
function CareerGoalForm({ initial }: { initial: Profile }) {
  const save = useUpdateProfile();
  const breakdown = useSkillBreakdown();
  const [careerGoal, setCareerGoal] = useState(initial.careerGoal ?? "");
  const [hours, setHours] = useState(String(initial.availableHoursPerWeek));

  const hoursNum = Number(hours);
  const valid = careerGoal.trim().length >= 3 && hoursNum >= 1 && hoursNum <= 80;
  const body = { careerGoal: careerGoal.trim(), availableHoursPerWeek: hoursNum };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <div>
          <Label htmlFor="careerGoal">What do you want to become?</Label>
          <Textarea
            id="careerGoal"
            value={careerGoal}
            onChange={(e) => setCareerGoal(e.target.value)}
            placeholder="e.g. A full-stack developer specialising in React and Node.js"
            maxLength={500}
          />
        </div>
        <div>
          <Label htmlFor="hours">Hours / week</Label>
          <Input
            id="hours"
            type="number"
            inputMode="numeric"
            min={1}
            max={80}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="font-mono"
          />
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={!valid || save.isPending}
          onClick={() => save.mutate(body, { onSuccess: () => toast.success("Career goal saved") })}
        >
          {save.isPending ? "Saving…" : "Save goal"}
        </Button>
        <Button
          disabled={!valid || breakdown.isPending}
          onClick={() =>
            breakdown.mutate(body, {
              onSuccess: ({ created }) =>
                created.length
                  ? toast.success(`${created.length} new skill goals created`)
                  : toast.info("You already have all the skills the AI suggested."),
            })
          }
        >
          {breakdown.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {breakdown.isPending ? "Thinking…" : "AI breakdown"}
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">AI breakdown also saves your goal and skips skills you already have.</p>
    </>
  );
}

function GoalRow({ goal, index }: { goal: SkillGoal; index: number }) {
  const update = useUpdateGoal();
  const remove = useDeleteGoal();
  const setStatus = (status: GoalStatus) => update.mutate({ id: goal.id, status });

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ delay: Math.min(index * 0.04, 0.3) }}
    >
      <Card className={cn("p-5 transition-colors hover:border-primary/25", goal.status !== "active" && "opacity-75")}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">P{goal.priority}</span>
              <h4 className="font-semibold">{goal.title}</h4>
              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ring-1", STATUS_STYLE[goal.status])}>
                {goal.status}
              </span>
            </div>
            {goal.description && <p className="text-sm text-muted-foreground">{goal.description}</p>}
            <div className="mt-4 flex items-center gap-3">
              <Progress value={goal.progress} className="flex-1" />
              <span className="w-10 text-right font-mono text-xs text-muted-foreground tabular-nums">{Math.round(goal.progress)}%</span>
            </div>
          </div>
          <div className="flex shrink-0 gap-0.5">
            {goal.status === "active" && (
              <>
                <Button variant="ghost" size="icon-sm" title="Mark complete" aria-label="Mark complete" onClick={() => setStatus("completed")}>
                  <CheckCircle2 />
                </Button>
                <Button variant="ghost" size="icon-sm" title="Pause" aria-label="Pause" onClick={() => setStatus("paused")}>
                  <Pause />
                </Button>
              </>
            )}
            {goal.status !== "active" && (
              <Button variant="ghost" size="icon-sm" title="Make active" aria-label="Make active" onClick={() => setStatus("active")}>
                <Play />
              </Button>
            )}
            <ConfirmDialog
              title="Delete this skill goal?"
              description={`“${goal.title}” will be removed. Tasks and sessions linked to it are kept but unlinked.`}
              onConfirm={() => remove.mutate(goal.id)}
              trigger={
                <Button variant="ghost" size="icon-sm" title="Delete" aria-label="Delete" className="hover:text-destructive">
                  <Trash2 />
                </Button>
              }
            />
          </div>
        </div>
      </Card>
    </motion.li>
  );
}

export default function Goals() {
  const goals = useGoals();
  const create = useCreateGoal();
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const addGoal = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate(
      { title: title.trim(), description: description.trim() || null },
      {
        onSuccess: () => {
          setTitle("");
          setDescription("");
          setShowForm(false);
        },
      },
    );
  };

  const list = goals.data ?? [];

  return (
    <div>
      <PageHeader eyebrow="Plan" title="Career" accent="goals" description="Define where you're headed and let AI map the skills to get there." />

      <CareerGoalCard />

      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-semibold">
          Skill goals <span className="font-mono text-sm text-muted-foreground">({list.length})</span>
        </h3>
        <Button variant="ghost" size="sm" onClick={() => setShowForm((s) => !s)}>
          <Plus /> Add manually
        </Button>
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.form
            onSubmit={addGoal}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <Card className="mb-4 space-y-3 p-5">
              <Input placeholder="Skill title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus />
              <Textarea placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={!title.trim() || create.isPending}>
                  Add goal
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
              </div>
            </Card>
          </motion.form>
        )}
      </AnimatePresence>

      {goals.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={Target} title="No skill goals yet">
          Save your career goal and hit <span className="text-primary">AI breakdown</span>, or add skills manually.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {list.map((goal, i) => (
              <GoalRow key={goal.id} goal={goal} index={i} />
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

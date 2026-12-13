import { ArrowRight, BookOpen, CheckCircle2, Clock, Flame, Sparkles, Target } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { Link } from "react-router";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import BurnoutIndicator from "@/components/BurnoutIndicator";
import MoodCheckin from "@/components/MoodCheckin";
import { EmptyState, PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/hooks/api";
import { formatMinutes, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 w-2/3" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data, isPending, error, refetch } = useDashboard();
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  if (isPending) return <DashboardSkeleton />;
  if (error) {
    return (
      <EmptyState icon={Sparkles} title="Couldn't load your dashboard">
        {error.message}{" "}
        <button className="cursor-pointer text-primary hover:underline" onClick={() => void refetch()}>
          Retry
        </button>
      </EmptyState>
    );
  }

  const { profile, stats, week, todayTasks, recentSessions, burnout } = data;
  const firstName = profile.fullName.trim().split(/\s+/)[0];
  const needsSetup = !profile.careerGoal;
  // Keep the card mounted after submitting so its "Feeling noted" state is visible
  // (previously it vanished the instant the refetch reported today's check-in).
  const showCheckin = !burnout.checkedInToday || justCheckedIn;

  const tiles = [
    { icon: Target, label: "Active goals", value: stats.activeGoals, tone: "text-primary bg-primary/12 ring-primary/25" },
    {
      icon: CheckCircle2,
      label: "Today",
      value: `${stats.todayCompleted}/${stats.todayTotal}`,
      tone: "text-success bg-success/12 ring-success/25",
    },
    { icon: Clock, label: "Hours logged", value: stats.totalHours, tone: "text-info bg-info/12 ring-info/25" },
    { icon: Flame, label: "Day streak", value: stats.streak, tone: "text-accent bg-accent/12 ring-accent/25" },
  ];

  return (
    <div>
      <PageHeader
        eyebrow={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        title={firstName ? "Welcome back," : "Welcome"}
        accent={firstName ? `${firstName}.` : "back."}
        description={needsSetup ? "Set a career goal to get your personalised learning path." : profile.careerGoal}
      />

      {needsSetup && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <Card className="relative overflow-hidden">
            <div className="absolute -top-24 -left-10 size-72 rounded-full bg-primary/25 blur-3xl" />
            <CardContent className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand shadow-glow">
                  <Sparkles className="size-6 text-primary-foreground" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold">Set your career goal</h3>
                  <p className="text-sm text-muted-foreground">AI will break it into skills and plan your week.</p>
                </div>
              </div>
              <Button asChild>
                <Link to="/goals">
                  Get started <ArrowRight />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map((t, i) => (
          <motion.div key={t.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <Card className="h-full p-4 sm:p-5">
              <div className={cn("mb-4 grid size-9 place-items-center rounded-lg ring-1", t.tone)}>
                <t.icon className="size-[18px]" />
              </div>
              <p className="font-mono text-2xl font-medium tabular-nums sm:text-3xl">{t.value}</p>
              <p className="eyebrow mt-1">{t.label}</p>
            </Card>
          </motion.div>
        ))}
      </div>

      {showCheckin && (
        <div className="mb-6">
          <MoodCheckin onSubmitted={() => setJustCheckedIn(true)} onDone={() => setJustCheckedIn(false)} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>This week</CardTitle>
            <span className="eyebrow">hours studied</span>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={week} margin={{ top: 8, right: 4, bottom: 0, left: -24 }}>
                  <defs>
                    <linearGradient id="barFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" style={{ stopColor: "oklch(0.72 0.19 300)" }} />
                      <stop offset="100%" style={{ stopColor: "oklch(0.5 0.22 290)", stopOpacity: 0.6 }} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "oklch(0.7 0.025 295)", fontSize: 12 }} />
                  <YAxis allowDecimals tickLine={false} axisLine={false} tick={{ fill: "oklch(0.7 0.025 295)", fontSize: 12 }} />
                  <Tooltip
                    cursor={{ fill: "oklch(1 0 0 / 0.04)" }}
                    formatter={(v) => [`${v}h`, "Studied"]}
                    contentStyle={{
                      background: "oklch(0.18 0.022 295 / 0.95)",
                      border: "1px solid oklch(1 0 0 / 0.1)",
                      borderRadius: 10,
                      color: "oklch(0.965 0.006 295)",
                    }}
                  />
                  <Bar dataKey="hours" fill="url(#barFill)" radius={[6, 6, 2, 2]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <BurnoutIndicator summary={burnout} />
          <Card>
            <CardHeader>
              <CardTitle>Today's tasks</CardTitle>
              <Button variant="link" size="sm" asChild className="h-auto px-0">
                <Link to="/weekly-plan">View plan</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {todayTasks.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Nothing scheduled today.</p>
              ) : (
                <ul className="space-y-2">
                  {todayTasks.map((task) => (
                    <li key={task.id} className="flex items-center gap-3 rounded-lg bg-white/[0.03] p-3 ring-1 ring-white/[0.05]">
                      <span className={cn("size-2 shrink-0 rounded-full", task.status === "completed" ? "bg-success" : "bg-primary")} />
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate text-sm", task.status === "completed" && "text-muted-foreground line-through")}>
                          {task.title}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">{formatMinutes(task.durationMinutes)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recent sessions</CardTitle>
          <Button variant="link" size="sm" asChild className="h-auto px-0">
            <Link to="/sessions">All sessions</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {recentSessions.length === 0 ? (
            <EmptyState icon={BookOpen} title="No sessions yet">
              Complete a planned task or log a session to start your streak.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {recentSessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm">{s.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatTimestamp(s.loggedAt)} · {formatMinutes(s.durationMinutes)}
                      {s.skillGoalTitle && <span className="text-primary"> · {s.skillGoalTitle}</span>}
                    </p>
                  </div>
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

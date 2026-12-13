// Small self-running illustrations for the landing page. They start when
// scrolled into view and stay still with reduced motion.

import { motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { similarityScore } from "@shared/similarity";
import { LossView, ScoreChip } from "@/components/LossView";
import { highlight, TOKEN_CLASS } from "@/lib/highlight";
import { cn } from "@/lib/utils";

/** Ticks `step` from 0 to `steps` while in view, then holds and restarts. */
function useTicker(steps: number, intervalMs: number, holdMs = 2600) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-60px" });
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!inView || reduce) return;
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      n = n >= steps ? 0 : n + 1;
      setStep(n);
      timer = setTimeout(tick, n >= steps ? holdMs : intervalMs);
    };
    timer = setTimeout(tick, intervalMs);
    return () => clearTimeout(timer);
  }, [inView, reduce, steps, intervalMs, holdMs]);
  return { ref, step: reduce ? steps : step };
}

// ── Career goal → skills ────────────────────────────────────────────────────

const SKILLS = ["HTML & accessibility", "Modern CSS layout", "JavaScript fundamentals", "React & state", "Testing", "Shipping a portfolio"];

export function SkillDemo() {
  const { ref, step } = useTicker(SKILLS.length, 420);
  return (
    <div ref={ref} className="space-y-3">
      <div className="flex items-center gap-2 rounded-md border border-white/10 bg-black/30 px-3 py-2 font-mono text-sm">
        <span className="text-muted-foreground">goal:</span> Frontend developer
        <span className="ml-auto text-[10px] text-accent">AI</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SKILLS.map((s, i) => (
          <motion.span
            key={s}
            initial={false}
            animate={{ opacity: i < step ? 1 : 0.15, y: i < step ? 0 : 4 }}
            transition={{ duration: 0.3 }}
            className="rounded-sm border border-primary/25 bg-primary/10 px-2 py-1 text-xs text-primary"
          >
            {s}
          </motion.span>
        ))}
      </div>
    </div>
  );
}

// ── Burnout-aware week ──────────────────────────────────────────────────────

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
const CALM = [60, 45, 60, 45, 60, 30, 0];
const TIRED = [25, 25, 0, 25, 25, 0, 0];

export function PlanDemo() {
  const { ref, step } = useTicker(1, 2800, 2800);
  const tired = step === 1;
  const plan = tired ? TIRED : CALM;
  return (
    <div ref={ref}>
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="font-mono text-muted-foreground">this week</span>
        <span className={cn("rounded-sm px-1.5 py-0.5 font-mono", tired ? "bg-warning/15 text-warning" : "bg-success/15 text-success")}>
          stress: {tired ? "high" : "low"}
        </span>
      </div>
      <div className="grid h-28 grid-cols-7 items-end gap-1.5">
        {plan.map((m, i) => (
          <div key={i} className="flex h-full flex-col justify-end gap-1">
            <motion.div
              initial={false}
              animate={{ height: `${(m / 60) * 100}%`, opacity: m ? 1 : 0.2 }}
              transition={{ type: "spring", stiffness: 140, damping: 18 }}
              className="min-h-1 rounded-[3px] bg-primary"
            />
            <span className="text-center font-mono text-[10px] text-muted-foreground">{DAYS[i]}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 font-mono text-[11px] text-muted-foreground">
        sessions up to {tired ? "25" : "60"} min · {plan.reduce((a, b) => a + b, 0)} min total
      </p>
    </div>
  );
}

// ── Check-in dial ───────────────────────────────────────────────────────────

export function CheckinDemo() {
  const { ref, step } = useTicker(3, 1300, 2200);
  const score = [18, 38, 64, 84][step];
  const level = score <= 25 ? "healthy" : score <= 50 ? "moderate" : score <= 75 ? "elevated" : "high";
  const color = score <= 25 ? "var(--success)" : score <= 50 ? "var(--info)" : score <= 75 ? "var(--warning)" : "var(--destructive)";
  const c = 2 * Math.PI * 40;
  return (
    <div ref={ref} className="flex items-center gap-5">
      <svg viewBox="0 0 100 100" className="size-24 -rotate-90">
        <circle cx="50" cy="50" r="40" fill="none" stroke="oklch(1 0 0 / 0.07)" strokeWidth="9" />
        <motion.circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: c * (1 - score / 100) }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      </svg>
      <div>
        <p className="font-mono text-3xl font-semibold tabular-nums">{score}</p>
        <p className="font-mono text-xs text-muted-foreground">burnout · {level}</p>
      </div>
    </div>
  );
}

// ── Streak grid ─────────────────────────────────────────────────────────────

// A fixed pattern (not random) so the server-rendered page and the browser agree.
const ACTIVITY = Array.from({ length: 84 }, (_, i) => ((i * 37) % 11 > 3 ? Math.min(4, ((i * 13) % 7) - 1) : 0));

export function StreakDemo() {
  return (
    <div className="grid grid-flow-col grid-rows-7 gap-1">
      {ACTIVITY.map((v, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: (i % 12) * 0.03 + Math.floor(i / 12) * 0.02 }}
          className={cn(
            "size-2.5 rounded-[2px] sm:size-3",
            v <= 0 ? "bg-white/[0.05]" : v === 1 ? "bg-primary/30" : v === 2 ? "bg-primary/55" : v === 3 ? "bg-primary/80" : "bg-accent",
          )}
        />
      ))}
    </div>
  );
}

// ── Translation "loss" ──────────────────────────────────────────────────────

const PAIRS = [
  {
    source: "I would like a coffee, please.",
    attempt: "Je voudrais une café, s'il vous plait.",
    reference: "Je voudrais un café, s'il vous plaît.",
  },
  {
    source: "We went to the market yesterday.",
    attempt: "Nous sommes allé au marché hier.",
    reference: "Nous sommes allés au marché hier.",
  },
];

export function TranslationDemo() {
  const total = PAIRS.reduce((n, p) => n + p.attempt.length, 0);
  const { ref, step } = useTicker(total + PAIRS.length * 30, 38, 1800);
  // Walk through each pair: type the attempt, then hold on the comparison.
  let rest = step;
  let index = 0;
  for (; index < PAIRS.length - 1; index++) {
    const span = PAIRS[index].attempt.length + 30;
    if (rest < span) break;
    rest -= span;
  }
  const pair = PAIRS[index];
  const typed = pair.attempt.slice(0, rest);
  const compared = rest >= pair.attempt.length;

  return (
    <div ref={ref} className="space-y-4">
      <div>
        <p className="eyebrow mb-1">English</p>
        <p className="text-lg">{pair.source}</p>
      </div>
      <div className="min-h-28 rounded-md border border-white/10 bg-black/30 p-4">
        {compared ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <LossView attempt={pair.attempt} reference={pair.reference} />
          </motion.div>
        ) : (
          <p className="text-lg">
            {typed}
            <span className="ml-px inline-block h-5 w-[2px] translate-y-1 animate-blink bg-accent" />
          </p>
        )}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">How close you were</span>
        <ScoreChip score={compared ? similarityScore(pair.attempt, pair.reference) : null} />
      </div>
    </div>
  );
}

// ── Typing code ─────────────────────────────────────────────────────────────

const CODE = `function greet(name) {
  return \`Bonjour, \${name}!\`;
}`;
const CODE_TYPES = highlight(CODE, "javascript");

export function TypingDemo() {
  const { ref, step } = useTicker(CODE.length, 70, 2400);
  const wpm = step > 0 ? Math.round(58 + ((step * 7) % 13)) : 0;
  return (
    <div ref={ref}>
      <div className="mb-3 flex justify-between font-mono text-xs text-muted-foreground">
        <span className="text-accent">{String(Math.floor((step * 70) / 1000)).padStart(2, "0")}s</span>
        <span>
          {wpm} wpm · {step ? "98" : "100"}%
        </span>
      </div>
      <pre className="overflow-hidden font-mono text-sm leading-7 whitespace-pre-wrap">
        {[...CODE].map((ch, i) => (
          <span key={i} className={cn(TOKEN_CLASS[CODE_TYPES[i]], i >= step && "opacity-35", i === step && "relative")}>
            {i === step && <span className="absolute top-0.5 -left-px h-5 w-[2px] bg-accent" />}
            {ch}
          </span>
        ))}
      </pre>
    </div>
  );
}

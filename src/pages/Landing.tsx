import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  HeartPulse,
  Keyboard,
  Languages,
  LayoutDashboard,
  ShieldCheck,
  Target,
} from "lucide-react";
import { motion, useScroll, useSpring, useTransform } from "motion/react";
import { lazy, Suspense, useRef, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { LANGUAGES } from "@shared/languages";
import { CheckinDemo, PlanDemo, SkillDemo, StreakDemo, TranslationDemo, TypingDemo } from "@/components/landing/Demos";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

const HeroScene = lazy(() => import("@/components/landing/HeroScene"));

const noSubscribe = () => () => {};
/** False while prerendering and hydrating, true afterwards: the WebGL scene is client-only. */
function useHydrated() {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

const SIGNUP = "/auth?mode=signup";

const MARQUEE = [
  "Career goal → skill map",
  "AI weekly plans",
  "Burnout score",
  "Daily mood check-ins",
  "Translation trainer",
  "Accent keyboard",
  "Typing trainer",
  "Code mode",
  "Streaks",
  "Google sign-in",
];

const STEPS = [
  {
    icon: Target,
    title: "Set a career goal",
    text: "Write where you want to be, like “frontend developer” or “pass DELF B2”, and how many hours a week you really have. AI breaks it into the skills that get you there.",
  },
  {
    icon: CalendarDays,
    title: "Get a plan for this week",
    text: "Daily study blocks spread across the days you have left, sized to your hours and tied to your skills. Can't make one? Reschedule it to tomorrow in a click.",
  },
  {
    icon: BookOpen,
    title: "Do the work, and practise",
    text: "Tick off tasks, log sessions, and drill in the translation and typing trainers. Every minute counts toward your hours, your streak and each skill's progress.",
  },
  {
    icon: HeartPulse,
    title: "Check in, and let it adapt",
    text: "A ten-second check-in on mood, energy and stress produces a burnout score. When it climbs, your next plan gets lighter, with shorter sessions and more rest days.",
  },
];

const FAQ = [
  {
    q: "What is Skill Issue?",
    a: "Skill Issue is an AI study planner. It turns a career goal into a set of skills, builds a weekly study plan around your available hours, tracks your sessions and streak, and adjusts the plan when daily check-ins show you're heading toward burnout. It also includes a translation trainer and a typing trainer for focused practice.",
  },
  {
    q: "How does the burnout score work?",
    a: "Each daily check-in rates your mood, energy and stress. Together they make a score from 0 to 100, averaged over the last week. As the score rises, new weekly plans cap session length (from 60 minutes down to 25) and schedule less total time, so you keep going instead of crashing.",
  },
  {
    q: "How does the translation trainer help me learn a language?",
    a: "You translate a text yourself first, sentence by sentence or as one paragraph. Then each of your sentences is shown directly above the reference translation, with wrong words struck through and missed words highlighted, plus a match score. You correct your version, keep phrase and vocabulary notes, and export the notes as Markdown or plain text.",
  },
  {
    q: "Which languages are supported?",
    a: `The translation trainer works with ${LANGUAGES.map((l) => l.name).join(", ")}. It was built with French in mind and has a floating accent keyboard for French, Spanish, German, Italian, Portuguese and more. You can paste your own reference or generate one with DeepL, Google Translate, ChatGPT, Claude or Gemini.`,
  },
  {
    q: "Can I practise typing code?",
    a: "Yes. The typing trainer handles prose, vocabulary lists (word, meaning and example sentences, such as a GRE list) and code in JavaScript, React (JSX), TypeScript, HTML and CSS, with syntax colours and indentation typed for you. You get words per minute, accuracy and the keys you miss most, and long texts remember where you stopped.",
  },
  {
    q: "Does practice count toward my streak?",
    a: "Yes. Finishing a translation logs it as a learning session, and typing practice adds up into a daily session. Both count toward your hours studied, your day streak and the dashboard.",
  },
  {
    q: "How do I sign in, and what happens to my data?",
    a: "Create an account with email and password, or continue with Google. Your goals, plans and practice live in the app's own database. Text you choose to send to AI, such as your career goal or sentences to translate, goes to the AI provider that handles that request.",
  },
];

const STRUCTURED_DATA = JSON.stringify([
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Skill Issue",
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    description:
      "AI study planner that turns a career goal into skills and burnout-aware weekly plans, with a translation trainer and a typing trainer for practice.",
    featureList: [
      "AI skill breakdown from a career goal",
      "Burnout-aware weekly study plans",
      "Daily mood, energy and stress check-ins",
      "Learning sessions and day streaks",
      "Translation trainer with sentence-by-sentence comparison and notes export",
      "Typing trainer for prose, vocabulary and code",
    ],
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  },
]).replace(/</g, "\\u003c");

const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
} as const;

function SectionHeading({ eyebrow, title, children }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <motion.div {...reveal} className="mb-12 max-w-2xl">
      <p className="eyebrow mb-3 text-accent!">{eyebrow}</p>
      <h2 className="text-3xl leading-tight sm:text-[2.6rem]">{title}</h2>
      {children && <p className="mt-4 text-lg text-muted-foreground">{children}</p>}
    </motion.div>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  text,
  className,
  children,
  delay = 0,
}: {
  icon: typeof Target;
  title: string;
  text: string;
  className?: string;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <motion.article
      {...reveal}
      transition={{ ...reveal.transition, delay }}
      className={cn("glass group flex flex-col rounded-lg p-6 transition-colors hover:border-primary/30", className)}
    >
      <div className="mb-6 min-h-32 flex-1">{children}</div>
      <h3 className="flex items-center gap-2 text-lg">
        <Icon className="size-4 text-primary" /> {title}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
    </motion.article>
  );
}

function Nav() {
  const { user } = useAuth();
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-background/70 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5" aria-label="Main">
        <Link to="/" aria-label="Skill Issue home">
          <Logo />
        </Link>
        <div className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground">Features</a>
          <a href="#how" className="hover:text-foreground">How it works</a>
          <a href="#practice" className="hover:text-foreground">Practice</a>
          <a href="#faq" className="hover:text-foreground">FAQ</a>
        </div>
        <div className="flex items-center gap-2">
          {user ? (
            <Button asChild size="sm">
              <Link to="/dashboard">
                Open dashboard <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link to="/auth">Sign in</Link>
              </Button>
              <Button asChild size="sm" variant="accent">
                <Link to={SIGNUP}>Get started</Link>
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const hydrated = useHydrated();

  return (
    <section ref={ref} className="relative flex min-h-[100svh] items-center overflow-hidden pt-16">
      {hydrated && (
        <Suspense fallback={null}>
          <HeroScene className="absolute inset-0 opacity-60 md:left-[38%] md:opacity-100" />
        </Suspense>
      )}
      <motion.div style={{ y, opacity }} className="relative mx-auto w-full max-w-6xl px-5 py-20">
        <div className="max-w-2xl">
          {/* CSS entrance (not motion) so the prerendered hero paints before JavaScript loads. */}
          <p
            className="animate-in fade-in slide-in-from-bottom-4 animation-duration-700 fill-mode-both eyebrow mb-6 inline-flex items-center gap-2 rounded-sm border border-white/10 bg-background/60 px-2.5 py-1.5 backdrop-blur"
          >
            <span className="size-1.5 animate-pulse rounded-full bg-accent" /> AI study planner · translation &amp; typing practice
          </p>
          <h1 className="animate-in fade-in slide-in-from-bottom-4 animation-duration-700 fill-mode-both delay-75 text-[2.6rem] leading-[1.05] sm:text-6xl lg:text-7xl"
          >
            Fix your <span className="highlight">skill issues</span>. Keep your energy.
          </h1>
          <p className="animate-in fade-in slide-in-from-bottom-4 animation-duration-700 fill-mode-both delay-150 mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl"
          >
            Skill Issue turns a career goal into skills, plans your week around the hours you actually have, and eases off
            when your check-ins say you're running low. Then it gives you two places to practise: a translation trainer and a
            typing trainer.
          </p>
          <div className="animate-in fade-in slide-in-from-bottom-4 animation-duration-700 fill-mode-both delay-200 mt-9 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="accent">
              <Link to={SIGNUP}>
                Get started <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="bg-background/50 backdrop-blur">
              <a href="#how">See how it works</a>
            </Button>
          </div>
          <p className="mt-6 font-mono text-xs text-muted-foreground">Email or Google sign-in · runs in your browser · built with French in mind</p>
        </div>
      </motion.div>
      <a href="#features" aria-label="Scroll to features" className="absolute bottom-6 left-1/2 -translate-x-1/2 text-muted-foreground hover:text-foreground">
        <ChevronDown className="size-5 animate-bounce" />
      </a>
    </section>
  );
}

function Marquee() {
  const items = [...MARQUEE, ...MARQUEE];
  return (
    <div className="relative overflow-hidden border-y border-white/[0.06] bg-black/20 py-4 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
      <div className="flex w-max animate-marquee gap-10 font-mono text-sm text-muted-foreground">
        {items.map((m, i) => (
          <span key={i} className="flex items-center gap-10 whitespace-nowrap">
            {m}
            <span className="size-1 rounded-full bg-accent" />
          </span>
        ))}
      </div>
    </div>
  );
}

function HowItWorks() {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 55%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-28">
      <SectionHeading eyebrow="How it works" title={<>From “I want to be…” to <span className="highlight">actually getting there</span></>}>
        Four steps, one loop. The plan keeps up with your progress and with how you're feeling.
      </SectionHeading>
      <ol ref={ref} className="relative space-y-14 pl-14 sm:pl-20">
        <div aria-hidden className="absolute top-2 bottom-2 left-[1.15rem] w-px bg-white/10 sm:left-[1.65rem]">
          <motion.div style={{ scaleY: progress }} className="h-full w-full origin-top bg-accent" />
        </div>
        {STEPS.map((s, i) => (
          <motion.li key={s.title} {...reveal} className="relative">
            <span className="absolute top-0 -left-14 grid size-10 place-items-center rounded-md border border-white/10 bg-background font-mono text-sm text-accent sm:-left-20 sm:size-14 sm:text-base">
              0{i + 1}
            </span>
            <h3 className="flex items-center gap-2 text-xl sm:text-2xl">
              <s.icon className="size-5 text-primary" /> {s.title}
            </h3>
            <p className="mt-2 max-w-2xl leading-relaxed text-muted-foreground">{s.text}</p>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}

function Practice() {
  return (
    <section id="practice" className="scroll-mt-20 border-y border-white/[0.06] bg-black/20 py-28">
      <div className="mx-auto max-w-6xl px-5">
        <SectionHeading eyebrow="Practice rooms" title={<>Two trainers that make the gap <span className="highlight">visible</span></>}>
          Practice you can measure: see exactly how far off you were, close the gap, and watch the numbers move on your
          dashboard.
        </SectionHeading>
        <div className="grid gap-6 lg:grid-cols-2">
          <motion.article {...reveal} className="glass rounded-lg p-6 sm:p-8">
            <h3 className="mb-1 flex items-center gap-2 text-xl">
              <Languages className="size-5 text-primary" /> Translation trainer
            </h3>
            <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
              Paste a text, translate it yourself, then compare each sentence with the reference. It works like a loss
              function: you see the distance and correct it. Keep phrase and vocabulary notes on every sentence and export
              them as one Markdown or text file.
            </p>
            <TranslationDemo />
          </motion.article>
          <motion.article {...reveal} transition={{ ...reveal.transition, delay: 0.1 }} className="glass rounded-lg p-6 sm:p-8">
            <h3 className="mb-1 flex items-center gap-2 text-xl">
              <Keyboard className="size-5 text-primary" /> Typing trainer
            </h3>
            <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
              Shadow what you want to master: vocabulary with meanings and example sentences, French word lists, or React
              and CSS. A smooth caret, instant error marking, optional timers, and the keys you miss most.
            </p>
            <div className="rounded-md border border-white/10 bg-black/30 p-5">
              <TypingDemo />
            </div>
            <ul className="mt-5 grid grid-cols-2 gap-2 font-mono text-xs text-muted-foreground">
              <li>· vocab, prose &amp; code</li>
              <li>· 15 / 30 / 60 / 120 s timers</li>
              <li>· resumes where you stopped</li>
              <li>· accent keys for French</li>
            </ul>
          </motion.article>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-28">
      <SectionHeading eyebrow="FAQ" title="Questions, answered" />
      <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
        {FAQ.map((f) => (
          <details key={f.q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
              <h3 className="text-lg">{f.q}</h3>
              <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-3 leading-relaxed text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <div className="min-h-dvh">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }} />
      <Nav />
      <main>
        <Hero />
        <Marquee />

        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-28">
          <SectionHeading eyebrow="Features" title={<>Everything between a goal and a <span className="highlight">habit</span></>}>
            Planning, pacing and practice in one place, so studying stops being a guessing game.
          </SectionHeading>
          <div className="grid gap-5 md:grid-cols-6">
            <FeatureCard
              icon={Target}
              title="AI skill maps"
              text="Describe the role you want. AI turns it into a prioritised set of skills to work on, without duplicating ones you already have."
              className="md:col-span-3"
            >
              <SkillDemo />
            </FeatureCard>
            <FeatureCard
              icon={CalendarDays}
              title="Burnout-aware weekly plans"
              text="Study blocks scheduled into the days you have left. When stress runs high, sessions get shorter and weeks lighter."
              className="md:col-span-3"
              delay={0.08}
            >
              <PlanDemo />
            </FeatureCard>
            <FeatureCard
              icon={HeartPulse}
              title="Daily check-ins"
              text="Mood, energy and stress in ten seconds, turned into a burnout score with a trend."
              className="md:col-span-2"
            >
              <CheckinDemo />
            </FeatureCard>
            <FeatureCard
              icon={BookOpen}
              title="Sessions & streaks"
              text="Log what you study, or let tasks and practice log it for you. Every day counts toward the streak."
              className="md:col-span-2"
              delay={0.08}
            >
              <StreakDemo />
            </FeatureCard>
            <FeatureCard
              icon={LayoutDashboard}
              title="One honest dashboard"
              text="Hours, streak, today's tasks, burnout, translation scores and typing speed, from real data."
              className="md:col-span-2"
              delay={0.16}
            >
              <div className="grid grid-cols-2 gap-2 font-mono">
                {[
                  ["12.5", "hours"],
                  ["7", "day streak"],
                  ["86%", "match"],
                  ["64", "wpm"],
                ].map(([v, l]) => (
                  <div key={l} className="rounded-md border border-white/[0.07] p-3">
                    <p className="text-xl font-semibold">{v}</p>
                    <p className="text-[10px] tracking-wider text-muted-foreground uppercase">{l}</p>
                  </div>
                ))}
              </div>
            </FeatureCard>
          </div>
        </section>

        <HowItWorks />
        <Practice />

        <section className="mx-auto max-w-6xl px-5 pt-28">
          <motion.div {...reveal} className="glass flex flex-col items-start gap-6 rounded-lg p-8 sm:flex-row sm:items-center sm:justify-between sm:p-10">
            <div className="flex items-start gap-4">
              <ShieldCheck className="mt-1 size-6 shrink-0 text-accent" />
              <div>
                <h2 className="text-2xl">Your account, your data</h2>
                <p className="mt-2 max-w-xl text-muted-foreground">
                  Sign in with email or Google. Sessions are secure, HttpOnly cookies, and Google is only linked to an
                  account when you choose to link it.
                </p>
              </div>
            </div>
          </motion.div>
        </section>

        <Faq />

        <section className="mx-auto max-w-6xl px-5 pb-28">
          <motion.div {...reveal} className="relative overflow-hidden rounded-lg border border-white/10 bg-primary px-8 py-16 text-center text-primary-foreground sm:py-20">
            <div aria-hidden className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_center,oklch(0.17_0.01_286)_1px,transparent_1.3px)] [background-size:22px_22px]" />
            <h2 className="relative text-3xl sm:text-5xl">Your plan is one sentence away.</h2>
            <p className="relative mx-auto mt-4 max-w-lg text-primary-foreground/75">
              Tell Skill Issue where you want to be. You'll have skills, a week of study blocks and two practice rooms in
              under a minute.
            </p>
            <Button asChild size="lg" className="relative mt-8 bg-primary-foreground text-primary hover:bg-primary-foreground/90">
              <Link to={SIGNUP}>
                Get started <ArrowRight />
              </Link>
            </Button>
          </motion.div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <Logo />
          <nav className="flex gap-6" aria-label="Footer">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#practice" className="hover:text-foreground">Practice</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
            <Link to="/auth" className="hover:text-foreground">Sign in</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

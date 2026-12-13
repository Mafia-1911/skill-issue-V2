import { ArrowLeft, ArrowRight, Check, Download, Languages, Pencil, RotateCcw, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { languageName } from "@shared/languages";
import { alignSentences, splitSentences } from "@shared/sentences";
import { similarityScore } from "@shared/similarity";
import type { TranslationSegment, TranslationSession } from "@shared/types";
import { AccentTextarea } from "@/components/AccentKeyboard";
import { LossView, ScoreChip } from "@/components/LossView";
import { EmptyState } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { type SegmentPatch, useSaveSegment, useTranslation, useUpdateTranslation } from "@/hooks/api";
import { canSpeak, downloadText, formatDuration, notesExport, slugify, speak, useActiveTime } from "@/lib/practice";
import { cn } from "@/lib/utils";

type TakeActive = () => number;

function firstOpen(segments: TranslationSegment[], key: "attempted" | "reviewed"): number {
  const i = segments.findIndex((s) => !s[key]);
  return i === -1 ? Math.max(0, segments.length - 1) : i;
}

function exportNotes(session: TranslationSession, format: "md" | "txt") {
  downloadText(`${slugify(session.title)}-notes.${format}`, notesExport(session, format), format === "md" ? "text/markdown" : "text/plain");
}

function ExportButtons({ session }: { session: TranslationSession }) {
  const disabled = session.notesCount === 0;
  const title = disabled ? "Add a note to a sentence first" : undefined;
  return (
    <>
      <Button variant="outline" size="sm" disabled={disabled} title={title} onClick={() => exportNotes(session, "md")}>
        <Download /> Notes .md
      </Button>
      <Button variant="outline" size="sm" disabled={disabled} title={title} onClick={() => exportNotes(session, "txt")}>
        <Download /> .txt
      </Button>
    </>
  );
}

const STEPS = ["Translate", "Review", "Done"] as const;

function StepHeader({ session, actions }: { session: TranslationSession; actions?: React.ReactNode }) {
  const current = session.status === "translating" ? 0 : session.status === "reviewing" ? 1 : 2;
  return (
    <header className="mb-6">
      <Link to="/translate" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All translations
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow mb-2">
            {languageName(session.sourceLang)} → {languageName(session.targetLang)}
          </p>
          <h1 className="truncate text-2xl sm:text-3xl">{session.title}</h1>
          <ol className="mt-3 flex items-center gap-2 font-mono text-xs">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-2">
                <span
                  className={cn(
                    "rounded-sm px-1.5 py-0.5",
                    i === current ? "bg-primary text-primary-foreground" : i < current ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {i < current ? "✓ " : `${i + 1} `}
                  {s}
                </span>
                {i < STEPS.length - 1 && <span className="h-px w-4 bg-white/15" />}
              </li>
            ))}
          </ol>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

// ── Step 1: translate ───────────────────────────────────────────────────────

function SentenceCard({
  seg,
  total,
  lang,
  busy,
  onSubmit,
  onBack,
}: {
  seg: TranslationSegment;
  total: number;
  lang: string;
  busy: boolean;
  onSubmit: (attempt: string) => void;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState(seg.attempt);
  const last = seg.position === total - 1;
  return (
    <Card className="ring-1 ring-primary/20">
      <CardContent>
        <p className="eyebrow mb-3">
          Sentence {seg.position + 1} of {total}
        </p>
        <p className="mb-5 text-lg leading-relaxed font-medium sm:text-xl">{seg.source}</p>
        <AccentTextarea
          autoFocus
          lang={lang}
          value={draft}
          onValueChange={setDraft}
          placeholder="Your translation…"
          aria-label="Your translation"
          className="min-h-24 text-base"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit(draft.trim());
            }
          }}
        />
        <div className="mt-4 flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={onBack} disabled={seg.position === 0}>
            <ArrowLeft /> Back
          </Button>
          <span className="hidden text-xs text-muted-foreground sm:block">Enter to continue · Shift+Enter for a new line</span>
          <Button onClick={() => onSubmit(draft.trim())} disabled={busy}>
            {last ? (
              <>
                <Check /> Finish
              </>
            ) : (
              <>
                {draft.trim() ? "Continue" : "Skip"} <ArrowRight />
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function SentenceMode({ session, takeActive }: { session: TranslationSession; takeActive: TakeActive }) {
  const [index, setIndex] = useState(() => firstOpen(session.segments, "attempted"));
  const [showAll, setShowAll] = useState(false);
  const save = useSaveSegment(session.id);
  const update = useUpdateTranslation(session.id);
  const total = session.segments.length;
  const done = session.segments.slice(0, index);
  const visible = showAll ? done : done.slice(-4);

  const submit = (attempt: string) => {
    const position = index;
    if (position < total - 1) {
      save.mutate({ position, attempt, activeSeconds: takeActive() });
      setIndex(position + 1);
      return;
    }
    save.mutate(
      { position, attempt, activeSeconds: takeActive() },
      { onSuccess: () => update.mutate({ status: "reviewing", activeSeconds: takeActive() }) },
    );
  };

  return (
    <div className="mx-auto max-w-3xl">
      {done.length > visible.length && (
        <button className="mb-3 cursor-pointer text-xs text-primary hover:underline" onClick={() => setShowAll(true)}>
          Show {done.length - visible.length} earlier sentences
        </button>
      )}
      {visible.length > 0 && (
        <ol className="mb-5 space-y-1">
          {visible.map((s) => (
            <li key={s.position}>
              <button
                onClick={() => setIndex(s.position)}
                className="w-full cursor-pointer rounded-md border border-transparent p-3 text-left transition-colors hover:border-white/10 hover:bg-white/[0.03]"
                title="Edit this sentence"
              >
                <p className="text-sm text-muted-foreground">
                  <span className="mr-2 font-mono text-xs">{s.position + 1}</span>
                  {s.source}
                </p>
                <p className="mt-1 pl-6">{s.attempt || <span className="text-muted-foreground italic">skipped</span>}</p>
              </button>
            </li>
          ))}
        </ol>
      )}
      <SentenceCard
        key={index}
        seg={session.segments[index]}
        total={total}
        lang={session.targetLang}
        busy={update.isPending}
        onSubmit={submit}
        onBack={() => setIndex((i) => Math.max(0, i - 1))}
      />
      {index < total - 1 && (
        <p className="mt-3 text-center text-xs text-muted-foreground">{total - index - 1} more to go</p>
      )}
    </div>
  );
}

function ParagraphMode({ session, takeActive }: { session: TranslationSession; takeActive: TakeActive }) {
  const [text, setText] = useState(() => session.segments.map((s) => s.attempt).filter(Boolean).join(" "));
  const update = useUpdateTranslation(session.id);
  const parts = useMemo(() => splitSentences(text), [text]);
  const total = session.segments.length;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardContent>
          <p className="eyebrow mb-3">Original</p>
          <p className="leading-relaxed">
            {session.segments.map((s) => (
              <span key={s.position}>{s.source} </span>
            ))}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <div className="mb-2 flex items-center justify-between">
            <Label htmlFor="paragraph">Your translation</Label>
            <span className={cn("font-mono text-xs", parts.length === total ? "text-success" : "text-muted-foreground")}>
              {parts.length}/{total} sentences
            </span>
          </div>
          <AccentTextarea
            id="paragraph"
            autoFocus
            lang={session.targetLang}
            value={text}
            onValueChange={setText}
            placeholder="Write the whole translation here."
            className="min-h-72 text-base"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            It's split at full stops to line up with the original. Mismatched pairs can be fixed in review.
          </p>
          <div className="mt-4 flex justify-end">
            <Button
              disabled={!text.trim() || update.isPending}
              onClick={() =>
                update.mutate({ attempts: alignSentences(total, parts), status: "reviewing", activeSeconds: takeActive() })
              }
            >
              <Check /> Finish
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function TranslateStep({ session, takeActive }: { session: TranslationSession; takeActive: TakeActive }) {
  const [mode, setMode] = useState<"sentence" | "paragraph">("sentence");
  const attempted = session.segments.filter((s) => s.attempted).length;
  return (
    <div>
      <StepHeader
        session={session}
        actions={
          <div className="flex rounded-md border border-white/10 p-0.5" role="group" aria-label="Input mode">
            {(["sentence", "paragraph"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={cn(
                  "cursor-pointer rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors",
                  mode === m ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m === "sentence" ? "Sentence by sentence" : "Whole paragraph"}
              </button>
            ))}
          </div>
        }
      />
      <Progress value={(attempted / session.segments.length) * 100} className="mb-6 h-1" />
      {mode === "sentence" ? (
        <SentenceMode session={session} takeActive={takeActive} />
      ) : (
        <ParagraphMode session={session} takeActive={takeActive} />
      )}
    </div>
  );
}

// ── Step 2: review ──────────────────────────────────────────────────────────

function Column({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4 sm:p-5">
        <div className="mb-2 flex min-h-8 items-center justify-between gap-2">
          <p className="eyebrow flex items-center gap-1.5">
            <Pencil className="size-3" /> {title}
          </p>
          {action}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function ReviewCard({
  seg,
  session,
  busy,
  onMove,
}: {
  seg: TranslationSegment;
  session: TranslationSession;
  busy: boolean;
  onMove: (patch: SegmentPatch, direction: -1 | 1) => void;
}) {
  const [source, setSource] = useState(seg.source);
  const [final, setFinal] = useState(seg.final || seg.attempt);
  const [reference, setReference] = useState(seg.reference);
  const [notes, setNotes] = useState(seg.notes);
  const total = session.segments.length;
  const last = seg.position === total - 1;
  const score = similarityScore(seg.attempt, reference);
  const patch = (): SegmentPatch => ({ source: source.trim() || seg.source, final: final.trim(), reference: reference.trim(), notes });

  return (
    <div className="space-y-4">
      <Card>
        <CardContent>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="eyebrow">
              Sentence {seg.position + 1} of {total}
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">match</span>
              <ScoreChip score={score} />
            </div>
          </div>
          <LossView attempt={seg.attempt} reference={reference} />
          {score !== null && (
            <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
              <div className="h-full bg-primary transition-[width] duration-500" style={{ width: `${score}%` }} />
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Column title={`Original · ${languageName(session.sourceLang)}`}>
          <Textarea lang={session.sourceLang} value={source} onChange={(e) => setSource(e.target.value)} className="min-h-28 field-sizing-content" />
        </Column>
        <Column
          title="Your translation"
          action={
            <Button size="sm" variant="ghost" disabled={!reference.trim() || final === reference} onClick={() => setFinal(reference)}>
              Use reference
            </Button>
          }
        >
          <AccentTextarea lang={session.targetLang} value={final} onValueChange={setFinal} className="min-h-28" aria-label="Your corrected translation" />
          <p className="mt-2 text-[11px] text-muted-foreground">Your first attempt is kept for the score.</p>
        </Column>
        <Column
          title="Reference"
          action={
            canSpeak() && (
              <Button size="icon-sm" variant="ghost" aria-label="Listen" onClick={() => speak(reference, session.targetLang)} disabled={!reference.trim()}>
                <Volume2 />
              </Button>
            )
          }
        >
          <AccentTextarea lang={session.targetLang} value={reference} onValueChange={setReference} className="min-h-28" aria-label="Reference translation" />
        </Column>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-5">
          <Label htmlFor="notes" className="mb-2 block">
            Phrases & vocabulary notes
          </Label>
          <AccentTextarea
            id="notes"
            lang={session.targetLang}
            value={notes}
            onValueChange={setNotes}
            placeholder="e.g. avoir besoin de = to need · « chat » is masculine"
            className="min-h-20"
          />
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => onMove(patch(), -1)} disabled={seg.position === 0}>
          <ArrowLeft /> Previous
        </Button>
        <Button onClick={() => onMove(patch(), 1)} disabled={busy}>
          {last ? (
            <>
              <Check /> Save translation
            </>
          ) : (
            <>
              Continue <ArrowRight />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

function ReviewStep({ session, takeActive }: { session: TranslationSession; takeActive: TakeActive }) {
  const [index, setIndex] = useState(() => firstOpen(session.segments, "reviewed"));
  const save = useSaveSegment(session.id);
  const update = useUpdateTranslation(session.id);
  const total = session.segments.length;
  const reviewed = session.segments.filter((s) => s.reviewed).length;

  const move = (patch: SegmentPatch, direction: -1 | 1) => {
    const position = index;
    const finishing = direction === 1 && position === total - 1;
    save.mutate(
      { position, ...patch, reviewed: direction === 1 ? true : undefined, activeSeconds: takeActive() },
      finishing
        ? {
            onSuccess: () =>
              update.mutate(
                { status: "completed", activeSeconds: takeActive() },
                { onSuccess: () => toast.success("Translation saved", { description: "Logged as a learning session." }) },
              ),
          }
        : undefined,
    );
    if (!finishing) setIndex(Math.min(total - 1, Math.max(0, position + direction)));
  };

  return (
    <div>
      <StepHeader session={session} actions={<ExportButtons session={session} />} />
      <Progress value={(reviewed / total) * 100} className="mb-6 h-1" />
      <ReviewCard key={index} seg={session.segments[index]} session={session} busy={save.isPending || update.isPending} onMove={move} />
    </div>
  );
}

// ── Step 3: summary ─────────────────────────────────────────────────────────

function Summary({ session }: { session: TranslationSession }) {
  const update = useUpdateTranslation(session.id);
  const tiles = [
    ["Match", session.score === null ? "—" : `${session.score}%`],
    ["Sentences", session.attemptedCount],
    ["Notes", session.notesCount],
    ["Time", formatDuration(session.activeSeconds)],
  ] as const;

  return (
    <div>
      <StepHeader
        session={session}
        actions={
          <>
            <ExportButtons session={session} />
            <Button variant="outline" size="sm" onClick={() => update.mutate({ status: "reviewing" })} disabled={update.isPending}>
              <RotateCcw /> Review again
            </Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="font-mono text-2xl font-semibold tabular-nums">{value}</p>
            <p className="eyebrow mt-1">{label}</p>
          </Card>
        ))}
      </div>
      <Card>
        <ol className="divide-y divide-white/[0.06]">
          {session.segments.map((s) => (
            <li key={s.position} className="p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  <span className="mr-2 font-mono text-xs">{s.position + 1}</span>
                  {s.source}
                </p>
                <ScoreChip score={s.score} />
              </div>
              <LossView attempt={s.attempt} reference={s.reference} />
              {s.final && s.final !== s.attempt && (
                <div className="mt-2.5 grid grid-cols-[5.5rem_1fr] items-baseline gap-3">
                  <span className="eyebrow">Corrected</span>
                  <p className="leading-relaxed text-primary">{s.final}</p>
                </div>
              )}
              {s.notes.trim() && (
                <p className="mt-3 rounded-md bg-accent/[0.06] p-3 text-sm whitespace-pre-wrap ring-1 ring-accent/15">{s.notes}</p>
              )}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

function SessionView({ session }: { session: TranslationSession }) {
  const takeActive = useActiveTime();
  if (session.status === "translating") return <TranslateStep session={session} takeActive={takeActive} />;
  if (session.status === "reviewing") return <ReviewStep key="review" session={session} takeActive={takeActive} />;
  return <Summary session={session} />;
}

export default function TranslateSession() {
  const { id = "" } = useParams();
  const { data, isPending, error } = useTranslation(id);

  if (isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-2/3" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <EmptyState icon={Languages} title="Translation not found">
        <Link to="/translate" className="text-primary hover:underline">
          Back to your translations
        </Link>
      </EmptyState>
    );
  }
  return <SessionView session={data} />;
}

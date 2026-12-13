import { ArrowLeft, ArrowRight, Keyboard, MousePointerClick, RotateCcw, SkipBack } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { languageByCode } from "@shared/languages";
import { buildTypingTarget, chunkEnd, nextStart, type TypingTarget } from "@shared/typing-target";
import type { TypingText } from "@shared/types";
import { AccentKeys } from "@/components/AccentKeyboard";
import { EmptyState } from "@/components/PageHeader";
import { Sparkline } from "@/components/Sparkline";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useSaveTypingRun, useTypingText, useUpdateTypingText } from "@/hooks/api";
import { highlight, TOKEN_CLASS, type TokenType } from "@/lib/highlight";
import {
  backspace,
  createTyping,
  endRun,
  keyLabel,
  resumeOffset,
  typeChar,
  type TypingState,
  type TypingStats,
  typingStats,
} from "@/lib/typing";
import { cn } from "@/lib/utils";

const TIMERS = [null, 15, 30, 60, 120] as const;
type TimeLimit = (typeof TIMERS)[number];
const TIMER_KEY = "si.typing.timer";

function readTimer(): TimeLimit {
  const v = Number(localStorage.getItem(TIMER_KEY));
  return (TIMERS as readonly (number | null)[]).includes(v) && v > 0 ? (v as TimeLimit) : null;
}

interface RunResult {
  stats: TypingStats;
  keyErrors: Record<string, number>;
  series: number[];
  nextOffset: number;
  complete: boolean;
}

// ── Text rendering ──────────────────────────────────────────────────────────

interface Word {
  start: number;
  text: string;
  classes: string[] | null;
}

const Word = memo(function Word({ word, typed }: { word: Word; typed: string }) {
  return (
    <span>
      {[...word.text].map((ch, k) => {
        const t = typed[k];
        const newline = ch === "\n";
        const tone =
          t === undefined
            ? cn(word.classes ? word.classes[k] : "text-muted-foreground", "opacity-45")
            : t === ch
              ? (word.classes?.[k] ?? "text-foreground")
              : "rounded-[2px] bg-destructive/20 text-destructive";
        return (
          <span key={k}>
            <span data-i={word.start + k} className={cn(tone, newline && "px-0.5 text-[0.75em]")}>
              {newline ? "↵" : t !== undefined && t !== ch && ch === " " ? "·" : ch}
            </span>
            {newline && "\n"}
          </span>
        );
      })}
    </span>
  );
});

function splitWords(chunk: string, types: TokenType[] | null): Word[] {
  const words: Word[] = [];
  for (const m of chunk.matchAll(/\n|[^\S\n]+|\S+[^\S\n]*/g)) {
    words.push({
      start: m.index,
      text: m[0],
      classes: types ? types.slice(m.index, m.index + m[0].length).map((t) => TOKEN_CLASS[t]) : null,
    });
  }
  return words;
}

// ── The typing area ─────────────────────────────────────────────────────────

function TypingArea({
  chunk,
  text,
  built,
  offset,
  timeLimit,
  onFinish,
  onRestart,
}: {
  chunk: string;
  text: TypingText;
  built: TypingTarget;
  offset: number;
  timeLimit: TimeLimit;
  onFinish: (state: TypingState, series: number[]) => void;
  onRestart: () => void;
}) {
  const isCode = text.kind === "code";
  const [state, setState] = useState(() => createTyping(chunk, { autoIndent: isCode }));
  const [now, setNow] = useState(() => Date.now());
  const [focused, setFocused] = useState(false);
  const stateRef = useRef(state);
  const finished = useRef(false);
  const series = useRef<number[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLDivElement>(null);

  const words = useMemo(() => splitWords(chunk, isCode ? highlight(chunk, text.language) : null), [chunk, isCode, text.language]);
  const accents = text.kind === "code" ? [] : (languageByCode(text.language)?.accents ?? []);

  const apply = (fn: (s: TypingState) => TypingState) => {
    const next = fn(stateRef.current);
    if (next === stateRef.current) return;
    stateRef.current = next;
    setState(next);
    if (next.endedAt !== null && !finished.current) {
      finished.current = true;
      onFinish(next, series.current);
    }
  };
  const type = (chars: string) => {
    for (const ch of chars.normalize("NFC")) apply((s) => typeChar(s, ch === "\r" ? "\n" : ch, Date.now()));
  };

  // Clock: drives the timer display, samples WPM each second and ends timed runs.
  const started = state.startedAt !== null;
  const ended = state.endedAt !== null;
  useEffect(() => {
    if (!started || ended) return;
    const t = setInterval(() => {
      const s = stateRef.current;
      const n = Date.now();
      setNow(n);
      if (s.startedAt === null) return;
      const elapsed = (n - s.startedAt) / 1000;
      while (series.current.length < Math.floor(elapsed)) series.current.push(typingStats(s, n).wpm);
      if (timeLimit && elapsed >= timeLimit) apply((cur) => endRun(cur, (cur.startedAt ?? n) + timeLimit * 1000));
    }, 200);
    return () => clearInterval(t);
    // apply only touches refs and stable setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, ended, timeLimit]);

  useEffect(() => {
    inputRef.current?.focus();
    // Typing anywhere on the page refocuses the trainer.
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement === inputRef.current || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.length === 1) inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Glide the caret to the next character and keep its line in view.
  useLayoutEffect(() => {
    const box = boxRef.current;
    const caret = caretRef.current;
    if (!box || !caret || chunk.length === 0) return;
    const i = state.input.length;
    const el = box.querySelector<HTMLElement>(`[data-i="${Math.min(i, chunk.length - 1)}"]`);
    if (!el) return;
    const x = el.offsetLeft + (i >= chunk.length ? el.offsetWidth : 0);
    caret.style.transform = `translate(${x}px, ${el.offsetTop}px)`;
    caret.style.height = `${el.offsetHeight}px`;
    const target = Math.max(0, el.offsetTop - el.offsetHeight * (isCode ? 4 : 1));
    if (Math.abs(box.scrollTop - target) > 2) box.scrollTo({ top: target, behavior: "smooth" });
  }, [state.input.length, chunk, isCode]);

  const stats = typingStats(state, now);
  const elapsed = state.startedAt === null ? 0 : (Math.min(now, state.endedAt ?? now) - state.startedAt) / 1000;
  const clock = timeLimit ? Math.max(0, Math.ceil(timeLimit - elapsed)) : Math.floor(elapsed);

  // Vocab: show the entry the caret is in as a card.
  const abs = offset + state.input.length;
  const entryIndex = built.entryStarts.findLastIndex((s) => s <= abs);
  const entry = text.kind === "vocab" && entryIndex >= 0 ? built.entries[entryIndex] : null;

  return (
    <div>
      {entry && (
        <div className="mb-6 text-center">
          <p className="font-mono text-3xl font-semibold tracking-tight text-primary sm:text-4xl">{entry.word}</p>
          {entry.meaning && <p className="mt-2 text-muted-foreground">{entry.meaning}</p>}
        </div>
      )}

      <div className="mb-3 flex items-center justify-between font-mono text-sm">
        <span className={cn("text-2xl font-semibold tabular-nums", started ? "text-accent" : "text-muted-foreground")}>
          {timeLimit ? clock : `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, "0")}`}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {stats.wpm} wpm · {stats.accuracy}%
        </span>
      </div>

      <div className="relative" onClick={() => inputRef.current?.focus()}>
        <div
          ref={boxRef}
          className={cn(
            "relative overflow-hidden font-mono break-words whitespace-pre-wrap select-none",
            isCode ? "max-h-[23em] text-[0.95rem] leading-[1.9]" : "h-[6.9em] text-xl leading-[2.3] sm:text-2xl",
            !focused && "blur-[3px]",
          )}
        >
          <div
            ref={caretRef}
            aria-hidden
            className={cn(
              "pointer-events-none absolute top-0 left-0 w-[2px] rounded-full bg-accent transition-transform duration-100 ease-out",
              !started && "animate-blink",
            )}
          />
          {words.map((w) => (
            <Word key={w.start} word={w} typed={state.input.slice(w.start, w.start + w.text.length)} />
          ))}
        </div>
        {!focused && !ended && (
          <button
            className="absolute inset-0 flex cursor-pointer items-center justify-center gap-2 text-sm text-muted-foreground"
            onClick={() => inputRef.current?.focus()}
          >
            <MousePointerClick className="size-4" /> Click here or start typing to focus
          </button>
        )}
        <textarea
          ref={inputRef}
          aria-label="Type the text shown"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          className="absolute top-0 left-0 size-px resize-none opacity-0"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              onRestart();
            } else if (e.key === "Backspace") {
              e.preventDefault();
              apply((s) => backspace(s, e.ctrlKey || e.altKey || e.metaKey));
            } else if (e.key === "Enter") {
              e.preventDefault();
              type("\n");
            } else if (e.key === "Tab") {
              e.preventDefault();
            }
          }}
          onInput={(e) => {
            if ((e.nativeEvent as InputEvent).isComposing) return;
            const v = e.currentTarget.value;
            e.currentTarget.value = "";
            type(v);
          }}
          onCompositionEnd={(e) => {
            const v = e.currentTarget.value;
            e.currentTarget.value = "";
            type(v);
          }}
        />
      </div>

      {accents.length > 0 && (
        <AccentKeys keys={accents} onKey={(ch) => type(ch)} className="mx-auto mt-6 w-fit bg-transparent shadow-none" />
      )}
      <p className="mt-6 text-center text-xs text-muted-foreground">
        <kbd className="rounded-sm border border-white/15 px-1 font-mono">esc</kbd> restart ·{" "}
        <kbd className="rounded-sm border border-white/15 px-1 font-mono">ctrl</kbd>+
        <kbd className="rounded-sm border border-white/15 px-1 font-mono">⌫</kbd> delete word
        {isCode && " · indentation is typed for you"}
      </p>
    </div>
  );
}

// ── Results ─────────────────────────────────────────────────────────────────

function Results({
  result,
  atEnd,
  onNext,
  onRetry,
}: {
  result: RunResult;
  atEnd: boolean;
  onNext: () => void;
  onRetry: () => void;
}) {
  const { stats } = result;
  const missed = Object.entries(result.keyErrors)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (atEnd) onRetry();
        else onNext();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [atEnd, onNext, onRetry]);

  return (
    <div className="grid gap-5 lg:grid-cols-[auto_1fr]">
      <div className="flex gap-8 lg:flex-col lg:gap-4">
        <div>
          <p className="eyebrow">wpm</p>
          <p className="font-mono text-6xl font-semibold tracking-tighter text-primary tabular-nums">{Math.round(stats.wpm)}</p>
        </div>
        <div>
          <p className="eyebrow">accuracy</p>
          <p className="font-mono text-6xl font-semibold tracking-tighter text-accent tabular-nums">{Math.round(stats.accuracy)}%</p>
        </div>
      </div>
      <div className="min-w-0 space-y-5">
        <Sparkline values={result.series} label="Words per minute over the run" className="h-16" />
        <dl className="grid grid-cols-2 gap-3 font-mono text-sm sm:grid-cols-4">
          {[
            ["raw", Math.round(stats.rawWpm)],
            ["characters", `${stats.correctChars}/${stats.incorrectChars}`],
            ["time", `${Math.round(stats.durationSeconds)}s`],
            ["mistakes", Object.values(result.keyErrors).reduce((a, b) => a + b, 0)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-md border border-white/[0.07] p-3">
              <dt className="eyebrow">{k}</dt>
              <dd className="mt-1 text-lg tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <div>
          <p className="eyebrow mb-2">Keys you missed</p>
          <div className="flex flex-wrap gap-1.5">
            {missed.length ? (
              missed.map(([k, n]) => (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-sm border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-sm">
                  {keyLabel(k)} <span className="text-xs text-destructive">{n}</span>
                </span>
              ))
            ) : (
              <span className="text-sm text-success">Not a single one.</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!atEnd && (
            <Button onClick={onNext}>
              {result.complete ? "Next" : "Continue"} <ArrowRight />
            </Button>
          )}
          <Button variant="outline" onClick={onRetry}>
            <RotateCcw /> Retry
          </Button>
          <span className="self-center text-xs text-muted-foreground">
            <kbd className="rounded-sm border border-white/15 px-1 font-mono">enter</kbd> {atEnd ? "retry" : "next"}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

function Trainer({ text }: { text: TypingText }) {
  const built = useMemo(() => buildTypingTarget(text.content, text.kind), [text.content, text.kind]);
  const total = built.target.length;
  const [offset, setOffset] = useState(() => (text.progress >= total ? 0 : text.progress));
  const [runOffset, setRunOffset] = useState(offset);
  const [timeLimit, setTimeLimit] = useState<TimeLimit>(readTimer);
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<RunResult | null>(null);
  const saveRun = useSaveTypingRun();
  const updateText = useUpdateTypingText(text.id);

  const end = chunkEnd(built, runOffset, text.kind, timeLimit !== null);
  const chunk = built.target.slice(runOffset, end);

  const restart = () => {
    setResult(null);
    setRun((r) => r + 1);
  };

  const finish = (state: TypingState, series: number[]) => {
    const stats = typingStats(state, state.endedAt ?? Date.now());
    const complete = state.input.length >= chunk.length;
    const nextOffset = complete ? nextStart(built.target, end) : runOffset + resumeOffset(chunk, state.input.length);
    setResult({ stats, keyErrors: state.keyErrors, series, nextOffset, complete });
    setOffset(nextOffset);
    if (stats.durationSeconds >= 2 && stats.typedChars >= 3) {
      saveRun.mutate({
        textId: text.id,
        startOffset: runOffset,
        endOffset: nextOffset,
        durationSeconds: stats.durationSeconds,
        timeLimit,
        typedChars: stats.typedChars,
        correctChars: stats.correctChars,
        errorCount: state.errors,
        wpm: stats.wpm,
        rawWpm: stats.rawWpm,
        accuracy: stats.accuracy,
        keyErrors: state.keyErrors,
        wpmSeries: series,
      });
    }
  };

  const next = () => {
    setRunOffset(offset);
    restart();
  };
  const startOver = () => {
    updateText.mutate({ progress: 0 });
    setOffset(0);
    setRunOffset(0);
    restart();
  };
  const pickTimer = (t: TimeLimit) => {
    setTimeLimit(t);
    localStorage.setItem(TIMER_KEY, String(t ?? 0));
    restart();
  };

  const atEnd = offset >= total;

  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link to="/typing" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Library
          </Link>
          <h1 className="truncate text-2xl">{text.title}</h1>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-white/10 p-0.5 font-mono text-xs" role="group" aria-label="Timer">
          {TIMERS.map((t) => (
            <button
              key={t ?? "off"}
              onClick={() => pickTimer(t)}
              aria-pressed={timeLimit === t}
              className={cn(
                "cursor-pointer rounded-sm px-2.5 py-1.5 transition-colors",
                timeLimit === t ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t === null ? "no timer" : `${t}s`}
            </button>
          ))}
        </div>
      </header>

      <div className="mb-8 flex items-center gap-3">
        <Progress value={(offset / total) * 100} className="h-1 flex-1" />
        <span className="font-mono text-xs text-muted-foreground">{Math.round((offset / total) * 100)}%</span>
        {offset > 0 && (
          <Button variant="ghost" size="sm" onClick={startOver}>
            <SkipBack /> Start over
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-6 sm:p-10">
          {result ? (
            <Results result={result} atEnd={atEnd} onNext={next} onRetry={restart} />
          ) : chunk ? (
            <TypingArea
              key={run}
              chunk={chunk}
              text={text}
              built={built}
              offset={runOffset}
              timeLimit={timeLimit}
              onFinish={finish}
              onRestart={restart}
            />
          ) : (
            <div className="py-10 text-center">
              <p className="mb-4 text-muted-foreground">You've typed all the way to the end.</p>
              <Button onClick={startOver}>
                <SkipBack /> Start over
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      {result && atEnd && (
        <p className="mt-4 text-center text-sm text-success">That was the end of the text. Nicely done.</p>
      )}
    </div>
  );
}

export default function TypingPractice() {
  const { id = "" } = useParams();
  const { data, isPending, error } = useTypingText(id);
  if (isPending) return <Skeleton className="mx-auto h-80 max-w-4xl" />;
  if (error || !data) {
    return (
      <EmptyState icon={Keyboard} title="Text not found">
        <Link to="/typing" className="text-primary hover:underline">
          Back to your library
        </Link>
      </EmptyState>
    );
  }
  return <Trainer key={data.id} text={data} />;
}

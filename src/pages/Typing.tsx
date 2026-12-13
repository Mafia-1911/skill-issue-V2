import { ArrowRight, FileUp, Keyboard, Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { CODE_LANGUAGES, LANGUAGES, languageName } from "@shared/languages";
import type { TypingKind, TypingOrigin, TypingTextSummary } from "@shared/types";
import { EmptyState, PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCreateTypingText, useDeleteTypingText, useTypingStats, useTypingTexts } from "@/hooks/api";
import { formatTimestamp } from "@/lib/format";
import { keyLabel } from "@/lib/typing";
import { guessFromFilename, TYPING_SAMPLES } from "@/lib/typing-samples";
import { cn } from "@/lib/utils";

const KINDS: { value: TypingKind; label: string; hint: string }[] = [
  { value: "text", label: "Text", hint: "Sentences or passages to shadow." },
  { value: "vocab", label: "Vocabulary", hint: "One word per line: word | meaning | example | example" },
  { value: "code", label: "Code", hint: "Indentation is skipped for you after Enter." },
];

const MAX_FILE_CHARS = 500_000;

function NewTextForm({ onCreated }: { onCreated: (id: string) => void }) {
  const create = useCreateTypingText();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<TypingKind>("text");
  const [language, setLanguage] = useState("en");
  const [content, setContent] = useState("");
  const [origin, setOrigin] = useState<TypingOrigin>("paste");
  const [fileError, setFileError] = useState<string | null>(null);

  const changeKind = (k: TypingKind) => {
    setKind(k);
    if (k === "code" && !CODE_LANGUAGES.some((l) => l.code === language)) setLanguage("javascript");
    if (k !== "code" && !LANGUAGES.some((l) => l.code === language)) setLanguage("en");
  };

  const onFile = async (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    const text = await file.text();
    if (text.length > MAX_FILE_CHARS) {
      setFileError("That file is too long (over 500,000 characters).");
      return;
    }
    const guess = guessFromFilename(file.name);
    changeKind(guess.kind);
    if (guess.language) setLanguage(guess.language);
    setContent(text);
    setOrigin("file");
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ""));
  };

  const applySample = (i: number) => {
    const s = TYPING_SAMPLES[i];
    setTitle(s.title);
    setKind(s.kind);
    setLanguage(s.language);
    setContent(s.content);
    setOrigin("sample");
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate({ title: title.trim(), kind, language, origin, content }, { onSuccess: (t) => onCreated(t.id) });
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Kind">
        {KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            role="radio"
            aria-checked={kind === k.value}
            onClick={() => changeKind(k.value)}
            className={cn(
              "cursor-pointer rounded-md border px-3 py-2 text-sm font-semibold transition-colors",
              kind === k.value ? "border-primary/50 bg-primary/12 text-primary" : "border-white/10 text-muted-foreground hover:text-foreground",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">{KINDS.find((k) => k.value === kind)?.hint}</p>

      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <div className="space-y-1.5">
          <Label htmlFor="t-title">Title</Label>
          <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="e.g. GRE list, week 3" />
        </div>
        <div className="space-y-1.5">
          <Label>Language</Label>
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(kind === "code" ? CODE_LANGUAGES : LANGUAGES).map((l) => (
                <SelectItem key={l.code} value={l.code}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="t-content">Text to shadow</Label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-primary hover:underline">
            <FileUp className="size-3.5" /> Upload a file
            <input
              type="file"
              className="sr-only"
              accept=".txt,.md,.csv,.tsv,.js,.mjs,.jsx,.ts,.tsx,.html,.htm,.css,.json"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
          </label>
        </div>
        <Textarea
          id="t-content"
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (origin === "sample") setOrigin("paste");
          }}
          required
          spellCheck={kind !== "code"}
          className={cn("min-h-44", kind === "code" && "font-mono text-xs")}
          placeholder={kind === "vocab" ? "abate | to lessen | The storm abated by noon." : "Paste anything you want to master…"}
        />
        {fileError && <p className="text-xs text-destructive">{fileError}</p>}
        {origin === "file" && <p className="text-xs text-muted-foreground">From a file: your place is saved, so you can stop and pick up later.</p>}
      </div>

      <div>
        <p className="eyebrow mb-2">Or try a sample</p>
        <div className="flex flex-wrap gap-1.5">
          {TYPING_SAMPLES.map((s, i) => (
            <Button key={s.title} type="button" variant="outline" size="sm" onClick={() => applySample(i)}>
              {s.title}
            </Button>
          ))}
        </div>
      </div>

      <Button type="submit" className="w-full" disabled={!title.trim() || !content.trim() || create.isPending}>
        {create.isPending && <Loader2 className="animate-spin" />} Save and start typing
      </Button>
    </form>
  );
}

function TextCard({ t }: { t: TypingTextSummary }) {
  const del = useDeleteTypingText();
  const pct = Math.round((t.progress / t.length) * 100);
  const lang = t.kind === "code" ? (CODE_LANGUAGES.find((l) => l.code === t.language)?.name ?? t.language) : languageName(t.language);
  return (
    <Card className="flex flex-col p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow mb-1">
            {KINDS.find((k) => k.value === t.kind)?.label} · {lang}
          </p>
          <h3 className="truncate font-semibold">{t.title}</h3>
        </div>
        <ConfirmDialog
          title="Delete this text?"
          description="Its saved position goes too. Your past runs still count in your stats."
          onConfirm={() => del.mutate(t.id)}
          trigger={
            <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.title}`} className="-mt-1 -mr-2 hover:text-destructive">
              <Trash2 />
            </Button>
          }
        />
      </div>
      <div className="mb-2 flex justify-between font-mono text-xs text-muted-foreground">
        <span>{pct}% through</span>
        <span>{t.bestWpm !== null ? `best ${t.bestWpm} wpm` : "not started"}</span>
      </div>
      <Progress value={pct} className="mb-4 h-1" />
      <div className="mt-auto flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{t.lastPracticedAt ? formatTimestamp(t.lastPracticedAt) : `${t.runs} runs`}</span>
        <Button size="sm" asChild>
          <Link to={`/typing/${t.id}`}>
            {t.progress > 0 && t.progress < t.length ? "Resume" : "Practice"} <ArrowRight />
          </Link>
        </Button>
      </div>
    </Card>
  );
}

export default function Typing() {
  const navigate = useNavigate();
  const texts = useTypingTexts();
  const stats = useTypingStats();
  const [open, setOpen] = useState(false);
  const s = stats.data;

  const newButton = (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> New text
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogTitle>Add something to shadow</DialogTitle>
        <DialogDescription className="mb-5">Prose, a vocabulary list, or code. Paste it or upload a file.</DialogDescription>
        {open && (
          <NewTextForm
            onCreated={(id) => {
              setOpen(false);
              navigate(`/typing/${id}`);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Practice"
        title="Typing"
        accent="trainer"
        description="Shadow what you want to master, from vocabulary to code, and get faster and more accurate while you do."
        actions={newButton}
      />

      {s && s.runs > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-[repeat(4,minmax(0,1fr))_1.6fr]">
          {[
            ["Avg. wpm", s.averageWpm ?? "—"],
            ["Best wpm", s.bestWpm ?? "—"],
            ["Accuracy", s.averageAccuracy === null ? "—" : `${s.averageAccuracy}%`],
            ["Minutes", s.minutes],
          ].map(([label, value]) => (
            <Card key={label} className="p-4">
              <p className="font-mono text-2xl font-semibold tabular-nums">{value}</p>
              <p className="eyebrow mt-1">{label}</p>
            </Card>
          ))}
          <Card className="col-span-2 p-4 lg:col-span-1">
            <p className="eyebrow mb-2">Most-missed keys</p>
            <div className="flex flex-wrap gap-1.5">
              {s.topMissedKeys.length ? (
                s.topMissedKeys.map((k) => (
                  <span key={k.key} className="inline-flex items-center gap-1.5 rounded-sm border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-sm">
                    {keyLabel(k.key)}
                    <span className="text-xs text-destructive">{k.count}</span>
                  </span>
                ))
              ) : (
                <span className="text-sm text-muted-foreground">None yet. Clean typing!</span>
              )}
            </div>
          </Card>
        </div>
      )}

      {texts.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : texts.data?.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {texts.data.map((t) => (
            <TextCard key={t.id} t={t} />
          ))}
        </div>
      ) : (
        <EmptyState icon={Keyboard} title="Nothing to type yet">
          Add a text, a vocabulary list or a block of code. There are samples to start with.
        </EmptyState>
      )}
    </div>
  );
}

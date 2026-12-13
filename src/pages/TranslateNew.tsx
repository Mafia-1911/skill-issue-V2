import { AlertTriangle, ArrowLeftRight, Loader2, Play, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { LANGUAGES } from "@shared/languages";
import { alignSentences, splitSentences } from "@shared/sentences";
import type { TranslationProviderId } from "@shared/types";
import { AccentTextarea } from "@/components/AccentKeyboard";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCreateTranslation, useGenerateTranslation, useGoals, useTranslationProviders } from "@/hooks/api";

const NO_GOAL = "none";

function LanguageSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="w-full sm:w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LANGUAGES.map((l) => (
          <SelectItem key={l.code} value={l.code}>
            {l.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function TranslateNew() {
  const navigate = useNavigate();
  const goals = useGoals();
  const providers = useTranslationProviders();
  const generate = useGenerateTranslation();
  const create = useCreateTranslation();

  const [sourceLang, setSourceLang] = useState("en");
  const [targetLang, setTargetLang] = useState("fr");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [reference, setReference] = useState("");
  const [providerChoice, setProviderChoice] = useState<TranslationProviderId | "">("");
  const [generated, setGenerated] = useState<{ text: string; sentences: string[]; provider: TranslationProviderId } | null>(null);
  const [goalId, setGoalId] = useState(NO_GOAL);

  const available = (providers.data ?? []).filter((p) => p.available);
  const provider = providerChoice || available[0]?.id || "";
  const sentences = useMemo(() => splitSentences(source), [source]);
  // A generated reference is already one-per-sentence; a pasted one is split the same way as the source.
  const fromGenerator = generated !== null && generated.text === reference;
  const referenceSentences = useMemo(
    () => (fromGenerator ? generated.sentences : splitSentences(reference)),
    [fromGenerator, generated, reference],
  );
  const mismatch = reference.trim() !== "" && referenceSentences.length !== sentences.length;
  const activeGoals = (goals.data ?? []).filter((g) => g.status === "active");

  const swap = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
  };

  const runGenerate = () => {
    if (!provider || !sentences.length) return;
    generate.mutate(
      { provider, sourceLang, targetLang, sentences },
      {
        onSuccess: ({ translations }) => {
          const text = translations.join(" ");
          setReference(text);
          setGenerated({ text, sentences: translations, provider });
        },
      },
    );
  };

  const start = (e: React.FormEvent) => {
    e.preventDefault();
    const refs = reference.trim() ? alignSentences(sentences.length, referenceSentences) : sentences.map(() => "");
    create.mutate(
      {
        title: title.trim() || undefined,
        sourceLang,
        targetLang,
        provider: fromGenerator ? generated.provider : null,
        skillGoalId: goalId === NO_GOAL ? null : goalId,
        segments: sentences.map((s, i) => ({ source: s, reference: refs[i] })),
      },
      { onSuccess: (session) => navigate(`/translate/${session.id}`) },
    );
  };

  return (
    <form onSubmit={start}>
      <PageHeader
        eyebrow="Translation trainer"
        title="New"
        accent="translation"
        description="Paste the text you want to translate. Add the correct translation if you have it, or generate one to compare against later."
      />

      <Card className="mb-5">
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <Label>From</Label>
            <LanguageSelect value={sourceLang} onChange={setSourceLang} label="Source language" />
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={swap} aria-label="Swap languages" className="self-center sm:self-end">
            <ArrowLeftRight />
          </Button>
          <div className="space-y-1.5">
            <Label>Into</Label>
            <LanguageSelect value={targetLang} onChange={setTargetLang} label="Target language" />
          </div>
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="title">Title (optional)</Label>
            <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Le Petit Prince, chapter 1" maxLength={120} />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardContent>
            <div className="mb-2 flex items-center justify-between">
              <Label htmlFor="source">Original text</Label>
              <span className="font-mono text-xs text-muted-foreground">{sentences.length} sentences</span>
            </div>
            <Textarea
              id="source"
              lang={sourceLang}
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Paste a paragraph, an article or a whole chapter. It's split into sentences at full stops."
              className="min-h-72 field-sizing-content"
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <div className="mb-2 flex items-center justify-between">
              <Label htmlFor="reference">Reference translation</Label>
              <span className="font-mono text-xs text-muted-foreground">
                {reference.trim() ? `${referenceSentences.length} sentences` : "optional"}
              </span>
            </div>
            <AccentTextarea
              id="reference"
              lang={targetLang}
              value={reference}
              onValueChange={setReference}
              placeholder="Paste the accurate translation, or generate one below."
              className="min-h-56"
            />
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Select value={provider} onValueChange={(v) => setProviderChoice(v as TranslationProviderId)}>
                <SelectTrigger aria-label="Translation provider" className="sm:w-52">
                  <SelectValue placeholder={providers.isPending ? "Loading…" : "No provider set up"} />
                </SelectTrigger>
                <SelectContent>
                  {(providers.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id} disabled={!p.available}>
                      {p.label}
                      {!p.available && " (not set up)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                onClick={runGenerate}
                disabled={!provider || !sentences.length || generate.isPending}
              >
                {generate.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
                Generate translation
              </Button>
            </div>
            {mismatch && (
              <p className="mt-3 flex gap-2 text-xs text-warning">
                <AlertTriangle className="mt-px size-3.5 shrink-0" />
                The reference has {referenceSentences.length} sentences and the original has {sentences.length}. You can fix the
                pairs while reviewing.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Label className="shrink-0 text-muted-foreground">Count toward</Label>
          <Select value={goalId} onValueChange={setGoalId}>
            <SelectTrigger className="sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_GOAL}>No skill goal</SelectItem>
              {activeGoals.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" size="lg" disabled={!sentences.length || sourceLang === targetLang || create.isPending}>
          {create.isPending ? <Loader2 className="animate-spin" /> : <Play />}
          Start translating
        </Button>
      </div>
      {sourceLang === targetLang && <p className="mt-2 text-right text-xs text-destructive">Pick two different languages.</p>}
    </form>
  );
}

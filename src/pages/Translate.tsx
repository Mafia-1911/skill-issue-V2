import { ArrowRight, Languages, Plus, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { Link } from "react-router";
import { languageName } from "@shared/languages";
import type { TranslationSummary } from "@shared/types";
import { ScoreChip } from "@/components/LossView";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeleteTranslation, useTranslations } from "@/hooks/api";
import { formatTimestamp } from "@/lib/format";

const STATUS = {
  translating: { label: "Translating", className: "text-info bg-info/12 ring-info/25" },
  reviewing: { label: "Reviewing", className: "text-warning bg-warning/12 ring-warning/25" },
  completed: { label: "Done", className: "text-success bg-success/12 ring-success/25" },
} as const;

const STEPS = [
  ["Paste", "your text and a reference translation, or generate one with DeepL, Google, ChatGPT, Claude or Gemini."],
  ["Translate", "it yourself, sentence by sentence or as one paragraph, with an accent keyboard on hand."],
  ["Compare", "your sentence directly above the reference, fix it, and keep vocabulary notes as you go."],
] as const;

function SessionCard({ t }: { t: TranslationSummary }) {
  const del = useDeleteTranslation();
  const done = t.status === "completed";
  const progress = t.segmentCount ? ((t.status === "translating" ? t.attemptedCount : t.reviewedCount) / t.segmentCount) * 100 : 0;
  return (
    <Card className="group flex flex-col p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow mb-1">
            {languageName(t.sourceLang)} → {languageName(t.targetLang)}
          </p>
          <h3 className="truncate font-semibold">{t.title}</h3>
        </div>
        <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${STATUS[t.status].className}`}>
          {STATUS[t.status].label}
        </span>
      </div>
      <div className="mb-4 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="font-mono">{t.segmentCount} sentences</span>
        {t.notesCount > 0 && <span className="font-mono">{t.notesCount} notes</span>}
        {done && <ScoreChip score={t.score} />}
      </div>
      {!done && <Progress value={progress} className="mb-4 h-1" />}
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{formatTimestamp(t.updatedAt)}</span>
        <div className="flex gap-1">
          <ConfirmDialog
            title="Delete this translation?"
            description="Its sentences and notes will be removed. Time already logged as a session stays."
            onConfirm={() => del.mutate(t.id)}
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.title}`} className="hover:text-destructive">
                <Trash2 />
              </Button>
            }
          />
          <Button size="sm" variant={done ? "outline" : "default"} asChild>
            <Link to={`/translate/${t.id}`}>
              {done ? "Open" : t.status === "reviewing" ? "Continue review" : "Continue"} <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function Translate() {
  const { data, isPending } = useTranslations();
  const completed = (data ?? []).filter((t) => t.status === "completed");
  const scored = completed.filter((t) => t.score !== null);
  const avg = scored.length ? Math.round(scored.reduce((n, t) => n + (t.score ?? 0), 0) / scored.length) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Practice"
        title="Translation"
        accent="trainer"
        description="Translate it yourself first, then see exactly how far you were from the reference and close the gap."
        actions={
          <Button asChild>
            <Link to="/translate/new">
              <Plus /> New translation
            </Link>
          </Button>
        }
      />

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : !data?.length ? (
        <Card className="p-6 sm:p-8">
          <div className="grid gap-6 md:grid-cols-3">
            {STEPS.map(([title, text], i) => (
              <motion.div key={title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
                <p className="mb-2 font-mono text-sm text-accent">0{i + 1}</p>
                <h3 className="mb-1 font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{text}</p>
              </motion.div>
            ))}
          </div>
          <div className="mt-8 flex justify-center">
            <Button asChild size="lg">
              <Link to="/translate/new">
                <Languages /> Start your first translation
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-3 gap-3 sm:max-w-xl">
            {[
              ["Finished", completed.length],
              ["Sentences", data.reduce((n, t) => n + t.attemptedCount, 0)],
              ["Avg. match", avg === null ? "—" : `${avg}%`],
            ].map(([label, value]) => (
              <Card key={label} className="p-4">
                <p className="font-mono text-2xl font-semibold tabular-nums">{value}</p>
                <p className="eyebrow mt-1">{label}</p>
              </Card>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((t) => (
              <SessionCard key={t.id} t={t} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

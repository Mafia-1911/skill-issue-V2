import { Brain, Check, Heart, MessageCircle, Zap } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useMoodCheckin } from "@/hooks/api";
import { MOOD_EMOJI } from "@/lib/mood";
import { cn } from "@/lib/utils";

const MOODS = ["Burnt out", "Struggling", "Neutral", "Good", "Energized"];
const ENERGY = ["Very low", "Low", "Moderate", "High", "Very high"];
const STRESS = ["Low", "Low", "Medium", "High", "Max"];

function Scale({
  label,
  icon: Icon,
  value,
  onChange,
  options,
  tone,
}: {
  label: string;
  icon: typeof Zap;
  value: number;
  onChange: (v: number) => void;
  options: React.ReactNode[];
  tone?: (v: number) => string;
}) {
  return (
    <fieldset className="mb-5">
      <legend className="eyebrow mb-2 flex items-center gap-1.5">
        <Icon className="size-3" /> {label}
      </legend>
      <div className="grid grid-cols-5 gap-1.5">
        {options.map((opt, i) => {
          const score = i + 1;
          const selected = value === score;
          return (
            <button
              key={score}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(score)}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-2 text-[11px] font-medium transition-all active:scale-95",
                selected
                  ? (tone?.(score) ?? "border-primary/50 bg-primary/15 text-primary")
                  : "border-white/[0.06] bg-white/[0.02] text-muted-foreground hover:border-white/15 hover:text-foreground",
              )}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function MoodCheckin({ onSubmitted, onDone }: { onSubmitted?: () => void; onDone?: () => void }) {
  const [mood, setMood] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [stress, setStress] = useState(0);
  const [note, setNote] = useState("");
  const checkin = useMoodCheckin();

  if (checkin.isSuccess) {
    return (
      <Card>
        <CardContent>
          <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="py-4 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-success/15 ring-1 ring-success/30">
              <Check className="size-6 text-success" />
            </div>
            <p className="font-semibold">Feeling noted</p>
            <p className="mt-1 text-sm text-muted-foreground">Your next weekly plan will adapt to how you're doing.</p>
            {onDone && (
              <Button variant="ghost" size="sm" className="mt-3" onClick={onDone}>
                Dismiss
              </Button>
            )}
          </motion.div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <div className="mb-5 flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-xl bg-accent/15 ring-1 ring-accent/25">
            <Heart className="size-[18px] text-accent" />
          </div>
          <div>
            <h3 className="font-semibold">How are you feeling today?</h3>
            <p className="text-xs text-muted-foreground">A 10-second check-in keeps your study load sustainable.</p>
          </div>
        </div>

        <Scale
          label="Mood"
          icon={Heart}
          value={mood}
          onChange={setMood}
          options={MOODS.map((m, i) => (
            <>
              <span className="text-lg leading-none">{MOOD_EMOJI[i]}</span>
              <span className="hidden sm:inline">{m}</span>
            </>
          ))}
        />
        <Scale label="Energy" icon={Zap} value={energy} onChange={setEnergy} options={ENERGY} />
        <Scale
          label="Stress"
          icon={Brain}
          value={stress}
          onChange={setStress}
          options={STRESS}
          tone={(s) =>
            s >= 4
              ? "border-destructive/50 bg-destructive/15 text-destructive"
              : s === 3
                ? "border-warning/50 bg-warning/15 text-warning"
                : "border-success/50 bg-success/15 text-success"
          }
        />

        <label className="eyebrow mb-2 flex items-center gap-1.5" htmlFor="checkin-note">
          <MessageCircle className="size-3" /> Note (optional)
        </label>
        <Textarea
          id="checkin-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Anything on your mind? Stuck on a topic?"
          className="mb-5 min-h-16 resize-none"
          maxLength={500}
        />

        <Button
          className="w-full"
          disabled={!mood || !energy || !stress || checkin.isPending}
          onClick={() => checkin.mutate({ mood, energy, stress, note: note.trim() || null }, { onSuccess: onSubmitted })}
        >
          {checkin.isPending ? "Saving…" : "Log check-in"}
        </Button>
      </CardContent>
    </Card>
  );
}

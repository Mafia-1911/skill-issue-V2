import { Brain, Check, Heart, MessageCircle, Zap } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useMoodCheckin } from "@/hooks/api";
import { MOOD_EMOJI } from "@/lib/mood";
import { cn } from "@/lib/utils";

const MOODS = ["Burnt out", "Struggling", "Neutral", "Good", "Energized"];
const ENERGY = ["Very low", "Low", "Moderate", "High", "Very high"];
const STRESS = ["Very low", "Low", "Medium", "High", "Very high"];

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
                "flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border px-1 py-2 text-[11px] font-semibold transition-all active:scale-95",
                selected
                  ? (tone?.(score) ?? "border-primary/50 bg-primary/15 text-primary")
                  : "border-white/[0.07] bg-white/[0.02] text-muted-foreground hover:border-white/15 hover:text-foreground",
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

function CheckinForm({ onClose }: { onClose: () => void }) {
  const [mood, setMood] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [stress, setStress] = useState(0);
  const [note, setNote] = useState("");
  const checkin = useMoodCheckin();

  if (checkin.isSuccess) {
    return (
      <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="py-4 text-center">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-success/15 ring-1 ring-success/30">
          <Check className="size-6 text-success" />
        </div>
        <DialogTitle className="pr-0">Feeling noted</DialogTitle>
        <DialogDescription>Your next weekly plan will adapt to how you're doing.</DialogDescription>
        <Button className="mt-5" onClick={onClose}>
          Done
        </Button>
      </motion.div>
    );
  }

  return (
    <>
      <div className="mb-5 flex items-center gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-md bg-accent/15 ring-1 ring-accent/25">
          <Heart className="size-[18px] text-accent" />
        </div>
        <div>
          <DialogTitle>How are you feeling today?</DialogTitle>
          <DialogDescription className="mt-0 text-xs">A 10-second check-in keeps your study load sustainable.</DialogDescription>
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

      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={onClose}>
          Later
        </Button>
        <Button
          className="flex-[2]"
          disabled={!mood || !energy || !stress || checkin.isPending}
          onClick={() => checkin.mutate({ mood, energy, stress, note: note.trim() || null })}
        >
          {checkin.isPending ? "Saving…" : "Log check-in"}
        </Button>
      </div>
    </>
  );
}

/** The daily mood check-in, as a popup. Remounts its form each time it opens. */
export default function MoodCheckinDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>{open && <CheckinForm onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

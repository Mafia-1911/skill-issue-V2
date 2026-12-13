import { useCallback, useEffect, useRef } from "react";
import { languageByCode, languageName } from "@shared/languages";
import type { TranslationSession } from "@shared/types";

/**
 * Counts seconds the learner is actually working: the tab is visible and they
 * typed, clicked or scrolled within the last minute. `take()` returns the seconds
 * accumulated since the last call (sent to the server as a heartbeat delta).
 */
export function useActiveTime() {
  const seconds = useRef(0);
  const lastActivity = useRef(0);

  useEffect(() => {
    lastActivity.current = Date.now();
    const mark = () => {
      lastActivity.current = Date.now();
    };
    const events = ["keydown", "pointerdown", "pointermove", "scroll"] as const;
    for (const e of events) window.addEventListener(e, mark, { passive: true });
    const timer = setInterval(() => {
      if (!document.hidden && Date.now() - lastActivity.current < 60_000) seconds.current += 1;
    }, 1000);
    return () => {
      for (const e of events) window.removeEventListener(e, mark);
      clearInterval(timer);
    };
  }, []);

  return useCallback(() => {
    const s = Math.min(900, seconds.current);
    seconds.current -= s;
    return s;
  }, []);
}

export function downloadText(filename: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugify(s: string): string {
  return (
    s
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "translation"
  );
}

/** All sentence notes merged into one document, with each sentence for context. */
export function notesExport(session: TranslationSession, format: "md" | "txt"): string {
  const pair = `${languageName(session.sourceLang)} → ${languageName(session.targetLang)}`;
  const date = new Date(session.updatedAt).toLocaleDateString(undefined, { dateStyle: "long" });
  const noted = session.segments.filter((s) => s.notes.trim());
  const md = format === "md";
  const lines: string[] = md ? [`# ${session.title}`, "", `${pair} · ${date}`, ""] : [session.title, pair + " · " + date, ""];

  for (const s of noted) {
    const n = s.position + 1;
    if (md) {
      lines.push(`## ${n}. ${s.source}`, "");
      if (s.attempt) lines.push(`- **You wrote:** ${s.attempt}`);
      if (s.final && s.final !== s.attempt) lines.push(`- **Corrected:** ${s.final}`);
      if (s.reference) lines.push(`- **Reference:** ${s.reference}`);
      lines.push("", s.notes.trim(), "");
    } else {
      lines.push(`${n}. ${s.source}`);
      if (s.attempt) lines.push(`   You wrote:  ${s.attempt}`);
      if (s.final && s.final !== s.attempt) lines.push(`   Corrected:  ${s.final}`);
      if (s.reference) lines.push(`   Reference:  ${s.reference}`);
      lines.push("", ...s.notes.trim().split("\n").map((l) => `   ${l}`), "");
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Read a sentence aloud with the browser's voice for that language. */
export function speak(text: string, lang: string) {
  if (!canSpeak() || !text.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = languageByCode(lang)?.speech ?? lang;
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

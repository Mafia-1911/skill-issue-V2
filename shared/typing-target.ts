// Turns what the user saved into the exact string they type in the typing
// trainer. Shared so the server can store its length and progress offsets
// mean the same thing on both sides.

export type TypingKind = "text" | "vocab" | "code";

export interface VocabEntry {
  word: string;
  meaning: string;
  examples: string[];
}

/** Characters most keyboards can't type directly, mapped to ones they can. */
function plainPunctuation(s: string): string {
  return s
    .normalize("NFC")
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‐‑‒–—―]/g, "-")
    .replace(/…/g, "...")
    .replace(/[\u00a0\u202f\u2007\u2009]/g, " ")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[\u{10000}-\u{10FFFF}]/gu, ""); // emoji etc.: not typeable
}

/**
 * Vocabulary lists, one entry per line as `word | meaning | example | example…`
 * (tabs work too), or as blocks separated by blank lines: the word (optionally
 * `word - meaning` / `word: meaning`), then the meaning, then example sentences.
 */
export function parseVocab(content: string): VocabEntry[] {
  const text = content.replace(/\r\n?/g, "\n");
  const lines = text.split("\n").map((l) => l.trim());

  if (lines.some((l) => l.includes("|") || l.includes("\t"))) {
    return lines
      .filter(Boolean)
      .map((l) => l.split(/\s*[|\t]\s*/).filter(Boolean))
      .filter((parts) => parts.length > 0)
      .map(([word, meaning = "", ...examples]) => ({ word, meaning, examples }));
  }

  return text
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((block) => block.length > 0)
    .map(([head, ...rest]) => {
      const split = head.match(/^(.+?)\s+(?:-|–|—|:)\s+(.+)$/) ?? head.match(/^([^:]+):\s*(.+)$/);
      if (split) return { word: split[1].trim(), meaning: split[2].trim(), examples: rest };
      const [meaning = "", ...examples] = rest;
      return { word: head, meaning, examples };
    });
}

export interface TypingTarget {
  target: string;
  /** For vocab: where each entry starts in `target`. */
  entryStarts: number[];
  entries: VocabEntry[];
}

export function buildTypingTarget(content: string, kind: TypingKind): TypingTarget {
  if (kind === "code") {
    const target = content
      .replace(/\r\n?/g, "\n")
      .replace(/\t/g, "  ")
      .replace(/[\u{10000}-\u{10FFFF}]/gu, "")
      .split("\n")
      .map((l) => l.replace(/\s+$/, ""))
      .join("\n")
      .replace(/^\n+|\n+$/g, "");
    return { target, entryStarts: [], entries: [] };
  }

  if (kind === "vocab") {
    const entries = parseVocab(content).map((e) => ({
      word: plainPunctuation(e.word).replace(/\s+/g, " "),
      meaning: plainPunctuation(e.meaning).replace(/\s+/g, " "),
      examples: e.examples.map((x) => plainPunctuation(x).replace(/\s+/g, " ")).filter(Boolean),
    }));
    const entryStarts: number[] = [];
    let target = "";
    for (const e of entries) {
      if (target) target += "\n";
      entryStarts.push(target.length);
      target += [e.meaning ? `${e.word}: ${e.meaning}` : e.word, ...e.examples].join("\n");
    }
    return { target, entryStarts, entries };
  }

  return { target: plainPunctuation(content).replace(/\s+/g, " ").trim(), entryStarts: [], entries: [] };
}

/**
 * End (exclusive) of the stretch to type starting at `start`:
 * one vocab entry, ~12 lines of code, or ~300 characters of prose ending at a
 * sentence or word boundary. Timed runs get a longer stretch (`long`).
 */
export function chunkEnd(t: TypingTarget, start: number, kind: TypingKind, long = false): number {
  const { target } = t;
  if (start >= target.length) return target.length;

  if (kind === "vocab" && !long) {
    const next = t.entryStarts.find((s) => s > start);
    return next === undefined ? target.length : next - 1; // stop before the "\n" separator
  }

  if (kind === "code" || kind === "vocab") {
    const lines = long ? 60 : 12;
    let end = start;
    for (let n = 0; n < lines; n++) {
      const nl = target.indexOf("\n", end);
      if (nl === -1) return target.length;
      end = nl + 1;
    }
    return end - 1; // exclude the trailing newline
  }

  const [min, max] = long ? [2000, 2600] : [260, 420];
  if (target.length - start <= max) return target.length;
  const window = target.slice(start + min, start + max);
  const sentence = window.search(/[.!?] /);
  if (sentence !== -1) return start + min + sentence + 1;
  const space = window.indexOf(" ");
  return space === -1 ? start + max : start + min + space;
}

/** Where the next stretch starts: skips the single separator after `end`. */
export function nextStart(target: string, end: number): number {
  return end < target.length && (target[end] === " " || target[end] === "\n") ? end + 1 : end;
}

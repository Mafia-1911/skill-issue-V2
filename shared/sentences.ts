// Sentence splitting for the translation trainer. Shared by the browser (to
// split what the user pastes) and the server (to re-align provider output).

const TERMINATOR = /[.!?…。！？]/;
// Closing quotes/brackets that belong to the sentence they end: `"Oui."`, `(voilà !)`.
const CLOSER = /["”’'»)\]]/;
const SPACE = /[ \u00a0\u202f\t]/;

// Words that end in a full stop but rarely end a sentence (titles before names, etc.).
// Real words that often end sentences ("no", "me", "art") are deliberately left out.
const ABBREVIATIONS = new Set([
  "m", "mm", "mme", "mmes", "mlle", "mlles", "dr", "pr", "mr", "mrs", "ms", "st", "ste", "prof", "sr", "jr",
  "nº", "vol", "chap", "fig", "pp", "cf", "vs", "env", "av", "apr", "approx",
]);

function wordBefore(text: string, end: number): string {
  let start = end;
  while (start > 0 && !SPACE.test(text[start - 1]) && !/["“«([]/.test(text[start - 1])) start--;
  return text.slice(start, end);
}

/** Is the full stop at `index` part of an abbreviation or an initial ("M. Dupont", "J. K.", "e.g.")? */
function isAbbreviation(text: string, index: number): boolean {
  const word = wordBefore(text, index);
  if (!word) return false;
  if (word.includes(".")) return true; // e.g, i.e, J.-C, U.S
  if (/^\p{Lu}$/u.test(word)) return true; // single initial
  return ABBREVIATIONS.has(word.toLowerCase());
}

/**
 * Split text into sentences at `.`, `!`, `?` and `…` (and CJK full stops).
 * Paragraphs (blank lines) always split; single line breaks are treated as spaces.
 * A terminator only ends a sentence when what follows doesn't start in lower case,
 * which keeps "e.g. this" and "3.5" intact. Common abbreviations and initials before
 * names ("M. Dupont", "Dr. Smith") don't split either.
 */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  const paragraphs = text.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/);

  for (const raw of paragraphs) {
    const p = raw.replace(/[ \t]*\n[ \t]*/g, " ").trim();
    if (!p) continue;

    let start = 0;
    let i = 0;
    while (i < p.length) {
      if (!TERMINATOR.test(p[i])) {
        i++;
        continue;
      }
      let end = i + 1;
      while (end < p.length && TERMINATOR.test(p[end])) end++;
      // Absorb closers, including French spacing before »: `Oui. »`
      for (;;) {
        if (end < p.length && CLOSER.test(p[end])) {
          end++;
        } else if (end + 1 < p.length && SPACE.test(p[end]) && p[end + 1] === "»") {
          end += 2;
        } else break;
      }

      const cjk = /[。！？]/.test(p[end - 1]) || /[。！？]/.test(p[i]);
      if (end < p.length && !cjk && !SPACE.test(p[end])) {
        i = end; // "3.5", "file.txt", "Oui.Non"
        continue;
      }

      let next = end;
      while (next < p.length && SPACE.test(p[next])) next++;
      const following = p[next];
      const singleStop = p[i] === "." && end === i + 1;
      const boundary =
        next >= p.length ||
        (!/\p{Ll}/u.test(following) && !(singleStop && isAbbreviation(p, i)));

      if (boundary) {
        const sentence = p.slice(start, end).trim();
        if (sentence) out.push(sentence);
        start = next;
      }
      i = next > i ? next : i + 1;
    }
    const rest = p.slice(start).trim();
    if (rest) out.push(rest);
  }
  return out;
}

/**
 * Pair a list of reference sentences with the source sentences. When the counts
 * differ, missing slots are left empty and surplus sentences are merged into the
 * last slot, so nothing the user pasted is lost. The user can fix pairs in review.
 */
export function alignSentences(sourceCount: number, reference: string[]): string[] {
  if (sourceCount <= 0) return [];
  const aligned = reference.slice(0, sourceCount);
  if (reference.length > sourceCount) {
    aligned[sourceCount - 1] = reference.slice(sourceCount - 1).join(" ");
  }
  while (aligned.length < sourceCount) aligned.push("");
  return aligned;
}

// The translation trainer's "loss": how far the learner's sentence is from the
// reference. Word-level diff for display, plus a 0–100 similarity score.

export interface DiffPart {
  text: string; // token plus the whitespace that followed it
  status: "same" | "wrong" | "missing";
}

interface Token {
  text: string; // as written, with trailing whitespace
  key: string; // normalised for comparison
  word: boolean; // false for punctuation
}

const TOKEN = /[\p{L}\p{M}\p{N}'’-]+|[^\s\p{L}\p{M}\p{N}]/gu;

function normalise(s: string): string {
  return s.normalize("NFC").toLowerCase().replace(/’/g, "'");
}

function tokenize(s: string): Token[] {
  const tokens: Token[] = [];
  for (const m of s.matchAll(TOKEN)) {
    const after = s.slice(m.index + m[0].length).match(/^\s*/)?.[0] ?? "";
    tokens.push({ text: m[0] + after, key: normalise(m[0]), word: /[\p{L}\p{N}]/u.test(m[0]) });
  }
  return tokens;
}

/** Character-level Levenshtein distance. */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

const stripAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");

/** Cost of writing `a` where `b` was expected: 0 (same) … 1 (unrelated word). */
function substitutionCost(a: string, b: string): number {
  if (a === b) return 0;
  if (stripAccents(a) === stripAccents(b)) return 0.25; // right word, wrong accent
  return Math.min(1, levenshtein(a, b) / Math.max(a.length, b.length));
}

/**
 * Similarity between an attempt and the reference, 0–100. Case and punctuation
 * are ignored; accents are not (a missing accent costs a quarter of a word), and
 * a nearly-right word costs less than a wrong one. Null when there's no reference.
 */
export function similarityScore(attempt: string, reference: string): number | null {
  const ref = tokenize(reference).filter((t) => t.word).map((t) => t.key);
  if (ref.length === 0) return null;
  const att = tokenize(attempt).filter((t) => t.word).map((t) => t.key);
  if (att.length === 0) return 0;

  let prev = Array.from({ length: ref.length + 1 }, (_, j) => j);
  for (let i = 1; i <= att.length; i++) {
    const cur = [i];
    for (let j = 1; j <= ref.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + substitutionCost(att[i - 1], ref[j - 1]));
    }
    prev = cur;
  }
  const distance = prev[ref.length];
  return Math.max(0, Math.round(100 * (1 - distance / Math.max(att.length, ref.length))));
}

/**
 * Word-level diff for showing the attempt directly above the reference.
 * `attempt` parts are "same" or "wrong"; `reference` parts are "same" or "missing".
 */
export function diffSentences(attempt: string, reference: string): { attempt: DiffPart[]; reference: DiffPart[] } {
  const a = tokenize(attempt);
  const b = tokenize(reference);
  // Longest common subsequence table over normalised tokens.
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i].key === b[j].key ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const outA: DiffPart[] = [];
  const outB: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i].key === b[j].key) {
      outA.push({ text: a[i++].text, status: "same" });
      outB.push({ text: b[j++].text, status: "same" });
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      outA.push({ text: a[i++].text, status: "wrong" });
    } else {
      outB.push({ text: b[j++].text, status: "missing" });
    }
  }
  while (i < a.length) outA.push({ text: a[i++].text, status: "wrong" });
  while (j < b.length) outB.push({ text: b[j++].text, status: "missing" });
  return { attempt: outA, reference: outB };
}

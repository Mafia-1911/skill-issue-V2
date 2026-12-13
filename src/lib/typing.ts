// The typing trainer's engine: pure functions over an immutable state, so the
// component stays thin and the rules are unit-tested.

export interface TypingState {
  target: string;
  /** What was typed at each position; its length is the caret position. */
  input: string;
  /** Positions filled automatically (indentation after Enter in code). */
  auto: boolean[];
  keystrokes: number;
  errors: number;
  /** Expected character → times it was mistyped. */
  keyErrors: Record<string, number>;
  startedAt: number | null;
  endedAt: number | null;
  autoIndent: boolean;
}

function skipIndent(target: string, input: string, auto: boolean[]) {
  let next = input;
  const flags = auto.slice();
  while (next.length < target.length && target[next.length] === " " && (next.length === 0 || target[next.length - 1] === "\n" || flags[next.length - 1])) {
    next += " ";
    flags.push(true);
  }
  return { input: next, auto: flags };
}

export function createTyping(target: string, opts: { autoIndent?: boolean } = {}): TypingState {
  const autoIndent = opts.autoIndent ?? false;
  const start = autoIndent ? skipIndent(target, "", []) : { input: "", auto: [] };
  return {
    target,
    input: start.input,
    auto: start.auto,
    keystrokes: 0,
    errors: 0,
    keyErrors: {},
    startedAt: null,
    endedAt: null,
    autoIndent,
  };
}

export const isFinished = (s: TypingState) => s.endedAt !== null;

export function typeChar(s: TypingState, ch: string, now: number): TypingState {
  if (s.endedAt !== null || s.input.length >= s.target.length) return s;
  const expected = s.target[s.input.length];
  const ok = ch === expected;
  let input = s.input + ch;
  let auto = [...s.auto, false];
  if (ok && ch === "\n" && s.autoIndent) ({ input, auto } = skipIndent(s.target, input, auto));
  return {
    ...s,
    input,
    auto,
    keystrokes: s.keystrokes + 1,
    errors: ok ? s.errors : s.errors + 1,
    keyErrors: ok ? s.keyErrors : { ...s.keyErrors, [expected]: (s.keyErrors[expected] ?? 0) + 1 },
    startedAt: s.startedAt ?? now,
    endedAt: input.length >= s.target.length ? now : null,
  };
}

/** Backspace (or Ctrl+Backspace for the whole word). Auto-filled indentation is removed with the newline before it. */
export function backspace(s: TypingState, wholeWord = false): TypingState {
  if (s.endedAt !== null) return s;
  // Indentation skipped at the very start of the run can't be deleted.
  let floor = 0;
  while (floor < s.auto.length && s.auto[floor]) floor++;

  let n = s.input.length;
  const dropAuto = () => {
    while (n > floor && s.auto[n - 1]) n--;
  };
  dropAuto();
  if (n <= floor) return s;
  if (wholeWord) {
    while (n > floor && /\s/.test(s.input[n - 1])) {
      n--;
      dropAuto();
    }
    while (n > floor && !/\s/.test(s.input[n - 1])) n--;
  } else {
    n--;
  }
  return { ...s, input: s.input.slice(0, n), auto: s.auto.slice(0, n) };
}

/** Stop the run now (timer ran out). */
export function endRun(s: TypingState, now: number): TypingState {
  return s.endedAt !== null ? s : { ...s, startedAt: s.startedAt ?? now, endedAt: now };
}

export interface TypingStats {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  correctChars: number;
  incorrectChars: number;
  typedChars: number;
  durationSeconds: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * WPM counts correct characters (5 per word) still standing; raw WPM counts
 * everything typed. Accuracy counts every keystroke, so corrected mistakes still cost.
 * Auto-filled indentation counts for neither.
 */
export function typingStats(s: TypingState, now: number): TypingStats {
  const end = s.endedAt ?? now;
  const seconds = s.startedAt === null ? 0 : Math.max(0, (end - s.startedAt) / 1000);
  let correct = 0;
  let incorrect = 0;
  for (let i = 0; i < s.input.length; i++) {
    if (s.auto[i]) continue;
    if (s.input[i] === s.target[i]) correct++;
    else incorrect++;
  }
  const minutes = seconds / 60;
  return {
    wpm: minutes > 0 ? round1(correct / 5 / minutes) : 0,
    rawWpm: minutes > 0 ? round1((correct + incorrect) / 5 / minutes) : 0,
    accuracy: s.keystrokes ? round1(((s.keystrokes - s.errors) / s.keystrokes) * 100) : 100,
    correctChars: correct,
    incorrectChars: incorrect,
    typedChars: correct + incorrect,
    durationSeconds: round1(seconds),
  };
}

/** Where to resume after an unfinished (timed) run: the start of the word the caret is in. */
export function resumeOffset(target: string, caret: number): number {
  if (caret >= target.length) return target.length;
  let i = caret;
  while (i > 0 && !/\s/.test(target[i - 1])) i--;
  return i;
}

export function keyLabel(key: string): string {
  if (key === " ") return "space";
  if (key === "\n") return "enter";
  return key;
}

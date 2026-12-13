import { describe, expect, it } from "vitest";
import { highlight } from "./highlight";
import { backspace, createTyping, endRun, resumeOffset, typeChar, typingStats } from "./typing";

const typeAll = (s: ReturnType<typeof createTyping>, text: string, t0 = 0) =>
  [...text].reduce((acc, ch, i) => typeChar(acc, ch, t0 + i * 100), s);

describe("typing engine", () => {
  it("tracks mistakes per expected key and finishes at the end", () => {
    const s = typeAll(createTyping("cat"), "cut");
    expect(s.input).toBe("cut");
    expect(s.errors).toBe(1);
    expect(s.keyErrors).toEqual({ a: 1 });
    expect(s.endedAt).not.toBeNull();
  });

  it("backspace removes characters but keeps the error count for accuracy", () => {
    let s = typeAll(createTyping("cat"), "cu");
    s = backspace(s);
    s = typeAll(s, "at", 1000);
    const stats = typingStats(s, s.endedAt!);
    expect(s.input).toBe("cat");
    expect(stats.correctChars).toBe(3);
    expect(stats.accuracy).toBe(75); // 4 keystrokes, 1 error
  });

  it("ctrl+backspace deletes the previous word", () => {
    const s = backspace(typeAll(createTyping("one two three"), "one two"), true);
    expect(s.input).toBe("one ");
  });

  it("skips indentation after Enter in code and removes it with the newline", () => {
    let s = createTyping("a {\n  b\n}", { autoIndent: true });
    s = typeAll(s, "a {\n");
    expect(s.input).toBe("a {\n  ");
    expect(backspace(s).input).toBe("a {");
    s = typeAll(s, "b\n}", 1000);
    const stats = typingStats(s, s.endedAt!);
    expect(stats.typedChars).toBe(7); // the two auto spaces don't count
  });

  it("computes wpm from correct characters over elapsed time", () => {
    let s = createTyping("aaaaa aaaaa");
    s = typeChar(s, "a", 0);
    s = endRun(typeAll(s, "aaaa aaaa", 1), 60_000);
    expect(typingStats(s, 60_000).wpm).toBe(2); // 10 correct chars in a minute
  });

  it("resumes timed runs at the start of the current word", () => {
    expect(resumeOffset("hello world", 8)).toBe(6);
    expect(resumeOffset("hello world", 0)).toBe(0);
  });
});

describe("highlight", () => {
  it("colours keywords, strings and JSX tags", () => {
    const src = 'const a = "x"; <div>';
    const types = highlight(src, "jsx");
    expect(types[0]).toBe("keyword");
    expect(types[src.indexOf('"')]).toBe("string");
    expect(types[src.indexOf("<")]).toBe("tag");
    expect(types).toHaveLength(src.length);
  });

  it("leaves unknown languages plain", () => {
    expect(new Set(highlight("anything", "plain"))).toEqual(new Set(["plain"]));
  });
});

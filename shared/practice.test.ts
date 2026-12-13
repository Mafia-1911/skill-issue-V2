import { describe, expect, it } from "vitest";
import { alignSentences, splitSentences } from "./sentences.ts";
import { diffSentences, similarityScore } from "./similarity.ts";
import { buildTypingTarget, chunkEnd, nextStart, parseVocab } from "./typing-target.ts";

describe("splitSentences", () => {
  it("splits at full stops, question and exclamation marks", () => {
    expect(splitSentences("I am here. Are you? Yes!")).toEqual(["I am here.", "Are you?", "Yes!"]);
  });

  it("keeps abbreviations, initials and decimals together", () => {
    expect(splitSentences("M. Dupont arrive. Il a 3.5 euros, e.g. this much.")).toEqual([
      "M. Dupont arrive.",
      "Il a 3.5 euros, e.g. this much.",
    ]);
    expect(splitSentences("J. K. Rowling wrote it. Then she rested.")).toEqual(["J. K. Rowling wrote it.", "Then she rested."]);
  });

  it("handles French spacing and guillemets", () => {
    expect(splitSentences("Comment ça va ? Très bien. Il dit : « Bonjour. » Puis il part.")).toEqual([
      "Comment ça va ?",
      "Très bien.",
      "Il dit : « Bonjour. »",
      "Puis il part.",
    ]);
  });

  it("splits paragraphs and joins wrapped lines", () => {
    expect(splitSentences("Title line\n\nFirst part\ncontinues here. Next.")).toEqual([
      "Title line",
      "First part continues here.",
      "Next.",
    ]);
  });

  it("does not split before a lower-case word", () => {
    expect(splitSentences("Wait... then go.")).toEqual(["Wait... then go."]);
  });
});

describe("alignSentences", () => {
  it("pads missing slots and merges extras into the last one", () => {
    expect(alignSentences(3, ["a", "b"])).toEqual(["a", "b", ""]);
    expect(alignSentences(2, ["a", "b", "c"])).toEqual(["a", "b c"]);
    expect(alignSentences(0, ["a"])).toEqual([]);
  });
});

describe("similarityScore", () => {
  it("is 100 for the same sentence, ignoring case and punctuation", () => {
    expect(similarityScore("je suis heureux", "Je suis heureux.")).toBe(100);
  });

  it("charges less for a missing accent than for a wrong word", () => {
    const accent = similarityScore("Il etait la", "Il était là")!;
    const wrong = similarityScore("Il chien la", "Il était là")!;
    expect(accent).toBeGreaterThan(wrong);
    expect(accent).toBeLessThan(100);
  });

  it("is 0 for an empty attempt and null without a reference", () => {
    expect(similarityScore("", "Bonjour")).toBe(0);
    expect(similarityScore("Bonjour", "")).toBeNull();
  });
});

describe("diffSentences", () => {
  it("marks wrong words in the attempt and missing ones in the reference", () => {
    const d = diffSentences("Le chien dort", "Le chat dort bien");
    expect(d.attempt.map((p) => p.status)).toEqual(["same", "wrong", "same"]);
    expect(d.reference.filter((p) => p.status === "missing").map((p) => p.text.trim())).toEqual(["chat", "bien"]);
  });
});

describe("typing targets", () => {
  it("parses pipe and block vocabulary formats", () => {
    expect(parseVocab("abate | to lessen | It abated.")).toEqual([{ word: "abate", meaning: "to lessen", examples: ["It abated."] }]);
    expect(parseVocab("rêver - to dream\nJe rêve.\n\napprendre\nto learn")).toEqual([
      { word: "rêver", meaning: "to dream", examples: ["Je rêve."] },
      { word: "apprendre", meaning: "to learn", examples: [] },
    ]);
  });

  it("normalises prose to typeable characters", () => {
    expect(buildTypingTarget("“Hello” — it’s  fine…", "text").target).toBe('"Hello" - it\'s fine...');
  });

  it("keeps code indentation but converts tabs and trims trailing space", () => {
    expect(buildTypingTarget("\nif (a) {\n\treturn 1;   \n}\n\n", "code").target).toBe("if (a) {\n  return 1;\n}");
  });

  it("chunks vocab per entry and resumes after the separator", () => {
    const t = buildTypingTarget("a | x\nb | y", "vocab");
    expect(t.target).toBe("a: x\nb: y");
    const end = chunkEnd(t, 0, "vocab");
    expect(t.target.slice(0, end)).toBe("a: x");
    expect(nextStart(t.target, end)).toBe(5);
  });
});

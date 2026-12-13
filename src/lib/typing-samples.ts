import type { TypingKind } from "@shared/types";

// Small starter texts, written for this app (no third-party word lists).
export const TYPING_SAMPLES: { title: string; kind: TypingKind; language: string; content: string }[] = [
  {
    title: "GRE words: starter set",
    kind: "vocab",
    language: "en",
    content: [
      "abate | to become less intense | The wind abated after midnight. | Her anger abated once she heard the full story. | Nothing could abate his curiosity.",
      "laconic | using very few words | His laconic reply ended the debate. | She was laconic in meetings but lively in writing. | The note was laconic: back soon.",
      "ephemeral | lasting a very short time | Trends on social media are often ephemeral. | The beauty of the blossoms is ephemeral. | Their fame proved ephemeral.",
      "obdurate | stubbornly refusing to change | The obdurate committee rejected every proposal. | He remained obdurate despite the evidence. | An obdurate stain resisted every cleaner.",
      "prodigal | spending money or resources wastefully | The prodigal heir spent his fortune in a year. | Prodigal use of water drained the reservoir. | She was prodigal with praise but careful with money.",
    ].join("\n"),
  },
  {
    title: "French: everyday verbs",
    kind: "vocab",
    language: "fr",
    content: [
      "s'épanouir | to flourish, to blossom | Elle s'épanouit dans son nouveau travail. | Les fleurs s'épanouissent au printemps.",
      "réussir | to succeed | Il a réussi son examen du premier coup. | Tu vas réussir, j'en suis sûr.",
      "se débrouiller | to manage, to get by | Je me débrouille bien en français. | Ne t'inquiète pas, on va se débrouiller.",
      "rêver | to dream | Elle rêve de voyager au Québec. | J'ai rêvé d'une maison près de la mer.",
      "apprendre | to learn | Nous apprenons le français depuis deux ans. | On apprend en faisant des erreurs.",
    ].join("\n"),
  },
  {
    title: "React: a counter hook",
    kind: "code",
    language: "jsx",
    content: `import { useState } from "react";

function useCounter(initial = 0) {
  const [count, setCount] = useState(initial);
  const increment = () => setCount((c) => c + 1);
  const reset = () => setCount(initial);
  return { count, increment, reset };
}

export function Counter() {
  const { count, increment, reset } = useCounter();
  return (
    <div className="counter">
      <p>You clicked {count} times</p>
      <button onClick={increment}>Add one</button>
      <button onClick={reset}>Reset</button>
    </div>
  );
}`,
  },
  {
    title: "CSS: a centered card",
    kind: "code",
    language: "css",
    content: `.card {
  display: grid;
  place-items: center;
  max-width: 32rem;
  margin: 2rem auto;
  padding: 1.5rem;
  border: 1px solid #2a2a33;
  border-radius: 6px;
}

.card:hover {
  border-color: #b9a3e8;
}

@media (max-width: 600px) {
  .card {
    margin: 1rem;
  }
}`,
  },
];

const CODE_EXT: Record<string, string> = {
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
  tsx: "jsx",
  ts: "typescript",
  html: "html",
  htm: "html",
  css: "css",
  json: "javascript",
};

/** Guess kind and language from an uploaded file's name. */
export function guessFromFilename(name: string): { kind: TypingKind; language?: string } {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (CODE_EXT[ext]) return { kind: "code", language: CODE_EXT[ext] };
  if (ext === "csv" || ext === "tsv") return { kind: "vocab" };
  return { kind: "text" };
}

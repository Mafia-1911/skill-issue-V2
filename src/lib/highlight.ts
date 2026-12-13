// A small syntax highlighter for the typing trainer's code mode. It only needs to
// colour characters by token type (not parse), so a few sticky regexes per
// language are enough and keep the bundle light.

export type TokenType = "plain" | "comment" | "keyword" | "string" | "number" | "tag" | "attr" | "function" | "property" | "punct";

/** Static Tailwind classes per token type (Tailwind 4 needs literal class names). */
export const TOKEN_CLASS: Record<TokenType, string> = {
  plain: "text-foreground",
  comment: "text-muted-foreground italic",
  keyword: "text-primary",
  string: "text-success",
  number: "text-warning",
  tag: "text-[oklch(0.8_0.13_20)]",
  attr: "text-info",
  function: "text-accent",
  property: "text-info",
  punct: "text-muted-foreground",
};

const JS_KEYWORDS = new Set(
  "const let var function return if else for while do switch case break continue new class extends import from export default async await try catch finally throw typeof instanceof in of this super null undefined true false void yield static get set interface type enum implements public private protected readonly as satisfies".split(
    " ",
  ),
);

interface Rule {
  re: RegExp;
  type: TokenType | ((m: RegExpExecArray, src: string) => TokenType);
}

const r = (source: string) => new RegExp(source, "y");

const JS: Rule[] = [
  { re: r(String.raw`\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)`), type: "comment" },
  { re: r(String.raw`"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|\x60(?:\\.|[^\x60\\])*\x60?`), type: "string" },
  { re: r(String.raw`<\/?[A-Za-z][\w.-]*`), type: "tag" }, // JSX
  { re: r(String.raw`\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?n?\b|\b0x[\da-f]+\b`), type: "number" },
  {
    re: r(String.raw`[A-Za-z_$][\w$]*`),
    type: (m, src) => {
      const word = m[0];
      if (JS_KEYWORDS.has(word)) return "keyword";
      const after = src.slice(m.index + word.length).match(/^\s*(.)/)?.[1];
      if (after === "(") return "function";
      if (src[m.index - 1] === ".") return "property";
      if (after === "=" && /<[^>]*$/.test(src.slice(Math.max(0, m.index - 200), m.index))) return "attr";
      return "plain";
    },
  },
  { re: r(String.raw`[{}()[\];,.<>=+\-*/%!&|?:~^@#]+`), type: "punct" },
];

const HTML: Rule[] = [
  { re: r(String.raw`<!--[\s\S]*?(?:-->|$)`), type: "comment" },
  { re: r(String.raw`<\/?[A-Za-z][\w:-]*|\/?>`), type: "tag" },
  { re: r(String.raw`"[^"\n]*"?|'[^'\n]*'?`), type: "string" },
  {
    re: r(String.raw`[A-Za-z_:][\w:.-]*(?==)`),
    type: "attr",
  },
  { re: r(String.raw`[=]`), type: "punct" },
];

const CSS: Rule[] = [
  { re: r(String.raw`\/\*[\s\S]*?(?:\*\/|$)`), type: "comment" },
  { re: r(String.raw`"[^"\n]*"?|'[^'\n]*'?`), type: "string" },
  { re: r(String.raw`@[\w-]+`), type: "keyword" },
  { re: r(String.raw`#[\da-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|rem|em|%|vh|vw|s|ms|deg|fr|ch)?`), type: "number" },
  { re: r(String.raw`[\w-]+(?=\s*:[^;{}]*[;}])`), type: "property" },
  { re: r(String.raw`[\w-]+(?=\()`), type: "function" },
  { re: r(String.raw`[.#]?[A-Za-z_][\w-]*`), type: (m, src) => (/\{[^}]*$/.test(src.slice(0, m.index)) ? "plain" : "tag") },
  { re: r(String.raw`[{}();:,>+~*]`), type: "punct" },
];

const RULES: Record<string, Rule[]> = { javascript: JS, jsx: JS, typescript: JS, html: HTML, css: CSS };

/** Token type for every character of `src` (same length as the string). */
export function highlight(src: string, language: string): TokenType[] {
  const out = new Array<TokenType>(src.length).fill("plain");
  const rules = RULES[language];
  if (!rules) return out;
  let i = 0;
  while (i < src.length) {
    let matched = false;
    for (const rule of rules) {
      rule.re.lastIndex = i;
      const m = rule.re.exec(src);
      if (!m || m[0].length === 0) continue;
      const type = typeof rule.type === "function" ? rule.type(m, src) : rule.type;
      out.fill(type, i, i + m[0].length);
      i += m[0].length;
      matched = true;
      break;
    }
    if (!matched) i++;
  }
  return out;
}

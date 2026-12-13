// "Generate translation" for the translation trainer. Five providers: two
// translation APIs (Google Cloud Translation, DeepL) and three LLMs (Gemini,
// Claude, ChatGPT). All take and return one string per sentence, so the
// reference stays aligned with the learner's sentences.

import { z } from "zod";
import { languageByCode, languageName } from "../../shared/languages.ts";
import { alignSentences } from "../../shared/sentences.ts";
import type { TranslationProviderId, TranslationProviderInfo } from "../../shared/types.ts";
import { env } from "../env.ts";
import { AiError, getAiProvider, parseJsonText } from "./provider.ts";

export const PROVIDER_IDS = ["google", "deepl", "openai", "claude", "gemini"] as const satisfies TranslationProviderId[];

const LABELS: Record<TranslationProviderId, string> = {
  google: "Google Translate",
  deepl: "DeepL",
  openai: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
};

function configured(id: TranslationProviderId): boolean {
  if (env.AI_PROVIDER === "mock") return true; // every provider answers with mock output
  switch (id) {
    case "google":
      return Boolean(env.GOOGLE_TRANSLATE_API_KEY);
    case "deepl":
      return Boolean(env.DEEPL_API_KEY);
    case "openai":
      return Boolean(env.OPENAI_API_KEY);
    case "claude":
      return Boolean(env.ANTHROPIC_API_KEY);
    case "gemini":
      return Boolean(env.GEMINI_API_KEY);
  }
}

export function translationProviders(): TranslationProviderInfo[] {
  return PROVIDER_IDS.map((id) => ({ id, label: LABELS[id], available: configured(id) }));
}

/** Why a provider can't translate this pair, or null when it can. */
export function unsupportedReason(id: TranslationProviderId, from: string, to: string): string | null {
  if (!configured(id)) return `${LABELS[id]} isn't set up on this server. Pick another provider.`;
  if (id === "deepl" && env.AI_PROVIDER !== "mock") {
    const missing = [from, to].find((code) => !languageByCode(code)?.deepl);
    if (missing) return `DeepL doesn't support ${languageName(missing)}. Pick another provider.`;
  }
  return null;
}

/** Groups sentences so each request stays well inside provider limits. */
export function batches(sentences: string[], maxChars = 4000, maxCount = 40): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  let size = 0;
  for (const s of sentences) {
    if (cur.length && (size + s.length > maxChars || cur.length >= maxCount)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(s);
    size += s.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

// ── HTTP helper with uniform error mapping ──────────────────────────────────

async function postJson(name: string, url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    if ((err as Error).name === "TimeoutError") throw new AiError(504, `${name} took too long to respond. Please try again.`);
    throw new AiError(502, `Could not reach ${name}.`);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error(`[translate] ${name} ${res.status}:`, detail.slice(0, 500));
    if (res.status === 429) throw new AiError(429, `${name} is rate-limited right now. Wait a moment and try again.`);
    if (res.status === 456) throw new AiError(503, `${name}'s translation quota is used up for now.`);
    if (res.status === 401 || res.status === 403) throw new AiError(502, `The server's ${name} API key was rejected.`);
    if (res.status === 404) throw new AiError(502, `${name} rejected the configured model. Check the server's model setting.`);
    throw new AiError(502, `${name} returned an error. Please try again.`);
  }
  return res.json();
}

// ── Translation APIs ────────────────────────────────────────────────────────

async function google(batch: string[], from: string, to: string): Promise<string[]> {
  const data = (await postJson(
    "Google Translate",
    "https://translation.googleapis.com/language/translate/v2",
    { "x-goog-api-key": env.GOOGLE_TRANSLATE_API_KEY! },
    { q: batch, source: languageByCode(from)?.google, target: languageByCode(to)?.google, format: "text" },
  )) as { data?: { translations?: { translatedText?: string }[] } };
  return (data.data?.translations ?? []).map((t) => t.translatedText ?? "");
}

async function deepl(batch: string[], from: string, to: string): Promise<string[]> {
  const key = env.DEEPL_API_KEY!;
  const host = key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com"; // free-tier keys end in :fx
  const target = languageByCode(to)!;
  const data = (await postJson(
    "DeepL",
    `${host}/v2/translate`,
    { Authorization: `DeepL-Auth-Key ${key}` },
    { text: batch, source_lang: languageByCode(from)?.deepl, target_lang: target.deeplTarget ?? target.deepl },
  )) as { translations?: { text?: string }[] };
  return (data.translations ?? []).map((t) => t.text ?? "");
}

// ── LLMs ────────────────────────────────────────────────────────────────────

const llmReply = z.object({ translations: z.array(z.string()) });

function prompts(batch: string[], from: string, to: string) {
  const source = languageName(from);
  const target = languageName(to);
  return {
    system:
      `You are a professional ${target} translator helping someone learn ${target}. ` +
      `Translate each ${source} sentence into natural, accurate ${target}. ` +
      "Return exactly one translation per input sentence, in the same order: never merge, split, skip or explain. " +
      `Keep names and numbers, and follow ${target} typographic conventions. ` +
      'Reply with JSON only, in the form {"translations": ["..."]}.',
    prompt: `Translate these ${batch.length} sentences:\n${JSON.stringify(batch)}`,
  };
}

async function claude(system: string, prompt: string): Promise<unknown> {
  const data = (await postJson(
    "Claude",
    "https://api.anthropic.com/v1/messages",
    { "x-api-key": env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
    { model: env.ANTHROPIC_MODEL, max_tokens: 8192, system, messages: [{ role: "user", content: prompt }] },
  )) as { content?: { type: string; text?: string }[] };
  const text = (data.content ?? []).map((b) => (b.type === "text" ? (b.text ?? "") : "")).join("");
  if (!text) throw new AiError(502, "Claude returned an empty response. Please try again.", true);
  return parseJsonText(text);
}

async function openai(system: string, prompt: string): Promise<unknown> {
  const data = (await postJson(
    "ChatGPT",
    "https://api.openai.com/v1/chat/completions",
    { Authorization: `Bearer ${env.OPENAI_API_KEY!}` },
    {
      model: env.OPENAI_MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
    },
  )) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content ?? "";
  if (!text) throw new AiError(502, "ChatGPT returned an empty response. Please try again.", true);
  return parseJsonText(text);
}

async function llm(id: "gemini" | "claude" | "openai", batch: string[], from: string, to: string): Promise<string[]> {
  const { system, prompt } = prompts(batch, from, to);
  const ask = () =>
    id === "claude"
      ? claude(system, prompt)
      : id === "openai"
        ? openai(system, prompt)
        : getAiProvider().generateJson({ task: "translation", system, prompt, temperature: 0.2 });

  // One retry when the reply is malformed or has the wrong number of sentences.
  for (let attempt = 1; ; attempt++) {
    try {
      const parsed = llmReply.safeParse(await ask());
      if (parsed.success && parsed.data.translations.length === batch.length) return parsed.data.translations;
      if (attempt >= 2) {
        if (parsed.success) return alignSentences(batch.length, parsed.data.translations);
        throw new AiError(502, "The AI returned a malformed translation. Please try again.");
      }
    } catch (err) {
      if (!(err instanceof AiError) || !err.retryable || attempt >= 2) throw err;
    }
  }
}

/** Translate sentences one-for-one. Callers check `unsupportedReason` first. */
export async function translateSentences(
  id: TranslationProviderId,
  sentences: string[],
  from: string,
  to: string,
): Promise<string[]> {
  const out: string[] = [];
  for (const batch of batches(sentences)) {
    let result: string[];
    if (env.AI_PROVIDER === "mock") {
      result = batch.map((s) => `[${to}] ${s}`);
    } else if (id === "google") {
      result = await google(batch, from, to);
    } else if (id === "deepl") {
      result = await deepl(batch, from, to);
    } else {
      result = await llm(id, batch, from, to);
    }
    out.push(...alignSentences(batch.length, result.map((s) => s.trim())));
  }
  return out;
}

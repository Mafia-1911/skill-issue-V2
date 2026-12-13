import { z } from "zod";
import { env } from "../env.ts";

export type AiTask = "skill_breakdown" | "weekly_plan" | "translation";

export interface JsonRequest {
  /** Which planner function is asking; lets the mock provider answer sensibly. */
  task: AiTask;
  system: string;
  prompt: string;
  temperature?: number;
}

export interface AiProvider {
  readonly name: string;
  /** Returns the model's reply parsed as JSON (not yet validated). */
  generateJson(req: JsonRequest): Promise<unknown>;
}

/** Error with a user-facing message and the HTTP status the API should return. */
export class AiError extends Error {
  readonly status: 429 | 502 | 503 | 504;
  /** True when asking the model again may succeed (malformed output). */
  readonly retryable: boolean;
  constructor(status: 429 | 502 | 503 | 504, message: string, retryable = false) {
    super(message);
    this.status = status;
    this.retryable = retryable;
  }
}

export function parseJsonText(text: string): unknown {
  // Models occasionally wrap JSON in ``` fences even when asked not to.
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  try {
    return JSON.parse((fenced ? fenced[1] : text).trim());
  } catch {
    throw new AiError(502, "The AI returned a malformed response. Please try again.", true);
  }
}

// ── Gemini (Google AI Studio API) ───────────────────────────────────────────
// Model ids change often: gemini-1.5-flash and gemini-2.0-flash used by the old
// edge function are both shut down. Set GEMINI_MODEL to move to a newer one.
class GeminiProvider implements AiProvider {
  readonly name = "gemini";

  async generateJson({ system, prompt, temperature = 0.7 }: JsonRequest): Promise<unknown> {
    if (!env.GEMINI_API_KEY) throw new AiError(503, "AI is not configured on the server (GEMINI_API_KEY is missing).");

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Header, not ?key= query param, so the key never lands in proxy/access logs.
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature, responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (err) {
      if ((err as Error).name === "TimeoutError") throw new AiError(504, "The AI took too long to respond. Please try again.");
      throw new AiError(502, "Could not reach the AI service.");
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error(`[ai] Gemini ${res.status}:`, detail.slice(0, 500));
      if (res.status === 429) throw new AiError(429, "The AI is rate-limited right now. Wait a moment and try again.");
      if (res.status === 401 || res.status === 403) throw new AiError(502, "The server's Gemini API key was rejected.");
      if (res.status === 404) throw new AiError(502, `Gemini model "${env.GEMINI_MODEL}" was not found. Update GEMINI_MODEL.`);
      throw new AiError(502, "The AI service returned an error. Please try again.");
    }

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    };
    if (data.promptFeedback?.blockReason) throw new AiError(502, "The AI declined this request. Try rephrasing your goal.");
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text) throw new AiError(502, "The AI returned an empty response. Please try again.", true);
    return parseJsonText(text);
  }
}

// ── Mock (AI_PROVIDER=mock) ─────────────────────────────────────────────────
// Deterministic output for local development and tests without an API key.
class MockProvider implements AiProvider {
  readonly name = "mock";

  async generateJson({ task, prompt }: JsonRequest): Promise<unknown> {
    if (task === "translation") {
      const sentences = z.array(z.string()).catch([]).parse(JSON.parse(prompt.slice(prompt.indexOf("["))));
      return { translations: sentences.map((s) => `[mock] ${s}`) };
    }
    if (task === "skill_breakdown") {
      return {
        skills: [
          { title: "Core Fundamentals", description: "Solidify the foundations this career is built on.", priority: 1 },
          { title: "Tooling & Workflow", description: "Get fluent with the everyday tools of the trade.", priority: 2 },
          { title: "Portfolio Project", description: "Build something real end-to-end and ship it.", priority: 2 },
          { title: "Advanced Topics", description: "Go deeper into the specialised areas of the field.", priority: 3 },
        ],
      };
    }
    // Pull the allowed dates and skill ids back out of the prompt.
    const dates = [...prompt.matchAll(/^- (\d{4}-\d{2}-\d{2}) \(/gm)].map((m) => m[1]);
    const skills = [...prompt.matchAll(/^- id=([0-9a-f-]{36}) /gm)].map((m) => m[1]);
    const weekdays = dates.filter((d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()));
    return {
      summary: "A balanced week mixing fundamentals with hands-on practice.",
      tasks: (weekdays.length ? weekdays : dates).map((date, i) => ({
        title: `Focused study block ${i + 1}`,
        description: "Work through one topic, then write a short summary of what you learned.",
        date,
        durationMinutes: 45,
        skillGoalId: skills.length ? skills[i % skills.length] : null,
      })),
    };
  }
}

let provider: AiProvider | undefined;
export function getAiProvider(): AiProvider {
  provider ??= env.AI_PROVIDER === "mock" ? new MockProvider() : new GeminiProvider();
  return provider;
}

/** For tests. */
export function setAiProvider(p: AiProvider | undefined): void {
  provider = p;
}

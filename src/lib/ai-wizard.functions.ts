import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createOpenAI } from "@ai-sdk/openai";
import { Output, streamText } from "ai";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const inputSchema = z.object({
  mode: z.enum(["fix", "modernize"]),
  language: z.string().min(1).max(40),
  code: z.string().min(1).max(20_000),
});

const resultSchema = z.object({
  code: z.string().describe("The full corrected or modernized source code, with no markdown fences"),
  notes: z.array(z.string()).max(12).describe("Short bullet notes describing each change made"),
});

const SYSTEM_PROMPT = `You are a master compilation engine and principal software engineer.
You receive source code, its programming language, and an operation: "fix" or "modernize".

For "fix": repair every syntax error, unbalanced delimiter, missing terminator, and obvious
compile-time problem while preserving the original logic and intent exactly.

For "modernize": first fix any syntax errors, then rewrite legacy constructs into idiomatic
modern equivalents for that language (e.g. var -> const/let, callbacks -> async/await,
string concat -> template literals, old ABAP -> 7.4+ inline declarations and string templates),
preserving behaviour.

Rules you must obey:
- Return ONLY the corrected or modernized code in the "code" field. Never wrap it in markdown
  backticks, never add explanations, greetings, or conversational filler inside the code.
- Keep the code complete and runnable; never truncate or use placeholders like "// rest unchanged".
- Put a short human-readable summary of each change in the "notes" array (max 12 items).`;

function buildUserPrompt(mode: "fix" | "modernize", language: string, code: string) {
  const operation = mode === "fix" ? "Fix Syntax Errors" : "Modernize Legacy Logic";
  return `Language: ${language}\nOperation: ${operation}\n\nSource code:\n${code}`;
}

const LOVABLE_AIG_RUN_ID_HEADER = "X-Lovable-AIG-Run-ID";

function createLovableAiGatewayRunIdFetch(initialRunId?: string) {
  let runId = initialRunId?.trim() || undefined;
  return {
    getRunId: () => runId,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (runId && !headers.has(LOVABLE_AIG_RUN_ID_HEADER)) headers.set(LOVABLE_AIG_RUN_ID_HEADER, runId);
      const response = await fetch(input, { ...init, headers });
      runId ??= response.headers.get(LOVABLE_AIG_RUN_ID_HEADER)?.trim() || undefined;
      return response;
    },
  };
}

// Simple per-user rate limit: 30 AI runs per hour (per server instance).
const hits = new Map<string, number[]>();
function rateLimited(userId: string) {
  const now = Date.now();
  const windowStart = now - 3_600_000;
  const list = (hits.get(userId) ?? []).filter((t) => t > windowStart);
  if (list.length >= 30) return true;
  list.push(now);
  hits.set(userId, list);
  return false;
}

function friendlyAiError(error: unknown): Error {
  const status = (error as { statusCode?: number; status?: number } | null)?.statusCode
    ?? (error as { status?: number } | null)?.status;
  if (status === 402 || status === 403) {
    return new Error("The AI service is temporarily unavailable (workspace credits or policy). Please try again later.");
  }
  if (status === 429) {
    return new Error("The AI service is busy right now. Please wait a moment and try again.");
  }
  return new Error("The AI engine could not process this code. Please try again.");
}

export const processCodeWithAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }) => {
    if (rateLimited(context.userId)) {
      throw new Error("You have reached the hourly AI limit. Please try again later.");
    }
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) throw new Error("AI is not configured on the server.");

    const runIdFetch = createLovableAiGatewayRunIdFetch();
    const openai = createOpenAI({
      baseURL: "https://ai.gateway.lovable.dev/v1",
      apiKey,
      headers: {
        "Lovable-API-Key": apiKey,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
      },
      fetch: runIdFetch.fetch,
    });

    try {
      const result = streamText({
        model: openai.responses("openai/gpt-6-astra"),
        output: Output.object({ schema: resultSchema }),
        system: SYSTEM_PROMPT,
        prompt: buildUserPrompt(data.mode, data.language, data.code),
        maxRetries: 0,
        providerOptions: {
          openai: {
            forceReasoning: true,
            reasoningEffort: "low",
            reasoningSummary: "auto",
            store: false,
            include: ["reasoning.encrypted_content"],
          },
        },
      });
      const output = await result.output;
      if (!output?.code?.trim()) throw new Error("empty");
      return { code: output.code, notes: output.notes ?? [] };
    } catch (error) {
      console.error("[ai-wizard] gateway call failed", error);
      throw friendlyAiError(error);
    }
  });

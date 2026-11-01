import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createOpenAI } from "@ai-sdk/openai";
import { Output, streamText } from "ai";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BLUEPRINTS = ["SAP SD Blueprint & BPD", "SAP MM Blueprint & BPD", "SAP SD-MM Integration Document"];

const inputSchema = z.object({
  mode: z.enum(["fix", "modernize"]),
  language: z.string().min(1).max(40),
  code: z.string().max(20_000),
  directives: z.string().max(4_000).optional().default(""),
});

const resultSchema = z.object({
  code: z.string().describe("The full corrected or modernized source code, with no markdown fences"),
  notes: z.array(z.string()).max(12).describe("Short bullet notes describing each change made"),
});

const blueprintSchema = z.object({
  mermaid: z.string().describe("A valid Mermaid 'flowchart TD' diagram of the process. No markdown fences. Quote node labels containing special characters."),
  overview: z.string().describe("Process Overview Narrative, 1-3 paragraphs"),
  steps: z.array(z.object({ step: z.string(), actor: z.string(), detail: z.string() })).describe("Sequential activity steps in order"),
  tcodes: z.array(z.object({ code: z.string(), description: z.string() })).describe("Mandatory standard SAP transaction codes"),
  masterData: z.array(z.object({ element: z.string(), purpose: z.string() })).describe("Master data elements, e.g. Material Master, Customer Master"),
  validation: z.array(z.string()).describe("Document validation criteria"),
  notes: z.array(z.string()).max(8),
});

const ENTERPRISE_DIRECTIVE = `You are an Elite Enterprise Solutions Architect. You must enforce 100% technical validation accuracy. Every generated step, table mapping, or T-code must align strictly with official standard SAP reference frameworks. Never simulate or hallucinate transaction shortcuts.`;

const CODE_PROMPT = `${ENTERPRISE_DIRECTIVE}
You are also a master compilation engine and principal software engineer.
You receive source code (or a request), its programming language, an operation ("fix" or "modernize"), and optional user directives.

For "fix": repair every syntax error, unbalanced delimiter, missing terminator, and obvious compile-time problem while preserving the original logic exactly.
For "modernize": fix syntax errors, then rewrite legacy constructs into idiomatic modern equivalents (e.g. old ABAP -> 7.4+ inline declarations and string templates), preserving behaviour.
If no source code is supplied, write new code that fulfils the user directives.

Rules:
- Follow the user directives when given, unless they conflict with technical accuracy.
- Return ONLY code in the "code" field. Never wrap it in markdown backticks or add conversational filler.
- Keep the code complete and runnable; never truncate.
- Put a short summary of each change in "notes" (max 12).`;

const BLUEPRINT_PROMPT = `${ENTERPRISE_DIRECTIVE}
You produce SAP business process blueprints. Given a module (SAP SD, SAP MM or SD-MM Integration), optional input material and optional user directives, return:
1. A Mermaid flowchart (flowchart TD) tracking system nodes and documents.
2. A Business Process Document: Process Overview Narrative, Sequential Activity Steps, Mandatory SAP T-Codes, Master Data Elements, and Document Validation Criteria.
Use only real standard SAP transaction codes (e.g. VA01, VL01N, VF01, ME21N, MIGO, MIRO). If unsure a T-code exists, omit it.`;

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
  const list = (hits.get(userId) ?? []).filter((t) => t > now - 3_600_000);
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
  if (status === 429) return new Error("The AI service is busy right now. Please wait a moment and try again.");
  return new Error("The AI engine could not process this request. Please try again.");
}

export type BlueprintResult = z.infer<typeof blueprintSchema>;

export const processCodeWithAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { assertAccess } = await import('./studio/service.server');
    const identity = await context.supabase.auth.getUser();
    if (identity.error || !identity.data.user) throw new Error('Sign in again.');
    await assertAccess(context.supabase, identity.data.user);
    const blueprint = BLUEPRINTS.includes(data.language);
    if (!data.code.trim() && !data.directives.trim() && !blueprint) {
      throw new Error("Paste some code or write a directive first.");
    }
    if (rateLimited(context.userId)) throw new Error("You have reached the hourly AI limit. Please try again later.");
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) throw new Error("AI is not configured on the server.");

    const runIdFetch = createLovableAiGatewayRunIdFetch();
    const openai = createOpenAI({
      baseURL: "https://ai.gateway.lovable.dev/v1",
      apiKey,
      headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
      fetch: runIdFetch.fetch,
    });
    const providerOptions = {
      openai: {
        forceReasoning: true,
        reasoningEffort: "low",
        reasoningSummary: "auto",
        store: false,
        include: ["reasoning.encrypted_content"],
      },
    };
    const operation = data.mode === "fix" ? "Fix Syntax Errors" : "Modernize Legacy Logic";
    const prompt = `${blueprint ? "Module" : "Language"}: ${data.language}\nOperation: ${operation}\n\nUser directives:\n${data.directives.trim() || "(none)"}\n\nSource / input material:\n${data.code.trim() || "(none)"}`;

    try {
      if (blueprint) {
        const result = streamText({
          model: openai.responses("openai/gpt-6-astra"),
          output: Output.object({ schema: blueprintSchema }),
          instructions: BLUEPRINT_PROMPT, prompt, maxRetries: 0, providerOptions,
        });
        const output = await result.output;
        if (!output?.mermaid?.trim()) throw new Error("empty");
        return { kind: "blueprint" as const, code: "", notes: output.notes ?? [], blueprint: output };
      }
      const result = streamText({
        model: openai.responses("openai/gpt-6-astra"),
        output: Output.object({ schema: resultSchema }),
        instructions: CODE_PROMPT, prompt, maxRetries: 0, providerOptions,
      });
      const output = await result.output;
      if (!output?.code?.trim()) throw new Error("empty");
      return { kind: "code" as const, code: output.code, notes: output.notes ?? [], blueprint: null };
    } catch (error) {
      console.error("[ai-wizard] gateway call failed", error);
      throw friendlyAiError(error);
    }
  });

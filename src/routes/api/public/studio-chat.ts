import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, validateUIMessages, type UIMessage } from "ai";
import { z } from "zod";
import { runSchema, assetSchema } from "@/lib/studio/schema";

export const Route = createFileRoute("/api/public/studio-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const {
          authenticateStudio,
          assertAccess,
          studioCall,
          errorResponse,
          StudioError,
          safeMessage,
        } = await import("@/lib/studio/service.server");
        try {
          const url = process.env["SUPABASE_URL"];
          const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
          const apiKey = process.env["LOVABLE_API_KEY"];
          if (!url || !key || !apiKey)
            throw new StudioError("Studio service is not configured.", 503);
          const { client, user } = await authenticateStudio(request, url, key);
          await assertAccess(client, user);
          const body = z
            .object({
              id: z.string().uuid(),
              language: runSchema.shape.language,
              mode: runSchema.shape.mode,
              messages: z.array(z.unknown()).min(1).max(100),
            })
            .parse(await request.json());
          const incoming = await validateUIMessages({ messages: body.messages });
          const last = incoming.at(-1);
          if (!last || last.role !== "user") throw new StudioError("Enter a request first.");
          const text = last.parts
            .filter((p) => p.type === "text")
            .map((p) => p.text)
            .join("\n");
          runSchema.parse({ language: body.language, mode: body.mode, input: text });
          const { data: thread, error } = await client
            .from("studio_threads")
            .select("messages")
            .eq("id", body.id)
            .eq("user_id", user.id)
            .single();
          if (error) throw new StudioError("Conversation is unavailable.", 404);
          const stored =
            Array.isArray(thread.messages) && thread.messages.length
              ? await validateUIMessages({ messages: thread.messages as unknown[] })
              : [];
          const messages: UIMessage[] = [...stored, last];
          if (JSON.stringify(messages).length > 350000)
            throw new StudioError("This conversation is full. Start a new workspace.");
          const save = await client
            .from("studio_threads")
            .update({
              messages: JSON.parse(JSON.stringify(messages)),
              language: body.language,
              title: text.slice(0, 64),
              updated_at: new Date().toISOString(),
            })
            .eq("id", body.id)
            .eq("user_id", user.id);
          if (save.error) throw new StudioError("Your message could not be saved.", 503);
          const modelMessages = await convertToModelMessages(
            messages.map((m) => ({ ...m, parts: m.parts.filter((p) => p.type === "text") })),
          );
          const call = await studioCall(request, apiKey, body.language, body.mode, modelMessages);
          const response = call.result.toUIMessageStreamResponse({
            originalMessages: messages,
            sendReasoning: true,
            onError: safeMessage,
            onFinish: async ({ messages: completed, isAborted }) => {
              if (isAborted) return;
              const outputText =
                completed
                  .at(-1)
                  ?.parts.filter((p) => p.type === "text")
                  .map((p) => p.text)
                  .join("") ?? "";
              const parsed = assetSchema.safeParse(JSON.parse(outputText || "{}"));
              if (!parsed.success)
                throw new Error(
                  "AI returned an invalid asset; your original message remains saved.",
                );
              const result = await client
                .from("studio_threads")
                .update({
                  messages: JSON.parse(JSON.stringify(completed)),
                  asset: JSON.parse(JSON.stringify(parsed.data)),
                  updated_at: new Date().toISOString(),
                })
                .eq("id", body.id)
                .eq("user_id", user.id);
              if (result.error)
                throw new Error("The generated result could not be saved. Copy it before leaving.");
            },
          });
          await call.gateway.waitForRunId();
          const failure = call.getUpstreamError();
          if (failure) {
            void response.body?.cancel();
            throw failure;
          }
          const { withLovableAiGatewayRunIdHeader } = await import("@/lib/studio/run-id.server.ts");
          return withLovableAiGatewayRunIdHeader(response, call.gateway, {
            "Cache-Control": "no-store",
          });
        } catch (error) {
          console.error(
            "[studio-chat]",
            error instanceof Error ? error.name + ": " + error.message : "Unknown failure",
          );
          return errorResponse(error);
        }
      },
    },
  },
});

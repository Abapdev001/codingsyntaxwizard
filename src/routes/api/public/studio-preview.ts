import { createFileRoute } from "@tanstack/react-router";
import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { runSchema } from "@/lib/studio/schema";

export const Route = createFileRoute("/api/public/studio-preview")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const existing = /(?:^|;\s*)csw_preview=([a-f0-9-]{36})(?:;|$)/.exec(
          request.headers.get("cookie") ?? "",
        )?.[1];
        const id = existing ?? crypto.randomUUID();
        return Response.json(
          { ready: true },
          {
            headers: {
              "Cache-Control": "no-store",
              ...(!existing
                ? {
                    "Set-Cookie": `csw_preview=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`,
                  }
                : {}),
            },
          },
        );
      },
      POST: async ({ request }) => {
        const { studioCall, errorResponse, StudioError, safeMessage } =
          await import("@/lib/studio/service.server");
        try {
          const origin = request.headers.get("origin");
          if (origin && origin !== new URL(request.url).origin)
            throw new StudioError("Invalid request origin.", 403);
          const visitor = /(?:^|;\s*)csw_preview=([a-f0-9-]{36})(?:;|$)/.exec(
            request.headers.get("cookie") ?? "",
          )?.[1];
          if (!visitor) throw new StudioError("Refresh to initialize your free preview.", 400);
          const body = await request.json();
          const input = body.messages
            ?.at(-1)
            ?.parts?.filter((p: { type: string }) => p.type === "text")
            .map((p: { text: string }) => p.text)
            .join("\n");
          const data = runSchema.parse({ ...body, input });
          if (data.language.startsWith("SAP"))
            throw new StudioError("Create an account to unlock SAP BPD modes.", 403);
          const apiKey = process.env["LOVABLE_API_KEY"];
          if (!apiKey) throw new StudioError("AI is not configured.", 503);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const claim = await supabaseAdmin
            .from("studio_preview_runs")
            .insert({ visitor_id: visitor });
          if (claim.error?.code === "23505")
            throw new StudioError(
              "Your free preview has been used. Create your account to continue.",
              403,
            );
          if (claim.error) throw new StudioError("Free preview access could not be verified.", 503);
          const call = await studioCall(request, apiKey, data.language, data.mode, [
            { role: "user", content: data.input },
          ]);
          const stream = createUIMessageStream({
            execute: async ({ writer }) => {
              writer.write({ type: "text-start", id: "preview" });
              writer.write({
                type: "text-delta",
                id: "preview",
                delta: "Processing your free preview…",
              });
              const asset = await call.result.output;
              if (!asset?.code?.trim()) throw new StudioError("The AI returned no output.");
              writer.write({
                type: "text-delta",
                id: "preview",
                delta: "\nPreview complete. Unlock Full Access to view your optimized output.",
              });
              writer.write({ type: "text-end", id: "preview" });
            },
            onError: safeMessage,
          });
          await call.gateway.waitForRunId();
          const failure = call.getUpstreamError();
          if (failure) throw failure;
          return createUIMessageStreamResponse({
            stream,
            headers: { "Cache-Control": "no-store" },
          });
        } catch (error) {
          return errorResponse(error);
        }
      },
    },
  },
});

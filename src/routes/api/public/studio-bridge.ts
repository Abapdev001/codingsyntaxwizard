import { createFileRoute } from "@tanstack/react-router";
import { runSchema } from "@/lib/studio/schema";

export const Route = createFileRoute("/api/public/studio-bridge")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { hashToken, studioCall, assertAccess, StudioError, errorResponse, safeMessage } =
          await import("@/lib/studio/service.server");
        try {
          const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
          if (!token || !/^csw_[a-f0-9]{64}$/.test(token))
            throw new StudioError("A valid bridge bearer key is required.", 401);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: record, error } = await supabaseAdmin
            .from("studio_bridge_tokens")
            .select("user_id")
            .eq("token_hash", await hashToken(token))
            .is("revoked_at", null)
            .maybeSingle();
          if (error || !record) throw new StudioError("Bridge key is invalid or revoked.", 401);
          const identity = await supabaseAdmin.auth.admin.getUserById(record.user_id);
          if (identity.error || !identity.data.user)
            throw new StudioError("Account is unavailable.", 401);
          await assertAccess(supabaseAdmin, identity.data.user);
          const data = runSchema.parse(await request.json());
          const apiKey = process.env["LOVABLE_API_KEY"];
          if (!apiKey) throw new StudioError("AI service is not configured.", 503);
          const call = await studioCall(request, apiKey, data.language, data.mode, [
            { role: "user", content: data.input },
          ]);
          const response = call.result.toUIMessageStreamResponse({
            sendReasoning: true,
            onError: safeMessage,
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
          return errorResponse(error);
        }
      },
    },
  },
});

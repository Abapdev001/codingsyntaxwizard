import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { studioLanguages } from "./schema";

export const listThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("studio_threads")
      .select("id,title,language,updated_at")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error("Conversations could not be loaded.");
    return data;
  });
export const loadThread = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: thread, error } = await context.supabase
      .from("studio_threads")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .single();
    if (error) throw new Error("This conversation is unavailable.");
    return thread;
  });
export const newThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ language: z.enum(studioLanguages).default("ABAP") }))
  .handler(async ({ data, context }) => {
    const { data: thread, error } = await context.supabase
      .from("studio_threads")
      .insert({ user_id: context.userId, language: data.language })
      .select("id")
      .single();
    if (error) throw new Error("Conversation could not be created.");
    return thread;
  });
export const clearThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("studio_threads")
      .update({
        messages: [],
        asset: null,
        title: "Untitled workspace",
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error("Workspace could not be cleared.");
    return { ok: true };
  });
export const accountAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.auth.getUser();
    if (error || !data.user) throw new Error("Sign in again.");
    const { getAccess } = await import("./service.server");
    return getAccess(context.supabase, data.user);
  });
export const deleteThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: deleted, error } = await context.supabase
      .from("studio_threads")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .select("id")
      .maybeSingle();
    if (error || !deleted) throw new Error("Conversation could not be deleted.");
    return { id: deleted.id };
  });
export const issueBridgeToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.auth.getUser();
    if (error || !data.user) throw new Error("Sign in again.");
    const { assertAccess, hashToken } = await import("./service.server");
    await assertAccess(context.supabase, data.user);
    const token = `csw_${Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const revoked = await supabaseAdmin
      .from("studio_bridge_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("user_id", context.userId)
      .is("revoked_at", null);
    if (revoked.error) throw new Error("Previous bridge keys could not be revoked.");
    const saved = await supabaseAdmin
      .from("studio_bridge_tokens")
      .insert({ user_id: context.userId, token_hash: await hashToken(token) });
    if (saved.error) throw new Error("Bridge key could not be created.");
    return { token };
  });
export const revokeBridgeTokens = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase
      .from("studio_bridge_tokens")
      .delete()
      .eq("user_id", context.userId);
    if (error) throw new Error("Bridge keys could not be revoked.");
    return { ok: true };
  });

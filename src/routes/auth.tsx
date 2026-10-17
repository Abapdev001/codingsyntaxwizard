import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Wand2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Coding Syntax Wizard" },
      { name: "description", content: "Sign in or start your 3-day free trial of Coding Syntax Wizard." },
      { property: "og:title", content: "Sign in — Coding Syntax Wizard" },
      { property: "og:description", content: "Start your 3-day free trial." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard" });
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      if (s) navigate({ to: "/dashboard" });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: `${window.location.origin}/dashboard` },
        });
        if (error) throw error;
        if (!data.session) toast.success("Check your email to confirm your account.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (r.error) toast.error(String(r.error.message ?? r.error));
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-grid px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-panel p-8">
        <div className="flex items-center gap-2 font-mono font-semibold">
          <Wand2 className="h-5 w-5 text-primary" /> syntax<span className="text-neon">.wizard</span>
        </div>
        <h1 className="mt-6 text-2xl font-bold">{mode === "up" ? "Start your free trial" : "Welcome back"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{mode === "up" ? "3 days, full access." : "Sign in to your dashboard."}</p>
        <button onClick={google} className="mt-6 w-full rounded-md border border-border bg-card py-2.5 text-sm font-medium hover:bg-accent">
          Continue with Google
        </button>
        <div className="my-4 text-center font-mono text-xs text-muted-foreground">— or —</div>
        <form onSubmit={submit} className="space-y-3">
          <input type="email" required placeholder="you@company.dev" value={email} onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-input bg-editor px-3 py-2.5 text-sm outline-none focus:border-primary" />
          <input type="password" required minLength={6} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-input bg-editor px-3 py-2.5 text-sm outline-none focus:border-primary" />
          <button disabled={busy} className="w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground glow-primary disabled:opacity-60">
            {busy ? "…" : mode === "up" ? "Create account" : "Sign in"}
          </button>
        </form>
        <button onClick={() => setMode(mode === "up" ? "in" : "up")} className="mt-4 w-full text-center text-sm text-muted-foreground hover:text-foreground">
          {mode === "up" ? "Already have an account? Sign in" : "New here? Start free trial"}
        </button>
      </div>
    </div>
  );
}

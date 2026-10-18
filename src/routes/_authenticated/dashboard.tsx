import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Wand2, Bug, Sparkles, Save, Search, PanelLeftClose, PanelLeftOpen, LogOut, Lock, Check, FileCode2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { LANGUAGES, PAYSTACK_URL, processCode, trialState, type Language, type WizardMode } from "@/lib/code-wizard";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Coding Syntax Wizard" },
      { name: "description", content: "Fix, modernize and save your code snippets." },
      { property: "og:title", content: "Dashboard — Coding Syntax Wizard" },
      { property: "og:description", content: "Your coding workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

type Snippet = { id: string; title: string; language: string; original_code: string; optimized_code: string; created_at: string };
type Profile = { status: string; trial_end_date: string };

function openPaystack() {
  window.open(PAYSTACK_URL, "_blank", "noopener,noreferrer");
}

function Dashboard() {
  const navigate = useNavigate();
  const { user } = Route.useRouteContext();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [now, setNow] = useState(Date.now());
  const [language, setLanguage] = useState<Language>("JavaScript");
  const [original, setOriginal] = useState("");
  const [optimized, setOptimized] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState<WizardMode | null>(null);
  const [snippets, setSnippets] = useState<Snippet[]>([]);
  const [query, setQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const loadSnippets = useCallback(async () => {
    const { data } = await supabase.from("snippets").select("*").order("created_at", { ascending: false });
    setSnippets((data as Snippet[]) ?? []);
  }, []);

  useEffect(() => {
    supabase.from("profiles").select("status, trial_end_date").eq("id", user.id).maybeSingle()
      .then(({ data }) => setProfile(data as Profile | null));
    loadSnippets();
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, [user.id, loadSnippets]);

  const trial = trialState(profile?.trial_end_date ?? null, profile?.status ?? null, now);
  const filtered = useMemo(
    () => snippets.filter((s) => s.title.toLowerCase().includes(query.toLowerCase())),
    [snippets, query],
  );

  async function run(mode: WizardMode) {
    if (!original.trim()) return toast.error("Paste some code first.");
    setBusy(mode);
    try {
      const r = await processCode(mode, language, original);
      setOptimized(r.code);
      setNotes(r.notes);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!original.trim()) return toast.error("Nothing to save yet.");
    const title = window.prompt("Snippet title", `${language} snippet`);
    if (!title) return;
    const { error } = await supabase.from("snippets").insert({
      user_id: user.id, title, language, original_code: original, optimized_code: optimized,
    });
    if (error) return toast.error(error.message);
    toast.success("Saved to vault");
    loadSnippets();
  }

  function load(s: Snippet) {
    setLanguage((LANGUAGES as readonly string[]).includes(s.language) ? (s.language as Language) : "JavaScript");
    setOriginal(s.original_code);
    setOptimized(s.optimized_code);
    setNotes([]);
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-background">
      {profile && !trial.expired && profile.status === "trialing" && (
        <div className="flex items-center justify-center gap-3 border-b border-border bg-panel px-4 py-2 text-sm">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          <span>Free Trial Active: <span className="font-mono text-primary">{trial.hoursLeft}</span> hours remaining.</span>
          <button onClick={openPaystack} className="font-semibold text-neon hover:underline">Upgrade to Premium</button>
        </div>
      )}

      <header className="flex items-center justify-between border-b border-border bg-panel px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button onClick={() => setSidebarOpen((o) => !o)} className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Toggle vault">
            {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>
          <div className="flex items-center gap-2 font-mono text-sm font-semibold">
            <Wand2 className="h-4 w-4 text-primary" /> Coding Syntax <span className="text-neon">Wizard</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden font-mono text-xs text-muted-foreground sm:inline">{user.email}</span>
          <button onClick={signOut} className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {sidebarOpen && (
          <aside className="flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
            <div className="px-3 pb-2 pt-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Code Vault</div>
            <div className="px-3 pb-3">
              <div className="flex items-center gap-2 rounded-md border border-input bg-editor px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search snippets"
                  className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-1.5 pb-3">
              {filtered.length === 0 && <p className="px-3 py-4 text-xs text-muted-foreground">No snippets yet.</p>}
              {filtered.map((s) => (
                <button key={s.id} onClick={() => load(s)}
                  className="flex w-full items-start gap-2 rounded px-2.5 py-2 text-left text-sm hover:bg-sidebar-accent">
                  <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="block truncate">{s.title}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{s.language}</span>
                  </span>
                </button>
              ))}
            </div>
          </aside>
        )}

        <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <label className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Language</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}
              className="rounded-md border border-input bg-card px-3 py-2 font-mono text-sm outline-none focus:border-primary">
              {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>

          <div className="grid min-h-[420px] flex-1 gap-4 lg:grid-cols-2">
            <EditorPane title="Original Code" value={original} onChange={setOriginal} placeholder={`// Paste your ${language} code here`} />
            <div className="relative flex min-h-[420px] flex-col">
              <EditorPane title="Optimized / Fixed Code" value={optimized} onChange={setOptimized} placeholder="// Output appears here" accent />
              {busy && (
                <div className="pointer-events-none absolute inset-0 top-9 overflow-hidden rounded-b-lg">
                  <div className="absolute inset-x-0 top-0 h-[10%] scan-beam animate-scan" />
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-primary/40 bg-panel/90 px-4 py-1.5 font-mono text-xs text-primary glow-primary">
                    {busy === "fix" ? "Scanning for syntax errors…" : "Modernizing structures…"}
                  </div>
                </div>
              )}
            </div>
          </div>

          {notes.length > 0 && (
            <div className="rounded-md border border-border bg-panel px-4 py-3 font-mono text-xs text-muted-foreground">
              {notes.map((n) => <div key={n}><span className="text-primary">✓</span> {n}</div>)}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button onClick={() => run("fix")} disabled={!!busy}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2.5 font-semibold text-primary-foreground glow-primary transition hover:brightness-110 disabled:opacity-60">
              <Bug className="h-4 w-4" /> Fix Syntax Errors
            </button>
            <button onClick={() => run("modernize")} disabled={!!busy}
              className="inline-flex items-center gap-2 rounded-md bg-neon px-5 py-2.5 font-semibold text-neon-foreground glow-neon transition hover:brightness-110 disabled:opacity-60">
              <Sparkles className="h-4 w-4" /> Modernize Legacy Code
            </button>
            <button onClick={save}
              className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-5 py-2.5 font-semibold hover:bg-accent">
              <Save className="h-4 w-4" /> Save to Vault
            </button>
          </div>
        </main>
      </div>

      {trial.expired && <Paywall />}
    </div>
  );
}

function EditorPane({ title, value, onChange, placeholder, accent }: {
  title: string; value: string; onChange: (v: string) => void; placeholder: string; accent?: boolean;
}) {
  const lines = Math.max(value.split("\n").length, 20);
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-editor">
      <div className="flex h-9 items-center gap-2 border-b border-border bg-panel px-3 font-mono text-xs text-muted-foreground">
        <span className={`h-2 w-2 rounded-full ${accent ? "bg-neon" : "bg-primary"}`} /> {title}
      </div>
      <div className="flex min-h-0 flex-1 overflow-auto">
        <div className="select-none py-3 pl-3 pr-2 text-right font-mono text-xs leading-6 text-gutter">
          {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
        </div>
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck={false}
          className="min-h-full flex-1 resize-none bg-transparent py-3 pr-3 font-mono text-sm leading-6 outline-none placeholder:text-gutter"
          style={{ height: `${lines * 24 + 24}px` }} />
      </div>
    </div>
  );
}

function Paywall() {
  const perks = ["Unlimited AI Bug Fixes", "Legacy Code Modernizer", "Multi-Language Support", "Unlimited Cloud Vault Storage"];
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/60 p-4 backdrop-blur-xl">
      <div className="w-full max-w-md rounded-2xl border border-neon/40 bg-panel p-8 text-center glow-neon">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-neon/15">
          <Lock className="h-6 w-6 text-neon" />
        </div>
        <h2 className="mt-5 text-2xl font-bold">Your 3-Day Free Trial Has Ended</h2>
        <p className="mt-4 font-mono text-3xl font-bold text-primary">₦20,000<span className="text-base text-muted-foreground"> / month</span></p>
        <ul className="mt-6 space-y-2.5 text-left">
          {perks.map((p) => (
            <li key={p} className="flex items-center gap-3 text-sm">
              <Check className="h-4 w-4 text-primary" /> {p}
            </li>
          ))}
        </ul>
        <button onClick={openPaystack}
          className="mt-8 w-full rounded-md bg-primary py-3 font-semibold text-primary-foreground glow-primary hover:brightness-110">
          Unlock Premium Access via Paystack
        </button>
      </div>
    </div>
  );
}

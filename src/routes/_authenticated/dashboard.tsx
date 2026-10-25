import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Wand2, Bug, Sparkles, FolderPlus, Search, PanelLeftClose, PanelLeftOpen, LogOut, Lock, Check,
  FileCode2, Folder, ChevronDown, ChevronRight, Crown, LifeBuoy, X, Send, Eraser,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { BlueprintView } from "@/components/BlueprintView";
import {
  ABAP_SAMPLE, FOLDERS, LANGUAGES, isBlueprint, PAYSTACK_URL, trialState, type Language, type WizardMode,
} from "@/lib/code-wizard";
import { processCodeWithAi, type BlueprintResult } from "@/lib/ai-wizard.functions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Workbench — Coding Syntax Wizard" },
      { name: "description", content: "Fix, modernize and organise your code snippets into folders." },
      { property: "og:title", content: "Workbench — Coding Syntax Wizard" },
      { property: "og:description", content: "Your coding workbench." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

type Snippet = {
  id: string; title: string; folder_name: string; language: string;
  original_code: string; optimized_code: string; created_at: string;
};
type Profile = { status: string; trial_end_date: string };

function openPaystack() {
  window.open(PAYSTACK_URL, "_blank", "noopener,noreferrer");
}

function speakGreeting() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const say = () => {
    const u = new SpeechSynthesisUtterance("Welcome back, developer. What can I help you with today?");
    const voices = window.speechSynthesis.getVoices();
    const male = voices.find((v) => /en/i.test(v.lang) && /(male|daniel|david|alex|fred|guy|george|james|google uk english male)/i.test(v.name))
      ?? voices.find((v) => /en/i.test(v.lang));
    if (male) u.voice = male;
    u.rate = 0.98; u.pitch = 0.85;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };
  if (window.speechSynthesis.getVoices().length) say();
  else window.speechSynthesis.addEventListener("voiceschanged", say, { once: true });
}

function Dashboard() {
  const navigate = useNavigate();
  const { user } = Route.useRouteContext();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [now, setNow] = useState(Date.now());
  const [language, setLanguage] = useState<Language>("ABAP");
  const [original, setOriginal] = useState("");
  const [optimized, setOptimized] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [directives, setDirectives] = useState("");
  const [blueprint, setBlueprint] = useState<BlueprintResult | null>(null);
  const [busy, setBusy] = useState<WizardMode | null>(null);
  const [snippets, setSnippets] = useState<Snippet[]>([]);
  const [query, setQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [saveOpen, setSaveOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);

  const loadSnippets = useCallback(async () => {
    const { data } = await supabase.from("snippets").select("*").order("created_at", { ascending: false });
    setSnippets((data as Snippet[]) ?? []);
  }, []);

  useEffect(() => {
    supabase.from("profiles").select("status, trial_end_date").eq("id", user.id).maybeSingle()
      .then(({ data }) => setProfile(data as Profile | null));
    void loadSnippets();
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, [user.id, loadSnippets]);

  useEffect(() => {
    // Voice greeting: browsers may block audio until the first click, so retry once on interaction.
    speakGreeting();
    const once = () => { if (!window.speechSynthesis.speaking) speakGreeting(); };
    window.addEventListener("pointerdown", once, { once: true });
    const key = `csw-tour-done-${user.id}`;
    if (!localStorage.getItem(key)) setTourStep(0);
    return () => window.removeEventListener("pointerdown", once);
  }, [user.id]);

  function endTour() {
    localStorage.setItem(`csw-tour-done-${user.id}`, "1");
    setTourStep(null);
  }

  const trial = trialState(profile?.trial_end_date ?? null, profile?.status ?? null, now, user.email);
  const isTrialing = profile?.status === "trialing" && Number.isFinite(trial.hoursLeft);

  const grouped = useMemo(() => {
    const map = new Map<string, Snippet[]>();
    FOLDERS.forEach((f) => map.set(f, []));
    snippets
      .filter((s) => s.title.toLowerCase().includes(query.toLowerCase()))
      .forEach((s) => map.set(s.folder_name, [...(map.get(s.folder_name) ?? []), s]));
    return [...map.entries()];
  }, [snippets, query]);

  async function run(mode: WizardMode) {
    const bp = isBlueprint(language);
    let src = original;
    if (!src.trim() && !directives.trim() && !bp) {
      if (language !== "ABAP") { toast.error("Paste some code or write a directive first."); return; }
      src = ABAP_SAMPLE; setOriginal(src);
    }
    setBusy(mode);
    try {
      const r = await processCodeWithAi({ data: { mode, language, code: src, directives } });
      if (r.blueprint) { setBlueprint(r.blueprint); setOptimized(r.blueprint.mermaid); }
      else setOptimized(r.code);
      setNotes(r.notes);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The AI engine failed. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  function clearWorkspace() {
    setOriginal(""); setDirectives(""); setOptimized(""); setNotes([]); setBlueprint(null);
    speakGreeting();
  }

  async function save(title: string, folder: string) {
    const { error } = await supabase.from("snippets").insert({
      user_id: user.id, title, folder_name: folder, language,
      original_code: original, optimized_code: optimized,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Saved to “${folder}”`);
    setSaveOpen(false);
    void loadSnippets();
  }

  function load(s: Snippet) {
    setLanguage((LANGUAGES as readonly string[]).includes(s.language) ? (s.language as Language) : "ABAP");
    setOriginal(s.original_code);
    setOptimized(s.optimized_code);
    setNotes([]);
    setBlueprint(null);
  }

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  const hl = (step: number) => (tourStep === step ? "relative z-[60] ring-2 ring-primary ring-offset-4 ring-offset-background rounded-lg" : "");

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 bg-cosmic" />

      <div className="relative z-10 flex h-full flex-col">
        {isTrialing && !trial.expired && (
          <div className="glass flex items-center justify-center gap-3 border-x-0 border-t-0 px-4 py-2 text-sm">
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
            <span>Free Trial Active: <span className="font-mono text-primary">{trial.hoursLeft}</span> hours remaining.</span>
            <button onClick={openPaystack} className="font-semibold text-neon hover:underline">Upgrade to Premium</button>
          </div>
        )}

        <header className="glass flex flex-wrap items-center justify-between gap-3 border-x-0 border-t-0 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen((o) => !o)} className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Toggle folders">
              {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </button>
            <div className="flex items-center gap-2 font-mono text-sm font-semibold">
              <Wand2 className="h-4 w-4 text-primary" /> Coding Syntax <span className="text-neon">Wizard</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className={`flex items-center gap-2 ${hl(0)}`}>
              <select value={language} onChange={(e) => setLanguage(e.target.value as Language)} aria-label="Language"
                className="rounded-md border border-input bg-card px-3 py-1.5 font-mono text-sm outline-none focus:border-primary">
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <button onClick={openPaystack}
              className="inline-flex items-center gap-1.5 rounded-md bg-neon px-3.5 py-1.5 text-sm font-semibold text-neon-foreground glow-neon hover:brightness-110">
              <Crown className="h-4 w-4" /> {trial.hoursLeft === Infinity ? "Premium" : "Subscription"}
            </button>
            <span className="hidden font-mono text-xs text-muted-foreground lg:inline">{user.email}</span>
            <button onClick={signOut} className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          {sidebarOpen && (
            <aside className="glass flex w-64 shrink-0 flex-col border-y-0 border-l-0">
              <div className="px-3 pb-2 pt-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Cloud Folders</div>
              <div className="px-3 pb-3">
                <div className="flex items-center gap-2 rounded-md border border-input bg-editor/70 px-2.5 py-1.5">
                  <Search className="h-3.5 w-3.5 text-muted-foreground" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search snippets"
                    className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-1.5 pb-3">
                {grouped.map(([folder, items]) => (
                  <div key={folder} className="mb-1">
                    <button onClick={() => setCollapsed((c) => ({ ...c, [folder]: !c[folder] }))}
                      className="flex w-full items-center gap-1.5 rounded px-2 py-1.5 text-left text-sm font-medium hover:bg-sidebar-accent">
                      {collapsed[folder] ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      <Folder className="h-4 w-4 text-neon" />
                      <span className="flex-1 truncate">{folder}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{items.length}</span>
                    </button>
                    {!collapsed[folder] && items.map((s) => (
                      <button key={s.id} onClick={() => load(s)}
                        className="ml-4 flex w-[calc(100%-1rem)] items-start gap-2 rounded px-2.5 py-1.5 text-left text-sm hover:bg-sidebar-accent">
                        <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span className="min-w-0">
                          <span className="block truncate">{s.title}</span>
                          <span className="font-mono text-[11px] text-muted-foreground">{s.language}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </aside>
          )}

          <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
            <div className="grid min-h-[440px] flex-1 gap-4 lg:grid-cols-2">
              <div className={`flex min-h-[440px] flex-col ${hl(1)}`}>
                <EditorPane title="Original Source Code Input" value={original} onChange={setOriginal}
                  placeholder={language === "ABAP" ? ABAP_SAMPLE : `// Paste your ${language} code or notes here`}
                  action={<button onClick={clearWorkspace} className="inline-flex items-center gap-1.5 rounded border border-neon/60 px-2.5 py-1 font-semibold text-neon hover:bg-neon hover:text-neon-foreground"><Eraser className="h-3.5 w-3.5" /> Clear Workspace</button>} />
                <label className="mt-3 block font-mono text-xs text-muted-foreground" htmlFor="directives">Custom AI Directives / Prompts (Optional)</label>
                <textarea id="directives" value={directives} onChange={(e) => setDirectives(e.target.value)} rows={3} maxLength={4000}
                  placeholder="e.g., 'Write a custom ABAP report to fetch sales data' or 'Focus strictly on standard SAP SD field mappings without custom enhancements'."
                  className="glass mt-1.5 w-full resize-y rounded-lg px-3 py-2 text-sm outline-none placeholder:text-gutter focus:glow-cyan" />
              </div>
              <div className="relative flex min-h-[440px] flex-col">
                {isBlueprint(language)
                  ? <BlueprintView data={blueprint} />
                  : <EditorPane title="Optimized Output Sandbox" value={optimized} onChange={setOptimized} placeholder="// Optimized code appears here" accent />}
                {busy && (
                  <div className="pointer-events-none absolute inset-0 top-9 overflow-hidden rounded-b-lg">
                    <div className="absolute inset-x-0 top-0 h-[10%] scan-beam animate-scan" />
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-primary/40 bg-panel/90 px-4 py-1.5 font-mono text-xs text-primary glow-primary">
                      {busy === "fix" ? "Scanning for syntax errors…" : "Modernizing legacy logic…"}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {notes.length > 0 && (
              <div className="glass rounded-md px-4 py-3 font-mono text-xs text-muted-foreground">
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
                <Sparkles className="h-4 w-4" /> Modernize Legacy Logic
              </button>
              <button onClick={() => (original.trim() ? setSaveOpen(true) : toast.error("Nothing to save yet."))}
                className={`glass inline-flex items-center gap-2 rounded-md px-5 py-2.5 font-semibold hover:bg-accent ${hl(2)}`}>
                <FolderPlus className="h-4 w-4" /> Save to Folder
              </button>
            </div>
          </main>
        </div>
      </div>

      <button onClick={() => setHelpOpen(true)}
        className="glass absolute bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold hover:bg-accent">
        <LifeBuoy className="h-4 w-4 text-primary" /> Help
      </button>

      {saveOpen && <SaveDialog language={language} onClose={() => setSaveOpen(false)} onSave={save} existing={grouped.map(([f]) => f)} />}
      {helpOpen && <HelpPanel userId={user.id} email={user.email ?? ""} onClose={() => setHelpOpen(false)} />}
      {tourStep !== null && !trial.expired && <Tour step={tourStep} onNext={() => (tourStep >= 2 ? endTour() : setTourStep(tourStep + 1))} onSkip={endTour} />}
      {trial.expired && <Paywall />}
    </div>
  );
}

function EditorPane({ title, value, onChange, placeholder, accent, action }: {
  title: string; value: string; onChange: (v: string) => void; placeholder: string; accent?: boolean; action?: React.ReactNode;
}) {
  const lines = Math.max(value.split("\n").length, placeholder.split("\n").length, 20);
  return (
    <div className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg">
      <div className="flex h-10 items-center gap-2 border-b border-border/60 px-3 font-mono text-xs text-muted-foreground">
        <span className={`h-2 w-2 rounded-full ${accent ? "bg-neon" : "bg-primary"}`} /> <span className="flex-1">{title}</span>{action}
      </div>
      <div className="flex min-h-0 flex-1 overflow-auto bg-editor/60">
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

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-[70] flex items-center justify-center bg-background/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="glass w-full max-w-md rounded-xl p-6" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

function SaveDialog({ language, existing, onClose, onSave }: {
  language: string; existing: string[]; onClose: () => void; onSave: (t: string, f: string) => void;
}) {
  const [title, setTitle] = useState(`${language} snippet`);
  const [folder, setFolder] = useState("General");
  return (
    <Modal onClose={onClose}>
      <h3 className="text-lg font-semibold">Save to Folder</h3>
      <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (title.trim() && folder.trim()) onSave(title.trim(), folder.trim()); }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" maxLength={120}
          className="w-full rounded-md border border-input bg-editor px-3 py-2 text-sm outline-none focus:border-primary" />
        <input value={folder} onChange={(e) => setFolder(e.target.value)} list="folders" placeholder="Folder name" maxLength={60}
          className="w-full rounded-md border border-input bg-editor px-3 py-2 text-sm outline-none focus:border-primary" />
        <datalist id="folders">{existing.map((f) => <option key={f} value={f} />)}</datalist>
        <div className="flex flex-wrap gap-2">
          {existing.map((f) => (
            <button type="button" key={f} onClick={() => setFolder(f)}
              className={`rounded-full border px-3 py-1 text-xs ${folder === f ? "border-primary text-primary" : "border-border text-muted-foreground"}`}>{f}</button>
          ))}
        </div>
        <button className="w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground glow-primary">Save</button>
      </form>
    </Modal>
  );
}

function HelpPanel({ userId, email, onClose }: { userId: string; email: string; onClose: () => void }) {
  const [msg, setMsg] = useState("");
  const [sending, setSending] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!msg.trim()) return;
    setSending(true);
    const { error } = await supabase.from("support_messages").insert({ user_id: userId, email, message: msg.trim().slice(0, 5000) });
    setSending(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Message sent to the help desk");
    onClose();
  }
  return (
    <div className="glass absolute bottom-20 right-5 z-[70] w-[min(380px,calc(100vw-2.5rem))] rounded-xl p-5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-semibold"><LifeBuoy className="h-4 w-4 text-primary" /> Help Desk</h3>
        <button onClick={onClose} aria-label="Close" className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
      </div>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={5} maxLength={5000} placeholder="Describe your question…"
          className="w-full resize-none rounded-md border border-input bg-editor px-3 py-2 text-sm outline-none focus:border-primary" />
        <button disabled={sending} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          <Send className="h-4 w-4" /> {sending ? "Sending…" : "Submit"}
        </button>
      </form>
    </div>
  );
}

function Tour({ step, onNext, onSkip }: { step: number; onNext: () => void; onSkip: () => void }) {
  const steps = [
    { t: "1. Choose your language", d: "Pick ABAP, Python, JavaScript and more from the selector in the top bar." },
    { t: "2. Paste broken source code", d: "Drop your code into the Original Source Code Input editor on the left." },
    { t: "3. Save to cloud folders", d: "Use Save to Folder to file optimized versions into your own folders." },
  ];
  const s = steps[step] ?? steps[0]!;
  return (
    <>
      <div className="absolute inset-0 z-50 bg-background/70" />
      <div className="glass absolute bottom-24 left-1/2 z-[65] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 rounded-xl p-5">
        <div className="font-mono text-[11px] uppercase tracking-widest text-primary">Quick tour · {step + 1}/3</div>
        <h3 className="mt-2 text-lg font-semibold">{s.t}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{s.d}</p>
        <div className="mt-4 flex justify-between">
          <button onClick={onSkip} className="text-sm text-muted-foreground hover:text-foreground">Skip</button>
          <button onClick={onNext} className="rounded-md bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">{step >= 2 ? "Finish" : "Next"}</button>
        </div>
      </div>
    </>
  );
}

function Paywall() {
  const perks = ["Unlimited AI Bug Fixes", "Legacy Code Modernizer", "Multi-Language Support", "Unlimited Cloud Vault Storage"];
  return (
    <div className="absolute inset-0 z-[80] flex items-center justify-center bg-background/50 p-4 backdrop-blur-xl">
      <div className="glass w-full max-w-md rounded-2xl p-8 text-center glow-neon">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-neon/15">
          <Lock className="h-6 w-6 text-neon" />
        </div>
        <h2 className="mt-5 text-2xl font-bold">Your 3-Day Free Trial Has Ended.</h2>
        <p className="mt-2 text-muted-foreground">Premium is</p>
        <p className="font-mono text-3xl font-bold text-primary">₦20,000<span className="text-base text-muted-foreground"> / month</span></p>
        <ul className="mt-6 space-y-2.5 text-left">
          {perks.map((p) => (
            <li key={p} className="flex items-center gap-3 text-sm"><Check className="h-4 w-4 text-primary" /> {p}</li>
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

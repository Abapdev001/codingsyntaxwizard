import { useState, useEffect, useRef, useMemo } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useQueryClient } from "@tanstack/react-query";
import {
  Terminal,
  Plus,
  Crown,
  ChevronDown,
  Settings2,
  LifeBuoy,
  Eraser,
  Bug,
  Wand2,
  FolderPlus,
  LogOut,
  FileUp,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquare,
  Code2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { AssetOutput } from "./AssetOutput";
import { AuthForm } from "./AuthForm";
import { supabase } from "@/integrations/supabase/client";
import {
  listThreads,
  newThread,
  clearThread,
  deleteThread,
  accountAccess,
  issueBridgeToken,
  revokeBridgeTokens,
} from "@/lib/studio/threads.functions";
import {
  ENTERPRISE_MODULES,
  DEVELOPMENT_LANGUAGES,
  readAsset,
  type StudioAsset,
} from "@/lib/studio/schema";
import { PAYSTACK_URL } from "@/lib/code-wizard";
function greeting() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const voice = new SpeechSynthesisUtterance(
      "Welcome back, developer. What can I help you with today?",
    );
    voice.rate = 0.98;
    window.speechSynthesis.speak(voice);
  }
}
type Thread = { id: string; title: string; language: string };
const EMPTY_MESSAGES: UIMessage[] = [];
export function Studio({
  threadId,
  initialMessages = EMPTY_MESSAGES,
  initialAsset = null,
  initialLanguage = "ABAP",
  user,
}: {
  threadId?: string;
  initialMessages?: UIMessage[];
  initialAsset?: StudioAsset | null;
  initialLanguage?: string;
  user?: { id: string; email?: string };
}) {
  const publicMode = !user;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [language, setLanguage] = useState(initialLanguage);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"fix" | "modernize">("fix");
  const [threads, setThreads] = useState<Thread[]>([]);
  const [sidebar, setSidebar] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Thread | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [signup, setSignup] = useState(false);
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const [save, setSave] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [access, setAccess] = useState<{
    allowed: boolean;
    lifetime: boolean;
    daysLeft: number | null;
  } | null>(null);
  const [token, setToken] = useState("");
  const [helpText, setHelpText] = useState("");
  const [title, setTitle] = useState("");
  const [folder, setFolder] = useState("General");
  const [snippets, setSnippets] = useState<
    {
      id: string;
      title: string;
      optimized_code: string;
      language: string;
      original_code: string;
      folder_name: string;
    }[]
  >([]);
  const [localAsset, setLocalAsset] = useState(initialAsset);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const list = useServerFn(listThreads);
  const create = useServerFn(newThread);
  const clear = useServerFn(clearThread);
  const remove = useServerFn(deleteThread);
  const accessFn = useServerFn(accountAccess);
  const issue = useServerFn(issueBridgeToken);
  const revoke = useServerFn(revokeBridgeTokens);
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: publicMode ? "/api/public/studio-preview" : "/api/public/studio-chat",
        headers: async () => {
          const { data } = await supabase.auth.getSession();
          return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
        },
      }),
    [publicMode],
  );
  const { messages, sendMessage, status, stop, setMessages } = useChat({
    id: threadId ?? "public-preview",
    messages: initialMessages,
    transport,
    onError: (error) => {
      toast.error(error.message);
      setInput(lastInput.current);
      if (publicMode && /free preview|Create an account|SAP BPD/i.test(error.message))
        setSignup(true);
    },
    onFinish: ({ isError, isAbort }) => {
      if (publicMode && !isError && !isAbort) setSignup(true);
      else if (!publicMode) {
        void list()
          .then(setThreads)
          .catch(() => {});
      }
      textarea.current?.focus();
    },
  });
  const busy = status === "submitted" || status === "streaming";
  const asset = useMemo(() => {
    if (publicMode) return null;
    for (const m of [...messages].reverse()) {
      if (m.role === "assistant") {
        const parsed = readAsset(
          m.parts
            .filter((p) => p.type === "text")
            .map((p) => p.text)
            .join(""),
        );
        if (parsed) return parsed;
      }
    }
    return localAsset;
  }, [messages, localAsset, publicMode]);
  useEffect(() => {
    textarea.current?.focus();
    if (publicMode) {
      void fetch("/api/public/studio-preview").then((r) => {
        if (r.ok) setPreviewReady(true);
      });
      return;
    }
    void list()
      .then(setThreads)
      .catch((e) => toast.error(e.message));
    void accessFn()
      .then(setAccess)
      .catch((e) => toast.error(e.message));
    void supabase
      .from("snippets")
      .select("*")
      .order("created_at", { ascending: false })
      .then((r) => {
        if (r.error) toast.error("Cloud folders could not be loaded.");
        else setSnippets(r.data);
      });
    greeting();
  }, [publicMode, list, accessFn]);
  async function startThread() {
    try {
      const t = await create({ data: { language: language as "ABAP" } });
      await navigate({ to: "/studio/$threadId", params: { threadId: t.id } });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const lastInput = useRef("");
  async function importFile(f: File) {
    if (f.size > 100000) {
      toast.error("Use a code file under 100 KB.");
      return;
    }
    const text = await f.text();
    if (text.length > 24000) {
      toast.error("Keep each input under 24,000 characters.");
      return;
    }
    setInput(text);
    if (/\.html?$/i.test(f.name)) setLanguage("HTML");
    textarea.current?.focus();
  }
  async function submit(value: string, operation = mode) {
    if (busy || !value.trim()) return;
    if (publicMode && !previewReady) {
      toast.error("Your free preview is initializing. Please try again shortly.");
      return;
    }
    if (value.length > 24000) {
      toast.error("Keep each input under 24,000 characters.");
      return;
    }
    if (!publicMode && !access?.allowed) {
      setSettings(true);
      return;
    }
    lastInput.current = value;
    setInput("");
    await sendMessage({ text: value }, { body: { id: threadId, language, mode: operation } });
    textarea.current?.focus();
  }
  async function reset() {
    if (busy) stop();
    setInput("");
    setMessages([]);
    setLocalAsset(null);
    greeting();
    if (threadId) {
      try {
        await clear({ data: { id: threadId } });
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    textarea.current?.focus();
  }
  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const deleted = await remove({ data: { id: deleteTarget.id } });
      const remaining = threads.filter((t) => t.id !== deleted.id);
      setThreads(remaining);
      queryClient.removeQueries({ queryKey: ["studio-thread", deleted.id] });
      setDeleteTarget(null);
      if (deleted.id === threadId) {
        stop();
        setMessages([]);
        setLocalAsset(null);
        setInput("");
        const next = remaining[0];
        if (next) await navigate({ to: "/studio/$threadId", params: { threadId: next.id }, replace: true });
        else await navigate({ to: "/dashboard", replace: true });
      }
      toast.success("Conversation deleted");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }
  return (
    <div className="studio-shell flex min-h-screen flex-col bg-background">
      <header className="glass z-10 flex flex-wrap items-center justify-between gap-3 border-x-0 border-t-0 px-5 py-3">
        <div className="flex items-center gap-3">
          {user && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Toggle navigation"
              onClick={() => setSidebar(!sidebar)}
            >
              {sidebar ? <PanelLeftClose /> : <PanelLeftOpen />}
            </Button>
          )}
          <span className="flex size-9 items-center justify-center rounded-md border border-cyan/50 bg-cyan/10 text-cyan">
            <Terminal />
          </span>
          <div>
            <h1 className="text-base font-semibold">
              Coding Syntax <span className="text-primary">Wizard</span>
            </h1>
            <div className="font-mono text-[10px] text-muted-foreground">
              ENTERPRISE ARCHITECTURE STUDIO
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Workflow"
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              setLocalAsset(null);
            }}
            className="max-w-full rounded-md border border-border bg-panel px-3 py-2 text-xs outline-none"
          >
            <optgroup label="ENTERPRISE BLUEPRINTS">
              {ENTERPRISE_MODULES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </optgroup>
            <optgroup label="DEVELOPER LANGUAGES">
              {DEVELOPMENT_LANGUAGES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </optgroup>
          </select>
          {user ? (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" className="bg-neon text-neon-foreground glow-neon">
                    <Crown />
                    Premium
                    <ChevronDown />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <a href={PAYSTACK_URL} target="_blank" rel="noopener noreferrer">
                      Activate Annual Premium Access (N20,000/mo)
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                aria-label="Profile settings"
                title="Profile settings"
                variant="ghost"
                size="icon-sm"
                onClick={() => setSettings(true)}
              >
                <Settings2 />
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setSignup(true)}>
              Sign in / Create account
            </Button>
          )}
        </div>
      </header>
      <div className="early-access border-b border-cyan/20 bg-cyan/5 px-5 py-2 text-xs text-cyan">
        {user
          ? "Coding Syntax Wizard Early Access — Help us improve! Please report any operational bugs or feature suggestions directly to the founder via the Help button below."
          : "PUBLIC PREVIEW · 1 free AI execution · 14-day trial after signup · then ₦20,000/month"}
      </div>
      <div className="flex min-h-0 flex-1">
        {user && sidebar && (
          <aside className="studio-sidebar flex w-56 shrink-0 flex-col border-r border-border bg-panel/35 p-3">
            <Button
              variant="outline"
              className="mb-5 justify-start"
              onClick={() => void startThread()}
            >
              <Plus />
              New workspace
            </Button>
            <p className="mb-2 px-2 font-mono text-[10px] text-gutter">CONVERSATIONS</p>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {threads.map((t) => (
                <div key={t.id} className="mb-1 flex min-w-0 items-center gap-1">
                <Button
                  asChild
                  variant="ghost"
                  className={`min-w-0 flex-1 justify-start overflow-hidden ${t.id === threadId ? "bg-cyan/10 text-cyan" : "text-muted-foreground"}`}
                >
                  <Link to="/studio/$threadId" params={{ threadId: t.id }}>
                    <MessageSquare />
                    <span className="truncate">{t.title}</span>
                  </Link>
                </Button>
                <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground hover:text-destructive" aria-label={`Delete conversation: ${t.title}`} title="Delete conversation" disabled={busy || deleting} onClick={() => setDeleteTarget(t)}>
                  <Trash2 />
                </Button>
                </div>
              ))}
              <p className="mb-2 mt-6 px-2 font-mono text-[10px] text-gutter">
                SECURE CLOUD DIRECTORIES
              </p>
              {snippets.map((s) => (
                <Button
                  key={s.id}
                  variant="ghost"
                  className="w-full justify-start overflow-hidden text-xs"
                  onClick={() => {
                    setInput(s.original_code);
                    setLanguage(s.language);
                    setLocalAsset({ code: s.optimized_code, notes: [], blueprint: null });
                  }}
                >
                  <Code2 />
                  <span className="truncate">
                    {s.folder_name} / {s.title}
                  </span>
                </Button>
              ))}
            </div>
            <Button
              variant="ghost"
              className="mt-3 justify-start text-xs"
              onClick={() => setSettings(true)}
            >
              <Terminal />
              VS Code Extension Bridge
            </Button>
            <footer className="mt-2 border-t border-border pt-3">
              <p className="truncate px-2 text-xs text-muted-foreground">{user.email}</p>
              <Button
                variant="link"
                className="h-auto w-full justify-start whitespace-normal px-2 py-2 text-left text-xs"
                asChild
              >
                <Link to="/privacy">Enterprise Data Privacy & Sovereignty Policy</Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await queryClient.cancelQueries();
                  queryClient.clear();
                  await supabase.auth.signOut();
                  await navigate({ to: "/auth", replace: true });
                }}
              >
                <LogOut />
                Sign out
              </Button>
            </footer>
          </aside>
        )}
        <main className="studio-main grid min-w-0 flex-1 grid-cols-2 gap-4 p-4">
          <section className="glass flex min-h-0 flex-col overflow-hidden rounded-lg">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-medium">
                <span className="size-2 rounded-full bg-primary" />
                Conversational Console
              </h2>
              <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Clear Editor"
                  title="Clear Editor"
                  className="min-h-10 flex-1 justify-center whitespace-nowrap sm:flex-none"
                  onClick={() => {
                    setInput("");
                    textarea.current?.focus();
                  }}
                >
                  <Eraser />
                  Clear Editor
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="min-h-10 flex-1 justify-center whitespace-nowrap text-neon sm:flex-none"
                  onClick={() => void reset()}
                >
                  <Eraser />
                  Clear Workspace
                </Button>
                {user && threadId && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete current conversation"
                    title="Delete current conversation"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    disabled={busy || deleting}
                    onClick={() =>
                      setDeleteTarget(
                        threads.find((t) => t.id === threadId) ?? {
                          id: threadId,
                          title: "Current conversation",
                          language,
                        },
                      )
                    }
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </header>
            <Conversation className="min-h-28">
              <ConversationContent className="gap-4 p-4">
                {!messages.length && (
                  <div className="console-empty py-5">
                    <Terminal className="mb-5 size-8 text-cyan" />
                    <h2 className="text-2xl font-semibold">
                      Build. Refactor.
                      <br />
                      <span className="text-cyan">Architect anything.</span>
                    </h2>
                    <div className="mt-6 space-y-2">
                      {[
                        "Write a responsive HTML homepage with a dark theme",
                        "Modernize ABAP SELECT statements with @ host variables",
                        "Design SAP SD order-to-cash with a credit check",
                      ].map((v, i) => (
                        <Button
                          key={v}
                          variant="outline"
                          className="h-auto w-full justify-start whitespace-normal py-3 text-left text-xs"
                          onClick={() => {
                            setLanguage(
                              i === 0 ? "HTML" : i === 2 ? ENTERPRISE_MODULES[0] : "ABAP",
                            );
                            setInput(v);
                            textarea.current?.focus();
                          }}
                        >
                          <span className="font-mono text-cyan">0{i + 1}</span>
                          {v}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m) => (
                  <Message key={m.id} from={m.role}>
                    <MessageContent
                      className={m.role === "user" ? "bg-primary text-primary-foreground" : ""}
                    >
                      {m.parts.map((p, i) =>
                        p.type === "text" && m.role === "user" ? (
                          <pre
                            key={i}
                            className="whitespace-pre-wrap break-words font-mono text-xs"
                          >
                            {p.text}
                          </pre>
                        ) : p.type === "text" ? (
                          <MessageResponse key={i}>
                            {m.role === "assistant" && !publicMode
                              ? readAsset(p.text)?.notes.join("\n\n") ||
                                (busy
                                  ? "Preparing your optimized asset…"
                                  : "Output is available in the sandbox.")
                              : p.text}
                          </MessageResponse>
                        ) : p.type === "reasoning" ? (
                          <details key={i} className="text-xs text-muted-foreground">
                            <summary>Architecture reasoning</summary>
                            <MessageResponse>{p.text}</MessageResponse>
                          </details>
                        ) : null,
                      )}
                    </MessageContent>
                  </Message>
                ))}
                {status === "submitted" && <Shimmer>Processing your request…</Shimmer>}
              </ConversationContent>
              <ConversationScrollButton />
            </Conversation>
            <div className="border-t border-border bg-editor/40 p-3">
              <PromptInput
                onSubmit={({ text }) => submit(text)}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes("Files")) e.preventDefault();
                }}
                onDrop={(e) => {
                  const f = e.dataTransfer.files[0];
                  if (f) {
                    e.preventDefault();
                    e.stopPropagation();
                    void importFile(f);
                  }
                }}
              >
                <PromptInputTextarea
                  ref={textarea}
                  aria-label="Console input"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  maxLength={24000}
                  placeholder="Paste code, drop an HTML file, or ask for a new architecture…"
                  className="min-h-36 max-h-64 font-mono text-sm"
                />
                <PromptInputFooter className="justify-between">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      title="Import code or HTML"
                      aria-label="Import code file"
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => file.current?.click()}
                    >
                      <FileUp />
                    </Button>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {input.length.toLocaleString()} / 24,000
                    </span>
                  </div>
                  <PromptInputSubmit
                    status={status}
                    onStop={stop}
                    disabled={!input.trim() && !busy}
                  />
                </PromptInputFooter>
              </PromptInput>
              <input
                ref={file}
                type="file"
                className="hidden"
                accept=".txt,.html,.htm,.js,.ts,.py,.sql,.java,.cpp,.abap"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) await importFile(f);
                }}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={busy || !input.trim()}
                  onClick={() => {
                    setMode("fix");
                    void submit(input, "fix");
                  }}
                >
                  <Bug />
                  Fix Syntax Errors
                </Button>
                <Button
                  size="sm"
                  className="bg-neon text-neon-foreground"
                  disabled={busy || !input.trim()}
                  onClick={() => {
                    setMode("modernize");
                    void submit(input, "modernize");
                  }}
                >
                  <Wand2 />
                  Modernize
                </Button>
                {user && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!asset}
                    onClick={() => setSave(true)}
                  >
                    <FolderPlus />
                    Save
                  </Button>
                )}
              </div>
            </div>
          </section>
          <AssetOutput asset={asset} language={language} publicMode={publicMode} />
        </main>
      </div>
      <div className="flex items-center justify-between border-t border-border px-5 py-2 font-mono text-[10px] text-muted-foreground">
        <span className="flex items-center gap-2">
          <ShieldCheck className="size-3 text-primary" />
          {user
            ? access?.lifetime
              ? "LIFETIME PREMIUM"
              : access?.daysLeft !== null
                ? `${access?.daysLeft ?? "…"} TRIAL DAYS REMAINING`
                : "PREMIUM ACTIVE"
            : "PREVIEW WORKSPACE"}
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 text-xs text-cyan"
          onClick={() => (publicMode ? setSignup(true) : setHelp(true))}
        >
          <LifeBuoy />
          Help
        </Button>
      </div>
      <Dialog open={signup} onOpenChange={setSignup}>
        <DialogContent className="glass max-w-md">
          <DialogHeader>
            <DialogTitle className="text-2xl">Unlock Full Access.</DialogTitle>
            <DialogDescription>
              Create your account to view the complete optimized code output, access functional SAP
              BPD modes, and save snippets to secure cloud directories.
            </DialogDescription>
          </DialogHeader>
          <AuthForm />
        </DialogContent>
      </Dialog>
      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !deleting) setDeleteTarget(null); }}>
        <DialogContent className="glass max-w-md">
          <DialogHeader>
            <DialogTitle>Delete conversation?</DialogTitle>
            <DialogDescription className="break-words">“{deleteTarget?.title}” and its generated output will be permanently removed from your cloud history. Saved snippets are kept.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}><Trash2 />{deleting ? "Deleting…" : "Delete conversation"}</Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={settings}
        onOpenChange={(open) => {
          setSettings(open);
          if (!open) setToken("");
        }}
      >
        <DialogContent className="glass max-h-[85vh] max-w-xl overflow-auto">
          <DialogHeader>
            <DialogTitle>Profile & Utilities</DialogTitle>
            <DialogDescription>
              {user?.email} · {access?.lifetime ? "Lifetime Premium" : "14-day trial"}
            </DialogDescription>
          </DialogHeader>
          {access && !access.allowed && (
            <p className="text-neon">
              Your 14-day trial has ended.{" "}
              <a href={PAYSTACK_URL} target="_blank" rel="noreferrer" className="underline">
                Activate Premium
              </a>
            </p>
          )}
          <h3 className="mt-4 font-semibold">VS Code Extension Bridge</h3>
          <p className="text-sm text-muted-foreground">
            Create a private bridge key, then use VS Code’s integrated terminal or a local task to
            call your endpoint. No marketplace extension is needed. The key is displayed once; keep
            it out of source control.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={async () => {
                try {
                  setToken((await issue()).token);
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Create / Rotate Key
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await revoke();
                setToken("");
                toast.success("Bridge keys revoked");
              }}
            >
              Revoke
            </Button>
          </div>
          {token && (
            <input
              aria-label="Bridge key"
              readOnly
              value={token}
              className="studio-field font-mono text-xs"
            />
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard.writeText(
                window.location.origin + "/api/public/studio-bridge",
              );
              toast.success("Endpoint copied");
            }}
          >
            Copy API Endpoint
          </Button>
          <pre className="overflow-auto rounded-md bg-editor p-3 text-xs">
            {
              'curl -N "$CSW_ENDPOINT" \\\n  -H "Authorization: Bearer $CSW_TOKEN" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"language":"ABAP","mode":"modernize","input":"YOUR CODE"}\''
            }
          </pre>
          <p className="text-xs text-muted-foreground">
            Set CSW_ENDPOINT to the copied endpoint and CSW_TOKEN to your private key. The response
            streams AI SDK events; a local script can collect text-delta events into the generated
            JSON asset.
          </p>
          <Button variant="link" asChild className="h-auto whitespace-normal text-left">
            <Link to="/privacy">Enterprise Data Privacy & Sovereignty Policy</Link>
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="glass">
          <DialogHeader>
            <DialogTitle>Help Desk</DialogTitle>
            <DialogDescription>
              Report a bug or share a suggestion with the founder.
            </DialogDescription>
          </DialogHeader>
          <textarea
            aria-label="Help message"
            value={helpText}
            onChange={(e) => setHelpText(e.target.value)}
            maxLength={5000}
            className="studio-field min-h-32"
          />
          <Button
            onClick={async () => {
              if (!user || !helpText.trim()) return;
              const r = await supabase
                .from("support_messages")
                .insert({ user_id: user.id, email: user.email ?? null, message: helpText.trim() });
              if (r.error) toast.error("Your message could not be saved.");
              else {
                toast.success("Message sent to the help desk");
                setHelp(false);
                setHelpText("");
              }
            }}
          >
            Submit
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={save} onOpenChange={setSave}>
        <DialogContent className="glass">
          <DialogHeader>
            <DialogTitle>Save to Secure Cloud Directory</DialogTitle>
            <DialogDescription>
              Save the current output in your private snippet vault.
            </DialogDescription>
          </DialogHeader>
          <input
            className="studio-field"
            aria-label="Snippet title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="Snippet title"
          />
          <input
            className="studio-field"
            aria-label="Folder"
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            maxLength={60}
          />
          <Button
            onClick={async () => {
              if (!user || !asset || !title.trim() || !folder.trim()) return;
              const r = await supabase
                .from("snippets")
                .insert({
                  user_id: user.id,
                  title: title.trim(),
                  folder_name: folder.trim(),
                  language,
                  original_code:
                    messages
                      .filter((m) => m.role === "user")
                      .at(-1)
                      ?.parts.filter((p) => p.type === "text")
                      .map((p) => p.text)
                      .join("\n") ?? input,
                  optimized_code: asset.code || JSON.stringify(asset.blueprint, null, 2),
                })
                .select("*")
                .single();
              if (r.error) toast.error("Snippet could not be saved.");
              else {
                setSnippets((s) => [r.data, ...s]);
                setSave(false);
                toast.success("Saved to secure cloud directory");
              }
            }}
          >
            Save
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

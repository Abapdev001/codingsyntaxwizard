import { createFileRoute, Link } from "@tanstack/react-router";
import { Wand2, Bug, Sparkles, Archive } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Coding Syntax Wizard — Fix & modernize code instantly" },
      { name: "description", content: "Fix syntax errors, modernize legacy ABAP, Python, JS, TS, Java, C++ and SQL, and keep clean snippets in your vault." },
      { property: "og:title", content: "Coding Syntax Wizard" },
      { property: "og:description", content: "AI-powered syntax fixer and legacy code modernizer. 3-day free trial." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const features = [
    { icon: Bug, t: "Fix Syntax Errors", d: "Missing brackets, colons, semicolons — gone in a click." },
    { icon: Sparkles, t: "Modernize Legacy Code", d: "ABAP 7.4+, ES2020+, f-strings, nullptr and more." },
    { icon: Archive, t: "Code Vault", d: "Save, search and reload your clean snippets anywhere." },
  ];
  return (
    <div className="min-h-screen bg-grid">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2 font-mono font-semibold">
          <Wand2 className="h-5 w-5 text-primary" /> syntax<span className="text-neon">.wizard</span>
        </div>
        <Link to="/auth" className="rounded-md border border-border px-4 py-2 text-sm hover:bg-accent">Sign in</Link>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16">
        <p className="font-mono text-sm text-primary">// ABAP · Python · JavaScript · TypeScript · Java · C++ · SQL</p>
        <h1 className="mt-4 max-w-3xl text-5xl font-bold leading-tight md:text-6xl">
          Paste broken code.<br />Get <span className="text-primary">clean</span>, <span className="text-neon">modern</span> code.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Coding Syntax Wizard is the IDE-grade utility that fixes errors and upgrades legacy structures in seconds.
        </p>
        <div className="mt-10 flex flex-wrap gap-4">
          <Link to="/auth" className="rounded-md bg-primary px-6 py-3 font-semibold text-primary-foreground glow-primary">
            Start 3-day free trial
          </Link>
          <span className="self-center font-mono text-sm text-muted-foreground">then ₦20,000 / month</span>
        </div>
        <div className="mt-20 grid gap-4 md:grid-cols-3">
          {features.map((f) => (
            <div key={f.t} className="rounded-lg border border-border bg-panel p-6">
              <f.icon className="h-6 w-6 text-primary" />
              <h3 className="mt-4 font-semibold">{f.t}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.d}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

import { useEffect, useId, useState } from "react";
import type { BlueprintResult } from "@/lib/ai-wizard.functions";
import { Button } from "@/components/ui/button";

export function BlueprintView({ data }: { data: BlueprintResult | null }) {
  const [tab, setTab] = useState<"flow" | "bpd">("flow");
  return (
    <div className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg">
      <div className="flex min-h-10 flex-wrap items-center gap-1 border-b border-border/60 px-2 py-1 font-mono text-xs">
        {(
          [
            ["flow", "Flowchart Layout View"],
            ["bpd", "Business Process Document"],
          ] as const
        ).map(([k, l]) => (
          <Button
            key={k}
            size="sm"
            variant={tab === k ? "default" : "ghost"}
            onClick={() => setTab(k)}
            className="h-auto whitespace-normal text-xs"
          >
            {l}
          </Button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-editor/60 p-4">
        {!data ? (
          <div className="flex min-h-72 items-center justify-center text-sm text-muted-foreground">
            SAP Blueprint & Business Process Document
          </div>
        ) : tab === "flow" ? (
          <Flowchart code={data.mermaid} />
        ) : (
          <Bpd data={data} />
        )}
      </div>
    </div>
  );
}

function Flowchart({ code }: { code: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: "base",
          securityLevel: "strict",
          themeVariables: {
            background: "#12162e",
            primaryColor: "#12162e",
            primaryTextColor: "#e8f7ff",
            primaryBorderColor: "#00e5ff",
            lineColor: "#00ff87",
            fontFamily: "JetBrains Mono, monospace",
          },
        });
        const out = await mermaid.render(`m${id}${Date.now()}`, code);
        if (alive) {
          setSvg(out.svg);
          setErr(false);
        }
      } catch {
        if (alive) setErr(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [code, id]);
  if (err)
    return (
      <pre className="whitespace-pre-wrap font-mono text-xs text-muted-foreground">{code}</pre>
    );
  return (
    <div
      className="flex justify-center [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function H({ n, t }: { n: number; t: string }) {
  return (
    <h3 className="mb-2 mt-5 font-mono text-xs uppercase tracking-widest text-primary first:mt-0">
      {n}. {t}
    </h3>
  );
}

function Bpd({ data }: { data: BlueprintResult }) {
  return (
    <div className="text-sm leading-relaxed">
      <H n={1} t="Process Overview Narrative" />
      <p className="whitespace-pre-wrap">{data.overview}</p>
      <H n={2} t="Sequential Activity Steps" />
      <ol className="space-y-2">
        {data.steps.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="font-mono text-neon">{String(i + 1).padStart(2, "0")}</span>
            <span>
              <b>{s.step}</b> <span className="text-muted-foreground">· {s.actor}</span>
              <br />
              {s.detail}
            </span>
          </li>
        ))}
      </ol>
      <H n={3} t="Mandatory SAP Transaction Codes" />
      <table className="w-full text-left">
        <tbody>
          {data.tcodes.map((t) => (
            <tr key={t.code} className="border-b border-border/40">
              <td className="py-1.5 pr-4 font-mono font-bold text-primary">{t.code}</td>
              <td>{t.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <H n={4} t="Master Data Elements" />
      <ul className="space-y-1">
        {data.masterData.map((m) => (
          <li key={m.element}>
            <b>{m.element}</b> — {m.purpose}
          </li>
        ))}
      </ul>
      <H n={5} t="Document Validation Criteria" />
      <ul className="list-disc space-y-1 pl-5">
        {data.validation.map((v) => (
          <li key={v}>{v}</li>
        ))}
      </ul>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Copy, Download, ChevronDown, Code2, Eye, Workflow, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { BlueprintView } from "@/components/BlueprintView";
import { isEnterprise, type StudioAsset } from "@/lib/studio/schema";
import { deliverFile } from "@/lib/studio/download";
import { excelAsset, visioAsset } from "@/lib/studio/exports";
import { Light as SyntaxHighlighter } from "react-syntax-highlighter";
import xml from "react-syntax-highlighter/dist/esm/languages/hljs/xml";
import javascript from "react-syntax-highlighter/dist/esm/languages/hljs/javascript";
import python from "react-syntax-highlighter/dist/esm/languages/hljs/python";
import sql from "react-syntax-highlighter/dist/esm/languages/hljs/sql";
SyntaxHighlighter.registerLanguage("xml", xml);
SyntaxHighlighter.registerLanguage("javascript", javascript);
SyntaxHighlighter.registerLanguage("python", python);
SyntaxHighlighter.registerLanguage("sql", sql);
export function AssetOutput({
  asset,
  language,
  publicMode = false,
}: {
  asset: StudioAsset | null;
  language: string;
  publicMode?: boolean;
}) {
  const [tab, setTab] = useState<"code" | "preview">("code");
  const [ready, setReady] = useState<{ name: string; blob: Blob } | null>(null);
  useEffect(() => {
    setReady(null);
  }, [asset]);
  async function prepare(kind: string) {
    if (!asset) return;
    try {
      const blob =
        kind === "xlsx"
          ? excelAsset(asset)
          : kind === "vsdx" && asset.blueprint
            ? await visioAsset(asset.blueprint)
            : new Blob([asset.code || JSON.stringify(asset.blueprint, null, 2)], {
                type: "text/plain;charset=utf-8",
              });
      setReady({ blob, name: `coding-syntax-wizard.${kind}` });
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
  return (
    <section className="glass flex min-h-0 flex-col overflow-hidden rounded-lg">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <span className="flex items-center gap-2 text-sm font-medium">
          <span className="size-2 rounded-full bg-neon" />
          Optimized Output Sandbox
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" disabled={!asset || publicMode}>
              <Download />
              Export / Download Assets
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => void prepare("xlsx")}>
              Download Excel Spreadsheet (.xlsx)
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!asset?.blueprint} onSelect={() => void prepare("vsdx")}>
              Export Native Visio Diagram (.vsdx)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void prepare("txt")}>
              Download Plain Code/Text (.txt)
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      {ready && (
        <div className="flex items-center justify-end border-b border-border px-3 py-2">
          <Button size="sm" onClick={() => void deliverFile(ready.blob, ready.name)}>
            <Download />
            Download {ready.name.split(".").at(-1)?.toUpperCase()}
          </Button>
        </div>
      )}
      {isEnterprise(language) ? (
        <BlueprintView data={asset?.blueprint ?? null} />
      ) : (
        <>
          <div className="flex items-center justify-between border-b border-border/50 px-3 py-1">
            <div className="flex">
              <Button
                size="sm"
                variant={tab === "code" ? "secondary" : "ghost"}
                onClick={() => setTab("code")}
              >
                <Code2 />
                Code
              </Button>
              {language === "HTML" && (
                <Button
                  size="sm"
                  variant={tab === "preview" ? "secondary" : "ghost"}
                  onClick={() => setTab("preview")}
                >
                  <Eye />
                  Preview
                </Button>
              )}
            </div>
            <Button
              title="Copy output"
              aria-label="Copy output"
              size="icon-sm"
              variant="ghost"
              disabled={!asset}
              onClick={() => {
                void navigator.clipboard.writeText(asset?.code ?? "");
                toast.success("Output copied");
              }}
            >
              <Copy />
            </Button>
          </div>
          {asset ? (
            tab === "preview" && language === "HTML" ? (
              <iframe
                title="HTML sandbox preview"
                sandbox=""
                srcDoc={asset.code}
                className="min-h-72 flex-1 bg-foreground"
              />
            ) : (
              <div className="code-highlight min-h-0 flex-1 overflow-auto">
                <SyntaxHighlighter
                  language={
                    language === "HTML"
                      ? "xml"
                      : language === "Python"
                        ? "python"
                        : language === "SQL"
                          ? "sql"
                          : "javascript"
                  }
                  useInlineStyles={false}
                  showLineNumbers
                >
                  {asset.code}
                </SyntaxHighlighter>
              </div>
            )
          ) : (
            <div className="flex min-h-72 flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
              <div className="relative flex size-16 items-center justify-center rounded-lg border border-cyan/40 bg-cyan/5 text-cyan">
                <Workflow className="size-7" />
              </div>
              <h2 className="text-xl font-semibold">Your next architecture starts here.</h2>
              <div className="flex gap-6 font-mono text-xs text-muted-foreground">
                <span className="flex items-center gap-2">
                  <Code2 className="size-3.5" />
                  Clean code
                </span>
                <span className="flex items-center gap-2">
                  <FileText className="size-3.5" />
                  Enterprise assets
                </span>
              </div>
            </div>
          )}
        </>
      )}
      {asset?.notes.length ? (
        <div className="max-h-28 overflow-auto border-t border-border px-4 py-3 text-xs text-muted-foreground">
          {asset.notes.map((n, i) => (
            <p key={i} className="mb-1">
              <span className="text-primary">✓</span> {n}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  );
}

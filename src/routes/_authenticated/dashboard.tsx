import { createFileRoute, redirect } from "@tanstack/react-router";
import { listThreads, newThread } from "@/lib/studio/threads.functions";
export const Route = createFileRoute("/_authenticated/dashboard")({
  loader: async () => {
    const threads = await listThreads();
    const first = threads[0];
    const thread = first ?? (await newThread({ data: { language: "ABAP" } }));
    throw redirect({ to: "/studio/$threadId", params: { threadId: thread.id } });
  },
  head: () => ({
    meta: [
      { title: "Studio Home — Coding Syntax Wizard" },
      { name: "description", content: "Open your private enterprise architecture studio." },
      { property: "og:title", content: "Studio Home — Coding Syntax Wizard" },
      { property: "og:description", content: "Your secure code and SAP blueprint workspaces." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

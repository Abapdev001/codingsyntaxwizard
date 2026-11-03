import { createFileRoute } from "@tanstack/react-router";
import { Studio } from "@/components/studio/Studio";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Coding Syntax Wizard — Enterprise Architecture Studio" },
      {
        name: "description",
        content:
          "Try one free AI code execution, then unlock a 14-day enterprise code and SAP blueprint studio trial.",
      },
      { property: "og:title", content: "Coding Syntax Wizard — Enterprise Architecture Studio" },
      {
        property: "og:description",
        content: "Code, refactor and create SAP blueprints in one conversational studio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <Studio />,
});

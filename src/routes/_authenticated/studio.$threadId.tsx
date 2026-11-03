import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import type { UIMessage } from "ai";
import { loadThread } from "@/lib/studio/threads.functions";
import { assetSchema } from "@/lib/studio/schema";
import { Studio } from "@/components/studio/Studio";
const threadOptions = (id: string) =>
  queryOptions({
    queryKey: ["studio-thread", id],
    queryFn: () => loadThread({ data: { id } }),
    staleTime: 0,
  });
export const Route = createFileRoute("/_authenticated/studio/$threadId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(threadOptions(params.threadId)),
  head: () => ({
    meta: [
      { title: "Architecture Workspace — Coding Syntax Wizard" },
      {
        name: "description",
        content: "Your private conversational code and SAP architecture studio.",
      },
      { property: "og:title", content: "Architecture Workspace — Coding Syntax Wizard" },
      { property: "og:description", content: "Private enterprise architecture workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ThreadPage,
});
function ThreadPage() {
  const { threadId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(threadOptions(threadId));
  const parsed = assetSchema.safeParse(data.asset);
  return (
    <Studio
      key={threadId}
      threadId={threadId}
      user={user}
      initialMessages={data.messages as unknown as UIMessage[]}
      initialAsset={parsed.success ? parsed.data : null}
      initialLanguage={data.language}
    />
  );
}

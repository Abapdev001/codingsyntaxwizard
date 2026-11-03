import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Enterprise Data Privacy & Sovereignty — Coding Syntax Wizard" },
      {
        name: "description",
        content:
          "How Coding Syntax Wizard protects your private code, cloud conversations and bridge keys.",
      },
      {
        property: "og:title",
        content: "Enterprise Data Privacy & Sovereignty — Coding Syntax Wizard",
      },
      {
        property: "og:description",
        content: "Transparent data handling for enterprise workspaces.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});
function Privacy() {
  return (
    <main className="min-h-screen bg-background px-6 py-12">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="text-cyan">
          ← Coding Syntax Wizard
        </Link>
        <ShieldCheck className="mt-10 size-10 text-primary" />
        <h1 className="mt-5 text-3xl font-semibold">
          Enterprise Data Privacy & Sovereignty Policy
        </h1>
        <div className="mt-8 space-y-6 text-sm leading-7 text-muted-foreground">
          <section>
            <h2 className="text-lg text-foreground">Secure transport and private access</h2>
            <p>
              Published HTTPS connections encrypt data in transit. Your saved conversations,
              generated assets, snippets and support messages are stored in Lovable Cloud and
              restricted to your authenticated account. Lifetime Premium does not grant access to
              other users’ data.
            </p>
          </section>
          <section>
            <h2 className="text-lg text-foreground">AI processing and retention</h2>
            <p>
              Inputs are sent to the AI service to fulfill your request. The application requests
              stateless processing with provider storage disabled. We do not claim a universally
              zero-retention environment, guaranteed data residency, or independently verified
              external training exclusion. Service-level processing, security logs and applicable
              provider terms may still apply.
            </p>
          </section>
          <section>
            <h2 className="text-lg text-foreground">Cloud conversation history</h2>
            <p>
              You chose secure cloud-saved conversation threads. Their input and output are
              therefore stored, rather than never cached or stored. Clear Workspace removes the
              current thread’s messages and generated asset from the application’s active records;
              independently saved snippets remain until deleted. Infrastructure backup retention is
              not established by this policy.
            </p>
          </section>
          <section>
            <h2 className="text-lg text-foreground">Public previews and bridge keys</h2>
            <p>
              Public preview inputs and outputs are not saved as conversation history. A visitor
              allowance identifier is retained to prevent repeated free previews. Clearing cookies
              or using another browser changes that identifier; this is not an identity-wide
              guarantee. Bridge keys are stored as one-way hashes and can be revoked or rotated from
              Profile & Utilities. Never put a key in a URL, public repository or shared document.
            </p>
          </section>
          <section>
            <h2 className="text-lg text-foreground">Enterprise safeguards</h2>
            <p>
              Remove production credentials, personal data and confidential identifiers before
              submission. Do not submit regulated data without an approved contractual assessment.
              AI outputs require human review and validation in your target system. Contact the
              founder through Help for questions about your data.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

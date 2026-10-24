<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules

- AI code processing lives in `src/lib/ai-wizard.functions.ts` (`processCodeWithAi`): an authenticated server function calling the Lovable AI Gateway (`openai/gpt-6-astra` on `/v1/responses`) with a strict JSON schema `{code, notes}`. Why: keeps the API key server-side and enforces the "code only, no markdown" contract. The regex-based `processCode` in `src/lib/code-wizard.ts` is retired from the UI but kept for its unit tests; do not wire it back into the dashboard.
- Help desk messages are stored in `public.support_messages` (user_id, email, message, created_at) with RLS scoped to `auth.uid() = user_id`. Why: users must only see their own support queries.

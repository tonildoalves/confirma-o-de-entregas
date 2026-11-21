<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application rules
- Keep delivery amounts as integer cents and timestamps as epoch milliseconds in IndexedDB; this avoids rounding and keeps records device-only.
- Prune records older than ten rolling 24-hour days in committed storage transactions and use local calendar dates for totals; recent records and active shifts must survive cleanup.
- Generate offline workers with vite-plugin-pwa and register only through the guarded offline module; previews and development must remain worker-free.
- Store allowances in a separate IndexedDB object store keyed by local calendar date and include only the current date once in summaries; delivery retention and counts remain independent.
- Render platform histories through a shared collapsible component grouped by local date; one filtered source prevents duplicated records.
- Extend delivery categories through the existing platform field and shared registration/history flow without changing the IndexedDB schema; legacy records remain compatible.
- Store work settings, the singleton active shift and immutable closed-shift snapshots in additive IndexedDB stores; transactional start/end prevents duplicate shifts and preserves legacy delivery/allowance stores.
- Derive weekly totals from original deliveries and date-keyed allowances, never shift snapshots; allocate each date's allowance once across closed shifts to avoid double counting.

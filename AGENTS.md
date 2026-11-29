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

## Architecture Decisions

- **Original-quality media storage.** Event photos and videos upload raw `File` bytes directly to the private `event-media` Storage bucket via XHR (for byte-level upload progress) and are served via batch signed URLs — never re-encoded or compressed on the client.
- **Passwordless guests vs. authenticated hosts.** Guests identify per-browser via `localStorage` (`lume_guest_name`, `lume_guest_token`) on public `/e/$slug` routes, while organizers sign in through Cloud Auth to create events and moderate/delete media and comments under `/_authenticated/host/*`.
- **Guest interaction identity.** Store only SHA-256 hashes of guest tokens in interaction rows; remove likes through the token-verifying database function so publicly readable rows do not reveal the removal credential.
- **Event-scoped live updates.** Media and interaction triggers touch their event timestamp; clients subscribe only to that event's UPDATE notifications to reflect deletions without unfiltered DELETE subscriptions.
- **Complete original exports.** Paginate album reads and use STORE ZIP entries; fail rather than silently omit unavailable originals, and offer a second tap for mobile downloads after generation.
- **HEIC display copies.** Decode HEIC/HEIF only through a dynamically imported browser decoder and store a separate JPEG at `<original-path>.preview.jpg`; sign and delete both paths, but downloads and ZIP exports always use the original so conversion never changes source bytes.

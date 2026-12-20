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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Data access: pages read and write through the browser Supabase client under RLS; the only server code is the question assistant (`src/routes/api/soru-asistani.ts` + `src/lib/assistant.server.ts`), which verifies the bearer token and works through a client scoped to that user. Why: every permission is enforced by database policies, so no service-role code is needed.
- The question assistant streams NDJSON lines defined in `src/lib/assistant.ts`, saves the user and assistant messages together only after text was produced, and its chat UI is lazy-loaded from AI Elements. Why: failed replies must not leave half exchanges, and the chat bundle must stay off the first page load.
- Reads go through `src/lib/data.ts`; storage images are downloaded under current RLS and rendered as browser-local object URLs, never signed bearer links. Why: withdrawn content must not retain shareable access tokens.
- Image paths are `<userId>/<folder>/<uuid>.<ext>`; shared reads require the actual storage uploader and a visible question/solution or profile reference owner to match the first folder; owners retain read-own-folder access. Why: a foreign reference must never publish another user's private file.
- Counters (`like_count`, `follower_count`, …) and notifications are written only by database triggers; clients have no column grant for them. Why: prevents forged counts.
- Admin checks use `has_role()` in policies and the `admin_*` RPCs; the UI role check is cosmetic. Why: roles must not be client-trusted.
- `has_role()` binds client requests to auth.uid(); only trusted service calls can query another user. Why: role checks must not disclose other accounts' privileges.
- Query keys start with `questions`, `question`, `archive`, `reactions`, `profile(s)`, `notifications`, `topics`, `admin`. Why: mutations invalidate by these prefixes.
- Exports (`src/lib/export.ts`) are built in the browser and handed over with `ExportButton` (prepare, then tap to download). Why: phones only allow downloads straight from a tap.
- The archive JSON carries `format` and `version`. Why: a future import must recognise old backups.
- Route paths and URL search keys are Turkish (`/kesfet`, `/paylas`, `/arsiv`, `sinav`, `ders`). Why: links are user-facing.
- Every embedded relation in a select names its foreign key (`profiles!questions_user_id_fkey`). Why: likes, bookmarks, notifications and reports also link questions/comments to profiles, so an unhinted embed fails as ambiguous.
- JSON restore uses a validated versioned schema and additive RLS-protected writes, merging collection names and ignoring duplicate links. Why: repeat imports must preserve existing data and never recreate other users' questions.
- Difficulty is nullable with five levels in DIFFICULTIES, rendered through DifficultyPicker/DifficultyStars across create/edit, filters, cards and details; legacy easy/medium/hard map to 1/3/5 stars. Why: shared mapping keeps existing questions and archive exports compatible.
- Official status is assigned on insert and protected on update by database triggers; admin approval uses the role-checked admin_set_official RPC. Why: badges must not be forgeable by clients.
- Critical UI mutations use useConfirmation with a captured action and an explicit cancel choice. Why: initial clicks and repeated pending clicks must not perform destructive or status-changing work.
- Solutions start collapsed and are fetched only when shown on cards and details. Why: users must choose before seeing solution steps, and unopened cards must not generate extra solution reads.
- Profile SELECT access is limited to the owner and administrators in database policies; never restore public profile reads. Why: the owner explicitly requires private profiles.

- Visual styling stays in shared semantic tokens and presentation classes; do not alter data flows for a redesign. Why: keep the existing security and interaction rules intact.
- Exam types live in `EXAMS` (`src/lib/constants.ts`) and must match the `exam_type` check constraints on `questions` and `topics`. Why: a type missing from either side makes saves fail.
- Görsel Atölye (`/atolye`): client-only SVG, maths in `src/lib/atelier.ts`; writes nothing.
- Deneme Takibi (`/deneme`): rules in `src/lib/trials.ts` (`TRACKS` keys match the `track` check on `trial_exams`), screens in `trial-panels.tsx`; only the owner writes, a coach reads via `coach_links` made by the `join_coach` RPC. Why: profiles are private; coaches never write.
- AI trial analysis (`api/deneme-analizi.ts` + `trial-analysis.server.ts`): verifies the bearer token, reads trials through the caller's client, returns strict JSON (`student`, `coach`); runs only from the button. Why: summary must come from rows the caller may read.
- Query keys also start with `trials`, `coach`, `study`, `arena`, `focus`, `chat`, `roles`.
- Study/arena/focus maths: `src/lib/study.ts`. Arena reads only via `arena_leaderboard()`; `arena_samples` rows come as `is_sample`. Why: samples never mix with real students.
- Arena's 50 seats: `tg_arena_limit` trigger.
- Coach = `coach` role via `admin_set_coach` only; `/koc` redirects in `beforeLoad`, RLS decides data.
- Packages (`packageAllows`) only filter menus, never permissions.
- Profile updates need an explicit column grant.
- `discussion_messages` trigger writes `author_name`. Why: profiles are private.
- Focus minutes reach `study_sessions` only after confirmation (`focus_session_id` unique).
- Archive JSON v2 (v1 restores).
- Odak Modu is removed: `/odak` only redirects to `/arena`; its tables stay and `focus_sessions` remain in the archive JSON. Why: no data loss, old backups still restore.
- Brand is "Rotanet", but the archive `format` literal stays `sorukampus-arsiv`. Why: backups made before the rename must still restore.
- `PACKAGE_PRICE_TL` is the only price source; no payment provider yet.
- Solution videos: `solutions.youtube_id` and/or `video_path` (private `cozum-videolari` bucket); rules in `video-rules.ts`; loaded on tap; not in archive JSON.
- Points/levels/badges: derived in `src/lib/progress.ts`, never stored.
- Like/save/follow are optimistic; the refetch decides.

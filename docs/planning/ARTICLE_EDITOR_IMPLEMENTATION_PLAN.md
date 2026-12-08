# Artikel Editor and Publishing System Implementation Plan

## 1. Goal

Replace the current Markdown textarea editor with a professional newsroom CMS experience while preserving the existing Next.js, Prisma, Supabase, shadcn/ui, authentication, media, SEO, search, and public article architecture.

The implementation must:

- keep existing published articles, URLs, media, authors, categories, topics, and SEO values intact;
- use Tiptap JSON as the primary article body format;
- keep generated and sanitized HTML as a derived rendering format;
- add a private, accurate article preview;
- add draft, review, scheduled, published, and archived workflow states;
- schedule publishing reliably with one Supabase `pg_cron` worker;
- record article revisions and allow restoration;
- enforce privacy and authorization in Server Actions, Route Handlers, public data access, and Supabase RLS.

No implementation should begin until this plan is approved.

## 2. Existing Architecture Assessment

### 2.1 Application and UI

- Next.js App Router 16.4.6 is used with React 19.3.0 and Tailwind CSS 4.
- The admin panel already uses shadcn-compatible components, server components, Server Actions, and request-time rendering.
- [src/app/(admin)/admin/components/article-editor.tsx](/Users/dandiramdani/Projects/aktualin/aktualin.com/src/app/(admin)/admin/components/article-editor.tsx) is the current article editor. It is a Markdown textarea with lightweight formatting buttons.
- [src/app/(admin)/admin/articles/page.tsx](/Users/dandiramdani/Projects/aktualin/aktualin.com/src/app/(admin)/admin/articles/page.tsx) is a client-capable server-rendered data table with status filtering and search.
- [src/app/(admin)/admin/actions.ts](/Users/dandiramdani/Projects/aktualin/aktualin.com/src/app/(admin)/admin/actions.ts) owns article create/update/delete and currently allows direct status changes.
- [src/app/(site)/artikel/[slug]/page.tsx](/Users/dandiramdani/Projects/aktualin/aktualin.com/src/app/(site)/artikel/[slug]/page.tsx) is the public article layout and SEO source of truth.
- [src/app/components/article-content.tsx](/Users/dandiramdani/Projects/aktualin/aktualin.com/src/app/components/article-content.tsx) renders the existing Markdown-derived HAST tree.

### 2.2 Content Model

[prisma/schema.prisma](/Users/dandiramdani/Projects/aktualin/aktualin.com/prisma/schema.prisma) already has:

- `Article`
- `ArticleStatus`: `DRAFT`, `IN_REVIEW`, `PUBLISHED`, `ARCHIVED`
- Markdown body in `Article.content`
- Plain-text body in `Article.contentText`
- category, author, reviewer, cover, social image, topics, publication date, SEO fields, and media links
- cache and search invalidation helpers
- published-only public access logic in [src/lib/content.ts](/Users/dandiramdani/Projects/aktualin/aktualin.com/src/lib/content.ts)

The current public query already prevents drafts and future-dated publications from appearing. It will remain the public access gate, but it will also be reinforced with database RLS and a new scheduled state.

### 2.3 Authentication and Authorization

- Supabase Auth validates JWT identity.
- [src/lib/auth/dal.ts](/Users/dandiramdani/Projects/aktualin/aktualin.com/src/lib/auth/dal.ts) maps the identity to a `User` profile and role.
- Existing staff roles are `ADMIN`, `WRITER`, and `REVIEWER`.
- Public reader accounts use `CUSTOMER`.
- The admin layout and article actions already use server-side role checks.

### 2.4 Storage and Supabase

- Supabase or R2-compatible S3 is used for media objects.
- Media metadata is stored in `MediaAsset`.
- Existing migrations contain some Supabase RLS work for research and search, but the existing Article table does not have an article-specific RLS policy migration.
- `pgvector` and search indexing infrastructure already exist.

### 2.5 Reuse Constraints

The implementation should reuse the existing:

- article routes and public URL format;
- category, topic, author, cover, and social-image selection;
- media upload and `MediaAsset` flows;
- slug generation and collision handling;
- SEO metadata helpers;
- public article layout components;
- cache invalidation and search indexing helpers;
- role, session, and Supabase Auth infrastructure.

## 3. Proposed Architecture

### 3.1 Content Representation

The Article body will move to a dual-format model:

- `contentJson`: canonical Tiptap JSONB;
- `contentHtml`: generated, sanitized HTML used for fast read-side compatibility and preview;
- `content`: retained as a compatibility Markdown/text or migrated source field during the transition;
- `contentText`: generated plain text for search and summaries.

Rules:

1. Tiptap JSON is the canonical editor representation.
2. HTML is never accepted directly from the browser.
3. HTML is generated only by a server-side Tiptap JSON-to-HTML converter.
4. HTML is sanitized against an explicit schema before storage.
5. Embed nodes are stored structurally, not as arbitrary HTML.
6. Existing Markdown articles remain readable and editable; a one-time migration or lazy migration converts/backs up them for editing.
7. Public rendering uses an allowlisted Tiptap/HTML rendering path and existing public layout components.

### 3.2 Editorial Workflow

Add `SCHEDULED` to `ArticleStatus` while retaining `DRAFT`, `IN_REVIEW`, `PUBLISHED`, and `ARCHIVED`.

States and transitions:

- `DRAFT`: private and editable.
- `IN_REVIEW`: private and editable by authorized staff; not public.
- `SCHEDULED`: private until `scheduledAt <= now()` and editable/reschedulable/cancelable.
- `PUBLISHED`: public only when `publishedAt != null` and `publishedAt <= now()`.
- `ARCHIVED`: removed from normal listings and feeds while preserving history.

Publishing is explicit. Saving an existing published article will not change it to published or move `publishedAt`. It will require one of the explicit publish, unpublish, schedule, reschedule, cancel, or archive actions.

Suggested role matrix:

| Capability | ADMIN | REVIEWER | WRITER |
|---|---:|---:|---:|
| Create and draft | Yes | Yes | Yes |
| Edit owned article | Yes | Yes | Yes |
| Edit other articles | Yes | Yes | No |
| Submit for review | Yes | Yes | Yes |
| Publish or unpublish | Yes | Yes | No |
| Schedule/reschedule/cancel | Yes | Yes | No |
| Archive | Yes | Yes | No |
| Delete/soft-delete | Yes | No | No |

The existing role system will be reused; no fifth role will be introduced.

### 3.3 Save and Revision Actions

Separate article mutations instead of relying on a generic status form:

- `saveDraftAction`
- `saveArticleChangesAction`
- `scheduleArticleAction`
- `rescheduleArticleAction`
- `cancelScheduleAction`
- `publishArticleAction`
- `unpublishArticleAction`
- `archiveArticleAction`
- `restoreArticleRevisionAction`

Each action will:

1. authenticate with `requireRole`;
2. validate a Zod payload;
3. enforce action-specific role permission;
4. verify article existence and deletion state;
5. use a Prisma transaction for metadata and revision creation;
6. invalidate caches and search indexing only after a successful write;
7. revalidate the public article and relevant admin routes.

`saveDraftAction` and autosave will never transition to `PUBLISHED` or `SCHEDULED`. Autosave will be debounced and will only run after a minimum editor readiness and dirty-state check.

### 3.4 Revision Model

Add `ArticleRevision` with:

- `id`
- `articleId`
- `revisionNumber`
- `title`
- `kicker`
- `summary`
- `contentJson`
- `contentHtml`
- `content` compatibility copy
- `contentText`
- SEO and publication metadata snapshot
- category/author/cover/social-image/topic relationships or IDs
- `status`
- `savedById`
- `createdAt`

Meaningful revisions are created only when an editor explicitly saves, autosave commits a content change, or a publishing action changes state. Consecutive unchanged autosaves must not create revisions.

Restoring a revision creates a new draft/revision snapshot containing the old values. It must not publish or schedule the article. Publishing state is preserved or reset to draft according to the approved restore policy, defaulting to draft for safety.

### 3.5 Preview Architecture

Create a private preview route such as:

`/admin/articles/[id]/preview`

The route will:

- require `ADMIN`, `WRITER`, or `REVIEWER`;
- load only the identified article;
- disallow deletion and public publication conditions;
- set `robots: noindex,nofollow`;
- reuse the public article presentation components for title, subtitle, author, category, cover, body, topics, and responsive layout;
- show a desktop/tablet/mobile preview selector.

Unsaved editor changes will be previewed through the same public `ArticlePresentation` component in a client-side private preview panel. Save-before-preview is also supported for a persisted preview route. The preview must never expose a stable public URL or draft content via public APIs.

Add a shared:

- `ArticleHeaderPreview`
- `ArticleBodyPresentation`
- `ArticleReaderLayout`

The public page will remain the composition source, but both public and preview modes will use the shared presentation components.

## 4. Database Migration Strategy

Create a single additive Prisma migration before data backfills.

### 4.1 Article Changes

Adapt [prisma/schema.prisma](/Users/dandiramdani/Projects/aktualin/aktualin.com/prisma/schema.prisma) with:

- `SCHEDULED` enum value;
- `scheduledAt DateTime?`;
- `contentJson Json?`;
- `contentHtml String?`;
- `deletedAt DateTime?`;
- optional review and publication metadata already partially present;
- `revisions ArticleRevision[]`;
- indexes for `status, scheduledAt`, `deletedAt, publishedAt`, and slug uniqueness.

Keep `content` initially so existing data and public pages are not invalidated. Add a migration/backfill stage that:

1. copies current Markdown `content` into a compatibility snapshot;
2. sets `contentText`;
3. creates `contentJson` only for newly converted source if conversion is reliable;
4. leaves legacy Markdown rows marked for lazy or batch conversion;
5. generates `contentHtml` through a server-safe converter;
6. creates no revisions for the initial migration.

Never overwrite existing `content` until Tiptap conversion is validated.

### 4.2 Soft Deletion

Use `deletedAt` rather than hard deletion. Public queries and sitemap/feed queries must include `deletedAt: null`. Admin delete actions require confirmation and are available only to administrators. Published article deletion remains blocked or requires an additional destructive confirmation and explicit unpublish/archive step.

### 4.3 Revision Table

Add a foreign key from `ArticleRevision.articleId` to `Article.id` with `CASCADE`. Store relation snapshots as scalar IDs or topic-ID arrays where necessary so the revision can be restored without ambiguity.

Add an index on `(articleId, createdAt)` and unique `(articleId, revisionNumber)`.

### 4.4 Publishing Failure Log

Add `ArticlePublishLog` or use a dedicated scheduling table with:

- `id`
- `articleId`
- `attemptedAt`
- `outcome`
- `errorCode`
- `errorMessage`
- `cronRunId`
- `createdAt`

Successful and failed attempts must be recorded. A failed article remains `SCHEDULED` and is retried until it succeeds or an authorized editor changes/cancels it.

## 5. Tiptap Extension Selection

Use only Tiptap OSS and MIT-compatible dependencies.

Base packages:

- `@tiptap/react`
- `@tiptap/starter-kit`
- `@tiptap/extension-underline`
- `@tiptap/extension-highlight`
- `@tiptap/extension-text-align`
- `@tiptap/extension-text-style`
- `@tiptap/extension-link`
- `@tiptap/extension-image`
- `@tiptap/extension-table`
- `@tiptap/extension-table-row`
- `@tiptap/extension-table-header`
- `@tiptap/extension-table-cell`
- `@tiptap/extension-character-count`
- `@tiptap/extension-placeholder`
- `@tiptap/suggestion` for slash commands
- `bubble-menu` and `floating-menu` exports from Tiptap

Custom nodes:

- media image with URL, alt, caption, credit, alignment, width, and internal asset ID;
- YouTube embed;
- X/Twitter embed;
- Instagram embed;
- TikTok embed;
- Spotify embed;
- Google Maps embed;
- custom iframe.

Custom custom-iframe nodes store only provider, URL, width, height, alignment, and optional title. Arbitrary HTML is not stored in the canonical JSON.

Provider allowlist:

- `youtube.com`, `youtu.be`, `youtube-nocookie.com`
- `x.com`, `twitter.com`
- `instagram.com`
- `tiktok.com`
- `open.spotify.com`
- `google.com/maps`, `maps.google.com`

The custom iframe dialog requires an allowlisted HTTPS URL. Unsupported providers are rejected. no JavaScript or arbitrary HTML is executed in the editor or public article renderer.

Tables:

- use the Tiptap table extension for add/remove rows and columns and resizable columns;
- merge/split support will only be enabled if available in the chosen OSS table package version;
- header rows are represented with table header nodes.

Image upload:

- paste/drop files into the editor;
- reuse the existing media upload server route or presigned flow;
- validate MIME type and size;
- store through `MediaAsset`;
- add alt text, caption, credit, alignment, and dimensions;
- never use remote pasted HTML or unverified remote image URLs.

Editor UI:

- top save/preview/publication toolbar;
- centered title/subtitle canvas;
- sticky desktop formatting toolbar;
- bubble menu;
- floating block menu;
- slash command menu;
- right settings sidebar;
- mobile single-column fallback;
- fullscreen mode;
- undo/redo;
- word/character count and reading-time estimate;
- autosave indicator.

## 6. Scheduled Publishing Architecture

### 6.1 Components

The scheduled publishing path is:

1. Editor Server Action writes `status=SCHEDULED` and a WIB/UTC-correct `scheduledAt`.
2. A single recurring Supabase `pg_cron` job executes every minute.
3. The cron job calls one Supabase Edge Function over `pg_net`.
4. The Edge Function authenticates and validates the request.
5. The Edge Function calls one PostgreSQL RPC, not row updates directly.
6. The RPC atomically claims due articles and transitions them to `PUBLISHED`.
7. Success/failure is logged by article ID.
8. Cache and search revalidation are performed by the Edge Function or a follow-up worker action.

### 6.2 SQL RPC

The RPC should:

- select only `status='SCHEDULED'` and `scheduledAt <= now()`;
- use `FOR UPDATE SKIP LOCKED`;
- validate required title, slug, summary, category, author, and body;
- transition eligible rows atomically to `PUBLISHED`;
- set `publishedAt` to `now()`;
- set `scheduledAt` to `null`;
- update `updatedAt`;
- return published IDs and any validation failures;
- be idempotent so repeated cron runs publish no article twice.

The worker should be concurrency-safe. `SKIP LOCKED` plus the status transition in one transaction prevents duplicate publication.

### 6.3 Cron and pg_net

Create migrations that enable:

- `pg_cron`
- `pg_net`
- `pgsodium` or the installed Vault implementation supported by the project

Create one cron job:

- name: `publish-scheduled-articles`
- schedule: `* * * * *`
- action: HTTP POST to the Edge Function URL
- service-to-service secret read from Supabase Vault

Do not commit project URLs or secrets. Vault setup will be documented and the migration will reference a named secret key only.

### 6.4 Edge Function

Create `supabase/functions/publish-scheduled-articles/index.ts`.

The Edge Function will:

- require an expected service secret or signed request header;
- verify method and request size;
- call the PostgreSQL RPC using Supabase server credentials;
- return structured counts and failures;
- write or return retry details without exposing credentials;
- never publish rows directly outside the RPC.

### 6.5 Timezone Handling

- Store UTC in PostgreSQL `TIMESTAMPTZ`.
- Accept scheduling in Asia/Jakarta (WIB).
- Convert to a `Date`/ISO timestamp only on the server.
- Reject times in the past for initial scheduling.
- Rescheduling can preserve existing `publishedAt` but must not publish early.
- Display scheduled times with an explicit WIB label and consistent Jakarta timezone formatter.
- Display no timezone abbreviation that can be mistaken for UTC.

## 7. Preview and Public Rendering

Extract the public article composition into reusable components under `src/app/components` or an appropriate existing content module.

Public visibility rules:

- public card/feed/sitemap/search data requires `PUBLISHED`, `publishedAt <= now`, and `deletedAt = null`;
- scheduled, draft, review, archived, and deleted articles are excluded;
- public article routes enforce the same conditions again;
- public APIs must never accept an article ID and return unpublished content;
- preview routes require server-side role authorization.

The public article page will continue to render Markdown compatibility content until migrated. After migration, Tiptap JSON/HTML rendering will be the preferred path.

## 8. Article Dashboard

Extend [src/app/(admin)/admin/articles/page.tsx](/Users/dandiramdani/Projects/aktualin/aktualin.com/src/app/(admin)/admin/articles/page.tsx):

- add status counts for draft, in review, scheduled, published, and archived;
- add title, author, category, status, modified date, scheduled date, and published date columns;
- add status/category/author filters;
- add sorting and server-side pagination;
- add a dedicated scheduled articles view;
- add search across title, slug, author, and category;
- add appropriate bulk actions only for authorized roles;
- preserve existing data-table patterns.

Suggested route:

- `/admin/articles?status=SCHEDULED`
- optionally `/admin/articles/scheduled`

Avoid dashboard-wide client state for large lists; use URL search params and server-rendered pages.

## 9. RLS and Security

### 9.1 Supabase RLS

Add Article RLS:

- `anon` and `authenticated` have SELECT only for published, non-deleted, due articles;
- staff with matching `User.role` and `isActive=true` may read drafts and scheduled articles;
- only `ADMIN`, `REVIEWER`, and `WRITER` may insert/update according to the role matrix;
- publish/schedule/archive transitions are restricted to `ADMIN` and `REVIEWER`;
- delete is restricted to `ADMIN`;
- `ArticleRevision` and publish logs are staff-only;
- direct client writes remain denied.

RLS functions should look up the active profile from `public.User` and compare `auth.uid()::text`.

The Supabase database migration must enable RLS on:

- `Article`
- `ArticleRevision`
- `ArticlePublishLog`
- new scheduling-related tables.

### 9.2 Server-Side Security

- validate every form and route input with Zod;
- reject direct browser-set status transitions;
- enforce action-specific authorization independently of RLS;
- sanitize and convert Tiptap JSON on the server;
- validate URLs and provider domains;
- disallow `javascript:`, arbitrary iframe `srcdoc`, event handlers, and script nodes;
- verify uploaded MIME type, size, dimensions, and storage ownership;
- use soft deletion for referential integrity;
- rate-limit publishing/preview actions where appropriate;
- log ingestion and destructive operations.

### 10. Files to Create or Modify

The exact file list may change after implementation review, but the planned scope is:

### Schema and migrations

- `prisma/schema.prisma`
- `prisma/migrations/YYYYMMDD_article_editor_system/migration.sql`
- `supabase/functions/publish-scheduled-articles/index.ts`
- `supabase/migrations/...` for cron, pg_net, Vault, RPC, and RLS

### Admin UI

- `src/app/(admin)/admin/components/article-editor.tsx`
- `src/app/(admin)/admin/articles/page.tsx`
- `src/app/(admin)/admin/articles/[id]/page.tsx`
- `src/app/(admin)/admin/articles/new/page.tsx`
- `src/app/(admin)/admin/actions.ts`
- new revision history and preview components
- new private preview route under `/admin/articles/[id]/preview`
- new Tiptap editor module and toolbar components under `src/app/(admin)/admin/components/editor/`
- new publish/schedule confirmation dialogs under existing shadcn conventions

### Content and rendering

- `src/lib/content.ts`
- `src/lib/markdown/render.ts`
- `src/app/components/article-content.tsx`
- `src/app/(site)/artikel/[slug]/page.tsx`
- new shared article presentation components
- new server-side Tiptap JSON/HTML conversion and sanitization utilities
- new structured embed allowlist and validators

### Scheduling

- article scheduling server actions
- published scheduling RPC and publish log Prisma model
- cache/search revalidation after publication

### Tests

- `src/lib/editor/*.test.ts`
- `src/app/(admin)/admin/actions.test.ts` or equivalent test location
- Playwright flows for creation, editing, preview, scheduling, publish confirmation, and reschedule
- SQL/RLS verification tests

### Documentation

- `ARTICLE_EDITOR_ARCHITECTURE.md`
- `ARTICLE_PUBLISHING_WORKFLOW.md`
- `ARTICLE_DATABASE_SCHEMA.md`
- `ARTICLE_SCHEDULING_SETUP.md`
- `ARTICLE_SECURITY.md`

## 11. Testing Strategy

Use the smallest relevant test runner for each layer:

### Unit and integration tests

- slug collision and unique slug behavior;
- Zod validation;
- timezone conversion and WIB scheduling;
- Tiptap JSON serialization;
- HTML sanitization;
- embed provider allowlist;
- plain-text extraction;
- revision snapshot creation;
- restore behavior;
- action role authorization;
- no implicit published transition.

### Publishing tests

- schedule future article;
- prevent publication before `scheduledAt`;
- publish exactly at or after `scheduledAt`;
- prevent early public visibility;
- reschedule to a future time;
- cancel scheduled status;
- concurrent cron executions publish each article once;
- failed publishing remains scheduled and creates a failure log;
- retry succeeds without duplicate publication;
- publish RPC is idempotent.

### RLS tests

- anonymous public article select;
- anonymous draft/scheduled/archived/deleted select denied;
- authenticated reader select of draft denied;
- staff read based on role;
- writer cannot publish or delete;
- reviewer/admin publishing permissions;
- client direct mutations denied;
- revision and publish-log access denied to readers.

### UI tests

- create article as draft;
- edit and autosave;
- preview private draft;
- edit existing published article without changing publication state;
- save changes explicitly;
- schedule, reschedule, and cancel;
- publish confirmation;
- unpublish confirmation;
- archive confirmation;
- delete confirmation;
- desktop/tablet/mobile preview.

### Build checks

- Prisma generate;
- Prisma migration status;
- Next.js typecheck/build;
- lint where available;
- public sitemap/feed no draft or scheduled leakage;
- public and preview metadata robots behavior.

## 12. Implementation Phases

### Phase 1 — Schema and compatibility

- add scheduled state, JSON/HTML/deletion fields, revisions, publish log;
- migrate or back up existing content;
- generate Prisma client;
- add RLS and public visibility SQL;
- add unit tests for schema conversions.

### Phase 2 — Server actions and publishing

- split save and publishing mutations;
- implement role checks and Zod validation;
- implement revision snapshots;
- implement soft delete and restore;
- implement scheduling RPC and Edge Function;
- configure cron and Vault setup only in the deployment environment.

### Phase 3 — Tiptap editor

- add OSS Tiptap packages;
- replace the Markdown textarea;
- implement toolbar, menus, slash commands, tables, media, and embeds;
- implement JSON storage, HTML generation, and sanitized rendering;
- implement autosave and dirty-state indicators.

### Phase 4 — Preview and public layout

- extract shared article presentation components;
- implement private preview route;
- verify public layout parity;
- add robots protection and route authorization;
- ensure public APIs remain published-only.

### Phase 5 — Dashboard and operations

- extend article counts and filters;
- add scheduled view;
- add pagination and server-side sorting;
- add revision comparison and restore UI;
- add publishing log and retry visibility.

### Phase 6 — Verification and documentation

- run migration checks and RLS tests;
- run integration and browser tests;
- run build and lint;
- update all five documentation files;
- perform a staged Supabase deployment and scheduled-publishing smoke test.

## 13. Migration and Deployment Risks

### Known risks

- the existing body is Markdown, while Tiptap requires JSON;
- body conversion can lose custom directives or unsupported HTML;
- scheduled status enum changes require generated Prisma updates;
- existing cache tags and public queries must remain published-only;
- Edge Function deployment and pg_cron configuration require separate Supabase environment setup;
- direct Prisma connectivity may bypass RLS; server authorization remains mandatory;
- editor autosave races with explicit publish/save actions;
- scheduled concurrent workers need database-level locking.

### Mitigations

- preserve `content` as a compatibility field;
- add `contentJson` and `contentHtml` incrementally;
- batch-convert and verify legacy content before removing Markdown support;
- use explicit state-transition actions instead of generic status writes;
- use database RPC and `FOR UPDATE SKIP LOCKED`;
- write all due publishing attempts to a result log;
- serialize editor saves per article or use optimistic `updatedAt` checks;
- add RLS and server-side role checks as independent defenses;
- use staged migrations and smoke tests before production.

## 14. Acceptance Criteria

Implementation is complete only when:

- editors can create, save, review, schedule, preview, publish, unpublish, archive, restore, and soft-delete articles;
- the body is stored as Tiptap JSON and generated HTML is sanitized;
- unsaved and saved private previews do not leak draft content;
- scheduled articles remain unavailable publicly before `scheduledAt`;
- one cron job publishes due articles exactly once under concurrent worker executions;
- timezone conversion is correct for Asia/Jakarta;
- published article edits do not automatically alter publication state;
- revisions are recorded and restorable without publication;
- public feeds, sitemap, search, and article routes exclude private articles;
- RLS denies anonymous/direct draft access;
- the dashboard provides counts, filters, pagination, scheduling, and bulk actions appropriate to role;
- build, tests, migration checks, and scheduled publishing smoke tests pass;
- architecture, workflow, schema, scheduling, and security documents are complete.

## 15. Approval Needed

This plan defines the implementation scope and migration strategy. Stop here as requested. Implementation should begin only after explicit approval.

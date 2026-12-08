# Article Security

- Authentication and role checks run in Server Actions and Route Handlers.
- Supabase RLS protects public, staff, revision, and publish-log access.
- Public users cannot select drafts, scheduled articles, archived articles, or deleted articles.
- Only `ADMIN` and `REVIEWER` perform explicit publication state transitions.
- Tiptap embed nodes store provider and URL fields instead of arbitrary HTML.
- Generated HTML must be sanitized before public rendering.
- Media URLs and uploads are validated server-side.
- Private preview routes use `robots: noindex,nofollow`.
- Original media and private article content remain outside public unauthenticated APIs.

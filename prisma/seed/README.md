# Seed data

Pure demo data read by [`prisma/seed.ts`](../seed.ts). Edit the JSON here to
change what gets seeded — no code changes needed.

| File             | Contents                                                        |
| ---------------- | --------------------------------------------------------------- |
| `users.json`     | Demo accounts (ADMIN / WRITER / REVIEWER / CUSTOMER).           |
| `categories.json`| `{ categories, children }` — top-level + child categories.      |
| `topics.json`    | Featured topics.                                                |
| `links.json`     | Footer / social / utility / share link groups.                  |
| `articles.json`  | Sample articles (body, quote, list, embeds, cover/gallery refs).|

Not here, on purpose:

- **Content strings** live in [`src/lib/strings.ts`](../../src/lib/strings.ts),
  the app's single source of truth, and are seeded from there.
- **Media** (photos, avatars, the sample video) is indexed in
  [`seed-images.ts`](../seed-images.ts) and materialised into
  [`media-manifest.json`](../media-manifest.json) by the image migration script.

## Notes

- Everyone here is fictional; stories are layout placeholders, not real reports.
- Seeding is **destructive** for demo content, but only removes the accounts
  listed in `users.json` from Supabase Auth — other identities (e.g. a real
  admin) are left intact.
- All demo accounts share the password in `SEED_USER_PASSWORD`
  (default `aktualin-dev-2026`).

# Article Editor Architecture

## Content model

- Tiptap JSON is the canonical editor representation in `Article.contentJson`.
- Server-generated, sanitized Tiptap HTML is stored in `Article.contentHtml`.
- Markdown compatibility content remains in `Article.content` for existing public rendering and migration safety.
- `Article.contentText` is derived plain text for search.

## Presentation

- The public article page remains the layout source for reader presentation.
- Private previews use the same article header, cover, metadata, body, and responsive layout patterns.
- Public article rendering continues to require `PUBLISHED`, a due `publishedAt`, and `deletedAt = null`.

## Media

- All editorial media inputs use the shared `MediaPickerModal`.
- The modal supports the Supabase media library, local image upload, URL import, and multiple selection.
- Uploading remains authenticated through the existing `/api/admin/uploads` endpoints.

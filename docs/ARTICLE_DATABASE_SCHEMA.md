# Article Database Schema

The Prisma migration `20261209030000_article_editor_system` adds:

- `ArticleStatus.SCHEDULED`
- `Article.contentJson`
- `Article.contentHtml`
- `Article.scheduledAt`
- `Article.deletedAt`
- `ArticleRevision`
- `ArticlePublishLog`

Indexes cover scheduled publication, deletion/publication filtering, revisions, and publish logs. Existing article URLs and `Article.content` remain compatible during migration.

Use UTC `TIMESTAMPTZ`/Prisma `DateTime` values in PostgreSQL. The editor accepts WIB (`Asia/Jakarta`) values and converts them to UTC on the server.

# Article Publishing Workflow

## States

- `DRAFT`: private and editable.
- `IN_REVIEW`: private and awaiting editorial approval.
- `SCHEDULED`: private until `scheduledAt`.
- `PUBLISHED`: public after `publishedAt <= now()`.
- `ARCHIVED`: removed from normal listings.

## Actions

Save actions do not publish automatically. Publishing, scheduling, rescheduling, cancellation, unpublishing, and archiving are separate confirmed server actions.

## Scheduled publication

One cron job invokes the `publish-scheduled-articles` Edge Function every minute. The Edge Function calls `publish_due_articles()`. The RPC uses `FOR UPDATE SKIP LOCKED`, status validation, idempotent updates, and publish logs.

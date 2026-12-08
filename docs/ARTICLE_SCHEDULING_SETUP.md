# Article Scheduling Setup

1. Deploy `supabase/functions/publish-scheduled-articles/index.ts`.
2. Set the Edge Function secret `PUBLISHER_SECRET`.
3. Enable `pg_cron`, `pg_net`, and `vault`.
4. Store Vault secrets:
   - `aktualin_project_url`
   - `aktualin_service_role_key`
   - `aktualin_publisher_secret`
5. Apply `supabase/migrations/20261209030000_article_editor_publishing.sql`.

The migration creates the `aktualin-publish-scheduled-articles` cron job. It runs every minute and invokes the Edge Function. Never commit service-role keys or publisher secrets.

Verify with:

```sql
select * from cron.job
where jobname = 'aktualin-publish-scheduled-articles';

select public.publish_due_articles();
```

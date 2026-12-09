-- Daily reader digest cron (06:00 WIB = 23:00 UTC).
-- Calls /api/cron/reader-digest using the shared cron_config secrets.
-- The route is idempotent-ish via an advisory lock and per-user lastArticleDigestAt.

create or replace function public.reader_digest_via_http()
returns void language plpgsql as $fn$
declare
  site_url text := (select value from public.cron_config where name = 'site_url');
  cron_secret text := (select value from public.cron_config where name = 'cron_secret');
begin
  if site_url is null or cron_secret is null then
    raise notice 'cron_config missing';
    return;
  end if;
  perform net.http_post(
    url := site_url || '/api/cron/reader-digest',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || cron_secret,
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$fn$;

do $$
declare
  job_id bigint;
begin
  select jobid into job_id from cron.job where jobname = 'reader-article-digest';
  if job_id is not null then
    perform cron.unschedule(job_id);
  end if;
exception when others then
  raise notice 'cron.job tidak terbaca: %', sqlerrm;
end $$;

do $$
begin
  perform cron.schedule('reader-article-digest', '0 23 * * *', $job$select public.reader_digest_via_http()$job$);
exception when others then
  raise notice 'Penjadwalan reader-article-digest dilewati: %', sqlerrm;
end $$;

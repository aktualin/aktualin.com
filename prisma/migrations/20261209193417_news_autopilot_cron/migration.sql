-- News autopilot: find viral candidates -> generate draft -> attach cover -> publish.
-- Runs every 15 minutes via pg_cron + pg_net. Reuses public.cron_config
-- (site_url, cron_secret) created by 20261209150000_publish_cron.
-- Secret is NEVER stored in this migration.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Lease/lock table used by the app to avoid overlapping runs.
create table if not exists public.news_autopilot_lock (
  name text primary key,
  locked_at timestamptz not null default now(),
  locked_by text,
  expires_at timestamptz not null
);
alter table public.news_autopilot_lock enable row level security;
revoke all on public.news_autopilot_lock from anon, authenticated;

create or replace function public.run_news_autopilot()
returns void language plpgsql as $fn$
declare
  site_url text := (select value from public.cron_config where name = 'site_url');
  cron_secret text := (select value from public.cron_config where name = 'cron_secret');
begin
  if site_url is null or cron_secret is null then
    raise notice 'cron_config missing (site_url/cron_secret); news autopilot skipped';
    return;
  end if;
  perform net.http_post(
    url := site_url || '/api/cron/news-autopilot?limit=1',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || cron_secret,
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
end;
$fn$;

-- Idempotent schedule (every 15 minutes).
do $$
declare
  job_id bigint;
begin
  select jobid into job_id from cron.job where jobname = 'news-autopilot';
  if job_id is not null then
    perform cron.unschedule(job_id);
  end if;
exception when others then
  raise notice 'cron.job not readable: %', sqlerrm;
end $$;

do $$
begin
  perform cron.schedule('news-autopilot', '*/15 * * * *', $job$select public.run_news_autopilot()$job$);
exception when others then
  raise notice 'news-autopilot schedule skipped: %', sqlerrm;
end $$;

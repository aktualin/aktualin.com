-- Daily scrape (SerpAPI / page) -> auto-published articles + Telegram notify.
-- Runs once per day at 07:00 WIB (00:00 UTC).

CREATE TYPE "ScrapeSourceKind" AS ENUM ('PAGE', 'SERPAPI');

CREATE TABLE "ScrapeSource" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" "ScrapeSourceKind" NOT NULL DEFAULT 'SERPAPI',
  "target" TEXT NOT NULL,
  "categorySlug" TEXT NOT NULL DEFAULT 'viral',
  "linkSelector" TEXT,
  "contentSelector" TEXT,
  "maxItems" INTEGER NOT NULL DEFAULT 5,
  "allowFullText" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastRunAt" TIMESTAMPTZ,
  "lastError" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ScrapeSource_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ScrapeRun" (
  "id" TEXT NOT NULL,
  "sourceId" TEXT,
  "trigger" TEXT NOT NULL DEFAULT 'CRON',
  "status" TEXT NOT NULL DEFAULT 'RUNNING',
  "startedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMPTZ,
  "found" INTEGER NOT NULL DEFAULT 0,
  "imported" INTEGER NOT NULL DEFAULT 0,
  "published" INTEGER NOT NULL DEFAULT 0,
  "failed" INTEGER NOT NULL DEFAULT 0,
  "error" TEXT,
  "items" JSONB NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT "ScrapeRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ScrapeSource_isActive_kind_idx" ON "ScrapeSource"("isActive", "kind");
CREATE INDEX "ScrapeRun_startedAt_idx" ON "ScrapeRun"("startedAt");
CREATE INDEX "ScrapeRun_sourceId_startedAt_idx" ON "ScrapeRun"("sourceId", "startedAt");
CREATE INDEX "Article_originalUrl_idx" ON "Article"("originalUrl");

ALTER TABLE "ScrapeRun"
  ADD CONSTRAINT "ScrapeRun_sourceId_fkey"
  FOREIGN KEY ("sourceId") REFERENCES "ScrapeSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- pg_cron + pg_net (idempotent). Reuses cron_config(site_url, cron_secret).
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.run_daily_scrape()
returns void language plpgsql as $fn$
declare
  site_url text := (select value from public.cron_config where name = 'site_url');
  cron_secret text := (select value from public.cron_config where name = 'cron_secret');
begin
  if site_url is null or cron_secret is null then
    raise notice 'cron_config missing (site_url/cron_secret); daily scrape skipped';
    return;
  end if;
  perform net.http_post(
    url := site_url || '/api/cron/scrape-daily',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || cron_secret,
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
end;
$fn$;

do $$
declare job_id bigint;
begin
  select jobid into job_id from cron.job where jobname = 'daily-scrape';
  if job_id is not null then perform cron.unschedule(job_id); end if;
exception when others then
  raise notice 'cron.job not readable: %', sqlerrm;
end $$;

do $$
begin
  -- 00:00 UTC = 07:00 WIB (Asia/Jakarta, UTC+7), once per day.
  perform cron.schedule('daily-scrape', '0 0 * * *', $job$select public.run_daily_scrape()$job$);
exception when others then
  raise notice 'daily-scrape schedule skipped: %', sqlerrm;
end $$;

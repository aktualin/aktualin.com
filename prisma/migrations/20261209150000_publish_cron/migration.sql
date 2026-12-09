-- Fase 11 — Scheduler publikasi.
--
-- Two mechanisms, same gate (≥2 sumber independen dari ArticleSource):
--   1. pg_cron → pg_net → POST /api/cron/publish (route menjalankan gate
--      lengkap + revalidasi cache). Aktifkan blok di bawah setelah URL situs
--      produksi dan CRON_SECRET tersedia; simpan secret di vault, jangan
--      tulis literal di migration.
--   2. Fallback SQL langsung (fungsi publish_scheduled_articles): terbit &
--      catat ArticlePublishLog tanpa HTTP. Selalu aktif lewat pg_cron tiap
--      5 menit — aman dijalankan bersama jalur HTTP karena baris yang sudah
--      PUBLISHED tidak akan tersentuh lagi.
--
-- Gate SQL hanya menerapkan aturan dua-sumber; pemeriksaan frasa terlarang
-- dan penelusuran angka tetap di aplikasi (src/lib/publish.ts).

do $$
begin
  create extension if not exists pg_cron;
exception when others then
  raise notice 'pg_cron tidak tersedia: %', sqlerrm;
end $$;

do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net tidak tersedia: %', sqlerrm;
end $$;

create or replace function public.publish_scheduled_articles()
returns table (article_id text, slug text, outcome text)
language plpgsql
as $$
declare
  due record;
  log_id text;
begin
  for due in
    select a.id, a.slug, a."scheduledAt"
    from "Article" a
    where a.status = 'SCHEDULED'
      and a."deletedAt" is null
      and a."scheduledAt" is not null
      and a."scheduledAt" <= now()
      and (
        select count(distinct s."outletName")
        from "ArticleSource" s
        where s."articleId" = a.id
      ) >= 2
    order by a."scheduledAt" asc
    for update of a skip locked
  loop
    update "Article"
    set status = 'PUBLISHED', "publishedAt" = now()
    where id = due.id;

    log_id := 'cron' || substr(md5(due.id || clock_timestamp()::text), 1, 20);
    insert into "ArticlePublishLog" (id, "articleId", outcome, "cronRunId", "attemptedAt", "createdAt")
    values (log_id, due.id, 'PUBLISHED', 'pg_cron-sql-fallback', now(), now());

    article_id := due.id;
    slug := due.slug;
    outcome := 'PUBLISHED';
    return next;
  end loop;
end;
$$;

-- Jadwalkan fallback tiap 5 menit (idempoten: lepas job lama dulu bila ada).
do $$
declare
  job_id bigint;
begin
  select jobid into job_id from cron.job where jobname = 'publish-scheduled-articles';
  if job_id is not null then
    perform cron.unschedule(job_id);
  end if;
exception when others then
  raise notice 'cron.job tidak terbaca: %', sqlerrm;
end $$;

do $$
begin
  perform cron.schedule(
    'publish-scheduled-articles',
    '*/5 * * * *',
    $job$select * from public.publish_scheduled_articles()$job$
  );
exception when others then
  raise notice 'Penjadwalan pg_cron dilewati: %', sqlerrm;
end $$;

-- ─── Jalur utama pg_cron → pg_net → /api/cron/publish (AKTIF 2026-12-09) ───
-- Secret disimpan di public.cron_config (RLS aktif, tanpa policy publik;
-- hanya role postgres yang bisa membaca). Isi via script operasional:
--   insert into public.cron_config values ('site_url','https://www.aktualin.com'),
--                                          ('cron_secret','<secret>')
--   on conflict (name) do update set value = excluded.value;
-- Jangan pernah commit nilai secret ke migration ini.

create table if not exists public.cron_config (
  name  text primary key,
  value text not null
);
alter table public.cron_config enable row level security;
revoke all on public.cron_config from anon, authenticated;

create or replace function public.publish_via_http()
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
    url := site_url || '/api/cron/publish',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || cron_secret,
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$fn$;

do $$
begin
  perform cron.schedule('publish-via-http', '*/5 * * * *', $job$select public.publish_via_http()$job$);
exception when others then
  raise notice 'Penjadwalan publish-via-http dilewati: %', sqlerrm;
end $$;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create extension if not exists vault;

alter type "ArticleStatus" add value if not exists 'SCHEDULED';

create or replace function public.publish_due_articles()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  row record;
  published_ids text[] := '{}';
  failed_ids text[] := '{}';
  failure jsonb;
begin
  for row in
    select *
    from "Article"
    where "status" = 'SCHEDULED'
      and "scheduledAt" is not null
      and "scheduledAt" <= now()
      and "deletedAt" is null
    order by "scheduledAt"
    for update skip locked
  loop
    begin
      if nullif(trim(row."title"), '') is null
        or nullif(trim(row."slug"), '') is null
        or nullif(trim(row."summary"), '') is null
        or row."categoryId" is null
        or row."authorId" is null
      then
        raise exception 'Article has missing required publication fields';
      end if;

      update "Article"
      set "status" = 'PUBLISHED',
          "publishedAt" = now(),
          "scheduledAt" = null,
          "updatedAt" = now()
      where "id" = row."id"
        and "status" = 'SCHEDULED';

      if found then
        published_ids := array_append(published_ids, row."id");
        insert into "ArticlePublishLog" ("articleId", "outcome")
        values (row."id", 'SUCCEEDED');
      end if;
    exception when others then
      failed_ids := array_append(failed_ids, row."id");
      insert into "ArticlePublishLog" (
        "articleId", "outcome", "errorCode", "errorMessage"
      ) values (
        row."id", 'FAILED', sqlstate, sqlerrm
      );
    end;
  end loop;

  return jsonb_build_object(
    'publishedIds', to_jsonb(published_ids),
    'failedIds', to_jsonb(failed_ids)
  );
end;
$$;

alter table "Article" enable row level security;
alter table "ArticleRevision" enable row level security;
alter table "ArticlePublishLog" enable row level security;

drop policy if exists "article_public_read" on "Article";
create policy "article_public_read"
on "Article"
for select
to anon, authenticated
using (
  "status" = 'PUBLISHED'
  and "publishedAt" is not null
  and "publishedAt" <= now()
  and "deletedAt" is null
);

drop policy if exists "article_staff_read" on "Article";
create policy "article_staff_read"
on "Article"
for select
to authenticated
using (
  exists (
    select 1
    from "User" u
    where u."id" = (select auth.uid()::text)
      and u."isActive" = true
      and u."role" in ('ADMIN', 'WRITER', 'REVIEWER')
  )
);

drop policy if exists "article_staff_insert" on "Article";
create policy "article_staff_insert"
on "Article"
for insert
to authenticated
with check (
  exists (
    select 1
    from "User" u
    where u."id" = (select auth.uid()::text)
      and u."isActive" = true
      and u."role" in ('ADMIN', 'WRITER', 'REVIEWER')
  )
);

drop policy if exists "article_staff_update" on "Article";
create policy "article_staff_update"
on "Article"
for update
to authenticated
using (
  exists (
    select 1
    from "User" u
    where u."id" = (select auth.uid()::text)
      and u."isActive" = true
      and u."role" in ('ADMIN', 'WRITER', 'REVIEWER')
  )
)
with check (
  exists (
    select 1
    from "User" u
    where u."id" = (select auth.uid()::text)
      and u."isActive" = true
      and u."role" in ('ADMIN', 'WRITER', 'REVIEWER')
  )
);

drop policy if exists "article_admin_delete" on "Article";
create policy "article_admin_delete"
on "Article"
for delete
to authenticated
using (
  exists (
    select 1
    from "User" u
    where u."id" = (select auth.uid()::text)
      and u."isActive" = true
      and u."role" = 'ADMIN'
  )
);

drop policy if exists "article_revision_staff" on "ArticleRevision";
create policy "article_revision_staff"
on "ArticleRevision"
for all
to authenticated
using (
  exists (
    select 1
    from "User" u
    where u."id" = (select auth.uid()::text)
      and u."isActive" = true
      and u."role" in ('ADMIN', 'WRITER', 'REVIEWER')
  )
)
with check (
  exists (
    select 1
    from "User" u
    where u."id" = (select auth.uid()::text)
      and u."isActive" = true
      and u."role" in ('ADMIN', 'WRITER', 'REVIEWER')
  )
);

drop policy if exists "article_publish_log_staff" on "ArticlePublishLog";
create policy "article_publish_log_staff"
on "ArticlePublishLog"
for select
to authenticated
using (
  exists (
    select 1
    from "User" u
    where u."id" = (select auth.uid()::text)
      and u."isActive" = true
      and u."role" in ('ADMIN', 'WRITER', 'REVIEWER')
  )
);

grant select on "Article" to anon, authenticated;
grant select, insert, update on "Article" to authenticated;
grant select, insert, update on "ArticleRevision" to authenticated;
grant select on "ArticlePublishLog" to authenticated;

create or replace function public.invoke_scheduled_article_publisher()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  project_url text;
  service_secret text;
  publisher_secret text;
begin
  select decrypted_secret into project_url
  from vault.decrypted_secrets
  where name = 'aktualin_project_url'
  limit 1;
  select decrypted_secret into service_secret
  from vault.decrypted_secrets
  where name = 'aktualin_service_role_key'
  limit 1;
  select decrypted_secret into publisher_secret
  from vault.decrypted_secrets
  where name = 'aktualin_publisher_secret'
  limit 1;

  if project_url is null or service_secret is null or publisher_secret is null then
    raise exception 'Scheduled publisher Vault secrets are not configured';
  end if;

  perform extensions.net.http_post(
    url := rtrim(project_url, '/') || '/functions/v1/publish-scheduled-articles',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || service_secret,
      'apikey', service_secret,
      'x-publisher-token', publisher_secret
    ),
    body := jsonb_build_object('scheduledAt', now())
  );
end;
$$;

revoke execute on function public.invoke_scheduled_article_publisher() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'aktualin-publish-scheduled-articles') then
    perform cron.schedule(
      'aktualin-publish-scheduled-articles',
      '* * * * *',
      'select public.invoke_scheduled_article_publisher()'
    );
  end;
end;
$$;

begin;

create schema real03_private;
revoke all on schema real03_private from public, anon, authenticated;
create table real03_private.gateway (
  singleton boolean primary key default true check(singleton),
  digest bytea not null check(octet_length(digest) = 32)
);
revoke all on real03_private.gateway from public, anon, authenticated;

create function real03_private.from_worker() returns boolean
language sql stable security definer set search_path = pg_catalog as $$
  select exists (
    select 1 from real03_private.gateway
    where digest = sha256(convert_to(
      nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-real03-gateway',
      'UTF8'
    ))
  )
$$;
revoke execute on function real03_private.from_worker() from public, anon;
grant execute on function real03_private.from_worker() to authenticated;

alter table updates add column state text not null default 'processing'
  check(state in ('processing','completed','uncertain'));
alter table updates add column finished_at timestamptz;
grant update(state,finished_at) on updates to authenticated;

do $$
declare
  relation text;
begin
  foreach relation in array array[
    'updates','notification_outbox','confirmations','chat_logs','attachments','tasks','tenants'
  ] loop
    execute format(
      'create policy worker_insert on public.%I as restrictive for insert to authenticated
       with check ((select real03_private.from_worker()))', relation
    );
    execute format(
      'create policy worker_update on public.%I as restrictive for update to authenticated
       using ((select real03_private.from_worker()))
       with check ((select real03_private.from_worker()))', relation
    );
  end loop;
end $$;

alter function public.confirm_action(uuid) set schema real03_private;
revoke execute on function real03_private.confirm_action(uuid) from authenticated, anon, public;
create function public.confirm_action(code uuid) returns void
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if not real03_private.from_worker() then
    raise exception 'Worker required' using errcode='42501';
  end if;
  perform real03_private.confirm_action(code);
end $$;
revoke execute on function public.confirm_action(uuid) from public,anon;
grant execute on function public.confirm_action(uuid) to authenticated;

create index pending_updates on updates(tenant_id,created_at) where state='processing';
create index pending_delivery on notification_outbox(tenant_id,created_at) where state='sending';
commit;

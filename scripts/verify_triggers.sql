-- Only on a dedicated Real03 sandbox, off peak. No changes persist.
begin;
set local lock_timeout='1s';
set local statement_timeout='5s';
do $check$
declare
  relation text;
  command text;
begin
  if to_regprocedure('public.confirm_action(uuid)') is null or
     (select count(*) from public.tenants where tenant_id in ('tenant_a','tenant_b')) <> 2
  then raise exception 'Missing Real03 sandbox'; end if;
  foreach relation in array array['expenses','chat_logs'] loop
    foreach command in array array['delete from public.%I where false','truncate public.%I'] loop
      begin
        execute format(command,relation);
        raise exception 'Missing protection';
      exception when raise_exception then
        if sqlerrm <> 'immutable ledger' then raise; end if;
        raise notice 'Blocked %',format(command,relation);
      end;
    end loop;
  end loop;
end $check$;
rollback;

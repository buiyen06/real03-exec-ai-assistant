begin;
create table tenants (
 tenant_id text primary key check (tenant_id in ('tenant_a','tenant_b')),
 owner_id uuid unique not null references auth.users,
 morning boolean not null default true, evening boolean not null default true
);
create table telegram_bindings (
 tenant_id text primary key references tenants, chat_id bigint unique not null check(chat_id>0)
);
create table updates (
 tenant_id text not null references tenants, telegram_update_id bigint primary key,
 created_at timestamptz default now()
);
create table tasks (
 tenant_id text not null references tenants, id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 1 and 200),
 due_at timestamptz not null, done boolean not null default false, completed_at timestamptz
);
create table attachments (
 tenant_id text not null references tenants, id uuid primary key default gen_random_uuid(),
 path text unique not null check(path ~ ('^'||tenant_id||'/[a-f0-9-]{36}$')),
 mime text not null, unique(tenant_id,id)
);
create table expenses (
 tenant_id text not null references tenants, id uuid primary key default gen_random_uuid(),
 vendor text not null, category text not null, amount bigint not null check(amount between 1 and 1000000000000),
 spent_on date not null, attachment_id uuid, voided boolean not null default false, reason text,
 foreign key(tenant_id,attachment_id) references attachments(tenant_id,id)
);
create table contacts (
 tenant_id text not null references tenants, id uuid primary key default gen_random_uuid(),
 name text not null, phone text not null check(phone ~ '^0[0-9]{9,10}$'),
 company text, position text, email text, unique(tenant_id,phone)
);
create table chat_logs (
 tenant_id text not null references tenants, id uuid primary key default gen_random_uuid(),
 kind text not null, input text not null, reply text not null, tool text not null,
 created_at timestamptz not null default now()
);
create table notification_outbox (
 tenant_id text not null references tenants, id uuid primary key default gen_random_uuid(),
 briefing_type text not null, vn_date date not null, message_id bigint,
 state text not null default 'sending' check(state in ('sending','sent','failed','uncertain')),
 attempts int not null default 1, created_at timestamptz default now(),
 unique(tenant_id,briefing_type,vn_date)
);
create table confirmations (
 tenant_id text not null references tenants, nonce uuid primary key default gen_random_uuid(),
 payload jsonb not null, expires_at timestamptz not null default now()+interval '5 minutes',
 used boolean not null default false
);
create table audit (
 tenant_id text not null references tenants, nonce uuid primary key references confirmations,
 actor uuid not null, payload jsonb not null, created_at timestamptz default now()
);
create function deny_removal() returns trigger language plpgsql as $$
begin
 raise exception 'immutable ledger';
end $$;
create trigger immutable_expenses before delete or truncate on expenses
for each statement execute function deny_removal();
create trigger immutable_chat before delete or truncate on chat_logs
for each statement execute function deny_removal();

alter table tenants enable row level security;
create policy mine on tenants using(owner_id=auth.uid());
revoke all on tenants from public,anon,authenticated;
grant select,update(morning,evening) on tenants to authenticated;
do $$
declare relation text;
begin
 foreach relation in array array['telegram_bindings','updates','tasks','expenses','contacts',
 'attachments','chat_logs','notification_outbox','confirmations','audit'] loop
 execute format('alter table %I enable row level security',relation);
 execute format('revoke all on %I from public,anon,authenticated',relation);
 execute format('grant select on %I to authenticated',relation);
 execute format('create policy mine on %I using(tenant_id in (select tenant_id from tenants))',relation);
 end loop;
end $$;
grant insert on tasks,updates,attachments,chat_logs,notification_outbox to authenticated;
grant update(title,due_at,done,completed_at) on tasks to authenticated;
grant update(state,message_id,attempts) on notification_outbox to authenticated;
grant insert(tenant_id,payload) on confirmations to authenticated;
create index task_dates on tasks(tenant_id,due_at);
create index expense_dates on expenses(tenant_id,spent_on);
create index recent on chat_logs(tenant_id,created_at desc);

create function confirm_action(code uuid) returns void language plpgsql
security definer set search_path=public,pg_temp as $$
declare
 scope text;
 actions jsonb;
 item jsonb;
begin
 select tenant_id into strict scope from tenants where owner_id=auth.uid();
 update confirmations set used=true where nonce=code and tenant_id=scope
 and not used and expires_at>clock_timestamp() returning payload into strict actions;
 for item in select value from jsonb_array_elements(actions) loop
 case item->>'tool'
 when 'void' then
   if coalesce(length(trim(item->>'reason')),0)<1 then raise exception 'missing reason'; end if;
   update expenses set voided=true,reason=item->>'reason'
   where tenant_id=scope and id=(item->>'id')::uuid and not voided;
   if not found then raise exception 'invalid expense'; end if;
 when 'log_expense' then
   insert into expenses(tenant_id,vendor,category,amount,spent_on,attachment_id)
   values(scope,item->>'vendor',item->>'category',(item->>'amount')::bigint,
   (item->>'spent_on')::date,(item->>'attachment_id')::uuid);
 when 'upsert_contact' then
   insert into contacts(tenant_id,name,phone,company,position,email)
   values(scope,item->>'name',item->>'phone',item->>'company',item->>'position',item->>'email')
   on conflict(tenant_id,phone) do update set name=excluded.name,
   company=coalesce(excluded.company,contacts.company),position=coalesce(excluded.position,contacts.position),
   email=coalesce(excluded.email,contacts.email);
 when 'upsert_task' then
   if item ? 'id' then
     update tasks set title=item->>'title',due_at=(item->>'due_at')::timestamptz
     where tenant_id=scope and id=(item->>'id')::uuid;
     if not found then raise exception 'invalid task'; end if;
   else
     insert into tasks(tenant_id,title,due_at) values(scope,item->>'title',(item->>'due_at')::timestamptz);
   end if;
 else raise exception 'unknown action';
 end case;
 end loop;
 insert into audit(tenant_id,nonce,actor,payload) values(scope,code,auth.uid(),actions);
end $$;
revoke execute on function confirm_action(uuid) from public,anon;
grant execute on function confirm_action(uuid) to authenticated;

create function operations() returns table (vn_date date,state text,attempts int,message_id bigint)
language sql security definer set search_path=public,pg_temp as $$
 select vn_date,state,attempts,message_id from notification_outbox
 where auth.jwt()->'app_metadata'->>'role'='ops'
 order by created_at desc limit 100
$$;
revoke execute on function operations() from public,anon;
grant execute on function operations() to authenticated;
commit;

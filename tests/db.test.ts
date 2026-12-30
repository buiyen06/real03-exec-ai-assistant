import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("PostgreSQL RLS, atomic confirmation, audit, replay and immutable ledgers", async () => {
  const db = new PGlite();
  const a = crypto.randomUUID();
  const b = crypto.randomUUID();
  await db.exec(`
    create schema auth;
    create role authenticated;
    create role anon;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${a}'), ('${b}');
    create function auth.uid() returns uuid language sql as
    $$select current_setting('test.uid')::uuid$$;
    create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
  `);
  await db.exec(readFileSync("supabase/migrations/001_core.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/003_worker_boundary.sql", "utf8"));
  const gateway = crypto.randomUUID();
  await db.query("insert into real03_private.gateway(digest) values(sha256(convert_to($1,'UTF8')))", [gateway]);
  await db.exec(`insert into tenants(tenant_id,owner_id) values ('tenant_a','${a}'),('tenant_b','${b}');
    set role authenticated;`);
  await db.exec("set test.uid='" + a + "'");
  await assert.rejects(db.exec("insert into updates(tenant_id,telegram_update_id) values('tenant_a',4)"), /row-level/);
  await assert.rejects(db.exec("insert into confirmations(tenant_id,payload) values('tenant_a','[]')"), /row-level/);
  await assert.rejects(db.exec("select confirm_action(gen_random_uuid())"), /Worker required/);
  await db.query("select set_config('request.headers',$1,false)", [
    JSON.stringify({ "x-real03-gateway": gateway }),
  ]);
  for (const [uid, key, other] of [[a, "tenant_a", "tenant_b"], [b, "tenant_b", "tenant_a"]]) {
    await db.exec("set test.uid='" + uid + "'");
    await db.exec(`insert into tasks(tenant_id,title,due_at) values('${key}','Test',now())`);
    await assert.rejects(db.exec(`insert into tasks(tenant_id,title,due_at) values('${other}','Test',now())`), /row-level/);
    assert.equal((await db.query("select * from tasks")).rows.length, 1);
    await db.exec(`insert into updates(tenant_id,telegram_update_id,created_at) values('${key}',${uid === a ? 1 : 2},now())`);
    await assert.rejects(db.exec(`insert into updates(tenant_id,telegram_update_id,created_at) values('${key}',${uid === a ? 1 : 2},now())`), /duplicate/);
  }
  const result = await db.query<{ nonce: string }>(`insert into confirmations(tenant_id,payload)
    values('tenant_b','[{"tool":"log_expense","amount":50,"category":"Test","vendor":"Sen","spent_on":"2027-01-15"}]') returning nonce`);
  const confirm = "select confirm_action('" + result.rows[0].nonce + "')";
  await db.exec("set test.uid='" + a + "'");
  await assert.rejects(db.exec(confirm), /no rows/);
  await db.exec("set test.uid='" + b + "'");
  await db.exec(confirm);
  await assert.rejects(db.exec(confirm), /no rows/);
  assert.equal((await db.query("select * from audit")).rows.length, 1);
  const expense = await db.query<{ id: string }>("select id from expenses");
  const voidAction = JSON.stringify([{ tool: "void", id: expense.rows[0].id, reason: "Nhập hai lần" }]);
  const pending = await db.query<{ nonce: string }>(
    "insert into confirmations(tenant_id,payload) values('tenant_b',$1) returning nonce", [voidAction]);
  await assert.rejects(db.exec("update confirmations set payload='[]'"), /permission denied/);
  await assert.rejects(db.exec("update expenses set voided=true"), /permission denied/);
  await db.query("select confirm_action($1)", [pending.rows[0].nonce]);
  assert.equal((await db.query("select * from expenses where voided and reason='Nhập hai lần'")).rows.length, 1);
  assert.equal((await db.query("select * from audit")).rows.length, 2);
  await db.exec("set test.uid='" + crypto.randomUUID() + "'");
  for (const table of ["tenants", "audit", "expenses", "tasks", "confirmations", "telegram_bindings"]) {
    assert.equal((await db.query("select * from " + table)).rows.length, 0);
  }
  await db.exec("reset role");
  const expired = await db.query<{nonce:string}>(`insert into confirmations(tenant_id,payload,expires_at)
    values('tenant_b','[]',now()-interval '1 second') returning nonce`);
  await db.exec("set role authenticated; set test.uid='" + b + "'");
  await assert.rejects(db.query("select confirm_action($1)", [expired.rows[0].nonce]), /no rows/);
  await db.exec("reset role");
  await db.exec(`
    create schema storage;
    create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
    create table storage.objects(name text,bucket_id text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select,insert on storage.objects to authenticated;
    create function storage.foldername(text) returns text[] language sql as $fn$select string_to_array($1,'/')$fn$;
  `);
  await db.exec(readFileSync("supabase/migrations/002_private.sql", "utf8"));
  await db.exec("set role authenticated; set test.uid='" + a + "'");
  await db.exec("insert into storage.objects values('tenant_a/file','vip')");
  await assert.rejects(db.exec("insert into storage.objects values('tenant_b/file','vip')"), /row-level/);
  await db.exec("set test.uid='" + b + "'");
  assert.equal((await db.query("select * from storage.objects")).rows.length, 0);
  await db.exec("reset role");
  for (const table of ["expenses", "chat_logs"]) {
    for (const command of ["delete from ", "truncate "]) {
      await db.exec("begin");
      await assert.rejects(db.exec(command + table), /immutable ledger/);
      await db.exec("rollback");
    }
  }
  assert.equal((await db.query("select * from expenses")).rows.length, 1);
  await db.close();
});

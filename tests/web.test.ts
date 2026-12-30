import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { csvCell } from "../src/routes/web.ts";
import type { Env } from "../src/repositories/session.ts";

test("Origin, cookies, Ops isolation, CSV", async () => {
  const original = global.fetch;
  const token = crypto.randomUUID();
  global.fetch = async () => Response.json({ access_token: token, app_metadata: { role: "ops" } });
  try {
    const run = (path: string, init: RequestInit = {}) => worker.fetch(new Request("https://example.org" + path, init), {} as Env);
    assert.equal((await run("/task", { method: "POST" })).status, 403);
    assert.equal((await run("/?tenant_id=tenant_b")).status, 403);
    const response = await run("/login", {
      method: "POST", headers: { origin: "https://example.org" },
      body: new URLSearchParams({ email: "test@example.org", password: crypto.randomUUID() }),
    });
    const cookie = response.headers.get("set-cookie") ?? "";
    for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) assert.ok(cookie.includes(flag));
    for (const path of ["/export", "/?tab=1", "/file/" + crypto.randomUUID()]) {
      assert.equal((await run(path, { headers: { cookie } })).status, 403);
    }
    assert.equal(csvCell(" =1+1"), '"\' =1+1"');
  } finally {
    global.fetch = original;
  }
});

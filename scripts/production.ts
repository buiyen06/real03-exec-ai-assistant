import { login, Session, type Env } from "../src/repositories/session.ts";

const env = process.env as unknown as Env;
const origin = process.env.REAL03_ORIGIN ?? "";
if (!/^https:\/\/proximaexec-(?:os|real03)\.[a-z0-9-]+\.workers\.dev$/.test(origin) ||
  !env.SUPABASE_URL || !env.PUBLISHABLE_KEY) throw new Error("Missing Real03 environment");

function requireResult(ok: boolean, name: string) {
  if (!ok) throw new Error("FAIL " + name);
  console.log("PASS", name);
}

async function run() {
  const forged = await fetch(origin + "/webhook", { method: "POST", body: "{}", redirect: "error" });
  requireResult([401, 403].includes(forged.status), "forged webhook");
  for (const role of ["A", "B", "OPS"]) {
    const email = process.env["REAL03_" + role + "_EMAIL"];
    const password = process.env["REAL03_" + role + "_PASSWORD"];
    if (!email || !password) throw new Error("Missing account");
    const session = new Session(env, await login(env, email, password));
    const expected = role === "A" ? "tenant_a" : "tenant_b";
    const other = role === "A" ? "tenant_b" : "tenant_a";
    const tenants = await session.db<{ tenant_id: string }>("tenants");
    requireResult(role === "OPS" ? tenants.length === 0 :
      tenants.length === 1 && tenants[0].tenant_id === expected, role + " identity");
    for (const table of ["tasks", "expenses", "contacts", "attachments", "chat_logs", "audit", "confirmations"]) {
      const filter = role === "OPS" ? "" : "&tenant_id=eq." + other;
      const result = await session.db(table + "?select=tenant_id&limit=1" + filter);
      requireResult(result.length === 0, role + " REST " + table);
    }
    const auth = await fetch(origin + "/login", {
      method: "POST", redirect: "manual", headers: { origin }, body: new URLSearchParams({ email, password }),
    });
    const cookie = auth.headers.get("set-cookie") ?? "";
    requireResult(auth.status === 303 && ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"].every(s => cookie.includes(s)), role + " session");
    const headers = { cookie: cookie.split(";")[0] };
    const dashboard = await fetch(origin + "/api/dashboard", { headers, redirect: "error" });
    requireResult(dashboard.status === (role === "OPS" ? 403 : 200), role + " dashboard");
    const denied = await fetch(origin + "/api/dashboard?tenant_id=" + other, { headers, redirect: "error" });
    requireResult(denied.status === 403, role + " Worker");
    const csrf = await fetch(origin + "/settings", { headers, method: "POST", redirect: "manual" });
    requireResult(csrf.status === 403, role + " CSRF");
    await fetch(origin + "/logout", { method: "POST", headers: { ...headers, origin }, redirect: "manual" });
  }
}
run().catch(() => {
  console.error("Production verification incomplete");
  process.exitCode = 1;
});

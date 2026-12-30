import { login, Session, type Env } from "../src/repositories/session.ts";

const env = process.env as unknown as Env;
const origin = process.env.REAL03_ORIGIN;
const email = process.env.REAL03_TEST_EMAIL;
const password = process.env.REAL03_TEST_PASSWORD;
if (!origin || !email || !password || !env.SUPABASE_URL ||
  !/^https:\/\/proximaexec-(?:os|real03)\.[a-z0-9-]+\.workers\.dev$/.test(origin)) {
  throw new Error("Missing Real03 configuration");
}
const jwt = await login(env, email, password);
const session = new Session(env, jwt);
if (!(await session.tenant())) throw new Error("Invalid VIP");
const samples = [];
for (let i = 0; i < 20; i++) {
  const start = performance.now();
  const response = await fetch(origin + "/api/dashboard", {
    headers: { cookie: "__Host-real03=" + jwt },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !(await response.json()).date) throw new Error("Invalid sample");
  samples.push(Math.round(performance.now() - start));
}
const sorted = samples.toSorted((a, b) => a - b);
console.log({ samples, p50: sorted[9], p95: sorted[18] });

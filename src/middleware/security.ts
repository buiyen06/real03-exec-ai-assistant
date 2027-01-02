import { createMiddleware } from "hono/factory";
import type { Env } from "../repositories/session.ts";

export const security = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "same-origin");
  c.header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
  if (c.req.method === "POST" && c.req.path !== "/webhook") {
    const expected = new URL(c.req.url).origin;
    const origin = c.req.header("Origin");
    const fetchSite = c.req.header("Sec-Fetch-Site");
    const sameOrigin = origin === expected || ((!origin || origin === "null") && fetchSite === "same-origin");
    if (!sameOrigin) return c.body(null, 403);
  }
  if (Object.keys(c.req.query()).some(k => !["tab", "q"].includes(k))) return c.body(null, 403);
  await next();
});

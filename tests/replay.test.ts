import assert from "node:assert/strict";
import test from "node:test";
import worker from "../src/index.ts";
import type { Env } from "../src/repositories/session.ts";

test("two simultaneous webhook retries create one pending action and one response", async () => {
  const original = global.fetch;
  const env = {
    SUPABASE_URL: "https://example.org", WEBHOOK_SECRET: crypto.randomUUID(),
    BINDINGS: JSON.stringify(["10", "20"].map(chat => ({ chat, email: chat + "@example.org", password: crypto.randomUUID() }))),
  } as Env;
  let claimed = false;
  let pending = 0;
  let sends = 0;
  global.fetch = async (url, init) => {
    const path = new URL(String(url)).pathname.split("/").at(-1);
    switch (path) {
      case "token": return Response.json({ access_token: crypto.randomUUID() });
      case "telegram_bindings": return Response.json([{ chat_id: 10 }]);
      case "tenants": return Response.json([{ tenant_id: "tenant_a" }]);
      case "updates":
        if (init?.method === "PATCH") return Response.json([]);
        if (claimed) return new Response(null, { status: 409 });
        claimed = true;
        break;
      case "confirmations":
        pending++;
        return Response.json([{ nonce: crypto.randomUUID() }]);
      case "notification_outbox": return Response.json([{ id: crypto.randomUUID() }]);
      case "sendMessage":
        sends++;
        return Response.json({ result: { message_id: 42 } });
    }
    return Response.json([]);
  };
  try {
    const submit = (id: number) => worker.fetch(new Request("https://example.org/webhook", {
      method: "POST",
      headers: { "X-Telegram-Bot-Api-Secret-Token": env.WEBHOOK_SECRET },
      body: JSON.stringify({
        update_id: 1, message: {
          chat: { id, type: "private" }, from: { id, is_bot: false }, text: "Mai 15h gặp Hùng",
        }
      }),
    }), env);
    assert.equal((await submit(30)).status, 403);
    const responses = await Promise.all([submit(10), submit(10)]);
    assert.deepEqual(responses.map(r => r.status), [200, 200]);
    assert.equal(pending, 1);
    assert.equal(sends, 1);
  } finally {
    global.fetch = original;
  }
});

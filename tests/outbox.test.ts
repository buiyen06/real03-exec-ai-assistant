import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, type Session } from "../src/repositories/session.ts";
import { send } from "../src/services/telegram.ts";

test("DB rate limit after Telegram accepts must never repeat delivery", async () => {
  const original = global.fetch;
  let deliveries = 0;
  let state = "";
  global.fetch = async () => {
    deliveries++;
    return Response.json({ result: { message_id: 7 } });
  };
  const session = {
    env: {}, chat: async () => "10", tenant: async () => ({ tenant_id: "tenant_a" }),
    db: async (_: string, method: string, data: { state: string }) => {
      if (method === "POST") return [{ id: crypto.randomUUID() }];
      if (data.state === "sent") throw new ApiError(429);
      state = data.state;
    },
  } as unknown as Session;
  try {
    await assert.rejects(send(session, "morning", "Thử"), ApiError);
    assert.equal(deliveries, 1);
    assert.equal(state, "uncertain");
  } finally {
    global.fetch = original;
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { bot } from "../src/routes/bot.ts";
import { chunks } from "../src/services/telegram.ts";
import { call, day } from "../src/tools/contracts.ts";
import { checkFile } from "../src/services/model.ts";

test("reject forged webhook before parsing", async () => {
  const response = await bot.request("/webhook", { method: "POST" }, { WEBHOOK_SECRET: crypto.randomUUID() });
  assert.equal(response.status, 401);
});
test("strict schema, midnight, escaping and MIME", () => {
  assert.equal(day("2027-01-14T17:30:00Z"), "2027-01-15");
  assert.throws(() => call.parse({ tool: "summarize_memory", tenant_id: "tenant_b" }));
  assert.throws(() => call.parse({ tool: "sql" }));
  assert.throws(() => checkFile(new Uint8Array(5242881), "pdf"));
  assert.throws(() => checkFile(new Uint8Array(40), "voice"));
  assert.ok(chunks(" ")[0]);
  const parts = chunks("😀<&>".repeat(1600));
  assert.equal(parts.join(""), "😀&lt;&amp;&gt;".repeat(1600));
  assert.ok(parts.every(part => part.length <= 4050 && !part.endsWith("&")));
});

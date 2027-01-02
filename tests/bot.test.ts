import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bot, findRecentTask } from "../src/routes/bot.ts";
import { chunks } from "../src/services/telegram.ts";
import { call, day } from "../src/tools/contracts.ts";
import { checkFile, download } from "../src/services/model.ts";
import type { Env } from "../src/repositories/session.ts";

test("reject forged webhook before parsing", async () => {
  const response = await bot.request("/webhook", { method: "POST" }, { WEBHOOK_SECRET: crypto.randomUUID() });
  assert.equal(response.status, 401);
});
test("download voice OGG/Opus succeeds when Worker fetch omits content-length", async () => {
  const sample = new Uint8Array(readFileSync("evals/fixtures/1.oga"));
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("/getFile")) return new Response(JSON.stringify({ ok: true, result: { file_path: "voice/file_1.oga" } }));
    return new Response(sample, { status: 200 });
  }) as typeof fetch;
  try {
    const media = await download({ TELEGRAM_BOT_TOKEN: "test-token" } as Env, {
      chat: { type: "group", id: -100 },
      from: { id: 1, is_bot: false },
      voice: { file_id: "fid", file_size: sample.length },
    });
    assert.equal(media?.kind, "voice");
    assert.equal(media?.mime, "audio/ogg");
    assert.equal(media?.bytes.length, sample.length);
  } finally {
    globalThis.fetch = origFetch;
  }
});
test("findRecentTask prioritizes most recently confirmed task among same-day tasks", () => {
  const hung = { id: "11111111-1111-4111-8111-111111111111", title: "gặp Hùng tại Quận 1", due_at: "2027-01-03T08:00:00Z" };
  const mai = { id: "22222222-2222-4222-8222-222222222222", title: "gặp chị Mai tại Quận 3", due_at: "2027-01-03T08:00:00Z" };
  const recent = findRecentTask(
    [
      { payload: [{ tool: "upsert_task", title: "gặp chị Mai tại Quận 3", due_at: "2027-01-03T15:00:00+07:00" }] },
      { payload: [{ tool: "upsert_task", title: "gặp Hùng tại Quận 1", due_at: "2027-01-03T15:00:00+07:00" }] },
    ],
    [hung, mai],
  );
  assert.equal(recent?.id, mai.id);
  const ambiguous = findRecentTask([], [hung, mai]);
  assert.equal(ambiguous, null);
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

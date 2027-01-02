import { Hono } from "hono";
import { z } from "zod";
import { ApiError, bound, type Env, type Session } from "../repositories/session.ts";
import { update, download, propose } from "../services/model.ts";
import { send } from "../services/telegram.ts";
import { interpret } from "../tools/vietnamese.ts";
import { day } from "../tools/contracts.ts";
import { preview, read, type Log, type Task } from "../tools/execute.ts";

export const bot = new Hono<{ Bindings: Env }>();
const questions = {
  time: "Anh/chị cho biết ngày và giờ hẹn nhé?",
  amount: "Anh/chị đã chi bao nhiêu tiền?",
  phone: "Anh/chị cho biết số điện thoại nhé?",
  detail: "Anh/chị vui lòng bổ sung thông tin cụ thể nhé.",
};
const help = "/today Lịch hôm nay\n/expenses Chi tháng này\n/contacts Tên đối tác\n/help Hướng dẫn";
type Message = z.infer<typeof update>["message"];

export function findRecentTask(
  audits: { payload: { tool?: string; id?: string; title?: string; due_at?: string }[] }[],
  openTasks: { id: string; title: string; due_at: string }[],
) {
  for (const row of audits) {
    const items = Array.isArray(row.payload) ? [...row.payload].reverse() : [];
    for (const item of items) {
      if (item?.tool !== "upsert_task") continue;
      if (item.id) {
        const byId = openTasks.find((t) => t.id === item.id);
        if (byId) return byId;
      }
      if (item.title && item.due_at) {
        const targetTime = Date.parse(item.due_at);
        const matches = openTasks.filter(
          (t) => t.title === item.title && Date.parse(t.due_at) === targetTime,
        );
        if (matches.length >= 1) return matches.at(-1)!;
      }
      return null;
    }
  }
  return null;
}

async function answer(session: Session, message: Message, tenant_id: string) {
  const input = message.text?.trim() ?? "";
  const clock = new Date();
  const local = interpret(input, clock);
  if (local?.refusal) return { reply: local.refusal, tool: "denied" };
  if (input === "/help" || input === "/contacts") return { reply: help, tool: "help" };
  if (input.startsWith("/confirm ")) {
    await session.db("rpc/confirm_action", "POST", { code: z.uuid().parse(input.slice(9)) });
    return { reply: "Đã xác nhận và lưu.", tool: "confirm" };
  }
  const media = await download(session.env, message);
  if (!media && !input) return { reply: help, tool: "help" };
  let attachment_id: string | undefined;
  if (media) {
    const path = tenant_id + "/" + crypto.randomUUID();
    await session.api("/storage/v1/object/vip/" + path, "POST", media.bytes.buffer, media.mime);
    const [file] = await session.db<{ id: string }>("attachments", "POST", {
      tenant_id, path, mime: media.mime,
    });
    attachment_id = file.id;
  }
  if (local?.missing) return { reply: questions[local.missing], tool: "question" };
  const [logs, tasks, audits] = await Promise.all([
    session.db<Log>("chat_logs?order=created_at.desc&limit=10"),
    session.db<Task>("tasks?done=eq.false&order=due_at&limit=50"),
    session.db<{ payload: { tool?: string; id?: string; title?: string; due_at?: string }[] }>(
      "audit?order=created_at.desc&limit=5",
    ),
  ]);
  const history = logs.reverse().map(({ input, reply }) => ({
    input: input.replace(/\/confirm .*/g, "Xác nhận"),
    reply: reply.replace(/Để lưu trong 5 phút,[\s\S]*/g, ""),
  }));
  const openTasks = tasks.map(({ id, title, due_at }) => ({ id, title, due_at }));
  const recentConfirmedTask = findRecentTask(audits, openTasks);
  const result: Awaited<ReturnType<typeof propose>> = local?.action
    ? { calls: [local.action] }
    : await propose(
      session.env.GEMINI_API_KEY,
      input,
      day(clock),
      { history, open_tasks: openTasks, recent_confirmed_task: recentConfirmedTask },
      media,
    );
  const lines = [...(result.summary ?? [])];
  if (result.transcript) lines.unshift("Bản ghi âm · " + result.transcript);
  const writes = [];
  if (result.missing) return { reply: [...lines, questions[result.missing]].join("\n"), tool: "question" };
  for (const action of result.calls) {
    if (["upsert_task", "upsert_contact", "log_expense"].includes(action.tool)) {
      lines.push(preview(action));
      writes.push(action.tool === "log_expense" ? { ...action, attachment_id } : action);
    } else {
      lines.push(await read(session, action));
    }
  }
  if (writes.length) {
    const [row] = await session.db<{ nonce: string }>("confirmations", "POST", { tenant_id, payload: writes });
    lines.push("Để lưu trong 5 phút, gửi nguyên dòng sau", "/confirm " + row.nonce);
  }
  return { reply: lines.join("\n"), tool: result.calls.map(c => c.tool).join(",") || "summary" };
}

bot.post("/webhook", async c => {
  if (!c.env.WEBHOOK_SECRET || c.req.header("X-Telegram-Bot-Api-Secret-Token") !== c.env.WEBHOOK_SECRET) {
    return c.body(null, 401);
  }
  const parsed = update.safeParse(await c.req.json());
  if (!parsed.success) return c.body(null, 400);
  const { message, update_id } = parsed.data;
  if (message.chat.type === "private" && message.from.id !== message.chat.id) return c.body(null, 403);
  const session = await bound(c.env, String(message.chat.id));
  if (!session) return c.text("Cuộc trò chuyện chưa được liên kết.", 403);
  const { tenant_id } = await session.tenant();
  try {
    await session.db("updates", "POST", { tenant_id, telegram_update_id: update_id });
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return c.body(null, 200);
    throw error;
  }
  const result = await answer(session, message, tenant_id).catch((error) => {
    console.error("BOT_ERROR", error instanceof Error ? error.message : "unknown");
    return { reply: "Không xử lý được yêu cầu. Vui lòng kiểm tra dữ liệu hoặc mã xác nhận.", tool: "error" };
  });
  const kind = message.voice ? "voice" : message.photo ? "image" : message.document ? "pdf" : "text";
  const reply = result.reply.trim() || "Chưa có dữ liệu.";
  await session.db("chat_logs", "POST", {
    tenant_id, kind, input: message.text ?? kind, reply, tool: result.tool,
  });
  await send(session, "reply-" + update_id, reply);
  await session.db("updates?telegram_update_id=eq." + update_id, "PATCH", {
    state: "completed",
    finished_at: new Date().toISOString(),
  });
  return c.body(null, 200);
});

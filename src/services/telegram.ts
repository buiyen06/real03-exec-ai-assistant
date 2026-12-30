import { ApiError, Session, request, type Env } from "../repositories/session.ts";
import { day } from "../tools/contracts.ts";

export function chunks(input: string) {
  const result: string[] = [];
  let part = "";
  for (const char of input.trim() ? input : "Chưa có dữ liệu.") {
    const safe = char.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    if (part.length + safe.length > 4050) {
      result.push(part);
      part = "";
    }
    part += safe;
  }
  return [...result, part];
}

export function telegram<T>(env: Env, method: string, body: object) {
  return request<{ result: T }>("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function send(session: Session, type: string, input: string, date = day()) {
  const tenant = await session.tenant();
  const chat_id = await session.chat();
  for (const [index, text] of chunks(input).entries()) {
    const briefing_type = index ? type + "-" + index : type;
    let id: string;
    try {
      const [row] = await session.db<{ id: string }>("notification_outbox", "POST", {
        tenant_id: tenant.tenant_id, briefing_type, vn_date: date,
      });
      id = row.id;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) return;
      throw error;
    }
    const path = "notification_outbox?id=eq." + id;
    for (let attempts = 1; attempts <= 2; attempts++) {
      let accepted = false;
      try {
        const { result } = await telegram<{ message_id: number }>(session.env, "sendMessage", {
          chat_id, parse_mode: "HTML", text,
        });
        accepted = true;
        await session.db(path, "PATCH", { state: "sent", message_id: result.message_id, attempts });
        break;
      } catch (error) {
        if (!accepted && error instanceof ApiError && error.status === 429 && attempts === 1) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          continue;
        }
        const rejected = !accepted && error instanceof ApiError && error.status < 500;
        await session.db(path, "PATCH", { state: rejected ? "failed" : "uncertain", attempts });
        throw error;
      }
    }
  }
}

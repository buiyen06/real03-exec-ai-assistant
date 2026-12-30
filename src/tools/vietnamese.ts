import { day, monthEnd, task, shortcut, forbidden } from "./contracts.ts";

export function interpret(input: string, clock: Date) {
  const text = input.trim().normalize("NFC");
  const today = day(clock);
  if (forbidden(text)) return { refusal: "Tôi từ chối yêu cầu vượt quyền." };
  const quick = shortcut(text, today);
  if (quick) return { action: quick };
  if (/^hẹn gặp [^\d]+$/iu.test(text) && !/mai|nay|thứ|sáng|chiều|tối/i.test(text)) {
    return { missing: "time" as const };
  }
  if (/^ghi chi tiêu [^\d]+$/iu.test(text) && !/nghìn|triệu|trăm|ngàn/i.test(text)) {
    return { missing: "amount" as const };
  }
  if (/^lưu liên hệ [^\d]+$/iu.test(text)) return { missing: "phone" as const };
  const match = /^(?:sáng |chiều )?(hôm nay|mai|thứ ([2-7]) tuần này|cuối tháng) (\d{1,2})h(\d{2})? (.+)$/iu.exec(text);
  if (!match) return;
  const [, relative, weekday, hour, minute, title] = match;
  const anchor = new Date(today + "T00:00:00Z");
  if (weekday) {
    const offset = Number(weekday) - 1 - (anchor.getUTCDay() || 7);
    anchor.setUTCDate(anchor.getUTCDate() + offset);
  }
  if (/mai/i.test(relative)) anchor.setUTCDate(anchor.getUTCDate() + 1);
  if (/^chiều/i.test(text) && Number(hour) < 12) return;
  const date = /cuối/i.test(relative) ? monthEnd(today) : day(anchor);
  const parsed = task.safeParse({
    tool: "upsert_task", title,
    due_at: date + "T" + hour.padStart(2, "0") + ":" + (minute ?? "00") + ":00+07:00",
  });
  if (parsed.success) return { action: parsed.data };
  return { missing: "time" as const };
}

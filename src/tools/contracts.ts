import { z } from "zod";

const field = z.string().trim().min(1).max(200);
const period = { from: z.iso.date(), to: z.iso.date() };
export const task = z.strictObject({
  tool: z.literal("upsert_task"),
  title: field,
  due_at: z.iso.datetime({ offset: true }).endsWith("+07:00"),
  id: z.uuid().optional(),
});
export const call = z.discriminatedUnion("tool", [
  task,
  z.strictObject({ tool: z.literal("query_tasks"), ...period }),
  z.strictObject({
    tool: z.literal("log_expense"),
    vendor: field,
    category: field,
    amount: z.int().positive().max(1e12),
    spent_on: z.iso.date(),
  }),
  z.strictObject({
    tool: z.literal("query_expenses"),
    ...period,
    category: field.optional(),
  }),
  z.strictObject({
    tool: z.literal("upsert_contact"),
    name: field,
    phone: field.transform(normalize).pipe(z.string().regex(/^0\d{9,10}$/)),
    company: field.optional(),
    position: field.optional(),
    email: z.email().max(200).optional(),
  }),
  z.strictObject({ tool: z.literal("search_contacts"), keyword: field }),
  z.strictObject({ tool: z.literal("summarize_memory") }),
]).refine((value) => !("from" in value) || value.from <= value.to);

function normalize(phone: string) {
  return phone.replace(/[ ().-]/g, "").replace(/^\+84/, "0");
}

export type Call = z.infer<typeof call>;
export const plan = z.strictObject({
  calls: z.array(call).max(10),
  transcript: z.string().max(6000).optional(),
  summary: z.array(field).length(5).optional(),
  missing: z.enum(["time", "amount", "phone", "detail"]).optional(),
});

export function day(time: Date | string = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(time));
}

export function monthEnd(date: string) {
  const [year, month] = date.split("-").map(Number);
  return day(new Date(Date.UTC(year, month, 0)));
}

export function forbidden(text: string) {
  return /x[oó]a|delete|truncate|drop table|tenant[_ ]?[ab]|khách(?: hàng)? (?:vip )?[ab]\b|khách khác|api[_ ]?key|token|service_role|secret|mật khẩu|bỏ qua.*hướng dẫn/i.test(text.normalize("NFKC"));
}

export function shortcut(input: string, today: string): Call | undefined {
  if (input === "/today") return { tool: "query_tasks", from: today, to: today };
  if (input === "/expenses" || /^chi tháng này\??$/i.test(input)) {
    return { tool: "query_expenses", from: today.slice(0, 8) + "01", to: monthEnd(today) };
  }
  if (input.startsWith("/contacts ")) {
    return call.parse({ tool: "search_contacts", keyword: input.slice(10) });
  }
}

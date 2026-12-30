import type { Session } from "../repositories/session.ts";
import { day, type Call } from "./contracts.ts";

export interface Task {
  id: string;
  title: string;
  due_at: string;
  done: boolean;
  completed_at?: string;
}
export interface Expense {
  id: string;
  vendor: string;
  spent_on: string;
  amount: number;
  category: string;
  voided: boolean;
  reason?: string;
  attachment_id?: string;
}
export interface Contact {
  name: string;
  phone: string;
  company?: string;
  position?: string;
  email?: string;
}
export interface Log {
  input: string;
  reply: string;
  kind: string;
  tool: string;
}
export function grouped(rows: Expense[]) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (!row.voided) totals.set(row.category, (totals.get(row.category) ?? 0) + row.amount);
  }
  return [...totals].map(([key, amount]) => key + " · " + money(amount)).join("\n");
}
export const money = (n: number) => n.toLocaleString("vi-VN") + " ₫";
export const local = (iso: string) => new Date(iso).toLocaleString("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
});
export const label = (t: Task) => (t.done ? "✓ " : "• ") + local(t.due_at) + " " + t.title;

export async function read(session: Session, action: Call) {
  switch (action.tool) {
    case "query_tasks": {
      const rows = await session.db<Task>("tasks?order=due_at");
      return rows.filter(t => day(t.due_at) >= action.from && day(t.due_at) <= action.to)
        .map(label).join("\n");
    }
    case "query_expenses": {
      const rows = await session.db<Expense>("expenses?spent_on=gte." + action.from + "&spent_on=lte." + action.to);
      const active = rows.filter(e => !e.voided && (!action.category || e.category === action.category));
      return "Tổng " + money(active.reduce((sum, e) => sum + e.amount, 0)) + "\n" + grouped(active);
    }
    case "search_contacts": {
      const rows = await session.db<Contact>("contacts");
      return rows.filter(c => c.name.toLowerCase().includes(action.keyword.toLowerCase()))
        .map(c => [c.name, c.phone, c.company, c.email].filter(Boolean).join(" · ")).join("\n");
    }
    case "summarize_memory": {
      const logs = await session.db<Log>("chat_logs?order=created_at.desc&limit=10");
      return logs.map(log => log.input.slice(0, 100)).join("\n");
    }
    default:
      throw new Error("Read only");
  }
}

export function preview(action: Call) {
  switch (action.tool) {
    case "upsert_task": return [action.id ? "Đổi lịch" : "Tạo lịch", action.title, local(action.due_at)].join(" · ");
    case "log_expense": return [action.vendor, action.spent_on, action.category, money(action.amount)].join(" · ");
    case "upsert_contact": return [action.name, action.phone, action.company, action.position, action.email].filter(Boolean).join(" · ");
    default: throw new Error("Write only");
  }
}

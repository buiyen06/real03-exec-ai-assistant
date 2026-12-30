import { bindings, bound, type Env, type Session } from "../repositories/session.ts";
import { day } from "../tools/contracts.ts";
import { label, money, type Task, type Expense } from "../tools/execute.ts";
import { send } from "./telegram.ts";

export async function briefing(session: Session, key: "morning" | "evening", date: string, trial = false) {
  if (!trial && !(await session.tenant())[key]) return;
  const tasks = await session.db<Task>("tasks?order=due_at");
  const active = tasks.filter(t => !t.done);
  const lines = [trial ? "BẢN GỬI THỬ" : "Bản tin tự động", date];
  if (key === "morning") {
    lines.push("Lịch hôm nay", ...active.filter(t => day(t.due_at) === date).map(label),
      "Quá hạn", ...active.filter(t => day(t.due_at) < date).map(label),
      "Sắp tới", ...active.filter(t => day(t.due_at) > date).slice(0, 3).map(label));
  } else {
    const expenses = await session.db<Expense>("expenses?voided=eq.false&spent_on=eq." + date);
    lines.push("Đã hoàn thành", ...tasks.filter(t => t.completed_at && day(t.completed_at) === date).map(label),
      "Tổng chi " + money(expenses.reduce((sum, e) => sum + e.amount, 0)),
      "Còn lại cho ngày mai", ...active.filter(t => day(t.due_at) <= date).map(label));
  }
  await send(session, trial ? "trial-" + key + crypto.randomUUID() : key, lines.join("\n"), date);
}

export async function reconcile(session: Session, clock: number) {
  const cutoff = encodeURIComponent(new Date(clock - 15 * 60_000).toISOString());
  for (const [table, state] of [
    ["notification_outbox", "sending"],
    ["updates", "processing"],
  ]) {
    const path = table + "?state=eq." + state + "&created_at=lt." + cutoff;
    await session.db(path, "PATCH", { state: "uncertain" });
  }
}

export async function schedule(event: { cron: string; scheduledTime: number }, env: Env) {
  const key = event.cron === "30 0 * * *" ? "morning" : "evening";
  const results = await Promise.allSettled(bindings(env).map(async account => {
    const session = await bound(env, account.chat);
    if (!session) throw new Error("Binding");
    await reconcile(session, event.scheduledTime);
    await briefing(session, key, day(new Date(event.scheduledTime)));
  }));
  if (results.some(r => r.status === "rejected")) throw new Error("Briefing unavailable");
}

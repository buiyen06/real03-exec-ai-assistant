import { Hono } from "hono";
import { html } from "hono/html";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { z } from "zod";
import { login, Session, type Env, type Tenant } from "../repositories/session.ts";
import { loginPage, page } from "../components/layout.ts";
import { portal, verifyVoid } from "../views/portal.ts";
import { telegram, send } from "../services/telegram.ts";
import { briefing } from "../services/briefing.ts";
import { task, day } from "../tools/contracts.ts";
import { label, type Expense, type Task } from "../tools/execute.ts";

const cookie = "__Host-real03";
const flags = { httpOnly: true, secure: true, sameSite: "Lax", path: "/" } as const;
export const web = new Hono<{ Bindings: Env; Variables: { session: Session; tenant: Tenant } }>();

web.post("/login", async c => {
  const form = z.strictObject({ email: z.email(), password: z.string().min(1).max(256) }).parse(await c.req.parseBody());
  const token = await login(c.env, form.email, form.password).catch(() => "");
  if (!token) return c.html(loginPage("Không đăng nhập được. Vui lòng kiểm tra lại."), 401);
  setCookie(c, cookie, token, { ...flags, maxAge: 3300 });
  return c.redirect("/", 303);
});

web.post("/logout", async c => {
  const token = getCookie(c, cookie);
  deleteCookie(c, cookie, flags);
  if (token) await new Session(c.env, token).api("/auth/v1/logout?scope=local", "POST").catch(() => null);
  return c.redirect("/", 303);
});

web.use("*", async (c, next) => {
  const token = getCookie(c, cookie);
  if (!token) return c.req.path === "/" ? c.html(loginPage()) : c.body(null, 401);
  const session = new Session(c.env, token);
  const user = await session.api<{ app_metadata: { role?: string } }>("/auth/v1/user").catch(() => null);
  if (!user) return c.html(loginPage("Phiên đã hết hạn."), 401);
  if (user.app_metadata.role === "ops") {
    if (c.req.path !== "/" || c.req.method !== "GET" || c.req.query("tab")) return c.body(null, 403);
    const rows = await session.db<{ state: string; vn_date: string; attempts: number }>("rpc/operations", "POST", {});
    const status = await telegram<{ url: string; pending_update_count: number; last_error_date?: number }>(c.env, "getWebhookInfo", {})
      .then(r => r.result).catch(() => null);
    const states: Record<string, string> = {
      sent: "Đã gửi", sending: "Đang gửi", failed: "Gửi lỗi", uncertain: "Cần đối soát",
    };
    return c.html(page("Vận hành", html`
      <article>Kết nối dữ liệu hoạt động · Telegram ${status?.url === new URL("/webhook", c.req.url).href ? "đã kết nối" : "cần kiểm tra"}
      <p>Tin chờ xử lý · ${status?.pending_update_count ?? "Chưa rõ"}</p>
      ${status?.last_error_date && "Đã ghi nhận lỗi kết nối"}</article>
      <h2>Lịch sử gửi</h2>${rows.map(row => html`<article>${row.vn_date} · ${states[row.state]} · ${row.attempts} lần</article>`)}
    `, true, false));
  }
  const tenant = await session.tenant();
  if (!tenant) return c.body(null, 403);
  c.set("tenant", tenant);
  c.set("session", session);
  await next();
});

web.get("/api/dashboard", async c => {
  const date = day();
  const [tasks, expenses] = await Promise.all([
    c.var.session.db<Task>("tasks?done=eq.false"),
    c.var.session.db<Expense>("expenses?voided=eq.false&spent_on=gte." + date.slice(0, 8) + "01&spent_on=lte." + date),
  ]);
  return c.json({
    date,
    today: tasks.filter(row => day(row.due_at) === date).length,
    overdue: tasks.filter(row => Date.parse(row.due_at) < Date.now()).length,
    monthTotal: expenses.reduce((sum, row) => sum + row.amount, 0),
  });
});

web.get("/", async c => {
  const tab = z.coerce.number().int().min(0).max(5).parse(c.req.query("tab") ?? 0);
  return c.html(await portal(c.var.session, c.var.tenant, tab, c.req.query("q") ?? ""));
});

async function notifyTask(session: Session, type: string, row: Task) {
  try {
    await send(session, type, label(row));
    return true;
  } catch {
    return false;
  }
}

const savedNotice = () => page("Đã lưu công việc", html`
  <article>Chưa xác minh được thông báo Telegram. Không cần nhập lại.</article>
  <a href="/?tab=1">Trở về công việc</a>
`);

web.post("/task", async c => {
  const form = z.strictObject({ id: z.union([z.uuid(), z.literal("")]), title: z.string(), due: z.string() })
    .parse(await c.req.parseBody());
  const { title, due_at } = task.parse({ tool: "upsert_task", title: form.title, due_at: form.due + ":00+07:00" });
  const { session, tenant } = c.var;
  const [row] = form.id
    ? await session.db<Task>("tasks?id=eq." + form.id, "PATCH", { title, due_at })
    : await session.db<Task>("tasks", "POST", { title, due_at, tenant_id: tenant.tenant_id });
  if (!row) return c.body(null, 404);
  if (!await notifyTask(session, "web-" + crypto.randomUUID(), row)) return c.html(savedNotice());
  return c.redirect("/?tab=1", 303);
});
web.post("/done", async c => {
  const { id } = z.strictObject({ id: z.uuid() }).parse(await c.req.parseBody());
  const [row] = await c.var.session.db<Task>("tasks?done=eq.false&id=eq." + id, "PATCH", {
    done: true, completed_at: new Date().toISOString(),
  });
  if (!row) return c.body(null, 404);
  if (!await notifyTask(c.var.session, "done-" + id, row)) return c.html(savedNotice());
  return c.redirect("/?tab=1", 303);
});
web.post("/void", async c => {
  const form = z.strictObject({ id: z.uuid(), reason: z.string().trim().min(1).max(200) }).parse(await c.req.parseBody());
  const [expense] = await c.var.session.db<Expense>("expenses?voided=eq.false&id=eq." + form.id);
  if (!expense) return c.body(null, 404);
  const [record] = await c.var.session.db<{ nonce: string }>("confirmations", "POST", {
    tenant_id: c.var.tenant.tenant_id, payload: [{ tool: "void", ...form }],
  });
  return c.html(verifyVoid(record.nonce, expense, form.reason));
});
web.post("/confirm", async c => {
  const data = z.strictObject({ code: z.uuid() }).parse(await c.req.parseBody());
  await c.var.session.db("rpc/confirm_action", "POST", data);
  return c.redirect("/?tab=2", 303);
});

export function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+@\-]|^[\r\n\t]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}
web.get("/export", async c => {
  const rows = await c.var.session.db<Expense>("expenses?order=spent_on.desc");
  c.header("Content-Disposition", "attachment; filename=chi-" + day() + ".csv");
  c.header("Content-Type", "text/csv; charset=utf-8");
  return c.body("\uFEFFNgày,Nhà cung cấp,Danh mục,Số tiền,Trạng thái,Lý do\r\n" +
    rows.map(e => [e.spent_on, e.vendor, e.category, e.amount, e.voided ? "Đã hủy" : "Đã ghi", e.reason]
      .map(csvCell).join(",")).join("\r\n"));
});
web.get("/file/:id", async c => {
  const id = z.uuid().parse(c.req.param("id"));
  const [file] = await c.var.session.db<{ path: string }>("attachments?id=eq." + id);
  if (!file || !file.path.startsWith(c.var.tenant.tenant_id + "/")) return c.body(null, 404);
  const signed = await c.var.session.api<{ signedURL: string }>("/storage/v1/object/sign/vip/" + file.path, "POST", { expiresIn: 60 });
  return c.redirect(c.env.SUPABASE_URL + "/storage/v1" + signed.signedURL);
});
const key = z.enum(["morning", "evening"]);
web.post("/settings", async c => {
  const form = z.strictObject({ key, value: z.enum(["on", "off"]) }).parse(await c.req.parseBody());
  await c.var.session.db("tenants?tenant_id=eq." + c.var.tenant.tenant_id, "PATCH", { [form.key]: form.value === "on" });
  return c.redirect("/?tab=5", 303);
});
web.post("/trial", async c => {
  const form = z.strictObject({ key }).parse(await c.req.parseBody());
  await briefing(c.var.session, form.key, day(), true);
  return c.redirect("/?tab=5", 303);
});

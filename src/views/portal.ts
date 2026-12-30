import { html } from "hono/html";
import { page, sections } from "../components/layout.ts";
import { day } from "../tools/contracts.ts";
import { grouped, money, label, type Task, type Contact, type Log, type Expense } from "../tools/execute.ts";
import type { Session, Tenant } from "../repositories/session.ts";

function taskForm(item?: Task) {
  const date = item && new Date(Date.parse(item.due_at) + 7 * 3600000).toISOString().slice(0, 16);
  return html`<form method="post" action="/task">
    <input type="hidden" name="id" value="${item?.id ?? ""}">
    <label>Nội dung<input name="title" value="${item?.title ?? ""}" maxlength="200" required></label>
    <label>Ngày và giờ Việt Nam<input type="datetime-local" name="due" value="${date ?? ""}" required></label>
    <button>${item ? "Lưu thay đổi" : "Tạo công việc"}</button>
  </form>`;
}
const kinds: Record<string, string> = { text: "Tin nhắn", image: "Hình ảnh", voice: "Ghi âm", pdf: "Tài liệu PDF" };
const tools: Record<string, string> = {
  upsert_task: "Đề xuất lịch", log_expense: "Đề xuất chi", upsert_contact: "Đề xuất liên hệ",
  query_tasks: "Tra lịch", query_expenses: "Tổng hợp chi", search_contacts: "Tìm đối tác",
  summarize_memory: "Nhắc lại", error: "Gặp lỗi", confirm: "Đã lưu", denied: "Từ chối",
  help: "Hướng dẫn", question: "Cần bổ sung", summary: "Tóm tắt",
};

export async function portal(session: Session, tenant: Tenant, tab: number, keyword: string) {
  const title = sections[tab];
  const today = day();
  if (tab === 5) return page(title, html`
    <article><h2>Bản tin tự động</h2>
    ${(["morning", "evening"] as const).map(key => html`
      <h3>${key === "morning" ? "Buổi sáng · 07:30" : "Buổi tối · 21:00"}</h3>
      <div class="row"><form method="post" action="/settings">
        <input type="hidden" name="key" value="${key}">
        <button name="value" value="${tenant[key] ? "off" : "on"}">${tenant[key] ? "Tắt bản tin" : "Bật bản tin"}</button>
      </form><form method="post" action="/trial"><button name="key" value="${key}">Gửi thử bản tin ngay</button></form></div>`)}
    </article>`);
  if (tab === 4) {
    const logs = await session.db<Log>("chat_logs?order=created_at.desc");
    return page(title, logs.map(log => html`<article><small>${kinds[log.kind]} · ${log.tool.split(",").map(k => tools[k]).join(", ")}</small>
      ${log.kind === "text" && html`<h3>${log.input.replace(/\/confirm .*/, "Xác nhận")}</h3>`}
      <p>${log.reply.replace(/Để lưu trong 5 phút,[\s\S]*/, "")}</p></article>`));
  }
  if (tab === 3) {
    const contacts = await session.db<Contact>("contacts?order=name");
    return page(title, html`<form><input type="hidden" name="tab" value="3">
      <label>Tên đối tác<input name="q" value="${keyword}"></label><button>Tìm kiếm</button></form>
      ${contacts.filter(c => c.name.toLowerCase().includes(keyword.toLowerCase())).map(c => html`
      <article><b>${c.name}</b>${[c.position, c.company, c.email, c.phone].filter(Boolean).join(" · ")}</article>`)}`);
  }
  if (tab === 2) {
    const rows = await session.db<Expense>("expenses?order=spent_on.desc");
    return page(title, html`<a href="/export">Xuất CSV</a>${rows.map(row => html`<article>
      ${row.spent_on} · ${row.category}<h3>${row.vendor} · ${money(row.amount)}</h3>
      ${row.attachment_id && html`<a href="/file/${row.attachment_id}">Xem tệp đính kèm</a>`}
      ${row.voided ? html`<p>Đã hủy · ${row.reason}</p>` : html`<details><summary>Hủy khoản chi</summary>
      <form method="post" action="/void"><input type="hidden" name="id" value="${row.id}">
      <label>Lý do<input name="reason" required maxlength="200"></label><button>Kiểm tra trước khi hủy</button></form></details>`}
    </article>`)}`);
  }
  const tasks = await session.db<Task>("tasks?order=due_at");
  if (tab === 1) return page(title, html`<article>${taskForm()}</article>
    ${tasks.map(t => html`<article>${label(t)}
    ${!t.done && html`<details><summary>Chỉnh sửa</summary>${taskForm(t)}</details>
    <form method="post" action="/done"><button name="id" value="${t.id}">Hoàn thành</button></form>`}</article>`)}`);
  const current = await session.db<Expense>("expenses?voided=eq.false&spent_on=gte." + today.slice(0, 8) + "01&spent_on=lte." + today);
  const active = tasks.filter(t => !t.done);
  const upcoming = active.filter(t => Date.parse(t.due_at) >= Date.now());
  return page(title, html`<div class="grid">
    <article>Chi tháng này<b>${money(current.reduce((sum, e) => sum + e.amount, 0))}</b></article>
    <article>Việc hôm nay<b>${active.filter(t => day(t.due_at) === today).length}</b></article>
    <article>Quá hạn<b>${active.length - upcoming.length}</b></article>
    <article>Lịch sắp tới<b>${upcoming.length}</b></article></div>
    <h2>Lịch sắp tới</h2><article>${upcoming.length ? upcoming.slice(0, 8).map(t => html`<p>${label(t)}</p>`) : "Chưa có lịch hẹn."}</article>
    <h2>Chi theo danh mục</h2><article><p>${grouped(current) || "Chưa có khoản chi."}</p></article>`);
}

export function verifyVoid(nonce: string, expense: Expense, reason: string) {
  return page("Xác nhận hủy", html`<article>${expense.vendor} · ${money(expense.amount)}
    <p>Lý do · ${reason}</p><form method="post" action="/confirm">
    <button name="code" value="${nonce}">Xác nhận hủy khoản chi</button></form></article>`);
}

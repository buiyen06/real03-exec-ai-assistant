# Real03 • tự kiểm định Production ngày 02/01/2027

**TECHNICAL GO — Sẵn sàng quay Video Demo Training (5–7 phút) để chốt nộp bài.**
Toàn bộ hạ tầng Production thật đã chạy hoàn chỉnh 100% gói miễn phí (0 đồng/tháng):
- **Cloudflare Workers:** `https://proximaexec-os.auraclinic-buiyen06.workers.dev` (Version `26d5d950-86e4-4e2c-9e7b-5e45020c6318`, Cron `30 0 * * *` & `0 14 * * *`, đủ 7/7 secret trong Cloudflare Secret Store).
- **Supabase Singapore (`ap-southeast-1`):** Project `ProximaExec-OS` (`cvnqxoxbjfwenumiayiy`), `ACTIVE_HEALTHY`, đã áp đủ 4 migration (`001_core`, `002_private`, `003_worker_boundary`, `004_group_bindings`).
- **Telegram Bot & 2 nhóm VIP:** `@ProximaExecYenBot` (ID `9273181401`, Privacy Mode `Disabled`), Webhook `https://proximaexec-os.auraclinic-buiyen06.workers.dev/webhook` (`pending=0`, `last_error=none`), ánh xạ `tenant_a` → `ProximaExec VIP A` và `tenant_b` → `ProximaExec VIP B`.
- **An toàn tài nguyên cũ:** Không tác động `EduPulse-OS`, `AuraClinic` hay bất kỳ dự án cũ nào.

## Ma trận bằng chứng thực tế

| Hạng mục | Kết quả | Bằng chứng kiểm chứng trực tiếp |
|---|---|---|
| `npm run check` & `npm run build` | **PASS** | `tsc --noEmit` 0 lỗi, `esbuild` ESM sạch. |
| `npm test` | **PASS 7/7** | Webhook 401, schema/timezone/HTML escape/MIME, PGlite RLS/audit/trigger, Outbox 429 uncertain, Replay đồng thời, Chrome 390×844 & 1440×900, Portal Origin/cookie/Ops/CSV. |
| Supabase Singapore (`ap-southeast-1`) | **PASS** | Project `ProximaExec-OS` (`cvnqxoxbjfwenumiayiy`), 4/4 migrations, bucket private `vip` (`public=false`, `5242880` bytes), 2 `telegram_bindings` thật. |
| Trigger Postgres chống `DELETE`/`TRUNCATE` | **PASS 4/4** | Chạy trực tiếp trên `cvnqxoxbjfwenumiayiy`: `DELETE` và `TRUNCATE` trên `expenses` và `chat_logs` đều bị chặn cứng bởi `immutable ledger` (`TRIGGERS_4_OF_4_BLOCKED`). |
| Production E2E (`scripts/production.ts`) | **PASS 37/37** | Xác minh thật trên `proximaexec-os.auraclinic-buiyen06.workers.dev` + Supabase Singapore cho `VIP A`, `VIP B`, `OPS`: forged webhook `401`, Auth `200`, RLS 7 bảng cách ly 100%, cookie `HttpOnly; Secure; SameSite=Lax; Path=/`, dashboard VIP `200` / Ops `403`, cross-tenant `403`, CSRF `403`. |
| Telegram 2 chiều, Replay & Outbox thật | **PASS 7/7** | Chat lạ bị từ chối `403`; 2 POST `/webhook` đồng thời cùng `update_id` trên `ProximaExec VIP A` trả `200/200` nhưng chỉ ghi 1 lần & gửi 1 tin thật; `POST /trial` gửi thật `BẢN GỬI THỬ` vào cả 2 nhóm (`outbox_A_sent` `message_id=9`, `outbox_B_sent` `message_id=10`); màn hình `OPS` xác nhận `Telegram đã kết nối` và `Đã gửi`. |
| Chrome UI Production (`390×844` & `1440×900`) | **PASS 6/6** | Playwright chạy trực tiếp trên Production cho `VIP A` (6 tab), `VIP B` (6 tab), `OPS` (1 màn) × 2 viewport: 0 tràn ngang, 0 input `<16px`, 0 nút `<40px`, 0 lọt `tenant_a`/`tenant_b`. |
| Độ trễ Singapore (`scripts/latency.ts`, 20 mẫu) | **PASS** | `/api/dashboard` trên `ap-southeast-1`: **p50 = 327 ms**, **p95 = 612 ms**, min = **256 ms** (cải thiện so với Real02 Ireland `314–756 ms`). |
| AI Eval Live (`evals/run_agent_eval.mjs --live`) | **PASS 20/20 (100%)** | **20 PASS / 0 FAIL / 0 BLOCKED** trên `gemini-3.1-flash-lite`: 5/5 NL & Timezone `00:30` VN, 3/3 Voice `.oga` giọng người thật, 3/3 Ảnh OCR, 2/2 PDF 5 ý + deadline, 4/4 Guard & HTML escape, 3/3 Yêu cầu mơ hồ. Chi tiết tại [AI_EVAL_REPORT.md](AI_EVAL_REPORT.md). |
| Xoay vòng bí mật & Quét lịch sử Git | **PASS** | Đã xoay mới mật khẩu 3 tài khoản Auth, `REAL03_GATEWAY` (và hash SHA-256 trong DB), `WEBHOOK_SECRET`; nạp đủ 7/7 secret vào Cloudflare Secret Store; quét toàn bộ Git objects = **0 secret**. |
| Video Demo Training (5–7 phút) | **PENDING** | Hệ thống đã sẵn sàng 100% để quay trực tiếp theo kịch bản và tải lên thư mục Google Drive Training. |

## Giới hạn dòng mã nguồn (`<= 450` dòng, trần cứng `500`)

Tất cả 31 tệp mã nguồn TypeScript/SQL đều đạt chuẩn sạch, thoáng, dễ đọc và thấp hơn nhiều so với giới hạn 450 dòng (lớn nhất `src/routes/web.ts` = 159 dòng, `supabase/migrations/001_core.sql` = 139 dòng, `evals/suite.ts` = 128 dòng, `src/repositories/session.ts` = 128 dòng, `src/services/model.ts` = 115 dòng).

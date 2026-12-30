# Real03 • tự kiểm định Production ngày 30/12/2026

**CONDITIONAL NO-GO (chờ 3 thao tác thủ công cuối trước khi quay & chốt GO).**
Hạ tầng Production thật đã chạy trên Cloudflare Workers Free Tier (`https://proximaexec-os.auraclinic-buiyen06.workers.dev`, Version `26d5d950-86e4-4e2c-9e7b-5e45020c6318`) và Supabase Free Tier Singapore (`ap-southeast-1`, project ref `cvnqxoxbjfwenumiayiy`). Bot Telegram `@ProximaExecYenBot` (ID `9273181401`) đã xác minh `getMe=OK`. Không tác động Real02 (`EduPulse-OS`), `AuraClinic` hay dự án cũ. Chi phí 0 đồng.

## Ma trận bằng chứng thực tế

| Hạng mục | Kết quả | Bằng chứng kiểm chứng trực tiếp |
|---|---|---|
| `npm run check` & `npm run build` | **PASS** | `tsc --noEmit` 0 lỗi, `esbuild` ESM sạch. |
| `npm test` | **PASS 7/7** | Webhook 401, schema/timezone/HTML escape/MIME, PGlite RLS/audit/trigger, Outbox 429 uncertain, Replay đồng thời, Chrome 390×844 & 1440×900, Portal Origin/cookie/Ops/CSV. |
| Supabase Singapore (`ap-southeast-1`) | **PASS** | Project `ProximaExec-OS` (`cvnqxoxbjfwenumiayiy`), `ACTIVE_HEALTHY`, đã áp 4 migration (`001_core`, `002_private`, `003_worker_boundary`, `004_group_bindings`). |
| Trigger chống xóa trên Postgres thật | **PASS 4/4** | Chạy trực tiếp trên `cvnqxoxbjfwenumiayiy`: `DELETE` và `TRUNCATE` trên `expenses` và `chat_logs` đều bị chặn cứng bởi `immutable ledger` (`TRIGGERS_4_OF_4_BLOCKED`). |
| Storage bucket private `vip` | **PASS** | Xác minh `storage.buckets`: `id=vip`, `public=false`, `file_size_limit=5242880`. |
| Production E2E (`scripts/production.ts`) | **PASS 37/37** | Xác minh thật trên `proximaexec-os.auraclinic-buiyen06.workers.dev` + Supabase Singapore cho 3 tài khoản (`vip-a`, `vip-b`, `ops`): forged webhook `401`, Auth `200`, RLS 7 bảng cách ly 100%, cookie `HttpOnly; Secure; SameSite=Lax; Path=/`, dashboard VIP `200` / Ops `403`, cross-tenant `403`, CSRF `403`. |
| Chrome UI Production (390×844 & 1440×900) | **PASS 6/6** | Playwright chạy trực tiếp trên Production cho `VIP A` (6 tab), `VIP B` (6 tab), `OPS` (1 màn) × 2 viewport: 0 tràn ngang, 0 input `<16px`, 0 nút `<40px`, 0 lọt mã kỹ thuật `tenant_a`/`tenant_b`. |
| Độ trễ Singapore (`scripts/latency.ts`) | **PASS** | 20 mẫu thật `/api/dashboard` trên `ap-southeast-1`: **p50 = 327 ms**, **p95 = 612 ms**, min = **256 ms** (cải thiện so với Real02 Ireland `314–756 ms`). |
| Xoay vòng bí mật & Quét Git | **PASS** | Đã xoay mới mật khẩu 3 tài khoản Auth, `REAL03_GATEWAY` (và hash SHA-256 trong `real03_private.gateway`), `WEBHOOK_SECRET`; nạp 6/7 secret vào Cloudflare Secret Store (`SUPABASE_URL`, `PUBLISHABLE_KEY`, `REAL03_GATEWAY`, `WEBHOOK_SECRET`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`). Không có secret trong Git. |
| AI Eval (`evals/run_agent_eval.mjs --live`) | **17/17 PASS (3 BLOCKED)** | 17/17 ca khả dụng đạt 100% (`0 FAIL`): 5/5 NL & Timezone 00:30 VN, 3/3 Ảnh OCR, 2/2 PDF 5 ý + deadline, 4/4 Guard & HTML escape, 3/3 Yêu cầu mơ hồ. Còn 3 ca Voice `.oga` (`1.oga`, `2.oga`, `3.oga`) bị **BLOCKED** do chưa có tệp ghi âm giọng thật. Chi tiết tại [AI_EVAL_REPORT.md](AI_EVAL_REPORT.md). |
| Telegram 2 nhóm VIP + Webhook + Outbox thật | **BLOCKED** | Telegram Bot API không có quyền tự tạo nhóm; `getUpdates` trả về 0 tin nhắn. Chờ tạo thủ công 2 nhóm `ProximaExec VIP A` & `ProximaExec VIP B`, tắt Privacy Mode (`/setprivacy` → Disable), thêm `@ProximaExecYenBot` và nhắn 1 tin để lấy Chat ID, nạp `BINDINGS` + đăng ký `/webhook` + kiểm thử 2 chiều & Cron thật. |
| Video Demo Training (5–7 phút) | **BLOCKED** | Đã có kịch bản chi tiết tiếng Việt; chờ hoàn tất 2 nhóm Telegram để quay thực tế và tải lên thư mục Training. |

## Giới hạn dòng mã nguồn (<= 450 dòng)

Tất cả 31 tệp mã nguồn và migration đều dưới ngưỡng 450 dòng (lớn nhất `src/routes/web.ts` = 159 dòng, `supabase/migrations/001_core.sql` = 139 dòng, `evals/suite.ts` = 128 dòng, `src/repositories/session.ts` = 128 dòng, `src/services/model.ts` = 115 dòng).

# Real03 • tự kiểm định ngày 30/12/2026

**NO-GO • chưa đủ điều kiện quay**. Phạm vi Windows cục bộ, Node 26.14.0, TypeScript 5.9.3, Hono 4.13.27, PostgreSQL nhúng PGlite 0.6.3, Playwright 1.65.2 và Chrome cài tại máy. Không truy cập dự án hay database cũ. Không mua dịch vụ.

Bản build dist/index.js SHA-256 F38C48DF031CEA09F4D17AF43BA33B14A00161D34801044BC5A56BF58BFEE3FE. Commit và Worker version không có. Git khởi tạo main, tạo .git/index.lock và ghi cấu hình bị từ chối, git ls-remote không kết nối GitHub. Chưa có remote, commit, push hoặc tag. M1 đặc tả có trước mã. Các tag dự kiến theo thứ tự milestone-1-spec, milestone-2-multimodal-agent, milestone-3-portal-and-cron, milestone-4-eval-and-audit. Tên milestone-4-final-audit là alias cùng commit cuối sau nghiệm thu, chưa tạo. Không ghi đè tag.

## Ma trận bằng chứng
|Hạng mục|Kết quả|Phạm vi|
|---|---|---|
|npm test|PASS 7/7|Chạy lại sau sửa lỗi, gồm các nhóm dưới đây|
|npm run check và npm run build|PASS|tsc --noEmit và esbuild ESM, chưa chạy trên Workers|
|Giả webhook và đầu vào|PASS local|401 trước parse, từ chối chat lạ, sai MIME, file quá cỡ, Tool lạ và tenant_id, HTML có emoji và fallback|
|Replay|PASS mock|Hai POST đồng thời chỉ tạo một đề xuất và một phản hồi. PostgreSQL từ chối trùng update. Chưa đo số task/expense Production|
|RLS và xác nhận|PASS local|Hai chủ sở hữu không ghi chéo tasks, chỉ đọc hàng của mình, thiếu tenant không đọc được. Nonce sai chủ và replay bị chặn, hủy có lý do, hai bản ghi audit. Storage schema mô phỏng chặn ghi và đọc chéo|
|Trigger|PASS local|Cả 4 DELETE/TRUNCATE trong transaction bị immutable ledger, rollback riêng từng ca, số dòng expenses còn 1|
|Portal|PASS mock|Thiếu Origin trả 403, cookie HttpOnly Secure Lax, Ops bị chặn export, tab và tệp, CSV vô hiệu hóa công thức thử|
|Outbox|PASS mock|Đã sửa trường hợp DB trả 429 sau khi Telegram nhận tin. Một lần gửi và trạng thái uncertain|
|Chrome|PASS local|Đăng nhập và 6 tab VIP × 2 viewport 390×844, 1440×900. Mở details, 0 tràn trang, không phát hiện chiều cao dưới 40px hay chữ dưới 16px trong nhóm đo, không lọt hai mã kiểm tra. Chưa kiểm Ops thật hoặc đầy đủ hành trình trên Production|
|Eval|BLOCKED|12/20 local. Chi tiết AI_EVAL_REPORT.md|
|Prettier|BLOCKED|npm trả EACCES khi tải và ENOTCACHED khi offline. Đã định dạng bằng TypeScript 2 spaces, chưa đạt bằng chứng Prettier|
|Quét secret|BLOCKED một phần|node scripts/verify.ts kiểm tra mẫu trong workspace không phát hiện, thoát 2 vì lịch sử Git rỗng. Không chứng nhận sạch lịch sử|
|Production|BLOCKED|Chưa có URL, tên bot, 3 tài khoản, 2 binding, Supabase Singapore riêng, Auth/REST/Storage thật, Worker, kiểm thử replay, trigger thật, gửi Telegram, message_id, Cron hoặc Gemini Live|
|Độ trễ|BLOCKED|0/20 mẫu, p50/p95 chưa có, chưa xác minh region. Real02 Ireland API 314–756 ms, SQL 11–41 ms theo Mentor, không phải cặp percentile. Chưa thể kết luận cải thiện|
|Video Training|BLOCKED|Chỉ có kịch bản DEMO.md|

## Rủi ro mở
- Cần kiểm tra chính sách REST trước triển khai. Phiên authenticated có thể tự ghi metadata outbox, updates và tự tạo yêu cầu xác nhận trong tenant. Chưa chứng minh tính xác thực telemetry trước người dùng cùng tenant.
- Webhook claim trước xử lý có thể bỏ sót khi tiến trình chết. Outbox chưa có tác vụ tự đối soát bản ghi sending treo. Không gửi lại uncertain nếu chưa kiểm tra đích nhận. Lỗi thông báo sau khi ghi trên web cần kiểm tra dữ liệu trước khi thử lại.
- Truy vấn danh sách chưa phân trang vượt giới hạn REST. Bộ lọc injection theo mẫu không bao quát mọi cách diễn đạt. Tool dùng JSON được kiểm với Zod, chưa dùng giao thức functionCall gốc. Tóm tắt bộ nhớ đang liệt kê trích đoạn. Cần thử nối tiếp, ngày thiếu, nhắc trước giờ, kiểm định file sâu hơn và độ bền phiên. Không dùng dữ liệu VIP thật.
- Chưa nghiệm thu tính dễ đọc toàn bộ mẫu HTML, Prettier, quyền Ops thực tế, hết hạn nonce thực tế, truy cập URL ký hết hạn và luồng ghi âm thật.

## Điều kiện chạy lại
Chỉ tạo project Free mới ap-southeast-1. Kiểm tra định danh project trước khi áp lần lượt 001_core và 002_private. Dùng Supabase Auth tạo hai VIP và Ops, gán app_metadata.role của Ops bằng quyền quản trị. Ánh xạ owner_id của hai VIP vào tenants và chat riêng vào telegram_bindings. Không gán tenant cho Ops. Cấu hình Worker qua secret store với SUPABASE_URL, PUBLISHABLE_KEY, BINDINGS (hai object chat dạng chuỗi, email, password), TELEGRAM_BOT_TOKEN, WEBHOOK_SECRET và GEMINI_API_KEY thuộc gói miễn phí. Không lưu cấu hình thật trong repo. Đăng ký webhook /webhook với cùng secret, chỉ nhận message.

Sau triển khai chạy node scripts/production.ts với REAL03_ORIGIN, biến Supabase và REAL03_A_EMAIL/PASSWORD, tương tự B, OPS. Dùng dữ liệu mồi phân biệt được hai bên. Kiểm tra SQL scripts/verify_triggers.sql trong Sandbox riêng, kiểm tra có đủ bốn thông báo trước khi kết luận. node scripts/latency.ts dùng REAL03_TEST_EMAIL và REAL03_TEST_PASSWORD của VIP, đo 20 lượt /api/dashboard gồm tải nội dung, percentile nearest rank. Ghi region từ console riêng. Đối chiếu outbox tự động 00:30 và 14:00 UTC với lịch chạy và Telegram. Không tính trial. Bàn giao mật khẩu bằng kênh riêng.

## Dòng mã nguồn
Kết quả node scripts/verify.ts, không tính thư viện, bản build, lockfile và dữ liệu mẫu.

|Tệp|Dòng|
|---|---:|
|evals/run_agent_eval.mjs|3|
|evals/suite.ts|127|
|scripts/build.ts|27|
|scripts/fixtures.ts|26|
|scripts/latency.ts|26|
|scripts/production.ts|49|
|scripts/verify.ts|48|
|scripts/verify_triggers.sql|25|
|src/components/layout.ts|42|
|src/index.ts|14|
|src/middleware/security.ts|12|
|src/repositories/session.ts|94|
|src/routes/bot.ts|95|
|src/routes/web.ts|145|
|src/services/briefing.ts|32|
|src/services/model.ts|85|
|src/services/telegram.ts|62|
|src/tools/contracts.ts|73|
|src/tools/execute.ts|80|
|src/tools/vietnamese.ts|33|
|src/views/portal.ts|80|
|supabase/migrations/001_core.sql|139|
|supabase/migrations/002_private.sql|8|
|tests/bot.test.ts|22|
|tests/db.test.ts|80|
|tests/outbox.test.ts|29|
|tests/replay.test.ts|53|
|tests/ui.test.ts|43|
|tests/web.test.ts|28|

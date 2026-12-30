# ProximaExec • checklist nghiệm thu

- [x] M1 đối chiếu hai PDF Real03 và nhận xét 9,7 Real02. Chốt hợp đồng và 20 oracle trước mã.
- [ ] M2 Worker, Telegram thật hai chat, Gemini bốn đầu vào, RLS REST hai chiều, Storage riêng, thử replay đồng thời.
- [ ] M3 ba phiên Auth, sáu màn VIP, Ops, hai lịch tự động và thử, DOM 390×844 và 1440×900.
- [ ] M4 regression, Live, audit Production, quét lịch sử, 20 mẫu độ trễ, báo cáo, tag kép và sáu mục bàn giao gồm video Training.

## Kiến trúc miễn phí
```mermaid
flowchart LR
 Telegram -->|secret + chat riêng| Hono
 Browser -->|cookie + Origin| Hono
 Cron -->|00:30 và 14:00 UTC| Hono
 Hono --> Auth
 Hono -->|tệp hoặc chữ và 10 lượt| Gemini
 Gemini -->|đề xuất| Validator
 Validator -->|JWT người dùng| PostgREST
 Hono -->|JWT| PostgREST
 PostgREST --> RLS
 Hono --> Storage
 RLS --> Outbox --> Telegram
```
Chỉ dự án Singapore ap-southeast-1 mới. vip-a phụ trách nội thất tenant_a, vip-b tài chính bảo hiểm tenant_b. Mỗi VIP một auth.uid cố định. Worker tra cấu hình chat riêng đã cấp, đăng nhập tài khoản tương ứng và đối chiếu binding DB. Ops chỉ đọc trạng thái gửi đã loại nội dung và tình trạng webhook. Không có service role trong Worker.

## ERD và dữ liệu
```mermaid
erDiagram
 tenants ||--|| telegram_bindings : binds
 tenants ||--o{ tasks : schedules
 tenants ||--o{ expenses : pays
 tenants ||--o{ contacts : knows
 tenants ||--o{ attachments : owns
 tenants ||--o{ chat_logs : remembers
 tenants ||--o{ notification_outbox : sends
 tenants ||--o{ updates : claims
 tenants ||--o{ confirmations : requests
 tenants ||--o{ audit : records
 attachments |o--o{ expenses : proves
```
tenant_id text FK bắt buộc, khóa con UUID mặc định, thời điểm timestamptz. tenants có owner UUID duy nhất và morning/evening boolean. telegram_bindings chat_id bigint duy nhất. updates telegram_update_id bigint duy nhất nhận trước mọi tác dụng phụ. tasks title, due_at, done, completed_at. expenses vendor, amount VND nguyên dương, category, spent_on date VN, attachment_id cùng tenant, voided và reason. contacts name, company, position, phone duy nhất trong tenant, email. attachments path bắt đầu bằng tenant_id/, MIME, bucket private, URL ký 60 giây. chat_logs kind, input, reply, tool, created_at mỗi cặp một dòng. confirmations nonce UUID, payload bất biến, hạn 5 phút và used. audit ghi nonce, người, lý do và thời điểm. notification_outbox khóa duy nhất (tenant_id, briefing_type, vn_date), state, message_id, attempts. Thử và phản hồi có mã riêng.

## Luồng
- Text → lệnh nhanh hoặc hiểu tiếng Việt theo đồng hồ VN → kiểm tra Tool → trả số liệu DB.
- Voice Ogg Opus → getFile → bóc băng → phân tích như chữ → trả kèm transcript.
- JPEG/PNG → Storage → OCR → đề xuất chi hoặc liên hệ → người dùng duyệt.
- PDF ≤5 MB → kiểm chữ ký → tóm tắt năm ý → duyệt danh sách hạn có ngày giờ.
- Portal Auth cookie HttpOnly Secure Lax, đối chiếu Origin cho POST. Tổng quan KPI và lịch, việc tạo/sửa/xong, sổ chi hóa đơn CSV và hủy, tìm đối tác, nhật ký, tùy chọn và thử bản tin. Cùng dữ liệu với bot. Thẻ dọc, tab Việt, input 16px, chạm 40px.
- Cron sáng việc và quá hạn, tối hoàn thành/chi/tồn. Claim trước gửi, chỉ retry khi biết bị từ chối, mất phản hồi chuyển uncertain để đối soát thủ công.

## Tự phản biện
RLS chủ sở hữu đơn thuần vẫn cho REST thay binding nên cấm sửa binding. Trigger hàng không bắt TRUNCATE nên dùng trigger statement. Không giao dịch nguyên tử giữa Telegram và DB, không gửi lại mù khi timeout. Claim treo phải kiểm tra thủ công. Chỉ ký tệp sau kiểm quyền. Không dùng dữ liệu VIP thật để thử Free Tier.

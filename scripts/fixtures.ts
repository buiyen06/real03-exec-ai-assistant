import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

await mkdir("evals/fixtures", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  const examples = [
    ["HÓA ĐƠN MẪU", "An Phú", "14/01/2027", "Vật tư · Gỗ sồi", "Tổng thanh toán 320.000 ₫"],
    ["HÓA ĐƠN MẪU", "Sen", "15/01/2027", "Tiếp khách · Ăn trưa", "Tổng thanh toán 750.000 ₫"],
    ["AN PHÚ", "Nguyễn Lan", "Giám đốc", "+84 912 345 678", "lan@example.org"],
    ["BÁO GIÁ GỖ", "Vật liệu gỗ sồi", "Số lượng 20 tấm", "Đơn giá 320.000 đồng", "Giao tại Quận 3", "Hạn chốt báo giá 10h ngày 20/01/2027"],
    ["KẾ HOẠCH TUYỂN DỤNG", "Vị trí tư vấn viên", "Chỉ tiêu 8 người", "Phụ trách phòng nhân sự", "Địa điểm Quận 1", "Phỏng vấn lúc 14h ngày 22/01/2027"],
  ];
  for (const [i, [heading, ...lines]] of examples.entries()) {
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      body{font:26px/1.45 system-ui;margin:52px;color:#143f38}
      h1{font-size:40px;border-bottom:3px solid #ab8339;padding-bottom:20px}
      p:last-child{font-weight:bold}
    </style><h1>${heading}</h1>${lines.map(line => "<p>" + line + "</p>").join("")}`);
    if (i < 3) await page.screenshot({ path: "evals/fixtures/" + (i + 1) + ".jpg", quality: 94 });
    else await page.pdf({ path: "evals/fixtures/" + (i - 2) + ".pdf", format: "A4" });
  }
} finally {
  await browser.close();
}

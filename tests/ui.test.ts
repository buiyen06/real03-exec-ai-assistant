import { chromium } from "playwright";
import test from "node:test";
import assert from "node:assert/strict";
import { portal } from "../src/views/portal.ts";
import { loginPage } from "../src/components/layout.ts";
import type { Session } from "../src/repositories/session.ts";

test("Chrome 390×844 and 1440×900 • login and six VIP screens", async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    const tenant = { tenant_id: "tenant_a", morning: true, evening: true };
    const session = {
      db: async () => [{
        id: crypto.randomUUID(), due_at: "2027-01-15T09:00:00+07:00", title: "Hẹn <script> & đối tác",
        category: "Vật tư", vendor: "An Phú", amount: 320000, name: "Nguyễn Lan", phone: "0912345678",
        kind: "text", input: "Thử", reply: "Thử", tool: "query_tasks",
      }]
    } as unknown as Session;
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      for (let tab = -1; tab < 6; tab++) {
        const body = tab < 0 ? await loginPage() : await portal(session, tenant, tab, "");
        await page.setContent(String(body));
        await page.locator("details").evaluateAll(nodes => nodes.forEach(n => n.setAttribute("open", "")));
        const failures = await page.evaluate(() => {
          const errors: string[] = [];
          if (document.documentElement.scrollWidth > innerWidth) errors.push("overflow");
          if (/tenant_a|\ball\b/.test(document.body.innerText) || document.scripts.length) errors.push("labels");
          for (const node of document.querySelectorAll("input:not([type=hidden]),button,a,summary")) {
            if (node.getBoundingClientRect().height < 40 || parseFloat(getComputedStyle(node).fontSize) < 16) {
              errors.push(node.tagName);
            }
          }
          return errors;
        });
        assert.deepEqual(failures, [], String(tab));
      }
    }
  } finally {
    await browser.close();
  }
});

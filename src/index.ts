import { Hono } from "hono";
import { ZodError } from "zod";
import type { Env } from "./repositories/session.ts";
import { schedule } from "./services/briefing.ts";
import { security } from "./middleware/security.ts";
import { bot } from "./routes/bot.ts";
import { web } from "./routes/web.ts";

const app = new Hono<{ Bindings: Env }>();
app.use("*", security);
app.route("/", bot);
app.route("/", web);
app.onError((error, c) => c.text("Yêu cầu chưa hoàn tất. Vui lòng kiểm tra lại.", error instanceof ZodError ? 400 : 502));
export default { fetch: app.fetch, scheduled: schedule };

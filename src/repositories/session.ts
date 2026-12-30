import { z } from "zod";

export interface Env {
  SUPABASE_URL: string;
  PUBLISHABLE_KEY: string;
  TELEGRAM_BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
  GEMINI_API_KEY: string;
  BINDINGS: string;
  REAL03_GATEWAY: string;
}

export const bindings = (env: Env) => z.array(z.strictObject({
  chat: z.string().regex(/^-?\d+$/),
  email: z.email(),
  password: z.string().min(1),
})).length(2).refine(([a, b]) => a.chat !== b.chat && a.email !== b.email)
  .parse(JSON.parse(env.BINDINGS));

export class ApiError extends Error {
  constructor(status: number) {
    super("Service unavailable");
    this.status = status;
  }
  status: number;
}

export async function request<T>(url: string, init: RequestInit, retry = false, attempt = 0): Promise<T> {
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
    if (retry && attempt < 2 && (response.status >= 500 || response.status === 429)) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      return request(url, init, true, attempt + 1);
    }
    if (!response.ok) throw new ApiError(response.status);
    const raw = await response.text();
    return raw ? JSON.parse(raw) : (null as T);
  } catch (error) {
    if (retry && attempt < 2 && !(error instanceof ApiError)) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      return request(url, init, true, attempt + 1);
    }
    throw error;
  }
}

export async function login(env: Env, email: string, password: string) {
  const data = await request<{ access_token: string }>(
    env.SUPABASE_URL + "/auth/v1/token?grant_type=password",
    {
      method: "POST",
      headers: { apikey: env.PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
  );
  return data.access_token;
}

export interface Tenant {
  tenant_id: string;
  morning: boolean;
  evening: boolean;
}

export class Session {
  env: Env;
  token: string;
  constructor(env: Env, token: string) {
    this.env = env;
    this.token = token;
  }

  api<T>(path: string, method = "GET", body?: unknown, mime = "application/json") {
    return request<T>(this.env.SUPABASE_URL + path, {
      method,
      headers: {
        apikey: this.env.PUBLISHABLE_KEY,
        Authorization: "Bearer " + this.token,
        "Content-Type": mime,
        Prefer: "return=representation",
        ...(path.startsWith("/rest/v1/") && method !== "GET"
          ? { "x-real03-gateway": this.env.REAL03_GATEWAY }
          : {}),
      },
      body: body instanceof ArrayBuffer ? body : JSON.stringify(body),
    }, method === "GET");
  }

  db<T>(path: string, method = "GET", body?: unknown) {
    if (method === "GET" && /^(tasks|contacts|expenses|chat_logs)(\?|$)/.test(path)
      && !/[?&]limit=/.test(path)) {
      return this.pages<T>(path);
    }
    return this.api<T[]>("/rest/v1/" + path, method, body);
  }

  private async pages<T>(path: string) {
    const [table, query] = path.split("?");
    const params = new URLSearchParams(query);
    const order = params.get("order");
    params.set("order", order ? order + ",id" : "id");
    params.set("limit", "250");
    const rows: T[] = [];
    for (;;) {
      params.set("offset", String(rows.length));
      const batch = await this.api<T[]>("/rest/v1/" + table + "?" + params);
      rows.push(...batch);
      if (batch.length < 250) return rows;
    }
  }

  async tenant() {
    const [tenant] = await this.db<Tenant>("tenants");
    return tenant;
  }

  async chat() {
    const [binding] = await this.db<{ chat_id: number }>("telegram_bindings");
    return String(binding.chat_id);
  }
}

export async function bound(env: Env, chat: string) {
  const account = bindings(env).find((item) => item.chat === chat);
  if (!account) return;
  const session = new Session(env, await login(env, account.email, account.password));
  if (await session.chat() === chat) return session;
}

import {
  read,
  put,
  clear,
  origin,
  save,
  current,
  renew,
  django,
} from "@/lib/session";
import { z } from "zod";
const field = z.string().trim().min(1);
const login = z.object({ username: field, password: z.string().min(1) });
const register = login.extend({
  email: z.email(),
  password_confirm: z.string().min(1),
  profile: z.object({
    registration_number: field,
    full_name: field,
    faculty: field,
    degree_programme: field,
    academic_year: z.number().int().positive(),
    phone_number: field,
  }),
});
type Context = { params: Promise<{ action: string }> };
function reply(status: number, data: object = {}, retry?: string | null) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...(status === 429 ? { "Retry-After": retry || "60" } : {}),
    },
  });
}
async function me(force = false) {
  if (!force) {
    const r = await current();
    if (r.status !== 401) return user(r);
  }
  const status = await renew();
  if (status !== 200) return reply(status);
  const r = await current();
  if (r.status === 401) await clear();
  return user(r);
}
function user(r: Awaited<ReturnType<typeof current>>) {
  if (r.status !== 200) return reply(r.status, {}, r.retry);
  const { username, email, full_name } = r.data;
  return reply(200, { username, email, full_name });
}
export async function GET(req: Request, ctx: Context) {
  const { action } = await ctx.params;
  if (req.headers.get("sec-fetch-site") === "cross-site") return reply(403);
  if (action === "csrf") {
    const token = (await read("csrf")) || crypto.randomUUID();
    await put("csrf", token, 86400);
    return reply(200, { token });
  }
  return action === "me" ? me() : reply(405);
}
export async function POST(req: Request, ctx: Context) {
  const { action } = await ctx.params;
  if (
    req.headers.get("origin") !== origin ||
    !req.headers.get("x-csrf-token") ||
    req.headers.get("x-csrf-token") !== (await read("csrf"))
  )
    return reply(403);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply(415);
  const body = await req.json().catch(() => null);
  if (!body) return reply(400);
  if (action === "logout") {
    await clear();
    return reply(200);
  }
  if (action === "refresh") return me(true);
  if (action !== "register" && action !== "login") return reply(404);
  const parsed = (action === "login" ? login : register).safeParse(body);
  if (!parsed.success)
    return reply(400, {
      fields: parsed.error.issues.map((i) => i.path.at(-1)),
    });
  const r = await django(
    action === "login" ? "token" : "register",
    parsed.data,
  );
  if (action === "login" && r.status === 200 && !(await save(r.data)))
    return reply(502);
  const fields =
    action === "register"
      ? [
          ...Object.keys(register.shape),
          ...Object.keys(register.shape.profile.shape),
        ].filter(
          (k) =>
            r.details?.[k] ||
            r.details?.profile?.[k] ||
            r.details?.["profile." + k],
        )
      : [];
  return reply(r.status, { fields }, r.retry);
}

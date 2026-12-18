import { read, put, clear, save, trusted, django } from "@/lib/session";
import { reply, protectedCall, problem, invalid } from "@/lib/access";
import { registration, passwords } from "@/lib/users";
import { z } from "zod";
const login = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});
type Context = { params: Promise<{ action: string }> };
const me = (force = false) =>
  protectedCall("account", (u) => reply(200, u), force);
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
  if (!(await trusted(req))) return reply(403);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply(415);
  const body = await req.json().catch(() => null);
  if (!body) return reply(400);
  if (action === "logout") {
    await clear();
    return reply(200);
  }
  if (action === "refresh") return me(true);
  if (action === "change-password")
    return protectedCall("password", async () => {
      const parsed = passwords.safeParse(body);
      if (!parsed.success) return invalid(parsed.error);
      const r = await django(
        "change-password",
        parsed.data,
        await read("access"),
      );
      if (r.status !== 200) return problem(r);
      await clear();
      return reply(200);
    });
  if (action !== "register" && action !== "login") return reply(404);
  const parsed = (action === "login" ? login : registration).safeParse(body);
  if (!parsed.success) return invalid(parsed.error);
  const r = await django(
    action === "login" ? "token" : "register",
    parsed.data,
  );
  if (action === "register") return r.status === 201 ? reply(201) : problem(r);
  if (r.status !== 200) return reply(r.status, {}, r.retry);
  if (!(await save(r.data))) return reply(502);
  const result = await me();
  return result.status === 403 ? reply(200) : result;
}

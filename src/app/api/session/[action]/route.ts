import {
  requestCode,
  verifyCode,
  resetToken,
  resetPassword,
  inbox,
  unavailable,
} from "@/lib/recovery";
import { read, put, clear, save, trusted, django } from "@/lib/session";
import { reply, protectedCall, problem, invalid } from "@/lib/access";
import { registration, passwords, profileInput } from "@/lib/users";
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
  if (action === "google") {
    const r = await django("google");
    return reply(200, {
      client_id:
        r.status === 200
          ? (z.string().trim().safeParse(r.data?.client_id).data ?? "")
          : "",
    });
  }
  if (action === "csrf") {
    const token = (await read("csrf")) || crypto.randomUUID();
    await put("csrf", token, 86400);
    return reply(200, { token });
  }
  return action === "me" ? me() : reply(405);
}
const accountChanges = z
  .strictObject({
    username: z.string().trim().min(1).max(150).optional(),
    email: z.email().max(254).optional(),
    current_password: z.string().min(1).max(128).optional(),
  })
  .refine((v) => Boolean(v.email || v.username));

export async function PATCH(req: Request, ctx: Context) {
  if ((await ctx.params).action !== "me") return reply(405);
  if (!(await trusted(req))) return reply(403);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply(415);
  const parsed = accountChanges.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalid(parsed.error);
  return protectedCall("account", async (viewer) => {
    const result = await django(
      "me",
      parsed.data,
      await read("access"),
      "PATCH",
    );
    if (result.status !== 200) return problem(result);
    return result.data?.id === viewer.id
      ? reply(200, { success: true })
      : reply(502);
  });
}
export async function POST(req: Request, ctx: Context) {
  const { action } = await ctx.params;
  if (!(await trusted(req)))
    return reply(403, { message: "Reload and try again." });
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply(415, { message: "Expected JSON." });
  const body = await req.json().catch(() => null);

  if (!body) return reply(400, { message: "Invalid request." });
  if (
    action === "verify-otp" ||
    action === "forgot-password" ||
    action === "reset-password"
  ) {
    const reset = action === "reset-password";
    const verify = action === "verify-otp";
    const parsed = (
      verify ? verifyCode : reset ? resetPassword : requestCode
    ).safeParse(body);
    if (!parsed.success) return invalid(parsed.error);
    const r = await django(action, parsed.data);
    if (r.status === 200) {
      if (verify) {
        const token = resetToken.safeParse(r.data?.reset_token);
        if (!token.success) return reply(502, { message: unavailable });
        return reply(200, { reset_token: token.data });
      }
      if (reset) await clear();
      return reply(200, { message: reset ? "Password changed." : inbox });
    }
    if (r.status === 400) {
      const fields: Record<string, string> = {};
      if (verify) fields.otp = "Invalid or expired code";
      if (action === "forgot-password" || r.details?.email)
        fields.email = "Check your email address.";
      if (reset) {
        for (const key of ["new_password", "new_password_confirm"]) {
          const value = r.details?.[key];
          const detail = Array.isArray(value) ? value[0] : value;
          if (typeof detail === "string" && detail) fields[key] = detail;
        }
        if (r.details?.reset_token || !Object.keys(fields).length)
          fields.reset_token = "Verification expired. Request another code.";
      }
      return reply(400, { fields, message: "Check the highlighted fields." });
    }
    if (r.status === 429)
      return reply(429, { message: "Too many requests." }, r.retry);
    if (r.status === 403)
      return reply(403, { message: "Reload and try again." });
    return reply(r.status === 503 ? 503 : 502, { message: unavailable });
  }

  if (action === "google") {
    const parsed = z
      .strictObject({
        credential: z.string().trim().min(1).max(8192),
        profile: profileInput.optional(),
      })
      .safeParse(body);
    if (!parsed.success) return invalid(parsed.error);
    const r = await django("google", parsed.data);
    if (r.status === 202) {
      const hint = z
        .object({ email: z.email(), full_name: z.string() })
        .safeParse(r.data);
      return hint.success ? reply(202, hint.data) : reply(502);
    }
    if (r.status === 401)
      return reply(401, {
        message:
          "Google sign-in failed. Use an active Gmail or Google Workspace account.",
      });
    if (r.status !== 200) return problem(r);
    const tokens = z
      .object({ access: z.string().min(1), refresh: z.string().min(1) })
      .safeParse(r.data);
    if (!tokens.success || !(await save(tokens.data))) return reply(502);
    return reply(200, { success: true });
  }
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
  if (r.status === 400) return problem(r);
  if (r.status !== 200) {
    const message =
      r.status === 401
        ? "Incorrect email, username or password."
        : r.status === 429
          ? "Too many sign-in attempts. Try again later."
          : "Sign-in is temporarily unavailable.";
    return reply(r.status, { message }, r.retry);
  }
  if (!(await save(r.data)))
    return reply(502, { message: "Could not start a session." });
  const result = await me();
  return result.status === 403 ? reply(200) : result;
}

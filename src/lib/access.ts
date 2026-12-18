import "server-only";
import { z } from "zod";
import { current, renew, clear, django } from "./session";
import { roles, profile, Role, profileLabels } from "./users";
type Capability = "account" | "password" | "users" | "logout";
const permissions: Record<Role, readonly Capability[]> = {
  ADMIN: ["account", "password", "logout", "users"],
  COORDINATOR: ["account", "password", "logout"],
  STUDENT: ["account", "password", "logout"],
};
const viewer = z.object({
  id: z.int().positive(),
  role: roles,
  username: z.string(),
  email: z.string(),
  full_name: z.string().nullish(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  date_joined: z.string(),
  profile: profile.nullish(),
});
export type Viewer = z.infer<typeof viewer>;
export const can = (user: Viewer, cap: Capability) =>
  permissions[user.role].includes(cap);
export async function authorize(cap: Capability) {
  const r = await current();
  if (r.status !== 200) return { status: r.status, retry: r.retry };
  if (!roles.safeParse(r.data?.role).success || r.data.is_active === false)
    return { status: 403 };
  const user = viewer.safeParse(r.data).data;
  if (!user) return { status: 502 };
  return can(user, cap) ? { status: 200, user } : { status: 403 };
}
export function reply(
  status: number,
  body: object = {},
  retry?: string | null,
) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...(status === 429 ? { "Retry-After": retry || "60" } : {}),
    },
  });
}
export async function protectedCall(
  cap: Capability,
  run: (user: Viewer) => Promise<Response> | Response,
  force = false,
) {
  async function attempt() {
    const access = await authorize(cap);
    return access.user
      ? run(access.user)
      : reply(access.status, {}, access.retry);
  }
  if (!force) {
    const result = await attempt();
    if (result.status !== 401) return result;
  }
  const status = await renew();
  if (status !== 200) return reply(status);
  const result = await attempt();
  if (result.status === 401) await clear();
  return result;
}
export function problem(r: Awaited<ReturnType<typeof django>>) {
  if (r.status !== 400) return reply(r.status, {}, r.retry);
  const fields: Record<string, string> = {};
  for (const k of [
    "username",
    "email",
    "password",
    "password_confirm",
    "first_name",
    "last_name",
    "role",
    "is_active",
    "is_staff",
    "old_password",
    "new_password",
    "new_password_confirm",
    ...Object.keys(profileLabels),
  ]) {
    const value =
      r.details?.[k] ?? r.details?.profile?.[k] ?? r.details?.["profile." + k];
    const msg = Array.isArray(value) ? value[0] : value;
    if (typeof msg === "string") fields[k] = msg;
  }
  return reply(400, {
    fields,
    message: typeof r.error?.message === "string" ? r.error.message : undefined,
    code: typeof r.error?.code === "string" ? r.error.code : undefined,
  });
}
export function invalid(error: z.ZodError) {
  return reply(400, {
    fields: Object.fromEntries(
      error.issues.map((i) => [i.path.at(-1), "Check this value."]),
    ),
  });
}

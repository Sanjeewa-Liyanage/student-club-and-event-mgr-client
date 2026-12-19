import "server-only";
import { cookies } from "next/headers";
export const origin = process.env.APP_ORIGIN || "http://localhost:3000";
const secure =
  process.env.NODE_ENV === "production" ||
  !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
export const name = (key: string) =>
  (secure ? "__Host-" : "") + "clubsync-" + key;
export async function read(key: string) {
  return (await cookies()).get(name(key))?.value;
}
export async function put(key: string, value: string, maxAge: number) {
  (await cookies()).set(name(key), value, {
    secure,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    maxAge,
  });
}
export async function clear() {
  await put("access", "", 0);
  await put("refresh", "", 0);
}
function life(token: string, cap: number) {
  try {
    const { exp } = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    );
    return Number.isSafeInteger(exp)
      ? Math.min(cap, Math.floor(exp - Date.now() / 1000))
      : 0;
  } catch {
    return 0;
  }
}
export async function save(
  data: { access: string; refresh?: string },
  previous?: string,
) {
  const ttl = life(data.access, 900),
    refresh = data.refresh ?? previous;
  if (!refresh || ttl <= 0 || life(refresh, 86400) <= 0) return false;
  await put("access", data.access, ttl);
  if (refresh !== previous) await put("refresh", refresh, life(refresh, 86400));
  return true;
}
export async function django(
  path:
    | "change-password"
    | "google"
    | "verify-otp"
    | "forgot-password"
    | "reset-password"
    | "profiles"
    | `profiles/${number}`
    | "users"
    | `users/${number}`
    | "me"
    | "token"
    | "register"
    | "token/refresh",
  body?: unknown,
  access?: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" = body ? "POST" : "GET",
  query = "",
) {
  try {
    const r = await fetch(
      (
        process.env.DJANGO_API_BASE_URL || "http://127.0.0.1:8000/api/v1/"
      ).replace(/\/?$/, "/") +
        (path === "profiles" || path.startsWith("profiles/") ? "" : "auth/") +
        path +
        "/" +
        query,
      {
        method,
        body: JSON.stringify(body),
        headers: {
          "Content-Type": "application/json",
          ...(access ? { Authorization: "Bearer " + access } : {}),
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (r.status === 204)
      return {
        status: method === "DELETE" && path.startsWith("users/") ? 204 : 502,
      };
    const json = await r.json().catch(() => null);
    return {
      status:
        r.ok &&
        (!json?.success ||
          (!json.data &&
            !(
              ((method === "DELETE" && path.startsWith("profiles/")) ||
                [
                  "forgot-password",
                  "reset-password",
                  "change-password",
                ].includes(path)) &&
              json.data === null
            )))
          ? 502
          : r.status,
      data: json?.data,
      pagination: json?.meta?.pagination,
      error: json?.error,
      details: json?.error?.details,
      retry: r.headers.get("retry-after"),
    };
  } catch {
    return { status: 503 };
  }
}
export async function current() {
  const access = await read("access");
  return access
    ? django("me", undefined, access)
    : { status: 401, data: undefined, retry: null };
}
const pending = new Map<string, ReturnType<typeof django>>();
export async function renew() {
  const refresh = await read("refresh");
  if (!refresh || life(refresh, 86400) <= 0) {
    await clear();
    return 401;
  }
  let task = pending.get(refresh);
  if (!task) {
    task = django("token/refresh", { refresh }).finally(() =>
      pending.delete(refresh),
    );
    pending.set(refresh, task);
  }
  const r = await task;
  if (r.status === 401 || r.status === 400) {
    await clear();
    return 401;
  }
  if (r.status !== 200) return r.status;
  return (await save(r.data, refresh)) ? 200 : 502;
}
export async function trusted(req: Request) {
  const token = req.headers.get("x-csrf-token");
  return (
    req.headers.get("origin") === origin &&
    !!token &&
    token === (await read("csrf"))
  );
}

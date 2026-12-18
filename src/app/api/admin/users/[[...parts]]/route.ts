import { read, django, trusted } from "@/lib/session";
import { protectedCall, reply, problem, invalid } from "@/lib/access";
import {
  account,
  detail,
  changes,
  positive,
  paging,
  createUser,
  queryFor,
} from "@/lib/users";
import { z } from "zod";
type Context = { params: Promise<{ parts?: string[] }> };
const pagination = z.object({
  count: z.int().nonnegative(),
  page: z.int().positive(),
  page_size: z.int().positive(),
  total_pages: z.int().nonnegative(),
});
async function handle(req: Request, ctx: Context) {
  const { parts = [] } = await ctx.params;
  const method = req.method;

  if (
    method !== "GET" &&
    method !== "POST" &&
    method !== "DELETE" &&
    method !== "PATCH"
  )
    return reply(405);
  if (method !== "GET" && !(await trusted(req))) return reply(403);
  const verb = method;
  return protectedCall("users", async (viewer) => {
    if (parts.length > 1) return reply(404);
    const id = positive.safeParse(parts[0]).data;
    if (parts.length && !id) return reply(400);
    if (id ? verb === "POST" : verb === "PATCH" || verb === "DELETE")
      return reply(405);
    const filters = paging.safeParse(
      Object.fromEntries(new URL(req.url).searchParams),
    );
    if (!filters.success) return reply(400);
    const { page } = filters.data;
    let body;
    if (verb === "POST" || verb === "PATCH") {
      if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
        return reply(415);
      const parsed = (verb === "POST" ? createUser : changes).safeParse(
        await req.json().catch(() => null),
      );
      if (!parsed.success) return invalid(parsed.error);
      body = parsed.data;
    } else if (verb === "DELETE" && (await req.text())) return reply(400);
    if (
      id === viewer.id &&
      (verb === "DELETE" ||
        (body && ("is_staff" in body || "is_active" in body || "role" in body)))
    )
      return reply(403);
    const r = await django(
      id ? `users/${id}` : "users",
      body,
      await read("access"),
      verb,
      !id && verb === "GET" ? queryFor(filters.data) : "",
    );
    if (verb === "POST") {
      if (r.status !== 201) return problem(r);
      const created = z.object({ id: z.int().positive() }).safeParse(r.data);
      return created.success ? reply(201, { data: created.data }) : reply(502);
    }
    if (r.status !== 200) return problem(r);
    if (id) {
      const data = detail.safeParse(r.data).data;
      return data?.id === id
        ? reply(200, {
            data,
            viewer: { id: viewer.id, username: viewer.username },
          })
        : reply(502);
    }
    const data = z.array(account).safeParse(r.data).data;
    const meta = pagination.safeParse(r.pagination).data;
    return data && meta
      ? reply(200, {
          data,
          meta: {
            pagination: {
              ...meta,
              next: page < meta.total_pages ? page + 1 : null,
              previous: page > 1 ? page - 1 : null,
            },
          },
          viewer: { id: viewer.id, username: viewer.username },
        })
      : reply(502);
  });
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };

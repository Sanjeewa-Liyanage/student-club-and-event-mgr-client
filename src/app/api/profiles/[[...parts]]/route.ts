import { read, django, trusted } from "@/lib/session";
import { protectedCall, reply, problem, invalid } from "@/lib/access";
import {
  positive,
  paging,
  pagination,
  profileInput,
  profilePatch,
  adminProfile,
  savedProfile,
  queryFor,
} from "@/lib/users";
import { z } from "zod";

const pages = paging.pick({ page: true, page_size: true }).strict();
async function handle(
  req: Request,
  ctx: { params: Promise<{ parts?: string[] }> },
) {
  const method = req.method;
  if (method !== "GET" && !(await trusted(req))) return reply(403);
  const { parts = [] } = await ctx.params;
  const id = positive.safeParse(parts[0]).data;
  if (parts.length > 1 || (parts.length && !id)) return reply(404);
  if (
    method !== "GET" &&
    method !== "POST" &&
    method !== "PATCH" &&
    method !== "DELETE"
  )
    return reply(405);
  if (id ? method === "POST" : method === "PATCH" || method === "DELETE")
    return reply(405);
  if (method === "DELETE" && (await req.text())) return reply(400);
  const writing = method === "PATCH" || method === "POST";
  if (
    writing &&
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reply(415);
  const input = writing ? await req.json().catch(() => null) : undefined;
  const list = !id && method === "GET";
  const filters = pages.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  if (!filters.success) return reply(400);
  return protectedCall(
    list || method === "DELETE" ? "users" : "profiles",
    async (viewer) => {
      if (method === "DELETE" && viewer.profile_id === id) return reply(403);
      const admin = viewer.role === "ADMIN";
      if (!admin && id && (viewer.profile_id !== id || !viewer.profile))
        return reply(403);
      let body;
      if (writing) {
        const parsed = (
          id ? profilePatch : admin ? adminProfile : profileInput
        ).safeParse(input);
        if (!parsed.success) return invalid(parsed.error);
        if (
          !admin &&
          !id &&
          (viewer.profile_id !== null || viewer.profile !== null)
        )
          return reply(409, {
            message: "A profile already exists. Refresh to view it.",
          });
        body = parsed.data;
      }
      const r = await django(
        id ? `profiles/${id}` : "profiles",
        body,
        await read("access"),
        method,
        list ? queryFor(filters.data) : "",
      );
      if (r.status !== (method === "POST" ? 201 : 200)) return problem(r);
      if (method === "DELETE")
        return r.data === null
          ? reply(200, { message: "Profile deleted." })
          : reply(502);
      if (list) {
        const data = z.array(savedProfile).safeParse(r.data).data;
        const meta = pagination.safeParse(r.pagination).data;
        return data && meta
          ? reply(200, { data, meta: { pagination: meta } })
          : reply(502);
      }
      const data = savedProfile.safeParse(r.data).data;
      const owner = admin
        ? body && "user_id" in body
          ? body.user_id
          : undefined
        : viewer.id;
      return data &&
        (!id || data.id === id) &&
        (owner === undefined || data.user_id === owner)
        ? reply(r.status, { data })
        : reply(502);
    },
  );
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };

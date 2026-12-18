import DashboardShell from "../../../dashboard/shell";
import { redirect, notFound } from "next/navigation";
import { guard } from "../../../guard";
import Create from "../../create";
import { positive, paging, queryFor } from "@/lib/users";
import Workspace from "../../workspace";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ parts?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { parts = [] } = await params;
  const id = positive.safeParse(parts[0]).data;
  const creating = parts[0] === "new";
  if (parts.length > 1 || (parts.length && !id && !creating)) notFound();
  const raw = await searchParams;
  const filters = paging.safeParse(raw).data ?? { page: 1, page_size: 20 };
  const { page, page_size: size } = filters;
  const query = queryFor(filters);
  const path =
    "/admin/users" + (creating ? "/new" : id ? "/" + id : "") + query;
  const access = await guard("users", path);
  if (!access.user) return access.screen;
  if (raw.page !== String(page) || raw.page_size !== String(size))
    redirect(path);
  return (
    <DashboardShell
      user={access.user}
      active={creating ? "create" : "users"}
      query={query}
    >
      <div className="admin">
        {access.watch}
        {creating ? (
          <Create query={query} />
        ) : (
          <Workspace
            key={path}
            id={id}
            page={page}
            size={size}
            query={query}
            path={path}
          />
        )}
      </div>
    </DashboardShell>
  );
}

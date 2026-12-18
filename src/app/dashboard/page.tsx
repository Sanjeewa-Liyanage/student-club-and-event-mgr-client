import { redirect } from "next/navigation";
import { current, read } from "@/lib/session";
import { Brand } from "../brand";
import { SessionAction } from "../session-action";
export default async function Dashboard() {
  const r = await current();
  if (r.status === 401 && !(await read("refresh")) && !(await read("access")))
    redirect("/login");
  return (
    <main className="panel">
      <Brand />
      {r.status === 200 ? (
        <>
          <h2>Welcome, {r.data.full_name || r.data.username}</h2>
          <p>{r.data.email}</p>
          <p>Club and event listings are coming soon.</p>
          <SessionAction action="logout" />
        </>
      ) : r.status === 401 ? (
        <SessionAction action="refresh" />
      ) : (
        <SessionAction action="retry" status={r.status} />
      )}
    </main>
  );
}

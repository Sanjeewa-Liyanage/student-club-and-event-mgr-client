import { authorize } from "@/lib/access";
import { read } from "@/lib/session";
import { redirect } from "next/navigation";
import { SessionAction } from "./session-action";
import { Brand } from "./brand";
import Watch from "./watch";
export async function guard(
  cap: Parameters<typeof authorize>[0],
  path: string,
) {
  const result = await authorize(cap);
  if (result.user)
    return {
      user: result.user,
      watch: <Watch id={result.user.id} role={result.user.role} />,
    };
  const status = result.status;
  if (status === 401 && !(await read("refresh")) && !(await read("access")))
    redirect("/login?next=" + encodeURIComponent(path));
  return {
    screen: (
      <main className="panel">
        <Brand />
        {status === 403 ? (
          <>
            <h2>Access denied.</h2>
            <p>
              <a className="underline" href="/dashboard">
                Return to dashboard
              </a>
            </p>
            <SessionAction action="logout" />
          </>
        ) : status === 401 ? (
          <SessionAction action="refresh" />
        ) : (
          <SessionAction action="retry" status={status} />
        )}
      </main>
    ),
  };
}

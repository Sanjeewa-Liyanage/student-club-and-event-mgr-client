"use client";
import Filters from "./filters";
import { roles } from "@/lib/users";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { csrf, message } from "../session-action";
import { ArrowLeft, UserPlus } from "lucide-react";
import type { User, Row } from "@/lib/users";
import "./admin.css";
type Props = {
  path: string;
  query: string;
  id?: number;
  page: number;
  size: number;
};
type Result = {
  viewer: { id: number; username: string };
  data: User | Row[];
  meta?: { pagination: { count: number; total_pages: number } };
};
const list = "/admin/users";
const date = (value: string | null) =>
  value ? new Date(value).toLocaleString() : "Never";
const display = (u: Row) => u.full_name?.trim() || u.username;
function Status({ user }: { user: Row }) {
  return (
    <span className={user.is_active ? "active" : "inactive"}>
      {user.is_active ? "Active" : "Inactive"}
    </span>
  );
}
export default function Workspace({ path, query, id, page, size }: Props) {
  const router = useRouter();
  const [result, setResult] = useState<Result>();
  const [failure, fail] = useState(0);
  const endpoint = "/api" + list + (id ? "/" + id : query);
  const login = "/login?next=" + encodeURIComponent(path);
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (controller.signal.aborted) return;
        if (r.status === 401) return location.replace(login);
        if (!r.ok) return fail(r.status);
        const result = await r.json();
        if (!controller.signal.aborted) setResult(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(503);
      });
    return () => controller.abort();
  }, [endpoint, login]);
  const back = list + query;
  const pagination = result?.meta?.pagination;
  const url = (n: number) => list + query.replace(/page=\d+/, "page=" + n);
  return (
    <>
      {failure ? (
        <section className="tile box">
          <h1 role="alert">
            {failure === 404 ? "User not found" : message(failure)}
          </h1>
          {failure !== 403 && failure !== 404 && (
            <button className="pill" onClick={() => location.reload()}>
              Retry
            </button>
          )}
          <a href={failure === 404 ? back : "/dashboard"}>
            {failure === 404 ? "Back to users" : "Return to dashboard"}
          </a>
        </section>
      ) : !result ? (
        <p role="status">Loading users…</p>
      ) : Array.isArray(result.data) && pagination ? (
        <>
          <div className="dashTitle">
            <h1>
              Users <small>{pagination.count}</small>
            </h1>
            <a className="pill coral" href={list + "/new" + query}>
              <UserPlus size={18} /> Create user
            </a>
          </div>
          <div className="tile box directory">
            <Filters query={query} />
            {result.data.length ? (
              <table>
                <thead>
                  <tr>
                    {[
                      "Name",
                      "Email",
                      "Role",
                      "Status",
                      "Last login",
                      "Actions",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{display(u)}</strong>
                        <br />@{u.username}
                      </td>
                      <td data-label="Email">{u.email}</td>
                      <td data-label="Role">{u.role}</td>
                      <td data-label="Status">
                        <Status user={u} />
                      </td>
                      <td data-label="Last login">{date(u.last_login)}</td>
                      <td>
                        <a
                          aria-label={"View " + u.username}
                          href={list + "/" + u.id + query}
                        >
                          View →
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>No users on this page.</p>
            )}
          </div>
          <div className="line">
            <label>
              Rows per page{" "}
              <select
                value={size}
                onChange={(e) =>
                  router.push(
                    url(1).replace(
                      /page_size=\d+/,
                      "page_size=" + e.target.value,
                    ),
                  )
                }
              >
                {[20, 50, 100].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <span>
              Page {page} of {Math.max(page, pagination.total_pages)}
            </span>
            <div>
              {page > 1 && <a href={url(page - 1)}>Previous</a>}{" "}
              {page < pagination.total_pages && (
                <a href={url(page + 1)}>Next</a>
              )}
            </div>
          </div>
        </>
      ) : (
        !Array.isArray(result.data) && (
          <>
            <a href={back}>
              <ArrowLeft size={16} /> Back to users
            </a>
            <Editor
              initial={result.data}
              self={result.viewer.id === id}
              endpoint={endpoint}
              onFailure={(status) =>
                status === 401 ? location.replace(login) : fail(status)
              }
            />
          </>
        )
      )}
    </>
  );
}
const fields = {
  email: "Email",
  first_name: "First name",
  last_name: "Last name",
};
const keys = Object.keys(fields) as (keyof typeof fields)[];
function Editor({
  initial,
  self,
  endpoint,
  onFailure,
}: {
  initial: User;
  self: boolean;
  endpoint: string;
  onFailure: (n: number) => void;
}) {
  const [user, setUser] = useState(initial);
  const [draft, edit] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [success, notice] = useState("");
  const [error, warn] = useState("");
  const [errors, mark] = useState<Record<string, string>>({});
  const [action, choose] = useState(0);
  const [role, setRole] = useState(user.role);
  const staff = action === 0,
    changingRole = action === 2;
  const trigger = useRef<HTMLButtonElement | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const changed = keys.filter((k) => draft[k] !== user[k]);
  const valid =
    changed.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email);
  const activity = user.is_active ? "Deactivate account" : "Reactivate account";
  const staffAction = user.is_staff
    ? "Remove Django staff access"
    : "Grant Django staff access";
  async function save(access = false) {
    if (busy) return;
    setBusy(true);
    notice("");
    warn("");
    mark({});
    const remove = access && !changingRole && !staff && user.is_active;
    const patch =
      access && changingRole
        ? { role }
        : access
          ? staff
            ? { is_staff: !user.is_staff }
            : { is_active: true }
          : Object.fromEntries(changed.map((k) => [k, draft[k]]));
    try {
      const r = await fetch(endpoint, {
        method: remove ? "DELETE" : "PATCH",
        headers: {
          "X-CSRF-Token": await csrf(),
          "Content-Type": "application/json",
        },
        body: remove ? undefined : JSON.stringify(patch),
      });
      if (r.status === 400) {
        const problem = await r.json();
        mark(problem.fields || {});
        warn(problem.message || problem.code || "Check your account fields.");
        return;
      }
      if (!r.ok) return onFailure(r.status);
      const saved: User = (await r.json()).data;
      setRole(saved.role);
      setUser(saved);
      edit(saved);
      notice(
        access && changingRole
          ? "Role updated."
          : access
            ? staff
              ? "Django staff access updated."
              : saved.is_active
                ? "Account reactivated."
                : "Account deactivated."
            : "Account fields saved.",
      );
    } catch {
      onFailure(503);
    } finally {
      setBusy(false);
      if (access) requestAnimationFrame(() => trigger.current?.focus());
    }
  }
  return (
    <>
      <h1>{display(user)}</h1>
      <p>
        #{user.id} · @{user.username} · {user.role} · <Status user={user} />
      </p>
      <div role="status">{success}</div>
      {error && <p role="alert">{error}</p>}
      <div className="columns">
        <form
          className="tile box"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) void save();
          }}
        >
          <h2>Account fields</h2>
          <p>
            Full name is read-only. A student profile can supply the displayed
            name even after account names change.
          </p>
          {keys.map((k) => (
            <div key={k}>
              <label htmlFor={k}>{fields[k]}</label>
              <input
                type={k === "email" ? "email" : "text"}
                required={k === "email"}
                id={k}
                value={draft[k]}
                disabled={busy}
                aria-invalid={!!errors[k]}
                aria-describedby={errors[k] ? k + "Error" : undefined}
                onChange={(e) => {
                  edit({ ...draft, [k]: e.target.value });
                  mark({ ...errors, [k]: "" });
                  notice("");
                  warn("");
                }}
              />
              {errors[k] && <small id={k + "Error"}>{errors[k]}</small>}
            </div>
          ))}
          <button className="pill" disabled={busy || !valid}>
            Save changes
          </button>
        </form>
        <section className="tile box">
          <h2>Account access</h2>
          <dl>
            <dt>Joined</dt>
            <dd>{date(user.date_joined)}</dd>
            <dt>Last login</dt>
            <dd>{date(user.last_login)}</dd>
            <dt>Django staff access</dt>
            <dd>{user.is_staff ? "Enabled" : "Disabled"}</dd>
          </dl>
          <p>
            Staff access allows entry to Django admin. It does not assign the
            application ADMIN role.
          </p>
          {self ? (
            <p>You cannot change your own access here.</p>
          ) : (
            <>
              {changed.length > 0 && (
                <p>Save or undo account edits before changing access.</p>
              )}
              <label>
                Application role{" "}
                <select
                  value={role}
                  disabled={busy}
                  onChange={(e) => setRole(roles.parse(e.target.value))}
                >
                  {roles.options.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <p>
                Role changes keep existing profiles. Switching to student does
                not create a profile.
              </p>
              {[staffAction, activity, "Change role"].map((label, i) => (
                <button
                  className={i === 1 && user.is_active ? "pill danger" : "pill"}
                  key={i}
                  disabled={
                    busy || !!changed.length || (i === 2 && role === user.role)
                  }
                  onClick={() => {
                    trigger.current =
                      document.activeElement as HTMLButtonElement;
                    choose(i);
                    dialog.current?.showModal();
                  }}
                >
                  {label}
                </button>
              ))}
            </>
          )}
        </section>
      </div>
      {!self && (
        <dialog ref={dialog} aria-labelledby="question" className="tile box">
          <h2 id="question">
            {changingRole
              ? "Change role from " + user.role + " to " + role
              : staff
                ? staffAction
                : activity}{" "}
            for @{user.username}?
          </h2>
          <p>
            {changingRole
              ? "The account profile and Django staff access will stay unchanged."
              : staff
                ? "This affects Django admin eligibility only. The application role stays the same."
                : user.is_active
                  ? "Login will be blocked. The account and its records will be retained."
                  : "This account will be able to log in again."}
          </p>
          <button className="pill" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            className="pill coral"
            onClick={() => {
              dialog.current?.close();
              void save(true);
            }}
          >
            Confirm
          </button>
        </dialog>
      )}
    </>
  );
}

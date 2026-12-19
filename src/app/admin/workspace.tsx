"use client";
import AccountMetrics from "../dashboard/directory";
import Filters from "./filters";
import { roles } from "@/lib/users";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { csrf, message } from "../session-action";
import { ArrowLeft, Eye, UserPlus } from "lucide-react";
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
  const [directoryCount, setDirectoryCount] = useState<number>();
  const [deleted, setDeleted] = useState(false);
  const [failure, fail] = useState(0);
  const endpoint = "/api" + list + (id && !deleted ? "/" + id : query);
  const login = "/login?next=" + encodeURIComponent(deleted ? list : path);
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
  async function refreshDirectory() {
    try {
      const response = await fetch("/api" + back, { cache: "no-store" });
      if (response.status === 401) return location.replace(login);
      setDirectoryCount(
        response.ok ? (await response.json()).meta.pagination.count : undefined,
      );
    } catch {
      setDirectoryCount(undefined);
    }
  }
  const rows =
    result && Array.isArray(result.data)
      ? result.data.filter((row) => row.id !== result.viewer.id)
      : [];
  const pagination = result?.meta?.pagination;
  const url = (n: number) => list + query.replace(/page=\d+/, "page=" + n);
  return (
    <>
      {deleted && <p role="status">Account permanently deleted.</p>}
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
            <h1>Manage users</h1>
            <a className="pill coral" href={list + "/new" + query}>
              <UserPlus size={18} /> Create user
            </a>
          </div>
          <AccountMetrics/> <div className="tile box directory">
            <Filters query={query} />
            {rows.length ? (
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
                  {rows.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{display(u)}</strong>
                        {u.full_name?.trim() && (
                          <span className="handle">@{u.username}</span>
                        )}
                      </td>
                      <td data-label="Email">{u.email}</td>
                      <td data-label="Role">{u.role}</td>
                      <td data-label="Status">
                        <Status user={u} />
                      </td>
                      <td data-label="Last login">{date(u.last_login)}</td>
                      <td>
                        <a
                          className="viewUser"
                          title={"View " + u.username}
                          aria-label={"View " + u.username}
                          href={list + "/" + u.id + query}
                        >
                          <Eye size={19} aria-hidden="true" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>
                {result.data.length
                  ? "No other accounts on this page."
                  : "No matching users. Try a different search or clear the filters."}
              </p>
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
              {directoryCount !== undefined && " (" + directoryCount + ")"}
            </a>
            <Editor
              refreshDirectory={refreshDirectory}
              onDeleted={() => {
                window.history.replaceState(null, "", back);
                setResult(undefined);
                setDeleted(true);
                window.scrollTo(0, 0);
              }}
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
  refreshDirectory,
  onDeleted,
  self,
  endpoint,
  onFailure,
}: {
  initial: User;
  refreshDirectory: () => Promise<void>;
  onDeleted: () => void;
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
  const [action, choose] = useState<"role" | "activity" | "delete">("role");
  const [role, setRole] = useState(user.role);
  const deleting = action === "delete";
  const changingRole = action === "role";
  const trigger = useRef<HTMLButtonElement | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const changed = keys.filter((k) => draft[k] !== user[k]);
  const valid =
    changed.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email);
  const activity = user.is_active ? "Deactivate account" : "Reactivate account";

  async function save(access = false) {
    if (busy) return;
    setBusy(true);
    notice("");
    warn("");
    mark({});
    const permanent = access && deleting;
    const remove = access && action === "activity" && user.is_active;
    const patch =
      access && changingRole
        ? { role }
        : access
          ? { is_active: true }
          : Object.fromEntries(changed.map((k) => [k, draft[k]]));
    try {
      const r = await fetch(permanent ? endpoint + "/delete" : endpoint, {
        method: permanent ? "POST" : remove ? "DELETE" : "PATCH",
        headers: {
          "X-CSRF-Token": await csrf(),
          "Content-Type": "application/json",
        },
        body: permanent || remove ? undefined : JSON.stringify(patch),
      });
      if (r.status === 400 || r.status === 409) {
        const problem = await r.json();
        mark(problem.fields || {});
        warn(problem.message || problem.code || "Check your account fields.");
        return;
      }
      if (!r.ok)
        return r.status === 401
          ? onFailure(401)
          : warn(r.status === 404 ? "User not found" : message(r.status));
      if (permanent && r.status === 204) return onDeleted();
      const saved: User = { ...user, ...(await r.json()).data };
      setRole(saved.role);
      setUser(saved);
      edit(saved);
      notice(
        permanent
          ? "Account deactivated because linked records exist. You can reactivate it below."
          : access && changingRole
            ? "Role updated."
            : access
              ? saved.is_active
                ? "Account reactivated."
                : "Account deactivated."
              : "Account fields saved.",
      );
      if (permanent || (access && action === "activity"))
        await refreshDirectory();
    } catch {
      warn(message(503));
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
        {self ? (
          <section className="tile box">
            <h2>My account</h2>
            <a className="security" href="/account">
              Edit account details
            </a>
          </section>
        ) : (
          <form
            className="tile box"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) void save();
            }}
          >
            <h2>Account fields</h2>
            <p>The student profile supplies the display name when available.</p>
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
        )}
        <section className="tile box">
          <h2>Account access</h2>
          <dl>
            <dt>Joined</dt>
            <dd>{date(user.date_joined)}</dd>
            <dt>Last login</dt>
            <dd>{date(user.last_login)}</dd>
          </dl>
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
                Changing roles keeps existing profiles. New students can create
                a profile from their dashboard.
              </p>
              <div className="roleActions">
                {(["role", "activity", "delete"] as const).map((kind) => (
                  <button
                    key={kind}
                    className={
                      "pill " +
                      (kind === "delete"
                        ? "danger"
                        : kind === "activity"
                          ? "secondary"
                          : "")
                    }
                    disabled={
                      busy ||
                      !!changed.length ||
                      (kind === "role" && role === user.role)
                    }
                    onClick={(e) => {
                      trigger.current = e.currentTarget;
                      choose(kind);
                      dialog.current?.showModal();
                    }}
                  >
                    {kind === "role"
                      ? "Change role"
                      : kind === "activity"
                        ? activity
                        : "Delete account"}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
      {!self && (
        <dialog ref={dialog} aria-labelledby="question" className="tile box">
          <h2 id="question">
            {deleting
              ? "Delete account"
              : changingRole
                ? "Change role from " + user.role + " to " + role
                : activity}{" "}
            for @{user.username}?
          </h2>
          <p>
            {deleting
              ? "This permanently deletes the account unless linked records exist. In that case the account will be deactivated and can be reactivated."
              : changingRole
                ? "The existing profile will stay linked to this account."
                : user.is_active
                  ? "Login will be blocked. The account and its records will be retained."
                  : "This account will be able to log in again."}
          </p>
          <button className="pill" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            className={deleting ? "pill danger" : "pill coral"}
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

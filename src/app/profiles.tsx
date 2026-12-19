"use client";
import { useState, useEffect, useRef, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap } from "lucide-react";
import {
  limits,
  profileLabels,
  type Profile,
  type SavedProfile,
  type Row,
} from "@/lib/users";
import { csrf, message } from "./session-action";

function failure(status: number) {
  if (status === 401)
    location.replace("/login?next=" + encodeURIComponent(location.pathname));
  return status === 404
    ? "This record is no longer available. Refresh and try again."
    : message(status);
}
function useRead<T>(url: string) {
  const [result, set] = useState<{ url: string; data?: T; error?: string }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    fetch(url, { cache: "no-store", signal: abort.signal })
      .then(async (r) => {
        const value = r.ok
          ? { data: await r.json() }
          : { error: failure(r.status) };
        if (!abort.signal.aborted) set({ url, ...value });
      })
      .catch(() => {
        if (!abort.signal.aborted) set({ url, error: message(503) });
      });
    return () => abort.abort();
  }, [url, attempt]);
  const current = result?.url === url ? result : undefined;
  return {
    data: current?.data,
    placeholder: current?.error ? (
      <p role="alert">
        {current.error}{" "}
        <button
          type="button"
          className="underline"
          onClick={() => retry(attempt + 1)}
        >
          Retry
        </button>
      </p>
    ) : (
      <p role="status">Loading...</p>
    ),
  };
}
type Page<T> = { data: T[]; meta: { pagination: { total_pages: number } } };
function Pager({
  page,
  total,
  go,
}: {
  page: number;
  total: number;
  go: (n: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 my-4">
      <button
        type="button"
        className="underline"
        disabled={page <= 1}
        onClick={() => go(page - 1)}
      >
        Previous
      </button>
      Page {page} of {Math.max(1, total)}
      <button
        type="button"
        className="underline"
        disabled={page >= total}
        onClick={() => go(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
function Owner({ error }: { error?: string }) {
  const [page, go] = useState(1);
  const { data, placeholder } = useRead<Page<Row>>(
    "/api/admin/users?role=STUDENT&page=" + page + "&page_size=20",
  );
  const [owner, select] = useState<Row>();
  const students = data?.data.filter((u) => u.role === "STUDENT") ?? [];
  return (
    <div className="col-span-full min-w-0">
      <label htmlFor="user_id">Student account</label>
      <select
        className="block w-full rounded-lg border p-3"
        id="user_id"
        name="user_id"
        required
        value={owner?.id ?? ""}
        aria-invalid={!!error}
        aria-describedby={error ? "user_id-error" : undefined}
        onChange={(e) =>
          select(students.find((u) => u.id === Number(e.target.value)))
        }
      >
        <option value="">Select a student</option>
        {[
          ...(owner && !students.some((u) => u.id === owner.id) ? [owner] : []),
          ...students,
        ].map((u) => (
          <option key={u.id} value={u.id}>
            {u.username} ({u.email})
          </option>
        ))}
      </select>
      {error && <small id="user_id-error">{error}</small>}
      {data ? (
        <>
          {!students.length && <p>No students on this page.</p>}
          <Pager page={page} total={data.meta.pagination.total_pages} go={go} />
        </>
      ) : (
        placeholder
      )}
    </div>
  );
}
const keys = Object.keys(profileLabels) as (keyof Profile)[];
function Editor({
  profile,
  id,
  admin = false,
  done,
  cancel,
}: {
  profile: Profile | null;
  id: number | null;
  admin?: boolean;
  done: () => void;
  cancel?: () => void;
}) {
  const [editing, edit] = useState(!id && admin);
  const [busy, pending] = useState(false);
  const [error, warn] = useState("");
  const [fields, mark] = useState<Record<string, string>>({});
  const dialog = useRef<HTMLDialogElement>(null);
  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) return;
    warn("");
    mark({});
    const method = !event ? "DELETE" : id ? "PATCH" : "POST";
    let body;
    if (event) {
      const form = new FormData(event.currentTarget);
      const values: Record<string, string | number> = {};
      for (const key of keys) {
        const value =
          key === "academic_year"
            ? Number(form.get(key))
            : String(form.get(key)).trim();
        if (value !== profile?.[key]) values[key] = value;
      }
      if (admin && !id) values.user_id = Number(form.get("user_id"));
      if (!Object.keys(values).length) return warn("No changes to save.");
      body = JSON.stringify(values);
    }
    pending(true);
    try {
      const r = await fetch("/api/profiles" + (id ? "/" + id : ""), {
        method,
        body,
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": await csrf(),
        },
      });
      if (r.ok) {
        done();
        return;
      }
      if (r.status === 400 || r.status === 409) {
        const { fields = {}, message: detail } = await r.json();
        mark(fields);
        warn(detail || "Check the profile details and try again.");
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>('#profile-form [aria-invalid="true"]')
            ?.focus(),
        );
      } else warn(failure(r.status));
    } catch {
      warn(message(503));
    }
    pending(false);
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {editing ? (
        <form id="profile-form" method="post" onSubmit={save}>
          <fieldset
            disabled={busy}
            className="grid min-w-0 gap-4 sm:grid-cols-2"
          >
            {admin && !id && <Owner error={fields.user_id} />}
            {keys.map((key) => (
              <div className="min-w-0" key={key}>
                <label htmlFor={key}>{profileLabels[key]}</label>
                <input
                  id={key}
                  autoFocus={key === "full_name" && (!admin || !!id)}
                  name={key}
                  required
                  type={
                    key === "academic_year"
                      ? "number"
                      : key === "phone_number"
                        ? "tel"
                        : "text"
                  }
                  min={key === "academic_year" ? 1 : undefined}
                  maxLength={key === "academic_year" ? undefined : limits[key]}
                  defaultValue={profile?.[key]}
                  aria-invalid={!!fields[key]}
                  aria-describedby={fields[key] ? key + "-error" : undefined}
                />
                {fields[key] && (
                  <small id={key + "-error"}>{fields[key]}</small>
                )}
              </div>
            ))}
            <div className="col-span-full flex flex-wrap gap-3">
              <button className="pill">Save profile</button>
              <button
                type="button"
                onClick={() => {
                  edit(false);
                  mark({});
                  warn("");
                  if (!id) cancel?.();
                }}
              >
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <>
          {profile ? (
            <dl className="profileGrid">
              {keys.map((key) => (
                <div key={key}>
                  <dt>{profileLabels[key]}</dt>
                  <dd>{profile[key]}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>No student profile is linked to this account.</p>
          )}
          <div className="mt-5 flex flex-wrap gap-4">
            <button
              className="pill"
              disabled={busy}
              onClick={() => {
                edit(true);
                warn("");
              }}
            >
              {id ? "Edit profile" : "Create profile"}
            </button>
            {admin && id && (
              <button
                disabled={busy}
                className="underline text-red-800"
                onClick={() => dialog.current?.showModal()}
              >
                Delete profile
              </button>
            )}
          </div>
          {admin && id && (
            <dialog
              ref={dialog}
              aria-labelledby="delete-title"
              className="tile m-auto max-w-sm backdrop:bg-black/40"
            >
              <h2 id="delete-title">
                Delete profile for {profile?.full_name}?
              </h2>
              <p>
                This permanently removes the student profile. The login account
                remains active.
              </p>
              <div className="mt-5 flex gap-4">
                <button onClick={() => dialog.current?.close()}>Cancel</button>
                <button
                  className="pill"
                  disabled={busy}
                  onClick={() => {
                    dialog.current?.close();
                    void save();
                  }}
                >
                  Confirm deletion
                </button>
              </div>
            </dialog>
          )}
        </>
      )}
    </>
  );
}
export function StudentProfile({
  profile,
  id,
}: {
  profile: Profile | null;
  id: number | null;
}) {
  const router = useRouter();
  const inconsistent = !!profile !== !!id;
  useEffect(() => {
    if (inconsistent) router.refresh();
  }, [inconsistent, router]);
  return (
    <section className="tile" id="profile">
      <h2>
        <GraduationCap />
        Student profile
      </h2>
      {inconsistent ? (
        <p role="alert">
          Profile details are out of sync.{" "}
          <button className="underline" onClick={() => router.refresh()}>
            Retry
          </button>
        </p>
      ) : (
        <Editor profile={profile} id={id} done={() => location.reload()} />
      )}
    </section>
  );
}
function Detail({ id, done }: { id: number; done: () => void }) {
  const { data, placeholder } = useRead<{ data: SavedProfile }>(
    "/api/profiles/" + id,
  );
  if (!data) return placeholder;
  return (
    <>
      <a className="underline" href={"/admin/users/" + data.data.user_id}>
        View account #{data.data.user_id}
      </a>
      <Editor admin profile={data.data} id={id} done={done} />
    </>
  );
}
function Directory({ open }: { open: (id: number) => void }) {
  const [page, go] = useState(1);
  const { data, placeholder } = useRead<Page<SavedProfile>>(
    "/api/profiles?page=" + page + "&page_size=20",
  );
  if (!data) return placeholder;
  return (
    <>
      {data.data.length ? (
        data.data.map((p) => (
          <div
            key={p.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b py-4"
          >
            <div>
              <strong>{p.full_name}</strong>
              <p>
                {p.registration_number} · {p.degree_programme}
              </p>
            </div>
            <button
              className="underline"
              aria-label={"View profile for " + p.full_name}
              onClick={() => open(p.id)}
            >
              View profile
            </button>
          </div>
        ))
      ) : (
        <p>No student profiles found.</p>
      )}
      <Pager page={page} go={go} total={data.meta.pagination.total_pages} />
    </>
  );
}
export function Profiles() {
  const [id, open] = useState<number | null | "new">(null);
  return (
    <div className="admin">
      <div className="dashTitle">
        <h1>Student profiles</h1>
        {id === null ? (
          <button className="pill coral" onClick={() => open("new")}>
            Create profile
          </button>
        ) : (
          <button className="underline" onClick={() => open(null)}>
            Back to profiles
          </button>
        )}
      </div>
      <section className="tile box">
        {id === null ? (
          <Directory open={open} />
        ) : id === "new" ? (
          <Editor
            profile={null}
            id={null}
            admin
            cancel={() => open(null)}
            done={() => location.reload()}
          />
        ) : (
          <Detail id={id} done={() => location.reload()} />
        )}
      </section>
    </div>
  );
}

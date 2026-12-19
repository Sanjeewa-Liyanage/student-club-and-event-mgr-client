"use client";
import { FormEvent, useState } from "react";
import { profileLabels, roles } from "@/lib/users";
import { csrf, message } from "../session-action";
import {
  ArrowLeft,
  Contact,
  GraduationCap,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import "./admin.css";
const fields = {
  username: "Username",
  email: "Email",
  first_name: "First name",
  last_name: "Last name",
  password: "Password",
  password_confirm: "Confirm password",
};
export default function Create({ query }: { query: string }) {
  const [role, setRole] = useState("STUDENT"),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(""),
    [errors, mark] = useState<Record<string, string>>({});
  const student = role === "STUDENT";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const {
      username,
      email,
      password,
      password_confirm,
      first_name,
      last_name,
      is_active,
      ...profile
    } = Object.fromEntries(new FormData(form));
    warn("");
    mark({});
    if (password !== password_confirm)
      return mark({ password_confirm: "Passwords must match." });
    const body = {
      username,
      email,
      password,
      password_confirm,
      first_name,
      last_name,
      is_active: !!is_active,
      role,
      ...(student
        ? {
            profile: {
              ...profile,
              academic_year: Number(profile.academic_year),
            },
          }
        : {}),
    };
    setBusy(true);
    try {
      const r = await fetch("/api/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": await csrf(),
        },
        body: JSON.stringify(body),
      });
      if (r.status === 401)
        return location.replace(
          "/login?next=" +
            encodeURIComponent(location.pathname + location.search),
        );
      if (r.status === 403) return location.reload();
      const p = await r.json();
      if (r.status === 201) {
        form.reset();
        return location.replace("/admin/users/" + p.data.id + query);
      }
      mark(p.fields || {});
      warn(
        r.status === 400
          ? p.message || p.code || "Check the account details."
          : message(r.status),
      );
    } catch {
      warn(
        "Could not confirm creation. Check the directory before trying again.",
      );
    }
    setBusy(false);
  }
  function inputs(labels: Record<string, string>) {
    return (
      <div className="grid sm:grid-cols-2 gap-4">
        {Object.entries(labels).map(([k, label]) => (
          <div key={k}>
            <label htmlFor={k}>{label}</label>
            <input
              id={k}
              name={k}
              required={!["first_name", "last_name"].includes(k)}
              type={
                k.startsWith("password")
                  ? "password"
                  : k === "email"
                    ? "email"
                    : k === "academic_year"
                      ? "number"
                      : k === "phone_number"
                        ? "tel"
                        : "text"
              }
              autoComplete={k.startsWith("password") ? "new-password" : "off"}
              min={1}
              aria-invalid={!!errors[k]}
              aria-describedby={errors[k] ? k + "Error" : undefined}
            />
            {errors[k] && <small id={k + "Error"}>{errors[k]}</small>}
          </div>
        ))}
      </div>
    );
  }
  return (
    <>
      <a href={"/admin/users" + query}>
        <ArrowLeft size={16} />
        Back to users
      </a>
      <h1>Create user</h1>
      <form className="createGrid" onSubmit={submit}>
        <section className="tile permissions">
          <h2>
            <ShieldCheck />
            Account access
          </h2>
          <label>
            Role{" "}
            <select
              aria-label="Role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                mark({});
                warn("");
              }}
            >
              {roles.options.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input
              style={{ width: "auto" }}
              type="checkbox"
              name="is_active"
              defaultChecked
            />{" "}
            Active
          </label>
          <p>
            {student
              ? "Students need a complete student profile."
              : role === "ADMIN"
                ? "Admins can create users and manage account access."
                : "Coordinators have a personal dashboard and account settings."}
          </p>
        </section>
        <section className="tile">
          <h2>
            <Contact />
            Account details
          </h2>
          <p>First and last names are optional.</p>
          {inputs(fields)}
        </section>
        {student && (
          <section className="tile">
            <h2>
              <GraduationCap />
              Student profile
            </h2>
            {inputs(profileLabels)}
          </section>
        )}
        <div className="actions">
          {error && <p role="alert">{error}</p>}
          <button className="pill coral" disabled={busy}>
            <UserPlus size={18} />
            {busy ? "Creating…" : "Create user"}
          </button>
          <a href={"/admin/users" + query}>Cancel</a>
        </div>
      </form>
    </>
  );
}

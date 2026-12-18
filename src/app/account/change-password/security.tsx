"use client";
import { useState, FormEvent } from "react";
import { Brand } from "../../brand";
import { post, message } from "../../session-action";
import { Eye, EyeOff } from "lucide-react";
const labels = {
  old_password: "Current password",
  new_password: "New password",
  new_password_confirm: "Confirm new password",
};
export default function Security() {
  const [busy, setBusy] = useState(false),
    [shown, show] = useState<Record<string, boolean>>({}),
    [errors, mark] = useState<Record<string, string>>({}),
    [error, warn] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      body = Object.fromEntries(new FormData(form));
    warn("");
    mark({});
    if (body.new_password !== body.new_password_confirm)
      return mark({ new_password_confirm: "Passwords must match." });
    setBusy(true);
    try {
      const r = await post("change-password", body);
      if (r.status === 200) {
        form.reset();
        return location.replace("/login?changed=1");
      }
      if (r.status === 401)
        return location.replace("/login?next=/account/change-password");
      if (r.status === 403) return location.reload();
      const p = await r.json();
      mark(p.fields || {});
      warn(
        r.status === 400
          ? p.message || p.code || "Check your password details."
          : message(r.status),
      );
    } catch {
      warn(message(503));
    }
    setBusy(false);
  }
  return (
    <main className="panel">
      <Brand />
      <h2>Change password</h2>
      <form onSubmit={submit} className="grid gap-4">
        {Object.entries(labels).map(([k, label]) => (
          <div key={k} className="relative">
            <label htmlFor={k}>{label}</label>
            <input
              className="pr-12"
              required
              name={k}
              id={k}
              autoComplete={
                k === "old_password" ? "current-password" : "new-password"
              }
              type={shown[k] ? "text" : "password"}
              aria-invalid={!!errors[k]}
              aria-describedby={errors[k] ? k + "-error" : undefined}
            />
            <button
              type="button"
              className="eye"
              aria-label={(shown[k] ? "Hide " : "Show ") + label}
              onClick={() => show({ ...shown, [k]: !shown[k] })}
            >
              {shown[k] ? <EyeOff /> : <Eye />}
            </button>
            {errors[k] && (
              <small role="alert" id={k + "-error"}>
                {errors[k]}
              </small>
            )}
          </div>
        ))}
        {error && <p role="alert">{error}</p>}
        <button className="pill" disabled={busy}>
          {busy ? "Saving…" : "Change password"}
        </button>
        <a className="underline" href="/dashboard">
          Return to dashboard
        </a>
      </form>
    </main>
  );
}

"use client";
import { useState, useRef, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { csrf, message } from "../session-action";

export default function AccountEditor({
  username,
  email,
  canEditEmail,
}: {
  username: string;
  email: string;
  canEditEmail: boolean;
}) {
  const router = useRouter();
  const [editing, edit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [notice, announce] = useState("");
  const [error, warn] = useState("");
  const [fields, mark] = useState<Record<string, string>>({});
  const [address, setAddress] = useState(email);
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    edit(false);
    mark({});
    warn("");
    requestAnimationFrame(() => trigger.current?.focus());
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || refreshing) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("username")).trim();
    const changes: Record<string, string> = {};
    if (name !== username) changes.username = name;
    if (canEditEmail && address.trim() !== email) {
      changes.email = address.trim();
      changes.current_password = String(data.get("current_password"));
    }
    mark({});
    warn("");
    if (!Object.keys(changes).length) return warn("No changes to save.");
    setBusy(true);
    try {
      const response = await fetch("/api/session/me", {
        method: "PATCH",
        headers: {
          "X-CSRF-Token": await csrf(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(changes),
      });
      if (response.status === 401)
        return location.replace("/login?next=/account");
      if (response.ok) {
        close();
        announce("Account details saved.");
        startTransition(() => router.refresh());
        return;
      }
      if (response.status === 400 || response.status === 409) {
        const result = await response.json();
        mark(result.fields ?? {});
        warn("Check your account details.");
        requestAnimationFrame(() =>
          form
            .querySelector<HTMLInputElement>('input[aria-invalid="true"]')
            ?.focus(),
        );
      } else warn(message(response.status));
    } catch {
      warn(message(503));
    } finally {
      setBusy(false);
    }
  }
  if (!editing)
    return (
      <>
        <button
          type="button"
          ref={trigger}
          className="pill mt-5"
          disabled={refreshing}
          onClick={() => {
            setAddress(email);
            announce("");
            edit(true);
          }}
        >
          <Pencil size={16} /> Edit account details
        </button>
        {notice && <p role="status">{notice}</p>}
      </>
    );
  return (
    <form
      className="grid gap-4 mt-5 border-t pt-5"
      method="post"
      onSubmit={save}
    >
      <h3>Edit account details</h3>
      {Object.entries({
        username: "Username",
        email: "Email",
        ...(canEditEmail && address.trim() !== email
          ? { current_password: "Current password" }
          : {}),
      }).map(([key, label]) => (
        <div key={key}>
          <label htmlFor={"own-" + key}>{label}</label>
          <input
            id={"own-" + key}
            autoFocus={key === "username"}
            name={key}
            required
            readOnly={busy || (key === "email" && !canEditEmail)}
            autoComplete={key === "current_password" ? "current-password" : key}
            type={
              key === "username"
                ? "text"
                : key === "email"
                  ? "email"
                  : "password"
            }
            maxLength={key === "username" ? 150 : key === "email" ? 254 : 128}
            defaultValue={
              key === "username"
                ? username
                : key === "email"
                  ? email
                  : undefined
            }
            onChange={
              key === "email" ? (e) => setAddress(e.target.value) : undefined
            }
            aria-invalid={!!fields[key]}
            aria-describedby={fields[key] ? "own-error-" + key : undefined}
          />
          {fields[key] && <small id={"own-error-" + key}>{fields[key]}</small>}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-4">
        <button className="pill" disabled={busy}>
          {busy ? "Saving..." : "Save changes"}
        </button>
        <button type="button" disabled={busy} onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

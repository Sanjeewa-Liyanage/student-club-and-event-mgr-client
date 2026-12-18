"use client";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
export async function csrf() {
  const { token } = await (
    await fetch("/api/session/csrf", { cache: "no-store" })
  ).json();
  return token as string;
}
export async function post(action: string, body: object = {}) {
  const token = await csrf();
  return fetch("/api/session/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
    body: JSON.stringify(body),
  });
}
export function message(status: number) {
  return status === 403
    ? "Access denied."
    : status === 429
      ? "Too many requests. Please wait before trying again."
      : "Service unavailable. Please try again.";
}
export function SessionAction({
  action,
  status = 0,
}: {
  action: string;
  status?: number;
}) {
  const [error, setError] = useState(status);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  async function run() {
    if (action === "retry") return location.reload();
    setBusy(true);
    try {
      const r = await post(action);
      if (r.ok || r.status === 401)
        return location.replace(
          action === "logout"
            ? "/"
            : r.ok
              ? location.href
              : "/login?next=" +
                encodeURIComponent(location.pathname + location.search),
        );
      setError(r.status);
    } catch {
      setError(503);
    }
    setBusy(false);
  }
  useEffect(() => {
    if (action === "refresh" && !started.current) {
      started.current = true;
      void run();
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (error === 403 && action === "refresh")
    return (
      <>
        <p role="alert">Access denied.</p>
        <a href="/dashboard">Return to dashboard</a>
        <SessionAction action="logout" />
      </>
    );
  return (
    <div>
      {error > 0 && <p role="alert">{message(error)}</p>}
      {action === "refresh" && !error ? (
        <p role="status">Checking your session…</p>
      ) : (
        <Button className="pill" disabled={busy} onClick={run}>
          {busy ? "Please wait…" : action === "logout" ? "Sign out" : "Retry"}
        </Button>
      )}
    </div>
  );
}

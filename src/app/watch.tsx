"use client";
import { useEffect } from "react";
export default function Watch({ id, role }: { id: number; role: string }) {
  useEffect(() => {
    let active = true,
      checking = false;
    function hide() {
      document.body.hidden = true;
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    async function verify() {
      if (document.hidden || checking) return;
      checking = true;
      try {
        const r = await fetch("/api/session/me", { cache: "no-store" });
        const account = await r.json();
        if (active && (!r.ok || account.id !== id || account.role !== role)) {
          hide();
          location.reload();
        }
      } catch {
        if (active) location.reload();
      } finally {
        checking = false;
      }
    }
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    window.addEventListener("focus", verify);
    document.addEventListener("visibilitychange", verify);
    return () => {
      active = false;
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("focus", verify);
      document.removeEventListener("visibilitychange", verify);
    };
  }, [id, role]);
  return null;
}

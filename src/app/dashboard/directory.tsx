"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Users, UserCheck, UserMinus, ArrowUpRight } from "lucide-react";
import type { Row } from "@/lib/users";
import { message } from "../session-action";
const metrics = [
  { label: "Total users", icon: Users, filter: "" },
  { label: "Active accounts", icon: UserCheck, filter: "&is_active=true" },
  { label: "Inactive accounts", icon: UserMinus, filter: "&is_active=false" },
];
type Summary = { rows: Row[]; counts: number[] };
export default function Directory() {
  const [summary, show] = useState<Summary>();
  const [error, fail] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const results = await Promise.all(
          metrics.map(async ({ filter }) => {
            const r = await fetch(
              "/api/admin/users?page=1&page_size=" + (filter ? 1 : 5) + filter,
              { cache: "no-store", signal: controller.signal },
            );
            if (!r.ok) throw r.status;
            return r.json();
          }),
        );
        if (!controller.signal.aborted)
          show({
            rows: results[0].data,
            counts: results.map((r) => r.meta.pagination.count),
          });
      } catch (e) {
        if (controller.signal.aborted) return;
        if (e === 401) return location.replace("/login?next=/dashboard");
        fail(typeof e === "number" ? e : 503);
      }
    }
    void load();
    return () => controller.abort();
  }, []);
  if (error)
    return (
      <section className="tile">
        <p role="alert">{message(error)}</p>
        <button className="pill" onClick={() => location.reload()}>
          Retry
        </button>
      </section>
    );
  if (!summary)
    return (
      <section className="tile" role="status">
        Loading account overview…
      </section>
    );
  return (
    <>
      <div className="metrics">
        {metrics.map(({ label, icon: Icon, filter }, i) => (
          <Link
            key={label}
            prefetch={false}
            className="tile"
            href={"/admin/users?page=1&page_size=20" + filter}
          >
            <Icon />
            <div>
              {label}
              <strong>{summary.counts[i].toLocaleString()}</strong>
            </div>
            <ArrowUpRight size={17} />
          </Link>
        ))}
      </div>
      <section className="tile preview">
        <div className="dashTitle">
          <h2>User directory</h2>
          <Link prefetch={false} href="/admin/users">
            View all →
          </Link>
        </div>
        {summary.rows.length ? (
          summary.rows.map((row) => (
            <Link prefetch={false} key={row.id} href={"/admin/users/" + row.id}>
              <strong>
                {row.full_name?.trim() || row.username}
                <span>{row.email}</span>
              </strong>
              <span>{row.role}</span>
              <b className={row.is_active ? "enabled" : "disabled"}>
                {row.is_active ? "Active" : "Inactive"}
              </b>
              <ArrowUpRight size={18} />
            </Link>
          ))
        ) : (
          <p>No users found.</p>
        )}
      </section>
    </>
  );
}

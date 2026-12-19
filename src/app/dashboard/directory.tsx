"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Users, UserCheck, UserMinus, ArrowUpRight } from "lucide-react";

import { message } from "../session-action";
const metrics = [
  { label: "Total users", icon: Users, filter: "" },
  { label: "Active accounts", icon: UserCheck, filter: "&is_active=true" },
  { label: "Inactive accounts", icon: UserMinus, filter: "&is_active=false" },
];
type Summary = { counts: number[] };
export default function AccountMetrics() {
  const [summary, show] = useState<Summary>();
  const [error, fail] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const results = await Promise.all(
          metrics.map(async ({ filter }) => {
            const r = await fetch(
              "/api/admin/users?page=1&page_size=" + 1 + filter,
              { cache: "no-store", signal: controller.signal },
            );
            if (!r.ok) throw r.status;
            return r.json();
          }),
        );
        if (!controller.signal.aborted)
          show({
            
            counts: results.map((r) => r.meta.pagination.count),
          });
      } catch (e) {
        if (controller.signal.aborted) return;
        if (e === 401) return location.replace("/login?next=/admin/users");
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
    <div className="metrics mt-5">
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
  );
}
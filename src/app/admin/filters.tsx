"use client";
import { roles } from "@/lib/users";
import { useRouter } from "next/navigation";
import { useRef, useEffect, useState } from "react";
export default function Filters({ query }: { query: string }) {
  const router = useRouter();
  const params = new URLSearchParams(query);
  const [search, setSearch] = useState(params.get("search") || "");
  const filtered = !!(search || params.get("role") || params.get("is_active"));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  function update(key: string, value: string) {
    if (timer.current) clearTimeout(timer.current);
    if (search.trim()) params.set("search", search.trim());
    if (value) params.set(key, value);
    else params.delete(key);
    params.set("page", "1");
    const go = () =>
      router.replace("/admin/users?" + params, { scroll: false });
    if (key === "search") timer.current = setTimeout(go, 350);
    else go();
  }
  return (
    <div className="filters">
      <label className="grow">
        Search users
        <input
          type="search"
          value={search}
          placeholder="Username, email or full name"
          onChange={(e) => {
            setSearch(e.target.value);
            update("search", e.target.value.trim());
          }}
        />
      </label>
      <label>
        Role{" "}
        <select
          aria-label="Role"
          value={params.get("role") || ""}
          onChange={(e) => update("role", e.target.value)}
        >
          <option value="">All roles</option>
          {roles.options.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label>
        Status{" "}
        <select
          aria-label="Status"
          value={params.get("is_active") || ""}
          onChange={(e) => update("is_active", e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </label>
      <button
        className="underline"
        disabled={!filtered}
        onClick={() => {
          if (timer.current) clearTimeout(timer.current);
          setSearch("");
          router.replace(
            "/admin/users?page=1&page_size=" + params.get("page_size"),
          );
        }}
      >
        Clear filters
      </button>
    </div>
  );
}

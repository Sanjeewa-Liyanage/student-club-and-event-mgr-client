import Link from "next/link";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  Contact,
  GraduationCap,
  BookOpen,
} from "lucide-react";
import { can, type Viewer } from "@/lib/access";
import { Brand } from "../brand";
import { SessionAction } from "../session-action";
import "./dashboard.css";
export default function DashboardShell({
  user: u,
  active,
  children,
  query = "?page=1&page_size=20",
}: {
  user: Viewer;
  active: "overview" | "users" | "create" | "profiles";
  children: React.ReactNode;
  query?: string;
}) {
  const home = active === "overview" ? "" : "/dashboard";
  const admin = can(u, "users");
  const name = u.full_name?.trim() || u.username;
  const title = admin
    ? "Admin"
    : u.role === "COORDINATOR"
      ? "Coordinator"
      : "Student";
  return (
    <div className="dash" id="overview">
      <aside>
        <Brand />
        <nav aria-label="Dashboard navigation">
          <a
            href={home || "#overview"}
            aria-current={active === "overview" ? "page" : undefined}
          >
            <LayoutDashboard />
            Overview
          </a>
          {admin ? (
            <>
              <Link
                prefetch={false}
                href={"/admin/users" + query}
                aria-current={active === "users" ? "page" : undefined}
              >
                <Users />
                Manage users
              </Link>
              <Link
                prefetch={false}
                href={"/admin/users/new" + query}
                aria-current={active === "create" ? "page" : undefined}
              >
                <UserPlus />
                Create user
              </Link>
              <Link
                prefetch={false}
                href="/admin/profiles"
                aria-current={active === "profiles" ? "page" : undefined}
              >
                <GraduationCap />
                Student profiles
              </Link>
            </>
          ) : (
            <a href="#campus">
              <BookOpen />
              Campus life
            </a>
          )}
          {u.profile && (
            <a href={home + "#profile"}>
              <GraduationCap />
              Student profile
            </a>
          )}
          <a href={home + "#account"}>
            <Contact />
            My account
          </a>
        </nav>
        <SessionAction action="logout" />
      </aside>
      <div className="desk">
        <header>
          <strong>{title} dashboard</strong>
          <a href={home + "#account"} className="identity">
            <span>{name}</span>
            <b>{name.slice(0, 1).toUpperCase()}</b>
          </a>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}

import Link from "next/link";
import {
  UserPlus,
  GraduationCap,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";
import { guard } from "../guard";
import { can, type Viewer } from "@/lib/access";
import { profileLabels } from "@/lib/users";
import Directory from "./directory";
import Events from "./events";
import DashboardShell from "./shell";

function Profile({ profile }: { profile: Viewer["profile"] }) {
  return (
    <section className="tile" id="profile">
      <h2>
        <GraduationCap />
        Student profile
      </h2>
      {profile ? (
        <dl className="profileGrid">
          {Object.entries(profileLabels).map(([key, label]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{profile[key as keyof typeof profile]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>No student profile is linked to this account.</p>
      )}
    </section>
  );
}
export default async function Dashboard() {
  const access = await guard("account", "/dashboard");
  const u = access.user;
  if (!u) return access.screen;
  const admin = can(u, "users");
  const name = u.full_name?.trim() || u.username;
  return (
    <DashboardShell active="overview" user={u}>
      {access.watch}
      {admin ? (
        <>
          <div className="dashTitle">
            <div>
              <h1>Welcome, {name}</h1>
              <p>Manage campus accounts and access.</p>
            </div>
            <Link
              className="pill coral"
              prefetch={false}
              href="/admin/users/new"
            >
              <UserPlus size={18} />
              New account
            </Link>
          </div>
          <Directory />

          {u.profile ? (
            <Profile profile={u.profile} />
          ) : (
            <section className="tile">
              <h2>
                <ShieldCheck />
                Access settings
              </h2>
              <p>
                Review roles, update account details or manage sign-in access.
              </p>
              <Link prefetch={false} className="security" href="/admin/users">
                Open directory <ArrowUpRight size={18} />
              </Link>
            </section>
          )}
        </>
      ) : (
        <Events />
      )}
    </DashboardShell>
  );
}

import Image from "next/image";
import Link from "next/link";
import {
  UserPlus,
  KeyRound,
  Contact,
  GraduationCap,
  ArrowUpRight,
  ShieldCheck,
  CalendarDays,
} from "lucide-react";
import { guard } from "../guard";
import { can, type Viewer } from "@/lib/access";
import { profileLabels } from "@/lib/users";
import { StudentProfile } from "../profiles";
import Directory from "./directory";
import DashboardShell from "./shell";

function Account({ user }: { user: Viewer }) {
  return (
    <section className="tile" id="account">
      <h2>
        <Contact />
        My account
      </h2>
      <dl>
        {Object.entries({
          Username: "@" + user.username,
          Email: user.email,
          Role: user.role,
          Joined: new Date(user.date_joined).toLocaleDateString("en-GB", {
            dateStyle: "long",
            timeZone: "Asia/Colombo",
          }),
        }).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {user.has_password ? (
        <a className="security" href="/account/change-password">
          <KeyRound size={18} />
          Change password
          <ArrowUpRight size={17} />
        </a>
      ) : (
        <p>
          Signed in with Google. Manage your password in your Google Account.
        </p>
      )}
    </section>
  );
}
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
          <div className="dashGrid">
            <Account user={u} />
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
          </div>
        </>
      ) : (
        <>
          <section className="welcome">
            <div>
              <h1>Welcome, {name}</h1>
              <p>
                {u.profile
                  ? u.profile.degree_programme +
                    " · Year " +
                    u.profile.academic_year
                  : "Your campus account"}
              </p>
              <a className="pill" href={u.profile ? "#profile" : "#account"}>
                {u.profile ? "View profile" : "View account"}
                <ArrowUpRight size={18} />
              </a>
            </div>
            <Image
              src="/campus.png"
              width={1400}
              height={1122}
              alt=""
              sizes="(max-width:650px) 70vw, 340px"
            />
          </section>
          <div className="dashGrid personal">
            <div className="stack">
              {u.role === "STUDENT" ? (
                <StudentProfile
                  key={u.profile_id}
                  profile={u.profile}
                  id={u.profile_id}
                />
              ) : (
                u.profile && <Profile profile={u.profile} />
              )}
              <section className="tile" id="campus">
                <h2>
                  <CalendarDays />
                  Campus life
                </h2>
                <p>Club and event listings aren’t available yet.</p>
              </section>
            </div>
            <Account user={u} />
          </div>
        </>
      )}
    </DashboardShell>
  );
}

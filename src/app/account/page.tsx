import {StudentProfile} from "../profiles";
import type { Viewer } from "@/lib/access";
import {profileLabels} from "@/lib/users";
import {GraduationCap} from "lucide-react";
import { Contact, KeyRound, ArrowUpRight } from "lucide-react";
import { guard } from "../guard";
import DashboardShell from "../dashboard/shell";
import AccountEditor from "../dashboard/account-editor";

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
export default async function MyAccount() {
  const access = await guard("account", "/account");
  const user = access.user;
  if (!user) return access.screen;
  return (
    <DashboardShell active="account" user={user}>
      {access.watch}
      <h1>My account</h1>
      <div className="dashGrid personal" id="account">
        <div className="stack"><section className="tile">
          <h2>
            <Contact />
            Account details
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
          <AccountEditor
            username={user.username}
            email={user.email}
            canEditEmail={user.has_password}
          />
        </section>
{user.role==="STUDENT"?<StudentProfile key={user.profile_id} profile={user.profile} id={user.profile_id}/>:user.profile&&<Profile profile={user.profile}/> }</div><section className="tile">
          <h2>
            <KeyRound />
            Sign-in and security
          </h2>

          {user.has_password ? (
            <a className="security" href="/account/change-password">
              Change password
              <ArrowUpRight size={17} />
            </a>
          ) : (
            <p>
              Signed in with Google. Manage your password in your Google
              Account.
            </p>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}

import DashboardShell from "../../dashboard/shell";
import { guard } from "../../guard";
import { Profiles } from "../../profiles";
import "../admin.css";
export default async function Page() {
  const access = await guard("users", "/admin/profiles");
  if (!access.user) return access.screen;
  return (
    <DashboardShell user={access.user} active="profiles">
      {access.watch}
      <Profiles />
    </DashboardShell>
  );
}

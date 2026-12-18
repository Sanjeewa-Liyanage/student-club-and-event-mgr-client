import { redirect } from "next/navigation";
import { guard } from "../guard";
export default async function Admin() {
  const access = await guard("users", "/admin/users");
  if (!access.user) return access.screen;
  redirect("/admin/users");
}

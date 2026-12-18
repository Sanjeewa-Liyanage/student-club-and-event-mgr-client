import { guard } from "../../guard";
import Security from "./security";
export default async function Page() {
  const access = await guard("password", "/account/change-password");
  return access.user ? (
    <>
      {access.watch}
      <Security />
    </>
  ) : (
    access.screen
  );
}

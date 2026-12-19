import Form from "../form";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{
    registered?: string;
    changed?: string;
    next?: string;
  }>;
}) {
  const next = (await searchParams).next;
  const destination =
    typeof next === "string" &&
    /^\/(?:account(?:\/change-password)?|admin\/profiles|admin\/users(?:\/(?:new|[1-9]\d*))?(?:\?[a-zA-Z0-9%+&=_.~-]+)?)$/.test(
      next,
    )
      ? next
      : "/dashboard";
  return (
    <Form
      changed={(await searchParams).changed === "1"}
      destination={destination}
      success={(await searchParams).registered === "1"}
    />
  );
}

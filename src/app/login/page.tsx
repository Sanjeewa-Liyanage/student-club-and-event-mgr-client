import Form from "../form";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string }>;
}) {
  return <Form success={(await searchParams).registered === "1"} />;
}

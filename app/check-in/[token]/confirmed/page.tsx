import { notFound, redirect } from "next/navigation";

export default async function CheckInConfirmedPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  redirect(`/check-in/${token}`);
}

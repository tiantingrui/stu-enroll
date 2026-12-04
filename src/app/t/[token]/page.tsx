import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ token: string }>;
};

/** Path form of the share link: /t/<ACCESS_TOKEN> → /?t=<ACCESS_TOKEN> */
export default async function TokenPathPage({ params }: Props) {
  const { token } = await params;
  const value = decodeURIComponent(token || "").trim();
  if (!value) redirect("/");
  redirect(`/?t=${encodeURIComponent(value)}`);
}

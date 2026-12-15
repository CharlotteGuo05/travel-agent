import { Account } from "../../features/auth/account";
export const metadata = { title: "Me · Travel Agent" };
export default async function Me({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return <Account resume={(await searchParams).next === "create"} />;
}

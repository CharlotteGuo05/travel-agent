import { redirect } from "next/navigation";
import { TripList } from "../../features/trip/trip-list";
export default async function Trips({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; create?: string }>;
}) {
  const { range, create } = await searchParams;
  if (create === "1") redirect("/trips/new");
  return <TripList range={range} />;
}

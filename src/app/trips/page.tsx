import { TripList } from "../../features/trip/trip-list";
export default async function Trips({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; create?: string }>;
}) {
  const { range, create } = await searchParams;
  return <TripList range={range} create={create === "1"} />;
}

import { TripDetail } from "../../../features/trip/trip-detail";
export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ date?: string; range?: string; from?: string }>;
}) {
  const { tripId } = await params;
  const { date, range, from } = await searchParams;
  return (
    <TripDetail
      key={tripId}
      id={tripId}
      date={date}
      range={range}
      from={from}
    />
  );
}

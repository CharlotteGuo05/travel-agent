import { JoinTrip } from "../../../features/trip/join-trip";
export const metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <JoinTrip key={token} token={token} />;
}

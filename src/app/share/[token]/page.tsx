import { SharedTrip } from "../../../features/trip/shared-trip";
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
  return <SharedTrip key={token} token={token} />;
}

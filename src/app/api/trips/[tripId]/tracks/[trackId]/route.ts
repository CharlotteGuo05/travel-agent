import type { NextRequest } from "next/server";
import { tripRequest } from "@/lib/server/trips";
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; trackId: string }> },
) {
  const { tripId, trackId } = await params;
  return tripRequest(request, tripId, false, "tracks", trackId);
}
export { PATCH as DELETE, PATCH as GET };

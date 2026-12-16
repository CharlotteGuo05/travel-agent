import type { NextRequest } from "next/server";
import { tripRequest } from "@/lib/server/trips";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; fileId: string }> },
) {
  const { tripId, fileId } = await params;
  return tripRequest(request, tripId, false, "files", fileId);
}
export { GET as PUT };

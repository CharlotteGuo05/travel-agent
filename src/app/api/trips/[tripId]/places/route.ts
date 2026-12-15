import type { NextRequest } from "next/server";
import { tripRequest } from "@/lib/server/trips";
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  return tripRequest(request, (await params).tripId, false, "places");
}

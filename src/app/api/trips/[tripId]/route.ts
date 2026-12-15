import { NextRequest } from "next/server";
import { tripRequest } from "@/lib/server/trips";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  return tripRequest(request, (await params).tripId, false);
}

export { GET as PATCH, GET as DELETE };

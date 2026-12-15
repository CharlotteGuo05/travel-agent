import { NextRequest } from "next/server";
import { tripRequest } from "@/lib/server/trips";
export function GET(request: NextRequest) {
  return tripRequest(request);
}
export function POST(request: NextRequest) {
  return tripRequest(request);
}

import { NextRequest, NextResponse } from "next/server";
import { searchCities } from "@/lib/server/places";
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const data = searchCities(
    params.get("country") ?? "",
    (params.get("q") ?? "").slice(0, 100),
  );
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}

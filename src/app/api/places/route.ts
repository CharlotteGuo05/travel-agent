import { NextRequest, NextResponse } from "next/server";
import { countries, searchCities } from "@/lib/server/places";
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("country");
  const data = code
    ? searchCities(code, (params.get("q") ?? "").slice(0, 100))
    : countries();
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}

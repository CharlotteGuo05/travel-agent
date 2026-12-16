import { invitation } from "@/lib/server/sharing";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  return invitation((await params).token);
}

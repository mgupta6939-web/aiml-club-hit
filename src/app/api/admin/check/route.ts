import { checkRole } from "@/lib/guard";

export async function GET(request: Request) {
  const status = await checkRole(request.headers, ["SUPER_ADMIN"]);
  return Response.json({ allowed: status === 200 }, { status });
}
import { auth } from "./auth";
import { prisma } from "./prisma";
import type { Role } from "@/generated/prisma/enums";

export async function checkRole(headers: Headers, allowed: Role[]) {
  const session = await auth.api.getSession({ headers });
  if (!session) return 401; // not logged in
  const match = await prisma.userRole.findFirst({
    where: { userId: session.user.id, role: { in: allowed } },
  });
  return match ? 200 : 403; // 403 = not allowed
}
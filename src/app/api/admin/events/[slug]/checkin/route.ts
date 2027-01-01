import { auth } from "@/lib/auth";
import { checkRole } from "@/lib/guard";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Context) {
  const status = await checkRole(request.headers, ["SUPER_ADMIN", "EXECUTIVE"]);
  const session = await auth.api.getSession({ headers: request.headers });
  if (status !== 200 || !session)
    return Response.json({ error: "Not allowed" }, { status });

  const { slug } = await params;
  const { ticket } = await request.json().catch(() => ({}));
  if (typeof ticket !== "string")
    return Response.json({ error: "Ticket missing" }, { status: 400 });

  const found = await prisma.registration.findFirst({
    where: { ticket, status: "CONFIRMED", event: { slug } },
  });
  if (!found) return Response.json({ error: "Invalid ticket" }, { status: 404 });

  const result = await prisma.attendance.createMany({
    data: [{ registrationId: found.id, checkedInById: session.user.id }],
    skipDuplicates: true,
  });
  if (result.count === 0)
    return Response.json({ error: "Already checked in" }, { status: 409 });
  return Response.json({ message: "Checked in" });
}
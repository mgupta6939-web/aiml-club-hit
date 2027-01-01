import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Please log in" }, { status: 401 });
  const { slug } = await params;
  const userId = session.user.id;

  const [code, body] = await prisma.$transaction(async (tx) => {
    // Lock the event so two people can't take the last seat
    await tx.$queryRaw`SELECT id FROM "Event" WHERE slug = ${slug} FOR UPDATE`;
    const event = await tx.event.findUnique({ where: { slug } });
    if (!event?.published) return [404, { error: "Event not found" }] as const;
    if (new Date() > event.deadline)
      return [400, { error: "Registration closed" }] as const;

    const key = { eventId_userId: { eventId: event.id, userId } };
    const old = await tx.registration.findUnique({ where: key });
    if (old && old.status !== "CANCELLED")
      return [409, { error: "Already registered" }] as const;

    const filled = await tx.registration.count({
      where: { eventId: event.id, status: "CONFIRMED" },
    });
    const status = filled < event.capacity ? "CONFIRMED" : "WAITLISTED";
    const saved = await tx.registration.upsert({
      where: key,
      create: { eventId: event.id, userId, status },
      update: { status, createdAt: new Date() },
    });
    return [201, saved] as const;
  });

  return Response.json(body, { status: code });
}
export async function DELETE(request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Please log in" }, { status: 401 });
  const { slug } = await params;

  const [code, body] = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Event" WHERE slug = ${slug} FOR UPDATE`;
    const event = await tx.event.findUnique({ where: { slug } });
    if (!event) return [404, { error: "Event not found" }] as const;
    if (new Date() > event.deadline)
      return [400, { error: "Cancellation closed" }] as const;

    const mine = await tx.registration.findUnique({
      where: { eventId_userId: { eventId: event.id, userId: session.user.id } },
    });
    if (!mine || mine.status === "CANCELLED")
      return [404, { error: "Not registered" }] as const;

    await tx.registration.update({
      where: { id: mine.id },
      data: { status: "CANCELLED" },
    });

    if (mine.status === "CONFIRMED") {
      const next = await tx.registration.findFirst({
        where: { eventId: event.id, status: "WAITLISTED" },
        orderBy: { createdAt: "asc" },
      });
      if (next)
        await tx.registration.update({
          where: { id: next.id },
          data: { status: "CONFIRMED" },
        });
    }
    return [200, { status: "CANCELLED" }] as const;
  });

  return Response.json(body, { status: code });
}
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Please log in" }, { status: 401 });
  const { slug } = await params;

  const mine = await prisma.registration.findFirst({
    where: { userId: session.user.id, status: "CONFIRMED", event: { slug } },
  });
  if (!mine) return Response.json({ error: "No confirmed seat" }, { status: 404 });
  return Response.json({ ticket: mine.ticket });
}
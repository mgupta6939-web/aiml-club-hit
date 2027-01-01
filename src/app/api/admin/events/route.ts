import { z } from "zod";
import { checkRole } from "@/lib/guard";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(3),
  startsAt: z.coerce.date(),
  deadline: z.coerce.date(),
  venue: z.string().min(2),
  capacity: z.number().int().positive(),
  published: z.boolean().default(false),
});

export async function POST(request: Request) {
  const status = await checkRole(request.headers, ["SUPER_ADMIN", "EXECUTIVE"]);
  if (status !== 200) return Response.json({ error: "Not allowed" }, { status });

  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Invalid event details" }, { status: 400 });

  const taken = await prisma.event.findUnique({ where: { slug: input.data.slug } });
  if (taken) return Response.json({ error: "Slug already used" }, { status: 409 });

  const event = await prisma.event.create({ data: input.data });
  return Response.json(event, { status: 201 });
}
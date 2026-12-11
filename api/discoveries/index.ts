import type { VercelRequest, VercelResponse } from "@vercel/node";
import { DiscoveryStatus, Prisma } from "@prisma/client";
import { prisma } from "../_lib/db";

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<VercelResponse> {
  res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const rawLimit = single(req.query.limit);
  const limit = rawLimit === undefined ? 12 : Number(rawLimit);
  const category = single(req.query.category)?.trim();
  const search = single(req.query.q)?.trim();
  const cursor = single(req.query.cursor)?.trim();

  if (!Number.isInteger(limit) || limit < 1 || limit > 24) {
    return res.status(400).json({ ok: false, error: "limit must be an integer between 1 and 24" });
  }
  if (category && category.length > 60) {
    return res.status(400).json({ ok: false, error: "category is too long" });
  }
  if (search && search.length > 100) {
    return res.status(400).json({ ok: false, error: "q must be 100 characters or fewer" });
  }
  if (cursor && cursor.length > 180) {
    return res.status(400).json({ ok: false, error: "cursor is invalid" });
  }

  const where: Prisma.DiscoveryWhereInput = {
    status: DiscoveryStatus.PUBLISHED,
    ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  try {
    const rows = await prisma.discovery.findMany({
      where,
      take: limit + 1,
      ...(cursor ? { cursor: { slug: cursor }, skip: 1 } : {}),
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        category: true,
        contentUrl: true,
        imageUrl: true,
        publishedAt: true,
      },
    });
    const hasMore = rows.length > limit;
    const discoveries = hasMore ? rows.slice(0, limit) : rows;
    return res.status(200).json({
      ok: true,
      data: discoveries,
      pagination: {
        limit,
        nextCursor: hasMore ? discoveries[discoveries.length - 1].slug : null,
      },
    });
  } catch {
    return res.status(503).json({ ok: false, error: "Discoveries are temporarily unavailable" });
  }
}
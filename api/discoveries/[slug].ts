import type { VercelRequest, VercelResponse } from "@vercel/node";
import { DiscoveryStatus } from "@prisma/client";
import { prisma } from "../_lib/db";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<VercelResponse> {
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const slug = typeof req.query.slug === "string" ? req.query.slug.trim() : "";
  if (!slug || slug.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return res.status(400).json({ ok: false, error: "A valid discovery slug is required" });
  }

  try {
    const discovery = await prisma.discovery.findFirst({
      where: { slug, status: DiscoveryStatus.PUBLISHED },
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

    if (!discovery) {
      return res.status(404).json({ ok: false, error: "Discovery not found" });
    }
    return res.status(200).json({ ok: true, data: discovery });
  } catch {
    return res.status(503).json({ ok: false, error: "Discovery is temporarily unavailable" });
  }
}
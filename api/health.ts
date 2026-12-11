import type { VercelRequest, VercelResponse } from "@vercel/node";
import { prisma } from "./_lib/db";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<VercelResponse> {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  if (!process.env.DATABASE_URL) {
    return res.status(503).json({
      ok: false,
      status: "not_configured",
      database: "not_configured",
      message: "Database connection is not configured.",
    });
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({
      ok: true,
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(503).json({
      ok: false,
      status: "degraded",
      database: "unavailable",
      message: "Database health check failed.",
    });
  }
}
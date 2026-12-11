import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { prisma } from "../_lib/db";
import { rateLimit, sha256 } from "../_lib/security";

const schema = z.object({ token: z.string().min(20).max(200) });

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  try {
    if (!(await rateLimit(`verify-email:${req.headers["x-forwarded-for"] ?? "unknown"}`, 10, "15 m"))) return res.status(429).json({ error: "Too many attempts. Try again later." });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_LIMIT_NOT_CONFIGURED") return res.status(503).json({ error: "Authentication is temporarily unavailable until rate limiting is configured." });
    return res.status(503).json({ error: "Request is temporarily unavailable." });
  }
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid or expired verification link." });
  try {
    const tokenHash = sha256(parsed.data.token);
    const record = await prisma.authToken.findUnique({ where: { tokenHash } });
    if (!record || record.purpose !== "EMAIL_VERIFICATION" || record.consumedAt || record.expiresAt <= new Date()) return res.status(400).json({ error: "Invalid or expired verification link." });
    await prisma.$transaction(async (tx) => {
      const consumed = await tx.authToken.updateMany({
        where: { id: record.id, purpose: "EMAIL_VERIFICATION", consumedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) throw new Error("TOKEN_ALREADY_USED");
      await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
      await tx.authToken.deleteMany({ where: { userId: record.userId, purpose: "EMAIL_VERIFICATION", id: { not: record.id } } });
    });
    return res.status(200).json({ ok: true, message: "Email verified. You can now sign in." });
  } catch {
    return res.status(503).json({ error: "Email verification is temporarily unavailable." });
  }
}

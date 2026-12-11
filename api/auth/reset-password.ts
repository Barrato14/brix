import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { prisma } from "../_lib/db";
import { hashPassword, rateLimit, sha256 } from "../_lib/security";

const schema = z.object({ token: z.string().min(20).max(200), password: z.string().min(10).max(128) });

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  try {
    if (!(await rateLimit(`reset-password:${req.headers["x-forwarded-for"] ?? "unknown"}`, 10, "15 m"))) return res.status(429).json({ error: "Too many attempts. Try again later." });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_LIMIT_NOT_CONFIGURED") return res.status(503).json({ error: "Authentication is temporarily unavailable until rate limiting is configured." });
    return res.status(503).json({ error: "Request is temporarily unavailable." });
  }
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid or expired reset link, or password does not meet requirements." });
  try {
    const record = await prisma.authToken.findUnique({ where: { tokenHash: sha256(parsed.data.token) } });
    if (!record || record.purpose !== "PASSWORD_RESET" || record.consumedAt || record.expiresAt <= new Date()) return res.status(400).json({ error: "Invalid or expired reset link." });
    const passwordHash = await hashPassword(parsed.data.password);
    await prisma.$transaction(async (tx) => {
      const consumed = await tx.authToken.updateMany({
        where: { id: record.id, purpose: "PASSWORD_RESET", consumedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) throw new Error("TOKEN_ALREADY_USED");
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.session.deleteMany({ where: { userId: record.userId } });
      await tx.authToken.deleteMany({ where: { userId: record.userId, purpose: "PASSWORD_RESET", id: { not: record.id } } });
    });
    return res.status(200).json({ ok: true, message: "Password updated. Sign in with your new password." });
  } catch {
    return res.status(503).json({ error: "Password reset is temporarily unavailable." });
  }
}

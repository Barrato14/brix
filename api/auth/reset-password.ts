import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { prisma } from "../_lib/db";
import { hashPassword, sha256 } from "../_lib/security";

const schema = z.object({ token: z.string().min(20).max(200), password: z.string().min(10).max(128) });

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid or expired reset link, or password does not meet requirements." });
  try {
    const record = await prisma.authToken.findUnique({ where: { tokenHash: sha256(parsed.data.token) } });
    if (!record || record.purpose !== "PASSWORD_RESET" || record.consumedAt || record.expiresAt <= new Date()) return res.status(400).json({ error: "Invalid or expired reset link." });
    const passwordHash = await hashPassword(parsed.data.password);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.authToken.update({ where: { id: record.id }, data: { consumedAt: new Date() } }),
      prisma.session.deleteMany({ where: { userId: record.userId } }),
      prisma.authToken.deleteMany({ where: { userId: record.userId, purpose: "PASSWORD_RESET", id: { not: record.id } } }),
    ]);
    return res.status(200).json({ ok: true, message: "Password updated. Sign in with your new password." });
  } catch {
    return res.status(503).json({ error: "Password reset is temporarily unavailable." });
  }
}

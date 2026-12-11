import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { prisma } from "../_lib/db";
import { assertSameOrigin, createSession, rateLimit, verifyPassword } from "../_lib/security";

const bodySchema = z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(128) });

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  if (!assertSameOrigin(req)) return res.status(403).json({ error: "Invalid request origin" });
  try {
    const ip = req.headers["x-forwarded-for"] ?? "unknown";
    if (!(await rateLimit(`login:${ip}`, 10, "15 m"))) return res.status(429).json({ error: "Too many attempts. Try again later." });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid email or password." });
    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    const valid = user?.passwordHash ? await verifyPassword(parsed.data.password, user.passwordHash) : false;
    if (!user || !valid || user.status !== "ACTIVE") return res.status(401).json({ error: "Invalid email or password." });
    if (!user.emailVerifiedAt) return res.status(403).json({ error: "Verify your email before signing in." });
    await createSession(user.id, res);
    return res.status(200).json({ ok: true, user: { id: user.id, email: user.email, displayName: user.displayName, username: user.username, avatarUrl: user.avatarUrl, role: user.role } });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_LIMIT_NOT_CONFIGURED") return res.status(503).json({ error: "Authentication is temporarily unavailable until rate limiting is configured." });
    return res.status(503).json({ error: "Sign in is temporarily unavailable." });
  }
}

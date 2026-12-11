import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { prisma } from "../_lib/db";
import { assertSameOrigin, createOpaqueToken, rateLimit, sha256 } from "../_lib/security";

const schema = z.object({ email: z.string().trim().email().max(320) });

async function sendReset(email: string, token: string) {
  const key = process.env.BREVO_API_KEY;
  const sender = process.env.BREVO_SENDER_EMAIL;
  const appUrl = process.env.APP_URL;
  if (!key || !sender || !appUrl) throw new Error("EMAIL_NOT_CONFIGURED");
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { email: sender, name: "NEXORA" }, to: [{ email }], subject: "Reset your NEXORA password", textContent: `Reset your password: ${appUrl.replace(/\/$/, "")}/reset-password?token=${token}\nThis link expires in 30 minutes. If you did not request this, ignore this email.` }),
  });
  if (!response.ok) throw new Error("EMAIL_DELIVERY_FAILED");
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  if (!assertSameOrigin(req)) return res.status(403).json({ error: "Invalid request origin" });
  try {
    if (!(await rateLimit(`forgot:${req.headers["x-forwarded-for"] ?? "unknown"}`, 5, "60 m"))) return res.status(429).json({ error: "Too many attempts. Try again later." });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(200).json({ ok: true, message: "If an eligible account exists, password reset instructions will be sent." });
    const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
    if (user && user.status === "ACTIVE" && user.passwordHash && user.emailVerifiedAt) {
      const token = createOpaqueToken();
      await prisma.authToken.deleteMany({ where: { userId: user.id, purpose: "PASSWORD_RESET" } });
      await prisma.authToken.create({ data: { userId: user.id, purpose: "PASSWORD_RESET", tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60 * 1000) } });
      await sendReset(user.email, token);
    }
    return res.status(200).json({ ok: true, message: "If an eligible account exists, password reset instructions will be sent." });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_LIMIT_NOT_CONFIGURED") return res.status(503).json({ error: "Password recovery is temporarily unavailable until rate limiting is configured." });
    return res.status(503).json({ error: "Password recovery is temporarily unavailable." });
  }
}

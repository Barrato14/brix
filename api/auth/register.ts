import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { prisma } from "../_lib/db";
import { assertSameOrigin, createOpaqueToken, hashPassword, rateLimit, sha256 } from "../_lib/security";

const bodySchema = z.object({
  email: z.string().trim().email().max(320),
  displayName: z.string().trim().min(2).max(80),
  password: z.string().min(10).max(128),
});

async function sendVerification(email: string, token: string): Promise<void> {
  const key = process.env.BREVO_API_KEY;
  const sender = process.env.BREVO_SENDER_EMAIL;
  const appUrl = process.env.APP_URL;
  if (!key || !sender || !appUrl) throw new Error("EMAIL_NOT_CONFIGURED");
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: sender, name: "NEXORA" },
      to: [{ email }],
      subject: "Verify your NEXORA email",
      textContent: `Verify your email by opening: ${appUrl.replace(/\/$/, "")}/verify-email?token=${token}\nThis link expires in 30 minutes.`,
    }),
  });
  if (!response.ok) throw new Error("EMAIL_DELIVERY_FAILED");
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  if (!assertSameOrigin(req)) return res.status(403).json({ error: "Invalid request origin" });
  try {
    if (!(await rateLimit(`register:${req.headers["x-forwarded-for"] ?? "unknown"}`, 5, "60 m"))) return res.status(429).json({ error: "Too many attempts. Try again later." });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid email, display name, and password of at least 10 characters." });
    const email = parsed.data.email.toLowerCase();
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) return res.status(409).json({ error: "An account with that email may already exist." });
    const token = createOpaqueToken();
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({ data: { email, displayName: parsed.data.displayName, passwordHash } });
    await prisma.authToken.create({ data: { userId: user.id, purpose: "EMAIL_VERIFICATION", tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60 * 1000) } });
    try { await sendVerification(email, token); }
    catch {
      return res.status(503).json({ error: "Account created, but verification email could not be sent. Configure Brevo and request a new verification email." });
    }
    return res.status(201).json({ ok: true, message: "Check your email to verify your account before signing in." });
  } catch (error) {
    if (error instanceof Error && error.message === "RATE_LIMIT_NOT_CONFIGURED") return res.status(503).json({ error: "Authentication is temporarily unavailable until rate limiting is configured." });
    return res.status(503).json({ error: "Registration is temporarily unavailable." });
  }
}

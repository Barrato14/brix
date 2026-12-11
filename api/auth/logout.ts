import type { VercelRequest, VercelResponse } from "@vercel/node";
import { prisma } from "../_lib/db";
import { assertSameOrigin, clearSessionCookie, readCookie, sha256 } from "../_lib/security";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  if (!assertSameOrigin(req)) return res.status(403).json({ error: "Invalid request origin" });
  try {
    const token = readCookie(req, "nexora_session");
    if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
    clearSessionCookie(res);
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(503).json({ error: "Sign out is temporarily unavailable." });
  }
}

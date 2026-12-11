import type { VercelRequest, VercelResponse } from "@vercel/node";
import { currentUser, publicUser } from "../_lib/security";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed" }); }
  try {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ authenticated: false });
    return res.status(200).json({ authenticated: true, user: publicUser(user) });
  } catch {
    return res.status(503).json({ error: "Unable to check the current session." });
  }
}

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "../../_lib/db";
import { createSession, readCookie } from "../../_lib/security";

function matches(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function clearOAuthCookies(res: VercelResponse) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", [
    `nexora_oauth_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
    `nexora_oauth_verifier=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
  ]);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  const appUrl = process.env.APP_URL;
  const fail = (reason: string) => {
    clearOAuthCookies(res);
    return res.redirect(302, `${(appUrl ?? "").replace(/\/$/, "")}/?auth_error=${encodeURIComponent(reason)}`);
  };
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed" }); }
  const code = typeof req.query.code === "string" ? req.query.code : null;
  const state = typeof req.query.state === "string" ? req.query.state : null;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const verifier = readCookie(req, "nexora_oauth_verifier");
  if (!appUrl || !clientId || !clientSecret || !code || !matches(state, readCookie(req, "nexora_oauth_state")) || !verifier) return fail("google_sign_in_failed");
  try {
    const redirectUri = `${appUrl.replace(/\/$/, "")}/api/auth/google/callback`;
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
    });
    if (!tokenResponse.ok) return fail("google_sign_in_failed");
    const tokens = await tokenResponse.json() as { id_token?: string };
    if (!tokens.id_token) return fail("google_sign_in_failed");
    const profileResponse = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokens.id_token)}`);
    if (!profileResponse.ok) return fail("google_sign_in_failed");
    const profile = await profileResponse.json() as { aud?: string; sub?: string; email?: string; email_verified?: string; name?: string; picture?: string };
    if (profile.aud !== clientId || !profile.sub || !profile.email || profile.email_verified !== "true") return fail("google_account_not_verified");
    const email = profile.email.toLowerCase();
    const user = await prisma.$transaction(async (tx) => {
      const existingAccount = await tx.authAccount.findUnique({ where: { provider_providerAccountId: { provider: "google", providerAccountId: profile.sub! } }, include: { user: true } });
      if (existingAccount) return existingAccount.user;
      const existingUser = await tx.user.findUnique({ where: { email } });
      if (existingUser) {
        if (existingUser.status !== "ACTIVE") throw new Error("ACCOUNT_UNAVAILABLE");
        const updated = await tx.user.update({ where: { id: existingUser.id }, data: { emailVerifiedAt: existingUser.emailVerifiedAt ?? new Date(), avatarUrl: existingUser.avatarUrl ?? profile.picture ?? null } });
        await tx.authAccount.create({ data: { userId: updated.id, provider: "google", providerAccountId: profile.sub! } });
        return updated;
      }
      return tx.user.create({
        data: {
          email,
          displayName: (profile.name ?? email.split("@")[0]).slice(0, 80),
          emailVerifiedAt: new Date(),
          avatarUrl: profile.picture ?? null,
          accounts: { create: { provider: "google", providerAccountId: profile.sub! } },
        },
      });
    });
    if (user.status !== "ACTIVE") return fail("account_unavailable");
    await createSession(user.id, res);
    clearOAuthCookies(res);
    return res.redirect(302, `${appUrl.replace(/\/$/, "")}/?auth=google_success`);
  } catch (error) {
    if (error instanceof Error && error.message === "ACCOUNT_UNAVAILABLE") return fail("account_unavailable");
    return fail("google_sign_in_failed");
  }
}

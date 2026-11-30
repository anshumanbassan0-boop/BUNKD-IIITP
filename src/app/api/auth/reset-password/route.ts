import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { checkRateLimit, hashPassword } from "@/lib/auth";

const requestSchema = z.object({
  email: z.string().email(),
});

const confirmSchema = z.object({
  token: z.string().min(8),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`pwreset:${ip}`, 10, 60_000).allowed) {
    return NextResponse.json({ error: "Too many reset requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const db = getDb();

  if ("token" in body && "newPassword" in body) {
    const parsed = confirmSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
    }
    const user = db
      .prepare("SELECT id, password_reset_expires_at FROM users WHERE password_reset_token = ?")
      .get(parsed.data.token) as { id: string; password_reset_expires_at: string } | undefined;

    if (!user || new Date(user.password_reset_expires_at).getTime() < Date.now()) {
      return NextResponse.json({ error: "Reset token invalid or expired." }, { status: 400 });
    }

    db.prepare(
      "UPDATE users SET password_hash = ?, password_reset_token = NULL, password_reset_expires_at = NULL WHERE id = ?"
    ).run(hashPassword(parsed.data.newPassword), user.id);

    return NextResponse.json({ ok: true, message: "Password updated. You can now sign in." });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a valid email address." }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: string } | undefined;
  if (!user) {
    return NextResponse.json({ ok: true, message: "If that email exists, a reset token was generated." });
  }

  const token = crypto.randomBytes(12).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.prepare("UPDATE users SET password_reset_token = ?, password_reset_expires_at = ? WHERE id = ?").run(
    token,
    expiresAt,
    user.id
  );

  return NextResponse.json({
    ok: true,
    message: "Password reset token issued (shown here in local/sandbox mode).",
    resetToken: token,
  });
}

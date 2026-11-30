import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getAuthContext } from "@/lib/server-helpers";

export async function POST(req: NextRequest) {
  const ctx = await getAuthContext(req);
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  const db = getDb();

  if (body.token) {
    const res = db
      .prepare("UPDATE users SET email_verified = 1, email_verify_token = NULL WHERE email_verify_token = ?")
      .run(body.token);
    if (res.changes === 0) {
      return NextResponse.json({ error: "Invalid or expired verification token." }, { status: 400 });
    }
    return NextResponse.json({ ok: true, verified: true });
  }

  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Dev/in-app verified confirmation for current user
  db.prepare("UPDATE users SET email_verified = 1, email_verify_token = NULL WHERE id = ?").run(ctx.user.id);
  return NextResponse.json({ ok: true, verified: true });
}

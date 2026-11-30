import { NextRequest, NextResponse } from "next/server";
import { getDb, uuid } from "@/lib/db";
import { getAuthContext } from "@/lib/server-helpers";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const notifications = db
    .prepare(
      "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40"
    )
    .all(ctx.user.id);

  const unreadCount = db
    .prepare("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0")
    .get(ctx.user.id) as { c: number };

  return NextResponse.json({
    notifications,
    unreadCount: Number(unreadCount.c),
    prefs: ctx.profile ? JSON.parse(ctx.profile.notification_prefs_json || "{}") : {},
  });
}

export async function PATCH(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { id?: string; markAll?: boolean };
  const db = getDb();

  if (body.markAll) {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(ctx.user.id);
  } else if (body.id) {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?").run(
      body.id,
      ctx.user.id
    );
  }

  return NextResponse.json({ ok: true });
}

export async function POST(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { subjectCode?: string; minutesBefore?: number };
  const sub = body.subjectCode || "CPCP";
  const mins = body.minutesBefore ?? 10;

  const messages = [
    `Bro, ${sub} starts in ${mins} minutes. Move.`,
    `Your ${sub} lecture is about to start in ${mins} mins.`,
    `Get up. ${sub} starts in ${mins} minutes.`,
    `Today's academic suffering continues with ${sub} at the top of the hour.`,
  ];
  const msg = messages[Math.floor(Math.random() * messages.length)];

  const db = getDb();
  db.prepare(
    "INSERT INTO notifications (id, user_id, title, body, category) VALUES (?, ?, ?, ?, 'REMINDER')"
  ).run(uuid(), ctx.user.id, `Class Reminder: ${sub}`, msg);

  return NextResponse.json({ ok: true, title: `Class Reminder: ${sub}`, body: msg });
}

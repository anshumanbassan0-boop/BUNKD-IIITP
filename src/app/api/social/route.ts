import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, uuid } from "@/lib/db";
import {
  computeStudentAttendance,
  getAuthContext,
  getWrappedSummary,
} from "@/lib/server-helpers";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.hasActiveAccess) return NextResponse.json({ error: "Payment required" }, { status: 402 });

  const db = getDb();
  const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const profile = ctx.profile!;

  // Achievements
  const allAchievements = db.prepare("SELECT * FROM achievements").all() as Array<{
    id: string;
    title: string;
    description: string;
    badge_icon: string;
    rarity: string;
  }>;
  const unlockedRows = db
    .prepare("SELECT achievement_id, unlocked_at FROM student_achievements WHERE user_id = ?")
    .all(ctx.user.id) as Array<{ achievement_id: string; unlocked_at: string }>;
  const unlockedMap = new Map(unlockedRows.map((r) => [r.achievement_id, r.unlocked_at]));

  const achievements = allAchievements.map((a) => ({
    ...a,
    unlocked: unlockedMap.has(a.id),
    unlockedAt: unlockedMap.get(a.id) || null,
  }));

  // Friends (accepted + pending)
  const friendRows = db
    .prepare(
      `SELECT f.id as friendship_id, f.requester_id, f.addressee_id, f.status,
              sp.user_id, sp.full_name, sp.username, sp.avatar_url, sp.section_id, sp.academic_year_label, sp.branch_code, sp.public_profile, sp.streak_days, sp.current_semester_number
       FROM friendships f
       JOIN student_profiles sp ON sp.user_id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
       WHERE f.requester_id = ? OR f.addressee_id = ?`
    )
    .all(ctx.user.id, ctx.user.id, ctx.user.id) as Array<{
    friendship_id: string;
    requester_id: string;
    addressee_id: string;
    status: string;
    user_id: string;
    full_name: string;
    username: string | null;
    avatar_url: string | null;
    section_id: string | null;
    academic_year_label: string;
    branch_code: string;
    public_profile: number;
    streak_days: number;
    current_semester_number: number;
  }>;

  const friends = friendRows.map((fr) => {
    let attendancePreview: { percentage: number; attended: number; totalConducted: number } | null = null;
    if (fr.status === "ACCEPTED" && fr.public_profile === 1) {
      const s = computeStudentAttendance({
        userId: fr.user_id,
        semesterNumber: fr.current_semester_number,
        sectionId: fr.section_id || "sem1-sec-a",
        thresholdPercent: ctx.thresholdPercent,
      });
      attendancePreview = {
        percentage: s.overall.percentage,
        attended: s.overall.attended,
        totalConducted: s.overall.totalConducted,
      };
    }
    return {
      friendshipId: fr.friendship_id,
      userId: fr.user_id,
      fullName: fr.full_name,
      username: fr.username,
      avatar: fr.avatar_url || "⚡",
      sectionId: fr.section_id,
      year: fr.academic_year_label,
      branch: fr.branch_code,
      streakDays: fr.streak_days,
      status: fr.status,
      direction: fr.requester_id === ctx.user.id ? "OUTGOING" : "INCOMING",
      attendancePreview,
    };
  });

  // Search classmates (never return MIS or email!)
  const searchResults = db
    .prepare(
      `SELECT sp.user_id, sp.full_name, sp.username, sp.avatar_url, sp.section_id, sp.academic_year_label, sp.branch_code, sp.public_profile
       FROM student_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE u.role = 'student' AND u.is_suspended = 0 AND sp.user_id != ?
         AND (LOWER(sp.full_name) LIKE ? OR LOWER(COALESCE(sp.username, '')) LIKE ? OR LOWER(COALESCE(sp.section_id, '')) LIKE ?)
       LIMIT 20`
    )
    .all(ctx.user.id, `%${q}%`, `%${q}%`, `%${q}%`) as Array<Record<string, unknown>>;

  // Wrapped summary
  const wrapped = getWrappedSummary({
    userId: ctx.user.id,
    semesterNumber: profile.current_semester_number,
    sectionId: profile.section_id || "sem1-sec-a",
    thresholdPercent: ctx.thresholdPercent,
  });

  return NextResponse.json({
    achievements,
    friends,
    classmates: searchResults.map((r) => ({
      userId: r.user_id,
      fullName: r.full_name,
      username: r.username,
      avatar: r.avatar_url || "⚡",
      sectionId: r.section_id,
      year: r.academic_year_label,
      branch: r.branch_code,
      publicProfile: Boolean(r.public_profile),
    })),
    wrapped,
  });
}

const friendActionSchema = z.object({
  action: z.enum(["ADD", "ACCEPT", "DECLINE"]),
  targetUserId: z.string().optional(),
  friendshipId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.hasActiveAccess) return NextResponse.json({ error: "Payment required" }, { status: 402 });

  const body = await req.json().catch(() => ({}));
  const parsed = friendActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid friend action" }, { status: 400 });
  }

  const db = getDb();
  const d = parsed.data;

  if (d.action === "ADD" && d.targetUserId) {
    if (d.targetUserId === ctx.user.id) {
      return NextResponse.json({ error: "Cannot add yourself" }, { status: 400 });
    }
    const existing = db
      .prepare(
        `SELECT id FROM friendships
         WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`
      )
      .get(ctx.user.id, d.targetUserId, d.targetUserId, ctx.user.id);
    if (existing) {
      return NextResponse.json({ error: "Friendship or request already exists" }, { status: 409 });
    }
    db.prepare(
      "INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES (?, ?, ?, 'PENDING')"
    ).run(uuid(), ctx.user.id, d.targetUserId);
    db.prepare(
      "INSERT INTO notifications (id, user_id, title, body, category) VALUES (?, ?, 'New Friend Request', ?, 'SYSTEM')"
    ).run(uuid(), d.targetUserId, `${ctx.profile?.full_name || "A classmate"} wants to compare attendance on BUNK'D.`);
    return NextResponse.json({ ok: true });
  }

  if ((d.action === "ACCEPT" || d.action === "DECLINE") && d.friendshipId) {
    const status = d.action === "ACCEPT" ? "ACCEPTED" : "DECLINED";
    db.prepare(
      "UPDATE friendships SET status = ? WHERE id = ? AND addressee_id = ?"
    ).run(status, d.friendshipId, ctx.user.id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
}

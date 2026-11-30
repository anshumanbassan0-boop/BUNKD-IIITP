import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { IIITP_TIMETABLE_SECTIONS, TIMETABLE_META } from "@/data/iiitp-timetable";
import { hashPassword } from "@/lib/auth";
import { computeSemesterAccessWindow } from "@/lib/semester-dates";

let dbInstance: DatabaseSync | null = null;
let initializedPath: string | null = null;

function getDbPath(): string {
  if (process.env.BUNKD_SQLITE_PATH) {
    return path.isAbsolute(process.env.BUNKD_SQLITE_PATH)
      ? process.env.BUNKD_SQLITE_PATH
      : path.join(process.cwd(), process.env.BUNKD_SQLITE_PATH);
  }
  if (process.env.VERCEL) {
    return "/tmp/bunkd.db";
  }
  return path.join(process.cwd(), "data/bunkd.db");
}

export function getDb(): DatabaseSync {
  const dbPath = getDbPath();
  if (!dbInstance || initializedPath !== dbPath) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    dbInstance = new DatabaseSync(dbPath);
    dbInstance.exec("PRAGMA journal_mode = WAL;");
    dbInstance.exec("PRAGMA foreign_keys = ON;");
    initializeSchemaAndSeed(dbInstance);
    initializedPath = dbPath;
  }
  return dbInstance;
}

export function uuid(): string {
  return crypto.randomUUID();
}

function tableHasColumn(db: DatabaseSync, table: string, col: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === col);
}

function initializeSchemaAndSeed(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verify_token TEXT,
      password_reset_token TEXT,
      password_reset_expires_at TEXT,
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
      is_suspended INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_years (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_semesters (
      id TEXT PRIMARY KEY,
      academic_year TEXT NOT NULL,
      program TEXT NOT NULL CHECK (program IN ('B.Tech', 'M.Tech')),
      semester_number INTEGER NOT NULL,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      price_paise INTEGER NOT NULL DEFAULT 2600,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (academic_year, program, semester_number)
    );

    CREATE TABLE IF NOT EXISTS classrooms (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      room_type TEXT NOT NULL DEFAULT 'LECTURE'
    );

    CREATE TABLE IF NOT EXISTS faculty (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      department TEXT
    );

    CREATE TABLE IF NOT EXISTS sections (
      id TEXT PRIMARY KEY,
      semester_number INTEGER NOT NULL,
      program TEXT NOT NULL,
      academic_year_label TEXT NOT NULL,
      branch_code TEXT NOT NULL,
      section_code TEXT NOT NULL,
      display_name TEXT NOT NULL,
      default_room TEXT,
      mis_range_display TEXT,
      mis_ranges_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS lab_groups (
      id TEXT PRIMARY KEY,
      section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      label TEXT NOT NULL,
      mis_range_display TEXT,
      mis_ranges_json TEXT NOT NULL DEFAULT '[]',
      UNIQUE (section_id, code)
    );

    CREATE TABLE IF NOT EXISTS student_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      username TEXT UNIQUE,
      mis_number TEXT NOT NULL UNIQUE,
      program TEXT NOT NULL DEFAULT 'B.Tech',
      academic_year_label TEXT NOT NULL,
      current_semester_number INTEGER NOT NULL,
      branch_code TEXT NOT NULL,
      section_id TEXT REFERENCES sections(id),
      lab_group_code TEXT,
      avatar_url TEXT,
      banner_style TEXT DEFAULT 'cyber-violet',
      bio TEXT DEFAULT '',
      leaderboard_opt_in INTEGER NOT NULL DEFAULT 1,
      public_profile INTEGER NOT NULL DEFAULT 1,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      streak_days INTEGER NOT NULL DEFAULT 0,
      last_streak_date TEXT,
      notification_prefs_json TEXT NOT NULL DEFAULT '{"before30":true,"before10":true,"atStart":false,"nextDayDigest":true}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      session_type TEXT NOT NULL CHECK (session_type IN ('THEORY', 'LAB', 'TUTORIAL')),
      faculty_name TEXT,
      color_hex TEXT NOT NULL DEFAULT '#9D4EDD',
      UNIQUE (section_id, code, session_type)
    );

    CREATE TABLE IF NOT EXISTS timetable_versions (
      id TEXT PRIMARY KEY,
      version_tag TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      effective_date TEXT NOT NULL,
      source_pdf TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      published_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS timetable_entries (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL REFERENCES timetable_versions(id) ON DELETE CASCADE,
      section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
      day_of_week TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      subject_code TEXT NOT NULL,
      subject_name TEXT NOT NULL,
      session_type TEXT NOT NULL CHECK (session_type IN ('THEORY', 'LAB', 'TUTORIAL', 'BREAK')),
      room TEXT NOT NULL,
      faculty_name TEXT,
      lab_group_code TEXT
    );

    CREATE TABLE IF NOT EXISTS personal_timetable_overrides (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      semester_number INTEGER NOT NULL,
      mode TEXT NOT NULL DEFAULT 'OFFICIAL' CHECK (mode IN ('OFFICIAL', 'PERSONAL')),
      entries_json TEXT NOT NULL DEFAULT '[]',
      source_filename TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, semester_number)
    );

    CREATE TABLE IF NOT EXISTS attendance_thresholds (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL UNIQUE,
      min_percentage REAL NOT NULL DEFAULT 75,
      combine_theory_and_lab INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      semester_number INTEGER NOT NULL,
      section_id TEXT NOT NULL,
      subject_code TEXT NOT NULL,
      session_type TEXT NOT NULL CHECK (session_type IN ('THEORY', 'LAB', 'TUTORIAL')),
      session_date TEXT NOT NULL,
      session_slot TEXT,
      session_key TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('ATTENDED', 'MISSED', 'CANCELLED')),
      source TEXT NOT NULL DEFAULT 'MANUAL',
      note TEXT,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, semester_number, subject_code, session_type, session_key)
    );

    CREATE TABLE IF NOT EXISTS attendance_corrections (
      id TEXT PRIMARY KEY,
      record_id TEXT,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_code TEXT NOT NULL,
      action TEXT NOT NULL,
      previous_status TEXT,
      new_status TEXT,
      reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'REMINDER',
      is_read INTEGER NOT NULL DEFAULT 0,
      scheduled_for TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      badge_icon TEXT NOT NULL,
      rarity TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_achievements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, achievement_id)
    );

    CREATE TABLE IF NOT EXISTS friendships (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (requester_id, addressee_id)
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      permissions TEXT NOT NULL DEFAULT '["ALL"]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_calendar (
      id TEXT PRIMARY KEY,
      semester_number INTEGER NOT NULL,
      event_date TEXT NOT NULL,
      title TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK (event_type IN ('HOLIDAY', 'CANCELLED_CLASS', 'EXAM', 'EVENT')),
      section_id TEXT,
      subject_code TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migrate legacy Phase 1 payments / subscriptions tables cleanly if present without Phase 3 columns
  const paymentsExists = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='payments'")
    .get();
  if (paymentsExists && !tableHasColumn(db, "payments", "utr_reference")) {
    db.exec(`
      DROP TABLE IF EXISTS subscriptions_or_semester_access;
      DROP TABLE IF EXISTS payments;
    `);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      semester_id TEXT NOT NULL REFERENCES academic_semesters(id),
      semester_number INTEGER NOT NULL,
      amount_paise INTEGER NOT NULL DEFAULT 2600,
      currency TEXT NOT NULL DEFAULT 'INR',
      utr_reference TEXT NOT NULL UNIQUE,
      payment_screenshot TEXT,
      paid_at TEXT,
      payment_status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION'
        CHECK (payment_status IN ('PENDING_VERIFICATION', 'APPROVED', 'REJECTED')),
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      verified_at TEXT,
      verified_by TEXT REFERENCES users(id),
      rejection_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS semester_access (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      semester_id TEXT NOT NULL REFERENCES academic_semesters(id),
      semester_number INTEGER NOT NULL,
      payment_id TEXT REFERENCES payments(id),
      access_start TEXT NOT NULL,
      access_end TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (student_id, semester_id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT,
      admin_id TEXT,
      action TEXT NOT NULL,
      student_id TEXT,
      payment_id TEXT,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_att_user_sem ON attendance_records(user_id, semester_number);
    CREATE INDEX IF NOT EXISTS idx_tt_sec_day ON timetable_entries(section_id, day_of_week);
    CREATE INDEX IF NOT EXISTS idx_pay_student ON payments(student_id, semester_id);
    CREATE INDEX IF NOT EXISTS idx_pay_status ON payments(payment_status);
    CREATE INDEX IF NOT EXISTS idx_sem_access_student ON semester_access(student_id, semester_id);
  `);

  // Ensure audit_logs has Phase 3 columns if upgrading an existing DB
  if (!tableHasColumn(db, "audit_logs", "admin_id")) {
    db.exec(`
      ALTER TABLE audit_logs ADD COLUMN admin_id TEXT;
      ALTER TABLE audit_logs ADD COLUMN student_id TEXT;
      ALTER TABLE audit_logs ADD COLUMN payment_id TEXT;
    `);
  }

  // Ensure ₹26 pricing setting is updated everywhere
  db.prepare(
    `INSERT INTO platform_settings (key, value) VALUES ('access_price_inr', '26')
     ON CONFLICT(key) DO UPDATE SET value = CASE WHEN value = '25' THEN '26' ELSE value END`
  ).run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('renewal_policy', 'PER_SEMESTER')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('leaderboard_min_conducted', '5')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('leaderboard_enabled', 'true')").run();

  // Seed academic_semesters for all 8 B.Tech + 4 M.Tech semesters
  const insertSem = db.prepare(
    `INSERT OR IGNORE INTO academic_semesters (id, academic_year, program, semester_number, name, start_date, end_date, price_paise, status)
     VALUES (?, '2026-27', ?, ?, ?, ?, ?, 2600, ?)`
  );
  for (let s = 1; s <= 8; s++) {
    const isOdd = s % 2 === 1;
    insertSem.run(
      `BTECH-2026-27-SEM-${s}`,
      "B.Tech",
      s,
      `Semester ${s}`,
      isOdd ? "2026-08-01" : "2027-01-05",
      isOdd ? "2026-12-20" : "2027-05-15",
      "ACTIVE"
    );
  }
  for (let s = 1; s <= 4; s++) {
    const isOdd = s % 2 === 1;
    insertSem.run(
      `MTECH-2026-27-SEM-${s}`,
      "M.Tech",
      s,
      `M.Tech Semester ${s}`,
      isOdd ? "2026-08-01" : "2027-01-05",
      isOdd ? "2026-12-20" : "2027-05-15",
      "ACTIVE"
    );
  }

  const hasVersion = db
    .prepare("SELECT id FROM timetable_versions WHERE version_tag = ?")
    .get(TIMETABLE_META.version);

  if (!hasVersion) {
    db.prepare(
      `INSERT OR IGNORE INTO attendance_thresholds (id, scope, min_percentage, combine_theory_and_lab, note)
       VALUES (?, 'GLOBAL', 75, 0, 'Configurable default (75%), not a confirmed IIIT Pune regulation.')`
    ).run(uuid());

    db.prepare("INSERT OR IGNORE INTO academic_years (id, label, is_active) VALUES (?, '2026-27', 1)").run(uuid());
    for (const [code, name] of [
      ["CSE", "Computer Science & Engineering"],
      ["ECE", "Electronics & Communication Engineering"],
    ]) {
      db.prepare("INSERT OR IGNORE INTO branches (id, code, name, is_active) VALUES (?, ?, ?, 1)").run(uuid(), code, name);
    }

    const versionId = uuid();
    db.prepare(
      `INSERT INTO timetable_versions (id, version_tag, title, effective_date, source_pdf, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`
    ).run(versionId, TIMETABLE_META.version, TIMETABLE_META.termLabel, TIMETABLE_META.effectiveDate, TIMETABLE_META.sourcePdf);

    const insertSection = db.prepare(
      `INSERT OR IGNORE INTO sections (id, semester_number, program, academic_year_label, branch_code, section_code, display_name, default_room, mis_range_display, mis_ranges_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertLabGroup = db.prepare(
      `INSERT OR IGNORE INTO lab_groups (id, section_id, code, label, mis_range_display, mis_ranges_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insertSubject = db.prepare(
      `INSERT OR IGNORE INTO subjects (id, section_id, code, name, session_type, faculty_name, color_hex)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const insertEntry = db.prepare(
      `INSERT INTO timetable_entries (id, version_id, section_id, day_of_week, start_time, end_time, subject_code, subject_name, session_type, room, faculty_name, lab_group_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertRoom = db.prepare("INSERT OR IGNORE INTO classrooms (id, code, room_type) VALUES (?, ?, ?)");
    const insertFaculty = db.prepare("INSERT OR IGNORE INTO faculty (id, name, department) VALUES (?, ?, ?)");

    for (const sec of IIITP_TIMETABLE_SECTIONS) {
      insertSection.run(
        sec.id,
        sec.semesterNumber,
        sec.program,
        sec.academicYearLabel,
        sec.branchCode,
        sec.sectionCode,
        sec.displayName,
        sec.defaultRoom,
        sec.misDisplay,
        JSON.stringify(sec.misRanges)
      );
      insertRoom.run(uuid(), sec.defaultRoom, "LECTURE");

      for (const lg of sec.labGroups) {
        insertLabGroup.run(uuid(), sec.id, lg.code, lg.label, lg.misDisplay, JSON.stringify(lg.misRanges));
      }

      for (const sub of sec.subjects) {
        insertSubject.run(uuid(), sec.id, sub.code, sub.name, sub.type, sub.faculty, sub.color);
        if (sub.faculty) insertFaculty.run(uuid(), sub.faculty, sec.branchCode);
      }

      for (const entry of sec.entries) {
        insertEntry.run(
          uuid(),
          versionId,
          sec.id,
          entry.day,
          entry.startTime,
          entry.endTime,
          entry.subjectCode,
          entry.subjectName,
          entry.sessionType,
          entry.room,
          entry.faculty ?? null,
          entry.labGroup ?? null
        );
        if (entry.room && entry.room !== "Campus") {
          insertRoom.run(uuid(), entry.room, entry.sessionType === "LAB" ? "LAB" : "LECTURE");
        }
      }
    }

    const achievements = [
      ["ATTENDANCE_KING", "Attendance King", "Maintain 90%+ overall attendance across at least 15 classes.", "Crown", "LEGENDARY"],
      ["PERFECT_WEEK", "Perfect Week", "Attend 5 consecutive days without a single bunk.", "Flame", "EPIC"],
      ["HUNDRED_CLUB", "100% Attendance", "Hold 100% attendance in any subject with 5+ lectures.", "Sparkles", "EPIC"],
      ["CONSISTENCY_BEAST", "Consistency Beast", "Build a 7-day attendance logging streak.", "Zap", "RARE"],
      ["ACADEMIC_WARRIOR", "Academic Warrior", "Keep every single subject above 75% simultaneously.", "Shield", "RARE"],
      ["THE_SURVIVOR", "The Survivor", "Stay between 75% and 78% overall after 20+ classes.", "Compass", "COMMON"],
      ["COMEBACK_KING", "Comeback King", "Recover a subject from below 75% back into safe territory.", "TrendingUp", "EPIC"],
      ["NO_BUNK_NOVEMBER", "No Bunk November", "Log 20+ attended classes in November.", "Award", "LEGENDARY"],
    ];
    const achStmt = db.prepare(
      "INSERT OR IGNORE INTO achievements (id, title, description, badge_icon, rarity) VALUES (?, ?, ?, ?, ?)"
    );
    for (const a of achievements) achStmt.run(a[0], a[1], a[2], a[3], a[4]);

    const calendarEvents = [
      [1, "2026-08-15", "Independence Day", "HOLIDAY", null, null],
      [1, "2026-09-14", "Ganesh Chaturthi Break", "HOLIDAY", null, null],
      [1, "2026-10-02", "Gandhi Jayanti", "HOLIDAY", null, null],
      [1, "2026-10-20", "Mid-Sem Examination Week", "EXAM", null, null],
      [1, "2026-11-08", "Diwali Break", "HOLIDAY", null, null],
      [1, "2026-12-01", "End-Sem Practical Examinations", "EXAM", null, null],
      [3, "2026-12-02", "End-Sem Theory Examinations", "EXAM", null, null],
      [5, "2026-12-03", "Project Reviews & Viva", "EVENT", null, null],
    ];
    const calStmt = db.prepare(
      "INSERT INTO academic_calendar (id, semester_number, event_date, title, event_type, section_id, subject_code) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    for (const ev of calendarEvents) calStmt.run(uuid(), ev[0], ev[1], ev[2], ev[3], ev[4], ev[5]);

    const adminId = uuid();
    const adminEmail = process.env.BUNKD_ADMIN_EMAIL || "admin@iiitp.ac.in";
    db.prepare(
      `INSERT OR IGNORE INTO users (id, email, password_hash, email_verified, role)
       VALUES (?, ?, ?, 1, 'admin')`
    ).run(adminId, adminEmail, hashPassword("Admin@Bunkd2026"));
    db.prepare("INSERT OR IGNORE INTO admin_users (user_id, permissions) VALUES (?, '[\"ALL\"]')").run(adminId);
    db.prepare(
      `INSERT OR IGNORE INTO student_profiles (id, user_id, full_name, username, mis_number, program, academic_year_label, current_semester_number, branch_code, section_id, lab_group_code, avatar_url, onboarding_completed, leaderboard_opt_in)
       VALUES (?, ?, 'IIITP Timetable Admin', 'iiitp_admin', '000000001', 'B.Tech', 'Admin', 1, 'CSE', 'sem1-sec-a', 'G1', '🛡️', 1, 0)`
    ).run(uuid(), adminId);

    const demoStudents = [
      {
        email: "aarav.sharma@iiitp.ac.in",
        name: "Aarav Sharma",
        username: "aarav_cse",
        mis: "112515018",
        program: "B.Tech",
        year: "2nd Year",
        sem: 3,
        branch: "CSE",
        sectionId: "sem3-cse-a",
        labGroup: "G1",
        avatar: "⚡",
        streak: 9,
        records: [
          ["DAA", "THEORY", 18, 3],
          ["DAA-LAB", "LAB", 7, 1],
          ["COA", "THEORY", 16, 4],
          ["TOC", "THEORY", 15, 5],
          ["DBMS", "THEORY", 17, 2],
          ["DBMS-LAB", "LAB", 8, 0],
          ["PY", "THEORY", 14, 4],
          ["PY-LAB", "LAB", 7, 1],
          ["PRP", "THEORY", 12, 4],
        ],
      },
      {
        email: "diya.kulkarni@iiitp.ac.in",
        name: "Diya Kulkarni",
        username: "diya_k",
        mis: "112515044",
        program: "B.Tech",
        year: "2nd Year",
        sem: 3,
        branch: "CSE",
        sectionId: "sem3-cse-a",
        labGroup: "G2",
        avatar: "🔥",
        streak: 14,
        records: [
          ["DAA", "THEORY", 20, 1],
          ["COA", "THEORY", 19, 1],
          ["TOC", "THEORY", 18, 2],
          ["DBMS", "THEORY", 19, 0],
          ["PY", "THEORY", 17, 1],
          ["PRP", "THEORY", 15, 1],
        ],
      },
      {
        email: "rohan.verma@iiitp.ac.in",
        name: "Rohan Verma",
        username: "rohan_bunk",
        mis: "112615012",
        program: "B.Tech",
        year: "1st Year",
        sem: 1,
        branch: "CSE",
        sectionId: "sem1-sec-a",
        labGroup: "G1",
        avatar: "🦊",
        streak: 5,
        records: [
          ["CPCP", "THEORY", 18, 4],
          ["CPCP-LAB", "LAB", 7, 1],
          ["ET", "THEORY", 14, 4],
          ["BEE", "THEORY", 13, 6],
          ["BEE-LAB", "LAB", 6, 2],
          ["CDE", "THEORY", 15, 3],
          ["LWS", "THEORY", 12, 2],
          ["EVS", "THEORY", 10, 3],
          ["IKS", "THEORY", 8, 1],
        ],
      },
      {
        email: "ananya.iyer@iiitp.ac.in",
        name: "Ananya Iyer",
        username: "ananya_ml",
        mis: "112415025",
        program: "B.Tech",
        year: "3rd Year",
        sem: 5,
        branch: "CSE",
        sectionId: "sem5-cse-a",
        labGroup: "G1",
        avatar: "👾",
        streak: 11,
        records: [
          ["ML", "THEORY", 19, 2],
          ["ML-LAB", "LAB", 8, 0],
          ["HCI", "THEORY", 17, 2],
          ["LNO", "THEORY", 16, 3],
          ["SE", "THEORY", 16, 2],
          ["SE-LAB", "LAB", 7, 1],
          ["CNS", "THEORY", 15, 4],
          ["ADS", "THEORY", 14, 3],
        ],
      },
      {
        email: "kabir.mehta@iiitp.ac.in",
        name: "Kabir Mehta",
        username: "kabir_ece",
        mis: "112516015",
        program: "B.Tech",
        year: "2nd Year",
        sem: 3,
        branch: "ECE",
        sectionId: "sem3-ece-d",
        labGroup: "G9",
        avatar: "⚡",
        streak: 3,
        records: [
          ["DAA", "THEORY", 14, 6],
          ["COA", "THEORY", 13, 5],
          ["PY", "THEORY", 15, 4],
          ["NTA", "THEORY", 12, 6],
          ["PRP", "THEORY", 11, 5],
          ["SS", "THEORY", 13, 4],
        ],
      },
    ];

    const demoPassHash = hashPassword("Demo@1234");
    const insertRec = db.prepare(
      `INSERT OR IGNORE INTO attendance_records (id, user_id, semester_number, section_id, subject_code, session_type, session_date, session_slot, session_key, status, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL')`
    );

    for (const stu of demoStudents) {
      const uid = uuid();
      db.prepare(
        `INSERT OR IGNORE INTO users (id, email, password_hash, email_verified, role)
         VALUES (?, ?, ?, 1, 'student')`
      ).run(uid, stu.email, demoPassHash);

      db.prepare(
        `INSERT OR IGNORE INTO student_profiles (id, user_id, full_name, username, mis_number, program, academic_year_label, current_semester_number, branch_code, section_id, lab_group_code, avatar_url, onboarding_completed, streak_days, last_streak_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, '2026-11-28')`
      ).run(
        uuid(),
        uid,
        stu.name,
        stu.username,
        stu.mis,
        stu.program,
        stu.year,
        stu.sem,
        stu.branch,
        stu.sectionId,
        stu.labGroup,
        stu.avatar,
        stu.streak
      );

      for (const [subCode, sessType, attendedCount, missedCount] of stu.records as Array<
        [string, "THEORY" | "LAB", number, number]
      >) {
        for (let i = 1; i <= attendedCount; i++) {
          const day = String(((i - 1) % 26) + 1).padStart(2, "0");
          insertRec.run(
            uuid(),
            uid,
            stu.sem,
            stu.sectionId,
            subCode,
            sessType,
            `2026-11-${day}`,
            `slot-${i}`,
            `seed-${subCode}-a-${i}`,
            "ATTENDED"
          );
        }
        for (let j = 1; j <= missedCount; j++) {
          const day = String(((j + 10) % 26) + 1).padStart(2, "0");
          insertRec.run(
            uuid(),
            uid,
            stu.sem,
            stu.sectionId,
            subCode,
            sessType,
            `2026-11-${day}`,
            `slot-m-${j}`,
            `seed-${subCode}-m-${j}`,
            "MISSED"
          );
        }
      }

      db.prepare(
        `INSERT INTO notifications (id, user_id, title, body, category, is_read)
         VALUES (?, ?, 'Welcome to BUNK''D', 'Today''s academic suffering begins at 9:30. Check your personalized timetable.', 'REMINDER', 0)`
      ).run(uuid(), uid);
    }
  }

  // Ensure seeded demo students have Phase 3 ₹26 approved payments + semester_access rows
  const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get() as { id: string } | undefined;
  const seededStudents = db
    .prepare(
      `SELECT u.id as user_id, sp.mis_number, sp.program, sp.current_semester_number
       FROM users u JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.role = 'student' AND u.email LIKE '%@iiitp.ac.in'`
    )
    .all() as Array<{ user_id: string; mis_number: string; program: string; current_semester_number: number }>;

  for (const s of seededStudents) {
    const semId = `${s.program === "M.Tech" ? "MTECH" : "BTECH"}-2026-27-SEM-${s.current_semester_number}`;
    const sem = db
      .prepare("SELECT start_date, end_date, price_paise FROM academic_semesters WHERE id = ?")
      .get(semId) as { start_date: string; end_date: string; price_paise: number } | undefined;
    if (!sem) continue;

    const existingAccess = db
      .prepare("SELECT id FROM semester_access WHERE student_id = ? AND semester_id = ?")
      .get(s.user_id, semId);
    if (existingAccess) continue;

    const payId = uuid();
    const utr = `GPAYDEMO${s.mis_number}`;
    db.prepare(
      `INSERT OR IGNORE INTO payments (id, student_id, semester_id, semester_number, amount_paise, currency, utr_reference, paid_at, payment_status, submitted_at, verified_at, verified_by)
       VALUES (?, ?, ?, ?, ?, 'INR', ?, datetime('now'), 'APPROVED', datetime('now'), datetime('now'), ?)`
    ).run(payId, s.user_id, semId, s.current_semester_number, sem.price_paise, utr, adminRow?.id ?? null);

    const { accessStartUtc, accessEndUtc } = computeSemesterAccessWindow({
      verifiedAtUtc: new Date(),
      semesterStartDate: sem.start_date,
      semesterEndDate: sem.end_date,
    });
    db.prepare(
      `INSERT OR IGNORE INTO semester_access (id, student_id, semester_id, semester_number, payment_id, access_start, access_end, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`
    ).run(uuid(), s.user_id, semId, s.current_semester_number, payId, accessStartUtc, accessEndUtc);
  }
}

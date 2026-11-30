-- BUNK'D — PostgreSQL / Supabase Production Schema (Migration 001)
-- Covers all 26 relational entities with foreign keys, unique constraints, and indexes.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  email_verify_token TEXT,
  password_reset_token TEXT,
  password_reset_expires_at TIMESTAMPTZ,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. academic_years
CREATE TABLE IF NOT EXISTS academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL UNIQUE, -- e.g. '2026-27'
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. branches
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE, -- 'CSE', 'ECE', etc.
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. semesters
CREATE TABLE IF NOT EXISTS semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id UUID NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  semester_number INT NOT NULL,
  program TEXT NOT NULL CHECK (program IN ('B.Tech', 'M.Tech')),
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (academic_year_id, program, semester_number)
);

-- 5. classrooms
CREATE TABLE IF NOT EXISTS classrooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE, -- 'LH03', 'CL4', 'EL1'
  building TEXT DEFAULT 'IIIT Pune Main',
  room_type TEXT NOT NULL DEFAULT 'LECTURE' CHECK (room_type IN ('LECTURE', 'LAB', 'OTHER')),
  capacity INT
);

-- 6. faculty
CREATE TABLE IF NOT EXISTS faculty (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  short_name TEXT,
  department TEXT,
  email TEXT
);

-- 7. sections
CREATE TABLE IF NOT EXISTS sections (
  id TEXT PRIMARY KEY, -- e.g. 'sem1-sec-a', 'sem3-cse-a'
  semester_id UUID NOT NULL REFERENCES semesters(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  section_code TEXT NOT NULL,
  display_name TEXT NOT NULL,
  default_room TEXT,
  mis_range_display TEXT,
  mis_ranges_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. lab_groups
CREATE TABLE IF NOT EXISTS lab_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  code TEXT NOT NULL, -- 'G1', 'GE7', etc.
  label TEXT NOT NULL,
  mis_range_display TEXT,
  mis_ranges_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (section_id, code)
);

-- 9. student_profiles
CREATE TABLE IF NOT EXISTS student_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE,
  mis_number TEXT NOT NULL UNIQUE,
  program TEXT NOT NULL DEFAULT 'B.Tech',
  academic_year_label TEXT NOT NULL,
  current_semester_number INT NOT NULL,
  branch_code TEXT NOT NULL,
  section_id TEXT REFERENCES sections(id),
  lab_group_code TEXT,
  avatar_url TEXT,
  banner_style TEXT DEFAULT 'cyber-violet',
  bio TEXT DEFAULT '',
  leaderboard_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
  public_profile BOOLEAN NOT NULL DEFAULT TRUE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  streak_days INT NOT NULL DEFAULT 0,
  last_streak_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. subjects
CREATE TABLE IF NOT EXISTS subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  session_type TEXT NOT NULL CHECK (session_type IN ('THEORY', 'LAB', 'TUTORIAL')),
  faculty_name TEXT,
  color_hex TEXT NOT NULL DEFAULT '#9D4EDD',
  UNIQUE (section_id, code, session_type)
);

-- 11. timetable_versions
CREATE TABLE IF NOT EXISTS timetable_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_tag TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  effective_date DATE NOT NULL,
  source_pdf TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  published_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. timetable_entries
CREATE TABLE IF NOT EXISTS timetable_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id UUID NOT NULL REFERENCES timetable_versions(id) ON DELETE CASCADE,
  section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  day_of_week TEXT NOT NULL CHECK (day_of_week IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun')),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  session_type TEXT NOT NULL CHECK (session_type IN ('THEORY', 'LAB', 'TUTORIAL', 'BREAK')),
  room TEXT NOT NULL,
  faculty_name TEXT,
  lab_group_code TEXT
);

-- 13. personal_timetable_overrides
CREATE TABLE IF NOT EXISTS personal_timetable_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester_number INT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'PERSONAL' CHECK (mode IN ('OFFICIAL', 'PERSONAL')),
  entries_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_filename TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, semester_number)
);

-- 14. attendance_thresholds
CREATE TABLE IF NOT EXISTS attendance_thresholds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL DEFAULT 'GLOBAL', -- 'GLOBAL' or section_id
  min_percentage NUMERIC(5,2) NOT NULL DEFAULT 75.00,
  combine_theory_and_lab BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT NOT NULL DEFAULT 'Configurable default (75%), not an official institute policy confirmation.',
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. attendance_records (session_key prevents duplicate records per student+session)
CREATE TABLE IF NOT EXISTS attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester_number INT NOT NULL,
  section_id TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  session_type TEXT NOT NULL CHECK (session_type IN ('THEORY', 'LAB', 'TUTORIAL')),
  session_date DATE NOT NULL,
  session_slot TEXT, -- e.g. '09:30-10:30' or 'manual-1'
  session_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ATTENDED', 'MISSED', 'CANCELLED')),
  source TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'TIMETABLE', 'BULK_CORRECTION', 'ADMIN')),
  note TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, semester_number, subject_code, session_type, session_key)
);

-- 16. attendance_corrections
CREATE TABLE IF NOT EXISTS attendance_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id UUID REFERENCES attendance_records(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_code TEXT NOT NULL,
  action TEXT NOT NULL, -- 'CREATE', 'UNDO', 'EDIT', 'BULK_ADJUST', 'DELETE'
  previous_status TEXT,
  new_status TEXT,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. payments
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  razorpay_order_id TEXT NOT NULL UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_signature TEXT,
  amount_paise INT NOT NULL DEFAULT 2500,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'PAID', 'FAILED', 'CANCELLED')),
  method TEXT,
  is_sandbox BOOLEAN NOT NULL DEFAULT FALSE,
  semester_number INT NOT NULL,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ
);

-- 18. subscriptions_or_semester_access
CREATE TABLE IF NOT EXISTS subscriptions_or_semester_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester_number INT NOT NULL,
  academic_year TEXT NOT NULL DEFAULT '2026-27',
  payment_id UUID REFERENCES payments(id),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE (user_id, semester_number, academic_year)
);

-- 19. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'REMINDER', -- 'REMINDER', 'RISK_ALERT', 'ACHIEVEMENT', 'SYSTEM'
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  scheduled_for TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. achievements
CREATE TABLE IF NOT EXISTS achievements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  badge_icon TEXT NOT NULL,
  rarity TEXT NOT NULL DEFAULT 'COMMON' CHECK (rarity IN ('COMMON', 'RARE', 'EPIC', 'LEGENDARY'))
);

-- 21. student_achievements
CREATE TABLE IF NOT EXISTS student_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, achievement_id)
);

-- 22. leaderboard_snapshots
CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period TEXT NOT NULL, -- 'OVERALL', 'WEEKLY', 'SUBJECT:CPCP'
  overall_percentage NUMERIC(5,2) NOT NULL,
  total_conducted INT NOT NULL,
  rank_position INT NOT NULL,
  previous_rank INT,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. friendships
CREATE TABLE IF NOT EXISTS friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (requester_id, addressee_id)
);

-- 24. admin_users
CREATE TABLE IF NOT EXISTS admin_users (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  permissions JSONB NOT NULL DEFAULT '["ALL"]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 26. academic_calendar
CREATE TABLE IF NOT EXISTS academic_calendar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  semester_number INT NOT NULL,
  event_date DATE NOT NULL,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('HOLIDAY', 'CANCELLED_CLASS', 'EXAM', 'EVENT')),
  section_id TEXT REFERENCES sections(id) ON DELETE CASCADE,
  subject_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_user_sem ON attendance_records(user_id, semester_number) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_timetable_section_day ON timetable_entries(section_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

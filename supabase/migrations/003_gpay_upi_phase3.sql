-- BUNK'D Phase 3 — Google Pay Static UPI QR, ₹26 Semester Access & Automatic Expiry (Migration 003)

-- 1. Academic Semesters table (Asia/Kolkata start/end dates + configurable price in paise)
CREATE TABLE IF NOT EXISTS academic_semesters (
  id TEXT PRIMARY KEY, -- e.g. 'BTECH-2026-27-SEM-1'
  academic_year TEXT NOT NULL,
  program TEXT NOT NULL CHECK (program IN ('B.Tech', 'M.Tech')),
  semester_number INT NOT NULL,
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  price_paise INT NOT NULL DEFAULT 2600,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (academic_year, program, semester_number)
);

-- 2. Replace Razorpay payments schema with Google Pay Static QR + UTR verification schema
DROP TABLE IF EXISTS subscriptions_or_semester_access CASCADE;
DROP TABLE IF EXISTS payments CASCADE;

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester_id TEXT NOT NULL REFERENCES academic_semesters(id),
  semester_number INT NOT NULL,
  amount_paise INT NOT NULL DEFAULT 2600 CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  utr_reference TEXT NOT NULL UNIQUE,
  payment_screenshot TEXT,
  paid_at TIMESTAMPTZ,
  payment_status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION'
    CHECK (payment_status IN ('PENDING_VERIFICATION', 'APPROVED', 'REJECTED')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES users(id),
  rejection_reason TEXT
);

-- Prevent more than one APPROVED payment for the same student and semester
CREATE UNIQUE INDEX idx_payments_one_approved_per_sem
  ON payments(student_id, semester_id)
  WHERE payment_status = 'APPROVED';

-- 3. Semester Access table with exact Asia/Kolkata-derived UTC boundaries
CREATE TABLE semester_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  semester_id TEXT NOT NULL REFERENCES academic_semesters(id),
  semester_number INT NOT NULL,
  payment_id UUID NOT NULL REFERENCES payments(id),
  access_start TIMESTAMPTZ NOT NULL,
  access_end TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, semester_id)
);

-- 4. Audit logs extensions for admin payment verification
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS admin_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS student_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_id UUID REFERENCES payments(id) ON DELETE SET NULL;

-- 5. RLS for Phase 3 tables
ALTER TABLE academic_semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE semester_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY academic_semesters_read_all ON academic_semesters FOR SELECT USING (TRUE);
CREATE POLICY academic_semesters_admin_write ON academic_semesters FOR ALL USING (is_bunkd_admin());

CREATE POLICY payments_student_select ON payments FOR SELECT USING (student_id = auth.uid() OR is_bunkd_admin());
CREATE POLICY payments_student_insert ON payments FOR INSERT
  WITH CHECK (student_id = auth.uid() AND payment_status = 'PENDING_VERIFICATION' AND verified_by IS NULL);
CREATE POLICY payments_admin_update ON payments FOR UPDATE USING (is_bunkd_admin());

CREATE POLICY semester_access_student_select ON semester_access FOR SELECT USING (student_id = auth.uid() OR is_bunkd_admin());
CREATE POLICY semester_access_admin_all ON semester_access FOR ALL USING (is_bunkd_admin());

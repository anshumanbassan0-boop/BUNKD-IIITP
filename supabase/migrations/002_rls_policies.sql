-- BUNK'D — Row-Level Security Policies (Migration 002)

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE personal_timetable_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions_or_semester_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper function: check admin membership
CREATE OR REPLACE FUNCTION is_bunkd_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM admin_users WHERE user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- Users can view/update only themselves; admins can view all
CREATE POLICY users_self_select ON users FOR SELECT USING (id = auth.uid() OR is_bunkd_admin());
CREATE POLICY users_self_update ON users FOR UPDATE USING (id = auth.uid() OR is_bunkd_admin());

-- Student profiles: students manage own profile; MIS never exposed publicly via RLS
CREATE POLICY profiles_self_all ON student_profiles FOR ALL USING (user_id = auth.uid() OR is_bunkd_admin());

-- Attendance records: strictly isolated to owner
CREATE POLICY attendance_self_all ON attendance_records FOR ALL USING (user_id = auth.uid() OR is_bunkd_admin());
CREATE POLICY corrections_self_all ON attendance_corrections FOR ALL USING (user_id = auth.uid() OR is_bunkd_admin());
CREATE POLICY overrides_self_all ON personal_timetable_overrides FOR ALL USING (user_id = auth.uid() OR is_bunkd_admin());

-- Payments & semester access: read-only for owner; writes done via service role backend after HMAC verification
CREATE POLICY payments_self_select ON payments FOR SELECT USING (user_id = auth.uid() OR is_bunkd_admin());
CREATE POLICY access_self_select ON subscriptions_or_semester_access FOR SELECT USING (user_id = auth.uid() OR is_bunkd_admin());

-- Notifications & achievements
CREATE POLICY notifications_self_all ON notifications FOR ALL USING (user_id = auth.uid() OR is_bunkd_admin());
CREATE POLICY achievements_self_select ON student_achievements FOR SELECT USING (user_id = auth.uid() OR is_bunkd_admin());

-- Friendships
CREATE POLICY friendships_participant ON friendships FOR ALL
  USING (requester_id = auth.uid() OR addressee_id = auth.uid() OR is_bunkd_admin());

-- Audit logs: admin read-only
CREATE POLICY audit_admin_select ON audit_logs FOR SELECT USING (is_bunkd_admin());

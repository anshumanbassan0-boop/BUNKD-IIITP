"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  CalendarPlus,
  CheckCircle2,
  Eye,
  FileText,
  IndianRupee,
  Settings2,
  Shield,
  Users,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface AdminPaymentRow {
  id: string;
  student_id: string;
  email: string;
  full_name: string | null;
  mis_number: string | null;
  section_id: string | null;
  semester_id: string;
  semester_name: string | null;
  semester_number: number;
  amount_paise: number;
  utr_reference: string;
  payment_screenshot: string | null;
  payment_status: "PENDING_VERIFICATION" | "APPROVED" | "REJECTED";
  submitted_at: string;
  verified_at: string | null;
  verified_by_email: string | null;
  rejection_reason: string | null;
}

interface AcademicSemesterRow {
  id: string;
  academic_year: string;
  program: "B.Tech" | "M.Tech";
  semester_number: number;
  name: string;
  start_date: string;
  end_date: string;
  price_paise: number;
  status: "ACTIVE" | "INACTIVE";
}

interface SemesterPassRow {
  id: string;
  student_id: string;
  email: string;
  full_name: string | null;
  mis_number: string | null;
  semester_name: string | null;
  access_start: string;
  access_end: string;
  status: string;
}

interface AdminPayload {
  summary: {
    totalStudents: number;
    approvedPayments: number;
    pendingPayments: number;
    rejectedPayments: number;
    totalRevenueInr: number;
    activePassesCount: number;
    expiredPassesCount: number;
    sectionsCount: number;
  };
  students: Array<{
    id: string;
    email: string;
    role: string;
    is_suspended: number;
    full_name: string;
    mis_number: string;
    section_id: string;
    access_status: string | null;
    access_end: string | null;
  }>;
  payments: AdminPaymentRow[];
  semesterRevenue: Array<{
    semester_id: string;
    semester_name: string;
    program: string;
    academic_year: string;
    approved_count: number;
    total_paise: number;
  }>;
  semesterPasses: SemesterPassRow[];
  academicSemesters: AcademicSemesterRow[];
  threshold: { min_percentage: number; combine_theory_and_lab: number };
  settings: Array<{ key: string; value: string }>;
  auditLogs: Array<{
    id: string;
    actor_email: string | null;
    action: string;
    target_type: string;
    created_at: string;
  }>;
}

export default function AdminDashboardPage() {
  const auth = useBunkdAuth({ requireAdmin: true });
  const [data, setData] = useState<AdminPayload | null>(null);
  const [payFilter, setPayFilter] = useState<"PENDING_VERIFICATION" | "APPROVED" | "REJECTED" | "ALL">("PENDING_VERIFICATION");
  const [verifiedCheck, setVerifiedCheck] = useState<Record<string, boolean>>({});
  const [rejectTarget, setRejectTarget] = useState<AdminPaymentRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewScreenshot, setPreviewScreenshot] = useState<string | null>(null);

  const [minPct, setMinPct] = useState(75);
  const [combineLab, setCombineLab] = useState(false);
  const [priceInr, setPriceInr] = useState(26);
  const [renewalPolicy, setRenewalPolicy] = useState<"PER_SEMESTER" | "ANNUAL" | "LIFETIME">("PER_SEMESTER");
  const [lbMin, setLbMin] = useState(5);
  const [lbEnabled, setLbEnabled] = useState(true);

  const [editingSem, setEditingSem] = useState<AcademicSemesterRow | null>(null);
  const [branchCode, setBranchCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [calDate, setCalDate] = useState("2026-12-05");
  const [calTitle, setCalTitle] = useState("");
  const [calType, setCalType] = useState<"HOLIDAY" | "CANCELLED_CLASS" | "EXAM" | "EVENT">("HOLIDAY");
  const [bcTitle, setBcTitle] = useState("");
  const [bcBody, setBcBody] = useState("");
  const [toast, setToast] = useState("");

  const load = async () => {
    const res = await fetch("/api/admin", { cache: "no-store" });
    if (res.ok) {
      const d: AdminPayload = await res.json();
      setData(d);
      setMinPct(d.threshold?.min_percentage ?? 75);
      setCombineLab(Boolean(d.threshold?.combine_theory_and_lab));
      const map = Object.fromEntries((d.settings || []).map((s) => [s.key, s.value]));
      setPriceInr(Number(map.access_price_inr ?? 26));
      setRenewalPolicy((map.renewal_policy as typeof renewalPolicy) || "PER_SEMESTER");
      setLbMin(Number(map.leaderboard_min_conducted ?? 5));
      setLbEnabled(map.leaderboard_enabled !== "false");
    }
  };

  useEffect(() => {
    if (!auth.loading && auth.user?.role === "admin") load();
  }, [auth.loading, auth.user]);

  const runAction = async (payload: unknown, message: string) => {
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const r = await res.json().catch(() => ({}));
    setToast(res.ok ? message : r.error || "Admin action failed");
    setTimeout(() => setToast(""), 3500);
    await load();
  };

  if (auth.loading || !auth.user || auth.user.role !== "admin") return null;

  const filteredPayments = (data?.payments || []).filter(
    (p) => payFilter === "ALL" || p.payment_status === payFilter
  );

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-black flex items-center gap-2">
            <Shield className="w-7 h-7 text-amber-400" /> BUNK&apos;D Admin Control Plane
          </h1>
          <p className="text-xs text-slate-400">
            Verify ₹26 Google Pay UTR submissions, manage academic semesters, monitor active/expired passes, and audit changes.
          </p>
        </div>

        {toast && <div className="p-3 rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-[#00F5A0] text-xs font-bold">{toast}</div>}

        {/* KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          <div className="glass-card p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Students</div>
            <div className="font-display text-2xl font-black mt-1">{data?.summary.totalStudents ?? 0}</div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1"><IndianRupee className="w-3.5 h-3.5 text-[#00F5A0]" /> Revenue</div>
            <div className="font-display text-2xl font-black text-[#00F5A0] mt-1">₹{data?.summary.totalRevenueInr ?? 0}</div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] text-amber-300">Pending UTRs</div>
            <div className="font-display text-2xl font-black text-amber-300 mt-1">{data?.summary.pendingPayments ?? 0}</div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] text-slate-400">Approved</div>
            <div className="font-display text-2xl font-black text-purple-300 mt-1">{data?.summary.approvedPayments ?? 0}</div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] text-slate-400">Active Passes</div>
            <div className="font-display text-2xl font-black text-[#00F5A0] mt-1">{data?.summary.activePassesCount ?? 0}</div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] text-slate-400">Expired Passes</div>
            <div className="font-display text-2xl font-black text-rose-300 mt-1">{data?.summary.expiredPassesCount ?? 0}</div>
          </div>
        </div>

        {/* Google Pay UPI Payment Verification Queue */}
        <div className="glass-card p-5 space-y-4 neon-border-glow">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg">Google Pay UPI Verification Queue</h2>
              <p className="text-xs text-slate-400">
                Verify UTR & ₹26 amount in your Google Pay / SBI bank history before approving.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["PENDING_VERIFICATION", "APPROVED", "REJECTED", "ALL"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setPayFilter(tab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    payFilter === tab ? "bg-[#9D4EDD] text-white" : "bg-white/5 text-slate-400"
                  }`}
                >
                  {tab.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">No payments in this queue.</div>
          ) : (
            <div className="space-y-3">
              {filteredPayments.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-display font-bold text-sm text-white">
                        {p.full_name || p.email}{" "}
                        <span className="font-mono text-xs text-slate-400">({p.mis_number || "No MIS"})</span>
                      </div>
                      <div className="text-slate-400 mt-0.5">
                        {p.email} • {p.semester_name || p.semester_id} • Submitted: {p.submitted_at}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-lg font-black text-[#00F5A0]">
                        ₹{Math.round(p.amount_paise / 100)}
                      </div>
                      <div className="font-mono text-[11px] text-purple-300">UTR: {p.utr_reference}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.payment_status === "APPROVED"
                            ? "bg-[#00F5A0]/20 text-[#00F5A0]"
                            : p.payment_status === "PENDING_VERIFICATION"
                            ? "bg-amber-400/20 text-amber-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {p.payment_status}
                      </span>
                      {p.payment_screenshot && (
                        <button
                          onClick={() => setPreviewScreenshot(p.payment_screenshot)}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#00D9F5]" /> View Screenshot
                        </button>
                      )}
                      {p.rejection_reason && (
                        <span className="text-rose-300">Reason: {p.rejection_reason}</span>
                      )}
                    </div>

                    {p.payment_status === "PENDING_VERIFICATION" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(verifiedCheck[p.id])}
                            onChange={(e) =>
                              setVerifiedCheck((prev) => ({ ...prev, [p.id]: e.target.checked }))
                            }
                            className="accent-[#00F5A0]"
                          />
                          Verified ₹{Math.round(p.amount_paise / 100)} in GPay/Bank
                        </label>
                        <button
                          disabled={!verifiedCheck[p.id]}
                          onClick={() =>
                            runAction(
                              {
                                action: "APPROVE_PAYMENT",
                                paymentId: p.id,
                                confirmTransactionVerified: true,
                              },
                              `Approved UTR ${p.utr_reference} & granted semester access!`
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-[#00F5A0] text-black font-bold flex items-center gap-1 disabled:opacity-40"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => {
                            setRejectTarget(p);
                            setRejectReason("");
                          }}
                          className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Semester-wise Revenue + Academic Semester Configuration */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="glass-card p-5 space-y-3">
            <h2 className="font-display font-bold text-base">Semester-Wise Revenue</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {data?.semesterRevenue.map((sr) => (
                <div key={sr.semester_id} className="p-2.5 rounded-xl bg-white/5 flex justify-between items-center">
                  <div>
                    <span className="font-semibold">{sr.program} — {sr.semester_name}</span>
                    <span className="text-slate-400 ml-2">({sr.approved_count} passes)</span>
                  </div>
                  <div className="font-bold text-[#00F5A0]">₹{Math.round(sr.total_paise / 100)}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-5 space-y-3">
            <h2 className="font-display font-bold text-base">Academic Semesters & Dates (IST)</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {data?.academicSemesters.map((sem) => (
                <div key={sem.id} className="p-2.5 rounded-xl bg-white/5 flex justify-between items-center gap-2">
                  <div>
                    <div className="font-semibold">{sem.program} • {sem.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {sem.start_date} → {sem.end_date} • ₹{Math.round(sem.price_paise / 100)}
                    </div>
                  </div>
                  <button
                    onClick={() => setEditingSem(sem)}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 font-semibold"
                  >
                    Edit Dates / ₹
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Active & Expired Semester Passes */}
        <div className="glass-card p-5 space-y-3">
          <h2 className="font-display font-bold text-base">Semester Access Passes & Expiry</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-2">Student</th>
                  <th>Semester</th>
                  <th>Start (UTC)</th>
                  <th>Expires (UTC)</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data?.semesterPasses.map((sp) => (
                  <tr key={sp.id}>
                    <td className="py-2 font-semibold">{sp.full_name || sp.email}</td>
                    <td>{sp.semester_name}</td>
                    <td className="font-mono text-[11px] text-slate-400">{sp.access_start.slice(0, 10)}</td>
                    <td className="font-mono text-[11px] text-amber-300">{sp.access_end.slice(0, 10)}</td>
                    <td className={sp.status === "ACTIVE" ? "text-[#00F5A0] font-bold" : "text-rose-300 font-bold"}>
                      {sp.status}
                    </td>
                    <td>
                      {sp.status === "ACTIVE" && (
                        <button
                          onClick={() =>
                            runAction(
                              { action: "REVOKE_ACCESS", accessId: sp.id, reason: "Manual admin suspension" },
                              "Semester access revoked"
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-semibold"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Config Panels */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="glass-card p-5 space-y-4">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-[#00F5A0]" /> Attendance Threshold & Pricing Policy
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-300">Default Threshold (%)</label>
                <input
                  type="number"
                  value={minPct}
                  onChange={(e) => setMinPct(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="text-slate-300">Global Pass Price (₹ INR)</label>
                <input
                  type="number"
                  value={priceInr}
                  onChange={(e) => setPriceInr(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-300">Renewal Policy</label>
                <select
                  value={renewalPolicy}
                  onChange={(e) => setRenewalPolicy(e.target.value as typeof renewalPolicy)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-[#13131F] border border-white/10"
                >
                  <option value="PER_SEMESTER">Per Semester</option>
                  <option value="ANNUAL">Annual</option>
                  <option value="LIFETIME">Lifetime</option>
                </select>
              </div>
              <div>
                <label className="text-slate-300">Leaderboard Min Conducted</label>
                <input
                  type="number"
                  value={lbMin}
                  onChange={(e) => setLbMin(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={combineLab} onChange={(e) => setCombineLab(e.target.checked)} />
                Combine Theory & Lab
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={lbEnabled} onChange={(e) => setLbEnabled(e.target.checked)} />
                Enable Leaderboards
              </label>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() =>
                  runAction(
                    { action: "UPDATE_THRESHOLD", minPercentage: minPct, combineTheoryAndLab: combineLab },
                    "Threshold updated!"
                  )
                }
                className="px-4 py-2 rounded-xl bg-[#9D4EDD] text-white text-xs font-bold"
              >
                Save Threshold
              </button>
              <button
                onClick={() =>
                  runAction(
                    {
                      action: "UPDATE_SETTINGS",
                      accessPriceInr: priceInr,
                      renewalPolicy,
                      leaderboardMinConducted: lbMin,
                      leaderboardEnabled: lbEnabled,
                    },
                    "Pricing & Leaderboard settings updated!"
                  )
                }
                className="px-4 py-2 rounded-xl bg-[#00F5A0] text-black text-xs font-bold"
              >
                Save Pricing & Settings
              </button>
            </div>
          </div>

          <div className="glass-card p-5 space-y-4">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-amber-300" /> Branches, Calendar & Broadcasts
            </h2>
            <div className="flex gap-2 text-xs">
              <input
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                placeholder="Branch Code"
                className="w-32 px-3 py-2 rounded-xl bg-white/5 border border-white/10"
              />
              <input
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Branch Full Name"
                className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10"
              />
              <button
                onClick={() =>
                  runAction({ action: "ADD_BRANCH", code: branchCode, name: branchName }, "Branch added!")
                }
                className="px-3 py-2 rounded-xl bg-white/10 font-bold"
              >
                Add
              </button>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <input
                type="date"
                value={calDate}
                onChange={(e) => setCalDate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10"
              />
              <select
                value={calType}
                onChange={(e) => setCalType(e.target.value as typeof calType)}
                className="px-3 py-2 rounded-xl bg-[#13131F] border border-white/10"
              >
                <option value="HOLIDAY">HOLIDAY</option>
                <option value="CANCELLED_CLASS">CANCELLED CLASS</option>
                <option value="EXAM">EXAM</option>
                <option value="EVENT">EVENT</option>
              </select>
              <input
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                placeholder="Event title"
                className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10"
              />
              <button
                onClick={() =>
                  runAction(
                    {
                      action: "ADD_CALENDAR_EVENT",
                      semesterNumber: 1,
                      eventDate: calDate,
                      title: calTitle,
                      eventType: calType,
                    },
                    "Calendar event added!"
                  )
                }
                className="px-3 py-2 rounded-xl bg-amber-400 text-black font-bold"
              >
                Add Event
              </button>
            </div>

            <div className="flex flex-wrap gap-2 text-xs pt-2 border-t border-white/10">
              <Bell className="w-4 h-4 text-purple-300 self-center" />
              <input
                value={bcTitle}
                onChange={(e) => setBcTitle(e.target.value)}
                placeholder="Broadcast title"
                className="w-36 px-3 py-2 rounded-xl bg-white/5 border border-white/10"
              />
              <input
                value={bcBody}
                onChange={(e) => setBcBody(e.target.value)}
                placeholder="Message to all students..."
                className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10"
              />
              <button
                onClick={() =>
                  runAction({ action: "BROADCAST_NOTIFICATION", title: bcTitle, body: bcBody }, "Broadcast sent!")
                }
                className="px-3 py-2 rounded-xl bg-[#9D4EDD] text-white font-bold"
              >
                Broadcast
              </button>
            </div>
          </div>
        </div>

        {/* Students + Audit Logs */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="glass-card p-5 space-y-3">
            <h2 className="font-display font-bold text-base">Student Accounts</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {data?.students
                .filter((s) => s.role === "student")
                .map((s) => (
                  <div key={s.id} className="p-2.5 rounded-xl bg-white/5 flex justify-between items-center gap-2">
                    <div>
                      <div className="font-semibold">{s.full_name} ({s.mis_number})</div>
                      <div className="text-[11px] text-slate-400">{s.email} • {s.section_id}</div>
                    </div>
                    <button
                      onClick={() =>
                        runAction(
                          { action: "TOGGLE_SUSPEND", userId: s.id, suspend: !s.is_suspended },
                          s.is_suspended ? "Account unsuspended" : "Account suspended"
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        s.is_suspended ? "bg-[#00F5A0]/20 text-[#00F5A0]" : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {s.is_suspended ? "Unsuspend" : "Suspend"}
                    </button>
                  </div>
                ))}
            </div>
          </div>

          <div className="glass-card p-5 space-y-3">
            <h2 className="font-display font-bold text-base flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-300" /> Audit Logs
            </h2>
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {data?.auditLogs.map((a) => (
                <div key={a.id} className="p-2.5 rounded-xl bg-white/5 flex justify-between">
                  <span>
                    <span className="font-bold text-purple-300">{a.action}</span> • {a.actor_email || "system"}
                  </span>
                  <span className="text-[10px] text-slate-500">{a.created_at}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Reject Payment Modal */}
        {rejectTarget && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
            <div className="w-full max-w-md glass-card p-6 space-y-4">
              <h3 className="font-display font-bold text-lg">Reject UTR {rejectTarget.utr_reference}</h3>
              <p className="text-xs text-slate-400">
                Provide a clear reason (student will be notified and access remains locked).
              </p>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., UTR not found in Google Pay records or amount was less than ₹26."
                className="w-full p-3 rounded-xl bg-white/5 border border-white/15 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-xs"
                >
                  Cancel
                </button>
                <button
                  disabled={rejectReason.trim().length < 3}
                  onClick={async () => {
                    await runAction(
                      { action: "REJECT_PAYMENT", paymentId: rejectTarget.id, rejectionReason: rejectReason },
                      `Rejected UTR ${rejectTarget.utr_reference}`
                    );
                    setRejectTarget(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                >
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Semester Modal */}
        {editingSem && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
            <div className="w-full max-w-md glass-card p-6 space-y-4 text-xs">
              <h3 className="font-display font-bold text-lg">
                Edit {editingSem.program} {editingSem.name}
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300">Start Date (IST)</label>
                  <input
                    type="date"
                    value={editingSem.start_date}
                    onChange={(e) => setEditingSem({ ...editingSem, start_date: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                  />
                </div>
                <div>
                  <label className="text-slate-300">End Date (IST)</label>
                  <input
                    type="date"
                    value={editingSem.end_date}
                    onChange={(e) => setEditingSem({ ...editingSem, end_date: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                  />
                </div>
              </div>
              <div>
                <label className="text-slate-300">Price (₹ INR)</label>
                <input
                  type="number"
                  value={Math.round(editingSem.price_paise / 100)}
                  onChange={(e) =>
                    setEditingSem({ ...editingSem, price_paise: Math.max(1, Number(e.target.value)) * 100 })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setEditingSem(null)} className="px-4 py-2 rounded-xl bg-white/5">
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    await runAction(
                      {
                        action: "UPSERT_SEMESTER",
                        id: editingSem.id,
                        academicYear: editingSem.academic_year,
                        program: editingSem.program,
                        semesterNumber: editingSem.semester_number,
                        name: editingSem.name,
                        startDate: editingSem.start_date,
                        endDate: editingSem.end_date,
                        priceInr: Math.round(editingSem.price_paise / 100),
                        status: editingSem.status,
                      },
                      "Semester updated!"
                    );
                    setEditingSem(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#00F5A0] text-black font-bold"
                >
                  Save Semester
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Screenshot Modal */}
        {previewScreenshot && (
          <div
            onClick={() => setPreviewScreenshot(null)}
            className="fixed inset-0 z-50 bg-black/85 p-4 flex items-center justify-center"
          >
            <img
              src={previewScreenshot}
              alt="Submitted UPI payment receipt"
              className="max-h-[85vh] max-w-full rounded-2xl border border-white/20"
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}

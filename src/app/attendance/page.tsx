"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, History, RotateCcw, Sliders } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";
import type { SubjectAttendanceSummary } from "@/lib/server-helpers";
import type { AttendanceStats } from "@/lib/attendance-engine";

interface HistoryRow {
  id: string;
  subject_code: string;
  session_type: string;
  session_date: string;
  status: string;
  source: string;
  created_at: string;
}

export default function AttendanceOverviewPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [subjects, setSubjects] = useState<SubjectAttendanceSummary[]>([]);
  const [overall, setOverall] = useState<AttendanceStats | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [filterType, setFilterType] = useState<"ALL" | "THEORY" | "LAB" | "TUTORIAL">("ALL");
  const [bulkTarget, setBulkTarget] = useState<{ code: string; type: "THEORY" | "LAB" | "TUTORIAL" } | null>(null);
  const [bulkA, setBulkA] = useState(0);
  const [bulkM, setBulkM] = useState(0);
  const [bulkReason, setBulkReason] = useState("");

  const load = async () => {
    const res = await fetch("/api/attendance", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setSubjects(d.subjects || []);
      setOverall(d.overall || null);
      setHistory(d.history || []);
    }
  };

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) load();
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess]);

  const mark = async (subjectCode: string, sessionType: "THEORY" | "LAB" | "TUTORIAL", status: "ATTENDED" | "MISSED" | "CANCELLED") => {
    await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectCode, sessionType, status }),
    });
    await load();
  };

  const undoRecord = async (recordId: string) => {
    await fetch("/api/attendance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordId, action: "UNDO" }),
    });
    await load();
  };

  const submitBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkTarget) return;
    await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subjectCode: bulkTarget.code,
        sessionType: bulkTarget.type,
        status: "ATTENDED",
        bulkAdjust: { attended: bulkA, missed: bulkM, reason: bulkReason || "Manual bulk correction" },
      }),
    });
    setBulkTarget(null);
    await load();
  };

  if (auth.loading || !auth.user) return null;

  const filtered = subjects.filter((s) => filterType === "ALL" || s.sessionType === filterType);
  const chartData = filtered
    .filter((s) => s.stats.totalConducted > 0)
    .map((s) => ({
      name: `${s.subjectCode}${s.sessionType === "LAB" ? " (L)" : ""}`,
      percentage: s.stats.percentage,
    }));

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-black">Attendance Engine</h1>
            <p className="text-xs text-slate-400">
              Theory, Lab & Tutorial tracked separately • Configurable default threshold: {overall?.thresholdPercent ?? 75}% (not a confirmed IIIT Pune regulation).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["ALL", "THEORY", "LAB", "TUTORIAL"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setFilterType(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                  filterType === t ? "bg-[#9D4EDD] text-white" : "bg-white/5 text-slate-400"
                }`}
              >
                {t}
              </button>
            ))}
            <a
              href="/api/attendance?format=csv"
              className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#00F5A0]" /> Export CSV
            </a>
          </div>
        </div>

        {/* Chart */}
        {chartData.length > 0 && (
          <div className="glass-card p-5">
            <div className="text-xs font-semibold text-slate-300 mb-3">Subject-Wise Attendance %</div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#13131F",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <ReferenceLine y={overall?.thresholdPercent ?? 75} stroke="#FFB703" strokeDasharray="4 4" />
                  <Bar dataKey="percentage" fill="#9D4EDD" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Subject Cards */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((s) => (
            <div key={`${s.subjectCode}-${s.sessionType}`} className="glass-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.colorHex }} />
                    <Link
                      href={`/attendance/${encodeURIComponent(s.subjectCode)}?type=${s.sessionType}`}
                      className="font-display font-bold text-base hover:text-[#00F5A0]"
                    >
                      {s.subjectCode}
                    </Link>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                      {s.sessionType}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{s.subjectName}</div>
                  <div className="text-[11px] text-purple-300">{s.facultyName}</div>
                </div>
                <div className="text-right">
                  <div
                    className={`font-display text-2xl font-black ${
                      s.stats.totalConducted === 0
                        ? "text-slate-400"
                        : s.stats.percentage >= s.stats.thresholdPercent
                        ? "text-[#00F5A0]"
                        : "text-[#FF3B5C]"
                    }`}
                  >
                    {s.stats.totalConducted === 0 ? "0.00%" : `${s.stats.percentage.toFixed(2)}%`}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    A: {s.stats.attended} • M: {s.stats.missed} • T: {s.stats.totalConducted}
                  </div>
                </div>
              </div>

              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full ${
                    s.stats.percentage >= s.stats.thresholdPercent
                      ? "bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0]"
                      : "bg-[#FF3B5C]"
                  }`}
                  style={{ width: `${s.stats.totalConducted === 0 ? 0 : Math.min(100, s.stats.percentage)}%` }}
                />
              </div>

              <div className="text-xs text-slate-300">
                {s.stats.totalConducted === 0
                  ? "No classes conducted yet."
                  : s.stats.percentage >= s.stats.thresholdPercent
                  ? `Safe bunks: ${s.stats.safeBunksRemaining} • ${s.stats.genZMessage}`
                  : `Attend next ${s.stats.recoveryClassesNeeded} consecutive classes • ${s.stats.genZMessage}`}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => mark(s.subjectCode, s.sessionType, "ATTENDED")}
                  className="py-2 rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-[#00F5A0] text-xs font-bold hover:bg-[#00F5A0]/25"
                >
                  + Mark Attended
                </button>
                <button
                  onClick={() => mark(s.subjectCode, s.sessionType, "MISSED")}
                  className="py-2 rounded-xl bg-[#FF3B5C]/15 border border-[#FF3B5C]/40 text-[#FF3B5C] text-xs font-bold hover:bg-[#FF3B5C]/25"
                >
                  + Mark Missed
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <button
                  onClick={() => mark(s.subjectCode, s.sessionType, "CANCELLED")}
                  className="hover:text-white"
                >
                  Mark Cancelled ({s.stats.cancelled})
                </button>
                <button
                  onClick={() => {
                    setBulkTarget({ code: s.subjectCode, type: s.sessionType });
                    setBulkA(s.stats.attended);
                    setBulkM(s.stats.missed);
                    setBulkReason("");
                  }}
                  className="hover:text-purple-300 flex items-center gap-1"
                >
                  <Sliders className="w-3 h-3" /> Bulk Edit
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Recent History with Undo */}
        <div className="glass-card p-5 space-y-3">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <History className="w-5 h-5 text-purple-300" /> Attendance Activity Log (Click Undo for mistakes)
          </h2>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {history.length === 0 ? (
              <div className="text-xs text-slate-500">No entries logged yet.</div>
            ) : (
              history.slice(0, 25).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/5 text-xs"
                >
                  <div>
                    <span className="font-bold">{h.subject_code}</span>{" "}
                    <span className="text-slate-400">({h.session_type})</span> •{" "}
                    <span
                      className={
                        h.status === "ATTENDED"
                          ? "text-[#00F5A0]"
                          : h.status === "MISSED"
                          ? "text-[#FF3B5C]"
                          : "text-slate-400"
                      }
                    >
                      {h.status}
                    </span>
                    <span className="text-slate-500 ml-2">{h.session_date}</span>
                  </div>
                  <button
                    onClick={() => undoRecord(h.id)}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Undo
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bulk Correction Modal */}
        {bulkTarget && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
            <form onSubmit={submitBulk} className="w-full max-w-md glass-card p-6 space-y-4">
              <h3 className="font-display font-bold text-lg">
                Bulk Correction — {bulkTarget.code} ({bulkTarget.type})
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-300">Total Attended</label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={bulkA}
                    onChange={(e) => setBulkA(Math.max(0, Number(e.target.value)))}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300">Total Missed</label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={bulkM}
                    onChange={(e) => setBulkM(Math.max(0, Number(e.target.value)))}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-300">Reason (Audit Log)</label>
                <input
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                  placeholder="Synced with ERP register"
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkTarget(null)}
                  className="px-4 py-2 rounded-xl bg-white/5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#00F5A0] text-black text-xs font-bold"
                >
                  Save Bulk Counts
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}

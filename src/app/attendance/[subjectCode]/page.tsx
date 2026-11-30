"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";
import type { SubjectAttendanceSummary } from "@/lib/server-helpers";

export default function SubjectDetailPage() {
  const params = useParams<{ subjectCode: string }>();
  const searchParams = useSearchParams();
  const typeParam = (searchParams.get("type") || "THEORY").toUpperCase();
  const subjectCode = decodeURIComponent(params.subjectCode || "");

  const auth = useBunkdAuth({ requireAccess: true });
  const [subject, setSubject] = useState<SubjectAttendanceSummary | null>(null);
  const [history, setHistory] = useState<Array<{ id: string; session_date: string; status: string; note: string | null }>>([]);

  const load = async () => {
    const res = await fetch("/api/attendance", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const found = (data.subjects || []).find(
        (s: SubjectAttendanceSummary) =>
          s.subjectCode === subjectCode && s.sessionType === typeParam
      ) || (data.subjects || []).find((s: SubjectAttendanceSummary) => s.subjectCode === subjectCode);
      setSubject(found || null);
      setHistory(
        (data.history || []).filter(
          (h: { subject_code: string; session_type: string }) =>
            h.subject_code === subjectCode && (!found || h.session_type === found.sessionType)
        )
      );
    }
  };

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess, subjectCode, typeParam]);

  const mark = async (status: "ATTENDED" | "MISSED") => {
    if (!subject) return;
    await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectCode: subject.subjectCode, sessionType: subject.sessionType, status }),
    });
    await load();
  };

  const undo = async (recordId: string) => {
    await fetch("/api/attendance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordId, action: "UNDO" }),
    });
    await load();
  };

  if (auth.loading || !auth.user) return null;

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <Link href="/attendance" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
          <ArrowLeft className="w-4 h-4" /> Back to Attendance Overview
        </Link>

        {!subject ? (
          <div className="glass-card p-6 text-sm text-slate-400">Subject not found for your section.</div>
        ) : (
          <>
            <div className="glass-card p-6 neon-border-glow flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-xs font-bold">{subject.sessionType}</span>
                  <span className="text-xs text-purple-300">{subject.facultyName}</span>
                </div>
                <h1 className="font-display text-3xl font-black">
                  {subject.subjectCode} — {subject.subjectName}
                </h1>
                <p className="text-sm text-slate-300">{subject.stats.genZMessage}</p>
              </div>

              <div className="text-left md:text-right">
                <div
                  className={`font-display text-5xl font-black ${
                    subject.stats.percentage >= subject.stats.thresholdPercent
                      ? "text-[#00F5A0]"
                      : "text-[#FF3B5C]"
                  }`}
                >
                  {subject.stats.totalConducted === 0 ? "0.00%" : `${subject.stats.percentage.toFixed(2)}%`}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  Threshold: {subject.stats.thresholdPercent}% (Configurable Default)
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                { label: "Total Conducted", val: subject.stats.totalConducted },
                { label: "Attended", val: subject.stats.attended, color: "text-[#00F5A0]" },
                { label: "Missed", val: subject.stats.missed, color: "text-[#FF3B5C]" },
                { label: "Max Safe Bunks", val: subject.stats.safeBunksRemaining, color: "text-purple-300" },
                { label: "Recovery Needed", val: subject.stats.recoveryClassesNeeded, color: "text-amber-300" },
              ].map((k) => (
                <div key={k.label} className="glass-card p-4">
                  <div className="text-[11px] text-slate-400">{k.label}</div>
                  <div className={`font-display text-2xl font-black mt-1 ${k.color || ""}`}>{k.val}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => mark("ATTENDED")}
                className="px-6 py-3 rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-[#00F5A0] text-sm font-bold flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" /> + Mark Attended
              </button>
              <button
                onClick={() => mark("MISSED")}
                className="px-6 py-3 rounded-xl bg-[#FF3B5C]/15 border border-[#FF3B5C]/40 text-[#FF3B5C] text-sm font-bold flex items-center gap-2"
              >
                <XCircle className="w-4 h-4" /> + Mark Missed
              </button>
            </div>

            <div className="glass-card p-5 space-y-3">
              <h2 className="font-display font-bold text-lg">Subject Attendance History</h2>
              <div className="space-y-2">
                {history.length === 0 ? (
                  <div className="text-xs text-slate-500">No entries yet.</div>
                ) : (
                  history.map((h) => (
                    <div key={h.id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 text-xs">
                      <div>
                        <span className={h.status === "ATTENDED" ? "text-[#00F5A0] font-bold" : "text-[#FF3B5C] font-bold"}>
                          {h.status}
                        </span>{" "}
                        • {h.session_date} {h.note ? `• ${h.note}` : ""}
                      </div>
                      <button
                        onClick={() => undo(h.id)}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Undo
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Archive, CheckCircle2, History } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface SemArchive {
  semester_number: number;
  attended: number;
  missed: number;
  cancelled: number;
}

export default function SemestersPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [archives, setArchives] = useState<SemArchive[]>([]);
  const [switching, setSwitching] = useState(false);

  const load = async () => {
    const res = await fetch("/api/attendance", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setArchives(d.semesterArchives || []);
    }
  };

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) load();
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess]);

  const switchSemester = async (semNum: number) => {
    setSwitching(true);
    const matchedSection = auth.sections.find(
      (s) => s.semester_number === semNum && s.branch_code === (auth.profile?.branch_code || "CSE")
    );
    await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentSemesterNumber: semNum,
        sectionId: matchedSection?.id || auth.profile?.section_id,
      }),
    });
    await auth.refresh();
    setSwitching(false);
  };

  if (auth.loading || !auth.user) return null;

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-black flex items-center gap-2">
            <History className="w-7 h-7 text-[#9D4EDD]" /> Semester Management & Archives
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Attendance is strictly isolated per semester—previous semesters are preserved as read-only archives and never carry over or get deleted.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {auth.semesters
            .filter((s) => s.program === (auth.profile?.program || "B.Tech"))
            .map((sem) => {
              const isActive = sem.semester_number === auth.profile?.current_semester_number;
              const arch = archives.find((a) => a.semester_number === sem.semester_number);
              const total = (arch?.attended || 0) + (arch?.missed || 0);
              const pct = total > 0 ? ((arch!.attended / total) * 100).toFixed(2) : "—";

              return (
                <div
                  key={sem.id}
                  className={`glass-card p-5 space-y-3 ${isActive ? "neon-border-glow" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-lg">{sem.name}</span>
                    {isActive ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00F5A0]/20 text-[#00F5A0] flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> ACTIVE
                      </span>
                    ) : (
                      <Archive className="w-4 h-4 text-slate-500" />
                    )}
                  </div>
                  <div className="text-xs text-slate-400">
                    {sem.start_date} → {sem.end_date}
                  </div>
                  <div className="p-3 rounded-xl bg-white/5 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Logged Classes:</span>
                      <span className="font-bold">{total}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Overall %:</span>
                      <span className="font-bold text-[#00F5A0]">{pct === "—" ? "No data" : `${pct}%`}</span>
                    </div>
                  </div>
                  {!isActive && (
                    <button
                      disabled={switching}
                      onClick={() => switchSemester(sem.semester_number)}
                      className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold"
                    >
                      Switch to {sem.name}
                    </button>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </AppShell>
  );
}

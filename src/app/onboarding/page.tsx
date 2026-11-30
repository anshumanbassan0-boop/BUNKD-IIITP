"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";
import { CheckCircle2, Sparkles } from "lucide-react";

export default function OnboardingPage() {
  const router = useRouter();
  const auth = useBunkdAuth();
  const [misNumber, setMisNumber] = useState("");
  const [sectionId, setSectionId] = useState("sem1-sec-a");
  const [labGroupCode, setLabGroupCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (auth.profile) {
      setMisNumber(auth.profile.mis_number || "");
      setSectionId(auth.profile.section_id || "sem1-sec-a");
      setLabGroupCode(auth.profile.lab_group_code || "");
    }
  }, [auth.profile]);

  const currentSection = auth.sections.find((s) => s.id === sectionId);

  const handleSave = async () => {
    if (!confirmed) {
      setError("Please confirm your section & lab group assignment.");
      return;
    }
    setSaving(true);
    setError("");
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        misNumber,
        sectionId,
        labGroupCode: labGroupCode || null,
        program: currentSection?.program || "B.Tech",
        academicYearLabel: currentSection?.academic_year_label || "1st Year",
        currentSemesterNumber: currentSection?.semester_number || 1,
        branchCode: currentSection?.branch_code || "CSE",
        onboardingCompleted: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not save onboarding.");
      setSaving(false);
      return;
    }
    router.push(auth.hasActiveAccess ? "/dashboard" : "/payment");
  };

  if (auth.loading) {
    return <div className="min-h-screen bg-[#07070B] flex items-center justify-center text-slate-400">Loading onboarding...</div>;
  }

  return (
    <div className="min-h-screen bg-[#07070B] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-xl glass-card p-6 sm:p-8 neon-border-glow space-y-5">
        <div className="flex items-center gap-2 text-xs font-bold text-[#00F5A0]">
          <Sparkles className="w-4 h-4" /> REVIEW & CONFIRM YOUR TIMETABLE PROFILE
        </div>
        <h1 className="font-display text-2xl font-black">Assign Your IIIT Pune Section</h1>

        {error && <div className="p-3 rounded-xl bg-rose-500/15 text-rose-200 text-xs">{error}</div>}

        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-300">MIS Number</label>
            <input
              value={misNumber}
              onChange={(e) => setMisNumber(e.target.value)}
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300">Section</label>
            <select
              value={sectionId}
              onChange={(e) => {
                setSectionId(e.target.value);
                const found = auth.sections.find((s) => s.id === e.target.value);
                setLabGroupCode(found?.labGroups[0]?.code || "");
              }}
              className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#13131F] border border-white/10 text-sm"
            >
              {auth.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.display_name} ({s.mis_range_display})
                </option>
              ))}
            </select>
          </div>

          {currentSection && currentSection.labGroups.length > 0 && (
            <div>
              <label className="text-xs font-semibold text-slate-300">Lab Group / Batch</label>
              <select
                value={labGroupCode}
                onChange={(e) => setLabGroupCode(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#13131F] border border-white/10 text-sm"
              >
                {currentSection.labGroups.map((lg) => (
                  <option key={lg.code} value={lg.code}>
                    {lg.label} ({lg.misDisplay})
                  </option>
                ))}
              </select>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="accent-[#00F5A0]"
            />
            I confirm that {currentSection?.display_name} {labGroupCode ? `(${labGroupCode})` : ""} matches my official IIIT Pune allocation.
          </label>

          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full py-3.5 rounded-xl font-display font-bold bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            {saving ? "Saving..." : "Confirm & Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}

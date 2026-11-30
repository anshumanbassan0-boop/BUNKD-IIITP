"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Sparkles, AlertTriangle } from "lucide-react";

const AVATARS = ["⚡", "🔥", "🦊", "👾", "🚀", "🎧", "🧠", "🛡️"];

interface MisResult {
  matched: boolean;
  sectionId?: string;
  sectionDisplayName?: string;
  program?: "B.Tech" | "M.Tech";
  academicYearLabel?: string;
  semesterNumber?: number;
  branchCode?: string;
  labGroup?: string | null;
  labGroupLabel?: string | null;
  message: string;
  availableSections: Array<{
    id: string;
    displayName: string;
    program: "B.Tech" | "M.Tech";
    academicYearLabel: string;
    semesterNumber: number;
    branchCode: string;
    sectionCode: string;
    misDisplay: string;
    labGroups: Array<{ code: string; label: string; misDisplay: string }>;
  }>;
}

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [misNumber, setMisNumber] = useState("");
  const [program, setProgram] = useState<"B.Tech" | "M.Tech">("B.Tech");
  const [academicYearLabel, setAcademicYearLabel] = useState("2nd Year");
  const [semesterNumber, setSemesterNumber] = useState(3);
  const [branchCode, setBranchCode] = useState("CSE");
  const [sectionId, setSectionId] = useState("sem3-cse-a");
  const [labGroupCode, setLabGroupCode] = useState<string>("G1");
  const [avatarUrl, setAvatarUrl] = useState("⚡");

  const [misResult, setMisResult] = useState<MisResult | null>(null);
  const [reviewedMatch, setReviewedMatch] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/mis-lookup?mis=${encodeURIComponent(misNumber)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((data: MisResult) => {
        setMisResult(data);
        if (data.matched && data.sectionId) {
          setProgram(data.program || "B.Tech");
          setAcademicYearLabel(data.academicYearLabel || "1st Year");
          setSemesterNumber(data.semesterNumber || 1);
          setBranchCode(data.branchCode || "CSE");
          setSectionId(data.sectionId);
          setLabGroupCode(data.labGroup || "");
          setReviewedMatch(false);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [misNumber]);

  const sectionsList = misResult?.availableSections || [];
  const filteredSections = sectionsList.filter(
    (s) =>
      s.program === program &&
      s.semesterNumber === semesterNumber &&
      (semesterNumber === 1 && program === "B.Tech" ? true : s.branchCode === branchCode)
  );
  const activeSection = sectionsList.find((s) => s.id === sectionId);

  const handleYearChange = (val: string) => {
    setAcademicYearLabel(val);
    if (val === "1st Year") {
      setProgram("B.Tech");
      setSemesterNumber(1);
    } else if (val === "2nd Year") {
      setProgram("B.Tech");
      setSemesterNumber(3);
    } else if (val === "3rd Year") {
      setProgram("B.Tech");
      setSemesterNumber(5);
    } else if (val === "4th Year") {
      setProgram("B.Tech");
      setSemesterNumber(7);
    } else {
      setProgram("M.Tech");
      setSemesterNumber(1);
    }
  };

  useEffect(() => {
    if (filteredSections.length > 0 && !filteredSections.some((s) => s.id === sectionId)) {
      setSectionId(filteredSections[0].id);
      setLabGroupCode(filteredSections[0].labGroups[0]?.code || "");
    }
  }, [filteredSections, sectionId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (misResult?.matched && !reviewedMatch) {
      setError("Please review and confirm your matched section & lab group before continuing.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          password,
          misNumber,
          program,
          academicYearLabel,
          semesterNumber,
          branchCode,
          sectionId,
          labGroupCode: labGroupCode || null,
          avatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        setSubmitting(false);
        return;
      }
      router.push(data.nextStep || "/payment");
    } catch {
      setError("Network error while creating account.");
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07070B] py-10 px-4 flex items-center justify-center">
      <div className="w-full max-w-2xl glass-card p-6 sm:p-8 neon-border-glow space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-display font-black text-xl neon-gradient-text">
            BUNK&apos;D • IIIT Pune
          </Link>
          <Link href="/login" className="text-xs text-purple-300 hover:underline">
            Already registered? Sign in
          </Link>
        </div>

        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-black">Claim Your Student Seat</h1>
          <p className="text-sm text-slate-400 mt-1">
            Enter your 9-digit IIIT Pune MIS number to auto-match your official timetable & lab batch.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-300">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[#9D4EDD]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">College Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="112515018@iiitp.ac.in"
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[#9D4EDD]"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-300">Password (min 8 chars)</label>
              <input
                required
                minLength={8}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[#9D4EDD]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">9-Digit MIS Number</label>
              <input
                required
                pattern="\d{9}"
                maxLength={9}
                value={misNumber}
                onChange={(e) => setMisNumber(e.target.value.replace(/\D/g, ""))}
                placeholder="112515018"
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm font-mono focus:outline-none focus:border-[#00F5A0]"
              />
            </div>
          </div>

          {/* MIS Lookup Banner */}
          {misNumber.length === 9 && misResult && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                misResult.matched
                  ? "bg-[#00F5A0]/10 border-[#00F5A0]/35 text-emerald-200"
                  : "bg-amber-500/10 border-amber-500/35 text-amber-200"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="w-4 h-4 shrink-0" />
                {misResult.message}
              </div>
              {misResult.matched && (
                <label className="flex items-center gap-2 cursor-pointer text-white">
                  <input
                    type="checkbox"
                    checked={reviewedMatch}
                    onChange={(e) => setReviewedMatch(e.target.checked)}
                    className="rounded border-white/30 accent-[#00F5A0]"
                  />
                  I reviewed my assigned section ({misResult.sectionDisplayName})
                  {misResult.labGroup ? ` & lab group (${misResult.labGroup})` : ""} and confirm it&apos;s accurate.
                </label>
              )}
            </div>
          )}

          {/* Academic Selectors */}
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-300">Academic Year</label>
              <select
                value={academicYearLabel}
                onChange={(e) => handleYearChange(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#13131F] border border-white/10 text-sm"
              >
                <option value="1st Year">1st Year (Sem 1 / 2)</option>
                <option value="2nd Year">2nd Year (Sem 3 / 4)</option>
                <option value="3rd Year">3rd Year (Sem 5 / 6)</option>
                <option value="4th Year">4th Year (Sem 7 / 8)</option>
                <option value="M.Tech">M.Tech (Sem 1 / 2)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Semester</label>
              <select
                value={semesterNumber}
                onChange={(e) => setSemesterNumber(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#13131F] border border-white/10 text-sm"
              >
                {academicYearLabel === "1st Year" && (
                  <>
                    <option value={1}>Semester 1</option>
                    <option value={2}>Semester 2</option>
                  </>
                )}
                {academicYearLabel === "2nd Year" && (
                  <>
                    <option value={3}>Semester 3</option>
                    <option value={4}>Semester 4</option>
                  </>
                )}
                {academicYearLabel === "3rd Year" && (
                  <>
                    <option value={5}>Semester 5</option>
                    <option value={6}>Semester 6</option>
                  </>
                )}
                {academicYearLabel === "4th Year" && (
                  <>
                    <option value={7}>Semester 7</option>
                    <option value={8}>Semester 8</option>
                  </>
                )}
                {academicYearLabel === "M.Tech" && (
                  <>
                    <option value={1}>M.Tech Sem 1</option>
                    <option value={2}>M.Tech Sem 2</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Branch</label>
              <select
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#13131F] border border-white/10 text-sm"
              >
                <option value="CSE">CSE</option>
                <option value="ECE">ECE</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-300">Section</label>
              <select
                value={sectionId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSectionId(nextId);
                  const found = sectionsList.find((s) => s.id === nextId);
                  setLabGroupCode(found?.labGroups[0]?.code || "");
                }}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#13131F] border border-white/10 text-sm"
              >
                {(filteredSections.length > 0 ? filteredSections : sectionsList).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.displayName} ({s.misDisplay})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Lab Group / Batch</label>
              <select
                value={labGroupCode}
                onChange={(e) => setLabGroupCode(e.target.value)}
                disabled={!activeSection || activeSection.labGroups.length === 0}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#13131F] border border-white/10 text-sm disabled:opacity-50"
              >
                {activeSection && activeSection.labGroups.length > 0 ? (
                  activeSection.labGroups.map((lg) => (
                    <option key={lg.code} value={lg.code}>
                      {lg.label} ({lg.misDisplay})
                    </option>
                  ))
                ) : (
                  <option value="">No separate lab batch</option>
                )}
              </select>
            </div>
          </div>

          {/* Avatar Picker */}
          <div>
            <label className="text-xs font-semibold text-slate-300">Choose Your Vibe Avatar</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {AVATARS.map((av) => (
                <button
                  type="button"
                  key={av}
                  onClick={() => setAvatarUrl(av)}
                  className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center border transition ${
                    avatarUrl === av
                      ? "bg-[#9D4EDD]/30 border-[#00F5A0] scale-105"
                      : "bg-white/5 border-white/10 hover:bg-white/10"
                  }`}
                >
                  {av}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl font-display font-bold bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black hover:opacity-95 transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? "Creating your profile..." : "Continue to ₹26 Activation"}
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-[11px] text-center text-slate-500 flex items-center justify-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#00F5A0]" />
            MIS numbers are strictly private and never exposed on public leaderboards.
          </p>
        </form>
      </div>
    </div>
  );
}

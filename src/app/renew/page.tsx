"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Archive, CheckCircle2, FileUp, RefreshCw } from "lucide-react";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface SemesterRow {
  id: string;
  academic_year: string;
  program: string;
  semester_number: number;
  name: string;
  start_date: string;
  end_date: string;
  price_paise: number;
}

interface StatusPayload {
  studentName: string;
  studentEmail: string;
  misNumber: string;
  currentSemester: SemesterRow | null;
  nextSemester: SemesterRow | null;
  accessStatus: string;
  accessRecord: { access_end: string } | null;
  accessPriceInr: number;
  allSemesters: SemesterRow[];
  paymentHistory: Array<{
    id: string;
    semester_id: string;
    semester_name?: string;
    utr_reference: string;
    amount_paise: number;
    payment_status: string;
    submitted_at: string;
    verified_at: string | null;
  }>;
}

export default function RenewPage() {
  const router = useRouter();
  const auth = useBunkdAuth();
  const [data, setData] = useState<StatusPayload | null>(null);
  const [targetSemesterId, setTargetSemesterId] = useState<string>("");
  const [showForm, setShowForm] = useState(false);
  const [utrReference, setUtrReference] = useState("");
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const res = await fetch("/api/payments/status", { cache: "no-store" });
    if (res.ok) {
      const d: StatusPayload = await res.json();
      setData(d);
      const defaultNext = d.nextSemester?.id || d.currentSemester?.id || "";
      setTargetSemesterId((prev) => prev || defaultNext);
    }
  };

  useEffect(() => {
    if (!auth.loading && !auth.authenticated) {
      router.replace("/login");
      return;
    }
    if (!auth.loading && auth.authenticated) {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.loading, auth.authenticated]);

  const selectedSem = data?.allSemesters.find((s) => s.id === targetSemesterId) || data?.nextSemester;
  const priceInr = selectedSem ? Math.round(selectedSem.price_paise / 100) : data?.accessPriceInr || 26;

  const alreadyApprovedForTarget = data?.paymentHistory.some(
    (p) => p.semester_id === targetSemesterId && p.payment_status === "APPROVED"
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          semesterId: targetSemesterId,
          semesterNumber: selectedSem?.semester_number,
          utrReference,
          paidAt: new Date(paidAt).toISOString(),
          paymentScreenshot: screenshotDataUrl,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Renewal submission failed");
        setSubmitting(false);
        return;
      }
      setMessage(d.message);
      setSubmitting(false);
      await load();
    } catch {
      setError("Network error submitting renewal.");
      setSubmitting(false);
    }
  };

  if (auth.loading || !data) {
    return <div className="min-h-screen bg-[#07070B] flex items-center justify-center text-slate-400">Loading renewal portal...</div>;
  }

  return (
    <div className="min-h-screen bg-[#07070B] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-4xl glass-card p-6 sm:p-8 neon-border-glow space-y-6">
        {/* Expiry Header */}
        <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-rose-300">
              {data.accessStatus === "EXPIRED" ? "Semester Pass Ended" : "Semester Renewal"}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-white mt-1">
              YOUR SEMESTER PASS HAS EXPIRED.
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Your attendance history is safe. Renew for ₹{priceInr} to unlock the next semester.
            </p>
          </div>
          {!showForm && (
            <button
              onClick={() => setShowForm(true)}
              className="px-6 py-3.5 rounded-xl font-display font-bold text-sm bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black shrink-0 shadow-glow"
            >
              PAY ₹{priceInr} &amp; RENEW
            </button>
          )}
        </div>

        {/* Current & Next Semester Info */}
        <div className="grid sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-slate-400">Current / Previous Semester</div>
            <div className="font-display font-bold text-lg mt-1">{data.currentSemester?.name}</div>
            <div className="text-rose-300 mt-0.5">Ended: {data.currentSemester?.end_date}</div>
          </div>
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-slate-400">Next Semester</div>
            <select
              value={targetSemesterId}
              onChange={(e) => setTargetSemesterId(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-xl bg-[#13131F] border border-white/15 font-bold"
            >
              {data.allSemesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.start_date} → {s.end_date})
                </option>
              ))}
            </select>
          </div>
          <div className="p-4 rounded-2xl bg-[#00F5A0]/10 border border-[#00F5A0]/30">
            <div className="text-emerald-200">Renewal Price</div>
            <div className="font-display text-3xl font-black text-[#00F5A0] mt-1">₹{priceInr}</div>
            <div className="text-emerald-200/80 mt-0.5">Valid until {selectedSem?.end_date}</div>
          </div>
        </div>

        {/* Renewal Payment Flow */}
        {showForm && (
          <div className="grid lg:grid-cols-12 gap-6 items-start pt-2 border-t border-white/10">
            <div className="lg:col-span-5 p-4 rounded-2xl bg-white text-slate-900 text-center space-y-2">
              <div className="text-xs font-bold uppercase text-slate-600">Scan Google Pay UPI QR</div>
              <img
                src="/images/gpay-qr.jpg"
                alt="Google Pay UPI QR Code"
                className="w-full max-w-[260px] h-auto mx-auto object-contain rounded-xl"
              />
              <div className="text-xs font-semibold text-amber-800 bg-amber-100 rounded-lg px-2 py-1">
                Manually enter <strong>₹{priceInr}</strong> in your UPI app.
              </div>
            </div>

            <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-3 p-5 rounded-2xl bg-[#0B0B13] border border-white/10 text-xs">
              <h2 className="font-display font-bold text-base">
                Submit Renewal UTR for {selectedSem?.name}
              </h2>

              {alreadyApprovedForTarget && (
                <div className="p-3 rounded-xl bg-[#00F5A0]/15 text-[#00F5A0] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> You already have an approved payment for {selectedSem?.name}!
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/15 text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" /> {error}
                </div>
              )}

              {message && (
                <div className="p-3 rounded-xl bg-amber-500/15 text-amber-200 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin" /> {message}
                </div>
              )}

              <div>
                <label className="text-slate-300 font-semibold">UPI UTR / Transaction Reference *</label>
                <input
                  required
                  minLength={8}
                  value={utrReference}
                  onChange={(e) => setUtrReference(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))}
                  placeholder="Enter UTR number"
                  className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/15 font-mono text-sm"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold">Payment Date & Time</label>
                <input
                  type="datetime-local"
                  required
                  value={paidAt}
                  onChange={(e) => setPaidAt(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/15"
                />
              </div>

              <label className="cursor-pointer flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white/5 border border-dashed border-white/20">
                <FileUp className="w-4 h-4 text-purple-300" />
                <span>Optional Payment Screenshot</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => setScreenshotDataUrl(String(r.result || ""));
                    r.readAsDataURL(f);
                  }}
                  className="hidden"
                />
              </label>

              <button
                type="submit"
                disabled={submitting || Boolean(alreadyApprovedForTarget)}
                className="w-full py-3 rounded-xl font-display font-bold bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black disabled:opacity-50"
              >
                {submitting ? "Submitting..." : `PAY ₹${priceInr} & RENEW`}
              </button>
            </form>
          </div>
        )}

        {/* Previous Payment History & Attendance Preservation */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-300 flex items-center gap-1.5">
              <Archive className="w-4 h-4 text-[#00F5A0]" /> Previous Payment History (Historical Attendance Preserved)
            </span>
            <Link href="/login" className="text-purple-300 hover:underline">
              Switch account
            </Link>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
            {data.paymentHistory.map((p) => (
              <div key={p.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex justify-between items-center">
                <div>
                  <div className="font-semibold">{p.semester_name || p.semester_id}</div>
                  <div className="font-mono text-[11px] text-slate-400">UTR: {p.utr_reference}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold">₹{Math.round(p.amount_paise / 100)}</div>
                  <div
                    className={`text-[10px] font-bold ${
                      p.payment_status === "APPROVED"
                        ? "text-[#00F5A0]"
                        : p.payment_status === "PENDING_VERIFICATION"
                        ? "text-amber-300"
                        : "text-rose-300"
                    }`}
                  >
                    {p.payment_status}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

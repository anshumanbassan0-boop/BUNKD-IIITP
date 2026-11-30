"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileUp,
  Info,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";
import { fireBunkConfetti } from "@/components/AnimatedCounter";
import { formatUtcIsoInIst } from "@/lib/semester-dates";

interface StatusPayload {
  studentName: string;
  studentEmail: string;
  misNumber: string;
  program: "B.Tech" | "M.Tech";
  currentSemester: {
    id: string;
    name: string;
    academic_year: string;
    semester_number: number;
    start_date: string;
    end_date: string;
    price_paise: number;
  } | null;
  accessStatus: "ACTIVE" | "PENDING_VERIFICATION" | "REJECTED" | "EXPIRED" | "UPCOMING" | "UNPAID";
  hasActiveAccess: boolean;
  latestPayment: {
    id: string;
    utr_reference: string;
    amount_paise: number;
    payment_status: string;
    submitted_at: string;
    verified_at: string | null;
    rejection_reason: string | null;
  } | null;
  accessRecord: {
    access_start: string;
    access_end: string;
    status: string;
  } | null;
  accessPriceInr: number;
}

export default function PaymentPage() {
  const router = useRouter();
  const auth = useBunkdAuth();
  const [statusData, setStatusData] = useState<StatusPayload | null>(null);
  const [utrReference, setUtrReference] = useState("");
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [screenshotName, setScreenshotName] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successNote, setSuccessNote] = useState("");

  const fetchStatus = async () => {
    const res = await fetch("/api/payments/status", { cache: "no-store" });
    if (res.ok) {
      const d: StatusPayload = await res.json();
      setStatusData(d);
      if (d.accessStatus === "EXPIRED") {
        router.replace("/renew");
      }
      if (d.accessStatus === "ACTIVE") {
        fireBunkConfetti();
      }
    }
  };

  useEffect(() => {
    if (!auth.loading && !auth.authenticated) {
      router.replace("/login");
      return;
    }
    if (!auth.loading && auth.authenticated) {
      fetchStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.loading, auth.authenticated]);

  // Poll backend only while PENDING_VERIFICATION; stop automatically once APPROVED or REJECTED
  useEffect(() => {
    if (statusData?.accessStatus !== "PENDING_VERIFICATION") return;
    const interval = setInterval(() => {
      fetchStatus();
    }, 8000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusData?.accessStatus]);

  const handleScreenshot = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setError("Screenshot must be under 1.5 MB.");
      return;
    }
    setScreenshotName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setScreenshotDataUrl(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessNote("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          semesterId: statusData?.currentSemester?.id,
          semesterNumber: statusData?.currentSemester?.semester_number,
          utrReference,
          paidAt: new Date(paidAt).toISOString(),
          paymentScreenshot: screenshotDataUrl,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Could not submit payment reference.");
        setSubmitting(false);
        return;
      }
      setSuccessNote(d.message);
      setSubmitting(false);
      await fetchStatus();
    } catch {
      setError("Network error submitting payment.");
      setSubmitting(false);
    }
  };

  if (auth.loading || !statusData) {
    return (
      <div className="min-h-screen bg-[#07070B] flex items-center justify-center text-slate-400 text-sm">
        Loading your Semester Pass checkout...
      </div>
    );
  }

  const priceInr = statusData.accessPriceInr || 26;

  // Approved Success Screen (ONLY rendered after backend admin approval)
  if (statusData.accessStatus === "ACTIVE" && statusData.latestPayment?.payment_status === "APPROVED") {
    return (
      <div className="min-h-screen bg-[#07070B] px-4 py-12 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-lg glass-card p-7 sm:p-9 neon-border-glow text-center space-y-5"
        >
          <div className="w-16 h-16 rounded-full bg-[#00F5A0]/20 border border-[#00F5A0]/50 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9 text-[#00F5A0]" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-3xl sm:text-4xl font-black neon-gradient-text">
              YOU&apos;RE IN, BRO!
            </h1>
            <p className="text-sm text-slate-300">Your ₹{priceInr} payment has been verified.</p>
          </div>

          <div className="p-4 rounded-2xl bg-[#0B0B13] border border-white/10 text-left text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400">Student Name</span>
              <span className="font-semibold text-white">{statusData.studentName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Semester</span>
              <span className="font-semibold text-purple-300">
                {statusData.currentSemester?.name} ({statusData.currentSemester?.academic_year})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Transaction Reference (UTR)</span>
              <span className="font-mono text-[#00F5A0]">{statusData.latestPayment.utr_reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Payment Amount</span>
              <span className="font-bold text-white">₹{Math.round(statusData.latestPayment.amount_paise / 100)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Verified At</span>
              <span>{formatUtcIsoInIst(statusData.latestPayment.verified_at)} IST</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Access Expiry Date</span>
              <span className="text-amber-300 font-semibold">
                {statusData.currentSemester?.end_date} (11:59 PM IST)
              </span>
            </div>
          </div>

          <button
            onClick={() => router.push("/dashboard")}
            className="w-full py-3.5 rounded-xl font-display font-bold text-base bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black shadow-glow hover:opacity-95 transition"
          >
            ENTER BUNK&apos;D →
          </button>
        </motion.div>
      </div>
    );
  }

  // Upcoming Semester Approved (before semester start date)
  if (statusData.accessStatus === "UPCOMING" && statusData.accessRecord) {
    return (
      <div className="min-h-screen bg-[#07070B] px-4 py-12 flex items-center justify-center">
        <div className="w-full max-w-lg glass-card p-7 text-center space-y-4">
          <Clock className="w-10 h-10 text-purple-300 mx-auto" />
          <h1 className="font-display text-2xl font-black">Payment Verified — Starts Soon</h1>
          <p className="text-sm text-slate-300">
            Your ₹{priceInr} pass for {statusData.currentSemester?.name} is approved! Access automatically begins on{" "}
            <span className="text-[#00F5A0] font-bold">{statusData.currentSemester?.start_date}</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07070B] px-4 py-10 flex items-center justify-center relative overflow-hidden">
      <div className="pointer-events-none absolute -top-32 left-1/3 w-96 h-96 bg-[#9D4EDD]/20 blur-[140px] rounded-full" />

      <div className="w-full max-w-4xl glass-card p-6 sm:p-8 neon-border-glow space-y-6 relative z-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#00F5A0]">
              Your Semester Pass — ₹{priceInr}
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-black mt-1">
              UNLOCK YOUR BUNK&apos;D PASS
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Money follows brother. Attendance follows nobody.
            </p>
          </div>
          <div className="px-4 py-2 rounded-2xl bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-right">
            <div className="text-[10px] uppercase tracking-widest text-emerald-200">Fixed Pass Price</div>
            <div className="font-display text-2xl font-black text-[#00F5A0]">₹{priceInr} ONLY</div>
          </div>
        </div>

        {/* Pending Verification Banner */}
        {statusData.accessStatus === "PENDING_VERIFICATION" && statusData.latestPayment ? (
          <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-4">
            <div className="flex items-start gap-3">
              <RefreshCw className="w-6 h-6 text-amber-300 animate-spin shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-xl font-bold text-amber-200">
                  Payment submitted successfully!
                </h2>
                <p className="text-sm text-slate-200 mt-1">
                  Your payment is being verified. Your BUNK&apos;D access will unlock after confirmation.
                </p>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-black/30 border border-white/10 text-xs grid sm:grid-cols-3 gap-2">
              <div>
                <span className="text-slate-400 block">Submitted UTR</span>
                <span className="font-mono font-bold text-white">{statusData.latestPayment.utr_reference}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Semester</span>
                <span className="font-semibold text-purple-300">{statusData.currentSemester?.name}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Status</span>
                <span className="font-bold text-amber-300">PENDING_VERIFICATION</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>Auto-checking status every 8 seconds. Admin verifies against Google Pay records.</span>
              <button
                type="button"
                onClick={fetchStatus}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-semibold hover:bg-white/15"
              >
                Check Status Now
              </button>
            </div>
          </div>
        ) : (
          <>
            {statusData.accessStatus === "REJECTED" && statusData.latestPayment && (
              <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5">
                <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Previous submission ({statusData.latestPayment.utr_reference}) was rejected</div>
                  <div className="mt-0.5">Reason: {statusData.latestPayment.rejection_reason || "Transaction not found in GPay records."}</div>
                </div>
              </div>
            )}

            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Left: Exact Original Google Pay QR Image + Instructions */}
              <div className="lg:col-span-5 space-y-4">
                <div className="p-4 rounded-2xl bg-white text-slate-900 text-center space-y-2 shadow-glow">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Official Google Pay UPI QR
                  </div>
                  {/* Exact uploaded Google Pay QR preserved uncropped & undistorted */}
                  <img
                    src="/images/gpay-qr.jpg"
                    alt="Google Pay UPI QR Code for BUNK'D ₹26 Semester Pass"
                    className="w-full max-w-[300px] h-auto mx-auto object-contain rounded-xl"
                  />
                  <div className="text-xs font-semibold text-amber-700 bg-amber-100 rounded-lg px-2.5 py-1.5">
                    Static UPI QR — Please manually enter <strong>₹{priceInr}</strong> in your UPI app before paying.
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2 text-xs text-slate-300">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-[#00F5A0]" /> How to Pay & Unlock
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-slate-300">
                    <li>Open Google Pay, PhonePe or another supported UPI app.</li>
                    <li>Scan the displayed QR code above.</li>
                    <li>Manually enter and pay <strong>₹{priceInr}</strong> to the displayed recipient.</li>
                    <li>Copy your 12-digit UPI transaction reference / UTR.</li>
                    <li>Submit your payment details in the form.</li>
                    <li>Wait for administrator verification against GPay records.</li>
                    <li>Once approved, your BUNK&apos;D semester pass unlocks automatically.</li>
                  </ol>
                </div>
              </div>

              {/* Right: Student UTR Submission Form */}
              <form onSubmit={handleSubmitUtr} className="lg:col-span-7 space-y-4 p-5 rounded-2xl bg-[#0B0B13] border border-white/10">
                <h2 className="font-display font-bold text-lg">Submit UPI Transaction Details</h2>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {error}
                  </div>
                )}

                {successNote && (
                  <div className="p-3 rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-[#00F5A0] text-xs">
                    {successNote}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-slate-400 font-semibold">Student Name</label>
                    <input
                      readOnly
                      value={statusData.studentName}
                      className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 font-semibold">Student Email</label>
                    <input
                      readOnly
                      value={statusData.studentEmail}
                      className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 font-semibold">MIS Number</label>
                    <input
                      readOnly
                      value={statusData.misNumber}
                      className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 font-mono text-slate-300"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 font-semibold">Selected Semester</label>
                    <input
                      readOnly
                      value={
                        statusData.currentSemester
                          ? `${statusData.currentSemester.name} (Ends ${statusData.currentSemester.end_date})`
                          : "Semester 1"
                      }
                      className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-purple-200 font-semibold"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-slate-400 font-semibold">Payment Amount (Fixed)</label>
                    <input
                      readOnly
                      value={`₹${priceInr} INR`}
                      className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#00F5A0]/10 border border-[#00F5A0]/40 text-[#00F5A0] font-display font-black"
                    />
                  </div>
                  <div>
                    <label className="text-slate-300 font-semibold">Payment Date & Time</label>
                    <input
                      type="datetime-local"
                      required
                      value={paidAt}
                      onChange={(e) => setPaidAt(e.target.value)}
                      className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white"
                    />
                  </div>
                </div>

                <div className="text-xs">
                  <label className="text-slate-300 font-semibold">UPI Transaction Reference / UTR *</label>
                  <input
                    required
                    minLength={8}
                    maxLength={40}
                    value={utrReference}
                    onChange={(e) => setUtrReference(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))}
                    placeholder="e.g. 633219847512"
                    className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 font-mono text-sm focus:outline-none focus:border-[#00F5A0]"
                  />
                </div>

                <div className="text-xs">
                  <label className="text-slate-300 font-semibold block mb-1">
                    Optional Payment Screenshot (PNG / JPG)
                  </label>
                  <label className="cursor-pointer flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/5 border border-dashed border-white/20 hover:border-purple-400">
                    <span className="flex items-center gap-2 text-slate-300">
                      <FileUp className="w-4 h-4 text-purple-300" />
                      {screenshotName || "Attach UPI receipt screenshot (optional)"}
                    </span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleScreenshot} className="hidden" />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl font-display font-bold text-sm bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black shadow-glow hover:opacity-95 transition disabled:opacity-60"
                >
                  {submitting ? "Submitting UTR..." : `Submit ₹${priceInr} Payment for Admin Verification`}
                </button>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#00F5A0]" /> Duplicate UTRs are blocked automatically.
                  </span>
                  <Link href="/login" className="text-purple-300 hover:underline">
                    Switch account
                  </Link>
                </div>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

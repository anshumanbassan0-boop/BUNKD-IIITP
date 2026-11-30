"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Shield, User } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Password reset modal state
  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetInfo, setResetInfo] = useState("");

  const submitLogin = async (loginEmail: string, loginPassword: string) => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        setLoading(false);
        return;
      }
      router.push(data.nextStep || "/dashboard");
    } catch {
      setError("Network error while logging in.");
      setLoading(false);
    }
  };

  const handleRequestReset = async () => {
    setResetInfo("");
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: resetEmail }),
    });
    const data = await res.json();
    if (data.resetToken) {
      setResetToken(data.resetToken);
    }
    setResetInfo(data.message || data.error || "Check response");
  };

  const handleConfirmReset = async () => {
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resetToken, newPassword }),
    });
    const data = await res.json();
    setResetInfo(data.message || data.error);
    if (res.ok) {
      setTimeout(() => setResetMode(false), 1200);
    }
  };

  return (
    <div className="min-h-screen bg-[#07070B] px-4 py-12 flex items-center justify-center">
      <div className="w-full max-w-md glass-card p-6 sm:p-8 neon-border-glow space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-display font-black text-xl neon-gradient-text">
            BUNK&apos;D
          </Link>
          <Link href="/register" className="text-xs text-purple-300 hover:underline">
            New here? Register
          </Link>
        </div>

        {!resetMode ? (
          <>
            <div>
              <h1 className="font-display text-2xl font-black">Welcome Back, Survivor</h1>
              <p className="text-xs text-slate-400 mt-1">
                Sign in to check today&apos;s classes and how many bunks you have left.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">
                {error}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitLogin(email, password);
              }}
              className="space-y-4"
            >
              <div>
                <label className="text-xs font-semibold text-slate-300">College Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aarav.sharma@iiitp.ac.in"
                  className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[#9D4EDD]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300">Password</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-[#9D4EDD]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setResetMode(true)}
                  className="text-xs text-purple-300 hover:underline flex items-center gap-1"
                >
                  <KeyRound className="w-3 h-3" /> Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl font-display font-bold bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black hover:opacity-95 transition flex items-center justify-center gap-2"
              >
                {loading ? "Signing in..." : "Sign In"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Quick Demo Logins */}
            <div className="pt-4 border-t border-white/10 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Quick Demo Accounts (Seeded Sample Data)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => submitLogin("aarav.sharma@iiitp.ac.in", "Demo@1234")}
                  className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <User className="w-3.5 h-3.5 text-[#00F5A0]" /> Demo Student
                </button>
                <button
                  type="button"
                  onClick={() => submitLogin("admin@iiitp.ac.in", "Admin@Bunkd2026")}
                  className="px-3 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5"
                >
                  <Shield className="w-3.5 h-3.5" /> Demo Admin
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold">Reset Password</h2>
            {resetInfo && (
              <div className="p-3 rounded-xl bg-purple-500/15 border border-purple-500/30 text-xs text-purple-200">
                {resetInfo}
              </div>
            )}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">Account Email</label>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="your@iiitp.ac.in"
                  className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                />
                <button
                  type="button"
                  onClick={handleRequestReset}
                  className="px-3 py-2 rounded-xl bg-[#9D4EDD] text-xs font-bold text-white"
                >
                  Get Token
                </button>
              </div>
            </div>
            {resetToken && (
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div>
                  <label className="text-xs font-semibold text-slate-300">Reset Token</label>
                  <input
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300">New Password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="w-full py-2.5 rounded-xl bg-[#00F5A0] text-black font-bold text-sm"
                >
                  Confirm New Password
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setResetMode(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              ← Back to login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

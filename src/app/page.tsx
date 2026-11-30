"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";

const FAQS = [
  {
    q: "Is BUNK'D an official IIIT Pune portal?",
    a: "No. BUNK'D is an unofficial, student-built productivity platform tailored for IIIT Pune's Odd Semester AY 2026-27 timetable. Always verify exam eligibility with the official Academic Section.",
  },
  {
    q: "Why ₹26 per semester?",
    a: "₹26 keeps BUNK'D ad-free, pays for cloud database + push notifications, and unlocks your full semester pass until the configured semester end date.",
  },
  {
    q: "How does payment verification work?",
    a: "Scan the official Google Pay UPI QR, pay ₹26, and submit your UPI UTR reference. An administrator verifies the transaction against Google Pay records and unlocks your semester pass.",
  },
  {
    q: "Does it track Theory and Lab attendance separately?",
    a: "Yes! Theory, Practical/Lab, and Tutorial sessions are tracked independently per subject and lab group (G1–G17, GE7–GE8) so your lab bunks never distort theory numbers.",
  },
  {
    q: "What happens when the semester ends?",
    a: "Your semester pass expires automatically at the configured semester end date. All your historical attendance records stay safely archived, and you can renew for ₹26 for the next semester.",
  },
];

export default function LandingPage() {
  const [demoAttended, setDemoAttended] = useState(18);
  const [demoMissed, setDemoMissed] = useState(4);
  const demoTotal = demoAttended + demoMissed;
  const demoPct = demoTotal === 0 ? 100 : (demoAttended / demoTotal) * 100;
  const demoSafeBunks = Math.max(0, Math.floor(demoAttended / 0.75 - demoTotal));
  const demoRecovery = Math.max(0, Math.ceil((0.75 * demoTotal - demoAttended) / 0.25));

  return (
    <div className="min-h-screen bg-[#07070B] text-white relative overflow-hidden">
      {/* Ambient Neon Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-[#9D4EDD]/20 blur-[140px]" />
        <div className="absolute top-1/3 -right-40 w-[480px] h-[480px] rounded-full bg-[#00F5A0]/15 blur-[140px]" />
      </div>

      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07070B]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9D4EDD] to-[#00F5A0] flex items-center justify-center font-display font-black text-black text-lg">
              B&apos;
            </div>
            <div>
              <span className="font-display font-bold text-lg tracking-tight">BUNK&apos;D</span>
              <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                IIIT Pune
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 transition"
            >
              Login
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black hover:opacity-90 transition shadow-glow"
            >
              Get Started — ₹26
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-20 lg:pt-20">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-[#00F5A0]">
              <Zap className="w-3.5 h-3.5" />
              ODD SEM AY 2026–27 • YOUR SEMESTER PASS — ₹26
            </div>

            <h1 className="font-display text-4xl sm:text-6xl font-black tracking-tight leading-[1.03]">
              YOUR ATTENDANCE.{" "}
              <span className="neon-gradient-text">YOUR BUSINESS.</span>
            </h1>

            <p className="text-lg sm:text-xl text-slate-300 max-w-xl">
              Track lectures. Calculate bunks. Compete with your friends. Survive the semester.
            </p>

            <p className="text-sm font-medium text-purple-300/90">
              &ldquo;BUNK&apos;D — Attend smart. Bunk responsibly.&rdquo; • Money follows brother. Attendance follows nobody.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/register"
                className="px-6 py-3.5 rounded-2xl font-display font-bold text-base bg-gradient-to-r from-[#9D4EDD] via-[#B5179E] to-[#00F5A0] text-white shadow-glow hover:scale-[1.02] transition flex items-center gap-2"
              >
                GET STARTED — ₹26
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#features"
                className="px-6 py-3.5 rounded-2xl font-semibold text-base bg-white/5 border border-white/15 hover:bg-white/10 transition"
              >
                Explore Features
              </a>
            </div>

            <div className="flex flex-wrap gap-6 pt-4 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00F5A0]" /> B.Tech Sem 1–8 + M.Tech
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00F5A0]" /> Lab Group G1–G17 Auto-Match
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00F5A0]" /> Exact 75% Bunk Math
              </span>
            </div>
          </motion.div>

          {/* Interactive Live Demo Preview */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-6 space-y-4"
          >
            <div className="glass-card p-6 neon-border-glow space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30">
                  Interactive Demo Preview (Sample Data)
                </span>
                <span className="text-xs text-slate-400">3rd Sem CSE • Sec A • G1</span>
              </div>

              {/* Interactive Bunk Simulator Preview */}
              <div className="p-4 rounded-2xl bg-[#090910] border border-white/10 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-400">CPCP • Theory</div>
                    <div className="text-3xl font-display font-black">
                      <span className={demoPct >= 75 ? "text-[#00F5A0]" : "text-[#FF3B5C]"}>
                        {demoPct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-400">
                      {demoAttended} Attended / {demoMissed} Missed
                    </div>
                    <div className="text-sm font-bold text-purple-300 mt-1">
                      {demoPct >= 75
                        ? `Can safely bunk ${demoSafeBunks} class${demoSafeBunks === 1 ? "" : "es"}`
                        : `Attend next ${demoRecovery} classes`}
                    </div>
                  </div>
                </div>

                <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      demoPct >= 75
                        ? "bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0]"
                        : "bg-[#FF3B5C]"
                    }`}
                    style={{ width: `${Math.min(100, demoPct)}%` }}
                  />
                </div>

                <div className="text-xs italic text-slate-300">
                  {demoPct >= 85
                    ? `"You can miss ${demoSafeBunks} more classes. Don't get greedy."`
                    : demoPct >= 75
                    ? `"75% is not a suggestion. One more bunk? Are you sure?"`
                    : `"Bro, your attendance is fighting for its life."`}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => setDemoAttended((a) => a + 1)}
                    className="flex-1 py-2 rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-[#00F5A0] text-xs font-bold hover:bg-[#00F5A0]/25 transition"
                  >
                    + Mark Attended
                  </button>
                  <button
                    onClick={() => setDemoMissed((m) => m + 1)}
                    className="flex-1 py-2 rounded-xl bg-[#FF3B5C]/15 border border-[#FF3B5C]/40 text-[#FF3B5C] text-xs font-bold hover:bg-[#FF3B5C]/25 transition"
                  >
                    + Mark Missed
                  </button>
                  <button
                    onClick={() => {
                      setDemoAttended(18);
                      setDemoMissed(4);
                    }}
                    className="px-3 py-2 rounded-xl bg-white/5 text-xs text-slate-300 hover:bg-white/10"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Mini Timetable + Demo Leaderboard */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                  <div className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5" /> Today&apos;s Live Schedule
                  </div>
                  <div className="text-xs space-y-1.5">
                    <div className="flex justify-between items-center p-1.5 rounded-lg bg-[#00F5A0]/10 border border-[#00F5A0]/30">
                      <span className="font-semibold text-[#00F5A0]">DAA • LH06</span>
                      <span className="text-[10px] text-slate-300">10:30–11:30</span>
                    </div>
                    <div className="flex justify-between items-center p-1.5 rounded-lg bg-white/5">
                      <span>DAA Lab (G1) • CL4</span>
                      <span className="text-[10px] text-slate-400">15:30–17:30</span>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5" /> Demo Leaderboard
                  </div>
                  <div className="text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span>🥇 Diya K. (Demo)</span>
                      <span className="font-bold text-[#00F5A0]">94.74%</span>
                    </div>
                    <div className="flex justify-between">
                      <span>🥈 Aarav S. (Demo)</span>
                      <span className="font-bold text-purple-300">81.82%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-10">
        <div className="text-center space-y-2">
          <h2 className="font-display text-3xl sm:text-4xl font-black">Built for IIIT Pune Survival</h2>
          <p className="text-slate-400 max-w-2xl mx-auto text-sm">
            Every section, lab batch, room code, and subject from Odd Semester AY 2026–27 pre-structured.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: CalendarDays,
              title: "Personalized Timetable",
              desc: "All 18 PDF pages structured by MIS range & lab batch (G1–G17, GE7–GE8). Live class countdown + personal overrides.",
              accent: "text-[#00D9F5]",
            },
            {
              icon: Calculator,
              title: "How Many Can I Bunk?",
              desc: "Integer-safe floor(A/T - (A+M)) calculator + interactive 'What if I miss X classes?' Recharts simulator.",
              accent: "text-[#00F5A0]",
            },
            {
              icon: Flame,
              title: "Theory & Lab Separation",
              desc: "Never accidentally mash theory and lab percentages together. Full undo, audit trail & bulk corrections.",
              accent: "text-amber-400",
            },
            {
              icon: Trophy,
              title: "Campus Leaderboards",
              desc: "Overall, subject-wise, section, year & weekly podiums with fair tie rankings, badges, and opt-out privacy.",
              accent: "text-[#9D4EDD]",
            },
            {
              icon: Sparkles,
              title: "Monthly Wrapped",
              desc: "Spotify Wrapped-style monthly breakdown with your attendance personality & Instagram Story share cards.",
              accent: "text-pink-400",
            },
            {
              icon: ShieldCheck,
              title: "₹26 GPay UPI Pass",
              desc: "Scan official Google Pay UPI QR, submit your UTR, and unlock verified semester access until semester end.",
              accent: "text-[#00F5A0]",
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="glass-card p-6 space-y-3 hover:border-purple-400/40 transition">
                <Icon className={`w-7 h-7 ${f.accent}`} />
                <h3 className="font-display font-bold text-lg">{f.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pricing + FAQs */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-14 grid lg:grid-cols-2 gap-8 items-start">
        <div className="glass-card p-7 neon-border-glow space-y-5">
          <div className="text-xs font-bold uppercase tracking-widest text-[#00F5A0]">Your Semester Pass — ₹26</div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-5xl font-black">₹26</span>
            <span className="text-slate-400 text-sm">/ student / semester</span>
          </div>
          <p className="text-sm text-slate-300">
            &ldquo;Money follows brother. Attendance follows nobody.&rdquo; Scan the official Google Pay QR and unlock your semester pass.
          </p>
          <ul className="space-y-2 text-sm text-slate-300">
            {[
              "Personalized section + lab group timetable",
              "Real-time Bunk Calculator & Simulator",
              "Push notifications 30m & 10m before lectures",
              "Leaderboards, Friends Compare & Monthly Wrapped",
              "Valid through configured semester end date",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00F5A0] shrink-0" />
                {item}
              </li>
            ))}
          </ul>
          <Link
            href="/register"
            className="block text-center w-full py-3.5 rounded-xl font-display font-bold bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black hover:opacity-95 transition"
          >
            Create Account & Unlock — ₹26
          </Link>
        </div>

        <div className="space-y-3">
          <h3 className="font-display text-2xl font-bold mb-4">FAQs</h3>
          {FAQS.map((faq) => (
            <div key={faq.q} className="glass-card p-4 space-y-1.5">
              <div className="font-semibold text-sm text-white">{faq.q}</div>
              <div className="text-xs text-slate-400 leading-relaxed">{faq.a}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 py-8 px-4 text-center space-y-1 text-xs text-slate-500">
        <div className="font-semibold text-slate-300">Made for students, by students.</div>
        <div>Unofficial student productivity platform for IIIT Pune. Not affiliated with or endorsed by IIIT Pune administration.</div>
      </footer>
    </div>
  );
}

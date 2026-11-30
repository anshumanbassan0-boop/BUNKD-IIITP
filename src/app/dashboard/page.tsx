"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Coffee,
  Flame,
  MapPin,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AnimatedCounter, fireBunkConfetti } from "@/components/AnimatedCounter";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";
import type { SubjectAttendanceSummary } from "@/lib/server-helpers";
import type { AttendanceStats } from "@/lib/attendance-engine";

interface TimetableEntry {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  subjectCode: string;
  subjectName: string;
  sessionType: "THEORY" | "LAB" | "TUTORIAL" | "BREAK";
  room: string;
  faculty: string;
  color: string;
}

interface CalendarEvent {
  id: string;
  event_date: string;
  title: string;
  event_type: string;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export default function DashboardPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [now, setNow] = useState(() => new Date());
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [calendar, setCalendar] = useState<CalendarEvent[]>([]);
  const [subjects, setSubjects] = useState<SubjectAttendanceSummary[]>([]);
  const [overall, setOverall] = useState<AttendanceStats | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [markingKey, setMarkingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string>("");

  const loadData = async () => {
    const [ttRes, attRes, notifRes] = await Promise.all([
      fetch("/api/timetable", { cache: "no-store" }),
      fetch("/api/attendance", { cache: "no-store" }),
      fetch("/api/notifications", { cache: "no-store" }),
    ]);
    if (ttRes.ok) {
      const tt = await ttRes.json();
      setEntries(tt.entries || []);
      setCalendar(tt.calendar || []);
    }
    if (attRes.ok) {
      const att = await attRes.json();
      setSubjects(att.subjects || []);
      setOverall(att.overall || null);
    }
    if (notifRes.ok) {
      const nf = await notifRes.json();
      setUnreadCount(nf.unreadCount || 0);
    }
  };

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) {
      loadData();
    }
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const todayDay = dayNames[now.getDay()];
  const [previewDay, setPreviewDay] = useState<string | null>(null);
  const activeDay = previewDay || (todayDay === "Sat" || todayDay === "Sun" ? todayDay : todayDay);

  const todaysClasses = useMemo(
    () =>
      entries
        .filter((e) => e.day === activeDay)
        .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime)),
    [entries, activeDay]
  );

  const curMinutes = now.getHours() * 60 + now.getMinutes();
  const runningClass = todaysClasses.find(
    (c) => c.sessionType !== "BREAK" && curMinutes >= toMinutes(c.startTime) && curMinutes < toMinutes(c.endTime)
  );
  const nextClass = todaysClasses.find(
    (c) => c.sessionType !== "BREAK" && toMinutes(c.startTime) > curMinutes
  );

  const minsUntilNext = nextClass ? toMinutes(nextClass.startTime) - curMinutes : null;

  // Free slot detector between 09:30 and 17:30
  const freeSlots = useMemo(() => {
    const standardHours = [
      ["09:30", "10:30"],
      ["10:30", "11:30"],
      ["11:30", "12:30"],
      ["12:30", "13:30"],
      ["13:30", "14:30"],
      ["14:30", "15:30"],
      ["15:30", "16:30"],
      ["16:30", "17:30"],
    ];
    return standardHours.filter(
      ([s, e]) =>
        !todaysClasses.some(
          (c) => toMinutes(c.startTime) < toMinutes(e) && toMinutes(c.endTime) > toMinutes(s)
        )
    );
  }, [todaysClasses]);

  const upcomingHoliday = useMemo(() => {
    const todayIso = now.toISOString().slice(0, 10);
    return calendar.find((ev) => ev.event_date >= todayIso && (ev.event_type === "HOLIDAY" || ev.event_type === "EXAM"));
  }, [calendar, now]);

  const riskSubjects = subjects.filter(
    (s) => s.stats.totalConducted > 0 && s.stats.percentage < (overall?.thresholdPercent ?? 75) + 4
  );

  const handleQuickMark = async (
    subjectCode: string,
    sessionType: "THEORY" | "LAB" | "TUTORIAL",
    status: "ATTENDED" | "MISSED",
    slotLabel?: string
  ) => {
    const key = `${subjectCode}-${sessionType}-${slotLabel || "q"}`;
    setMarkingKey(key);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectCode,
          sessionType,
          status,
          sessionSlot: slotLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || "Could not mark attendance");
      } else {
        setToast(
          status === "ATTENDED"
            ? `Marked ${subjectCode} (${sessionType}) Attended!`
            : `Marked ${subjectCode} (${sessionType}) Missed.`
        );
        if (data.unlocked?.length > 0) {
          fireBunkConfetti();
        }
        await loadData();
      }
    } finally {
      setMarkingKey(null);
      setTimeout(() => setToast(""), 3000);
    }
  };

  if (auth.loading || !auth.user) {
    return (
      <div className="min-h-screen bg-[#07070B] p-8 space-y-4">
        <div className="h-24 rounded-2xl bg-white/5 animate-pulse" />
        <div className="h-64 rounded-2xl bg-white/5 animate-pulse" />
      </div>
    );
  }

  return (
    <AppShell user={auth.user} profile={auth.profile} unreadCount={unreadCount}>
      <div className="space-y-6">
        {toast && (
          <div className="fixed top-4 right-4 z-50 px-4 py-3 rounded-xl bg-[#13131F] border border-[#00F5A0]/50 text-xs font-semibold text-[#00F5A0] shadow-glow">
            {toast}
          </div>
        )}

        {/* Top Welcome & Date Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-purple-300">
              {now.toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "short",
                year: "numeric",
              })}{" "}
              • {now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black mt-1">
              Yo {auth.profile?.full_name.split(" ")[0] || "Survivor"} 👋
            </h1>
            <p className="text-sm text-slate-400">
              {overall?.genZMessage || "Track smart. Bunk responsibly."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/bunk-calculator"
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black text-xs font-bold shadow-glow flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" /> How Many Can I Bunk?
            </Link>
            <Link
              href="/wrapped"
              className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold hover:bg-white/10 flex items-center gap-1.5"
            >
              <TrendingUp className="w-4 h-4 text-purple-300" /> Monthly Wrapped
            </Link>
          </div>
        </div>

        {/* Hero KPI Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card p-5 neon-border-glow"
          >
            <div className="text-xs text-slate-400">Overall Attendance</div>
            <div className="mt-1 font-display text-4xl font-black">
              <AnimatedCounter
                value={overall?.percentage ?? 100}
                className={
                  (overall?.percentage ?? 100) >= (overall?.thresholdPercent ?? 75)
                    ? "text-[#00F5A0]"
                    : "text-[#FF3B5C]"
                }
              />
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0]"
                style={{ width: `${Math.min(100, overall?.percentage ?? 100)}%` }}
              />
            </div>
            <div className="mt-2 text-[11px] text-slate-400">
              {overall?.attended ?? 0} attended / {overall?.totalConducted ?? 0} conducted (Target:{" "}
              {overall?.thresholdPercent ?? 75}%)
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="glass-card p-5"
          >
            <div className="text-xs text-slate-400">Safe Bunks / Recovery</div>
            {overall && overall.percentage < overall.thresholdPercent ? (
              <>
                <div className="mt-1 font-display text-3xl font-black text-[#FF3B5C]">
                  +{overall.recoveryClassesNeeded} classes
                </div>
                <div className="text-xs text-rose-300 mt-1">Consecutive classes needed to hit {overall.thresholdPercent}%</div>
              </>
            ) : (
              <>
                <div className="mt-1 font-display text-3xl font-black text-purple-300">
                  {overall?.safeBunksRemaining ?? 0} bunks
                </div>
                <div className="text-xs text-slate-400 mt-1">Safe overall absences remaining</div>
              </>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card p-5"
          >
            <div className="text-xs text-slate-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#00D9F5]" /> Next / Live Class
            </div>
            {runningClass ? (
              <div className="mt-1">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00F5A0]/20 text-[#00F5A0]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00F5A0] animate-ping" /> LIVE NOW
                </div>
                <div className="font-display font-bold text-lg mt-1">{runningClass.subjectCode}</div>
                <div className="text-xs text-slate-400">{runningClass.room} • Ends {runningClass.endTime}</div>
              </div>
            ) : nextClass ? (
              <div className="mt-1">
                <div className="font-display font-bold text-lg text-[#00D9F5]">{nextClass.subjectCode}</div>
                <div className="text-xs text-slate-300">
                  Next class starts in {minsUntilNext} minutes ({nextClass.startTime})
                </div>
                <div className="text-[11px] text-slate-400">{nextClass.room}</div>
              </div>
            ) : (
              <div className="mt-1">
                <div className="font-display font-bold text-lg text-slate-200">Done for {activeDay}</div>
                <div className="text-xs text-slate-400">No more scheduled lectures today.</div>
              </div>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="glass-card p-5"
          >
            <div className="text-xs text-slate-400 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-amber-400" /> Streak & Semester Progress
            </div>
            <div className="mt-1 font-display text-3xl font-black text-amber-400">
              {auth.profile?.streak_days ?? 0} days
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {upcomingHoliday
                ? `Next: ${upcomingHoliday.title} (${upcomingHoliday.event_date})`
                : "Odd Sem AY 2026–27 active"}
            </div>
          </motion.div>
        </div>

        {/* Smart Insight + Risk Alerts */}
        {riskSubjects.length > 0 && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold text-amber-200">Smart Attendance Insights</div>
                <div className="text-slate-300">
                  {riskSubjects
                    .slice(0, 2)
                    .map(
                      (s) =>
                        `Your ${s.subjectCode} (${s.sessionType}) is at ${s.stats.percentage.toFixed(2)}%. ${s.stats.insight}`
                    )
                    .join(" • ")}
                </div>
              </div>
            </div>
            <Link
              href="/bunk-calculator"
              className="text-xs font-bold text-amber-300 hover:underline shrink-0 flex items-center gap-1"
            >
              Simulate recovery <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Main Split: Today's Timeline + Subject Quick Controls */}
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Today's Vertical Timeline */}
          <div className="lg:col-span-7 glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#9D4EDD]" /> Today&apos;s Schedule ({activeDay})
                </h2>
                <p className="text-xs text-slate-400">
                  {auth.profile?.section_id?.toUpperCase()} {auth.profile?.lab_group_code ? `• Lab Group ${auth.profile.lab_group_code}` : ""}
                </p>
              </div>
              <div className="flex gap-1 bg-white/5 p-1 rounded-xl">
                {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => (
                  <button
                    key={d}
                    onClick={() => setPreviewDay(d)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                      activeDay === d ? "bg-[#9D4EDD] text-white" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {todaysClasses.length === 0 ? (
              <div className="py-12 text-center space-y-2 border border-dashed border-white/10 rounded-2xl">
                <div className="text-4xl">🛋️</div>
                <div className="font-display font-bold text-lg">No Classes Scheduled on {activeDay}!</div>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Zero lectures today. Touch grass, catch up on labs, or use the free time wisely.
                </p>
              </div>
            ) : (
              <div className="space-y-3 relative before:absolute before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-white/10">
                {todaysClasses.map((slot) => {
                  const isBreak = slot.sessionType === "BREAK";
                  const isLive =
                    !isBreak &&
                    activeDay === todayDay &&
                    curMinutes >= toMinutes(slot.startTime) &&
                    curMinutes < toMinutes(slot.endTime);

                  return (
                    <div key={slot.id} className="relative pl-10">
                      <span
                        className="absolute left-2.5 top-4 w-3.5 h-3.5 rounded-full border-2 border-[#07070B]"
                        style={{ backgroundColor: isBreak ? "#64748B" : slot.color || "#9D4EDD" }}
                      />
                      <div
                        className={`p-3.5 rounded-2xl border transition ${
                          isLive
                            ? "bg-[#00F5A0]/10 border-[#00F5A0]/50 shadow-glow-green"
                            : isBreak
                            ? "bg-white/[0.02] border-white/5 opacity-75"
                            : "bg-white/[0.04] border-white/10"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-slate-300">
                              {slot.startTime}–{slot.endTime}
                            </span>
                            {isLive && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00F5A0] text-black">
                                LIVE NOW
                              </span>
                            )}
                            <span
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: `${slot.color || "#9D4EDD"}22`,
                                color: slot.color || "#C77DFF",
                              }}
                            >
                              {slot.sessionType}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            {isBreak ? <Coffee className="w-3.5 h-3.5" /> : <MapPin className="w-3.5 h-3.5" />}
                            {slot.room}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-display font-bold text-sm">
                              {slot.subjectCode} — {slot.subjectName}
                            </div>
                            {slot.faculty && (
                              <div className="text-xs text-slate-400">{slot.faculty}</div>
                            )}
                          </div>

                          {!isBreak && (
                            <div className="flex items-center gap-1.5">
                              <button
                                disabled={markingKey !== null}
                                onClick={() =>
                                  handleQuickMark(
                                    slot.subjectCode,
                                    slot.sessionType as "THEORY" | "LAB" | "TUTORIAL",
                                    "ATTENDED",
                                    `${slot.day}-${slot.startTime}`
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-[#00F5A0] text-[11px] font-bold hover:bg-[#00F5A0]/25 flex items-center gap-1"
                              >
                                <Check className="w-3 h-3" /> Attended
                              </button>
                              <button
                                disabled={markingKey !== null}
                                onClick={() =>
                                  handleQuickMark(
                                    slot.subjectCode,
                                    slot.sessionType as "THEORY" | "LAB" | "TUTORIAL",
                                    "MISSED",
                                    `${slot.day}-${slot.startTime}`
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#FF3B5C]/15 border border-[#FF3B5C]/40 text-[#FF3B5C] text-[11px] font-bold hover:bg-[#FF3B5C]/25 flex items-center gap-1"
                              >
                                <X className="w-3 h-3" /> Missed
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Free Slot Detector */}
            {freeSlots.length > 0 && (
              <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/25 text-xs text-purple-200">
                <span className="font-bold">Free Slot Detector ({activeDay}):</span>{" "}
                {freeSlots.map(([s, e]) => `${s}–${e}`).join(", ")} — Great window for assignments or recovery prep.
              </div>
            )}
          </div>

          {/* Subject Quick Attendance Cards */}
          <div className="lg:col-span-5 glass-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">Subject Pulse</h2>
              <Link href="/attendance" className="text-xs text-[#00F5A0] hover:underline">
                Full Tracker →
              </Link>
            </div>

            <div className="space-y-3 max-h-[580px] overflow-y-auto pr-1">
              {subjects.map((s) => (
                <div
                  key={`${s.subjectCode}-${s.sessionType}`}
                  className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/attendance/${encodeURIComponent(s.subjectCode)}?type=${s.sessionType}`}
                      className="min-w-0 hover:underline"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: s.colorHex }}
                        />
                        <span className="font-display font-bold text-sm truncate">
                          {s.subjectCode}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                          {s.sessionType}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {s.subjectName}
                      </div>
                    </Link>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-display font-black text-lg ${
                          s.stats.totalConducted === 0
                            ? "text-slate-400"
                            : s.stats.percentage >= s.stats.thresholdPercent
                            ? "text-[#00F5A0]"
                            : "text-[#FF3B5C]"
                        }`}
                      >
                        {s.stats.totalConducted === 0 ? "—" : `${s.stats.percentage.toFixed(2)}%`}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {s.stats.attended}/{s.stats.totalConducted}
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-300">
                    {s.stats.totalConducted === 0
                      ? "No conducted classes yet"
                      : s.stats.percentage >= s.stats.thresholdPercent
                      ? `Safe bunks left: ${s.stats.safeBunksRemaining}`
                      : `Attend next ${s.stats.recoveryClassesNeeded} classes`}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleQuickMark(s.subjectCode, s.sessionType, "ATTENDED")}
                      className="py-1.5 rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/40 text-[#00F5A0] text-xs font-bold hover:bg-[#00F5A0]/25 transition"
                    >
                      + Mark Attended
                    </button>
                    <button
                      onClick={() => handleQuickMark(s.subjectCode, s.sessionType, "MISSED")}
                      className="py-1.5 rounded-xl bg-[#FF3B5C]/15 border border-[#FF3B5C]/40 text-[#FF3B5C] text-xs font-bold hover:bg-[#FF3B5C]/25 transition"
                    >
                      + Mark Missed
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

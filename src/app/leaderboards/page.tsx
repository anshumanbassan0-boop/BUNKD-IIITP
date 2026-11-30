"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Award, Crown, Flame, Info, Trophy } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface LeaderboardEntry {
  userId: string;
  fullName: string;
  username: string | null;
  avatar: string;
  year: string;
  branch: string;
  sectionName: string;
  streakDays: number;
  attended: number;
  missed: number;
  conducted: number;
  percentage: number;
  rank: number;
  badge: string;
  isCurrentUser: boolean;
}

export default function LeaderboardsPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [mode, setMode] = useState<"OVERALL" | "SUBJECT" | "SECTION" | "YEAR" | "WEEKLY">("OVERALL");
  const [subject, setSubject] = useState("DAA");
  const [subjectCodes, setSubjectCodes] = useState<string[]>([]);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [methodology, setMethodology] = useState("");
  const [enabled, setEnabled] = useState(true);

  const load = async () => {
    const params = new URLSearchParams({ mode, subject });
    const res = await fetch(`/api/leaderboards?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setEnabled(d.enabled);
      setEntries(d.entries || []);
      setSubjectCodes(d.subjectCodes || []);
      setMethodology(d.methodologyNote || "");
    }
  };

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess, mode, subject]);

  if (auth.loading || !auth.user) return null;

  const top3 = entries.slice(0, 3);

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-black flex items-center gap-2">
              <Trophy className="w-7 h-7 text-amber-400" /> Campus Leaderboards
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Friendly campus competition — opt out anytime in Profile Settings.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(["OVERALL", "SUBJECT", "SECTION", "YEAR", "WEEKLY"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  mode === m
                    ? "bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black"
                    : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {mode === "SUBJECT" && subjectCodes.length > 0 && (
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">Subject:</span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#13131F] border border-white/10 text-xs font-bold"
            >
              {subjectCodes.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        )}

        {!enabled ? (
          <div className="glass-card p-8 text-center text-sm text-slate-400">
            Campus leaderboards are currently paused by the administrator.
          </div>
        ) : entries.length === 0 ? (
          <div className="glass-card p-8 text-center text-sm text-slate-400">
            No eligible students with minimum conducted classes in this view yet.
          </div>
        ) : (
          <>
            {/* Animated Gold/Silver/Bronze Podium */}
            <div className="grid sm:grid-cols-3 gap-4 items-end pt-2">
              {[top3[1], top3[0], top3[2]].map((item, slotIdx) => {
                if (!item) return <div key={slotIdx} />;
                const isFirst = item.rank === 1;
                const border =
                  item.rank === 1
                    ? "border-amber-400/60 bg-gradient-to-b from-amber-400/15 to-[#12121D]"
                    : item.rank === 2
                    ? "border-slate-300/40 bg-gradient-to-b from-slate-300/10 to-[#12121D]"
                    : "border-orange-500/40 bg-gradient-to-b from-orange-500/10 to-[#12121D]";
                const medal = item.rank === 1 ? "🥇" : item.rank === 2 ? "🥈" : "🥉";

                return (
                  <motion.div
                    key={item.userId}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border p-5 text-center space-y-2 ${border} ${
                      isFirst ? "sm:pb-8 shadow-glow" : ""
                    }`}
                  >
                    <div className="text-3xl">{medal}</div>
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-white/10 flex items-center justify-center text-2xl">
                      {item.avatar}
                    </div>
                    <div className="font-display font-bold text-base truncate">{item.fullName}</div>
                    <div className="text-[11px] text-slate-400 truncate">{item.sectionName}</div>
                    <div className="font-display text-3xl font-black text-[#00F5A0]">
                      {item.percentage.toFixed(2)}%
                    </div>
                    <div className="inline-flex items-center gap-1 text-[10px] px-2.5 py-0.5 rounded-full bg-white/10 text-amber-300 font-semibold">
                      <Crown className="w-3 h-3" /> {item.badge}
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Full Rankings Table */}
            <div className="glass-card overflow-hidden">
              <div className="divide-y divide-white/10">
                {entries.map((e) => (
                  <div
                    key={e.userId}
                    className={`p-4 flex items-center justify-between gap-4 ${
                      e.isCurrentUser ? "bg-[#9D4EDD]/15" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 text-center font-display font-black text-slate-300">
                        #{e.rank}
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-xl shrink-0">
                        {e.avatar}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate flex items-center gap-2">
                          {e.fullName}
                          {e.isCurrentUser && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#00F5A0] text-black font-bold">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {e.sectionName} • {e.attended}/{e.conducted} classes
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="hidden sm:inline-flex items-center gap-1 text-xs text-amber-300">
                        <Flame className="w-3.5 h-3.5" /> {e.streakDays}d
                      </span>
                      <span className="hidden md:inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-white/5 text-purple-300">
                        <Award className="w-3 h-3" /> {e.badge}
                      </span>
                      <div className="font-display font-black text-lg text-[#00F5A0] w-20 text-right">
                        {e.percentage.toFixed(2)}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-[11px] text-slate-400 flex items-start gap-2">
          <Info className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
          <span>{methodology}</span>
        </div>
      </div>
    </AppShell>
  );
}

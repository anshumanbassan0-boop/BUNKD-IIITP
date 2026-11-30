"use client";

import React, { useEffect, useState } from "react";
import { Award, Lock, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface AchievementItem {
  id: string;
  title: string;
  description: string;
  rarity: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
  unlocked: boolean;
  unlockedAt: string | null;
}

export default function AchievementsPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [overallPct, setOverallPct] = useState(100);

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) {
      Promise.all([
        fetch("/api/social", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/attendance", { cache: "no-store" }).then((r) => r.json()),
      ]).then(([soc, att]) => {
        setAchievements(soc.achievements || []);
        setOverallPct(att.overall?.percentage ?? 100);
      });
    }
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess]);

  if (auth.loading || !auth.user) return null;

  const memeCard =
    overallPct >= 90
      ? { emoji: "🫡", caption: "Professor knows your roll number, handwriting, and coffee order.", tag: "ACADEMIC WEAPON" }
      : overallPct >= 75
      ? { emoji: "😎", caption: "75% secured. Certified strategic bunk economist.", tag: "SAFE ZONE" }
      : overallPct >= 65
      ? { emoji: "🫠", caption: "Bro, your attendance is fighting for its life.", tag: "DANGER ZONE" }
      : { emoji: "💀", caption: "Bro is academically cooked. Medical certificate won't save this.", tag: "CRITICAL" };

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-black flex items-center gap-2">
            <Award className="w-7 h-7 text-[#00F5A0]" /> Achievements & Vibe Check
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Unlock badges as you hit streaks, survive 75%, and dominate your subjects.
          </p>
        </div>

        {/* Dynamic Gen-Z Meme Card */}
        <div className="glass-card p-6 neon-border-glow flex items-center gap-5">
          <div className="text-5xl">{memeCard.emoji}</div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#00F5A0]">
              Live Mood Diagnosis • {memeCard.tag} ({overallPct.toFixed(2)}%)
            </div>
            <div className="font-display font-bold text-xl mt-1">{memeCard.caption}</div>
          </div>
        </div>

        {/* Badge Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {achievements.map((a) => (
            <div
              key={a.id}
              className={`glass-card p-5 space-y-2.5 transition ${
                a.unlocked ? "border-[#00F5A0]/45 shadow-glow-green" : "opacity-60"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">
                  {a.rarity}
                </span>
                {a.unlocked ? (
                  <Sparkles className="w-4 h-4 text-[#00F5A0]" />
                ) : (
                  <Lock className="w-4 h-4 text-slate-500" />
                )}
              </div>
              <div className="font-display font-bold text-base">{a.title}</div>
              <div className="text-xs text-slate-400">{a.description}</div>
              <div className="text-[10px] font-semibold text-[#00F5A0]">
                {a.unlocked ? "Unlocked" : "Locked"}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

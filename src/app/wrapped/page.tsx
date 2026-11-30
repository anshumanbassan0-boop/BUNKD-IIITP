"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface WrappedData {
  monthLabel: string;
  studentName: string;
  overallPercentage: number;
  attended: number;
  missed: number;
  totalConducted: number;
  streakDays: number;
  mostConsistentWeekday: string;
  bestSubject: { code: string; name: string; percentage: number } | null;
  worstSubject: { code: string; name: string; percentage: number } | null;
  personality: string;
}

export default function WrappedPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [wrapped, setWrapped] = useState<WrappedData | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) {
      fetch("/api/social", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setWrapped(d.wrapped || null));
    }
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess]);

  const downloadStoryCard = () => {
    if (!wrapped) return;
    const canvas = canvasRef.current || document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, "#090612");
    grad.addColorStop(0.5, "#3C1361");
    grad.addColorStop(1, "#062A24");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    ctx.fillStyle = "#00F5A0";
    ctx.font = "bold 44px sans-serif";
    ctx.fillText(`BUNK'D WRAPPED — ${wrapped.monthLabel}`, 90, 200);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 180px sans-serif";
    ctx.fillText(`${wrapped.overallPercentage.toFixed(1)}%`, 90, 520);

    ctx.fillStyle = "#CBD5E1";
    ctx.font = "bold 48px sans-serif";
    ctx.fillText(`Classes Survived: ${wrapped.attended}`, 90, 680);
    ctx.fillText(`Bunks Taken: ${wrapped.missed}`, 90, 760);
    ctx.fillText(`Best Subject: ${wrapped.bestSubject?.code || "N/A"} (${wrapped.bestSubject?.percentage ?? 100}%)`, 90, 840);
    ctx.fillText(`Streak: ${wrapped.streakDays} days`, 90, 920);

    ctx.fillStyle = "#C77DFF";
    ctx.font = "bold 56px sans-serif";
    ctx.fillText(`Title: ${wrapped.personality}`, 90, 1140);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "36px sans-serif";
    ctx.fillText("BUNK'D • IIIT Pune • Attend smart. Bunk responsibly.", 90, 1780);

    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `bunkd-wrapped-${wrapped.monthLabel.toLowerCase().replace(/\s+/g, "-")}.png`;
    a.click();
  };

  if (auth.loading || !auth.user) return null;

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-black flex items-center gap-2">
              <Sparkles className="w-7 h-7 text-[#9D4EDD]" /> Attendance Wrapped
            </h1>
            <p className="text-xs text-slate-400">Your monthly Spotify Wrapped-style academic recap.</p>
          </div>
          <button
            onClick={downloadStoryCard}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black text-xs font-bold flex items-center gap-2 shadow-glow"
          >
            <Download className="w-4 h-4" /> Download Instagram Story Card (1080×1920)
          </button>
        </div>

        {wrapped && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Story Card Preview */}
            <div className="lg:col-span-5 mx-auto w-full max-w-sm rounded-3xl p-7 bg-gradient-to-br from-[#230B3D] via-[#13131F] to-[#052E25] border border-purple-400/40 shadow-glow space-y-6">
              <div className="text-xs font-bold tracking-widest text-[#00F5A0]">
                BUNK&apos;D WRAPPED — {wrapped.monthLabel}
              </div>
              <div>
                <div className="text-xs text-slate-300">Overall Attendance</div>
                <div className="font-display text-6xl font-black text-white mt-1">
                  {wrapped.overallPercentage.toFixed(1)}%
                </div>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-300">Classes survived</span>
                  <span className="font-bold text-[#00F5A0]">{wrapped.attended}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Bunks taken</span>
                  <span className="font-bold text-[#FF3B5C]">{wrapped.missed}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Peak weekday</span>
                  <span className="font-bold">{wrapped.mostConsistentWeekday}</span>
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-black/35 border border-white/10">
                <div className="text-[10px] uppercase tracking-widest text-purple-300">
                  Attendance Personality
                </div>
                <div className="font-display font-black text-xl text-white mt-1">
                  {wrapped.personality}
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                {wrapped.studentName} • IIIT Pune
              </div>
            </div>

            {/* Detailed Insights */}
            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
              <div className="glass-card p-5 space-y-1">
                <div className="text-xs text-slate-400">Best-Attended Subject</div>
                <div className="font-display text-2xl font-black text-[#00F5A0]">
                  {wrapped.bestSubject ? `${wrapped.bestSubject.code} (${wrapped.bestSubject.percentage.toFixed(2)}%)` : "N/A"}
                </div>
                <div className="text-xs text-slate-400">{wrapped.bestSubject?.name}</div>
              </div>

              <div className="glass-card p-5 space-y-1">
                <div className="text-xs text-slate-400">Most Endangered Subject</div>
                <div className="font-display text-2xl font-black text-[#FF3B5C]">
                  {wrapped.worstSubject ? `${wrapped.worstSubject.code} (${wrapped.worstSubject.percentage.toFixed(2)}%)` : "N/A"}
                </div>
                <div className="text-xs text-slate-400">{wrapped.worstSubject?.name}</div>
              </div>

              <div className="glass-card p-5 space-y-1">
                <div className="text-xs text-slate-400">Attendance Streak</div>
                <div className="font-display text-2xl font-black text-amber-400">
                  {wrapped.streakDays} Days
                </div>
                <div className="text-xs text-slate-400">Keep logging daily to grow your streak.</div>
              </div>

              <div className="glass-card p-5 space-y-1">
                <div className="text-xs text-slate-400">Most Consistent Weekday</div>
                <div className="font-display text-2xl font-black text-purple-300">
                  {wrapped.mostConsistentWeekday}
                </div>
                <div className="text-xs text-slate-400">Your highest attendance frequency day.</div>
              </div>
            </div>
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </AppShell>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calculator, Info } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";
import { calculateAttendanceStats, simulateBunkScenario } from "@/lib/attendance-engine";
import type { SubjectAttendanceSummary } from "@/lib/server-helpers";

export default function BunkCalculatorPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [subjects, setSubjects] = useState<SubjectAttendanceSummary[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>("CUSTOM");
  const [attended, setAttended] = useState(18);
  const [missed, setMissed] = useState(4);
  const [threshold, setThreshold] = useState(75);
  const [futureMiss, setFutureMiss] = useState(2);
  const [futureAttend, setFutureAttend] = useState(3);
  const [order, setOrder] = useState<"miss-first" | "attend-first">("miss-first");

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) {
      fetch("/api/attendance", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          const list: SubjectAttendanceSummary[] = d.subjects || [];
          setSubjects(list);
          setThreshold(d.thresholdPercent ?? 75);
          if (list.length > 0) {
            const firstWithData = list.find((s) => s.stats.totalConducted > 0) || list[0];
            setSelectedKey(`${firstWithData.subjectCode}::${firstWithData.sessionType}`);
            setAttended(firstWithData.stats.attended);
            setMissed(firstWithData.stats.missed);
          }
        });
    }
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess]);

  const handleSelectSubject = (val: string) => {
    setSelectedKey(val);
    if (val === "CUSTOM") return;
    const found = subjects.find((s) => `${s.subjectCode}::${s.sessionType}` === val);
    if (found) {
      setAttended(found.stats.attended);
      setMissed(found.stats.missed);
    }
  };

  const currentStats = useMemo(
    () => calculateAttendanceStats({ attended, missed, thresholdPercent: threshold }),
    [attended, missed, threshold]
  );

  const simulation = useMemo(
    () =>
      simulateBunkScenario({
        attended,
        missed,
        thresholdPercent: threshold,
        futureMiss,
        futureAttend,
        order,
      }),
    [attended, missed, threshold, futureMiss, futureAttend, order]
  );

  if (auth.loading || !auth.user) return null;

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#00F5A0]">
            The Main Character Feature
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-black flex items-center gap-2.5 mt-1">
            <Calculator className="w-8 h-8 text-[#9D4EDD]" />
            HOW MANY CAN I BUNK?
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Exact integer-safe bunk math. Experiment with future bunks & streaks before risking your semester.
          </p>
        </div>

        {/* Subject Picker + Manual Numbers */}
        <div className="glass-card p-5 grid md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="text-xs font-semibold text-slate-300">Select Subject / Lab</label>
            <select
              value={selectedKey}
              onChange={(e) => handleSelectSubject(e.target.value)}
              className="mt-1 w-full px-3 py-2.5 rounded-xl bg-[#13131F] border border-white/10 text-sm"
            >
              {subjects.map((s) => (
                <option key={`${s.subjectCode}::${s.sessionType}`} value={`${s.subjectCode}::${s.sessionType}`}>
                  {s.subjectCode} ({s.sessionType}) — {s.stats.attended}/{s.stats.totalConducted} ({s.stats.percentage.toFixed(2)}%)
                </option>
              ))}
              <option value="CUSTOM">Custom Sandbox Scenario</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Attended (A)</label>
            <input
              type="number"
              min={0}
              value={attended}
              onChange={(e) => {
                setSelectedKey("CUSTOM");
                setAttended(Math.max(0, Number(e.target.value)));
              }}
              className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm font-mono"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300">Missed (M)</label>
            <input
              type="number"
              min={0}
              value={missed}
              onChange={(e) => {
                setSelectedKey("CUSTOM");
                setMissed(Math.max(0, Number(e.target.value)));
              }}
              className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm font-mono"
            />
          </div>
        </div>

        {/* Core Answer Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card p-5 neon-border-glow">
            <div className="text-xs text-slate-400">Current Attendance</div>
            <div
              className={`font-display text-4xl font-black mt-1 ${
                currentStats.percentage >= threshold ? "text-[#00F5A0]" : "text-[#FF3B5C]"
              }`}
            >
              {currentStats.totalConducted === 0 ? "100.00%" : `${currentStats.percentage.toFixed(2)}%`}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {currentStats.attended} / {currentStats.totalConducted} conducted
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-slate-400">Max Additional Safe Bunks</div>
            <div className="font-display text-4xl font-black text-purple-300 mt-1">
              {currentStats.safeBunksRemaining}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Staying at or above {threshold}%
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-slate-400">If You Miss 1 More Class</div>
            <div className="font-display text-4xl font-black text-amber-300 mt-1">
              {currentStats.ifMissOne.percentage.toFixed(2)}%
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {currentStats.ifMissOne.attended}/{currentStats.ifMissOne.total} ({currentStats.ifMissOne.delta}%)
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-slate-400">Consecutive Classes to Recover</div>
            <div className="font-display text-4xl font-black text-[#00D9F5] mt-1">
              {currentStats.recoveryClassesNeeded}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              {currentStats.recoveryClassesNeeded === 0
                ? "Already above target!"
                : `Required to climb back to ${threshold}%`}
            </div>
          </div>
        </div>

        {/* Interactive Simulator + Recharts Graph */}
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 glass-card p-5 space-y-5">
            <h2 className="font-display font-bold text-lg">Interactive Bunk Simulator</h2>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span>What if I miss more classes?</span>
                <span className="text-[#FF3B5C]">{futureMiss} bunks</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                value={futureMiss}
                onChange={(e) => setFutureMiss(Number(e.target.value))}
                className="w-full accent-[#FF3B5C]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span>What if I attend upcoming classes?</span>
                <span className="text-[#00F5A0]">+{futureAttend} attended</span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                value={futureAttend}
                onChange={(e) => setFutureAttend(Number(e.target.value))}
                className="w-full accent-[#00F5A0]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span>Target Threshold</span>
                <span className="text-purple-300">{threshold}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={95}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-full accent-[#9D4EDD]"
              />
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setOrder("miss-first")}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                  order === "miss-first" ? "bg-[#FF3B5C]/20 border-[#FF3B5C]/50 text-white" : "bg-white/5 border-white/10 text-slate-400"
                }`}
              >
                Bunk First
              </button>
              <button
                onClick={() => setOrder("attend-first")}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                  order === "attend-first" ? "bg-[#00F5A0]/20 border-[#00F5A0]/50 text-white" : "bg-white/5 border-white/10 text-slate-400"
                }`}
              >
                Attend First
              </button>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-1">
              <div className="text-xs text-slate-400">Projected Result</div>
              <div
                className={`font-display text-2xl font-black ${
                  simulation.projected.percentage >= threshold ? "text-[#00F5A0]" : "text-[#FF3B5C]"
                }`}
              >
                {simulation.projected.percentage.toFixed(2)}% ({simulation.projected.attended}/{simulation.projected.totalConducted})
              </div>
              <div className="text-xs text-slate-300">{simulation.projected.genZMessage}</div>
            </div>
          </div>

          <div className="lg:col-span-8 glass-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">Projected Attendance Trajectory</h2>
              <span className="text-xs text-amber-300">Target line: {threshold}%</span>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={simulation.series}>
                  <defs>
                    <linearGradient id="bunkGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#9D4EDD" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="#00F5A0" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#13131F",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <ReferenceLine y={threshold} stroke="#FFB703" strokeDasharray="5 5" />
                  <Area
                    type="monotone"
                    dataKey="percentage"
                    stroke="#00F5A0"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#bunkGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-[11px] text-slate-400 flex items-start gap-2">
              <Info className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
              <span>
                Disclaimer: Projections assume every future scheduled class is actually conducted and not cancelled. The Bunk Calculator is a personal planning tool—not a guarantee of examination eligibility, as institutional rules may change.
              </span>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

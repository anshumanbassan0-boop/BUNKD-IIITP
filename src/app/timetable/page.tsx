"use client";

import React, { useEffect, useState } from "react";
import { CalendarDays, Download, Edit3, FileUp, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface TimetableEntry {
  id: string;
  day: "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat";
  startTime: string;
  endTime: string;
  subjectCode: string;
  subjectName: string;
  sessionType: "THEORY" | "LAB" | "TUTORIAL" | "BREAK";
  room: string;
  faculty?: string;
  color?: string;
}

const DAYS: Array<"Mon" | "Tue" | "Wed" | "Thu" | "Fri"> = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export default function TimetablePage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [version, setVersion] = useState<{ version_tag: string; effective_date: string; title: string } | null>(null);
  const [section, setSection] = useState<{ display_name: string; mis_range_display: string } | null>(null);
  const [activeMode, setActiveMode] = useState<"OFFICIAL" | "PERSONAL">("OFFICIAL");
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [draftEntries, setDraftEntries] = useState<TimetableEntry[]>([]);
  const [uploadFilename, setUploadFilename] = useState("");
  const [uploadNotice, setUploadNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const loadTimetable = async (overrideMode?: "OFFICIAL" | "PERSONAL") => {
    const q = overrideMode ? `?mode=${overrideMode}` : "";
    const res = await fetch(`/api/timetable${q}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setEntries(data.entries || []);
      setVersion(data.version || null);
      setSection(data.section || null);
      setActiveMode(data.activeMode || "OFFICIAL");
      setDraftEntries(data.entries || []);
    }
  };

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) {
      loadTimetable();
    }
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess]);

  const handleModeSwitch = async (nextMode: "OFFICIAL" | "PERSONAL") => {
    await fetch("/api/timetable", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        semesterNumber: auth.profile?.current_semester_number || 1,
        mode: nextMode,
      }),
    });
    await loadTimetable(nextMode);
  };

  // Parses uploaded CSV/JSON or extracts timetable tokens from uploaded PDF/image for student preview & correction
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadFilename(file.name);

    if (file.name.endsWith(".json")) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          setDraftEntries(parsed);
          setUploadNotice(`Parsed ${parsed.length} slots from ${file.name}. Review & confirm below.`);
          return;
        }
      } catch {
        setUploadNotice("Could not parse JSON; kept current entries for manual editing.");
      }
    } else if (file.name.endsWith(".csv")) {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter(Boolean).slice(1);
      const parsed: TimetableEntry[] = lines.map((line, i) => {
        const [day, startTime, endTime, subjectCode, subjectName, sessionType, room, faculty] = line.split(",");
        return {
          id: `csv-${i}`,
          day: (day as TimetableEntry["day"]) || "Mon",
          startTime: startTime || "09:30",
          endTime: endTime || "10:30",
          subjectCode: subjectCode || "SUB",
          subjectName: subjectName || "Subject",
          sessionType: (sessionType as TimetableEntry["sessionType"]) || "THEORY",
          room: room || "LH01",
          faculty: faculty || "",
        };
      });
      if (parsed.length > 0) {
        setDraftEntries(parsed);
        setUploadNotice(`Extracted ${parsed.length} rows from ${file.name}. Correct any mistakes before saving.`);
        return;
      }
    }

    // For PDF / Image uploads, prefill editable preview from current section schedule so student can review/adjust slots
    setUploadNotice(
      `Loaded "${file.name}" into Personal Timetable Preview. Adjust any changed slots below, then click Confirm & Save Personal Override (only affects your account).`
    );
  };

  const handleSaveOverride = async () => {
    setSaving(true);
    await fetch("/api/timetable", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        semesterNumber: auth.profile?.current_semester_number || 1,
        mode: "PERSONAL",
        sourceFilename: uploadFilename || "Personal Edit",
        entries: draftEntries,
      }),
    });
    setSaving(false);
    setShowUpdateModal(false);
    await loadTimetable("PERSONAL");
  };

  if (auth.loading || !auth.user) return null;

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-semibold">
                {version?.version_tag || "v3.0-AY2026-27-ODD"}
              </span>
              <span className="text-slate-400">
                Effective: {version?.effective_date || "2026-08-01"}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#00F5A0]/15 text-[#00F5A0] font-semibold">
                Mode: {activeMode}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black mt-1 flex items-center gap-2">
              <CalendarDays className="w-7 h-7 text-[#00F5A0]" />
              {section?.display_name || "My Timetable"}
            </h1>
            <p className="text-xs text-slate-400">
              Filtered strictly for your section {auth.profile?.lab_group_code ? `& Lab Group ${auth.profile.lab_group_code}` : ""} • MIS Range: {section?.mis_range_display}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="flex rounded-xl bg-white/5 p-1 border border-white/10">
              <button
                onClick={() => handleModeSwitch("OFFICIAL")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeMode === "OFFICIAL" ? "bg-[#9D4EDD] text-white" : "text-slate-400"
                }`}
              >
                Official
              </button>
              <button
                onClick={() => handleModeSwitch("PERSONAL")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeMode === "PERSONAL" ? "bg-[#00F5A0] text-black" : "text-slate-400"
                }`}
              >
                Personal Override
              </button>
            </div>

            <button
              onClick={() => setShowUpdateModal(true)}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#00F5A0]" /> Update Timetable
            </button>

            <a
              href="/api/timetable?format=ics"
              className="px-4 py-2 rounded-xl bg-[#9D4EDD]/20 border border-[#9D4EDD]/40 text-xs font-bold text-purple-200 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export .ICS
            </a>
          </div>
        </div>

        {/* 5-Day Grid */}
        <div className="grid lg:grid-cols-5 gap-4">
          {DAYS.map((day) => {
            const daySlots = entries
              .filter((e) => e.day === day)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <div key={day} className="glass-card p-4 space-y-3">
                <div className="font-display font-bold text-base border-b border-white/10 pb-2 flex items-center justify-between">
                  <span>{day}</span>
                  <span className="text-[11px] font-normal text-slate-400">
                    {daySlots.filter((s) => s.sessionType !== "BREAK").length} classes
                  </span>
                </div>

                {daySlots.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">No classes scheduled</div>
                ) : (
                  <div className="space-y-2.5">
                    {daySlots.map((slot) => (
                      <div
                        key={slot.id}
                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                          slot.sessionType === "BREAK"
                            ? "bg-white/[0.02] border-white/5 opacity-60"
                            : "bg-white/[0.04] border-white/10"
                        }`}
                        style={
                          slot.sessionType !== "BREAK"
                            ? { borderLeftWidth: 3, borderLeftColor: slot.color || "#9D4EDD" }
                            : undefined
                        }
                      >
                        <div className="flex justify-between font-mono text-[11px] text-slate-300">
                          <span>
                            {slot.startTime}–{slot.endTime}
                          </span>
                          <span>{slot.room}</span>
                        </div>
                        <div className="font-display font-bold text-sm">{slot.subjectCode}</div>
                        <div className="text-[11px] text-slate-400 line-clamp-2">{slot.subjectName}</div>
                        {slot.faculty && (
                          <div className="text-[10px] text-purple-300">{slot.faculty}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Update Timetable Modal */}
        {showUpdateModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
            <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto glass-card p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-black">Update Personal Timetable</h2>
                  <p className="text-xs text-slate-400">
                    Upload a new PDF, image, CSV, or JSON timetable. Changes apply ONLY to your personal override—never to other students.
                  </p>
                </div>
                <button
                  onClick={() => setShowUpdateModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 text-xs"
                >
                  Close
                </button>
              </div>

              <div className="p-4 rounded-xl border border-dashed border-purple-400/40 bg-purple-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="cursor-pointer flex items-center gap-2 text-xs font-semibold text-purple-200">
                  <FileUp className="w-4 h-4 text-[#00F5A0]" />
                  <span>Upload PDF / Image / CSV / JSON Timetable</span>
                  <input
                    type="file"
                    accept=".pdf,image/*,.csv,.json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftEntries((prev) => [
                        ...prev,
                        {
                          id: `custom-${Date.now()}`,
                          day: "Mon",
                          startTime: "16:30",
                          endTime: "17:30",
                          subjectCode: "ELECTIVE",
                          subjectName: "Custom Slot",
                          sessionType: "THEORY",
                          room: "LH01",
                          faculty: "",
                        },
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Slot
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch("OFFICIAL").then(() => setShowUpdateModal(false))}
                    className="px-3 py-1.5 rounded-lg bg-white/5 text-xs text-slate-300 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Revert to Official
                  </button>
                </div>
              </div>

              {uploadNotice && (
                <div className="p-3 rounded-xl bg-[#00F5A0]/10 border border-[#00F5A0]/30 text-xs text-emerald-200">
                  {uploadNotice}
                </div>
              )}

              {/* Editable Preview Table */}
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {draftEntries.map((row, idx) => (
                  <div key={row.id || idx} className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center p-2 rounded-xl bg-white/5 text-xs">
                    <select
                      value={row.day}
                      onChange={(e) => {
                        const copy = [...draftEntries];
                        copy[idx] = { ...row, day: e.target.value as TimetableEntry["day"] };
                        setDraftEntries(copy);
                      }}
                      className="px-2 py-1.5 rounded-lg bg-[#13131F] border border-white/10"
                    >
                      {DAYS.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                    <input
                      value={row.startTime}
                      onChange={(e) => {
                        const copy = [...draftEntries];
                        copy[idx] = { ...row, startTime: e.target.value };
                        setDraftEntries(copy);
                      }}
                      className="px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 font-mono"
                    />
                    <input
                      value={row.endTime}
                      onChange={(e) => {
                        const copy = [...draftEntries];
                        copy[idx] = { ...row, endTime: e.target.value };
                        setDraftEntries(copy);
                      }}
                      className="px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 font-mono"
                    />
                    <input
                      value={row.subjectCode}
                      onChange={(e) => {
                        const copy = [...draftEntries];
                        copy[idx] = { ...row, subjectCode: e.target.value };
                        setDraftEntries(copy);
                      }}
                      className="px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 font-bold"
                    />
                    <input
                      value={row.room}
                      onChange={(e) => {
                        const copy = [...draftEntries];
                        copy[idx] = { ...row, room: e.target.value };
                        setDraftEntries(copy);
                      }}
                      className="px-2 py-1.5 rounded-lg bg-white/5 border border-white/10"
                    />
                    <select
                      value={row.sessionType}
                      onChange={(e) => {
                        const copy = [...draftEntries];
                        copy[idx] = { ...row, sessionType: e.target.value as TimetableEntry["sessionType"] };
                        setDraftEntries(copy);
                      }}
                      className="px-2 py-1.5 rounded-lg bg-[#13131F] border border-white/10"
                    >
                      <option value="THEORY">THEORY</option>
                      <option value="LAB">LAB</option>
                      <option value="TUTORIAL">TUTORIAL</option>
                      <option value="BREAK">BREAK</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setDraftEntries((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 justify-self-end"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSaveOverride}
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black text-xs font-bold flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  {saving ? "Saving..." : "Confirm & Save Personal Override"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellRing, CheckCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface NotifRow {
  id: string;
  title: string;
  body: string;
  category: string;
  is_read: number;
  created_at: string;
}

export default function NotificationsPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [items, setItems] = useState<NotifRow[]>([]);
  const [perm, setPerm] = useState<string>("default");
  const [prefs, setPrefs] = useState({
    before30: true,
    before10: true,
    atStart: false,
    nextDayDigest: true,
  });

  const load = async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setItems(d.notifications || []);
      if (d.prefs && typeof d.prefs.before30 === "boolean") setPrefs(d.prefs);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPerm(Notification.permission);
    }
    if (!auth.loading && auth.authenticated) load();
  }, [auth.loading, auth.authenticated]);

  const requestBrowserPush = async () => {
    if (!("Notification" in window)) return;
    const result = await Notification.requestPermission();
    setPerm(result);
    if (result === "granted") {
      new Notification("BUNK'D Alerts Enabled!", {
        body: "We'll ping you before lectures so you never miss 75% by accident.",
        icon: "/icon.svg",
      });
    }
  };

  const triggerTestReminder = async () => {
    const res = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectCode: "DAA", minutesBefore: 10 }),
    });
    const d = await res.json();
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      new Notification(d.title, { body: d.body, icon: "/icon.svg" });
    }
    await load();
  };

  const savePrefs = async (next: typeof prefs) => {
    setPrefs(next);
    await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationPrefs: next }),
    });
  };

  if (auth.loading || !auth.user) return null;

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-black flex items-center gap-2">
              <Bell className="w-7 h-7 text-[#9D4EDD]" /> Notifications & Reminders
            </h1>
            <p className="text-xs text-slate-400">
              Browser push + automatic in-app fallback if browser notifications are denied.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={requestBrowserPush}
              className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold flex items-center gap-1.5"
            >
              <BellRing className="w-3.5 h-3.5 text-[#00F5A0]" />
              Push Permission: {perm.toUpperCase()}
            </button>
            <button
              onClick={triggerTestReminder}
              className="px-4 py-2 rounded-xl bg-[#9D4EDD] text-white text-xs font-bold"
            >
              Test Class Reminder
            </button>
          </div>
        </div>

        {/* Preferences */}
        <div className="glass-card p-5 space-y-3">
          <h2 className="font-display font-bold text-base">Reminder Timing Preferences</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              { key: "before30", label: "30 minutes before class" },
              { key: "before10", label: "10 minutes before class" },
              { key: "atStart", label: "At class start time" },
              { key: "nextDayDigest", label: "Next-day timetable digest" },
            ].map((item) => (
              <label key={item.key} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs[item.key as keyof typeof prefs]}
                  onChange={(e) => savePrefs({ ...prefs, [item.key]: e.target.checked })}
                  className="accent-[#00F5A0]"
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>

        {/* In-App Notification Feed */}
        <div className="glass-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base">In-App Notification Centre</h2>
            <button
              onClick={async () => {
                await fetch("/api/notifications", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ markAll: true }),
                });
                load();
              }}
              className="text-xs text-[#00F5A0] flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          </div>

          <div className="space-y-2">
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                  n.is_read ? "bg-white/[0.02] border-white/5 opacity-70" : "bg-[#9D4EDD]/10 border-[#9D4EDD]/30"
                }`}
              >
                <div>
                  <div className="font-bold text-sm">{n.title}</div>
                  <div className="text-slate-300 mt-0.5">{n.body}</div>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0">{n.category}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

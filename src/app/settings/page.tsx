"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, Save, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

export default function SettingsPage() {
  const router = useRouter();
  const auth = useBunkdAuth({ requireAccess: true });
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("⚡");
  const [bio, setBio] = useState("");
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(true);
  const [publicProfile, setPublicProfile] = useState(true);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    if (auth.profile) {
      setFullName(auth.profile.full_name || "");
      setUsername(auth.profile.username || "");
      setAvatarUrl(auth.profile.avatar_url || "⚡");
      setBio(auth.profile.bio || "");
      setLeaderboardOptIn(Boolean(auth.profile.leaderboard_opt_in));
      setPublicProfile(Boolean(auth.profile.public_profile));
    }
  }, [auth.profile]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        username,
        avatarUrl,
        bio,
        leaderboardOptIn,
        publicProfile,
      }),
    });
    const d = await res.json();
    setStatusMsg(res.ok ? "Profile updated!" : d.error || "Update failed");
    await auth.refresh();
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await fetch("/api/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: text,
    });
    const d = await res.json();
    setStatusMsg(res.ok ? `Restored ${d.restored} attendance records!` : d.error || "Restore failed");
  };

  const handleDeleteAccount = async () => {
    if (!confirm("Permanently delete your BUNK'D account and all attendance records?")) return;
    const res = await fetch("/api/auth/me", { method: "DELETE" });
    if (res.ok) router.push("/");
  };

  if (auth.loading || !auth.user) return null;

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-black">Profile & Privacy Settings</h1>
          <p className="text-xs text-slate-400">Customize your avatar, privacy toggles, email verification, and backups.</p>
        </div>

        {statusMsg && (
          <div className="p-3 rounded-xl bg-[#00F5A0]/15 border border-[#00F5A0]/35 text-xs text-[#00F5A0] font-semibold">
            {statusMsg}
          </div>
        )}

        <form onSubmit={saveProfile} className="glass-card p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-300">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300">Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300">Bio</label>
            <input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Fighting for 75% in 3rd Sem CSE"
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300">Avatar</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {["⚡", "🔥", "🦊", "👾", "🚀", "🎧", "🧠", "🛡️"].map((av) => (
                <button
                  type="button"
                  key={av}
                  onClick={() => setAvatarUrl(av)}
                  className={`w-10 h-10 rounded-xl text-xl border ${
                    avatarUrl === av ? "bg-[#9D4EDD]/30 border-[#00F5A0]" : "bg-white/5 border-white/10"
                  }`}
                >
                  {av}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={leaderboardOptIn}
                onChange={(e) => setLeaderboardOptIn(e.target.checked)}
                className="accent-[#00F5A0]"
              />
              Show me on public campus leaderboards (MIS is always hidden)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={publicProfile}
                onChange={(e) => setPublicProfile(e.target.checked)}
                className="accent-[#00F5A0]"
              />
              Allow accepted friends to view my overall attendance percentage
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs flex items-center gap-2">
              {auth.user.email_verified ? (
                <span className="text-[#00F5A0] flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Email Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/auth/verify-email", { method: "POST" });
                    setStatusMsg("Email verified!");
                    auth.refresh();
                  }}
                  className="text-amber-300 underline"
                >
                  Verify College Email Now
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#9D4EDD] to-[#00F5A0] text-black text-xs font-bold flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" /> Save Settings
            </button>
          </div>
        </form>

        {/* Data Backup & Account Deletion */}
        <div className="glass-card p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-3">
            <a
              href="/api/backup"
              className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#00F5A0]" /> Download Backup (.json)
            </a>
            <label className="cursor-pointer px-4 py-2 rounded-xl bg-white/10 text-xs font-bold flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-purple-300" /> Restore Backup
              <input type="file" accept=".json" onChange={handleRestore} className="hidden" />
            </label>
          </div>

          {auth.user.role !== "admin" && (
            <button
              onClick={handleDeleteAccount}
              className="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-bold flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Account
            </button>
          )}
        </div>
      </div>
    </AppShell>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Check, Search, UserPlus, Users, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useBunkdAuth } from "@/hooks/useBunkdAuth";

interface FriendItem {
  friendshipId: string;
  userId: string;
  fullName: string;
  username: string | null;
  avatar: string;
  sectionId: string | null;
  year: string;
  branch: string;
  streakDays: number;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  direction: "INCOMING" | "OUTGOING";
  attendancePreview: { percentage: number; attended: number; totalConducted: number } | null;
}

interface ClassmateItem {
  userId: string;
  fullName: string;
  username: string | null;
  avatar: string;
  sectionId: string | null;
  year: string;
  branch: string;
}

export default function SocialPage() {
  const auth = useBunkdAuth({ requireAccess: true });
  const [query, setQuery] = useState("");
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [classmates, setClassmates] = useState<ClassmateItem[]>([]);
  const [msg, setMsg] = useState("");

  const load = async (q = query) => {
    const res = await fetch(`/api/social?q=${encodeURIComponent(q)}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setFriends(d.friends || []);
      setClassmates(d.classmates || []);
    }
  };

  useEffect(() => {
    if (!auth.loading && auth.authenticated && auth.hasActiveAccess) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.loading, auth.authenticated, auth.hasActiveAccess, query]);

  const sendAction = async (payload: Record<string, string>) => {
    const res = await fetch("/api/social", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    setMsg(res.ok ? "Updated!" : d.error || "Failed");
    setTimeout(() => setMsg(""), 2500);
    await load();
  };

  if (auth.loading || !auth.user) return null;

  const friendIds = new Set(friends.map((f) => f.userId));

  return (
    <AppShell user={auth.user} profile={auth.profile}>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-black flex items-center gap-2">
            <Users className="w-7 h-7 text-[#00F5A0]" /> Friends & Campus Squad
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Add IIIT Pune classmates, compare permitted attendance stats, and share your Wrapped cards.
          </p>
        </div>

        {msg && <div className="p-3 rounded-xl bg-[#00F5A0]/15 text-[#00F5A0] text-xs font-semibold">{msg}</div>}

        {/* Friends List & Requests */}
        <div className="glass-card p-5 space-y-4">
          <h2 className="font-display font-bold text-lg">Your Squad & Requests</h2>
          {friends.length === 0 ? (
            <div className="text-xs text-slate-400">No friends added yet. Search classmates below!</div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {friends.map((f) => (
                <div key={f.friendshipId} className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-xl">
                      {f.avatar}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm truncate">{f.fullName}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        @{f.username || "iiitp"} • {f.sectionId?.toUpperCase()}
                      </div>
                    </div>
                  </div>

                  {f.status === "ACCEPTED" ? (
                    f.attendancePreview ? (
                      <div className="p-2.5 rounded-xl bg-[#00F5A0]/10 border border-[#00F5A0]/25 flex justify-between items-center text-xs">
                        <span>Attendance</span>
                        <span className="font-display font-black text-base text-[#00F5A0]">
                          {f.attendancePreview.percentage.toFixed(2)}%
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 italic">Private attendance profile</div>
                    )
                  ) : f.status === "PENDING" && f.direction === "INCOMING" ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => sendAction({ action: "ACCEPT", friendshipId: f.friendshipId })}
                        className="flex-1 py-1.5 rounded-lg bg-[#00F5A0] text-black text-xs font-bold flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Accept
                      </button>
                      <button
                        onClick={() => sendAction({ action: "DECLINE", friendshipId: f.friendshipId })}
                        className="flex-1 py-1.5 rounded-lg bg-white/10 text-xs flex items-center justify-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Decline
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-300">Request {f.status}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Classmate Search */}
        <div className="glass-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display font-bold text-lg">Find Classmates</h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, username, section..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {classmates.map((c) => (
              <div key={c.userId} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl">{c.avatar}</span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{c.fullName}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {c.year} • {c.branch} • {c.sectionId?.toUpperCase()}
                    </div>
                  </div>
                </div>
                {!friendIds.has(c.userId) && (
                  <button
                    onClick={() => sendAction({ action: "ADD", targetUserId: c.userId })}
                    className="px-2.5 py-1.5 rounded-lg bg-[#9D4EDD]/25 border border-[#9D4EDD]/40 text-xs font-bold text-purple-200 flex items-center gap-1 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  Bell,
  Calculator,
  CalendarDays,
  CheckSquare,
  Flame,
  History,
  Home,
  LogOut,
  Moon,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Trophy,
  Users,
} from "lucide-react";

export interface ShellUser {
  id: string;
  email: string;
  role: "student" | "admin";
}

export interface ShellProfile {
  full_name: string;
  username: string | null;
  section_id: string | null;
  lab_group_code: string | null;
  current_semester_number: number;
  academic_year_label: string;
  branch_code: string;
  avatar_url: string | null;
  streak_days: number;
}

interface AppShellProps {
  user: ShellUser;
  profile: ShellProfile | null;
  unreadCount?: number;
  children: React.ReactNode;
}

const DESKTOP_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: Home },
  { href: "/timetable", label: "My Timetable", icon: CalendarDays },
  { href: "/attendance", label: "Attendance", icon: CheckSquare },
  { href: "/bunk-calculator", label: "Bunk Calculator", icon: Calculator },
  { href: "/leaderboards", label: "Leaderboards", icon: Trophy },
  { href: "/social", label: "Friends & Social", icon: Users },
  { href: "/achievements", label: "Achievements", icon: Award },
  { href: "/wrapped", label: "Wrapped", icon: Sparkles },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/semesters", label: "Semester History", icon: History },
  { href: "/settings", label: "Profile Settings", icon: Settings },
];

const MOBILE_NAV = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/timetable", label: "Timetable", icon: CalendarDays },
  { href: "/attendance", label: "Attendance", icon: CheckSquare },
  { href: "/leaderboards", label: "Leaderboard", icon: Trophy },
  { href: "/settings", label: "Profile", icon: Settings },
];

export function AppShell({ user, profile, unreadCount = 0, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [lightMode, setLightMode] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const saved = localStorage.getItem("bunkd_theme");
    if (saved === "light") {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
      setLightMode(true);
    }
  }, []);

  const toggleTheme = () => {
    const next = !lightMode;
    setLightMode(next);
    if (next) {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
      localStorage.setItem("bunkd_theme", "light");
    } else {
      document.documentElement.classList.remove("light");
      document.documentElement.classList.add("dark");
      localStorage.setItem("bunkd_theme", "dark");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-white/10 bg-[#0B0B12]/95 backdrop-blur-xl z-30">
        <div className="p-5 flex items-center justify-between border-b border-white/10">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9D4EDD] to-[#00F5A0] flex items-center justify-center font-display font-black text-black text-lg shadow-glow">
              B&apos;
            </div>
            <div>
              <div className="font-display font-bold text-lg tracking-tight leading-none">BUNK&apos;D</div>
              <div className="text-[10px] uppercase tracking-widest text-purple-300/70">IIIT Pune</div>
            </div>
          </Link>
          <button
            onClick={toggleTheme}
            title="Toggle Dark / Light Mode"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition"
          >
            {lightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-300" />}
          </button>
        </div>

        {/* User Pill */}
        <div className="p-4">
          <div className="glass-card p-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600/40 to-emerald-500/30 border border-white/15 flex items-center justify-center text-xl">
              {profile?.avatar_url || "⚡"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold truncate">{profile?.full_name || user.email}</div>
              <div className="text-xs text-slate-400 truncate">
                {profile?.section_id?.toUpperCase() || "IIITP"} {profile?.lab_group_code ? `• ${profile.lab_group_code}` : ""}
              </div>
            </div>
            {profile && profile.streak_days > 0 && (
              <div className="flex items-center gap-0.5 text-xs font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full">
                <Flame className="w-3.5 h-3.5" />
                {profile.streak_days}
              </div>
            )}
          </div>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 px-3 space-y-1 overflow-y-auto pb-4">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? "bg-gradient-to-r from-[#9D4EDD]/25 to-[#00F5A0]/10 text-white border border-[#9D4EDD]/40 shadow-glow"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? "text-[#00F5A0]" : ""}`} />
                  {item.label}
                </span>
                {item.href === "/notifications" && unreadCount > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#FF3B5C] text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
          {user.role === "admin" && (
            <Link
              href="/admin"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                pathname === "/admin"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                  : "text-amber-400/80 hover:text-amber-300 hover:bg-amber-500/10"
              }`}
            >
              <Shield className="w-4 h-4" />
              Admin Dashboard
            </Link>
          )}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-400 hover:bg-rose-500/10 transition"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[#07070B]/90 backdrop-blur-xl border-b border-white/10">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#9D4EDD] to-[#00F5A0] flex items-center justify-center font-display font-black text-black">
            B&apos;
          </div>
          <span className="font-display font-bold tracking-tight">BUNK&apos;D</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/bunk-calculator" className="px-2.5 py-1.5 rounded-lg bg-[#9D4EDD]/20 border border-[#9D4EDD]/40 text-xs font-semibold text-purple-200 flex items-center gap-1">
            <Calculator className="w-3.5 h-3.5 text-[#00F5A0]" />
            Bunk Calc
          </Link>
          <Link href="/notifications" className="relative p-2 rounded-lg bg-white/5">
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FF3B5C] text-[10px] font-bold flex items-center justify-center text-white">
                {unreadCount}
              </span>
            )}
          </Link>
          <button onClick={toggleTheme} className="p-2 rounded-lg bg-white/5">
            {lightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-300" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">{children}</div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0B0B12]/95 backdrop-blur-xl border-t border-white/10 px-2 py-1.5 flex items-center justify-around">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-medium transition ${
                active ? "text-[#00F5A0]" : "text-slate-400"
              }`}
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

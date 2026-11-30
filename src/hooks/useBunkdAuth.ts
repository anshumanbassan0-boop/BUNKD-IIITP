"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AcademicSemesterRow,
  AccessStatusCode,
  PaymentRow,
  SemesterAccessRow,
} from "@/lib/server-helpers";

export interface AuthState {
  loading: boolean;
  authenticated: boolean;
  user: { id: string; email: string; role: "student" | "admin"; email_verified: number } | null;
  profile: {
    full_name: string;
    username: string | null;
    mis_number: string;
    program: "B.Tech" | "M.Tech";
    academic_year_label: string;
    current_semester_number: number;
    branch_code: string;
    section_id: string | null;
    lab_group_code: string | null;
    avatar_url: string | null;
    banner_style: string | null;
    bio: string | null;
    leaderboard_opt_in: number;
    public_profile: number;
    onboarding_completed: number;
    streak_days: number;
    notification_prefs_json: string;
  } | null;
  currentSemester: AcademicSemesterRow | null;
  latestPayment: PaymentRow | null;
  accessRecord: SemesterAccessRow | null;
  accessStatus: AccessStatusCode;
  hasActiveAccess: boolean;
  accessPricePaise: number;
  accessPriceInr: number;
  thresholdPercent: number;
  combineTheoryAndLab: boolean;
  branches: Array<{ code: string; name: string }>;
  sections: Array<{
    id: string;
    semester_number: number;
    program: string;
    academic_year_label: string;
    branch_code: string;
    section_code: string;
    display_name: string;
    default_room: string;
    mis_range_display: string;
    labGroups: Array<{ code: string; label: string; misDisplay: string }>;
  }>;
  semesters: AcademicSemesterRow[];
  paymentHistory: Array<PaymentRow & { semester_name?: string; start_date?: string; end_date?: string }>;
}

export function useBunkdAuth(options?: { requireAccess?: boolean; requireAdmin?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<AuthState>({
    loading: true,
    authenticated: false,
    user: null,
    profile: null,
    currentSemester: null,
    latestPayment: null,
    accessRecord: null,
    accessStatus: "UNPAID",
    hasActiveAccess: false,
    accessPricePaise: 2600,
    accessPriceInr: 26,
    thresholdPercent: 75,
    combineTheoryAndLab: false,
    branches: [],
    sections: [],
    semesters: [],
    paymentHistory: [],
  });

  const refresh = async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setState((s) => ({ ...s, loading: false, authenticated: false }));
        if (options?.requireAccess || options?.requireAdmin) {
          router.replace("/login");
        }
        return;
      }
      const data = await res.json();
      setState({
        loading: false,
        authenticated: true,
        user: data.user,
        profile: data.profile,
        currentSemester: data.currentSemester || null,
        latestPayment: data.latestPayment || null,
        accessRecord: data.accessRecord || null,
        accessStatus: data.accessStatus || "UNPAID",
        hasActiveAccess: Boolean(data.hasActiveAccess),
        accessPricePaise: data.accessPricePaise ?? 2600,
        accessPriceInr: data.accessPriceInr ?? 26,
        thresholdPercent: data.thresholdPercent ?? 75,
        combineTheoryAndLab: Boolean(data.combineTheoryAndLab),
        branches: data.branches || [],
        sections: data.sections || [],
        semesters: data.semesters || [],
        paymentHistory: data.paymentHistory || [],
      });

      if (options?.requireAdmin && data.user?.role !== "admin") {
        router.replace("/dashboard");
        return;
      }
      if (options?.requireAccess) {
        if (!data.profile?.onboarding_completed && data.user?.role !== "admin") {
          router.replace("/onboarding");
        } else if (!data.hasActiveAccess && data.user?.role !== "admin") {
          router.replace(data.accessStatus === "EXPIRED" ? "/renew" : "/payment");
        }
      }
    } catch {
      setState((s) => ({ ...s, loading: false }));
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { ...state, refresh };
}

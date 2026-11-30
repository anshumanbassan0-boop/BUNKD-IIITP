export interface AttendanceInput {
  attended: number;
  missed: number;
  cancelled?: number;
  thresholdPercent?: number; // default 75
}

export interface AttendanceStats {
  attended: number;
  missed: number;
  cancelled: number;
  totalConducted: number;
  percentage: number; // rounded to 2 decimal places
  thresholdPercent: number;
  safeBunksRemaining: number; // floor(A / T - (A + M)) or 0
  recoveryClassesNeeded: number; // max(0, ceil((T*(A+M) - A) / (1 - T)))
  status: "GOD_TIER" | "SAFE" | "WARNING" | "DANGER" | "COOKED" | "NO_DATA";
  genZMessage: string;
  insight: string;
  ifMissOne: {
    attended: number;
    missed: number;
    total: number;
    percentage: number;
    delta: number;
  };
  ifAttendOne: {
    attended: number;
    missed: number;
    total: number;
    percentage: number;
    delta: number;
  };
}

export interface SimulationPoint {
  step: number;
  label: string;
  attended: number;
  missed: number;
  total: number;
  percentage: number;
  aboveThreshold: boolean;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Computes exact attendance statistics using integer-safe arithmetic where possible.
 * Formula:
 * - Percentage = (A / (A + M)) * 100
 * - Max additional classes missable = floor((100 * A - threshold * (A + M)) / threshold)
 *   which equals floor(A / T - (A + M)) without floating-point drift for integer thresholds.
 * - Min consecutive classes to recover = max(0, ceil((threshold * (A + M) - A * 100) / (100 - threshold)))
 */
export function calculateAttendanceStats(input: AttendanceInput): AttendanceStats {
  const attended = Math.max(0, Math.floor(input.attended));
  const missed = Math.max(0, Math.floor(input.missed));
  const cancelled = Math.max(0, Math.floor(input.cancelled ?? 0));
  const thresholdPercent = Math.min(99, Math.max(1, input.thresholdPercent ?? 75));

  const totalConducted = attended + missed;

  if (totalConducted === 0) {
    return {
      attended: 0,
      missed: 0,
      cancelled,
      totalConducted: 0,
      percentage: 100,
      thresholdPercent,
      safeBunksRemaining: 0,
      recoveryClassesNeeded: 0,
      status: "NO_DATA",
      genZMessage: "Fresh slate. Don't fumble week one.",
      insight: "No conducted classes logged yet. Mark your first attended or missed class to start tracking.",
      ifMissOne: { attended: 0, missed: 1, total: 1, percentage: 0, delta: -100 },
      ifAttendOne: { attended: 1, missed: 0, total: 1, percentage: 100, delta: 0 },
    };
  }

  const percentage = round2((attended * 100) / totalConducted);

  // Integer-safe calculation when thresholdPercent is an integer or up to 2 decimal places:
  // Scale by 10000 to avoid float precision issues (e.g., 18 / 0.75 = 24 exact).
  const TScaled = Math.round(thresholdPercent * 100); // e.g., 75 -> 7500
  const maxTotalAtThreshold = Math.floor((attended * 10000) / TScaled);
  const rawSafeBunks = maxTotalAtThreshold - totalConducted;
  const safeBunksRemaining = Math.max(0, rawSafeBunks);

  // Recovery: ceil((TScaled * totalConducted - attended * 10000) / (10000 - TScaled))
  const numerator = TScaled * totalConducted - attended * 10000;
  const denominator = 10000 - TScaled;
  const recoveryClassesNeeded =
    numerator <= 0 ? 0 : Math.max(0, Math.ceil(numerator / denominator));

  const ifMissOnePct = round2((attended * 100) / (totalConducted + 1));
  const ifAttendOnePct = round2(((attended + 1) * 100) / (totalConducted + 1));

  const { status, genZMessage, insight } = classifyAttendance({
    percentage,
    thresholdPercent,
    safeBunksRemaining,
    recoveryClassesNeeded,
    attended,
    totalConducted,
  });

  return {
    attended,
    missed,
    cancelled,
    totalConducted,
    percentage,
    thresholdPercent,
    safeBunksRemaining,
    recoveryClassesNeeded,
    status,
    genZMessage,
    insight,
    ifMissOne: {
      attended,
      missed: missed + 1,
      total: totalConducted + 1,
      percentage: ifMissOnePct,
      delta: round2(ifMissOnePct - percentage),
    },
    ifAttendOne: {
      attended: attended + 1,
      missed,
      total: totalConducted + 1,
      percentage: ifAttendOnePct,
      delta: round2(ifAttendOnePct - percentage),
    },
  };
}

function classifyAttendance(params: {
  percentage: number;
  thresholdPercent: number;
  safeBunksRemaining: number;
  recoveryClassesNeeded: number;
  attended: number;
  totalConducted: number;
}): {
  status: AttendanceStats["status"];
  genZMessage: string;
  insight: string;
} {
  const { percentage, thresholdPercent, safeBunksRemaining, recoveryClassesNeeded } = params;

  if (percentage >= 95) {
    return {
      status: "GOD_TIER",
      genZMessage: "Attendance secured. Touch grass.",
      insight: `You have ${safeBunksRemaining} safe bunk${safeBunksRemaining === 1 ? "" : "s"} banked above ${thresholdPercent}%. Certified academic weapon.`,
    };
  }
  if (percentage >= thresholdPercent + 7) {
    return {
      status: "SAFE",
      genZMessage:
        safeBunksRemaining >= 3
          ? `You can miss ${safeBunksRemaining} more classes. Don't get greedy.`
          : "Your professor knows you exist.",
      insight: `Comfortably above ${thresholdPercent}%. You can miss up to ${safeBunksRemaining} upcoming class${safeBunksRemaining === 1 ? "" : "es"} without dropping below threshold.`,
    };
  }
  if (percentage >= thresholdPercent) {
    return {
      status: "WARNING",
      genZMessage:
        safeBunksRemaining === 0
          ? "One more bunk? Are you sure?"
          : `${thresholdPercent}% is not a suggestion. Room for ${safeBunksRemaining} bunk${safeBunksRemaining === 1 ? "" : "s"}.`,
      insight:
        safeBunksRemaining === 0
          ? `You're right on the ${thresholdPercent}% razor's edge. Missing the next class drops you into recovery mode.`
          : `Limited buffer: only ${safeBunksRemaining} safe absence${safeBunksRemaining === 1 ? "" : "s"} left before hitting ${thresholdPercent}%.`,
    };
  }
  if (percentage >= thresholdPercent - 12) {
    return {
      status: "DANGER",
      genZMessage: "Bro, your attendance is fighting for its life.",
      insight: `Below ${thresholdPercent}%. Attend the next ${recoveryClassesNeeded} consecutive class${recoveryClassesNeeded === 1 ? "" : "es"} to recover.`,
    };
  }
  return {
    status: "COOKED",
    genZMessage: "Bro is academically cooked.",
    insight: `Critical zone! You need ${recoveryClassesNeeded} consecutive attended class${recoveryClassesNeeded === 1 ? "" : "es"} just to reach ${thresholdPercent}%.`,
  };
}

/**
 * Generates an interactive projection timeline for the "How Many Can I Bunk?" simulator.
 */
export function simulateBunkScenario(params: {
  attended: number;
  missed: number;
  thresholdPercent: number;
  futureAttend: number;
  futureMiss: number;
  order?: "miss-first" | "attend-first";
}): {
  projected: AttendanceStats;
  series: SimulationPoint[];
} {
  const {
    attended,
    missed,
    thresholdPercent,
    futureAttend,
    futureMiss,
    order = "miss-first",
  } = params;

  const a0 = Math.max(0, Math.floor(attended));
  const m0 = Math.max(0, Math.floor(missed));
  const addA = Math.max(0, Math.floor(futureAttend));
  const addM = Math.max(0, Math.floor(futureMiss));

  const series: SimulationPoint[] = [];
  let curA = a0;
  let curM = m0;

  const pushPoint = (step: number, label: string) => {
    const total = curA + curM;
    const pct = total === 0 ? 100 : round2((curA * 100) / total);
    series.push({
      step,
      label,
      attended: curA,
      missed: curM,
      total,
      percentage: pct,
      aboveThreshold: pct >= thresholdPercent,
    });
  };

  pushPoint(0, "Now");
  let step = 1;

  if (order === "miss-first") {
    for (let i = 1; i <= addM; i++) {
      curM += 1;
      pushPoint(step++, `Bunk #${i}`);
    }
    for (let i = 1; i <= addA; i++) {
      curA += 1;
      pushPoint(step++, `Attend #${i}`);
    }
  } else {
    for (let i = 1; i <= addA; i++) {
      curA += 1;
      pushPoint(step++, `Attend #${i}`);
    }
    for (let i = 1; i <= addM; i++) {
      curM += 1;
      pushPoint(step++, `Bunk #${i}`);
    }
  }

  const projected = calculateAttendanceStats({
    attended: curA,
    missed: curM,
    thresholdPercent,
  });

  return { projected, series };
}

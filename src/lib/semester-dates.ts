/**
 * Asia/Kolkata semester boundary utilities.
 * Converts configured YYYY-MM-DD semester dates in IST (+05:30) to UTC ISO timestamps
 * so authorization checks (`now >= access_start && now < access_end`) are exact across timezones.
 */

export function istStartDateToUtcIso(dateStr: string): string {
  // YYYY-MM-DD at 00:00:00.000 IST (+05:30)
  const d = new Date(`${dateStr}T00:00:00.000+05:30`);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid semester start_date: ${dateStr}`);
  }
  return d.toISOString();
}

export function istEndDateExclusiveToUtcIso(dateStr: string): string {
  // End of YYYY-MM-DD in IST = start of next calendar day in IST (exclusive upper bound)
  const d = new Date(`${dateStr}T00:00:00.000+05:30`);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid semester end_date: ${dateStr}`);
  }
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

export function computeSemesterAccessWindow(params: {
  verifiedAtUtc: Date;
  semesterStartDate: string;
  semesterEndDate: string;
}): { accessStartUtc: string; accessEndUtc: string } {
  const semStartMs = new Date(istStartDateToUtcIso(params.semesterStartDate)).getTime();
  const verifiedMs = params.verifiedAtUtc.getTime();
  // Access starts immediately if semester is already active; otherwise on semester start date
  const accessStartUtc = new Date(Math.max(verifiedMs, semStartMs)).toISOString();
  const accessEndUtc = istEndDateExclusiveToUtcIso(params.semesterEndDate);
  return { accessStartUtc, accessEndUtc };
}

export function formatUtcIsoInIst(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function isWithinAccessWindow(params: {
  now?: Date;
  accessStartUtc: string;
  accessEndUtc: string;
}): boolean {
  const nowMs = (params.now ?? new Date()).getTime();
  const startMs = new Date(params.accessStartUtc).getTime();
  const endMs = new Date(params.accessEndUtc).getTime();
  return nowMs >= startMs && nowMs < endMs;
}

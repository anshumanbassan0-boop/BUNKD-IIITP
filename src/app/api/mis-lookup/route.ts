import { NextRequest, NextResponse } from "next/server";
import { lookupSectionByMis, IIITP_TIMETABLE_SECTIONS } from "@/data/iiitp-timetable";

export async function GET(req: NextRequest) {
  const mis = req.nextUrl.searchParams.get("mis") || "";
  const match = lookupSectionByMis(mis);
  return NextResponse.json({
    ...match,
    availableSections: IIITP_TIMETABLE_SECTIONS.map((s) => ({
      id: s.id,
      displayName: s.displayName,
      program: s.program,
      academicYearLabel: s.academicYearLabel,
      semesterNumber: s.semesterNumber,
      branchCode: s.branchCode,
      sectionCode: s.sectionCode,
      misDisplay: s.misDisplay,
      labGroups: s.labGroups.map((lg) => ({
        code: lg.code,
        label: lg.label,
        misDisplay: lg.misDisplay,
      })),
    })),
  });
}

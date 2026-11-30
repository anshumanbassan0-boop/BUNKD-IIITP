import { describe, expect, it } from "vitest";
import { calculateAttendanceStats, simulateBunkScenario } from "@/lib/attendance-engine";
import { IIITP_TIMETABLE_SECTIONS, lookupSectionByMis } from "@/data/iiitp-timetable";

describe("BUNK'D Attendance & Bunk Calculator Engine", () => {
  it("computes exact percentage, safe bunks, and ifMissOne for 18 attended / 4 missed at 75%", () => {
    const stats = calculateAttendanceStats({ attended: 18, missed: 4, thresholdPercent: 75 });
    expect(stats.totalConducted).toBe(22);
    expect(stats.percentage).toBe(81.82);
    expect(stats.safeBunksRemaining).toBe(2);
    expect(stats.recoveryClassesNeeded).toBe(0);
    expect(stats.ifMissOne.percentage).toBe(78.26);

    const sim3 = simulateBunkScenario({
      attended: 18,
      missed: 4,
      thresholdPercent: 75,
      futureMiss: 3,
      futureAttend: 0,
    });
    expect(sim3.projected.percentage).toBe(72);
    expect(sim3.projected.totalConducted).toBe(25);
  });

  it("handles zero conducted classes without dividing by zero", () => {
    const stats = calculateAttendanceStats({ attended: 0, missed: 0, cancelled: 3 });
    expect(stats.totalConducted).toBe(0);
    expect(stats.percentage).toBe(100);
    expect(stats.safeBunksRemaining).toBe(0);
    expect(stats.recoveryClassesNeeded).toBe(0);
    expect(stats.status).toBe("NO_DATA");
  });

  it("handles zero attended classes accurately", () => {
    const stats = calculateAttendanceStats({ attended: 0, missed: 5, thresholdPercent: 75 });
    expect(stats.percentage).toBe(0);
    expect(stats.safeBunksRemaining).toBe(0);
    expect(stats.recoveryClassesNeeded).toBe(15); // 15 / 20 = 75%
  });

  it("handles zero missed classes accurately", () => {
    const stats = calculateAttendanceStats({ attended: 9, missed: 0, thresholdPercent: 75 });
    expect(stats.percentage).toBe(100);
    expect(stats.safeBunksRemaining).toBe(3); // 9 / 12 = 75%
    expect(stats.recoveryClassesNeeded).toBe(0);
  });

  it("handles exactly 75% boundary without float precision error", () => {
    const stats = calculateAttendanceStats({ attended: 3, missed: 1, thresholdPercent: 75 });
    expect(stats.percentage).toBe(75);
    expect(stats.safeBunksRemaining).toBe(0);
    expect(stats.recoveryClassesNeeded).toBe(0);
    expect(stats.ifMissOne.percentage).toBe(60);
  });

  it("handles attendance below 75% and computes exact recovery classes", () => {
    const stats = calculateAttendanceStats({ attended: 10, missed: 10, thresholdPercent: 75 });
    expect(stats.percentage).toBe(50);
    expect(stats.safeBunksRemaining).toBe(0);
    expect(stats.recoveryClassesNeeded).toBe(20); // (10+20)/(20+20) = 30/40 = 75%
  });

  it("never lets cancelled classes affect denominator or percentage", () => {
    const base = calculateAttendanceStats({ attended: 12, missed: 4, cancelled: 0 });
    const withCancelled = calculateAttendanceStats({ attended: 12, missed: 4, cancelled: 10 });
    expect(withCancelled.percentage).toBe(base.percentage);
    expect(withCancelled.totalConducted).toBe(base.totalConducted);
    expect(withCancelled.safeBunksRemaining).toBe(base.safeBunksRemaining);
  });
});

describe("IIIT Pune 18-Page Timetable & MIS Range Validation", () => {
  it("contains all 18 sections from All_TT_Merged_v3.pdf", () => {
    expect(IIITP_TIMETABLE_SECTIONS.length).toBe(18);
    const pages = IIITP_TIMETABLE_SECTIONS.map((s) => s.pageNumber).sort((a, b) => a - b);
    expect(pages).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  });

  it("maps MIS numbers to exact section and lab group across B.Tech & M.Tech", () => {
    const g1 = lookupSectionByMis("112615018");
    expect(g1.matched).toBe(true);
    expect(g1.sectionId).toBe("sem1-sec-a");
    expect(g1.labGroup).toBe("G1");

    // Split range Section E (112617081-112617096 & 112618001-112618061)
    const secE1 = lookupSectionByMis("112617090");
    expect(secE1.sectionId).toBe("sem1-sec-e");
    expect(secE1.labGroup).toBe("G11");

    const secEInvalidGap = lookupSectionByMis("112617500");
    expect(secEInvalidGap.matched).toBe(false);

    // 3rd Sem CSE B G4 (with PDF typo fixed cleanly)
    const sem3B = lookupSectionByMis("112515130");
    expect(sem3B.sectionId).toBe("sem3-cse-b");
    expect(sem3B.labGroup).toBe("G4");

    // 5th Sem ECE C GE8
    const sem5E = lookupSectionByMis("112416055");
    expect(sem5E.sectionId).toBe("sem5-ece-c");
    expect(sem5E.labGroup).toBe("GE8");
  });
});

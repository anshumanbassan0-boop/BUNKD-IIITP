# BUNK'D — IIIT Pune's Gamified Attendance & Timetable Platform

> **"BUNK'D — Attend smart. Bunk responsibly."**
> *"Money follows brother. Attendance follows nobody."*

**BUNK'D** is an unofficial, student-powered attendance tracking, bunk calculation, personalized timetable, and campus competition platform built initially for **IIIT Pune** (all four B.Tech years + M.Tech).

---

## Key Features

- **All 18 Pages of `All_TT_Merged_v3.pdf` Pre-Structured** (`src/data/iiitp-timetable.ts`):
  - **1st Sem B.Tech**: Sections A–G (`LH03`, `LH04`, `CR03`, `CR02`, `CR04`, `LH05`, `CR05`) + Lab Groups `G1`–`G17`.
  - **3rd Sem B.Tech**: CSE Sections A–C (`LH06`, `LH07`, `CR09`) + ECE Section D (`LH08`) + Lab Groups `G1`–`G11`.
  - **5th Sem B.Tech**: CSE Sections A–B (`LH01`, `LH02`) + ECE Section C (`CR01`) + Lab Groups `G1`–`G6`, `GE7`–`GE8`.
  - **7th Sem B.Tech**: CSE Section A (`CR06`) + ECE Section B (`CR10`).
  - **1st Sem M.Tech**: CSE Section A (`CR07`) + ECE Section B (`CR08`).
- **MIS Auto-Matching & Onboarding Review**: Entering a 9-digit MIS number validates the exact IIIT Pune section & lab batch and lets the student review before confirming.
- **₹26 Semester Pass via Google Pay Static UPI QR**:
  - Displays the official unmodified Google Pay UPI QR (`public/images/gpay-qr.jpg`).
  - Students manually pay ₹26, submit their UPI UTR reference + optional receipt screenshot (`POST /api/payments/submit`), and wait in `PENDING_VERIFICATION`.
  - **Admin Verification Workflow**: Administrators verify the UTR and ₹26 amount in Google Pay / bank records before approving (`POST /api/admin`), creating a semester-bounded `semester_access` pass.
  - **Semester-Based Automatic Expiry**: Access expires automatically at the configured semester end date (`Asia/Kolkata` converted to UTC), redirecting to `/renew` while preserving all historical attendance data.
- **Mathematically Exact Attendance & Bunk Calculator** (`src/lib/attendance-engine.ts`):
  - Integer-safe `floor(A/T - (A+M))` safe bunk counter and `ceil((T*(A+M) - A)/(1-T))` recovery calculator.
  - Strict separation of Theory, Practical/Lab, and Tutorial attendance.
  - Interactive `"What if I miss X / attend Y?"` Recharts simulator.
- **Social, Gamification & PWA**: Leaderboards (Overall, Subject, Section, Year, Weekly with fair ties & opt-out), Friends & Squad Compare, Achievements, Monthly Wrapped + 1080×1920 Story Card PNG export, Web Push + in-app notification fallback.
- **Administrator Dashboard** (`/admin`): Verify pending Google Pay UTR submissions (Approve / Reject with reason), manage academic semesters & dates, view total & semester-wise revenue, inspect active/expired passes, revoke access, configure ₹26 pricing & 75% threshold, and review audit logs.

---

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion, Recharts, Lucide Icons, `canvas-confetti`
- **Backend**: Next.js Route Handlers + Zod validation + HMAC-signed HTTP-only sessions (`scrypt` password hashing)
- **Database**:
  - **Production**: PostgreSQL via Supabase (`supabase/migrations/001_initial_schema.sql`, `002_rls_policies.sql`, `003_gpay_upi_phase3.sql` with RLS)
  - **Local Zero-Setup**: Built-in Node.js `node:sqlite` relational database automatically seeded on first boot (`./data/bunkd.db`)
- **Testing**: Vitest (`npm test`)

---

## Installation & Local Setup

```bash
cd /Users/anshuman/.gemini/antigravity/scratch/bunkd
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

### Demo Accounts (Auto-Seeded in Local Mode)
- **Demo Student**: `aarav.sharma@iiitp.ac.in` / `Demo@1234`
- **Demo Admin**: `admin@iiitp.ac.in` / `Admin@Bunkd2026`

---

## Environment Variables (`.env.local`)

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Deployed application base URL |
| `BUNKD_SESSION_SECRET` | Random 32+ char secret for HMAC-signed session cookies |
| `BUNKD_DB_MODE` | `sqlite` (local auto-seeded) or `supabase` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-only) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Optional Web Push VAPID public key |
| `VAPID_PRIVATE_KEY` | Optional Web Push VAPID private key |

---

## Database Migrations (Supabase PostgreSQL)

Apply the migrations in order in the Supabase SQL Editor or via `supabase db push`:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_gpay_upi_phase3.sql`

---

## Running Tests & Verification

```bash
npm run typecheck
npm test
npm run build
```

---

## Deployment on Vercel

1. Link and deploy to your Vercel project (`vercel deploy --prod`) after signing into Vercel CLI / GitHub integration.
2. Provision Supabase PostgreSQL and run migrations `001` through `003`.
3. Configure environment variables (`NEXT_PUBLIC_APP_URL`, `BUNKD_SESSION_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `BUNKD_DB_MODE=supabase`).

---

*Made for students, by students. Unofficial student productivity platform for IIIT Pune.*

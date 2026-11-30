import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BUNK'D — IIIT Pune Attendance & Timetable Platform",
  description:
    "Attend smart. Bunk responsibly. Gamified attendance tracker, bunk calculator, personalized IIIT Pune timetable, and campus leaderboards.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#9D4EDD",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased selection:bg-[#9D4EDD]/40 selection:text-white">
        {children}
      </body>
    </html>
  );
}

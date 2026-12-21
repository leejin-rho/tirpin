import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:3000"),
  title: "여행 일정 · Tirpin",
  description: "둘이 함께 만드는 여행 일정",
  applicationName: "Tirpin",
  appleWebApp: { capable: true, title: "Tirpin" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

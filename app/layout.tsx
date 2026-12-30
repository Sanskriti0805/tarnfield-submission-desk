import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";

export const metadata: Metadata = { title: "Tarnfield Submission Desk", description: "Submission intake and underwriting triage for Tarnfield Commercial Insurance" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        <div className="wrap">{children}</div>
      </body>
    </html>
  );
}

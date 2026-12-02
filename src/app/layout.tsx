import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClinicOS Pro — Multi-Doctor Clinic OS",
  description: "Production-grade Multi-Doctor Clinic Management & Hisaab",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

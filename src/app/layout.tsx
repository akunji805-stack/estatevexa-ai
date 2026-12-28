import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Estatevexa AI | Flat-Fee Real Estate Listing Assistant",
  description:
    "AI-powered bilingual real estate listing platform with voice & text interviews, structured MLS extraction, and five selectable virtual representatives.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}

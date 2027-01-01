import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const hanken = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-hanken" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-bricolage" });

const description = "Run clients, projects, tasks, files and invoices in one workspace, and give every client a portal where they can follow, approve and pay.";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: { default: "ClientFlow: client and project management for agencies", template: "%s · ClientFlow" },
  description,
  openGraph: { type: "website", siteName: "ClientFlow", title: "ClientFlow: client and project management for agencies", description },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#0e2a23", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${bricolage.variable}`}>
      <body>
        {children}
        <Toaster position="bottom-right" toastOptions={{ style: { fontFamily: "var(--font-sans)", borderRadius: 10 } }} richColors closeButton />
      </body>
    </html>
  );
}

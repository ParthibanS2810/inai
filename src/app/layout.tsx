import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import { QueryProvider } from "@/components/providers/query-provider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Inai (இணை) — WhatsApp CRM",
  description: "Connect, sync, and automate customer conversations on WhatsApp.",
  openGraph: {
    title: "Inai (இணை) — WhatsApp CRM",
    description: "Multi-workspace, self-hostable WhatsApp Business CRM.",
    images: ["/brand/inai-social-banner.svg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen antialiased">
        <QueryProvider>{children}</QueryProvider>
        <Toaster richColors position="bottom-right" />
      </body>
    </html>
  );
}
